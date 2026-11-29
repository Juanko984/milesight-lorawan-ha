"""Storage + WebSocket for DS3604 templates a host uploads from Milesight ToolBox. Stored per display DEVICE
(keyed by DevEUI) and per template slot (1 = welcome / normal, 2 = warning / alert), so the dashboard preview
can render each display with its real on-device geometry. Parsing is the pure ds3604_template.parse; this adds
the hub store and the composer card's get / set / clear commands."""
from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .ds3604_template import parse_ds3604_template


class DS3604TemplateStore:
    """Uploaded templates in one hub store: {deveui: {"1": geom, "2": geom}}."""

    def __init__(self, hass) -> None:
        from homeassistant.helpers.storage import Store
        from .const import STORAGE_VERSION
        self._store = Store(hass, STORAGE_VERSION, f"{DOMAIN}.ds3604_tpl")
        self._cfg: dict[str, dict] = {}

    async def async_load(self) -> None:
        self._cfg = (await self._store.async_load()) or {}

    async def _save(self) -> None:
        await self._store.async_save(self._cfg)

    def all(self) -> dict[str, dict]:
        return dict(self._cfg)

    def get(self, deveui: str) -> dict:
        return dict(self._cfg.get(deveui) or {})

    async def async_set(self, deveui: str, slot: int, raw: Any) -> dict:
        """Parse + store a template for one slot. Returns the normalised geometry. Raises ValueError on bad JSON."""
        deveui = (deveui or "").strip()
        if not deveui:
            raise ValueError("missing deveui")
        slot = 2 if int(slot) == 2 else 1
        geom = parse_ds3604_template(raw)
        self._cfg.setdefault(deveui, {})[str(slot)] = geom
        await self._save()
        return geom

    async def async_clear(self, deveui: str, slot: int) -> None:
        deveui = (deveui or "").strip()
        dev = self._cfg.get(deveui)
        if not dev:
            return
        dev.pop(str(2 if int(slot) == 2 else 1), None)
        if not dev:
            self._cfg.pop(deveui, None)
        await self._save()


def _store(hass: HomeAssistant):
    for hub in (hass.data.get(DOMAIN, {}).get("hubs") or {}).values():
        store = getattr(hub, "ds3604_tpl", None)
        if store is not None:
            return store
    return None


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/ds3604_tpl/get",
                                  vol.Optional("deveui"): str})
@websocket_api.async_response
async def ws_get(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_result(msg["id"], {"templates": {}})
        return
    if msg.get("deveui"):
        connection.send_result(msg["id"], {"deveui": msg["deveui"], "templates": store.get(msg["deveui"])})
    else:
        connection.send_result(msg["id"], {"templates": store.all()})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/ds3604_tpl/set",
                                  vol.Required("deveui"): str, vol.Required("slot"): int,
                                  vol.Required("template"): str})
@websocket_api.async_response
async def ws_set(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_error(msg["id"], "not_found", "No gateway is set up")
        return
    try:
        geom = await store.async_set(msg["deveui"], msg["slot"], msg["template"])
    except ValueError as exc:
        connection.send_error(msg["id"], "invalid_template", str(exc))
        return
    connection.send_result(msg["id"], {"ok": True, "deveui": msg["deveui"], "slot": msg["slot"], "geom": geom})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/ds3604_tpl/clear",
                                  vol.Required("deveui"): str, vol.Required("slot"): int})
@websocket_api.async_response
async def ws_clear(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is not None:
        await store.async_clear(msg["deveui"], msg["slot"])
    connection.send_result(msg["id"], {"ok": True})


DS3604_TPL_WS = (ws_get, ws_set, ws_clear)


def register(hass: HomeAssistant) -> None:
    for handler in DS3604_TPL_WS:
        websocket_api.async_register_command(hass, handler)
