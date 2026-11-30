"""WebSocket commands the weather card uses to read and write per-station limit settings (wind / gust / temp
limits, their action entities, auto-off). Backed by one shared WeatherSettingsStore on the hub."""
from __future__ import annotations

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .const import DOMAIN


def _store(hass: HomeAssistant):
    for hub in (hass.data.get(DOMAIN, {}).get("hubs") or {}).values():
        store = getattr(hub, "weather_settings", None)
        if store is not None:
            return store
    return None


def _reconfigure(hass: HomeAssistant) -> None:
    ctl = (hass.data.get(DOMAIN, {}) or {}).get("weather_ctl")
    if ctl is not None:
        try:
            ctl.reconfigure()
        except Exception:  # noqa: BLE001
            pass


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/weather_settings/get", vol.Optional("deveui"): str})
@websocket_api.async_response
async def ws_get(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_result(msg["id"], {"settings": {}})
        return
    if msg.get("deveui"):
        connection.send_result(msg["id"], {"deveui": msg["deveui"], "settings": store.get(msg["deveui"])})
    else:
        connection.send_result(msg["id"], {"settings": store.all()})


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/weather_settings/set",
                                  vol.Required("deveui"): str, vol.Optional("settings"): dict})
@websocket_api.async_response
async def ws_set(hass: HomeAssistant, connection, msg: dict) -> None:
    store = _store(hass)
    if store is None:
        connection.send_error(msg["id"], "not_found", "No gateway is set up")
        return
    cfg = await store.async_set(msg["deveui"], msg.get("settings") or {})
    _reconfigure(hass)
    connection.send_result(msg["id"], {"ok": True, "deveui": msg["deveui"], "settings": cfg})


WEATHER_WS = (ws_get, ws_set)


def register(hass: HomeAssistant) -> None:
    for handler in WEATHER_WS:
        websocket_api.async_register_command(hass, handler)
