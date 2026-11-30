"""Watches each weather station (WS90) and fires the host-configured action when wind, gust or temperature
crosses a limit — turning on a siren, relay or light, and off again when it clears if auto-off is set. Hysteresis
stops it chattering around the limit. One controller per hub, driven off the shared WeatherSettingsStore."""
from __future__ import annotations

import logging
from typing import Any

from .const import DOMAIN
from .weather_settings import ACTION_OF, LIMITS

_LOGGER = logging.getLogger(__name__)

DEFAULT_HYST = 2.0
RECHECK_SECONDS = 120


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" or isinstance(v, bool) else float(v)
    except (TypeError, ValueError):
        return None


class WeatherController:
    def __init__(self, hass, store) -> None:
        self.hass = hass
        self.store = store
        self._unsub = None
        self._untimer = None
        self._map: dict[str, str] = {}          # weather entity_id -> deveui
        self._active: dict[str, bool] = {}        # f"{deveui}|{limit}" -> currently over

    def shutdown(self) -> None:
        for u in (self._unsub, self._untimer):
            if u:
                u()
        self._unsub = self._untimer = None

    def _weather_entities(self) -> dict[str, str]:
        out = {}
        for st in self.hass.states.async_all("sensor"):
            a = st.attributes
            if a.get("milesight_role") == "weather" and a.get("deveui"):
                out[a["deveui"]] = st.entity_id
        return out

    def reconfigure(self) -> None:
        from datetime import timedelta
        from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
        by_dev = self._weather_entities()
        self._map = {}
        for deveui, cfg in (self.store.all() or {}).items():
            if not any(k in cfg for k in LIMITS):
                continue
            eid = by_dev.get(deveui)
            if eid:
                self._map[eid] = deveui
        if self._unsub:
            self._unsub()
            self._unsub = None
        if self._untimer:
            self._untimer()
            self._untimer = None
        if self._map:
            self._unsub = async_track_state_change_event(self.hass, list(self._map), self._on_change)
            self._untimer = async_track_time_interval(self.hass, self._tick, timedelta(seconds=RECHECK_SECONDS))
            _LOGGER.info("Weather limit actions armed for: %s", ", ".join(self._map.values()))
            for eid in self._map:
                self._evaluate(eid)

    def _on_change(self, event) -> None:
        eid = event.data.get("entity_id")
        if eid in self._map:
            self._evaluate(eid)

    def _tick(self, _now) -> None:
        for eid in list(self._map):
            self._evaluate(eid)

    def _turn(self, service: str, target: str) -> None:
        self.hass.async_create_task(self.hass.services.async_call(
            "homeassistant", service, {"entity_id": target}))

    def _evaluate(self, eid: str) -> None:
        deveui = self._map.get(eid)
        st = self.hass.states.get(eid)
        if deveui is None or st is None:
            return
        cfg = self.store.get(deveui) or {}
        hy = _num(cfg.get("hysteresis")) or DEFAULT_HYST
        auto_off = bool(cfg.get("auto_off"))
        a = st.attributes
        for limit_key, (read_key, direction) in LIMITS.items():
            if limit_key not in cfg:
                continue
            limit = _num(cfg.get(limit_key))
            val = _num(a.get(read_key))
            if limit is None or val is None:
                continue
            akey = f"{deveui}|{limit_key}"
            prev = self._active.get(akey, False)
            if direction == "low":
                over = (val <= limit) if not prev else (val < limit + hy)
            else:
                over = (val >= limit) if not prev else (val > limit - hy)
            if over == prev:
                continue
            self._active[akey] = over
            target = cfg.get(ACTION_OF[limit_key])
            if not target:
                continue
            if over:
                self._turn("turn_on", target)
                _LOGGER.info("Weather action: %s %s=%s crossed %s → turn on %s", deveui, read_key, val, limit, target)
            elif auto_off:
                self._turn("turn_off", target)
                _LOGGER.info("Weather action: %s %s=%s back under %s → turn off %s", deveui, read_key, val, limit, target)
