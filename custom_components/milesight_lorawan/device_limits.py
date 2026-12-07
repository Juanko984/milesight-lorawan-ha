"""Generic per-device reading limits — the weather-card pattern for every sensor widget.

For any numeric reading on a device (CO₂, a tank level, a fridge temperature, noise …) the host can set a
limit that colours and animates the card when crossed and, optionally, turns on a siren / relay / light
(with auto-off). The limit value is also exposed as a Home Assistant *number* entity (number platform), so
blueprints and automations can reference it directly — change it on the widget and the automation follows.

Config, per device (keyed by DevEUI), per reading key::

    { "co2": {"limit": 1000, "direction": "above", "action": "switch.fan",
              "auto_off": true, "hysteresis": 50, "unit": "ppm", "label": "CO₂"} }

Pure validation (clean_device_limits / clean_one) is unit-tested; the Store wrapper is hub-backed JSON.
"""
from __future__ import annotations

from typing import Any

DIRECTIONS = ("above", "below")


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" or isinstance(v, bool) else float(v)
    except (TypeError, ValueError):
        return None


def clean_one(raw: Any) -> dict | None:
    """One reading's limit config. Needs a numeric limit to be worth storing; action/unit/label are optional."""
    if not isinstance(raw, dict):
        return None
    limit = _num(raw.get("limit"))
    if limit is None:
        return None
    out: dict[str, Any] = {"limit": limit,
                           "direction": "below" if raw.get("direction") == "below" else "above"}
    act = raw.get("action")
    if isinstance(act, str) and act.strip():
        out["action"] = act.strip()[:255]
    notify = raw.get("notify")
    if isinstance(notify, str) and notify.strip():
        out["notify"] = notify.strip()[:255]           # "persistent", "oncall", or a "notify.<service>" target
    if raw.get("auto_off"):
        out["auto_off"] = True
    hy = _num(raw.get("hysteresis"))
    if hy is not None and hy >= 0:
        out["hysteresis"] = hy
    for k in ("unit", "label"):
        if isinstance(raw.get(k), str) and raw[k].strip():
            out[k] = raw[k].strip()[:32]
    return out


def clean_device_limits(raw: Any) -> dict | None:
    """A whole device's {reading_key: config}. Drops readings with no usable limit."""
    if not isinstance(raw, dict):
        return None
    out = {}
    for key, cfg in raw.items():
        if not isinstance(key, str) or not key.strip():
            continue
        c = clean_one(cfg)
        if c is not None:
            out[key.strip()[:48]] = c
    return out or None


class DeviceLimitStore:
    """All device reading-limits in one hub store, keyed by DevEUI."""

    def __init__(self, hass) -> None:
        from homeassistant.helpers.storage import Store
        from .const import DOMAIN, STORAGE_VERSION
        self.hass = hass
        self._store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.device_limits")
        self._cfg: dict[str, dict] = {}
        self._listeners: list = []          # called (deveui, reading_key) when a limit is added, for dynamic entities

    async def async_load(self) -> None:
        self._cfg = (await self._store.async_load()) or {}

    async def _save(self) -> None:
        await self._store.async_save(self._cfg)

    def add_listener(self, cb) -> None:
        self._listeners.append(cb)

    def all(self) -> dict[str, dict]:
        return dict(self._cfg)

    def get(self, deveui: str) -> dict:
        return dict(self._cfg.get(deveui) or {})

    def one(self, deveui: str, key: str) -> dict | None:
        c = (self._cfg.get(deveui) or {}).get(key)
        return dict(c) if c else None

    async def async_set(self, deveui: str, raw: Any) -> dict | None:
        """Replace a device's whole limit set (from the card gear)."""
        deveui = (deveui or "").strip()
        if not deveui:
            return None
        before = set((self._cfg.get(deveui) or {}).keys())
        cfg = clean_device_limits(raw)
        if cfg is None:
            self._cfg.pop(deveui, None)
        else:
            self._cfg[deveui] = cfg
        await self._save()
        for key in (set((cfg or {}).keys()) - before):          # newly-added readings → create their number entity
            for cb in self._listeners:
                cb(deveui, key)
        return cfg

    async def async_set_limit(self, deveui: str, key: str, limit: float | None) -> None:
        """Set just one reading's limit value (used by the number entity's set_value)."""
        deveui = (deveui or "").strip()
        if not deveui or not key:
            return
        dev = self._cfg.setdefault(deveui, {})
        if limit is None:
            dev.pop(key, None)
            if not dev:
                self._cfg.pop(deveui, None)
        else:
            cur = dev.get(key) or {}
            cur["limit"] = float(limit)
            cur.setdefault("direction", "above")
            dev[key] = cur
        await self._save()
