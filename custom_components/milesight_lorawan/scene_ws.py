"""WebSocket commands the Scene-buttons card uses to read and write per-button actions for WS scene panels
(WS101 / WS136 / WS156). Backed by one shared SceneActionStore on the hub."""
from __future__ import annotations

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .const import DOMAIN


def _store(hass: HomeAssistant):
    for hub in (hass.data.get(DOMAIN, {}).get("hubs") or {}).values():
        store = getattr(hub, "scene_actions", None)
        if store is not None:
            return store
    return None


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/scene_actions/get", vol.Optional("deveui"): str})
@websocket_api.async_response
async def ws_get(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_result(msg["id"], {"actions": {}})
        return
    if msg.get("deveui"):
        connection.send_result(msg["id"], {"deveui": msg["deveui"], "actions": store.get(msg["deveui"])})
    else:
        connection.send_result(msg["id"], {"actions": store.all()})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/scene_actions/set",
                                  vol.Required("deveui"): str, vol.Optional("actions"): dict})
@websocket_api.async_response
async def ws_set(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_error(msg["id"], "not_found", "No gateway is set up")
        return
    cfg = await store.async_set(msg["deveui"], msg.get("actions") or {})
    connection.send_result(msg["id"], {"ok": True, "deveui": msg["deveui"], "actions": cfg})


SCENE_WS = (ws_get, ws_set)


def register(hass: HomeAssistant) -> None:
    for handler in SCENE_WS:
        websocket_api.async_register_command(hass, handler)
