"""WebSocket commands the DS3604 composer card uses to read and write the per-display auto-switch settings
(switch Template 1 ↔ Template 2 when a chosen sensor crosses a threshold). Backed by one shared DisplayAutoStore
on the hub."""
from __future__ import annotations

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .const import DOMAIN


def _store(hass: HomeAssistant):
    for hub in (hass.data.get(DOMAIN, {}).get("hubs") or {}).values():
        store = getattr(hub, "display_auto", None)
        if store is not None:
            return store
    return None


def _reconfigure(hass: HomeAssistant) -> None:
    ctl = (hass.data.get(DOMAIN, {}) or {}).get("display_ctl")
    if ctl is not None:
        try:
            ctl.reconfigure()
        except Exception:  # noqa: BLE001
            pass


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/display_auto/list"})
@websocket_api.async_response
async def ws_list(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    connection.send_result(msg["id"], {"configs": store.all() if store else {}})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/display_auto/set",
                                  vol.Required("deveui"): str, vol.Optional("config"): dict})
@websocket_api.async_response
async def ws_set(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_error(msg["id"], "not_found", "No gateway is set up")
        return
    cfg = await store.async_set(msg["deveui"], msg.get("config") or {})
    _reconfigure(hass)
    connection.send_result(msg["id"], {"ok": True, "deveui": msg["deveui"], "config": cfg})


DISPLAY_WS = (ws_list, ws_set)


def register(hass: HomeAssistant) -> None:
    for handler in DISPLAY_WS:
        websocket_api.async_register_command(hass, handler)
