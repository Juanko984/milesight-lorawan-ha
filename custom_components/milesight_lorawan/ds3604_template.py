"""Parse a DS3604 display template exported from Milesight ToolBox (the .json file) into the geometry the
dashboard preview renders from, so the on-screen preview is WYSIWYG against the real device instead of our
hand-estimated layout.

The device template's text elements are numbered by `id` (0..9). We key each to ``text_<id+1>`` — exactly the
slot convention the runtime already fills (``build_welcome_template``: text_1 = Welcome, text_2 = property …),
so an uploaded template lines its boxes up with the content we push, element for element. The first QR element
becomes ``__qr``.

Colours on the 3-colour (black / white / red) panel: 0 = white, 1 = black, 2 = red. Alignment: 0 = left,
1 = centre, 2 = right. A block is treated as bold when the device uses the heavier face (font_type 1) or the
bold style flag (style 1), and as multi-line when its box is tall enough for more than one row.

Pure and dependency-free (no Home Assistant imports) so it is unit-tested directly; the Store wrapper and the
WebSocket layer live in ds3604_tpl.py.
"""
from __future__ import annotations

import json
from typing import Any

# Panel is 400×300. Keep these as the fallback canvas if a template omits the full-screen image element.
DS3604_W = 400
DS3604_H = 300
MAX_TEXTS = 10                       # text_1 … text_10
_COLORS = {0, 1, 2}                  # white / black / red; anything else falls back on the render side


def _int(v: Any, default: int = 0) -> int:
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def _common_box(common: dict) -> dict:
    """Pull the shared geometry (position, alignment, colours) off an element's ``common`` block."""
    x = _int(common.get("startx"))
    y = _int(common.get("starty"))
    x2 = _int(common.get("endx"))
    y2 = _int(common.get("endy"))
    w = max(0, x2 - x)
    hgt = max(0, y2 - y)
    fg = _int(common.get("fg_color"), 1)
    bg = _int(common.get("bg_color"), 0)
    return {
        "x": x, "y": y, "w": w, "h": hgt,
        "align": _int(common.get("horizon_align")),
        "valign": _int(common.get("vertical_align")),
        "fg": fg if fg in _COLORS else 1,
        "bg": bg,
    }


def parse_ds3604_template(data: Any) -> dict:
    """Return a normalised, JSON-serialisable template, or raise ValueError if it is not a DS3604 export.

    Shape::

        {
          "model": "DS3604", "w": 400, "h": 300,
          "geom":  [ {key, x, y, w, h, size, fg, bg, align, bold, multi}, …, {key:"__qr", x, y, w, h} ],
          "slots": [ {key:"text_1", default:"Welcome, Guest!"}, … ],   # for labelling the editor fields
        }
    """
    if isinstance(data, (str, bytes, bytearray)):
        try:
            data = json.loads(data)
        except (ValueError, TypeError) as exc:
            raise ValueError("not valid JSON") from exc
    if not isinstance(data, dict):
        raise ValueError("template must be a JSON object")
    model = str(data.get("model") or "").strip()
    if model and model.upper() != "DS3604":
        raise ValueError(f"not a DS3604 template (model={model!r})")

    texts = data.get("text")
    if not isinstance(texts, list) or not texts:
        raise ValueError("template has no text elements")

    # Canvas size from the full-screen background image element, if present; else the panel default.
    w, hgt = DS3604_W, DS3604_H
    for img in (data.get("image") or []):
        c = (img or {}).get("common") or {}
        iw, ih = _int(c.get("endx")), _int(c.get("endy"))
        if iw > 0 and ih > 0:
            w, hgt = iw, ih
            break

    geom: list[dict] = []
    slots: list[dict] = []
    for el in texts:
        if not isinstance(el, dict):
            continue
        common = el.get("common") or {}
        if common.get("enable") is False:
            continue
        idx = _int(el.get("id"))
        if idx < 0 or idx >= MAX_TEXTS:
            continue
        box = _common_box(common)
        if box["w"] <= 0 or box["h"] <= 0:
            continue
        spec = el.get("specific") or {}
        size = _int(spec.get("font_size"), 20) or 20
        font_type = _int(spec.get("font_type"))
        style = _int(spec.get("style"))
        key = f"text_{idx + 1}"
        geom.append({
            "key": key, "x": box["x"], "y": box["y"], "w": box["w"], "h": box["h"],
            "size": size, "fg": box["fg"], "bg": (box["bg"] if box["bg"] in _COLORS and box["bg"] != 0 else None),
            "align": box["align"], "bold": bool(style == 1 or font_type == 1),
            "multi": box["h"] >= size * 2.2,       # a box tall enough for two+ rows wraps (house rules, messages)
        })
        slots.append({"key": key, "default": str(spec.get("text") or "")})

    if not geom:
        raise ValueError("template has no usable text elements")

    for qr in (data.get("qrcode") or []):
        if not isinstance(qr, dict):
            continue
        common = qr.get("common") or {}
        if common.get("enable") is False:
            continue
        box = _common_box(common)
        if box["w"] <= 0 or box["h"] <= 0:
            continue
        geom.append({"key": "__qr", "x": box["x"], "y": box["y"], "w": box["w"], "h": box["h"]})
        break                                        # one QR block is all the preview draws

    geom.sort(key=lambda g: (g["key"] == "__qr", g.get("y", 0), g.get("x", 0)))
    slots.sort(key=lambda s: int(s["key"].split("_")[1]))
    return {"model": "DS3604", "w": w, "h": hgt, "geom": geom, "slots": slots}
