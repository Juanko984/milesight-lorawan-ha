"""Watches every device that has reading-limits set and fires the configured action (turn a siren / relay /
light on, and off again when it clears if auto-off is set) when a reading crosses its limit. It also marks the
crossing on the device role (meta `_limit_over`) so the card can colour and animate the reading. Hysteresis
stops it chattering. One controller per hub, driven off the shared DeviceLimitStore.

A reading's live value is read from the device runtime's `values` (the same decoded values the role uses), so
this works for any sensor without needing a separate entity per reading."""
from __future__ import annotations

import logging
from typing import Any

from .const import CONF_ENTRY_TYPE, DOMAIN, ENTRY_TYPE_DEVICE

_LOGGER = logging.getLogger(__name__)

DEFAULT_HYST = 0.0
RECHECK_SECONDS = 120


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" or isinstance(v, bool) else float(v)
    except (TypeError, ValueError):
        return None


class DeviceLimitController:
    def __init__(self, hass, store) -> None:
        self.hass = hass
        self.store = store
        self._untimer = None
        self._active: dict[str, bool] = {}       # f"{deveui}|{key}" -> currently over

    def shutdown(self) -> None:
        if self._untimer:
            self._untimer()
            self._untimer = None

    def _runtime(self, deveui: str):
        for e in self.hass.config_entries.async_entries(DOMAIN):
            if e.data.get(CONF_ENTRY_TYPE) != ENTRY_TYPE_DEVICE:
                continue
            rt = getattr(e, "runtime_data", None)
            if rt is not None and getattr(rt, "deveui", None) == deveui:
                return rt
        return None

    def reconfigure(self) -> None:
        from datetime import timedelta
        from homeassistant.helpers.event import async_track_time_interval
        if self._untimer is None:
            self._untimer = async_track_time_interval(self.hass, self._tick, timedelta(seconds=RECHECK_SECONDS))
        self.evaluate_all()

    def _tick(self, _now) -> None:
        self.evaluate_all()

    def evaluate_all(self) -> None:
        for deveui in list(self.store.all().keys()):
            self.evaluate(deveui)

    def _turn(self, service: str, target: str) -> None:
        self.hass.async_create_task(self.hass.services.async_call(
            "homeassistant", service, {"entity_id": target}))

    def evaluate(self, deveui: str, publish: bool = True) -> None:
        """Re-check every limit on one device against the runtime's current values. Called from the device's own
        uplink handler (publish=False — the uplink publishes anyway) and from the timer / config change (publish=True)."""
        cfg = self.store.get(deveui)
        if not cfg:
            return
        rt = self._runtime(deveui)
        if rt is None:
            return
        values = getattr(rt, "values", {}) or {}
        over_now: dict[str, bool] = {}
        for key, c in cfg.items():
            limit = _num(c.get("limit"))
            val = _num(values.get(key))
            if limit is None or val is None:
                continue
            hy = _num(c.get("hysteresis")) or DEFAULT_HYST
            akey = f"{deveui}|{key}"
            prev = self._active.get(akey, False)
            if c.get("direction") == "below":
                over = (val <= limit) if not prev else (val < limit + hy)
            else:
                over = (val >= limit) if not prev else (val > limit - hy)
            over_now[key] = over
            if over != prev:
                self._active[akey] = over
                target = c.get("action")
                if target:
                    if over:
                        self._turn("turn_on", target)
                        _LOGGER.info("Limit action: %s %s=%s crossed %s → turn on %s", deveui, key, val, limit, target)
                    elif c.get("auto_off"):
                        self._turn("turn_off", target)
        # expose which readings are over on the role, for the card's colour / animation
        rt.meta["_limit_over"] = [k for k, v in over_now.items() if v]
        if publish:
            try:
                import time as _t
                rt._publish(_t.time())
            except Exception:  # noqa: BLE001
                pass
