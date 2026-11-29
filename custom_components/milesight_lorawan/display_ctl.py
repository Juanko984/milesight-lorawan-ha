"""Watches each DS3604's chosen sensor and flips the display between Template 1 (normal) and Template 2 (alert)
when the value crosses the host's threshold — generic version of the short-stay noise auto-switch, for any
DS3604 on any dashboard. Same robustness: self-healing task tracking, a safety-net timer, a per-push timeout,
hysteresis, a heartbeat and a short switch history on the display (reusing the display role's warn_* fields).
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from .const import CONF_ENTRY_TYPE, DOMAIN, ENTRY_TYPE_DEVICE

_LOGGER = logging.getLogger(__name__)

DEFAULT_HYST = 2.0
RECHECK_SECONDS = 90


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" or isinstance(v, bool) else float(v)
    except (TypeError, ValueError):
        return None


class DisplayController:
    """One per hub, driven off the shared DisplayAutoStore (keyed by DevEUI)."""

    def __init__(self, hass, store) -> None:
        self.hass = hass
        self.store = store
        self._unsub = None
        self._untimer = None
        self._map: dict[str, str] = {}       # source entity_id -> deveui
        self._alert: dict[str, bool] = {}     # deveui -> currently alerting
        self._tasks: dict[str, Any] = {}      # deveui -> in-flight push task
        self._hb: dict[str, float] = {}

    def shutdown(self) -> None:
        for u in (self._unsub, self._untimer):
            if u:
                u()
        self._unsub = self._untimer = None

    def reconfigure(self) -> None:
        from datetime import timedelta
        from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
        self._map = {}
        for deveui, c in (self.store.all() or {}).items():
            if not c.get("enabled") or not c.get("source") or c.get("threshold") is None:
                continue
            self._map[c["source"]] = deveui
        if self._unsub:
            self._unsub()
            self._unsub = None
        if self._untimer:
            self._untimer()
            self._untimer = None
        if self._map:
            self._unsub = async_track_state_change_event(self.hass, list(self._map), self._on_change)
            self._untimer = async_track_time_interval(self.hass, self._tick, timedelta(seconds=RECHECK_SECONDS))
            _LOGGER.info("DS3604 display auto-switch armed for: %s",
                         ", ".join(f"{dev} ({src})" for src, dev in self._map.items()))
            for src in self._map:
                self._evaluate(src)

    def _device(self, deveui: str):
        for e in self.hass.config_entries.async_entries(DOMAIN):
            if e.data.get(CONF_ENTRY_TYPE) != ENTRY_TYPE_DEVICE:
                continue
            rt = getattr(e, "runtime_data", None)
            if rt is None or "ds3604" not in getattr(getattr(rt, "model", None), "features", frozenset()):
                continue
            if getattr(rt, "deveui", None) == deveui:
                return rt
        return None

    def _on_change(self, event) -> None:
        eid = event.data.get("entity_id")
        if eid in self._map:
            self._evaluate(eid)

    def _tick(self, _now) -> None:
        for src in list(self._map):
            self._evaluate(src)

    def _evaluate(self, src: str) -> None:
        deveui = self._map.get(src)
        if deveui is None:
            return
        cfg = self.store.get(deveui) or {}
        thr = _num(cfg.get("threshold"))
        if thr is None:
            return
        st = self.hass.states.get(src)
        if st is None:
            return
        val = _num(st.attributes.get("value"))
        if val is None:
            val = _num(st.state)
        if val is None:
            return
        direction = cfg.get("direction", "above")
        hy = _num(cfg.get("hysteresis")) or DEFAULT_HYST
        prev = self._alert.get(deveui, False)
        if direction == "below":
            desired = (val <= thr) if not prev else (val < thr + hy)
        else:
            desired = (val >= thr) if not prev else (val > thr - hy)
        self._alert[deveui] = desired
        rt = self._device(deveui)
        if rt is None:
            return
        normal_t = int(cfg.get("normal_t", 1))
        alert_t = int(cfg.get("alert_t", 2))
        try:
            current = int(rt.raw.get("current_template_id") or normal_t)
        except (TypeError, ValueError):
            current = normal_t
        now = time.time()
        rt.meta["_warn_seen"] = now
        rt.meta["_warn_want"] = "warning" if desired else "welcome"
        rt.meta["_warn_cur"] = current
        rt.meta["_warn_src_db"] = round(val, 1)
        rt.meta["_warn_src_limit"] = round(thr, 1)
        rt.meta["_warn_src_label"] = cfg.get("label") or (st.attributes.get("friendly_name") or src)
        rt.meta["_warn_src_unit"] = st.attributes.get("unit_of_measurement")
        todo = None
        if desired and current != alert_t:
            todo = (alert_t, int(cfg.get("beeps", 3)))
        elif not desired and current == alert_t:
            todo = (normal_t, 0)
        if todo:
            task = self._tasks.get(deveui)
            if task is None or task.done():
                self._tasks[deveui] = self.hass.async_create_task(self._apply(rt, deveui, todo[0], todo[1], val, thr))
                return
        if now - self._hb.get(deveui, 0) > 30:
            self._hb[deveui] = now
            rt._publish(now)

    async def _apply(self, rt, deveui: str, template: int, beeps: int, val: float, thr: float) -> None:
        try:
            await asyncio.wait_for(rt.async_display(template, {}, show=True, refresh=True, beeps=beeps), timeout=25)
            now = time.time()
            alerting = beeps > 0 or template != int((self.store.get(deveui) or {}).get("normal_t", 1))
            rt.meta["_warn_active"] = alerting
            if alerting:
                rt.meta["_warn_at"] = now
                rt.meta.pop("_warn_cleared_at", None)
            else:
                rt.meta["_warn_cleared_at"] = now
            log = rt.meta.setdefault("_warn_log", [])
            log.insert(0, {"kind": "warn" if alerting else "clear", "at": round(now),
                           "db": round(val, 1), "limit": round(thr, 1)})
            del log[8:]
            rt.meta.pop("_warn_error", None)
            _LOGGER.info("DS3604 display auto-switch: %s → T%d (%s)", deveui, template, "alert" if alerting else "normal")
            rt._publish(now)
        except Exception as err:  # noqa: BLE001
            rt.meta["_warn_error"] = f"{type(err).__name__}: {err}"
            rt.meta["_warn_error_at"] = time.time()
            try:
                rt._publish(time.time())
            except Exception:  # noqa: BLE001
                pass
            _LOGGER.warning("DS3604 display auto-switch: push failed for %s", deveui, exc_info=True)
