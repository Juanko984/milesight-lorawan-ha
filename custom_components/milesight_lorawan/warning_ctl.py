"""Auto-switch a DS3604 to its warning template (Template 2) when a property's WS302 gets too loud, and back to
the welcome card (Template 1) when it quiets down again.

Robustness notes (this chases a few real-world failure modes):
  * It evaluates on every state change of the linked WS302 AND on a slow timer, so a missed event still reconciles.
  * It reconciles against the DS3604's *actual* current template (not just its own memory), so it recovers even if
    the display was changed some other way (e.g. a manual "Show warning now").
  * It evaluates once immediately when (re)configured, so an already-loud room fires right away.
  * It logs at INFO when it arms / switches, so the behaviour is visible in the HA log.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from .const import CONF_ENTRY_TYPE, DOMAIN, ENTRY_TYPE_DEVICE

_LOGGER = logging.getLogger(__name__)

HYSTERESIS_DB = 5.0        # must drop this far below the limit before we switch back
DEFAULT_LIMIT = 70.0
RECHECK_SECONDS = 90       # safety-net re-evaluation


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" else float(v)
    except (TypeError, ValueError):
        return None


def _area_eq(a: Any, b: Any) -> bool:
    return str(a or "").strip().casefold() == str(b or "").strip().casefold()


class WarningController:
    """One per gateway hub, driven off the shared BookingStore config."""

    def __init__(self, hass, store) -> None:
        self.hass = hass
        self.store = store
        self._unsub = None
        self._untimer = None
        self._map: dict[str, tuple[str, float]] = {}   # entity_id -> (area, limit)
        self._warn: dict[str, bool] = {}               # area -> last desired state (loud or not)
        self._tasks: dict[str, Any] = {}               # area -> in-flight push task (self-healing; never a stuck flag)
        self._hb: dict[str, float] = {}                # area -> last heartbeat publish time

    def shutdown(self) -> None:
        for u in (self._unsub, self._untimer):
            if u:
                u()
        self._unsub = self._untimer = None

    def _auto_source(self, area: str) -> str | None:
        for st in self.hass.states.async_all("sensor"):
            a = st.attributes
            if a.get("milesight_role") == "sound_monitor" and _area_eq(a.get("area"), area):
                return st.entity_id
        return None

    def reconfigure(self) -> None:
        """(Re)build the watch list from the current per-property display config, then evaluate once."""
        from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
        from datetime import timedelta
        self._map = {}
        for area, c in (self.store.config_all() or {}).items():
            if not c.get("warn_auto"):
                continue
            src = c.get("noise_source") or self._auto_source(area)
            if not src:
                _LOGGER.info("DS3604 noise auto-switch: '%s' is on but no WS302 source was found", area)
                continue
            self._map[src] = (area, _num(c.get("noise_limit")) or DEFAULT_LIMIT)
        if self._unsub:
            self._unsub()
            self._unsub = None
        if self._untimer:
            self._untimer()
            self._untimer = None
        if self._map:
            self._unsub = async_track_state_change_event(self.hass, list(self._map), self._on_change)
            self._untimer = async_track_time_interval(self.hass, self._tick, timedelta(seconds=RECHECK_SECONDS))
            _LOGGER.info("DS3604 noise auto-switch armed for: %s", ", ".join(f"{a} ({src} ≥ {lim:g} dB)"
                         for src, (a, lim) in self._map.items()))
            for src in self._map:
                self._evaluate(src)

    def _displays_in(self, area: str) -> list:
        out = []
        for e in self.hass.config_entries.async_entries(DOMAIN):
            if e.data.get(CONF_ENTRY_TYPE) != ENTRY_TYPE_DEVICE:
                continue
            rt = getattr(e, "runtime_data", None)
            if rt is None or "ds3604" not in getattr(getattr(rt, "model", None), "features", frozenset()):
                continue
            try:
                if _area_eq(rt._area(), area):
                    out.append(rt)
            except Exception:  # noqa: BLE001
                pass
        return out

    def _on_change(self, event) -> None:
        eid = event.data.get("entity_id")
        if eid in self._map:
            self._evaluate(eid)

    def _tick(self, _now) -> None:
        for src in list(self._map):
            self._evaluate(src)

    def _evaluate(self, entity_id: str) -> None:
        area, limit = self._map.get(entity_id, (None, None))
        if area is None:
            return
        st = self.hass.states.get(entity_id)
        if st is None:
            return
        a = st.attributes
        level = _num(a.get("level"))
        if level is None:
            level = _num(st.state)
        alert = bool(a.get("alert"))
        held_s = a.get("flow_s")
        # hysteresis: once "loud", stay loud until it drops a margin below the limit and the sustained alarm clears
        prev = self._warn.get(area, False)
        if prev:
            desired = alert or (level is not None and level > limit - HYSTERESIS_DB)
        else:
            desired = alert or (level is not None and level >= limit)
        # optional: only warn during the quiet-hours window
        cfg = self.store.get_config(area) or {}
        if desired and cfg.get("warn_quiet_only"):
            from .rental_display import in_quiet_hours
            from homeassistant.util import dt as dt_util
            local = dt_util.now()
            inq = in_quiet_hours(cfg.get("quiet_hours"), local.hour * 60 + local.minute)
            if inq is False:               # parsed, and we're outside quiet hours → don't warn
                desired = False
        self._warn[area] = desired
        now = time.time()
        displays = self._displays_in(area)
        todo = []
        for rt in displays:
            try:
                current = int(rt.raw.get("current_template_id") or 1)
            except (TypeError, ValueError):
                current = 1
            # heartbeat — proves the controller is alive, what it wants, and what template it thinks is showing
            rt.meta["_warn_seen"] = now
            rt.meta["_warn_want"] = "warning" if desired else "welcome"
            rt.meta["_warn_cur"] = current
            rt.meta["_warn_src_db"] = round(level) if level is not None else None
            rt.meta["_warn_src_limit"] = round(limit)
            if desired and current != 2:
                todo.append((rt, True))
            elif not desired and current == 2:
                todo.append((rt, False))
        scheduled = False
        if todo:
            prev = self._tasks.get(area)
            if prev is None or prev.done():        # only block while a push is genuinely in flight — never stuck
                self._tasks[area] = self.hass.async_create_task(self._apply(area, level, limit, held_s, todo))
                scheduled = True
        if not scheduled and displays and now - self._hb.get(area, 0) > 30:
            self._hb[area] = now
            displays[0]._publish(now)   # push the heartbeat out even when nothing switched (throttled)

    @staticmethod
    def _log_event(rt, kind: str, at: float, level: float | None, limit: float) -> None:
        """Keep a short switch history on the display (most recent first), for the dashboard to show."""
        log = rt.meta.setdefault("_warn_log", [])
        log.insert(0, {"kind": kind, "at": round(at), "db": round(level) if level is not None else None,
                       "limit": round(limit)})
        del log[8:]

    async def _apply(self, area: str, level: float | None, limit: float, held_s: Any, todo: list) -> None:
        from .rental_display import build_warning_template, build_welcome_template
        cfg = self.store.get_config(area) or {}
        for rt, on in todo:
            try:
                if on:
                    blocks = build_warning_template("noise", level if level is not None else limit, limit, cfg, held_s)
                    await asyncio.wait_for(rt.async_display(2, blocks, show=True, refresh=True, beeps=3), timeout=25)
                    now = time.time()
                    rt.meta["_warn_active"] = True
                    rt.meta["_warn_at"] = now
                    rt.meta.pop("_warn_cleared_at", None)
                    self._log_event(rt, "warn", now, level, limit)
                    rt.meta.pop("_warn_error", None)
                    _LOGGER.info("DS3604 noise auto-switch: %s → WARNING (%s dB ≥ %g)", area,
                                 round(level) if level is not None else "?", limit)
                else:
                    booking = self.store.booking_for(area)
                    blocks = build_welcome_template(booking, cfg)
                    await asyncio.wait_for(rt.async_display(1, blocks, show=True, refresh=True, only_changed=True), timeout=25)
                    now = time.time()
                    rt.meta["_warn_active"] = False
                    rt.meta["_warn_cleared_at"] = now
                    self._log_event(rt, "clear", now, level, limit)
                    rt.meta.pop("_warn_error", None)
                    _LOGGER.info("DS3604 noise auto-switch: %s → welcome (quiet)", area)
                rt._publish(time.time())
            except Exception as err:  # noqa: BLE001
                rt.meta["_warn_error"] = f"{type(err).__name__}: {err}"
                rt.meta["_warn_error_at"] = time.time()
                try:
                    rt._publish(time.time())
                except Exception:  # noqa: BLE001
                    pass
                _LOGGER.warning("DS3604 noise auto-switch: push failed for %s", area, exc_info=True)
