"""Generic DS3604 auto-switch: flip any e-ink display between its Template 1 (normal) and Template 2 (alert)
when a chosen sensor crosses a threshold — e.g. CO₂ over 1000 ppm in a meeting room, occupancy over a limit,
or noise too loud in a quiet zone. Unlike the short-stay rental (which rebuilds the card content), the alert
content is whatever the host authored in Template 2 with the composer; this just switches templates + beeps.

Config is per display DEVICE (keyed by DevEUI) so it works for any DS3604 on any dashboard. Pure validation
(clean_display_auto) is unit-tested; the Store wrapper is exercised by the stubbed runtime test.
"""
from __future__ import annotations

from typing import Any


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" or isinstance(v, bool) else float(v)
    except (TypeError, ValueError):
        return None


def clean_display_auto(raw: Any) -> dict | None:
    """Validate the per-display auto-switch settings from the composer card."""
    if not isinstance(raw, dict):
        return None
    out: dict[str, Any] = {}
    src = raw.get("source")
    if isinstance(src, str) and src.strip():
        out["source"] = src.strip()[:120]
    thr = _num(raw.get("threshold"))
    if thr is not None:
        out["threshold"] = thr
    if not out:                               # nothing meaningful (no source, no threshold) → don't store a bare config
        return None
    out["direction"] = "below" if raw.get("direction") == "below" else "above"
    hy = _num(raw.get("hysteresis"))
    if hy is not None and hy >= 0:
        out["hysteresis"] = hy
    b = raw.get("beeps")
    if isinstance(b, (int, float)) and not isinstance(b, bool) and 0 <= int(b) <= 10:
        out["beeps"] = int(b)
    for k in ("normal_t", "alert_t"):
        if raw.get(k) in (1, 2):
            out[k] = int(raw[k])
    if raw.get("label"):
        out["label"] = str(raw["label"]).strip()[:40]
    out["enabled"] = 1 if raw.get("enabled") else None
    return {k: v for k, v in out.items() if v is not None} or None


class DisplayAutoStore:
    """All DS3604 auto-switch configs in one hub store, keyed by DevEUI."""

    def __init__(self, hass) -> None:
        from homeassistant.helpers.storage import Store
        from .const import DOMAIN, STORAGE_VERSION
        self._store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.display_auto")
        self._cfg: dict[str, dict] = {}

    async def async_load(self) -> None:
        self._cfg = (await self._store.async_load()) or {}

    async def _save(self) -> None:
        await self._store.async_save(self._cfg)

    def all(self) -> dict[str, dict]:
        return dict(self._cfg)

    def get(self, deveui: str) -> dict | None:
        return self._cfg.get(deveui)

    async def async_set(self, deveui: str, raw: Any) -> dict | None:
        deveui = (deveui or "").strip()
        if not deveui:
            return None
        cfg = clean_display_auto(raw)
        if cfg is None:
            self._cfg.pop(deveui, None)
        else:
            self._cfg[deveui] = cfg
        await self._save()
        return cfg
