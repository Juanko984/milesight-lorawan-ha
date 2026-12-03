"""WebSocket commands the sensor cards' limit gear uses to read and write per-reading limits. Backed by one
shared DeviceLimitStore on the hub; writing re-arms the controller and (for new readings) adds a number entity."""
from __future__ import annotations

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .const import DOMAIN


def _store(hass: HomeAssistant):
    for hub in (hass.data.get(DOMAIN, {}).get("hubs") or {}).values():
        store = getattr(hub, "device_limits", None)
        if store is not None:
            return store
    return None


def _reconfigure(hass: HomeAssistant) -> None:
    ctl = (hass.data.get(DOMAIN, {}) or {}).get("limits_ctl")
    if ctl is not None:
        try:
            ctl.reconfigure()
        except Exception:  # noqa: BLE001
            pass


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/device_limits/get", vol.Optional("deveui"): str})
@websocket_api.async_response
async def ws_get(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_result(msg["id"], {"limits": {}})
        return
    if msg.get("deveui"):
        connection.send_result(msg["id"], {"deveui": msg["deveui"], "limits": store.get(msg["deveui"])})
    else:
        connection.send_result(msg["id"], {"limits": store.all()})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/device_limits/set",
                                  vol.Required("deveui"): str, vol.Optional("limits"): dict})
@websocket_api.async_response
async def ws_set(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_error(msg["id"], "not_found", "No gateway is set up")
        return
    cfg = await store.async_set(msg["deveui"], msg.get("limits") or {})
    _reconfigure(hass)
    connection.send_result(msg["id"], {"ok": True, "deveui": msg["deveui"], "limits": cfg})


DEVICE_LIMITS_WS = (ws_get, ws_set)


def register(hass: HomeAssistant) -> None:
    for handler in DEVICE_LIMITS_WS:
        websocket_api.async_register_command(hass, handler)
