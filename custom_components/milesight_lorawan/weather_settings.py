"""Per-weather-station settings: wind / gust / temperature limits that colour and animate the weather card, and
an optional action entity (siren, relay, light …) turned on when a limit is crossed — and off again when it
clears, if auto-off is on.

Pure validation (clean_weather_settings) is unit-tested; the Store wrapper is a thin hub-backed JSON store keyed
by DevEUI, and weather_ctl.WeatherController does the live threshold → homeassistant.turn_on / turn_off.
"""
from __future__ import annotations

from typing import Any

# limit -> (reading key on the weather entity, direction) ; "high" fires when value >= limit, "low" when <= limit.
# light/lux is stored in lux (the card edits it in klx and converts), so it compares against the raw `light` value.
LIMITS = {
    "wind_limit": ("wind_speed", "high"),
    "gust_limit": ("gust", "high"),
    "temp_high": ("temperature", "high"),
    "temp_low": ("temperature", "low"),
    "pressure_low": ("pressure", "low"),
    "uv_limit": ("uvi", "high"),
    "lux_limit": ("light", "high"),
}
ACTION_OF = {"wind_limit": "wind_action", "gust_limit": "gust_action",
             "temp_high": "temp_high_action", "temp_low": "temp_low_action",
             "pressure_low": "pressure_action", "uv_limit": "uv_action", "lux_limit": "lux_action"}


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" or isinstance(v, bool) else float(v)
    except (TypeError, ValueError):
        return None


def clean_weather_settings(raw: Any) -> dict | None:
    """Keep the numeric limits, their optional action entities, auto-off and hysteresis; drop blanks."""
    if not isinstance(raw, dict):
        return None
    out: dict[str, Any] = {}
    for k in LIMITS:
        v = _num(raw.get(k))
        if v is not None:
            out[k] = v
    for a in ACTION_OF.values():
        t = raw.get(a)
        if isinstance(t, str) and t.strip():
            out[a] = t.strip()[:255]
    if not any(k in out for k in LIMITS):            # no limits set → nothing to store (actions alone do nothing)
        return None
    notify = raw.get("notify")
    if isinstance(notify, str) and notify.strip():
        out["notify"] = notify.strip()[:255]         # "persistent", "oncall", or a "notify.<service>" target
    if raw.get("auto_off"):
        out["auto_off"] = True
    hy = _num(raw.get("hysteresis"))
    if hy is not None and hy >= 0:
        out["hysteresis"] = hy
    return out


class WeatherSettingsStore:
    """All weather-station limit settings in one hub store, keyed by DevEUI."""

    def __init__(self, hass) -> None:
        from homeassistant.helpers.storage import Store
        from .const import DOMAIN, STORAGE_VERSION
        self._store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.weather_settings")
        self._cfg: dict[str, dict] = {}

    async def async_load(self) -> None:
        self._cfg = (await self._store.async_load()) or {}

    async def _save(self) -> None:
        await self._store.async_save(self._cfg)

    def all(self) -> dict[str, dict]:
        return dict(self._cfg)

    def get(self, deveui: str) -> dict:
        return dict(self._cfg.get(deveui) or {})

    async def async_set(self, deveui: str, raw: Any) -> dict | None:
        deveui = (deveui or "").strip()
        if not deveui:
            return None
        cfg = clean_weather_settings(raw)
        if cfg is None:
            self._cfg.pop(deveui, None)
        else:
            self._cfg[deveui] = cfg
        await self._save()
        return cfg
