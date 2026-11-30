"""Per-button actions for WS scene panels (WS101 / WS136 / WS156): map each button + press type
(short / double / long) to a Home Assistant entity that is turned on when that press arrives.

The WS156's e-ink labels cannot be changed over LoRaWAN (Milesight sets those locally via ToolBox + NFC), so
this is purely the *action* side: the panel uplinks a press, and the integration fires the mapped scene / script /
switch. Pure validation (clean_scene_actions) is unit-tested; the Store wrapper is a thin hub-backed JSON store,
and runtime._run_scene_action does the lookup + homeassistant.turn_on when a press fires.

Config shape, per device (keyed by DevEUI):
    { "button_1": {"short_press": "script.kitchen", "long_press": "scene.movie"}, "button_2": {...}, ... }
"""
from __future__ import annotations

from typing import Any

EVENT_TYPES = ("short_press", "double_press", "long_press", "press", "single_click", "double_click")


def clean_scene_actions(raw: Any) -> dict | None:
    """Keep only {button_key: {event_type: entity_id}} with real buttons, known events and non-empty targets."""
    if not isinstance(raw, dict):
        return None
    out: dict[str, dict] = {}
    for bkey, events in raw.items():
        if not isinstance(bkey, str) or not bkey.strip() or not isinstance(events, dict):
            continue
        keep: dict[str, str] = {}
        for ev, target in events.items():
            if ev in EVENT_TYPES and isinstance(target, str) and target.strip():
                keep[ev] = target.strip()[:255]
        if keep:
            out[bkey.strip()] = keep
    return out or None


class SceneActionStore:
    """All scene-panel button actions in one hub store, keyed by DevEUI."""

    def __init__(self, hass) -> None:
        from homeassistant.helpers.storage import Store
        from .const import DOMAIN, STORAGE_VERSION
        self._store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.scene_actions")
        self._cfg: dict[str, dict] = {}

    async def async_load(self) -> None:
        self._cfg = (await self._store.async_load()) or {}

    async def _save(self) -> None:
        await self._store.async_save(self._cfg)

    def all(self) -> dict[str, dict]:
        return dict(self._cfg)

    def get(self, deveui: str) -> dict:
        return dict(self._cfg.get(deveui) or {})

    def action_for(self, deveui: str, button: str, event_type: str) -> str | None:
        return ((self._cfg.get(deveui) or {}).get(button) or {}).get(event_type)

    async def async_set(self, deveui: str, raw: Any) -> dict | None:
        deveui = (deveui or "").strip()
        if not deveui:
            return None
        cfg = clean_scene_actions(raw)
        if cfg is None:
            self._cfg.pop(deveui, None)
        else:
            self._cfg[deveui] = cfg
        await self._save()
        return cfg
