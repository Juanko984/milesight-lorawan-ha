"""Watches every device that has reading-limits set and fires the configured action (turn a siren / relay /
light on, and off again when it clears if auto-off is set) when a reading crosses its limit. It also marks the
crossing on the device role (meta `_limit_over`) so the card can colour and animate the reading. Hysteresis
stops it chattering. One controller per hub, driven off the shared DeviceLimitStore.

A reading's live value is read from the device runtime's `values` (the same decoded values the role uses), so
this works for any sensor without needing a separate entity per reading."""
from __future__ import annotations

import logging
from typing import Any

from .const import CONF_ENTRY_TYPE, DOMAIN, ENTRY_TYPE_DEVICE

_LOGGER = logging.getLogger(__name__)

DEFAULT_HYST = 0.0
RECHECK_SECONDS = 120


def _num(v: Any) -> float | None:
    try:
        return None if v is None or v == "" or isinstance(v, bool) else float(v)
    except (TypeError, ValueError):
        return None


class DeviceLimitController:
    def __init__(self, hass, store) -> None:
        self.hass = hass
        self.store = store
        self._untimer = None
        self._active: dict[str, bool] = {}       # f"{deveui}|{key}" -> currently over

    def shutdown(self) -> None:
        if self._untimer:
            self._untimer()
            self._untimer = None

    def _runtime(self, deveui: str):
        for e in self.hass.config_entries.async_entries(DOMAIN):
            if e.data.get(CONF_ENTRY_TYPE) != ENTRY_TYPE_DEVICE:
                continue
            rt = getattr(e, "runtime_data", None)
            if rt is not None and getattr(rt, "deveui", None) == deveui:
                return rt
        return None

    def reconfigure(self) -> None:
        from datetime import timedelta
        from homeassistant.helpers.event import async_track_time_interval
        if self._untimer is None:
            self._untimer = async_track_time_interval(self.hass, self._tick, timedelta(seconds=RECHECK_SECONDS))
        self.evaluate_all()

    def _tick(self, _now) -> None:
        self.evaluate_all()

    def evaluate_all(self) -> None:
        for deveui in list(self.store.all().keys()):
            self.evaluate(deveui)

    def _turn(self, service: str, target: str) -> None:
        self.hass.async_create_task(self.hass.services.async_call(
            "homeassistant", service, {"entity_id": target}))

    def _oncall_targets(self) -> list[str]:
        """The notify targets of whoever is on call right now, from the gateway's alert rota (or its primary)."""
        from datetime import datetime
        now = datetime.now().astimezone()
        for hub in (self.hass.data.get(DOMAIN, {}).get("hubs") or {}).values():
            mgr = getattr(hub, "alerts", None)
            cfg = getattr(mgr, "cfg", None)
            if cfg is not None and getattr(cfg, "enabled", False):
                try:
                    return list(cfg.first_line(now))
                except Exception:  # noqa: BLE001
                    pass
        return []

    def _notify(self, rt, key: str, c: dict, val: float, limit: float) -> None:
        """Send the configured notification when a reading crosses: a persistent notice, the on-call person, or a
        chosen notify.<service>. Fires only on the crossing (not every uplink), alongside any turn-on action."""
        target = c.get("notify")
        if not target:
            return
        device = getattr(getattr(rt, "entry", None), "title", None) or getattr(rt, "deveui", "device")
        label = c.get("label") or key
        unit = c.get("unit") or ""
        word = "under" if c.get("direction") == "below" else "over"
        vtxt = (f"{val:.1f}".rstrip("0").rstrip(".")) if isinstance(val, float) else str(val)
        ltxt = (f"{limit:.1f}".rstrip("0").rstrip(".")) if isinstance(limit, float) else str(limit)
        message = f"{device}: {label} {vtxt}{unit} is {word} the {ltxt}{unit} limit."
        title = f"Milesight · {device}"
        if target == "persistent":
            from homeassistant.components import persistent_notification
            persistent_notification.async_create(self.hass, message, title=title,
                                                 notification_id=f"{DOMAIN}_limit_{rt.deveui}_{key}")
            return
        targets = self._oncall_targets() if target == "oncall" else [target]
        for tgt in targets:
            svc = tgt.split(".", 1)[1] if tgt.startswith("notify.") else tgt
            self.hass.async_create_task(self.hass.services.async_call(
                "notify", svc, {"title": title, "message": message}))
        if target == "oncall" and not targets:          # nobody on call → fall back to a persistent notice
            from homeassistant.components import persistent_notification
            persistent_notification.async_create(self.hass, message + " (no one is on call)", title=title,
                                                 notification_id=f"{DOMAIN}_limit_{rt.deveui}_{key}")

    def evaluate(self, deveui: str, publish: bool = True) -> None:
        """Re-check every limit on one device against the runtime's current values. Called from the device's own
        uplink handler (publish=False — the uplink publishes anyway) and from the timer / config change (publish=True)."""
        cfg = self.store.get(deveui)
        if not cfg:
            return
        rt = self._runtime(deveui)
        if rt is None:
            return
        values = getattr(rt, "values", {}) or {}
        over_now: dict[str, bool] = {}
        for key, c in cfg.items():
            limit = _num(c.get("limit"))
            val = _num(values.get(key))
            if limit is None or val is None:
                continue
            hy = _num(c.get("hysteresis")) or DEFAULT_HYST
            akey = f"{deveui}|{key}"
            prev = self._active.get(akey, False)
            if c.get("direction") == "below":
                over = (val <= limit) if not prev else (val < limit + hy)
            else:
                over = (val >= limit) if not prev else (val > limit - hy)
            over_now[key] = over
            if over != prev:
                self._active[akey] = over
                target = c.get("action")
                if target:
                    if over:
                        self._turn("turn_on", target)
                        _LOGGER.info("Limit action: %s %s=%s crossed %s → turn on %s", deveui, key, val, limit, target)
                    elif c.get("auto_off"):
                        self._turn("turn_off", target)
                if over and c.get("notify"):                   # notify on the crossing (not on clear)
                    try:
                        self._notify(rt, key, c, val, limit)
                    except Exception:  # noqa: BLE001
                        _LOGGER.debug("limit notify failed for %s %s", deveui, key, exc_info=True)
        # expose which readings are over on the role, for the card's colour / animation
        rt.meta["_limit_over"] = [k for k, v in over_now.items() if v]
        if publish:
            try:
                import time as _t
                rt._publish(_t.time())
            except Exception:  # noqa: BLE001
                pass
