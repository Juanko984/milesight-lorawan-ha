/*! Milesight LoRaWAN — self-contained Lovelace cards (no external dependencies).
 *  Cards: milesight-gateway-card, milesight-device-card, milesight-trend-card, milesight-trendline-card, milesight-level-card.
 *  Colours come from the Home Assistant theme (CSS custom properties) so the cards match the user's
 *  dashboard in both light and dark mode; status colours are always paired with an icon + label. */
(function () {
  "use strict";
  if (window.__milesightCardsLoaded) return;
  window.__milesightCardsLoaded = true;

  // ---------------------------------------------------------------- helpers
  const h = (tag, props, kids) => {
    const el = document.createElement(tag);
    if (props) for (const k in props) {
      if (k === "style" && typeof props[k] === "object") Object.assign(el.style, props[k]);
      else if (k === "class") el.className = props[k];
      else if (k in el || k.startsWith("on")) el[k] = props[k];
      else el.setAttribute(k, props[k]);
    }
    for (const c of [].concat(kids || [])) if (c != null) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    return el;
  };
  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const esc = (s) => String(s == null ? "" : s);

  // friendly label for a notify target: "notify.persistent_notification" → "Platform only",
  // "notify.mobile_app_juan" / "mobile_app_juan" → "Juan", anything else → its trailing name.
  function prettyTarget(t) {
    let s = String(t == null ? "" : t).trim().replace(/^notify\./, "");
    if (!s) return "";
    if (s === "persistent_notification") return "Platform only";
    if (s.startsWith("mobile_app_")) s = s.slice("mobile_app_".length);
    return s;
  }
  const prettyTargets = (arr) => (arr || []).map(prettyTarget).filter(Boolean);

  function ago(iso) {
    if (!iso) return "—";
    const t = typeof iso === "number" ? iso : Date.parse(iso);
    if (!Number.isFinite(t)) return "—";
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return `${Math.round(s)}s ago`;
    if (s < 3600) return `${Math.round(s / 60)}m ago`;
    if (s < 86400) return `${Math.round(s / 3600)}h ago`;
    return `${Math.round(s / 86400)}d ago`;
  }
  // "Last update": relative for the last day (scannable), then the date (for older entries)
  function fmtAgo(iso) {
    if (!iso) return "—";
    const t = typeof iso === "number" ? iso : Date.parse(iso);
    if (!Number.isFinite(t)) return "—";
    return (Date.now() - t) < 86400000 ? ago(iso) : fmtTime(iso);
  }

  // entities on the same device as `entityId`, so a card pointed at one sensor can find its siblings
  function siblings(hass, entityId) {
    try {
      const reg = hass.entities || {};
      const dev = reg[entityId] && reg[entityId].device_id;
      if (!dev) return [];
      return Object.keys(reg).filter((e) => reg[e].device_id === dev);
    } catch (e) { return []; }
  }
  function findSibling(hass, entityId, pred) {
    for (const e of siblings(hass, entityId)) {
      const st = hass.states[e];
      if (st && pred(e, st)) return e;
    }
    return null;
  }
  const byClass = (cls) => (e, st) => (st.attributes.device_class === cls);
  const byName = (re) => (e, st) => re.test(e) || re.test(String(st.attributes.friendly_name || ""));

  function fireMoreInfo(node, entityId) {
    if (!entityId) return;
    node.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  const BASE_CSS = `
    :host{--ms-good:var(--success-color,#2e7d32);--ms-warn:var(--warning-color,#e67e00);
      --ms-bad:var(--error-color,#c62828);--ms-accent:var(--primary-color,#1e88e5);
      --ms-ink:var(--primary-text-color,#111);--ms-ink2:var(--secondary-text-color,#666);
      --ms-line:var(--divider-color,rgba(127,127,127,.25));--ms-surface:var(--ha-card-background,var(--card-background-color,#fff));}
    ha-card{overflow:hidden;height:100%}
    .wrap{padding:14px 16px}
    .row{display:flex;align-items:center;gap:10px}
    .between{justify-content:space-between}
    .title{font-size:15px;font-weight:600;color:var(--ms-ink);margin:0}
    .sub{font-size:12px;color:var(--ms-ink2)}
    .muted{color:var(--ms-ink2)}
    .big{font-size:30px;font-weight:650;color:var(--ms-ink);line-height:1.05}
    .unit{font-size:14px;color:var(--ms-ink2);font-weight:500;margin-left:3px}
    .chip{display:inline-flex;align-items:center;gap:5px;font-size:12px;padding:2px 8px;border-radius:999px;
      border:1px solid var(--ms-line);color:var(--ms-ink2)}
    .dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto;background:var(--ms-ink2)}
    .grid{display:grid;gap:10px 14px}
    .click{cursor:pointer}
    svg{display:block}
    .lbl{font-size:11px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.04em}
    .val{font-size:15px;color:var(--ms-ink);font-weight:600}
    .es{display:flex;flex-direction:column;align-items:center;text-align:center;gap:7px;padding:26px 18px;color:var(--ms-ink2)}
    .es ha-icon{--mdc-icon-size:34px;color:var(--ms-ink2);opacity:.55}
    .es.warn ha-icon{color:var(--ms-warn);opacity:1}
    .es.ok ha-icon{color:var(--ms-good);opacity:1}
    .es .et{font-size:15px;font-weight:600;color:var(--ms-ink)}
    .es .eh{font-size:13px;max-width:340px;line-height:1.4}
    .es .ea{margin-top:4px;font:inherit;font-size:13px;color:var(--ms-accent);background:none;border:1px solid var(--ms-line);
      border-radius:9px;padding:7px 14px;cursor:pointer}
    .es .ea:hover{border-color:var(--ms-accent)}
    .warnbar{display:flex;align-items:center;gap:9px;margin-bottom:10px;padding:9px 12px;border-radius:9px;font-size:13px;
      background:color-mix(in srgb,var(--ms-bad) 11%,transparent);color:var(--ms-bad);box-shadow:inset 3px 0 0 var(--ms-bad)}
    .warnbar.warn{background:color-mix(in srgb,var(--ms-warn) 12%,transparent);color:var(--ms-warn);box-shadow:inset 3px 0 0 var(--ms-warn)}
    .msmold{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;border:1px solid var(--ms-line);color:var(--ms-ink2)}
    .msmold ha-icon{--mdc-icon-size:14px}
    .msmold.good{color:var(--ms-good);border-color:color-mix(in srgb,var(--ms-good) 40%,var(--ms-line))}
    .msmold.warn{color:var(--ms-warn);border-color:color-mix(in srgb,var(--ms-warn) 50%,var(--ms-line));background:color-mix(in srgb,var(--ms-warn) 8%,transparent)}
    .msmold.bad{color:var(--ms-bad);border-color:var(--ms-bad);background:color-mix(in srgb,var(--ms-bad) 10%,transparent)}
  `;
  function navigate(path) {
    history.pushState(null, "", path);
    window.dispatchEvent(new CustomEvent("location-changed", { bubbles: true, composed: true }));
  }
  // a compact mould-growth-risk badge from a role's `mold` field (set on env / air / workplace roles)
  function moldBadge(a) {
    const m = a && a.mold; if (!m) return null;
    const tone = m.index >= 3 ? "bad" : m.index >= 1 ? "warn" : "good";
    const txt = m.index === 0 ? "Mould risk: none" : "Mould risk · " + String(m.text).replace(/^Mold growth risk /, "");
    return h("span", { class: "msmold " + tone, title: String(m.text) + (m.weeks ? " (~" + m.weeks + " weeks)" : "") },
      [h("ha-icon", { icon: "mdi:biohazard" }), txt]);
  }
  function emptyState(o) {
    o = o || {};
    return h("div", { class: "es " + (o.tone || "") }, [
      o.icon ? h("ha-icon", { icon: o.icon }) : null,
      h("div", { class: "et" }, o.title || "Nothing here yet"),
      o.hint ? h("div", { class: "eh" }, o.hint) : null,
      o.action ? h("button", { class: "ea", onclick: o.action.onClick }, o.action.label) : null,
    ]);
  }
  // case-insensitive HA-area match. `want` may be one area, a comma-separated list (match any), or a
  // "*coop" wildcard that matches any area whose name contains that text (e.g. "Coop", "Chicken coop").
  function areaEq(have, want) {
    if (!want) return true;
    const h = String(have == null ? "" : have).trim().toLowerCase();
    return String(want).split(",").map((w) => w.trim().toLowerCase()).filter(Boolean).some((w) =>
      w.startsWith("*") ? h.includes(w.slice(1)) : h === w);
  }
  // purpose match: `want` is a comma/space-separated list of purpose keys (e.g. "coop_climate" or
  // "coop_drinker,coop_feeder"). A device's `purpose` attribute is its key. Empty want = no purpose constraint.
  function purposeList(want) {
    return String(want == null ? "" : want).split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  }
  function purposeEq(have, want) {
    const list = purposeList(want);
    if (!list.length) return true;
    return list.indexOf(String(have == null ? "" : have).trim().toLowerCase()) !== -1;
  }
  // a card can scope by area and/or purpose. A device belongs when it is in the given area OR has one of the given
  // purposes (union) — so the coop page can list devices set up either way. With neither set, everything matches.
  // a device's dashboard memberships (from models.device_tags), injected on every role; used by the `tag:` scope
  function tagEq(have, want) {
    const list = purposeList(want);
    if (!list.length) return true;
    const own = Array.isArray(have) ? have.map((t) => String(t).trim().toLowerCase()) : [];
    return list.some((w) => own.indexOf(w) !== -1);
  }
  function scopeMatch(cfg, a) {
    const hasA = !!cfg.area, hasP = !!cfg.purpose, hasT = !!cfg.tag;
    if (!hasA && !hasP && !hasT) return true;
    return (hasA && areaEq(a.area, cfg.area)) || (hasP && purposeEq(a.purpose, cfg.purpose)) || (hasT && tagEq(a.tags, cfg.tag));
  }
  // like scopeMatch, but a device also counts as in scope when it shares an area with another device whose purpose
  // matches the filter — so a thermostat in the rental's area shows even if its own purpose isn't in the scope list
  function scopeMatchArea(cfg, a, S) {
    if (scopeMatch(cfg, a)) return true;
    if (cfg && cfg.purpose && a && a.area && S) {
      for (const id in S) { const x = S[id].attributes; if (x && x.area && areaEq(x.area, a.area) && purposeEq(x.purpose, cfg.purpose)) return true; }
    }
    return false;
  }
  // normalise a preset's `empty` (string or object) into emptyState options
  function emptyOpts(empty, fallbackIcon) {
    if (!empty) return { icon: fallbackIcon, title: "Nothing here yet" };
    if (typeof empty === "string") return { icon: fallbackIcon, title: empty };
    return { icon: empty.icon || fallbackIcon, ...empty };
  }

  class Base extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._cfg = {}; }
    setConfig(cfg) { this._cfg = cfg || {}; this._lastSig = null; this._render(); }
    set hass(hass) {
      this._hass = hass;
      const sig = this._sig();                 // re-render only when a watched entity changed (keeps animations steady)
      if (sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _watch() { return this._cfg && this._cfg.entity ? [this._cfg.entity] : null; }
    _sig() {
      const ids = this._watch(); if (!ids || !this._hass) return null;
      return ids.map((id) => { const s = this._hass.states[id]; return s ? id + "=" + s.state + "@" + s.last_changed : id + "∅"; }).join("|");
    }
    getCardSize() { return 3; }
    _st(id) { return (this._hass && id && this._hass.states[id]) || null; }
    _card(body) {
      const style = h("style"); style.textContent = BASE_CSS + (this._css || "");
      if (this._cfg && this._cfg.bare) {                   // chrome-less: for nesting inside the device panel
        const wrap = h("div", { style: { display: "block" } }); wrap.appendChild(style); wrap.appendChild(body);
        this.shadowRoot.replaceChildren(wrap); return wrap;
      }
      const card = h("ha-card");
      card.appendChild(style); card.appendChild(body);
      this.shadowRoot.replaceChildren(card);
      return card;
    }
    _err(msg) { this._card(h("div", { class: "wrap" }, [h("div", { class: "muted" }, msg)])); }
  }

  // ================================================================ gateway health
  class GatewayCard extends Base {
    static getStubConfig() { return { entity: "" }; }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, st = this._st(cfg.entity);
      const online = st ? !["off", "unavailable", "offline", "false"].includes(String(st.state).toLowerCase()) : null;
      const a = st ? st.attributes : {};
      const name = cfg.name || (a && a.friendly_name) || "Gateway";
      const color = online == null ? "var(--ms-ink2)" : online ? "var(--ms-good)" : "var(--ms-bad)";
      const metric = (label, value) => h("div", {}, [h("div", { class: "lbl" }, label), h("div", { class: "val" }, esc(value))]);
      const conn = a.connection || a.conn_label || (a.semtech && a.mqtt ? "Semtech UDP + MQTT" : a.semtech ? "Semtech UDP" : a.mqtt ? "MQTT" : "—");
      const loc = a.location ? `${a.location.lat}, ${a.location.lon}` : (a.latitude != null && a.longitude != null ? `${a.latitude}, ${a.longitude}` : "—");
      const body = h("div", { class: "wrap click", onclick: () => fireMoreInfo(this, cfg.entity) }, [
        h("div", { class: "row between" }, [
          h("div", { class: "row" }, [h("span", { class: "dot", style: { background: color } }), h("p", { class: "title" }, esc(name))]),
          h("span", { class: "chip" }, [h("span", { class: "dot", style: { background: color } }), online == null ? "unknown" : online ? "Online" : "Offline"]),
        ]),
        h("div", { class: "sub", style: { marginTop: "2px" } }, esc(a.eui ? String(a.eui).toUpperCase() : (a.model || ""))),
        h("div", { class: "grid", style: { gridTemplateColumns: "repeat(3,1fr)", marginTop: "12px" } }, [
          metric("Packets today", a.packets_today != null ? a.packets_today : (a.packets != null ? a.packets : "—")),
          metric("Devices heard", a.devices != null ? a.devices : (a.device_count != null ? a.device_count : "—")),
          metric("Last heard", a.last_heard ? ago(a.last_heard * (String(a.last_heard).length <= 11 ? 1000 : 1)) : (st ? ago(st.last_changed) : "—")),
          metric("Connection", conn),
          metric("Clock", a.clock || a.time || (a.clock_synced ? "synced" : "—")),
          metric("Location", loc),
        ]),
      ]);
      this._card(body);
    }
  }

  // ================================================================ device status
  class DeviceCard extends Base {
    static getStubConfig() { return { entity: "" }; }
    _watch() {
      const id = this._cfg.entity; if (!id || !this._hass) return id ? [id] : null;
      const bat = this._cfg.battery || findSibling(this._hass, id, byClass("battery"));
      const sig = this._cfg.signal || findSibling(this._hass, id, byClass("signal_strength")) || findSibling(this._hass, id, byName(/rssi/i));
      return [id, bat, sig].filter(Boolean);
    }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, id = cfg.entity;
      const st = this._st(id);
      if (!st) return this._err("Set an entity.");
      const a = st.attributes;
      const name = cfg.name || a.friendly_name || id;
      const batId = cfg.battery || findSibling(this._hass, id, byClass("battery"));
      const rssiId = cfg.signal || findSibling(this._hass, id, byClass("signal_strength")) || findSibling(this._hass, id, byName(/rssi/i));
      const bat = batId ? num(this._st(batId) && this._st(batId).state) : null;
      const rssi = rssiId ? num(this._st(rssiId) && this._st(rssiId).state) : null;
      const online = !["unavailable", "unknown"].includes(String(st.state).toLowerCase());
      const headVal = st.state, headUnit = a.unit_of_measurement || "";

      // battery ring
      const batColor = bat == null ? "var(--ms-ink2)" : bat <= 10 ? "var(--ms-bad)" : bat <= 25 ? "var(--ms-warn)" : "var(--ms-good)";
      const R = 15, C = 2 * Math.PI * R, bpct = bat == null ? 0 : clamp(bat, 0, 100);
      const ring = h("div", { class: "click", onclick: () => fireMoreInfo(this, batId), title: "Battery" }, [svgNS(`
        <svg width="46" height="46" viewBox="0 0 40 40">
          <circle cx="20" cy="20" r="${R}" fill="none" stroke="var(--ms-line)" stroke-width="4"/>
          <circle cx="20" cy="20" r="${R}" fill="none" stroke="${batColor}" stroke-width="4" stroke-linecap="round"
            stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - bpct / 100)}" transform="rotate(-90 20 20)"
            style="transition:stroke-dashoffset .6s ease"/>
          <text x="20" y="21" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ms-ink)">${bat == null ? "—" : Math.round(bat)}</text>
          <text x="20" y="30" text-anchor="middle" font-size="6" fill="var(--ms-ink2)">%</text>
        </svg>`)]);

      // signal bars (RSSI dBm → 4 bars)
      const bars = rssiBars(rssi);
      const sig = h("div", { class: "click", onclick: () => fireMoreInfo(this, rssiId), title: rssi == null ? "No signal sensor" : `${rssi} dBm` }, [svgNS(sigSvg(bars))]);

      const body = h("div", { class: "wrap" }, [
        h("div", { class: "row between" }, [
          h("div", {}, [
            h("p", { class: "title click", onclick: () => fireMoreInfo(this, id) }, esc(name)),
            h("div", { class: "sub" }, [
              h("span", { class: "dot", style: { background: online ? "var(--ms-good)" : "var(--ms-bad)", display: "inline-block", marginRight: "6px" } }),
              online ? "Online" : "Offline", " · last seen ", ago(st.last_changed),
            ]),
          ]),
          h("div", { class: "row", style: { gap: "12px" } }, [sig, ring]),
        ]),
        h("div", { class: "row click", style: { marginTop: "10px", alignItems: "baseline" }, onclick: () => fireMoreInfo(this, id) }, [
          h("span", { class: "big" }, esc(headVal)), headUnit ? h("span", { class: "unit" }, esc(headUnit)) : null,
        ]),
        cfg.sparkline === false ? null : h(MINI_TAG),
      ]);
      this._card(body);
      // feed the inline sparkline
      const spark = body.querySelector(MINI_TAG);
      if (spark) { spark.setConfig({ entity: id, hours: cfg.hours || 24, height: 42, bare: true }); spark.hass = this._hass; }
    }
  }

  function rssiBars(rssi) {
    if (rssi == null) return 0;
    if (rssi >= -95) return 4;      // excellent
    if (rssi >= -105) return 3;     // good
    if (rssi >= -115) return 2;     // fair
    if (rssi >= -125) return 1;     // poor
    return 1;
  }
  function sigSvg(bars) {
    const col = bars >= 3 ? "var(--ms-good)" : bars === 2 ? "var(--ms-warn)" : bars <= 1 ? "var(--ms-bad)" : "var(--ms-ink2)";
    let r = "";
    for (let i = 0; i < 4; i++) {
      const on = i < bars, x = i * 9, hh = 8 + i * 6, y = 28 - hh;
      r += `<rect x="${x}" y="${y}" width="6" height="${hh}" rx="2" fill="${on ? col : "var(--ms-line)"}"/>`;
    }
    return `<svg width="38" height="30" viewBox="0 0 33 30">${r}</svg>`;
  }
  function svgNS(markup) {
    const tmp = document.createElement("div"); tmp.innerHTML = markup.trim();
    return tmp.firstChild;
  }
  function batteryRingSvg(bat, size) {
    size = size || 46;
    const R = 15, C = 2 * Math.PI * R, p = bat == null ? 0 : clamp(bat, 0, 100);
    const col = bat == null ? "var(--ms-ink2)" : bat <= 10 ? "var(--ms-bad)" : bat <= 25 ? "var(--ms-warn)" : "var(--ms-good)";
    return svgNS(`<svg width="${size}" height="${size}" viewBox="0 0 40 40">
      <circle cx="20" cy="20" r="${R}" fill="none" stroke="var(--ms-line)" stroke-width="4"/>
      <circle cx="20" cy="20" r="${R}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round"
        stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p / 100)}" transform="rotate(-90 20 20)" style="transition:stroke-dashoffset .6s ease"/>
      <text x="20" y="21" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ms-ink)">${bat == null ? "—" : Math.round(bat)}</text>
      <text x="20" y="30" text-anchor="middle" font-size="6" fill="var(--ms-ink2)">%</text></svg>`);
  }
  const signalBarsSvg = (rssi) => svgNS(sigSvg(rssiBars(rssi)));

  // ================================================================ mini trend (SVG sparkline / area)
  class TrendCard extends Base {
    static getStubConfig() { return { entity: "", hours: 24 }; }
    setConfig(cfg) { this._cfg = cfg || {}; this._data = null; this._loadedFor = null; this._render(); }
    set hass(hass) {
      const first = !this._hass; this._hass = hass;
      if (first || this._loadedFor !== this._cfg.entity) this._load();
      const sig = this._sig();
      if (!first && sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    async _load() {
      const id = this._cfg.entity; if (!id || !this._hass) return;
      this._loadedFor = id;
      const hours = this._cfg.hours || 24;
      const start = new Date(Date.now() - hours * 3600 * 1000).toISOString();
      try {
        const r = await this._hass.callWS({ type: "history/history_during_period", start_time: start,
          entity_ids: [id], minimal_response: true, no_attributes: true });
        const series = (r && (r[id] || (Array.isArray(r) && r[0]))) || [];
        this._data = series.map((p) => [p.lu ? p.lu * 1000 : Date.parse(p.last_changed || p.lc), num(p.s != null ? p.s : p.state)])
          .filter((p) => p[1] != null);
        this._render();
      } catch (e) { this._data = []; this._render(); }
    }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, id = cfg.entity, st = this._st(id);
      const a = st ? st.attributes : {};
      const unit = a.unit_of_measurement || "";
      const name = cfg.name || (a && a.friendly_name) || id;
      const pts = this._data || [];
      const W = 300, H = cfg.height || 90, pad = cfg.bare ? 2 : 6;
      let plot;
      if (pts.length < 2) {
        plot = h("div", { class: "muted", style: { fontSize: "12px", padding: "8px 0" } }, this._data ? "No history yet" : "Loading…");
      } else {
        const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const sx = (x) => pad + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * pad);
        const sy = (y) => (H - pad) - ((y - y0) / (y1 - y0 || 1)) * (H - 2 * pad);
        const line = pts.map((p, i) => `${i ? "L" : "M"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
        const area = `${line} L${sx(x1).toFixed(1)},${(H - pad).toFixed(1)} L${sx(x0).toFixed(1)},${(H - pad).toFixed(1)} Z`;
        const last = pts[pts.length - 1], up = ys[ys.length - 1] >= ys[0];
        const stroke = cfg.color || "var(--ms-accent)";
        plot = svgNS(`<svg width="100%" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
          <defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stop-color="${stroke}" stop-opacity="0.28"/><stop offset="1" stop-color="${stroke}" stop-opacity="0"/>
          </linearGradient></defs>
          <path d="${area}" fill="url(#g)"/>
          <path d="${line}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
          <circle cx="${sx(last[0]).toFixed(1)}" cy="${sy(last[1]).toFixed(1)}" r="3.2" fill="${stroke}"/>
        </svg>`);
      }
      if (cfg.bare) { this._card(h("div", { style: { padding: "0 4px 6px" } }, [plot])); return; }
      const cur = st ? st.state : "—";
      const body = h("div", { class: "wrap" }, [
        h("div", { class: "row between" }, [
          h("p", { class: "title click", onclick: () => fireMoreInfo(this, id) }, esc(name)),
          h("div", { class: "row", style: { alignItems: "baseline" } }, [h("span", { class: "val" }, esc(cur)), unit ? h("span", { class: "unit" }, esc(unit)) : null]),
        ]),
        h("div", { class: "sub", style: { marginBottom: "6px" } }, `last ${cfg.hours || 24} h`),
        plot,
      ]);
      this._card(body);
    }
  }

  // shared history fetch for several entities in one call → { id: [[tsMs, value], …] }
  async function fetchSeries(hass, ids, startMs) {
    if (!hass || !ids || !ids.length) return {};
    const start = new Date(startMs).toISOString();
    const r = await hass.callWS({ type: "history/history_during_period", start_time: start,
      entity_ids: ids, minimal_response: true, no_attributes: true });
    const out = {};
    for (const id of ids) {
      const s = (r && r[id]) || [];
      out[id] = s.map((p) => [p.lu ? p.lu * 1000 : Date.parse(p.last_changed || p.lc), num(p.s != null ? p.s : p.state)])
        .filter((p) => p[1] != null);
    }
    return out;
  }
  const TREND_PALETTE = ["#4aa3ff", "#f0883e", "#3fb950", "#d29922", "#a371f7", "#56d4dd"];
  const WIN_LABEL = { today: "today", "24h": "24 h", "7d": "7 d" };
  function winStart(w) {
    if (w === "7d") return Date.now() - 7 * 864e5;
    if (w === "24h") return Date.now() - 864e5;
    const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime();
  }
  const shortName = (a, id) => {           // a friendly name trimmed of its device prefix, for compact legends
    let s = String((a && a.friendly_name) || id);
    if (a && a.ms_device && s.startsWith(a.ms_device + " ")) s = s.slice(a.ms_device.length + 1);
    return s;
  };

  // ================================================================ per-reading widget limits (shared gear)
  // A reusable ⚙ gear + editor any sensor card can drop in. For each numeric reading the card exposes, the host
  // sets a limit (over / under), an optional action entity to turn on when it's crossed, and a shared auto-off.
  // Saved via milesight_lorawan/device_limits/set; the backend arms the action controller AND exposes each limit
  // as a "… limit" number entity so blueprints follow the dashboard value. `a.limit_over` (set by the controller)
  // drives the card's red/pulse styling. Cards: add limitGearBtn() to the head, limitEditor() after the body,
  // call limitOver(a, key) on each reading chip, and append LIMIT_CSS to _css.
  const LIMIT_TARGET_RE = /^(switch|light|script|scene|input_boolean|automation|siren|fan|cover)\./;
  const limitTargets = (hass) => Object.keys(hass.states).filter((id) => LIMIT_TARGET_RE.test(id)).sort();
  const limitOver = (a, key) => (((a && a.limit_over) || []).indexOf(key) >= 0);
  function limitDraft(card, dev, limits) {
    card._ldrafts = card._ldrafts || {};
    if (!card._ldrafts[dev]) {
      const d = {};
      for (const k in (limits || {})) d[k] = Object.assign({}, limits[k]);
      d.__auto_off = Object.keys(limits || {}).some((k) => limits[k] && limits[k].auto_off);
      d.__notify = "";
      for (const k in (limits || {})) { if (limits[k] && limits[k].notify) { d.__notify = limits[k].notify; break; } }
      card._ldrafts[dev] = d;
    }
    return card._ldrafts[dev];
  }
  // the notify choices (persistent / on-call / each notify.<service>), fetched once per card and cached
  function ensureNotifyTargets(card) {
    if (card._ntargets !== undefined || !card._hass) return;
    card._ntargets = null;                                 // loading
    card._hass.callWS({ type: "milesight_lorawan/device_limits/notify_targets" })
      .then((r) => { card._ntargets = r || { services: [], oncall: false }; card._render(); })
      .catch(() => { card._ntargets = { services: [], oncall: false }; });
  }
  function limitGearBtn(card, dev) {
    if (!dev) return null;
    const open = card._ledit === dev;
    return h("button", { class: "lgear" + (open ? " on" : ""), title: "Limits & actions",
      onclick: () => { card._ledit = open ? null : dev; card._render(); } }, [h("ha-icon", { icon: "mdi:cog-outline" })]);
  }
  async function limitSave(card, dev) {
    const d = card._ldrafts[dev] || {}, out = {};
    for (const key in d) {
      if (key.slice(0, 2) === "__") continue;
      const r = d[key]; if (!r || r.limit === "" || r.limit == null || isNaN(Number(r.limit))) continue;
      const one = { limit: Number(r.limit), direction: r.direction === "below" ? "below" : "above" };
      if (r.action) one.action = r.action;
      if (d.__auto_off) one.auto_off = true;
      if (d.__notify) one.notify = d.__notify;
      if (r.unit) one.unit = r.unit;
      if (r.label) one.label = r.label;
      out[key] = one;
    }
    try {
      const res = await card._hass.callWS({ type: "milesight_lorawan/device_limits/set", deveui: dev, limits: out });
      card._lmsg = (res && res.ok) ? "✓ Saved" : "Could not save";
    } catch (e) { card._lmsg = "Could not save — " + ((e && e.message) || "error"); }
    card._ledit = null; delete (card._ldrafts || {})[dev]; card._render();
    setTimeout(() => { card._lmsg = null; card._render(); }, 5000);
  }
  // readings: [{key, label, unit}]  — limits: the role's injected a.limits object (may be null)
  // Renders a centred pop-up modal (overlay escapes the card via position:fixed) with a row per reading plus a
  // device-level "notify when crossed" choice and the shared auto-off.
  function limitEditor(card, dev, readings, limits) {
    const d = limitDraft(card, dev, limits);
    ensureNotifyTargets(card);
    const tgts = limitTargets(card._hass), dlId = "ltg-" + String(dev || "x").replace(/[^a-z0-9]/gi, "");
    const close = () => { card._ledit = null; delete (card._ldrafts || {})[dev]; card._render(); };
    const setR = (key, field, val, m) => {
      const r = d[key] || (d[key] = {});
      if (val === "" || val == null) delete r[field]; else r[field] = val;
      if (m) { r.unit = m.unit || r.unit; r.label = m.label || r.label; }
    };
    const rows = (readings || []).map((m) => {
      const r = d[m.key] || {};
      const inp = h("input", { class: "lfi", type: "text", placeholder: "entity to turn on", value: r.action || "",
        oninput: (e) => setR(m.key, "action", e.target.value, m) });
      inp.setAttribute("list", dlId);
      return h("div", { class: "lrow" }, [
        h("div", { class: "lf lf-n" }, [
          h("span", {}, esc(m.label)),
          h("select", { class: "lsel", onchange: (e) => setR(m.key, "direction", e.target.value, m) }, [
            h("option", { value: "above", selected: r.direction !== "below" }, "over"),
            h("option", { value: "below", selected: r.direction === "below" }, "under"),
          ]),
          h("input", { class: "lfi", type: "number", step: "any", placeholder: "—",
            value: r.limit == null ? "" : String(r.limit), oninput: (e) => setR(m.key, "limit", e.target.value, m) }),
          m.unit ? h("i", { class: "lu" }, esc(m.unit)) : null,
        ].filter(Boolean)),
        h("label", { class: "lf lf-a" }, [h("span", {}, "→ turn on"), inp]),
      ]);
    });
    // device-level notify choice
    const nt = card._ntargets, loading = nt === null;
    const svcList = (nt && nt.services) || [];
    const nOpts = [h("option", { value: "", selected: !d.__notify }, "No notification"),
      h("option", { value: "persistent", selected: d.__notify === "persistent" }, "Persistent notification (in Home Assistant)")];
    if (nt && nt.oncall) nOpts.push(h("option", { value: "oncall", selected: d.__notify === "oncall" }, "On-call person"));
    svcList.forEach((s) => nOpts.push(h("option", { value: s, selected: d.__notify === s }, "Notify " + s.replace(/^notify\./, ""))));
    if (d.__notify && d.__notify.indexOf("notify.") === 0 && svcList.indexOf(d.__notify) === -1)
      nOpts.push(h("option", { value: d.__notify, selected: true }, "Notify " + d.__notify.replace(/^notify\./, "")));
    const notifyRow = h("label", { class: "lnrow" }, [
      h("span", {}, "Notify when a limit is crossed"),
      h("select", { class: "lsel lselwide", onchange: (e) => { d.__notify = e.target.value; } }, nOpts),
      loading ? h("i", { class: "lnhint" }, "loading notify targets…") : null,
    ].filter(Boolean));

    const panel = h("div", { class: "lmpanel", onclick: (e) => e.stopPropagation() }, [
      h("div", { class: "lmhead" }, [h("div", { class: "lmtitle" }, "Limits, actions & alerts"),
        h("button", { class: "lmx", title: "Close", onclick: close }, [h("ha-icon", { icon: "mdi:close" })])]),
      h("div", { class: "lmbody" }, [
        h("div", { class: "lhelp" }, "Set a limit to colour the reading when it's crossed and (optionally) turn on a siren, relay or light. Each limit also becomes a number entity your automations can follow."),
        h("div", {}, rows),
        h("datalist", { id: dlId }, tgts.map((id) => h("option", { value: id }))),
        notifyRow,
        h("label", { class: "loff" }, [h("input", { type: "checkbox", checked: !!d.__auto_off,
          onchange: (e) => { d.__auto_off = e.target.checked; } }), " Turn the action back off when the reading clears the limit"]),
      ]),
      h("div", { class: "lmfoot" }, [
        h("button", { class: "scbtnp primary", onclick: () => limitSave(card, dev) }, "Save"),
        h("button", { class: "scbtnp", onclick: close }, "Cancel"),
      ]),
    ]);
    const overlay = h("div", { class: "loverlay", tabindex: "-1", onclick: close,
      onkeydown: (e) => { if (e.key === "Escape") close(); } }, [panel]);
    setTimeout(() => { try { overlay.focus(); } catch (e) { /* not mounted */ } }, 0);
    return overlay;
  }
  const LIMIT_CSS = `
    .lgear{margin-left:6px;flex:0 0 auto;width:28px;height:28px;border-radius:8px;border:1px solid var(--ms-line);background:transparent;color:var(--ms-ink2);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
    .lgear:hover{color:var(--ms-ink);border-color:color-mix(in srgb,var(--ms-ink) 25%,transparent)}
    .lgear.on{color:var(--ms-accent);border-color:var(--ms-accent)} .lgear ha-icon{--mdc-icon-size:16px}
    .leditor{margin-top:12px;padding-top:12px;border-top:1px solid var(--ms-line)}
    .lhelp{font-size:11.5px;color:var(--ms-ink2);margin-bottom:10px;line-height:1.4}
    .lrow{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;align-items:end}
    @media (max-width:560px){.lrow{grid-template-columns:1fr}}
    .lf{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--ms-ink2);min-width:0}
    .lf span{font-weight:600}
    .lf-n{display:grid;grid-template-columns:auto 1fr auto;gap:6px;align-items:center}
    .lf-n>span{grid-column:1/-1}
    .lfi{width:100%;box-sizing:border-box;border:1px solid var(--ms-line);border-radius:8px;padding:6px 8px;font-size:13px;background:transparent;color:var(--ms-ink)}
    .lsel{border:1px solid var(--ms-line);border-radius:8px;padding:6px;font-size:12px;background:transparent;color:var(--ms-ink)}
    .lu{font-style:normal;font-size:11px;color:var(--ms-ink2)}
    .loff{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--ms-ink2);margin:4px 0 2px;cursor:pointer}
    .lbtns{display:flex;gap:8px}
    .lmsg{font-size:12px;color:var(--ms-good);margin-top:6px}
    .lnrow{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--ms-ink2);margin:14px 0 12px}
    .lnrow>span{font-weight:600;color:var(--ms-ink)}
    .lselwide{width:100%;box-sizing:border-box;padding:8px}
    .lnhint{font-style:normal;font-size:11px;color:var(--ms-ink2)}
    .scbtnp{border:1px solid var(--ms-line);border-radius:9px;padding:7px 14px;font-size:13px;font-weight:600;background:transparent;color:var(--ms-ink);cursor:pointer}
    .scbtnp.primary{background:var(--ms-accent);border-color:var(--ms-accent);color:#fff}
    @keyframes mslimitpulse{0%,100%{box-shadow:inset 0 0 0 1px var(--ms-bad)}50%{box-shadow:inset 0 0 0 1px var(--ms-bad),0 0 0 3px color-mix(in srgb,var(--ms-bad) 22%,transparent)}}
    .loverlay{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px;outline:none}
    @keyframes mslmpop{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}
    .lmpanel{background:var(--card-background-color,#1f1f22);color:var(--ms-ink);border:1px solid var(--ms-line);border-radius:16px;max-width:520px;width:100%;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 24px 70px rgba(0,0,0,.55);animation:mslmpop .14s ease-out}
    .lmhead{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid var(--ms-line);flex:0 0 auto}
    .lmtitle{font-size:16px;font-weight:700;flex:1 1 auto;color:var(--ms-ink)}
    .lmx{flex:0 0 auto;width:30px;height:30px;border-radius:8px;border:1px solid var(--ms-line);background:transparent;color:var(--ms-ink2);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
    .lmx:hover{color:var(--ms-ink);border-color:color-mix(in srgb,var(--ms-ink) 25%,transparent)} .lmx ha-icon{--mdc-icon-size:18px}
    .lmbody{padding:16px 18px;overflow:auto;flex:1 1 auto}
    .lmfoot{display:flex;gap:8px;padding:13px 18px;border-top:1px solid var(--ms-line);flex:0 0 auto}
  `;

  // ================================================================ trendline (threshold flash + day min/max)
  // A daily trendline that flashes the whole card when the value crosses a threshold (red for a high limit, amber
  // for a low one), and shows the day's min/max with the time each happened. Thresholds are reused from the
  // device's purpose limits (temperature alarm band, tank low %, CO₂ limit) via entity attributes, or set per card
  // with `max` / `min`. Window defaults to today (midnight→now) with a 24h / 7d toggle.
  const TL_WINDOWS = [["today", "Today"], ["24h", "24 h"], ["7d", "7 d"]];
  class TrendlineCard extends Base {
    static getStubConfig() { return { entity: "" }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    setConfig(cfg) {
      this._cfg = cfg || {}; this._data = null; this._loadedFor = null; this._lastSig = null;
      this._win = cfg && cfg.window;
      try { const s = localStorage.getItem(this._wkey()); if (s) this._win = s; } catch (e) { /* private */ }
      this._render();
    }
    _wkey() { return "msTrendWin:" + ((this._cfg && this._cfg.entity) || ""); }
    _window() { return this._win || this._cfg.window || "today"; }
    _watch() { return this._cfg && this._cfg.entity ? [this._cfg.entity] : null; }
    set hass(hass) {
      const first = !this._hass; this._hass = hass;
      if (first || this._loadedFor !== this._cfg.entity + ":" + this._window()) this._load();
      const sig = this._sig();
      if (!first && sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _start() {
      const w = this._window();
      if (w === "7d") return Date.now() - 7 * 864e5;
      if (w === "24h") return Date.now() - 864e5;
      const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime();   // today: local midnight
    }
    async _load() {
      const id = this._cfg.entity; if (!id || !this._hass) return;
      this._loadedFor = id + ":" + this._window();
      const start = new Date(this._start()).toISOString();
      try {
        const r = await this._hass.callWS({ type: "history/history_during_period", start_time: start,
          entity_ids: [id], minimal_response: true, no_attributes: true });
        const series = (r && (r[id] || (Array.isArray(r) && r[0]))) || [];
        this._data = series.map((p) => [p.lu ? p.lu * 1000 : Date.parse(p.last_changed || p.lc), num(p.s != null ? p.s : p.state)])
          .filter((p) => p[1] != null);
        this._render();
      } catch (e) { this._data = []; this._render(); }
    }
    _setWin(w) { this._win = w; try { localStorage.setItem(this._wkey(), w); } catch (e) { /* private */ } this._load(); this._render(); }
    // resolve {high, low} from per-card config, then the purpose-limit attributes on the entity
    _limits(a) {
      const g = (k) => { const v = num(this._cfg[k]); return v != null ? v : null; };
      let high = g("max"), low = g("min");
      if (high == null) high = num(a.ms_limit_high != null ? a.ms_limit_high : a.alarm_high);
      if (low == null) low = num(a.ms_limit_low != null ? a.ms_limit_low : a.alarm_low);
      return { high, low };
    }
    _tlabel(ts, isNow, w) {
      if (isNow) return "now";
      try {
        const d = new Date(ts);
        if (w === "7d") return d.toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
        return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
      } catch (e) { return ago(ts); }
    }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, id = cfg.entity, st = this._st(id), a = st ? st.attributes : {};
      if (!id) { this._err("Pick a sensor in the card settings."); return; }
      const unit = cfg.unit || a.unit_of_measurement || "";
      const name = cfg.name || a.friendly_name || id;
      const sub = cfg.sub || (a.ms_model || a.model || "");
      const color = cfg.color || "var(--ms-accent)";
      const curV = st ? num(st.state) : null;
      const now = Date.now();
      let pts = (this._data || []).slice();
      if (curV != null) pts.push([now, curV]);              // live point drives the current value + breach
      const { high, low } = this._limits(a);
      const W = 1000, H = 120;
      // window toggle (persisted)
      const toggle = h("div", { class: "tlwin" }, TL_WINDOWS.map(([w, lbl]) =>
        h("button", { class: "twb" + (this._window() === w ? " on" : ""), onclick: () => this._setWin(w) }, lbl)));
      if (pts.length < 2) {
        this._css = this._style(color);
        this._card(h("div", { class: "wrap" }, [
          h("div", { class: "tlhead" }, [h("div", {}, [h("p", { class: "tltitle", onclick: () => fireMoreInfo(this, id) }, esc(name)),
            sub ? h("div", { class: "tlsub" }, esc(sub)) : null]), toggle]),
          h("div", { class: "muted", style: { fontSize: "12px", padding: "18px 2px" } }, this._data ? "No history in this window yet." : "Loading…"),
        ]));
        return;
      }
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const t0 = Math.min(...xs), t1 = Math.max(...xs);
      const vmin = Math.min(...ys), vmax = Math.max(...ys), dspan = (vmax - vmin) || Math.abs(vmax) || 1, pad = dspan * 0.22;
      const lo = vmin - pad, hi = vmax + pad;
      const fx = (t) => (t - t0) / (t1 - t0 || 1), fy = (v) => (v - lo) / (hi - lo || 1);
      const SX = (t) => (fx(t) * W).toFixed(1), SY = (v) => ((1 - fy(v)) * H).toFixed(1);
      const minI = ys.indexOf(vmin), maxI = ys.indexOf(vmax), lastI = pts.length - 1;
      // breach of the live value
      const overHi = high != null && curV != null && curV >= high;
      const underLo = low != null && curV != null && curV <= low;
      const breach = overHi ? "hi" : underLo ? "lo" : null;
      const alertCol = breach === "hi" ? "var(--ms-bad)" : "var(--ms-warn)";
      const line = pts.map((p, i) => `${i ? "L" : "M"}${SX(p[0])},${SY(p[1])}`).join(" ");
      const area = `${line} L${SX(t1)},${H} L${SX(t0)},${H} Z`;
      // breached segments drawn over the base line (points over high / under low)
      const segs = []; let cur = [];
      for (const p of pts) {
        const bad = (high != null && p[1] >= high) || (low != null && p[1] <= low);
        if (bad) cur.push(p); else { if (cur.length > 1) segs.push(cur); cur = []; }
      }
      if (cur.length > 1) segs.push(cur);
      const segPaths = segs.map((s) => s.map((p, i) => `${i ? "L" : "M"}${SX(p[0])},${SY(p[1])}`).join(" "));
      const uid = "t" + Math.random().toString(36).slice(2, 7);
      const thLines = [];
      const thMark = (v, col, lbl) => {
        if (v == null) return;
        const yf = Math.max(0, Math.min(1, 1 - fy(v)));
        thLines.push({ yf, col, lbl, off: v > hi ? " ↑" : v < lo ? " ↓" : "" });
      };
      thMark(high, "var(--ms-bad)", "threshold " + high + (unit ? " " + unit : ""));
      if (low != null && low !== high) thMark(low, "var(--ms-warn)", "min " + low + (unit ? " " + unit : ""));
      const svg = svgNS(`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:120px;display:block">
        <defs><linearGradient id="${uid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${color}" stop-opacity="0.30"/><stop offset="1" stop-color="${color}" stop-opacity="0.015"/></linearGradient></defs>
        <path d="${area}" fill="url(#${uid})"/>
        ${thLines.map((t) => `<line x1="0" y1="${(t.yf * H).toFixed(1)}" x2="${W}" y2="${(t.yf * H).toFixed(1)}" stroke="${t.col}" stroke-width="1.2" stroke-dasharray="6 5" opacity="0.8"/>`).join("")}
        <path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" opacity="${breach ? 0.5 : 1}"/>
        ${segPaths.map((d) => `<path class="tlflash" d="${d}" fill="none" stroke="${alertCol}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}
      </svg>`);
      // crisp HTML-overlay markers (stay round) + threshold labels (text would stretch inside the SVG)
      const mk = (cls, t, v, extra) => h("span", { class: "tlmk " + cls + (extra || ""),
        style: { left: (1 + fx(t) * 98).toFixed(2) + "%", top: ((1 - fy(v)) * 100).toFixed(2) + "%" } });
      const overlay = [
        // `compact` keeps the dotted threshold line but drops its text label (for narrow multi-column rows)
        ...(cfg.compact ? [] : thLines.map((t) => h("span", { class: "tlth", style: { top: (t.yf * 100).toFixed(2) + "%", color: t.col } }, esc(t.lbl + t.off)))),
        mk("min", pts[minI][0], vmin), mk("max", pts[maxI][0], vmax),
        mk("cur", pts[lastI][0], ys[lastI], breach ? " ping" : ""),
      ];
      const pill = overHi ? h("span", { class: "tlpill hi" }, "over " + high + (unit ? " " + unit : ""))
        : underLo ? h("span", { class: "tlpill lo" }, "under " + low + (unit ? " " + unit : "")) : null;
      const stat = (cls, k, v, ts, i) => h("div", { class: "tlstat" }, [
        h("span", { class: "tldot " + cls }), h("div", {}, [h("div", { class: "tlk" }, k),
          h("div", { class: "tlv" }, esc((v == null ? "—" : v) + (unit ? " " + unit : "")))]),
        h("div", { class: "tlt" }, "at " + this._tlabel(ts, i === lastI, this._window())),
      ]);
      const wl = { today: "today", "24h": "24 h", "7d": "7 d" }[this._window()] || "today";
      // hover tooltip: snap to the nearest point and show its value + date/time
      const hvLine = h("span", { class: "tlhv-line" }), hvDot = h("span", { class: "tlhv-dot" });
      const hvTip = h("div", { class: "tlhv-tip" }, [h("b", {}), h("i", {})]);
      const hv = h("div", { class: "tlhv" }, [hvLine, hvDot, hvTip]);
      const hvVal = (v) => (v == null ? "—" : String(Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(2))) + (unit ? " " + unit : "");
      const hvTime = (t) => { try { const d = new Date(t); return d.toLocaleDateString(undefined, { day: "2-digit", month: "short" }) + ", " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
      const hvMove = (e) => {
        const box = hv.parentNode; if (!box) return;
        const r = box.getBoundingClientRect(); if (!r.width) return;
        const cx = e.touches && e.touches[0] ? e.touches[0].clientX : e.clientX;
        const mx = clamp((cx - r.left) / r.width, 0, 1), tt = t0 + mx * (t1 - t0);
        let bi = 0, bd = Infinity;
        for (let i = 0; i < pts.length; i++) { const dd = Math.abs(pts[i][0] - tt); if (dd < bd) { bd = dd; bi = i; } }
        const p = pts[bi], lx = 1 + fx(p[0]) * 98, ly = (1 - fy(p[1])) * 100;
        hv.style.display = "block";
        hvLine.style.left = lx.toFixed(2) + "%";
        hvDot.style.left = lx.toFixed(2) + "%"; hvDot.style.top = ly.toFixed(2) + "%";
        hvTip.firstChild.textContent = hvVal(p[1]); hvTip.lastChild.textContent = hvTime(p[0]);
        hvTip.style.left = clamp(lx, 15, 85).toFixed(2) + "%"; hvTip.style.top = Math.max(0, ly - 6).toFixed(2) + "%";
      };
      const hvHide = () => { hv.style.display = "none"; };
      const chart = h("div", { class: "tlchart", onmousemove: hvMove, onmouseleave: hvHide,
        ontouchstart: hvMove, ontouchmove: hvMove, ontouchend: hvHide }, [svg, ...overlay, hv]);
      this._css = this._style(color);
      this._card(h("div", { class: "wrap tlcard " + (breach === "hi" ? "tlbreach-hi" : breach === "lo" ? "tlbreach-lo" : "") }, [
        h("div", { class: "tlhead" }, [
          h("div", {}, [h("p", { class: "tltitle", onclick: () => fireMoreInfo(this, id) }, esc(name)),
            sub ? h("div", { class: "tlsub" }, esc(sub)) : null]),
          toggle,
        ]),
        h("div", { class: "tlval" }, [h("b", {}, curV == null ? "—" : esc(st.state)), unit ? h("u", {}, esc(unit)) : null, pill]),
        chart,
        h("div", { class: "tlfoot" }, [
          stat("min", "Min " + wl, vmin, pts[minI][0], minI),
          stat("max", "Max " + wl, vmax, pts[maxI][0], maxI),
        ]),
      ]));
    }
    _style(color) {
      return `
        .tlcard{position:relative;overflow:hidden;border-radius:14px;transition:box-shadow .2s}
        .tlhead{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
        .tltitle{margin:0;font-size:13px;font-weight:600;color:var(--ms-ink);cursor:pointer}
        .tlsub{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .tlwin{display:flex;gap:2px;background:color-mix(in srgb,var(--ms-ink) 6%,transparent);border:1px solid var(--ms-line);border-radius:9px;padding:2px}
        .twb{font:inherit;font-size:11.5px;color:var(--ms-ink2);background:none;border:none;border-radius:7px;padding:3px 9px;cursor:pointer}
        .twb:hover{color:var(--ms-ink)}
        .twb.on{color:var(--ms-ink);background:color-mix(in srgb,${color} 20%,transparent);font-weight:600}
        .tlval{display:flex;align-items:baseline;gap:6px;margin:8px 0 2px}
        .tlval b{font-size:32px;font-weight:720;line-height:1;letter-spacing:-.01em;color:var(--ms-ink)}
        .tlval u{font-size:13px;color:var(--ms-ink2);font-style:normal}
        .tlpill{margin-left:6px;font-size:11px;font-weight:700;padding:2px 9px;border-radius:20px;text-transform:uppercase;letter-spacing:.04em}
        .tlpill.hi{background:color-mix(in srgb,var(--ms-bad) 20%,transparent);color:var(--ms-bad)}
        .tlpill.lo{background:color-mix(in srgb,var(--ms-warn) 22%,transparent);color:var(--ms-warn)}
        .tlchart{position:relative;margin-top:4px;height:120px;cursor:crosshair}
        .tlmk{position:absolute;width:9px;height:9px;border-radius:50%;transform:translate(-50%,-50%);border:1.5px solid var(--ms-card);box-sizing:border-box;pointer-events:none}
        .tlmk.min{background:#4aa3ff}.tlmk.max{background:var(--ms-accent)}.tlmk.cur{background:${color}}
        .tlbreach-hi .tlmk.cur{background:var(--ms-bad)}.tlbreach-lo .tlmk.cur{background:var(--ms-warn)}
        .tlmk.ping{animation:tlping 1.25s ease-in-out infinite}
        .tlth{position:absolute;right:3px;transform:translateY(-130%);font-size:10.5px;font-weight:600;white-space:nowrap;opacity:.85;pointer-events:none}
        .tlhv{position:absolute;inset:0;display:none;pointer-events:none}
        .tlhv-line{position:absolute;top:0;bottom:0;width:1px;background:var(--ms-ink2);opacity:.45;transform:translateX(-.5px)}
        .tlhv-dot{position:absolute;width:9px;height:9px;border-radius:50%;background:${color};transform:translate(-50%,-50%);border:2px solid var(--ms-surface);box-shadow:0 0 0 1px ${color}}
        .tlhv-tip{position:absolute;transform:translate(-50%,-100%) translateY(-9px);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:8px;padding:5px 9px;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.4);z-index:6;text-align:center}
        .tlhv-tip b{display:block;font-size:13px;font-weight:700;color:var(--ms-ink);font-variant-numeric:tabular-nums}
        .tlhv-tip i{font-style:normal;font-size:10.5px;color:var(--ms-ink2)}
        .tlfoot{display:flex;gap:20px;margin-top:11px;padding-top:11px;border-top:1px solid var(--ms-line);flex-wrap:wrap}
        .tlstat{display:flex;align-items:center;gap:8px}
        .tldot{width:9px;height:9px;border-radius:50%;flex:0 0 auto}
        .tldot.min{background:#4aa3ff}.tldot.max{background:var(--ms-accent)}
        .tlk{font-size:11px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em}
        .tlv{font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}
        .tlt{font-size:11.5px;color:var(--ms-ink2);font-variant-numeric:tabular-nums}
        .tlcard.tlbreach-hi{animation:tlPulseHi 1.25s ease-in-out infinite}
        .tlcard.tlbreach-lo{animation:tlPulseLo 1.25s ease-in-out infinite}
        .tlbreach-hi .tlval b{color:var(--ms-bad);animation:tlFade 1.25s ease-in-out infinite}
        .tlbreach-lo .tlval b{color:var(--ms-warn)}
        @keyframes tlPulseHi{0%,100%{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ms-bad) 30%,transparent)}50%{box-shadow:inset 0 0 0 1px var(--ms-bad),0 0 22px 1px color-mix(in srgb,var(--ms-bad) 40%,transparent)}}
        @keyframes tlPulseLo{0%,100%{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ms-warn) 30%,transparent)}50%{box-shadow:inset 0 0 0 1px var(--ms-warn),0 0 22px 1px color-mix(in srgb,var(--ms-warn) 40%,transparent)}}
        @keyframes tlFade{0%,100%{opacity:1}50%{opacity:.55}}
        @keyframes tlping{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--ms-bad) 50%,transparent)}50%{box-shadow:0 0 0 7px transparent}}
        .tlflash{animation:tlLineFade 1.25s ease-in-out infinite}
        @keyframes tlLineFade{0%,100%{opacity:1}50%{opacity:.4}}
      `;
    }
  }

  // ================================================================ trendline grid (self-discovering)
  // A responsive grid of trendline cards, one per matching sensor — tanks, fridges/freezers or CO₂ — discovered by
  // the `ms_trend` tag the integration puts on those entities. Sub-cards are cached so their history isn't re-fetched
  // on every state update.
  class TrendlineGridCard extends Base {
    static getStubConfig() { return { trend: "cold_chain" }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    setConfig(cfg) { this._cfg = cfg || {}; this._subs = {}; this._lastSig = null; this._render(); }
    _match() { return this._cfg.match || (this._cfg.trend ? { attr: "ms_trend", eq: this._cfg.trend } : null); }
    _discover() {
      const S = (this._hass && this._hass.states) || {}, m = this._match(), out = [];
      if (!m) return out;
      for (const id in S) {
        if (!id.startsWith("sensor.")) continue;
        const a = S[id].attributes;
        if (m.attr && a[m.attr] !== m.eq) continue;
        if (m.has && a[m.has] === undefined) continue;
        if (m.unit && a.unit_of_measurement !== m.unit) continue;
        if (!scopeMatch(this._cfg, a)) continue;          // area and/or purpose (either matches); neither set = all
        out.push(id);
      }
      out.sort((x, y) => String(S[x].attributes.friendly_name || x).localeCompare(String(S[y].attributes.friendly_name || y)));
      return out;
    }
    _watch() { return this._discover(); }
    _render() {
      if (!this._hass) return;
      const ids = this._discover(), cols = Math.max(1, this._cfg.columns || 2);
      this._css = `
        .tgrid{display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:14px}
        @media (max-width:720px){.tgrid{grid-template-columns:1fr}}
        .tgtitle{margin:0 0 10px;font-size:13px;font-weight:600;color:var(--ms-ink)}
      `;
      if (!ids.length) {
        this._card(emptyState(emptyOpts(this._cfg.empty || {
          icon: "mdi:chart-line", title: "No trends to show yet",
          hint: "Trends appear once the matching sensors report and their purpose is set." }, "mdi:chart-line")));
        return;
      }
      const next = {};
      const cells = ids.map((id) => {
        let el = this._subs[id];
        if (!el) { el = h("milesight-trendline-card"); el.setConfig({ entity: id, window: this._cfg.window, color: this._cfg.color }); }
        el.hass = this._hass; next[id] = el; return el;
      });
      this._subs = next;                                   // drop sub-cards whose entity disappeared
      this._card(h("div", { class: "wrap" }, [
        this._cfg.title && this._cfg.title !== false ? h("p", { class: "tgtitle" }, esc(this._cfg.title)) : null,
        h("div", { class: "tgrid" }, cells),
      ]));
    }
  }

  // ================================================================ multi-property trend (normalised overlay)
  // Several properties on one chart, each auto-scaled to its own range so the shapes are comparable; a legend
  // shows the real current value of each. Used on the device page to trend the 4–5 key readings at once.
  class MultiTrendCard extends Base {
    static getStubConfig() { return { entities: [] }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    setConfig(cfg) { this._cfg = cfg || {}; this._data = null; this._loadedFor = null; this._lastSig = null; this._win = cfg && cfg.window; this._render(); }
    _ents() { return (this._cfg.entities || []).filter((e) => e); }
    _window() { return this._win || this._cfg.window || "today"; }
    _watch() { return this._ents(); }
    set hass(hass) {
      const first = !this._hass; this._hass = hass;
      const key = this._ents().join(",") + ":" + this._window();
      if (first || this._loadedFor !== key) this._load();
      const sig = this._sig();
      if (!first && sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    async _load() {
      const ids = this._ents(); this._loadedFor = ids.join(",") + ":" + this._window();
      try { this._data = await fetchSeries(this._hass, ids, winStart(this._window())); } catch (e) { this._data = {}; }
      this._render();
    }
    _setWin(w) { this._win = w; this._load(); this._render(); }
    _axisStart(t) {
      try { const d = new Date(t);
        return this._window() === "7d" ? d.toLocaleDateString(undefined, { weekday: "short" })
          : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
      } catch (e) { return ""; }
    }
    _render() {
      if (!this._hass) return;
      const ids = this._ents(), S = this._hass.states, labels = this._cfg.labels || [], colors = this._cfg.colors || TREND_PALETTE;
      const toggle = h("div", { class: "mtwin" }, [["today", "Today"], ["24h", "24 h"], ["7d", "7 d"]].map(([w, l]) =>
        h("button", { class: "mtwb" + (this._window() === w ? " on" : ""), onclick: () => this._setWin(w) }, l)));
      this._css = this._style();
      const data = this._data || {};
      const t0 = winStart(this._window()), t1 = Date.now(), W = 1000, Hh = 140;
      const lines = [], legend = [], series = [];
      ids.forEach((id, i) => {
        const st = S[id]; if (!st) return;
        const col = colors[i % colors.length], a = st.attributes, unit = a.unit_of_measurement || "";
        let pts = (data[id] || []).slice(); const cv = num(st.state); if (cv != null) pts.push([t1, cv]);
        legend.push(h("span", { class: "mtlg" }, [h("span", { class: "sw", style: { background: col } }),
          esc(labels[i] || shortName(a, id)), h("b", {}, cv == null ? "—" : esc(st.state)), unit ? h("span", { class: "u" }, esc(unit)) : null]));
        if (pts.length < 2) return;
        const ys = pts.map((p) => p[1]), mn = Math.min(...ys), mx = Math.max(...ys), sp = (mx - mn) || 1;
        const d = pts.map((p, j) => `${j ? "L" : "M"}${(((p[0] - t0) / (t1 - t0 || 1)) * W).toFixed(1)},${((Hh - 8) - ((p[1] - mn) / sp) * (Hh - 16)).toFixed(1)}`).join(" ");
        lines.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" opacity="0.92"/>`);
        const last = pts[pts.length - 1];
        lines.push(`<circle cx="${(((last[0] - t0) / (t1 - t0 || 1)) * W).toFixed(1)}" cy="${((Hh - 8) - ((last[1] - mn) / sp) * (Hh - 16)).toFixed(1)}" r="2.8" fill="${col}"/>`);
        series.push({ label: labels[i] || shortName(a, id), col, pts, unit });
      });
      let chart;
      if (lines.length) {
        // hover tooltip: snap to the nearest sample and show its date/time + each probe's value (parity with the
        // single-probe trend, which the two-probe chart previously lacked)
        const svg = svgNS(`<svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" style="width:100%;height:150px;display:block">${lines.join("")}</svg>`);
        const hvLine = h("span", { class: "mthv-line" }), hvTip = h("div", { class: "mthv-tip" });
        const hv = h("div", { class: "mthv" }, [hvLine, hvTip]);
        const fmtT = (t) => { try { return new Date(t).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
        const fmtDT = (t) => { try { return new Date(t).toLocaleDateString(undefined, { day: "2-digit", month: "short" }) + ", " + fmtT(t); } catch (e) { return ""; } };
        const near = (pts, tt) => { let bi = 0, bd = Infinity; for (let j = 0; j < pts.length; j++) { const dd = Math.abs(pts[j][0] - tt); if (dd < bd) { bd = dd; bi = j; } } return pts[bi]; };
        const onMove = (e) => {
          const r = e.currentTarget.getBoundingClientRect(); if (!r.width) return;
          const cx = e.touches && e.touches[0] ? e.touches[0].clientX : e.clientX;
          const mx = clamp((cx - r.left) / r.width, 0, 1), tt = t0 + mx * (t1 - t0);
          let shown = tt;
          const rows = series.map((s) => { const p = near(s.pts, tt); shown = p[0];
            const v = p[1] == null ? "—" : (Math.abs(p[1]) >= 100 ? Math.round(p[1]) : +p[1].toFixed(1));
            return `<span><i style="background:${s.col}"></i>${esc(s.label)} <b>${v}${s.unit ? " " + esc(s.unit) : ""}</b></span>`; }).join("");
          hv.style.display = "block"; hvLine.style.left = (mx * 100).toFixed(2) + "%";
          hvTip.innerHTML = `<div class="mthv-t">${fmtDT(shown)}</div>${rows}`;
          const rightish = mx > 0.58;
          hvTip.style.left = rightish ? "auto" : (mx * 100).toFixed(2) + "%";
          hvTip.style.right = rightish ? ((1 - mx) * 100).toFixed(2) + "%" : "auto";
        };
        const onLeave = () => { hv.style.display = "none"; };
        chart = h("div", { class: "mtchart", onmousemove: onMove, onmouseleave: onLeave, ontouchmove: onMove, ontouchend: onLeave }, [svg, hv]);
      } else {
        chart = h("div", { class: "muted", style: { fontSize: "12px", padding: "16px 2px" } }, this._data ? "No history in this window yet." : "Loading…");
      }
      const body = [
        h("div", { class: "mthead" }, [this._cfg.title && this._cfg.title !== false ? h("p", { class: "mttitle" }, esc(this._cfg.title)) : h("span", {}), toggle]),
        h("div", { class: "mtleg" }, legend),
        chart,
        lines.length ? h("div", { class: "mtaxis" }, [h("span", {}, this._axisStart(t0)), h("span", {}, "now")]) : null,
      ].filter(Boolean);
      this._card(h("div", { class: "wrap" }, body));
    }
    _style() {
      return `
        .mthead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}
        .mttitle{margin:0;font-size:13px;font-weight:600;color:var(--ms-ink)}
        .mtwin{display:flex;gap:2px;background:color-mix(in srgb,var(--ms-ink) 6%,transparent);border:1px solid var(--ms-line);border-radius:9px;padding:2px}
        .mtwb{font:inherit;font-size:11.5px;color:var(--ms-ink2);background:none;border:none;border-radius:7px;padding:3px 9px;cursor:pointer}
        .mtwb.on{color:var(--ms-ink);background:color-mix(in srgb,var(--ms-accent) 20%,transparent);font-weight:600}
        .mtleg{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:9px}
        .mtlg{display:flex;align-items:center;gap:7px;font-size:12.5px;color:var(--ms-ink2)}
        .mtlg .sw{width:10px;height:10px;border-radius:3px;flex:0 0 auto}
        .mtlg b{font-weight:700;color:var(--ms-ink)}
        .mtlg .u{font-size:11px}
        .mtchart{position:relative;touch-action:pan-y}
        .mthv{position:absolute;inset:0;display:none;pointer-events:none}
        .mthv-line{position:absolute;top:0;bottom:0;width:1px;background:var(--ms-ink2);opacity:.45;transform:translateX(-.5px)}
        .mthv-tip{position:absolute;top:2px;background:var(--ms-card,var(--card-background-color,#fff));border:1px solid var(--ms-line);border-radius:7px;padding:5px 8px;font-size:11px;color:var(--ms-ink);white-space:nowrap;box-shadow:0 2px 9px rgba(0,0,0,.2);z-index:2}
        .mthv-tip .mthv-t{font-size:10px;color:var(--ms-ink2);margin-bottom:3px}
        .mthv-tip span{display:flex;align-items:center;gap:6px;line-height:1.5}
        .mthv-tip i{width:8px;height:8px;border-radius:2px;display:inline-block;flex:0 0 auto}
        .mthv-tip b{font-weight:700;color:var(--ms-ink)}
        .mtaxis{display:flex;justify-content:space-between;font-size:10px;color:var(--ms-ink2);margin-top:4px}
      `;
    }
  }

  // ================================================================ readings log (time-aligned value table)
  // A table of recent readings: Time + one column per key property, most recent first, each row a sample.
  class ReadingsTableCard extends Base {
    static getStubConfig() { return { entities: [] }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    setConfig(cfg) { this._cfg = cfg || {}; this._data = null; this._loadedFor = null; this._lastSig = null; this._render(); }
    _ents() { return (this._cfg.entities || []).filter((e) => e); }
    _window() { return this._cfg.window || "today"; }
    _watch() { return this._ents(); }
    set hass(hass) {
      const first = !this._hass; this._hass = hass;
      const key = this._ents().join(",") + ":" + this._window();
      if (first || this._loadedFor !== key) this._load();
      const sig = this._sig();
      if (!first && sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    async _load() {
      const ids = this._ents(); this._loadedFor = ids.join(",") + ":" + this._window();
      try { this._data = await fetchSeries(this._hass, ids, winStart(this._window())); } catch (e) { this._data = {}; }
      this._render();
    }
    _at(series, ts) { let v = null; for (const p of series) { if (p[0] <= ts) v = p[1]; else break; } return v; }
    _fmt(v) { return v == null ? "—" : (Number.isInteger(v) ? String(v) : (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1))); }
    _render() {
      if (!this._hass) return;
      const ids = this._ents(), S = this._hass.states, labels = this._cfg.labels || [];
      const rows = Math.max(4, this._cfg.rows || 12), data = this._data || {};
      this._css = `
        table{width:100%;border-collapse:collapse;font-size:13px}
        th{font:600 11px system-ui;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em;text-align:right;padding:7px 10px;border-bottom:1px solid var(--ms-line);white-space:nowrap}
        th:first-child{text-align:left}
        th .u{text-transform:none;font-weight:500;opacity:.85}
        td{padding:7px 10px;border-bottom:1px solid var(--ms-line);text-align:right;color:var(--ms-ink);font-variant-numeric:tabular-nums;white-space:nowrap}
        td:first-child{text-align:left;color:var(--ms-ink2)}
        tr:last-child td{border-bottom:none}
        td.hot{color:var(--ms-bad);font-weight:700} td.cool{color:var(--ms-warn);font-weight:700}
        .cw{overflow-x:auto}
      `;
      const anyData = ids.some((id) => (data[id] || []).length);
      if (!anyData) {
        this._card(h("div", { class: "wrap" }, [h("div", { class: "muted", style: { fontSize: "12px", padding: "16px 2px" } },
          this._data ? "No readings in this window yet." : "Loading…")]));
        return;
      }
      const t0 = winStart(this._window()), t1 = Date.now(), step = (t1 - t0) / rows;
      const times = []; for (let i = 0; i < rows; i++) times.push(t0 + step * (i + 1));
      times.reverse();                                       // most recent first
      const fmtT = (ts) => { try { return new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
      const head = h("tr", {}, [h("th", {}, "Time")].concat(ids.map((id, i) => {
        const lbl = labels[i] || shortName(S[id] ? S[id].attributes : {}, id);
        const u = S[id] && S[id].attributes.unit_of_measurement;
        return h("th", {}, u ? [esc(lbl) + " ", h("span", { class: "u" }, "(" + u + ")")] : esc(lbl));
      })));
      const body = times.map((ts) => h("tr", {}, [h("td", {}, fmtT(ts))].concat(ids.map((id) => {
        const v = this._at(data[id] || [], ts), a = (S[id] && S[id].attributes) || {};
        const hi = num(a.ms_limit_high), lo = num(a.ms_limit_low);
        const cls = v == null ? "" : (hi != null && v >= hi ? "hot" : lo != null && v <= lo ? "cool" : "");
        return h("td", { class: cls }, this._fmt(v));
      }))));
      this._card(h("div", { class: "wrap" }, [h("div", { class: "cw" }, [h("table", {}, [h("thead", {}, head), h("tbody", {}, body)])])]));
    }
  }

  // ================================================================ animated level (tank / silo / dam / bin)
  const PURPOSE_SHAPE = { water_tank: "tank", fuel_tank: "tank", silo: "silo", bin: "bin", flood: "dam", pool: "dam" };
  const LIQUID = { water_tank: "water", pool: "water", flood: "water", fuel_tank: "fuel", silo: "grain", bin: "waste" };

  class LevelCard extends Base {
    static getStubConfig() { return { entity: "", shape: "tank" }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }  // a fill visual spans its row
    _watch() {
      if (this._cfg.entity) return [this._cfg.entity];
      return this._discover().map((x) => x.id);           // auto mode: re-render when any tank changes
    }
    _discover() {
      const role = this._cfg.role || "tank";
      const out = [];
      for (const id in this._hass.states) {
        if (!id.startsWith("sensor.")) continue;
        const a = this._hass.states[id].attributes;
        if (a.milesight_role === role && scopeMatch(this._cfg, a)) out.push({ id, st: this._hass.states[id] });
      }
      return out.sort((p, q) => String(p.st.attributes.device || p.id).localeCompare(String(q.st.attributes.device || q.id)));
    }
    _model(st, cfg) {
      const a = st.attributes;
      let pct = num(a.fill != null ? a.fill : null);        // Milesight tank sensor: state=litres, fill=percent
      if (pct == null) pct = (a.unit_of_measurement === "%") ? num(st.state) : null;
      if (pct == null) pct = num(a.fill_percent != null ? a.fill_percent : a.percentage);
      pct = pct == null ? null : clamp(pct, 0, 100);
      const purpose = cfg.purpose || a.purpose || "";
      const shape = cfg.shape || PURPOSE_SHAPE[purpose] || inferShape(a, st) || "tank";
      const liquidKind = cfg.liquid || LIQUID[purpose] || (shape === "silo" ? "grain" : shape === "bin" ? "waste" : "water");
      const low = num(a.low_pct != null ? a.low_pct : (cfg.low != null ? cfg.low : 20)) || 20;
      let state = pct == null ? "unknown" : pct <= (low / 2) ? "bad" : pct <= low ? "warn" : "ok";
      if (a.sudden_drop === true) state = "bad";
      else if (a.low === true && state === "ok") state = "warn";
      const litres = a.litres != null ? a.litres : (a.volume_l != null ? a.volume_l : (a.unit_of_measurement !== "%" ? num(st.state) : null));
      return { pct, shape, state, liq: liquidColor(liquidKind, state),
        name: cfg.name || a.device || a.friendly_name,
        litres, cap: a.capacity_l != null ? a.capacity_l : a.capacity,
        days: a.days_left != null ? a.days_left : a.days_to_empty, low };
    }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg;
      if (!cfg.entity) {                                    // auto mode: a vessel per discovered tank
        const items = this._discover();
        if (!items.length) return this._card(h("div", { class: "wrap" }, emptyState(emptyOpts(cfg.empty || {
          icon: "mdi:storage-tank-outline", title: "No tanks or silos yet",
          hint: "Open a level sensor (EM500-UDL, WTS …) → Configure → Tank or silo." }, "mdi:storage-tank-outline"))));
        const cells = items.map(({ id, st }) => {
          const m = this._model(st, cfg);
          const chipC = m.state === "bad" ? "var(--ms-bad)" : m.state === "warn" ? "var(--ms-warn)" : "var(--ms-good)";
          return h("div", { class: "click", onclick: () => fireMoreInfo(this, id),
            style: { textAlign: "center", padding: "4px" } }, [
            this._vesselEl(m, 86),
            h("div", { class: "val", style: { marginTop: "4px" } }, [m.pct == null ? "—" : `${Math.round(m.pct)}`, h("span", { class: "unit" }, "%")]),
            h("div", { class: "sub", style: { display: "flex", gap: "5px", justifyContent: "center", alignItems: "center" } },
              [h("span", { class: "dot", style: { background: chipC } }), esc(m.name || "")]),
          ]);
        });
        return this._card(h("div", { class: "wrap" }, [
          cfg.title === false ? null : h("p", { class: "title", style: { marginBottom: "10px" } }, cfg.title || "Tanks & silos"),
          h("div", { class: "grid", style: { gridTemplateColumns: `repeat(auto-fill,minmax(${cfg.min_width || 110}px,1fr))`, gap: "6px" } }, cells),
        ]));
      }
      const st = this._st(cfg.entity);
      if (!st) return this._err("Set a fill-percent entity.");
      const m = this._model(st, cfg), id = cfg.entity;
      const stLabel = m.state === "bad" ? "Critically low" : m.state === "warn" ? "Low" : m.state === "ok" ? "OK" : "—";
      const stColor = m.state === "bad" ? "var(--ms-bad)" : m.state === "warn" ? "var(--ms-warn)" : "var(--ms-good)";
      const kv = (l, v) => v == null || v === "" ? null : h("div", {}, [h("div", { class: "lbl" }, l), h("div", { class: "val" }, esc(v))]);
      const body = h("div", { class: "wrap" }, [
        h("div", { class: "row between" }, [
          h("p", { class: "title click", onclick: () => fireMoreInfo(this, id) }, esc(m.name || id)),
          h("span", { class: "chip" }, [h("span", { class: "dot", style: { background: stColor } }), stLabel]),
        ]),
        h("div", { class: "row", style: { gap: "16px", marginTop: "8px", alignItems: "center" } }, [
          h("div", { class: "click", onclick: () => fireMoreInfo(this, id), style: { flex: "0 0 auto" } }, [this._vesselEl(m, 112)]),
          h("div", { style: { flex: "1 1 auto" } }, [
            h("div", { class: "row", style: { alignItems: "baseline" } }, [
              h("span", { class: "big" }, m.pct == null ? "—" : `${Math.round(m.pct)}`), h("span", { class: "unit" }, "%"),
            ]),
            h("div", { class: "grid", style: { gridTemplateColumns: "1fr 1fr", marginTop: "8px" } }, [
              kv("Volume", m.litres != null ? `${Math.round(m.litres).toLocaleString()} L` : null),
              kv("Capacity", m.cap != null ? `${Math.round(m.cap).toLocaleString()} L` : null),
              kv("Days left", m.days != null ? `${m.days}` : null),
              kv("Low alarm", `${m.low} %`),
            ]),
          ]),
        ]),
      ]);
      this._card(body);
    }
    _vesselEl(m, width) {
      const el = this._vessel(m.shape, m.pct == null ? 0 : m.pct, m.liq, m.state);
      el.setAttribute("width", width); el.setAttribute("height", Math.round(width * 1.34));
      return el;
    }

    _vessel(shape, pct, liq, state) {
      // viewBox 100x130; liquid rises from the bottom. A wave crest animates across the surface.
      const W = 100, H = 130, fillH = (H - 20) * (pct / 100);
      const topY = (H - 10) - fillH;                           // surface y
      const waveId = "w" + Math.random().toString(36).slice(2, 7);
      const clip = "c" + waveId;
      const outline = vesselPath(shape, W, H);
      const amp = pct <= 0 ? 0 : 3;
      const wave = `M0,${topY} q 12,-${amp} 25,0 t 25,0 t 25,0 t 25,0 t 25,0 V${H} H0 Z`;
      const svg = `
        <svg width="112" height="150" viewBox="0 0 ${W} ${H}" role="img" aria-label="${Math.round(pct)} percent full">
          <defs>
            <clipPath id="${clip}"><path d="${outline.inner}"/></clipPath>
            <linearGradient id="${waveId}" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stop-color="${liq}" stop-opacity="0.95"/><stop offset="1" stop-color="${liq}" stop-opacity="0.75"/>
            </linearGradient>
          </defs>
          <path d="${outline.inner}" fill="var(--ms-surface)" stroke="none"/>
          <g clip-path="url(#${clip})">
            <path d="${wave}" fill="url(#${waveId})" style="transition:transform .7s ease">
              <animateTransform attributeName="transform" type="translate" from="-100 0" to="0 0" dur="2.4s" repeatCount="indefinite"/>
            </path>
            <path d="${wave}" fill="${liq}" opacity="0.45">
              <animateTransform attributeName="transform" type="translate" from="0 0" to="-100 0" dur="3.2s" repeatCount="indefinite"/>
            </path>
          </g>
          <path d="${outline.inner}" fill="none" stroke="var(--ms-line)" stroke-width="1" opacity="0.6"/>
          <path d="${outline.body}" fill="none" stroke="var(--ms-ink)" stroke-width="2.4" stroke-linejoin="round" opacity="0.85"/>
          ${outline.extra || ""}
        </svg>`;
      return svgNS(svg);
    }
  }

  function inferShape(a, st) {
    const icon = String((a && a.icon) || (st && st.attributes.icon) || "").toLowerCase();
    if (icon.includes("silo")) return "silo";
    if (icon.includes("trash") || icon.includes("bin") || icon.includes("delete")) return "bin";
    if (icon.includes("wave") || icon.includes("flood") || icon.includes("pool")) return "dam";
    return null;
  }
  function liquidColor(kind, state) {
    if (state === "bad") return "var(--ms-bad)";
    if (state === "warn") return "var(--ms-warn)";
    if (kind === "fuel") return "#b8860b";
    if (kind === "grain") return "#c9a227";
    if (kind === "waste") return "#6d7b3a";
    return "var(--ms-accent)";                                  // water / default
  }
  function vesselPath(shape, W, H) {
    const b = H - 10, t = 10;   // body bottom / top
    if (shape === "silo") {
      return {
        body: `M20,${b} V40 L50,${t} L80,40 V${b} Z`,
        inner: `M22,${b - 1} V41 L50,${t + 3} L78,41 V${b - 1} Z`,
        extra: `<line x1="20" y1="60" x2="80" y2="60" stroke="var(--ms-ink)" stroke-width="1.2" opacity="0.3"/>
                <line x1="20" y1="85" x2="80" y2="85" stroke="var(--ms-ink)" stroke-width="1.2" opacity="0.3"/>`,
      };
    }
    if (shape === "dam") {   // water body between sloped banks
      return {
        body: `M6,${t + 18} L26,${b} H74 L94,${t + 18}`,
        inner: `M9,${t + 20} L27,${b - 1} H73 L91,${t + 20} Z`,
        extra: `<path d="M6,${t + 18} L26,${b} H74 L94,${t + 18}" fill="none" stroke="var(--ms-ink2)" stroke-width="1" opacity="0.4"/>`,
      };
    }
    if (shape === "bin") {   // waste bin: lid + tapered body
      return {
        body: `M24,28 H76 L72,${b} H28 Z`,
        inner: `M26,30 H74 L70.5,${b - 1} H29.5 Z`,
        extra: `<rect x="20" y="20" width="60" height="8" rx="2" fill="none" stroke="var(--ms-ink)" stroke-width="2.4"/>
                <rect x="44" y="14" width="12" height="6" rx="2" fill="none" stroke="var(--ms-ink)" stroke-width="2"/>`,
      };
    }
    // tank: rounded vertical cylinder
    return {
      body: `M24,22 Q24,${t} 50,${t} Q76,${t} 76,22 V${b} Q76,${b + 8} 50,${b + 8} Q24,${b + 8} 24,${b} Z`,
      inner: `M25,22 Q25,${t + 1} 50,${t + 1} Q75,${t + 1} 75,22 V${b} Q75,${b + 6} 50,${b + 6} Q25,${b + 6} 25,${b} Z`,
      extra: `<ellipse cx="50" cy="22" rx="26" ry="8" fill="none" stroke="var(--ms-ink)" stroke-width="1.5" opacity="0.5"/>`,
    };
  }

  // ================================================================ table (row + cell issue highlighting)
  // A column spec: {key, label, align, unit, grow, fmt, warn:{lt|gt|eq|in}, bad:{…}}.
  // A row rule: {when:{field, eq|lt|gt|truthy}, level:"bad"|"warn"}.
  function breach(rule, v) {
    if (rule == null) return false;
    if ("lt" in rule) return num(v) != null && num(v) < rule.lt;
    if ("gt" in rule) return num(v) != null && num(v) > rule.gt;
    if ("eq" in rule) return v === rule.eq;
    if ("in" in rule) return [].concat(rule.in).includes(v);
    if ("truthy" in rule) return !!v === rule.truthy;
    return false;
  }
  // a quick-filter chip's {field, <op>:value} condition against a row
  function matchWhen(when, r) {
    if (!when) return true;
    const op = Object.keys(when).find((k) => k !== "field");
    return breach({ [op]: when[op] }, r[when.field]);
  }
  const PRESETS = {
    devices: {
      role: "fleet_total", path: "devices", title: "Devices",
      filters: [
        { label: "All" },
        { label: "Online", when: { field: "online", eq: true } },
        { label: "Offline", when: { field: "online", eq: false } },
        { label: "Low battery", when: { field: "battery_low", truthy: true } },
        { label: "Weak signal", when: { field: "signal", in: ["poor", "fair", "bad", "very_poor"] } },
      ],
      area_filter: true,
      columns: [
        { key: "name", label: "Device", grow: true },
        { key: "model", label: "Model", muted: true },
        { key: "area", label: "Area", muted: true },
        { key: "battery", label: "Batt", unit: "%", align: "right", warn: { lt: 25 }, bad: { lt: 15 } },
        { key: "last_seen", label: "Last update", align: "right", fmt: (v) => v ? fmtAgo(v) : "never" },
        { key: "rssi", label: "RSSI", unit: "dBm", align: "right", warn: { lt: -110 }, bad: { lt: -120 } },
        { key: "snr", label: "SNR", unit: "dB", align: "right", warn: { lt: -7 } },
        { key: "sf", label: "SF", align: "right", fmt: (v) => v == null ? "—" : "SF" + v, warn: { gt: 10 } },
        { key: "packet_loss", label: "Loss", unit: "%", align: "right", warn: { gt: 5 }, bad: { gt: 20 } },
        { key: "firmware", label: "FW", align: "right", muted: true },
      ],
      row: [{ when: { field: "online", eq: false }, level: "bad" },
            { when: { field: "battery_low", truthy: true }, level: "warn" }],
      issue: (r) => r.online === false ? "offline" : r.battery_low ? "low battery" : null,
      empty: { icon: "mdi:access-point-network", title: "No devices yet",
        hint: "Add devices in Settings → Devices & services → Discovered, or register them on the gateway." },
      allStale: (rows) => rows.length && rows.every((r) => r.online === false)
        ? "Every device is offline — check the gateway and its network link." : null,
    },
    offline: {
      role: "fleet_total", path: "devices", title: "Offline",
      filter: (r) => (num(r.offline_hours) != null && num(r.offline_hours) >= 24) || !r.last_seen,
      columns: [
        { key: "name", label: "Device", grow: true },
        { key: "model", label: "Model", muted: true },
        { key: "area", label: "Area", muted: true },
        { key: "offline_hours", label: "Silent", align: "right",
          fmt: (v) => v == null ? "—" : (v >= 24 ? `${(v / 24).toFixed(1)} d` : `${Math.round(v)} h`) },
        { key: "last_seen", label: "Last seen", align: "right", fmt: (v) => v ? fmtTime(v) : "never" },
        { key: "battery", label: "Batt", unit: "%", align: "right", warn: { lt: 25 }, bad: { lt: 15 } },
      ],
      row: [{ when: { field: "online", eq: false }, level: "bad" }],
      issue: () => "offline",
      empty: { tone: "ok", icon: "mdi:check-circle-outline", title: "All devices reporting",
        hint: "Every device has been heard in the last 24 hours." },
    },
    weak: {
      role: "fleet_total", path: "devices", title: "Weak or lossy",
      filter: (r) => ["poor", "fair", "bad", "very_poor"].includes(r.signal) || num(r.packet_loss) > 5 || num(r.rssi) < -110,
      columns: [
        { key: "name", label: "Device", grow: true },
        { key: "rssi", label: "RSSI", unit: "dBm", align: "right", warn: { lt: -110 }, bad: { lt: -120 } },
        { key: "snr", label: "SNR", unit: "dB", align: "right", warn: { lt: -7 } },
        { key: "sf", label: "SF", align: "right", fmt: (v) => v == null ? "—" : "SF" + v, warn: { gt: 10 } },
        { key: "gateways_heard", label: "GW", align: "right" },
        { key: "packet_loss", label: "Loss", unit: "%", align: "right", warn: { gt: 5 }, bad: { gt: 20 } },
        { key: "gateway", label: "Best gw", muted: true },
      ],
      row: [{ when: { field: "signal", in: ["poor", "bad", "very_poor"] }, level: "bad" },
            { when: { field: "signal", eq: "fair" }, level: "warn" }],
      issue: (r) => ["poor", "bad", "very_poor"].includes(r.signal) ? "weak signal" : (r.signal === "fair" ? "fair signal" : null),
      empty: { tone: "ok", icon: "mdi:check-circle-outline", title: "Good signal everywhere",
        hint: "No weak or lossy links." },
    },
    firmware: {
      role: "fleet_total", path: "devices", title: "Firmware",
      transform: (rows) => {
        const by = {};
        for (const d of rows) { const m = d.model || "?"; (by[m] = by[m] || []).push(d); }
        return Object.keys(by).sort().map((m) => {
          const ds = by[m], vers = [...new Set(ds.filter((d) => d.firmware).map((d) => d.firmware))].sort();
          return { model: m, count: ds.length, versions: vers.join(", "), mixed: vers.length > 1, none: vers.length === 0 };
        });
      },
      columns: [
        { key: "model", label: "Model", grow: true },
        { key: "count", label: "Devices", align: "right" },
        { key: "versions", label: "Firmware", fmt: (v, r) => r.none ? "not reported yet" : (r.mixed ? `mixed: ${v}` : `all on ${v}`) },
      ],
      row: [{ when: { field: "mixed", truthy: true }, level: "warn" }],
      issue: (r) => r.mixed ? "mixed versions" : null,
      empty: { icon: "mdi:chip", title: "No devices yet" },
    },
    // ---- per-device role tables (one entity per row, from its attributes) ----
    cold_chain: {
      source: "entities", role: "cold_chain", title: "Fridges & freezers",
      columns: [
        { key: "device", label: "Unit", grow: true },
        { key: "area", label: "Area", muted: true },
        { key: "temperature", label: "Now", align: "right", fmt: (v) => v == null ? "—" : `${v} °C` },
        { key: "low", label: "Allowed", align: "right", fmt: (v, r) => `${r.low ?? "–"}…${r.high ?? "–"} °C` },
        { key: "min_today", label: "Min / Max", align: "right", fmt: (v, r) => `${r.min_today ?? "–"} / ${r.max_today ?? "–"}` },
        { key: "_state", label: "Out today", align: "right", fmt: (v, r) => `${v == null || v === "unknown" ? 0 : v} min${r.excursions_today ? ` (${r.excursions_today}×)` : ""}` },
        { key: "door_open", label: "Door", fmt: (v) => v == null ? "—" : (v ? "open" : "closed") },
      ],
      row: [{ when: { field: "alarm", truthy: true }, level: "bad" }],
      issue: (r) => r.alarm ? "out of range" : null,
      empty: { icon: "mdi:fridge-outline", title: "No fridge or freezer probes",
        hint: "Open a temperature sensor → Configure → Purpose → Fridge / cold room or Freezer." },
    },
    compressors: {
      source: "entities", role: "load", group: "cold_chain", title: "Compressors",
      columns: [
        { key: "device", label: "Compressor", grow: true },
        { key: "area", label: "Area", muted: true },
        { key: "running", label: "Now", fmt: (v) => v ? "Running" : "Off" },
        { key: "duty_today", label: "Duty today", align: "right", unit: "%" },
        { key: "duty_24h", label: "Duty 24 h", align: "right", unit: "%" },
        { key: "starts_today", label: "Starts", align: "right" },
      ],
      row: [{ when: { field: "ran_too_long", truthy: true }, level: "bad" }, { when: { field: "not_running", truthy: true }, level: "bad" }],
      issue: (r) => (r.ran_too_long || r.not_running) ? "check compressor" : null,
      empty: { icon: "mdi:heat-pump-outline", title: "No compressor clamps",
        hint: "Fit a CT clamp on the fridge → Configure → Purpose → Fridge / cold room." },
    },
    loads: {
      source: "entities", role: "load", title: "Loads",
      columns: [
        { key: "device", label: "Load", grow: true },
        { key: "purpose_label", label: "What", muted: true },
        { key: "area", label: "Area", muted: true },
        { key: "running", label: "Now", fmt: (v) => v ? "On" : "Off" },
        { key: "_state", label: "Run today", align: "right", fmt: (v) => `${v == null ? "–" : v} h` },
        { key: "duty_24h", label: "Duty 24 h", align: "right", unit: "%" },
        { key: "starts_today", label: "Starts", align: "right" },
      ],
      row: [{ when: { field: "ran_too_long", truthy: true }, level: "bad" }, { when: { field: "not_running", truthy: true }, level: "bad" },
            { when: { field: "after_hours", truthy: true }, level: "warn" }, { when: { field: "service_due", truthy: true }, level: "warn" }],
      issue: (r) => (r.ran_too_long || r.not_running) ? "check load" : (r.after_hours ? "after hours" : (r.service_due ? "service due" : null)),
      empty: { icon: "mdi:lightning-bolt", title: "No loads yet",
        hint: "Fit a CT clamp or smart socket → Configure → Purpose (AC, lighting, geyser …)." },
    },
    pumps: {
      source: "entities", role: "pump", title: "Pumps",
      columns: [
        { key: "device", label: "Pump", grow: true },
        { key: "area", label: "Area", muted: true },
        { key: "running", label: "Now", fmt: (v) => v ? "Running" : "Off" },
        { key: "current", label: "Current", align: "right", unit: "A" },
        { key: "normal_current", label: "Normal", align: "right", fmt: (v) => v == null ? "learning" : `${v} A` },
        { key: "starts_last_hour", label: "Starts/h", align: "right" },
        { key: "_state", label: "Run h", align: "right" },
      ],
      row: [{ when: { field: "dry_run", truthy: true }, level: "bad" }, { when: { field: "overload", truthy: true }, level: "bad" },
            { when: { field: "short_cycling", truthy: true }, level: "warn" }],
      issue: (r) => r.dry_run ? "dry-run" : (r.overload ? "overload" : (r.short_cycling ? "short-cycling" : null)),
      empty: { icon: "mdi:pump", title: "No pumps yet",
        hint: "Open a current clamp (CT101 / CT103 …) → Configure → Purpose → Pump." },
    },
    pivots: {
      source: "entities", role: "pivot", title: "Centre pivots",
      columns: [
        { key: "device", label: "Pivot", grow: true },
        { key: "status", label: "Status" },
        { key: "angle", label: "Angle", align: "right", fmt: (v) => v == null ? "—" : `${Math.round(v)}°` },
        { key: "speed", label: "Speed", align: "right", unit: "%" },
        { key: "finish_in_h", label: "Finishes in", align: "right", fmt: (v) => v == null ? "—" : `${Math.round(v * 10) / 10} h` },
      ],
      row: [{ when: { field: "status", in: ["stalled", "fault", "stuck", "stopped"] }, level: "bad" }],
      issue: (r) => ["stalled", "fault", "stuck", "stopped"].includes(r.status) ? r.status : null,
      empty: { icon: "mdi:rotate-right", title: "No centre pivots",
        hint: "Open the AT101 on the end tower → Configure → Centre pivot." },
    },
    // ---- fleet batteries, service log and gateways (from the aggregate sensors) ----
    batteries: {
      role: "fleet_total", path: "devices", title: "Batteries",
      filter: (r) => r.battery != null,
      transform: (rows) => rows.slice().sort((a, b) => {
        const da = a.battery_days_left, db = b.battery_days_left;
        if (da == null && db == null) return 0;
        if (da == null) return 1; if (db == null) return -1; return da - db;
      }),
      columns: [
        { key: "name", label: "Device", grow: true },
        { key: "area", label: "Area", muted: true },
        { key: "battery", label: "Battery", unit: "%", align: "right", warn: { lt: 25 }, bad: { lt: 15 } },
        { key: "battery_days_left", label: "Days left", align: "right", warn: { lt: 90 }, bad: { lt: 30 },
          fmt: (v, r) => v == null ? (r.battery_low ? "low now" : "—") : v },
        { key: "battery_replace_by", label: "Replace by", align: "right", fmt: (v) => v || "—" },
        { key: "battery_forecast", label: "Forecast", muted: true, fmt: (v) => v || "—" },
      ],
      row: [{ when: { field: "battery_low", truthy: true }, level: "warn" },
            { when: { field: "battery_days_left", lt: 30 }, level: "bad" }],
      issue: (r) => (r.battery_low || (r.battery_days_left != null && r.battery_days_left <= 30)) ? "replace soon" : null,
      empty: { icon: "mdi:battery-check", title: "No battery forecasts yet",
        hint: "Forecasts appear after about two weeks of readings." },
    },
    batteries_due: {                                   // only batteries that need attention (for the Overview)
      role: "fleet_total", path: "devices", title: "Batteries due",
      filter: (r) => r.battery != null && (r.battery_low || (num(r.battery_days_left) != null && num(r.battery_days_left) <= 90)),
      transform: (rows) => rows.slice().sort((a, b) => {
        const da = a.battery_days_left, db = b.battery_days_left;
        if (da == null && db == null) return 0;
        if (da == null) return 1; if (db == null) return -1; return da - db;
      }),
      columns: [
        { key: "name", label: "Device", grow: true },
        { key: "area", label: "Area", muted: true },
        { key: "battery", label: "Battery", unit: "%", align: "right", warn: { lt: 25 }, bad: { lt: 15 } },
        { key: "battery_days_left", label: "Days left", align: "right", warn: { lt: 90 }, bad: { lt: 30 },
          fmt: (v, r) => v == null ? (r.battery_low ? "low now" : "—") : v },
        { key: "battery_replace_by", label: "Replace by", align: "right", fmt: (v) => v || "—" },
        { key: "battery_forecast", label: "Forecast", muted: true, fmt: (v) => v || "—" },
      ],
      row: [{ when: { field: "battery_low", truthy: true }, level: "warn" },
            { when: { field: "battery_days_left", lt: 30 }, level: "bad" }],
      issue: (r) => (r.battery_low || (r.battery_days_left != null && r.battery_days_left <= 30)) ? "replace soon" : null,
      empty: { tone: "ok", icon: "mdi:battery-check", title: "No batteries need attention",
        hint: "Nothing low or due within 90 days. The full list is on the Devices tab." },
    },
    service: {
      role: "fleet_total", path: "devices", title: "Service history",
      transform: (rows) => {
        const out = [];
        for (const d of rows) for (const e of (d.service || [])) out.push({ ...e, name: d.name });
        out.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
        return out.slice(0, 50);
      },
      columns: [
        { key: "at", label: "Date", align: "right", fmt: (v) => v ? fmtTime(v) : "—" },
        { key: "name", label: "Device", grow: true },
        { key: "kind", label: "Type", fmt: (v) => ({ battery_replaced: "Battery", firmware: "Firmware", profile: "Profile", maintenance: "Maintenance" }[v] || v || "Note") },
        { key: "text", label: "Note", grow: true },
        { key: "by", label: "By", muted: true, fmt: (v) => v || "—" },
      ],
      empty: { icon: "mdi:history", title: "No service entries yet",
        hint: "Battery and firmware changes log themselves; add notes with the Log service action." },
    },
    gateways: {
      role: "net_gateways_online", path: "gateways", title: "Gateways",
      transform: (rows) => rows.slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))),
      columns: [
        { key: "name", label: "Gateway", grow: true },
        { key: "online", label: "Status", fmt: (v) => v === true ? "Online" : (v === false ? "Offline" : "Unknown") },
        { key: "packets_today", label: "Packets today", align: "right" },
        { key: "devices_today", label: "Devices today", align: "right" },
      ],
      row: [{ when: { field: "online", eq: false }, level: "bad" }],
      issue: (r) => r.online === false ? "offline" : null,
      empty: { icon: "mdi:router-wireless", title: "No gateways seen yet",
        hint: "Gateways appear with the first uplink that lists them." },
    },
    tanks: {
      source: "entities", role: "tank", title: "Tanks", filter: (r) => !r.is_silo,
      columns: [
        { key: "device", label: "Tank", grow: true },
        { key: "area", label: "Area", muted: true },
        { key: "fill", label: "Fill", align: "right", unit: "%", warn: { lt: 20 } },
        { key: "_state", label: "Volume", align: "right",
          fmt: (v, r) => (v == null || v === "unknown") ? "—" : `${v} / ${r.capacity_l != null ? Math.round(r.capacity_l) : "–"} L` },
        { key: "usage_per_day", label: "Uses/day", align: "right", fmt: (v) => v == null ? "—" : `${Math.round(v)} L` },
        { key: "days_left", label: "Days left", align: "right", fmt: (v) => v == null ? "—" : v },
      ],
      row: [{ when: { field: "sudden_drop", truthy: true }, level: "bad" }, { when: { field: "low", truthy: true }, level: "warn" }],
      issue: (r) => r.sudden_drop ? "sudden drop" : (r.low ? "low" : null),
      empty: { icon: "mdi:storage-tank-outline", title: "No water or fuel tanks yet",
        hint: "Open a level sensor's device → Configure → Tank or silo, and set what it holds." },
    },
    silos: {                                                 // grain / feed silos (Farm dashboard)
      source: "entities", role: "tank", title: "Silos", filter: (r) => !!r.is_silo,
      columns: [
        { key: "device", label: "Silo", grow: true },
        { key: "area", label: "Area", muted: true },
        { key: "fill", label: "Fill", align: "right", unit: "%", warn: { lt: 20 } },
        { key: "_state", label: "Contents", align: "right",
          fmt: (v, r) => r.mass_t != null ? `${r.mass_t} t` : ((v == null || v === "unknown") ? "—" : `${v} / ${r.capacity_l != null ? Math.round(r.capacity_l) : "–"} L`) },
        { key: "usage_per_day", label: "Used/day", align: "right", fmt: (v) => v == null ? "—" : `${Math.round(v)} L` },
        { key: "days_left", label: "Days left", align: "right", fmt: (v) => v == null ? "—" : v },
      ],
      row: [{ when: { field: "sudden_drop", truthy: true }, level: "bad" }, { when: { field: "low", truthy: true }, level: "warn" }],
      issue: (r) => r.sudden_drop ? "sudden drop" : (r.low ? "low" : null),
      empty: { icon: "mdi:silo", title: "No silos yet",
        hint: "Open a level sensor's device → Configure → Tank or silo, and set 'Grain or feed'." },
    },
    // ---- building analytics (sensors tagged by `kind`, grouped by HA area) ----
    comfort: {
      source: "entities", match: { attr: "kind", eq: "comfort", has: "area" }, title: "Comfort per area",
      transform: (rows) => rows.slice().sort((a, b) => String(a.area || "").localeCompare(String(b.area || ""))),
      columns: [
        { key: "area", label: "Area", grow: true },
        { key: "_state", label: "Comfort", align: "right", warn: { lt: 50 },
          fmt: (v) => { const n = num(v); return (n == null || n < 0) ? "—" : `${n} / 100`; } },
        { key: "temperature", label: "Temp", align: "right", fmt: (v) => v == null ? "—" : `${v} °C` },
        { key: "humidity", label: "Humidity", align: "right", fmt: (v) => v == null ? "—" : `${v} %` },
        { key: "co2", label: "CO₂", align: "right", fmt: (v) => v == null ? "—" : `${v} ppm` },
      ],
      row: [{ when: { field: "_state", lt: 50 }, level: "warn" }],
      empty: { icon: "mdi:emoticon-happy-outline", title: "No area comfort sensors yet",
        hint: "Assign devices with temperature / humidity / CO₂ to areas." },
    },
    utilisation: {
      source: "entities", match: { has: "utilisation_today" }, title: "Utilisation today",
      transform: (rows) => rows.slice().sort((a, b) => String(a.area || "").localeCompare(String(b.area || ""))),
      columns: [
        { key: "area", label: "Area", grow: true },
        { key: "utilisation_today", label: "Utilisation", align: "right", unit: "%",
          fmt: (v) => v == null ? "closed / outside hours" : `${v} %` },
      ],
      empty: { icon: "mdi:chart-donut", title: "No occupancy sensors yet",
        hint: "People counters, PIR and desk sensors fill this in." },
    },
  };
  function fmtTime(iso) {
    const t = Date.parse(iso); if (!Number.isFinite(t)) return "—";
    try { return new Date(t).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return new Date(t).toISOString().slice(0, 16).replace("T", " "); }
  }

  class TableCard extends Base {
    static getStubConfig() { return { preset: "devices" }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }  // tables always read best full width
    _pre() { return (this._cfg.preset && PRESETS[this._cfg.preset]) || {}; }
    _watch() {
      if (this._cfg.entity) return [this._cfg.entity];
      const p = this._pre(), ids = [];
      if (p.match) {
        const m = p.match;
        for (const id in this._hass.states) {
          if (!id.startsWith("sensor.")) continue;
          const a = this._hass.states[id].attributes;
          if (m.attr && a[m.attr] !== m.eq) continue;
          if (m.has && a[m.has] === undefined) continue;
          if (!m.attr && !m.has) continue;
          ids.push(id);
        }
        return ids;
      }
      const role = this._cfg.role || p.role;
      for (const id in this._hass.states) if (id.startsWith("sensor.") && this._hass.states[id].attributes.milesight_role === role) ids.push(id);
      return ids;
    }
    _rows() {
      const p = this._pre(), path = this._cfg.path || p.path || "devices";
      let rows;
      if (Array.isArray(this._cfg.rows)) {
        rows = this._cfg.rows;
      } else if (p.source === "entities") {
        // one row per entity, from its attributes. Matched either by milesight_role (optionally + group),
        // or by a generic attribute match {attr, eq} (e.g. kind=comfort) for the analytics sensors.
        const S = this._hass.states, reg = this._hass.entities || {}, dom = (p.domain || "sensor") + ".";
        const role = this._cfg.role || p.role, grp = p.group, m = p.match;
        rows = [];
        for (const id in S) {
          if (!id.startsWith(dom)) continue;
          const a = S[id].attributes;
          if (m) { if (a[m.attr] !== m.eq || (m.has && a[m.has] === undefined)) continue; }
          else if (a.milesight_role !== role || (grp && a.group !== grp)) continue;
          rows.push({ ...a, _state: S[id].state, entity_id: id, device_id: reg[id] && reg[id].device_id });
        }
      } else {
        let src = this._cfg.entity ? this._st(this._cfg.entity) : null;
        if (!src) { const ids = this._watch(); src = ids.length ? this._st(ids[0]) : null; }
        rows = (src && Array.isArray(src.attributes[path])) ? src.attributes[path] : [];
      }
      if (p.transform) rows = p.transform(rows);
      if (p.filter) rows = rows.filter(p.filter);
      if (this._cfg.area || this._cfg.purpose) rows = rows.filter((r) => scopeMatch(this._cfg, r));
      return rows;
    }
    _openRow(r) {
      if (!r.device_id && !r.entity_id) return;
      if (this._cfg.link === "more-info") {
        const reg = this._hass.entities || {};
        const ent = r.entity_id || (r.device_id && Object.keys(reg).find((e) => reg[e].device_id === r.device_id));
        if (ent) return fireMoreInfo(this, ent);
        if (r.device_id) { history.pushState(null, "", "/config/devices/device/" + r.device_id); window.dispatchEvent(new CustomEvent("location-changed", { bubbles: true, composed: true })); }
        return;
      }
      // default: route to the per-device page (a "device" view in the same dashboard)
      const view = this._cfg.device_view || "device";
      const base = location.pathname.replace(/\/[^/]*$/, "/" + view);
      const q = r.device_id ? "device=" + encodeURIComponent(r.device_id) : "entity=" + encodeURIComponent(r.entity_id);
      history.pushState(null, "", base + "?" + q);
      window.dispatchEvent(new CustomEvent("location-changed", { bubbles: true, composed: true }));
    }
    setConfig(cfg) {
      this._cfg = cfg || {};
      try { const s = localStorage.getItem(this._pkey()); if (s) this._sort = JSON.parse(s); } catch (e) { /* private mode */ }
      this._lastSig = null; this._render();
    }
    _pkey() { const c = this._cfg; return "msTableSort:" + (c.preset || "") + ":" + (c.entity || "") + ":" + (c.title || ""); }
    _saveSort() {
      try { this._sort ? localStorage.setItem(this._pkey(), JSON.stringify(this._sort)) : localStorage.removeItem(this._pkey()); }
      catch (e) { /* private mode */ }
    }
    _disp(c, r) {
      const v = r[c.key];
      let d = c.fmt ? c.fmt(v, r) : (v == null || v === "" ? "" : v);
      if (!c.fmt && c.unit != null && v != null && v !== "") d = `${v} ${c.unit}`;
      return d;
    }
    _exportCsv(cols, rows) {
      const q = (s) => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
      const lines = [cols.map((c) => q(c.label || c.key)).join(",")]
        .concat(rows.map((r) => cols.map((c) => q(this._disp(c, r))).join(",")));
      try {
        const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = ((this._cfg.title && this._cfg.title !== false ? this._cfg.title : this._cfg.preset) || "table") + ".csv";
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } catch (e) { /* download blocked */ }
    }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, p = this._pre();
      const cols = cfg.columns || p.columns || [];
      const rowRules = cfg.row || p.row || [];
      const title = cfg.title != null ? cfg.title : p.title;
      const rowLevel = (r) => {
        let lvl = null;
        for (const rr of rowRules) {
          const op = Object.keys(rr.when).find((k) => k !== "field");
          if (breach({ [op]: rr.when[op] }, r[rr.when.field])) lvl = rr.level === "bad" ? "bad" : (lvl || rr.level);
        }
        return lvl;
      };
      let rows = this._rows();
      if (cfg.only_issues) rows = rows.filter((r) => rowLevel(r));
      const total = rows.length;
      // quick-filter chips (status) and an area dropdown, applied before the free-text filter
      const chips = cfg.filters || p.filters || [];
      const areaFilter = (cfg.area_filter != null ? cfg.area_filter : p.area_filter) && !cfg.area;
      const areas = areaFilter ? [...new Set(rows.map((r) => r.area).filter((a) => a != null && a !== ""))]
        .sort((a, b) => String(a).localeCompare(String(b))) : [];
      if (this._area && areas.includes(this._area)) rows = rows.filter((r) => r.area === this._area);
      const activeChip = chips[this._filterIdx || 0] || chips[0];
      if (activeChip && activeChip.when) rows = rows.filter((r) => matchWhen(activeChip.when, r));
      const q = (this._q || "").trim().toLowerCase();
      if (q) rows = rows.filter((r) => cols.some((c) => String(this._disp(c, r)).toLowerCase().includes(q)));
      const sortable = cfg.sortable !== false;
      if (this._sort) {                                    // user-chosen column sort
        const { key, dir } = this._sort;
        rows = rows.slice().sort((a, b) => {
          const va = a[key], vb = b[key], na = num(va), nb = num(vb);
          let c = (na != null && nb != null) ? na - nb : String(va == null ? "" : va).localeCompare(String(vb == null ? "" : vb));
          return dir === "desc" ? -c : c;
        });
      }
      const css = `
        table{width:100%;border-collapse:collapse;font-size:13px}
        th{font:600 11px/1 inherit;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em;
          text-align:left;padding:6px 8px;border-bottom:1px solid var(--ms-line)}
        td{padding:7px 8px;border-bottom:1px solid var(--ms-line);color:var(--ms-ink);white-space:nowrap}
        tr:last-child td{border-bottom:none}
        td.muted{color:var(--ms-ink2)}
        td.r,th.r{text-align:right;font-variant-numeric:tabular-nums}
        td.grow{white-space:normal}
        tr.issue td{position:relative}
        tr.bad{background:color-mix(in srgb, var(--ms-bad) 9%, transparent)}
        tr.warn{background:color-mix(in srgb, var(--ms-warn) 10%, transparent)}
        tr.bad td:first-child{box-shadow:inset 3px 0 0 var(--ms-bad)}
        tr.warn td:first-child{box-shadow:inset 3px 0 0 var(--ms-warn)}
        td.cell-bad{color:var(--ms-bad);font-weight:700}
        td.cell-warn{color:var(--ms-warn);font-weight:700}
        .cw{overflow-x:auto}
        .ico{margin-right:5px;font-size:11px}
        .empty{color:var(--ms-ink2);padding:10px 2px}
        th.s{cursor:pointer;user-select:none}
        th.s:hover{color:var(--ms-ink)}
        .ar{margin-left:4px;opacity:.7;font-size:10px}
        tr.rowclick{cursor:pointer}
        tr.rowclick:hover td{background:color-mix(in srgb, var(--ms-ink) 5%, transparent)}
        .tb{display:flex;align-items:center;gap:8px;margin-bottom:8px}
        .search{flex:1 1 auto;min-width:0;font:inherit;font-size:13px;color:var(--ms-ink);
          background:color-mix(in srgb, var(--ms-ink) 5%, transparent);border:1px solid var(--ms-line);
          border-radius:8px;padding:6px 10px;outline:none}
        .search:focus{border-color:var(--ms-accent)}
        .count{font-size:12px;color:var(--ms-ink2);white-space:nowrap}
        .csv{flex:0 0 auto;font:inherit;font-size:12px;color:var(--ms-ink2);cursor:pointer;
          background:none;border:1px solid var(--ms-line);border-radius:8px;padding:5px 10px}
        .csv:hover{color:var(--ms-ink);border-color:var(--ms-accent)}
        .fb{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:8px}
        .chip{font:inherit;font-size:12.5px;color:var(--ms-ink2);cursor:pointer;background:none;
          border:1px solid var(--ms-line);border-radius:20px;padding:5px 12px;white-space:nowrap}
        .chip:hover{color:var(--ms-ink);border-color:var(--ms-accent)}
        .chip.on{color:var(--ms-accent);border-color:var(--ms-accent);
          background:color-mix(in srgb, var(--ms-accent) 12%, transparent);font-weight:600}
        .fsel{margin-left:auto;font:inherit;font-size:12.5px;color:var(--ms-ink);cursor:pointer;
          background:color-mix(in srgb, var(--ms-ink) 5%, transparent);border:1px solid var(--ms-line);
          border-radius:8px;padding:5px 10px;outline:none}
        .fsel:focus{border-color:var(--ms-accent)}
      `;
      this._css = css;
      const showSearch = cfg.search !== false && total > 5;
      const showCsv = cfg.csv !== false && total > 0;
      let searchInput = null;
      const toolbar = (showSearch || showCsv) ? h("div", { class: "tb" }, [
        showSearch ? (searchInput = h("input", { class: "search", type: "text", value: this._q || "",
          placeholder: "Filter…", oninput: (e) => { this._q = e.target.value; this._focusSearch = true; this._render(); } })) : h("div", { style: { flex: "1" } }),
        (rows.length !== total) ? h("span", { class: "count" }, `${rows.length}/${total}`) : null,
        showCsv ? h("button", { class: "csv", onclick: () => this._exportCsv(cols, rows), title: "Download CSV" }, "⭳ CSV") : null,
      ]) : null;
      // quick-filter chips + area dropdown row (only when there is data and something to filter by)
      const showChips = chips.length > 1 && total > 0;
      const showArea = areas.length > 1;
      const fbKids = [];
      if (showChips) chips.forEach((f, i) => fbKids.push(h("button",
        { class: "chip" + ((this._filterIdx || 0) === i ? " on" : ""),
          onclick: () => { this._filterIdx = i; this._render(); } }, esc(f.label))));
      if (showArea) fbKids.push(h("select", { class: "fsel",
        onchange: (e) => { this._area = e.target.value || null; this._render(); } },
        [h("option", { value: "" }, "All areas")].concat(areas.map((a) =>
          h("option", { value: a, selected: this._area === a ? "selected" : null }, esc(a))))));
      const filterbar = fbKids.length ? h("div", { class: "fb" }, fbKids) : null;
      const head = h("tr", {}, cols.map((c) => {
        const active = this._sort && this._sort.key === c.key;
        const th = h("th", { class: (c.align === "right" ? "r " : "") + (sortable ? "s" : "") },
          [esc(c.label || c.key), active ? h("span", { class: "ar" }, this._sort.dir === "desc" ? "▼" : "▲") : null]);
        if (sortable) th.onclick = () => {
          const dir = (active && this._sort.dir === "asc") ? "desc" : "asc";
          this._sort = { key: c.key, dir }; this._saveSort(); this._render();
        };
        return th;
      }));
      const body = rows.map((r) => {
        const lvl = rowLevel(r);
        const issue = p.issue ? p.issue(r) : null;
        const clickable = !!(r.device_id || r.entity_id);
        const tds = cols.map((c, i) => {
          let v = r[c.key];
          const cellBad = breach(c.bad, v), cellWarn = !cellBad && breach(c.warn, v);
          let disp = c.fmt ? c.fmt(v, r) : (v == null || v === "" ? "—" : v);
          if (!c.fmt && c.unit != null && v != null && v !== "") disp = `${v} ${c.unit}`;
          const cls = [c.align === "right" ? "r" : "", c.grow ? "grow" : "", c.muted ? "muted" : "",
            cellBad ? "cell-bad" : cellWarn ? "cell-warn" : ""].filter(Boolean).join(" ");
          const kids = (i === 0 && issue) ? [h("span", { class: "ico", title: issue }, lvl === "bad" ? "⛔" : "⚠"), esc(disp)] : esc(disp);
          return h("td", { class: cls }, kids);
        });
        const tr = h("tr", { class: "issue " + (lvl || "") + (clickable ? " rowclick" : "") }, tds);
        if (clickable) tr.onclick = () => this._openRow(r);
        return tr;
      });
      // a "data not arriving" warning: every row present but all offline/stale — a safety signal, not setup guidance
      const staleMsg = (!q && p.allStale) ? p.allStale(rows) : null;
      const warnbar = staleMsg ? h("div", { class: "warnbar" },
        [h("ha-icon", { icon: "mdi:alert" }), h("span", {}, staleMsg)]) : null;
      const filtered = q || (this._area && areas.includes(this._area)) || (activeChip && activeChip.when);
      let table;
      if (rows.length) {
        table = h("div", { class: "cw" }, [h("table", {}, [h("thead", {}, head), h("tbody", {}, body)])]);
      } else if (filtered) {
        table = emptyState({ icon: "mdi:magnify", title: "Nothing matches your filter",
          action: { label: "Clear filters", onClick: () => { this._q = ""; this._filterIdx = 0; this._area = null; this._render(); } } });
      } else {
        table = emptyState(emptyOpts(cfg.empty || p.empty, "mdi:table-search"));
      }
      this._card(h("div", { class: "wrap" }, [
        title === false ? null : h("p", { class: "title", style: { marginBottom: "8px" } }, title || "Devices"),
        filterbar, toolbar, warnbar, table,
      ]));
      if (this._focusSearch && searchInput) {              // keep the caret in the filter box while typing
        const el = this.shadowRoot.querySelector(".search");
        if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) { /* ignore */ } }
        this._focusSearch = false;
      }
    }
  }

  // ================================================================ gauge (multi-type, switchable, animated)
  const GTYPES = {
    arc: { start: -135, sweep: 270, needle: true, label: "Arc" },
    semicircle: { start: -90, sweep: 180, needle: true, label: "Half" },
    ring: { start: 0, sweep: 359.99, needle: false, label: "Ring" },
    bar: { bar: true, label: "Bar" },
  };
  const gpolar = (cx, cy, r, deg) => { const a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  function garc(cx, cy, r, start, sweep) {
    const [x0, y0] = gpolar(cx, cy, r, start), [x1, y1] = gpolar(cx, cy, r, start + sweep);
    return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${Math.abs(sweep) > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }
  function niceStep(range, target) {
    const raw = (range || 1) / (target || 6), mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  }
  function niceTicks(mn, mx, target) {
    const step = niceStep(mx - mn, target), out = [];
    for (let v = Math.ceil(mn / step - 1e-9) * step; v <= mx + 1e-9; v += step) out.push(Math.round(v / step) * step);
    return { ticks: out, step };
  }
  function fmtTick(v) {
    const r = Math.round(v * 100) / 100;
    return Math.abs(r) >= 1000 ? r.toLocaleString() : String(r);
  }
  const gColorName = { good: "var(--ms-good)", warn: "var(--ms-warn)", bad: "var(--ms-bad)", accent: "var(--ms-accent)",
    green: "var(--ms-good)", yellow: "var(--ms-warn)", amber: "var(--ms-warn)", red: "var(--ms-bad)" };
  const gResolve = (c) => gColorName[c] || c || "var(--ms-accent)";

  class GaugeCard extends Base {
    static getStubConfig() { return { entity: "", min: 0, max: 100 }; }
    setConfig(cfg) { this._cfg = cfg || {}; this._type = this._loadType(); this._built = false; this._g = null; this._render(); }
    set hass(hass) {
      this._hass = hass;
      const st = this._st(this._cfg.entity);
      const sig = st ? st.state + "@" + st.last_changed : "∅";
      if (!this._built) { this._render(); return; }
      if (sig !== this._lastSig) { this._lastSig = sig; this._update(); }
    }
    _types() { return (this._cfg.types || ["arc", "semicircle", "ring", "bar"]).filter((t) => GTYPES[t]); }
    _tkey() { const c = this._cfg; return "msGaugeType:" + (c.entity || "") + ":" + (c.title || c.name || ""); }
    _loadType() {
      let t = this._cfg.shape || "arc";
      try { const s = localStorage.getItem(this._tkey()); if (s && GTYPES[s]) t = s; } catch (e) { /* private */ }
      return GTYPES[t] ? t : "arc";
    }
    _setType(t) { this._type = t; this._built = false; try { localStorage.setItem(this._tkey(), t); } catch (e) { /* private */ } this._render(); }
    _segs() {
      const c = this._cfg;
      if (Array.isArray(c.segments)) return c.segments.map((s) => ({ from: num(s.from), color: gResolve(s.color) })).sort((a, b) => a.from - b.from);
      if (c.severity) { const s = c.severity, o = [];
        if (s.green != null) o.push({ from: num(s.green), color: "var(--ms-good)" });
        if (s.yellow != null) o.push({ from: num(s.yellow), color: "var(--ms-warn)" });
        if (s.red != null) o.push({ from: num(s.red), color: "var(--ms-bad)" });
        return o.sort((a, b) => a.from - b.from); }
      return [];
    }
    _vals() {
      const st = this._st(this._cfg.entity), v = st ? num(st.state) : null;
      const mn = num(this._cfg.min) != null ? num(this._cfg.min) : 0, mx = num(this._cfg.max) != null ? num(this._cfg.max) : 100;
      const pct = v == null ? 0 : clamp((v - mn) / ((mx - mn) || 1) * 100, 0, 100);
      const segs = this._segs();
      let col = this._cfg.color ? gResolve(this._cfg.color) : "var(--ms-accent)";
      for (const s of segs) if (v != null && v >= s.from) col = s.color;
      return { st, v, mn, mx, pct, col, segs, unit: (st && st.attributes.unit_of_measurement) || this._cfg.unit || "" };
    }
    _switcher() {
      const types = this._types();
      if (this._cfg.switchable === false || types.length < 2) return null;
      return h("div", { class: "gsw" }, types.map((t) => {
        const b = h("button", { class: "gt" + (t === this._type ? " on" : ""), onclick: () => this._setType(t) }, GTYPES[t].label);
        return b;
      }));
    }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, t = this._type, spec = GTYPES[t];
      const name = cfg.name || (this._st(cfg.entity) && this._st(cfg.entity).attributes.friendly_name) || cfg.entity || "Gauge";
      this._css = `
        .gwrap{padding:12px 16px 14px;text-align:center}
        .gsvg{display:block;margin:0 auto;max-width:100%}
        .gval{font-weight:680;fill:var(--ms-ink)}
        .gunit{fill:var(--ms-ink2)}
        .gname{font-size:14px;color:var(--ms-ink);margin-top:2px}
        .gsub{font-size:12px;color:var(--ms-ink2)}
        .gsw{display:inline-flex;gap:4px;margin-top:10px;border:1px solid var(--ms-line);border-radius:999px;padding:3px}
        .gt{font:inherit;font-size:12px;color:var(--ms-ink2);background:none;border:none;border-radius:999px;padding:4px 11px;cursor:pointer}
        .gt.on{background:var(--ms-accent);color:#fff}
        .gtrack{fill:none;stroke:var(--ms-line)}
        .gzone{fill:none;stroke-linecap:butt;stroke-opacity:.5}
        .gfill{fill:none;stroke-linecap:round;transition:stroke-dashoffset .9s cubic-bezier(.25,.1,.25,1),stroke .4s}
        .gneedle,.gmark{transition:transform .9s cubic-bezier(.25,.1,.25,1)}
        .gbarfill{transition:width .9s cubic-bezier(.25,.1,.25,1),fill .4s}
        .gbarmark{transition:transform .9s cubic-bezier(.25,.1,.25,1)}
      `;
      const click = () => fireMoreInfo(this, cfg.entity);
      const vv = this._vals(), segs = vv.segs, mn = vv.mn, mx = vv.mx, zoned = segs.length > 0;
      let svg;
      if (spec.bar) {
        const bx = (val) => 12 + 176 * clamp((val - mn) / ((mx - mn) || 1), 0, 1);
        const zoneRects = zoned ? segs.map((s, i) => {
          const from = Math.max(mn, s.from), to = i + 1 < segs.length ? segs[i + 1].from : mx;
          if (to <= from) return "";
          return `<rect x="${bx(from).toFixed(1)}" y="40" width="${(bx(to) - bx(from)).toFixed(1)}" height="12" fill="${s.color}" fill-opacity="0.5"/>`;
        }).join("") : "";
        svg = svgNS(`<svg class="gsvg" width="100%" height="76" viewBox="0 0 200 76">
          <text class="gval" x="100" y="26" text-anchor="middle" font-size="26" data-val>–</text>
          <rect class="gtrack" x="12" y="40" width="176" height="12" rx="6" stroke-width="0" fill="var(--ms-line)"/>
          ${zoneRects}
          ${zoned ? `<g class="gbarmark" data-marker style="transform:translateX(0px)"><rect x="10" y="35" width="4" height="22" rx="2" fill="var(--ms-ink)"/></g>`
            : `<rect class="gbarfill" x="12" y="40" width="0" height="12" rx="6" data-fill/>`}
          <text class="gsub" x="12" y="68" font-size="10" data-min>0</text>
          <text class="gsub" x="188" y="68" text-anchor="end" font-size="10" data-max>100</text>
        </svg>`);
      } else {
        const ring = t === "ring", half = t === "semicircle";
        const showTicks = cfg.ticks !== false && !ring;      // scale labels for arc / half only
        const cx = 100, cy = half ? 96 : 100, r = ring ? 74 : showTicks ? 60 : 74, sw = ring ? 11 : 12;
        const track = garc(cx, cy, r, spec.start, spec.sweep);
        const valY = ring ? cy + 2 : half ? cy + 30 : cy + 42;    // clear of the needle/pivot
        const vbH = half ? 140 : ring ? 200 : 182;
        const ang = (val) => spec.start + clamp((val - mn) / ((mx - mn) || 1), 0, 1) * spec.sweep;
        let ticksSvg = "";
        if (showTicks) {
          const nt = niceTicks(mn, mx, cfg.tick_count || 6), rt0 = r + sw / 2 + 2, rl = rt0 + 7 + 9;
          const minor = nt.step / (cfg.minor || 5), parts = [];
          // labels at the nice ticks, plus the two endpoints when they are not right next to a tick
          const labels = nt.ticks.slice();
          if (Math.abs(mn - (nt.ticks[0] ?? mn)) > nt.step * 0.35) labels.unshift(mn);
          if (Math.abs(mx - (nt.ticks[nt.ticks.length - 1] ?? mx)) > nt.step * 0.35) labels.push(mx);
          const isLabel = (val) => labels.some((l) => Math.abs(l - val) < minor * 0.5);
          for (let val = mn; val <= mx + 1e-9; val += minor) {
            const maj = isLabel(val) || Math.abs(val / nt.step - Math.round(val / nt.step)) < 1e-6;
            const a = ang(val), [x0, y0] = gpolar(cx, cy, rt0, a), [x1, y1] = gpolar(cx, cy, rt0 + (maj ? 7 : 4), a);
            parts.push(`<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="var(--ms-ink2)" stroke-width="${maj ? 1.4 : 0.8}" stroke-opacity="${maj ? 0.75 : 0.4}"/>`);
          }
          for (const val of labels) {
            const a = ang(val), [lx, ly] = gpolar(cx, cy, rl, a);
            const anchor = lx > cx + 2 ? "start" : lx < cx - 2 ? "end" : "middle";
            parts.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="central" font-size="9" fill="var(--ms-ink2)">${fmtTick(val)}</text>`);
          }
          ticksSvg = parts.join("");
        }
        const zoneArcs = zoned ? segs.map((s, i) => {
          const from = Math.max(mn, s.from), to = i + 1 < segs.length ? segs[i + 1].from : mx;
          if (to <= from) return "";
          const a0 = ang(from), a1 = ang(to);
          return `<path class="gzone" d="${garc(cx, cy, r, a0, a1 - a0)}" stroke="${s.color}" stroke-width="${sw}"/>`;
        }).join("") : "";
        // ring with zones shows a marker dot; arc/half show the needle
        const marker = (ring && zoned)
          ? `<g class="gmark" data-marker style="transform-origin:${cx}px ${cy}px"><circle cx="${cx}" cy="${cy - r}" r="6" fill="var(--ms-surface)" stroke="var(--ms-ink)" stroke-width="2.5"/></g>`
          : "";
        const vbx = showTicks ? (half ? "-10 -4 220 148" : "-12 -8 224 196") : `0 0 200 ${vbH}`;
        svg = svgNS(`<svg class="gsvg" width="${showTicks ? (half ? 220 : 212) : ring ? 172 : 200}" height="${half ? (showTicks ? 118 : 118) : ring ? 172 : showTicks ? 168 : 158}"
            viewBox="${vbx}">
          <path class="gtrack" d="${track}" stroke-width="${sw}"/>
          ${ticksSvg}
          ${zoneArcs}
          ${zoned ? "" : `<path class="gfill" d="${track}" stroke-width="${sw}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" data-fill/>`}
          ${marker}
          ${spec.needle ? `<g class="gneedle" data-needle style="transform-origin:${cx}px ${cy}px">
            <line x1="${cx}" y1="${cy + 6}" x2="${cx}" y2="${cy - r + 14}" stroke="var(--ms-ink)" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="${cx}" cy="${cy}" r="4" fill="var(--ms-ink)"/></g>` : ""}
          <text class="gval" x="${cx}" y="${valY}" text-anchor="middle" font-size="${ring ? 30 : 26}" data-val>–</text>
          <text class="gunit" x="${cx}" y="${valY + (ring ? 16 : 15)}" text-anchor="middle" font-size="12" data-unit></text>
        </svg>`);
      }
      const card = this._card(h("div", { class: "gwrap click", onclick: click }, [
        svg,
        h("div", { class: "gname" }, esc(name)),
        this._switcher(),
      ]));
      // cache refs
      this._g = {
        val: svg.querySelector("[data-val]"), unit: svg.querySelector("[data-unit]"),
        fill: svg.querySelector("[data-fill]"), needle: svg.querySelector("[data-needle]"),
        marker: svg.querySelector("[data-marker]"), min: svg.querySelector("[data-min]"),
        max: svg.querySelector("[data-max]"), spec,
      };
      this._built = true;
      // first paint: let the empty state render, then animate to the value next frame
      requestAnimationFrame(() => this._update());
    }
    _update() {
      if (!this._g || !this._hass) return;
      const { v, mn, mx, pct, col, unit } = this._vals(), g = this._g, spec = g.spec;
      const vt = v == null ? "–" : (Math.round(v * 10) / 10).toString();
      if (g.val) g.val.textContent = vt;
      if (g.unit) g.unit.textContent = unit || "";
      if (spec.bar) {
        if (g.fill) { g.fill.setAttribute("width", (176 * pct / 100).toFixed(1)); g.fill.setAttribute("fill", col); }
        if (g.marker) g.marker.style.transform = `translateX(${(176 * pct / 100).toFixed(1)}px)`;
        if (g.min) g.min.textContent = mn; if (g.max) g.max.textContent = mx;
        if (g.val && unit) g.val.textContent = vt + " " + unit;
      } else {
        if (g.fill) { g.fill.setAttribute("stroke", col); g.fill.style.strokeDashoffset = String(100 - pct); }
        const ang = (spec.start + spec.sweep * pct / 100).toFixed(1);
        if (g.needle) g.needle.style.transform = `rotate(${ang}deg)`;
        if (g.marker) g.marker.style.transform = `rotate(${ang}deg)`;
      }
      this._lastSig = (this._st(this._cfg.entity) || {}).state + "@" + (this._st(this._cfg.entity) || {}).last_changed;
    }
  }

  // ================================================================ device panel (per-device page, by type)
  class DevicePanel extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }  // a per-device page is always full width
    connectedCallback() { this._loc = () => { if (this._urlMode) this._render(); }; window.addEventListener("location-changed", this._loc); }
    disconnectedCallback() { if (this._loc) window.removeEventListener("location-changed", this._loc); }
    _resolve() {
      const cfg = this._cfg, S = this._hass.states, reg = this._hass.entities || {};
      let deviceId = cfg.device, anchor = cfg.entity;
      this._urlMode = !deviceId && !anchor;
      if (this._urlMode) {
        try { const q = new URLSearchParams(location.search); deviceId = q.get("device"); anchor = anchor || q.get("entity"); } catch (e) { /* */ }
      }
      if (!deviceId && anchor && reg[anchor]) deviceId = reg[anchor].device_id;
      const ents = deviceId ? Object.keys(reg).filter((e) => reg[e].device_id === deviceId && S[e]) : (anchor && S[anchor] ? [anchor] : []);
      return { deviceId, ents };
    }
    _watch() { try { return this._resolve().ents; } catch (e) { return null; } }
    _discuss(deviceId, name) {
      if (!this._hass || !deviceId) return;
      this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/channel/device", device_id: deviceId, name })
        .then((r) => {
          const cid = (r && r.channel && r.channel.id) || "";
          history.pushState(null, "", "/milesight-chat" + (cid ? "?channel=" + encodeURIComponent(cid) : ""));
          window.dispatchEvent(new Event("location-changed"));
        }).catch(() => { /* surfaced by HA */ });
    }
    _classify(ents) {
      const S = this._hass.states;
      const dc = (c) => ents.find((e) => S[e].attributes.device_class === c);
      const nm = (re) => ents.find((e) => re.test(e) || re.test(String(S[e].attributes.friendly_name || "")));
      const unit = (u) => ents.find((e) => S[e].attributes.unit_of_measurement === u);
      const level = ents.find((e) => S[e].attributes.milesight_role === "tank" || S[e].attributes.fill != null)
        || (nm(/level|fill|volume/i) && unit("%") ? ents.find((e) => /level|fill|volume/i.test(String(S[e].attributes.friendly_name || e)) && S[e].attributes.unit_of_measurement === "%") : null);
      const co2 = dc("carbon_dioxide") || unit("ppm");
      const temp = dc("temperature"), hum = dc("humidity"), battery = dc("battery");
      const signal = dc("signal_strength") || nm(/rssi/i);
      const current = dc("current");
      const running = ents.find((e) => e.startsWith("binary_sensor.") && (["running", "power", "moving"].includes(S[e].attributes.device_class) || /run|motor|pump/i.test(String(S[e].attributes.friendly_name || ""))));
      let type = "generic", primary = null;
      if (level) { type = "tank"; primary = level; }
      else if (co2) { type = "air"; primary = co2; }
      else if (current || running) { type = "pump"; primary = current || temp; }
      else if (temp) { type = "climate"; primary = temp; }
      else { primary = ents.find((e) => num(S[e].state) != null && S[e].attributes.unit_of_measurement && !["battery", "signal_strength"].includes(S[e].attributes.device_class)); }
      return { type, primary, level, co2, temp, hum, battery, signal, current, running };
    }
    // the 4–5 key readings to gauge / trend / tabulate, chosen by device type
    _keyMetrics(info, ents) {
      const S = this._hass.states, used = new Set(), pick = [];
      const okNum = (e) => e && S[e] && num(S[e].state) != null && !used.has(e);
      const take = (e) => { if (okNum(e)) { used.add(e); pick.push(e); } };
      const dc = (c) => ents.find((e) => S[e].attributes.device_class === c && okNum(e));
      const nm = (re) => ents.find((e) => re.test(String(S[e].attributes.friendly_name || e)) && okNum(e));
      if (info.type === "tank") { take(info.level); take(nm(/volume|contents/i)); take(nm(/usage|per day/i)); take(nm(/days|empty/i)); }
      else if (info.type === "air") { take(info.co2); take(info.temp); take(info.hum); take(nm(/pm ?2\.?5/i)); take(dc("atmospheric_pressure") || dc("pressure") || nm(/pressure/i)); }
      else if (info.type === "climate") { take(info.temp); take(info.hum); take(info.co2); take(dc("atmospheric_pressure") || nm(/pressure/i)); }
      else if (info.type === "pump") { take(info.current); take(dc("power")); take(nm(/duty/i)); take(nm(/energy|today/i)); }
      else { take(info.primary); }
      const derived = /max today|min today|above limit|feels like|\bsnr\b|packet loss|rssi|signal|battery|forecast|days left|replace/i;
      for (const e of ents) {                                 // top up to 5 with other real readings (skip derived/diagnostic)
        if (pick.length >= 5) break;
        const a = S[e].attributes;
        if (okNum(e) && a.unit_of_measurement && !["battery", "signal_strength"].includes(a.device_class) && !derived.test(String(a.friendly_name || e))) take(e);
      }
      return pick.slice(0, 5);
    }
    _metricLabel(e) {
      const a = this._st(e).attributes, dc = a.device_class, nm = String(a.friendly_name || e);
      if (dc === "carbon_dioxide" || a.unit_of_measurement === "ppm") return "CO₂";
      if (dc === "temperature") return "Temp";
      if (dc === "humidity") return "Humidity";
      if (/pm ?2\.?5/i.test(nm)) return "PM2.5";
      if (/pm ?10/i.test(nm)) return "PM10";
      if (dc === "atmospheric_pressure" || dc === "pressure") return "Pressure";
      if (dc === "current") return "Current";
      if (dc === "power") return "Power";
      if (/fill|level/i.test(nm)) return "Level";
      return shortName(a, e);
    }
    _gaugeSpec(e) {
      const st = this._st(e), a = st.attributes, dc = a.device_class, unit = a.unit_of_measurement, nm = String(a.friendly_name || e);
      const cv = num(st.state), base = { entity: e, shape: "arc", switchable: false, name: this._metricLabel(e) };
      const hi = num(a.ms_limit_high), lo = num(a.ms_limit_low), mn = num(a.min_today), mx = num(a.max_today);
      if (dc === "temperature") return { ...this._climateGauge(e), name: base.name };
      if (dc === "carbon_dioxide" || unit === "ppm") {
        const lim = hi != null ? hi : 1000;
        return { ...base, min: 400, max: Math.max(2000, Math.ceil(lim * 1.4)),
          segments: [{ from: 400, color: "good" }, { from: lim, color: "warn" }, { from: Math.round(lim * 1.3), color: "bad" }] };
      }
      if (dc === "humidity" || (unit === "%" && /humid/i.test(nm)))
        return { ...base, min: 0, max: 100, segments: [{ from: 0, color: "warn" }, { from: 30, color: "good" }, { from: 60, color: "warn" }] };
      if (/pm ?2\.?5|pm ?10/i.test(nm) || unit === "µg/m³")
        return { ...base, min: 0, max: 60, segments: [{ from: 0, color: "good" }, { from: 15, color: "warn" }, { from: 35, color: "bad" }] };
      if (dc === "atmospheric_pressure" || dc === "pressure" || unit === "hPa") {
        const base0 = cv != null ? cv : 1000;
        return { ...base, min: Math.floor((mn != null ? mn : base0 - 30) - 10), max: Math.ceil((mx != null ? mx : base0 + 30) + 10), color: "accent" };
      }
      if (dc === "current" || unit === "A") { const nrm = num(a.normal_current); return { ...base, min: 0, max: nrm ? Math.ceil(nrm * 1.6) : (num(a.max) || 20), color: "accent" }; }
      if (dc === "power" || unit === "W" || unit === "kW") return { ...base, min: 0, max: num(a.max) || Math.max(1000, Math.ceil(((cv || 0) * 1.5) / 100) * 100), color: "accent" };
      if (unit === "%") return lo != null ? { ...base, min: 0, max: 100, segments: [{ from: 0, color: "bad" }, { from: lo, color: "good" }] } : { ...base, min: 0, max: 100, color: "accent" };
      const top = num(a.max) != null ? num(a.max) : (cv > 0 ? Math.ceil(cv * 1.5) : 100);
      return { ...base, min: Math.min(0, num(a.min) || 0), max: top, color: "accent" };
    }
    _tile(e, click) {
      const st = this._st(e); if (!st) return null;
      const a = st.attributes;
      return h("div", { class: "mtile click", onclick: () => fireMoreInfo(this, e) }, [
        h("div", { class: "lbl", style: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, esc(a.friendly_name || e)),
        h("div", { class: "row", style: { alignItems: "baseline", gap: "3px" } }, [
          h("span", { class: "val" }, esc(st.state)), a.unit_of_measurement ? h("span", { class: "unit" }, esc(a.unit_of_measurement)) : null,
        ]),
      ]);
    }
    _sub(tag, cfg) { const el = h(tag); el.setConfig({ ...cfg, bare: true }); el.hass = this._hass; return el; }
    _climateGauge(tempId) {
      const a = this._st(tempId).attributes;
      const lo = num(a.alarm_low), hi = num(a.alarm_high);
      const g = { entity: tempId, shape: "arc", switchable: false };
      if (lo == null && hi == null) {                       // no thresholds known: neutral gauge
        g.min = this._cfg.min != null ? this._cfg.min : -10;
        g.max = this._cfg.max != null ? this._cfg.max : 40; g.color = "accent"; return g;
      }
      const lowB = lo != null ? lo : hi - 10, highB = hi != null ? hi : lo + 10, span = (highB - lowB) || 10;
      const mn = num(a.min_today), mx = num(a.max_today);
      g.min = Math.floor(Math.min(lowB - span * 0.4, mn != null ? mn : lowB));
      g.max = Math.ceil(Math.max(highB + span * 0.4, mx != null ? mx : highB));
      const segs = [{ from: g.min, color: lo != null ? "bad" : "good" }];   // too cold below the low alarm
      if (lo != null) segs.push({ from: lo, color: "good" });
      if (hi != null) segs.push({ from: hi, color: "bad" });                 // too warm above the high alarm
      g.segments = segs; return g;
    }
    _control(e) {
      const st = this._st(e); if (!st) return null;
      const a = st.attributes, dom = e.split(".")[0];
      if (dom === "button") return h("button", { class: "act", onclick: () => this._hass.callService("button", "press", { entity_id: e }) }, esc(a.friendly_name || e));
      if (dom === "switch") { const on = String(st.state) === "on";
        return h("button", { class: "act" + (on ? " on" : ""), onclick: () => this._hass.callService("switch", "toggle", { entity_id: e }) }, `${a.friendly_name || e} · ${on ? "On" : "Off"}`); }
      return h("button", { class: "act", onclick: () => fireMoreInfo(this, e) }, esc(a.friendly_name || e));
    }
    _alerts(ents) {
      const S = this._hass.states, out = [];
      const warnDC = new Set(["problem", "safety", "smoke", "gas", "moisture", "tamper", "heat", "cold"]);
      for (const e of ents) {
        const st = S[e], a = st.attributes;
        if (e.startsWith("binary_sensor.") && String(st.state) === "on" && warnDC.has(a.device_class))
          out.push({ level: "bad", text: a.friendly_name || e });
        if (a.sudden_drop === true) out.push({ level: "bad", text: (a.device || a.friendly_name || e) + ": sudden drop" });
        else if (a.low === true || a.battery_low === true) out.push({ level: "warn", text: (a.friendly_name || e) + (a.low ? ": low level" : ": low battery") });
        if (a.alarm_low != null && num(st.state) != null && (num(st.state) < a.alarm_low || (a.alarm_high != null && num(st.state) > a.alarm_high)))
          out.push({ level: "bad", text: (a.friendly_name || e) + " out of range" });
      }
      return out.slice(0, 4);
    }
    async _loadLog(deviceId, ents) {
      if (this._logFor === deviceId) return;
      this._logFor = deviceId; this._log = null;
      try {
        const start = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
        const r = await this._hass.callWS({ type: "logbook/get_events", start_time: start, entity_ids: ents });
        this._log = (Array.isArray(r) ? r : []).slice(-14).reverse();
      } catch (e) { this._log = []; }
      this._render();
    }
    _render() {
      if (!this._hass) return;
      const { deviceId, ents } = this._resolve();
      this._css = `
        .dp{padding:0}
        .dhead{display:flex;align-items:center;gap:14px;padding:16px 18px 12px;border-bottom:1px solid var(--ms-line)}
        .dhead .nm{font-size:20px;font-weight:680;color:var(--ms-ink);line-height:1.1}
        .dhead .meta{font-size:12.5px;color:var(--ms-ink2);margin-top:3px}
        .spacer{flex:1}
        .stat{display:flex;align-items:center;gap:12px}
        .sect{padding:14px 18px;border-bottom:1px solid var(--ms-line)}
        .sect:last-child{border-bottom:none}
        .sh{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin:0 0 10px}
        .cols{display:grid;grid-template-columns:1.1fr 1fr;gap:16px}
        @media (max-width:560px){.cols{grid-template-columns:1fr}}
        .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}
        .mtile{border:1px solid var(--ms-line);border-radius:10px;padding:9px 11px}
        .back{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--ms-ink2);cursor:pointer;margin-bottom:8px}
        .back:hover{color:var(--ms-accent)}
        .pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:3px 10px;border-radius:999px;border:1px solid var(--ms-line);color:var(--ms-ink2)}
        .hero{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
        .gaugerow{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:12px}
        .gtile{border:1px solid var(--ms-line);border-radius:13px;padding:8px 6px 6px}
        .alerts{display:flex;flex-wrap:wrap;gap:8px}
        .achip{display:inline-flex;align-items:center;gap:7px;font-size:13px;padding:7px 12px;border-radius:9px}
        .achip.bad{background:color-mix(in srgb,var(--ms-bad) 12%,transparent);color:var(--ms-bad);box-shadow:inset 3px 0 0 var(--ms-bad)}
        .achip.warn{background:color-mix(in srgb,var(--ms-warn) 13%,transparent);color:var(--ms-warn);box-shadow:inset 3px 0 0 var(--ms-warn)}
        .acts{display:flex;flex-wrap:wrap;gap:8px}
        .act{font:inherit;font-size:13px;color:var(--ms-ink);background:none;border:1px solid var(--ms-line);border-radius:9px;padding:8px 13px;cursor:pointer}
        .act:hover{border-color:var(--ms-accent);color:var(--ms-accent)}
        .act.on{border-color:var(--ms-good);color:var(--ms-good)}
        .tl{list-style:none;margin:0;padding:0}
        .tl li{display:flex;gap:10px;padding:6px 0;border-bottom:1px solid var(--ms-line);font-size:13px}
        .tl li:last-child{border-bottom:none}
        .tl .tlw{color:var(--ms-ink2);white-space:nowrap;flex:0 0 auto;font-size:12px}
        .tl .tlm{color:var(--ms-ink)}
      `;
      if (!ents.length) {
        return this._card(h("div", { class: "dp" }, [emptyState(this._urlMode
          ? { icon: "mdi:gesture-tap", title: "No device selected",
              hint: "Pick a device from one of the tables to open its page here." }
          : { icon: "mdi:devices", title: "No device set",
              hint: "Set a device or entity on this card." })]));
      }
      const S = this._hass.states, dev = (this._hass.devices || {})[deviceId] || {};
      const info = this._classify(ents);
      const prim = info.primary ? this._st(info.primary) : null;
      const name = this._cfg.name || dev.name_by_user || dev.name || (prim && prim.attributes.friendly_name) || deviceId || "Device";
      const area = dev.area_id && this._hass.areas && this._hass.areas[dev.area_id] ? this._hass.areas[dev.area_id].name : null;
      const model = dev.model || (prim && prim.attributes.model);
      const online = prim ? !["unavailable", "unknown", "off", "offline"].includes(String(prim.state).toLowerCase()) : null;
      const bat = info.battery ? num(this._st(info.battery).state) : null;
      const rssi = info.signal ? num(this._st(info.signal).state) : null;

      // header
      const head = h("div", { class: "dhead" }, [
        h("div", {}, [
          this._urlMode ? h("div", { class: "back", onclick: () => history.back() }, ["← Back"]) : null,
          h("div", { class: "nm" }, esc(name)),
          h("div", { class: "meta" }, [model ? esc(model) : "", model && area ? " · " : "", area ? esc(area) : ""].join("")),
        ]),
        h("div", { class: "spacer" }),
        h("div", { class: "stat" }, [
          (this._hass.user && this._hass.user.is_admin && deviceId)
            ? h("button", { class: "act", title: "Discuss this device in Team chat", onclick: () => this._discuss(deviceId, name) },
                [h("ha-icon", { icon: "mdi:chat-outline", style: { "--mdc-icon-size": "16px" } }), " Discuss"])
            : null,
          online == null ? null : h("span", { class: "pill" }, [h("span", { class: "dot", style: { background: online ? "var(--ms-good)" : "var(--ms-bad)" } }), online ? "Online" : "Offline"]),
          rssi != null ? signalBarsSvg(rssi) : null,
          bat != null ? batteryRingSvg(bat, 42) : null,
        ]),
      ]);

      // key metrics the device type cares about — drives the gauges, the multi-trend and the readings log
      const key = this._keyMetrics(info, ents);
      const keyLabels = key.map((e) => this._metricLabel(e));

      // hero: a tank keeps its animated level; everything else gets a row of gauges for its key readings
      let hero = null;
      if (info.type === "tank" && info.level) hero = this._sub("milesight-level-card", { entity: info.level });
      else if (key.length) hero = h("div", { class: "gaugerow" },
        key.map((e) => h("div", { class: "gtile" }, [this._sub("milesight-gauge-card", this._gaugeSpec(e))])));

      // multi-property trend + readings-log table over the same key metrics
      const trend = key.length ? this._sub("milesight-multitrend-card", { entities: key, labels: keyLabels, window: "today" }) : null;
      const log = key.length ? this._sub("milesight-readings-table-card", { entities: key, labels: keyLabels, rows: 12, window: "today" }) : null;

      // the remaining numeric readings (not already gauged) stay in a compact grid
      const inKey = new Set(key);
      const other = ents.filter((e) => e.startsWith("sensor.") && num(S[e].state) != null && !inKey.has(e)
        && ![info.battery, info.signal].includes(e)
        && !["battery", "signal_strength"].includes(S[e].attributes.device_class) && S[e].attributes.unit_of_measurement);
      const controls = ents.filter((e) => /^(switch|button|number|select)\./.test(e));
      const alerts = this._alerts(ents);

      // walk-test quick action
      const walk = h("button", { class: "act", onclick: () => {
        history.pushState(null, "", "/milesight-commissioning");
        window.dispatchEvent(new CustomEvent("location-changed", { bubbles: true, composed: true }));
      } }, "↦ Walk test");

      const card = this._card(h("div", { class: "dp" }, [
        head,
        alerts.length ? h("div", { class: "sect" }, [h("div", { class: "alerts" },
          alerts.map((al) => h("div", { class: "achip " + al.level }, [h("span", {}, al.level === "bad" ? "⛔" : "⚠"), esc(al.text)])))]) : null,
        hero ? h("div", { class: "sect" }, [info.type === "tank" ? null : h("p", { class: "sh" }, "Key metrics"), hero]) : null,
        trend ? h("div", { class: "sect" }, [h("p", { class: "sh" }, "Trend"), trend]) : null,
        log ? h("div", { class: "sect" }, [h("p", { class: "sh" }, "Readings log"), log]) : null,
        other.length ? h("div", { class: "sect" }, [h("p", { class: "sh" }, "Other readings"),
          h("div", { class: "tiles" }, other.map((e) => this._tile(e)))]) : null,
        controls.length ? h("div", { class: "sect" }, [h("p", { class: "sh" }, "Controls"),
          h("div", { class: "acts" }, controls.map((e) => this._control(e)).concat([walk]))])
          : h("div", { class: "sect" }, [h("div", { class: "acts" }, [walk])]),
      ]));
      return card;
    }
  }

  // ================================================================ page header (site · page · health strip)
  class PageHeader extends Base {
    static getStubConfig() { return { title: "Overview" }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }  // a masthead is always full width
    _findRole(role) {
      const S = this._hass.states;
      for (const id in S) if (id.startsWith("sensor.") && S[id].attributes.milesight_role === role) return id;
      return null;
    }
    _watch() {
      return [this._findRole("fleet_total"), this._findRole("net_gateways_online"), this._findRole("alerts_open")].filter(Boolean);
    }
    _site() {
      if (this._cfg.site) return this._cfg.site;
      const S = this._hass.states;
      for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role && (a.company || a.site)) return a.company || a.site; }
      return (this._hass.config && this._hass.config.location_name) || "";
    }
    _stats() {
      if (this._cfg.stats === false) return [];
      const S = this._hass.states, out = [];
      const fleet = this._findRole("fleet_total");
      if (fleet) { const d = S[fleet].attributes.devices || [], on = d.filter((x) => x.online).length;
        out.push({ icon: "mdi:access-point-network", value: `${on}/${d.length}`, label: "online", entity: fleet, level: on < d.length ? "warn" : "good" }); }
      const gw = this._findRole("net_gateways_online");
      if (gw) { const g = S[gw].attributes.gateways || [], on = g.filter((x) => x.online).length;
        out.push({ icon: "mdi:router-wireless", value: `${on}/${g.length}`, label: g.length === 1 ? "gateway" : "gateways", entity: gw, level: on < g.length ? "bad" : "good" }); }
      const al = this._findRole("alerts_open");
      if (al) { const a = (S[al].attributes.alerts || []).filter((x) => x.status !== "acknowledged"),
        crit = a.some((x) => x.severity === "critical"), n = a.length;
        out.push({ icon: "mdi:bell", value: String(n), label: n === 1 ? "alert" : "alerts", entity: al, level: n ? (crit ? "bad" : "warn") : "good" }); }
      return out;
    }
    // sibling Milesight dashboards in the sidebar, so the pages feel like one app (site landing pages first)
    _pages() {
      const panels = (this._hass && this._hass.panels) || {};
      const order = ["alerts", "recipes", "water", "energy", "cold-chain", "farm", "analytics", "devices", "maintenance", "retail", "washroom", "coop"];
      const list = [];
      for (const key in panels) {
        const p = panels[key] || {}, url = p.url_path || key;
        const site = url.indexOf("building-") === 0, ms = url.indexOf("milesight-") === 0;
        if (!site && !ms) continue;
        const ord = site ? -1 : ((order.indexOf(url.slice("milesight-".length)) + 1) || 99);
        list.push({ url, title: p.title || url, site, ord,
          icon: p.icon || (site ? "mdi:home-outline" : "mdi:view-dashboard") });
      }
      list.sort((a, b) => a.ord - b.ord || a.title.localeCompare(b.title));
      return list;
    }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg;
      const site = this._site(), stats = this._stats();
      const accent = cfg.color ? gResolve(cfg.color) : "var(--ms-accent)";
      this._css = `
        .ph{display:flex;align-items:center;gap:15px;padding:15px 18px;flex-wrap:wrap}
        .phi{flex:0 0 auto;width:46px;height:46px;border-radius:13px;display:flex;align-items:center;justify-content:center;
          background:color-mix(in srgb, ${accent} 16%, transparent);color:${accent}}
        .phi ha-icon{--mdc-icon-size:26px}
        .pht{min-width:0;flex:1 1 auto}
        .eye{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--ms-ink2);font-weight:600}
        .h1{font-size:21px;font-weight:700;color:var(--ms-ink);line-height:1.1;margin:1px 0 0}
        .sub{font-size:13px;color:var(--ms-ink2);margin-top:2px}
        .phs{display:flex;gap:8px;flex-wrap:wrap}
        .stat{display:flex;align-items:center;gap:8px;border:1px solid var(--ms-line);border-radius:11px;padding:7px 12px;cursor:pointer}
        .stat:hover{border-color:${accent}}
        .stat ha-icon{--mdc-icon-size:18px;color:var(--ms-ink2)}
        .stat.good ha-icon{color:var(--ms-good)} .stat.warn ha-icon{color:var(--ms-warn)} .stat.bad ha-icon{color:var(--ms-bad)}
        .sv{font-size:15px;font-weight:700;color:var(--ms-ink);line-height:1}
        .sl{font-size:11px;color:var(--ms-ink2);line-height:1.1}
        @media (max-width:520px){.ph{gap:12px}.phs{width:100%}}
        .phnav{display:flex;gap:5px;flex-wrap:wrap;padding:0 14px 11px}
        .navlink{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ms-ink2);
          text-decoration:none;cursor:pointer;padding:6px 11px;border-radius:9px;border:1px solid transparent;white-space:nowrap}
        .navlink:hover{color:var(--ms-ink);background:color-mix(in srgb, var(--ms-ink) 5%, transparent)}
        .navlink.cur{color:${accent};background:color-mix(in srgb, ${accent} 12%, transparent);font-weight:600}
        .navlink ha-icon{--mdc-icon-size:16px}
        .phnav.scroll{flex-wrap:nowrap;overflow-x:auto}
      `;
      const statEl = (s) => h("div", { class: "stat " + (s.level || ""), onclick: () => s.entity && fireMoreInfo(this, s.entity) }, [
        h("ha-icon", { icon: s.icon }), h("div", {}, [h("div", { class: "sv" }, esc(s.value)), h("div", { class: "sl" }, esc(s.label))]),
      ]);
      const pages = cfg.nav === false ? [] : this._pages();
      const cur = (location.pathname.split("/")[1] || "");
      const navEl = pages.length > 1 ? h("div", { class: "phnav" }, pages.map((pg) =>
        h("a", { class: "navlink" + (pg.url === cur ? " cur" : ""), href: "/" + pg.url,
          onclick: (e) => { e.preventDefault(); navigate("/" + pg.url); } },
          [h("ha-icon", { icon: pg.icon }), esc(pg.title)]))) : null;
      this._card(h("div", {}, [
        h("div", { class: "ph" }, [
          h("div", { class: "phi" }, [h("ha-icon", { icon: cfg.icon || "mdi:view-dashboard" })]),
          h("div", { class: "pht" }, [
            site ? h("div", { class: "eye" }, esc(site)) : null,
            h("div", { class: "h1" }, _msSeasonTitle(this._hass, cfg.title || "Overview")),
            cfg.subtitle ? h("div", { class: "sub" }, esc(cfg.subtitle)) : null,
          ]),
          stats.length ? h("div", { class: "phs" }, stats.map(statEl)) : null,
        ]),
        navEl,
      ]));
    }
  }

  // ================================================================ first-run onboarding checklist
  // A live setup guide for a brand-new install. Each step reads the real state, so it ticks itself off as
  // the system comes up, and the whole card hides once the essentials are in place. A step that turns red
  // (devices added but silent) keeps the card visible even after it was dismissed — on a farm, silent
  // sensors are a safety issue, not a cosmetic one.
  const OB_PURPOSE_ROLES = ["cold_chain", "load", "pump", "pivot", "irrigation", "mains", "tank",
    "frost", "climate", "air", "energy", "hvac", "people", "comfort", "level"];
  class OnboardingCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }                              // re-render on every update (not animated; must catch first data)
    _dkey() { return "msOnboardingDismissed"; }
    _dismissed() { try { return localStorage.getItem(this._dkey()) === "1"; } catch (e) { return false; } }
    _dismiss() { try { localStorage.setItem(this._dkey(), "1"); } catch (e) { /* private */ } this._render(); }
    _steps() {
      const S = this._hass.states;
      const find = (role) => { for (const id in S) if (id.startsWith("sensor.") && S[id].attributes.milesight_role === role) return S[id]; return null; };
      const gw = find("net_gateways_online"), gws = gw ? (gw.attributes.gateways || []) : [];
      const gwOn = gws.filter((x) => x.online).length;
      const fleet = find("fleet_total"), devs = fleet ? (fleet.attributes.devices || []) : [];
      const on = devs.filter((x) => x.online).length;
      let purposed = 0;
      for (const id in S) { const r = S[id].attributes.milesight_role; if (r && OB_PURPOSE_ROLES.indexOf(r) >= 0) purposed++; }
      const alo = find("alerts_open"), escalation = !!(alo && alo.attributes.escalation_enabled);
      const toInt = this._cfg.setup_path || "/config/integrations/integration/milesight_lorawan";
      const go = (p) => () => navigate(p);
      return [
        { key: "gateway", title: "Gateway online",
          state: gwOn > 0 ? "good" : (gws.length ? "warn" : "pending"),
          hint: gwOn > 0 ? `${gwOn} gateway${gwOn > 1 ? "s" : ""} connected and listening.`
            : (gws.length ? "A gateway is set up but offline — check its power and network uplink."
              : "Add your Milesight gateway in Settings → Devices & services."),
          action: gwOn > 0 ? null : { label: gws.length ? "Check gateway" : "Add gateway", onClick: go(toInt) } },
        { key: "devices", title: "Devices added",
          state: devs.length ? "good" : "pending",
          hint: devs.length ? `${devs.length} device${devs.length > 1 ? "s" : ""} on the gateway.`
            : "Pair your sensors to the gateway, then add them from Settings → Devices & services → Discovered.",
          action: devs.length ? null : { label: "Add devices", onClick: go(toInt) } },
        { key: "data", title: "Data arriving",
          state: on > 0 ? "good" : (devs.length ? "bad" : "pending"),
          hint: on > 0 ? `${on} of ${devs.length} device${devs.length > 1 ? "s" : ""} reporting.`
            : (devs.length ? "Devices are added but none are reporting — check the gateway link and the sensors' batteries. Until this clears, readings on your dashboards are stale."
              : "Appears once your first device sends an uplink."),
          action: (devs.length && on === 0) ? { label: "Open Maintenance", onClick: go("/milesight-maintenance/overview") } : null },
        { key: "purposes", title: "Purposes assigned",
          state: purposed > 0 ? "good" : "pending",
          hint: purposed > 0 ? `${purposed} sensor${purposed > 1 ? "s" : ""} tagged — your dashboards are tailored to the site.`
            : "Open a device → Configure → Purpose (tank, pump, fridge, pivot …) to unlock the matching dashboards and safety alerts.",
          action: purposed > 0 ? null : { label: "Assign purposes", onClick: go(toInt) } },
        { key: "alerting", title: "Alerting set up",
          state: escalation ? "good" : "pending",
          hint: escalation ? "Critical problems page someone and escalate if nobody acknowledges."
            : "Add who to notify (and an on-call rota) so a warm fridge, dropping tank or dry-running pump reaches a phone — Configure → Alerts.",
          action: escalation ? null : { label: "Set up alerting", onClick: go(toInt) } },
      ];
    }
    _render() {
      if (!this._hass) return;
      const steps = this._steps();
      const done = steps.filter((s) => s.state === "good").length;
      const allDone = done === steps.length;
      const hasBad = steps.some((s) => s.state === "bad");
      if (allDone || (this._dismissed() && !hasBad)) { this.style.display = "none"; this.shadowRoot.replaceChildren(); return; }
      this.style.display = "";
      this._css = `
        .ob{padding:16px 18px}
        .obh{display:flex;align-items:center;gap:12px;margin-bottom:13px}
        .obic{flex:0 0 auto;width:40px;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center;
          background:color-mix(in srgb, var(--ms-accent) 15%, transparent);color:var(--ms-accent)}
        .obic ha-icon{--mdc-icon-size:23px}
        .obt{font-size:17px;font-weight:700;color:var(--ms-ink);line-height:1.15}
        .obsub{font-size:12.5px;color:var(--ms-ink2);margin-top:1px}
        .obbar{height:6px;border-radius:4px;background:color-mix(in srgb, var(--ms-ink) 10%, transparent);overflow:hidden;margin-bottom:6px}
        .obbar > i{display:block;height:100%;border-radius:4px;background:var(--ms-good);transition:width .4s ease}
        .step{display:flex;gap:12px;align-items:flex-start;padding:11px 2px}
        .step + .step{border-top:1px solid var(--ms-line)}
        .stico{flex:0 0 auto;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-top:1px}
        .stico ha-icon{--mdc-icon-size:18px}
        .step.good .stico{color:var(--ms-good);background:color-mix(in srgb, var(--ms-good) 14%, transparent)}
        .step.warn .stico{color:var(--ms-warn);background:color-mix(in srgb, var(--ms-warn) 15%, transparent)}
        .step.bad .stico{color:var(--ms-bad);background:color-mix(in srgb, var(--ms-bad) 14%, transparent)}
        .step.pending .stico{color:var(--ms-ink2);background:color-mix(in srgb, var(--ms-ink) 8%, transparent)}
        .stbody{flex:1 1 auto;min-width:0}
        .stt{font-size:14px;font-weight:600;color:var(--ms-ink)}
        .step.pending .stt{color:var(--ms-ink2)}
        .sth{font-size:12.5px;color:var(--ms-ink2);line-height:1.4;margin-top:2px}
        .sta{margin-top:7px;font:inherit;font-size:12.5px;color:var(--ms-accent);background:none;
          border:1px solid var(--ms-line);border-radius:8px;padding:6px 12px;cursor:pointer}
        .sta:hover{border-color:var(--ms-accent)}
        .obf{display:flex;justify-content:flex-end;margin-top:8px}
        .obdismiss{font:inherit;font-size:12px;color:var(--ms-ink2);background:none;border:none;cursor:pointer}
        .obdismiss:hover{color:var(--ms-ink);text-decoration:underline}
      `;
      const icons = { good: "mdi:check", warn: "mdi:alert", bad: "mdi:alert-octagon", pending: "mdi:circle-small" };
      const stepEl = (s) => h("div", { class: "step " + s.state }, [
        h("div", { class: "stico" }, [h("ha-icon", { icon: icons[s.state] || "mdi:circle-small" })]),
        h("div", { class: "stbody" }, [
          h("div", { class: "stt" }, esc(s.title)),
          h("div", { class: "sth" }, esc(s.hint)),
          s.action ? h("button", { class: "sta", onclick: s.action.onClick }, s.action.label) : null,
        ]),
      ]);
      this._card(h("div", { class: "ob" }, [
        h("div", { class: "obh" }, [
          h("div", { class: "obic" }, [h("ha-icon", { icon: "mdi:rocket-launch-outline" })]),
          h("div", {}, [
            h("div", { class: "obt" }, this._cfg.title || "Set up your Milesight system"),
            h("div", { class: "obsub" }, `${done} of ${steps.length} done`),
          ]),
        ]),
        h("div", { class: "obbar" }, [h("i", { style: { width: Math.round(done / steps.length * 100) + "%" } })]),
        h("div", { class: "steps" }, steps.map(stepEl)),
        h("div", { class: "obf" }, [
          h("button", { class: "obdismiss", onclick: () => this._dismiss() }, "Hide this checklist"),
        ]),
      ]));
    }
  }

  // ================================================================ open alerts (acknowledge / snooze on the page)
  // Lists the open alerts the escalation engine is tracking and lets someone acknowledge or snooze them from the
  // dashboard — the same actions as the phone notification. Shows who is on call so it is clear who was paged.
  const AL_SEV = { critical: "bad", serious: "warn", warning: "warn", warn: "warn", info: "accent" };
  const AL_STATUS = {
    waiting: { label: "Waiting", cls: "warn" }, notified: { label: "Paged", cls: "warn" },
    escalated: { label: "Escalated", cls: "bad" }, acknowledged: { label: "Acknowledged", cls: "ok" },
    "quiet hours": { label: "Held (quiet hours)", cls: "mut" },
  };
  class AlertsCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states;
      for (const id in S) if (id.startsWith("sensor.") && S[id].attributes.milesight_role === "alerts_open") return id;
      return null;
    }
    _watch() { const id = this._find(); return id ? [id] : null; }
    _ack(id) { this._hass.callService("milesight_lorawan", "acknowledge_alert", id ? { alert_id: id } : {}); }
    _snooze(id, min) { this._hass.callService("milesight_lorawan", "snooze_alert", Object.assign({ alert_id: id }, min ? { minutes: min } : {})); }
    _clear(id) { this._hass.callService("milesight_lorawan", "clear_alert", id ? { alert_id: id } : {}); }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, id = this._find(), st = id && this._st(id);
      const a = st ? st.attributes : {};
      const alerts = a.alerts || [];
      this._css = `
        .ah{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
        .aht{font-size:16px;font-weight:700;color:var(--ms-ink)}
        .oncall{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ms-ink2);
          border:1px solid var(--ms-line);border-radius:999px;padding:4px 11px}
        .oncall ha-icon{--mdc-icon-size:15px;color:var(--ms-good)}
        .oncall.off ha-icon{color:var(--ms-ink2)}
        .alist{display:flex;flex-direction:column;gap:9px}
        .al{border:1px solid var(--ms-line);border-radius:11px;padding:11px 13px;display:flex;flex-direction:column;gap:7px}
        .al.bad{box-shadow:inset 3px 0 0 var(--ms-bad);background:color-mix(in srgb,var(--ms-bad) 6%,transparent)}
        .al.warn{box-shadow:inset 3px 0 0 var(--ms-warn);background:color-mix(in srgb,var(--ms-warn) 6%,transparent)}
        .al.ok{box-shadow:inset 3px 0 0 var(--ms-good)}
        .alr{display:flex;align-items:flex-start;gap:10px}
        .alr ha-icon{--mdc-icon-size:20px;margin-top:1px}
        .al.bad .alr ha-icon{color:var(--ms-bad)} .al.warn .alr ha-icon{color:var(--ms-warn)}
        .al.ok .alr ha-icon{color:var(--ms-good)} .al.accent .alr ha-icon{color:var(--ms-accent)}
        .alb{flex:1 1 auto;min-width:0}
        .alt{font-size:14px;font-weight:600;color:var(--ms-ink)}
        .alm{font-size:13px;color:var(--ms-ink2);margin-top:1px;line-height:1.35}
        .almeta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:2px;font-size:11.5px;color:var(--ms-ink2)}
        .badge{font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;border:1px solid var(--ms-line)}
        .badge.warn{color:var(--ms-warn);border-color:color-mix(in srgb,var(--ms-warn) 45%,var(--ms-line))}
        .badge.bad{color:var(--ms-bad);border-color:color-mix(in srgb,var(--ms-bad) 45%,var(--ms-line))}
        .badge.ok{color:var(--ms-good);border-color:color-mix(in srgb,var(--ms-good) 45%,var(--ms-line))}
        .badge.mut{color:var(--ms-ink2)}
        .cat{text-transform:capitalize}
        .alacts{display:flex;gap:7px;flex-wrap:wrap}
        .alact{font:inherit;font-size:12.5px;color:var(--ms-ink);background:none;border:1px solid var(--ms-line);
          border-radius:8px;padding:6px 13px;cursor:pointer}
        .alact:hover{border-color:var(--ms-accent);color:var(--ms-accent)}
        .alact.ack:hover{border-color:var(--ms-good);color:var(--ms-good)}
        .alact.clear:hover{border-color:var(--ms-bad);color:var(--ms-bad)}
        .ackall{margin-left:auto}
      `;
      if (!alerts.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ tone: "ok",
          icon: "mdi:check-circle-outline", title: "All clear", hint: "No open alerts." })]));
      }
      const onCall = prettyTargets(a.on_call);
      const openCount = alerts.filter((x) => x.status !== "acknowledged").length;
      const header = h("div", { class: "ah" }, [
        cfg.title === false ? null : h("div", { class: "aht" }, cfg.title || "Open alerts"),
        a.escalation_enabled
          ? h("span", { class: "oncall" }, [h("ha-icon", { icon: "mdi:shield-account" }),
              onCall.length ? "On call: " + onCall.join(", ") : "On call: nobody now"])
          : h("span", { class: "oncall off" }, [h("ha-icon", { icon: "mdi:bell-off-outline" }), "Escalation not set up"]),
        openCount > 1 ? h("button", { class: "alact ack ackall", onclick: () => this._ack(null) }, "Acknowledge all") : null,
        alerts.length > 1 ? h("button", { class: "alact clear", title: "Resolve and clear every open alert (any still-present fault returns)", onclick: () => { if (confirm("Clear all open alerts? Any fault that is still present will be raised again.")) this._clear(null); } }, "Clear all") : null,
      ]);
      const snoozeMin = a.snooze_min || 60;
      const rows = alerts.map((al) => {
        const tone = AL_SEV[al.severity] || "accent";
        const acked = al.status === "acknowledged";
        const stt = AL_STATUS[al.status] || { label: al.status || "open", cls: "mut" };
        const icon = tone === "bad" ? "mdi:alert-octagon" : tone === "warn" ? "mdi:alert" : "mdi:information-outline";
        const meta = [
          al.category ? h("span", { class: "cat" }, esc(String(al.category).replace(/_/g, " "))) : null,
          al.since ? h("span", {}, "since " + esc(al.since)) : null,
          h("span", { class: "badge " + stt.cls }, stt.label),
          acked && al.acknowledged_by ? h("span", {}, "by " + esc(al.acknowledged_by)) : null,
        ];
        const acts = h("div", { class: "alacts" }, [
          acked ? null : h("button", { class: "alact ack", onclick: () => this._ack(al.id) }, "Acknowledge"),
          acked ? null : h("button", { class: "alact", onclick: () => this._snooze(al.id, snoozeMin) }, `Snooze ${Math.round(snoozeMin)} min`),
          h("button", { class: "alact clear", title: "Resolve this alert and clear it off the board (it will come back if the fault is still present)", onclick: () => this._clear(al.id) }, "Clear"),
        ].filter(Boolean));
        return h("div", { class: "al " + (acked ? "ok" : tone) }, [
          h("div", { class: "alr" }, [
            h("ha-icon", { icon: acked ? "mdi:check-circle" : icon }),
            h("div", { class: "alb" }, [
              h("div", { class: "alt" }, esc(al.title || "Alert")),
              al.message ? h("div", { class: "alm" }, esc(al.message)) : null,
              h("div", { class: "almeta" }, meta),
            ]),
          ]),
          acts,
        ]);
      });
      this._card(h("div", { class: "wrap" }, [header, h("div", { class: "alist" }, rows)]));
    }
  }

  // ================================================================ cold-chain per-unit log (phone-friendly day strip)
  // Replaces the wide markdown table: one block per fridge/freezer, a horizontally-scrollable strip of recent days,
  // each day coloured by whether it was in range, out of range, or had excursions.
  class ColdLogCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() {
      const ids = [];
      for (const id in this._hass.states) if (id.startsWith("sensor.") && this._hass.states[id].attributes.milesight_role === "cold_chain") ids.push(id);
      return ids;
    }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, days = cfg.days || 7;
      const units = this._watch().map((id) => this._st(id)).filter(Boolean)
        .sort((a, b) => String(a.attributes.device || "").localeCompare(String(b.attributes.device || "")));
      this._css = `
        .clw{display:flex;flex-direction:column;gap:14px}
        .clu .cuh{display:flex;align-items:baseline;gap:8px;margin-bottom:7px}
        .cuh .cun{font-size:14px;font-weight:600;color:var(--ms-ink)}
        .cuh .cua{font-size:12px;color:var(--ms-ink2)}
        .cdays{display:flex;gap:6px;overflow-x:auto;padding-bottom:3px}
        .cday{flex:0 0 auto;min-width:62px;border:1px solid var(--ms-line);border-radius:9px;padding:7px 8px;text-align:center}
        .cday .cd{font-size:11px;color:var(--ms-ink2);white-space:nowrap}
        .cday .ct{font-size:12.5px;font-weight:600;color:var(--ms-ink);margin-top:2px;white-space:nowrap}
        .cday .cx{font-size:10.5px;margin-top:3px;white-space:nowrap}
        .cday.ok{box-shadow:inset 0 2px 0 var(--ms-good)}
        .cday.warn{box-shadow:inset 0 2px 0 var(--ms-warn);background:color-mix(in srgb,var(--ms-warn) 7%,transparent)}
        .cday.bad{box-shadow:inset 0 2px 0 var(--ms-bad);background:color-mix(in srgb,var(--ms-bad) 8%,transparent)}
        .cday.warn .cx{color:var(--ms-warn)} .cday.bad .cx{color:var(--ms-bad)} .cday.ok .cx{color:var(--ms-ink2)}
      `;
      if (!units.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:fridge-outline",
          title: "No fridge or freezer probes", hint: "Open a temperature sensor → Configure → Purpose → Fridge / cold room or Freezer." })]));
      }
      const unitEl = (st) => {
        const a = st.attributes, log = (a.log || []).slice(-days).reverse();
        const cells = log.length ? log.map((d) => {
          const out = num(d.out_min) || 0, exc = num(d.excursions) || 0;
          const lvl = exc > 0 ? "bad" : out > 0 ? "warn" : "ok";
          const mn = d.min == null ? "–" : d.min, mx = d.max == null ? "–" : d.max;
          return h("div", { class: "cday " + lvl }, [
            h("div", { class: "cd" }, esc(d.day)),
            h("div", { class: "ct" }, `${mn} – ${mx}°`),
            h("div", { class: "cx" }, exc > 0 ? `${exc}× · ${Math.round(out)}m` : (out > 0 ? `${Math.round(out)}m out` : "in range")),
          ]);
        }) : [h("div", { class: "cday" }, [h("div", { class: "cd" }, "no log yet")])];
        return h("div", { class: "clu" }, [
          h("div", { class: "cuh" }, [h("span", { class: "cun" }, esc(a.device || "Unit")),
            a.area ? h("span", { class: "cua" }, esc(a.area)) : null]),
          h("div", { class: "cdays" }, cells),
        ]);
      };
      this._card(h("div", { class: "wrap" }, [
        cfg.title === false ? null : h("p", { class: "title", style: { marginBottom: "10px" } }, cfg.title || "Cold-chain log"),
        h("div", { class: "clw" }, units.map(unitEl)),
      ]));
    }
  }

  // ================================================================ alert summary (last 7 days)
  // Surfaces the alerts_summary sensor so the system can be tuned: how many fired, how fast they were acknowledged,
  // which sensors cry wolf.
  class AlertSummaryCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: 6, min_columns: 6 }; }  // half the section; pairs with the escalation card (no rows → stretches to equal height)
    _find() {
      for (const id in this._hass.states) if (id.startsWith("sensor.") && this._hass.states[id].attributes.milesight_role === "alerts_summary") return id;
      return null;
    }
    _watch() { const id = this._find(); return id ? [id] : null; }
    _render() {
      if (!this._hass) return;
      const cfg = this._cfg, id = this._find(), st = id && this._st(id);
      const a = st ? st.attributes : {};
      const total = st ? num(st.state) : null;
      const days = a.days || 7;
      this._css = `
        .ashead{display:flex;align-items:baseline;gap:10px;margin-bottom:12px}
        .asn{font-size:30px;font-weight:720;color:var(--ms-ink);line-height:1}
        .asl{font-size:13px;color:var(--ms-ink2)}
        .astiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:8px;margin-bottom:14px}
        .astile{border:1px solid var(--ms-line);border-radius:10px;padding:9px 11px}
        .astile .v{font-size:17px;font-weight:700;color:var(--ms-ink)}
        .astile .k{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .assec{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--ms-ink2);margin:0 0 7px}
        .asbar{display:flex;align-items:center;gap:9px;margin-bottom:6px;font-size:13px}
        .asbar .cn{flex:0 0 120px;color:var(--ms-ink);text-transform:capitalize}
        .asbar .tr{flex:1 1 auto;height:8px;border-radius:5px;background:color-mix(in srgb,var(--ms-ink) 8%,transparent);overflow:hidden}
        .asbar .tr > i{display:block;height:100%;background:var(--ms-accent);border-radius:5px}
        .asbar .vv{flex:0 0 auto;color:var(--ms-ink2);font-variant-numeric:tabular-nums}
        .asnoisy{display:flex;flex-direction:column;gap:5px}
        .asnoisy .nr{display:flex;justify-content:space-between;font-size:13px;color:var(--ms-ink)}
        .asnoisy .nr small{color:var(--ms-ink2)}
        .assub{margin-top:12px}
      `;
      if (!st || !total) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ tone: "ok",
          icon: "mdi:check-circle-outline", title: `No alerts in the last ${days} days`, hint: "The system has been quiet." })]));
      }
      const tile = (v, k) => h("div", { class: "astile" }, [h("div", { class: "v" }, esc(v)), h("div", { class: "k" }, k)]);
      const byCat = a.by_category || {}, catMax = Math.max(1, ...Object.values(byCat).map((v) => num(v) || 0));
      const catRows = Object.keys(byCat).map((k) => h("div", { class: "asbar" }, [
        h("span", { class: "cn" }, esc(String(k).replace(/_/g, " "))),
        h("span", { class: "tr" }, [h("i", { style: { width: Math.round((num(byCat[k]) || 0) / catMax * 100) + "%" } })]),
        h("span", { class: "vv" }, String(byCat[k])),
      ]));
      const noisy = (a.noisiest || []).map((n) => h("div", { class: "nr" },
        [h("span", {}, esc(n.source)), h("small", {}, `${n.alerts}${n.flaps ? ` (+${n.flaps} repeats)` : ""}`)]));
      this._card(h("div", { class: "wrap" }, [
        cfg.title === false ? null : h("p", { class: "title", style: { marginBottom: "10px" } }, cfg.title || "Alerts — last 7 days"),
        h("div", { class: "ashead" }, [h("span", { class: "asn" }, String(total)),
          h("span", { class: "asl" }, `in ${days} days · ${a.critical || 0} critical`)]),
        h("div", { class: "astiles" }, [
          tile(a.mtta_min != null ? `${a.mtta_min} min` : "—", "Mean time to ack"),
          tile(String(a.not_acknowledged != null ? a.not_acknowledged : "—"), "Never acknowledged"),
          tile(String(a.escalated != null ? a.escalated : "—"), "Escalated"),
        ]),
        catRows.length ? h("div", {}, [h("p", { class: "assec" }, "By category"), h("div", {}, catRows)]) : null,
        noisy.length ? h("div", { class: "assub" }, [h("p", { class: "assec" }, "Noisiest sources"),
          h("div", { class: "asnoisy" }, noisy)]) : null,
      ]));
    }
  }

  // ================================================================ alerts status band (the Alerts page hero row)
  class AlertsBand extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _role(role) { const S = this._hass.states; for (const id in S) if (S[id].attributes.milesight_role === role) return S[id]; return null; }
    _watch() { return null; }
    _tiles() {
      const alo = this._role("alerts_open"), sum = this._role("alerts_summary");
      if (!alo && !sum) return [];
      const a = (alo && alo.attributes.alerts) || [];
      const crit = a.filter((x) => x.severity === "critical").length;
      const warn = a.filter((x) => x.severity !== "critical").length;
      const esc = a.filter((x) => x.status === "escalated").length;
      const acked = a.filter((x) => x.acknowledged_by).length;
      const s = sum ? sum.attributes : {};
      const onCall = (alo && prettyTargets(alo.attributes.on_call)[0]) || null;
      const backup = (alo && prettyTargets(alo.attributes.backup)[0]) || null;
      return [
        { icon: "mdi:bell-ring", label: "Open now", value: String(a.length),
          tone: crit ? "bad" : a.length ? "warn" : "good", sub: a.length ? `${crit} critical · ${warn} warning` : "all clear" },
        { icon: "mdi:bell-alert", label: "Escalated", value: String(esc), tone: esc ? "bad" : "good",
          sub: esc ? "nobody acked in time" : "none" },
        { icon: "mdi:check-circle-outline", label: "Acknowledged", value: `${acked}/${a.length}`, tone: "good",
          sub: a.length ? "of open alerts" : "nothing open" },
        { icon: "mdi:timer-outline", label: "Avg ack", value: num(s.mtta_min) != null ? `${s.mtta_min}m` : "—",
          tone: "good", sub: "last 7 days" },
        { icon: "mdi:account-badge", label: "On call", value: onCall || "—", tone: "info",
          sub: backup ? `backup: ${backup}` : (onCall ? "no backup set" : "no rota set") },
      ];
    }
    _render() {
      if (!this._hass) return;
      const tiles = this._tiles();
      this._css = `
        .band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        @media (max-width:760px){.band{grid-template-columns:repeat(2,1fr)}}
        .stat{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .stat.bad::before{background:var(--ms-bad)} .stat.warn::before{background:var(--ms-warn)} .stat.info::before{background:var(--ms-accent)}
        .stat .k{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .stat .k ha-icon{--mdc-icon-size:17px}
        .stat .v{font-size:24px;font-weight:720;margin-top:9px;line-height:1;color:var(--ms-ink)}
        .stat.bad .v{color:var(--ms-bad)} .stat.warn .v{color:var(--ms-warn)} .stat.good .v{color:var(--ms-good)} .stat.info .v{color:var(--ms-accent)}
        .stat .s{font-size:12px;color:var(--ms-ink2);margin-top:4px}
      `;
      if (!tiles.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ tone: "ok", icon: "mdi:bell-check",
          title: "Alerting is set up", hint: "Open alerts and escalation appear here once the gateway raises one." })]));
      }
      this._card(h("div", { class: "band" }, tiles.map((t) => h("div", { class: "stat " + t.tone }, [
        h("div", { class: "k" }, [h("ha-icon", { icon: t.icon }), t.label]),
        h("div", { class: "v" }, t.value), h("div", { class: "s" }, t.sub)]))));
    }
  }

  // ================================================================ escalation & notifications
  // Surfaces the gateway's notification setup: who is on call, the escalation chain, quiet hours, snooze and the
  // notify channels — read from the alerts sensors — with a button to open the integration's settings to change it.
  class EscalationCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: 6, min_columns: 6 }; }  // half the section; pairs with the 7-day summary card (no rows → stretches to equal height)
    _role(role) { const S = this._hass.states; for (const id in S) if (S[id].attributes.milesight_role === role) return S[id]; return null; }
    _watch() { return null; }
    _notifyTargets() { try { return Object.keys(this._hass.services.notify || {}).sort((x, y) => prettyTarget(x).localeCompare(prettyTarget(y))); } catch (e) { return []; } }
    async _setOncall(a, value) {
      try { await this._hass.callWS({ type: "milesight_lorawan/alerts/set_oncall", hub: a.hub, targets: value ? [value] : [] }); }
      catch (e) { /* the reload refreshes the card */ }
    }
    _oncallSelect(a) {
      const cur = (a.primary_raw && a.primary_raw[0]) || "", keys = this._notifyTargets();
      const sel = h("select", { class: "ocsel" });
      sel.appendChild(h("option", { value: "" }, "— Nobody —"));
      keys.forEach((k) => { const full = "notify." + k; const o = h("option", { value: full }, prettyTarget(k)); if (full === cur) o.selected = true; sel.appendChild(o); });
      if (cur && !keys.map((k) => "notify." + k).includes(cur)) { const o = h("option", { value: cur }, prettyTarget(cur)); o.selected = true; sel.appendChild(o); }
      sel.addEventListener("change", () => this._setOncall(a, sel.value));
      return sel;
    }
    _render() {
      if (!this._hass) return;
      const alo = this._role("alerts_open"), sum = this._role("alerts_summary");
      const a = alo ? alo.attributes : {}, s = sum ? sum.attributes : {};
      this._css = `
        .sh{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin:0 0 9px;font-weight:700}
        .sh.mt{margin-top:16px}
        .nrow{display:flex;justify-content:space-between;gap:12px;font-size:13px;padding:7px 0;border-bottom:1px solid var(--ms-line)}
        .nrow:last-of-type{border-bottom:none}
        .nrow .l{color:var(--ms-ink2)} .nrow .r{color:var(--ms-ink);text-align:right}
        .nrow .r.mut{color:var(--ms-ink2)}
        .btns{display:flex;gap:9px;margin-top:16px;flex-wrap:wrap}
        .cbtn{display:inline-flex;align-items:center;gap:7px;font:inherit;font-size:13px;font-weight:600;color:var(--ms-ink);cursor:pointer;
          background:color-mix(in srgb,var(--ms-accent) 14%,transparent);border:1px solid color-mix(in srgb,var(--ms-accent) 40%,var(--ms-line));border-radius:10px;padding:9px 15px}
        .cbtn:hover{border-color:var(--ms-accent)} .cbtn ha-icon{--mdc-icon-size:17px}
        .off{color:var(--ms-ink2)}
        .ocsel{font:inherit;font-size:13px;background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:8px;padding:5px 9px;max-width:60%}
        .nrow.set{align-items:center}
      `;
      const cfg = this._cfg || {};
      const titleEl = cfg.title === false ? null : h("p", { class: "title", style: { marginBottom: "10px" } }, cfg.title || "Escalation and notifications");
      if (!alo) {
        return this._card(h("div", { class: "wrap" }, [titleEl, emptyState({ icon: "mdi:bell-cog-outline",
          title: "No gateway yet", hint: "Escalation and notifications are set on the gateway device." })]));
      }
      const chain = prettyTargets(a.backup).length ? prettyTargets(a.backup).join(" → ") : null;
      const primary = prettyTargets(a.primary).length ? prettyTargets(a.primary).join(", ") : null;
      const last = a.last_notification;
      const row = (l, r, mut) => h("div", { class: "nrow" }, [h("span", { class: "l" }, l),
        h("span", { class: "r" + (mut ? " mut" : "") }, r == null ? h("span", { class: "off" }, "not set") : r)]);
      this._card(h("div", { class: "wrap" }, [
        titleEl,
        a.escalation_enabled ? null : h("div", { class: "off", style: { marginBottom: "10px" } }, "Escalation is off — alerts still show here but no one is paged."),
        h("p", { class: "sh" }, "Who gets alerted"),
        h("div", { class: "nrow set" }, [h("span", { class: "l" }, "On call"), this._oncallSelect(a)]),
        a.has_rota ? h("div", { class: "off", style: { fontSize: "11.5px", margin: "-2px 0 4px" } }, "A rota is set — it decides who's on call by time; this is the fallback.") : null,
        row("Escalation chain", chain),
        row("Escalate after", num(a.escalate_min) != null ? `${a.escalate_min} min unacked` : null),
        h("p", { class: "sh mt" }, "When"),
        row("Quiet hours", a.quiet_hours ? `${a.quiet_hours} (non-critical held)` : "off", true),
        row("Snooze window", num(a.snooze_min) != null ? `${a.snooze_min} min` : null, true),
        h("p", { class: "sh mt" }, "Channels"),
        row("Primary", primary),
        last ? row("Last sent", `${last.title || "alert"} → ${prettyTargets(last.targets || a.on_call || []).join(", ") || "—"}${last.at ? " · " + last.at : ""}`, true) : null,
        h("div", { class: "btns" }, [
          h("button", { class: "cbtn", onclick: () => navigate("/config/integrations/integration/milesight_lorawan") },
            [h("ha-icon", { icon: "mdi:cog" }), "More notification settings"]),
        ]),
      ]));
    }
  }

  // ================================================================ status band (command-center hero row)
  // Five self-discovering tiles answering "is everything OK right now": open alerts, site health, gateways,
  // devices, power. Each tile is colour-coded and taps through to the page that explains it.
  class StatusBand extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _role(role) { const S = this._hass.states; for (const id in S) if (S[id].attributes.milesight_role === role) return S[id]; return null; }
    _rolesBin(role) { const S = this._hass.states, out = []; for (const id in S) if (id.startsWith("binary_sensor.") && S[id].attributes.milesight_role === role) out.push(S[id]); return out; }
    _watch() { return null; }
    _tiles() {
      const out = [], want = this._cfg.tiles;
      const add = (t) => { if (!want || want.indexOf(t.key) >= 0) out.push(t); };
      const alo = this._role("alerts_open");
      if (alo) { const a = alo.attributes.alerts || [], crit = a.filter((x) => x.severity === "critical").length,
        warn = a.filter((x) => x.severity !== "critical" && x.status !== "acknowledged").length, n = a.filter((x) => x.status !== "acknowledged").length;
        add({ key: "alerts", icon: "mdi:bell", label: "Open alerts", value: String(n),
          tone: crit ? "bad" : n ? "warn" : "good",
          sub: n ? `${crit} critical · ${warn} warning` : "All clear", nav: "/milesight-alerts/alerts" }); }
      const hp = this._role("building_health");
      if (hp) { const v = num(hp.state);
        add({ key: "health", icon: "mdi:heart-pulse", label: "Site health", value: v == null ? "—" : `${Math.round(v)}%`,
          tone: v == null ? "mut" : v >= 80 ? "good" : v >= 60 ? "warn" : "bad",
          sub: v == null ? "—" : v >= 80 ? "Good" : v >= 60 ? "Fair" : "Poor" }); }
      const gw = this._role("net_gateways_online");
      if (gw) { const g = gw.attributes.gateways || [], on = g.filter((x) => x.online).length;
        add({ key: "gateways", icon: "mdi:router-wireless", label: "Gateways", value: `${on}/${g.length}`,
          tone: g.length && on < g.length ? "bad" : "good", sub: on === g.length ? "All online" : `${g.length - on} offline`,
          nav: "/milesight-maintenance/signal" }); }
      const fl = this._role("fleet_total");
      if (fl) { const d = fl.attributes.devices || [], on = d.filter((x) => x.online).length, lowb = d.filter((x) => x.battery_low).length;
        add({ key: "devices", icon: "mdi:access-point-network", label: "Devices", value: `${on}/${d.length}`,
          tone: !d.length ? "mut" : on === d.length ? "good" : on === 0 ? "bad" : "warn",
          sub: on === d.length ? "All reporting" : `${d.length - on} offline`, nav: "/milesight-devices/devices" });
        if (lowb) add({ key: "battery", icon: "mdi:battery-alert-variant-outline", label: "Low battery", value: String(lowb),
          tone: "warn", sub: "replace soon", nav: "/milesight-maintenance/devices" }); }
      const co = this._role("costs");
      if (co && num(co.attributes.today) != null) { const cur = co.attributes.currency || "R";
        add({ key: "cost", icon: "mdi:cash", label: "Spent today", value: `${cur} ${Math.round(num(co.attributes.today))}`,
          tone: "mut", sub: num(co.attributes.projected) != null ? `~${cur} ${Math.round(num(co.attributes.projected))} this month` : "", nav: "/milesight-energy/loads" }); }
      const mains = this._rolesBin("mains");
      if (mains.length) { const outage = mains.some((m) => String(m.state) === "on");
        add({ key: "power", icon: "mdi:transmission-tower", label: "Power", value: outage ? "Outage" : "On",
          tone: outage ? "bad" : "good", sub: outage ? "Mains failure" : "Mains OK", nav: "/milesight-energy/loads" }); }
      return out;
    }
    _state() {
      // overall site state from the open-alerts role: "N need attention" / "All systems normal"
      const alo = this._role("alerts_open");
      const a = (alo && alo.attributes.alerts) || [];
      const open = a.filter((x) => x.status !== "acknowledged"), crit = open.filter((x) => x.severity === "critical").length;
      if (!alo) return null;
      if (!open.length) return { icon: "✓", tone: "good", title: "All systems normal", sub: "nothing needs attention right now" };
      return { icon: "⚠", tone: crit ? "bad" : "warn", title: `${open.length} thing${open.length === 1 ? "" : "s"} need attention`,
        sub: crit ? `${crit} critical · tap a tile to act` : "everything else is running normally" };
    }
    _render() {
      if (!this._hass) return;
      const tiles = this._tiles(), lead = this._cfg.lead ? this._state() : null;
      this._css = `
        .wrapf{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
        .lead{display:flex;align-items:center;gap:14px;flex:0 0 auto}
        .ldot{width:46px;height:46px;border-radius:13px;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:700}
        .ldot.good{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .ldot.warn{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .ldot.bad{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
        .lead .lt{font-size:18px;font-weight:720;line-height:1.15} .lead .ls{font-size:12.5px;color:var(--ms-ink2);margin-top:2px}
        .band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px${lead ? ";margin-left:auto;flex:1 1 420px" : ""}}
        @media (max-width:760px){.band{grid-template-columns:repeat(2,1fr)}}
        .stat{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:${lead ? "11px 13px" : "14px 15px"};cursor:pointer}
        .stat:hover{border-color:var(--ms-accent)}
        .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .stat.bad::before{background:var(--ms-bad)} .stat.warn::before{background:var(--ms-warn)} .stat.mut::before{background:var(--ms-line)}
        .stat .k{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .stat .k ha-icon{--mdc-icon-size:17px}
        .stat .v{font-size:${lead ? "22px" : "28px"};font-weight:720;margin-top:${lead ? "7px" : "9px"};line-height:1;color:var(--ms-ink)}
        .stat.bad .v{color:var(--ms-bad)} .stat.warn .v{color:var(--ms-warn)} .stat.good .v{color:var(--ms-good)}
        .stat .s{font-size:12px;color:var(--ms-ink2);margin-top:4px}
      `;
      if (!tiles.length && !lead) { this._card(h("div", { class: "wrap muted" }, "Status appears once the gateway is set up.")); return; }
      const tileEl = (t) => h("div", { class: "stat " + t.tone, onclick: () => t.nav && navigate(t.nav) }, [
        h("div", { class: "k" }, [h("ha-icon", { icon: t.icon }), t.label]),
        h("div", { class: "v" }, t.value),
        h("div", { class: "s" }, t.sub),
      ]);
      const band = h("div", { class: "band" }, tiles.map(tileEl));
      if (!lead) return this._card(band);
      this._card(h("div", { class: "wrapf" }, [
        h("div", { class: "lead" }, [h("div", { class: "ldot " + lead.tone }, lead.icon),
          h("div", {}, [h("div", { class: "lt" }, lead.title), h("div", { class: "ls" }, lead.sub)])]),
        band,
      ]));
    }
  }

  // ================================================================ domain summary (one operational area)
  // A compact card for one operational domain (tanks, cold chain, energy, climate, farm, coop). Self-discovers by
  // role, shows a status badge + two headline numbers + the one thing wrong, and taps through to its dashboard.
  function _roleOne(S, role) { for (const id in S) if (S[id].attributes && S[id].attributes.milesight_role === role) return S[id]; return null; }
  const DOMAINS = {
    tanks: { name: "Water", icon: "mdi:storage-tank", path: "/milesight-water/tanks",
      compute(S) {
        const t = byRole(S, "tank").filter((x) => !x.attributes.is_silo); if (!t.length) return null;
        const fills = t.map((x) => num(x.attributes.fill)).filter((v) => v != null);
        const lowest = fills.length ? Math.min(...fills) : null, avg = fills.length ? Math.round(fills.reduce((s, v) => s + v, 0) / fills.length) : null;
        const drop = t.filter((x) => x.attributes.sudden_drop), low = t.filter((x) => x.attributes.low);
        const worst = drop[0] || low.sort((a, b) => (num(a.attributes.fill) || 0) - (num(b.attributes.fill) || 0))[0];
        return { bcls: drop.length ? "bad" : low.length ? "warn" : "good",
          badge: drop.length ? "Sudden drop" : low.length ? `${low.length} low` : "OK",
          metrics: [[avg == null ? "—" : `${avg}%`, "avg level", "blue"], [lowest == null ? "—" : `${Math.round(lowest)}%`, "lowest", low.length ? "warn" : ""], [String(t.length), t.length === 1 ? "tank" : "tanks"]],
          issue: worst ? `${worst.attributes.device || "Tank"}${worst.attributes.days_left != null ? ` · ~${worst.attributes.days_left} days left` : ""}` : "All tanks healthy" };
      } },
    cold_chain: { name: "Cold storage", icon: "mdi:snowflake-thermometer", path: "/milesight-cold-chain/cold-chain",
      compute(S) {
        const u = byRole(S, "cold_chain"); if (!u.length) return null;
        const bad = u.filter((x) => x.attributes.alarm);
        const temps = u.map((x) => ({ v: num(x.attributes.temperature != null ? x.attributes.temperature : x.state), d: x.attributes.device })).filter((x) => x.v != null);
        const warm = temps.sort((a, b) => b.v - a.v)[0];
        const ir = u.map((x) => num(x.attributes.in_range_7d)).filter((v) => v != null);
        const iravg = ir.length ? Math.round(ir.reduce((s, v) => s + v, 0) / ir.length) : null;
        return { bcls: bad.length ? "bad" : "good", badge: bad.length ? `${bad.length} over` : "All in range",
          metrics: [[warm ? `${warm.v}°` : "—", warm ? `warmest · ${warm.d || ""}`.trim() : "warmest", bad.length ? "bad" : ""], [iravg == null ? "—" : `${iravg}%`, "in range 7d"], [String(u.length), u.length === 1 ? "unit" : "units"]],
          issue: bad.length ? `${bad[0].attributes.device || "Unit"} above limit` : "All units within range" };
      } },
    energy: { name: "Energy & cost", icon: "mdi:lightning-bolt", path: "/milesight-energy/loads",
      compute(S) {
        const loads = byRole(S, "load"), mains = byRoleBin(S, "mains"), costs = _roleOne(S, "costs");
        if (!loads.length && !mains.length && !costs) return null;
        const outage = mains.some((m) => String(m.state) === "on"), running = loads.filter((x) => x.attributes.running).length;
        const flag = loads.find((x) => x.attributes.after_hours || x.attributes.ran_too_long);
        const pw = mains.map((m) => num(m.attributes.power_w)).filter((v) => v != null).reduce((s, v) => s + v, 0);
        const cur = costs ? (costs.attributes.currency || "R") : "R";
        const m1 = pw ? [`${(pw / 1000).toFixed(1)} kW`, "drawing now"] : [String(running), running === 1 ? "load running" : "loads running"];
        const m = [m1];
        if (costs && num(costs.attributes.today) != null) m.push([`${cur} ${Math.round(num(costs.attributes.today))}`, "spent today"], [`${cur} ${Math.round(num(costs.attributes.projected) || 0)}`, "projected"]);
        else m.push([String(loads.length), loads.length === 1 ? "load" : "loads"]);
        const top = costs && (costs.attributes.leaderboard || [])[0];
        return { bcls: outage ? "bad" : flag ? "warn" : "good", badge: outage ? "Outage" : "OK",
          metrics: m, issue: outage ? "Mains power failure" : top ? `${top.label} is today's biggest load` : flag ? `${flag.attributes.device || "A load"} running after hours` : "Normal" };
      } },
    climate: { name: "Air & comfort", icon: "mdi:leaf", path: "/milesight-analytics/areas",
      compute(S) {
        const c = byAttr(S, "kind", "comfort"), comfortRole = _roleOne(S, "building_comfort"), co2Role = _roleOne(S, "building_avg_co2"), tRole = _roleOne(S, "building_avg_temperature");
        if (!c.length && !comfortRole) return null;
        const co2 = co2Role ? num(co2Role.state) : (() => { const xs = c.map((x) => num(x.attributes.co2)).filter((v) => v != null); return xs.length ? Math.round(Math.max(...xs)) : null; })();
        const temp = tRole ? num(tRole.state) : (() => { const xs = c.map((x) => num(x.attributes.temperature)).filter((v) => v != null); return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null; })();
        const comfort = comfortRole ? num(comfortRole.state) : null;
        const high = co2 != null && co2 >= 1200;
        return { bcls: high ? "warn" : "good", badge: high ? "CO₂ high" : "Good",
          metrics: [[co2 == null ? "—" : String(Math.round(co2)), "avg CO₂ ppm", high ? "warn" : ""], [temp == null ? "—" : `${temp.toFixed(1)}°`, "avg temp"], [comfort == null ? "—" : `${Math.round(comfort)}%`, "comfort"]],
          issue: high ? "CO₂ above limit somewhere" : `${c.length || "—"} areas · all within range` };
      } },
    farm: { name: "Farm", icon: "mdi:tractor-variant", path: "/milesight-farm/farm",
      compute(S) {
        const pumps = byRole(S, "pump"), pivots = byRole(S, "pivot"), silos = byRole(S, "tank").filter((x) => x.attributes.is_silo);
        if (!pumps.length && !pivots.length && !silos.length) return null;
        const badP = pumps.find((x) => x.attributes.dry_run || x.attributes.overload);
        const badV = pivots.find((x) => ["stalled", "fault", "stuck", "stopped"].includes(x.attributes.status));
        const running = pumps.filter((x) => x.attributes.running).length, active = pivots.filter((x) => String(x.attributes.status) === "running").length;
        const sfills = silos.map((x) => num(x.attributes.fill)).filter((v) => v != null), lowSilo = sfills.length ? Math.min(...sfills) : null;
        const m = [[String(running), running === 1 ? "pump running" : "pumps running"]];
        if (silos.length) m.push([lowSilo == null ? "—" : `${Math.round(lowSilo)}%`, "lowest silo", lowSilo != null && lowSilo < 25 ? "warn" : ""]);
        m.push([String(pivots.length ? active : silos.length), pivots.length ? "pivots active" : (silos.length === 1 ? "silo" : "silos")]);
        return { bcls: (badP || badV) ? "bad" : "good",
          badge: badP ? (badP.attributes.dry_run ? "Dry-run" : "Overload") : badV ? "Pivot fault" : "OK",
          metrics: m,
          issue: badP ? `${badP.attributes.device || "Pump"} needs attention` : badV ? `${badV.attributes.device || "Pivot"} ${badV.attributes.status}` : "Running normally" };
      } },
    fleet: { name: "Fleet & devices", icon: "mdi:access-point-network", path: "/milesight-devices/devices",
      compute(S) {
        const fl = _roleOne(S, "fleet_total"); if (!fl) return null;
        const d = fl.attributes.devices || [], on = d.filter((x) => x.online).length, lowb = d.filter((x) => x.battery_low).length, off = d.length - on;
        const offDev = d.find((x) => !x.online);
        return { bcls: off ? "warn" : lowb ? "warn" : "good", badge: off ? `${off} offline` : lowb ? `${lowb} low` : "OK",
          metrics: [[`${on}/${d.length}`, "online", off ? "warn" : ""], [String(lowb), "low battery", lowb ? "warn" : ""], [String(off), "offline", off ? "bad" : ""]],
          issue: offDev ? `${offDev.name || "A device"} offline` : lowb ? `${lowb} device${lowb === 1 ? "" : "s"} need a battery` : "All healthy" };
      } },
    gateways: { name: "Gateways", icon: "mdi:router-wireless", path: "/milesight-maintenance/signal",
      compute(S) {
        const gw = _roleOne(S, "net_gateways_online"); if (!gw) return null;
        const g = gw.attributes.gateways || [], on = g.filter((x) => x.online).length;
        const pk = g.map((x) => num(x.packets_today)).filter((v) => v != null).reduce((s, v) => s + v, 0);
        return { bcls: g.length && on < g.length ? "bad" : "good", badge: on === g.length ? "All online" : `${g.length - on} offline`,
          metrics: [[`${on}/${g.length}`, "online", on < g.length ? "bad" : ""], [pk ? (pk >= 1000 ? `${(pk / 1000).toFixed(1)}k` : String(pk)) : "—", "packets today"], [String(g.length), g.length === 1 ? "gateway" : "gateways"]],
          issue: on < g.length ? "A gateway is offline" : "All forwarding" };
      } },
    recipes: { name: "Rules", icon: "mdi:script-text-outline", path: "/milesight-recipes/recipes",
      compute(S) {
        const r = _roleOne(S, "recipes"); if (!r) return null;
        const a = r.attributes, list = a.recipes || [], fired = (list.filter((x) => x.last_fire).sort((x, y) => (y.last_fire || 0) - (x.last_fire || 0)))[0];
        return { bcls: "good", badge: `${a.running || 0} running`,
          metrics: [[String(a.running || 0), "running"], [String(a.fired_today || 0), "fired today"], [String(a.paused || 0), "paused"]],
          issue: fired ? `${fired.sentence ? fired.sentence.replace(/^If /, "").split(" →")[0] : "A rule"} fired ${ago(fired.last_fire * 1000)}` : "No rules have fired yet" };
      } },
    team: { name: "Team", icon: "mdi:account-group", path: "/milesight-team/team",
      compute(S) {
        const t = _roleOne(S, "team"); if (!t) return null;
        const a = t.attributes, on = num(a.on_site) || 0, total = num(a.total) || 0, blocked = num(a.blocked_today) || 0;
        return { bcls: blocked ? "warn" : "good", badge: blocked ? `${blocked} blocked` : on ? `${on} on site` : "None in",
          metrics: [[String(on), "on site"], [String(total), total === 1 ? "worker" : "workers"], [String(blocked), "blocked today", blocked ? "warn" : ""]],
          issue: blocked ? `${blocked} off-site clock-in${blocked === 1 ? "" : "s"} blocked today` : on ? `${on} clocked in` : "No one clocked in" };
      } },
    jobs: { name: "Jobs", icon: "mdi:clipboard-check-outline", path: "/milesight-jobs/jobs",
      compute(S) {
        const j = _roleOne(S, "jobs"); if (!j) return null;
        const a = j.attributes, open = num(a.open) || 0, overdue = num(a.overdue) || 0, fromS = num(a.from_sensor_open) || 0;
        return { bcls: overdue ? "bad" : "good", badge: overdue ? `${overdue} overdue` : open ? `${open} open` : "Clear",
          metrics: [[String(open), "open", overdue ? "bad" : ""], [String(num(a.doing) || 0), "in progress"], [String(fromS), "from sensors", fromS ? "" : ""]],
          issue: overdue ? `${overdue} job${overdue === 1 ? "" : "s"} overdue` : fromS ? `${fromS} raised by the sensors` : open ? `${open} job${open === 1 ? "" : "s"} to do` : "Nothing on the list" };
      } },
    coop: { name: "Coop", icon: "mdi:egg", path: "/milesight-coop/coop",
      compute(S) {
        const inCoop = (x) => areaEq(x.attributes.area, "Chicken coop");
        const t = byRole(S, "tank").filter(inCoop);
        // air quality in the coop: CO₂ from a comfort sensor, else ammonia (NH₃) from a GS301 odour detector
        const comfort = byAttr(S, "kind", "comfort").filter(inCoop)[0];
        const gas = byRole(S, "gas_monitor").filter(inCoop)[0];
        let airV = "—", airL = "air", airBad = false, airWarn = false;
        if (comfort && num(comfort.attributes.co2) != null) {
          const c = Math.round(num(comfort.attributes.co2)); airV = String(c); airL = "CO₂ ppm"; airBad = c > 3000; airWarn = c > 2000;
        } else if (gas) {
          const nh = (gas.attributes.metrics || []).find((m) => m.key === "nh3");
          if (nh && nh.value != null) { const n = num(nh.value); airV = (+n.toFixed(1)).toString(); airL = "NH₃ ppm"; airBad = n > 25; airWarn = n > 15; }
        }
        if (!t.length && airV === "—") return null;
        // water vs feed by what the tank holds / its coop purpose — not the device's name (an "EM400-MUD" is water)
        const isFeed = (x) => x.attributes.is_silo || x.attributes.contents === "feed" || x.attributes.purpose === "coop_feeder"
          || /feed/i.test(x.attributes.device || "");
        const water = t.find((x) => !isFeed(x)), feed = t.find((x) => isFeed(x));
        const low = t.filter((x) => x.attributes.low);
        const bad = airBad, warn = low.length || airWarn;
        return { bcls: bad ? "bad" : warn ? "warn" : "good", badge: bad ? "air" : low.length ? `${low.length} low` : "OK",
          metrics: [[water && num(water.attributes.fill) != null ? `${Math.round(num(water.attributes.fill))}%` : "—", "water"],
                    [feed && num(feed.attributes.fill) != null ? `${Math.round(num(feed.attributes.fill))}%` : "—", "feed"],
                    [airV, airL, airBad ? "bad" : airWarn ? "warn" : ""]],
          issue: airBad ? `${airL.split(" ")[0]} high` : low.length ? `${low[0].attributes.device || "A level"} low` : "Water, feed & air OK" };
      } },
  };
  function byRole(S, role) { const o = []; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes.milesight_role === role) o.push(S[id]); return o; }
  function byRoleBin(S, role) { const o = []; for (const id in S) if (id.startsWith("binary_sensor.") && S[id].attributes.milesight_role === role) o.push(S[id]); return o; }
  function byAttr(S, k, v) { const o = []; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes[k] === v) o.push(S[id]); return o; }
  class DomainCard extends Base {
    static getStubConfig() { return { domain: "tanks" }; }
    getGridOptions() { return { columns: 4, rows: "auto", min_columns: 6 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const def = DOMAINS[this._cfg.domain]; if (!def) { this._err("Set a domain."); return; }
      const d = def.compute(this._hass.states);
      this._css = `
        .domh{display:flex;align-items:center;gap:10px;margin-bottom:11px}
        .domh .di{flex:0 0 auto;width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;
          background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .domh .di ha-icon{--mdc-icon-size:20px}
        .domh .dn{font-size:15px;font-weight:600;color:var(--ms-ink)}
        .domh .badge{margin-left:auto;font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px}
        .badge.good{color:var(--ms-good);background:color-mix(in srgb,var(--ms-good) 15%,transparent)}
        .badge.warn{color:var(--ms-warn);background:color-mix(in srgb,var(--ms-warn) 15%,transparent)}
        .badge.bad{color:var(--ms-bad);background:color-mix(in srgb,var(--ms-bad) 15%,transparent)}
        .domm{display:flex;gap:16px;margin-bottom:10px}
        .domm .mv{font-size:18px;font-weight:700;color:var(--ms-ink)}
        .domm .mv.warn{color:var(--ms-warn)} .domm .mv.bad{color:var(--ms-bad)} .domm .mv.blue{color:var(--blue)}
        .domm .ml{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .domf{display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--ms-line);padding-top:9px;font-size:12.5px;color:var(--ms-ink2)}
        .domf .open{color:var(--ms-accent);font-weight:600}
        .domwrap{cursor:pointer}
      `;
      const head = h("div", { class: "domh" }, [
        h("div", { class: "di" }, [h("ha-icon", { icon: def.icon })]),
        h("div", { class: "dn" }, def.name),
        d ? h("div", { class: "badge " + d.bcls }, d.badge) : null,
      ]);
      const body = d
        ? [h("div", { class: "domm" }, d.metrics.map((m) => h("div", {}, [h("div", { class: "mv " + (m[2] || "") }, esc(m[0])), h("div", { class: "ml" }, esc(m[1]))]))),
           h("div", { class: "domf" }, [h("span", {}, esc(d.issue)), h("span", { class: "open" }, "Open →")])]
        : [h("div", { class: "muted", style: { fontSize: "13px", padding: "4px 0 10px" } }, "No devices yet"),
           h("div", { class: "domf" }, [h("span", {}, "Set one up"), h("span", { class: "open" }, "Open →")])];
      this._card(h("div", { class: "domwrap", onclick: () => navigate(this._cfg.path || def.path) }, [head, ...body]));
    }
  }

  // ================================================================ gateway (devices page)
  // The gateway(s) with live status, a click-through to the HA device page, and one button to the gateway's
  // settings. Self-discovers from the net_gateways_online role sensor; connection + per-gateway device come from
  // the gateway_connection role sensors.
  class GatewaysCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() { const S = this._hass.states; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes.milesight_role === "net_gateways_online") return id; return null; }
    _watch() { const id = this._find(); return id ? [id] : null; }
    _deviceId(entityId) { try { const e = this._hass.entities && this._hass.entities[entityId]; return e && e.device_id; } catch (x) { return null; } }
    _gwInfo(gid) {
      const S = this._hass.states, up = String(gid || "").toUpperCase();
      for (const id in S) { const a = S[id].attributes;
        if (id.startsWith("sensor.") && a && a.milesight_role === "gateway_connection" && String(a.gateway_id || "").toUpperCase() === up)
          return { conn: S[id].state, device: this._deviceId(id), ip: a.web_page }; }
      return {};
    }
    _render() {
      if (!this._hass) return;
      const id = this._find(), st = id ? this._st(id) : null;
      const hubDevice = id ? this._deviceId(id) : null;
      this._css = `
        .gwh{display:flex;align-items:center;gap:14px;cursor:pointer;padding:2px 0}
        .gwh .gi{flex:0 0 auto;width:46px;height:46px;border-radius:13px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);--mdc-icon-size:25px;color:var(--ms-accent)}
        .gwh .nm{font-size:17px;font-weight:720;display:flex;align-items:center;gap:9px}
        .gwh .dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto}
        .gwh .sub{font-size:12px;color:var(--ms-ink2);margin-top:2px}
        .gwh .sp{flex:1}
        .gwh .go{font-size:13px;color:var(--ms-accent);font-weight:600;white-space:nowrap}
        .gwm{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:15px 0 0}
        @media (max-width:560px){.gwm{grid-template-columns:repeat(2,1fr)}}
        .gwmc{border:1px solid var(--ms-line);border-radius:11px;padding:10px 13px;min-width:0}
        .gwmc .v{font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.gwmc .v.good{color:var(--ms-good)}.gwmc .v.bad{color:var(--ms-bad)}
        .gwmc .l{font-size:11px;color:var(--ms-ink2);margin-top:3px}
        .gwset{display:flex;margin-top:15px;border-top:1px solid var(--ms-line);padding-top:14px}
        .gwbtn{font:inherit;font-size:13px;font-weight:600;border-radius:10px;padding:9px 15px;border:1px solid var(--ms-line);background:#12181d;color:var(--ms-ink);cursor:pointer;display:inline-flex;align-items:center;gap:7px}
        .gwbtn:hover{border-color:var(--ms-accent)}
        .gwbtn ha-icon{--mdc-icon-size:18px}
        .gw2{display:flex;align-items:center;gap:13px;cursor:pointer;padding:12px 2px 2px;border-top:1px solid var(--ms-line);margin-top:14px}
        .gw2 .gi{flex:0 0 auto;width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:#20262c;--mdc-icon-size:18px;color:var(--ms-ink2)}
        .gw2 .nm{font-size:14px;font-weight:650;display:flex;align-items:center;gap:8px}
        .gw2 .sub{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}.gw2 .sp{flex:1}.gw2 .go{font-size:12.5px;color:var(--ms-accent);font-weight:600}
      `;
      if (!st) return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:router-wireless-off",
        title: "No gateway yet", hint: "Add a gateway from Settings → Devices & services, or the commissioning panel." })]));
      const gws = (st.attributes.gateways || []).slice().sort((a, b) => (b.online - a.online) || String(a.name || "").localeCompare(String(b.name || "")));
      const settingsBtn = h("button", { class: "gwbtn", onclick: (e) => { e.stopPropagation(); navigate("/config/integrations/integration/milesight_lorawan"); } },
        [h("ha-icon", { icon: "mdi:cog" }), "Gateway settings"]);
      if (!gws.length) {
        return this._card(h("div", { class: "wrap" }, [
          h("div", { class: "gwh", onclick: () => hubDevice && navigate("/config/devices/device/" + hubDevice) }, [
            h("div", { class: "gi" }, [h("ha-icon", { icon: "mdi:router-wireless" })]),
            h("div", {}, [h("div", { class: "nm" }, esc(st.attributes.site || "Gateway")), h("div", { class: "sub" }, "No packet forwarder heard yet")]),
            h("div", { class: "sp" }), hubDevice ? h("span", { class: "go" }, "Open device page →") : null]),
          h("div", { class: "gwset" }, [settingsBtn])]));
      }
      const row = (g, primary) => {
        const info = this._gwInfo(g.id), online = !!g.online, dev = info.device;
        const open = () => navigate(dev ? "/config/devices/device/" + dev : (hubDevice ? "/config/devices/device/" + hubDevice : "/config/integrations/integration/milesight_lorawan"));
        const eui = String(g.id || "").toUpperCase().replace(/(..)(?=.)/g, "$1:");
        const subline = [eui, info.conn].filter(Boolean).join(" · ") || "LoRaWAN gateway";
        if (!primary) return h("div", { class: "gw2", onclick: open }, [
          h("div", { class: "gi" }, [h("ha-icon", { icon: "mdi:router-wireless" })]),
          h("div", {}, [h("div", { class: "nm" }, [h("span", { class: "dot", style: { background: online ? "var(--ms-good)" : "var(--ms-bad)" } }), esc(g.name || ("Gateway " + g.id))]),
            h("div", { class: "sub" }, (online ? "online" : "offline") + " · " + (g.packets_today || 0) + " packets today · " + (g.devices_today || 0) + " heard")]),
          h("div", { class: "sp" }), h("span", { class: "go" }, "Open device page →")]);
        return [
          h("div", { class: "gwh", onclick: open }, [
            h("div", { class: "gi" }, [h("ha-icon", { icon: "mdi:router-wireless" })]),
            h("div", {}, [h("div", { class: "nm" }, [h("span", { class: "dot", style: { background: online ? "var(--ms-good)" : "var(--ms-bad)" } }), esc(g.name || ("Gateway " + g.id))]),
              h("div", { class: "sub" }, esc(subline))]),
            h("div", { class: "sp" }), h("span", { class: "go" }, "Open device page →")]),
          h("div", { class: "gwm" }, [
            h("div", { class: "gwmc" }, [h("div", { class: "v " + (online ? "good" : "bad") }, online ? "Online" : "Offline"), h("div", { class: "l" }, "status")]),
            h("div", { class: "gwmc" }, [h("div", { class: "v" }, String(g.packets_today || 0)), h("div", { class: "l" }, "packets today")]),
            h("div", { class: "gwmc" }, [h("div", { class: "v" }, String(g.devices_today || 0)), h("div", { class: "l" }, "devices heard")]),
            h("div", { class: "gwmc" }, [h("div", { class: "v" }, esc(info.conn || "—")), h("div", { class: "l" }, "connection")]),
          ]),
        ];
      };
      const body = [...row(gws[0], true), h("div", { class: "gwset" }, [settingsBtn])];
      gws.slice(1).forEach((g) => body.push(row(g, false)));
      this._card(h("div", { class: "wrap" }, body));
    }
  }

  // ================================================================ systems grid (overview single pane)
  // Every operational system the site has, as equal-size panels in one responsive grid — self-discovering, so a
  // panel appears only when the site has that system. One card (not many), so the panels are always uniform.
  const SYS_ORDER = ["energy", "tanks", "cold_chain", "farm", "climate", "coop", "fleet", "recipes", "jobs", "team", "gateways"];
  class SystemsCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const order = (this._cfg.domains && this._cfg.domains.length) ? this._cfg.domains : SYS_ORDER;
      const items = order.map((k) => ({ k, def: DOMAINS[k] })).filter((x) => x.def)
        .map((x) => ({ ...x, d: x.def.compute(this._hass.states) })).filter((x) => x.d);
      this._css = `
        .sysgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:13px}
        .sys{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px;cursor:pointer;display:flex;flex-direction:column;min-height:150px}
        .sys:hover{border-color:var(--ms-accent)}
        .sysh{display:flex;align-items:center;gap:10px;margin-bottom:12px}
        .sysh .di{flex:0 0 auto;width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 14%,transparent);color:var(--ms-accent)}
        .sysh .di ha-icon{--mdc-icon-size:20px}
        .sysh .dn{font-size:14px;font-weight:650;color:var(--ms-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .sysh .badge{margin-left:auto;flex:0 0 auto;font-size:10.5px;font-weight:600;padding:3px 9px;border-radius:999px;white-space:nowrap}
        .badge.good{color:var(--ms-good);background:color-mix(in srgb,var(--ms-good) 15%,transparent)}
        .badge.warn{color:var(--ms-warn);background:color-mix(in srgb,var(--ms-warn) 15%,transparent)}
        .badge.bad{color:var(--ms-bad);background:color-mix(in srgb,var(--ms-bad) 15%,transparent)}
        .sysm{display:flex;gap:14px;margin-bottom:11px}
        .sysm>div{min-width:0}
        .sysm .mv{font-size:18px;font-weight:720;color:var(--ms-ink);white-space:nowrap}
        .sysm .mv.warn{color:var(--ms-warn)} .sysm .mv.bad{color:var(--ms-bad)} .sysm .mv.blue{color:var(--blue)}
        .sysm .ml{font-size:11px;color:var(--ms-ink2);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .sysf{display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--ms-line);padding-top:9px;margin-top:auto;font-size:12px;color:var(--ms-ink2)}
        .sysf .iss{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .sysf .open{color:var(--ms-accent);font-weight:600;flex:0 0 auto}
      `;
      if (!items.length) return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:view-dashboard-variant-outline",
        title: "No systems yet", hint: "Add devices and they'll appear here grouped by what they do." })]));
      const panel = ({ def, d }) => h("div", { class: "sys", onclick: () => navigate(def.path) }, [
        h("div", { class: "sysh" }, [h("div", { class: "di" }, [h("ha-icon", { icon: def.icon })]),
          h("div", { class: "dn" }, def.name), h("div", { class: "badge " + d.bcls }, d.badge)]),
        h("div", { class: "sysm" }, d.metrics.map((m) => h("div", {}, [h("div", { class: "mv " + (m[2] || "") }, esc(m[0])), h("div", { class: "ml" }, esc(m[1]))]))),
        h("div", { class: "sysf" }, [h("span", { class: "iss" }, esc(d.issue)), h("span", { class: "open" }, "Open →")]),
      ]);
      this._card(h("div", { class: "sysgrid" }, items.map(panel)));
    }
  }

  // ================================================================ mains board (power, phases, outage)
  // Surfaces what a CT303 / CT310 on the distribution board reports: live / outage, the three phase currents,
  // phase imbalance, and the total site load. One block per mains monitor.
  class MainsCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() {
      const ids = []; for (const id in this._hass.states) if (id.startsWith("binary_sensor.") && this._hass.states[id].attributes.milesight_role === "mains") ids.push(id);
      return ids.length ? ids : null;
    }
    _loadNow(a) {
      if (a.power_w != null) return `${(num(a.power_w) / 1000).toFixed(1)} kW`;
      if (a.current_total != null) return `${Math.round(num(a.current_total))} A`;
      const ph = a.currents; if (Array.isArray(ph)) { const t = ph.reduce((s, x) => s + (num(x) || 0), 0); if (t) return `${Math.round(t)} A`; }
      return null;
    }
    _render() {
      if (!this._hass) return;
      const boards = (this._watch() || []).map((id) => this._st(id)).filter(Boolean);
      this._css = `
        .mb{display:flex;flex-direction:column;gap:16px}
        .mbu{border:1px solid var(--ms-line);border-radius:13px;padding:15px 16px}
        .mbt{display:flex;align-items:center;gap:13px;margin-bottom:14px}
        .mbt .dot{flex:0 0 auto;width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;--mdc-icon-size:24px}
        .mbt.good .dot{color:var(--ms-good);background:color-mix(in srgb,var(--ms-good) 16%,transparent)}
        .mbt.bad .dot{color:var(--ms-bad);background:color-mix(in srgb,var(--ms-bad) 16%,transparent)}
        .mbt .st{font-size:19px;font-weight:700;color:var(--ms-ink)}
        .mbt.bad .st{color:var(--ms-bad)}
        .mbt .ss{font-size:12.5px;color:var(--ms-ink2);margin-top:2px}
        .mbt .right{margin-left:auto;text-align:right}
        .mbt .right .rv{font-size:19px;font-weight:700;color:var(--ms-ink)}
        .mbt .right .rv.warn{color:var(--ms-warn)} .mbt .right .rl{font-size:11.5px;color:var(--ms-ink2)}
        .phase{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
        .ph{border:1px solid var(--ms-line);border-radius:10px;padding:10px 12px}
        .ph .pl{font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .ph .pv{font-size:17px;font-weight:700;color:var(--ms-ink);margin:5px 0 7px}
        .ph .bar{height:7px;border-radius:5px;background:color-mix(in srgb,var(--ms-ink) 10%,transparent);overflow:hidden}
        .ph .bar>i{display:block;height:100%;background:var(--ms-accent);border-radius:5px}
        .mbf{font-size:12.5px;color:var(--ms-ink2);margin-top:12px;border-top:1px solid var(--ms-line);padding-top:10px}
      `;
      if (!boards.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:transmission-tower-off",
          title: "No mains monitor", hint: "Fit a CT303 / CT310 on the distribution board → Configure → Purpose → Mains for outage and phase-imbalance alerts." })]));
      }
      const boardEl = (st) => {
        const a = st.attributes, outage = String(st.state) === "on";
        const imb = num(a.phase_imbalance), ph = Array.isArray(a.currents) ? a.currents.map((x) => num(x)) : [];
        const mx = Math.max(1, ...ph.filter((x) => x != null));
        const loadNow = this._loadNow(a);
        return h("div", { class: "mbu" }, [
          h("div", { class: "mbt " + (outage ? "bad" : "good") }, [
            h("div", { class: "dot" }, [h("ha-icon", { icon: outage ? "mdi:transmission-tower-off" : "mdi:transmission-tower" })]),
            h("div", {}, [h("div", { class: "st" }, outage ? "Mains power OUT" : "Mains power ON"),
              h("div", { class: "ss" }, esc([a.device, a.area].filter(Boolean).join(" · ") || "Distribution board"))]),
            imb != null ? h("div", { class: "right" }, [h("div", { class: "rv" + (a.phase_imbalance_high ? " warn" : "") }, `${Math.round(imb)}%`), h("div", { class: "rl" }, "phase imbalance")])
              : (loadNow ? h("div", { class: "right" }, [h("div", { class: "rv" }, loadNow), h("div", { class: "rl" }, "load now")]) : null),
          ]),
          ph.length >= 2 ? h("div", { class: "phase" }, ph.map((c, i) => h("div", { class: "ph" }, [
            h("div", { class: "pl" }, "L" + (i + 1)), h("div", { class: "pv" }, c == null ? "—" : `${Math.round(c)} A`),
            h("div", { class: "bar" }, [h("i", { style: { width: Math.round((c || 0) / mx * 100) + "%" } })]),
          ]))) : null,
          h("div", { class: "mbf" }, outage ? "⚠ Mains power is out — check the supply and any backup."
            : (loadNow && imb != null ? `Total load ${loadNow} · last reading ${ago(st.last_changed)}` : `Last reading ${ago(st.last_changed)}`)),
        ]);
      };
      this._card(h("div", { class: "mb" }, boards.map(boardEl)));
    }
  }

  // ================================================================ load summary (demand + top consumers)
  class LoadSummaryCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const S = this._hass.states, loads = byRole(S, "load"), mains = byRoleBin(S, "mains");
      this._css = `
        .lstiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}
        @media (max-width:640px){.lstiles{grid-template-columns:repeat(2,1fr)}}
        .lst{border:1px solid var(--ms-line);border-radius:11px;padding:11px 13px}
        .lst .v{font-size:19px;font-weight:700;color:var(--ms-ink)} .lst .v.warn{color:var(--ms-warn)}
        .lst .k{font-size:11.5px;color:var(--ms-ink2);margin-top:2px}
        .lssec{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--ms-ink2);margin:0 0 8px}
        .lsrow{display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:7px 0;border-bottom:1px solid var(--ms-line)}
        .lsrow:last-child{border-bottom:none}
        .lsrow .nm{color:var(--ms-ink)} .lsrow .nm small{color:var(--ms-ink2)}
        .lsrow .dv{color:var(--ms-ink2);font-variant-numeric:tabular-nums} .lsrow .dv.warn{color:var(--ms-warn)}
      `;
      if (!loads.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:lightning-bolt",
          title: "No loads yet", hint: "Fit a CT clamp or smart socket → Configure → Purpose (AC, lighting, geyser …)." })]));
      }
      const running = loads.filter((x) => x.attributes.running).length;
      const after = loads.filter((x) => x.attributes.after_hours).length;
      const mainsA = mains[0] && mains[0].attributes;
      const loadNow = mainsA ? (mainsA.power_w != null ? `${(num(mainsA.power_w) / 1000).toFixed(1)} kW`
        : (mainsA.current_total != null ? `${Math.round(num(mainsA.current_total))} A` : null)) : null;
      const topDuty = Math.max(0, ...loads.map((x) => num(x.attributes.duty_today) || 0));
      const tile = (v, k, warn) => h("div", { class: "lst" }, [h("div", { class: "v" + (warn ? " warn" : "") }, v), h("div", { class: "k" }, k)]);
      const top = loads.slice().sort((a, b) => (num(b.attributes.duty_today) || 0) - (num(a.attributes.duty_today) || 0)).slice(0, 5);
      const rows = top.map((x) => { const a = x.attributes, d = num(a.duty_today);
        return h("div", { class: "lsrow" }, [
          h("span", { class: "nm" }, [esc(a.device || "Load"), a.after_hours ? h("small", {}, " · after hours") : null]),
          h("span", { class: "dv" + (a.after_hours ? " warn" : "") }, d == null ? "—" : `${Math.round(d)}% today`)]);
      });
      this._card(h("div", { class: "wrap" }, [
        h("div", { class: "lstiles" }, [
          tile(loadNow || `${running}`, loadNow ? "load now" : "running"),
          tile(`${running}/${loads.length}`, "running"),
          tile(String(after), "after hours", after > 0),
          tile(topDuty ? `${Math.round(topDuty)}%` : "—", "highest duty"),
        ]),
        h("p", { class: "lssec" }, "Top consumers by run time"),
        h("div", {}, rows),
      ]));
    }
  }

  // ================================================================ fleet health band (maintenance command center)
  // Five self-discovering tiles over the whole fleet: online, batteries due, offline, weak signal, firmware.
  class FleetBand extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _role(role) { const S = this._hass.states; for (const id in S) if (S[id].attributes.milesight_role === role) return S[id]; return null; }
    _watch() { const s = this._role("fleet_total"); return s ? [Object.keys(this._hass.states).find((id) => this._hass.states[id] === s)] : null; }
    _tiles() {
      const fl = this._role("fleet_total"); if (!fl) return [];
      const d = fl.attributes.devices || [], base = "/milesight-maintenance/";
      const on = d.filter((x) => x.online).length;
      const dueList = d.filter((x) => x.battery_low || (num(x.battery_days_left) != null && num(x.battery_days_left) <= 90));
      const dueDays = dueList.map((x) => num(x.battery_days_left)).filter((v) => v != null);
      const soonest = dueDays.length ? Math.min(...dueDays) : null;
      const critBatt = dueList.some((x) => x.battery_low || (num(x.battery_days_left) != null && num(x.battery_days_left) <= 30));
      const off = d.filter((x) => (num(x.offline_hours) != null && num(x.offline_hours) >= 24) || !x.last_seen);
      const longest = Math.max(0, ...off.map((x) => num(x.offline_hours) || 0));
      const weak = d.filter((x) => ["poor", "bad", "very_poor", "fair"].includes(x.signal) || num(x.packet_loss) > 5 || num(x.rssi) < -110).length;
      const byModel = {}; for (const x of d) { const m = x.model || "?"; (byModel[m] = byModel[m] || new Set()).add(x.firmware || ""); }
      const mixed = Object.values(byModel).filter((s) => [...s].filter(Boolean).length > 1).length;
      return [
        { icon: "mdi:access-point-network", label: "Online", value: `${on}/${d.length}`,
          tone: !d.length ? "mut" : on === d.length ? "good" : on === 0 ? "bad" : "warn",
          sub: on === d.length ? "All reporting" : `${d.length - on} offline`, nav: base + "devices" },
        { icon: "mdi:battery-clock", label: "Batteries due", value: String(dueList.length),
          tone: critBatt ? "bad" : dueList.length ? "warn" : "good",
          sub: dueList.length ? (soonest != null ? `soonest in ${soonest} days` : "low now") : "none in 90 days", nav: base + "maintenance" },
        { icon: "mdi:access-point-network-off", label: "Offline >24h", value: String(off.length),
          tone: off.length ? "bad" : "good",
          sub: off.length ? `longest ${(longest / 24).toFixed(1)} days` : "all reporting", nav: base + "devices" },
        { icon: "mdi:signal-cellular-1", label: "Weak signal", value: String(weak),
          tone: weak ? "warn" : "good", sub: weak ? "move / add antenna" : "all good", nav: base + "signal" },
        { icon: "mdi:chip", label: "Firmware", value: String(mixed),
          tone: mixed ? "warn" : "good", sub: mixed ? (mixed === 1 ? "model mixed" : "models mixed") : "all consistent", nav: base + "maintenance" },
      ];
    }
    _render() {
      if (!this._hass) return;
      const tiles = this._tiles();
      this._css = `
        .band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        @media (max-width:760px){.band{grid-template-columns:repeat(2,1fr)}}
        .stat{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px;cursor:pointer}
        .stat:hover{border-color:var(--ms-accent)}
        .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .stat.bad::before{background:var(--ms-bad)} .stat.warn::before{background:var(--ms-warn)} .stat.mut::before{background:var(--ms-line)}
        .stat .k{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .stat .k ha-icon{--mdc-icon-size:17px}
        .stat .v{font-size:27px;font-weight:720;margin-top:9px;line-height:1;color:var(--ms-ink)}
        .stat.bad .v{color:var(--ms-bad)} .stat.warn .v{color:var(--ms-warn)} .stat.good .v{color:var(--ms-good)}
        .stat .s{font-size:12px;color:var(--ms-ink2);margin-top:4px}
      `;
      if (!tiles.length) { this._card(h("div", { class: "wrap muted" }, "Fleet health appears once devices are added.")); return; }
      const tileEl = (t) => h("div", { class: "stat " + t.tone, onclick: () => t.nav && navigate(t.nav) }, [
        h("div", { class: "k" }, [h("ha-icon", { icon: t.icon }), t.label]),
        h("div", { class: "v" }, t.value), h("div", { class: "s" }, t.sub),
      ]);
      this._card(h("div", { class: "band" }, tiles.map(tileEl)));
    }
  }

  // ================================================================ cold-chain status band
  class ColdChainBand extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const S = this._hass.states, u = byRole(S, "cold_chain");
      const comp = byRole(S, "load").filter((x) => x.attributes.group === "cold_chain");
      const base = "/milesight-cold-chain/", tiles = [];
      if (u.length) {
        const bad = u.filter((x) => x.attributes.alarm);
        const exc = u.reduce((s, x) => s + (num(x.attributes.excursions_today) || 0), 0);
        const tir = u.map((x) => num(x.attributes.in_range_7d)).filter((v) => v != null);
        const avgTir = tir.length ? tir.reduce((s, v) => s + v, 0) / tir.length : null;
        const doors = u.filter((x) => x.attributes.door_open === true).length;
        tiles.push({ icon: "mdi:thermometer-check", label: "In range now", value: `${u.length - bad.length}/${u.length}`,
          tone: bad.length ? "bad" : "good", sub: bad.length ? `${bad.length} out of range` : "all good", nav: base + "units" });
        tiles.push({ icon: "mdi:alert", label: "Excursions today", value: String(exc),
          tone: exc ? "bad" : "good", sub: exc ? "see corrective actions" : "none", nav: base + "compliance" });
        if (avgTir != null) tiles.push({ icon: "mdi:chart-donut", label: "In range 7 days", value: `${avgTir.toFixed(1)}%`,
          tone: avgTir >= 99 ? "good" : avgTir >= 95 ? "warn" : "bad", sub: "target ≥ 99%", nav: base + "compliance" });
        if (comp.length) { const ok = comp.filter((x) => !(x.attributes.ran_too_long || x.attributes.not_running)).length;
          tiles.push({ icon: "mdi:heat-pump-outline", label: "Compressors", value: `${ok}/${comp.length}`,
            tone: ok < comp.length ? "bad" : "good", sub: ok === comp.length ? "healthy" : "check", nav: base + "compressors" }); }
        tiles.push({ icon: "mdi:fridge-outline", label: "Doors", value: String(doors),
          tone: doors ? "warn" : "good", sub: doors ? "open now" : "all closed", nav: base + "units" });
      }
      this._css = `
        .band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        @media (max-width:760px){.band{grid-template-columns:repeat(2,1fr)}}
        .stat{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px;cursor:pointer}
        .stat:hover{border-color:var(--ms-accent)}
        .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .stat.bad::before{background:var(--ms-bad)} .stat.warn::before{background:var(--ms-warn)}
        .stat .k{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .stat .k ha-icon{--mdc-icon-size:17px}
        .stat .v{font-size:25px;font-weight:720;margin-top:9px;line-height:1;color:var(--ms-ink)}
        .stat.bad .v{color:var(--ms-bad)} .stat.warn .v{color:var(--ms-warn)} .stat.good .v{color:var(--ms-good)}
        .stat .s{font-size:12px;color:var(--ms-ink2);margin-top:4px}
      `;
      if (!tiles.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:fridge-outline",
          title: "No cold-chain probes yet", hint: "Open a temperature sensor → Configure → Purpose → Fridge / cold room or Freezer." })]));
      }
      const tileEl = (t) => h("div", { class: "stat " + t.tone, onclick: () => navigate(t.nav) }, [
        h("div", { class: "k" }, [h("ha-icon", { icon: t.icon }), t.label]),
        h("div", { class: "v" }, t.value), h("div", { class: "s" }, t.sub)]);
      this._card(h("div", { class: "band" }, tiles.map(tileEl)));
    }
  }

  // ================================================================ building status band
  // Comfort / Air quality / People / Avg CO₂ / Avg temperature across the whole site. Self-discovers the building
  // overview sensors by role; taps through to the per-area Live tab.
  class BuildingBand extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _role(role) { const S = this._hass.states; for (const id in S) if (S[id].attributes.milesight_role === role) return S[id]; return null; }
    _watch() { return null; }
    _tiles() {
      const out = [], base = "/milesight-analytics/live";
      const cf = this._role("building_comfort");
      if (cf) { const v = num(cf.state), tot = num(cf.attributes.areas), ok = num(cf.attributes.comfortable_areas);
        out.push({ icon: "mdi:emoticon-happy-outline", label: "Comfort", value: v == null ? "—" : `${Math.round(v)}%`,
          tone: v == null ? "mut" : v >= 80 ? "good" : v >= 60 ? "warn" : "bad",
          sub: tot != null ? `${ok != null ? ok : 0} / ${tot} areas comfortable` : "across the site", nav: base }); }
      const aq = this._role("building_air_quality");
      if (aq) { const lvl = String(aq.state), sc = num(aq.attributes.score);
        out.push({ icon: "mdi:air-filter", label: "Air quality", value: ["unknown", "unavailable"].includes(lvl.toLowerCase()) ? "—" : lvl,
          tone: lvl === "Good" ? "good" : lvl === "Moderate" ? "warn" : ["Poor", "Unhealthy"].includes(lvl) ? "bad" : "mut",
          sub: sc != null ? `score ${sc}` : "worst pollutant", nav: base }); }
      const pp = this._role("building_people");
      if (pp) { const v = num(pp.state), tot = num(pp.attributes.areas), occ = num(pp.attributes.occupied_areas);
        out.push({ icon: "mdi:account-group", label: "People", value: v == null ? "—" : String(Math.round(v)),
          tone: "good", sub: tot != null ? `${occ != null ? occ : 0} / ${tot} areas occupied` : "in the building", nav: base }); }
      const co2 = this._role("building_avg_co2");
      if (co2) { const v = num(co2.state);
        out.push({ icon: "mdi:molecule-co2", label: "Avg CO₂", value: v == null ? "—" : String(Math.round(v)),
          tone: v == null ? "mut" : v < 800 ? "good" : v < 1200 ? "warn" : "bad",
          sub: v == null ? "ppm" : `ppm · ${v < 800 ? "fresh" : v < 1200 ? "stuffy" : "ventilate"}`, nav: base }); }
      const tp = this._role("building_avg_temperature");
      if (tp) { const v = num(tp.state);
        out.push({ icon: "mdi:thermometer", label: "Avg temp", value: v == null ? "—" : `${v.toFixed(1)}°`,
          tone: v == null ? "mut" : v >= 18 && v <= 25 ? "good" : v >= 15 && v <= 28 ? "warn" : "bad",
          sub: v == null ? "°C" : v < 18 ? "cool" : v > 25 ? "warm" : "comfortable", nav: base }); }
      return out;
    }
    _render() {
      if (!this._hass) return;
      const tiles = this._tiles();
      this._css = `
        .band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        @media (max-width:760px){.band{grid-template-columns:repeat(2,1fr)}}
        .stat{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px;cursor:pointer}
        .stat:hover{border-color:var(--ms-accent)}
        .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .stat.bad::before{background:var(--ms-bad)} .stat.warn::before{background:var(--ms-warn)} .stat.mut::before{background:var(--ms-line)}
        .stat .k{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .stat .k ha-icon{--mdc-icon-size:17px}
        .stat .v{font-size:26px;font-weight:720;margin-top:9px;line-height:1;color:var(--ms-ink)}
        .stat.bad .v{color:var(--ms-bad)} .stat.warn .v{color:var(--ms-warn)} .stat.good .v{color:var(--ms-good)}
        .stat .s{font-size:12px;color:var(--ms-ink2);margin-top:4px}
      `;
      if (!tiles.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:office-building-outline",
          title: "No environmental sensors yet", hint: "Add AM300-series air sensors (temperature, humidity, CO₂, PM) and set their area." })]));
      }
      const tileEl = (t) => h("div", { class: "stat " + t.tone, onclick: () => t.nav && navigate(t.nav) }, [
        h("div", { class: "k" }, [h("ha-icon", { icon: t.icon }), t.label]),
        h("div", { class: "v" }, t.value), h("div", { class: "s" }, t.sub)]);
      this._card(h("div", { class: "band" }, tiles.map(tileEl)));
    }
  }

  // ================================================================ air quality gauges
  // Site-wide average CO₂ / PM2.5 / TVOC / humidity as gauges. Self-discovers the building_avg_* sensors by role and
  // shows a gauge for each one that exists (so AM307 with no PM simply shows fewer). Full width.
  const AIR_SPECS = [
    { role: "building_avg_co2", name: "CO₂", min: 400, max: 2000, hi: 1200, color: "#4aa3ff",
      segments: [{ from: 400, color: "good" }, { from: 800, color: "warn" }, { from: 1200, color: "bad" }] },
    { role: "building_avg_pm2_5", name: "PM2.5", min: 0, max: 75, hi: 35, color: "#6ec6c9",
      segments: [{ from: 0, color: "good" }, { from: 12, color: "warn" }, { from: 35, color: "bad" }] },
    { role: "building_avg_pm10", name: "PM10", min: 0, max: 150, hi: 100, color: "#8fb0d6",
      segments: [{ from: 0, color: "good" }, { from: 54, color: "warn" }, { from: 100, color: "bad" }] },
    { role: "building_avg_tvoc", name: "TVOC", min: 0, max: 1500, hi: 500, color: "#b58fd6",
      segments: [{ from: 0, color: "good" }, { from: 300, color: "warn" }, { from: 500, color: "bad" }] },
    { role: "building_avg_humidity", name: "Humidity", min: 0, max: 100, lo: 30, hi: 65, color: "#4aa3ff",
      segments: [{ from: 0, color: "warn" }, { from: 30, color: "good" }, { from: 65, color: "warn" }] },
  ];
  // Air quality as a row of trendlines (one per averaged metric), replacing the gauges. Each is the existing
  // trendline card (live value + today's sparkline + min/max + a dotted threshold line), kept the same size.
  class AirCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _role(role) { const S = this._hass.states; for (const id in S) if (S[id].attributes.milesight_role === role) return id; return null; }
    _found() {
      const out = [];
      for (const sp of AIR_SPECS) { const id = this._role(sp.role); if (id && num(this._st(id).state) != null) out.push({ sp, id }); }
      return out;
    }
    _watch() { if (!this._hass) return null; return this._found().map((f) => f.id); }
    _render() {
      if (!this._hass) return;
      const found = this._found();
      // humidity alone is not really "air quality" — only show the block when there is a pollutant
      const pollutants = found.filter((f) => f.sp.role !== "building_avg_humidity");
      this._css = `
        .air{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:14px}
        .air > div{border:1px solid var(--ms-line);border-radius:14px;padding:4px 6px;min-width:0}
        .air milesight-trendline-card{display:block}
      `;
      if (!pollutants.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:air-filter",
          title: "No air-quality sensors yet", hint: "Add AM300-series sensors measuring CO₂, PM2.5 or TVOC and set their area." })]));
      }
      this._subs = this._subs || {};
      const cells = found.map((f) => {
        const sk = f.sp.role; let el = this._subs[sk];
        if (!el) { el = h("milesight-trendline-card"); this._subs[sk] = el; }
        const sig = f.id + ":" + f.sp.hi + ":" + (f.sp.lo || "");
        if (el.__cfgSig !== sig) {
          const cfg = { entity: f.id, name: f.sp.name, sub: "", color: f.sp.color, window: "today", max: f.sp.hi, bare: true, compact: true };
          if (f.sp.lo != null) cfg.min = f.sp.lo;
          el.setConfig(cfg); el.__cfgSig = sig;
        }
        el.hass = this._hass;
        return h("div", {}, [el]);
      });
      this._card(h("div", { class: "air" }, cells));
    }
  }

  // ================================================================ retail insights band
  // People in today / in store now / avg dwell / staff at counter / fridge compliance. Reads the gateway 'retail'
  // sensor (footfall + dwell) and the cold-chain sensors for the compliance tile.
  function fmtDur(sec) { if (sec == null) return "—"; const s = Math.round(sec); if (s < 60) return s + "s";
    const m = Math.round(s / 60); if (m < 60) return m + "m"; return (m / 60).toFixed(1) + "h"; }
  class RetailBand extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _tiles() {
      const S = this._hass.states, r = byRole(S, "retail")[0], a = r ? r.attributes : null, base = "/milesight-retail/store", out = [];
      if (a) {
        const cmp = a.compare_pct;
        out.push({ icon: "mdi:walk", label: "People in today", value: a.visitors_today != null ? Number(a.visitors_today).toLocaleString() : "—",
          tone: "info", sub: cmp == null ? "visitors so far" : `${cmp >= 0 ? "+" : ""}${cmp}% vs yesterday`, nav: base });
        out.push({ icon: "mdi:storefront", label: "In store now", value: a.in_store_now != null ? String(a.in_store_now) : "—",
          tone: "good", sub: a.peak_today ? `peak ${a.peak_today}${a.peak_today_at ? " at " + a.peak_today_at : ""}` : "live net count", nav: base });
        out.push({ icon: "mdi:timer-outline", label: "Avg dwell", value: a.avg_dwell || "—",
          tone: "good", sub: a.dwell_source === "measured" ? "measured" : a.dwell_source === "estimated" ? "estimated" : "per visitor", nav: base });
        if (a.staff_coverage != null) out.push({ icon: "mdi:cash-register", label: "Staff at counter", value: a.staff_coverage,
          tone: "warn", sub: "coverage today", nav: base });
      }
      const u = byRole(S, "cold_chain");
      if (u.length) { const tir = u.map((x) => num(x.attributes.in_range_7d)).filter((v) => v != null);
        const avg = tir.length ? tir.reduce((s, v) => s + v, 0) / tir.length : null;
        const exc = u.reduce((s, x) => s + (num(x.attributes.excursions_today) || 0), 0);
        out.push({ icon: "mdi:snowflake-check", label: "Fridge compliance", value: avg != null ? `${avg.toFixed(1)}%` : "—",
          tone: avg == null ? "mut" : avg >= 99 ? "good" : avg >= 95 ? "warn" : "bad",
          sub: `7-day · ${exc} excursion${exc === 1 ? "" : "s"}`, nav: "/milesight-cold-chain/compliance" }); }
      return out;
    }
    _render() {
      if (!this._hass) return;
      const tiles = this._tiles();
      this._css = `
        .band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        @media (max-width:760px){.band{grid-template-columns:repeat(2,1fr)}}
        .stat{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px;cursor:pointer}
        .stat:hover{border-color:var(--ms-accent)}
        .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .stat.bad::before{background:var(--ms-bad)} .stat.warn::before{background:var(--ms-warn)} .stat.mut::before{background:var(--ms-line)} .stat.info::before{background:var(--ms-accent)}
        .stat .k{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .stat .k ha-icon{--mdc-icon-size:17px}
        .stat .v{font-size:25px;font-weight:720;margin-top:9px;line-height:1;color:var(--ms-ink)}
        .stat.bad .v{color:var(--ms-bad)} .stat.warn .v{color:var(--ms-warn)} .stat.good .v{color:var(--ms-good)} .stat.info .v{color:var(--ms-accent)}
        .stat .s{font-size:12px;color:var(--ms-ink2);margin-top:4px}
      `;
      if (!tiles.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:storefront-outline",
          title: "No people counters yet", hint: "Add a VS-series people counter (VS121/133/135/350) and set its area to see footfall." })]));
      }
      const tileEl = (t) => h("div", { class: "stat " + t.tone, onclick: () => t.nav && navigate(t.nav) }, [
        h("div", { class: "k" }, [h("ha-icon", { icon: t.icon }), t.label]),
        h("div", { class: "v" }, t.value), h("div", { class: "s" }, t.sub)]);
      this._card(h("div", { class: "band" }, tiles.map(tileEl)));
    }
  }

  // ================================================================ footfall chart + entrances
  // Hourly in / out bars with the net-in-store line, and the per-entrance in/out/net table. Reads 'retail'.
  class FootfallCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _chart(hin, hout) {
      const open = [], hrs = [];
      for (let i = 0; i < 24; i++) if ((hin[i] || 0) > 0 || (hout[i] || 0) > 0) { open.push(i); }
      const lo = open.length ? open[0] : 7, hi = open.length ? open[open.length - 1] : 19;
      const n = Math.max(1, hi - lo + 1), W = 720, H = 180, pad = 26, base = H - 26;
      const ins = [], outs = [], net = []; let run = 0, maxBar = 1;
      for (let i = lo; i <= hi; i++) { const a = hin[i] || 0, b = hout[i] || 0; ins.push(a); outs.push(b); run += a - b; net.push(Math.max(0, run)); maxBar = Math.max(maxBar, a, b); }
      const maxNet = Math.max(1, ...net), bw = (W - pad * 2) / n;
      const barH = (v) => (v / maxBar) * (base - 20);
      let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">`;
      for (let i = 0; i < n; i++) {
        const gx = pad + i * bw, ih = barH(ins[i]), oh = barH(outs[i]);
        g += `<rect x="${(gx + bw * 0.16).toFixed(1)}" y="${(base - ih).toFixed(1)}" width="${(bw * 0.3).toFixed(1)}" height="${ih.toFixed(1)}" rx="2" fill="var(--ms-accent)"/>`;
        g += `<rect x="${(gx + bw * 0.5).toFixed(1)}" y="${(base - oh).toFixed(1)}" width="${(bw * 0.3).toFixed(1)}" height="${oh.toFixed(1)}" rx="2" fill="#a78bfa"/>`;
        if (n <= 14 || i % 2 === 0) g += `<text x="${(gx + bw * 0.46).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9" fill="var(--ms-ink2)">${String(lo + i).padStart(2, "0")}</text>`;
      }
      const pts = net.map((v, i) => `${(pad + i * bw + bw * 0.46).toFixed(1)},${(base - (v / maxNet) * (base - 24)).toFixed(1)}`);
      g += `<polyline points="${pts.join(" ")}" fill="none" stroke="var(--ms-good)" stroke-width="2.2" stroke-linejoin="round"/>`;
      g += pts.map((p) => `<circle cx="${p.split(",")[0]}" cy="${p.split(",")[1]}" r="2.3" fill="var(--ms-good)"/>`).join("");
      g += "</svg>";
      return svgNS(g);
    }
    _render() {
      if (!this._hass) return;
      const r = byRole(this._hass.states, "retail")[0], a = r ? r.attributes : null;
      this._css = `
        .leg{display:flex;gap:16px;font-size:12px;color:var(--ms-ink2);margin-top:4px}
        .leg b{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:middle}
        table.ent{width:100%;border-collapse:collapse;font-size:13px;margin-top:14px}
        table.ent th{text-align:left;color:var(--ms-ink2);font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.4px;padding:6px 8px;border-bottom:1px solid var(--ms-line)}
        table.ent td{padding:8px;border-bottom:1px solid var(--ms-line)}
        table.ent td.n,table.ent th.n{text-align:right;font-variant-numeric:tabular-nums}
        table.ent tr:last-child td{border-bottom:none}
        table.ent tr.tot td{color:var(--ms-ink2)}
      `;
      if (!a || !(a.entrances && a.entrances.length)) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:chart-timeline-variant",
          title: "No footfall yet", hint: "People counters at the doors fill in the hourly in / out and the store total." })]));
      }
      const ent = a.entrances || [];
      const totIn = ent.reduce((s, e) => s + (e.in || 0), 0), totOut = ent.reduce((s, e) => s + (e.out || 0), 0);
      const row = (e, tot) => h("tr", { class: tot ? "tot" : "" }, [
        h("td", {}, esc(tot ? "Store total" : (e.device || "Entrance"))),
        h("td", { class: "n" }, Number(e.in || 0).toLocaleString()),
        h("td", { class: "n" }, Number(e.out || 0).toLocaleString()),
        h("td", { class: "n" }, `${(e.net || 0) >= 0 ? "+" : ""}${e.net || 0}`)]);
      this._card(h("div", { class: "wrap" }, [
        this._chart(a.hourly_in || [], a.hourly_out || []),
        h("div", { class: "leg" }, [
          h("span", {}, [h("b", { style: { background: "var(--ms-accent)" } }), "In"]),
          h("span", {}, [h("b", { style: { background: "#a78bfa" } }), "Out"]),
          h("span", {}, [h("b", { style: { background: "var(--ms-good)" } }), "In store (net)"])]),
        h("table", { class: "ent" }, [
          h("thead", {}, [h("tr", {}, [h("th", {}, "Entrance"), h("th", { class: "n" }, "In"), h("th", { class: "n" }, "Out"), h("th", { class: "n" }, "Net")])]),
          h("tbody", {}, [...ent.map((e) => row(e, false)), row({ in: totIn, out: totOut, net: totIn - totOut }, true)])]),
      ]));
    }
  }

  // ================================================================ retail zones (dwell + staff coverage)
  class ZonesCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const r = byRole(this._hass.states, "retail")[0], a = r ? r.attributes : null;
      const zones = (a && a.zones) || [], staff = (a && a.staff_zones) || [];
      this._css = `
        .zrow{display:flex;align-items:center;gap:12px;padding:9px 2px;border-bottom:1px solid var(--ms-line)}
        .zrow:last-child{border-bottom:none}
        .zrow .zn{width:170px;font-size:13px;color:var(--ms-ink);display:flex;align-items:center;gap:7px}
        .badge{font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;background:color-mix(in srgb,var(--ms-warn) 20%,transparent);color:var(--ms-warn)}
        .zb{flex:1;height:8px;border-radius:5px;background:var(--ms-line);overflow:hidden}
        .zb > i{display:block;height:100%;border-radius:5px}
        .zv{width:96px;text-align:right;font-size:13px;color:var(--ms-ink);font-variant-numeric:tabular-nums}
        .zhint{font-size:11px;color:var(--ms-ink2);margin-top:10px}
      `;
      if (!zones.length && !staff.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:select-group",
          title: "No zones yet", hint: "AI counters (VS121/321) give per-zone dwell; set a sensor's purpose to “Counter / staff zone” for staff coverage." })]));
      }
      const maxDwell = Math.max(1, ...zones.map((z) => z.avg_dwell_s || 0));
      const maxCov = Math.max(1, ...staff.map((z) => z.coverage_s || 0));
      const rows = [];
      for (const z of staff) rows.push(h("div", { class: "zrow" }, [
        h("div", { class: "zn" }, [esc(z.name || "Counter"), h("span", { class: "badge" }, "STAFF")]),
        h("div", { class: "zb" }, [h("i", { style: { width: Math.round(100 * (z.coverage_s || 0) / maxCov) + "%", background: "var(--ms-warn)" } })]),
        h("div", { class: "zv" }, (z.coverage || "—") + " cover")]));
      for (const z of zones) rows.push(h("div", { class: "zrow" }, [
        h("div", { class: "zn" }, esc(z.name || "Zone")),
        h("div", { class: "zb" }, [h("i", { style: { width: Math.round(100 * (z.avg_dwell_s || 0) / maxDwell) + "%", background: "#a78bfa" } })]),
        h("div", { class: "zv" }, (z.avg_dwell || "—") + " avg")]));
      this._card(h("div", { class: "wrap" }, [...rows,
        h("div", { class: "zhint" }, "Customer zones show average dwell; a staff zone shows how long someone was present at the counter today.")]));
    }
  }

  // ================================================================ tank / water-level status band
  // Total stored, lowest tank, needs-refill count, days of supply and leaks/drops. Self-discovers the 'tank' role.
  function fmtQty(litres, mass) {   // auto per-tank unit: tonnes (silo w/ density) → m³ (large) → litres
    if (mass != null) return `${(+mass).toLocaleString()} t`;
    if (litres == null) return "—";
    const l = +litres;
    return l >= 10000 ? `${(l / 1000).toFixed(1)} m³` : `${Math.round(l).toLocaleString()} L`;
  }
  function fmtDays(d) { if (d == null) return "—"; return d < 1 ? "<1d" : `${Math.round(d)}d`; }
  class TankBand extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _tiles() {
      const S = this._hass.states, a = (x) => x.attributes, silo = !!this._cfg.silo;
      const t = byRole(S, "tank").filter((x) => silo ? !!a(x).is_silo : !a(x).is_silo);
      const troughs = silo ? [] : byRoleBin(S, "water_trough");
      if (!t.length && !troughs.length) return [];
      const base = silo ? "/milesight-farm/farm" : "/milesight-water/tanks", noun = silo ? "silo" : "tank";
      const litres = t.map((x) => num(x.state)).filter((v) => v != null);
      const total = litres.length ? litres.reduce((s, v) => s + v, 0) : null;
      const hasMass = t.every((x) => a(x).mass_t != null) && t.length > 0;
      const massTot = hasMass ? t.reduce((s, x) => s + (num(a(x).mass_t) || 0), 0) : null;
      const fills = t.map((x) => ({ v: num(a(x).fill), n: a(x).device, low: a(x).low })).filter((x) => x.v != null);
      const lowest = fills.length ? fills.sort((p, q) => p.v - q.v)[0] : null;
      const low = t.filter((x) => a(x).low);
      const daysArr = t.map((x) => num(a(x).days_left)).filter((v) => v != null);
      const soonest = daysArr.length ? Math.min(...daysArr) : null;
      const soonestLow = low.map((x) => num(a(x).days_left)).filter((v) => v != null);
      const drops = t.filter((x) => a(x).sudden_drop);
      const drop0 = drops[0];
      const emptyTr = troughs.filter((x) => a(x).empty === true || ["on", "true", "open"].includes(String(x.state).toLowerCase()));
      const out = t.length ? [
        { icon: "mdi:storage-tank", label: "Total stored", value: hasMass ? `${massTot.toLocaleString()} t` : fmtQty(total),
          tone: "info", sub: `across ${t.length} ${noun}${t.length === 1 ? "" : "s"}`, nav: base },
        { icon: "mdi:arrow-down-bold", label: silo ? "Lowest silo" : "Lowest tank", value: lowest ? `${Math.round(lowest.v)}%` : "—",
          tone: !lowest ? "mut" : lowest.low || lowest.v < 10 ? "bad" : lowest.v < 25 ? "warn" : "good",
          sub: lowest ? `${lowest.n || "tank"}${lowest.low ? " · refill" : ""}` : "no data", nav: base },
        { icon: "mdi:reload", label: "Needs refill", value: String(low.length),
          tone: low.length ? (soonestLow.length && Math.min(...soonestLow) <= 3 ? "bad" : "warn") : "good",
          sub: low.length ? (soonestLow.length ? `soonest in ${Math.round(Math.min(...soonestLow))}d` : "low now") : "all stocked", nav: base },
        { icon: "mdi:calendar-clock", label: "Days of supply", value: fmtDays(soonest),
          tone: soonest == null ? "mut" : soonest <= 3 ? "bad" : soonest <= 7 ? "warn" : "good",
          sub: soonest == null ? "learning usage" : "soonest to empty", nav: base },
        { icon: "mdi:water-alert", label: "Leaks / drops", value: String(drops.length),
          tone: drops.length ? "bad" : "good",
          sub: drop0 ? `${drop0.attributes.device || "Tank"}${a(drop0).drop_amount_l != null ? ` · −${Math.round(a(drop0).drop_amount_l)} L` : ""}` : "none detected", nav: base },
      ] : [];
      if (troughs.length) out.push({ icon: "mdi:water-well", label: "Troughs",
        value: `${troughs.length - emptyTr.length}/${troughs.length}`, tone: emptyTr.length ? "bad" : "good",
        sub: emptyTr.length ? `${emptyTr.length} empty · ${emptyTr.map((x) => a(x).device).filter(Boolean)[0] || "check"}` : "all full",
        nav: "/milesight-water/tanks" });
      return out;
    }
    _render() {
      if (!this._hass) return;
      const tiles = this._tiles();
      this._css = `
        .band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        @media (max-width:760px){.band{grid-template-columns:repeat(2,1fr)}}
        .stat{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px;cursor:pointer}
        .stat:hover{border-color:var(--ms-accent)}
        .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .stat.bad::before{background:var(--ms-bad)} .stat.warn::before{background:var(--ms-warn)} .stat.mut::before{background:var(--ms-line)} .stat.info::before{background:var(--ms-accent)}
        .stat .k{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .stat .k ha-icon{--mdc-icon-size:17px}
        .stat .v{font-size:24px;font-weight:720;margin-top:9px;line-height:1;color:var(--ms-ink)}
        .stat.bad .v{color:var(--ms-bad)} .stat.warn .v{color:var(--ms-warn)} .stat.good .v{color:var(--ms-good)} .stat.info .v{color:var(--ms-accent)}
        .stat .s{font-size:12px;color:var(--ms-ink2);margin-top:4px}
      `;
      if (!tiles.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:storage-tank-outline",
          title: "No tanks or silos yet", hint: "Open a level sensor's device → Configure → Tank or silo." })]));
      }
      const tileEl = (t) => h("div", { class: "stat " + t.tone, onclick: () => navigate(t.nav) }, [
        h("div", { class: "k" }, [h("ha-icon", { icon: t.icon }), t.label]),
        h("div", { class: "v" }, t.value), h("div", { class: "s" }, t.sub)]);
      this._card(h("div", { class: "band" }, tiles.map(tileEl)));
    }
  }

  // ================================================================ tank supply & refills
  // Days-of-supply bars (soonest first) and a recent-refills list. Reads the 'tank' role.
  class TankSupplyCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const S = this._hass.states, a = (x) => x.attributes, silo = !!this._cfg.silo;
      const t = byRole(S, "tank").filter((x) => silo ? !!a(x).is_silo : !a(x).is_silo);
      this._css = `
        .cols{display:grid;grid-template-columns:1fr 1fr;gap:22px}
        @media (max-width:760px){.cols{grid-template-columns:1fr}}
        .sh{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin:0 0 10px;font-weight:700}
        .srow{display:flex;align-items:center;gap:11px;padding:7px 0;border-bottom:1px solid var(--ms-line)}
        .srow:last-child{border-bottom:none}
        .sn{width:120px;font-size:13px;color:var(--ms-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .sb{flex:1;height:8px;border-radius:5px;background:var(--ms-line);overflow:hidden}
        .sb > i{display:block;height:100%;border-radius:5px}
        .sv{width:120px;text-align:right;font-size:12px;color:var(--ms-ink2);font-variant-numeric:tabular-nums}
        .rrow{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:7px 0;border-bottom:1px solid var(--ms-line)}
        .rrow:last-child{border-bottom:none} .rrow .rn{color:var(--ms-ink)} .rrow .rw{color:var(--ms-ink2)} .rrow .ra{color:var(--ms-good);font-variant-numeric:tabular-nums}
      `;
      if (!t.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:calendar-clock",
          title: "No tanks yet", hint: "Days of supply and refills appear once a tank or silo is set up." })]));
      }
      const withDays = t.filter((x) => num(a(x).days_left) != null)
        .sort((p, q) => num(a(p).days_left) - num(a(q).days_left));
      const maxD = Math.max(7, ...withDays.map((x) => num(a(x).days_left)));
      const supplyRows = withDays.length ? withDays.map((x) => {
        const d = num(a(x).days_left), low = a(x).low;
        const col = d <= 3 ? "var(--ms-bad)" : d <= 7 ? "var(--ms-warn)" : "var(--ms-good)";
        return h("div", { class: "srow" }, [
          h("div", { class: "sn" }, esc(a(x).device || "Tank")),
          h("div", { class: "sb" }, [h("i", { style: { width: Math.max(3, Math.round(100 * d / maxD)) + "%", background: col } })]),
          h("div", { class: "sv" }, `~${Math.round(d)} day${Math.round(d) === 1 ? "" : "s"}${low && d <= 3 ? " · reorder" : ""}`)]);
      }) : [h("div", { class: "srow" }, [h("div", { class: "sv", style: { width: "auto" } }, "Learning usage — needs a few days of readings.")])];
      const refills = t.filter((x) => a(x).last_refill != null)
        .map((x) => ({ n: a(x).device, ts: num(a(x).last_refill), added: num(a(x).last_refill_added_l), mass: a(x).mass_t != null }))
        .sort((p, q) => q.ts - p.ts).slice(0, 6);
      const refillRows = refills.length ? refills.map((r) => h("div", { class: "rrow" }, [
        h("span", { class: "rn" }, esc(r.n || "Tank")), h("span", { class: "rw" }, ago(r.ts * 1000)),
        h("span", { class: "ra" }, r.added != null ? `+${fmtQty(r.added)}` : "refill")])) : [h("div", { class: "rrow" }, [h("span", { class: "rw" }, "No refills recorded yet.")])];
      this._card(h("div", { class: "wrap" }, [h("div", { class: "cols" }, [
        h("div", {}, [h("p", { class: "sh" }, "Days of supply"), ...supplyRows]),
        h("div", {}, [h("p", { class: "sh" }, "Recent refills"), ...refillRows]),
      ])]));
    }
  }

  // ================================================================ water troughs (animal drinking)
  // A boolean per trough: a float switch on an EM300-MCS (contact open = empty). Self-discovers role 'water_trough'.
  class TroughCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const S = this._hass.states;
      let troughs = byRoleBin(S, "water_trough");
      if (this._cfg.area) troughs = troughs.filter((x) => areaEq(x.attributes.area, this._cfg.area));
      this._css = `
        .tg{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:14px}
        .t{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:15px 16px;cursor:pointer}
        .t.empty{border-color:color-mix(in srgb,var(--ms-bad) 45%,var(--ms-line))}
        .t::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .t.empty::before{background:var(--ms-bad)}
        .t:hover{border-color:var(--ms-accent)}
        .t .hd{display:flex;align-items:center;gap:12px}
        .t .ic{flex:0 0 auto;width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-good) 16%,transparent)}
        .t.empty .ic{background:color-mix(in srgb,var(--ms-bad) 16%,transparent)}
        .t .ic ha-icon{--mdc-icon-size:23px;color:var(--ms-good)} .t.empty .ic ha-icon{color:var(--ms-bad)}
        .t .nm{font-size:15px;font-weight:650;color:var(--ms-ink)}
        .t .ar{font-size:12px;color:var(--ms-ink2);margin-top:1px}
        .t .st{margin-left:auto;text-align:right}
        .t .pill{font-size:12.5px;font-weight:700;padding:3px 12px;border-radius:999px;background:color-mix(in srgb,var(--ms-good) 18%,transparent);color:var(--ms-good)}
        .t.empty .pill{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
        .t .since{font-size:11px;color:var(--ms-ink2);margin-top:5px}
        .t .chips{display:flex;gap:9px;margin-top:14px}
        .t .chip{flex:1;border:1px solid var(--ms-line);border-radius:11px;padding:9px 11px;text-align:center}
        .t .chip .k{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:var(--ms-ink2)}
        .t .chip .v{font-size:18px;font-weight:650;color:var(--ms-ink);margin-top:3px}
        .t .chip .v small{font-size:11px;color:var(--ms-ink2);font-weight:500}
      `;
      if (!troughs.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:water-well-outline",
          title: "No water troughs yet", hint: "Fit a float switch to an EM300-MCS contact and set its purpose to “Water trough”." })]));
      }
      const empty = (x) => x.attributes.empty === true || ["on", "true", "open"].includes(String(x.state).toLowerCase());
      troughs.sort((a, b) => (empty(b) ? 1 : 0) - (empty(a) ? 1 : 0));
      const chip = (k, v, unit) => v == null ? null : h("div", { class: "chip" },
        [h("div", { class: "k" }, k), h("div", { class: "v" }, [String(v), h("small", {}, " " + unit)])]);
      const cell = (x) => {
        const e = empty(x), a = x.attributes, since = num(a.since);
        const sinceTxt = since ? (e ? "Empty for " + ago(since * 1000).replace(" ago", "") : "Last filled " + ago(since * 1000)) : null;
        const chips = [chip("Water temp", a.water_temp == null ? null : a.water_temp, "°C"),
                       chip("Ambient temp", a.ambient_temp == null ? null : a.ambient_temp, "°C"),
                       chip("Humidity", a.humidity == null ? null : Math.round(a.humidity), "%")].filter(Boolean);
        return h("div", { class: "t" + (e ? " empty" : ""), onclick: () => fireMoreInfo(this, Object.keys(S).find((id) => S[id] === x)) }, [
          h("div", { class: "hd" }, [
            h("div", { class: "ic" }, [h("ha-icon", { icon: e ? "mdi:water-well" : "mdi:water-check" })]),
            h("div", {}, [h("div", { class: "nm" }, esc(a.device || "Trough")),
              a.area ? h("div", { class: "ar" }, esc(a.area)) : null]),
            h("div", { class: "st" }, [h("span", { class: "pill" }, e ? "Empty" : "Full"),
              sinceTxt ? h("div", { class: "since" }, sinceTxt) : null]),
          ]),
          chips.length ? h("div", { class: "chips" }, chips) : null,
        ].filter(Boolean));
      };
      this._card(h("div", { class: "tg" }, troughs.map(cell)));
    }
  }

  // ================================================================ flood / drain early warning
  // Water-body level sensors (drains, culverts, under bridges, rivers, dams). Self-discovers role 'flood'. Shows a
  // dam visual with the water rising toward a danger line, the level, the rate of rise, and a danger status.
  class FloodCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _dam(pct, dangerPct, state) {
      const W = 150, H = 96, t = 10, b = H - 16;
      const col = state === "bad" ? "var(--ms-bad)" : state === "warn" ? "var(--ms-warn)" : "var(--ms-accent)";
      const waterY = b - Math.max(0, Math.min(1, pct / 100)) * (b - t);
      const dY = dangerPct != null ? b - Math.max(0, Math.min(1, dangerPct / 100)) * (b - t) : null;
      // banks: a trapezoid channel; clip the water to it
      const banks = `M8,${t + 12} L34,${b} H116 L142,${t + 12}`;
      const cid = "ch" + Math.random().toString(36).slice(2, 8);
      return svgNS(`<svg viewBox="0 0 ${W} ${H}" width="128" style="display:block;flex:none">
        <defs><clipPath id="${cid}"><path d="M8,${t + 12} L34,${b} H116 L142,${t + 12} Z"/></clipPath></defs>
        <g clip-path="url(#${cid})">
          <rect x="0" y="${waterY.toFixed(1)}" width="${W}" height="${H}" fill="${col}" fill-opacity="0.85"/>
          <rect x="0" y="${waterY.toFixed(1)}" width="${W}" height="3" fill="${col}"/>
        </g>
        <path d="${banks}" fill="none" stroke="var(--ms-ink2)" stroke-width="2"/>
        ${dY != null ? `<line x1="8" y1="${dY.toFixed(1)}" x2="142" y2="${dY.toFixed(1)}" stroke="var(--ms-bad)" stroke-width="1.4" stroke-dasharray="5 4"/>
          <text x="140" y="${(dY - 3).toFixed(1)}" text-anchor="end" font-size="9" fill="var(--ms-bad)">danger</text>` : ""}
      </svg>`);
    }
    _render() {
      if (!this._hass) return;
      const S = this._hass.states, items = byRole(S, "flood");
      this._css = `
        .fg{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
        .f{border:1px solid var(--ms-line);border-radius:14px;padding:14px;display:flex;gap:14px;align-items:center}
        .f.bad{border-color:color-mix(in srgb,var(--ms-bad) 55%,var(--ms-line))}
        .f .meta{flex:1;min-width:0}
        .f .nm{font-size:14px;font-weight:650;color:var(--ms-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .f .ar{font-size:12px;color:var(--ms-ink2)}
        .f .lvl{font-size:26px;font-weight:760;margin-top:8px;line-height:1}
        .f .lvl small{font-size:13px;color:var(--ms-ink2);font-weight:500}
        .f .rate{font-size:12px;color:var(--ms-ink2);margin-top:3px}
        .f .pill{display:inline-block;margin-top:9px;font-size:12px;font-weight:650;padding:2px 10px;border-radius:999px;background:color-mix(in srgb,var(--ms-good) 18%,transparent);color:var(--ms-good)}
        .f .pill.warn{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .f .pill.bad{background:color-mix(in srgb,var(--ms-bad) 20%,transparent);color:var(--ms-bad)}
      `;
      if (!items.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:home-flood",
          title: "No flood sensors yet", hint: "Mount a level sensor (EM500-UDL / radar) over a drain, culvert or river and set its purpose to “Flood / drain level”." })]));
      }
      const cell = (x) => {
        const a = x.attributes, lvl = num(a.level_cm), danger = num(a.danger_cm), rate = num(a.rate_cm_h);
        const state = a.danger ? "bad" : a.rising ? "warn" : "good";
        const top = danger ? danger * 1.25 : (a.empty_distance_mm ? a.empty_distance_mm / 10 : Math.max(50, (lvl || 0) * 1.5));
        const pct = lvl != null && top ? (lvl / top) * 100 : 0;
        const dPct = danger && top ? (danger / top) * 100 : null;
        const status = a.danger ? "DANGER" : a.rising ? "Rising" : "Normal";
        return h("div", { class: "f " + (a.danger ? "bad" : ""), onclick: () => fireMoreInfo(this, Object.keys(S).find((id) => S[id] === x)) }, [
          this._dam(pct, dPct, state),
          h("div", { class: "meta" }, [
            h("div", { class: "nm" }, esc(a.device || "Flood sensor")),
            a.area ? h("div", { class: "ar" }, esc(a.area)) : null,
            h("div", { class: "lvl" }, lvl == null ? "—" : [String(lvl), h("small", {}, " cm")]),
            h("div", { class: "rate" }, rate != null && rate !== 0 ? `${rate > 0 ? "↑" : "↓"} ${Math.abs(rate)} cm/h${danger ? " · danger " + danger + " cm" : ""}` : (danger ? `danger at ${danger} cm` : "steady")),
            h("div", { class: "pill " + (state === "good" ? "" : state) }, status),
          ]),
        ]);
      };
      this._card(h("div", { class: "fg" }, items.map(cell)));
    }
  }

  // ================================================================ electric fence (perimeter security)
  // A boolean per fence line: an energizer fault relay on an EM300-MCS contact (closed = energized, open = fault).
  // Self-discovers role 'electric_fence'.
  class FenceCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const S = this._hass.states;
      let fences = byRoleBin(S, "electric_fence");
      if (this._cfg.area) fences = fences.filter((x) => areaEq(x.attributes.area, this._cfg.area));
      this._css = `
        .fn{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
        .ln{display:flex;align-items:center;gap:12px;border:1px solid var(--ms-line);border-radius:13px;padding:12px 14px}
        .ln.fault{border-color:color-mix(in srgb,var(--ms-bad) 55%,var(--ms-line))}
        .ln .ic{width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-good) 16%,transparent)}
        .ln.fault .ic{background:color-mix(in srgb,var(--ms-bad) 16%,transparent)}
        .ln .ic ha-icon{--mdc-icon-size:21px;color:var(--ms-good)} .ln.fault .ic ha-icon{color:var(--ms-bad)}
        .ln .nm{font-size:14px;font-weight:600;color:var(--ms-ink)} .ln .ar{font-size:12px;color:var(--ms-ink2)}
        .ln .st{margin-left:auto;text-align:right}
        .ln .pill{font-size:12px;font-weight:650;padding:2px 10px;border-radius:999px;background:color-mix(in srgb,var(--ms-good) 18%,transparent);color:var(--ms-good)}
        .ln.fault .pill{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
        .ln .sub{font-size:11px;color:var(--ms-ink2);margin-top:3px}
      `;
      if (!fences.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:fence-electric",
          title: "No electric fences yet", hint: "Wire an energizer's fault relay to an EM300-MCS contact and set its purpose to “Electric fence”." })]));
      }
      const fault = (x) => x.attributes.fault === true || ["on", "true", "open"].includes(String(x.state).toLowerCase());
      fences.sort((a, b) => (fault(b) ? 1 : 0) - (fault(a) ? 1 : 0));
      const cell = (x) => {
        const f = fault(x), a = x.attributes, since = num(a.since);
        return h("div", { class: "ln" + (f ? " fault" : ""), onclick: () => fireMoreInfo(this, Object.keys(S).find((id) => S[id] === x)) }, [
          h("div", { class: "ic" }, [h("ha-icon", { icon: f ? "mdi:fence-electric" : "mdi:fence-electric" })]),
          h("div", {}, [h("div", { class: "nm" }, esc(a.device || "Fence")),
            a.area ? h("div", { class: "ar" }, esc(a.area)) : null]),
          h("div", { class: "st" }, [h("span", { class: "pill" }, f ? "Fault" : "Energized"),
            f && since ? h("div", { class: "sub" }, "for " + ago(since * 1000).replace(" ago", "")) : null]),
        ]);
      };
      this._card(h("div", { class: "fn" }, fences.map(cell)));
    }
  }

  // ================================================================ smart washroom band
  // Need cleaning / low supplies / odour / alerts / occupied — from the gateway 'washroom' sensor.
  class WashroomBand extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _tiles() {
      const r = byRole(this._hass.states, "washroom")[0]; if (!r) return [];
      const a = r.attributes, base = "/milesight-washroom/washrooms";
      return [
        { icon: "mdi:broom", label: "Need cleaning", value: String(a.need_cleaning || 0),
          tone: a.need_cleaning ? "warn" : "good", sub: a.need_cleaning ? "past visit threshold" : "all serviced", nav: base },
        { icon: "mdi:paper-roll-outline", label: "Low supplies", value: String(a.low_supplies || 0),
          tone: a.low_supplies ? "bad" : "good", sub: a.low_supplies ? "refill soon" : "all stocked", nav: base },
        { icon: "mdi:air-filter", label: "Odour / air", value: String(a.odour_issues || 0),
          tone: a.odour_issues ? "warn" : "good", sub: a.odour_issues ? "ventilate / check" : "all fresh", nav: base },
        { icon: "mdi:alert", label: "Alerts", value: String(a.alerts || 0),
          tone: a.alerts ? "bad" : "good", sub: a.alerts ? "vaping / leak / smoke" : "none", nav: base },
        { icon: "mdi:account", label: "Occupied now", value: `${a.occupied_now || 0}/${a.count || 0}`,
          tone: "info", sub: "in use", nav: base },
      ];
    }
    _render() {
      if (!this._hass) return;
      const tiles = this._tiles();
      this._css = `
        .band{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        @media (max-width:760px){.band{grid-template-columns:repeat(2,1fr)}}
        .stat{position:relative;overflow:hidden;border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px;cursor:pointer}
        .stat:hover{border-color:var(--ms-accent)}
        .stat::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--ms-good)}
        .stat.bad::before{background:var(--ms-bad)} .stat.warn::before{background:var(--ms-warn)} .stat.info::before{background:var(--ms-accent)}
        .stat .k{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--ms-ink2)}
        .stat .k ha-icon{--mdc-icon-size:17px}
        .stat .v{font-size:25px;font-weight:720;margin-top:9px;line-height:1;color:var(--ms-ink)}
        .stat.bad .v{color:var(--ms-bad)} .stat.warn .v{color:var(--ms-warn)} .stat.good .v{color:var(--ms-good)} .stat.info .v{color:var(--ms-accent)}
        .stat .s{font-size:12px;color:var(--ms-ink2);margin-top:4px}
      `;
      if (!tiles.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:human-male-female",
          title: "No washrooms yet", hint: "Add washroom sensors (GS301 odour, WS201 supplies, VS330 occupancy, GS601 vape) and set their area." })]));
      }
      const tileEl = (t) => h("div", { class: "stat " + t.tone, onclick: () => navigate(t.nav) }, [
        h("div", { class: "k" }, [h("ha-icon", { icon: t.icon }), t.label]),
        h("div", { class: "v" }, t.value), h("div", { class: "s" }, t.sub)]);
      this._card(h("div", { class: "band" }, tiles.map(tileEl)));
    }
  }

  // ================================================================ smart washroom rooms
  // One card per restroom: cleanliness (odour), occupancy, CO2, noise, consumable bars, cleaning progress, events.
  class WashroomCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _render() {
      if (!this._hass) return;
      const r = byRole(this._hass.states, "washroom")[0];
      const rooms = (r && r.attributes.rooms) || [];
      this._css = `
        .rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
        .room{border:1px solid var(--ms-line);border-radius:15px;padding:15px 16px}
        .room.att{border-color:color-mix(in srgb,var(--ms-bad) 42%,var(--ms-line))}
        .top{display:flex;align-items:center;gap:9px;margin-bottom:12px}
        .top ha-icon{--mdc-icon-size:20px;color:var(--ms-accent)}
        .nm{font-size:16px;font-weight:700;color:var(--ms-ink)}
        .chips{margin-left:auto;display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
        .chip{font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .chip.warn{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .chip.bad{background:color-mix(in srgb,var(--ms-bad) 20%,transparent);color:var(--ms-bad)}
        .mx{display:grid;grid-template-columns:1fr 1fr;gap:9px 14px;margin-bottom:13px}
        .ml{font-size:11px;color:var(--ms-ink2)} .mv{font-size:16px;font-weight:650;color:var(--ms-ink);margin-top:1px}
        .mv.good{color:var(--ms-good)} .mv.warn{color:var(--ms-warn)} .mv.bad{color:var(--ms-bad)}
        .sl{display:flex;justify-content:space-between;font-size:12px;margin:6px 0 3px;color:var(--ms-ink2)}
        .bar{height:7px;border-radius:4px;background:var(--ms-line);overflow:hidden}
        .bar>i{display:block;height:100%;border-radius:4px}
        .clean{display:flex;align-items:center;gap:9px;font-size:12px;color:var(--ms-ink2);margin-top:12px}
        .clean ha-icon{--mdc-icon-size:15px} .clean .pb{flex:1;height:6px;border-radius:4px;background:var(--ms-line);overflow:hidden}
        .clean .pb>i{display:block;height:100%;background:var(--ms-accent)}
        .flags{display:flex;gap:7px;flex-wrap:wrap;margin-top:11px}
        .flag{font-size:11px;font-weight:600;padding:3px 9px;border-radius:8px}
        .flag.bad{background:color-mix(in srgb,var(--ms-bad) 14%,transparent);color:var(--ms-bad)}
        .flag.warn{background:color-mix(in srgb,var(--ms-warn) 14%,transparent);color:var(--ms-warn)}
      `;
      if (!rooms.length) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:human-male-female",
          title: "No washrooms yet", hint: "Give the washroom sensors a Home Assistant area — each area becomes a room here." })]));
      }
      const odourCls = (o) => o === "Strong" ? "bad" : o === "Noticeable" ? "warn" : o ? "good" : "";
      const co2Cls = (v) => v == null ? "" : v < 800 ? "good" : v < 1200 ? "warn" : "bad";
      const dbCls = (v) => v == null ? "" : v < 55 ? "good" : v < 70 ? "warn" : "bad";
      const supCls = (v) => v <= 5 ? "var(--ms-bad)" : v <= 20 ? "var(--ms-warn)" : "var(--ms-good)";
      const metric = (label, val, cls) => h("div", {}, [h("div", { class: "ml" }, label), h("div", { class: "mv " + (cls || "") }, val)]);
      const chips = (rm) => {
        const out = [];
        if (rm.vape) out.push(["bad", "Vaping"]); if (rm.smoke) out.push(["bad", "Smoke"]); if (rm.leak) out.push(["bad", "Leak"]);
        if (rm.supply_min != null && rm.supply_min <= 5) out.push(["bad", "Supply out"]);
        if (rm.clean_due) out.push(["bad", "Needs clean"]);
        else if (rm.clean_visits && rm.visits_since_clean != null && rm.visits_since_clean >= rm.clean_visits * 0.7) out.push(["warn", "Clean soon"]);
        if (rm.odour_bad) out.push(["warn", "Odour"]);
        if (!out.length) out.push(["good", "All good"]);
        return out.slice(0, 3).map(([c, t]) => h("span", { class: "chip " + (c === "good" ? "" : c) }, t));
      };
      const roomEl = (rm) => {
        const occ = rm.occupied ? (rm.people ? `${rm.people} in use` : "In use") : "Free";
        const pct = rm.clean_visits && rm.visits_since_clean != null ? Math.min(100, Math.round(100 * rm.visits_since_clean / rm.clean_visits)) : null;
        return h("div", { class: "room" + (rm.attention ? " att" : "") }, [
          h("div", { class: "top" }, [h("ha-icon", { icon: "mdi:human-male-female-child" }),
            h("div", { class: "nm" }, esc(rm.area)), h("div", { class: "chips" }, chips(rm))]),
          h("div", { class: "mx" }, [
            metric("Cleanliness", rm.odour || "—", odourCls(rm.odour)),
            metric("Occupancy", occ, rm.occupied ? "" : "good"),
            metric("CO₂", rm.co2 != null ? `${rm.co2} ppm` : "—", co2Cls(rm.co2)),
            metric("Noise", rm.sound_db != null ? `${rm.sound_db} dB` : "—", dbCls(rm.sound_db)),
          ]),
          (rm.supplies && rm.supplies.length) ? h("div", {}, rm.supplies.map((s) => h("div", {}, [
            h("div", { class: "sl" }, [h("span", {}, esc(s.name)), h("span", {}, `${s.remaining}%`)]),
            h("div", { class: "bar" }, [h("i", { style: { width: Math.max(2, s.remaining) + "%", background: supCls(s.remaining) } })]),
          ]))) : null,
          pct != null ? h("div", { class: "clean" }, [h("ha-icon", { icon: "mdi:broom" }),
            h("span", {}, `${rm.visits_since_clean} / ${rm.clean_visits} visits`),
            h("div", { class: "pb" }, [h("i", { style: { width: pct + "%", background: rm.clean_due ? "var(--ms-bad)" : "var(--ms-accent)" } })])]) : null,
          (rm.issues && rm.issues.length) ? h("div", { class: "flags" }, rm.issues.map((i) => h("span", { class: "flag " + i.level }, i.text))) : null,
        ]);
      };
      this._card(h("div", { class: "rooms" }, rooms.map(roomEl)));
    }
  }

  // ================================================================ cold-chain compliance (HACCP / food safety)
  // Time in range, one-tap PDF reports, corrective actions and the recent reports — surfacing the report engine.
  class ComplianceCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _gen(period) { this._hass.callService("milesight_lorawan", "compliance_report", { period: period }); }
    _render() {
      if (!this._hass) return;
      const S = this._hass.states, units = byRole(S, "cold_chain");
      const comp = byRole(S, "compliance_reports")[0];
      const reports = (comp && comp.attributes.reports) || [];
      const acts = byRole(S, "corrective_action");
      const actBy = {}; for (const a of acts) actBy[a.attributes.device] = a;
      const tir = units.map((x) => num(x.attributes.in_range_7d)).filter((v) => v != null);
      const avgTir = tir.length ? tir.reduce((s, v) => s + v, 0) / tir.length : null;
      this._css = `
        .ct{display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin-bottom:15px}
        .ct .big{font-size:34px;font-weight:720}
        .ct .big.good{color:var(--ms-good)} .ct .big.warn{color:var(--ms-warn)} .ct .big.bad{color:var(--ms-bad)}
        .ct .bl{font-size:12.5px;color:var(--ms-ink2);margin-top:2px}
        .ct .meta{margin-left:auto;text-align:right;font-size:12.5px;color:var(--ms-ink2);line-height:1.5}
        .ct .meta b{color:var(--ms-ink)}
        .btns{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px}
        .cbtn{display:inline-flex;align-items:center;gap:7px;font:inherit;font-size:13px;font-weight:600;color:var(--ms-ink);cursor:pointer;
          background:color-mix(in srgb,var(--ms-accent) 14%,transparent);border:1px solid color-mix(in srgb,var(--ms-accent) 40%,var(--ms-line));border-radius:10px;padding:9px 15px}
        .cbtn:hover{border-color:var(--ms-accent)} .cbtn ha-icon{--mdc-icon-size:17px}
        .csub{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--ms-ink2);margin:14px 0 8px}
        .crow{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px;padding:7px 0;border-bottom:1px solid var(--ms-line)}
        .crow:last-child{border-bottom:none} .crow .nm{color:var(--ms-ink)} .crow .st{color:var(--ms-ink2);white-space:nowrap}
        .crow .st.bad{color:var(--ms-bad)} .crow .st.good{color:var(--ms-good)} .crow.click{cursor:pointer}
        .crow.click:hover .nm{color:var(--ms-accent)}
        .rrow{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12.5px;padding:7px 0;border-bottom:1px solid var(--ms-line)}
        .rrow:last-child{border-bottom:none}
        .rdot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:7px;background:var(--ms-good)}
        .rdot.warn{background:var(--ms-warn)} .rdot.bad{background:var(--ms-bad)}
        .rpdf{color:var(--ms-accent);text-decoration:none;font-weight:600}
      `;
      const tone = avgTir == null ? "" : avgTir >= 99 ? "good" : avgTir >= 95 ? "warn" : "bad";
      const last = comp && comp.state && comp.state !== "unknown" && comp.state !== "unavailable" ? fmtTime(comp.state) : null;
      const email = comp && comp.attributes.email;
      // corrective actions: units with excursions today, plus their last logged action
      const excUnits = units.filter((x) => (num(x.attributes.excursions_today) || 0) > 0);
      const caRows = excUnits.length ? excUnits.map((x) => {
        const dev = x.attributes.device, a = actBy[dev], txt = a && a.state && !["", "unknown", "unavailable"].includes(a.state) ? a.state : null;
        const ent = a && Object.keys(this._hass.states).find((id) => this._hass.states[id] === a);
        return h("div", { class: "crow" + (ent ? " click" : ""), onclick: ent ? () => fireMoreInfo(this, ent) : null }, [
          h("span", { class: "nm" }, `${esc(dev)} · ${x.attributes.excursions_today}× today`),
          h("span", { class: "st " + (txt ? "good" : "bad") }, txt ? "✓ " + esc(txt) : "⚠ log an action"),
        ]);
      }) : [h("div", { class: "crow" }, [h("span", { class: "nm" }, "No excursions today"), h("span", { class: "st good" }, "✓ all clear")])];
      const rRows = reports.slice(0, 5).map((r) => {
        const cls = r.status === "compliant" ? "" : r.status === "attention" ? "bad" : "warn";
        return h("div", { class: "rrow" }, [
          h("span", {}, [h("span", { class: "rdot " + cls }), `${esc(r.unit)} · ${esc(r.period)}`]),
          h("span", { class: "st" }, `${r.excursions || 0} exc · ${r.coverage != null ? r.coverage + "% cov" : "—"}`),
          r.url ? h("a", { class: "rpdf", href: r.url, target: "_blank" }, "PDF") : h("span", { style: { color: "var(--ms-ink2)" } }, "—"),
        ]);
      });
      this._card(h("div", { class: "wrap" }, [
        h("div", { class: "ct" }, [
          h("div", {}, [h("div", { class: "big " + tone }, avgTir == null ? "—" : `${avgTir.toFixed(1)}%`),
            h("div", { class: "bl" }, "time in range · last 7 days")]),
          h("div", { class: "meta" }, [last ? h("div", {}, ["Last report: ", h("b", {}, last)]) : h("div", {}, "No reports yet"),
            h("div", {}, (comp && comp.attributes.schedule ? "Auto: " + esc(comp.attributes.schedule) : "Auto reports off")
              + (email && email.length ? ` · e-mailed to ${email.length}` : ""))]),
        ]),
        h("div", { class: "btns" }, [
          h("button", { class: "cbtn", onclick: () => this._gen("week") }, [h("ha-icon", { icon: "mdi:file-certificate-outline" }), "Generate: last week (PDF)"]),
          h("button", { class: "cbtn", onclick: () => this._gen("month") }, [h("ha-icon", { icon: "mdi:file-certificate" }), "Generate: last month (PDF)"]),
        ]),
        h("p", { class: "csub" }, "Corrective actions"),
        h("div", {}, caRows),
        rRows.length ? h("div", {}, [h("p", { class: "csub" }, "Recent reports"), h("div", {}, rRows)]) : null,
      ]));
    }
  }

  // ================================================================ Reports hub
  // Self-discovers the "reports" role sensor: a catalogue of report types to generate, and the library of
  // reports already produced (with download links). Generating calls the generate_report service.
  class ReportsCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { const r = this._src(); return r ? [r.entity_id] : null; }
    _src() { const S = this._hass.states; for (const id in S) if (S[id].attributes.milesight_role === "reports") { if (!S[id].entity_id) S[id].entity_id = id; return S[id]; } return null; }
    async _gen() {
      const t = this._typeOf(this._sel); if (!t || t.status === "soon") return;
      this._busy = true; this._msg = null; this._render();
      try {
        const r = await this._hass.callService("milesight_lorawan", "generate_report",
          { report: this._sel, period: this._period || "week", format: this._fmt || "pdf" }, undefined, false, true);
        const resp = r && r.response;
        this._msg = { ok: true, text: (resp && resp.message) || "Report generated." };
      } catch (e) { this._msg = { ok: false, text: (e && e.message) || "Could not generate the report." }; }
      this._busy = false; this._render();
    }
    _typeOf(id) { const a = (this._src() || {}).attributes || {}; return (a.types || []).find((t) => t.id === id) || null; }
    _render() {
      if (!this._hass) return;
      const src = this._src(), a = src ? src.attributes : {};
      const types = a.types || [], reports = a.reports || [];
      if (!this._sel && types.length) this._sel = (types.find((t) => t.status !== "soon") || types[0]).id;
      const sel = this._typeOf(this._sel);
      if (sel && !(sel.formats || []).includes(this._fmt)) this._fmt = (sel.formats || ["pdf"])[0];
      this._css = `
        .rhsub{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--ms-ink2);margin:4px 0 10px}
        .rtypes{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
        .rtype{text-align:left;font:inherit;cursor:pointer;border:1px solid var(--ms-line);border-radius:12px;padding:12px 13px;background:none;color:var(--ms-ink);position:relative}
        .rtype:hover{border-color:var(--ms-accent)} .rtype.sel{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 8%,transparent)}
        .rtype.soon{cursor:default;opacity:.7} .rtype.soon:hover{border-color:var(--ms-line)}
        .rtype .th{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:650}
        .rtype .th ha-icon{--mdc-icon-size:18px;color:var(--ms-accent)}
        .rtype .td{font-size:11.5px;color:var(--ms-ink2);margin-top:5px;line-height:1.35}
        .rtype .soonbadge{position:absolute;top:10px;right:11px;font-size:9.5px;font-weight:700;letter-spacing:.04em;color:var(--ms-ink2);background:color-mix(in srgb,var(--ms-ink) 8%,transparent);border-radius:999px;padding:2px 7px}
        .rgen{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:14px 0 2px;padding:12px 13px;border:1px solid var(--ms-line);border-radius:12px}
        .rgen .lbl{font-size:12px;color:var(--ms-ink2)}
        .rseg{display:inline-flex;border:1px solid var(--ms-line);border-radius:9px;overflow:hidden}
        .rseg button{font:inherit;font-size:12.5px;border:none;background:none;color:var(--ms-ink2);padding:6px 11px;cursor:pointer}
        .rseg button.on{background:color-mix(in srgb,var(--ms-accent) 16%,transparent);color:var(--ms-accent);font-weight:650}
        .rgo{margin-left:auto;display:inline-flex;align-items:center;gap:7px;font:inherit;font-size:13px;font-weight:650;color:#fff;cursor:pointer;background:var(--ms-accent);border:none;border-radius:10px;padding:9px 16px}
        .rgo[disabled]{opacity:.5;cursor:default} .rgo ha-icon{--mdc-icon-size:17px}
        .rmsg{font-size:12.5px;margin-top:10px;padding:9px 12px;border-radius:9px}
        .rmsg.ok{background:color-mix(in srgb,var(--ms-good) 13%,transparent);color:var(--ms-good)}
        .rmsg.err{background:color-mix(in srgb,var(--ms-bad) 13%,transparent);color:var(--ms-bad)}
        .rlib{margin-top:6px}
        .lrow{display:flex;align-items:center;gap:11px;font-size:12.5px;padding:9px 0;border-bottom:1px solid var(--ms-line)} .lrow:last-child{border-bottom:none}
        .lrow .ldot{width:8px;height:8px;border-radius:50%;flex:0 0 auto;background:var(--ms-good)}
        .lrow .ldot.warn{background:var(--ms-warn)} .lrow .ldot.bad{background:var(--ms-bad)}
        .lrow .lic{--mdc-icon-size:17px;color:var(--ms-ink2);flex:0 0 auto}
        .lrow .lnm{flex:1;min-width:0} .lrow .lnm b{color:var(--ms-ink);font-weight:600} .lrow .lnm .m{color:var(--ms-ink2);font-size:11px;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .lrow .lwhen{color:var(--ms-ink2);white-space:nowrap;font-size:11.5px}
        .lrow .ldl{color:var(--ms-accent);text-decoration:none;font-weight:600;text-transform:uppercase;font-size:11px;flex:0 0 auto}
        .rempty{color:var(--ms-ink2);font-size:12.5px;padding:14px 0}
      `;
      const typeCards = types.map((t) => h("button", {
        class: "rtype" + (t.id === this._sel ? " sel" : "") + (t.status === "soon" ? " soon" : ""),
        onclick: t.status === "soon" ? null : () => { this._sel = t.id; this._msg = null; this._render(); } }, [
        t.status === "soon" ? h("span", { class: "soonbadge" }, "SOON") : null,
        h("div", { class: "th" }, [h("ha-icon", { icon: t.icon }), esc(t.title)]),
        h("div", { class: "td" }, esc(t.desc)),
      ].filter(Boolean)));
      const seg = (val, opts, set) => h("div", { class: "rseg" }, opts.map((o) =>
        h("button", { class: val === o.v ? "on" : "", onclick: () => { set(o.v); this._render(); } }, o.t)));
      const genPanel = sel && sel.status !== "soon" ? h("div", { class: "rgen" }, [
        h("span", { class: "lbl" }, "Period"),
        seg(this._period || "week", [{ v: "week", t: "Last week" }, { v: "month", t: "Last month" }], (v) => this._period = v),
        (sel.formats || []).length > 1 ? h("span", { class: "lbl" }, "Format") : null,
        (sel.formats || []).length > 1 ? seg(this._fmt || "pdf", (sel.formats || []).map((f) => ({ v: f, t: f.toUpperCase() })), (v) => this._fmt = v) : null,
        h("button", { class: "rgo", disabled: this._busy ? true : null, onclick: () => this._gen() },
          [h("ha-icon", { icon: this._busy ? "mdi:timer-sand" : "mdi:file-download-outline" }), this._busy ? "Generating…" : "Generate"]),
      ].filter(Boolean)) : null;
      const libRows = reports.length ? reports.slice(0, 20).map((r) => {
        const cls = r.status === "ok" ? "" : r.status === "error" ? "bad" : "warn";
        return h("div", { class: "lrow" }, [
          h("span", { class: "ldot " + cls }),
          h("ha-icon", { class: "lic", icon: r.icon || "mdi:file-document-outline" }),
          h("div", { class: "lnm" }, [h("b", {}, esc(r.title)),
            h("div", { class: "m" }, esc(r.period || "") + (r.summary ? " · " + r.summary : ""))]),
          h("span", { class: "lwhen" }, r.created ? ago(Date.parse(r.created)) : ""),
          r.url ? h("a", { class: "ldl", href: r.url, target: "_blank", rel: "noopener" }, (r.format || "pdf")) : null,
        ].filter(Boolean));
      }) : [h("div", { class: "rempty" }, "No reports yet — generate one above.")];
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "rhsub" }, "Generate a report"),
        h("div", { class: "rtypes" }, typeCards),
        genPanel,
        this._msg ? h("div", { class: "rmsg " + (this._msg.ok ? "ok" : "err") }, esc(this._msg.text)) : null,
        h("p", { class: "rhsub", style: { marginTop: "18px" } }, "Report library"),
        h("div", { class: "rlib" }, libRows),
      ].filter(Boolean)));
    }
  }

  // ---------------------------------------------------------------- visual config editors (ha-form)
  const ENTITY_SEL = { entity: { domain: ["sensor", "binary_sensor"] } };
  class CardEditor extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); }
    setConfig(cfg) { this._cfg = cfg || {}; this._render(); }
    set hass(hass) { this._hass = hass; this._render(); }
    _render() {
      if (!this._hass) return;
      const form = this._form || document.createElement("ha-form");
      form.hass = this._hass;
      form.data = this._cfg;
      form.schema = this._schema;
      form.computeLabel = (s) => ({
        entity: "Entity", name: "Name (optional)", battery: "Battery entity (optional)",
        signal: "Signal entity (optional)", hours: "History window (hours)", sparkline: "Show sparkline",
        color: "Line colour (optional)", shape: "Vessel shape", purpose: "Purpose (optional)",
        liquid: "Contents (optional)", low: "Low-level alarm (%)", shape: "Gauge style",
      }[s.name] || s.name);
      if (!this._form) {
        this._form = form;
        form.addEventListener("value-changed", (e) => {
          this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: e.detail.value }, bubbles: true, composed: true }));
        });
        this.shadowRoot.replaceChildren(form);
      }
    }
  }
  const sel = { entity: { name: "entity", selector: ENTITY_SEL },
                name: { name: "name", selector: { text: {} } },
                hours: { name: "hours", selector: { number: { min: 1, max: 336, mode: "box", unit_of_measurement: "h" } } } };
  const EDITORS = {
    "milesight-guest-call-card": [{ name: "area", selector: { text: {} } }, { name: "title", selector: { text: {} } }],
    "milesight-gateway-card": [sel.entity, sel.name],
    "milesight-device-card": [sel.entity, sel.name,
      { name: "battery", selector: ENTITY_SEL }, { name: "signal", selector: ENTITY_SEL },
      sel.hours, { name: "sparkline", selector: { boolean: {} } }],
    "milesight-trend-card": [sel.entity, sel.name, sel.hours, { name: "color", selector: { text: {} } }],
    "milesight-trendline-card": [sel.entity, sel.name, { name: "sub", selector: { text: {} } },
      { name: "window", selector: { select: { mode: "dropdown", options: [
        { value: "today", label: "Today (midnight → now)" }, { value: "24h", label: "Last 24 hours" },
        { value: "7d", label: "Last 7 days" }] } } },
      { name: "max", selector: { number: { mode: "box" } } },
      { name: "min", selector: { number: { mode: "box" } } },
      { name: "unit", selector: { text: {} } }, { name: "color", selector: { text: {} } }],
    "milesight-multitrend-card": [
      { name: "entities", selector: { entity: { multiple: true } } }, { name: "title", selector: { text: {} } },
      { name: "window", selector: { select: { mode: "dropdown", options: [
        { value: "today", label: "Today" }, { value: "24h", label: "24 hours" }, { value: "7d", label: "7 days" }] } } }],
    "milesight-readings-table-card": [
      { name: "entities", selector: { entity: { multiple: true } } }, { name: "title", selector: { text: {} } },
      { name: "rows", selector: { number: { min: 4, max: 48, mode: "box" } } },
      { name: "window", selector: { select: { mode: "dropdown", options: [
        { value: "today", label: "Today" }, { value: "24h", label: "24 hours" }, { value: "7d", label: "7 days" }] } } }],
    "milesight-trendline-grid-card": [
      { name: "trend", selector: { select: { mode: "dropdown", options: [
        { value: "tank", label: "Tanks (level %)" }, { value: "silo", label: "Silos (level %)" },
        { value: "cold_chain", label: "Fridges & freezers (°C)" },
        { value: "temperature", label: "Temperatures (°C)" }, { value: "air", label: "CO₂ (ppm)" }] } } },
      { name: "area", selector: { text: {} } }, { name: "title", selector: { text: {} } },
      { name: "columns", selector: { number: { min: 1, max: 4, mode: "box" } } },
      { name: "window", selector: { select: { mode: "dropdown", options: [
        { value: "today", label: "Today" }, { value: "24h", label: "24 hours" }, { value: "7d", label: "7 days" }] } } }],
    "milesight-level-card": [sel.entity, sel.name,
      { name: "shape", selector: { select: { mode: "dropdown", options: [
        { value: "tank", label: "Tank (cylinder)" }, { value: "silo", label: "Silo" },
        { value: "dam", label: "Dam / water body" }, { value: "bin", label: "Waste bin" }] } } },
      { name: "liquid", selector: { select: { mode: "dropdown", options: [
        { value: "water", label: "Water" }, { value: "fuel", label: "Fuel" },
        { value: "grain", label: "Grain / feed" }, { value: "waste", label: "Waste" }] } } },
      { name: "low", selector: { number: { min: 0, max: 100, mode: "box", unit_of_measurement: "%" } } },
      { name: "area", selector: { text: {} } }],
    "milesight-table-card": [
      { name: "preset", selector: { select: { mode: "dropdown", options: [
        { value: "devices", label: "Devices" }, { value: "offline", label: "Offline" },
        { value: "weak", label: "Weak / lossy" }, { value: "firmware", label: "Firmware" },
        { value: "cold_chain", label: "Fridges & freezers" }, { value: "compressors", label: "Compressors" },
        { value: "loads", label: "Loads" }, { value: "pumps", label: "Pumps" },
        { value: "pivots", label: "Centre pivots" }, { value: "batteries", label: "Batteries" },
        { value: "batteries_due", label: "Batteries due" },
        { value: "service", label: "Service history" }, { value: "gateways", label: "Gateways" },
        { value: "tanks", label: "Tanks (water/fuel)" }, { value: "silos", label: "Silos (grain/feed)" },
        { value: "comfort", label: "Comfort per area" },
        { value: "utilisation", label: "Utilisation" }] } } },
      { name: "entity", selector: ENTITY_SEL }, { name: "title", selector: { text: {} } },
      { name: "area", selector: { text: {} } },
      { name: "only_issues", selector: { boolean: {} } }, { name: "search", selector: { boolean: {} } }],
    "milesight-gauge-card": [sel.entity, sel.name,
      { name: "shape", selector: { select: { mode: "dropdown", options: [
        { value: "arc", label: "Arc" }, { value: "semicircle", label: "Half" },
        { value: "ring", label: "Ring" }, { value: "bar", label: "Bar" }] } } },
      { name: "min", selector: { number: { mode: "box" } } }, { name: "max", selector: { number: { mode: "box" } } },
      { name: "unit", selector: { text: {} } }, { name: "switchable", selector: { boolean: {} } }],
    "milesight-device-panel": [{ name: "device", selector: { device: {} } }, sel.entity, sel.name, sel.hours],
    "milesight-page-header": [{ name: "title", selector: { text: {} } }, { name: "subtitle", selector: { text: {} } },
      { name: "icon", selector: { icon: {} } }, { name: "site", selector: { text: {} } },
      { name: "stats", selector: { boolean: {} } }, { name: "nav", selector: { boolean: {} } }],
    "milesight-onboarding": [{ name: "title", selector: { text: {} } }],
    "milesight-alerts-card": [{ name: "title", selector: { text: {} } }],
    "milesight-coldlog-card": [{ name: "title", selector: { text: {} } },
      { name: "days", selector: { number: { min: 3, max: 31, mode: "box" } } }],
    "milesight-alert-summary-card": [{ name: "title", selector: { text: {} } }],
    "milesight-alerts-band": [],
    "milesight-escalation-card": [],
    "milesight-status-band": [{ name: "lead", selector: { boolean: {} } }],
    "milesight-fleet-band": [],
    "milesight-coldchain-band": [],
    "milesight-building-band": [],
    "milesight-air-card": [],
    "milesight-retail-band": [],
    "milesight-footfall-card": [],
    "milesight-zones-card": [],
    "milesight-tank-band": [],
    "milesight-tank-supply-card": [],
    "milesight-trough-card": [{ name: "area", selector: { text: {} } }],
    "milesight-flood-card": [{ name: "area", selector: { text: {} } }],
    "milesight-fence-card": [{ name: "area", selector: { text: {} } }],
    "milesight-washroom-band": [],
    "milesight-washroom-card": [],
    "milesight-compliance-card": [{ name: "title", selector: { text: {} } }],
    "milesight-mains-card": [{ name: "title", selector: { text: {} } }],
    "milesight-load-summary-card": [{ name: "title", selector: { text: {} } }],
    "milesight-running-costs-card": [{ name: "title", selector: { text: {} } }],
    "milesight-cost-strip-card": [{ name: "resources", selector: { select: { multiple: true, options: [
      { value: "electricity", label: "Electricity" }, { value: "water", label: "Water" },
      { value: "diesel", label: "Diesel" }, { value: "feed", label: "Feed" }] } } }],
    "milesight-recipes-card": [],
    "milesight-attention-card": [],
    "milesight-systems-card": [],
    "milesight-gateways-card": [],
    "milesight-recipe-strip-card": [{ name: "category", selector: { select: { multiple: true, options: [
      { value: "water", label: "Water" }, { value: "pumps", label: "Pumps" }, { value: "cold_chain", label: "Cold chain" },
      { value: "energy", label: "Energy" }, { value: "devices", label: "Devices" }, { value: "farm", label: "Farm" },
      { value: "security", label: "Security" }] } } }],
    "milesight-domain-card": [{ name: "domain", selector: { select: { mode: "dropdown", options: [
      { value: "tanks", label: "Water" }, { value: "cold_chain", label: "Cold chain" },
      { value: "energy", label: "Energy" }, { value: "climate", label: "Climate" },
      { value: "farm", label: "Farm" }, { value: "coop", label: "Chicken coop" }] } } }],
  };

  // ---------------------------------------------------------------- site branding (sidebar header)
  // Home Assistant has no built-in setting for the top-left sidebar title; since this module already loads
  // frontend-wide, we set it ourselves to the site name. Driven by the Site sensor's `sidebar_title` attribute
  // (empty string = feature off → leave the default "Home Assistant"). Re-applied on an interval because the
  // sidebar re-renders on navigation / theme changes.
  function _msSiteTitle(hass) {
    if (!hass || !hass.states) return undefined;
    const S = hass.states;
    for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "site" && "sidebar_title" in a) return a.sidebar_title; }
    for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role && (a.company || a.site)) return a.company || a.site; }
    return (hass.config && hass.config.location_name) || undefined;
  }
  function _msSidebarTitleEl() {
    try {
      const ha = document.querySelector("home-assistant"); if (!ha || !ha.shadowRoot) return null;
      const main = ha.shadowRoot.querySelector("home-assistant-main"); if (!main || !main.shadowRoot) return null;
      const drawer = main.shadowRoot.querySelector("ha-drawer");
      const sb = main.shadowRoot.querySelector("ha-sidebar") || (drawer && drawer.querySelector("ha-sidebar"));
      if (!sb || !sb.shadowRoot) return null;
      return sb.shadowRoot.querySelector(".menu .title") || sb.shadowRoot.querySelector(".title");
    } catch (e) { return null; }
  }
  function _msBrandSidebar() {
    try {
      const ha = document.querySelector("home-assistant"); if (!ha) return;
      const name = _msSiteTitle(ha.hass);
      if (name == null || name === "") return;            // off / not configured → keep the default title
      const el = _msSidebarTitleEl();
      if (el && el.textContent !== name) { el.textContent = name; el.setAttribute("title", name); }
    } catch (e) { /* frontend structure changed across a HA version */ }
  }
  try { setInterval(_msBrandSidebar, 1500); window.addEventListener("location-changed", _msBrandSidebar); _msBrandSidebar(); } catch (e) { /* no window */ }

  // ---------------------------------------------------------------- fun touches (seasonal + a hidden surprise)
  // Little delights: a seasonal emoji on the page header, and a Konami-code "party mode" (confetti + a secret
  // stats card). Self-contained, harmless, and opt-out via the Site sensor's `ms_party` attribute.
  function _msHass() { try { const ha = document.querySelector("home-assistant"); return ha && ha.hass; } catch (e) { return null; } }
  function _msSeason() {                                    // date-aware badge / greeting / ambient flake
    const d = new Date(), m = d.getMonth(), day = d.getDate();
    if (m === 9 && day >= 24) return { badge: "🎃", greet: "🎃 Happy Halloween from the fleet!", flake: null };
    if (m === 11 && day >= 20) return { badge: "🎄", greet: "❄️ Season's greetings — stay warm out there.", flake: "❄" };
    if (m === 0 && day === 1) return { badge: "🎉", greet: "🎉 Happy New Year! Here's to clean uplinks.", flake: null };
    return { badge: null, greet: "", flake: null };
  }
  function _msFunOn(hass) {                                 // default on; Site sensor can switch it off
    hass = hass || _msHass(); if (!hass || !hass.states) return true;
    for (const id in hass.states) { const a = hass.states[id].attributes; if (a && a.milesight_role === "site" && "ms_party" in a) return !!a.ms_party; }
    return true;
  }
  function _msSeasonTitle(hass, title) {                     // a small seasonal emoji beside a page-header title
    const s = _msSeason();
    if (!s.badge || !_msFunOn(hass)) return esc(title);
    return [esc(title), h("span", { style: { marginLeft: "8px", fontSize: "0.9em" } }, s.badge)];
  }
  function _msVersion() {
    if (window.__msVersion) return window.__msVersion;
    try { const sc = [...document.querySelectorAll('script[src*="milesight-cards.js"]')].pop();
      const m = sc && sc.src.match(/[?&]v=([\d.]+)/); if (m) { window.__msVersion = m[1]; return m[1]; } } catch (e) { /* */ }
    return "";
  }
  function _msRole(hass, role) { const S = hass.states; for (const id in S) if (S[id].attributes.milesight_role === role) return S[id]; return null; }
  function _msSiteName(hass) {
    const s = _msRole(hass, "site"); if (s && (s.attributes.company || s.state)) return s.attributes.company || s.state;
    return (hass.config && hass.config.location_name) || "your site";
  }
  // confetti — a self-contained canvas burst (pumpkins mixed in at Halloween), no dependencies
  const _MS_COLORS = ["#f0883e", "#4aa3ff", "#3fb950", "#d29922", "#a371f7", "#f85149", "#e9eef2"];
  function _msConfetti(n, pumpkin) {
    try {
      let cv = document.getElementById("ms-confetti");
      if (!cv) { cv = document.createElement("canvas"); cv.id = "ms-confetti";
        cv.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:99998"; document.body.appendChild(cv); }
      const ctx = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
      const parts = cv._p = (cv._p || []); const cx = innerWidth / 2, cy = innerHeight * 0.42;
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 9;
        parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 4, g: 0.18 + Math.random() * 0.12,
          s: 5 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
          c: _MS_COLORS[i % _MS_COLORS.length], life: 90 + Math.random() * 50, pk: pumpkin && Math.random() < 0.25 }); }
      if (!cv._raf) { const tick = () => {
        ctx.clearRect(0, 0, cv.width, cv.height); cv._p = cv._p.filter((p) => p.life > 0);
        for (const p of cv._p) { p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life--;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, p.life / 40);
          if (p.pk) { ctx.font = (p.s * 2.4) + "px serif"; ctx.fillText("🎃", -p.s, p.s); }
          else { ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); } ctx.restore(); }
        if (cv._p.length) cv._raf = requestAnimationFrame(tick); else { cv._raf = 0; ctx.clearRect(0, 0, cv.width, cv.height); cv.remove(); } };
        cv._raf = requestAnimationFrame(tick); }
    } catch (e) { /* canvas blocked */ }
  }
  function _msBat() {
    try { const b = document.createElement("div"); b.textContent = "🦇";
      b.style.cssText = "position:fixed;top:14%;left:-60px;font-size:30px;z-index:99997;filter:drop-shadow(0 4px 6px rgba(0,0,0,.5))";
      document.body.appendChild(b); let x = -60;
      const t = setInterval(() => { x += 9; b.style.left = x + "px"; b.style.top = (innerHeight * 0.14 + Math.sin(x / 40) * 40) + "px";
        if (x > innerWidth + 60) { clearInterval(t); b.remove(); } }, 16);
    } catch (e) { /* */ }
  }
  const _MS_LINES = ["Still counting electrons so you don't have to.", "47 sensors walk into a gateway…",
    "Your tanks say hi. 👋", "No packets were harmed in the making of this dashboard.",
    "Somewhere, a cow is being monitored responsibly.", "LoRa, long may she range."];
  function _msParty() {
    const hass = _msHass(); if (!hass || !_msFunOn(hass)) return;
    if (document.getElementById("ms-egg")) return;
    const s = _msSeason();
    const fleet = _msRole(hass, "fleet_total"), gw = _msRole(hass, "net_gateways_online");
    const devs = fleet ? (fleet.attributes.devices || []) : [];
    const gws = gw ? (gw.attributes.gateways || []) : [];
    const gwOn = gws.filter((x) => x.online).length;
    const upl = gws.reduce((t, x) => t + (num(x.packets_today) || 0), 0);
    const ver = _msVersion();
    const line = _MS_LINES[Math.floor(Math.random() * _MS_LINES.length)];
    const scrim = h("div", { id: "ms-egg" });
    scrim.style.cssText = "position:fixed;inset:0;background:rgba(6,9,11,.55);display:flex;align-items:center;justify-content:center;z-index:99999";
    const st = (v, l) => `<div style="border:1px solid var(--ms-line);border-radius:12px;padding:9px 6px"><b style="display:block;font-size:19px;font-weight:720">${v}</b><span style="font-size:10.5px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em">${l}</span></div>`;
    const card = document.createElement("div");
    card.style.cssText = "width:360px;max-width:92vw;background:linear-gradient(180deg,#1b2026,#141a1f);border:1px solid var(--ms-line);border-radius:20px;padding:24px 22px 20px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.6)";
    card.innerHTML =
      `<div style="width:66px;height:66px;border-radius:19px;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;font-size:34px;background:color-mix(in srgb,var(--ms-accent) 18%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--ms-accent) 40%,transparent)">${s.badge || "🛰️"}</div>
       <h2 style="margin:0;font-size:18px;font-weight:720">Milesight LoRaWAN</h2>
       <div style="font:600 12px ui-monospace,monospace;color:var(--ms-accent);margin-top:2px">${ver ? "v" + esc(ver) + " · " : ""}party mode</div>
       <div style="font-size:13.5px;color:var(--ms-ink2);margin:12px 4px;line-height:1.5">${esc(line)}</div>
       <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0 4px">
         ${st(String(devs.length), "devices")}${st(gwOn + "/" + gws.length, "gateways")}${st(upl ? upl.toLocaleString() : "—", "uplinks today")}</div>
       ${s.greet ? `<div style="margin-top:12px;font-size:13px;font-weight:600;color:var(--ms-accent)">${esc(s.greet)}</div>` : ""}
       <div style="margin-top:14px;font-size:11.5px;color:var(--ms-ink2)">Built with ⚡ for <b>${esc(_msSiteName(hass))}</b></div>
       <div style="margin-top:12px;font-size:12px;color:var(--ms-ink2);cursor:pointer">press any key or click to close</div>`;
    scrim.appendChild(card); document.body.appendChild(scrim);
    const close = () => { try { scrim.remove(); } catch (e) { /* */ } document.removeEventListener("keydown", onKey, true); };
    const onKey = () => close();
    scrim.addEventListener("click", close);
    setTimeout(() => document.addEventListener("keydown", onKey, true), 120);
    _msConfetti(160, s.badge === "🎃"); setTimeout(() => _msConfetti(90, s.badge === "🎃"), 250);
    if (s.badge === "🎃") _msBat();
  }
  // Konami listener (↑↑↓↓←→←→ B A), global but harmless
  (function () {
    const CODE = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
    let pos = 0;
    try {
      window.addEventListener("keydown", (e) => {
        if (document.getElementById("ms-egg")) return;
        const k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (k === CODE[pos]) { pos++; if (pos === CODE.length) { pos = 0; _msParty(); } }
        else { pos = (k === CODE[0]) ? 1 : 0; }
      });
    } catch (e) { /* no window */ }
  })();
  // gentle ambient flakes in deep winter (very light; disabled outside the season or when fun is off)
  (function () {
    try {
      const s = _msSeason(); if (!s.flake) return;
      let started = false;
      const start = () => { if (started || !_msFunOn()) return; started = true;
        const cv = document.createElement("canvas"); cv.id = "ms-flakes";
        cv.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:1;opacity:.5"; document.body.appendChild(cv);
        const ctx = cv.getContext("2d"); const F = [];
        const size = () => { cv.width = innerWidth; cv.height = innerHeight; }; size(); addEventListener("resize", size);
        for (let i = 0; i < 16; i++) F.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 6 + Math.random() * 8, sp: 0.3 + Math.random() * 0.6, dr: Math.random() * 6 });
        const tick = () => { ctx.clearRect(0, 0, cv.width, cv.height); ctx.font = "14px serif";
          for (const f of F) { f.y += f.sp; f.x += Math.sin((f.y + f.dr) / 40) * 0.4; if (f.y > innerHeight + 10) { f.y = -10; f.x = Math.random() * innerWidth; }
            ctx.fillText(s.flake, f.x, f.y); } requestAnimationFrame(tick); }; tick(); };
      setTimeout(start, 2500);
    } catch (e) { /* */ }
  })();

  // ================================================================ running costs
  // Reads the single "costs" role sensor on the gateway. A live spend ticker (ticks up at the sensor's
  // R/hour rate between the 60 s updates, then snaps to the true total), today/month/projected tiles and a
  // cost leaderboard. No entity ids: it finds the costs sensor itself.
  function fmtMoney(cur, v, dec) {
    if (v == null || !Number.isFinite(v)) return "—";
    dec = dec == null ? 2 : dec;
    return (cur || "R") + " " + v.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  const RES_ICON = { electricity: "⚡", water: "🚰", diesel: "⛽", feed: "🌾" };
  const RES_NAME = { electricity: "Electricity", water: "Water", diesel: "Diesel", feed: "Feed" };
  function fmtQty(qty, unit) {
    if (qty == null || !Number.isFinite(qty)) return "";
    if (unit === "t" && qty < 1) return Math.round(qty * 1000).toLocaleString() + " kg";   // small feed draw reads in kg
    const dec = qty < 10 ? 2 : qty < 100 ? 1 : 0;
    return qty.toLocaleString(undefined, { maximumFractionDigits: dec }) + (unit ? " " + unit : "");
  }

  class RunningCostsCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() { const S = this._hass.states; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes && S[id].attributes.milesight_role === "costs") return id; return null; }
    _watch() { const id = this._find(); return id ? [id] : null; }
    disconnectedCallback() { if (this._timer) { clearInterval(this._timer); this._timer = 0; } }
    _startTicker() {
      if (this._timer) return;
      this._timer = setInterval(() => {
        if (!this._tickEl || this._rate == null) return;
        const elapsed = (Date.now() - this._tickBase) / 1000;
        const v = this._todayBase + (this._rate / 3600) * elapsed;
        this._tickEl.textContent = fmtMoney(this._cur, v, 2).replace((this._cur || "R") + " ", "");
      }, 1000);
    }
    _render() {
      if (!this._hass) return;
      const id = this._find(), st = id ? this._st(id) : null;
      this._css = `
        .rc-hero{display:flex;align-items:flex-end;gap:22px;padding:2px 0 15px;border-bottom:1px solid var(--ms-line);margin-bottom:15px;flex-wrap:wrap}
        .rc-big{font-size:42px;font-weight:760;letter-spacing:-1px;font-variant-numeric:tabular-nums;line-height:1;color:var(--ms-ink)}
        .rc-big .c{color:var(--ms-ink2);font-size:25px;font-weight:600;margin-right:3px}
        .rc-lab{font-size:12px;color:var(--ms-ink2);margin-top:8px}
        .rc-live{display:inline-flex;align-items:center;gap:6px;color:var(--ms-good);margin-left:4px}
        .rc-live .d{width:7px;height:7px;border-radius:50%;background:var(--ms-good);animation:rcpulse 1.6s infinite}
        @keyframes rcpulse{0%{box-shadow:0 0 0 0 rgba(63,185,80,.6)}70%{box-shadow:0 0 0 7px rgba(63,185,80,0)}100%{box-shadow:0 0 0 0 rgba(63,185,80,0)}}
        .rc-rate{margin-left:auto;text-align:right}
        .rc-rate .v{font-size:23px;font-weight:720;color:var(--ms-accent);font-variant-numeric:tabular-nums}
        .rc-rate .k{font-size:11.5px;color:var(--ms-ink2)}
        .rc-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
        .rc-t{border:1px solid var(--ms-line);border-radius:13px;padding:12px 14px;position:relative;overflow:hidden}
        .rc-t::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--bar,var(--ms-line))}
        .rc-t .k{font-size:11.5px;color:var(--ms-ink2)}
        .rc-t .v{font-size:24px;font-weight:730;margin-top:6px;font-variant-numeric:tabular-nums;color:var(--ms-ink)}
        .rc-t .s{font-size:11.5px;color:var(--ms-ink2);margin-top:5px}
        .rc-up{color:var(--ms-bad)} .rc-dn{color:var(--ms-good)}
        .rc-lh{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin:18px 0 10px}
        .rc-row{display:flex;align-items:center;gap:11px;padding:9px 2px;border-bottom:1px solid var(--ms-line);font-size:13.5px}
        .rc-row:last-child{border-bottom:none}
        .rc-ic{font-size:15px;width:20px;text-align:center}
        .rc-nm{color:var(--ms-ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .rc-bar{height:7px;border-radius:4px;background:#222a30;overflow:hidden;flex:1;max-width:190px;min-width:60px}
        .rc-bar>i{display:block;height:100%;border-radius:4px;background:var(--ms-accent)}
        .rc-m{margin-left:auto;font-weight:680;font-variant-numeric:tabular-nums;color:var(--ms-ink)}
        .rc-q{font-size:11.5px;color:var(--ms-ink2);font-variant-numeric:tabular-nums;width:64px;text-align:right}
        @media(max-width:560px){.rc-tiles{grid-template-columns:1fr}.rc-q{display:none}}
      `;
      if (!st) {
        return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:cash-remove",
          title: "No running costs yet", hint: "Gateway → Configure → Running costs: set a tariff (electricity c/kWh, water, diesel, feed) and the spend appears here." })]));
      }
      const a = st.attributes, cur = a.currency || "R";
      this._cur = cur; this._rate = num(a.rate_per_h); this._todayBase = num(a.today) || 0; this._tickBase = Date.now();
      const board = Array.isArray(a.leaderboard) ? a.leaderboard : [];
      const maxToday = board.reduce((m, r) => Math.max(m, num(r.today) || 0), 0) || 1;

      const tick = h("div", { class: "rc-big" }, [h("span", { class: "c" }, cur),
        h("span", { class: "tv" }, fmtMoney(cur, this._todayBase, 2).replace(cur + " ", ""))]);
      const hero = h("div", { class: "rc-hero" }, [
        h("div", {}, [tick,
          h("div", { class: "rc-lab" }, ["spent today",
            this._rate != null ? h("span", { class: "rc-live" }, [h("span", { class: "d" }), "live · updating"]) : null])]),
        this._rate != null ? h("div", { class: "rc-rate" }, [
          h("div", { class: "v" }, fmtMoney(cur, this._rate, 2) + "/h"), h("div", { class: "k" }, "burning right now")]) : null,
      ]);

      const trend = (now, was, lower_good) => {
        if (now == null || was == null || !was) return null;
        const pct = Math.round((now - was) / was * 100);
        if (!pct) return h("span", {}, "level with ");
        const up = pct > 0, cls = (up === !lower_good) ? "rc-up" : "rc-dn";
        return h("span", { class: cls }, (up ? "▲ " : "▼ ") + Math.abs(pct) + "% ");
      };
      const tiles = h("div", { class: "rc-tiles" }, [
        h("div", { class: "rc-t", style: { "--bar": "var(--ms-accent)" } }, [h("div", { class: "k" }, "Today"),
          h("div", { class: "v" }, fmtMoney(cur, num(a.today), 2)),
          h("div", { class: "s" }, [trend(num(a.today), num(a.yesterday), true), "vs yesterday (" + fmtMoney(cur, num(a.yesterday), 0) + ")"])]),
        h("div", { class: "rc-t", style: { "--bar": "var(--blue)" } }, [h("div", { class: "k" }, "This month"),
          h("div", { class: "v" }, fmtMoney(cur, num(a.month), 0)),
          h("div", { class: "s" }, a.day_of_month ? ("day " + a.day_of_month + " of " + a.days_in_month + " · " + fmtMoney(cur, num(a.month) / a.day_of_month, 0) + "/day") : "")]),
        h("div", { class: "rc-t", style: { "--bar": "#e3b341" } }, [h("div", { class: "k" }, "Projected month-end"),
          h("div", { class: "v" }, fmtMoney(cur, num(a.projected), 0)),
          h("div", { class: "s" }, [trend(num(a.projected), num(a.last_month), true), "vs last month (" + fmtMoney(cur, num(a.last_month), 0) + ")"])]),
      ]);

      const rows = board.length ? board.map((r) => h("div", { class: "rc-row" }, [
        h("span", { class: "rc-ic" }, r.icon || RES_ICON[r.resource] || "•"),
        h("span", { class: "rc-nm" }, esc(r.label)),
        h("span", { class: "rc-bar" }, [h("i", { style: { width: Math.max(2, Math.round((num(r.today) || 0) / maxToday * 100)) + "%" } })]),
        h("span", { class: "rc-q" }, fmtQty(num(r.qty_today), r.unit)),
        h("span", { class: "rc-m" }, fmtMoney(cur, num(r.today), 2)),
      ])) : [h("div", { class: "muted", style: { fontSize: "13px", padding: "6px 2px" } }, "No priced loads yet — set a tariff for the resources you meter.")];

      this._card(h("div", { class: "wrap" }, [hero, tiles,
        h("div", { class: "rc-lh" }, "What's costing the most · today"), h("div", {}, rows)]));
      this._tickEl = this.shadowRoot.querySelector(".tv");
      this._startTicker();
    }
  }

  // ================================================================ cost strip (water / fuel / feed)
  // A small per-resource cost row for a page other than Energy (e.g. the Water page shows water/diesel/feed).
  class CostStripCard extends Base {
    static getStubConfig() { return { resources: ["water", "diesel", "feed"] }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() { const S = this._hass.states; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes && S[id].attributes.milesight_role === "costs") return id; return null; }
    _watch() { const id = this._find(); return id ? [id] : null; }
    _render() {
      if (!this._hass) return;
      const id = this._find(), st = id ? this._st(id) : null;
      this._css = `
        .cs{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
        .cs-t{border:1px solid var(--ms-line);border-radius:13px;padding:12px 14px;position:relative;overflow:hidden}
        .cs-t::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--bar,var(--ms-line))}
        .cs-t .k{font-size:11.5px;color:var(--ms-ink2)}
        .cs-t .v{font-size:23px;font-weight:730;margin-top:6px;font-variant-numeric:tabular-nums;color:var(--ms-ink)}
        .cs-t .s{font-size:11.5px;color:var(--ms-ink2);margin-top:4px}
        @media(max-width:560px){.cs{grid-template-columns:1fr}}
      `;
      const want = (this._cfg.resources && this._cfg.resources.length) ? this._cfg.resources : ["water", "diesel", "feed"];
      if (!st) { return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:cash-remove",
        title: "No costs yet", hint: "Set the matching tariff on the gateway (Configure → Running costs)." })])); }
      const a = st.attributes, cur = a.currency || "R", by = a.by_resource_today || {};
      const priced = (a.priced_resources || []);
      const bars = { water: "var(--blue)", diesel: "var(--ms-warn)", feed: "var(--ms-good)", electricity: "var(--ms-accent)" };
      const tiles = want.filter((r) => priced.includes(r)).map((r) => h("div", { class: "cs-t", style: { "--bar": bars[r] || "var(--ms-line)" } }, [
        h("div", { class: "k" }, (RES_ICON[r] || "") + " " + (RES_NAME[r] || r) + " today"),
        h("div", { class: "v" }, fmtMoney(cur, num(by[r]), 2)),
      ]));
      if (!tiles.length) { return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:cash-remove",
        title: "No costs for these resources", hint: "Set a tariff for " + want.join(" / ") + " on the gateway." })])); }
      this._card(h("div", { class: "wrap" }, [h("div", { class: "cs" }, tiles)]));
    }
  }

  // ================================================================ recipes (plain-language automations)
  // Reads the single "recipes" role sensor; toggles / tunes / adds via the recipe WebSocket. The engine runs
  // on the gateway — this card is just the face of it.
  const DUR_OPTS = [[0, "immediately"], [5, "5 min"], [15, "15 min"], [30, "30 min"], [60, "1 h"], [120, "2 h"], [240, "4 h"], [360, "6 h"]];
  const NOTIFY_OPTS = [["on_call", "on-call"], ["primary", "primary"], ["maintenance", "maintenance"], ["farm_manager", "farm manager"]];
  const CAT_LABEL = { water: "Water", pumps: "Pumps", cold_chain: "Cold chain", energy: "Energy & cost", devices: "Devices", farm: "Farm", security: "Security" };
  const ACTION_TEXT = (x) => ({ raise_alert: "+ raise an alert", press: "+ switch a device", log: "+ log", create_job: "+ create a job" }[x.type] || ("+ " + x.type));

  class RecipesCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    constructor() { super(); this._open = null; this._adding = false; }
    _find() { const S = this._hass.states; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes && S[id].attributes.milesight_role === "recipes") return id; return null; }
    set hass(hass) {
      this._hass = hass;
      if (this._open || this._adding) return;                 // don't clobber an open editor / library on a refresh
      const id = this._find(), s = id ? hass.states[id] : null;
      const sig = s ? s.entity_id + s.last_updated : "none";
      if (sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    async _ws(type, extra) {
      const id = this._find(), hub = id && this._hass.states[id].attributes.hub;
      try { return await this._hass.callWS({ type: "milesight_lorawan/recipes/" + type, hub, ...(extra || {}) }); }
      catch (e) { return { error: String(e && e.message || e) }; }
    }
    _reopen() { this._open = null; this._adding = false; this._lastSig = null; this.set_hass_refresh(); }
    set_hass_refresh() { const h = this._hass; this._lastSig = null; this.hass = h; }
    _recipe(id) { const st = this._st(this._find()); const l = (st && st.attributes.recipes) || []; return l.find((r) => r.id === id); }

    _css_block() {
      this._css = `
        .rc2-head{display:flex;align-items:center;gap:10px;margin-bottom:14px}
        .rc2-head .ic{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-size:20px;background:color-mix(in srgb,var(--ms-accent) 15%,transparent)}
        .rc2-head .ti{font-size:16px;font-weight:700}.rc2-head .sub{font-size:12px;color:var(--ms-ink2);margin-top:1px}
        .rc2-head .sp{flex:1}
        .mbtn{font:inherit;font-size:12.5px;border-radius:9px;padding:7px 13px;border:1px solid var(--ms-line);background:#12181d;color:var(--ms-ink);cursor:pointer;display:inline-flex;align-items:center;gap:6px}
        .mbtn.p{background:var(--ms-accent);border-color:var(--ms-accent);color:#160d05;font-weight:650}
        .mbtn.d{color:var(--ms-bad);border-color:color-mix(in srgb,var(--ms-bad) 50%,var(--ms-line))}
        .grp{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin:8px 2px 8px}
        .rx{display:flex;align-items:center;gap:13px;padding:12px 2px;border-bottom:1px solid var(--ms-line)}
        .rx:last-child{border-bottom:none}.rx .ri{font-size:18px;width:24px;text-align:center;flex:0 0 auto}
        .rx .body{flex:1;min-width:0}.rx .sent{font-size:13.5px;line-height:1.5;color:var(--ms-ink)}
        .rx.off .sent{color:var(--ms-ink2)}
        .rx .meta{font-size:11.5px;color:var(--ms-ink2);margin-top:4px;display:flex;gap:11px;flex-wrap:wrap}
        .rx .meta .fire{color:var(--ms-good)}
        .rx .tune{font-size:12px;color:var(--ms-accent);flex:0 0 auto;cursor:pointer}
        .tog{width:40px;height:23px;border-radius:999px;background:#2a333a;position:relative;flex:0 0 auto;cursor:pointer;transition:.15s}
        .tog i{position:absolute;top:2px;left:2px;width:19px;height:19px;border-radius:50%;background:#8a97a0;transition:.15s}
        .tog.on{background:color-mix(in srgb,var(--ms-good) 55%,transparent)}.tog.on i{left:19px;background:#eafff0}
        .ed{border:1px solid var(--ms-accent);border-radius:13px;padding:14px 15px;margin:4px 0;background:var(--ms-card);box-shadow:0 0 0 1px color-mix(in srgb,var(--ms-accent) 22%,transparent)}
        .ed .etitle{font-size:14px;font-weight:650;margin-bottom:8px;display:flex;align-items:center;gap:6px}
        .wt{display:flex;gap:11px;margin:8px 0}
        .wt .tag{flex:0 0 46px;font:700 10.5px system-ui;letter-spacing:.06em;padding-top:9px;color:var(--ms-ink2)}
        .wt.when .tag{color:var(--ms-accent)} .wt.then .tag{color:var(--ms-good)}
        .clause{flex:1;background:#12181d;border:1px solid var(--ms-line);border-radius:11px;padding:9px 12px;font-size:13.5px;line-height:2.1}
        .ichip{display:inline-flex;align-items:center;gap:2px;background:color-mix(in srgb,var(--ms-accent) 12%,transparent);border:1px solid var(--ms-accent);color:var(--ms-accent);border-radius:7px;padding:0 6px;margin:0 2px;font-weight:650;font-size:12.5px;vertical-align:middle}
        .ichip .cin{background:transparent;border:none;color:var(--ms-accent);font:inherit;font-weight:650;width:46px;padding:3px 0;text-align:right}
        .ichip .cin.tx{width:118px;text-align:left}
        .ichip .suf{font-size:11.5px;opacity:.85;margin-left:1px}
        select.ichip{appearance:auto;padding:3px 4px;cursor:pointer}
        .achip{display:inline-flex;align-items:center;background:#0f1418;border:1px solid var(--ms-line);border-radius:7px;padding:1px 8px;margin:0 2px;font-size:12.5px;color:var(--ms-ink2);vertical-align:middle}
        .scope{display:inline-flex;gap:3px;vertical-align:middle}
        .ahint{font-size:11.5px;color:var(--ms-ink2);margin-left:4px}
        .prow2{display:flex;align-items:center;gap:9px;margin:9px 2px 0;font-size:12.5px;flex-wrap:wrap}
        .prow2 .lbl{color:var(--ms-ink2);min-width:112px}
        .prow2 .pin{background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:8px;padding:6px 9px;min-width:210px;font:inherit;font-size:13px}
        .gline{font-size:12.5px;color:var(--ms-ink2);margin:11px 2px 0;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
        .gline select{background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:7px;padding:4px 7px;font:inherit;font-size:12.5px}
        .gline input{width:auto;accent-color:var(--ms-accent)}
        .jobrow{display:flex;align-items:center;gap:9px;margin:9px 2px 0;font-size:12.5px;flex-wrap:wrap}
        .jobrow label{display:inline-flex;align-items:center;gap:6px;color:var(--ms-ink);cursor:pointer;font-weight:600}
        .jobrow input{width:auto;accent-color:var(--ms-good)}
        .jobrow .jhint{color:var(--ms-ink2)}
        .ed .foot{display:flex;gap:9px;margin-top:14px;border-top:1px solid var(--ms-line);padding-top:12px;align-items:center}
        .catrow{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:13px}
        .cat{font-size:12px;color:var(--ms-ink2);border:1px solid var(--ms-line);border-radius:999px;padding:5px 12px;cursor:pointer}
        .cat.on{color:var(--ms-accent);border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 10%,transparent)}
        .lib{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
        .libc{border:1px solid var(--ms-line);border-radius:13px;padding:13px 14px}
        .libc .lh{display:flex;align-items:center;gap:9px;margin-bottom:7px}.libc .lh .e{font-size:17px}.libc .lh .n{font-size:13.5px;font-weight:650}
        .libc .d{font-size:12px;color:var(--ms-ink2);line-height:1.45;min-height:40px}
        .libc .add{margin-top:10px;width:100%;justify-content:center}.libc.have{opacity:.5}
        @media(max-width:620px){.lib{grid-template-columns:1fr}.ed input[type=text]{min-width:120px}}
      `;
    }

    _render() {
      if (!this._hass) return;
      this._css_block();
      const st = this._st(this._find());
      if (!st) return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:script-text-outline",
        title: "Rules not ready", hint: "The gateway sets this up automatically — give it a moment after a restart." })]));
      const a = st.attributes, recipes = a.recipes || [];
      const head = h("div", { class: "rc2-head" }, [
        h("div", { class: "ic" }, "📋"),
        h("div", {}, [h("div", { class: "ti" }, "Rules"),
          h("div", { class: "sub" }, `${a.running || 0} running · ${a.paused || 0} paused · fired ${a.fired_today || 0}× today`)]),
        h("div", { class: "sp" }),
        h("button", { class: "mbtn p", onclick: () => { this._adding = true; this._open = null; this._render(); } }, "＋ Add rule"),
      ]);
      if (this._adding) return this._card(h("div", { class: "wrap" }, [head, this._library(a)]));

      const on = recipes.filter((r) => r.enabled), off = recipes.filter((r) => !r.enabled);
      const body = [head];
      if (!recipes.length) body.push(h("div", { class: "muted", style: { fontSize: "13px", padding: "10px 2px" } }, "No rules yet — press “Add rule”."));
      const section = (title, list) => { if (!list.length) return; body.push(h("div", { class: "grp" }, title)); list.forEach((r) => body.push(this._row(r))); };
      section("Running", on); section("Paused", off);
      this._card(h("div", { class: "wrap" }, body));
    }

    _row(r) {
      if (this._open === r.id) return this._editor(r);
      const last = r.last_fire ? h("span", { class: "fire" }, "● fired " + ago(r.last_fire * 1000)) : h("span", {}, r.fired_today ? `fired ${r.fired_today}× today` : "never fired");
      return h("div", { class: "rx" + (r.enabled ? "" : " off") }, [
        h("span", { class: "ri" }, r.icon || "•"),
        h("div", { class: "body" }, [h("div", { class: "sent" }, esc(r.sentence)),
          h("div", { class: "meta" }, [h("span", {}, CAT_LABEL[r.category] || r.category), last,
            h("span", {}, `covers ${r.covers}`)])]),
        h("span", { class: "tune", onclick: () => { this._open = r.id; this._render(); } }, "Tune"),
        h("div", { class: "tog" + (r.enabled ? " on" : ""), onclick: async () => { await this._ws("toggle", { recipe_id: r.id, enabled: !r.enabled }); this.set_hass_refresh(); } }, [h("i")]),
      ]);
    }

    _scopeOptions(r) {
      // the devices this recipe can match (by its role, or the whole fleet for offline / battery recipes),
      // for the "one area" / "one device" dropdowns. Values match what the engine compares server-side.
      const S = this._hass.states, ct = r.cond || {}, role = ct.role, ents = [];
      if (role) {
        for (const id in S) {
          const a = S[id].attributes; if (!a || a.milesight_role !== role) continue;
          if (ct.is_silo && !a.is_silo) continue; if (ct.not_silo && a.is_silo) continue;
          const name = a.device || a.friendly_name || id;
          ents.push({ value: name, label: name, area: a.area });
        }
      } else {
        const fl = _roleOne(S, "fleet_total"), d = (fl && fl.attributes.devices) || [];
        d.forEach((x) => ents.push({ value: x.name, label: x.name, area: x.area }));
      }
      const areas = [...new Set(ents.map((e) => e.area).filter(Boolean))].sort();
      const seen = new Set(), devices = [];
      ents.sort((a, b) => String(a.label).localeCompare(String(b.label))).forEach((e) => { if (!seen.has(e.value)) { seen.add(e.value); devices.push({ value: e.value, label: e.label }); } });
      return { areas, devices };
    }

    _editor(r) {
      const self = this, ct = r.cond || {}, t = ct.type, p = r.params || {};
      const DAY_OPTS = [["mon", "Mon"], ["tue", "Tue"], ["wed", "Wed"], ["thu", "Thu"], ["fri", "Fri"], ["sat", "Sat"], ["sun", "Sun"]];
      // inline chip builders — a <select>/<input> styled as a chip, carrying data-param so _save reads it
      const cSel = (param, opts, val, isStr, cls) => { const s = h("select", { class: "ichip " + (cls || "") }, opts.map(([v, l]) => h("option", { value: String(v), selected: String(v) === String(val) }, l))); if (param) s.setAttribute("data-param", param); if (isStr) s.setAttribute("data-str", "1"); return s; };
      const dNum = (param, val, suf) => { const i = h("input", { type: "number", value: val == null ? "" : val, class: "cin" }); i.setAttribute("data-param", param); return h("span", { class: "ichip" }, [i, suf ? h("span", { class: "suf" }, suf) : null]); };
      // scope: mode + a real area / device dropdown (both from the live devices this recipe can match)
      const mode = (r.scope && r.scope.mode) || "any", so = this._scopeOptions(r);
      const areaOpts = so.areas.length ? so.areas.map((a) => [a, a]) : [["", "(no areas set)"]];
      const devOpts = so.devices.length ? so.devices.map((d) => [d.value, d.label]) : [["", "(no devices)"]];
      const areaSel = h("select", { class: "ichip f-area" }, areaOpts.map(([v, l]) => h("option", { value: v, selected: v === ((r.scope && r.scope.area) || "") }, l)));
      const devSel = h("select", { class: "ichip f-device" }, devOpts.map(([v, l]) => h("option", { value: v, selected: v === ((r.scope && r.scope.device) || "") }, l)));
      const areaWrap = h("span", { class: "scwrap", style: { display: mode === "area" ? "inline-flex" : "none" } }, [areaSel]);
      const devWrap = h("span", { class: "scwrap", style: { display: mode === "device" ? "inline-flex" : "none" } }, [devSel]);
      const modeSel = h("select", { class: "ichip f-mode", onchange: (e) => { const m = e.target.value; areaWrap.style.display = m === "area" ? "inline-flex" : "none"; devWrap.style.display = m === "device" ? "inline-flex" : "none"; } },
        [["any", "any matching"], ["area", "in one area"], ["device", "one device"]].map(([v, l]) => h("option", { value: v, selected: v === mode }, l)));
      const scope = h("span", { class: "scope" }, [modeSel, areaWrap, devWrap]);

      let when;
      if (t === "threshold" && ct.limit_attr) when = [scope, " is above its limit for ", cSel("duration_min", DUR_OPTS, p.duration_min)];
      else if (t === "threshold" && ct.attr === "days_left") when = [scope, " has under ", dNum("threshold", p.threshold, "days"), " left"];
      else if (t === "threshold") when = [scope, " drops below ", dNum("threshold", p.threshold, "%"), " for ", cSel("duration_min", DUR_OPTS, p.duration_min)];
      else if (t === "edge_count") when = [scope, " dry-runs ", dNum("count", p.count, "×"), " within ", cSel("window_min", DUR_OPTS, p.window_min)];
      else if (t === "offline") when = [scope, " sends nothing for ", cSel("duration_min", DUR_OPTS, p.duration_min)];
      else if (t === "boolean" && ct.role === "mains") when = [scope, " loses power"];
      else if (t === "boolean") when = [scope, " reads empty for ", cSel("duration_min", DUR_OPTS, p.duration_min)];
      else if (t === "costs_projection") when = ["today’s spend is on track to beat your usual day by ", (() => { const i = h("input", { type: "number", value: Math.round(((p.factor || 1.25) - 1) * 100), class: "cin f-factorpct" }); return h("span", { class: "ichip" }, [i, h("span", { class: "suf" }, "%")]); })()];
      else if (t === "night_flow") when = ["a water meter flows more than ", dNum("litres", p.litres, "L"), " between ", dNum("from_hour", p.from_hour, "h"), " and ", dNum("to_hour", p.to_hour, "h")];
      else if (t === "battery_sweep") when = ["weekly on ", cSel("day", DAY_OPTS, p.day, true), " at ", dNum("hour", p.hour, "h"), " → any battery under ", dNum("threshold", p.threshold, "%")];
      else if (t === "geofence") when = [scope, " moves more than ", dNum("radius_m", p.radius_m, "m"), " from the site"];
      else when = [scope];

      // THEN clause: the notify target is editable; other actions show as read-only chips
      const notifyAct = (r.actions || []).find((x) => x.type === "notify");
      const then = [];
      if (notifyAct) { then.push("notify "); then.push(cSel(null, NOTIFY_OPTS, notifyAct.target, false, "f-notify")); }
      (r.actions || []).filter((x) => x.type !== "notify" && x.type !== "create_job").forEach((x) => { if (then.length) then.push(" "); then.push(h("span", { class: "achip" }, ACTION_TEXT(x))); });
      then.push(h("span", { class: "ahint" }, "or a notify.* service"));
      // "create a job" is a toggle (added / removed), not a read-only chip
      const hasJob = (r.actions || []).some((x) => x.type === "create_job");
      const sustained = ["threshold", "boolean", "offline", "geofence"].includes(t);

      const rows = [
        h("div", { class: "etitle" }, [r.icon + " ", esc(r.title || CAT_LABEL[r.category] || r.category), h("span", { class: "sp", style: { flex: 1 } }),
          h("span", { style: { fontSize: "11.5px", color: "var(--ms-ink2)", fontWeight: 400 } }, `covers ${r.covers}`)]),
        h("div", { class: "wt when" }, [h("div", { class: "tag" }, "WHEN"), h("div", { class: "clause" }, when)]),
        h("div", { class: "wt then" }, [h("div", { class: "tag" }, "THEN"), h("div", { class: "clause" }, then)]),
        h("div", { class: "jobrow" }, [
          h("label", {}, [h("input", { type: "checkbox", class: "f-job", checked: hasJob }), "＋ also create a job"]),
          h("span", { class: "jhint" }, sustained
            ? "A work order appears on the Jobs board and closes itself when the reading clears."
            : "A work order appears on the Jobs board for someone to action and close."),
        ]),
      ];
      if ((r.actions || []).some((x) => x.type === "press")) {
        const pr = r.actions.find((x) => x.type === "press");
        rows.push(h("div", { class: "prow2" }, [h("span", { class: "lbl" }, "Switch-off entity"),
          h("input", { type: "text", class: "pin f-press", placeholder: "button / switch entity id", value: (pr && pr.entity) || "" })]));
      }
      rows.push(h("div", { class: "gline" }, [
        "don’t repeat within ", cSel(null, [[5, "5 min"], [15, "15 min"], [30, "30 min"], [60, "1 h"], [180, "3 h"]], (r.guards && r.guards.debounce_min) || 30, false, "f-debounce"),
        h("label", { style: { marginLeft: "6px", display: "inline-flex", alignItems: "center", gap: "5px" } },
          [h("input", { type: "checkbox", class: "f-wh", checked: !!(r.guards && r.guards.working_hours) }), "only during working hours"]),
      ]));
      const testNote = h("span", { class: "testnote", style: { fontSize: "12px", color: "var(--ms-ink2)", marginLeft: "4px" } });
      rows.push(h("div", { class: "foot" }, [
        h("button", { class: "mbtn p", onclick: () => this._save(r) }, "Save"),
        h("button", { class: "mbtn", onclick: async (ev) => {
          const btn = ev.currentTarget, old = btn.textContent; btn.textContent = "Testing…"; testNote.textContent = "";
          const res = await this._ws("test", { recipe_id: r.id });
          const bad = !res || res.error;
          btn.textContent = bad ? "Failed" : "✓ Fired";
          testNote.style.color = bad ? "var(--ms-bad)" : "var(--ms-good)";
          testNote.textContent = bad ? ("Test failed: " + ((res && res.error) || "no gateway")) : ("Fired — check the notifications bell" + (res.summary ? " · would " + res.summary : ""));
          setTimeout(() => { btn.textContent = old; testNote.textContent = ""; }, 7000);
        } }, "Test now"),
        testNote,
        h("span", { style: { flex: 1 } }),
        h("button", { class: "mbtn d", onclick: async () => { await this._ws("delete", { recipe_id: r.id }); this._reopen(); } }, "Delete"),
        h("button", { class: "mbtn", onclick: () => { this._open = null; this._render(); } }, "Cancel"),
      ]));
      return h("div", { class: "ed" }, rows);
    }

    async _save(r) {
      const root = this.shadowRoot, g = (s) => root.querySelector(s), v = (s) => { const el = g(s); return el ? el.value : null; };
      const inst = JSON.parse(JSON.stringify(r)); inst.params = { ...inst.params }; inst.scope = { ...(inst.scope || {}) }; inst.guards = { ...(inst.guards || {}) };
      const mode = v(".f-mode") || "any"; inst.scope.mode = mode;
      inst.scope.area = mode === "area" ? (v(".f-area") || null) : null;
      inst.scope.device = mode === "device" ? (v(".f-device") || null) : null;
      root.querySelectorAll("[data-param]").forEach((el) => { const k = el.getAttribute("data-param"); if (!k) return; inst.params[k] = el.hasAttribute("data-str") ? el.value : num(el.value); });
      const fp = g(".f-factorpct"); if (fp) inst.params.factor = 1 + (num(fp.value) || 0) / 100;
      inst.guards.debounce_min = num(v(".f-debounce"));
      inst.guards.working_hours = !!(g(".f-wh") && g(".f-wh").checked);
      const notify = v(".f-notify"), press = g(".f-press") ? (v(".f-press") || null) : undefined;
      inst.actions = (inst.actions || []).map((x) => (x.type === "notify" && notify != null) ? { ...x, target: notify }
        : (x.type === "press" && press !== undefined) ? { ...x, entity: press } : x);
      // add / remove the "create a job" action from its toggle
      const wantJob = !!(g(".f-job") && g(".f-job").checked);
      inst.actions = inst.actions.filter((x) => x.type !== "create_job");
      if (wantJob) inst.actions.push({ type: "create_job" });
      ["sentence", "covers", "fired_today", "firing_now", "last_fire", "category", "icon", "cond", "title"].forEach((k) => delete inst[k]);
      await this._ws("update", { recipe: inst });
      this._reopen();
    }

    _library(a) {
      const cat = this._libCat || "all";
      const cats = [["all", "All"], ...Object.keys(CAT_LABEL).map((k) => [k, CAT_LABEL[k]])];
      const catrow = h("div", { class: "catrow" }, cats.map(([k, l]) => h("span", { class: "cat" + (k === cat ? " on" : ""), onclick: () => { this._libCat = k; this._render(); } }, l)));
      const items = (a.catalog || []).filter((c) => cat === "all" || c.category === cat);
      const grid = h("div", { class: "lib" }, items.map((c) => h("div", { class: "libc" }, [
        h("div", { class: "lh" }, [h("span", { class: "e" }, c.icon), h("span", { class: "n" }, esc(c.title))]),
        h("div", { class: "d" }, esc(c.sentence)),
        h("button", { class: "mbtn p add", onclick: async () => { await this._ws("enable", { catalog: c.key }); this._adding = false; this.set_hass_refresh(); } }, "＋ Enable"),
      ])));
      const back = h("div", { style: { marginTop: "14px" } }, [h("button", { class: "mbtn", onclick: () => { this._adding = false; this._render(); } }, "← Back to rules")]);
      return h("div", {}, [catrow, grid, back]);
    }
  }

  // ================================================================ vibration (WTVB01-485, ISO 10816)
  // Self-discovers the "vibration" role sensors (a WitMotion WTVB01-485 read over a UC controller) and shows the
  // ISO 10816 velocity verdict per machine: worst-axis zone, a zone bar, per-axis velocity, displacement/frequency.
  class VibrationCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "vibration") out.push(S[id]); }
      return out.sort((x, y) => (y.attributes.zone_index || 0) - (x.attributes.zone_index || 0)
                                || String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _tone(zi) { return zi >= 3 ? "bad" : zi === 2 ? "unsat" : zi === 1 ? "sat" : "good"; }
    _fill(zi) { return "fill-" + this._tone(zi); }
    _zoneBar(a) {
      const th = a.thresholds || [2.8, 4.5, 7.1], top = th[2] * 1.4;
      const seg = (cls, w) => h("span", { class: cls, style: { flex: String(Math.max(0.01, w)) } });
      const bar = h("div", { class: "vzbar" }, [seg("z-a", th[0]), seg("z-b", th[1] - th[0]),
        seg("z-c", th[2] - th[1]), seg("z-d", top - th[2])]);
      const mk = h("div", { class: "vzmark", style: { left: Math.round(Math.min(1, (a.worst_value || 0) / top) * 100) + "%" } });
      const lbl = h("div", { class: "vzlabels" }, [h("span", {}, "0"), h("span", {}, String(th[0])),
        h("span", {}, String(th[1])), h("span", {}, String(th[2])), h("span", {}, Math.round(top) + "+")]);
      return h("div", { class: "vzband" }, [bar, mk, lbl]);
    }
    _axisRows(a) {
      const th = a.thresholds || [2.8, 4.5, 7.1], top = th[2] * 1.4, vel = a.velocity || {};
      const zoneOf = (v) => v < th[0] ? 0 : v < th[1] ? 1 : v < th[2] ? 2 : 3;
      return ["x", "y", "z"].map((ax) => {
        const v = num(vel[ax]); const worst = a.worst_axis && ax === String(a.worst_axis).toLowerCase();
        return h("div", { class: "vaxis" + (worst ? " worst" : "") }, [
          h("span", { class: "vax" }, ax.toUpperCase()),
          h("span", { class: "vtr" }, [v == null ? null : h("i", { class: this._fill(zoneOf(v)),
            style: { width: Math.round(Math.min(1, v / top) * 100) + "%" } })]),
          h("span", { class: "vvv" }, v == null ? "—" : [String(v), h("small", {}, " mm/s")]),
        ]);
      });
    }
    _axesTile(label, unit, obj) {
      const cell = (ax) => { const v = num((obj || {})[ax]); return h("div", {}, [h("span", {}, ax.toUpperCase()),
        v == null ? "—" : String(Math.round(v))]); };
      return h("div", { class: "vtile" }, [h("div", { class: "vk" }, [label, h("span", { class: "vu" }, " " + unit)]),
        h("div", { class: "vaxes" }, [cell("x"), cell("y"), cell("z")])]);
    }
    _block(st) {
      const a = st.attributes, zi = a.zone_index == null ? 0 : a.zone_index, tone = this._tone(zi);
      const temp = num(a.temperature);
      const head = h("div", { class: "vhd" }, [
        h("div", { class: "vic " + tone }, [h("ha-icon", { icon: "mdi:vibrate" })]),
        h("div", { class: "vhl" }, [h("div", { class: "vhn" }, esc(a.device || "Vibration")),
          h("div", { class: "vhs" }, "WTVB01-485" + (a.area ? " · " + esc(a.area) : ""))]),
        h("div", { class: "vhr" }, [
          h("span", { class: "vdot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
          temp == null ? null : h("span", { class: "vtemp" }, [String(temp.toFixed(1)), h("small", {}, "°C")]),
        ]),
        limitGearBtn(this, a.deveui),
      ]);
      const over = limitOver(a, "vibration");
      const verdict = a.verdict
        ? h("div", { class: "vhero" }, [h("div", { class: "vverdict " + tone }, esc(a.verdict)),
            h("div", { class: "vmeta" }, ["worst axis ", h("b", { class: over ? "vover" : "" }, `${a.worst_value} mm/s`),
              ` · ISO 10816 zone ${a.zone}`])])
        : h("div", { class: "vmeta", style: { marginTop: "10px" } }, "Waiting for the first reading…");
      const editing = !!a.deveui && this._ledit === a.deveui;
      return h("div", { class: "vblock" }, [head, verdict, a.verdict ? this._zoneBar(a) : null,
        h("p", { class: "vsec" }, "Vibration velocity · mm/s"), ...this._axisRows(a),
        h("div", { class: "vtiles" }, [this._axesTile("Displacement", "µm", a.displacement),
          this._axesTile("Frequency", "Hz", a.frequency)]),
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, [{ key: "vibration", label: "Vibration velocity", unit: "mm/s" }], a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .vover{color:var(--ms-bad)!important}
        .vblock{padding:2px 0}  .vblock + .vblock{margin-top:8px;padding-top:16px;border-top:1px solid var(--ms-line)}
        .vhd{display:flex;align-items:center;gap:11px}
        .vic{flex:0 0 auto;width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;
          background:color-mix(in srgb,var(--ms-accent) 16%,transparent);color:var(--ms-accent)}
        .vic.sat{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .vic.unsat{background:color-mix(in srgb,#fb8c00 20%,transparent);color:#fb8c00}
        .vic.bad{background:color-mix(in srgb,var(--ms-bad) 20%,transparent);color:var(--ms-bad)}
        .vic ha-icon{--mdc-icon-size:20px}
        .vhl{flex:1 1 auto;min-width:0} .vhn{font-size:15px;font-weight:650} .vhs{font-size:12px;color:var(--ms-ink2);margin-top:1px}
        .vhr{display:flex;flex-direction:column;align-items:flex-end;gap:4px}
        .vdot{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--ms-ink2)}
        .vdot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .vtemp{font-size:13px;font-weight:600} .vtemp small{color:var(--ms-ink2);font-weight:500}
        .vhero{margin-top:14px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
        .vverdict{font-size:22px;font-weight:720;line-height:1}
        .vverdict.good{color:var(--ms-good)} .vverdict.sat{color:var(--ms-warn)}
        .vverdict.unsat{color:#fb8c00} .vverdict.bad{color:var(--ms-bad)}
        .vmeta{font-size:12.5px;color:var(--ms-ink2)} .vmeta b{color:var(--ms-ink);font-weight:600}
        .vzband{position:relative;margin:12px 0 2px}
        .vzbar{display:flex;height:9px;border-radius:5px;overflow:hidden}
        .vzbar span{display:block} .z-a{background:var(--ms-good)} .z-b{background:var(--ms-warn)}
        .z-c{background:#fb8c00} .z-d{background:var(--ms-bad)}
        .vzmark{position:absolute;top:-4px;width:2px;height:17px;background:var(--ms-ink);border-radius:2px;box-shadow:0 0 0 2px var(--ms-surface)}
        .vzlabels{display:flex;justify-content:space-between;font-size:10px;color:var(--ms-ink2);margin-top:5px}
        .vsec{font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin:15px 0 9px;font-weight:700}
        .vaxis{display:flex;align-items:center;gap:11px;margin-bottom:9px}
        .vaxis .vax{flex:0 0 14px;font-size:12.5px;font-weight:700;color:var(--ms-ink2)}
        .vaxis .vtr{flex:1 1 auto;height:7px;border-radius:5px;background:color-mix(in srgb,var(--ms-ink) 9%,transparent);overflow:hidden}
        .vaxis .vtr>i{display:block;height:100%;border-radius:5px}
        .vaxis .vvv{flex:0 0 78px;text-align:right;font-variant-numeric:tabular-nums;font-size:13px;color:var(--ms-ink)}
        .vaxis .vvv small{color:var(--ms-ink2);font-weight:500;font-size:11px}
        .vaxis.worst .vvv{font-weight:700}
        .fill-good{background:var(--ms-good)} .fill-sat{background:var(--ms-warn)} .fill-unsat{background:#fb8c00} .fill-bad{background:var(--ms-bad)}
        .vtiles{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:6px}
        .vtile{border:1px solid var(--ms-line);border-radius:11px;padding:10px 12px}
        .vk{font-size:10.5px;letter-spacing:.04em;text-transform:uppercase;color:var(--ms-ink2);font-weight:700}
        .vu{text-transform:none;font-weight:500}
        .vaxes{display:flex;gap:12px;margin-top:6px}
        .vaxes>div{font-size:13px;color:var(--ms-ink);font-variant-numeric:tabular-nums}
        .vaxes span{color:var(--ms-ink2);font-size:11px;margin-right:3px}
      `;
      const items = this._find();
      if (!items.length) {                              // nothing to monitor: hide the card (and its heading-less section)
        this.style.display = "none";
        if (this.shadowRoot) this.shadowRoot.textContent = "";
        return;
      }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "title", style: { marginBottom: "4px" } }, "Vibration · condition monitoring"),
        ...items.map((st) => this._block(st)),
      ]));
    }
  }

  // ================================================================ weather station (Ecowitt WS90)
  // Self-discovers the "weather" role sensors (an Ecowitt WS90 read over a UC controller) and shows current
  // conditions: temperature + condition + feels-like, a wind compass, and rain / pressure / UV / light tiles.
  class WeatherCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "weather") out.push(S[id]); }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _condIcon(cond) {
      const c = String(cond || "").toLowerCase();
      return c.indexOf("rain") >= 0 ? "mdi:weather-pouring" : c.indexOf("partly") >= 0 ? "mdi:weather-partly-cloudy"
        : c.indexOf("cloud") >= 0 ? "mdi:weather-cloudy" : c.indexOf("clear") >= 0 ? "mdi:weather-night"
        : "mdi:weather-sunny";
    }
    _lux(light) {
      const lx = num(light); if (lx == null) return "—";
      return lx < 1 ? "dark" : lx < 1500 ? "overcast" : lx < 15000 ? "cloudy" : lx < 50000 ? "hazy sun" : "bright sun";
    }
    _glyph(cond) {
      const c = String(cond || "").toLowerCase();
      if (c.indexOf("rain") >= 0) return svgNS(`<svg viewBox="0 0 64 64" width="66" height="66"><path d="M22 34a11 11 0 010-22 13 13 0 0124 5 9 9 0 01-2 17H22z" fill="#90a4ae"/><g stroke="#4aa3ff" stroke-width="3" stroke-linecap="round"><path d="M22 46l-3 8M34 46l-3 8M46 46l-3 8"/></g></svg>`);
      if (c.indexOf("cloud") >= 0) return svgNS(`<svg viewBox="0 0 64 64" width="66" height="66"><path d="M20 44a12 12 0 010-24 14 14 0 0126 6 10 10 0 01-2 18H20z" fill="#b0bec5"/></svg>`);
      return svgNS(`<svg viewBox="0 0 64 64" width="66" height="66"><circle cx="32" cy="30" r="13" fill="#ffca28"/><g stroke="#ffca28" stroke-width="3" stroke-linecap="round"><path d="M32 6v7M32 47v7M9 30h7M48 30h7M15 13l5 5M44 42l5 5M49 13l-5 5M20 42l-5 5"/></g></svg>`);
    }
    _compass(deg, over) {
      const d = num(deg); const rot = d == null ? 0 : d;
      // over a wind/gust limit: the arrow turns red and pulses, and a dashed "gust ring" spins around the compass
      const ring = over ? `<circle class="gustring" cx="33" cy="33" r="26" fill="none" stroke="var(--ms-bad)" stroke-width="2" stroke-dasharray="4 7" opacity="0.85"/>` : "";
      const arrow = d == null ? "" : `<g transform="rotate(${rot} 33 33)"><path class="warr${over ? " over" : ""}" d="M33 15 L39 40 L33 34 L27 40 Z" fill="var(--ms-accent)"/></g>`;
      return svgNS(`<svg viewBox="0 0 66 66" width="64" height="64" class="wcompass${over ? " over" : ""}">
        <circle cx="33" cy="33" r="30" fill="none" stroke="var(--ms-line)" stroke-width="2"/>
        ${ring}
        <text x="33" y="12" text-anchor="middle" font-size="9" fill="var(--ms-ink2)">N</text>
        <text x="33" y="61" text-anchor="middle" font-size="9" fill="var(--ms-ink2)">S</text>
        <text x="58" y="36" text-anchor="middle" font-size="9" fill="var(--ms-ink2)">E</text>
        <text x="8" y="36" text-anchor="middle" font-size="9" fill="var(--ms-ink2)">W</text>
        ${arrow}
      </svg>`);
    }
    _tile(icon, cls, value, unit, label, labelHtml, key, selKey, clk) {
      const on = clk && clk.onclick, sel = on && key && key === selKey;
      return h("div", Object.assign({ class: "wtile" + (cls ? " " + cls : "") + (on ? " clk" : "") + (sel ? " sel" : "") }, clk || {}), [
        h("div", { class: "wti" }, [h("ha-icon", { icon })]),
        h("div", { class: "wtd" }, [
          h("div", { class: "wtv" }, value == null ? "—" : [String(value), unit ? h("small", {}, " " + unit) : null]),
          labelHtml || h("div", { class: "wtk" }, label)]),
      ]);
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const m of (st.attributes.metrics || [])) if (m.entity_id) ids.push(m.entity_id); }
      return ids;
    }
    _selKey(roleId, a) {
      const metrics = (a.metrics || []).filter((m) => m.entity_id);
      let s = (this._sel && this._sel[roleId]) || null;
      if (!s) { try { s = localStorage.getItem("msWxMetric:" + roleId); } catch (e) { /* private */ } }
      if (s && metrics.some((m) => m.key === s)) return s;
      return metrics.length ? metrics[0].key : null;
    }
    _pick(roleId, key) {
      this._sel = this._sel || {}; this._sel[roleId] = key;
      try { localStorage.setItem("msWxMetric:" + roleId, key); } catch (e) { /* private */ }
      this._render();
    }
    _block(st) {
      const a = st.attributes, temp = num(a.temperature), feels = num(a.feels_like), hum = num(a.humidity);
      const windSev = a.wind_severity, gust = num(a.gust), rate = num(a.rain), today = num(a.rain_today);
      const press = num(a.pressure), uvi = num(a.uvi), light = num(a.light), wspd = num(a.wind_speed);
      const dev = a.deveui, s = a.wx_settings || {}, unit = a.wind_unit || "km/h";
      // limit crossings drive the colours + animation (and, server-side, the configured siren / relay)
      const windOver = s.wind_limit != null && wspd != null && wspd >= num(s.wind_limit);
      const gustOver = s.gust_limit != null && gust != null && gust >= num(s.gust_limit);
      const tempHot = s.temp_high != null && temp != null && temp >= num(s.temp_high);
      const tempCold = s.temp_low != null && temp != null && temp <= num(s.temp_low);
      const pressLow = s.pressure_low != null && press != null && press <= num(s.pressure_low);
      const uvOver = s.uv_limit != null && uvi != null && uvi >= num(s.uv_limit);
      const luxOver = s.lux_limit != null && light != null && light >= num(s.lux_limit);
      const anyWind = windOver || gustOver, editing = !!dev && this._wedit === dev;
      const roleId = st.entity_id, metrics = a.metrics || [], mByKey = {};
      for (const m of metrics) mByKey[m.key] = m;
      const selKey = this._selKey(roleId, a);
      const clk = (key) => (mByKey[key] && mByKey[key].entity_id) ? { onclick: () => this._pick(roleId, key), role: "button" } : {};
      const selCls = (key) => (key === selKey && mByKey[key] && mByKey[key].entity_id) ? " sel" : "";
      const head = h("div", { class: "whd" }, [
        h("div", { class: "wic" }, [h("ha-icon", { icon: this._condIcon(a.condition) })]),
        h("div", { class: "whl" }, [h("div", { class: "whn" }, esc(a.device || "Weather")),
          h("div", { class: "whs" }, "WS90" + (a.area ? " · " + esc(a.area) : ""))]),
        anyWind ? h("span", { class: "wbadge" }, [h("ha-icon", { icon: "mdi:weather-windy", style: { "--mdc-icon-size": "14px" } }), " High wind"]) : null,
        h("span", { class: "wdot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        dev ? h("button", { class: "wgear", title: "Limits & actions", onclick: () => { this._wedit = editing ? null : dev; this._render(); } }, [h("ha-icon", { icon: "mdi:cog-outline" })]) : null,
      ].filter(Boolean));
      const hero = h("div", { class: "whero" }, [
        h("div", Object.assign({ class: "wherol" + selCls("temperature") + (mByKey.temperature && mByKey.temperature.entity_id ? " clk" : "") }, clk("temperature")), [
          h("div", { class: "wtemp" + (tempHot ? " hot" : tempCold ? " cold" : "") }, [temp == null ? "—" : String(temp.toFixed(1)), h("sup", {}, "°C")]),
          h("div", { class: "wcond" }, [esc(a.condition || ""),
            h("small", {}, (feels != null ? `feels ${feels.toFixed(1)}°` : "")
              + (feels != null && hum != null ? " · " : "") + (hum != null ? `humidity ${Math.round(hum)}%` : ""))]),
        ]),
        h("div", { class: "wglyph" }, [this._glyph(a.condition)]),
      ]);
      const wind = h("div", Object.assign({ class: "wwind" + (anyWind ? " windy" : "") + selCls("wind_speed") + (mByKey.wind_speed && mByKey.wind_speed.entity_id ? " clk" : "") }, clk("wind_speed")),
        [this._compass(a.wind_direction, anyWind),
          h("div", { class: "wwtx" }, [
            h("div", { class: "wwv" + (windOver ? " over" : "") }, [wspd == null ? "—" : String(Math.round(wspd)),
              h("small", {}, " " + unit)]),
            h("div", { class: "wwl" }, ["from ", h("b", {}, esc(a.wind_compass || "—")), " · gust ",
              h("b", (gustOver || (gust != null && windSev !== "ok")) ? { class: "warn" } : {},
                gust == null ? "—" : `${Math.round(gust)} ${unit}`)])]),
        ]);
      const rainLbl = today != null
        ? h("div", { class: "wtk" }, rate ? ["today · ", h("b", {}, `${rate} mm/h`)] : "today · dry")
        : h("div", { class: "wtk" }, rate ? ["rate ", h("b", {}, `${rate} mm/h`)] : "dry");
      const pressLbl = h("div", { class: "wtk" }, [h("b", (pressLow || a.pressure_severity === "warning") ? { class: "warn" } : {},
        esc(a.pressure_trend || "steady")), a.forecast && a.forecast !== "—" ? " · " + esc(a.forecast) : ""]);
      const tiles = h("div", { class: "wtiles" }, [
        this._tile("mdi:weather-pouring", "rain", today != null ? today : (rate != null ? rate : null), "mm", null, rainLbl, "rain", selKey, clk("rain")),
        this._tile("mdi:gauge", pressLow ? "plow" : "", press != null ? Math.round(press) : null, "hPa", null, pressLbl, "pressure", selKey, clk("pressure")),
        this._tile("mdi:weather-sunny-alert", (uvOver || a.uv_severity === "warning" || a.uv_severity === "critical") ? "uvh" : "",
          uvi != null ? Math.round(uvi) : null, "UV", a.uv_risk || "—", null, "uvi", selKey, clk("uvi")),
        this._tile("mdi:white-balance-sunny", luxOver ? "luxh" : "", light != null ? +(light / 1000).toFixed(light < 10000 ? 1 : 0) : null,
          "klx", this._lux(light), null, "light", selKey, clk("light")),
      ]);
      // clickable-property trend (like the AM range): the trendline re-points to the selected metric
      let trend = null;
      const selM = mByKey[selKey];
      if (selM && selM.entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        if (el.__cfgSig !== selM.entity_id) {
          el.setConfig({ entity: selM.entity_id, name: selM.label, sub: "WS90", unit: selM.unit, color: selM.color });
          el.__cfgSig = selM.entity_id;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "wtrend" }, [el]);
      }
      return h("div", { class: "wblock" }, [head, hero, wind, tiles, trend, editing ? this._wEditor(st) : null].filter(Boolean));
    }
    _targets() {
      const S = this._hass.states;
      return Object.keys(S).filter((id) => /^(switch|light|script|scene|input_boolean|automation|siren|fan)\./.test(id)).sort();
    }
    _wdraft(dev, s) { this._wdrafts = this._wdrafts || {}; if (!this._wdrafts[dev]) { const d = Object.assign({}, s); if (d.lux_limit != null) d.lux_limit = +(num(d.lux_limit) / 1000).toFixed(2); this._wdrafts[dev] = d; } return this._wdrafts[dev]; }
    _setW(dev, k, v) { const d = this._wdrafts[dev]; if (d) { if (v === "" || v == null) delete d[k]; else d[k] = v; } }
    async _saveW(dev) {
      const d = this._wdrafts[dev] || {};
      const out = {};
      for (const k of ["wind_limit", "gust_limit", "temp_high", "temp_low", "pressure_low", "uv_limit", "hysteresis"]) if (d[k] !== "" && d[k] != null) out[k] = Number(d[k]);
      if (d.lux_limit !== "" && d.lux_limit != null) out.lux_limit = Number(d.lux_limit) * 1000;   // card edits klx → store lux
      for (const k of ["wind_action", "gust_action", "temp_high_action", "temp_low_action", "pressure_action", "uv_action", "lux_action"]) if (d[k]) out[k] = d[k];
      if (d.auto_off) out.auto_off = true;
      if (d.notify) out.notify = d.notify;
      try { const r = await this._hass.callWS({ type: "milesight_lorawan/weather_settings/set", deveui: dev, settings: out });
        this._wmsg = (r && r.ok) ? "✓ Saved" : "Could not save"; }
      catch (e) { this._wmsg = "Could not save — " + ((e && e.message) || "error"); }
      this._wedit = null; delete (this._wdrafts || {})[dev]; this._render();
      setTimeout(() => { this._wmsg = null; this._render(); }, 5000);
    }
    _wEditor(st) {
      const a = st.attributes, dev = a.deveui, d = this._wdraft(dev, a.wx_settings || {});
      ensureNotifyTargets(this);
      const tgts = this._targets(), dlId = "wxtg-" + String(dev || "x").replace(/[^a-z0-9]/gi, "");
      const unit = a.wind_unit || "km/h";
      const close = () => { this._wedit = null; delete (this._wdrafts || {})[dev]; this._render(); };
      const row = (label, limKey, actKey, lunit) => {
        const inp = h("input", { class: "wxfi", type: "text", placeholder: "entity to turn on", value: d[actKey] || "", oninput: (e) => this._setW(dev, actKey, e.target.value) });
        inp.setAttribute("list", dlId);
        return h("div", { class: "wxrow" }, [
          h("label", { class: "wxf wxf-n" }, [h("span", {}, label), h("input", { class: "wxfi", type: "number", step: "1", placeholder: "—", value: d[limKey] == null ? "" : String(d[limKey]), oninput: (e) => this._setW(dev, limKey, e.target.value) }), h("i", { class: "wxu" }, lunit)]),
          h("label", { class: "wxf wxf-a" }, [h("span", {}, "→ turn on"), inp]),
        ]);
      };
      // device-level notify choice (same options as the generic limit modal)
      const nt = this._ntargets, loading = nt === null, svcList = (nt && nt.services) || [];
      const nOpts = [h("option", { value: "", selected: !d.notify }, "No notification"),
        h("option", { value: "persistent", selected: d.notify === "persistent" }, "Persistent notification (in Home Assistant)")];
      if (nt && nt.oncall) nOpts.push(h("option", { value: "oncall", selected: d.notify === "oncall" }, "On-call person"));
      svcList.forEach((s) => nOpts.push(h("option", { value: s, selected: d.notify === s }, "Notify " + s.replace(/^notify\./, ""))));
      if (d.notify && d.notify.indexOf("notify.") === 0 && svcList.indexOf(d.notify) === -1)
        nOpts.push(h("option", { value: d.notify, selected: true }, "Notify " + d.notify.replace(/^notify\./, "")));
      const notifyRow = h("label", { class: "lnrow" }, [
        h("span", {}, "Notify when a limit is crossed"),
        h("select", { class: "lsel lselwide", onchange: (e) => this._setW(dev, "notify", e.target.value) }, nOpts),
        loading ? h("i", { class: "lnhint" }, "loading notify targets…") : null,
      ].filter(Boolean));
      const panel = h("div", { class: "lmpanel", onclick: (e) => e.stopPropagation() }, [
        h("div", { class: "lmhead" }, [h("div", { class: "lmtitle" }, "Limits, actions & alerts"),
          h("button", { class: "lmx", title: "Close", onclick: close }, [h("ha-icon", { icon: "mdi:close" })])]),
        h("div", { class: "lmbody" }, [
          h("div", { class: "wxhelp" }, "Set a limit to colour and animate the card when it's crossed, and (optionally) turn on a siren, relay or light. With auto-off, it turns back off when the reading clears."),
          row("Wind over", "wind_limit", "wind_action", unit),
          row("Gust over", "gust_limit", "gust_action", unit),
          row("Temp over", "temp_high", "temp_high_action", "°C"),
          row("Temp under", "temp_low", "temp_low_action", "°C"),
          row("Pressure under", "pressure_low", "pressure_action", "hPa"),
          row("UV over", "uv_limit", "uv_action", "UV"),
          row("Light over", "lux_limit", "lux_action", "klx"),
          h("datalist", { id: dlId }, tgts.map((id) => h("option", { value: id }))),
          notifyRow,
          h("label", { class: "wxoff" }, [h("input", { type: "checkbox", checked: !!d.auto_off, onchange: (e) => this._setW(dev, "auto_off", e.target.checked ? true : "") }), " Turn the action back off when the reading drops below the limit"]),
        ]),
        h("div", { class: "lmfoot" }, [
          h("button", { class: "scbtnp primary", onclick: () => this._saveW(dev) }, "Save"),
          h("button", { class: "scbtnp", onclick: close }, "Cancel"),
        ]),
      ]);
      const overlay = h("div", { class: "loverlay", tabindex: "-1", onclick: close,
        onkeydown: (e) => { if (e.key === "Escape") close(); } }, [panel]);
      setTimeout(() => { try { overlay.focus(); } catch (e) { /* not mounted */ } }, 0);
      return overlay;
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .wblock{padding:2px 0} .wblock + .wblock{margin-top:8px;padding-top:16px;border-top:1px solid var(--ms-line)}
        .whd{display:flex;align-items:center;gap:11px}
        .wic{flex:0 0 auto;width:40px;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center;
          background:color-mix(in srgb,var(--ms-accent) 16%,transparent);color:var(--ms-accent)}
        .wic ha-icon{--mdc-icon-size:21px}
        .whl{flex:1 1 auto;min-width:0} .whn{font-size:15px;font-weight:650} .whs{font-size:12px;color:var(--ms-ink2);margin-top:1px}
        .wdot{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--ms-ink2)}
        .wdot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .whero{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:10px}
        .wtemp{font-size:32px;font-weight:300;line-height:1;letter-spacing:-1px}
        .wtemp sup{font-size:15px;font-weight:400;vertical-align:top;color:var(--ms-ink2)}
        .wcond{font-size:13px;font-weight:600;margin-top:3px}
        .wcond small{display:block;color:var(--ms-ink2);font-weight:400;font-size:12px;margin-top:2px}
        .wglyph svg{width:50px;height:50px}
        .wwind{display:flex;align-items:center;gap:12px;margin-top:11px;padding-top:11px;border-top:1px solid var(--ms-line)}
        .wwind svg{width:52px;height:52px}
        .wwv{font-size:18px;font-weight:650} .wwv small{font-size:11px;color:var(--ms-ink2);font-weight:500}
        .wwl{font-size:11.5px;color:var(--ms-ink2);margin-top:2px} .wwl b{color:var(--ms-ink);font-weight:600}
        .wwl b.warn,.wtk b.warn{color:var(--ms-warn)}
        .wtiles{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:11px}
        .wtile{border:1px solid var(--ms-line);border-radius:11px;padding:8px 11px;display:flex;align-items:center;gap:9px}
        .wti{flex:0 0 auto;width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;
          background:color-mix(in srgb,var(--ms-accent) 13%,transparent);color:var(--ms-accent)}
        .wti ha-icon{--mdc-icon-size:16px}
        .wtile.rain .wti{background:color-mix(in srgb,#4aa3ff 16%,transparent);color:#4aa3ff}
        .wtile.uvh .wti{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .wtd{min-width:0} .wtv{font-size:16px;font-weight:650;font-variant-numeric:tabular-nums} .wtv small{font-size:11px;color:var(--ms-ink2);font-weight:500}
        .wtk{font-size:11px;color:var(--ms-ink2);margin-top:1px} .wtk b{color:var(--ms-ink);font-weight:600}
        /* limit crossings: colours + animation */
        .wtemp.hot{color:var(--ms-bad);animation:wxpulse 1.6s ease-in-out infinite}
        .wtemp.cold{color:#4aa3ff;animation:wxpulse 1.6s ease-in-out infinite}
        .wwv.over{color:var(--ms-bad)}
        .wbadge{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;font-weight:700;color:var(--ms-bad);background:color-mix(in srgb,var(--ms-bad) 14%,transparent);border-radius:999px;padding:2px 8px;flex:0 0 auto;animation:wxpulse 1.3s ease-in-out infinite}
        .wwind.windy{border-color:color-mix(in srgb,var(--ms-bad) 30%,var(--ms-line))}
        .wcompass .warr.over{fill:var(--ms-bad);transform-box:fill-box;transform-origin:center;animation:wxpulse 1s ease-in-out infinite}
        .wcompass .gustring{transform-origin:33px 33px;animation:wxspin 2.6s linear infinite}
        .wgear{margin-left:4px;flex:0 0 auto;border:1px solid var(--ms-line);background:var(--ms-surface);color:var(--ms-ink2);border-radius:8px;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer} .wgear ha-icon{--mdc-icon-size:16px}
        @keyframes wxpulse{0%,100%{opacity:1}50%{opacity:.4}}
        @keyframes wxspin{to{transform:rotate(360deg)}}
        /* pressure / UV / light limit colours */
        .wtile.plow .wti{background:color-mix(in srgb,var(--ms-bad) 16%,transparent);color:var(--ms-bad)} .wtile.plow .wtv{color:var(--ms-bad);animation:wxpulse 1.7s ease-in-out infinite}
        .wtile.luxh .wti{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)} .wtile.luxh .wtv,.wtile.uvh .wtv{color:var(--ms-warn)} .wtile.luxh .wtv{animation:wxpulse 1.7s ease-in-out infinite}
        /* clickable property → trend (like the AM range) */
        .wtile.clk,.wherol.clk,.wwind.clk{cursor:pointer}
        .wherol.clk{border-radius:11px;padding:3px 7px;margin:-3px -7px}
        .wtile.clk:hover{border-color:color-mix(in srgb,var(--ms-accent) 40%,var(--ms-line))}
        .wherol.clk:hover,.wwind.clk:hover{background:color-mix(in srgb,var(--ms-ink) 4%,transparent)}
        .wtile.sel{border-color:var(--ms-accent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ms-accent) 35%,transparent)}
        .wherol.sel,.wwind.sel{background:color-mix(in srgb,var(--ms-accent) 8%,transparent);border-radius:11px}
        .wtrend{margin-top:11px;padding-top:11px;border-top:1px solid var(--ms-line)}
        .wxeditor{margin-top:12px;border-top:1px solid var(--ms-line);padding-top:12px}
        .wxhelp{font-size:11px;color:var(--ms-ink2);margin-bottom:10px;line-height:1.4}
        .wxrow{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:9px}
        .wxf{display:flex;flex-direction:column;gap:3px;position:relative} .wxf span{font-size:10px;color:var(--ms-ink2)}
        .wxf-n{flex:0 0 118px} .wxf-a{flex:1 1 180px}
        .wxfi{font:inherit;font-size:12.5px;color:var(--ms-ink);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:7px;padding:6px 8px;color-scheme:dark light}
        .wxu{position:absolute;right:9px;bottom:7px;font-size:10.5px;color:var(--ms-ink2);font-style:normal;pointer-events:none}
        .wxoff{display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--ms-ink2);margin:2px 0 11px}
        .wxbtns{display:flex;gap:8px}
        .scbtnp{font:inherit;font-size:12px;color:var(--ms-ink);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:8px;padding:6px 13px;cursor:pointer}
        .scbtnp.primary{background:var(--ms-accent);border-color:var(--ms-accent);color:#fff}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "title", style: { marginBottom: "4px" } }, "Weather"),
        ...items.map((st) => this._block(st)),
      ]));
    }
  }

  // ================================================================ level models (tank / silo / dam / drain / bin)
  // Self-discovers the "tank" and "flood" role sensors and draws a 2D cutaway of the right container — chosen
  // from its contents — filled to the live level, with a subtle isometric-3D look.
  const LV_COL = {   // mid, edge (darker side), top (lighter surface)
    water: ["#2f9fe0", "#2378ab", "#64c4f6"], fuel: ["#c98a2b", "#9c6a1e", "#e3ac4e"],
    feed: ["#c8a15a", "#9c7a3e", "#ddba7b"], dam: ["#2f9fe0", "#2378ab", "#64c4f6"],
    waste: ["#8c979f", "#67727a", "#a8b2ba"], other: ["#2f9fe0", "#2378ab", "#64c4f6"],
  };
  class LevelModelCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const a = S[id].attributes; if (a && (a.milesight_role === "tank" || a.milesight_role === "flood") && scopeMatch(this._cfg || {}, a)) out.push(S[id]); }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _model(a) {
      if (a.milesight_role === "flood") return "drain";
      const c = (a.contents || "water");
      if (a.is_silo || c === "feed") return "silo";
      if (c === "waste") return "bin"; if (c === "dam") return "dam";
      return "tank";
    }
    _frac(a) {
      if (a.milesight_role === "flood") {
        const lvl = num(a.level_cm) || 0, dz = num(a.danger_cm), scale = Math.max(lvl, dz || 0, 60) * 1.25;
        return { frac: clamp(lvl / scale, 0, 1), dangerFrac: dz ? clamp(dz / scale, 0, 1) : null };
      }
      return { frac: clamp((num(a.fill) || 0) / 100, 0, 1) };
    }
    _svg(a, uid) {
      const m = this._model(a), f = this._frac(a);
      const col = LV_COL[a.contents] || LV_COL.water;
      if (m === "silo") return this._silo(f.frac, LV_COL.feed, uid);
      if (m === "bin") return this._bin(f.frac, LV_COL.waste, uid);
      if (m === "dam") return this._dam(f.frac, uid);
      if (m === "drain") return this._drain(f.frac, f.dangerFrac, a.rising, a.danger, uid);
      return this._tank(f.frac, col, uid);
    }
    _grad(uid, col) {
      return `<linearGradient id="gb${uid}" x1="0" x2="1"><stop offset="0" stop-color="#4a545d"/><stop offset=".5" stop-color="#2b323a"/><stop offset="1" stop-color="#4a545d"/></linearGradient>
        <linearGradient id="gf${uid}" x1="0" x2="1"><stop offset="0" stop-color="${col[1]}"/><stop offset=".5" stop-color="${col[0]}"/><stop offset="1" stop-color="${col[1]}"/></linearGradient>`;
    }
    _tank(frac, col, uid) {
      const y0 = 26, y1 = 140, fy = y1 - (y1 - y0) * frac;
      return svgNS(`<svg width="100" height="150" viewBox="0 0 104 150"><defs>${this._grad(uid, col)}</defs>
        <rect x="18" y="26" width="68" height="114" rx="10" fill="url(#gb${uid})" stroke="#5c6670" stroke-width="1.5"/>
        <clipPath id="c${uid}"><rect x="20" y="28" width="64" height="110" rx="8"/></clipPath>
        <g clip-path="url(#c${uid})"><rect x="20" y="${fy}" width="64" height="${y1 - fy}" fill="url(#gf${uid})"/>
          <ellipse cx="52" cy="${fy}" rx="32" ry="4.5" fill="${col[2]}"/></g>
        <ellipse cx="52" cy="26" rx="34" ry="8" fill="#5c6670"/><ellipse cx="52" cy="26" rx="27" ry="5" fill="#1b2026"/>
        <rect x="48" y="14" width="8" height="12" rx="2" fill="#727d87"/><rect x="86" y="128" width="13" height="7" rx="1" fill="#5c6670"/></svg>`);
    }
    _silo(frac, col, uid) {
      const yTop = 46, yBot = 148, fy = yBot - (yBot - yTop) * frac, peak = Math.max(yTop, fy - 7);
      return svgNS(`<svg width="100" height="156" viewBox="0 0 104 156"><defs>${this._grad(uid, col)}</defs>
        <path d="M24 46 L52 14 L80 46 Z" fill="#3a434c" stroke="#5c6670" stroke-width="1.5"/>
        <rect x="24" y="46" width="56" height="74" fill="url(#gb${uid})" stroke="#5c6670" stroke-width="1.5"/>
        <path d="M24 120 L80 120 L64 148 L40 148 Z" fill="url(#gb${uid})" stroke="#5c6670" stroke-width="1.5"/>
        <clipPath id="c${uid}"><path d="M25 47 H79 V120 L63 147 H41 L25 120 Z"/></clipPath>
        <g clip-path="url(#c${uid})"><rect x="25" y="${fy}" width="54" height="${yBot - fy}" fill="url(#gf${uid})"/>
          <path d="M25 ${fy} Q52 ${peak} 79 ${fy} L79 ${fy + 6} L25 ${fy + 6} Z" fill="${col[2]}"/></g>
        <ellipse cx="52" cy="46" rx="28" ry="5" fill="#2b323a" opacity=".5"/>
        <rect x="48" y="9" width="8" height="7" rx="2" fill="#727d87"/>
        <path d="M40 148 L35 156 M64 148 L69 156" stroke="#5c6670" stroke-width="2"/></svg>`);
    }
    _dam(frac, uid) {
      const y0 = 50, y1 = 110, fy = y1 - (y1 - y0) * frac, col = LV_COL.water;
      return svgNS(`<svg width="150" height="150" viewBox="0 0 150 120"><defs>
        <linearGradient id="gf${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col[2]}"/><stop offset="1" stop-color="${col[1]}"/></linearGradient></defs>
        <path d="M0 120 V58 Q22 42 44 54 L44 120 Z" fill="#4a3b2e"/><path d="M150 120 V40 L120 40 L120 120 Z" fill="#4a3b2e"/>
        <path d="M44 120 V54 Q22 42 6 60 V120 Z" fill="#3a2f24"/>
        <rect x="8" y="${fy}" width="112" height="${y1 + 10 - fy}" fill="url(#gf${uid})"/>
        <line x1="8" y1="${fy}" x2="120" y2="${fy}" stroke="${col[2]}" stroke-width="2"/>
        <path d="M118 36 L140 36 L146 120 L120 120 Z" fill="#6b7680" stroke="#848f99" stroke-width="1.5"/>
        <path d="M118 36 L124 34 L146 118 L146 120 L140 120 Z" fill="#848f99" opacity=".5"/>
        <line x1="6" y1="50" x2="118" y2="50" stroke="#9aa4ad" stroke-width="1" stroke-dasharray="3 3"/>
        <text x="9" y="47" font-size="8" fill="#9aa4ad">full</text>
        <rect x="124" y="30" width="7" height="10" rx="2" fill="#9aa4ad"/></svg>`);
    }
    _drain(frac, dangerFrac, rising, over, uid) {
      const y0 = 36, y1 = 142, fy = y1 - (y1 - y0) * (frac || 0), col = over ? ["#b23b30", "#8a2c24", "#d6564a"] : LV_COL.water;
      const dy = dangerFrac != null ? y1 - (y1 - y0) * dangerFrac : null;
      return svgNS(`<svg width="100" height="152" viewBox="0 0 104 152"><defs>${this._grad(uid, col)}</defs>
        <rect x="6" y="26" width="92" height="10" fill="#4a3b2e"/>
        <g stroke="#6b7680" stroke-width="2"><path d="M26 26 V36 M38 26 V36 M50 26 V36 M62 26 V36 M74 26 V36"/></g>
        <rect x="30" y="36" width="44" height="106" fill="#191e24" stroke="#5c6670" stroke-width="1.5"/>
        <clipPath id="c${uid}"><rect x="31" y="37" width="42" height="104"/></clipPath>
        <g clip-path="url(#c${uid})"><rect x="31" y="${fy}" width="42" height="${y1 - fy}" fill="url(#gf${uid})"/>
          <rect x="31" y="${fy}" width="42" height="4" fill="${col[2]}"/></g>
        ${dy == null ? "" : `<line x1="28" y1="${dy}" x2="76" y2="${dy}" stroke="var(--ms-bad)" stroke-width="1.5" stroke-dasharray="4 3"/><text x="78" y="${dy + 3}" font-size="8" fill="var(--ms-bad)">danger</text>`}
        ${rising ? `<g stroke="var(--ms-warn)" stroke-width="2" fill="none" stroke-linecap="round"><path d="M52 ${fy - 6} V${fy - 18} M47 ${fy - 13} L52 ${fy - 18} L57 ${fy - 13}"/></g>` : ""}</svg>`);
    }
    _bin(frac, col, uid) {
      const y0 = 44, y1 = 132, fy = y1 - (y1 - y0) * frac;
      return svgNS(`<svg width="100" height="152" viewBox="0 0 104 152"><defs>${this._grad(uid, col)}</defs>
        <path d="M20 42 L84 42 L80 33 L24 33 Z" fill="#5c6670"/><rect x="49" y="26" width="6" height="9" rx="2" fill="#727d87"/>
        <path d="M24 44 L80 44 L74 132 L30 132 Z" fill="url(#gb${uid})" stroke="#5c6670" stroke-width="1.5"/>
        <clipPath id="c${uid}"><path d="M25 45 L79 45 L73.3 131 L30.7 131 Z"/></clipPath>
        <g clip-path="url(#c${uid})"><rect x="25" y="${fy}" width="54" height="${y1 - fy}" fill="url(#gf${uid})"/>
          <path d="M25 ${fy} Q40 ${fy - 7} 54 ${fy - 1} T79 ${fy - 2} L79 ${fy + 5} L25 ${fy + 5} Z" fill="${col[2]}"/></g>
        <path d="M24 44 L30 132 L30.7 131 L25 45 Z" fill="#1b2026" opacity=".4"/>
        <circle cx="35" cy="138" r="6" fill="#191e24" stroke="#5c6670"/><circle cx="69" cy="138" r="6" fill="#191e24" stroke="#5c6670"/></svg>`);
    }
    _verdict(a) {
      if (a.milesight_role === "flood") return a.danger ? ["bad", "flood risk"] : a.rising ? ["warn", "rising"] : ["ok", "normal"];
      const fill = num(a.fill);
      if (a.contents === "waste") return fill >= 90 ? ["bad", "collection due"] : fill >= 75 ? ["warn", "collection due"] : ["ok", "ok"];
      if (a.low) return [a.is_silo || a.contents === "feed" ? "bad" : "bad", a.is_silo ? "reorder" : "low"];
      return ["ok", "healthy"];
    }
    _readings(a) {
      if (a.milesight_role === "flood") {
        const lvl = num(a.level_cm), rate = num(a.rate_cm_h);
        return { big: lvl == null ? "—" : Math.round(lvl), unit: "cm",
          vol: a.rising && rate ? h("span", {}, [h("b", {}, "rising"), ` ${rate} cm/h`]) : "steady",
          sub: a.danger_cm ? `danger at ${a.danger_cm} cm` : "" };
      }
      const fill = num(a.fill), cap = num(a.capacity_l), contents = a.contents || "water";
      let vol = contents, sub = "";
      if (contents === "waste") { vol = "general waste"; sub = fill >= 85 ? "collection due" : "filling"; }
      else if (a.is_silo || contents === "feed") {
        vol = num(a.mass_t) != null ? h("span", {}, [h("b", {}, `${a.mass_t} t`), " stored"]) : "feed";
        sub = num(a.days_left) != null ? `~${a.days_left} days left` : "feed";
      } else if (contents === "dam") {
        vol = cap && cap >= 1e6 ? h("span", {}, [h("b", {}, `${(cap * fill / 100 / 1e6).toFixed(2)} ML`), ` of ${(cap / 1e6).toFixed(1)}`])
          : (cap ? h("span", {}, [h("b", {}, `${Math.round(cap * fill / 100)} L`), ` of ${cap}`]) : "water");
        sub = num(a.days_left) != null ? `~${a.days_left} days` : "water";
      } else {
        vol = cap ? h("span", {}, [h("b", {}, `${Math.round(cap * fill / 100).toLocaleString()} L`), ` of ${cap.toLocaleString()}`]) : contents;
        sub = num(a.days_left) != null ? `~${a.days_left} days at this use` : contents;
      }
      return { big: fill == null ? "—" : Math.round(fill), unit: "%", vol, sub };
    }
    _reading(a) {
      return a.milesight_role === "flood"
        ? { key: "water_level", label: "Water level", unit: "cm" }
        : { key: "tank_fill", label: "Fill", unit: "%" };
    }
    _block(st, i) {
      const a = st.attributes, [tone, chip] = this._verdict(a), r = this._readings(a);
      const rk = this._reading(a), over = limitOver(a, rk.key);
      const head = h("div", { class: "lhd" }, [
        h("div", { class: "lhn" }, [esc(a.device || "Level"), h("small", {},
          (a.model || "") + (a.area ? (a.model ? " · " : "") + esc(a.area) : ""))]),
        h("span", { class: "ldot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const body = h("div", { class: "lbody" }, [
        h("div", { class: "lmodel" }, [this._svg(a, i)]),
        h("div", { class: "lread" }, [
          h("div", { class: "lpct" + (over ? " over" : "") }, [String(r.big), h("small", {}, r.unit)]),
          h("div", { class: "lvol" }, r.vol),
          r.sub ? h("div", { class: "lsub" }, r.sub) : null,
          h("span", { class: "lchip " + tone }, "● " + chip),
        ]),
      ]);
      const editing = !!a.deveui && this._ledit === a.deveui;
      return h("div", { class: "lblock" }, [head, body,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, [rk], a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .lpct.over{color:var(--ms-bad)}
        .lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin-top:6px}
        .lblock{border:1px solid var(--ms-line);border-radius:12px;padding:11px 13px}
        .lhd{display:flex;align-items:center;gap:9px}
        .lhn{flex:1 1 auto;min-width:0;font-size:13.5px;font-weight:650;line-height:1.1}
        .lhn small{display:block;font-size:11px;color:var(--ms-ink2);font-weight:400;margin-top:1px}
        .ldot{font-size:10.5px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:4px}
        .ldot i{width:6px;height:6px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .lbody{display:flex;align-items:center;gap:12px;margin-top:6px}
        .lmodel{flex:0 0 auto;display:flex;align-items:center;justify-content:center}
        .lmodel svg{width:72px;height:auto}
        .lread{flex:1 1 auto;min-width:0}
        .lpct{font-size:27px;font-weight:720;line-height:1} .lpct small{font-size:13px;color:var(--ms-ink2);font-weight:600;margin-left:2px}
        .lvol{font-size:12px;color:var(--ms-ink);margin-top:3px} .lvol b{font-weight:650}
        .lsub{font-size:11px;color:var(--ms-ink2);margin-top:4px}
        .lchip{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;margin-top:8px}
        .lchip.ok{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .lchip.warn{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .lchip.bad{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "title", style: { marginBottom: "4px" } }, "Levels"),
        h("div", { class: "lgrid" }, items.map((st, i) => this._block(st, i))),
      ]));
    }
  }

  // ================================================================ soil probe (CWT 7-in-1 THCPH-S)
  // Self-discovers the "soil" role sensors and shows moisture + soil profile, pH scale and N·P·K bars.
  // Each value's text is coloured by its band: red when high, amber when low (grey/normal in range).
  class SoilCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "soil") out.push(S[id]); }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _cls(a, key) { const s = (a.status || {})[key]; return s === "high" ? " hi" : s === "low" ? " lo" : ""; }
    _profile(moist) {
      const m = clamp((num(moist) || 0) / 100, 0, 1), satTop = 1 - m;   // wet fraction from the bottom
      return svgNS(`<svg width="66" height="78" viewBox="0 0 92 104">
        <g stroke="#43a047" stroke-width="2.5" fill="none" stroke-linecap="round"><path d="M46 30 V16"/><path d="M46 22 q-7 -2 -9 -9 q8 0 9 7"/><path d="M46 20 q7 -2 9 -9 q-8 0 -9 7"/></g>
        <rect x="10" y="32" width="72" height="66" rx="4" fill="#5b4631"/>
        <defs><linearGradient id="soil${(num(moist) || 0) | 0}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b4631" stop-opacity="0"/><stop offset="${satTop}" stop-color="#5b4631" stop-opacity="0"/><stop offset="${satTop}" stop-color="#3b6b86" stop-opacity=".55"/><stop offset="1" stop-color="#2f6f8f" stop-opacity=".7"/></linearGradient></defs>
        <rect x="10" y="32" width="72" height="66" rx="4" fill="url(#soil${(num(moist) || 0) | 0})"/>
        <g fill="#6b5640"><circle cx="24" cy="46" r="1.5"/><circle cx="60" cy="52" r="1.5"/><circle cx="40" cy="70" r="1.5"/><circle cx="70" cy="80" r="1.5"/><circle cx="20" cy="84" r="1.5"/></g>
        <rect x="43" y="26" width="6" height="40" rx="2" fill="#9aa4ad"/>
        <g stroke="#c4ccd3" stroke-width="2.5" stroke-linecap="round"><path d="M46 66 V88"/><path d="M41 64 V82"/><path d="M51 64 V82"/></g></svg>`);
    }
    _nrow(label, abbr, key, val, pct, cls, a) {
      return h("div", { class: "nrow" }, [h("span", { class: "nl" }, [h("b", {}, label), ` (${abbr})`]),
        h("span", { class: "nt" }, [val == null ? null : h("i", { class: cls, style: { width: Math.round(pct) + "%" } })]),
        h("span", { class: "nv" + this._cls(a, key) }, val == null ? "—" : [String(Math.round(val)), h("small", {}, " mg/kg")])]);
    }
    _tile(val, unit, label, cls) {
      return h("div", { class: "stile" }, [h("div", { class: "v" + cls }, val == null ? "—" : [String(val), h("small", {}, " " + unit)]),
        h("div", { class: "k" }, label)]);
    }
    _block(st) {
      const a = st.attributes, ph = num(a.ph), moist = num(a.moisture), temp = num(a.temperature), ec = num(a.ec);
      const head = h("div", { class: "shd" }, [
        h("div", { class: "sic" }, [h("ha-icon", { icon: "mdi:sprout" })]),
        h("div", { class: "shl" }, [esc(a.device || "Soil"), h("small", {}, (a.model || "THCPH-S") + (a.area ? " · " + esc(a.area) : ""))]),
        h("span", { class: "sdot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const hero = h("div", { class: "shero" }, [
        h("div", { class: "sprof" }, [this._profile(moist)]),
        h("div", { class: "sbig" }, [h("div", { class: "mv" + this._cls(a, "moisture") + (limitOver(a, "soil_moisture") ? " over" : "") }, [moist == null ? "—" : String(Math.round(moist)), h("small", {}, "%")]),
          h("div", { class: "ml" }, "soil moisture" + (a.moisture_label ? " · " + a.moisture_label : ""))]),
        h("div", { class: "stiles" }, [this._tile(temp == null ? null : temp.toFixed(1), "°C", "soil temp", ""),
          this._tile(ec == null ? null : Math.round(ec), "µS/cm", "conductivity", this._cls(a, "ec"))]),
      ]);
      const phMk = ph == null ? null : h("div", { class: "phbar" }, [h("div", { class: "phmk", style: { left: clamp((ph - 3) / 6 * 100, 0, 100) + "%" } })]);
      const phRow = ph == null ? null : h("div", {}, [h("p", { class: "ssec" }, "Acidity"),
        h("div", { class: "phrow" }, [h("span", { class: "phv" + this._cls(a, "ph") }, `pH ${ph}`),
          phMk, h("span", { class: "phlab" }, a.ph_label || "")])]);
      const hasNpk = num(a.nitrogen) != null || num(a.phosphorus) != null || num(a.potassium) != null;
      const npk = !hasNpk ? null : h("div", {}, [h("p", { class: "ssec" }, "Nutrients (N–P–K)"), h("div", { class: "npk" }, [
        this._nrow("Nitrogen", "N", "nitrogen", num(a.nitrogen), clamp((num(a.nitrogen) || 0) / 200 * 100, 0, 100), "fill-n", a),
        this._nrow("Phosphorus", "P", "phosphorus", num(a.phosphorus), clamp((num(a.phosphorus) || 0) / 100 * 100, 0, 100), "fill-p", a),
        this._nrow("Potassium", "K", "potassium", num(a.potassium), clamp((num(a.potassium) || 0) / 400 * 100, 0, 100), "fill-k", a),
      ])]);
      const hasRow2 = num(a.salinity) != null || num(a.tds) != null;
      const row2 = !hasRow2 ? null : h("div", { class: "srow2" }, [
        h("div", { class: "stile", style: { flex: "1" } }, [h("div", { class: "v" + this._cls(a, "salinity") }, num(a.salinity) == null ? "—" : [String(Math.round(num(a.salinity))), h("small", {}, " mg/L")]), h("div", { class: "k" }, "salinity")]),
        h("div", { class: "stile", style: { flex: "1" } }, [h("div", { class: "v" + this._cls(a, "tds") }, num(a.tds) == null ? "—" : [String(Math.round(num(a.tds))), h("small", {}, " mg/L")]), h("div", { class: "k" }, "TDS")]),
      ]);
      const editing = !!a.deveui && this._ledit === a.deveui;
      const SOIL_META = { moisture: ["Soil moisture", "%"], temperature: ["Soil temp", "°C"], ec: ["Conductivity", "µS/cm"],
        ph: ["pH", ""], nitrogen: ["Nitrogen (N)", "mg/kg"], phosphorus: ["Phosphorus (P)", "mg/kg"],
        potassium: ["Potassium (K)", "mg/kg"], salinity: ["Salinity", "mg/L"], tds: ["TDS", "mg/L"] };
      const readings = Object.keys(SOIL_META).filter((k) => num(a[k]) != null)
        .map((k) => ({ key: "soil_" + k, label: SOIL_META[k][0], unit: SOIL_META[k][1] }));
      return h("div", { class: "sblock" }, [head, hero, phRow, npk, row2,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, readings, a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .mv.over{color:var(--ms-bad)!important}
        .sblock{padding:2px 0} .sblock + .sblock{margin-top:8px;padding-top:16px;border-top:1px solid var(--ms-line)}
        .shd{display:flex;align-items:center;gap:9px}
        .sic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .sic ha-icon{--mdc-icon-size:19px}
        .shl{flex:1 1 auto;min-width:0;font-size:14.5px;font-weight:650;line-height:1.1}
        .shl small{display:block;font-size:11.5px;color:var(--ms-ink2);font-weight:400;margin-top:1px}
        .sdot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:4px}
        .sdot i{width:6px;height:6px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .shero{display:flex;align-items:center;gap:12px;margin-top:9px;flex-wrap:wrap}
        .sprof{flex:0 0 auto}
        .sbig .mv{font-size:30px;font-weight:720;line-height:1} .sbig .mv small{font-size:14px;color:var(--ms-ink2);font-weight:600}
        .sbig .ml{font-size:12px;color:var(--ms-ink2);margin-top:2px}
        .stiles{display:flex;gap:8px;margin-left:auto}
        .stile{border:1px solid var(--ms-line);border-radius:10px;padding:7px 10px;text-align:center;min-width:64px}
        .stile .v{font-size:14px;font-weight:650} .stile .v small{font-size:10px;color:var(--ms-ink2);font-weight:500}
        .stile .k{font-size:10px;color:var(--ms-ink2);margin-top:2px}
        .ssec{font-size:10px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);font-weight:700;margin:11px 0 7px}
        .phrow{display:flex;align-items:center;gap:10px}
        .phv{font-size:14px;font-weight:650;flex:0 0 auto} .phlab{font-size:11.5px;color:var(--ms-ink2);flex:0 0 auto}
        .phbar{flex:1 1 auto;height:9px;border-radius:5px;position:relative;background:linear-gradient(90deg,#db4437,#fb8c00,#43a047 45% 60%,#4aa3ff,#8e7cc3)}
        .phmk{position:absolute;top:-4px;width:2px;height:17px;background:var(--ms-ink);border-radius:2px;box-shadow:0 0 0 2px var(--ms-surface)}
        .npk{display:flex;flex-direction:column;gap:9px}
        .nrow{display:flex;align-items:center;gap:10px}
        .nrow .nl{flex:0 0 106px;font-size:12.5px;color:var(--ms-ink2)} .nrow .nl b{color:var(--ms-ink);font-weight:600}
        .nrow .nt{flex:1 1 auto;height:8px;border-radius:5px;background:color-mix(in srgb,var(--ms-ink) 9%,transparent);overflow:hidden}
        .nrow .nt>i{display:block;height:100%;border-radius:5px}
        .nrow .nv{flex:0 0 76px;text-align:right;font-size:12.5px;font-variant-numeric:tabular-nums} .nrow .nv small{color:var(--ms-ink2);font-size:10.5px}
        .fill-n{background:var(--ms-good)} .fill-p{background:#fb8c00} .fill-k{background:#8e7cc3}
        .srow2{display:flex;gap:9px;margin-top:11px}
        .v.hi,.nv.hi,.phv.hi,.mv.hi{color:var(--ms-bad)} .v.lo,.nv.lo,.phv.lo,.mv.lo{color:var(--ms-warn)}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "4px" } }, "Soil"),
        ...items.map((st) => this._block(st))]));
    }
  }

  // ================================================================ liquid level (WoMaster WS101LL)
  class LiquidLevelCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "liquid_level") out.push(S[id]); }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _shaft(pct) {
      const f = clamp((num(pct) || 0) / 100, 0, 1), y0 = 29, y1 = 143, fy = y1 - (y1 - y0) * f;
      return svgNS(`<svg width="88" height="150" viewBox="0 0 92 150"><defs><linearGradient id="llw" x1="0" x2="1"><stop offset="0" stop-color="#2378ab"/><stop offset=".5" stop-color="#2f9fe0"/><stop offset="1" stop-color="#2378ab"/></linearGradient></defs>
        <rect x="4" y="20" width="84" height="8" fill="#4a3b2e"/><rect x="38" y="10" width="16" height="12" rx="2" fill="#6b7680"/>
        <rect x="22" y="28" width="48" height="116" fill="#20262c" stroke="#525c66" stroke-width="1.5"/>
        <clipPath id="llc"><rect x="23" y="29" width="46" height="114"/></clipPath>
        <g clip-path="url(#llc)"><rect x="23" y="${fy}" width="46" height="${y1 - fy}" fill="url(#llw)"/><rect x="23" y="${fy}" width="46" height="4" fill="#5cc0f5"/></g>
        <g stroke="#6b7680" stroke-width="1"><path d="M70 29 h6 M70 86 h4 M70 143 h6"/></g>
        <line x1="46" y1="22" x2="46" y2="${fy}" stroke="#6b7680" stroke-width="1" stroke-dasharray="2 3"/></svg>`);
    }
    _block(st) {
      const a = st.attributes, lvl = num(a.level_mm), rng = num(a.range_mm), pct = num(a.pct), rate = num(a.rate_mm_h);
      const head = h("div", { class: "lgh" }, [
        h("div", { class: "lgic" }, [h("ha-icon", { icon: "mdi:cup-water" })]),
        h("div", { class: "lghl" }, [esc(a.device || "Liquid level"), h("small", {}, "WS101LL" + (a.area ? " · " + esc(a.area) : ""))]),
        h("span", { class: "lgdot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const body = h("div", { class: "lgbody" }, [
        h("div", {}, [this._shaft(pct)]),
        h("div", { class: "lgread" }, [
          h("div", { class: "lgv" + (limitOver(a, "liquid_level") ? " over" : "") }, [lvl == null ? "—" : lvl.toLocaleString(), h("small", {}, " mm")]),
          h("div", { class: "lgsub" }, pct == null ? (rng ? `of ${rng} mm` : "") : [h("b", {}, `${pct}%`), rng ? ` of ${(rng / 1000).toFixed(rng % 1000 ? 2 : 1)} m` : ""]),
          h("div", { class: "lgtr" }, a.trend === "rising" ? [h("b", {}, "rising"), rate ? ` +${rate} mm/h` : ""]
            : a.trend === "falling" ? [h("b", {}, "falling"), rate ? ` ${rate} mm/h` : ""] : "steady"),
        ]),
      ]);
      const editing = !!a.deveui && this._ledit === a.deveui;
      return h("div", { class: "lgblock" }, [head, body,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, [{ key: "liquid_level", label: "Level", unit: "mm" }], a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .lgv.over{color:var(--ms-bad)!important}
        .lggrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin-top:6px}
        .lgblock{border:1px solid var(--ms-line);border-radius:12px;padding:11px 13px}
        .lgh{display:flex;align-items:center;gap:9px}
        .lgic{flex:0 0 auto;width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .lgic ha-icon{--mdc-icon-size:17px}
        .lghl{flex:1 1 auto;min-width:0;font-size:13.5px;font-weight:650;line-height:1.1}
        .lghl small{display:block;font-size:11px;color:var(--ms-ink2);font-weight:400;margin-top:1px}
        .lgdot{font-size:10.5px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:4px}
        .lgdot i{width:6px;height:6px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .lgbody{display:flex;align-items:center;gap:12px;margin-top:8px}
        .lgbody svg{width:64px;height:auto}
        .lgread .lgv{font-size:28px;font-weight:720;line-height:1} .lgread .lgv small{font-size:13px;color:var(--ms-ink2);font-weight:600}
        .lgread .lgsub{font-size:12px;color:var(--ms-ink);margin-top:3px} .lgread .lgsub b{font-weight:650}
        .lgread .lgtr{font-size:11px;color:var(--ms-ink2);margin-top:6px} .lgread .lgtr b{color:var(--ms-ink);font-weight:600}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "4px" } }, "Liquid level"),
        h("div", { class: "lggrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ AM air-quality monitor (AM103/107, AM307/308, AM319)
  // Self-discovers the "air_monitor" role sensors. One card per AM device: a chip for every property the model
  // measures (temperature, humidity, CO₂, PM2.5/PM10, TVOC, HCHO, O₃, pressure, light), and below them the trend
  // for the selected property — the existing trendline card, re-pointed when a chip is clicked. A chip (and the
  // trend) flags red / amber when a reading is over / under its limit. Default selection: CO₂, else the first.
  function _airFmt(v, unit) {
    if (v == null) return "—";
    const n = Number(v);
    const s = Math.abs(n) >= 100 ? String(Math.round(n)) : Math.abs(n) >= 10 ? n.toFixed(1) : (+n.toFixed(2)).toString();
    return unit ? [s, h("small", {}, " " + unit)] : s;
  }
  class AMAirCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) {
        const st = S[id], a = st.attributes;
        if (a && a.milesight_role === "air_monitor" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); }
      }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const m of (st.attributes.metrics || [])) if (m.entity_id) ids.push(m.entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;   // keep the embedded trends live
      const sig = this._sig();
      if (sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _selKey(roleId, a) {
      const metrics = a.metrics || [];
      let s = (this._sel && this._sel[roleId]) || null;
      if (!s) { try { s = localStorage.getItem("msAirMetric:" + roleId); } catch (e) { /* private */ } }
      if (s && metrics.some((m) => m.key === s)) return s;
      const prim = metrics.find((m) => m.key === a.primary) || metrics.find((m) => m.entity_id) || metrics[0];
      return prim ? prim.key : null;
    }
    _pick(roleId, key) {
      this._sel = this._sel || {}; this._sel[roleId] = key;
      try { localStorage.setItem("msAirMetric:" + roleId, key); } catch (e) { /* private */ }
      this._render();
    }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, metrics = a.metrics || [];
      const selKey = this._selKey(roleId, a);
      const sel = metrics.find((m) => m.key === selKey) || metrics[0];
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:air-filter" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Air quality")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const chips = h("div", { class: "achips" }, metrics.map((m) => h("div", {
        class: "achip" + (m.key === selKey ? " sel" : "") + (limitOver(a, m.key) ? " over" : ""), onclick: () => this._pick(roleId, m.key),
      }, [
        m.status === "high" ? h("span", { class: "abadge hi" }, "HIGH") : m.status === "low" ? h("span", { class: "abadge lo" }, "LOW") : null,
        h("div", { class: "achl" }, [h("ha-icon", { class: "aci", icon: m.icon }), m.label]),
        h("div", { class: "achv" + (m.status === "high" ? " hi" : m.status === "low" ? " lo" : "") }, _airFmt(m.value, m.unit)),
      ])));
      // the trend for the selected metric: the existing trendline card, re-pointed on selection
      let trend;
      if (sel && sel.entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        const cfgSig = sel.entity_id;
        if (el.__cfgSig !== cfgSig) {
          el.setConfig({ entity: sel.entity_id, name: sel.label, sub: a.model, unit: sel.unit,
            color: sel.color, max: sel.limit_high != null ? sel.limit_high : undefined,
            min: sel.limit_low != null ? sel.limit_low : undefined });
          el.__cfgSig = cfgSig;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "atrend" }, [el]);
      } else {
        trend = h("div", { class: "atrend muted", style: { fontSize: "12px", padding: "14px 2px" } },
          "History for this reading isn't available yet.");
      }
      const mold = moldBadge(a);
      const editing = !!a.deveui && this._ledit === a.deveui;
      const readings = metrics.map((m) => ({ key: m.key, label: m.label, unit: m.unit }));
      return h("div", { class: "ablock" }, [head, mold ? h("div", { style: { margin: "10px 0 2px" } }, mold) : null, chips, trend,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, readings, a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .achip.over{border-color:var(--ms-bad)!important;animation:mslimitpulse 2.2s ease-in-out infinite}
        .achips{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;margin:13px 0 2px}
        .achip{border:1px solid var(--ms-line);border-radius:11px;padding:8px 10px;cursor:pointer;position:relative;transition:.12s}
        .achip:hover{border-color:color-mix(in srgb,var(--ms-ink) 25%,transparent)}
        .achip.sel{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 10%,transparent);box-shadow:inset 0 0 0 1px var(--ms-accent)}
        .achl{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--ms-ink2);min-width:0}
        .achl .aci{--mdc-icon-size:14px;flex:0 0 auto;color:var(--ms-ink2)}
        .achv{font-size:18px;font-weight:720;color:var(--ms-ink);margin-top:5px;line-height:1;font-variant-numeric:tabular-nums}
        .achv small{font-size:10.5px;color:var(--ms-ink2);font-weight:600}
        .achv.hi{color:var(--ms-bad)} .achv.lo{color:var(--ms-warn)}
        .abadge{position:absolute;top:8px;right:9px;font-size:9px;font-weight:800;letter-spacing:.03em}
        .abadge.hi{color:var(--ms-bad)} .abadge.lo{color:var(--ms-warn)}
        .atrend{margin-top:10px;padding-top:4px;border-top:1px solid var(--ms-line)}
        .atrend milesight-trendline-card{display:block}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      // drop cached sub-cards for devices that disappeared
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "title", style: { marginBottom: "6px" } }, "Air quality"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st))),
      ]));
    }
  }

  // ================================================================ UC controller sensors (AM-style, no RS485)
  // Self-discovers the "controller" role (UC300 / UC50x / UC11xx). One card per device, modelled on the air-quality
  // card: every analog reading (PT100 temperatures, 4-20 mA / 0-10 V inputs) and pulse counter is a chip; tap one and
  // the trendline below switches to it. Digital inputs / relay outputs show as a live state strip. RS485 / Modbus
  // channels are deliberately left out — they have their own named entities and the Controller card.
  class UCSensorCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = (this._hass && this._hass.states) || {}, out = [];
      for (const id in S) {
        const st = S[id], a = st.attributes;
        if (a && a.milesight_role === "controller" && scopeMatch(this._cfg || {}, a)) {
          if (!st.entity_id) st.entity_id = id; out.push(st);
        }
      }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    // the trendable properties: analog metrics (PT100 / mA / V) + pulse counters, each with a resolvable entity
    _props(a) {
      const metrics = (a.metrics || []).map((m) => ({ ...m, kind: "metric" }));
      const counters = (a.counters || []).map((c) => ({
        ...c, kind: "counter", unit: c.unit || "", icon: c.icon || "mdi:counter", color: c.color || "#56d4dd" }));
      return metrics.concat(counters).filter((p) => p.entity_id);
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const p of this._props(st.attributes)) ids.push(p.entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;    // keep the embedded trend live
      const sig = this._sig();
      if (sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _selKey(roleId, props, primary) {
      let s = (this._sel && this._sel[roleId]) || null;
      if (!s) { try { s = localStorage.getItem("msUcMetric:" + roleId); } catch (e) { /* private */ } }
      if (s && props.some((p) => p.key === s)) return s;
      const prim = props.find((p) => p.key === primary) || props[0];
      return prim ? prim.key : null;
    }
    _toggle(entityId, on) {                                // manual override of a relay output (DO1 / DO2 …)
      if (!this._hass || !entityId) return;
      this._hass.callService("switch", on ? "turn_off" : "turn_on", { entity_id: entityId });
    }
    _pick(roleId, key) {
      this._sel = this._sel || {}; this._sel[roleId] = key;
      try { localStorage.setItem("msUcMetric:" + roleId, key); } catch (e) { /* private */ }
      this._render();
    }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, props = this._props(a);
      const head = h("div", { class: "uhd" }, [
        h("div", { class: "uic" }, [h("ha-icon", { icon: "mdi:developer-board" })]),
        h("div", { class: "uhl" }, [h("div", { class: "uhn" }, esc(a.device || "Controller")),
          h("div", { class: "uhs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "udot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      // digital inputs (read-only) + relay outputs (tap to toggle) as a compact live strip
      const inputs = a.inputs || [], outputs = a.outputs || [];
      const inPill = (c) => h("div", { class: "uiopill" + (c.on ? " on" : "") }, [h("i", {}), esc(c.label || c.name || c.key)]);
      const outPill = (c) => h("div", {
        class: "uiopill out" + (c.on ? " on" : "") + (c.entity_id ? " ctl" : ""),
        title: c.entity_id ? "Tap to switch " + (c.on ? "off" : "on") : "read-only",
        onclick: c.entity_id ? (() => this._toggle(c.entity_id, c.on)) : null,
      }, [h("i", {}), esc(c.label || c.name || c.key),
        c.entity_id ? h("ha-icon", { class: "uioswitch", icon: c.on ? "mdi:toggle-switch" : "mdi:toggle-switch-off-outline" }) : null]);
      const strip = (inputs.length || outputs.length)
        ? h("div", { class: "uio" }, [...inputs.map(inPill), ...outputs.map(outPill)]) : null;
      const editing = !!a.deveui && this._ledit === a.deveui;
      const editorEls = editing ? [
        this._lmsg ? h("div", { class: "lmsg" }, this._lmsg) : null,
        limitEditor(this, a.deveui, props.map((p) => ({ key: p.key, label: p.label || p.name || p.key, unit: p.unit })), a.limits || null),
      ].filter(Boolean) : [];
      if (!props.length) {
        return h("div", { class: "ublock" }, [head, strip,
          h("div", { class: "umuted" }, "No analog readings or counters on this controller yet.")].concat(editorEls));
      }
      const selKey = this._selKey(roleId, props, a.primary);
      const sel = props.find((p) => p.key === selKey) || props[0];
      const chips = h("div", { class: "uchips" }, props.map((p) => h("div", {
        class: "uchip" + (p.key === selKey ? " sel" : "") + (limitOver(a, p.key) ? " over" : ""), onclick: () => this._pick(roleId, p.key),
      }, [
        h("div", { class: "uchl" }, [h("ha-icon", { class: "uci", icon: p.icon || "mdi:sine-wave" }), esc(p.label || p.name || p.key)]),
        h("div", { class: "uchv" }, _airFmt(p.value, p.unit)),
      ])));
      let trend;
      if (sel && sel.entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        if (el.__cfgSig !== sel.entity_id) {
          el.setConfig({ entity: sel.entity_id, name: sel.label || sel.name, sub: a.model, unit: sel.unit, color: sel.color });
          el.__cfgSig = sel.entity_id;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "utrend" }, [el]);
      } else {
        trend = h("div", { class: "utrend umuted" }, "History for this reading isn't available yet.");
      }
      return h("div", { class: "ublock" }, [head, strip, chips, trend].concat(editorEls));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .uchip.over{border-color:var(--ms-bad)!important;animation:mslimitpulse 2.2s ease-in-out infinite} .uchip.over .uchv{color:var(--ms-bad)}
        .ugrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px;margin-top:2px}
        .ublock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .uhd{display:flex;align-items:center;gap:11px}
        .uic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .uic ha-icon{--mdc-icon-size:19px}
        .uhl{flex:1 1 auto;min-width:0} .uhn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .uhs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .udot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .udot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .uio{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 2px}
        .uiopill{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--ms-ink2);border:1px solid var(--ms-line);border-radius:999px;padding:3px 9px}
        .uiopill i{width:7px;height:7px;border-radius:50%;background:var(--ms-ink2);display:inline-block}
        .uiopill.on{color:var(--ms-ink);border-color:color-mix(in srgb,var(--ms-good) 55%,var(--ms-line))}
        .uiopill.on i{background:var(--ms-good)}
        .uiopill.out.ctl{cursor:pointer;transition:.12s;padding-right:6px}
        .uiopill.out.ctl:hover{border-color:color-mix(in srgb,var(--ms-accent) 60%,var(--ms-line))}
        .uiopill .uioswitch{--mdc-icon-size:17px;color:var(--ms-ink2);margin-left:1px}
        .uiopill.on .uioswitch{color:var(--ms-good)}
        .uchips{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin:13px 0 2px}
        .uchip{border:1px solid var(--ms-line);border-radius:11px;padding:8px 10px;cursor:pointer;transition:.12s}
        .uchip:hover{border-color:color-mix(in srgb,var(--ms-ink) 25%,transparent)}
        .uchip.sel{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 10%,transparent);box-shadow:inset 0 0 0 1px var(--ms-accent)}
        .uchl{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--ms-ink2);min-width:0}
        .uchl .uci{--mdc-icon-size:14px;flex:0 0 auto;color:var(--ms-ink2)}
        .uchv{font-size:18px;font-weight:720;color:var(--ms-ink);margin-top:5px;line-height:1;font-variant-numeric:tabular-nums}
        .uchv small{font-size:10.5px;color:var(--ms-ink2);font-weight:600}
        .umuted{font-size:12px;color:var(--ms-ink2);padding:14px 2px}
        .utrend{margin-top:10px;padding-top:4px;border-top:1px solid var(--ms-line)}
        .utrend milesight-trendline-card{display:block}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [
        this._cfg.title !== false ? h("p", { class: "title", style: { marginBottom: "6px" } }, esc(this._cfg.title || "Controller readings")) : null,
        h("div", { class: "ugrid" }, items.map((st) => this._block(st))),
      ]));
    }
  }

  // ================================================================ growth monitor (overhead distance → height)
  // Self-discovers the "growth" role (an EM500-UDL / EM400-MUD over a crop canopy or a flock). One card per device:
  // the current height (mount − distance), the recent + lifetime growth rate, a rising height trend, mount / distance
  // / age / total-growth stats, an optional projection to a target, and a "New crop / flock" reset.
  class GrowthCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = (this._hass && this._hass.states) || {}, out = [];
      for (const id in S) {
        const st = S[id], a = st.attributes;
        if (a && a.milesight_role === "growth" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); }
      }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); if (st.attributes.height_entity_id) ids.push(st.attributes.height_entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig();
      if (sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _reset(a) {
      if (!this._hass || !a.reset_entity_id) return;
      if (!confirm("Start a new " + (a.kind === "flock" ? "flock" : "crop") + "? This clears the growth history and restarts the age at day 0.")) return;
      this._hass.callService("button", "press", { entity_id: a.reset_entity_id });
    }
    _fmt(v, u) { return (v == null) ? "—" : [String(v), u ? h("small", {}, " " + u) : null]; }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, flock = a.kind === "flock";
      const rate = a.rate_cm_day, up = rate != null && rate >= 0;
      const head = h("div", { class: "ghd" }, [
        h("div", { class: "gic" + (flock ? " flock" : " crop") }, [h("ha-icon", { icon: flock ? "mdi:bird" : "mdi:sprout-outline" })]),
        h("div", { class: "ghl" }, [h("div", { class: "ghn" }, esc(a.device || "Growth")),
          h("div", { class: "ghs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        a.reset_entity_id ? h("button", { class: "grst", title: "New crop / flock", onclick: () => this._reset(a) },
          [h("ha-icon", { icon: "mdi:restart" })]) : null,
        h("span", { class: "gdot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const hover = limitOver(a, "growth");
      const big = h("div", { class: "gbig" }, [
        h("div", {}, [h("div", { class: "glab" }, flock ? "Flock height (daily median)" : "Canopy height"),
          h("div", { class: "gvrow" }, [h("span", { class: "gv" + (hover ? " over" : "") }, a.height_cm == null ? "—" : String(a.height_cm)),
            h("span", { class: "gu" }, "cm")])]),
        rate == null ? null : h("span", { class: "grate" + (up ? "" : " dn") },
          [h("span", { class: "gar" }, up ? "▲" : "▼"), " " + (up ? "+" : "") + rate + " cm/day"]),
      ]);
      let trend;
      if (a.height_entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        if (el.__cfgSig !== a.height_entity_id) {
          el.setConfig({ entity: a.height_entity_id, name: flock ? "Flock height" : "Canopy height", sub: a.model,
            unit: "cm", color: flock ? "#f0a65c" : "#8bd450", max: a.target_cm != null ? a.target_cm : undefined });
          el.__cfgSig = a.height_entity_id;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "gtrend" }, [el]);
      } else { trend = null; }
      const stats = h("div", { class: "gstats" }, [
        h("div", { class: "gst" }, [h("div", { class: "gsl" }, "Mount"), h("div", { class: "gsv" }, this._fmt(a.mount_mm == null ? null : (a.mount_mm / 1000).toFixed(2), "m"))]),
        h("div", { class: "gst" }, [h("div", { class: "gsl" }, "Distance"), h("div", { class: "gsv" }, this._fmt(a.distance_mm == null ? null : Math.round(a.distance_mm / 10), "cm"))]),
        h("div", { class: "gst" }, [h("div", { class: "gsl" }, flock ? "Age" : "Days"), h("div", { class: "gsv" }, this._fmt(a.days, "d"))]),
        h("div", { class: "gst" }, [h("div", { class: "gsl" }, "Total growth"), h("div", { class: "gsv" }, this._fmt(a.total_cm == null ? null : (a.total_cm >= 0 ? "+" : "") + a.total_cm, "cm"))]),
      ]);
      const foot = [];
      if (a.rate_cm_day_life != null) foot.push(h("span", { class: "gfoot" }, [h("b", {}, (a.rate_cm_day_life >= 0 ? "+" : "") + a.rate_cm_day_life + " cm/day"), " lifetime average"]));
      if (a.to_target_days != null && a.target_cm != null) foot.push(h("span", { class: "gfoot" }, [h("span", { class: "gpill" + (flock ? " flock" : "") }, (a.target_cm) + " cm target"), " reaches it in about ", h("b", {}, a.to_target_days + " days")]));
      const editing = !!a.deveui && this._ledit === a.deveui;
      return h("div", { class: "gblock" }, [head, big, trend, stats, foot.length ? h("div", { class: "gfr" }, foot) : null,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, [{ key: "growth", label: flock ? "Flock height" : "Canopy height", unit: "cm" }], a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .gv.over{color:var(--ms-bad)}
        .ggrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px;margin-top:2px}
        .gblock{border:1px solid var(--ms-line);border-radius:16px;padding:15px 16px}
        .ghd{display:flex;align-items:center;gap:11px}
        .gic{flex:0 0 auto;width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center}
        .gic.crop{background:color-mix(in srgb,#8bd450 20%,transparent);color:#8bd450}
        .gic.flock{background:color-mix(in srgb,#f0a65c 20%,transparent);color:#f0a65c}
        .gic ha-icon{--mdc-icon-size:20px}
        .ghl{flex:1 1 auto;min-width:0} .ghn{font-size:14.5px;font-weight:650;line-height:1.1}
        .ghs{font-size:11.5px;color:var(--ms-ink2);margin-top:2px}
        .grst{flex:0 0 auto;background:none;border:1px solid var(--ms-line);border-radius:9px;color:var(--ms-ink2);cursor:pointer;width:30px;height:30px;display:flex;align-items:center;justify-content:center}
        .grst:hover{color:var(--ms-ink);border-color:color-mix(in srgb,var(--ms-ink) 30%,transparent)}
        .grst ha-icon{--mdc-icon-size:16px}
        .gdot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .gdot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .gbig{display:flex;align-items:flex-end;gap:12px;margin:14px 0 2px}
        .glab{font-size:11.5px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px}
        .gvrow{display:flex;align-items:baseline;gap:7px}
        .gv{font-size:38px;font-weight:760;letter-spacing:-.01em;line-height:1;font-variant-numeric:tabular-nums}
        .gu{font-size:15px;color:var(--ms-ink2);font-weight:600}
        .grate{margin-left:auto;display:inline-flex;align-items:center;gap:4px;font-size:13.5px;font-weight:720;color:var(--ms-good);background:color-mix(in srgb,var(--ms-good) 15%,transparent);border-radius:999px;padding:5px 11px}
        .grate.dn{color:var(--ms-warn);background:color-mix(in srgb,var(--ms-warn) 15%,transparent)}
        .grate .gar{font-size:11px}
        .gtrend{margin-top:10px}
        .gstats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:12px;padding-top:12px;border-top:1px solid var(--ms-line)}
        .gsl{font-size:10.5px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em}
        .gsv{font-size:16px;font-weight:700;margin-top:3px;font-variant-numeric:tabular-nums}
        .gsv small{font-size:10.5px;color:var(--ms-ink2);font-weight:600}
        .gfr{margin-top:12px;display:flex;flex-direction:column;gap:6px}
        .gfoot{font-size:12px;color:var(--ms-ink2)} .gfoot b{color:var(--ms-ink);font-weight:680}
        .gpill{font-size:10.5px;font-weight:700;border-radius:6px;padding:2px 7px;background:color-mix(in srgb,#8bd450 16%,transparent);color:#8bd450}
        .gpill.flock{background:color-mix(in srgb,#f0a65c 16%,transparent);color:#f0a65c}
      `;
      const items = this._find();
      if (!items.length) {
        if (this._cfg.area || this._cfg.purpose) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
        this._card(emptyState(emptyOpts(this._cfg.empty || { icon: "mdi:sprout", title: "No growth sensor yet",
          hint: "Set an EM500-UDL / EM400-MUD over a crop or flock to the Crop / Flock growth purpose and give it a mount height." }, "mdi:sprout")));
        return;
      }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [
        this._cfg.title !== false ? h("p", { class: "title", style: { marginBottom: "6px" } }, esc(this._cfg.title || "Growth monitor")) : null,
        h("div", { class: "ggrid" }, items.map((st) => this._block(st))),
      ]));
    }
  }

  // ================================================================ environment monitor (EM300-TH/MCS/SLD, TS, WS202/203…)
  // Self-discovers the "env_monitor" role sensors. One card per device: numeric properties (temperature, humidity,
  // battery, light) as chips that drive the trend when clicked — the existing trendline card, re-pointed — plus
  // door / leak / motion shown as status chips (green when safe, amber / red when open / wet / moving). Based on
  // the AM air-quality card. Default trend: temperature, else the first numeric property.
  function _envDur(sinceSec) {
    if (!sinceSec) return "";
    const s = Math.max(0, Date.now() / 1000 - sinceSec);
    if (s < 90) return "just now";
    const m = Math.round(s / 60);
    if (m < 60) return "for " + m + " m";
    const h = Math.floor(m / 60), rm = m % 60;
    return "for " + h + " h" + (rm ? " " + rm + " m" : "");
  }
  class EnvMonitorCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) {
        const st = S[id], a = st.attributes;
        if (a && a.milesight_role === "env_monitor" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); }
      }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const m of (st.attributes.metrics || [])) if (m.entity_id) ids.push(m.entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig();
      if (sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _selKey(roleId, a) {
      const metrics = a.metrics || [];
      let s = (this._sel && this._sel[roleId]) || null;
      if (!s) { try { s = localStorage.getItem("msEnvMetric:" + roleId); } catch (e) { /* private */ } }
      if (s && metrics.some((m) => m.key === s)) return s;
      const prim = metrics.find((m) => m.key === a.primary) || metrics.find((m) => m.entity_id) || metrics[0];
      return prim ? prim.key : null;
    }
    _pick(roleId, key) {
      this._sel = this._sel || {}; this._sel[roleId] = key;
      try { localStorage.setItem("msEnvMetric:" + roleId, key); } catch (e) { /* private */ }
      this._render();
    }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, metrics = a.metrics || [], states = a.states || [];
      const selKey = this._selKey(roleId, a);
      const sel = metrics.find((m) => m.key === selKey) || metrics[0];
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:home-thermometer" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Environment")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const numChips = metrics.map((m) => h("div", {
        class: "achip" + (m.key === selKey ? " sel" : "") + (limitOver(a, m.key) ? " over" : ""), onclick: () => this._pick(roleId, m.key),
      }, [
        h("div", { class: "achl" }, [h("ha-icon", { class: "aci", icon: m.icon }), m.label]),
        h("div", { class: "achv" }, _airFmt(m.value, m.unit)),
      ]));
      const binChips = states.map((s) => h("div", { class: "achip bin" }, [
        h("div", { class: "achl" }, [h("ha-icon", { class: "aci", icon: s.icon }), s.label]),
        h("div", { class: "astat " + (s.tone === "critical" ? "bad" : s.tone === "warning" ? "warn" : s.tone === "ok" ? "ok" : "unk") },
          [h("span", { class: "sd" }), esc(s.text)]),
        s.active && s.since ? h("div", { class: "asince" }, _envDur(s.since)) : null,
      ]));
      const chips = h("div", { class: "achips" }, numChips.concat(binChips));
      let trend;
      if (sel && sel.entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        if (el.__cfgSig !== sel.entity_id) {
          el.setConfig({ entity: sel.entity_id, name: sel.label, sub: a.model, unit: sel.unit, color: sel.color });
          el.__cfgSig = sel.entity_id;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "atrend" }, [el]);
      } else {
        trend = h("div", { class: "atrend muted", style: { fontSize: "12px", padding: "14px 2px" } },
          "No numeric property to trend.");
      }
      const mold = moldBadge(a);
      const editing = !!a.deveui && this._ledit === a.deveui;
      const readings = metrics.map((m) => ({ key: m.key, label: m.label, unit: m.unit }));
      return h("div", { class: "ablock" }, [head, mold ? h("div", { style: { margin: "10px 0 2px" } }, mold) : null, chips, trend,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, readings, a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .achip.over{border-color:var(--ms-bad)!important;animation:mslimitpulse 2.2s ease-in-out infinite}
        .achip.over .achv{color:var(--ms-bad)}
        .achips{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin:13px 0 2px}
        .achip{border:1px solid var(--ms-line);border-radius:11px;padding:8px 10px;cursor:pointer;position:relative;transition:.12s}
        .achip:hover{border-color:color-mix(in srgb,var(--ms-ink) 25%,transparent)}
        .achip.sel{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 10%,transparent);box-shadow:inset 0 0 0 1px var(--ms-accent)}
        .achip.bin{cursor:default} .achip.bin:hover{border-color:var(--ms-line)}
        .achl{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--ms-ink2);min-width:0}
        .achl .aci{--mdc-icon-size:14px;flex:0 0 auto;color:var(--ms-ink2)}
        .achv{font-size:18px;font-weight:720;color:var(--ms-ink);margin-top:5px;line-height:1;font-variant-numeric:tabular-nums}
        .achv small{font-size:10.5px;color:var(--ms-ink2);font-weight:600}
        .astat{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:13px;font-weight:650;line-height:1}
        .astat .sd{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
        .astat.ok{color:var(--ms-good)} .astat.ok .sd{background:var(--ms-good)}
        .astat.warn{color:var(--ms-warn)} .astat.warn .sd{background:var(--ms-warn)}
        .astat.bad{color:var(--ms-bad)} .astat.bad .sd{background:var(--ms-bad)}
        .astat.unk{color:var(--ms-ink2)} .astat.unk .sd{background:var(--ms-ink2)}
        .asince{font-size:10px;color:var(--ms-ink2);margin-top:3px}
        .atrend{margin-top:10px;padding-top:4px;border-top:1px solid var(--ms-line)}
        .atrend milesight-trendline-card{display:block}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "title", style: { marginBottom: "6px" } }, "Environment"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st))),
      ]));
    }
  }

  // ================================================================ energy / power (CT current-transformer clamps)
  // Self-discovers the "energy_monitor" role sensors. One card per clamp: phase currents (L1/L2/L3) as chips that
  // drive the trend when clicked, total current, estimated power and phase-imbalance status. Single-channel clamps
  // show one current chip plus power and energy. Based on the AM air-quality card.
  class EnergyCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) {
        const st = S[id], a = st.attributes;
        if (a && a.milesight_role === "energy_monitor") { if (!st.entity_id) st.entity_id = id; out.push(st); }
      }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const m of (st.attributes.metrics || [])) if (m.entity_id) ids.push(m.entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig();
      if (sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _selKey(roleId, a) {
      const metrics = a.metrics || [];
      let s = (this._sel && this._sel[roleId]) || null;
      if (!s) { try { s = localStorage.getItem("msEnergyMetric:" + roleId); } catch (e) { /* private */ } }
      if (s && metrics.some((m) => m.key === s)) return s;
      const prim = metrics.find((m) => m.key === a.primary) || metrics.find((m) => m.value != null) || metrics[0];
      return prim ? prim.key : null;
    }
    _pick(roleId, key) {
      this._sel = this._sel || {}; this._sel[roleId] = key;
      try { localStorage.setItem("msEnergyMetric:" + roleId, key); } catch (e) { /* private */ }
      this._render();
    }
    _tile(val, unit, label, cls) {
      return h("div", { class: "etile" }, [
        cls ? h("div", { class: "estat " + cls }, [h("span", { class: "d" }), _airFmt(val, unit)])
          : h("div", { class: "ev" }, _airFmt(val, unit)),
        h("div", { class: "ek" }, label)]);
    }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, metrics = a.metrics || [], sum = a.summary || {};
      const selKey = this._selKey(roleId, a);
      const sel = metrics.find((m) => m.key === selKey) || metrics[0];
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:flash" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Energy")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      // phase / current chips
      const maxA = Math.max(1, ...metrics.map((m) => Math.abs(num(m.value) || 0)));
      const chips = h("div", { class: a.three_phase ? "ephrow" : "achips" }, metrics.map((m) => h("div", {
        class: "ephchip" + (m.key === selKey ? " sel" : "") + (limitOver(a, m.key) ? " over" : ""), onclick: () => this._pick(roleId, m.key),
      }, [
        h("div", { class: "epl" }, m.label),
        h("div", { class: "epv" }, _airFmt(m.value, m.unit)),
        a.three_phase ? h("div", { class: "ephbar", style: { width: Math.round((Math.abs(num(m.value) || 0) / maxA) * 100) + "%" } }) : null,
      ])));
      const pwLabel = "est. power" + (sum.volts ? " @ " + Math.round(sum.volts) + " V" : "");
      const tiles = a.three_phase
        ? h("div", { class: "esum" }, [this._tile(sum.total_current, "A", "total current"),
            this._tile(sum.power == null ? null : sum.power / 1000, "kW", pwLabel),
            h("div", { class: "etile" }, [sum.imbalance == null ? h("div", { class: "ev" }, "—")
              : h("div", { class: "estat " + (sum.imbalance_status === "high" ? "warn" : "ok") }, [h("span", { class: "d" }), sum.imbalance + "%"]),
              h("div", { class: "ek" }, "imbalance")])])
        : h("div", { class: "esum" }, [this._tile(sum.power == null ? null : sum.power / 1000, "kW", pwLabel),
            this._tile(sum.energy, "kWh", "energy")]);
      let trend;
      if (sel && sel.entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        if (el.__cfgSig !== sel.entity_id) {
          el.setConfig({ entity: sel.entity_id, name: a.three_phase ? "Current · " + sel.label : "Current",
            sub: a.model, unit: "A", color: sel.color });
          el.__cfgSig = sel.entity_id;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "atrend" }, [el]);
      } else {
        trend = h("div", { class: "atrend muted", style: { fontSize: "12px", padding: "14px 2px" } }, "No current to trend yet.");
      }
      const editing = !!a.deveui && this._ledit === a.deveui;
      const readings = metrics.map((m) => ({ key: m.key, label: m.label, unit: m.unit }));
      return h("div", { class: "ablock" }, [head, chips, tiles, trend,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, readings, a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = LIMIT_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .ephchip.over{border-color:var(--ms-bad)!important;animation:mslimitpulse 2.2s ease-in-out infinite} .ephchip.over .epv{color:var(--ms-bad)}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .ephrow{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:13px 0 2px}
        .achips{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin:13px 0 2px}
        .ephchip{border:1px solid var(--ms-line);border-radius:11px;padding:9px 11px;cursor:pointer;position:relative;transition:.12s}
        .ephchip:hover{border-color:color-mix(in srgb,var(--ms-ink) 25%,transparent)}
        .ephchip.sel{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 10%,transparent);box-shadow:inset 0 0 0 1px var(--ms-accent)}
        .epl{font-size:11px;color:var(--ms-ink2)}
        .epv{font-size:19px;font-weight:720;color:var(--ms-ink);margin-top:4px;line-height:1;font-variant-numeric:tabular-nums}
        .epv small{font-size:10.5px;color:var(--ms-ink2);font-weight:600}
        .ephbar{height:4px;border-radius:3px;margin-top:7px;background:var(--ms-accent);min-width:3px}
        .esum{display:flex;gap:9px;margin-top:10px}
        .etile{flex:1;border:1px solid var(--ms-line);border-radius:10px;padding:8px 10px;text-align:center}
        .etile .ev{font-size:15px;font-weight:700;color:var(--ms-ink);font-variant-numeric:tabular-nums} .etile .ev small{font-size:10px;color:var(--ms-ink2)}
        .etile .ek{font-size:10.5px;color:var(--ms-ink2);margin-top:2px}
        .estat{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:700;justify-content:center}
        .estat .d{width:8px;height:8px;border-radius:50%} .estat small{font-size:10px;color:var(--ms-ink2);font-weight:600}
        .estat.ok{color:var(--ms-good)} .estat.ok .d{background:var(--ms-good)}
        .estat.warn{color:var(--ms-warn)} .estat.warn .d{background:var(--ms-warn)}
        .atrend{margin-top:10px;padding-top:4px;border-top:1px solid var(--ms-line)}
        .atrend milesight-trendline-card{display:block}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "title", style: { marginBottom: "6px" } }, "Energy"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st))),
      ]));
    }
  }

  // ================================================================ climate control (WT thermostats / radiator valves)
  // Self-discovers the WT climate entities ('thermostat' role). One card per device: current temperature + what it's
  // doing, a −/+ setpoint, mode and fan chips (these call the standard HA climate services), valve opening, and a
  // temperature trend. Interactive — unlike the monitoring cards.
  const HVAC_LABEL = { off: "Off", heat: "Heat", cool: "Cool", auto: "Auto", heat_cool: "Auto", fan_only: "Fan", dry: "Dry" };
  class ThermostatCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) {
        const st = S[id], a = st.attributes;
        if (id.startsWith("climate.") && a && a.milesight_role === "thermostat" && scopeMatchArea(this._cfg || {}, a, S)) { if (!st.entity_id) st.entity_id = id; out.push(st); }
      }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); if (st.attributes.temp_entity_id) ids.push(st.attributes.temp_entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig();
      if (sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _svc(service, data) { try { this._hass.callService("climate", service, data); } catch (e) { /* surfaced by HA */ } }
    _bump(id, a, dir) {
      const step = num(a.step) || 0.5, cur = num(a.temperature);
      if (cur == null) return;
      let t = Math.round((cur + dir * step) / step) * step;
      const lo = num(a.min_temp), hi = num(a.max_temp);
      if (lo != null) t = Math.max(lo, t); if (hi != null) t = Math.min(hi, t);
      this._svc("set_temperature", { entity_id: id, temperature: +t.toFixed(2) });
    }
    _block(st) {
      const id = st.entity_id, a = st.attributes, mode = st.state;
      const cur = num(a.current_temperature), target = num(a.temperature), hum = num(a.current_humidity);
      const action = a.hvac_action || (mode === "off" ? "off" : null);
      const heating = action === "heating", cooling = action === "cooling";
      const accent = cooling ? "var(--ms-cool)" : heating ? "var(--ms-heat)" : "var(--ms-accent)";
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic", style: { background: "color-mix(in srgb," + accent + " 16%,transparent)", color: accent } },
          [h("ha-icon", { icon: (a.model || "").startsWith("WT1") ? "mdi:radiator" : "mdi:thermostat" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Thermostat")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const badge = h("span", { class: "tcact " + (heating ? "heat" : cooling ? "cool" : "idle") },
        [h("span", { class: "d" }), heating ? "Heating" : cooling ? "Cooling" : mode === "off" ? "Off" : "Idle"]);
      const hero = h("div", { class: "tchero" }, [
        h("div", { class: "tcnow" }, [h("div", { class: "t" }, [cur == null ? "—" : String(cur.toFixed(1)), h("sup", {}, "°C")]),
          h("div", { class: "s" }, "now" + (hum != null ? " · " + Math.round(hum) + "% RH" : ""))]),
        badge,
      ]);
      const setp = mode === "off" ? null : h("div", { class: "tcsetp" }, [
        h("button", { onclick: () => this._bump(id, a, -1) }, "−"),
        h("div", { class: "val" }, [h("b", { style: { color: accent } }, [target == null ? "—" : String(target.toFixed(1)), h("sup", {}, "°C")]),
          h("span", {}, "target")]),
        h("button", { onclick: () => this._bump(id, a, 1) }, "+"),
      ]);
      const modes = (a.hvac_modes || []);
      const modeRow = modes.length > 1 ? h("div", { class: "tcrow" }, modes.map((m) => h("div", {
        class: "tcchip" + (m === mode ? " on " + (m === "cool" ? "cool" : m === "heat" ? "heat" : "") : ""),
        onclick: () => this._svc("set_hvac_mode", { entity_id: id, hvac_mode: m }),
      }, HVAC_LABEL[m] || m))) : null;
      const fans = (a.fan_modes || []);
      const fanRow = fans.length ? [h("div", { class: "tclbl" }, "Fan"), h("div", { class: "tcrow" }, fans.map((f) => h("div", {
        class: "tcfan" + (f === a.fan_mode ? " on" : ""), onclick: () => this._svc("set_fan_mode", { entity_id: id, fan_mode: f }),
      }, esc(f[0].toUpperCase() + f.slice(1)))))] : [];
      const valve = num(a.valve);
      const valveRow = valve != null ? h("div", { class: "tcvalve" }, [h("span", { class: "l" }, "Valve"),
        h("div", { class: "bar" }, [h("i", { style: { width: Math.round(valve) + "%" } })]),
        h("span", { class: "l" }, [h("b", {}, Math.round(valve) + "%"), " open"])]) : null;
      let trend = null;
      if (a.temp_entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[id];
        if (!el) { el = h("milesight-trendline-card"); this._subs[id] = el; }
        if (el.__cfgSig !== a.temp_entity_id) {
          el.setConfig({ entity: a.temp_entity_id, name: "Temperature",
            sub: (a.model || "") + (target != null ? " · target " + target.toFixed(1) + " °C" : ""), unit: "°C", color: accent });
          el.__cfgSig = a.temp_entity_id;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "atrend" }, [el]);
      }
      return h("div", { class: "ablock" }, [head, hero, setp, modeRow, ...fanRow, valveRow, trend].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center}
        .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .tchero{display:flex;align-items:center;gap:14px;margin:14px 0 4px}
        .tcnow .t{font-size:32px;font-weight:720;color:var(--ms-ink);line-height:1} .tcnow .t sup{font-size:14px;color:var(--ms-ink2);font-weight:600}
        .tcnow .s{font-size:12px;color:var(--ms-ink2);margin-top:3px}
        .tcact{margin-left:auto;font-size:12px;font-weight:700;padding:4px 11px;border-radius:999px;display:inline-flex;align-items:center;gap:6px}
        .tcact .d{width:7px;height:7px;border-radius:50%;background:currentColor}
        .tcact.heat{background:color-mix(in srgb,var(--ms-heat) 20%,transparent);color:var(--ms-heat)}
        .tcact.cool{background:color-mix(in srgb,var(--ms-cool) 20%,transparent);color:var(--ms-cool)}
        .tcact.idle{background:color-mix(in srgb,var(--ms-ink2) 20%,transparent);color:var(--ms-ink2)}
        .tcsetp{display:flex;align-items:center;justify-content:center;gap:16px;margin:12px 0 2px;padding:9px;border:1px solid var(--ms-line);border-radius:12px}
        .tcsetp button{width:40px;height:40px;border-radius:50%;border:1px solid var(--ms-line);background:none;color:var(--ms-ink);font-size:22px;cursor:pointer;line-height:1}
        .tcsetp button:hover{background:color-mix(in srgb,var(--ms-ink) 8%,transparent)}
        .tcsetp .val{text-align:center} .tcsetp .val b{font-size:28px;font-weight:720} .tcsetp .val b sup{font-size:13px;color:var(--ms-ink2);font-weight:600}
        .tcsetp .val span{display:block;font-size:10px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.05em;margin-top:2px}
        .tcrow{display:flex;gap:7px;margin-top:10px;flex-wrap:wrap}
        .tcchip{flex:1 1 0;min-width:52px;text-align:center;border:1px solid var(--ms-line);border-radius:10px;padding:7px 4px;font-size:12px;color:var(--ms-ink2);cursor:pointer}
        .tcchip.on{color:var(--ms-ink);font-weight:650;border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 14%,transparent);box-shadow:inset 0 0 0 1px var(--ms-accent)}
        .tcchip.on.heat{border-color:var(--ms-heat);background:color-mix(in srgb,var(--ms-heat) 14%,transparent);box-shadow:inset 0 0 0 1px var(--ms-heat)}
        .tcchip.on.cool{border-color:var(--ms-cool);background:color-mix(in srgb,var(--ms-cool) 14%,transparent);box-shadow:inset 0 0 0 1px var(--ms-cool)}
        .tclbl{font-size:10px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);font-weight:700;margin:12px 0 0}
        .tcfan{flex:1 1 0;text-align:center;border:1px solid var(--ms-line);border-radius:10px;padding:6px 4px;font-size:12px;color:var(--ms-ink2);cursor:pointer}
        .tcfan.on{color:var(--ms-ink);font-weight:650;border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 14%,transparent)}
        .tcvalve{display:flex;align-items:center;gap:10px;margin-top:12px}
        .tcvalve .l{font-size:11.5px;color:var(--ms-ink2)} .tcvalve .l b{color:var(--ms-ink)}
        .tcvalve .bar{flex:1;height:8px;border-radius:5px;background:color-mix(in srgb,var(--ms-ink) 10%,transparent);overflow:hidden}
        .tcvalve .bar i{display:block;height:100%;background:var(--ms-heat);border-radius:5px}
        .atrend{margin-top:12px;padding-top:4px;border-top:1px solid var(--ms-line)}
        .atrend milesight-trendline-card{display:block}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "title", style: { marginBottom: "6px" } }, "Climate"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st))),
      ]));
    }
  }

  // Shared CSS for the chip+trend monitoring cards (gas, and reused by sound). Pass the class prefix is 'a'.
  const MON_CSS = `
    .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px;margin-top:2px}
    .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
    .ahd{display:flex;align-items:center;gap:11px}
    .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
    .aic ha-icon{--mdc-icon-size:19px}
    .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
    .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
    .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
    .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
    .achips{display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:8px;margin:13px 0 2px}
    .achip{border:1px solid var(--ms-line);border-radius:11px;padding:8px 10px;cursor:pointer;position:relative;transition:.12s}
    .achip:hover{border-color:color-mix(in srgb,var(--ms-ink) 25%,transparent)}
    .achip.sel{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 10%,transparent);box-shadow:inset 0 0 0 1px var(--ms-accent)}
    .achip.bin{cursor:default} .achip.bin:hover{border-color:var(--ms-line)}
    .achl{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--ms-ink2);min-width:0}
    .achl .aci{--mdc-icon-size:14px;flex:0 0 auto;color:var(--ms-ink2)}
    .achv{font-size:17px;font-weight:720;color:var(--ms-ink);margin-top:5px;line-height:1;font-variant-numeric:tabular-nums}
    .achv small{font-size:10.5px;color:var(--ms-ink2);font-weight:600}
    .achv.hi{color:var(--ms-bad)} .achv.lo{color:var(--ms-warn)}
    .abadge{position:absolute;top:8px;right:9px;font-size:9px;font-weight:800}
    .abadge.hi{color:var(--ms-bad)} .abadge.lo{color:var(--ms-warn)}
    .astat{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:13px;font-weight:650;line-height:1}
    .astat .sd{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
    .astat.ok{color:var(--ms-good)} .astat.ok .sd{background:var(--ms-good)}
    .astat.warn{color:var(--ms-warn)} .astat.warn .sd{background:var(--ms-warn)}
    .astat.bad{color:var(--ms-bad)} .astat.bad .sd{background:var(--ms-bad)}
    .atrend{margin-top:10px;padding-top:4px;border-top:1px solid var(--ms-line)}
    .atrend milesight-trendline-card{display:block}
  `;

  // ================================================================ GS gas & vape (GS301 odour / GS601 vape)
  // Self-discovers the "gas_monitor" role sensors. One card per detector: numeric chips (NH₃ / H₂S / vaping index /
  // PM / TVOC …) drive the trend; odour level and vape detection show as status chips. Based on the AM air card.
  class GasCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "gas_monitor" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const m of (st.attributes.metrics || [])) if (m.entity_id) ids.push(m.entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig();
      if (sig !== null && sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _selKey(roleId, a) {
      const metrics = a.metrics || [];
      let s = (this._sel && this._sel[roleId]) || null;
      if (!s) { try { s = localStorage.getItem("msGasMetric:" + roleId); } catch (e) { /* private */ } }
      if (s && metrics.some((m) => m.key === s)) return s;
      const prim = metrics.find((m) => m.key === a.primary) || metrics.find((m) => m.entity_id) || metrics[0];
      return prim ? prim.key : null;
    }
    _pick(roleId, key) { this._sel = this._sel || {}; this._sel[roleId] = key; try { localStorage.setItem("msGasMetric:" + roleId, key); } catch (e) { /* private */ } this._render(); }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, metrics = a.metrics || [], states = a.states || [];
      const selKey = this._selKey(roleId, a), sel = metrics.find((m) => m.key === selKey) || metrics[0];
      const alarm = states.some((s) => s.tone === "critical");
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic", style: alarm ? { background: "color-mix(in srgb,var(--ms-bad) 16%,transparent)", color: "var(--ms-bad)" } : {} }, [h("ha-icon", { icon: "mdi:scent" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Gas")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const numChips = metrics.map((m) => h("div", { class: "achip" + (m.key === selKey ? " sel" : "") + (limitOver(a, m.key) ? " over" : ""), onclick: () => this._pick(roleId, m.key) }, [
        h("div", { class: "achl" }, [h("ha-icon", { class: "aci", icon: m.icon }), m.label]),
        h("div", { class: "achv" }, _airFmt(m.value, m.unit))]));
      const binChips = states.map((s) => h("div", { class: "achip bin" }, [
        s.tone === "critical" ? h("span", { class: "abadge hi" }, "ALARM") : null,
        h("div", { class: "achl" }, [h("ha-icon", { class: "aci", icon: s.icon }), s.label]),
        h("div", { class: "astat " + (s.tone === "critical" ? "bad" : s.tone === "warning" ? "warn" : "ok") }, [h("span", { class: "sd" }), esc(s.text)])]));
      const chips = h("div", { class: "achips" }, numChips.concat(binChips));
      let trend;
      if (sel && sel.entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        if (el.__cfgSig !== sel.entity_id) { el.setConfig({ entity: sel.entity_id, name: sel.label, sub: a.model, unit: sel.unit, color: sel.color }); el.__cfgSig = sel.entity_id; }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "atrend" }, [el]);
      } else { trend = h("div", { class: "atrend muted", style: { fontSize: "12px", padding: "14px 2px" } }, "No reading to trend."); }
      const mold = moldBadge(a);
      const editing = !!a.deveui && this._ledit === a.deveui;
      const readings = metrics.map((m) => ({ key: m.key, label: m.label, unit: m.unit }));
      return h("div", { class: "ablock" }, [head, mold ? h("div", { style: { margin: "10px 0 2px" } }, mold) : null, chips, trend,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, readings, a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + LIMIT_CSS + ".achip.over{border-color:var(--ms-bad)!important;animation:mslimitpulse 2.2s ease-in-out infinite}.achip.over .achv{color:var(--ms-bad)}";
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Gas & vape"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ GS101 gas-leak detector (safety)
  // Self-discovers the "gas_detector" role: a Safe / Gas-detected banner, the shut-off valve and relay output
  // with one-tap control (switch.turn_on/off), device + sensor-life health, and the day/week/month event counts.
  class GasDetectorCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }
    _svc(service, data) { try { this._hass.callService("switch", service, data); } catch (e) { /* surfaced by HA */ } }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "gas_detector" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => (y.attributes.alarm === true) - (x.attributes.alarm === true) || String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _out(label, icon, on, note, entity, shut) {
      const can = !!entity;
      return h("div", { class: "octl" + (on ? " on" : "") + (shut ? " shut" : "") }, [
        h("ha-icon", { class: "oic", icon }),
        h("div", { class: "om" }, [h("div", { class: "onm" }, label), h("div", { class: "ost" }, note)]),
        h("div", { class: "tog" + (on ? " on" : "") + (can ? "" : " dis"),
          onclick: () => can && this._svc(on ? "turn_off" : "turn_on", { entity_id: entity }) }, [h("i")]),
      ]);
    }
    _block(st) {
      const a = st.attributes, alarm = a.alarm === true;
      const life = num(a.life_remain_days), lifeTone = life == null ? "" : life <= 30 ? "bad" : life <= 90 ? "warn" : "";
      const hhmm = (ts) => { try { return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
      const sinceTxt = alarm && a.since ? ("Since " + hhmm(a.since) + " · " + ago(a.since * 1000)) : "No gas detected";
      const head = h("div", { class: "ghd" }, [
        h("div", { class: "gic" + (alarm ? " bad" : "") }, [h("ha-icon", { icon: "mdi:gas-cylinder" })]),
        h("div", { class: "ghl" }, [h("div", { class: "ghn" }, esc(a.device || "Gas detector")),
          h("div", { class: "ghs" }, esc((a.model || "GS101") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "gdt" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const banner = h("div", { class: "gban " + (alarm ? "alarm" : "safe") }, [
        h("ha-icon", { class: "gbi", icon: alarm ? "mdi:alert-octagon" : "mdi:check-circle" }),
        h("div", {}, [h("div", { class: "gbt" }, alarm ? "Gas detected" : "Safe"),
          h("div", { class: "gbs" }, esc(sinceTxt))]),
      ]);
      const valveShut = a.valve_open === false;
      const controls = h("div", { class: "gctl" }, [
        this._out("Shut-off valve", "mdi:valve", a.valve_open === true,
          a.valve_open == null ? "—" : (a.valve_open ? "Open" : (alarm ? "Closed (safety)" : "Closed")), a.valve_entity_id, valveShut && alarm),
        this._out("Relay output", "mdi:electric-switch", a.relay_on === true,
          a.relay_on == null ? "—" : (a.relay_on ? "On" : "Off"), a.relay_entity_id, false),
      ]);
      const chips = [
        h("div", { class: "gchip" + (a.device_fault || a.end_of_life ? " bad" : "") }, ["Device ", h("b", {}, a.end_of_life ? "End of life" : a.device_fault ? "Fault" : "OK")]),
        life == null ? null : h("div", { class: "gchip " + lifeTone }, ["Sensor life ", h("b", {}, life + " d")]),
      ].filter(Boolean);
      const stats = h("div", { class: "gstats" }, [
        ["events_today", "Events today"], ["events_week", "This week"], ["events_month", "This month"],
      ].map(([k, lbl]) => h("div", { class: "gst" }, [h("div", { class: "v" }, a[k] == null ? "—" : String(a[k])), h("div", { class: "k" }, lbl)])));
      return h("div", { class: "gcard" + (alarm ? " alarm" : "") }, [head, banner, controls,
        chips.length ? h("div", { class: "gchips" }, chips) : null, stats].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = `
        .ggrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:15px;margin-top:2px}
        .gcard{border:1px solid var(--ms-line);border-radius:15px;padding:15px 16px}
        .gcard.alarm{border-color:color-mix(in srgb,var(--ms-bad) 55%,var(--ms-line));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ms-bad) 25%,transparent)}
        .ghd{display:flex;align-items:center;gap:11px;margin-bottom:13px}
        .gic{flex:0 0 auto;width:40px;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 14%,transparent);color:var(--ms-accent)}
        .gic.bad{background:color-mix(in srgb,var(--ms-bad) 16%,transparent);color:var(--ms-bad)} .gic ha-icon{--mdc-icon-size:21px}
        .ghl{flex:1 1 auto;min-width:0} .ghn{font-size:14.5px;font-weight:650;color:var(--ms-ink)} .ghs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .gdt{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto} .gdt i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .gban{border-radius:13px;padding:14px 16px;display:flex;align-items:center;gap:13px;margin-bottom:13px}
        .gban.safe{background:color-mix(in srgb,var(--ms-good) 13%,transparent);border:1px solid color-mix(in srgb,var(--ms-good) 38%,var(--ms-line))}
        .gban.alarm{background:color-mix(in srgb,var(--ms-bad) 15%,transparent);border:1px solid color-mix(in srgb,var(--ms-bad) 55%,var(--ms-line))}
        .gban .gbi{--mdc-icon-size:30px} .gban.safe .gbi{color:var(--ms-good)} .gban.alarm .gbi{color:var(--ms-bad)}
        .gbt{font-size:19px;font-weight:750;line-height:1.05} .gban.safe .gbt{color:var(--ms-good)} .gban.alarm .gbt{color:var(--ms-bad)}
        .gbs{font-size:12px;color:var(--ms-ink2);margin-top:3px}
        .gctl{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:13px} @media(max-width:420px){.gctl{grid-template-columns:1fr}}
        .octl{display:flex;align-items:center;gap:10px;border:1px solid var(--ms-line);border-radius:12px;padding:10px 12px}
        .octl .oic{--mdc-icon-size:18px;color:var(--ms-ink2);flex:0 0 auto} .octl.on .oic{color:var(--ms-good)}
        .octl .om{flex:1;min-width:0} .octl .onm{font-size:12.5px;font-weight:600;color:var(--ms-ink)} .octl .ost{font-size:11px;color:var(--ms-ink2);margin-top:1px}
        .octl.shut{border-color:color-mix(in srgb,var(--ms-bad) 45%,var(--ms-line))} .octl.shut .ost{color:var(--ms-bad)}
        .octl .tog{width:42px;height:24px;border-radius:999px;background:#2a333a;position:relative;flex:0 0 auto;cursor:pointer}
        .octl .tog i{position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:50%;background:#8a97a0;transition:.15s}
        .octl .tog.on{background:color-mix(in srgb,var(--ms-good) 60%,transparent)} .octl .tog.on i{left:20px;background:#eafff0}
        .octl .tog.dis{opacity:.4;cursor:not-allowed}
        .gchips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
        .gchip{border:1px solid var(--ms-line);border-radius:10px;padding:7px 10px;font-size:11.5px;color:var(--ms-ink2)} .gchip b{color:var(--ms-ink);font-weight:650}
        .gchip.warn{border-color:color-mix(in srgb,var(--ms-warn) 45%,var(--ms-line))} .gchip.warn b{color:var(--ms-warn)}
        .gchip.bad{border-color:color-mix(in srgb,var(--ms-bad) 45%,var(--ms-line))} .gchip.bad b{color:var(--ms-bad)}
        .gstats{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
        .gst{border:1px solid var(--ms-line);border-radius:10px;padding:9px 10px;text-align:center}
        .gst .v{font-size:17px;font-weight:650;color:var(--ms-ink)} .gst .k{font-size:10px;text-transform:uppercase;letter-spacing:.03em;color:var(--ms-ink2);margin-top:3px}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Gas detectors"),
        h("div", { class: "ggrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ WS302 sound level / water-flow
  // Self-discovers the "sound_monitor" role sensors. Current / LAeq / max dB, a learned quiet baseline, and
  // continuous-flow detection — flags "water flowing" above the baseline, and "left running" once it's been
  // continuous past the set time. Includes the sound-level trend (with baseline + flow lines via the trendline).
  function _flowDur(s) {
    if (!s) return "";
    if (s < 90) return Math.round(s) + "s";
    const m = Math.round(s / 60);
    if (m < 60) return m + "m";
    return Math.floor(m / 60) + "h " + (m % 60) + "m";
  }
  class SoundCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "sound_monitor" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() { if (!this._hass) return null; const ids = []; for (const st of this._find()) ids.push(st.entity_id); return ids; }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig(); if (sig !== null && sig === this._lastSig) return; this._lastSig = sig; this._render();
    }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, db = num(a.level);
      const tone = a.alert ? "bad" : a.flowing ? "warn" : "ok";
      const isNoise = /noise/.test(String(a.purpose || ""));   // rental noise/nuisance → noise framing, not water-flow
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic", style: a.alert ? { background: "color-mix(in srgb,var(--ms-bad) 16%,transparent)", color: "var(--ms-bad)" } : {} }, [h("ha-icon", { icon: "mdi:volume-high" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Sound")),
          h("div", { class: "ahs" }, esc((a.model || "WS302") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const hero = h("div", { class: "sdhero" }, [
        h("div", {}, [h("div", { class: "sdbig" + (a.alert || limitOver(a, "sound_monitor") ? " bad" : "") }, [db == null ? "—" : String(db.toFixed(1)), h("small", {}, " dBA")]),
          h("div", { class: "sdbase" }, a.baseline == null ? "learning baseline…" : ["baseline " + a.baseline + " dB", a.manual_baseline ? " (set)" : "", a.margin != null ? " · +" + a.margin + " dB" : ""])]),
        h("div", { class: "sdst" }, [
          h("span", { class: "sds " + tone }, [h("span", { class: "d" }), a.alert ? (isNoise ? "Too loud!" : "Left running!") : a.flowing ? (isNoise ? "Loud" : "Water flowing") : "Quiet"]),
          a.flowing && a.flow_s ? h("div", { class: "sddur" }, (isNoise ? "loud for " : "continuous for ") + _flowDur(a.flow_s)) : null]),
      ]);
      const tiles = h("div", { class: "sdtiles" }, [
        h("div", { class: "sdtile" }, [h("div", { class: "v" }, _airFmt(a.laeq, "dB")), h("div", { class: "k" }, "LAeq")]),
        h("div", { class: "sdtile" }, [h("div", { class: "v" }, _airFmt(a.max, "dB")), h("div", { class: "k" }, "max today")]),
        h("div", { class: "sdtile" }, [h("div", { class: "v" }, _airFmt(a.threshold, "dB")), h("div", { class: "k" }, isNoise ? "noise threshold" : "flow threshold")]),
      ]);
      let trend = null;
      if (st.entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        const cfgSig = st.entity_id + ":" + a.threshold + ":" + a.baseline;
        if (el.__cfgSig !== cfgSig) {
          el.setConfig({ entity: st.entity_id, name: "Sound level", sub: (a.model || "WS302") + (a.baseline != null ? " · baseline " + a.baseline + " dB" : ""),
            unit: "dB", color: a.alert ? "var(--ms-bad)" : "var(--ms-accent)", max: a.threshold != null ? a.threshold : undefined, min: a.baseline != null ? a.baseline : undefined });
          el.__cfgSig = cfgSig;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "atrend" }, [el]);
      }
      const note = a.alert
        ? h("div", { class: "sdnote bad" }, "● Alert raised — " + (isNoise ? "loud for " : "flowing ") + _flowDur(a.flow_s) + " (> " + (a.minutes || 5) + " min).")
        : h("div", { class: "sdnote" }, isNoise
          ? ["Alerts if the noise stays up longer than ", h("b", {}, (a.minutes || 5) + " min"), " — a party or gathering. Drives the display's warning screen."]
          : ["Alerts if flow continues longer than ", h("b", {}, (a.minutes || 5) + " min"), " — likely a tap or cistern left running."]);
      const editing = !!a.deveui && this._ledit === a.deveui;
      const readings = [{ key: "sound_monitor", label: "Sound level", unit: "dB" }];
      return h("div", { class: "ablock" }, [head, hero, tiles, trend, note,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, readings, a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + LIMIT_CSS + `
        .sdhero{display:flex;align-items:center;gap:14px;margin:13px 0 2px}
        .sdbig{font-size:32px;font-weight:720;color:var(--ms-ink);line-height:1} .sdbig small{font-size:14px;color:var(--ms-ink2);font-weight:600} .sdbig.bad{color:var(--ms-bad)}
        .sdbase{font-size:12px;color:var(--ms-ink2);margin-top:3px}
        .sdst{margin-left:auto;text-align:right}
        .sds{font-size:13px;font-weight:700;padding:4px 11px;border-radius:999px;display:inline-flex;align-items:center;gap:6px}
        .sds .d{width:7px;height:7px;border-radius:50%;background:currentColor}
        .sds.ok{background:color-mix(in srgb,var(--ms-good) 18%,transparent);color:var(--ms-good)}
        .sds.warn{background:color-mix(in srgb,var(--ms-warn) 20%,transparent);color:var(--ms-warn)}
        .sds.bad{background:color-mix(in srgb,var(--ms-bad) 20%,transparent);color:var(--ms-bad)}
        .sddur{font-size:11px;color:var(--ms-ink2);margin-top:4px}
        .sdtiles{display:flex;gap:9px;margin-top:10px} .sdtile{flex:1;border:1px solid var(--ms-line);border-radius:10px;padding:7px 10px;text-align:center}
        .sdtile .v{font-size:14px;font-weight:700;color:var(--ms-ink)} .sdtile .v small{font-size:10px;color:var(--ms-ink2)} .sdtile .k{font-size:10px;color:var(--ms-ink2);margin-top:2px}
        .sdnote{font-size:11px;color:var(--ms-ink2);margin-top:10px} .sdnote.bad{color:var(--ms-bad)} .sdnote b{color:var(--ms-ink)}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      const allNoise = items.length && items.every((s) => /noise/.test(String(s.attributes.purpose || "")));
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, allNoise ? "Noise monitor" : "Sound & water flow"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ WS558 light / switch control (interactive)
  // Self-discovers the "switch_panel" role sensors. Per-channel on/off toggles that call switch.turn_on/off, plus
  // all-on / all-off. Channel names come from each gang's switch entity.
  class LightControlCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "switch_panel") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const c of (st.attributes.channels || [])) if (c.entity_id) ids.push(c.entity_id); }
      return ids;
    }
    _svc(service, data) { try { this._hass.callService("switch", service, data); } catch (e) { /* surfaced by HA */ } }
    _channel(c) {
      const sw = c.entity_id ? this._hass.states[c.entity_id] : null;
      const on = sw ? sw.state === "on" : c.on === true;
      const name = (sw && sw.attributes.friendly_name) || ("Channel " + c.channel);
      return h("div", { class: "lgang" }, [
        h("div", { class: "nm" }, [esc(name), h("div", { class: "sub" }, "Ch " + c.channel)]),
        h("div", { class: "tog" + (on ? " on" : ""), onclick: () => c.entity_id && this._svc(on ? "turn_off" : "turn_on", { entity_id: c.entity_id }) }, [h("i")]),
      ]);
    }
    _mtile(val, unit, label) {
      return h("div", { class: "lmtile" }, [
        h("div", { class: "v" }, val == null ? "—" : [String(val), h("small", {}, " " + unit)]),
        h("div", { class: "k" }, label)]);
    }
    _block(st) {
      const a = st.attributes, chans = a.channels || [], ids = chans.map((c) => c.entity_id).filter(Boolean);
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic", style: { background: "color-mix(in srgb,var(--ms-warn) 16%,transparent)", color: "var(--ms-warn)" } }, [h("ha-icon", { icon: "mdi:lightbulb-group" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Lights")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "") + (a.power != null ? " · " + Math.round(a.power) + " W" : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const metered = a.metered || a.voltage != null || a.current != null || a.energy != null || a.power_factor != null;
      const meter = metered ? h("div", { class: "lmeter" }, [
        this._mtile(a.power == null ? null : Math.round(a.power), "W", "Power"),
        this._mtile(a.voltage == null ? null : (a.voltage >= 100 ? Math.round(a.voltage) : a.voltage.toFixed(1)), "V", "Voltage"),
        this._mtile(a.current == null ? null : a.current.toFixed(a.current >= 10 ? 1 : 2), "A", "Current"),
        this._mtile(a.power_factor == null ? null : Math.round(a.power_factor), "%", "Power factor"),
        this._mtile(a.energy == null ? null : (a.energy >= 100 ? Math.round(a.energy) : a.energy.toFixed(2)), "kWh", "Energy"),
      ]) : null;
      const grid = h("div", { class: "lgrid" }, chans.map((c) => this._channel(c)));
      const all = ids.length ? h("div", { class: "lall" }, [
        h("button", { onclick: () => this._svc("turn_on", { entity_id: ids }) }, "All on"),
        h("button", { onclick: () => this._svc("turn_off", { entity_id: ids }) }, "All off"),
      ]) : null;
      return h("div", { class: "ablock" }, [head, meter, grid, all].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center}
        .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .lmeter{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:13px 0 2px}
        @media (max-width:420px){.lmeter{grid-template-columns:repeat(3,1fr)}}
        .lmtile{border:1px solid var(--ms-line);border-radius:10px;padding:8px 9px;text-align:center}
        .lmtile .v{font-size:15px;font-weight:650;color:var(--ms-ink);line-height:1.1;white-space:nowrap}
        .lmtile .v small{font-size:10.5px;font-weight:600;color:var(--ms-ink2)}
        .lmtile .k{font-size:10px;color:var(--ms-ink2);margin-top:3px;text-transform:uppercase;letter-spacing:.03em}
        .lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin:13px 0 2px}
        .lgang{display:flex;align-items:center;gap:10px;border:1px solid var(--ms-line);border-radius:11px;padding:9px 11px}
        .lgang .nm{flex:1;min-width:0;font-size:12.5px;color:var(--ms-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .lgang .sub{font-size:10.5px;color:var(--ms-ink2)}
        .tog{width:40px;height:23px;border-radius:999px;background:#2a333a;position:relative;flex:0 0 auto;cursor:pointer}
        .tog i{position:absolute;top:2px;left:2px;width:19px;height:19px;border-radius:50%;background:#8a97a0;transition:.15s}
        .tog.on{background:color-mix(in srgb,var(--ms-good) 60%,transparent)} .tog.on i{left:19px;background:#eafff0}
        .lall{display:flex;gap:8px;margin-top:10px} .lall button{flex:1;border:1px solid var(--ms-line);background:none;color:var(--ms-ink);border-radius:10px;padding:8px;font:inherit;font-size:12.5px;cursor:pointer}
        .lall button:hover{background:color-mix(in srgb,var(--ms-ink) 8%,transparent)}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Lights & switches"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ VS occupancy / spaces
  // Self-discovers the "space" role sensors and lists them: busy / free, people count, since-time and utilisation.
  class SpacesCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "space" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() { if (!this._hass) return null; return this._find().map((s) => s.entity_id); }
    _row(st) {
      const a = st.attributes, busy = a.occupied === true;
      const icon = a.counting ? "mdi:account-group" : a.motion_only ? "mdi:motion-sensor" : "mdi:seat";
      const sub = esc((a.model || "") + (a.status ? " · " + a.status.replace(/^Occupied/, "occupied").replace(/^Empty/, "free") : ""));
      const tag = a.counting && num(a.people) != null && busy ? (a.people + (a.people === 1 ? " person" : " people"))
        : busy ? "Occupied" : a.occupied === false ? "Free" : "—";
      const util = num(a.utilisation);
      return h("div", { class: "sprow" }, [
        h("div", { class: "spic " + (busy ? "busy" : "free") }, [h("ha-icon", { icon })]),
        h("div", { class: "spnm" }, [h("b", {}, esc(a.device || "Space")), h("div", { class: "m" }, sub)]),
        h("div", { class: "sptag " + (busy ? "busy" : "free") }, tag),
        h("div", { class: "sputil" }, [h("div", { class: "t" }, util == null ? "" : Math.round(util) + "%"),
          util == null ? null : h("div", { class: "b" }, [h("i", { style: { width: Math.round(clamp(util, 0, 100)) + "%" } })])]),
      ]);
    }
    _render() {
      if (!this._hass) return;
      this._css = `
        .ahd{display:flex;align-items:center;gap:11px;margin-bottom:4px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .aic ha-icon{--mdc-icon-size:19px}
        .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink)} .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .sprow{display:flex;align-items:center;gap:11px;padding:10px 2px;border-bottom:1px solid var(--ms-line)} .sprow:last-child{border-bottom:none}
        .spic{width:30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex:0 0 auto} .spic ha-icon{--mdc-icon-size:16px}
        .spic.busy{background:color-mix(in srgb,var(--ms-accent) 16%,transparent);color:var(--ms-accent)}
        .spic.free{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .spnm{flex:1;min-width:0} .spnm b{font-size:13px;color:var(--ms-ink);font-weight:600} .spnm .m{font-size:11px;color:var(--ms-ink2)}
        .sptag{font-size:12px;font-weight:650;flex:0 0 auto} .sptag.busy{color:var(--ms-accent)} .sptag.free{color:var(--ms-good)}
        .sputil{width:64px;text-align:right;flex:0 0 auto} .sputil .t{font-size:10.5px;color:var(--ms-ink2)}
        .sputil .b{height:6px;border-radius:4px;background:color-mix(in srgb,var(--ms-ink) 10%,transparent);overflow:hidden;margin-top:4px} .sputil .b i{display:block;height:100%;background:var(--ms-accent);border-radius:4px}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      const busy = items.filter((s) => s.attributes.occupied === true).length;
      this._card(h("div", { class: "wrap" }, [
        h("div", { class: "ahd" }, [h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:floor-plan" })]),
          h("div", {}, [h("div", { class: "ahn" }, "Spaces"), h("div", { class: "ahs" }, busy + " of " + items.length + " in use")])]),
        ...items.map((st) => this._row(st)),
      ]));
    }
  }

  // ================================================================ VS people counter (per entrance / passage)
  // Self-discovers the "people_counter" role sensors: how many inside now, in / out / net today, capacity, and the
  // day's occupancy trend (reusing the trendline). Capacity (set per device) draws the bar and an over-capacity flag.
  class PeopleCounterCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "people_counter" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); if (st.attributes.trend_entity_id) ids.push(st.attributes.trend_entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig(); if (sig !== null && sig === this._lastSig) return; this._lastSig = sig; this._render();
    }
    _tile(val, label, cls) { return h("div", { class: "pctile" }, [h("div", { class: "v" + (cls ? " " + cls : "") }, val == null ? "—" : String(val)), h("div", { class: "k" }, label)]); }
    _block(st) {
      const a = st.attributes, id = st.entity_id, inside = num(a.inside), cap = num(a.capacity);
      const pct = cap ? clamp(inside / cap * 100, 0, 100) : null;
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic", style: a.over ? { background: "color-mix(in srgb,var(--ms-bad) 16%,transparent)", color: "var(--ms-bad)" } : {} }, [h("ha-icon", { icon: "mdi:walk" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "People counter")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const hero = h("div", { class: "pchero" }, [
        h("div", { class: "pcbig" + (a.over ? " over" : "") }, [inside == null ? "—" : String(inside), h("small", {}, " inside")]),
        cap ? h("div", { class: "pccap" }, [h("div", { class: "t" }, inside + " / " + cap + " · " + Math.round(pct) + "%"),
          h("div", { class: "b" }, [h("i", { class: a.over ? "over" : pct > 80 ? "warn" : "", style: { width: Math.round(pct) + "%" } })])]) : null,
      ]);
      const tiles = h("div", { class: "pcflow" }, [this._tile(a.in_today, "in today", "in"), this._tile(a.out_today, "out today", "out"),
        this._tile(a.net == null ? null : (a.net >= 0 ? "+" + a.net : a.net), "net")]);
      const totRow = (a.total_in != null || a.total_out != null)
        ? h("div", { class: "pctot" }, [h("ha-icon", { icon: "mdi:sigma", style: { "--mdc-icon-size": "14px" } }),
            " Device total ", h("b", { class: "in" }, (a.total_in == null ? "—" : String(a.total_in)) + " in"),
            " · ", h("b", { class: "out" }, (a.total_out == null ? "—" : String(a.total_out)) + " out")])
        : null;
      let trend = null;
      if (a.trend_entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[id];
        if (!el) { el = h("milesight-trendline-card"); this._subs[id] = el; }
        const inside_trend = a.trend_key === "people_count_all";
        if (el.__cfgSig !== a.trend_entity_id) {
          el.setConfig({ entity: a.trend_entity_id, name: inside_trend ? "Inside now" : "People in today", sub: a.model,
            unit: "people", color: "var(--ms-accent)", max: inside_trend && cap ? cap : undefined });
          el.__cfgSig = a.trend_entity_id;
        }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "atrend" }, [el]);
      }
      return h("div", { class: "ablock" }, [head, hero, tiles, totRow, trend].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px;margin-top:2px}
        .pctot{margin-top:9px;display:flex;align-items:center;gap:4px;font-size:12.5px;color:var(--ms-dim);flex-wrap:wrap}
        .pctot b{font-weight:650;color:var(--ms-text)} .pctot b.in{color:var(--ms-accent)} .pctot b.out{color:#e6893b}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .pchero{display:flex;align-items:center;gap:16px;margin:14px 0 2px}
        .pcbig{font-size:36px;font-weight:720;color:var(--ms-ink);line-height:1} .pcbig small{font-size:14px;color:var(--ms-ink2);font-weight:600} .pcbig.over{color:var(--ms-bad)}
        .pccap{margin-left:auto;flex:1;max-width:170px} .pccap .t{font-size:11px;color:var(--ms-ink2);text-align:right}
        .pccap .b{height:9px;border-radius:5px;background:color-mix(in srgb,var(--ms-ink) 10%,transparent);overflow:hidden;margin-top:4px}
        .pccap .b i{display:block;height:100%;background:var(--ms-accent);border-radius:5px} .pccap .b i.warn{background:var(--ms-warn)} .pccap .b i.over{background:var(--ms-bad)}
        .pcflow{display:flex;gap:9px;margin-top:12px} .pctile{flex:1;border:1px solid var(--ms-line);border-radius:10px;padding:8px 10px;text-align:center}
        .pctile .v{font-size:17px;font-weight:720;color:var(--ms-ink)} .pctile .v.in{color:var(--ms-good)} .pctile .v.out{color:var(--ms-ink2)}
        .pctile .k{font-size:10.5px;color:var(--ms-ink2);margin-top:2px}
        .atrend{margin-top:12px;padding-top:4px;border-top:1px solid var(--ms-line)} .atrend milesight-trendline-card{display:block}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "People counters"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ VS373 radar fall detection
  // Self-discovers the "fall_monitor" role sensors: presence state (in bed / out of bed / vacant / fall), respiration,
  // dwell and the last alarm. A fall / motionless / dwell alarm raises a Safety alert.
  const FALL_ICON = { fall: "mdi:account-alert", in_bed: "mdi:bed", out_of_bed: "mdi:bed-empty", vacant: "mdi:account-off", normal: "mdi:account-check", alarm: "mdi:alert" };
  class FallCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "fall_monitor" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _tile(val, unit, label) { return h("div", { class: "fdtile" }, [h("div", { class: "v" }, val == null ? "—" : [String(val), unit ? h("small", {}, " " + unit) : null]), h("div", { class: "k" }, label)]); }
    _block(st) {
      const a = st.attributes, tone = a.tone === "critical" ? "bad" : a.tone === "warning" ? "warn" : "ok";
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic", style: { background: "color-mix(in srgb,var(--ms-" + (tone === "bad" ? "bad" : tone === "warn" ? "warn" : "good") + ") 16%,transparent)", color: "var(--ms-" + (tone === "bad" ? "bad" : tone === "warn" ? "warn" : "good") + ")" } }, [h("ha-icon", { icon: "mdi:radar" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Fall detection")),
          h("div", { class: "ahs" }, esc((a.model || "VS373") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const hero = h("div", { class: "fdhero" }, [
        h("div", { class: "fdbadge " + tone }, [h("ha-icon", { icon: FALL_ICON[a.state] || "mdi:radar" })]),
        h("div", { class: "fdst" }, [h("div", { class: "s " + tone }, esc(a.state_label || "—")),
          h("div", { class: "m" }, a.occupied ? "occupied" + (a.respiration_status ? " · breathing " + esc(a.respiration_status) : "") : "no-one in the zone")]),
      ]);
      const tiles = h("div", { class: "fdtiles" }, [
        this._tile(a.respiration == null ? null : Math.round(a.respiration), "bpm", "respiration"),
        this._tile(a.dwell_s == null ? null : Math.round(a.dwell_s / 60), "min", "dwell"),
        this._tile(a.occupied ? "Occupied" : "Vacant", "", "presence"),
      ]);
      const alarmed = (a.alarms || []).length > 0;
      const banner = alarmed
        ? h("div", { class: "fdalarm bad" }, [h("span", {}, "● "), (a.alarms.join(", ")) + " alarm" + (a.alarms.length > 1 ? "s" : "") + (a.last_alarm_at ? " · " + ago(a.last_alarm_at * 1000) : "")])
        : h("div", { class: "fdalarm ok" }, [h("span", {}, "○ "), "No alarms · checked " + ago(a.last_seen ? a.last_seen * 1000 : null)]);
      return h("div", { class: "ablock" }, [head, hero, tiles, banner]);
    }
    _render() {
      if (!this._hass) return;
      this._css = `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center}
        .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .fdhero{display:flex;align-items:center;gap:14px;margin:14px 0 4px}
        .fdbadge{flex:0 0 auto;width:64px;height:64px;border-radius:16px;display:flex;align-items:center;justify-content:center}
        .fdbadge ha-icon{--mdc-icon-size:32px}
        .fdbadge.ok{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .fdbadge.warn{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .fdbadge.bad{background:color-mix(in srgb,var(--ms-bad) 20%,transparent);color:var(--ms-bad)}
        .fdst{flex:1;min-width:0} .fdst .s{font-size:21px;font-weight:720;color:var(--ms-ink);line-height:1} .fdst .s.bad{color:var(--ms-bad)} .fdst .s.warn{color:var(--ms-warn)}
        .fdst .m{font-size:12px;color:var(--ms-ink2);margin-top:4px}
        .fdtiles{display:flex;gap:9px;margin-top:12px} .fdtile{flex:1;border:1px solid var(--ms-line);border-radius:10px;padding:9px 11px;text-align:center}
        .fdtile .v{font-size:15px;font-weight:700;color:var(--ms-ink)} .fdtile .v small{font-size:10px;color:var(--ms-ink2)} .fdtile .k{font-size:10px;color:var(--ms-ink2);margin-top:2px}
        .fdalarm{display:flex;align-items:center;gap:4px;margin-top:12px;padding:9px 11px;border-radius:10px;font-size:12.5px}
        .fdalarm.bad{background:color-mix(in srgb,var(--ms-bad) 14%,transparent);color:var(--ms-bad);font-weight:600}
        .fdalarm.ok{border:1px solid var(--ms-line);color:var(--ms-ink2)}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Fall detection"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // human duration: 45 → "45s", 360 → "6m", 6000 → "1h 40m"
  function _hdur(s) {
    if (s == null) return "—";
    if (s < 90) return Math.round(s) + "s";
    const m = Math.round(s / 60);
    if (m < 60) return m + "m";
    const r = m % 60;
    return Math.floor(m / 60) + "h" + (r ? " " + r + "m" : "");
  }

  // ================================================================ VS321 room / workplace (AM chip-and-trend reuse)
  // Self-discovers the "workplace" role sensors (VS321). Numeric chips (temperature / humidity / light / utilisation)
  // drive the trend, with an occupancy headline (people count, occupied-since / empty-for) and per-seat regions.
  class WorkplaceCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "workplace" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const m of (st.attributes.metrics || [])) if (m.entity_id) ids.push(m.entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig(); if (sig !== null && sig === this._lastSig) return; this._lastSig = sig; this._render();
    }
    _selKey(roleId, a) {
      const metrics = a.metrics || [];
      let s = (this._sel && this._sel[roleId]) || null;
      if (!s) { try { s = localStorage.getItem("msWorkMetric:" + roleId); } catch (e) { /* private */ } }
      if (s && metrics.some((m) => m.key === s)) return s;
      return (metrics.find((m) => m.key === a.primary) || metrics[0] || {}).key;
    }
    _pick(roleId, key) { this._sel = this._sel || {}; this._sel[roleId] = key; try { localStorage.setItem("msWorkMetric:" + roleId, key); } catch (e) { /* private */ } this._render(); }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, metrics = a.metrics || [], selKey = this._selKey(roleId, a);
      const sel = metrics.find((m) => m.key === selKey) || metrics[0], busy = a.occupied === true;
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:office-building-marker" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Room")),
          h("div", { class: "ahs" }, esc((a.model || "VS321") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const when = busy ? "occupied " + _hdur(a.occupied_s) : a.occupied === false ? "empty " + _hdur(a.empty_s) : "";
      const ochead = h("div", { class: "wkhead" }, [
        a.people != null ? h("div", { class: "wkppl" }, [String(a.people), h("small", {}, a.people === 1 ? " person" : " people")]) : null,
        h("span", { class: "wktag " + (busy ? "busy" : "free") }, [h("span", { class: "d" }), (busy ? "Occupied" : a.occupied === false ? "Free" : "—") + (when ? " · " + when : "")]),
        a.seats_total ? h("div", { class: "wkseats" }, [...Array(Math.min(12, a.seats_total)).keys()].map((i) =>
          h("span", { class: "seat" + (i < (a.seats_used || 0) ? " on" : "") })).concat([h("span", { class: "sl" }, (a.seats_used || 0) + " / " + a.seats_total)])) : null,
      ]);
      const chips = h("div", { class: "achips" }, metrics.map((m) => h("div", { class: "achip" + (m.key === selKey ? " sel" : "") + (limitOver(a, m.key) ? " over" : ""), onclick: () => this._pick(roleId, m.key) }, [
        h("div", { class: "achl" }, [h("ha-icon", { class: "aci", icon: m.icon }), m.label]),
        h("div", { class: "achv" }, _airFmt(m.value, m.unit))])));
      let trend;
      if (sel && sel.entity_id) {
        this._subs = this._subs || {};
        let el = this._subs[roleId];
        if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
        if (el.__cfgSig !== sel.entity_id) { el.setConfig({ entity: sel.entity_id, name: sel.label, sub: a.model, unit: sel.unit, color: sel.color }); el.__cfgSig = sel.entity_id; }
        if (this._hass) el.hass = this._hass;
        trend = h("div", { class: "atrend" }, [el]);
      } else { trend = h("div", { class: "atrend muted", style: { fontSize: "12px", padding: "14px 2px" } }, "No reading to trend."); }
      const editing = !!a.deveui && this._ledit === a.deveui;
      const readings = metrics.map((m) => ({ key: m.key, label: m.label, unit: m.unit }));
      return h("div", { class: "ablock" }, [head, ochead, chips, trend,
        this._lmsg && editing ? h("div", { class: "lmsg" }, this._lmsg) : null,
        editing ? limitEditor(this, a.deveui, readings, a.limits || null) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + LIMIT_CSS + "\n.achip.over{border-color:var(--ms-bad)!important;animation:mslimitpulse 2.2s ease-in-out infinite}.achip.over .achv{color:var(--ms-bad)}\n" + `
        .wkhead{display:flex;align-items:center;gap:12px;margin:13px 0 2px;flex-wrap:wrap}
        .wkppl{font-size:28px;font-weight:720;color:var(--ms-ink);line-height:1} .wkppl small{font-size:13px;color:var(--ms-ink2);font-weight:600}
        .wktag{font-size:12px;font-weight:700;padding:4px 11px;border-radius:999px;display:inline-flex;align-items:center;gap:6px}
        .wktag .d{width:7px;height:7px;border-radius:50%;background:currentColor}
        .wktag.busy{background:color-mix(in srgb,var(--ms-accent) 18%,transparent);color:var(--ms-accent)}
        .wktag.free{background:color-mix(in srgb,var(--ms-good) 18%,transparent);color:var(--ms-good)}
        .wkseats{margin-left:auto;display:flex;gap:4px;align-items:center}
        .wkseats .seat{width:14px;height:14px;border-radius:4px;background:color-mix(in srgb,var(--ms-ink) 14%,transparent)} .wkseats .seat.on{background:var(--ms-accent)}
        .wkseats .sl{font-size:11px;color:var(--ms-ink2);margin-left:6px}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Rooms"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ VS occupancy per device (desk / room / bathroom)
  // Self-discovers the "space" role sensors and shows a card per device: a utilisation ring, live occupied / free
  // with how long it's been in that state, and sessions / peak / longest today (plus light for VS370).
  class OccupancyCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "space" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _ring(pct, busy) {
      const p = clamp(num(pct) || 0, 0, 100), R = 32, C = 2 * Math.PI * R, off = C * (1 - p / 100);
      const col = busy ? "var(--ms-accent)" : "var(--ms-good)";
      return svgNS(`<svg width="72" height="72" viewBox="0 0 76 76"><circle cx="38" cy="38" r="${R}" fill="none" stroke="color-mix(in srgb,var(--ms-ink) 10%,transparent)" stroke-width="7"/>
        <circle cx="38" cy="38" r="${R}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 38 38)"/>
        <text x="38" y="43" text-anchor="middle" font-size="16" font-weight="700" fill="var(--ms-ink)">${pct == null ? "–" : Math.round(p) + "%"}</text></svg>`);
    }
    _tile(val, unit, label) { return h("div", { class: "odtile" }, [h("div", { class: "v" }, val == null ? "—" : [String(val), unit ? h("small", {}, " " + unit) : null]), h("div", { class: "k" }, label)]); }
    _icon(model) { return model === "VS330" ? "mdi:human-male-female" : model === "VS370" ? "mdi:radar" : "mdi:seat"; }
    _block(st) {
      const a = st.attributes, busy = a.occupied === true, counting = a.counting;
      const word = a.model === "VS330" ? (busy ? "Occupied" : "Vacant") : (busy ? "Occupied" : a.occupied === false ? "Free" : "—");
      const when = busy ? "in use for " + _hdur(a.occupied_s) : a.occupied === false ? "free for " + _hdur(a.empty_s) : "waiting for data";
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic " + (busy ? "busy" : "free") }, [h("ha-icon", { icon: this._icon(a.model) })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Space")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const hero = h("div", { class: "odhero" }, [h("div", { class: "odring" }, [this._ring(a.utilisation, busy)]),
        h("div", { class: "odst" }, [h("div", { class: "s " + (busy ? "busy" : "free") }, counting && a.people ? a.people + (a.people === 1 ? " person" : " people") : word),
          h("div", { class: "m" }, when + (a.utilisation != null ? " · used " + Math.round(a.utilisation) + "% today" : ""))])]);
      const tiles = a.model === "VS370"
        ? h("div", { class: "odtiles" }, [this._tile(a.light == null ? null : Math.round(a.light), "lx", "light"),
            this._tile(a.used_today_s == null ? null : _hdur(a.used_today_s), "", "in use today"), this._tile(a.sessions, "", "sessions")])
        : h("div", { class: "odtiles" }, [this._tile(a.sessions, "", counting ? "visits" : "sessions"),
            this._tile(a.used_today_s == null ? null : _hdur(a.used_today_s), "", "in use today"),
            this._tile(a.longest_s == null ? null : _hdur(a.longest_s), "", "longest")]);
      return h("div", { class: "ablock" }, [head, hero, tiles]);
    }
    _render() {
      if (!this._hass) return;
      this._css = `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:14px 15px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .aic.free{background:color-mix(in srgb,var(--ms-good) 15%,transparent);color:var(--ms-good)} .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .odhero{display:flex;align-items:center;gap:14px;margin:14px 0 4px}
        .odring{flex:0 0 auto}
        .odst{flex:1;min-width:0} .odst .s{font-size:21px;font-weight:720;color:var(--ms-ink);line-height:1} .odst .s.busy{color:var(--ms-accent)} .odst .s.free{color:var(--ms-good)}
        .odst .m{font-size:12px;color:var(--ms-ink2);margin-top:4px}
        .odtiles{display:flex;gap:9px;margin-top:12px} .odtile{flex:1;border:1px solid var(--ms-line);border-radius:10px;padding:8px 10px;text-align:center}
        .odtile .v{font-size:15px;font-weight:700;color:var(--ms-ink)} .odtile .v small{font-size:10px;color:var(--ms-ink2)} .odtile .k{font-size:10px;color:var(--ms-ink2);margin-top:2px}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Occupancy"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ UC I/O controller (inputs / outputs / analog)
  // Self-discovers the "controller" role sensors. Digital inputs show as status lamps; relay outputs are toggles
  // (switch.turn_on/off); PT100 / analog readings are chips that drive an embedded trend; counters + RS485 below.
  class ControllerCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "controller") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { const a = st.attributes; ids.push(st.entity_id);
        for (const m of (a.metrics || [])) if (m.entity_id) ids.push(m.entity_id);
        for (const o of (a.outputs || [])) if (o.entity_id) ids.push(o.entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig(); if (sig !== null && sig === this._lastSig) return; this._lastSig = sig; this._render();
    }
    _svc(dom, service, data) { try { this._hass.callService(dom, service, data); } catch (e) { /* surfaced by HA */ } }
    _selKey(roleId, a) {
      const metrics = a.metrics || [];
      let s = (this._sel && this._sel[roleId]) || null;
      if (!s) { try { s = localStorage.getItem("msUcMetric:" + roleId); } catch (e) { /* private */ } }
      if (s && metrics.some((m) => m.key === s)) return s;
      return (metrics.find((m) => m.key === a.primary) || metrics.find((m) => m.entity_id) || metrics[0] || {}).key;
    }
    _pick(roleId, key) { this._sel = this._sel || {}; this._sel[roleId] = key; try { localStorage.setItem("msUcMetric:" + roleId, key); } catch (e) { /* private */ } this._render(); }
    _input(c) {
      return h("div", { class: "io" }, [h("span", { class: "iodot " + (c.on ? "on" : "off") }),
        h("div", { class: "iotxt" }, [h("div", { class: "ioname" }, esc(c.label)), h("div", { class: "iostate" + (c.on ? " on" : "") }, c.on ? "Closed" : "Open")]),
        c.label !== c.name ? h("span", { class: "ioch" }, esc(c.name)) : null]);
    }
    _output(c) {
      const sw = c.entity_id ? this._hass.states[c.entity_id] : null;
      const on = sw ? sw.state === "on" : c.on === true;
      const can = !!c.entity_id;
      return h("div", { class: "io out" }, [
        h("div", { class: "iotxt" }, [h("div", { class: "ioname" }, esc(c.label)), h("div", { class: "iostate" + (on ? " on" : "") }, on ? "On" : "Off")]),
        h("div", { class: "tog" + (on ? " on" : "") + (can ? "" : " dis"), onclick: () => can && this._svc("switch", on ? "turn_off" : "turn_on", { entity_id: c.entity_id }) }, [h("i")]),
      ]);
    }
    _block(st) {
      const a = st.attributes, roleId = st.entity_id, metrics = a.metrics || [], selKey = this._selKey(roleId, a);
      const sel = metrics.find((m) => m.key === selKey) || metrics[0];
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:developer-board" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Controller")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        a.battery != null ? h("span", { class: "abat" }, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "15px" } }), " " + Math.round(a.battery) + "%"]) : null,
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const sections = [];
      if ((a.inputs || []).length) sections.push(h("div", {}, [h("div", { class: "uclbl" }, "Inputs"), h("div", { class: "iorow" }, a.inputs.map((c) => this._input(c)))]));
      if ((a.outputs || []).length) sections.push(h("div", {}, [h("div", { class: "uclbl" }, "Outputs"), h("div", { class: "iorow" }, a.outputs.map((c) => this._output(c)))]));
      if (metrics.length) {
        sections.push(h("div", {}, [h("div", { class: "uclbl" }, "Analog & PT100"),
          h("div", { class: "achips" }, metrics.map((m) => h("div", { class: "achip" + (m.key === selKey ? " sel" : "") + (limitOver(a, m.key) ? " over" : ""), onclick: () => this._pick(roleId, m.key) }, [
            h("div", { class: "achl" }, [h("ha-icon", { class: "aci", icon: m.icon }), esc(m.label)]),
            h("div", { class: "achv" }, _airFmt(m.value, m.unit))])))]));
        if (sel && sel.entity_id) {
          this._subs = this._subs || {}; let el = this._subs[roleId];
          if (!el) { el = h("milesight-trendline-card"); this._subs[roleId] = el; }
          if (el.__cfgSig !== sel.entity_id) { el.setConfig({ entity: sel.entity_id, name: sel.label, sub: sel.name, unit: sel.unit, color: sel.color }); el.__cfgSig = sel.entity_id; }
          if (this._hass) el.hass = this._hass;
          sections.push(h("div", { class: "atrend" }, [el]));
        }
      }
      const extras = (a.counters || []).map((c) => h("span", { class: "ucchip" }, [h("span", { class: "ri", style: { background: "color-mix(in srgb,var(--ms-accent) 18%,transparent)", color: "var(--ms-accent)" } }, [h("ha-icon", { icon: "mdi:counter", style: { "--mdc-icon-size": "14px" } })]), esc(c.label) + " ", h("b", {}, (c.value != null ? c.value.toLocaleString() : "—"))]))
        .concat((a.rs485 || []).map((r) => h("span", { class: "ucchip" }, [h("span", { class: "ri", style: { background: "color-mix(in srgb," + (r.color || "var(--ms-ink2)") + " 20%,transparent)", color: r.color || "var(--ms-ink2)" } }, [h("ha-icon", { icon: r.icon, style: { "--mdc-icon-size": "14px" } })]), esc(r.label)])));
      if (extras.length) sections.push(h("div", {}, [h("div", { class: "uclbl" }, "Counters & RS485"), h("div", { class: "ucstrip" }, extras)]));
      const editing = !!a.deveui && this._ledit === a.deveui;
      if (this._lmsg && editing) sections.push(h("div", { class: "lmsg" }, this._lmsg));
      if (editing) {
        const readings = metrics.map((m) => ({ key: m.key, label: m.label, unit: m.unit }));
        sections.push(limitEditor(this, a.deveui, readings, a.limits || null));
      }
      return h("div", { class: "ablock" }, [head].concat(sections));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + UC_CSS + LIMIT_CSS + "\n.achip.over{border-color:var(--ms-bad)!important;animation:mslimitpulse 2.2s ease-in-out infinite}.achip.over .achv{color:var(--ms-bad)}\n";
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Controllers"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ UC valve controller (solenoid / motorised)
  // Self-discovers the "valve_controller" role. Solenoid valves (UC511/512): Open / Closed + Open & Close buttons and
  // an "open for" timer (output_command service). Motorised UC521: a live % opening dial + slider (number.set_value).
  class ValveCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "valve_controller") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); for (const vv of (st.attributes.valves || [])) if (vv.entity_id) ids.push(vv.entity_id); }
      return ids;
    }
    _svc(dom, service, data) { try { this._hass.callService(dom, service, data); } catch (e) { /* surfaced by HA */ } }
    _deviceId(eid) { try { const e = this._hass.entities && this._hass.entities[eid]; return e ? e.device_id : null; } catch (e) { return null; } }
    _timed(vv, minutes) {        // "open for N minutes" via the milesight output_command service
      const dev = vv.entity_id ? this._deviceId(vv.entity_id) : null;
      const out = vv.key.replace(/_opening$/, "");
      if (dev) this._svc("milesight_lorawan", "output_command", { device_id: dev, output: out, action: "open_for", value: minutes });
    }
    _dial(pct, open) {
      const p = clamp(num(pct) || 0, 0, 100), R = 31, C = 2 * Math.PI * R, off = C * (1 - p / 100);
      return svgNS(`<svg width="76" height="76" viewBox="0 0 76 76"><circle cx="38" cy="38" r="${R}" fill="none" stroke="color-mix(in srgb,var(--ms-ink) 12%,transparent)" stroke-width="7"/>
        <circle cx="38" cy="38" r="${R}" fill="none" stroke="${open ? "var(--ms-good)" : "var(--ms-ink2)"}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 38 38)"/>
        <text x="38" y="35" text-anchor="middle" font-size="16" font-weight="700" fill="var(--ms-ink)">${pct == null ? "–" : Math.round(p) + "%"}</text>
        <text x="38" y="49" text-anchor="middle" font-size="8.5" fill="var(--ms-ink2)">open</text></svg>`);
    }
    _valve(vv) {
      const open = vv.open === true;
      const icon = h("div", { class: "vi " + (open ? "open" : "shut") }, [h("ha-icon", { icon: "mdi:pipe-valve" })]);
      const head = h("div", { class: "vhd" }, [icon, h("div", {}, [h("div", { class: "vn" }, esc(vv.label)), h("div", { class: "vsub" }, esc((vv.vtype ? vv.vtype + " · " : "") + vv.name))])]);
      let body;
      if (vv.kind === "opening") {           // motorised UC521: dial + slider
        const num_el = vv.entity_id ? this._hass.states[vv.entity_id] : null;
        const live = num_el ? num(num_el.state) : vv.opening;
        const slider = h("input", { type: "range", min: "0", max: "100", step: "5", value: String(live == null ? 0 : live),
          onchange: (e) => vv.entity_id && this._svc("number", "set_value", { entity_id: vv.entity_id, value: Number(e.target.value) }) });
        body = h("div", { class: "vstate" }, [this._dial(live, (live || 0) > 0),
          h("div", { style: { flex: 1, minWidth: 0 } }, [h("div", { class: "vbig " + (open ? "open" : "shut"), style: { fontSize: "16px" } }, (live == null ? "—" : Math.round(live) + "% open")),
            vv.direction ? h("div", { class: "vmeta" }, esc(vv.direction)) : null,
            h("div", { class: "vset" }, [h("span", {}, "Set"), slider])])]);
      } else {                               // solenoid UC511/512: open / closed + buttons
        const can = !!vv.entity_id;
        body = h("div", {}, [
          h("div", { class: "vstate" }, [h("div", {}, [h("div", { class: "vbig " + (open ? "open" : "shut") }, vv.open == null ? "—" : open ? "Open" : "Closed"),
            vv.result === "failed" ? h("div", { class: "vmeta bad" }, "last command failed") : (vv.pulse != null ? h("div", { class: "vmeta" }, "flow " + vv.pulse.toLocaleString()) : null)])]),
          h("div", { class: "vbtns" }, [
            h("div", { class: "vbtn open" + (open ? " sel" : "") + (can ? "" : " dis"), onclick: () => can && this._svc("switch", "turn_on", { entity_id: vv.entity_id }) }, "Open"),
            h("div", { class: "vbtn close" + (vv.open === false ? " sel" : "") + (can ? "" : " dis"), onclick: () => can && this._svc("switch", "turn_off", { entity_id: vv.entity_id }) }, "Close")]),
          h("div", { class: "vtimed" }, [h("span", {}, "Open for")].concat([15, 30, 60].map((mn) => h("button", { onclick: () => this._timed(vv, mn) }, mn + "m")))),
          vv.pressure != null ? h("div", { class: "vpress" }, [h("span", {}, "Pressure"), h("div", { class: "pbar" }, [h("i", { style: { width: clamp((vv.pressure / 600) * 100, 2, 100) + "%" } })]), h("b", {}, vv.pressure + " kPa")]) : null,
        ].filter(Boolean));
      }
      return h("div", { class: "valve" }, [head, body]);
    }
    _block(st) {
      const a = st.attributes;
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:pipe-valve" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Valves")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "") + (a.motorised ? " · motorised" : "")))]),
        a.battery != null ? h("span", { class: "abat" }, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "15px" } }), " " + Math.round(a.battery) + "%"]) : null,
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const vgrid = h("div", { class: "vgrid" }, (a.valves || []).map((vv) => this._valve(vv)));
      const press = (a.motorised && (a.pressures || []).length) ? h("div", { class: "vptiles" }, a.pressures.map((p) =>
        h("div", { class: "vptile" + (p.alarm ? " bad" : "") }, [h("div", { class: "v" }, [String(p.value), h("small", {}, " " + p.unit)]), h("div", { class: "k" }, esc(p.label))]))) : null;
      return h("div", { class: "ablock" }, [head, vgrid, press].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + UC_CSS;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Valves"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // shared CSS for the UC controller + valve cards
  const UC_CSS = `
    .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:16px;margin-top:2px}
    .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:15px 16px}
    .ahd{display:flex;align-items:center;gap:11px;margin-bottom:2px}
    .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)} .aic ha-icon{--mdc-icon-size:19px}
    .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
    .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
    .abat{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:2px;flex:0 0 auto}
    .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
    .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
    .uclbl{font-size:10px;letter-spacing:.5px;text-transform:uppercase;color:var(--ms-ink2);margin:13px 0 7px;font-weight:600}
    .iorow{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
    .io{border:1px solid var(--ms-line);border-radius:10px;padding:8px 10px;display:flex;align-items:center;gap:8px}
    .iodot{width:9px;height:9px;border-radius:50%;flex:0 0 auto;background:#424b57}
    .iodot.on{background:var(--ms-good);box-shadow:0 0 0 3px color-mix(in srgb,var(--ms-good) 22%,transparent)}
    .iotxt{flex:1;min-width:0} .ioname{font-size:12.5px;font-weight:600;color:var(--ms-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .iostate{font-size:11px;color:var(--ms-ink2);margin-top:1px} .iostate.on{color:var(--ms-good)}
    .ioch{font-size:9.5px;color:var(--ms-ink2);opacity:.65;flex:0 0 auto}
    .io.out{justify-content:space-between}
    .tog{width:40px;height:23px;border-radius:999px;background:#2a333a;position:relative;flex:0 0 auto;cursor:pointer}
    .tog i{position:absolute;top:2px;left:2px;width:19px;height:19px;border-radius:50%;background:#8a97a0;transition:.15s}
    .tog.on{background:color-mix(in srgb,var(--ms-good) 60%,transparent)} .tog.on i{left:19px;background:#eafff0}
    .tog.dis{opacity:.4;cursor:not-allowed}
    .atrend{margin-top:12px}
    .ucstrip{display:flex;flex-wrap:wrap;gap:8px}
    .ucchip{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--ms-line);border-radius:999px;padding:5px 12px 5px 7px;font-size:12px;color:var(--ms-ink)}
    .ucchip .ri{width:21px;height:21px;border-radius:6px;display:flex;align-items:center;justify-content:center;flex:0 0 auto}
    .ucchip b{font-weight:700}
    .vgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:13px;margin-top:4px}
    .valve{border:1px solid var(--ms-line);border-radius:13px;padding:13px 14px}
    .vhd{display:flex;align-items:center;gap:10px;margin-bottom:11px}
    .vi{width:33px;height:33px;border-radius:9px;display:flex;align-items:center;justify-content:center;flex:0 0 auto} .vi ha-icon{--mdc-icon-size:18px}
    .vi.open{background:color-mix(in srgb,var(--ms-good) 18%,transparent);color:var(--ms-good)}
    .vi.shut{background:color-mix(in srgb,var(--ms-ink2) 20%,transparent);color:var(--ms-ink2)}
    .vn{font-size:13.5px;font-weight:650;color:var(--ms-ink)} .vsub{font-size:11px;color:var(--ms-ink2)}
    .vstate{display:flex;align-items:center;gap:12px;margin-bottom:11px}
    .vbig{font-size:20px;font-weight:720} .vbig.open{color:var(--ms-good)} .vbig.shut{color:var(--ms-ink2)}
    .vmeta{font-size:11.5px;color:var(--ms-ink2);margin-top:2px} .vmeta.bad{color:var(--ms-bad)}
    .vset{display:flex;align-items:center;gap:7px;margin-top:8px;font-size:11px;color:var(--ms-ink2)} .vset input{flex:1;accent-color:var(--ms-good)}
    .vbtns{display:flex;gap:8px} .vbtn{flex:1;border:1px solid var(--ms-line);border-radius:9px;padding:8px;text-align:center;font-size:12.5px;font-weight:600;cursor:pointer;color:var(--ms-ink2)}
    .vbtn.open{color:var(--ms-good)} .vbtn.sel{background:color-mix(in srgb,var(--ms-good) 16%,transparent);border-color:color-mix(in srgb,var(--ms-good) 40%,var(--ms-line))}
    .vbtn.dis{opacity:.4;cursor:not-allowed}
    .vtimed{display:flex;align-items:center;gap:7px;margin-top:9px;font-size:11px;color:var(--ms-ink2)}
    .vtimed button{border:1px solid var(--ms-line);background:none;color:var(--ms-ink);border-radius:8px;padding:4px 9px;font:inherit;font-size:11.5px;cursor:pointer}
    .vtimed button:hover{background:color-mix(in srgb,var(--ms-ink) 8%,transparent)}
    .vpress{display:flex;align-items:center;gap:9px;margin-top:11px;border-top:1px solid var(--ms-line);padding-top:10px;font-size:11px;color:var(--ms-ink2)}
    .vpress .pbar{flex:1;height:7px;border-radius:999px;background:#2a333a;overflow:hidden} .vpress .pbar i{display:block;height:100%;background:linear-gradient(90deg,var(--ms-good),var(--ms-warn))}
    .vpress b{font-size:12.5px;color:var(--ms-ink)}
    .vptiles{display:flex;gap:9px;margin-top:12px} .vptile{flex:1;border:1px solid var(--ms-line);border-radius:10px;padding:8px 10px;text-align:center}
    .vptile.bad{border-color:color-mix(in srgb,var(--ms-bad) 50%,var(--ms-line))}
    .vptile .v{font-size:15px;font-weight:700;color:var(--ms-ink)} .vptile .v small{font-size:10px;color:var(--ms-ink2)} .vptile .k{font-size:10px;color:var(--ms-ink2);margin-top:2px}
  `;

  // ================================================================ EM500 single-reading sensor (adaptive)
  // Self-discovers the "em_reading" role. Light / pressure / temperature show a radial gauge; UDL / SWL level
  // sensors show a filled shaft (% of the device's range). Each has the day's min/max and an embedded trend.
  class EmReadingCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "em_reading") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) { ids.push(st.entity_id); if (st.attributes.entity_id) ids.push(st.attributes.entity_id); }
      return ids;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig(); if (sig !== null && sig === this._lastSig) return; this._lastSig = sig; this._render();
    }
    _gauge(pct, color) {
      const p = clamp(num(pct) || 0, 0, 100);
      const R = 38, C = 2 * Math.PI * R, arc = C * 0.75, filled = arc * (p / 100);   // 270° arc
      return { R, C, arc, filled, color };
    }
    _block(st) {
      const a = st.attributes, color = a.color || "var(--ms-accent)";
      const err = a.sensor_error && a.sensor_error !== "OK";
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic", style: { background: "color-mix(in srgb," + color + " 16%,transparent)", color: color } }, [h("ha-icon", { icon: a.icon || "mdi:gauge" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Sensor")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "")))]),
        a.battery != null ? h("span", { class: "abat" }, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "15px" } }), " " + Math.round(a.battery) + "%"]) : null,
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      const mm = h("div", { class: "emmm" }, [
        a.min_today != null ? h("span", {}, ["min ", h("b", {}, _airFmt(a.min_today, ""))]) : null,
        a.max_today != null ? h("span", {}, ["max ", h("b", {}, _airFmt(a.max_today, ""))]) : null,
      ].filter(Boolean));
      let hero;
      if (a.kind === "level") {
        const pct = a.pct, big = a.fill_value != null ? a.fill_value : a.value, bigUnit = a.fill_unit || a.unit;
        const shaft = h("div", { class: "emshaft" }, [
          pct != null ? h("div", { class: "fill", style: { height: clamp(pct, 0, 100) + "%", background: "linear-gradient(180deg,color-mix(in srgb," + color + " 55%,transparent)," + color + ")" } }) : null,
          h("div", { class: "pct" }, pct != null ? Math.round(pct) + "%" : "–")]);
        const sub = a.pct != null
          ? (a.model === "EM500-UDL" ? "water depth · " + Math.round(a.pct) + "% of " + a.range_max + " " + a.unit + " range"
             : "water level · " + Math.round(a.pct) + "% of " + a.range_max + " " + a.unit + " range")
          : (a.model === "EM500-UDL" ? "distance to surface" : "submersible depth");
        hero = h("div", { class: "emhero" }, [shaft, h("div", {}, [
          h("div", { class: "embig" }, [_airFmt(big, ""), h("small", {}, " " + bigUnit)]),
          h("div", { class: "emlab" }, sub),
          a.model === "EM500-UDL" && a.headroom != null ? h("div", { class: "emmm" }, [h("span", {}, ["headroom ", h("b", {}, a.headroom + " " + a.unit)])]) : mm])]);
      } else {
        const g = this._gauge(a.pct, color);
        const gauge = svgNS(`<svg width="92" height="92" viewBox="0 0 92 92">
          <circle cx="46" cy="46" r="${g.R}" fill="none" stroke="color-mix(in srgb,var(--ms-ink) 12%,transparent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${g.arc.toFixed(1)} ${(g.C - g.arc).toFixed(1)}" transform="rotate(135 46 46)"/>
          <circle cx="46" cy="46" r="${g.R}" fill="none" stroke="${g.color}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${g.filled.toFixed(1)} ${(g.C - g.filled).toFixed(1)}" transform="rotate(135 46 46)"/>
          <text x="46" y="44" text-anchor="middle" font-size="19" font-weight="720" fill="var(--ms-ink)">${_airFmt(a.value, "")}</text>
          <text x="46" y="60" text-anchor="middle" font-size="10" fill="var(--ms-ink2)">${esc(a.unit)}</text></svg>`);
        hero = h("div", { class: "emhero" }, [gauge, h("div", {}, [h("div", { class: "emlab" }, esc(a.label)), mm])]);
      }
      const trend = [];
      if (a.entity_id) {
        this._subs = this._subs || {}; let el = this._subs[st.entity_id];
        if (!el) { el = h("milesight-trendline-card"); this._subs[st.entity_id] = el; }
        if (el.__cfgSig !== a.entity_id) { el.setConfig({ entity: a.entity_id, name: a.label, sub: a.model, unit: a.unit, color: color }); el.__cfgSig = a.entity_id; }
        if (this._hass) el.hass = this._hass;
        trend.push(h("div", { class: "emtrend" }, [el]));
      }
      const editing = !!a.deveui && this._ledit === a.deveui;
      const emReading = [{ key: "em_reading", label: a.label || "Reading", unit: a.unit || "" }];
      const extra = [];
      if (this._lmsg && editing) extra.push(h("div", { class: "lmsg" }, this._lmsg));
      if (editing) extra.push(limitEditor(this, a.deveui, emReading, a.limits || null));
      return h("div", { class: "ablock" }, [head, hero].concat(err ? [h("div", { class: "emerr" }, [h("ha-icon", { icon: "mdi:alert", style: { "--mdc-icon-size": "15px" } }), " " + esc(a.sensor_error)])] : [], trend, extra));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + LIMIT_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:15px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:15px 16px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center} .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .abat{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:2px;flex:0 0 auto}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
        .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .emhero{display:flex;align-items:center;gap:15px;margin:12px 0 4px}
        .embig{font-size:28px;font-weight:730;color:var(--ms-ink);line-height:1} .embig small{font-size:13px;color:var(--ms-ink2);font-weight:600}
        .emlab{font-size:12px;color:var(--ms-ink2);margin-top:3px}
        .emmm{font-size:10.5px;color:var(--ms-ink2);margin-top:8px;display:flex;gap:12px} .emmm b{color:var(--ms-ink);font-weight:700}
        .emshaft{width:52px;height:92px;border:2px solid var(--ms-line);border-radius:7px;position:relative;overflow:hidden;flex:0 0 auto;background:color-mix(in srgb,var(--ms-ink) 4%,transparent)}
        .emshaft .fill{position:absolute;left:0;right:0;bottom:0} .emshaft .pct{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:var(--ms-ink)}
        .emtrend{margin-top:10px} .emerr{margin-top:8px;font-size:11.5px;color:var(--ms-bad);display:flex;align-items:center;gap:4px}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(items.map((s) => s.entity_id).concat(items.map((s) => s.attributes.entity_id))); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "EM500 readings"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  const DUAL_COLS = ["#5bb4e6", "#ff8a5c"];               // Probe 1 / Probe 2 line + tile colours
  // ================================================================ TS temperature probes
  // Self-discovers the "temp_probe" role. Each probe's temperature is coloured + badged by its alarm state
  // (configured cold-chain limits, else the device's threshold alarm); humidity / door / tilt-light show as chips;
  // the TS302 shows both probes; a probe in alarm highlights the card. Trend draws the limit line when known.
  class TempProbeCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "temp_probe") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() {
      if (!this._hass) return null;
      const ids = [];
      for (const st of this._find()) {
        ids.push(st.entity_id);
        for (const p of (st.attributes.probes || [])) if (p.entity_id) ids.push(p.entity_id);
        for (const d of (st.attributes.doors || [])) if (d.entity_id) ids.push(d.entity_id);
      }
      return ids;
    }
    _sig() {
      let s = super._sig(); if (s === null) return null;
      // a door state is an attribute of the role entity; attribute-only changes don't move last_changed, so fold it in
      for (const st of this._find()) for (const d of (st.attributes.doors || [])) s += "|" + st.entity_id + d.key + (d.open ? "1" : "0");
      return s;
    }
    set hass(hass) {
      this._hass = hass;
      if (this._subs) for (const k in this._subs) this._subs[k].hass = hass;
      const sig = this._sig(); if (sig !== null && sig === this._lastSig) return; this._lastSig = sig; this._render();
    }
    _tempCls(p) {
      if (p.tone === "high") return " hot";
      if (p.tone === "low" || p.tone === "mutation") return " warn";
      return p.value != null && p.value <= 8 ? " cold" : "";
    }
    _probeTile(p, idx) {
      const badge = p.badge ? h("div", { class: "tppill " + (p.tone === "high" ? "hi" : p.tone === "low" || p.tone === "mutation" ? "lo" : "ok") }, [h("span", { class: "d" }), esc(p.badge)]) : null;
      return h("div", { class: "ptile" }, [
        h("div", { class: "ptop" }, [h("span", { class: "pdotlg", style: { background: DUAL_COLS[idx % DUAL_COLS.length] } }),
          h("span", { class: "tpname" }, esc(p.label || ("Probe " + (idx + 1))))]),
        h("div", { class: "tptemp" + this._tempCls(p) }, p.value == null ? "—" : [_airFmt(p.value, ""), h("small", {}, " °C")]),
        badge,
        h("div", { class: "tpmm" }, [p.min_today != null ? h("span", {}, ["min ", h("b", {}, _airFmt(p.min_today, ""))]) : null,
          p.max_today != null ? h("span", {}, ["max ", h("b", {}, _airFmt(p.max_today, ""))]) : null].filter(Boolean)),
      ].filter(Boolean));
    }
    _probe(st, p, idx) {
      const roleId = st.entity_id, mm = h("div", { class: "tpmm" }, [
        p.min_today != null ? h("span", {}, ["min ", h("b", {}, _airFmt(p.min_today, ""))]) : null,
        p.max_today != null ? h("span", {}, ["max ", h("b", {}, _airFmt(p.max_today, ""))]) : null,
      ].filter(Boolean));
      const badge = p.badge ? h("div", { class: "tppill " + (p.tone === "high" ? "hi" : p.tone === "low" || p.tone === "mutation" ? "lo" : "ok") }, [h("span", { class: "d" }), esc(p.badge)]) : null;
      const row = h("div", { class: "tpprobe" }, [
        h("div", { class: "tptemp" + this._tempCls(p) }, p.value == null ? "—" : [_airFmt(p.value, ""), h("small", {}, " °C")]),
        h("div", { class: "tpmeta" }, [p.label ? h("div", { class: "tpname" }, esc(p.label)) : null, badge, mm].filter(Boolean)),
      ]);
      const out = [row];
      if (p.entity_id) {
        this._subs = this._subs || {}; const sk = roleId + "|" + p.key; let el = this._subs[sk];
        if (!el) { el = h("milesight-trendline-card"); this._subs[sk] = el; }
        const sig = p.entity_id + ":" + p.high + ":" + p.low;
        if (el.__cfgSig !== sig) {
          const cfg = { entity: p.entity_id, name: p.label || "Temperature", sub: st.attributes.model, unit: "°C", color: p.tone === "high" ? "#ff7a59" : "#5bb4e6" };
          if (p.high != null) cfg.max = p.high;
          if (p.low != null) cfg.min = p.low;
          el.setConfig(cfg); el.__cfgSig = sig;
        }
        if (this._hass) el.hass = this._hass;
        out.push(h("div", { class: "tptrend" }, [el]));
      }
      return out;
    }
    _block(st) {
      const a = st.attributes, probes = a.probes || [], doors = a.doors || [];
      const err = a.sensor_error && a.sensor_error !== "OK";
      const showDoors = probes.length < 2;                 // 2 temp probes leave no channel for a door contact
      const sub = [probes.length ? (probes.length + (probes.length === 1 ? " probe" : " probes")) : null,
        (showDoors && doors.length) ? (doors.length + (doors.length === 1 ? " contact" : " contacts")) : null].filter(Boolean).join(" + ");
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" + (a.alarm ? " bad" : "") }, [h("ha-icon", { icon: probes.length ? "mdi:thermometer" : "mdi:door" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Probe")),
          h("div", { class: "ahs" }, esc((a.model || "") + (sub ? " · " + sub : "") + (a.area ? " · " + a.area : "")))]),
        a.battery != null ? h("span", { class: "abat" }, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "15px" } }), " " + Math.round(a.battery) + "%"]) : null,
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        limitGearBtn(this, a.deveui),
      ]);
      let body = [];
      if (probes.length > 1) {                           // two probes: compact value tiles + ONE combined two-line chart
        body.push(h("div", { class: "tptiles" }, probes.map((p, i) => this._probeTile(p, i))));
        const ids = probes.map((p) => p.entity_id).filter(Boolean);
        if (ids.length >= 2) {
          this._subs = this._subs || {}; const sk = st.entity_id + "|multi"; let el = this._subs[sk];
          if (!el) { el = h("milesight-multitrend-card"); this._subs[sk] = el; }
          const sig = ids.join(",") + ":" + probes.map((p) => p.low + "/" + p.high).join(",");
          if (el.__cfgSig !== sig) {
            el.setConfig({ entities: ids, labels: probes.map((p, i) => p.label || ("Probe " + (i + 1))),
              colors: DUAL_COLS, window: "today", unit: "°C" });
            el.__cfgSig = sig;
          }
          if (this._hass) el.hass = this._hass;
          body.push(h("div", { class: "tptrend" }, [el]));
        }
      } else {
        probes.forEach((p, i) => { body = body.concat(this._probe(st, p, i)); });
      }
      // A TS probe has two channels: 2 temp, 2 door, or 1+1 — never 2 temp AND a door. With both probes in use
      // there is no door channel, so suppress any stray door state rather than show an impossible third channel.
      if (showDoors) for (const d of doors) {
        body.push(h("div", { class: "tpdoorrow " + (d.open ? "open" : "closed") }, [
          h("ha-icon", { icon: d.open ? "mdi:door-open" : "mdi:door-closed" }),
          h("div", { class: "tpdmeta" }, [h("div", { class: "tpname" }, esc(d.label || "Door")),
            h("div", { class: "tpdstate" }, d.open ? "Open" : "Closed")]),
        ]));
      }
      const chips = [];
      if (a.humidity != null) chips.push(h("div", { class: "tpchip" }, [h("ha-icon", { icon: "mdi:water-percent" }), " Humidity ", h("b", {}, Math.round(a.humidity) + " %")]));
      if (a.door != null && showDoors) chips.push(h("div", { class: "tpchip " + (a.door ? "open" : "closed") }, [h("ha-icon", { icon: a.door ? "mdi:door-open" : "mdi:door-closed" }), " Door ", h("b", {}, a.door ? "Open" : "Closed")]));
      for (const e of (a.extra || [])) chips.push(h("div", { class: "tpchip" + (e.active ? " warnchip" : "") }, [h("ha-icon", { icon: e.icon }), " " + e.label + " ", h("b", {}, e.active ? "Alarm" : "OK")]));
      if (chips.length) body.push(h("div", { class: "tpchips" }, chips));
      if (err) body.push(h("div", { class: "tperr" }, [h("ha-icon", { icon: "mdi:alert", style: { "--mdc-icon-size": "15px" } }), " " + esc(a.sensor_error)]));
      const editing = !!a.deveui && this._ledit === a.deveui;
      if (this._lmsg && editing) body.push(h("div", { class: "lmsg" }, this._lmsg));
      if (editing) {
        const readings = probes.map((p, i) => ({ key: p.key, label: p.label || ("Probe " + (i + 1)), unit: "°C" }));
        body.push(limitEditor(this, a.deveui, readings, a.limits || null));
      }
      return h("div", { class: "ablock" + (a.alarm ? " alarm" : "") }, [head].concat(body));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + LIMIT_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:15px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:15px 16px}
        .ablock.wide{grid-column:span 2} @media (max-width:720px){.ablock.wide{grid-column:span 1}}
        .tpcols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin-top:4px} @media (max-width:560px){.tpcols{grid-template-columns:1fr}}
        .tptiles{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0 4px} @media (max-width:420px){.tptiles{grid-template-columns:1fr}}
        .ptile{border:1px solid var(--ms-line);border-radius:12px;padding:10px 12px}
        .ptop{display:flex;align-items:center;gap:7px;margin-bottom:5px} .pdotlg{width:9px;height:9px;border-radius:50%;flex:0 0 auto}
        .ptile .tptemp{font-size:26px} .ptile .tpname{margin:0}
        .tpcol{min-width:0} .tpcol .tpprobe{margin-top:0}
        .ablock.alarm{border-color:color-mix(in srgb,var(--ms-bad) 55%,var(--ms-line));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ms-bad) 28%,transparent)}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,#5bb4e6 16%,transparent);color:#5bb4e6} .aic.bad{background:color-mix(in srgb,var(--ms-bad) 16%,transparent);color:var(--ms-bad)} .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .abat{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:2px;flex:0 0 auto}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto} .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .tpprobe{display:flex;align-items:center;gap:14px;margin:11px 0 2px} .tpprobe ~ .tpprobe{border-top:1px solid var(--ms-line);padding-top:11px}
        .tptemp{font-size:31px;font-weight:740;color:var(--ms-ink);line-height:1} .tptemp small{font-size:14px;color:var(--ms-ink2);font-weight:600}
        .tptemp.hot{color:#ff7a59} .tptemp.cold{color:#5bb4e6} .tptemp.warn{color:var(--ms-warn)}
        .tpmeta{flex:1;min-width:0} .tpname{font-size:11px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.4px;margin-bottom:3px}
        .tppill{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px} .tppill .d{width:7px;height:7px;border-radius:50%;background:currentColor}
        .tppill.ok{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .tppill.hi{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
        .tppill.lo{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .tpmm{font-size:10.5px;color:var(--ms-ink2);margin-top:7px;display:flex;gap:12px} .tpmm b{color:var(--ms-ink);font-weight:700}
        .tptrend{margin-top:10px} .tpchips{display:flex;gap:8px;flex-wrap:wrap;margin-top:11px}
        .tpchip{border:1px solid var(--ms-line);border-radius:10px;padding:6px 10px;display:flex;align-items:center;gap:5px;font-size:12px;color:var(--ms-ink2)} .tpchip b{color:var(--ms-ink);font-weight:700} .tpchip ha-icon{--mdc-icon-size:15px}
        .tpchip.open{color:var(--ms-warn)} .tpchip.closed{color:var(--ms-good)} .tpchip.warnchip{color:var(--ms-warn)}
        .tpdoorrow{display:flex;align-items:center;gap:13px;margin:11px 0 2px} .tpprobe ~ .tpdoorrow,.tpdoorrow ~ .tpdoorrow{border-top:1px solid var(--ms-line);padding-top:11px}
        .tpdoorrow ha-icon{--mdc-icon-size:30px;flex:0 0 auto} .tpdoorrow.open{color:var(--ms-warn)} .tpdoorrow.closed{color:var(--ms-good)}
        .tpdmeta{min-width:0} .tpdstate{font-size:22px;font-weight:720;color:var(--ms-ink);line-height:1.1;margin-top:2px}
        .tpdoorrow.open .tpdstate{color:var(--ms-warn)}
        .tperr{margin-top:9px;font-size:11.5px;color:var(--ms-bad);display:flex;align-items:center;gap:4px}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._subs) { const live = new Set(); for (const st of items) for (const p of (st.attributes.probes || [])) live.add(st.entity_id + "|" + p.key); for (const k in this._subs) if (!live.has(k)) delete this._subs[k]; }
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Temperature probes"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ WS scene buttons / panels
  // Self-discovers the "scene_panel" role. One tile per button showing its last press (type + when) and today's
  // count, so WS101 / WS136 / WS156 triggers are visible on a dashboard.
  class SceneCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "scene_panel") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _evLabel(ev) { return { short_press: "Short", double_press: "Double", long_press: "Long", press: "Press", single_click: "Single", double_click: "Double" }[ev] || ev; }
    _targets() {                 // entities a press can turn on (scene / script / switch / light / …)
      const S = this._hass.states;
      return Object.keys(S).filter((id) => /^(script|scene|switch|light|input_boolean|automation|button|fan|cover)\./.test(id)).sort();
    }
    _actsFor(a, bkey) { return (a.actions || {})[bkey] || {}; }
    _adraft(dev, a) { this._adrafts = this._adrafts || {}; if (!this._adrafts[dev]) this._adrafts[dev] = JSON.parse(JSON.stringify(a.actions || {})); return this._adrafts[dev]; }
    _setAction(dev, bkey, ev, val) {
      const d = this._adrafts[dev]; if (!d) return; d[bkey] = d[bkey] || {};
      if (val && val.trim()) d[bkey][ev] = val.trim(); else delete d[bkey][ev];
      if (!Object.keys(d[bkey]).length) delete d[bkey];
    }
    async _saveActions(dev) {
      try { const r = await this._hass.callWS({ type: "milesight_lorawan/scene_actions/set", deveui: dev, actions: this._adrafts[dev] || {} });
        this._savedMsg = (r && r.ok) ? "✓ Actions saved" : "Could not save"; }
      catch (e) { this._savedMsg = "Could not save — " + ((e && e.message) || "error"); }
      this._editDev = null; delete (this._adrafts || {})[dev]; this._render();
      setTimeout(() => { this._savedMsg = null; this._render(); }, 5000);
    }
    _btn(a, b) {
      const pressed = b.last_at != null, acts = this._actsFor(a, b.key), keys = Object.keys(acts);
      return h("div", { class: "scbtn" + (pressed ? " on" : "") }, [
        h("div", { class: "scic" }, [h("ha-icon", { icon: pressed ? "mdi:gesture-tap" : "mdi:gesture-tap-button" })]),
        h("div", { class: "scmeta" }, [
          h("div", { class: "scname" }, esc(b.label)),
          h("div", { class: "sclast" }, pressed ? esc(b.last_label) + " · " + ago(b.last_at * 1000) : "—"),
          keys.length ? h("div", { class: "scact" }, keys.map((ev) => this._evLabel(ev) + " → " + acts[ev].replace(/^[^.]+\./, "")).join(" · ")) : null,
        ].filter(Boolean)),
        b.count_today ? h("span", { class: "sccount" }, b.count_today + "×") : null,
      ]);
    }
    _editor(st) {
      const a = st.attributes, dev = a.deveui, buttons = a.buttons || [];
      const evKeys = (a.event_keys && a.event_keys.length) ? a.event_keys : ["short_press"];
      const draft = this._adraft(dev, a);
      const tgts = this._targets(), dlId = "sctg-" + String(dev || "x").replace(/[^a-z0-9]/gi, "");
      const close = () => { this._editDev = null; delete (this._adrafts || {})[dev]; this._render(); };
      const rows = buttons.map((b) => h("div", { class: "scerow" }, [
        h("div", { class: "scelbl" }, esc(b.label)),
        h("div", { class: "scefields" }, evKeys.map((ev) => {
          const inp = h("input", { class: "scefi", type: "text", placeholder: "entity to turn on",
            value: (draft[b.key] && draft[b.key][ev]) || "", oninput: (e) => this._setAction(dev, b.key, ev, e.target.value) });
          inp.setAttribute("list", dlId);
          return h("label", { class: "scef" }, [h("span", {}, this._evLabel(ev)), inp]);
        })),
      ]));
      const panel = h("div", { class: "lmpanel", onclick: (e) => e.stopPropagation() }, [
        h("div", { class: "lmhead" }, [h("div", { class: "lmtitle" }, "Button actions"),
          h("button", { class: "lmx", title: "Close", onclick: close }, [h("ha-icon", { icon: "mdi:close" })])]),
        h("div", { class: "lmbody" }, [
          h("div", { class: "scehelp" }, "Pick a scene, script, switch or light to turn on for each press. The panel's labels are set on the device in Milesight ToolBox (they can't be changed over the air)."),
          ...rows,
          h("datalist", { id: dlId }, tgts.map((id) => h("option", { value: id }))),
        ]),
        h("div", { class: "lmfoot" }, [
          h("button", { class: "scbtnp primary", onclick: () => this._saveActions(dev) }, "Save actions"),
          h("button", { class: "scbtnp", onclick: close }, "Cancel"),
        ]),
      ]);
      const overlay = h("div", { class: "loverlay", tabindex: "-1", onclick: close,
        onkeydown: (e) => { if (e.key === "Escape") close(); } }, [panel]);
      setTimeout(() => { try { overlay.focus(); } catch (e) { /* not mounted */ } }, 0);
      return overlay;
    }
    _block(st) {
      const a = st.attributes, buttons = a.buttons || [], dev = a.deveui, editing = !!dev && this._editDev === dev;
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:gesture-tap-button" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Scene panel")),
          h("div", { class: "ahs" }, esc((a.model || "") + (a.area ? " · " + a.area : "") + ((a.events || []).length ? " · " + a.events.join(" / ") : "")))]),
        a.battery != null ? h("span", { class: "abat" }, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "15px" } }), " " + Math.round(a.battery) + "%"]) : null,
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const actBar = dev ? h("div", { class: "scbar" }, [
        editing ? null : h("button", { class: "scbtnp", onclick: () => { this._editDev = dev; this._render(); } }, [h("ha-icon", { icon: "mdi:gesture-double-tap", style: { "--mdc-icon-size": "14px" } }), " Edit button actions"]),
      ].filter(Boolean)) : null;
      return h("div", { class: "ablock" }, [head, h("div", { class: "scgrid" }, buttons.map((b) => this._btn(a, b))), actBar, editing ? this._editor(st) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + LIMIT_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:15px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:15px 16px}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)} .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .abat{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:2px;flex:0 0 auto}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto} .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .scgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(135px,1fr));gap:9px;margin-top:12px}
        .scbtn{border:1px solid var(--ms-line);border-radius:11px;padding:10px 11px;display:flex;align-items:center;gap:9px;position:relative}
        .scbtn.on{border-color:color-mix(in srgb,var(--ms-accent) 45%,var(--ms-line));background:color-mix(in srgb,var(--ms-accent) 7%,transparent)}
        .scic{width:30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center;flex:0 0 auto;background:color-mix(in srgb,var(--ms-ink) 8%,transparent);color:var(--ms-ink2)} .scbtn.on .scic{background:color-mix(in srgb,var(--ms-accent) 18%,transparent);color:var(--ms-accent)} .scic ha-icon{--mdc-icon-size:17px}
        .scmeta{flex:1;min-width:0} .scname{font-size:12.5px;font-weight:650;color:var(--ms-ink)} .sclast{font-size:11px;color:var(--ms-ink2);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .scact{font-size:10px;color:var(--ms-accent);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .sccount{position:absolute;top:8px;right:9px;font-size:10px;font-weight:700;color:var(--ms-accent)}
        .scbar{display:flex;gap:8px;margin-top:11px}
        .scbtnp{font:inherit;font-size:12px;color:var(--ms-ink);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:8px;padding:6px 11px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
        .scbtnp.primary{background:var(--ms-accent);border-color:var(--ms-accent);color:#fff}
        .sceditor{margin-top:11px;border-top:1px solid var(--ms-line);padding-top:11px}
        .scehelp{font-size:11px;color:var(--ms-ink2);margin-bottom:10px;line-height:1.4}
        .scerow{display:flex;gap:12px;align-items:flex-start;padding:7px 0;border-bottom:1px solid color-mix(in srgb,var(--ms-line) 60%,transparent);flex-wrap:wrap}
        .scelbl{flex:0 0 78px;font-size:12.5px;font-weight:650;color:var(--ms-ink);padding-top:6px}
        .scefields{flex:1 1 260px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
        .scef{display:flex;flex-direction:column;gap:3px} .scef span{font-size:10px;color:var(--ms-ink2)}
        .scefi{font:inherit;font-size:12px;color:var(--ms-ink);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:7px;padding:5px 8px;color-scheme:dark light}
        .scebtns{display:flex;gap:8px;margin-top:11px}
        .scsaved{font-size:11.5px;color:var(--ms-good);margin:6px 0 0}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Scene buttons"),
        this._savedMsg ? h("div", { class: "scsaved" }, this._savedMsg) : null,
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))].filter(Boolean)));
    }
  }

  // ================================================================ DS3604 e-ink display composer
  // Self-discovers the "display" role. Tabs for template 1/2, editable text + QR blocks, a live preview, and
  // Send / Refresh / Beep (via the milesight display_content service). Edits are local until Send.
  class DisplayCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "display") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _deviceId(eid) { try { const e = this._hass.entities && this._hass.entities[eid]; return e ? e.device_id : null; } catch (e) { return null; } }
    _draftFor(st) {               // lazy per-device draft of {template: {text_n / qr}}, seeded from reported content
      this._drafts = this._drafts || {};
      const id = st.entity_id;
      if (!this._drafts[id]) {
        const d = {}; const t = st.attributes.templates || {};
        for (const k of ["1", "2"]) { d[k] = {}; const tt = t[k] || {}; for (const b of (tt.blocks || [])) d[k][b.key] = b.text || ""; d[k].qrcode = tt.qr || ""; }
        this._drafts[id] = d;
      }
      return this._drafts[id];
    }
    _tabFor(st) { this._tabs = this._tabs || {}; return this._tabs[st.entity_id] || String(st.attributes.active || 1); }
    _readInputs(st) {             // copy the visible fields back into the draft (before switching tab or sending)
      const root = this.shadowRoot; if (!root) return;
      const d = this._draftFor(st)[this._tabFor(st)];
      root.querySelectorAll(`[data-dev="${st.entity_id}"] [data-block]`).forEach((el) => { d[el.getAttribute("data-block")] = el.value; });
    }
    _previewScreen(st, tab) {     // the .pvscreen children for the current draft (shared by first render + live sync)
      const d = this._draftFor(st)[tab];
      const lines = [];
      for (let n = 1; n <= 10; n++) { const tx = (d["text_" + n] || "").trim(); if (tx) lines.push(h("div", { class: "pvline" }, esc(tx))); }
      const qr = (d.qrcode || "").trim();
      return (lines.length || qr) ? lines.concat(qr ? [h("div", { class: "pvqr" }, [h("ha-icon", { icon: "mdi:qrcode" })])] : [])
                                  : [h("div", { class: "pvempty" }, "Empty")];
    }
    _tplFor(st, tab) { const dev = st.attributes.deveui, t = (this._tpls && dev) ? this._tpls[dev] : null; return (t && t[String(tab)]) || null; }
    _dispVals(st, tab) {          // the draft's text_1…text_10 + QR, keyed for the WYSIWYG renderer
      const d = this._draftFor(st)[tab], vals = {};
      for (let n = 1; n <= 10; n++) vals["text_" + n] = d["text_" + n] || "";
      vals.__qrseed = d.qrcode || "";
      return vals;
    }
    async _loadTpls() {
      try { const t = await this._hass.callWS({ type: "milesight_lorawan/ds3604_tpl/get" }); this._tpls = (t && t.templates) || {}; } catch (e) { this._tpls = {}; }
      this._render();
    }
    _preview(st, tab) {
      const tpl = this._tplFor(st, tab);
      if (tpl && tpl.geom) {      // WYSIWYG against the uploaded device template (full device-screen size)
        return h("div", { class: "pv wide" }, [
          h("div", { class: "dpvwrap" }, ds3604SVG(tpl.w || 400, tpl.h || 300, tpl.geom, this._dispVals(st, tab), null)),
          h("div", { class: "pvcap" }, "Template " + tab + " preview · device template"),
        ]);
      }
      return h("div", { class: "pv" }, [
        h("div", { class: "pvscreen" }, this._previewScreen(st, tab)),
        h("div", { class: "pvcap" }, "Template " + tab + " preview"),
      ]);
    }
    _syncPreview(st) {            // live-update the preview as the user types, without a full re-render (keeps focus)
      this._readInputs(st);
      const root = this.shadowRoot; if (!root) return;
      const scope = root.querySelector(`[data-dev="${CSS.escape(st.entity_id)}"]`); if (!scope) return;
      const tab = this._tabFor(st), wrap = scope.querySelector(".dpvwrap");
      if (wrap) { const tpl = this._tplFor(st, tab); if (tpl && tpl.geom) wrap.replaceChildren(ds3604SVG(tpl.w || 400, tpl.h || 300, tpl.geom, this._dispVals(st, tab), null)); return; }
      const screen = scope.querySelector(".pvscreen");
      if (screen) screen.replaceChildren(...this._previewScreen(st, tab));
    }
    _tplUploadRow(st, tab) {
      const dev = st.attributes.deveui, have = !!this._tplFor(st, tab);
      const inp = h("input", { type: "file", accept: ".json,application/json", style: { display: "none" }, onchange: (e) => this._uploadTpl(e, dev, tab) });
      return h("div", { class: "dtpl" }, [
        h("span", {}, have ? "✓ Preview matches this device's template" : "Upload the device's ToolBox .json so the preview matches exactly"),
        h("button", { onclick: () => { if (dev) inp.click(); } }, [h("ha-icon", { icon: "mdi:upload", style: { "--mdc-icon-size": "13px" } }), " Upload .json"]),
        have ? h("button", { onclick: () => this._clearTpl(dev, tab) }, "Reset") : null, inp,
      ].filter(Boolean));
    }
    async _uploadTpl(e, dev, tab) {
      const f = e && e.target && e.target.files && e.target.files[0]; if (!f || !dev) return;
      let text; try { text = await f.text(); } catch (_) { return; }
      try {
        const r = await this._hass.callWS({ type: "milesight_lorawan/ds3604_tpl/set", deveui: dev, slot: Number(tab), template: text });
        this._tpls = this._tpls || {}; this._tpls[dev] = this._tpls[dev] || {}; this._tpls[dev][String(tab)] = r && r.geom;
      } catch (err) { /* invalid file — leave the built-in preview in place */ }
      this._render();
    }
    async _clearTpl(dev, tab) {
      try { await this._hass.callWS({ type: "milesight_lorawan/ds3604_tpl/clear", deveui: dev, slot: Number(tab) }); } catch (_) { /* */ }
      if (this._tpls && this._tpls[dev]) delete this._tpls[dev][String(tab)];
      this._render();
    }
    _send(st, extra) {
      this._readInputs(st);
      const dev = this._deviceId(st.entity_id); if (!dev) return;
      const tab = this._tabFor(st), d = this._draftFor(st)[tab];
      const data = { device_id: dev, template: Number(tab), force: true };
      for (let n = 1; n <= 10; n++) data["text_" + n] = d["text_" + n] || "";
      data.qrcode = d.qrcode || "";
      Object.assign(data, extra || {});
      try { this._hass.callService("milesight_lorawan", "display_content", data); } catch (e) { /* surfaced by HA */ }
    }
    _cmd(st, extra) {             // refresh / beep without resending text
      const dev = this._deviceId(st.entity_id); if (!dev) return;
      try { this._hass.callService("milesight_lorawan", "display_content", Object.assign({ device_id: dev, template: Number(this._tabFor(st)) }, extra)); } catch (e) { /* surfaced */ }
    }
    _switchTab(st, tab) { this._readInputs(st); this._tabs = this._tabs || {}; this._tabs[st.entity_id] = tab; this._render(); }
    _block(st) {
      const a = st.attributes, tab = this._tabFor(st), d = this._draftFor(st)[tab];
      const head = h("div", { class: "ahd" }, [
        h("div", { class: "aic" }, [h("ha-icon", { icon: "mdi:monitor-dashboard" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Display")),
          h("div", { class: "ahs" }, esc((a.model || "DS3604") + (a.area ? " · " + a.area : "") + (a.active ? " · showing T" + a.active : "")))]),
        a.battery != null ? h("span", { class: "abat" }, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "15px" } }), " " + Math.round(a.battery) + "%"]) : null,
        h("span", { class: "adot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
      ]);
      const tabs = h("div", { class: "dtabs" }, ["1", "2"].map((t) => h("div", { class: "dtab" + (t === tab ? " on" : "") + (String(a.active) === t ? " live" : ""), onclick: () => t !== tab && this._switchTab(st, t) }, "Template " + t)));
      // With a device template uploaded, show exactly the text slots it defines (text_<id+1>), labelled by the
      // element's own default text; otherwise the generic 6. This keeps every slot (e.g. house rules, time) editable.
      const tpl = this._tplFor(st, tab);
      const defs = {}; if (tpl && tpl.slots) for (const s of tpl.slots) defs[s.key] = s.default || "";
      const nums = (tpl && tpl.geom) ? Array.from(new Set(tpl.geom.filter((g) => /^text_\d+$/.test(g.key)).map((g) => parseInt(g.key.split("_")[1], 10)))).sort((x, y) => x - y) : [1, 2, 3, 4, 5, 6];
      const fields = [];
      for (const n of nums) { const hint = (defs["text_" + n] || "").slice(0, 22); fields.push(h("label", { class: "dfield" }, [
        h("span", {}, "Text " + n + (hint ? " · " + hint : "")),
        h("input", { type: "text", maxlength: "64", "data-block": "text_" + n, value: d["text_" + n] || "", placeholder: defs["text_" + n] || "—", oninput: () => this._syncPreview(st) })])); }
      fields.push(h("label", { class: "dfield" }, [h("span", {}, [h("ha-icon", { icon: "mdi:qrcode", style: { "--mdc-icon-size": "13px" } }), " QR / link"]),
        h("input", { type: "text", maxlength: "128", "data-block": "qrcode", value: d.qrcode || "", placeholder: "https://…", oninput: () => this._syncPreview(st) })]));
      const actions = h("div", { class: "dactions" }, [
        h("button", { class: "primary", onclick: () => this._send(st, { show: true }) }, [h("ha-icon", { icon: "mdi:send", style: { "--mdc-icon-size": "15px" } }), " Send & show"]),
        h("button", { onclick: () => this._cmd(st, { refresh: true }) }, "Refresh"),
        h("button", { onclick: () => this._cmd(st, { beep: true }) }, "Beep"),
      ]);
      const err = a.error ? h("div", { class: "derr" }, [h("ha-icon", { icon: "mdi:monitor-off", style: { "--mdc-icon-size": "14px" } }), " " + esc(a.error)]) : null;
      return h("div", { class: "ablock", "data-dev": st.entity_id }, [head, tabs,
        h("div", { class: "dbody" }, [h("div", { class: "dform" }, fields), h("div", {}, [this._preview(st, tab), this._tplUploadRow(st, tab)])]), actions, err, this._autoSection(st)].filter(Boolean));
    }
    async _loadAuto() {
      try { const r = await this._hass.callWS({ type: "milesight_lorawan/display_auto/list" }); this._auto = (r && r.configs) || {}; }
      catch (e) { this._auto = {}; }
      this._autoDrafts = {};   // re-seed drafts now that the saved configs are in
      this._render();
    }
    async _saveAuto(dev, config) {
      try { const r = await this._hass.callWS({ type: "milesight_lorawan/display_auto/set", deveui: dev, config }); this._auto = this._auto || {}; this._auto[dev] = (r && r.config) || {}; }
      catch (e) { /* surfaced by HA */ }
      this._render();
    }
    // per-display auto-switch: flip to Template 2 when a chosen sensor crosses a threshold (and back)
    _autoSection(st) {
      const a = st.attributes, dev = a.deveui;
      if (!dev) return null;
      const cfg = (this._auto && this._auto[dev]) || {};
      this._autoDrafts = this._autoDrafts || {};
      if (!this._autoDrafts[dev]) this._autoDrafts[dev] = { source: cfg.source || "", threshold: cfg.threshold == null ? "" : cfg.threshold, direction: cfg.direction || "above", beeps: cfg.beeps == null ? 3 : cfg.beeps, enabled: !!cfg.enabled };
      const d = this._autoDrafts[dev];
      const set = (k) => (e) => { this._autoDrafts[dev] = Object.assign({}, d, { [k]: e.target.value }); };
      const setR = (k) => (e) => { this._autoDrafts[dev] = Object.assign({}, d, { [k]: e.target.value }); this._render(); };
      const S = this._hass.states;
      const sensors = Object.keys(S).filter((id) => id.indexOf("sensor.") === 0 && isFinite(parseFloat(S[id].state))).sort();
      const dlId = "ms-ds-src-" + dev.replace(/[^a-z0-9]/gi, "");
      const srcInput = h("input", { type: "text", placeholder: "sensor.co2_meeting_room", value: d.source || "", oninput: set("source") });
      srcInput.setAttribute("list", dlId);
      const armed = !!(a.warn_seen && (Date.now() / 1000 - a.warn_seen) < 210);
      const unit = a.warn_src_unit ? " " + a.warn_src_unit : "";
      let status = null;
      if (d.enabled) {
        if (!srcInput || !d.source || d.threshold === "") status = h("div", { class: "dstat warn" }, "Pick a sensor and a threshold, then Save.");
        else if (!armed) status = h("div", { class: "dstat warn" }, "⚠ On here but the controller isn't running yet — click Save auto-switch.");
        else { const over = a.warn_want === "warning"; status = h("div", { class: "dstat " + (over ? "bad" : "ok") }, "Armed · " + (a.warn_src_label || d.source) + " now " + (a.warn_src_db != null ? a.warn_src_db + unit : "—") + " · " + (d.direction === "below" ? "≤" : "≥") + " " + a.warn_src_limit + " → " + (over ? "ALERT (T2)" : "normal (T1)") + " · checked " + ago(a.warn_seen * 1000)); }
      }
      const errLine = a.warn_error ? h("div", { class: "dstat bad" }, "⛔ " + esc(a.warn_error)) : null;
      const wlog = a.warn_log || [];
      const hist = wlog.length ? h("div", { class: "dstat" }, wlog.slice(0, 3).map((ev) => h("div", { class: "pwlog" }, (ev.kind === "warn" ? "⚠ to T2" : "✓ to T1") + " · " + new Date(ev.at * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) + (ev.db != null ? " · " + ev.db : "")))) : null;
      const collect = () => { const dd = this._autoDrafts[dev]; return { source: dd.source, threshold: dd.threshold, direction: dd.direction, beeps: dd.beeps, enabled: dd.enabled ? 1 : 0 }; };
      return h("div", { class: "dauto" }, [
        h("div", { class: "dautoh" }, [h("ha-icon", { icon: "mdi:swap-horizontal-bold", style: { "--mdc-icon-size": "15px" } }), " Auto-switch to Template 2 on a sensor"]),
        status, errLine, hist,
        h("div", { class: "dautorow" }, [
          h("label", {}, [h("span", {}, "Enable"), h("select", { oninput: (e) => { this._autoDrafts[dev] = Object.assign({}, d, { enabled: e.target.value === "1" }); this._render(); } }, [["0", "Off"], ["1", "On"]].map(([v, l]) => h("option", Object.assign({ value: v }, (d.enabled ? "1" : "0") === v ? { selected: true } : {}), l)))]),
          h("label", { style: { flex: "2 1 170px" } }, [h("span", {}, "Sensor"), srcInput, h("datalist", { id: dlId }, sensors.slice(0, 500).map((id) => h("option", { value: id })))]),
        ]),
        h("div", { class: "dautorow" }, [
          h("label", {}, [h("span", {}, "Alert when"), h("select", { oninput: setR("direction") }, [["above", "at / above"], ["below", "at / below"]].map(([v, l]) => h("option", Object.assign({ value: v }, d.direction === v ? { selected: true } : {}), l)))]),
          h("label", {}, [h("span", {}, "Threshold"), h("input", { type: "number", value: d.threshold == null ? "" : String(d.threshold), oninput: set("threshold") })]),
          h("label", {}, [h("span", {}, "Beeps"), h("input", { type: "number", value: d.beeps == null ? "" : String(d.beeps), oninput: set("beeps") })]),
        ]),
        h("div", { class: "dactions", style: { marginTop: "8px" } }, [h("button", { class: "primary", onclick: () => this._saveAuto(dev, collect()) }, "Save auto-switch")]),
      ]);
    }
    _render() {
      if (!this._hass) return;
      if (this._autoLoaded === undefined) { this._autoLoaded = true; this._loadAuto(); }   // per-display auto-switch configs (once)
      if (this._tplsLoaded === undefined) { this._tplsLoaded = true; this._loadTpls(); }    // uploaded device templates (once)
      this._css = MON_CSS + `
        .dpvwrap{max-width:420px;width:100%}
        .pv.wide{max-width:440px;flex:1 1 360px}
        .dtpl{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:7px}
        .dtpl span{font-size:10px;color:var(--ms-ink2);flex:1 1 120px;line-height:1.3}
        .dtpl button{font:inherit;font-size:11px;color:var(--ms-ink);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:7px;padding:4px 8px;cursor:pointer}
        .dauto{border-top:1px solid var(--ms-line);margin-top:12px;padding-top:11px}
        .dautoh{font-size:11.5px;font-weight:650;color:var(--ms-ink);display:flex;align-items:center;gap:5px;margin-bottom:8px}
        .dautorow{display:flex;gap:9px;flex-wrap:wrap;margin-bottom:8px}
        .dautorow label{display:flex;flex-direction:column;gap:3px;flex:1 1 90px}.dautorow label span{font-size:10.5px;color:var(--ms-ink2)}
        .dautorow input,.dautorow select{font:inherit;font-size:12.5px;color:var(--ms-ink);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:7px;padding:6px 8px;color-scheme:dark light}
        .dstat{font-size:11px;color:var(--ms-ink2);margin-bottom:7px;line-height:1.4}.dstat.ok{color:var(--ms-good)}.dstat.warn{color:var(--ms-warn)}.dstat.bad{color:var(--ms-bad)}
        .dstat .pwlog{font-variant-numeric:tabular-nums}
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:15px;margin-top:2px}
        .ablock{border:1px solid var(--ms-line);border-radius:14px;padding:15px 16px;max-width:100%;box-sizing:border-box}
        .ahd{display:flex;align-items:center;gap:11px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)} .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .abat{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:2px;flex:0 0 auto}
        .adot{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px;flex:0 0 auto} .adot i{width:7px;height:7px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .dtabs{display:flex;gap:7px;margin:12px 0 11px}
        .dtab{font-size:12px;font-weight:600;padding:5px 12px;border:1px solid var(--ms-line);border-radius:8px;color:var(--ms-ink2);cursor:pointer;position:relative}
        .dtab.on{background:color-mix(in srgb,var(--ms-accent) 16%,transparent);color:var(--ms-ink);border-color:color-mix(in srgb,var(--ms-accent) 40%,var(--ms-line))}
        .dtab.live::after{content:"●";color:var(--ms-good);font-size:8px;position:absolute;top:3px;right:4px}
        .dbody{display:flex;gap:14px;flex-wrap:wrap}
        .dform{flex:1 1 200px;min-width:0;display:flex;flex-direction:column;gap:7px}
        .dfield{display:flex;flex-direction:column;gap:3px} .dfield span{font-size:10.5px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:3px}
        .dfield input{background:color-mix(in srgb,var(--ms-ink) 5%,transparent);border:1px solid var(--ms-line);border-radius:8px;padding:7px 9px;color:var(--ms-ink);font:inherit;font-size:12.5px}
        .dfield input:focus{outline:none;border-color:var(--ms-accent)}
        .pv{flex:1 1 150px;max-width:240px;min-width:0;display:flex;flex-direction:column;gap:5px}
        .pvscreen{background:#f4f4ee;border:1px solid var(--ms-line);border-radius:8px;min-height:150px;padding:11px 12px;display:flex;flex-direction:column;gap:6px}
        .pvline{color:#16181c;font-size:13px;font-weight:600;line-height:1.25;word-break:break-word}
        .pvqr{margin-top:auto;color:#16181c;align-self:flex-start} .pvqr ha-icon{--mdc-icon-size:40px}
        .pvempty{color:#9aa0a6;font-size:12px;margin:auto}
        .pvcap{font-size:10px;color:var(--ms-ink2);text-align:center}
        .dactions{display:flex;gap:8px;margin-top:12px} .dactions button{border:1px solid var(--ms-line);background:none;color:var(--ms-ink);border-radius:9px;padding:8px 12px;font:inherit;font-size:12.5px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
        .dactions button:hover{background:color-mix(in srgb,var(--ms-ink) 8%,transparent)}
        .dactions .primary{background:var(--ms-accent);border-color:var(--ms-accent);color:#fff}
        .derr{margin-top:10px;font-size:11.5px;color:var(--ms-bad);display:flex;align-items:center;gap:4px}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      if (this._drafts) { const live = new Set(items.map((s) => s.entity_id)); for (const k in this._drafts) if (!live.has(k)) delete this._drafts[k]; }
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Displays"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ AT101 GNSS / Wi-Fi asset tracker
  // Self-discovers the "asset_tracker" role. A live OpenStreetMap embed (keyless) with the asset marked, the
  // moving / stopped + geofence status, distance travelled, and tamper / tilt / temperature. Wi-Fi fallback with
  // no GNSS fix. A tamper, geofence breach or temperature alarm highlights the card.
  class TrackerCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "asset_tracker") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _map(a) {
      const hasFix = a.lat != null && a.lon != null;
      if (!hasFix) {
        return h("div", { class: "tkmap wifi" }, [
          h("ha-icon", { class: "wifiic", icon: a.wifi_only ? "mdi:wifi" : "mdi:crosshairs-question" }),
          h("span", { class: "tktag" }, a.wifi_only ? ("Wi-Fi scan · " + (a.wifi_aps || 0) + " APs") : "Waiting for a position fix"),
        ]);
      }
      const lat = a.lat, lon = a.lon, dLon = 0.008, dLat = 0.005;
      const bbox = [lon - dLon, lat - dLat, lon + dLon, lat + dLat].map((x) => x.toFixed(6)).join("%2C");
      const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)}%2C${lon.toFixed(6)}`;
      const link = `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=16/${lat.toFixed(5)}/${lon.toFixed(5)}`;
      return h("div", { class: "tkmap" }, [
        h("iframe", { class: "osm", src, loading: "lazy", referrerpolicy: "no-referrer", title: "Map" }),
        h("span", { class: "tktag" }, "GNSS fix · " + ago(a.last_seen ? a.last_seen * 1000 : null)),
        h("a", { class: "tklink", href: link, target: "_blank", rel: "noopener noreferrer" }, "Open in OSM ↗"),
      ]);
    }
    _tile(val, label) {
      return h("div", { class: "tktile" }, [h("div", { class: "v" }, val == null ? "—" : [_airFmt(val, ""), h("small", {}, " km")]), h("div", { class: "k" }, label)]);
    }
    _block(st) {
      const a = st.attributes;
      const head = h("div", { class: "tkhd" }, [
        h("div", { class: "aic" + (a.alarm ? " bad" : "") }, [h("ha-icon", { icon: "mdi:map-marker-radius" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Tracker")),
          h("div", { class: "ahs" }, esc((a.model || "AT101") + (a.area ? " · " + a.area : "")))]),
        a.battery != null ? h("span", { class: "abat" }, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "15px" } }), " " + Math.round(a.battery) + "%"]) : null,
      ]);
      const status = h("div", { class: "tkstatus" }, [
        h("span", { class: "tkbig " + (a.moving ? "moving" : "stopped") }, [h("ha-icon", { icon: a.moving ? "mdi:arrow-right-bold" : "mdi:stop" }), " " + (a.motion_label || "—")]),
        a.geofence ? h("span", { class: "tkbadge " + (a.geofence === "outside" ? "out" : "in") }, [h("span", { class: "d" }), a.geofence === "outside" ? "Left geofence" : "Inside geofence"]) : null,
        h("span", { class: "tkcoord" }, a.lat != null ? a.lat.toFixed(4) + ", " + a.lon.toFixed(4) : (a.wifi_only ? "Wi-Fi position" : "No fix")),
      ].filter(Boolean));
      const tiles = h("div", { class: "tktiles" }, [this._tile(a.distance_today, "today"), this._tile(a.distance_week, "this week"), this._tile(a.distance_month, "this month")]);
      const chips = [];
      if (a.temperature != null) chips.push(h("div", { class: "tkchip" + (a.temp_alarm ? " bad" : "") }, [h("ha-icon", { icon: "mdi:thermometer" }), " ", h("b", {}, _airFmt(a.temperature, "") + " °C")]));
      if (a.tamper) chips.push(h("div", { class: "tkchip bad" }, [h("ha-icon", { icon: "mdi:alert" }), " Removed from mount"]));
      else if (a.tamper === false) chips.push(h("div", { class: "tkchip" }, [h("ha-icon", { icon: "mdi:check-circle-outline" }), " Mounted"]));
      if (a.tilt) chips.push(h("div", { class: "tkchip warn" }, [h("ha-icon", { icon: "mdi:angle-acute" }), " Tilted"]));
      const body = h("div", { class: "tkbody" }, [status, tiles, chips.length ? h("div", { class: "tkchips" }, chips) : null].filter(Boolean));
      return h("div", { class: "tkblock" + (a.alarm ? " alarm" : "") }, [head, this._map(a), body]);
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:16px;margin-top:2px}
        .tkblock{border:1px solid var(--ms-line);border-radius:14px;overflow:hidden;background:color-mix(in srgb,var(--ms-ink) 2%,transparent)}
        .tkblock.alarm{border-color:color-mix(in srgb,var(--ms-bad) 55%,var(--ms-line))}
        .tkhd{display:flex;align-items:center;gap:11px;padding:14px 16px 10px}
        .aic{flex:0 0 auto;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)} .aic.bad{background:color-mix(in srgb,var(--ms-bad) 15%,transparent);color:var(--ms-bad)} .aic ha-icon{--mdc-icon-size:19px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14.5px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .abat{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:2px;flex:0 0 auto}
        .tkmap{position:relative;height:170px;border-top:1px solid var(--ms-line);border-bottom:1px solid var(--ms-line);background:color-mix(in srgb,var(--ms-ink) 8%,transparent)}
        .tkmap .osm{width:100%;height:100%;border:0;display:block;filter:saturate(.9)}
        .tkmap.wifi{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--ms-ink2)} .tkmap.wifi .wifiic{--mdc-icon-size:34px;color:var(--ms-accent)}
        .tktag{position:absolute;left:10px;top:10px;font-size:11px;background:color-mix(in srgb,var(--ms-ink) 82%,transparent);border:1px solid var(--ms-line);border-radius:7px;padding:4px 9px;color:var(--ms-ink2)}
        .tkmap.wifi .tktag{position:static;background:none;border:0;padding:0}
        .tklink{position:absolute;right:10px;bottom:10px;font-size:11px;background:color-mix(in srgb,var(--ms-ink) 82%,transparent);border:1px solid var(--ms-line);border-radius:7px;padding:4px 9px;color:var(--ms-accent);text-decoration:none}
        .tkbody{padding:12px 16px 15px}
        .tkstatus{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
        .tkbig{font-size:18px;font-weight:720;display:inline-flex;align-items:center;gap:5px} .tkbig ha-icon{--mdc-icon-size:18px} .tkbig.moving{color:var(--ms-accent)} .tkbig.stopped{color:var(--ms-ink)}
        .tkbadge{font-size:11px;font-weight:700;padding:4px 11px;border-radius:999px;display:inline-flex;align-items:center;gap:6px} .tkbadge .d{width:7px;height:7px;border-radius:50%;background:currentColor}
        .tkbadge.in{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)} .tkbadge.out{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
        .tkcoord{font-size:11.5px;color:var(--ms-ink2);margin-left:auto;font-variant-numeric:tabular-nums}
        .tktiles{display:flex;gap:9px} .tktile{flex:1;border:1px solid var(--ms-line);border-radius:10px;padding:8px 10px;text-align:center} .tktile .v{font-size:15px;font-weight:700;color:var(--ms-ink)} .tktile .v small{font-size:10px;color:var(--ms-ink2)} .tktile .k{font-size:10px;color:var(--ms-ink2);margin-top:2px}
        .tkchips{display:flex;gap:8px;flex-wrap:wrap;margin-top:11px}
        .tkchip{border:1px solid var(--ms-line);border-radius:10px;padding:6px 10px;display:flex;align-items:center;gap:5px;font-size:12px;color:var(--ms-ink2)} .tkchip b{color:var(--ms-ink);font-weight:700} .tkchip ha-icon{--mdc-icon-size:15px}
        .tkchip.warn{color:var(--ms-warn);border-color:color-mix(in srgb,var(--ms-warn) 40%,var(--ms-line))}
        .tkchip.bad{color:var(--ms-bad);border-color:color-mix(in srgb,var(--ms-bad) 45%,var(--ms-line))}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Asset trackers"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ WS201 consumable supplies
  // Self-discovers the "supplies" role. One tile per WS201 dispenser: a roll filled to what's left, % remaining,
  // low / out badge, estimated days-to-empty from the drain rate, and the last-refilled note.
  class SuppliesCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "supplies" && scopeMatch(this._cfg || {}, a)) { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device).localeCompare(String(y.attributes.device)));
    }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _roll(rem, status) {
      const p = clamp(num(rem) || 0, 0, 100), col = status === "out" ? "var(--ms-bad)" : status === "low" ? "var(--ms-warn)" : "var(--ms-good)";
      const top = 8 + (1 - p / 100) * 64, hgt = (p / 100) * 64;
      return svgNS(`<svg width="58" height="78" viewBox="0 0 60 78">
        <rect x="6" y="8" width="48" height="64" rx="6" fill="color-mix(in srgb,var(--ms-ink) 10%,transparent)" stroke="var(--ms-line)"/>
        <rect x="6" y="${top.toFixed(1)}" width="48" height="${hgt.toFixed(1)}" rx="0" fill="${col}" opacity="0.5"/>
        <ellipse cx="30" cy="8" rx="24" ry="6" fill="color-mix(in srgb,var(--ms-ink) 16%,transparent)" stroke="var(--ms-line)"/>
        <circle cx="30" cy="48" r="7" fill="var(--ms-surface,#12161d)" stroke="var(--ms-line)"/></svg>`);
    }
    _since(ts) { const d = (Date.now() - ts * 1000) / 86400000; return d < 1 ? ago(ts * 1000) : Math.round(d) + (Math.round(d) === 1 ? " day ago" : " days ago"); }
    _block(st) {
      const a = st.attributes, status = a.status || "ok";
      const head = h("div", { class: "suhd" }, [
        h("div", { class: "suic " + status }, [h("ha-icon", { icon: "mdi:paper-roll" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Dispenser")),
          h("div", { class: "ahs" }, esc((a.model || "WS201") + (a.area ? " · " + a.area : "")))]),
        h("span", { class: "sumeta" }, [
          a.battery != null ? h("span", { class: "abat" }, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "14px" } }), " " + Math.round(a.battery) + "%"]) : null,
          h("span", { class: "sudot" }, [h("i", {}), " " + ago(a.last_seen ? a.last_seen * 1000 : null)]),
        ]),
      ]);
      const badge = h("div", { class: "subadge " + status }, [h("span", { class: "d" }),
        status === "out" ? "Replace now" : status === "low" ? "Low" : "In stock"]);
      const hero = h("div", { class: "suhero" }, [this._roll(a.remaining, status),
        h("div", {}, [h("div", { class: "subig " + status }, [a.remaining == null ? "—" : String(a.remaining), h("small", {}, " %")]), badge])]);
      const lines = [];
      if (a.days_left != null) lines.push(h("span", {}, ["~", h("b", {}, a.days_left + (a.days_left === 1 ? " day" : " days")), " to empty" + (a.rate ? " · −" + a.rate + " %/day" : "")]));
      else if (status === "out") lines.push(h("span", {}, "Empty within a day"));
      else lines.push(h("span", {}, "Learning the drain rate…"));
      if (a.refilled_at) lines.push(h("span", { class: status === "ok" && !a.days_left ? "hi" : "" }, "Refilled " + this._since(a.refilled_at)));
      const meta = h("div", { class: "sumeta" }, lines);
      return h("div", { class: "sublock " + status }, [head, hero, meta]);
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px;margin-top:2px}
        .sublock{border:1px solid var(--ms-line);border-radius:14px;padding:15px 16px}
        .sublock.low{border-color:color-mix(in srgb,var(--ms-warn) 50%,var(--ms-line))}
        .sublock.out{border-color:color-mix(in srgb,var(--ms-bad) 55%,var(--ms-line))}
        .suhd{display:flex;align-items:center;gap:10px}
        .suic{flex:0 0 auto;width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-good) 15%,transparent);color:var(--ms-good)} .suic.low{background:color-mix(in srgb,var(--ms-warn) 16%,transparent);color:var(--ms-warn)} .suic.out{background:color-mix(in srgb,var(--ms-bad) 16%,transparent);color:var(--ms-bad)} .suic ha-icon{--mdc-icon-size:18px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .abat{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:2px;flex:0 0 auto}
        .sumeta{flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:3px}
        .sudot{font-size:10.5px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px}
        .sudot i{width:6px;height:6px;border-radius:50%;background:var(--ms-good);display:inline-block}
        .suhero{display:flex;align-items:center;gap:15px;margin:11px 0 4px}
        .subig{font-size:29px;font-weight:740;color:var(--ms-ink);line-height:1} .subig small{font-size:13px;color:var(--ms-ink2);font-weight:600}
        .subig.low{color:var(--ms-warn)} .subig.out{color:var(--ms-bad)}
        .subadge{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;margin-top:6px} .subadge .d{width:7px;height:7px;border-radius:50%;background:currentColor}
        .subadge.ok{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .subadge.low{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .subadge.out{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
        .sumeta{font-size:11.5px;color:var(--ms-ink2);margin-top:9px;border-top:1px solid var(--ms-line);padding-top:9px;display:flex;flex-direction:column;gap:3px} .sumeta b{color:var(--ms-ink);font-weight:700} .sumeta .hi{color:var(--ms-ink);font-weight:600}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Supplies"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ Presence (WS202 PIR + light)
  // Self-discovering: finds every WS202 presence role and shows motion active/clear, a bright/dim day badge,
  // today's motion count / active time and battery. Hides itself when there are no WS202 sensors.
  class PresenceCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { const st = S[id], a = st.attributes; if (a && a.milesight_role === "presence") { if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => (((y.attributes.active ? 1 : 0) - (x.attributes.active ? 1 : 0)) || String(x.attributes.device).localeCompare(String(y.attributes.device))));
    }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _dur(s) { if (s == null) return null; s = Math.round(s); if (s < 60) return s + "s"; const m = Math.round(s / 60); return m < 60 ? m + " min" : (Math.floor(m / 60) + "h " + (m % 60) + "m"); }
    _block(st) {
      const a = st.attributes, on = a.active === true, unknown = a.active == null;
      const state = on ? "on" : unknown ? "idle" : "off";
      const head = h("div", { class: "prhd" }, [
        h("div", { class: "pric " + state }, [h("ha-icon", { icon: on ? "mdi:motion-sensor" : "mdi:motion-sensor-off" })]),
        h("div", { class: "ahl" }, [h("div", { class: "ahn" }, esc(a.device || "Sensor")),
          h("div", { class: "ahs" }, esc((a.model || "WS202") + (a.area ? " · " + a.area : "")))]),
        a.light ? h("span", { class: "prlight " + a.light }, [h("ha-icon", { icon: a.light === "bright" ? "mdi:white-balance-sunny" : "mdi:weather-night", style: { "--mdc-icon-size": "14px" } }), " " + (a.light === "bright" ? "Daylight" : "Dark")]) : null,
      ].filter(Boolean));
      const sub = on ? ("Active" + (a.since ? " for " + this._dur((Date.now() - a.since * 1000) / 1000) : ""))
        : unknown ? "Waiting for data"
          : (a.last_motion ? "Last seen " + ago(a.last_motion * 1000) : "No motion yet");
      const hero = h("div", { class: "prhero " + state }, [
        h("div", { class: "prbig" }, on ? "Motion" : unknown ? "—" : "Clear"),
        h("div", { class: "prsub" }, sub)]);
      const lines = [];
      const cnt = num(a.count_today);
      if (cnt != null) lines.push(h("span", {}, [h("b", {}, String(cnt)), cnt === 1 ? " trigger today" : " triggers today"]));
      const act = this._dur(a.active_today_s);
      if (act && num(a.active_today_s) > 0) lines.push(h("span", {}, [h("b", {}, act), " active today"]));
      if (a.battery != null) lines.push(h("span", {}, [h("ha-icon", { icon: "mdi:battery", style: { "--mdc-icon-size": "13px" } }), " " + Math.round(a.battery) + "%"]));
      return h("div", { class: "prblock " + state }, [head, hero, lines.length ? h("div", { class: "prmeta" }, lines) : null].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + `
        .agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px;margin-top:2px}
        .prblock{border:1px solid var(--ms-line);border-radius:14px;padding:15px 16px}
        .prblock.on{border-color:color-mix(in srgb,var(--ms-warn) 50%,var(--ms-line))}
        .prhd{display:flex;align-items:center;gap:10px}
        .pric{flex:0 0 auto;width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-ink) 10%,transparent);color:var(--ms-ink2)}
        .pric.on{background:color-mix(in srgb,var(--ms-warn) 17%,transparent);color:var(--ms-warn)} .pric ha-icon{--mdc-icon-size:18px}
        .ahl{flex:1 1 auto;min-width:0} .ahn{font-size:14px;font-weight:650;color:var(--ms-ink);line-height:1.1}
        .ahs{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .prlight{font-size:10.5px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:2px;flex:0 0 auto;padding:2px 8px;border-radius:999px;border:1px solid var(--ms-line)}
        .prlight.bright{color:var(--ms-warn)} .prlight.dim{color:var(--ms-ink2)}
        .prhero{margin:12px 0 2px} .prbig{font-size:26px;font-weight:740;color:var(--ms-ink2);line-height:1} .prhero.on .prbig{color:var(--ms-warn)}
        .prsub{font-size:12px;color:var(--ms-ink2);margin-top:3px}
        .prmeta{font-size:11.5px;color:var(--ms-ink2);margin-top:11px;border-top:1px solid var(--ms-line);padding-top:9px;display:flex;flex-wrap:wrap;gap:4px 14px} .prmeta b{color:var(--ms-ink);font-weight:700} .prmeta ha-icon{vertical-align:-2px}
      `;
      const items = this._find();
      if (!items.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [h("p", { class: "title", style: { marginBottom: "6px" } }, "Presence & motion"),
        h("div", { class: "agrid" }, items.map((st) => this._block(st)))]));
    }
  }

  // ================================================================ Team chat (in-app messaging)
  // Talks to the integration's websocket commands (milesight_lorawan/chat/*): loads channels + history, subscribes
  // for live messages, and sends. Channels include Site + topics and the system-fed Alerts / Jobs threads.
  const CHAT_COLORS = ["#8e7cc3", "#4ab0c4", "#ff8a5c", "#36c08a", "#e6a23c", "#4aa3ff", "#db4437", "#7e8bff"];
  class ChatCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
    setConfig(cfg) {
      this._cfg = cfg || {}; this._draft = ""; this._push = true; this._view = "list"; this._active = this._cfg.channel || null;
      try { const c = new URLSearchParams(location.search).get("channel"); if (c) this._active = c; } catch (e) { /* */ }
    }
    _avatar(name, me) {
      const n = String(name || "?"), init = n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";
      let h2 = 0; for (let i = 0; i < n.length; i++) h2 = (h2 * 31 + n.charCodeAt(i)) >>> 0;
      return h("div", { class: "av", style: { background: me ? "var(--ms-accent)" : CHAT_COLORS[h2 % CHAT_COLORS.length] } }, init);
    }
    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (first) { this._init(); }
      else if (this._channels === null && !this._retryTimer && !this._unsub) { this._gaveUp = false; this._retry = 0; this._init(); }
    }
    async _init() {
      this._push = this._push !== false; this._draft = this._draft || "";
      if (!this._hass || !this._hass.connection) { this._scheduleRetry(); return; }
      const want = this._active || null;                 // a deep-linked channel (push / device Discuss) opens straight to it
      try {
        const r = await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/list", channel: want || undefined });
        this._hub = r.hub; this._channels = r.channels || []; this._dms = r.dms || []; this._people = r.people || [];
        this._workers = r.workers || []; this._roster = r.roster || []; this._online = r.online || []; this._canManage = !!r.can_manage;
        this._uid = r.me || (this._hass.user && this._hass.user.id) || null;
        this._myName = r.me_name || (this._hass.user && this._hass.user.name) || null;
        this._retry = 0; this._gaveUp = false;
        if (want) { this._active = want; this._messages = r.messages || []; this._readers = r.readers || []; this._view = "thread"; }
        else { this._view = "list"; }
        this._render();
        if (this._view === "thread") this._markRead();
        this._flag();
        this._unsub = await this._hass.connection.subscribeMessage((ev) => this._onEvent(ev),
          { type: "milesight_lorawan/chat/subscribe", presence: true });
      } catch (e) {
        // the connection may still be coming up (e.g. the app was just opened from a push) — keep trying
        this._channels = null; this._render(); this._scheduleRetry();
      }
    }
    _scheduleRetry() {
      if (this._retryTimer) return;
      this._retry = (this._retry || 0) + 1;
      if (this._retry > 10) { this._gaveUp = true; this._render(); return; }   // ~1 min of trying, then show the hint
      this._retryTimer = setTimeout(() => { this._retryTimer = null; if (!this._unsub) this._init(); },
        Math.min(1200 * this._retry, 6000));
    }
    _flag() { try { window.__msChat = { open: true, channel: this._view === "thread" ? this._active : null }; } catch (e) { /* */ } }
    _notifyMuted() { try { return localStorage.getItem("ms-chat-notify") === "off"; } catch (e) { return false; } }
    _toggleNotify() {
      try { localStorage.setItem("ms-chat-notify", this._notifyMuted() ? "on" : "off"); } catch (e) { /* */ }
      try { if (!this._notifyMuted() && window.Notification && Notification.permission === "default") Notification.requestPermission(); } catch (e) { /* */ }
      this._render();
    }
    // -- @mention autocomplete ----------------------------------------------
    _mentionPool() {
      const names = []; const seen = {};
      const add = (n) => { const k = String(n || "").trim(); if (k && !seen[k.toLowerCase()]) { seen[k.toLowerCase()] = 1; names.push(k); } };
      for (const w of (this._workers || [])) add(w);
      for (const r of (this._roster || [])) add(r.name);
      return names;
    }
    _updateMention(el) {
      const pos = el && el.selectionStart != null ? el.selectionStart : (this._draft || "").length;
      const left = (this._draft || "").slice(0, pos);
      const m = left.match(/(^|\s)@([\p{L}\w'\-]*)$/u);
      if (!m) { this._men = null; return; }
      const frag = m[2].toLowerCase();
      const list = this._mentionPool().filter((n) => {
        const nl = n.toLowerCase(); return !frag || nl.startsWith(frag) || nl.split(/\s+/).some((w) => w.startsWith(frag));
      }).slice(0, 6);
      this._men = list.length ? { frag: m[2], at: pos - m[2].length - 1, list, idx: 0 } : null;
    }
    _applyMention(name) {
      if (!this._men) return;
      const first = String(name).split(" ")[0];
      const d = this._draft || "", before = d.slice(0, this._men.at), after = d.slice(this._men.at + 1 + this._men.frag.length);
      this._draft = before + "@" + first + " " + after;
      const caret = (before + "@" + first + " ").length;
      this._men = null; this._render();
      requestAnimationFrame(() => { const el = this.shadowRoot && this.shadowRoot.querySelector(".cinput input"); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) { /* */ } } });
    }
    _mentionEl() {
      const m = this._men;
      if (!m || !m.list.length) return h("div", { class: "mentionbox", style: { display: "none" } });
      return h("div", { class: "mentionbox" }, m.list.map((n, i) => h("div", {
        class: "mrow" + (i === m.idx ? " on" : ""), onmousedown: (e) => { e.preventDefault(); this._applyMention(n); } },
        [this._avatar(n, false), h("span", { class: "mnm" }, esc(n))])));
    }
    _renderMentions() { const el = this.shadowRoot && this.shadowRoot.querySelector(".mentionbox"); if (el) el.replaceWith(this._mentionEl()); }
    _inputKeydown(e) {
      const m = this._men;
      if (m && m.list.length) {
        if (e.key === "ArrowDown") { e.preventDefault(); m.idx = (m.idx + 1) % m.list.length; this._renderMentions(); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); m.idx = (m.idx - 1 + m.list.length) % m.list.length; this._renderMentions(); return; }
        if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); this._applyMention(m.list[m.idx]); return; }
        if (e.key === "Escape") { e.preventDefault(); this._men = null; this._renderMentions(); return; }
      }
      if (e.key === "Enter") { e.preventDefault(); this._send(); }
    }
    disconnectedCallback() { if (this._unsub) { try { this._unsub(); } catch (e) { /* gone */ } this._unsub = null; } if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; } try { window.__msChat = { open: false }; } catch (e) { /* */ } if (super.disconnectedCallback) super.disconnectedCallback(); }
    _onEvent(ev) {
      if (!ev) return;
      if (ev.presence) {    // someone opened / left the chat: refresh the roster + online count
        this._online = ev.presence.online || this._online; this._roster = ev.presence.roster || this._roster;
        this._renderPeople();
        return;
      }
      if (ev.typing) {      // ephemeral "X is typing…" for the open channel, from someone else
        if (ev.typing.channel === this._active && ev.typing.user_id !== this._uid) {
          this._typers = this._typers || {};
          this._typers[ev.typing.name] = Date.now() + 4000;
          this._renderTyping();
          clearTimeout(this._typingTimer);
          this._typingTimer = setTimeout(() => this._pruneTypers(), 4200);
        }
        return;
      }
      if (ev.channels_changed) { this._refetch(); return; }   // a channel was created / renamed / archived
      if (ev.edit) {        // a message was edited
        const e = ev.edit;
        if (e.channel === this._active && this._view === "thread") {
          const i = (this._messages || []).findIndex((x) => x.id === e.message.id);
          if (i >= 0) { this._messages[i] = e.message; this._render(); }
        }
        return;
      }
      if (ev.delete) {      // a message was removed
        const d = ev.delete;
        if (d.channel === this._active && this._view === "thread") {
          this._messages = (this._messages || []).filter((x) => x.id !== d.id); this._render();
        }
        return;
      }
      if (ev.read) {        // a read receipt: update this channel's readers live
        if (ev.read.channel === this._active && ev.read.user_id !== this._uid) {
          this._readers = (this._readers || []).filter((r) => r.name !== ev.read.name);
          this._readers.unshift({ name: ev.read.name, ts: ev.read.ts });
          this._renderReceipt();
        }
        return;
      }
      if (!ev.message) return;
      const ch = ev.channel, m = ev.message, dm = this._isDm(ch);
      const list = dm ? (this._dms = this._dms || []) : (this._channels = this._channels || []);
      // make sure the conversation is known (a new alert/job thread or a fresh DM may appear)
      if (!list.some((c) => c.id === ch)) {
        if (dm) { this._refetch(); }            // a brand-new DM to me: reload to get the peer title
        else if (ev.channel_meta) list.push({ ...ev.channel_meta, unread: 0, last_ts: m.ts, last_text: m.text });
      }
      const cc = list.find((c) => c.id === ch);
      if (cc) { cc.last_ts = m.ts; cc.last_text = (m.kind === "sys" ? "" : m.author + ": ") + (m.text || (m.image ? "📷 Photo" : m.loc ? "📍 Location" : "")); }
      if (ch === this._active && this._view === "thread") { this._messages.push(m); this._render(); this._markRead(); }
      else { if (cc && m.user_id !== this._uid) cc.unread = (cc.unread || 0) + 1; if (this._view === "list") this._render(); }
    }
    async _open(ch, hint) {
      this._active = ch; this._activeHint = hint || null; this._view = "thread"; this._draft = ""; this._pendingImg = null; this._pendingLoc = null; this._men = null;
      this._typers = {};
      try { const r = await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/list", channel: ch }); this._messages = r.messages || []; this._channels = r.channels || this._channels; this._dms = r.dms || this._dms; this._people = r.people || this._people; this._readers = r.readers || []; this._roster = r.roster || this._roster; this._online = r.online || this._online; }
      catch (e) { this._messages = []; this._readers = []; }
      const cc = (this._channels || []).find((c) => c.id === ch) || (this._dms || []).find((d) => d.id === ch); if (cc) cc.unread = 0;
      this._render(); this._markRead(); this._flag();
    }
    async _refetch() {
      try { const r = await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/list", channel: (this._view === "thread" ? this._active : undefined) });
        this._channels = r.channels || this._channels; this._dms = r.dms || this._dms; this._people = r.people || this._people;
        this._roster = r.roster || this._roster; this._online = r.online || this._online; this._canManage = !!r.can_manage; this._render(); } catch (e) { /* */ }
    }
    _markRead() { try { this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/read", channel: this._active }); } catch (e) { /* best effort */ } }
    async _send() {
      const text = (this._draft || "").trim();
      if (!text && !this._pendingImg && !this._pendingLoc) return;
      const data = { type: "milesight_lorawan/chat/send", channel: this._active, text, push: !!this._push };
      if (this._asWorker) data.as_worker = this._asWorker;
      if (this._pendingImg) data.image = this._pendingImg;
      if (this._pendingLoc) data.loc = this._pendingLoc;
      this._draft = ""; this._pendingImg = null; this._pendingLoc = null; this._men = null;
      const inp = this.shadowRoot && this.shadowRoot.querySelector(".cinput input"); if (inp) inp.value = "";
      this._render();
      try { await this._hass.connection.sendMessagePromise(data); } catch (e) { /* surfaced by HA */ }
    }
    async _editMessage(m) {
      let text; try { text = window.prompt("Edit message", m.text || ""); } catch (e) { text = null; }
      if (text == null) return;
      text = text.trim();
      if (!text || text === (m.text || "")) return;
      try { await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/edit", channel: this._active, message_id: m.id, text }); } catch (e) { /* surfaced by HA */ }
    }
    async _deleteMessage(m) {
      let ok = true; try { ok = window.confirm("Delete this message?"); } catch (e) { ok = true; }
      if (!ok) return;
      try { await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/delete", channel: this._active, message_id: m.id }); } catch (e) { /* surfaced by HA */ }
    }
    _attach() {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
      inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) this._downscale(f); };
      inp.click();
    }
    _downscale(file) {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 1280, sc = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement("canvas"); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        this._pendingImg = cv.toDataURL("image/jpeg", 0.7); URL.revokeObjectURL(url); this._render();
      };
      img.onerror = () => { URL.revokeObjectURL(url); };
      img.src = url;
    }
    _shareLoc() {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (p) => { this._pendingLoc = { lat: p.coords.latitude, lon: p.coords.longitude }; this._render(); },
        () => { /* denied */ }, { enableHighAccuracy: true, timeout: 8000 });
    }
    _fmtTime(ts) { try { return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
    _mentionify(text) {
      const parts = String(text).split(/(@[\w'\-]+)/g);
      return parts.map((p) => p.startsWith("@") ? h("span", { class: "mention" }, p) : p);
    }
    _openJob(url) { try { history.pushState(null, "", url || "/milesight-jobs"); window.dispatchEvent(new Event("location-changed")); } catch (e) { /* */ } }
    _jobDue(due) {
      if (due == null || due === "") return null;
      let d = null;
      if (typeof due === "number") d = new Date(due * 1000);
      else { const t = Date.parse(due); if (!isNaN(t)) d = new Date(t); }
      if (!d) return String(due);
      try { return "Due " + d.toLocaleDateString([], { month: "short", day: "numeric" }); } catch (e) { return "Due " + d.toDateString(); }
    }
    _jobStatus(job, status) {
      try { this._hass.callWS({ type: "milesight_lorawan/jobs/status", job_id: job.id, status, hub: this._hub }); } catch (e) { /* surfaced by HA */ }
      job.status = status; this._render();
    }
    // -- unified system event (alert / job) rendered as a proper message with an expandable card --
    _isExp(m) {
      if (this._exp && m.id in this._exp) return this._exp[m.id];
      if (m.alert) return m.alert.severity === "critical" && !m.alert.resolved;   // critical alerts open by default
      if (m.job) return (m.job.status || "todo") !== "done";                      // open jobs show their actions
      return false;
    }
    _toggleExp(m) { this._exp = this._exp || {}; this._exp[m.id] = !this._isExp(m); this._render(); }
    _evChip(icon, txt) { return txt ? h("span", { class: "evchip" }, [icon ? h("ha-icon", { icon, style: { "--mdc-icon-size": "12px" } }) : null, " " + esc(String(txt))].filter(Boolean)) : null; }
    _eventMessage(m) {
      const a = m.alert, j = m.job;
      const tone = a ? (a.resolved ? "ok" : ({ critical: "crit", warning: "warn", ok: "ok", info: "info" }[a.severity] || "warn"))
        : ({ crit: "crit", warn: "warn", info: "info", ok: "ok" }[(j && j.priority)] || "info");
      const avIcon = a ? (a.resolved ? "mdi:check" : "mdi:alert") : "mdi:clipboard-check";
      return h("div", { class: "evmsg" }, [
        h("div", { class: "evav " + tone }, [h("ha-icon", { icon: avIcon })]),
        h("div", { class: "evbody" }, [
          h("div", { class: "evmeta" }, [h("span", { class: "nm" }, a ? "Alerts" : "Jobs"), h("span", {}, this._fmtTime(m.ts))]),
          a ? this._alertCard(m) : this._jobCard(m),
        ]),
      ]);
    }
    _evFoot(m, acts) {
      if (this._isExp(m)) return h("div", { class: "evacts" }, acts.filter(Boolean));
      return h("div", { class: "evexp" }, [h("ha-icon", { icon: "mdi:chevron-down", style: { "--mdc-icon-size": "15px" } }), " Tap for detail"]);
    }
    _alertCard(m) {
      const a = m.alert;
      const tone = a.resolved ? "ok" : ({ critical: "crit", warning: "warn", ok: "ok", info: "info" }[a.severity] || "warn");
      const sev = a.resolved ? "Resolved" : ({ critical: "Critical", warning: "Warning", info: "Info", ok: "OK" }[a.severity] || "Alert");
      const hasDetail = !!(a.message || a.url);              // older alerts carry only a title → a clean flat card
      const exp = hasDetail && this._isExp(m);
      const detail = [];
      if (exp && a.message) detail.push(h("div", { class: "evtext" }, esc(a.message)));
      const acts = [];
      if (a.url) acts.push(h("button", { class: "evbtn p", onclick: (e) => { e.stopPropagation(); this._openJob(a.url); } }, [h("ha-icon", { icon: "mdi:open-in-new", style: { "--mdc-icon-size": "15px" } }), " View"]));
      return h("div", { class: "evcard " + tone + (hasDetail ? "" : " flat"), onclick: hasDetail ? () => this._toggleExp(m) : null }, [
        h("div", { class: "evhd" }, [h("ha-icon", { class: "evcic", icon: a.resolved ? "mdi:check-circle" : "mdi:alert" }),
          h("div", { class: "evttl" }, esc(a.title || "Alert")), h("span", { class: "evsev " + tone }, sev)]),
        a.category ? h("div", { class: "evchips" }, [this._evChip(null, String(a.category).replace(/_/g, " "))]) : null,
        ...detail,
        hasDetail ? this._evFoot(m, acts) : null,
      ].filter(Boolean));
    }
    _legacyAlert(m) {
      // Alerts posted before the card upgrade are plain "Title · new" / "✅ Resolved: … · resolved" sys lines
      // with no alert payload. Parse them so the whole history reads as proper messages, not pills.
      if (m.author !== "Alerts" || m.alert || m.job) return null;
      const mt = String(m.text || "").trim().match(/^(.*?)\s*·\s*(new|resolved|update|ongoing|reminder)\s*$/i);
      if (!mt) return null;
      const kind = mt[2].toLowerCase(), title = mt[1].trim();
      const resolved = kind === "resolved" || /^✅/.test(title);
      return { title, message: null, severity: resolved ? "ok" : "warning", category: null, url: null, kind, resolved, legacy: true };
    }
    _jobCard(m) {
      const job = m.job, status = job.status || "todo";
      const tone = { crit: "crit", warn: "warn", info: "info", ok: "ok" }[job.priority] || "info";
      const stLabel = { todo: "To do", doing: "In progress", done: "Done" }[status] || "";
      const stTone = status === "done" ? "ok" : status === "doing" ? "ok" : "warn";
      const chips = [this._evChip("mdi:account", job.assignee), this._evChip("mdi:leak", job.device),
        this._evChip("mdi:map-marker", job.area), this._evChip("mdi:calendar", this._jobDue(job.due))].filter(Boolean);
      const acts = [h("button", { class: "evbtn p", onclick: (e) => { e.stopPropagation(); this._openJob(job.url); } }, [h("ha-icon", { icon: "mdi:open-in-new", style: { "--mdc-icon-size": "15px" } }), " View job"])];
      if (job.id) {
        if (status === "todo") acts.push(h("button", { class: "evbtn", onclick: (e) => { e.stopPropagation(); this._jobStatus(job, "doing"); } }, "Start"));
        if (status === "todo" || status === "doing") acts.push(h("button", { class: "evbtn g", onclick: (e) => { e.stopPropagation(); this._jobStatus(job, "done"); } }, "Done"));
      }
      return h("div", { class: "evcard " + tone, onclick: () => this._toggleExp(m) }, [
        h("div", { class: "evhd" }, [h("ha-icon", { class: "evcic", icon: "mdi:clipboard-check-outline" }),
          h("div", { class: "evttl" }, esc(job.title || "Job")), stLabel ? h("span", { class: "evsev " + stTone }, stLabel) : null].filter(Boolean)),
        chips.length ? h("div", { class: "evchips" }, chips) : null,
        this._evFoot(m, acts),
      ].filter(Boolean));
    }
    _content(m) {
      const out = [];
      if (m.image) out.push(h("a", { class: "imgw", href: m.image, target: "_blank", rel: "noopener" }, [h("img", { src: m.image, loading: "lazy" })]));
      if (m.loc) {
        const { lat, lon } = m.loc, d = 0.006;
        const src = `https://www.openstreetmap.org/export/embed.html?bbox=${(lon - d).toFixed(5)}%2C${(lat - d * 0.7).toFixed(5)}%2C${(lon + d).toFixed(5)}%2C${(lat + d * 0.7).toFixed(5)}&layer=mapnik&marker=${lat.toFixed(5)}%2C${lon.toFixed(5)}`;
        const link = `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=16/${lat.toFixed(4)}/${lon.toFixed(4)}`;
        out.push(h("a", { class: "locw", href: link, target: "_blank", rel: "noopener" }, [
          h("iframe", { class: "locmap", src, loading: "lazy", referrerpolicy: "no-referrer", title: "Location" }),
          h("span", { class: "loclbl" }, [h("ha-icon", { icon: "mdi:map-marker", style: { "--mdc-icon-size": "14px" } }), " " + lat.toFixed(4) + ", " + lon.toFixed(4)])]));
      }
      if (m.text) out.push(h("div", { class: "txt" }, this._mentionify(m.text)));
      return out;
    }
    _message(m, prevAuthor) {
      if (m.kind === "sys") {
        if (m.alert || m.job) return this._eventMessage(m);
        const la = this._legacyAlert(m);
        if (la) return this._eventMessage(Object.assign({}, m, { alert: la }));
        return h("div", { class: "sys" }, this._mentionify(m.text || ""));
      }
      // "mine" = my account sent it (drives edit / delete). "me" = I sent it AS MYSELF (drives right-alignment):
      // a message posted on behalf of a worker (as_worker) is shown on the left, as that worker, not as me.
      const mine = m.user_id && this._uid ? m.user_id === this._uid : (m.author === "You");
      const me = mine && !m.as_worker;
      const grouped = prevAuthor === m.author;
      const canEdit = mine && m.kind === "msg";
      const canDel = canEdit || (this._canManage && m.kind === "msg");
      const acts = (canEdit || canDel) ? h("span", { class: "msgact" }, [
        canEdit ? h("button", { class: "ma", title: "Edit", onclick: () => this._editMessage(m) }, [h("ha-icon", { icon: "mdi:pencil-outline" })]) : null,
        canDel ? h("button", { class: "ma", title: "Delete", onclick: () => this._deleteMessage(m) }, [h("ha-icon", { icon: "mdi:trash-can-outline" })]) : null,
      ].filter(Boolean)) : null;
      return h("div", { class: "msg" + (me ? " me" : "") }, [
        grouped ? h("div", { class: "av ph" }) : this._avatar(m.author, me),
        h("div", { class: "body" }, [
          grouped ? null : h("div", { class: "meta" }, [h("span", { class: "nm" }, esc(m.author)),
            m.role ? h("span", { class: "role" }, esc(m.role)) : null,
            m.via === "phone" ? h("span", { class: "via", title: "Replied from phone" }, "📱") : null,
            h("span", {}, this._fmtTime(m.ts))].filter(Boolean)),
          h("div", { class: "bubrow" }, [
            h("div", { class: "bub" + (m.image && !m.text && !m.loc ? " bare" : "") }, this._content(m).concat(
              m.edited ? [h("span", { class: "edited" }, "edited")] : [])),
            acts,
          ].filter(Boolean)),
        ]),
      ]);
    }
    _receiptLine() {
      // under the last own message: who has read up to it
      const mine = [...(this._messages || [])].reverse().find((m) => m.kind === "msg" && (m.user_id === this._uid || m.author === "You"));
      if (!mine) return null;
      const readers = (this._readers || []).filter((r) => r.ts >= mine.ts - 0.001);
      if (!readers.length) return null;
      const names = readers.map((r) => r.name);
      const txt = names.length <= 2 ? names.join(" & ") : names.slice(0, 2).join(", ") + " +" + (names.length - 2);
      return h("div", { class: "receipt" }, [h("ha-icon", { icon: "mdi:check-all", style: { "--mdc-icon-size": "13px" } }), " Read by " + txt]);
    }
    _renderReceipt() { const el = this.shadowRoot && this.shadowRoot.querySelector(".receiptrow"); if (el) el.replaceChildren(this._receiptLine() || document.createComment("")); }
    _chips() {
      const chips = (this._channels || []).map((c) => h("div", {
        class: "chan" + (c.id === this._active ? " on" : "") + (c.kind === "alerts" ? " alert" : "") + (c.archived ? " arch" : ""), onclick: () => this._open(c.id),
      }, [h("ha-icon", { icon: c.archived ? "mdi:archive-outline" : c.icon, style: { "--mdc-icon-size": "14px" } }), " " + c.title,
        c.unread ? h("span", { class: "badge" }, String(c.unread)) : null].filter(Boolean)));
      if (this._canManage) chips.push(h("div", { class: "chan new", title: "New channel", onclick: () => this._newChannel() },
        [h("ha-icon", { icon: "mdi:plus", style: { "--mdc-icon-size": "15px" } }), " New"]));
      return h("div", { class: "chans" }, chips);
    }
    _renderChips() { const el = this.shadowRoot && this.shadowRoot.querySelector(".chans"); if (el) el.replaceWith(this._chips()); }
    // -- presence (who's in chat now + clocked in) ---------------------------
    _peopleEl() {
      const roster = this._roster || [], onCount = roster.filter((p) => p.online).length;
      const btn = h("button", { class: "peoplebtn" + (this._showPeople ? " on" : ""), title: "Who's here",
        onclick: () => { this._showPeople = !this._showPeople; this._renderPeople(); } },
        [h("ha-icon", { icon: "mdi:account-group-outline" }), h("span", { class: "pc" }, String(onCount))]);
      let panel = null;
      if (this._showPeople) {
        const sorted = roster.slice().sort((a, b) => (b.online - a.online) || (b.clocked_in - a.clocked_in) || String(a.name).localeCompare(b.name));
        panel = h("div", { class: "peoplepanel" }, [
          h("div", { class: "pphd" }, onCount + (onCount === 1 ? " person" : " people") + " in chat"),
          sorted.length ? h("div", { class: "pplist" }, sorted.map((p) => h("div", { class: "pprow" }, [
            h("span", { class: "pdot" + (p.online ? " on" : "") }),
            h("span", { class: "pnm" }, esc(p.name)),
            p.clocked_in ? h("span", { class: "pchip in" }, "clocked in") : null,
            p.guest ? h("span", { class: "pchip guest" }, "guest") : null,
          ].filter(Boolean)))) : h("div", { class: "ppempty" }, "No one's here yet"),
        ]);
      }
      return h("div", { class: "people" }, [btn, panel].filter(Boolean));
    }
    _renderPeople() { const el = this.shadowRoot && this.shadowRoot.querySelector(".people"); if (el) el.replaceWith(this._peopleEl()); }
    // -- typing indicator ----------------------------------------------------
    _sendTyping() {
      const now = Date.now();
      if (this._lastTyping && now - this._lastTyping < 2500) return;
      this._lastTyping = now;
      try { this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/typing", channel: this._active }); } catch (e) { /* */ }
    }
    _pruneTypers() {
      const now = Date.now(), t = this._typers || {};
      for (const k of Object.keys(t)) if (t[k] <= now) delete t[k];
      this._renderTyping();
    }
    _typingLine() {
      const names = Object.keys(this._typers || {}).filter((n) => (this._typers[n] > Date.now()));
      if (!names.length) return null;
      const who = names.length === 1 ? names[0] + " is typing"
        : names.length === 2 ? names[0] + " & " + names[1] + " are typing" : "Several people are typing";
      return h("div", { class: "typing" }, [h("span", { class: "dots" }, [h("i"), h("i"), h("i")]), " " + who + "…"]);
    }
    _renderTyping() { const el = this.shadowRoot && this.shadowRoot.querySelector(".typingrow"); if (el) el.replaceChildren(this._typingLine() || document.createComment("")); }
    // -- channel management (admins only) -----------------------------------
    _manageable(c) { return c && c.kind !== "alerts" && c.kind !== "jobs"; }
    async _newChannel() {
      let title; try { title = window.prompt("New channel name"); } catch (e) { title = null; }
      if (!title || !title.trim()) return;
      try { const r = await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/channel/create", title: title.trim() });
        await this._refetch(); if (r && r.channel && r.channel.id) this._open(r.channel.id); } catch (e) { /* */ }
    }
    async _renameChannel(c) {
      if (!this._manageable(c)) return;
      let title; try { title = window.prompt("Rename channel", c.title || ""); } catch (e) { title = null; }
      if (!title || !title.trim()) return;
      try { await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/channel/rename", channel: c.id, title: title.trim() }); await this._refetch(); } catch (e) { /* */ }
    }
    async _archiveChannel(c, archived) {
      if (!this._manageable(c)) return;
      try { await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/channel/archive", channel: c.id, archived }); } catch (e) { /* */ }
      if (archived && c.id === this._active) this._active = "site";
      await this._refetch();
      if (archived && this._active === "site") this._open("site");
    }
    _isDm(id) { return String(id || "").startsWith("dm:"); }
    _activeConv() {
      const found = (this._channels || []).find((c) => c.id === this._active) || (this._dms || []).find((d) => d.id === this._active);
      if (found) return found;
      if (this._activeHint && this._activeHint.id === this._active) return this._activeHint;   // a just-opened DM not yet in the list
      return {};
    }
    async _startDm(person) {
      try {
        const r = await this._hass.connection.sendMessagePromise({ type: "milesight_lorawan/chat/dm", peer: person.token, name: person.name });
        const c = r && r.channel;
        if (c && c.id) this._open(c.id, { id: c.id, kind: "dm", icon: "mdi:account", peer: person.token, title: person.name, unread: 0 });
      } catch (e) { /* surfaced by HA */ }
    }
    _back() { this._view = "list"; this._men = null; this._flag(); this._render(); this._refetch(); }
    _render() {
      if (!this._hass) return;
      this._css = MON_CSS + CHAT_CSS;
      if (this._channels === null) {
        this._card(h("div", { class: "wrap" }, [h("div", { class: "chatna" }, this._gaveUp
          ? "Team chat isn't available — set up a gateway with the integration."
          : "Connecting to Team chat…")]));
        return;
      }
      if (!this._channels) { this._card(h("div", { class: "wrap" }, [h("div", { class: "chatna" }, "Loading…")])); return; }
      if (this._view !== "thread" || !this._active) { this._renderList(); return; }
      this._renderThread();
    }
    _convRow(c, isDm) {
      return h("div", { class: "conv" + (c.unread ? " un" : ""), onclick: () => this._open(c.id) }, [
        isDm ? this._avatar(c.title, false) : h("div", { class: "cvic" + (c.kind === "alerts" ? " warn" : "") }, [h("ha-icon", { icon: c.archived ? "mdi:archive-outline" : c.icon })]),
        h("div", { class: "cvbody" }, [
          h("div", { class: "cvtop" }, [h("div", { class: "cvname" }, esc(c.title)),
            c.last_ts ? h("div", { class: "cvtime" }, this._fmtTime(c.last_ts)) : null].filter(Boolean)),
          h("div", { class: "cvlast" }, esc(c.last_text || (isDm ? "No messages yet" : "No messages")))]),
        c.unread ? h("span", { class: "cvbadge" }, String(c.unread)) : null,
      ].filter(Boolean));
    }
    _renderList() {
      this._flag();
      const chans = this._channels || [], dms = this._dms || [], ppl = this._people || [];
      const dmPeers = {}; for (const d of dms) dmPeers[d.peer] = 1;
      const startable = ppl.filter((p) => !dmPeers[p.token]);
      const body = [];
      body.push(h("div", { class: "cvsec" }, "Channels"));
      for (const c of chans) body.push(this._convRow(c, false));
      if (dms.length) { body.push(h("div", { class: "cvsec" }, "Direct messages")); for (const d of dms) body.push(this._convRow(d, true)); }
      if (startable.length) {
        body.push(h("div", { class: "cvsec" }, "Start a conversation"));
        for (const p of startable) body.push(h("div", { class: "conv", onclick: () => this._startDm(p) }, [
          h("div", { class: "cvav" }, [this._avatar(p.name, false), p.online ? h("span", { class: "cvon" }) : null].filter(Boolean)),
          h("div", { class: "cvbody" }, [h("div", { class: "cvtop" }, [h("div", { class: "cvname" }, esc(p.name))]),
            h("div", { class: "cvlast" }, p.clocked_in ? "Clocked in" : p.online ? "Online" : (p.kind === "worker" ? "Worker" : "Tap to message"))]),
          h("ha-icon", { class: "cvgo", icon: "mdi:message-plus-outline", style: { "--mdc-icon-size": "18px" } }),
        ]));
      }
      const onCount = (this._online || []).length;
      const totalUnread = chans.reduce((s, c) => s + (c.unread || 0), 0) + dms.reduce((s, c) => s + (c.unread || 0), 0);
      this._card(h("div", { class: "chatwrap list" + (this.panel ? " panel" : "") }, [
        h("div", { class: "chd" }, [h("div", { class: "cic" }, [h("ha-icon", { icon: "mdi:chat" })]),
          h("div", { class: "ctitle" }, [h("div", { class: "t" }, ["Team chat",
            totalUnread ? h("span", { class: "hdbadge" }, totalUnread > 99 ? "99+" : String(totalUnread)) : null].filter(Boolean)),
            h("div", { class: "s" }, totalUnread ? (totalUnread + (totalUnread === 1 ? " unread" : " unread") + " · " + onCount + " online")
              : (onCount + (onCount === 1 ? " person online" : " people online")))]),
          h("div", { class: "chdsp" }),
          h("button", { class: "mbtn", title: this._notifyMuted() ? "Message alerts off — click to enable" : "Message alerts on — click to mute",
            onclick: () => this._toggleNotify() }, [h("ha-icon", { icon: this._notifyMuted() ? "mdi:bell-off-outline" : "mdi:bell-outline" })]),
          this._canManage ? h("button", { class: "mbtn", title: "New channel", onclick: () => this._newChannel() }, [h("ha-icon", { icon: "mdi:plus" })]) : null,
        ].filter(Boolean)),
        h("div", { class: "convlist" }, body),
      ]));
    }
    _renderThread() {
      const ac = this._activeConv(), isDm = this._isDm(this._active);
      const rows = []; let prev = null;
      for (const m of this._messages) { rows.push(this._message(m, prev)); prev = m.kind === "sys" ? null : m.author; }
      const stream = h("div", { class: "stream" }, rows.length ? rows : [h("div", { class: "chatempty" }, "No messages yet — say hello 👋")]);
      const worker = (this._workers || []).length ? h("select", { class: "asworker", onchange: (e) => { this._asWorker = e.target.value || null; } },
        [h("option", { value: "" }, "as me")].concat(this._workers.map((w) => h("option", { value: w }, "as " + w)))) : null;
      const pending = (this._pendingImg || this._pendingLoc) ? h("div", { class: "pending" }, [
        this._pendingImg ? h("div", { class: "pimg" }, [h("img", { src: this._pendingImg }), h("button", { class: "px", onclick: () => { this._pendingImg = null; this._render(); } }, "✕")]) : null,
        this._pendingLoc ? h("div", { class: "ploc" }, [h("ha-icon", { icon: "mdi:map-marker", style: { "--mdc-icon-size": "15px" } }), " Location attached", h("button", { class: "px", onclick: () => { this._pendingLoc = null; this._render(); } }, "✕")]) : null,
      ].filter(Boolean)) : null;
      const comp = h("div", { class: "comp" }, [
        this._mentionEl(),
        pending,
        h("div", { class: "cinput" }, [
          h("button", { class: "iconbtn", title: "Photo", onclick: () => this._attach() }, [h("ha-icon", { icon: "mdi:camera-outline" })]),
          h("button", { class: "iconbtn", title: "Share location", onclick: () => this._shareLoc() }, [h("ha-icon", { icon: "mdi:map-marker-outline" })]),
          h("input", { type: "text", value: this._draft || "", placeholder: "Message " + (ac.title ? (isDm ? ac.title : "#" + ac.title) : "…"),
            oninput: (e) => { this._draft = e.target.value; this._sendTyping(); this._updateMention(e.target); this._renderMentions(); },
            onkeydown: (e) => this._inputKeydown(e) }),
          h("button", { class: "send", onclick: () => this._send() }, [h("ha-icon", { icon: "mdi:send", style: { "--mdc-icon-size": "17px" } })]),
        ]),
        h("div", { class: "copts" }, [
          h("label", { onclick: () => { this._push = !this._push; this._render(); } }, [h("span", { class: "sw" + (this._push ? " on" : "") }, [h("i")]), " Also push to phones"]),
          worker,
        ].filter(Boolean)),
      ]);
      const manage = (this._canManage && ac.id && this._manageable(ac)) ? [
        h("button", { class: "mbtn", title: "Rename channel", onclick: () => this._renameChannel(ac) }, [h("ha-icon", { icon: "mdi:pencil-outline" })]),
        ac.archived
          ? h("button", { class: "mbtn", title: "Unarchive", onclick: () => this._archiveChannel(ac, false) }, [h("ha-icon", { icon: "mdi:archive-arrow-up-outline" })])
          : h("button", { class: "mbtn", title: "Archive channel", onclick: () => this._archiveChannel(ac, true) }, [h("ha-icon", { icon: "mdi:archive-arrow-down-outline" })]),
      ] : [];
      const sub = isDm ? "Direct message"
        : ac.kind === "alerts" ? "Alerts thread" : ac.kind === "jobs" ? "Jobs thread" : ac.archived ? "Archived" : "Channel";
      const titleIcon = isDm ? this._avatar(ac.title || "?", false)
        : h("div", { class: "cic" }, [h("ha-icon", { icon: ac.icon || "mdi:chat-outline" })]);
      this._card(h("div", { class: "chatwrap" + (this.panel ? " panel" : "") }, [
        h("div", { class: "chd" }, [
          h("button", { class: "backbtn", title: "Back", onclick: () => this._back() }, [h("ha-icon", { icon: "mdi:arrow-left" })]),
          titleIcon,
          h("div", { class: "ctitle" }, [h("div", { class: "t" }, esc(ac.title || "Team chat")), h("div", { class: "s" }, sub)]),
          h("div", { class: "chdsp" }),
          h("button", { class: "mbtn", title: this._notifyMuted() ? "Message alerts off — click to enable" : "Message alerts on — click to mute",
            onclick: () => this._toggleNotify() }, [h("ha-icon", { icon: this._notifyMuted() ? "mdi:bell-off-outline" : "mdi:bell-outline" })]),
          ...manage, isDm ? null : this._peopleEl()].filter(Boolean)),
        stream,
        h("div", { class: "typingrow" }, [this._typingLine()].filter(Boolean)),
        h("div", { class: "receiptrow" }, [this._receiptLine()].filter(Boolean)), comp,
      ]));
      const sc = this.shadowRoot.querySelector(".stream"); if (sc) sc.scrollTop = sc.scrollHeight;
    }
  }

  const CHAT_CSS = `
    .chatwrap{display:flex;flex-direction:column;height:520px;max-height:72vh}
    .chatwrap.panel{height:calc(100vh - 110px);max-height:none;padding:0 6px}
    .chd{display:flex;align-items:center;gap:10px;padding:2px 2px 11px;border-bottom:1px solid var(--ms-line);position:relative}
    .chdsp{flex:1}
    .backbtn{width:32px;height:32px;border-radius:8px;background:none;border:0;color:var(--ms-ink2);cursor:pointer;display:flex;align-items:center;justify-content:center;flex:0 0 auto}.backbtn:hover{background:color-mix(in srgb,var(--ms-ink) 8%,transparent);color:var(--ms-ink)}.backbtn ha-icon{--mdc-icon-size:21px}
    .convlist{flex:1;overflow-y:auto;padding:4px 0;display:flex;flex-direction:column}
    .cvsec{font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--ms-ink2);padding:12px 6px 5px;font-weight:700}
    .conv{display:flex;align-items:center;gap:11px;padding:9px 8px;border-radius:11px;cursor:pointer}
    .conv:hover{background:color-mix(in srgb,var(--ms-ink) 6%,transparent)} .conv.un .cvname{color:var(--ms-ink);font-weight:720}
    .cvic{width:38px;height:38px;border-radius:10px;flex:0 0 auto;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}.cvic.warn{background:color-mix(in srgb,var(--ms-warn) 16%,transparent);color:var(--ms-warn)}.cvic ha-icon{--mdc-icon-size:20px}
    .conv .av{width:38px;height:38px;font-size:13px;flex:0 0 auto}
    .cvav{position:relative;flex:0 0 auto} .cvav .av{width:38px;height:38px;font-size:13px} .cvon{position:absolute;right:-1px;bottom:-1px;width:11px;height:11px;border-radius:50%;background:var(--ms-good);border:2px solid var(--ms-card,var(--card-background-color,#1c2229))}
    .cvbody{flex:1;min-width:0} .cvtop{display:flex;align-items:baseline;gap:8px} .cvname{font-size:14px;font-weight:620;color:var(--ms-ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .cvtime{margin-left:auto;font-size:10.5px;color:var(--ms-ink2);flex:0 0 auto}
    .cvlast{font-size:12px;color:var(--ms-ink2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:1px}
    .cvbadge{flex:0 0 auto;background:var(--ms-accent);color:#fff;font-size:10.5px;font-weight:700;border-radius:999px;padding:0 6px;min-width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center}
    .cvgo{color:var(--ms-ink2);flex:0 0 auto} .chatwrap.list .stream{display:none}
    .cic{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 16%,transparent);color:var(--ms-accent)} .cic ha-icon{--mdc-icon-size:18px}
    .ctitle .t{font-size:15px;font-weight:650;color:var(--ms-ink);display:flex;align-items:center;gap:7px} .ctitle .s{font-size:11.5px;color:var(--ms-ink2)}
    .hdbadge{background:var(--ms-accent);color:#fff;font-size:10.5px;font-weight:700;border-radius:999px;padding:0 6px;min-width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center}
    .bubrow{display:flex;align-items:center;gap:6px} .msg.me .bubrow{flex-direction:row-reverse}
    .msgact{display:inline-flex;gap:2px;opacity:0;transition:opacity .12s;flex:0 0 auto} .msg:hover .msgact{opacity:1}
    @media (hover:none){.msgact{opacity:.55}}
    .msgact .ma{width:24px;height:24px;border-radius:6px;border:0;background:none;color:var(--ms-ink2);cursor:pointer;display:flex;align-items:center;justify-content:center}.msgact .ma:hover{background:color-mix(in srgb,var(--ms-ink) 10%,transparent);color:var(--ms-ink)}.msgact .ma ha-icon{--mdc-icon-size:15px}
    .edited{font-size:10px;color:var(--ms-ink2);opacity:.8;align-self:flex-end;margin-top:2px}
    .mbtn{width:30px;height:30px;border-radius:8px;background:none;border:1px solid var(--ms-line);color:var(--ms-ink2);cursor:pointer;display:flex;align-items:center;justify-content:center}.mbtn:hover{border-color:var(--ms-accent);color:var(--ms-accent)}.mbtn ha-icon{--mdc-icon-size:17px}
    .people{position:relative}
    .peoplebtn{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 10px;border-radius:999px;background:none;border:1px solid var(--ms-line);color:var(--ms-ink2);cursor:pointer;font:inherit;font-size:12px}.peoplebtn:hover,.peoplebtn.on{border-color:var(--ms-accent);color:var(--ms-ink)}.peoplebtn ha-icon{--mdc-icon-size:17px}.peoplebtn .pc{font-weight:700}
    .peoplepanel{position:absolute;right:0;top:36px;z-index:20;width:230px;background:var(--ms-card,var(--card-background-color,#1c2429));border:1px solid var(--ms-line);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.35);padding:10px;max-height:300px;overflow-y:auto}
    .pphd{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--ms-ink2);margin:0 2px 8px}
    .pplist{display:flex;flex-direction:column;gap:2px}.ppempty{font-size:12px;color:var(--ms-ink2);padding:6px 2px}
    .pprow{display:flex;align-items:center;gap:8px;padding:5px 2px;font-size:13px;color:var(--ms-ink)}
    .pdot{width:8px;height:8px;border-radius:50%;background:#59646c;flex:0 0 auto}.pdot.on{background:var(--ms-good);box-shadow:0 0 0 3px color-mix(in srgb,var(--ms-good) 22%,transparent)}
    .pnm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .pchip{font-size:9.5px;text-transform:uppercase;letter-spacing:.3px;padding:2px 7px;border-radius:999px;font-weight:700}
    .pchip.in{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}.pchip.guest{background:color-mix(in srgb,var(--ms-ink) 12%,transparent);color:var(--ms-ink2)}
    .typingrow{min-height:0;padding:0 4px}
    .typing{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--ms-ink2);padding:2px 0}
    .typing .dots{display:inline-flex;gap:3px}.typing .dots i{width:5px;height:5px;border-radius:50%;background:var(--ms-ink2);animation:mstyp 1s infinite ease-in-out}.typing .dots i:nth-child(2){animation-delay:.15s}.typing .dots i:nth-child(3){animation-delay:.3s}
    @keyframes mstyp{0%,60%,100%{opacity:.3;transform:translateY(0)}30%{opacity:1;transform:translateY(-2px)}}
    .chans{display:flex;gap:7px;padding:11px 0;overflow-x:auto;border-bottom:1px solid var(--ms-line)}
    .chan{flex:0 0 auto;font-size:12.5px;font-weight:600;padding:5px 11px;border:1px solid var(--ms-line);border-radius:999px;color:var(--ms-ink2);cursor:pointer;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
    .chan.on{background:color-mix(in srgb,var(--ms-accent) 16%,transparent);color:var(--ms-ink);border-color:color-mix(in srgb,var(--ms-accent) 40%,var(--ms-line))}
    .chan.alert{color:var(--ms-warn)} .chan.alert.on{color:var(--ms-ink)}
    .chan.arch{opacity:.6;border-style:dashed} .chan.new{color:var(--ms-accent);border-style:dashed}
    .chan .badge{background:var(--ms-accent);color:#fff;font-size:10px;font-weight:700;border-radius:999px;padding:0 6px;min-width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center}
    .stream{flex:1;overflow-y:auto;padding:13px 2px;display:flex;flex-direction:column;gap:10px}
    .chatempty,.chatna{color:var(--ms-ink2);font-size:12.5px;margin:auto;text-align:center;padding:20px}
    .day{align-self:center;font-size:10.5px;color:var(--ms-ink2)}
    .sys{align-self:center;max-width:92%;text-align:center;font-size:11.5px;color:var(--ms-ink2);background:color-mix(in srgb,var(--ms-warn) 10%,transparent);border:1px solid color-mix(in srgb,var(--ms-warn) 22%,var(--ms-line));border-radius:10px;padding:6px 11px}
    .msg{display:flex;gap:9px;max-width:86%} .msg.me{align-self:flex-end;flex-direction:row-reverse}
    .av{width:29px;height:29px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#fff} .av.ph{background:none}
    .body{min-width:0} .meta{font-size:11px;color:var(--ms-ink2);margin-bottom:3px;display:flex;align-items:center;gap:7px} .msg.me .meta{flex-direction:row-reverse}
    .meta .nm{color:var(--ms-ink);font-weight:650}
    .role{font-size:9.5px;text-transform:uppercase;letter-spacing:.3px;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--ms-ink) 10%,transparent);color:var(--ms-ink2)}
    .bub{background:color-mix(in srgb,var(--ms-ink) 7%,transparent);border-radius:4px 12px 12px 12px;padding:8px 11px;font-size:13.5px;line-height:1.4;color:var(--ms-ink);word-break:break-word;display:flex;flex-direction:column;gap:7px}
    .bub.bare{padding:4px;background:none}
    .msg.me .bub{background:color-mix(in srgb,var(--ms-accent) 22%,transparent);border-radius:12px 4px 12px 12px}
    .bub .txt{white-space:pre-wrap}
    .imgw{display:block} .imgw img{max-width:220px;max-height:230px;border-radius:9px;display:block}
    .locw{display:block;text-decoration:none} .locmap{width:220px;height:120px;border:0;border-radius:9px 9px 0 0;display:block;pointer-events:none}
    .loclbl{display:flex;align-items:center;gap:4px;font-size:11.5px;color:var(--ms-accent);background:color-mix(in srgb,var(--ms-ink) 10%,transparent);padding:5px 9px;border-radius:0 0 9px 9px}
    .mention{color:var(--ms-accent);font-weight:600}
    /* unified system-event message (alerts + jobs) */
    .evmsg{display:flex;gap:10px;max-width:90%}
    .evav{width:30px;height:30px;border-radius:50%;flex:0 0 auto;display:flex;align-items:center;justify-content:center;color:#fff;margin-top:2px} .evav ha-icon{--mdc-icon-size:17px}
    .evav.crit{background:var(--ms-bad)} .evav.warn{background:var(--ms-warn)} .evav.ok{background:var(--ms-good)} .evav.info{background:var(--ms-accent)}
    .evbody{min-width:0;flex:1} .evmeta{font-size:11px;color:var(--ms-ink2);margin-bottom:4px;display:flex;align-items:center;gap:7px} .evmeta .nm{color:var(--ms-ink);font-weight:650}
    .evcard{border:1px solid var(--ms-line);border-radius:12px;background:color-mix(in srgb,var(--ms-ink) 4%,transparent);padding:11px 13px;cursor:pointer;transition:border-color .12s}
    .evcard:hover{border-color:color-mix(in srgb,var(--ms-ink) 26%,var(--ms-line))}
    .evcard.flat{cursor:default} .evcard.flat:hover{border-color:var(--ms-line)}
    .evcard.crit{box-shadow:inset 3px 0 0 var(--ms-bad)} .evcard.warn{box-shadow:inset 3px 0 0 var(--ms-warn)} .evcard.ok{box-shadow:inset 3px 0 0 var(--ms-good)} .evcard.info{box-shadow:inset 3px 0 0 var(--ms-accent)}
    .evhd{display:flex;align-items:center;gap:8px} .evcic{flex:0 0 auto;--mdc-icon-size:17px;color:var(--ms-ink2)}
    .evcard.crit .evcic{color:var(--ms-bad)} .evcard.warn .evcic{color:var(--ms-warn)} .evcard.ok .evcic{color:var(--ms-good)} .evcard.info .evcic{color:var(--ms-accent)}
    .evttl{font-size:13.5px;font-weight:680;line-height:1.2;flex:1;min-width:0;color:var(--ms-ink)}
    .evsev{font-size:9.5px;font-weight:800;letter-spacing:.4px;text-transform:uppercase;padding:2px 7px;border-radius:999px;flex:0 0 auto}
    .evsev.crit{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)} .evsev.warn{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)} .evsev.ok{background:color-mix(in srgb,var(--ms-good) 18%,transparent);color:var(--ms-good)} .evsev.info{background:color-mix(in srgb,var(--ms-accent) 18%,transparent);color:var(--ms-accent)}
    .evchips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px} .evchip{display:inline-flex;align-items:center;gap:3px;font-size:11px;color:var(--ms-ink2);border:1px solid var(--ms-line);border-radius:999px;padding:2px 9px;text-transform:capitalize} .evchip ha-icon{--mdc-icon-size:12px}
    .evtext{font-size:12px;color:var(--ms-ink2);line-height:1.5;margin-top:9px;white-space:pre-wrap}
    .evexp{display:flex;align-items:center;gap:3px;font-size:11px;color:var(--ms-ink2);margin-top:9px;opacity:.85} .evexp ha-icon{--mdc-icon-size:15px}
    .evacts{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}
    .evbtn{display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:12px;font-weight:600;border-radius:8px;padding:7px 11px;cursor:pointer;border:1px solid var(--ms-line);background:none;color:var(--ms-ink)} .evbtn:hover{border-color:var(--ms-accent);color:var(--ms-accent)} .evbtn ha-icon{--mdc-icon-size:15px}
    .evbtn.p{color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 12%,transparent);border-color:transparent} .evbtn.p:hover{background:color-mix(in srgb,var(--ms-accent) 20%,transparent);color:var(--ms-accent)}
    .evbtn.g{color:var(--ms-good);border-color:color-mix(in srgb,var(--ms-good) 45%,var(--ms-line))} .evbtn.g:hover{background:color-mix(in srgb,var(--ms-good) 14%,transparent);color:var(--ms-good)}
    .receiptrow{display:flex;justify-content:flex-end;min-height:0;padding:0 2px}
    .receipt{font-size:10.5px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:3px;padding:2px 2px 4px} .receipt ha-icon{color:var(--ms-accent)}
    .comp{border-top:1px solid var(--ms-line);padding:11px 2px 2px;display:flex;flex-direction:column;gap:8px;position:relative}
    .mentionbox{position:absolute;bottom:100%;left:2px;right:2px;margin-bottom:6px;background:var(--ms-card,var(--card-background-color,#1c2429));border:1px solid var(--ms-line);border-radius:12px;box-shadow:0 -8px 26px rgba(0,0,0,.34);overflow:hidden;z-index:30}
    .mrow{display:flex;align-items:center;gap:9px;padding:8px 11px;cursor:pointer;font-size:13px;color:var(--ms-ink)} .mrow.on,.mrow:hover{background:color-mix(in srgb,var(--ms-accent) 15%,transparent)}
    .mrow .av{width:24px;height:24px;font-size:10px;flex:0 0 auto} .mrow .mnm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .cinput{display:flex;align-items:center;gap:7px}
    .cinput input{flex:1;background:color-mix(in srgb,var(--ms-ink) 6%,transparent);border:1px solid var(--ms-line);border-radius:999px;padding:9px 14px;color:var(--ms-ink);font:inherit;font-size:13px}
    .cinput input:focus{outline:none;border-color:var(--ms-accent)}
    .iconbtn{width:32px;height:32px;border-radius:50%;background:none;border:0;color:var(--ms-ink2);cursor:pointer;flex:0 0 auto;display:flex;align-items:center;justify-content:center} .iconbtn:hover{background:color-mix(in srgb,var(--ms-ink) 8%,transparent);color:var(--ms-ink)} .iconbtn ha-icon{--mdc-icon-size:19px}
    .send{width:36px;height:36px;border-radius:50%;background:var(--ms-accent);border:0;color:#fff;cursor:pointer;flex:0 0 auto;display:flex;align-items:center;justify-content:center}
    .pending{display:flex;gap:9px;flex-wrap:wrap;margin-bottom:3px}
    .pimg{position:relative} .pimg img{height:56px;border-radius:8px;display:block} .ploc{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--ms-ink2);border:1px solid var(--ms-line);border-radius:8px;padding:6px 9px;position:relative}
    .px{position:absolute;top:-7px;right:-7px;width:18px;height:18px;border-radius:50%;background:var(--ms-bad);color:#fff;border:0;font-size:11px;cursor:pointer;line-height:1} .ploc .px{position:static;margin-left:4px}
    .copts{display:flex;align-items:center;gap:14px;font-size:11px;color:var(--ms-ink2)}
    .copts label{display:inline-flex;align-items:center;gap:6px;cursor:pointer}
    .sw{width:30px;height:17px;border-radius:999px;background:#2a333a;position:relative;flex:0 0 auto}.sw.on{background:color-mix(in srgb,var(--ms-good) 60%,transparent)}
    .sw i{position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:#8a97a0;transition:.15s}.sw.on i{left:15px;background:#eafff0}
    .asworker{margin-left:auto;background:color-mix(in srgb,var(--ms-ink) 6%,transparent);border:1px solid var(--ms-line);border-radius:8px;color:var(--ms-ink2);font:inherit;font-size:11px;padding:3px 7px}
  `;

  // ================================================================ recipe strip (one domain, compact)
  class RecipeStripCard extends Base {
    static getStubConfig() { return { category: "water" }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() { const S = this._hass.states; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes && S[id].attributes.milesight_role === "recipes") return id; return null; }
    set hass(hass) { this._hass = hass; const id = this._find(), s = id ? hass.states[id] : null; const sig = s ? s.entity_id + s.last_updated : "none"; if (sig === this._lastSig) return; this._lastSig = sig; this._render(); }
    async _ws(type, extra) { const id = this._find(), hub = id && this._hass.states[id].attributes.hub; try { return await this._hass.callWS({ type: "milesight_lorawan/recipes/" + type, hub, ...(extra || {}) }); } catch (e) { return { error: e }; } }
    _render() {
      if (!this._hass) return;
      this._css = `
        .rs-h{display:flex;align-items:center;gap:8px;font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin-bottom:10px}
        .rs-h .lnk{margin-left:auto;color:var(--ms-accent);font-size:12px;text-transform:none;letter-spacing:0;cursor:pointer}
        .rs{display:flex;flex-direction:column;gap:2px}
        .rsr{display:flex;align-items:center;gap:11px;padding:9px 2px;border-bottom:1px solid var(--ms-line);font-size:13px}
        .rsr:last-child{border-bottom:none}.rsr .ri{font-size:16px;width:20px;text-align:center}
        .rsr .s{flex:1;min-width:0}.rsr.off .s{color:var(--ms-ink2)}
        .rsr .m{font-size:11px;color:var(--ms-ink2)}
        .tog{width:36px;height:21px;border-radius:999px;background:#2a333a;position:relative;flex:0 0 auto;cursor:pointer}
        .tog i{position:absolute;top:2px;left:2px;width:17px;height:17px;border-radius:50%;background:#8a97a0;transition:.15s}
        .tog.on{background:color-mix(in srgb,var(--ms-good) 55%,transparent)}.tog.on i{left:17px;background:#eafff0}
      `;
      const st = this._st(this._find());
      const cats = (this._cfg.category ? [].concat(this._cfg.category) : null);
      if (!st) return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:script-text-outline", title: "Rules not ready", hint: "Set up automatically by the gateway." })]));
      const all = st.attributes.recipes || [];
      const list = cats ? all.filter((r) => cats.includes(r.category)) : all;
      if (!list.length) return this._card(h("div", { class: "wrap" }, [
        h("div", { class: "rs-h" }, ["Rules", h("span", { class: "lnk", onclick: () => navigate("/milesight-recipes") }, "Manage →")]),
        h("div", { class: "muted", style: { fontSize: "12.5px", padding: "4px 2px" } }, "No rules here yet — add one from the Rules page.")]));
      const rows = list.map((r) => h("div", { class: "rsr" + (r.enabled ? "" : " off") }, [
        h("span", { class: "ri" }, r.icon || "•"),
        h("div", { class: "s" }, [esc(r.sentence), r.last_fire ? h("div", { class: "m" }, "● fired " + ago(r.last_fire * 1000)) : null]),
        h("div", { class: "tog" + (r.enabled ? " on" : ""), onclick: async () => { await this._ws("toggle", { recipe_id: r.id, enabled: !r.enabled }); this._lastSig = null; this.hass = this._hass; } }, [h("i")]),
      ]));
      this._card(h("div", { class: "wrap" }, [
        h("div", { class: "rs-h" }, ["Rules", h("span", { class: "lnk", onclick: () => navigate("/milesight-recipes") }, "Manage →")]),
        h("div", { class: "rs" }, rows)]));
    }
  }

  // ================================================================ needs attention (overview)
  // A compact list of what's wrong right now — open alerts (newest / most severe first). Collapses to nothing
  // when all-clear, so the Overview only shows it when it matters.
  class AttentionCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() { const S = this._hass.states; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes.milesight_role === "alerts_open") return id; return null; }
    _watch() { const id = this._find(); return id ? [id] : null; }
    _render() {
      if (!this._hass) return;
      const st = this._st(this._find()), a = st ? st.attributes : {};
      const all = (a.alerts || []).filter((x) => x.status !== "acknowledged");
      const sev = { critical: 0, serious: 1, warning: 2 };
      all.sort((x, y) => (sev[x.severity] ?? 3) - (sev[y.severity] ?? 3));
      if (!all.length) { this.style.display = "none"; this.shadowRoot.replaceChildren(); return; }
      this.style.display = "";
      const crit = all.filter((x) => x.severity === "critical").length;
      const show = all.slice(0, 5), more = all.length - show.length;
      this._css = `
        ha-card{border-color:color-mix(in srgb,var(--ms-bad) 32%,var(--ms-line))}
        .ah{font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin:0 0 11px;display:flex;align-items:center;gap:8px}
        .ah .n{margin-left:auto;color:${crit ? "var(--ms-bad)" : "var(--ms-warn)"};font-size:12px}
        .arow{display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--ms-line);font-size:13.5px;cursor:pointer}
        .arow:last-child{border-bottom:none}
        .adot{width:9px;height:9px;border-radius:50%;flex:0 0 auto}
        .aw{font-weight:600;color:var(--ms-ink)} .ad{color:var(--ms-ink2);font-size:12.5px;margin-top:1px}
        .ab{flex:1;min-width:0} .ar{margin-left:auto;font-size:12px;color:var(--ms-ink2);white-space:nowrap}
        .go{color:var(--ms-accent);font-size:12px;margin-left:12px}
        .amore{font-size:12.5px;color:var(--ms-accent);margin-top:10px;cursor:pointer}
      `;
      const tone = (s) => s === "critical" ? "var(--ms-bad)" : s === "warning" ? "var(--ms-warn)" : "var(--ms-bad)";
      const rows = show.map((al) => h("div", { class: "arow", onclick: () => navigate("/milesight-alerts/alerts") }, [
        h("span", { class: "adot", style: { background: tone(al.severity) } }),
        h("div", { class: "ab" }, [h("div", { class: "aw" }, esc(al.title || "Alert")), al.message ? h("div", { class: "ad" }, esc(al.message)) : null]),
        al.since ? h("span", { class: "ar" }, "since " + esc(al.since)) : null,
        h("span", { class: "go" }, "Open →"),
      ]));
      this._card(h("div", { class: "wrap" }, [
        h("div", { class: "ah" }, ["⚠ Needs attention", h("span", { class: "n" }, `${all.length} open${crit ? ` · ${crit} critical` : ""}`)]),
        h("div", {}, rows),
        more > 0 ? h("div", { class: "amore", onclick: () => navigate("/milesight-alerts/alerts") }, `+${more} more → Alerts`) : null,
      ]));
    }
  }

  // ================================================================ jobs (plan → assign → record)
  class JobsCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    constructor() { super(); this._creating = false; this._toast = null; this._resolving = null; this._viewingId = null; this._history = false; this._q = ""; this._fpri = ""; this._fsrc = ""; this._people = null; }
    connectedCallback() { if (super.connectedCallback) super.connectedCallback(); this._deepJob = () => this._readJobParam(); window.addEventListener("location-changed", this._deepJob); this._readJobParam(); }
    disconnectedCallback() { if (this._deepJob) window.removeEventListener("location-changed", this._deepJob); if (super.disconnectedCallback) super.disconnectedCallback(); }
    _readJobParam() {                                   // open a job's detail when linked to as ?job=<id> (from Team chat)
      try { const id = new URLSearchParams(location.search).get("job"); if (id && id !== this._viewingId) { this._viewingId = id; if (this._hass) this._render(); } } catch (e) { /* */ }
    }
    _find() { const S = this._hass.states; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes && S[id].attributes.milesight_role === "jobs") return id; return null; }
    _modalOpen() { return this._creating || this._resolving || this._viewingId || this._history; }
    set hass(hass) {
      const firstHass = !this._hass;
      this._hass = hass;
      if (firstHass) this._readJobParam();
      const id = this._find(), s = id ? hass.states[id] : null;
      const sig = s ? s.entity_id + s.last_updated : "none";
      if (this._modalOpen()) { this._lastSig = sig; if (this._viewingId) this._render(); return; }  // keep forms/modals; refresh detail live
      if (sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _jobs() { const st = this._st(this._find()); return st ? (st.attributes.jobs || []) : []; }
    _job_by(id) { return this._jobs().find((j) => j.id === id) || null; }
    async _loadPeople() { if (this._people) return this._people; const r = await this._ws("people"); this._people = (r && r.people) || []; return this._people; }
    _areas() { try { return Object.values(this._hass.areas || {}).map((a) => a.name).filter(Boolean).sort((a, b) => a.localeCompare(b)); } catch (e) { return []; } }
    _devices() {
      const S = this._hass.states, names = new Set();
      for (const id in S) { const d = S[id].attributes && S[id].attributes.devices; if (Array.isArray(d)) d.forEach((x) => { if (x && x.name) names.add(x.name); }); }
      this._jobs().forEach((j) => { if (j.device) names.add(j.device); });
      return [...names].sort((a, b) => a.localeCompare(b));
    }
    set_hass_refresh() { const h = this._hass; this._lastSig = null; this.hass = h; }
    async _ws(type, extra) {
      const id = this._find(), hub = id && this._hass.states[id].attributes.hub;
      try { return await this._hass.callWS({ type: "milesight_lorawan/jobs/" + type, hub, ...(extra || {}) }); }
      catch (e) { return { error: String(e && e.message || e) }; }
    }
    _css_block() {
      this._css = `
        .jh-head{display:flex;align-items:center;gap:10px;margin-bottom:14px}
        .jh-head .ic{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-size:20px;background:color-mix(in srgb,var(--ms-accent) 15%,transparent)}
        .jh-head .ti{font-size:16px;font-weight:700}.jh-head .sub{font-size:12px;color:var(--ms-ink2);margin-top:1px}.jh-head .sp{flex:1}
        .jbtn{font:inherit;font-size:12.5px;border-radius:9px;padding:7px 13px;border:1px solid var(--ms-line);background:#12181d;color:var(--ms-ink);cursor:pointer;display:inline-flex;align-items:center;gap:6px}
        .jbtn.p{background:var(--ms-accent);border-color:var(--ms-accent);color:#160d05;font-weight:650}
        .jbtn.sm{padding:4px 10px;font-size:11.5px}
        .jform{border:1px solid var(--ms-accent);border-radius:12px;padding:12px;margin-bottom:14px;display:flex;gap:9px;flex-wrap:wrap;align-items:center;background:color-mix(in srgb,var(--ms-accent) 7%,transparent)}
        .jform input{flex:1;min-width:160px;background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:9px;padding:8px 11px;font:inherit;font-size:13.5px}
        .jform select{background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:9px;padding:8px 9px;font:inherit;font-size:13px}
        .jtoast{margin-bottom:12px;padding:10px 13px;border-radius:10px;font-size:12.5px;font-weight:600;background:color-mix(in srgb,var(--ms-good) 12%,transparent);color:var(--ms-good);box-shadow:inset 3px 0 0 var(--ms-good)}
        .jcols{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:start}
        .jcol{background:color-mix(in srgb,var(--ms-ink2) 7%,transparent);border:1px solid var(--ms-line);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:9px;min-width:0}
        .jcol .jhh{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--ms-ink2);padding:2px 3px}
        .jcard{background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:10px;border-left:3px solid var(--ms-ink2);padding:10px 11px;display:flex;flex-direction:column;gap:7px}
        .jcard.crit{border-left-color:var(--ms-bad)} .jcard.warn{border-left-color:var(--ms-warn)} .jcard.info{border-left-color:var(--ms-accent)} .jcard.ok{border-left-color:var(--ms-good)}
        .jcard.done{opacity:.62}
        .jcard .jt{font-size:13px;font-weight:650;color:var(--ms-ink);line-height:1.35}
        .jcard .jd{font-size:11.5px;color:var(--ms-ink2);line-height:1.4}
        .jmeta{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:11px;color:var(--ms-ink2)}
        .jbadge{display:inline-flex;align-items:center;gap:4px;border-radius:6px;padding:1px 7px;font-size:10.5px;font-weight:650;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)}
        .jbadge.self{background:color-mix(in srgb,var(--ms-good) 15%,transparent);color:var(--ms-good)}
        .jbadge.warn{background:color-mix(in srgb,var(--ms-warn) 16%,transparent);color:var(--ms-warn)}
        .jbadge.crit{background:color-mix(in srgb,var(--ms-bad) 16%,transparent);color:var(--ms-bad)}
        .jbadge.clear{background:color-mix(in srgb,var(--ms-good) 13%,transparent);color:var(--ms-good)}
        .jinfo{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:10.5px;color:var(--ms-ink2);opacity:.9}
        .jinfo .dot{opacity:.5}
        .jres{font-size:11px;color:var(--ms-ink);line-height:1.4;background:color-mix(in srgb,var(--ms-good) 9%,transparent);border-left:2px solid color-mix(in srgb,var(--ms-good) 55%,transparent);border-radius:5px;padding:5px 8px}
        .jass{background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:7px;padding:3px 7px;font:inherit;font-size:11.5px;width:96px}
        .jfoot{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
        .jx{margin-left:auto;border:0;background:none;color:var(--ms-ink2);cursor:pointer;font-size:15px;line-height:1;padding:2px 4px}
        .jempty{font-size:11.5px;color:var(--ms-ink2);padding:5px 4px}
        .jmbd{position:fixed;inset:0;z-index:9;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}
        .jmodal{width:min(440px,100%);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 18px 50px rgba(0,0,0,.5)}
        .jmodal h3{margin:0;font-size:15px;font-weight:700;color:var(--ms-ink)}
        .jmodal .jmsub{font-size:12px;color:var(--ms-ink2);margin-top:-6px}
        .jmodal label{font-size:11.5px;font-weight:600;color:var(--ms-ink2);display:block;margin-bottom:4px}
        .jmodal input,.jmodal textarea{width:100%;box-sizing:border-box;background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:9px;padding:9px 11px;font:inherit;font-size:13px;resize:vertical}
        .jmodal textarea{min-height:84px}
        .jmodal .jmact{display:flex;gap:9px;justify-content:flex-end;margin-top:2px}
        .jchip{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;padding:4px 9px;border-radius:999px;border:1px solid var(--ms-line);color:var(--ms-ink2);background:#0f1418;cursor:pointer}
        .jchip:hover{border-color:var(--ms-accent);color:var(--ms-ink)}
        .jmodal select,.jsel{width:100%;box-sizing:border-box;background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:9px;padding:9px 11px;font:inherit;font-size:13px}
        .jmodal.wide{width:min(560px,100%)}
        .jmrow{display:flex;gap:10px}.jmrow>div{flex:1;min-width:0}
        .jtool{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
        .jsearch{flex:1;min-width:150px;background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:9px;padding:7px 11px;font:inherit;font-size:12.5px}
        .jtool select{background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:9px;padding:7px 9px;font:inherit;font-size:12px}
        .jcard{cursor:pointer} .jcard:hover{border-color:var(--ms-accent)}
        .jcard .jassl{font-size:10.5px;color:var(--ms-ink2);display:flex;align-items:center;gap:5px}
        .jcard .jassl b{color:var(--ms-ink);font-weight:600}
        .jviewall{font:inherit;font-size:11.5px;color:var(--ms-accent);background:none;border:0;cursor:pointer;padding:6px 3px;text-align:left;font-weight:600}
        .jdgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px}
        .jdf .k{font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--ms-ink2);font-weight:600}
        .jdf .v{font-size:13px;color:var(--ms-ink);margin-top:2px}
        .jdesc{font-size:12.5px;color:var(--ms-ink);line-height:1.5;white-space:pre-wrap}
        .jtl{display:flex;flex-direction:column;gap:0;margin-top:2px}
        .jtl .ev{display:flex;gap:10px;padding:7px 0;border-left:2px solid var(--ms-line);padding-left:12px;margin-left:4px;position:relative}
        .jtl .ev::before{content:"";position:absolute;left:-5px;top:11px;width:8px;height:8px;border-radius:50%;background:var(--ms-accent)}
        .jtl .ev.done::before{background:var(--ms-good)} .jtl .ev.reopened::before{background:var(--ms-warn)}
        .jtl .et{font-size:12px;color:var(--ms-ink);font-weight:600}
        .jtl .es{font-size:11px;color:var(--ms-ink2);margin-top:1px}
        .jtl .etime{margin-left:auto;font-size:10.5px;color:var(--ms-ink2);white-space:nowrap}
        .jhlist{display:flex;flex-direction:column;gap:7px;max-height:60vh;overflow:auto}
        .jhrow{display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid var(--ms-line);border-radius:9px;cursor:pointer}
        .jhrow:hover{border-color:var(--ms-accent)}
        .jhrow .ht{font-size:12.5px;font-weight:600;color:var(--ms-ink)}
        .jhrow .hs{font-size:11px;color:var(--ms-ink2);margin-top:1px}
        .jhrow .htime{margin-left:auto;font-size:10.5px;color:var(--ms-ink2);white-space:nowrap}
        @media(max-width:720px){.jcols{grid-template-columns:1fr}.jdgrid{grid-template-columns:1fr}.jmrow{flex-direction:column}}
      `;
    }
    _render() {
      if (!this._hass) return;
      this._css_block();
      const st = this._st(this._find());
      if (!st) return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:clipboard-check-outline",
        title: "Jobs not ready", hint: "The gateway sets this up automatically — give it a moment after a restart." })]));
      const a = st.attributes, jobs = a.jobs || [];
      const head = h("div", { class: "jh-head" }, [
        h("div", { class: "ic" }, "📋"),
        h("div", {}, [h("div", { class: "ti" }, "Jobs"),
          h("div", { class: "sub" }, `${a.open || 0} open · ${a.doing || 0} in progress`
            + `${a.from_sensor_open ? ` · ${a.from_sensor_open} from sensors` : ""}`
            + `${a.unassigned ? ` · ${a.unassigned} unassigned` : ""}`)]),
        h("div", { class: "sp" }),
        h("button", { class: "jbtn", title: "Auto-checks every 30 min — this scans the site's open alerts now and raises a job for each", onclick: () => this._runNow() }, "⟳ Check now"),
        h("button", { class: "jbtn p", onclick: async () => { await this._loadPeople(); this._creating = true; this._render(); } }, "＋ New job"),
      ]);
      const body = [head];
      if (this._toast) body.push(h("div", { class: "jtoast" }, ["✓ ", this._toast]));
      // search + filters (re-render only the columns on change so the search box keeps focus)
      const search = h("input", { class: "jsearch", type: "search", placeholder: "Search jobs — title, device, area, person…", value: this._q });
      search.addEventListener("input", () => { this._q = search.value; this._fillCols(); });
      const priSel = h("select", {}, [["", "Any priority"], ["crit", "Urgent"], ["warn", "Normal"], ["info", "Low"]].map(([v, l]) => h("option", { value: v, selected: this._fpri === v }, l)));
      priSel.addEventListener("change", () => { this._fpri = priSel.value; this._fillCols(); });
      const srcSel = h("select", {}, [["", "Any source"], ["manual", "Manual"], ["alert", "From alert"], ["rule", "From rule"]].map(([v, l]) => h("option", { value: v, selected: this._fsrc === v }, l)));
      srcSel.addEventListener("change", () => { this._fsrc = srcSel.value; this._fillCols(); });
      body.push(h("div", { class: "jtool" }, [search, priSel, srcSel]));
      this._colsHost = h("div", {});
      body.push(this._colsHost);
      if (this._creating) body.push(this._createModal());
      if (this._resolving) body.push(this._resolveModal(this._resolving));
      if (this._viewingId) { const jv = this._job_by(this._viewingId); if (jv) body.push(this._detailModal(jv)); else this._viewingId = null; }
      if (this._history) body.push(this._historyModal());
      this._card(h("div", { class: "wrap" }, body));
      this._fillCols();
    }
    _match(j) {
      if (this._fpri && (j.priority || "info") !== this._fpri) return false;
      if (this._fsrc && (j.source || "manual") !== this._fsrc) return false;
      const q = (this._q || "").trim().toLowerCase();
      if (!q) return true;
      return [j.title, j.detail, j.description, j.device, j.area, j.assignee, j.reason].some((x) => String(x || "").toLowerCase().includes(q));
    }
    _fillCols() {
      if (!this._colsHost) return;
      const jobs = this._jobs(), DONE_SHOWN = 6;
      const cols = [["todo", "To do"], ["doing", "In progress"], ["done", "Done"]];
      const node = h("div", { class: "jcols" }, cols.map(([key, label]) => {
        const all = jobs.filter((j) => (j.status || "todo") === key && this._match(j));
        const shown = key === "done" ? all.slice(0, DONE_SHOWN) : all;
        const kids = shown.length ? shown.map((j) => this._job(j))
          : [h("div", { class: "jempty" }, (this._q || this._fpri || this._fsrc) ? "No matches" : "Nothing here")];
        if (key === "done") {
          const totalDone = jobs.filter((j) => (j.status || "todo") === "done").length;
          if (totalDone > DONE_SHOWN) kids.push(h("button", { class: "jviewall", onclick: () => { this._history = true; this._render(); } }, `View all ${totalDone} completed →`));
        }
        return h("div", { class: "jcol" }, [
          h("div", { class: "jhh" }, [h("span", {}, label), h("span", {}, String(all.length))]), ...kids]);
      }));
      this._colsHost.replaceChildren(node);
    }
    async _runNow() {
      const res = await this._ws("sweep");
      if (res && res.error) this._toast = "Couldn't scan the site: " + res.error;
      else { const n = (res && res.created) || 0; this._toast = n ? `Created ${n} job${n === 1 ? "" : "s"} from open alerts.` : "No new issues — every open alert already has a job."; }
      this.set_hass_refresh();
    }
    _assigneeSelect(current) {
      const people = this._people || [];
      const sel = h("select", { class: "jsel" });
      sel.appendChild(h("option", { value: "" }, "— Unassigned —"));
      let found = false;
      people.forEach((p) => { const o = h("option", { value: p.name }, p.name + (p.notify ? "" : " · no phone")); if (p.name === current) { o.selected = true; found = true; } sel.appendChild(o); });
      if (current && !found) { const o = h("option", { value: current }, current); o.selected = true; sel.appendChild(o); }
      return sel;
    }
    _notifyFor(name) { const p = (this._people || []).find((x) => x.name === name); return (p && p.notify) || null; }
    _createModal() {
      const title = h("input", { type: "text", placeholder: "Heading — e.g. Service pump 4" });
      const desc = h("textarea", { placeholder: "Description — what needs doing, any detail…" });
      const pri = h("select", {}, [["warn", "Normal"], ["crit", "Urgent"], ["info", "Low"]].map(([v, l]) => h("option", { value: v, selected: v === "warn" }, l)));
      const areaSel = h("select", {}, [h("option", { value: "" }, "— Area (optional) —"), ...this._areas().map((a) => h("option", { value: a }, a))]);
      const devSel = h("select", {}, [h("option", { value: "" }, "— Device (optional) —"), ...this._devices().map((d) => h("option", { value: d }, d))]);
      const assignee = this._assigneeSelect("");
      const close = () => { this._creating = false; this.set_hass_refresh(); };
      const add = async () => {
        const t = title.value.trim(); if (!t) { title.focus(); return; }
        await this._ws("create", { title: t, description: desc.value.trim() || null, priority: pri.value,
          area: areaSel.value || null, device: devSel.value || null,
          assignee: assignee.value || null, notify: this._notifyFor(assignee.value) });
        this._creating = false; this.set_hass_refresh();
      };
      const backdrop = h("div", { class: "jmbd", onclick: (e) => { if (e.target === backdrop) close(); } }, [
        h("div", { class: "jmodal wide" }, [
          h("h3", {}, "New job"),
          h("div", {}, [h("label", {}, "Heading"), title]),
          h("div", {}, [h("label", {}, "Description"), desc]),
          h("div", { class: "jmrow" }, [h("div", {}, [h("label", {}, "Priority"), pri]), h("div", {}, [h("label", {}, "Area"), areaSel])]),
          h("div", { class: "jmrow" }, [h("div", {}, [h("label", {}, "Assign to"), assignee]), h("div", {}, [h("label", {}, "Device"), devSel])]),
          h("div", { class: "jmact" }, [
            h("button", { class: "jbtn", onclick: close }, "Cancel"),
            h("button", { class: "jbtn p", onclick: add }, "Create job"),
          ]),
        ]),
      ]);
      title.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
      return backdrop;
    }
    _ms(ts) { return typeof ts === "number" ? ts * 1000 : Date.parse(ts); }   // job timestamps are epoch seconds
    _dt(ts) { const t = this._ms(ts); if (!Number.isFinite(t)) return "—"; try { return new Date(t).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (e) { return new Date(t).toISOString().slice(0, 16).replace("T", " "); } }
    _dur(s) { s = Math.max(0, s); if (s < 60) return "under a minute"; if (s < 3600) return `${Math.round(s / 60)}m`; if (s < 86400) return `${Math.round(s / 3600)}h`; return `${Math.round(s / 86400)}d`; }
    async _setStatus(j, status, extra) { await this._ws("status", { job_id: j.id, status, ...(extra || {}) }); this.set_hass_refresh(); }
    _badges(j, { compact } = {}) {
      const sr = j.source_rule || {}, fromRule = j.source === "rule", fromAlert = j.source === "alert";
      const status = j.status || "todo", auto = fromRule || fromAlert, meta = [];
      if (fromRule) meta.push(h("span", { class: "jbadge" }, [(sr.icon || "⚡") + " from a rule"]));
      if (fromAlert) meta.push(h("span", { class: "jbadge" }, "⚠ from an alert"));
      if (status !== "done" && j.priority === "crit") meta.push(h("span", { class: "jbadge crit" }, "urgent"));
      const trig = Number(j.trigger_count || 1);
      if (trig > 1) meta.push(h("span", { class: "jbadge warn", title: "How many times this fault has fired (first alert plus each time it came back)" }, `triggered ${trig}×`));
      let clearIn = null;
      if (auto && j.auto_close && status !== "done" && typeof j.clear_seen_ts === "number") clearIn = Math.max(0, 1200 - (Date.now() / 1000 - j.clear_seen_ts));
      if (clearIn !== null) meta.push(h("span", { class: "jbadge clear", title: "The fault has cleared; closing automatically once it stays clear" }, `✓ fault cleared · closing in ${this._dur(clearIn)}`));
      else if (auto && j.auto_close && status !== "done") meta.push(h("span", { class: "jbadge self", title: "Closes itself when the reading clears — only after it stays clear for 20 min, so a flapping device won't close it early" }, "self-closing"));
      if (status !== "done" && !j.assignee) meta.push(h("span", { class: "jbadge warn", title: "No one is assigned to this job yet" }, "⚠ needs assigning"));
      if (status === "done" && j.resolved_by === "sensor") meta.push(h("span", { class: "jbadge self" }, "cleared by sensor"));
      return meta;
    }
    _job(j) {
      const status = j.status || "todo", auto = j.source === "rule" || j.source === "alert";
      const foot = [];
      const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
      if (status === "todo") { foot.push(h("button", { class: "jbtn sm", onclick: stop(() => this._setStatus(j, "doing")) }, "Start")); foot.push(h("button", { class: "jbtn sm p", onclick: stop(() => { this._resolving = j; this._render(); }) }, "Done")); }
      else if (status === "doing") foot.push(h("button", { class: "jbtn sm p", onclick: stop(() => { this._resolving = j; this._render(); }) }, "Done"));
      else foot.push(h("button", { class: "jbtn sm", onclick: stop(() => this._setStatus(j, "todo")) }, "Reopen"));

      const meta = this._badges(j);
      const info = [];
      if (status === "done" && j.done_ts) {
        const who = j.resolved_by && j.resolved_by !== "sensor" && j.resolved_by !== "person" ? ` · by ${esc(j.resolved_by)}` : (j.resolved_by === "sensor" ? " · by the sensor" : "");
        info.push(h("span", {}, `Done ${this._dt(j.done_ts)}${who}`));
      } else if (j.created_ts) {
        info.push(h("span", {}, `Created ${this._dt(j.created_ts)}`));
        info.push(h("span", { class: "dot" }, "·"));
        info.push(h("span", {}, `open ${this._dur(Date.now() / 1000 - j.created_ts)}`));
      }
      if (auto && j.created_ts) { info.push(h("span", { class: "dot" }, "·")); info.push(h("span", {}, "auto-created")); }

      const kids = [h("div", { class: "jt" }, esc(j.title))];
      const sub = j.detail || (auto ? j.reason : "") || j.description;
      if (sub) kids.push(h("div", { class: "jd" }, esc(sub)));
      if (meta.length) kids.push(h("div", { class: "jmeta" }, meta));
      if (info.length) kids.push(h("div", { class: "jinfo" }, info));
      if (status !== "done" && j.assignee) kids.push(h("div", { class: "jassl" }, ["👤 ", h("b", {}, esc(j.assignee))]));
      if (status === "done" && j.resolution) kids.push(h("div", { class: "jres" }, ["📝 ", esc(j.resolution)]));
      kids.push(h("div", { class: "jfoot", onclick: (e) => e.stopPropagation() }, [...foot,
        h("button", { class: "jx", title: "Delete", onclick: stop(async () => { await this._ws("delete", { job_id: j.id }); this.set_hass_refresh(); }) }, "✕")]));
      return h("div", { class: "jcard " + (j.priority || "info") + (status === "done" ? " done" : ""), title: "Click to open",
        onclick: async () => { await this._loadPeople(); this._viewingId = j.id; this._render(); } }, kids);
    }
    _resolveModal(j) {
      const auto = j.source === "rule" || j.source === "alert";
      const who = h("input", { type: "text", value: j.assignee || "", placeholder: "Your name" });
      const note = h("textarea", { placeholder: auto ? "What did you find and fix? e.g. replaced the gateway antenna; WS301 back online." : "What was done to resolve this?" });
      const close = () => { this._resolving = null; this.set_hass_refresh(); };
      const submit = async () => {
        await this._setStatus(j, "done", { resolution: note.value.trim() || null, resolved_by: who.value.trim() || null });
        this._resolving = null; this.set_hass_refresh();
      };
      const chips = ["Replaced / repaired hardware", "Reset / power-cycled the device", "Cleared automatically — no action", "Checked, nothing wrong (false alarm)"]
        .map((t) => h("button", { class: "jchip", onclick: () => { note.value = note.value ? note.value + "; " + t : t; note.focus(); } }, t));
      const backdrop = h("div", { class: "jmbd", onclick: (e) => { if (e.target === backdrop) close(); } }, [
        h("div", { class: "jmodal" }, [
          h("h3", {}, "Mark done"),
          h("div", { class: "jmsub" }, esc(j.title)),
          h("div", {}, [h("label", {}, "Resolved by"), who]),
          h("div", {}, [h("label", {}, "What was done"), note,
            h("div", { style: "display:flex;gap:6px;flex-wrap:wrap;margin-top:7px" }, chips)]),
          h("div", { class: "jmact" }, [
            h("button", { class: "jbtn", onclick: close }, "Cancel"),
            h("button", { class: "jbtn p", onclick: submit }, "✓ Mark done"),
          ]),
        ]),
      ]);
      return backdrop;
    }
    _timeline(j) {
      const HK = { created: "Created", started: "Started", done: "Completed", reopened: "Reopened", assigned: "Assigned", unassigned: "Unassigned", note: "Note" };
      const hist = (j.history || []).slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
      if (!hist.length) return null;
      return h("div", { class: "jtl" }, hist.map((e) => h("div", { class: "ev " + (e.kind || "") }, [
        h("div", {}, [h("div", { class: "et" }, HK[e.kind] || e.kind || "Update"),
          (e.note || e.by) ? h("div", { class: "es" }, [e.note ? esc(e.note) : "", e.by ? (e.note ? " · " : "") + "by " + esc(e.by) : ""].join("")) : null]),
        h("span", { class: "etime" }, this._dt(e.ts)),
      ])));
    }
    _detailModal(j) {
      const status = j.status || "todo", auto = j.source === "rule" || j.source === "alert";
      const close = () => { this._viewingId = null; this.set_hass_refresh(); };
      const srcLabel = j.source === "alert" ? "From an alert" : j.source === "rule" ? "From a rule" : "Manual";
      const priLabel = { crit: "Urgent", warn: "Normal", info: "Low", ok: "Low" }[j.priority] || "Normal";
      const field = (k, v) => v ? h("div", { class: "jdf" }, [h("div", { class: "k" }, k), h("div", { class: "v" }, v)]) : null;
      const assignee = this._assigneeSelect(j.assignee || "");
      assignee.addEventListener("change", async () => {
        await this._ws("assign", { job_id: j.id, assignee: assignee.value || null, notify: this._notifyFor(assignee.value) });
        this.set_hass_refresh();
      });
      // action buttons
      const acts = [];
      if (status === "todo") { acts.push(h("button", { class: "jbtn", onclick: async () => { await this._setStatus(j, "doing"); this._viewingId = null; this.set_hass_refresh(); } }, "Start")); acts.push(h("button", { class: "jbtn p", onclick: () => { this._viewingId = null; this._resolving = j; this._render(); } }, "Mark done")); }
      else if (status === "doing") acts.push(h("button", { class: "jbtn p", onclick: () => { this._viewingId = null; this._resolving = j; this._render(); } }, "Mark done"));
      else acts.push(h("button", { class: "jbtn", onclick: async () => { await this._setStatus(j, "todo"); this._viewingId = null; this.set_hass_refresh(); } }, "Reopen"));
      acts.push(h("button", { class: "jbtn", style: "margin-right:auto", onclick: async () => { if (!confirm("Delete this job?")) return; await this._ws("delete", { job_id: j.id }); this._viewingId = null; this.set_hass_refresh(); } }, "Delete"));

      const grid = [
        field("Status", { todo: "To do", doing: "In progress", done: "Completed" }[status]),
        field("Priority", priLabel),
        field("Source", srcLabel + (auto && j.trigger_count > 1 ? ` · triggered ${j.trigger_count}×` : "")),
        field("Area", j.area),
        field("Device", j.device),
        field("Created", this._dt(j.created_ts)),
        status === "done" ? field("Completed", this._dt(j.done_ts) + (j.resolved_by && j.resolved_by !== "person" ? " · " + (j.resolved_by === "sensor" ? "by the sensor" : "by " + j.resolved_by) : "")) : field("Open for", this._dur(Date.now() / 1000 - (j.created_ts || Date.now() / 1000))),
      ].filter(Boolean);

      const body = [
        h("h3", {}, esc(j.title)),
        h("div", { class: "jmeta" }, this._badges(j)),
        (j.description || j.detail || j.reason) ? h("div", {}, [h("label", {}, "Description"), h("div", { class: "jdesc" }, esc(j.description || j.detail || j.reason))]) : null,
        h("div", { class: "jdgrid" }, grid),
        h("div", {}, [h("label", {}, "Assigned to"), assignee]),
        (status === "done" && j.resolution) ? h("div", {}, [h("label", {}, "What was done"), h("div", { class: "jres" }, ["📝 ", esc(j.resolution)])]) : null,
        h("div", {}, [h("label", {}, "Activity"), this._timeline(j) || h("div", { class: "jmsub" }, "No activity yet.")]),
        h("div", { class: "jmact" }, acts),
      ].filter(Boolean);
      const backdrop = h("div", { class: "jmbd", onclick: (e) => { if (e.target === backdrop) close(); } }, [
        h("div", { class: "jmodal wide", style: "max-height:86vh;overflow:auto" }, body)]);
      return backdrop;
    }
    _historyModal() {
      const done = this._jobs().filter((j) => (j.status || "todo") === "done").sort((a, b) => (b.done_ts || 0) - (a.done_ts || 0));
      const q = h("input", { class: "jsearch", type: "search", placeholder: "Search completed jobs…", value: this._q, style: "width:100%;box-sizing:border-box" });
      const listHost = h("div", { class: "jhlist" });
      const fill = () => {
        const term = q.value.trim().toLowerCase();
        const rows = done.filter((j) => !term || [j.title, j.detail, j.description, j.device, j.area, j.resolution, j.resolved_by].some((x) => String(x || "").toLowerCase().includes(term)));
        listHost.replaceChildren(...(rows.length ? rows.map((j) => h("div", { class: "jhrow", onclick: async () => { await this._loadPeople(); this._history = false; this._viewingId = j.id; this._render(); } }, [
          h("div", { style: "min-width:0" }, [h("div", { class: "ht" }, esc(j.title)),
            h("div", { class: "hs" }, (j.resolved_by === "sensor" ? "cleared by sensor" : "by " + esc(j.resolved_by || "—")) + (j.resolution ? " · " + esc(j.resolution) : ""))]),
          h("span", { class: "htime" }, this._dt(j.done_ts)),
        ])) : [h("div", { class: "jempty" }, "No matches")]));
      };
      q.addEventListener("input", fill);
      const close = () => { this._history = false; this.set_hass_refresh(); };
      const backdrop = h("div", { class: "jmbd", onclick: (e) => { if (e.target === backdrop) close(); } }, [
        h("div", { class: "jmodal wide", style: "max-height:86vh" }, [
          h("div", { style: "display:flex;align-items:center;gap:10px" }, [h("h3", { style: "flex:1" }, `Completed jobs (${done.length})`), h("button", { class: "jbtn sm", onclick: close }, "Close")]),
          q, listHost,
        ])]);
      fill();
      return backdrop;
    }
  }

  // ================================================================ team & clock-in
  class TeamCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    constructor() { super(); this._adding = false; this._editing = null; this._leaveFor = null; this._toast = null; this._ok = null; this._tab = "roster"; this._monthsAgo = 0; this._monthData = null; }
    _find() { const S = this._hass.states; for (const id in S) if (id.startsWith("sensor.") && S[id].attributes && S[id].attributes.milesight_role === "team") return id; return null; }
    _me() { return (this._hass && this._hass.user && this._hass.user.name) || null; }   // the signed-in HA user, for clock accountability
    set hass(hass) {
      this._hass = hass;
      if (this._adding || this._editing || this._leaveFor) return;   // don't clobber an open form / modal on a refresh
      const id = this._find(), s = id ? hass.states[id] : null;
      const sig = s ? s.entity_id + s.last_updated : "none";
      if (sig === this._lastSig) return;
      this._lastSig = sig; this._render();
    }
    _money(cur, n) { return (cur || "R") + " " + Math.round(num(n) || 0).toLocaleString(); }
    async _loadMonth(delta) {
      const next = Math.max(0, this._monthsAgo + delta);
      this._monthsAgo = next;
      this._monthData = next === 0 ? null : await this._ws("payroll", { months_ago: next });
      this._render();
    }
    set_hass_refresh() { const h = this._hass; this._lastSig = null; this.hass = h; }
    async _ws(type, extra) {
      const id = this._find(), hub = id && this._hass.states[id].attributes.hub;
      try { return await this._hass.callWS({ type: "milesight_lorawan/team/" + type, hub, ...(extra || {}) }); }
      catch (e) { return { error: String(e && e.message || e) }; }
    }
    _hhmm(ts) { try { return new Date(ts * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); } catch (e) { return "—"; } }
    _trackers() {
      const S = this._hass.states, out = [];
      for (const id in S) if (id.startsWith("device_tracker.") || id.startsWith("person.")) {
        out.push({ value: id, label: (S[id].attributes.friendly_name || id) });
      }
      return out.sort((a, b) => a.label.localeCompare(b.label));
    }
    _css_block() {
      this._css = `
        .tm-head{display:flex;align-items:center;gap:10px;margin-bottom:14px}
        .tm-head .ic{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-size:20px;background:color-mix(in srgb,var(--ms-accent) 15%,transparent)}
        .tm-head .ti{font-size:16px;font-weight:700}.tm-head .sub{font-size:12px;color:var(--ms-ink2);margin-top:1px}.tm-head .sp{flex:1}
        .mbtn{font:inherit;font-size:12.5px;border-radius:9px;padding:7px 13px;border:1px solid var(--ms-line);background:#12181d;color:var(--ms-ink);cursor:pointer;display:inline-flex;align-items:center;gap:6px}
        .mbtn.p{background:var(--ms-accent);border-color:var(--ms-accent);color:#160d05;font-weight:650}
        .mbtn.sm{padding:5px 11px;font-size:12px}
        .tform{border:1px solid var(--ms-accent);border-radius:12px;padding:12px;margin-bottom:14px;display:flex;gap:9px;flex-wrap:wrap;align-items:center;background:color-mix(in srgb,var(--ms-accent) 7%,transparent)}
        .tform input,.tform select{background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:9px;padding:8px 10px;font:inherit;font-size:13px}
        .tform input.nm{flex:1;min-width:140px}
        .troast{margin-bottom:12px;padding:10px 13px;border-radius:10px;font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:8px;
          background:color-mix(in srgb,var(--ms-bad) 12%,transparent);color:var(--ms-bad);box-shadow:inset 3px 0 0 var(--ms-bad)}
        .cw{overflow-x:auto}
        table.tm{width:100%;border-collapse:collapse;font-size:13px}
        table.tm th{text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--ms-ink2);font-weight:600;padding:7px 9px;border-bottom:1px solid var(--ms-line)}
        table.tm td{padding:9px 9px;border-bottom:1px solid var(--ms-line);vertical-align:middle}
        table.tm tr:last-child td{border-bottom:none}
        .wk{display:flex;align-items:center;gap:9px}
        .av{width:30px;height:30px;border-radius:50%;background:color-mix(in srgb,var(--ms-accent) 18%,transparent);color:var(--ms-accent);display:flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:700;flex:0 0 auto}
        .wk .nm{font-weight:650;color:var(--ms-ink)}.wk .rl{font-size:11.5px;color:var(--ms-ink2)}
        .pill{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;border-radius:999px;padding:2px 9px;white-space:nowrap}
        .pill.on{color:var(--ms-good);background:color-mix(in srgb,var(--ms-good) 15%,transparent)}
        .pill.off{color:var(--ms-ink2);background:color-mix(in srgb,var(--ms-ink2) 15%,transparent)}
        .pill.g{color:var(--ms-ink2);border:1px solid var(--ms-line)}
        .pill.late{color:var(--ms-warn);background:color-mix(in srgb,var(--ms-warn) 16%,transparent)}
        .statw{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;min-width:0}
        .pill.leave{color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 15%,transparent)}
        .shiftsub{font-size:10.5px;color:var(--ms-ink2);margin-top:2px}
        .byflag{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;font-weight:600;color:var(--ms-warn);background:color-mix(in srgb,var(--ms-warn) 14%,transparent);border-radius:5px;padding:1px 6px;margin-left:6px}
        .evnote{color:var(--ms-ink2);font-size:11px;font-style:italic}
        .troast.ok{background:color-mix(in srgb,var(--ms-good) 12%,transparent);color:var(--ms-good);box-shadow:inset 3px 0 0 var(--ms-good)}
        .tmbd{position:fixed;inset:0;z-index:9;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}
        .tmodal{width:min(420px,100%);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 18px 50px rgba(0,0,0,.5)}
        .tmodal h3{margin:0;font-size:15px;font-weight:700;color:var(--ms-ink)}
        .tmodal .tmsub{font-size:12px;color:var(--ms-ink2);margin-top:-6px}
        .tmodal label{font-size:11.5px;font-weight:600;color:var(--ms-ink2);display:block;margin-bottom:4px}
        .tmodal input,.tmodal select{width:100%;box-sizing:border-box;background:#0f1418;border:1px solid var(--ms-line);color:var(--ms-ink);border-radius:9px;padding:9px 11px;font:inherit;font-size:13px}
        .tmodal .tmact{display:flex;gap:9px;justify-content:flex-end;margin-top:2px}
        .tmrow{display:flex;gap:10px}.tmrow>div{flex:1}
        .dot{width:7px;height:7px;border-radius:50%;background:currentColor;flex:0 0 auto}
        .evh{font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--ms-ink2);margin:16px 2px 7px}
        .ev{display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:1px solid var(--ms-line);font-size:12.5px}
        .ev:last-child{border-bottom:none}.ev .lead{width:4px;align-self:stretch;border-radius:3px;background:var(--ms-good)}
        .ev.block .lead{background:var(--ms-bad)}.ev.out .lead{background:var(--ms-ink2)}
        .ev .et{color:var(--ms-ink);font-weight:600}.ev .em{color:var(--ms-ink2);font-size:11.5px}
        .ev .time{margin-left:auto;color:var(--ms-ink2);font-size:11.5px;white-space:nowrap}
        .tnx{border:0;background:none;color:var(--ms-ink2);cursor:pointer;font-size:14px;padding:2px 4px}
        .tabs{display:inline-flex;background:color-mix(in srgb,var(--ms-ink2) 10%,transparent);border-radius:9px;padding:3px;margin-bottom:14px;gap:2px}
        .tabs button{border:0;background:transparent;color:var(--ms-ink2);font:inherit;font-weight:650;font-size:12.5px;padding:6px 14px;border-radius:7px;cursor:pointer}
        .tabs button.on{background:var(--ms-surface);color:var(--ms-ink);box-shadow:0 1px 2px rgba(0,0,0,.2)}
        .monthnav{display:flex;align-items:center;gap:12px;margin:2px 2px 12px}
        .monthnav .lbl{font-weight:700;font-size:14px;min-width:140px;text-align:center}
        .monthnav .nav{border:1px solid var(--ms-line);background:#12181d;color:var(--ms-ink);border-radius:8px;width:30px;height:30px;cursor:pointer;font-size:15px}
        .monthnav .nav[disabled]{opacity:.4;cursor:default}
        .paytot{display:flex;align-items:center;justify-content:space-between;margin-top:12px;padding:12px 10px;border-radius:10px;background:color-mix(in srgb,var(--ms-accent) 10%,transparent);font-weight:700}
        .paytot .v{font-size:18px}
        .paysub{font-size:11.5px;color:var(--ms-ink2)}
        .absent{color:var(--ms-warn);font-weight:600}
        @media(max-width:620px){
          .cw{overflow:visible}
          table.tm,table.tm tbody,table.tm tr,table.tm td{display:block;width:100%;box-sizing:border-box}
          table.tm thead{display:none}
          table.tm tr{border:1px solid var(--ms-line);border-radius:11px;padding:10px 12px;margin-bottom:10px}
          table.tm td{border:none;padding:5px 0;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:0}
          table.tm td::before{content:attr(data-label);font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--ms-ink2);font-weight:600;flex:0 0 auto}
          table.tm td[data-label=""]{justify-content:flex-start;padding:0 0 8px}
          table.tm td[data-label=""]::before{content:none;display:none}
          table.tm td.acts{padding-top:10px;border-top:1px solid var(--ms-line);justify-content:flex-start;gap:8px;text-align:left}
          table.tm td.acts .mbtn{flex:1}
        }
      `;
    }
    _render() {
      if (!this._hass) return;
      this._css_block();
      const st = this._st(this._find());
      if (!st) return this._card(h("div", { class: "wrap" }, [emptyState({ icon: "mdi:account-group",
        title: "Team not ready", hint: "The gateway sets this up automatically — give it a moment after a restart." })]));
      const a = st.attributes, workers = a.workers || [], events = a.events || [];
      const head = h("div", { class: "tm-head" }, [
        h("div", { class: "ic" }, "👷"),
        h("div", {}, [h("div", { class: "ti" }, "Team"),
          h("div", { class: "sub" }, `${a.on_site || 0} on site · ${workers.length} ${workers.length === 1 ? "worker" : "workers"}`
            + `${a.late_today ? ` · ${a.late_today} late` : ""}`
            + `${a.on_behalf_today ? ` · ${a.on_behalf_today} clocked by someone else` : ""}`
            + `${a.blocked_today ? ` · ${a.blocked_today} blocked today` : ""}`)]),
        h("div", { class: "sp" }),
        h("button", { class: "mbtn p", onclick: () => { this._adding = true; this._editing = null; this._render(); } }, "＋ Add worker"),
      ]);
      const tabs = h("div", { class: "tabs" }, [["roster", "Roster"], ["payroll", "Payroll"]].map(([k, l]) =>
        h("button", { class: this._tab === k ? "on" : "", onclick: () => { this._tab = k; this._render(); } }, l)));
      const body = [head, tabs];
      if (this._toast) body.push(h("div", { class: "troast" }, ["⛔ ", this._toast]));
      if (this._ok) body.push(h("div", { class: "troast ok" }, ["✓ ", this._ok]));
      if (this._leaveFor) body.push(this._leaveModal(workers.find((w) => w.id === this._leaveFor) || {}));
      if (this._adding || this._editing) body.push(this._form(this._editing ? workers.find((w) => w.id === this._editing) : null));
      if (this._tab === "payroll") { body.push(this._payroll(a)); this._card(h("div", { class: "wrap" }, body)); return; }
      // --- roster tab ---
      if (!workers.length) body.push(h("div", { class: "muted", style: { fontSize: "13px", padding: "8px 2px" } }, "No workers yet — press “Add worker”."));
      else body.push(h("div", { class: "cw" }, [h("table", { class: "tm" }, [
        h("thead", {}, [h("tr", {}, ["Worker", "Clock-in", "Status", "Today", "Week", "Location", ""].map((x) => h("th", {}, x)))]),
        h("tbody", {}, workers.map((w) => this._row(w))),
      ])]));
      if (events.length) {
        body.push(h("div", { class: "evh" }, "Recent clock events"));
        events.forEach((e) => body.push(this._event(e)));
      }
      this._card(h("div", { class: "wrap" }, body));
    }
    _payroll(a) {
      const data = this._monthsAgo === 0 ? (a.payroll || {}) : ((this._monthData && !this._monthData.error) ? this._monthData : {});
      const cur = data.currency || a.currency || "R", rows = data.rows || [];
      const nav = h("div", { class: "monthnav" }, [
        h("button", { class: "nav", onclick: () => this._loadMonth(1) }, "‹"),
        h("span", { class: "lbl" }, data.label || "This month"),
        h("button", { class: "nav", disabled: this._monthsAgo === 0 ? "" : null, onclick: () => { if (this._monthsAgo > 0) this._loadMonth(-1); } }, "›"),
        h("span", { style: { flex: "1" } }),
        h("button", { class: "mbtn sm", title: "Download this month as a CSV spreadsheet", onclick: () => this._exportCsv() }, "⇩ Export CSV"),
      ]);
      const wrap = [nav];
      if (!rows.length) { wrap.push(h("div", { class: "muted", style: { fontSize: "13px", padding: "6px 2px" } }, "No workers to pay yet.")); return h("div", {}, wrap); }
      wrap.push(h("div", { class: "cw" }, [h("table", { class: "tm" }, [
        h("thead", {}, [h("tr", {}, ["Worker", "Pay", "Days", "Hours", "Overtime", "Leave", "Gross", ""].map((x) => h("th", {}, x)))]),
        h("tbody", {}, rows.map((r) => this._payRow(r, cur))),
      ])]));
      const otline = data.ot_hours ? ` · ${data.ot_hours} h overtime @ ${data.ot_mult || 1.5}×` : "";
      wrap.push(h("div", { class: "paytot" }, [
        h("div", {}, [h("div", {}, "Total to pay — " + (data.label || "this month")),
          h("div", { class: "paysub" }, "Salaries shown in full; hourly from clocked hours, overtime at the set rate. Attendance shown, not docked." + otline)]),
        h("div", { class: "v tnum" }, this._money(cur, data.total)),
      ]));
      return h("div", {}, wrap);
    }
    async _exportCsv() {
      const res = await this._ws("export", { months_ago: this._monthsAgo });
      if (!res || res.error || !res.csv) { this._toast = (res && res.error) || "Couldn't build the export."; this.set_hass_refresh(); return; }
      try {
        const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = res.filename || "attendance.csv";
        this.shadowRoot.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        this._ok = `Exported ${res.label || "the month"} to ${res.filename}.`;
      } catch (e) { this._toast = "Export failed: " + (e && e.message || e); }
      this.set_hass_refresh();
    }
    _payRow(r, cur) {
      const pay = r.pay_type === "hourly" ? (r.rate != null ? `${this._money(cur, r.rate)} / h` : "rate not set")
        : r.pay_type === "salary" ? (r.salary != null ? `${this._money(cur, r.salary)} / mo` : "salary not set")
          : "—";
      const absent = r.days_absent ? h("span", { class: "absent" }, ` · ${r.days_absent} absent`) : null;
      const ot = r.ot_hours ? [h("span", { class: "tnum" }, r.ot_hours + " h"),
        r.ot_pay ? h("span", { class: "paysub" }, " · " + this._money(cur, r.ot_pay)) : null] : h("span", { class: "muted" }, "—");
      const leave = r.leave_days ? h("span", { class: "pill leave" }, `${r.leave_days} day${r.leave_days === 1 ? "" : "s"}`) : h("span", { class: "muted" }, "—");
      return h("tr", {}, [
        h("td", { "data-label": "" }, [h("div", { class: "wk" }, [h("span", { class: "av" }, r.initials || "?"),
          h("div", {}, [h("div", { class: "nm" }, esc(r.name)), r.role ? h("div", { class: "rl" }, esc(r.role)) : null])])]),
        h("td", { "data-label": "Pay" }, [h("span", {}, pay),
          h("button", { class: "tnx", title: "Edit pay", onclick: () => { this._editing = r.id; this._adding = false; this._render(); } }, "✎")]),
        h("td", { "data-label": "Days", class: "tnum" }, [h("span", {}, `${r.days_worked} / ${r.expected_days || "—"}`), absent]),
        h("td", { "data-label": "Hours", class: "tnum" }, (r.hours != null ? r.hours : 0) + " h"),
        h("td", { "data-label": "Overtime", class: "tnum" }, ot),
        h("td", { "data-label": "Leave" }, leave),
        h("td", { "data-label": "Gross", class: "tnum nm" }, r.pay_type === "none" ? "—" : this._money(cur, r.gross)),
        h("td", { "data-label": "", class: "acts", style: { textAlign: "right" } }, [
          h("button", { class: "mbtn sm", onclick: () => { this._editing = r.id; this._adding = false; this._render(); } }, "Edit"),
        ]),
      ]);
    }
    _row(w) {
      const method = { app: "📱 App", face: "🙂 Face", qr: "▦ QR" }[w.method] || "📱 App";
      const clock = async (kind) => {
        this._toast = null; this._ok = null;
        const by = this._me();
        const res = await this._ws("clock", { worker_id: w.id, kind, by });
        if (kind === "in" && res && res.ok === false && res.status === "off_site_blocked") {
          const d = res.distance_m != null ? (res.distance_m >= 1000 ? (res.distance_m / 1000).toFixed(1) + " km" : Math.round(res.distance_m) + " m") : "";
          this._toast = `Off-site clock-in blocked — ${w.name} is ${d} from the site. Recorded, not clocked in.`;
        } else if (res && res.error) this._toast = res.error;
        else if (res && res.self === false) this._ok = `${w.name} clocked ${kind === "in" ? "in" : "out"} by ${by} — recorded as on their behalf.`;
        else if (res && kind === "in" && res.late_min) this._ok = `${w.name} clocked in — ${res.late_min} min late.`;
        this.set_hass_refresh();
      };
      const shift = (w.shift_start && w.shift_end) ? `${w.shift_start}–${w.shift_end}` : (w.shift_start || "");
      const status = w.on_site
        ? h("span", { class: "pill on" }, [h("span", { class: "dot" }), "on site · " + this._hhmm(w.since)])
        : h("span", { class: "pill off" }, "off");
      const late = w.late_today ? h("span", { class: "pill late", title: "Clocked in after the scheduled start" }, `${w.late_today}m late`) : null;
      return h("tr", {}, [
        h("td", { "data-label": "" }, [h("div", { class: "wk" }, [h("span", { class: "av" }, w.initials || "?"),
          h("div", {}, [h("div", { class: "nm" }, esc(w.name)),
            h("div", { class: "rl" }, esc(w.role || "") + (w.role && shift ? " · " : "") + (shift ? "shift " + shift : ""))])])]),
        h("td", { "data-label": "Clock-in" }, [h("span", { class: "pill g" }, method)]),
        h("td", { "data-label": "Status" }, [h("div", { class: "statw" }, [status, late])]),
        h("td", { class: "tnum", "data-label": "Today" }, (w.today_h != null ? w.today_h : 0) + " h"),
        h("td", { class: "tnum", "data-label": "Week" }, (w.week_h != null ? w.week_h : 0) + " h"),
        h("td", { "data-label": "Location" }, w.on_site ? h("span", { class: "pill on" }, "✓ on-site") : h("span", { class: "muted", style: { fontSize: "12px" } }, "—")),
        h("td", { "data-label": "", class: "acts", style: { textAlign: "right", whiteSpace: "nowrap" } }, [
          w.on_site ? h("button", { class: "mbtn sm", onclick: () => clock("out") }, "Clock out")
            : h("button", { class: "mbtn sm p", onclick: () => clock("in") }, "Clock in"),
          h("button", { class: "tnx", title: "Mark leave / absence", onclick: () => { this._leaveFor = w.id; this._adding = false; this._editing = null; this._render(); } }, "🏖"),
          h("button", { class: "tnx", title: "Edit worker", onclick: () => { this._editing = w.id; this._adding = false; this._render(); } }, "✎"),
          h("button", { class: "tnx", title: "Remove worker", onclick: async () => { await this._ws("delete", { worker_id: w.id }); this.set_hass_refresh(); } }, "✕"),
        ]),
      ]);
    }
    _event(e) {
      const cls = e.status === "off_site_blocked" ? "block" : e.status === "clocked_out" ? "out" : "";
      let t, m;
      if (e.status === "off_site_blocked") {
        const d = e.distance_m != null ? (e.distance_m >= 1000 ? (e.distance_m / 1000).toFixed(1) + " km" : Math.round(e.distance_m) + " m") : "";
        t = "Off-site clock-in blocked"; m = `${esc(e.worker_name)} · ${d} from site · rejected`;
      } else if (e.status === "clocked_out") { t = esc(e.worker_name) + " clocked out"; m = "on-site hours recorded" + (e.early_min ? ` · ${e.early_min} min early` : ""); }
      else { t = esc(e.worker_name) + " clocked in"; m = "on-site ✓" + (e.distance_m != null ? ` · ${Math.round(e.distance_m)} m` : "") + (e.late_min ? ` · ${e.late_min} min late` : ""); }
      // who did it: flag when someone clocked on another worker's behalf
      const onBehalf = e.self === false && e.by;
      const title = [h("span", { class: "et" }, t)];
      if (onBehalf) title.push(h("span", { class: "byflag", title: "Clocked by someone other than the worker" }, ["👤 by ", esc(e.by)]));
      const meta = [h("span", {}, m)];
      if (e.note) meta.push(h("span", { class: "evnote" }, " · “" + esc(e.note) + "”"));
      return h("div", { class: "ev " + cls }, [h("span", { class: "lead" }),
        h("div", {}, [h("div", {}, title), h("div", { class: "em" }, meta)]),
        h("span", { class: "time" }, this._hhmm(e.ts))]);
    }
    _form(w) {
      w = w || {};
      const edit = !!w.id;
      const name = h("input", { type: "text", class: "nm", placeholder: "Worker name", value: w.name || "" });
      const role = h("input", { type: "text", placeholder: "Role (optional)", style: { width: "130px" }, value: w.role || "" });
      const method = h("select", {}, [["app", "📱 App"], ["face", "🙂 Face"], ["qr", "▦ QR"]].map(([v, l]) => h("option", { value: v, selected: (w.method || "app") === v }, l)));
      const trackers = this._trackers();
      const tracker = h("select", {}, [h("option", { value: "" }, "Link a phone (optional)"),
        ...trackers.map((t) => h("option", { value: t.value, selected: w.tracker === t.value }, t.label))]);
      // pay settings
      const payType = h("select", {}, [["none", "No pay set"], ["hourly", "Hourly rate"], ["salary", "Monthly salary"]].map(([v, l]) => h("option", { value: v, selected: (w.pay_type || "none") === v }, l)));
      const rate = h("input", { type: "number", min: "0", step: "1", placeholder: "Rate / hour", style: { width: "110px" }, value: w.rate != null ? w.rate : "" });
      const salary = h("input", { type: "number", min: "0", step: "1", placeholder: "Salary / month", style: { width: "130px" }, value: w.salary != null ? w.salary : "" });
      const dpw = h("select", {}, [4, 5, 6, 7].map((n) => h("option", { value: String(n), selected: (w.days_per_week || 5) === n }, n + " days/wk")));
      // schedule & overtime
      const shiftStart = h("input", { type: "time", title: "Shift start", style: { width: "118px" }, value: w.shift_start || "" });
      const shiftEnd = h("input", { type: "time", title: "Shift end", style: { width: "118px" }, value: w.shift_end || "" });
      const ot = h("input", { type: "number", min: "0", step: "1", title: "Weekly overtime threshold (hours)", placeholder: "OT after h/wk", style: { width: "120px" }, value: w.ot_weekly_h != null ? w.ot_weekly_h : "" });
      const rateWrap = h("span", {}, [rate]), salWrap = h("span", {}, [salary]);
      const sync = () => { rateWrap.style.display = payType.value === "hourly" ? "" : "none"; salWrap.style.display = payType.value === "salary" ? "" : "none"; };
      payType.addEventListener("change", sync);
      const save = async () => {
        const n = name.value.trim(); if (!n) { name.focus(); return; }
        const fields = { name: n, role: role.value.trim(), method: method.value, tracker: tracker.value || null,
          pay_type: payType.value, rate: rate.value === "" ? null : num(rate.value), salary: salary.value === "" ? null : num(salary.value),
          days_per_week: num(dpw.value) || 5, shift_start: shiftStart.value || null, shift_end: shiftEnd.value || null,
          ot_weekly_h: ot.value === "" ? null : num(ot.value) };
        if (edit) await this._ws("update", { worker_id: w.id, patch: fields });
        else await this._ws("add", fields);
        this._adding = false; this._editing = null; this.set_hass_refresh();
      };
      name.addEventListener("keydown", (e) => { if (e.key === "Enter") save(); });
      const form = h("div", { class: "tform" }, [name, role, method, tracker, payType, rateWrap, salWrap, dpw,
        h("span", { class: "shiftsub", style: { width: "100%", marginTop: "2px" } }, "Shift & overtime (optional)"),
        shiftStart, h("span", { style: { color: "var(--ms-ink2)" } }, "–"), shiftEnd, ot,
        h("button", { class: "mbtn p", onclick: save }, edit ? "Save" : "Add"),
        h("button", { class: "mbtn", onclick: () => { this._adding = false; this._editing = null; this._render(); } }, "Cancel")]);
      sync();
      return form;
    }
    _leaveModal(w) {
      const today = new Date().toISOString().slice(0, 10);
      const date = h("input", { type: "date", value: today });
      const kind = h("select", {}, [["leave", "Annual leave"], ["sick", "Sick leave"], ["off", "Day off (unpaid)"], ["public", "Public holiday"]].map(([v, l]) => h("option", { value: v }, l)));
      const note = h("input", { type: "text", placeholder: "Note (optional)" });
      const close = () => { this._leaveFor = null; this.set_hass_refresh(); };
      const save = async () => {
        if (!date.value) { date.focus(); return; }
        await this._ws("leave_add", { worker_id: w.id, date: date.value, kind: kind.value, note: note.value.trim() || null });
        this._leaveFor = null; this._ok = `Marked ${w.name} as ${kind.options[kind.selectedIndex].text.toLowerCase()} on ${date.value}.`; this.set_hass_refresh();
      };
      const backdrop = h("div", { class: "tmbd", onclick: (e) => { if (e.target === backdrop) close(); } }, [
        h("div", { class: "tmodal" }, [
          h("h3", {}, "Mark leave / absence"),
          h("div", { class: "tmsub" }, esc(w.name || "")),
          h("div", { class: "tmrow" }, [h("div", {}, [h("label", {}, "Date"), date]), h("div", {}, [h("label", {}, "Type"), kind])]),
          h("div", {}, [h("label", {}, "Note"), note]),
          h("div", { class: "tmact" }, [
            h("button", { class: "mbtn", onclick: close }, "Cancel"),
            h("button", { class: "mbtn p", onclick: save }, "Save"),
          ]),
        ]),
      ]);
      return backdrop;
    }
  }

  // ================================================================ coop controller (rules → relays)
  // Self-discovers the "coop_controller" role sensor the gateway exposes. A list of rules — each a metric
  // (temperature / humidity / CO₂ / ammonia / …) above or below a threshold, driving a relay, with a live
  // active/idle badge. "Add rule" offers ready-made presets (extractor fan, fresh-air flap, foggers, heater,
  // lights …). Edits are local until Save, which calls the milesight_lorawan/coop/set websocket.
  const COOP_METRICS = {
    temperature: { label: "Temperature", unit: "°C", dc: "temperature" },
    humidity: { label: "Humidity", unit: "%", dc: "humidity" },
    co2: { label: "CO₂", unit: "ppm", dc: "carbon_dioxide" },
    nh3: { label: "Ammonia (NH₃)", unit: "ppm", kw: /nh3|ammonia/i },
    h2s: { label: "Hydrogen sulphide", unit: "ppm", kw: /h2s|hydrogen/i },
    pm2_5: { label: "Dust (PM2.5)", unit: "µg/m³", dc: "pm25" },
    light: { label: "Light", unit: "lx", dc: "illuminance" },
  };
  const COOP_PRESETS = [
    { preset: "lights", name: "Lights by daylight", metric: "light", mode: "below", on_value: 15, off_value: 40, start_hour: 5, end_hour: 21, icon: "mdi:lightbulb-on-outline" },
    { preset: "heater", name: "Heater", metric: "temperature", mode: "below", on_value: 8, off_value: 12, icon: "mdi:radiator" },
    { preset: "frost", name: "Water-line frost protection", metric: "temperature", mode: "below", on_value: 2, off_value: 4, icon: "mdi:snowflake-alert" },
    { preset: "fan_heat", name: "Extractor fan — heat", metric: "temperature", mode: "above", on_value: 28, off_value: 26, icon: "mdi:fan" },
    { preset: "fan_co2", name: "Extractor fan — CO₂", metric: "co2", mode: "above", on_value: 3000, off_value: 2500, icon: "mdi:fan-alert" },
    { preset: "fan_nh3", name: "Extractor fan — ammonia", metric: "nh3", mode: "above", on_value: 20, off_value: 12, icon: "mdi:fan-alert" },
    { preset: "fan_humidity", name: "Extractor fan — humidity", metric: "humidity", mode: "above", on_value: 70, off_value: 60, icon: "mdi:fan" },
    { preset: "flap", name: "Fresh-air flap", metric: "temperature", mode: "above", on_value: 26, off_value: 23, icon: "mdi:window-shutter" },
    { preset: "foggers", name: "Foggers / cooling", metric: "temperature", mode: "above", on_value: 30, off_value: 28, icon: "mdi:sprinkler-variant" },
    { preset: "circulation", name: "Circulation fan", metric: "temperature", mode: "above", on_value: 24, off_value: 22, icon: "mdi:fan" },
    { preset: "dust", name: "Extractor fan — dust", metric: "pm2_5", mode: "above", on_value: 150, off_value: 100, icon: "mdi:blur" },
  ];
  class CoopControlCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _role() { const S = this._hass.states; for (const id in S) if (S[id].attributes && S[id].attributes.milesight_role === "coop_controller") { const st = S[id]; if (!st.entity_id) st.entity_id = id; return st; } return null; }
    _watch() { const r = this._role(); return r ? [r.entity_id] : null; }
    _areaOf(id) {                                         // the entity's device area, from the registries
      try {
        const e = this._hass.entities && this._hass.entities[id];
        const dev = e && e.device_id && this._hass.devices && this._hass.devices[e.device_id];
        const aid = (e && e.area_id) || (dev && dev.area_id);
        const area = aid && this._hass.areas && this._hass.areas[aid];
        return area ? area.name : null;
      } catch (err) { return null; }
    }
    _inScope(id, a) {                                     // only coop devices: the configured area, or a coop attr
      const want = this._cfg && this._cfg.area;
      if (!want) return true;                             // no area set on the card → show everything (fallback)
      const an = this._areaOf(id);
      return (an && areaEq(an, want)) || scopeMatch(this._cfg, a || {});
    }
    _opts(filter) {
      const S = this._hass.states, out = [];
      for (const id in S) { try { const a = S[id].attributes || {}; if (filter(id, a) && this._inScope(id, a)) out.push([id, a.friendly_name || id]); } catch (e) {} }
      return out.sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    }
    _switches() { return this._opts((id) => id.startsWith("switch.")); }
    _sensorsFor(metric) {
      const m = COOP_METRICS[metric] || {};
      const match = this._opts((id, a) => id.startsWith("sensor.") && ((m.dc && a.device_class === m.dc) || (m.kw && m.kw.test(id + " " + (a.friendly_name || ""))) || (metric === "light" && a.unit_of_measurement === "lx")));
      return match.length ? match : this._opts((id) => id.startsWith("sensor."));   // fall back to any coop sensor
    }
    _draft(rules) { if (!this._d) this._d = JSON.parse(JSON.stringify(rules || [])); return this._d; }
    _uid() { return "r" + Math.random().toString(36).slice(2, 8); }
    _add(preset) { this._d.push({ id: this._uid(), ...preset, enabled: true, relay: null, sensor: null }); this._adding = false; this._render(); }
    _del(i) { this._d.splice(i, 1); this._render(); }
    _sel(obj, key, options, placeholder, onchange) {
      const cur = obj[key] || "";
      const sel = h("select", { class: "ccsel", onchange: (e) => { obj[key] = e.target.value || null; if (onchange) onchange(); } });
      sel.appendChild(h("option", { value: "" }, placeholder));
      let has = false;
      options.forEach(([v, label]) => { const o = h("option", { value: v }, esc(label)); if (v === cur) { o.selected = true; has = true; } sel.appendChild(o); });
      if (cur && !has) { const o = h("option", { value: cur }, esc(cur)); o.selected = true; sel.appendChild(o); }
      return sel;
    }
    _num(obj, key, step, unit) {
      return h("div", { class: "ccnum" }, [
        h("input", { type: "number", step: step || "1", value: obj[key] == null ? "" : obj[key], oninput: (e) => { obj[key] = e.target.value === "" ? null : Number(e.target.value); } }),
        unit ? h("span", { class: "u" }, unit) : null]);
    }
    _field(label, el) { return h("label", { class: "ccf" }, [h("span", {}, label), el]); }
    async _save() {
      const r = this._role(); const hub = r ? r.attributes.hub : undefined;
      this._busy = true; this._msg = null; this._render();
      try { await this._hass.callWS({ type: "milesight_lorawan/coop/set", hub, config: { rules: this._d } }); this._msg = { ok: true, text: "Saved — runs on the next check (within a minute)." }; }
      catch (e) { this._msg = { ok: false, text: (e && e.message) || "Could not save." }; }
      this._busy = false; this._render();
    }
    _live(id) { const r = this._role(); const rules = (r && r.attributes.rules) || []; return rules.find((x) => x.id === id) || null; }
    _ruleRow(rule, i) {
      const m = COOP_METRICS[rule.metric] || COOP_METRICS.temperature, unit = m.unit;
      const live = this._live(rule.id) || {};
      const metricOpts = Object.keys(COOP_METRICS).map((k) => [k, COOP_METRICS[k].label]);
      const hasWindow = ("start_hour" in rule) || rule.metric === "light";
      const badge = !rule.enabled ? ["off", "Disabled"] : live.active ? ["on", "Active"] : ["idle", "Idle"];
      const head = h("div", { class: "cchd" }, [
        h("div", { class: "ccic" }, [h("ha-icon", { icon: rule.icon || "mdi:cog-outline" })]),
        h("input", { class: "ccname", type: "text", value: rule.name || "", maxlength: "48", oninput: (e) => { rule.name = e.target.value; } }),
        h("span", { class: "ccbadge " + badge[0] }, badge[1]),
        h("label", { class: "ccsw" }, [h("input", { type: "checkbox", checked: !!rule.enabled, onchange: (e) => { rule.enabled = e.target.checked; this._render(); } })]),
        h("button", { class: "ccdel", title: "Remove", onclick: () => this._del(i) }, "✕"),
      ]);
      const status = h("div", { class: "ccstatus" }, [
        h("span", { class: "ccnow" }, live.value == null ? "—" : (live.value + " " + unit)),
        h("span", { class: "ccreason" }, esc(live.reason || "")),
      ]);
      const rows = [
        h("div", { class: "ccpair" }, [
          this._field("Metric", this._sel(rule, "metric", metricOpts, "—", () => this._render())),
          this._field("When", this._sel(rule, "mode", [["above", "rises above"], ["below", "drops below"]], "—")),
        ]),
        this._field("Sensor", this._sel(rule, "sensor", this._sensorsFor(rule.metric), "— pick a " + m.label.toLowerCase() + " sensor —")),
        h("div", { class: "ccpair" }, [this._field("On at", this._num(rule, "on_value", "0.5", unit)), this._field("Off at", this._num(rule, "off_value", "0.5", unit))]),
        this._field("Relay to switch", this._sel(rule, "relay", this._switches(), "— pick a relay / switch —")),
      ];
      if (hasWindow) rows.push(h("div", { class: "ccpair" }, [this._field("Only between", this._num(rule, "start_hour", "0.5", "h")), this._field("and", this._num(rule, "end_hour", "0.5", "h"))]));
      return h("div", { class: "ccrule" }, [head, status, h("div", { class: "ccbody" }, rows)]);
    }
    _render() {
      if (!this._hass) return;
      const r = this._role();
      if (!r) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
      this.style.display = "";
      this._draft((r.attributes || {}).rules || []);
      this._css = `
        .wrap{padding:2px}
        .cchint{font-size:11.5px;color:var(--ms-ink2);margin:2px 0 12px}
        .ccgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:14px}
        .ccrule{border:1px solid var(--ms-line);border-radius:14px;padding:13px 14px}
        .cchd{display:flex;align-items:center;gap:9px}
        .ccic{width:30px;height:30px;flex:0 0 auto;border-radius:8px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ms-accent) 15%,transparent);color:var(--ms-accent)} .ccic ha-icon{--mdc-icon-size:17px}
        .ccname{flex:1 1 auto;min-width:0;background:none;border:none;border-bottom:1px solid transparent;color:var(--ms-ink);font:inherit;font-size:14px;font-weight:650;padding:2px 0} .ccname:focus{outline:none;border-bottom-color:var(--ms-accent)}
        .ccbadge{font-size:10.5px;font-weight:700;padding:3px 8px;border-radius:999px;background:color-mix(in srgb,var(--ms-ink2) 18%,transparent);color:var(--ms-ink2);flex:0 0 auto}
        .ccbadge.on{background:color-mix(in srgb,var(--ms-good) 22%,transparent);color:var(--ms-good)} .ccbadge.idle{background:color-mix(in srgb,var(--ms-ink2) 16%,transparent);color:var(--ms-ink2)}
        .ccsw input{width:16px;height:16px} .ccdel{background:none;border:none;color:var(--ms-ink2);cursor:pointer;font-size:14px;padding:2px 4px} .ccdel:hover{color:var(--ms-bad)}
        .ccstatus{display:flex;align-items:center;gap:9px;margin:9px 0 2px;flex-wrap:wrap} .ccnow{font-size:13px;font-weight:650;color:var(--ms-ink)} .ccreason{font-size:11.5px;color:var(--ms-ink2)}
        .ccbody{margin-top:11px;display:flex;flex-direction:column;gap:8px}
        .ccf{display:flex;flex-direction:column;gap:3px;flex:1 1 0;min-width:0} .ccf span{font-size:10.5px;color:var(--ms-ink2)}
        .ccpair{display:flex;gap:10px}
        .ccsel,.ccnum input{background:color-mix(in srgb,var(--ms-ink) 5%,transparent);border:1px solid var(--ms-line);border-radius:8px;padding:7px 9px;color:var(--ms-ink);font:inherit;font-size:12.5px;width:100%;box-sizing:border-box}
        .ccsel:focus,.ccnum input:focus{outline:none;border-color:var(--ms-accent)}
        .ccnum{display:flex;align-items:center;gap:5px} .ccnum .u{font-size:11px;color:var(--ms-ink2)}
        .ccadd{border:1px dashed var(--ms-line);border-radius:14px;padding:16px;text-align:center;color:var(--ms-ink2);cursor:pointer;font-size:13px;display:flex;align-items:center;justify-content:center;gap:7px} .ccadd:hover{border-color:var(--ms-accent);color:var(--ms-ink)}
        .ccpresets{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:8px;margin-top:4px}
        .ccpreset{border:1px solid var(--ms-line);border-radius:10px;padding:9px 11px;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--ms-ink)} .ccpreset:hover{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 8%,transparent)} .ccpreset ha-icon{--mdc-icon-size:17px;color:var(--ms-accent)}
        .ccfoot{display:flex;align-items:center;gap:12px;margin-top:14px}
        .ccsave{background:var(--ms-accent);border:1px solid var(--ms-accent);color:#fff;border-radius:9px;padding:8px 18px;font:inherit;font-size:13px;font-weight:600;cursor:pointer} .ccsave[disabled]{opacity:.6;cursor:default}
        .ccmsg{font-size:12px} .ccmsg.ok{color:var(--ms-good)} .ccmsg.bad{color:var(--ms-bad)}
      `;
      const body = this._adding
        ? [h("div", { class: "ccpresets" }, COOP_PRESETS.map((p) => h("div", { class: "ccpreset", onclick: () => this._add(p) }, [h("ha-icon", { icon: p.icon }), esc(p.name)])))]
        : [h("div", { class: "ccgrid" }, this._d.map((rule, i) => this._ruleRow(rule, i))),
           h("div", { class: "ccadd", onclick: () => { this._adding = true; this._render(); } }, [h("ha-icon", { icon: "mdi:plus" }), "Add a rule"])];
      this._card(h("div", { class: "wrap" }, [
        h("p", { class: "title", style: { marginBottom: "4px" } }, "Coop controls"),
        h("div", { class: "cchint" }, "The gateway switches each relay from its sensor — a relay turns on while any of its rules is active. A rule with a missing or stale sensor stays off (safety)."),
        ...body,
        this._adding ? null : h("div", { class: "ccfoot" }, [
          h("button", { class: "ccsave", disabled: this._busy || undefined, onclick: () => this._save() }, this._busy ? "Saving…" : "Save"),
          this._msg ? h("span", { class: "ccmsg " + (this._msg.ok ? "ok" : "bad") }, esc(this._msg.text)) : null,
        ].filter(Boolean)),
      ].filter(Boolean)));
    }
    set hass(hass) { this._hass = hass; const sig = this._sig(); if (sig !== null && sig === this._lastSig && this._d) return; this._lastSig = sig; this._render(); }
  }

  // ================================================================ door / contact panel
  // Self-discovers the door / leak binary entities the integration tags (ms_contact). One row per contact: the
  // live state, how long it has been open / wet, today's count and the longest open today — scoped by area or
  // purpose like the other cards. Matches the building / water pages' look. Hides itself when there are none.
  class DoorPanelCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _find() {
      const S = this._hass.states, out = [];
      for (const id in S) { if (!id.startsWith("binary_sensor.")) continue; const a = S[id].attributes || {}; if (a.ms_contact && scopeMatch(this._cfg || {}, a)) { const st = S[id]; if (!st.entity_id) st.entity_id = id; out.push(st); } }
      return out.sort((x, y) => String(x.attributes.device || "").localeCompare(String(y.attributes.device || "")));
    }
    _watch() { return this._hass ? this._find().map((s) => s.entity_id) : null; }
    _row(st) {
      const a = st.attributes, leak = a.ms_contact === "leak", on = a.active === true;
      const label = leak ? (on ? "Wet" : "Dry") : (on ? "Open" : "Closed");
      const tone = on ? (leak ? "bad" : "warn") : "ok";
      const since = num(a.since) ? fmtTime(new Date(num(a.since) * 1000).toISOString()) : null;
      const stats = [];
      if (on && num(a.current_s) != null) stats.push(["open for", fmtDur(a.current_s)]);
      if (num(a.count_today) != null) stats.push([leak ? "today" : "opens today", String(Math.round(a.count_today))]);
      if (num(a.today_s)) stats.push([leak ? "wet today" : "open today", fmtDur(a.today_s)]);
      if (num(a.longest_today_s)) stats.push(["longest", fmtDur(a.longest_today_s)]);
      return h("div", { class: "dpr" }, [
        h("div", { class: "dpmain" }, [
          h("div", { class: "dpdot " + tone }),
          h("div", { class: "dptxt" }, [
            h("div", { class: "dpn" }, [h("b", { class: "s-" + tone }, label), on && since ? h("span", { class: "dpsince" }, " · since " + since) : null].filter(Boolean)),
            h("div", { class: "dpd" }, esc(a.device || "Contact") + (a.area ? " · " + a.area : "")),
          ]),
          h("ha-icon", { class: "dpic " + tone, icon: leak ? (on ? "mdi:water-alert" : "mdi:water-off") : (on ? "mdi:door-open" : "mdi:door-closed") }),
        ]),
        stats.length ? h("div", { class: "dpstats" }, stats.map(([l, v]) => h("div", { class: "dpstat" }, [h("b", {}, v), h("span", {}, l)]))) : null,
      ].filter(Boolean));
    }
    _render() {
      if (!this._hass) return;
      const items = this._find();
      if (!items.length) {
        if (this._cfg && this._cfg.empty) { this._card(emptyState(emptyOpts(this._cfg.empty, "mdi:door"))); return; }
        this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return;
      }
      this.style.display = "";
      this._css = `
        .wrap{padding:2px;display:flex;flex-direction:column;gap:11px}
        .dpr{border:1px solid var(--ms-line);border-radius:13px;padding:12px 14px}
        .dpmain{display:flex;align-items:center;gap:11px}
        .dpdot{width:11px;height:11px;border-radius:50%;flex:0 0 auto;background:var(--ms-ink2)}
        .dpdot.ok{background:var(--ms-good)} .dpdot.warn{background:var(--ms-warn,#e67e00)} .dpdot.bad{background:var(--ms-bad)}
        .dptxt{flex:1 1 auto;min-width:0} .dpn{font-size:15px;color:var(--ms-ink)} .dpn .s-ok{color:var(--ms-good)} .dpn .s-warn{color:var(--ms-warn,#e67e00)} .dpn .s-bad{color:var(--ms-bad)}
        .dpsince{font-size:12.5px;color:var(--ms-ink2);font-weight:400}
        .dpd{font-size:11.5px;color:var(--ms-ink2);margin-top:1px}
        .dpic{--mdc-icon-size:22px;flex:0 0 auto} .dpic.ok{color:var(--ms-good)} .dpic.warn{color:var(--ms-warn,#e67e00)} .dpic.bad{color:var(--ms-bad)}
        .dpstats{display:flex;gap:18px;margin-top:10px;padding-top:9px;border-top:1px solid var(--ms-line);flex-wrap:wrap}
        .dpstat b{font-size:14px;font-weight:650;color:var(--ms-ink);font-variant-numeric:tabular-nums} .dpstat span{display:block;font-size:10px;letter-spacing:.04em;text-transform:uppercase;color:var(--ms-ink2);margin-top:1px}
      `;
      this._card(h("div", { class: "wrap" }, items.map((st) => this._row(st))));
    }
  }

  // ================================================================ area insights ("At a glance" KPI strip)
  // One tile per headline reading in an area / purpose scope — comfort, temperature (+ today's min/max), humidity,
  // CO₂, ammonia (NH₃), light, water & feed level, flock growth and the pop-hole door — each coloured against its
  // safe range, and each hidden when its sensor isn't there. Read-only: it reuses the role sensors the other cards
  // publish, so it fills itself in like the rest of the page.
  class InsightsCard extends Base {
    static getStubConfig() { return {}; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _watch() { return null; }                              // re-render on any state change (cheap; few tiles)
    _fmt(v) { const n = num(v); if (n == null) return "—"; return Math.abs(n) >= 100 ? String(Math.round(n)) : Math.abs(n) >= 10 ? n.toFixed(1) : (+n.toFixed(2)).toString(); }
    _areas() {                                             // distinct area names (for per-area mode), scoped by purpose
      const S = (this._hass && this._hass.states) || {}, cfg = this._cfg || {}, seen = new Set(), out = [];
      for (const st of byAttr(S, "kind", "comfort")) {
        const a = st.attributes;
        if (!scopeMatch({ purpose: cfg.purpose }, a)) continue;
        const name = a.area; if (name && !seen.has(name)) { seen.add(name); out.push(name); }
      }
      return out.sort((x, y) => String(x).localeCompare(String(y)));
    }
    _tiles(areaOverride) {
      const S = (this._hass && this._hass.states) || {}, cfg = this._cfg || {}, T = [];
      const inScope = (st) => st && (areaOverride ? areaEq(st.attributes.area, areaOverride) : scopeMatch(cfg, st.attributes));
      const first = (list) => (list || []).filter(inScope)[0];
      const scan = (pred) => { for (const id in S) { const st = S[id]; if (pred(id, st) && inScope(st)) return st; } return null; };
      // comfort score + the climate numbers it carries
      const comfort = first(byAttr(S, "kind", "comfort"));
      if (comfort) {
        const c = num(comfort.state), a = comfort.attributes;
        T.push({ ic: "mdi:emoticon-happy-outline", label: "Comfort", value: c == null ? "—" : String(c), unit: "/100",
          sub: c == null ? "" : c >= 75 ? "good day" : c >= 50 ? "fair" : "poor", cls: c == null ? "" : c < 50 ? "bad" : c < 70 ? "warn" : "good", pill: c == null ? "" : c < 50 ? "POOR" : c < 70 ? "FAIR" : "OK" });
        if (a.temperature != null) {
          const tEnt = scan((id, st) => id.startsWith("sensor.") && st.attributes.ms_trend === "temperature");
          const ta = tEnt ? tEnt.attributes : {}; const lo = num(ta.min_today), hi = num(ta.max_today);
          T.push({ ic: "mdi:thermometer", label: "Temperature", value: this._fmt(a.temperature), unit: "°C",
            sub: (lo != null && hi != null) ? `min ${this._fmt(lo)} · max ${this._fmt(hi)} today` : "now", cls: "" });
        }
        if (a.humidity != null) { const hm = num(a.humidity); T.push({ ic: "mdi:water-percent", label: "Humidity", value: this._fmt(hm), unit: "%", sub: "ideal 50–70 %", cls: (hm < 40 || hm > 75) ? "warn" : "good", pill: hm < 40 ? "LOW" : hm > 75 ? "HIGH" : "" }); }
        if (a.co2 != null) { const co = num(a.co2); T.push({ ic: "mdi:molecule-co2", label: "CO₂", value: String(Math.round(co)), unit: "ppm", sub: "limit 3000", cls: co > 3000 ? "bad" : co > 2000 ? "warn" : "good", pill: co > 3000 ? "HIGH" : "OK" }); }
      }
      // ammonia (and H₂S) from a GS301 odour detector
      const gas = first(byRole(S, "gas_monitor"));
      if (gas) { const m = (gas.attributes.metrics || []).find((x) => x.key === "nh3"); if (m && m.value != null) { const nh = num(m.value); T.push({ ic: "mdi:scent", label: "Ammonia", value: this._fmt(nh), unit: "ppm", sub: "limit 20 · NH₃", cls: nh > 25 ? "bad" : nh > 15 ? "warn" : "good", pill: nh > 25 ? "HIGH" : "OK" }); } }
      // light level
      const lightEnt = scan((id, st) => id.startsWith("sensor.") && st.attributes.ms_trend === "light");
      if (lightEnt) { const lx = num(lightEnt.state); if (lx != null) T.push({ ic: "mdi:brightness-6", label: "Light", value: String(Math.round(lx)), unit: "lx", sub: lx < 5 ? "dark" : "lit", cls: "" }); }
      // water (drinker) and feed from tank roles in scope
      const tanks = (byRole(S, "tank")).filter(inScope);
      const water = tanks.find((t) => !t.attributes.is_silo);
      const feed = tanks.find((t) => t.attributes.is_silo || t.attributes.contents === "feed");
      const tankTile = (t, ic, label) => { const f = num(t.attributes.fill), d = num(t.attributes.days_left); return { ic, label, value: f == null ? "—" : String(Math.round(f)), unit: "%", sub: d == null ? "" : `~${Math.round(d)} days left`, cls: t.attributes.low ? "warn" : "good", pill: t.attributes.low ? "LOW" : "" }; };
      if (water) T.push(tankTile(water, "mdi:cup-water", "Water"));
      if (feed && feed !== water) T.push(tankTile(feed, "mdi:grain", "Feed"));
      // flock / crop growth
      const g = first(byRole(S, "growth"));
      if (g) { const a = g.attributes, r = num(a.rate_cm_day); T.push({ ic: a.kind === "flock" ? "mdi:bird" : "mdi:sprout-outline", label: a.kind === "flock" ? "Flock height" : "Canopy", value: a.height_cm == null ? "—" : String(a.height_cm), unit: "cm", sub: r == null ? `${a.days || 0} d` : `${r >= 0 ? "▲ +" : "▼ "}${r} cm/day · ${a.days || 0} d`, cls: "" }); }
      // pop-hole / door
      const door = scan((id, st) => id.startsWith("binary_sensor.") && st.attributes.ms_contact);
      if (door) {
        const a = door.attributes, open = a.active === true;
        const hhmm = (ts) => { try { return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
        T.push({ ic: "mdi:door", label: a.contact_noun || "Door", value: a.status_text || (open ? "Open" : "Closed"), unit: "",
          sub: a.since ? ("since " + hhmm(a.since)) : "", cls: open ? "warn" : "good", pill: open ? "OPEN" : "" });
      }
      return T;
    }
    _render() {
      if (!this._hass) return;
      this._css = `
        .igrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
        .itile{border:1px solid var(--ms-line);border-radius:12px;padding:12px 13px;position:relative}
        .itile.good{border-color:color-mix(in srgb,var(--ms-good) 45%,var(--ms-line))}
        .itile.warn{border-color:color-mix(in srgb,var(--ms-warn) 55%,var(--ms-line))}
        .itile.bad{border-color:color-mix(in srgb,var(--ms-bad) 60%,var(--ms-line))}
        .itl{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em}
        .itl ha-icon{--mdc-icon-size:14px;flex:0 0 auto;color:var(--ms-ink2)}
        .ipill{margin-left:auto;font-size:9px;font-weight:800;letter-spacing:.03em;border-radius:5px;padding:1px 6px}
        .ipill.good{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .ipill.warn{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .ipill.bad{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
        .iv{font-size:23px;font-weight:760;margin-top:7px;line-height:1;font-variant-numeric:tabular-nums}
        .iv small{font-size:12px;color:var(--ms-ink2);font-weight:600}
        .iv.good{color:var(--ms-good)} .iv.warn{color:var(--ms-warn)} .iv.bad{color:var(--ms-bad)}
        .is{font-size:11px;color:var(--ms-ink2);margin-top:5px}
        .iarea{font-size:12px;font-weight:650;color:var(--ms-ink);margin:14px 0 8px;display:flex;align-items:center;gap:6px}
        .iarea:first-child{margin-top:0}
        .iarea ha-icon{--mdc-icon-size:15px;color:var(--ms-ink2)}
      `;
      const strip = (tiles) => h("div", { class: "igrid" }, tiles.map((t) => h("div", { class: "itile " + (t.cls || "") }, [
        h("div", { class: "itl" }, [h("ha-icon", { icon: t.ic }), t.label, t.pill ? h("span", { class: "ipill " + (t.cls || "") }, t.pill) : null]),
        h("div", { class: "iv " + (t.cls || "") }, t.unit ? [t.value, h("small", {}, " " + t.unit)] : t.value),
        t.sub ? h("div", { class: "is" }, esc(t.sub)) : null,
      ])));
      if (this._cfg.per_area) {                            // one labelled strip per area (the multi-area pages)
        const groups = this._areas().map((name) => [name, this._tiles(name)]).filter(([, t]) => t.length);
        if (!groups.length) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
        this.style.display = "";
        this._card(h("div", { class: "wrap" }, [
          this._cfg.title && this._cfg.title !== false ? h("p", { class: "title", style: { marginBottom: "6px" } }, esc(this._cfg.title)) : null,
          ...groups.map(([name, tiles]) => h("div", {}, [
            h("div", { class: "iarea" }, [h("ha-icon", { icon: "mdi:map-marker-outline" }), esc(name)]), strip(tiles)])),
        ]));
        return;
      }
      const tiles = this._tiles();
      if (!tiles.length) {
        if (this._cfg.area || this._cfg.purpose) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
        this._card(emptyState(emptyOpts(this._cfg.empty || { icon: "mdi:view-dashboard-outline", title: "No insights yet",
          hint: "Assign coop / area devices (climate, water, growth …) and their headline numbers show here." }, "mdi:view-dashboard-outline")));
        return;
      }
      this.style.display = "";
      this._card(h("div", { class: "wrap" }, [
        this._cfg.title && this._cfg.title !== false ? h("p", { class: "title", style: { marginBottom: "6px" } }, esc(this._cfg.title)) : null,
        strip(tiles),
      ]));
    }
  }

  // ================================================================ short-stay / Airbnb property monitor
  // Pure, unit-testable brains for the Property card. They take plain signal objects (no DOM / hass) so the
  // same logic can be checked in Node (see tests/cards/property.test.cjs).
  // Stay-state machine: Vacant → Checked in → Occupied → Checked out → Turnover, inferred from live sensors only
  // (occupancy count/presence, how long occupied/empty, and the front-door contact). No booking system needed.
  function msStayState(s) {
    s = s || {};
    const STATES = ["vacant", "checkin", "occupied", "checkout", "turnover"];
    const occ = !!s.occupied, people = num(s.people);
    const occS = num(s.occupiedS), emptyS = num(s.emptyS);
    const doorOpen = !!s.doorOpen, doorSinceMin = num(s.doorSinceMin);
    let key, label, sub;
    if (occ) {
      if (occS != null && occS < 3600) { key = "checkin"; label = "Checked in"; sub = "guest just arrived"; }
      else { key = "occupied"; label = "Occupied"; sub = occS != null ? ("in for " + msDur(occS)) : "guest in"; }
    } else if (doorOpen || (doorSinceMin != null && doorSinceMin < 20 && !occ)) {
      key = "turnover"; label = "Turnover"; sub = "door active, nobody counted — cleaning / changeover";
    } else if (emptyS != null && emptyS < 7200) {
      key = "checkout"; label = "Checked out"; sub = "empty for " + msDur(emptyS);
    } else {
      key = "vacant"; label = "Vacant"; sub = emptyS != null ? ("empty for " + msDur(emptyS)) : "no guest";
    }
    const tone = (key === "occupied" || key === "checkin") ? "good" : key === "turnover" ? "warn" : "";
    const peopleTxt = people != null ? (people + (people === 1 ? " guest in" : " guests in")) : label;
    return { key, label, sub, tone, index: STATES.indexOf(key), states: STATES, peopleTxt };
  }
  function msDur(sec) {
    const s = Math.max(0, Math.round(num(sec) || 0));
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + "m";
    if (s < 86400) { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return m ? h + "h " + m + "m" : h + "h"; }
    return Math.round(s / 86400) + "d";
  }
  // Party & smoking risk: blend sound level, CO₂ rise, occupancy-vs-booking and the vape sensor into one
  // host-friendly 0–100 score. Any single strong signal (vaping, well over the booking, loud after hours) pushes
  // the score into the danger band on its own — a party rarely trips every sensor at once.
  function msPartyRisk(s) {
    s = s || {};
    const bars = [];
    const push = (label, valueTxt, pct) => { pct = clamp(Math.round(pct), 0, 100); bars.push({ label, value: valueTxt, pct, tone: pct >= 67 ? "bad" : pct >= 40 ? "warn" : "good" }); return pct; };
    // noise: quiet ≈ 40 dB, threshold (learned or 70) = full; after 22:00 the same level matters more
    const db = num(s.noiseDb), thr = num(s.noiseThreshold) || 70;
    let noise = 0;
    if (db != null) { noise = (db - 40) / ((thr - 40) || 30) * 100; if (s.afterHours) noise *= 1.3; }
    const noisePct = push("Noise", db != null ? Math.round(db) + " dB" : "—", db != null ? noise : 0);
    // CO₂ rise (ppm/h) — a filling room; absolute CO₂ used as a fallback when no slope is known
    const rise = num(s.co2Rise), co2 = num(s.co2);
    let co2pct = 0, co2txt = "—";
    if (rise != null) { co2pct = rise / 300 * 100; co2txt = (rise >= 0 ? "+" : "") + Math.round(rise) + " ppm/h"; }
    else if (co2 != null) { co2pct = (co2 - 600) / 1400 * 100; co2txt = Math.round(co2) + " ppm"; }
    co2pct = push("CO₂ rise", co2txt, co2pct);
    // occupancy vs booking
    const people = num(s.people), cap = num(s.capacity);
    let occPct = 0, occTxt = people != null ? String(people) : "—";
    if (people != null && cap) { occPct = people / cap * 60; if (people > cap) occPct = 60 + (people - cap) / cap * 80; occTxt = people + " / " + cap; }
    else if (people != null) occPct = people * 12;
    occPct = push("Occupancy", occTxt, occPct);
    // vaping / smoking — only shown when a vape sensor (GS601) is actually fitted to this property
    const hasVape = s.hasVape != null ? !!s.hasVape : (s.vape != null || s.vapingIndex != null);
    const vapeOn = s.vape === true, vi = num(s.vapingIndex);
    let vapePct = 0;
    if (hasVape) vapePct = push("Vaping index", vapeOn ? "Detected" : (vi != null ? String(Math.round(vi)) : "Clear"), vapeOn ? 100 : (vi != null ? vi : 0));
    // weighted blend over the signals that exist (vape weight is dropped and the rest renormalised when no vape sensor)
    const wN = 0.33, wC = 0.22, wO = 0.20, wV = hasVape ? 0.25 : 0, wSum = wN + wC + wO + wV;
    let score = Math.round((wN * noisePct + wC * co2pct + wO * occPct + wV * vapePct) / wSum);
    if (hasVape && vapeOn) score = Math.max(score, 85);
    if (people != null && cap && people > cap) score = Math.max(score, 62);
    if (s.afterHours && noisePct >= 60) score = Math.max(score, 68);
    score = clamp(score, 0, 100);
    const label = score >= 67 ? "High" : score >= 34 ? "Elevated" : "Low";
    const tone = score >= 67 ? "bad" : score >= 34 ? "warn" : "good";
    return { score, label, tone, bars };
  }

  // DS3604 template geometry (400×300). Matched to the device's real exported template so the dashboard preview
  // is WYSIWYG. fg/bg: 0=white 1=black 2=red. align: 0=left 1=center 2=right. style set on the device template.
  const DS3604_T1 = [
    { key: "property", x: 16, y: 4, w: 368, h: 40, size: 26, fg: 2, align: 1 },
    { key: "welcome", x: 16, y: 44, w: 376, h: 48, size: 30, fg: 1, align: 0 },
    { key: "rules", x: 16, y: 102, w: 240, h: 116, size: 19, fg: 1, align: 0, multi: true },
    { key: "wifi", x: 24, y: 218, w: 184, h: 32, size: 21, fg: 1, align: 0 },
    { key: "pass", x: 24, y: 245, w: 272, h: 32, size: 21, fg: 1, align: 0 },
    { key: "checkout", x: 280, y: 85, w: 104, h: 24, size: 17, fg: 0, bg: 2, align: 1 },
    { key: "time", x: 280, y: 111, w: 104, h: 30, size: 22, fg: 0, bg: 2, align: 1, bold: true },
    { key: "help", x: 224, y: 272, w: 160, h: 24, size: 14, fg: 1, align: 2 },
    { key: "quiet", x: 16, y: 280, w: 236, h: 18, size: 13, fg: 1, align: 0 },
    { key: "__qr", x: 280, y: 160, w: 100, h: 100 },
  ];
  const DS3604_T2 = [
    { key: "title", x: 0, y: 0, w: 400, h: 44, size: 26, fg: 0, bg: 2, align: 1, bold: true },
    { key: "headline", x: 12, y: 50, w: 376, h: 44, size: 27, fg: 2, align: 1, bold: true },
    { key: "reading", x: 12, y: 100, w: 376, h: 30, size: 23, fg: 1, align: 1 },
    { key: "held", x: 12, y: 132, w: 376, h: 24, size: 17, fg: 2, align: 1, bold: true },
    { key: "message", x: 18, y: 160, w: 364, h: 54, size: 18, fg: 1, align: 1, multi: true },
    { key: "quiet", x: 12, y: 222, w: 376, h: 24, size: 17, fg: 1, align: 1, bold: true },
    { key: "help", x: 16, y: 270, w: 368, h: 24, size: 15, fg: 1, align: 1 },
  ];
  const DS3604_COL = { 0: "#ffffff", 1: "#171717", 2: "#c62828" };

  // Faithful DS3604 render on a W×H canvas: each element at its real coordinates, colour, size, weight & alignment.
  // Shared by the rental PropertyCard and the generic DisplayCard; geometry is either our built-in layout or the
  // device's own template, uploaded from Milesight ToolBox (keys text_1…text_10 + __qr).
  function ds3604QR(x, y, size, seed) {
    const n = 21, cell = size / n, dark = "#161616";
    let s = `<rect x="${x - 4}" y="${y - 4}" width="${size + 8}" height="${size + 8}" rx="4" fill="#fff" stroke="#d9d7cf"/>`;
    const finder = (fx, fy) => {
      s += `<rect x="${x + fx * cell}" y="${y + fy * cell}" width="${7 * cell}" height="${7 * cell}" fill="${dark}"/>`;
      s += `<rect x="${x + (fx + 1) * cell}" y="${y + (fy + 1) * cell}" width="${5 * cell}" height="${5 * cell}" fill="#fff"/>`;
      s += `<rect x="${x + (fx + 2) * cell}" y="${y + (fy + 2) * cell}" width="${3 * cell}" height="${3 * cell}" fill="${dark}"/>`;
    };
    let hsh = 2166136261; const str = seed + "wifi"; for (let i = 0; i < str.length; i++) { hsh ^= str.charCodeAt(i); hsh = (hsh * 16777619) >>> 0; }
    const rnd = () => { hsh = (hsh * 1103515245 + 12345) >>> 0; return (hsh >>> 17) & 1; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const inF = (i < 8 && j < 8) || (i >= n - 8 && j < 8) || (i < 8 && j >= n - 8);
      if (inF) continue;
      if (rnd()) s += `<rect x="${x + i * cell}" y="${y + j * cell}" width="${cell}" height="${cell}" fill="${dark}"/>`;
    }
    finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
    return s;
  }
  function ds3604SVG(W, H, geo, vals, deco) {
    const e = (s) => esc(String(s == null ? "" : s));
    const col = (c) => DS3604_COL[c] != null ? DS3604_COL[c] : "#171717";
    const FF = "font-family='Arial,Helvetica,sans-serif'";
    const uid = "d" + Math.random().toString(36).slice(2, 8);     // unique clip ids (several previews share a page)
    const defs = [], p = [`<rect x="0" y="0" width="${W}" height="${H}" fill="#f6f5f1"/>`];
    if (deco) p.push(deco);
    let ci = 0;
    for (const el of geo) {
      if (el.key === "__qr") { p.push(ds3604QR(el.x, el.y, Math.min(el.w, el.h), String(vals.__qrseed || ""))); continue; }
      if (el.bg != null) p.push(`<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" fill="${col(el.bg)}"/>`);
      const txt = vals[el.key];
      if (txt == null || txt === "") continue;
      const anchor = el.align === 1 ? "middle" : el.align === 2 ? "end" : "start";
      const tx = el.align === 1 ? el.x + el.w / 2 : el.align === 2 ? el.x + el.w - 2 : el.x + 2;
      const fill = col(el.fg != null ? el.fg : 1), weight = el.bold ? "700" : "400";
      const cid = `${uid}_${ci++}`;                                // clip text to its element box, like the panel does
      defs.push(`<clipPath id="${cid}"><rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}"/></clipPath>`);
      const t = [];
      if (el.multi) {
        const lines = String(txt).replace(/\r/g, "\n").split("\n").map((s) => s.trim().replace(/^[•\-*]\s*/, "")).filter(Boolean);
        const lh = el.size * 1.2; let y = el.y + el.size * 0.92;
        for (const ln of lines) { if (y > el.y + el.h + 3) break; t.push(`<text x="${tx}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="${el.size}" font-weight="${weight}" fill="${fill}" ${FF}>${e(ln).slice(0, 42)}</text>`); y += lh; }
      } else {
        const y = el.y + el.h / 2 + el.size * 0.35;
        t.push(`<text x="${tx}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="${el.size}" font-weight="${weight}" fill="${fill}" ${FF}>${e(String(txt)).slice(0, 44)}</text>`);
      }
      p.push(`<g clip-path="url(#${cid})">${t.join("")}</g>`);
    }
    const defsBlk = defs.length ? `<defs>${defs.join("")}</defs>` : "";
    return svgNS(`<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;border:1px solid #d9d7cf;border-radius:8px">${defsBlk}${p.join("")}</svg>`);
  }

  class PropertyCard extends Base {
    static getStubConfig() { return { purpose: "guest_door,guest_occupancy,rental_climate,rental_hvac,rental_air,rental_noise,rental_safety" }; }
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    setConfig(cfg) {
      this._cfg = cfg || {}; this._lastSig = null; this._hist = {}; this._loadedFor = null; this._bookings = null; this._rcfg = {}; this._displays = {}; this._tpls = null; this._pushMsg = null; this._editKey = null; this._draft = null; this._render();
    }
    _watch() { return null; }                              // re-render on any state change (cheap)
    set hass(hass) {
      const first = !this._hass; this._hass = hass;
      if (this._editKey) return;                          // don't blow away the open booking editor on a state tick
      const areas = this._areas();
      const key = areas.join("|");
      if (first || this._loadedFor !== key) { this._loadedFor = key; this._loadHistory(areas); }
      if (this._bookings === null) { this._bookings = {}; this._loadBookings(); }
      this._render();
    }
    connectedCallback() {                                  // keep every section's bookings in sync when one saves
      this._onSync = (e) => { if (!e || !e.detail) return; this._bookings = Object.assign({}, e.detail); if (!this._editKey) this._render(); };
      window.addEventListener("ms-rental-booking", this._onSync);
    }
    disconnectedCallback() { if (this._onSync) window.removeEventListener("ms-rental-booking", this._onSync); }
    async _loadBookings() {
      try { const r = await this._hass.callWS({ type: "milesight_lorawan/rental/list" }); this._bookings = (r && r.bookings) || {}; this._rcfg = (r && r.config) || {}; this._displays = (r && r.displays) || {}; }
      catch (e) { this._bookings = {}; this._rcfg = {}; this._displays = {}; }   // unavailable (old gateway): card still works
      if (this._tpls === null) { try { const t = await this._hass.callWS({ type: "milesight_lorawan/ds3604_tpl/get" }); this._tpls = (t && t.templates) || {}; } catch (e) { this._tpls = {}; } }
      this._render();
    }
    _displayAreas(areas) { const d = this._displays || {}; return (areas || []).filter((a) => d[a]); }
    _displayAttr(areas) { const S = (this._hass && this._hass.states) || {}; for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "display" && (areas || []).some((x) => areaEq(a.area, x))) return a; } return null; }
    _tplFor(areas, slot) { const a = this._displayAttr(areas), dev = a && a.deveui, t = (this._tpls && dev) ? this._tpls[dev] : null; return (t && t[String(slot)]) || null; }
    _tplUploadRow(areas, slot) {
      const a = this._displayAttr(areas), dev = a && a.deveui, have = !!this._tplFor(areas, slot);
      const inp = h("input", { type: "file", accept: ".json,application/json", style: { display: "none" }, onchange: (e) => this._uploadTpl(e, dev, slot) });
      return h("div", { class: "pdtpl" }, [
        h("span", { class: "pdtpll" }, have ? "✓ Preview matches your device's template" : "Upload the device's ToolBox template so the preview matches exactly"),
        h("button", { class: "pfb", onclick: () => { if (!dev) { this._pushMsg = "No DS3604 found in this area to attach a template to."; this._render(); return; } inp.click(); } }, [h("ha-icon", { icon: "mdi:upload", style: { "--mdc-icon-size": "14px" } }), " Upload .json"]),
        have ? h("button", { class: "pfb", onclick: () => this._clearTpl(dev, slot) }, "Reset") : null, inp,
      ].filter(Boolean));
    }
    async _uploadTpl(e, dev, slot) {
      const f = e && e.target && e.target.files && e.target.files[0]; if (!f || !dev) return;
      let text; try { text = await f.text(); } catch (_) { return; }
      try {
        const r = await this._hass.callWS({ type: "milesight_lorawan/ds3604_tpl/set", deveui: dev, slot, template: text });
        this._tpls = this._tpls || {}; this._tpls[dev] = this._tpls[dev] || {}; this._tpls[dev][String(slot)] = r && r.geom;
        this._pushMsg = "✓ Template " + slot + " preview aligned to your device.";
      } catch (err) { this._pushMsg = "Couldn't read that template — " + ((err && err.message) || "invalid file"); }
      this._render(); setTimeout(() => { this._pushMsg = null; this._render(); }, 6000);
    }
    async _clearTpl(dev, slot) {
      try { await this._hass.callWS({ type: "milesight_lorawan/ds3604_tpl/clear", deveui: dev, slot }); } catch (_) { /* */ }
      if (this._tpls && this._tpls[dev]) delete this._tpls[dev][String(slot)];
      this._render();
    }
    async _pushDisplay(areas, config) {
      this._editKey = null; this._draft = null; this._pushMsg = "Sending to display…"; this._render();
      let ok = 0, err = "";
      for (const a of areas) {
        try { const r = await this._hass.callWS({ type: "milesight_lorawan/rental/push_display", area: a, config }); if (r && r.pushed) ok += r.pushed; if (r && r.config) { this._rcfg = this._rcfg || {}; this._rcfg[a] = r.config; } }
        catch (e) { err = (e && e.message) || "failed"; }
      }
      this._pushMsg = ok ? ("✓ Pushed to " + ok + " display" + (ok > 1 ? "s" : "")) : ("Could not push" + (err ? " — " + err : ""));
      this._render();
      setTimeout(() => { this._pushMsg = null; this._render(); }, 6000);
    }
    async _ackDisplay(areas) {
      for (const a of areas) { try { await this._hass.callWS({ type: "milesight_lorawan/rental/ack_display", area: a }); } catch (e) { /* */ } }
      // reflect immediately; the role refresh confirms it
      const S = (this._hass && this._hass.states) || {};
      for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "display" && areas.some((x) => areaEq(a.area, x))) a.guest_call_pending = false; }
      this._render();
    }
    async _saveConfig(areas, config) {
      this._editKey = null; this._draft = null;
      for (const a of areas) { try { const r = await this._hass.callWS({ type: "milesight_lorawan/rental/config_set", area: a, config }); if (r && r.config) { this._rcfg = this._rcfg || {}; this._rcfg[a] = r.config; } } catch (e) { /* */ } }
      this._render();
    }
    async _saveBooking(key, booking) {
      this._bookings = this._bookings || {};
      if (booking) this._bookings[key] = booking; else delete this._bookings[key];
      this._editKey = null; this._draft = null;
      this._render();
      try { window.dispatchEvent(new CustomEvent("ms-rental-booking", { detail: Object.assign({}, this._bookings) })); } catch (e) { /* */ }
      try { await this._hass.callWS({ type: "milesight_lorawan/rental/set", area: key, booking: booking || {} }); } catch (e) { /* surfaced by HA */ }
    }
    // distinct property areas in scope (detail = the one `area`; overview = every rental area discovered by purpose)
    _areas() {
      const cfg = this._cfg || {};
      if (cfg.area) return String(cfg.area).split(",").map((x) => x.trim()).filter(Boolean);
      const S = (this._hass && this._hass.states) || {}, seen = new Set(), out = [];
      const add = (name) => { if (name && !seen.has(name)) { seen.add(name); out.push(name); } };
      for (const id in S) {
        const a = S[id].attributes; if (!a) continue;
        if (a.area && purposeEq(a.purpose, cfg.purpose || PropertyCard.getStubConfig().purpose)) add(a.area);
      }
      return out.sort((x, y) => String(x).localeCompare(String(y)));
    }
    // all the live signals for one property area
    _signals(area) {
      const S = (this._hass && this._hass.states) || {};
      const inA = (st) => st && areaEq(st.attributes.area, area);
      const firstRole = (role) => byRole(S, role).filter(inA)[0] || null;
      const firstBin = (role) => byRoleBin(S, role).filter(inA)[0] || null;
      // occupancy: people counter inside-now, else sum presence spaces
      const pc = firstRole("people_counter");
      const spaces = byRole(S, "space").filter(inA);
      const workplace = firstRole("workplace");
      let people = null, occupied = false, occupiedS = null, emptyS = null, capacity = null;
      if (pc) { people = num(pc.attributes.inside); capacity = num(pc.attributes.capacity); occupied = (people || 0) > 0; }
      if (people == null && workplace) { people = num(workplace.attributes.people); occupied = occupied || !!workplace.attributes.occupied; occupiedS = num(workplace.attributes.occupied_s); emptyS = num(workplace.attributes.empty_s); }
      if (spaces.length) {
        const anyOcc = spaces.some((x) => x.attributes.occupied === true);
        occupied = occupied || anyOcc;
        const occs = spaces.map((x) => num(x.attributes.occupied_s)).filter((v) => v != null);
        const emps = spaces.map((x) => num(x.attributes.empty_s)).filter((v) => v != null);
        if (occs.length) occupiedS = occupiedS == null ? Math.max(...occs) : Math.max(occupiedS, ...occs);
        if (!anyOcc && emps.length) emptyS = emptyS == null ? Math.min(...emps) : Math.min(emptyS, ...emps);
        if (people == null) { const cnt = spaces.map((x) => num(x.attributes.people)).filter((v) => v != null); if (cnt.length) people = cnt.reduce((s, v) => s + v, 0); }
      }
      if (capacity == null) capacity = num((this._cfg || {}).capacity);
      // front door contact
      let door = null; for (const id in S) { const st = S[id]; if (id.startsWith("binary_sensor.") && st.attributes.ms_contact === "door" && inA(st)) { door = st; break; } }
      const doorA = door ? door.attributes : null;
      const doorOpen = doorA ? doorA.active === true : false;
      const doorSinceMin = (doorA && doorA.since) ? Math.max(0, (Date.now() - doorA.since * 1000) / 60000) : null;
      // comfort (per-area temperature / humidity / CO₂)
      const comfort = byAttr(S, "kind", "comfort").filter(inA)[0] || null;
      const ca = comfort ? comfort.attributes : {};
      const air = firstRole("air_monitor");
      const co2 = num(ca.co2 != null ? ca.co2 : (air ? (air.attributes.metrics || []).reduce((acc, m) => m.key === "co2" ? m.value : acc, null) : null));
      // noise
      const sound = firstRole("sound_monitor");
      // vape (GS601 via gas_monitor role)
      const gm = byRole(S, "gas_monitor").filter(inA);
      let vape = false, vapingIndex = null, hasVape = false;
      for (const g of gm) { const stx = (g.attributes.states || []).find((x) => x.key === "vape"); if (stx) { hasVape = true; vape = vape || (stx.tone === "critical"); } const vm = (g.attributes.metrics || []).find((x) => x.key === "vaping_index"); if (vm && vm.value != null) { hasVape = true; vapingIndex = num(vm.value); } }
      // gas leak (GS101) + leak contact
      const gasDet = firstRole("gas_detector");
      let leak = null; for (const id in S) { const st = S[id]; if (id.startsWith("binary_sensor.") && st.attributes.ms_contact === "leak" && inA(st)) { leak = st; break; } }
      // thermostat (climate entity)
      let thermo = null; for (const id in S) { const st = S[id]; if (id.startsWith("climate.") && st.attributes.milesight_role === "thermostat" && areaEq(st.attributes.area, area)) { thermo = st; break; } }
      const co2Rise = this._co2Rise(area);
      // DS3604 e-ink display in this area (battery + guest-call button)
      const disp = byRole(S, "display").filter(inA)[0] || null;
      const hour = new Date().getHours(); const afterHours = hour >= 22 || hour < 7;
      return {
        area, people, occupied, occupiedS, emptyS, capacity, hasCounter: !!pc,
        door, doorOpen, doorSinceMin, doorA,
        comfort, ca, co2, temperature: num(ca.temperature), humidity: num(ca.humidity),
        sound, noiseDb: sound ? num(sound.attributes.level) : null, noiseThreshold: sound ? num(sound.attributes.threshold) : null,
        gm, vape, vapingIndex, hasVape, gasDet, leak, thermo, co2Rise, afterHours,
        display: disp ? disp.attributes : null,
        booking: null, bookedGuests: null,
        over: !!(pc && pc.attributes.over) || (people != null && capacity && people > capacity),
      };
    }
    _hasSig(s) { return s && (s.people != null || s.hasCounter || s.doorA || s.co2 != null || s.comfort || s.sound || (s.gm && s.gm.length) || s.thermo || s.gasDet || s.leak); }
    _bookingKey() { const cfg = this._cfg || {}; return cfg.area || cfg.booking_key || "__site__"; }
    // the booking for a key, with a fallback to any single-area booking already stored (migration for bookings
    // entered before the page combined properties)
    _booking(key, areas) {
      const B = this._bookings || {};
      if (B[key]) return B[key];
      for (const a of (areas || [])) if (B[a]) return B[a];
      return null;
    }
    _applyBooking(sig, key, areas) {
      const b = this._booking(key, areas);
      sig.booking = b; const g = b ? num(b.guests) : null; sig.bookedGuests = g;
      if (g != null) { sig.capacity = g; sig.over = sig.over || (sig.people != null && sig.people > g); }
      return sig;
    }
    // one combined property from every rental device across all its areas (the Short-stay page is one rental)
    _combinedSignals(areas) {
      const S = (this._hass && this._hass.states) || {};
      const parts = areas.map((a) => this._signals(a)).filter((s) => this._hasSig(s));
      if (!parts.length) return null;
      const inScope = (st) => st && areas.some((a) => areaEq(st.attributes.area, a));
      const maxOf = (f) => { let m = null, src = null; for (const s of parts) { const v = f(s); if (v != null && (m == null || v > m)) { m = v; src = s; } } return { v: m, src }; };
      const sumOf = (f) => { let any = false, t = 0; for (const s of parts) { const v = f(s); if (v != null) { any = true; t += v; } } return any ? t : null; };
      // occupancy — ONLY people-counting devices, combined into one total
      const counters = byRole(S, "people_counter").filter(inScope);
      const hasCounter = counters.length > 0;
      let people = null, capacity = null;
      if (hasCounter) {
        people = counters.reduce((t, c) => t + (num(c.attributes.inside) || 0), 0);
        const caps = counters.map((c) => num(c.attributes.capacity)).filter((v) => v != null);
        if (caps.length) capacity = caps.reduce((t, v) => t + v, 0);
      } else { people = sumOf((s) => s.people); }
      const occupied = (people != null && people > 0) || parts.some((s) => s.occupied);
      const occupiedS = maxOf((s) => s.occupiedS).v;
      let emptyS = null; for (const s of parts) { if (!s.occupied && s.emptyS != null) emptyS = emptyS == null ? s.emptyS : Math.min(emptyS, s.emptyS); }
      // worst air, loudest noise, representative climate (prefer an area with a thermostat)
      const co2 = maxOf((s) => s.co2).v, co2Rise = maxOf((s) => s.co2Rise).v;
      const clim = parts.find((s) => s.thermo) || parts.find((s) => s.temperature != null) || parts[0];
      const n = maxOf((s) => s.noiseDb);
      // door roll-up (any open; opens today summed)
      const doors = parts.filter((s) => s.doorA);
      const doorOpen = doors.some((s) => s.doorOpen);
      const openSrc = doors.find((s) => s.doorOpen) || doors[0];
      const doorA = doors.length ? { active: doorOpen, since: openSrc && openSrc.doorA.since, status_text: openSrc && openSrc.doorA.status_text, count_today: sumOf((s) => s.doorA ? num(s.doorA.count_today) : null) } : null;
      const doorSinceMin = (doorA && doorA.since) ? Math.max(0, (Date.now() - doorA.since * 1000) / 60000) : null;
      // vape / safety
      const hasVape = parts.some((s) => s.hasVape), vape = parts.some((s) => s.vape === true);
      const gm = [].concat(...parts.map((s) => s.gm || []));
      const gasDetList = parts.map((s) => s.gasDet).filter(Boolean);
      const gasDet = gasDetList.length ? { attributes: { alarm: gasDetList.some((g) => g.attributes.alarm === true) } } : null;
      const leakList = parts.map((s) => s.leak).filter(Boolean);
      const leak = leakList.length ? { attributes: { active: leakList.some((l) => l.attributes.active === true) } } : null;
      const thermo = parts.find((s) => s.thermo) ? parts.find((s) => s.thermo).thermo : null;
      // display: prefer one with an unanswered guest call, else any (for battery)
      const display = parts.map((s) => s.display).filter(Boolean).sort((a, b) => (b.guest_call_pending ? 1 : 0) - (a.guest_call_pending ? 1 : 0))[0] || null;
      const sig = {
        area: null, people, occupied, occupiedS, emptyS, capacity, hasCounter,
        doorA, doorOpen, doorSinceMin,
        comfort: parts.some((s) => s.comfort), co2, temperature: clim ? clim.temperature : null, humidity: clim ? clim.humidity : null,
        sound: n.src ? n.src.sound : null, noiseDb: n.v, noiseThreshold: n.src ? n.src.noiseThreshold : null,
        gm, vape, vapingIndex: maxOf((s) => s.vapingIndex).v, hasVape, gasDet, leak, thermo, co2Rise,
        display,
        afterHours: parts[0].afterHours, over: parts.some((s) => s.over),
        booking: null, bookedGuests: null, _areas: areas,
      };
      return this._applyBooking(sig, this._bookingKey(), areas);
    }
    // CO₂ rise (ppm/h) over the last ~2 h from the comfort/air history we fetched
    _co2Rise(area) {
      const d = this._hist[area] && this._hist[area].co2;
      if (!d || d.length < 2) return null;
      const now = Date.now(), cut = now - 2 * 3600 * 1000;
      const pts = d.filter((p) => p[0] >= cut);
      if (pts.length < 2) return null;
      const dt = (pts[pts.length - 1][0] - pts[0][0]) / 3600000;
      if (dt <= 0) return null;
      return (pts[pts.length - 1][1] - pts[0][1]) / dt;
    }
    async _loadHistory(areas) {
      if (!this._hass || !areas.length) return;
      const S = this._hass.states;
      const start = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      for (const area of areas) {
        const inA = (st) => st && areaEq(st.attributes.area, area);
        const want = {};
        const comfort = byAttr(S, "kind", "comfort").filter(inA)[0];
        if (comfort) want.co2 = this._findId(comfort, (a) => a.ms_trend === "air");  // the area's CO₂ trend entity
        // door + occupancy entity ids for the timeline
        for (const id in S) { const st = S[id]; if (id.startsWith("binary_sensor.") && st.attributes.ms_contact === "door" && inA(st)) { want.door = id; break; } }
        const pc = byRole(S, "people_counter").filter(inA)[0];
        if (pc && pc.attributes.trend_entity_id) want.people = pc.attributes.trend_entity_id;
        const ids = Object.values(want).filter(Boolean);
        if (!ids.length) continue;
        try {
          const r = await this._hass.callWS({ type: "history/history_during_period", start_time: start, entity_ids: ids, minimal_response: true, no_attributes: true });
          const parse = (id) => { const ser = (r && r[id]) || []; return ser.map((p) => [p.lu ? p.lu * 1000 : Date.parse(p.last_changed || p.lc), p.s != null ? p.s : p.state]).filter((p) => Number.isFinite(p[0])); };
          this._hist[area] = {
            co2: want.co2 ? parse(want.co2).map((p) => [p[0], num(p[1])]).filter((p) => p[1] != null) : null,
            door: want.door ? parse(want.door) : null,
            people: want.people ? parse(want.people).map((p) => [p[0], num(p[1])]).filter((p) => p[1] != null) : null,
          };
        } catch (e) { /* history off */ }
      }
      this._render();
    }
    _findId(st, pred) {                                    // an area sibling entity id matching pred (for co2 trend)
      const S = this._hass.states;
      for (const id in S) { if (id.startsWith("sensor.") && areaEq(S[id].attributes.area, st.attributes.area) && pred(S[id].attributes)) return id; }
      return null;
    }
    // build a short guest-activity timeline from today's door + occupancy + CO₂ history (merged across the
    // property's areas), plus a live "now" row
    _timeline(ctx, sig) {
      const evs = [];
      const hhmm = (ts) => { try { const d = new Date(ts); return (Date.now() - ts > 86400000 ? d.toLocaleDateString([], { day: "numeric", month: "short" }) + " " : "") + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
      for (const area of (ctx.areas || [])) {
        const H = this._hist[area] || {};
        // door opens
        if (H.door) { let prev = null; for (const [t, s] of H.door) { const on = s === "on" || s === "open" || s === "Open"; if (prev === false && on) evs.push({ t, cls: "", title: "Front door opened", sub: "entry / exit" }); prev = on; } }
        // occupancy arrivals (people goes 0 → >0)
        if (H.people) { let prev = null; for (const [t, v] of H.people) { if ((prev === 0 || prev == null) && v > 0) evs.push({ t, cls: "key", title: "Occupied · " + v + (v === 1 ? " person" : " people"), sub: "arrival" }); if (prev > 0 && v === 0) evs.push({ t, cls: "", title: "Property emptied", sub: "all guests out" }); prev = v; } }
        // CO₂ peaks over 900
        if (H.co2) { let flagged = false; for (const [t, v] of H.co2) { if (v > 900 && !flagged) { evs.push({ t, cls: "warnd", title: "CO₂ climbed to " + Math.round(v) + " ppm", sub: "cooking / full room" }); flagged = true; } if (v < 750) flagged = false; } }
      }
      evs.sort((a, b) => b.t - a.t);
      const top = evs.slice(0, 6).map((e) => ({ ...e, time: hhmm(e.t) }));
      // live "now" row at the head
      const st = msStayState({ occupied: sig.occupied, people: sig.people, occupiedS: sig.occupiedS, emptyS: sig.emptyS, doorOpen: sig.doorOpen, doorSinceMin: sig.doorSinceMin });
      top.unshift({ time: "now", cls: sig.occupied ? "key" : "", title: st.label + (sig.people != null ? " · " + sig.people + (sig.people === 1 ? " person" : " people") : ""), sub: st.sub });
      return top;
    }
    _fmt(v, d) { const n = num(v); if (n == null) return "—"; return Math.abs(n) >= 100 ? String(Math.round(n)) : (d != null ? +n.toFixed(d) : Math.round(n * 10) / 10).toString(); }
    // DS3604 guest-call: a flashing red bar shown until the host hits Reset
    _guestCallBanner(ctx, sig) {
      const d = sig.display;
      if (!d || !d.guest_call_pending || !d.guest_call_at) return null;
      const when = this._bdate(new Date(d.guest_call_at * 1000).toISOString(), true) ||
        new Date(d.guest_call_at * 1000).toLocaleString();
      const areas = (ctx && ctx.areas) || [];
      return h("div", { class: "pgcall" }, [
        h("ha-icon", { icon: "mdi:bell-ring" }),
        h("div", { style: { minWidth: "0", flex: "1 1 auto" } }, [
          h("div", { class: "pgt" }, "Guest pressed the button"),
          h("div", { class: "pgs" }, esc(when)),
        ]),
        h("button", { class: "pgreset", onclick: () => this._ackDisplay(areas) },
          [h("ha-icon", { icon: "mdi:bell-check" }), "Reset"]),
      ]);
    }
    _kpis(sig) {
      const T = [];
      if (sig.people != null || sig.capacity) T.push({ ic: "mdi:account-group", label: "Occupancy", value: sig.people != null ? String(sig.people) : "—", unit: "", sub: sig.capacity ? ("of " + sig.capacity + " booked") : "guests in", cls: sig.over ? "bad" : "good", pill: sig.over ? "OVER" : "" });
      if (sig.doorA) { const open = sig.doorOpen; T.push({ ic: "mdi:door", label: "Front door", value: open ? "Open" : "Closed", unit: "", sub: (num(sig.doorA.count_today) != null ? sig.doorA.count_today + " opens today" : (open ? "now open" : "closed")), cls: open ? "warn" : "good", pill: open ? "OPEN" : "" }); }
      if (sig.co2 != null) { const c = sig.co2; T.push({ ic: "mdi:molecule-co2", label: "Air (CO₂)", value: String(Math.round(c)), unit: "ppm", sub: c > 1200 ? "stuffy" : "fresh", cls: c > 1500 ? "bad" : c > 1200 ? "warn" : "good", pill: c > 1500 ? "HIGH" : "" }); }
      if (sig.temperature != null) T.push({ ic: "mdi:thermometer", label: "Climate", value: this._fmt(sig.temperature), unit: "°C", sub: sig.humidity != null ? ("humidity " + Math.round(sig.humidity) + "%") : "now", cls: "" });
      if (sig.noiseDb != null) { const n = sig.noiseDb, thr = sig.noiseThreshold || 70; T.push({ ic: "mdi:volume-high", label: "Noise", value: String(Math.round(n)), unit: "dB", sub: n >= thr ? "loud" : "quiet", cls: n >= thr ? "bad" : n >= thr - 8 ? "warn" : "good", pill: n >= thr ? "LOUD" : "" }); }
      // safety roll-up
      if (sig.gasDet || sig.leak || sig.gm.length) {
        const gasAlarm = sig.gasDet && sig.gasDet.attributes.alarm === true;
        const leakAlarm = sig.leak && sig.leak.attributes.active === true;
        const bad = gasAlarm || leakAlarm || sig.vape;
        T.push({ ic: "mdi:shield-home", label: "Safety", value: bad ? "Alert" : "OK", unit: "", sub: bad ? (gasAlarm ? "gas leak" : leakAlarm ? "water leak" : "vaping") : "all clear", cls: bad ? "bad" : "good", pill: bad ? "CHECK" : "" });
      }
      // DS3604 display battery
      if (sig.display && num(sig.display.battery) != null) {
        const bat = num(sig.display.battery);
        T.push({ ic: bat <= 20 ? "mdi:battery-alert-variant-outline" : "mdi:battery", label: "Display", value: String(Math.round(bat)), unit: "%", sub: "guest e-ink", cls: bat <= 15 ? "bad" : bat <= 30 ? "warn" : "good", pill: bat <= 15 ? "LOW" : "" });
      }
      return T;
    }
    _ring(score, tone) {
      const C = 2 * Math.PI * 42, off = C * (1 - clamp(score, 0, 100) / 100);
      const col = tone === "bad" ? "var(--ms-bad)" : tone === "warn" ? "var(--ms-warn)" : "var(--ms-good)";
      return svgNS(`<svg viewBox="0 0 100 100" style="width:92px;height:92px"><circle cx="50" cy="50" r="42" fill="none" stroke="var(--ms-line)" stroke-width="9"/><circle cx="50" cy="50" r="42" fill="none" stroke="${col}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 50 50)"/></svg>`);
    }
    _css_() {
      return `
        .phero{display:flex;flex-direction:column;gap:12px}
        .prow{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
        .ppill{font-size:12px;font-weight:800;letter-spacing:.03em;border-radius:999px;padding:5px 12px;border:1px solid var(--ms-line);color:var(--ms-ink2)}
        .ppill.good{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good);border-color:transparent}
        .ppill.warn{background:color-mix(in srgb,var(--ms-warn) 16%,transparent);color:var(--ms-warn);border-color:transparent}
        .pbig{font-size:23px;font-weight:760;line-height:1}
        .psub{font-size:12px;color:var(--ms-ink2);margin-top:3px}
        .pspacer{flex:1 1 auto}
        .pchk{text-align:right;flex:0 0 auto}.pchk b{font-size:16px;font-weight:720;color:var(--ms-ink)}.pchk b.late{color:var(--ms-bad)}
        .pchk span{display:block;font-size:9.5px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em}
        .pedit{flex:0 0 auto;display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:12px;color:var(--ms-accent);background:none;border:1px solid var(--ms-line);border-radius:9px;padding:6px 11px;cursor:pointer}
        .pedit:hover{border-color:var(--ms-accent)}.pedit ha-icon{--mdc-icon-size:15px}
        .pform{border-top:1px solid var(--ms-line);margin-top:4px;padding-top:12px}
        .pfrow{display:flex;gap:10px;flex-wrap:wrap}
        .pfl{display:flex;flex-direction:column;gap:4px;flex:1 1 140px;min-width:120px}.pfl span{font-size:11px;color:var(--ms-ink2)}
        .pfi{font:inherit;font-size:13px;color:var(--ms-ink);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:8px;padding:8px 9px;color-scheme:dark light}
        .pfi:focus{outline:none;border-color:var(--ms-accent)}
        .pfbtns{display:flex;gap:8px;margin-top:11px}
        .pfb{font:inherit;font-size:13px;color:var(--ms-ink);background:none;border:1px solid var(--ms-line);border-radius:8px;padding:7px 15px;cursor:pointer}
        .pfb.primary{background:var(--ms-accent);border-color:var(--ms-accent);color:#fff;font-weight:600}
        .pfb.danger{color:var(--ms-bad);margin-left:auto}.pfb:hover{border-color:var(--ms-accent)}
        .pushmsg{font-size:12px;color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 10%,transparent);border:1px solid color-mix(in srgb,var(--ms-accent) 30%,var(--ms-line));border-radius:8px;padding:6px 10px}
        .pdstat{font-size:11.5px;color:var(--ms-ink2);margin-bottom:10px}
        .pwlog{font-size:11px;color:var(--ms-ink2);font-variant-numeric:tabular-nums;margin-top:1px}
        .pdgrid{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start}
        .pdform{flex:1 1 300px;min-width:260px;display:flex;flex-direction:column;gap:10px}
        .pdprev{flex:1 1 260px;min-width:240px}
        .pdpl{font-size:11px;color:var(--ms-ink2);margin-bottom:6px}
        .pvwrap{max-width:360px}
        .pdtpl{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;max-width:360px}
        .pdtpll{font-size:10.5px;color:var(--ms-ink2);flex:1 1 140px;line-height:1.3}
        .psubh{font-size:12px;font-weight:650;color:var(--ms-ink);margin:14px 0 2px;padding-top:12px;border-top:1px solid var(--ms-line)}
        .pdtabs{display:flex;gap:6px;margin-bottom:10px}
        .pdtab{font-size:12px;color:var(--ms-ink2);padding:7px 13px;border:1px solid var(--ms-line);border-radius:9px;cursor:pointer}
        .pdtab.on{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 12%,transparent);color:var(--ms-ink);font-weight:650}
        .pdtab.live{box-shadow:inset 0 0 0 1px var(--ms-good)}
        @keyframes msflash{0%,100%{background:color-mix(in srgb,var(--ms-bad) 22%,transparent);border-color:var(--ms-bad)}50%{background:color-mix(in srgb,var(--ms-bad) 6%,transparent);border-color:color-mix(in srgb,var(--ms-bad) 45%,var(--ms-line))}}
        .pgcall{display:flex;align-items:center;gap:11px;border:1.5px solid var(--ms-bad);border-radius:12px;padding:11px 13px;margin-bottom:12px;animation:msflash 1.1s ease-in-out infinite}
        .pgcall ha-icon{--mdc-icon-size:22px;color:var(--ms-bad);flex:0 0 auto}
        .pgcall .pgt{font-size:14px;font-weight:720;color:var(--ms-ink)}
        .pgcall .pgs{font-size:11.5px;color:var(--ms-ink2);margin-top:2px}
        .pgreset{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:12.5px;font-weight:600;color:#fff;background:var(--ms-bad);border:none;border-radius:9px;padding:8px 14px;cursor:pointer}
        .pgreset ha-icon{--mdc-icon-size:16px;color:#fff}.pgreset:hover{filter:brightness(1.08)}
        .pstates{display:flex;gap:4px;margin-top:2px}
        .pst{flex:1;text-align:center;font-size:10px;color:var(--ms-ink2);padding:7px 2px;border:1px solid var(--ms-line);border-radius:8px}
        .pst.on{border-color:var(--ms-accent);background:color-mix(in srgb,var(--ms-accent) 12%,transparent);color:var(--ms-ink);font-weight:650}
        .pkpi{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
        .ptile{border:1px solid var(--ms-line);border-radius:12px;padding:11px 12px}
        .ptile.good{border-color:color-mix(in srgb,var(--ms-good) 42%,var(--ms-line))}
        .ptile.warn{border-color:color-mix(in srgb,var(--ms-warn) 52%,var(--ms-line))}
        .ptile.bad{border-color:color-mix(in srgb,var(--ms-bad) 58%,var(--ms-line))}
        .ptl{display:flex;align-items:center;gap:5px;font-size:10.5px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em}
        .ptl ha-icon{--mdc-icon-size:14px;flex:0 0 auto}
        .ppl{margin-left:auto;font-size:9px;font-weight:800;border-radius:5px;padding:1px 6px}
        .ppl.good{background:color-mix(in srgb,var(--ms-good) 16%,transparent);color:var(--ms-good)}
        .ppl.warn{background:color-mix(in srgb,var(--ms-warn) 18%,transparent);color:var(--ms-warn)}
        .ppl.bad{background:color-mix(in srgb,var(--ms-bad) 18%,transparent);color:var(--ms-bad)}
        .ptv{font-size:19px;font-weight:740;margin-top:6px;line-height:1;font-variant-numeric:tabular-nums}
        .ptv small{font-size:11px;color:var(--ms-ink2);font-weight:600}
        .ptv.good{color:var(--ms-good)}.ptv.warn{color:var(--ms-warn)}.ptv.bad{color:var(--ms-bad)}
        .pts{font-size:10.5px;color:var(--ms-ink2);margin-top:4px}
        .prisk{display:flex;align-items:center;gap:16px}
        .pring{position:relative;flex:0 0 auto;width:92px;height:92px}
        .pring .rv{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
        .pring .rv b{font-size:18px;font-weight:760}.pring .rv span{font-size:9px;color:var(--ms-ink2);text-transform:uppercase}
        .pbars{flex:1;min-width:150px;display:flex;flex-direction:column;gap:9px}
        .pbar .pbl{display:flex;justify-content:space-between;font-size:11px;color:var(--ms-ink2);margin-bottom:3px}
        .pbar .pbl b{color:var(--ms-ink)}
        .pbt{height:6px;border-radius:4px;background:var(--ms-line);overflow:hidden}.pbt i{display:block;height:100%;border-radius:4px}
        .pbt i.good{background:var(--ms-good)}.pbt i.warn{background:var(--ms-warn)}.pbt i.bad{background:var(--ms-bad)}
        .peco{font-size:11px;color:var(--ms-ink2);margin-top:12px;line-height:1.45}.peco b{color:var(--ms-ink)}
        .ptml{position:relative;padding-left:16px}
        .ptml:before{content:"";position:absolute;left:4px;top:4px;bottom:4px;width:2px;background:var(--ms-line)}
        .pev{position:relative;padding:0 0 13px}
        .pev:before{content:"";position:absolute;left:-15px;top:3px;width:9px;height:9px;border-radius:50%;background:var(--ms-accent);border:2px solid var(--ms-surface)}
        .pev.key:before{background:var(--ms-good)}.pev.warnd:before{background:var(--ms-warn)}
        .pev .pt{font-size:12.5px;font-weight:600;color:var(--ms-ink)}.pev .ps{font-size:11px;color:var(--ms-ink2)}
        .pev .ptime{float:right;font-size:11px;color:var(--ms-ink2)}
        .parea{font-size:13px;font-weight:650;color:var(--ms-ink);margin:16px 0 9px;display:flex;align-items:center;gap:7px}
        .parea:first-child{margin-top:0}.parea ha-icon{--mdc-icon-size:16px;color:var(--ms-ink2)}
        .pov{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
        .povc{border:1px solid var(--ms-line);border-radius:13px;padding:13px 14px}
        .povh{display:flex;align-items:center;gap:8px;margin-bottom:9px}.povh .pn{font-size:13px;font-weight:650;color:var(--ms-ink)}
        .povm{display:flex;gap:14px;font-size:11px;color:var(--ms-ink2);flex-wrap:wrap}
        .povm b{color:var(--ms-ink);font-weight:650;font-size:13px;display:block}
        .pmeta{font-size:11px;color:var(--ms-ink2);display:inline-flex;align-items:center;gap:5px}.pmeta i{width:6px;height:6px;border-radius:50%;background:var(--ms-good);display:inline-block}
      `;
    }
    // one compact tile per property for the multi-property overview
    _overviewCard(area, sig) {
      const st = msStayState(sig);
      const risk = msPartyRisk({ noiseDb: sig.noiseDb, noiseThreshold: sig.noiseThreshold, afterHours: sig.afterHours, co2: sig.co2, co2Rise: sig.co2Rise, people: sig.people, capacity: sig.capacity, vape: sig.vape, vapingIndex: sig.vapingIndex, hasVape: sig.hasVape });
      const safeBad = (sig.gasDet && sig.gasDet.attributes.alarm === true) || (sig.leak && sig.leak.attributes.active === true) || sig.vape;
      return h("div", { class: "povc" }, [
        h("div", { class: "povh" }, [
          h("span", { class: "ppill " + st.tone }, st.label),
          h("div", { class: "pn" }, esc(area)),
          h("span", { class: "ppl " + risk.tone, style: { marginLeft: "auto" } }, risk.label + " risk"),
        ]),
        h("div", { class: "povm" }, [
          h("div", {}, [h("b", {}, sig.people != null ? String(sig.people) + (sig.capacity ? "/" + sig.capacity : "") : "—"), "guests"]),
          h("div", {}, [h("b", {}, sig.co2 != null ? Math.round(sig.co2) + "" : "—"), "CO₂ ppm"]),
          h("div", {}, [h("b", {}, sig.noiseDb != null ? Math.round(sig.noiseDb) + "" : "—"), "dB"]),
          h("div", {}, [h("b", { class: safeBad ? "" : "", style: { color: safeBad ? "var(--ms-bad)" : "var(--ms-good)" } }, safeBad ? "Alert" : "OK"), "safety"]),
        ]),
      ]);
    }
    _render() {
      if (!this._hass) return;
      this._css = this._css_();
      const cfg = this._cfg || {}, areas = this._areas();
      const overview = !cfg.area && (cfg.mode === "overview" || !cfg.mode);
      // ---------- overview ----------
      // By default the whole rental is one property, so the overview is one combined summary card; `combine: false`
      // restores one card per area (a true multi-property site).
      if (overview) {
        const combineO = cfg.combine !== false;
        let cards;
        if (combineO) { const s = this._combinedSignals(areas); cards = s ? [["Property", s]] : []; }
        else { cards = areas.map((a) => [a, this._applyBooking(this._signals(a), a, [a])]).filter(([, s]) => this._hasSig(s)); }
        if (!cards.length) {
          this._card(emptyState(emptyOpts(cfg.empty || { icon: "mdi:home-city", title: "No properties yet",
            hint: "Set a device's purpose to a Short-stay purpose (or put it in the property's area) and the property shows here." }, "mdi:home-city")));
          return;
        }
        this.style.display = "";
        this._card(h("div", { class: "wrap" }, [
          cfg.title !== false ? h("p", { class: "title", style: { marginBottom: "10px" } }, esc(cfg.title || "Properties")) : null,
          h("div", { class: "pov" }, cards.map(([a, s]) => this._overviewCard(a, s))),
        ]));
        return;
      }
      // ---------- detail ----------
      // The Short-stay page is ONE rental: by default every scoped device, across all its areas, is combined into
      // one property (one stay card, one at-a-glance, one risk widget). `combine: false` keeps the old one-block-
      // per-area behaviour. `section` lets the dashboard place stay / kpi / risk / timeline in separate sections.
      const section = cfg.section || "all";               // all | stay | kpi | risk | timeline
      const combine = cfg.combine !== false && !cfg.area;
      const emptyBlock = () => {
        if (cfg.area || cfg.purpose) { this.style.display = "none"; if (this.shadowRoot) this.shadowRoot.textContent = ""; return; }
        this._card(emptyState(emptyOpts(cfg.empty || { icon: "mdi:home-city", title: "No property sensors yet",
          hint: "Put the door, occupancy, air, noise and safety sensors in this property's area (or give them a Short-stay purpose)." }, "mdi:home-city")));
      };
      if (combine) {
        const sig = this._combinedSignals(areas);
        if (!sig) { emptyBlock(); return; }
        this.style.display = "";
        this._card(h("div", { class: "wrap" }, this._detailBlocks({ key: this._bookingKey(), areas }, sig, section)));
        return;
      }
      // per-area (one block per property)
      const live = areas.map((a) => [a, this._applyBooking(this._signals(a), a, [a])]).filter(([, s]) => this._hasSig(s));
      if (!live.length) { emptyBlock(); return; }
      this.style.display = "";
      const multi = live.length > 1;
      const out = [];
      for (const [area, sig] of live) {
        if (multi) out.push(h("div", { class: "parea" }, [h("ha-icon", { icon: "mdi:map-marker-outline" }), esc(area)]));
        for (const b of this._detailBlocks({ key: area, areas: [area] }, sig, section)) out.push(b);
      }
      this._card(h("div", { class: "wrap" }, out));
    }
    // --- booking date helpers ---
    _bdate(iso, withTime) {                                // "14 Nov" or "14 Nov 15:02"
      if (!iso) return "";
      const d = new Date(iso); if (isNaN(d)) return "";
      const date = d.toLocaleDateString([], { day: "numeric", month: "short" });
      return (withTime && /T\d/.test(iso)) ? date + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : date;
    }
    _countdown(iso) {                                      // "in 18h" / "in 2d" / "overdue"
      if (!iso) return null;
      const d = new Date(iso); if (isNaN(d)) return null;
      const ms = d.getTime() - Date.now();
      if (ms <= 0) return { txt: "overdue", late: true };
      const h = ms / 3600000;
      return { txt: h < 48 ? "in " + Math.round(h) + " h" : "in " + Math.round(h / 24) + " d", late: false };
    }
    // the stay hero: state pill, who's in, the booking line, a check-out countdown and an Edit affordance (+ editor)
    _stayHero(ctx, sig, st) {
      const key = ctx.key, b = sig.booking || {};
      const editing = this._editKey === key;
      // booking sub-line: "Booking for N · checked in <arrival>" when we have booking details
      let sub = st.sub;
      const parts = [];
      if (b.name) parts.push(esc(b.name));
      if (sig.bookedGuests != null) parts.push("Booking for " + sig.bookedGuests);
      if (b.arrival && (st.key === "occupied" || st.key === "checkin")) parts.push("checked in " + this._bdate(b.arrival, true));
      else if (b.arrival && st.key === "vacant" && new Date(b.arrival) > new Date()) parts.push("arrives " + this._bdate(b.arrival, true));
      if (parts.length) sub = parts.join(" · ");
      const cd = this._countdown(b.departure);
      const chk = cd ? h("div", { class: "pchk" }, [h("b", { class: cd.late ? "late" : "" }, cd.txt), h("span", {}, "check-out")]) : null;
      const editBtn = h("button", { class: "pedit", onclick: () => { this._editKey = key; this._draft = { name: b.name || "", guests: b.guests || "", arrival: b.arrival || "", departure: b.departure || "" }; this._render(); } },
        [h("ha-icon", { icon: "mdi:calendar-edit" }), sig.bookedGuests != null || b.arrival ? "Edit booking" : "Add booking"]);
      // a DS3604 e-ink display in this property's area → a "Push to display" button (guest welcome card)
      const dispAreas = this._displayAreas(ctx.areas);
      const dispKey = "display:" + key, dispEditing = this._editKey === dispKey;
      const dispBtn = dispAreas.length ? h("button", { class: "pedit", onclick: () => {
        const c = (this._rcfg && this._rcfg[dispAreas[0]]) || {};
        this._dispTab = this._dispTab || 1;
        this._editKey = dispKey; this._draft = { property_name: c.property_name || ctx.areas[0] || "", wifi_ssid: c.wifi_ssid || "", wifi_pass: c.wifi_pass || "", house_rules: c.house_rules || "", host_contact: c.host_contact || "", checkout_time: c.checkout_time || "", guest_notify: c.guest_notify || "", button_target: c.button_target || "", warn_title: c.warn_title || "NOTICE", warn_headline: c.warn_headline || "", warn_message: c.warn_message || "", warn_noise_headline: c.warn_noise_headline || "", quiet_hours: c.quiet_hours || "", noise_limit: c.noise_limit == null ? "" : c.noise_limit, max_guests: c.max_guests == null ? "" : c.max_guests, noise_source: c.noise_source || "", warn_auto: !!c.warn_auto, warn_quiet_only: !!c.warn_quiet_only, warn_kind: "noise" }; this._render();
      } }, [h("ha-icon", { icon: "mdi:monitor-share" }), "Guest display"]) : null;
      const head = h("div", { class: "phero" }, [
        h("div", { class: "prow" }, [
          h("span", { class: "ppill " + st.tone }, st.label.toUpperCase()),
          h("div", { style: { minWidth: "0" } }, [h("div", { class: "pbig" }, st.peopleTxt), h("div", { class: "psub" }, esc(sub))]),
          h("div", { class: "pspacer" }),
          chk, (editing || dispEditing) ? null : dispBtn, (editing || dispEditing) ? null : editBtn,
        ]),
        this._pushMsg ? h("div", { class: "pushmsg" }, esc(this._pushMsg)) : null,
        h("div", { class: "pstates" }, st.states.map((k, i) => h("div", { class: "pst" + (i === st.index ? " on" : "") },
          ({ vacant: "Vacant", checkin: "Checked in", occupied: "Occupied", checkout: "Checked out", turnover: "Turnover" })[k]))),
        editing ? this._bookingEditor(key) : null,
        dispEditing ? this._displayEditor(dispAreas) : null,
      ]);
      return head;
    }
    _timeOf(iso) { if (!iso || !/T\d/.test(String(iso))) return ""; const dt = new Date(iso); return isNaN(dt) ? "" : dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
    _inQuietHours(s) {
      if (!s) return null;
      const m = String(s).match(/(\d{1,2}):(\d{2})/g);
      if (!m || m.length < 2) return null;
      const toMin = (t) => { const p = t.split(":"); return (parseInt(p[0], 10) % 24) * 60 + (parseInt(p[1], 10) % 60); };
      const start = toMin(m[0]), end = toMin(m[1]);
      const now = new Date(), cur = now.getHours() * 60 + now.getMinutes();
      if (start === end) return true;
      return start < end ? (start <= cur && cur < end) : (cur >= start || cur < end);
    }
    _collectConfig() { const dd = this._draft || {}; return { property_name: dd.property_name, wifi_ssid: dd.wifi_ssid, wifi_pass: dd.wifi_pass, house_rules: dd.house_rules, host_contact: dd.host_contact, checkout_time: dd.checkout_time, guest_notify: dd.guest_notify, button_target: dd.button_target, warn_title: dd.warn_title, warn_headline: dd.warn_headline, warn_noise_headline: dd.warn_noise_headline, warn_message: dd.warn_message, quiet_hours: dd.quiet_hours, noise_limit: dd.noise_limit, max_guests: dd.max_guests, noise_source: dd.noise_source, warn_auto: dd.warn_auto ? 1 : 0, warn_quiet_only: dd.warn_quiet_only ? 1 : 0 }; }
    _displayEditor(areas) {
      const d = this._draft || {}, tab = this._dispTab || 1;
      const S = (this._hass && this._hass.states) || {};
      let disp = null; for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "display" && areas.some((x) => areaEq(a.area, x))) { disp = a; break; } }
      const statusBits = [];
      if (disp && num(disp.battery) != null) statusBits.push("🔋 " + Math.round(num(disp.battery)) + "%");
      if (disp && num(disp.active) != null) statusBits.push("showing Template " + disp.active);
      if (disp && disp.guest_call_at) statusBits.push("Last press " + (this._bdate(new Date(disp.guest_call_at * 1000).toISOString(), true) || ""));
      const tabBtn = (n, label) => h("div", { class: "pdtab" + (tab === n ? " on" : "") + (disp && Number(disp.active) === n ? " live" : ""), onclick: () => { this._dispTab = n; this._render(); } }, label);
      return h("div", { class: "pform" }, [
        h("div", { class: "pdtabs" }, [tabBtn(1, "Template 1 · Welcome"), tabBtn(2, "Template 2 · Warning")]),
        statusBits.length ? h("div", { class: "pdstat" }, statusBits.join("  ·  ")) : null,
        tab === 1 ? this._welcomeTab(areas, d) : this._warningTab(areas, d),
      ]);
    }
    _welcomeTab(areas, d) {
      const set = (k) => (e) => { this._draft = Object.assign({}, this._draft, { [k]: e.target.value }); this._syncDisplayPreview(areas); };
      const field = (label, fkey, type, flex) => h("label", { class: "pfl", style: flex ? { flex: flex } : null }, [h("span", {}, label),
        h("input", { class: "pfi", type: type || "text", value: d[fkey] == null ? "" : String(d[fkey]), oninput: set(fkey) })]);
      const S = (this._hass && this._hass.states) || {};
      const services = (this._hass && this._hass.services && this._hass.services.notify) || {};
      const notifyOpts = ["", ...Object.keys(services).map((s) => "notify." + s).sort()];
      const cur = d.guest_notify || "";
      const notifySel = h("label", { class: "pfl", style: { flex: "1 1 220px" } }, [h("span", {}, "Alert a person on press (notify service)"),
        h("select", { class: "pfi", oninput: set("guest_notify") }, notifyOpts.map((o) => h("option", Object.assign({ value: o }, o === cur ? { selected: true } : {}), o || "Persistent notification only")))]);
      const triggerable = Object.keys(S).filter((id) => /^(switch|light|script|scene|input_boolean|automation|button)\./.test(id)).sort();
      const dlId = "ms-trig-" + (areas[0] || "x").replace(/[^a-z0-9]/gi, "");
      const trigInput = h("input", { class: "pfi", type: "text", placeholder: "switch.doorbell_chime", value: d.button_target == null ? "" : String(d.button_target), oninput: set("button_target") });
      trigInput.setAttribute("list", dlId);
      const triggerField = h("label", { class: "pfl", style: { flex: "1 1 240px" } }, [h("span", {}, "Trigger on press (relay / chime / script / scene)"),
        trigInput, h("datalist", { id: dlId }, triggerable.map((id) => h("option", { value: id })))]);
      const b = this._booking(this._bookingKey(), areas) || {};
      const co0 = d.checkout_time || this._timeOf(b.departure);
      return h("div", {}, [
        h("div", { class: "psub", style: { marginBottom: "8px" } }, "Welcome card — set once per property. The guest name & check-out come from the booking. Fonts, colours & positions are set in the Milesight template editor on the device; this fills the text."),
        h("div", { class: "pdgrid" }, [
          h("div", { class: "pdform" }, [
            h("div", { class: "pfrow" }, [field("Property name", "property_name", "text", "2 1 200px"), field("Check-out time", "checkout_time", "text", "0 1 110px")]),
            h("div", { class: "pfrow" }, [field("Wi-Fi name (SSID)", "wifi_ssid"), field("Wi-Fi password", "wifi_pass")]),
            h("div", { class: "pfrow" }, [field("Host contact", "host_contact")]),
            h("label", { class: "pfl", style: { flex: "1 1 100%" } }, [h("span", {}, "House rules (one per line, up to 4 shown)"),
              h("textarea", { class: "pfi", style: { minHeight: "60px", fontFamily: "inherit" }, oninput: set("house_rules") }, d.house_rules || "")]),
          ]),
          h("div", { class: "pdprev" }, [h("div", { class: "pdpl" }, "Template 1 — live preview"), h("div", { class: "pvwrap" }, this._welcomePreview(d, b.name, co0, this._tplFor(areas, 1))), this._tplUploadRow(areas, 1)]),
        ]),
        h("div", { class: "psubh" }, "When the guest presses the display's button"),
        h("div", { class: "pfrow" }, [notifySel, triggerField]),
        h("div", { class: "psub", style: { marginTop: "2px" } }, "A persistent notification is always raised. Add the flashing/buzzer wall card: type milesight-guest-call-card."),
        h("div", { class: "pfbtns" }, [
          h("button", { class: "pfb primary", onclick: () => this._pushDisplay(areas, this._collectConfig()) }, "📟 Push welcome"),
          h("button", { class: "pfb", onclick: () => this._saveConfig(areas, this._collectConfig()) }, "Save only"),
          h("button", { class: "pfb", onclick: () => { this._editKey = null; this._draft = null; this._render(); } }, "Cancel"),
        ]),
      ]);
    }
    _warningTab(areas, d) {
      const set = (k) => (e) => { this._draft = Object.assign({}, this._draft, { [k]: e.target.value }); this._syncDisplayPreview(areas); };
      const field = (label, fkey, type, flex) => h("label", { class: "pfl", style: flex ? { flex: flex } : null }, [h("span", {}, label),
        h("input", { class: "pfi", type: type || "text", value: d[fkey] == null ? "" : String(d[fkey]), oninput: set(fkey) })]);
      const kind = d.warn_kind || "noise";
      const kindSel = h("label", { class: "pfl", style: { flex: "1 1 160px" } }, [h("span", {}, "Preview as"),
        h("select", { class: "pfi", oninput: set("warn_kind") }, [["noise", "Noise too high"], ["occupancy", "Too many guests"], ["custom", "Custom notice"]].map(([v, l]) => h("option", Object.assign({ value: v }, v === kind ? { selected: true } : {}), l)))]);
      // WS302 sound sensors in this property's area → the auto-switch source + the live reading for the preview
      const S = (this._hass && this._hass.states) || {};
      const sounds = Object.keys(S).filter((id) => { const a = S[id].attributes; return a && a.milesight_role === "sound_monitor" && areas.some((x) => areaEq(a.area, x)); }).sort();
      const nsCur = d.noise_source || "";
      const srcId0 = nsCur || sounds[0] || null;
      const srcA0 = srcId0 && S[srcId0] ? S[srcId0].attributes : null;
      const liveDb = srcA0 ? num(srcA0.level) : null, heldS = srcA0 ? num(srcA0.flow_s) : null;
      const demoVal = kind === "noise" ? (liveDb != null ? liveDb : 55) : kind === "occupancy" ? (num(d.max_guests) ? num(d.max_guests) + 1 : 4) : null;
      const demoLim = kind === "noise" ? (num(d.noise_limit) || 70) : kind === "occupancy" ? (num(d.max_guests) || 2) : null;
      const nsSel = h("label", { class: "pfl", style: { flex: "2 1 240px" } }, [h("span", {}, "Noise source (WS302) for auto-switch"),
        h("select", { class: "pfi", oninput: set("noise_source") }, [["", sounds.length ? "Any WS302 in this area" : "No WS302 found in this area"]].concat(sounds.map((id) => [id, (S[id].attributes.device || id)])).map(([v, l]) => h("option", Object.assign({ value: v }, v === nsCur ? { selected: true } : {}), l)))]);
      const autoToggle = h("label", { class: "pfl", style: { flex: "1 1 180px" } }, [h("span", {}, "Auto-switch on noise"),
        h("select", { class: "pfi", oninput: (e) => { this._draft = Object.assign({}, this._draft, { warn_auto: e.target.value === "1" }); this._render(); } }, [["0", "Off (manual only)"], ["1", "On — switch to Template 2 when loud, back when quiet"]].map(([v, l]) => h("option", Object.assign({ value: v }, (d.warn_auto ? "1" : "0") === v ? { selected: true } : {}), l)))]);
      const quietOnlyToggle = h("label", { class: "pfl", style: { flex: "1 1 180px" } }, [h("span", {}, "When to auto-warn"),
        h("select", { class: "pfi", oninput: (e) => { this._draft = Object.assign({}, this._draft, { warn_quiet_only: e.target.value === "1" }); this._render(); } }, [["0", "Any time it's loud"], ["1", "Only during quiet hours"]].map(([v, l]) => h("option", Object.assign({ value: v }, (d.warn_quiet_only ? "1" : "0") === v ? { selected: true } : {}), l)))]);
      // display + controller heartbeat
      let disp = null; for (const id in S) { const a = S[id].attributes; if (a && a.milesight_role === "display" && areas.some((x) => areaEq(a.area, x))) { disp = a; break; } }
      const armed = !!(disp && disp.warn_seen && (Date.now() / 1000 - disp.warn_seen) < 210);   // controller checked within ~2 ticks
      // live auto-switch status so it's clear why it does / doesn't fire
      const srcId = nsCur || sounds[0] || null;
      const srcA = srcId && S[srcId] ? S[srcId].attributes : null;
      const lim = num(d.noise_limit) || 70;
      let statusLine = null;
      if (d.warn_auto) {
        if (!srcA) statusLine = h("div", { class: "pdstat", style: { color: "var(--ms-warn)" } }, "⚠ Auto-switch is on but no WS302 was found in this area — set the WS302's area to this property, or pick it above.");
        else if (!armed) statusLine = h("div", { class: "pdstat", style: { color: "var(--ms-warn)" } }, "⚠ Auto-switch is set to ON here but the controller isn't running yet — click 'Save only' to arm it. (It then checks the WS302 continuously and every ~90 s.)");
        else {
          const lv = num(srcA.level), loud = srcA.alert || (lv != null && lv >= lim);
          const inq = d.warn_quiet_only ? this._inQuietHours(d.quiet_hours) : null;
          const gated = loud && d.warn_quiet_only && inq === false;
          const effLoud = loud && !gated;
          const curTxt = disp.warn_cur != null ? (" · sees display on T" + disp.warn_cur) : "";
          statusLine = h("div", { class: "pdstat", style: { color: effLoud ? "var(--ms-bad)" : "var(--ms-good)" } },
            "Auto-switch ARMED · " + (srcA.device || srcId) + " now " + (lv != null ? Math.round(lv) + " dB" : "—") + (srcA.alert ? " (sustained alarm)" : "") + " · limit " + Math.round(lim) + " → wants " + (effLoud ? "WARNING (T2)" : "welcome (T1)") + (gated ? " (quiet-hours only — outside now)" : "") + curTxt + " · checked " + ago(disp.warn_seen * 1000));
        }
      } else {
        statusLine = h("div", { class: "pdstat" }, "Auto-switch is off — the display only changes with the button below.");
      }
      // recent auto-switch history (when it flipped to the warning and back)
      const wlog = (disp && disp.warn_log) || [];
      const tfmt = (ts) => this._bdate(new Date(ts * 1000).toISOString(), true);
      let histBlock = null;
      if (disp && (disp.warn_active || disp.warn_at || disp.warn_cleared_at || wlog.length)) {
        const rows = [];
        if (disp.warn_active && disp.warn_at) rows.push(h("div", { style: { color: "var(--ms-bad)", fontWeight: "600" } }, "⚠ Warning showing since " + tfmt(disp.warn_at)));
        else if (disp.warn_cleared_at) rows.push(h("div", { style: { color: "var(--ms-good)" } }, "✓ Switched back to welcome at " + tfmt(disp.warn_cleared_at)));
        if (wlog.length) {
          rows.push(h("div", { style: { marginTop: "4px", opacity: ".8" } }, "Recent switches:"));
          for (const ev of wlog.slice(0, 5)) rows.push(h("div", { class: "pwlog" }, [
            h("span", { style: { color: ev.kind === "warn" ? "var(--ms-bad)" : "var(--ms-good)" } }, ev.kind === "warn" ? "⚠ to warning" : "✓ to welcome"),
            " · " + tfmt(ev.at) + (ev.db != null ? " · " + ev.db + " dB" : "")]));
        }
        histBlock = h("div", { class: "pdstat", style: { marginTop: "2px" } }, rows);
      }
      const errLine = (disp && disp.warn_error) ? h("div", { class: "pdstat", style: { color: "var(--ms-bad)", fontWeight: "600" } },
        "⛔ Last auto-switch push FAILED — " + esc(disp.warn_error) + (disp.warn_error_at ? " · " + tfmt(disp.warn_error_at) : "")) : null;
      return h("div", {}, [
        statusLine, errLine, histBlock,
        h("div", { class: "psub", style: { marginBottom: "8px" } }, "Template 2 — shown (with 3 beeps) when the noise or guest count goes over the limit. Set up a matching Template 2 on the device; this fills its text."),
        h("div", { class: "pdgrid" }, [
          h("div", { class: "pdform" }, [
            h("div", { class: "pfrow" }, [field("Banner title", "warn_title", "text", "1 1 140px"), kindSel]),
            h("div", { class: "pfrow" }, [h("label", { class: "pfl", style: { flex: "2 1 220px" } }, [h("span", {}, "Noise headline"),
              h("input", { class: "pfi", type: "text", placeholder: "TOO MUCH NOISE", value: d.warn_noise_headline == null ? "" : String(d.warn_noise_headline), oninput: set("warn_noise_headline") })])]),
            h("div", { class: "pfrow" }, [field("Noise limit (dB)", "noise_limit", "number", "1 1 120px"), field("Max guests", "max_guests", "number", "1 1 120px"),
              h("label", { class: "pfl", style: { flex: "2 1 180px" } }, [h("span", {}, "Quiet hours"),
                h("input", { class: "pfi", type: "text", placeholder: "22:00 – 07:00", value: d.quiet_hours == null ? "" : String(d.quiet_hours), oninput: set("quiet_hours") })])]),
            h("div", { class: "pfrow" }, [nsSel, autoToggle, quietOnlyToggle]),
            h("label", { class: "pfl", style: { flex: "1 1 100%" } }, [h("span", {}, "Message to the guest"),
              h("textarea", { class: "pfi", style: { minHeight: "54px", fontFamily: "inherit" }, placeholder: "Please keep it down — quiet hours apply.", oninput: set("warn_message") }, d.warn_message || "")]),
            h("label", { class: "pfl", style: { flex: "1 1 100%" } }, [h("span", {}, "Custom headline (for the 'Custom notice' kind)"),
              h("input", { class: "pfi", type: "text", placeholder: "PLEASE TAKE NOTE", value: d.warn_headline == null ? "" : String(d.warn_headline), oninput: set("warn_headline") })]),
          ]),
          h("div", { class: "pdprev" }, [h("div", { class: "pdpl" }, "Template 2 — live preview"), h("div", { class: "pvwrap" }, this._warningPreview(d, kind, demoVal, demoLim, kind === "noise" ? heldS : null, this._tplFor(areas, 2))), this._tplUploadRow(areas, 2)]),
        ]),
        h("div", { class: "pfbtns" }, [
          h("button", { class: "pfb primary", onclick: () => this._pushWarning(areas, kind, demoVal, demoLim) }, "⚠ Show warning now (3 beeps)"),
          h("button", { class: "pfb", onclick: () => this._saveConfig(areas, this._collectConfig()) }, "Save only"),
          h("button", { class: "pfb", onclick: () => { this._editKey = null; this._draft = null; this._render(); } }, "Cancel"),
        ]),
      ]);
    }
    async _pushWarning(areas, kind, value, limit) {
      this._pushMsg = "Showing warning…"; this._render();
      let ok = 0, err = "";
      await this._saveConfig(areas, this._collectConfig());
      for (const a of areas) {
        try { const r = await this._hass.callWS({ type: "milesight_lorawan/rental/push_warning", area: a, kind, value, limit, beeps: 3 }); if (r && r.pushed) ok += r.pushed; }
        catch (e) { err = (e && e.message) || "failed"; }
      }
      this._pushMsg = ok ? ("⚠ Warning on " + ok + " display" + (ok > 1 ? "s" : "") + " · 3 beeps") : ("Could not show warning" + (err ? " — " + err : ""));
      this._render(); setTimeout(() => { this._pushMsg = null; this._render(); }, 6000);
    }
    _syncDisplayPreview(areas) {
      const root = this.shadowRoot; if (!root) return;
      const box = root.querySelector(".pvwrap"); if (!box) return;
      const d = this._draft || {}, tab = this._dispTab || 1;
      if (tab === 1) { const b = this._booking(this._bookingKey(), areas) || {}; box.replaceChildren(this._welcomePreview(d, b.name, d.checkout_time || this._timeOf(b.departure), this._tplFor(areas, 1))); }
      else {
        const S = (this._hass && this._hass.states) || {};
        const sounds = Object.keys(S).filter((id) => { const a = S[id].attributes; return a && a.milesight_role === "sound_monitor" && areas.some((x) => areaEq(a.area, x)); }).sort();
        const srcA = (d.noise_source || sounds[0]) && S[d.noise_source || sounds[0]] ? S[d.noise_source || sounds[0]].attributes : null;
        const liveDb = srcA ? num(srcA.level) : null, heldS = srcA ? num(srcA.flow_s) : null;
        const kind = d.warn_kind || "noise";
        const dv = kind === "noise" ? (liveDb != null ? liveDb : 55) : kind === "occupancy" ? (num(d.max_guests) ? num(d.max_guests) + 1 : 4) : null;
        const dl = kind === "noise" ? (num(d.noise_limit) || 70) : kind === "occupancy" ? (num(d.max_guests) || 2) : null;
        box.replaceChildren(this._warningPreview(d, kind, dv, dl, kind === "noise" ? heldS : null, this._tplFor(areas, 2)));
      }
    }
    _tmplSVG(geo, vals, deco) { return ds3604SVG(400, 300, geo, vals, deco); }
    _qrGlyph(x, y, size, seed) { return ds3604QR(x, y, size, seed); }
    // Template 1 — the welcome card. When the device's own template is uploaded (tpl), render from its exact
    // geometry (text_1…text_9 + __qr) so the preview is WYSIWYG; otherwise use the built-in estimated layout.
    _welcomePreview(d, guestName, checkoutTime, tpl) {
      const rules = String(d.house_rules || "").replace(/\r/g, "\n").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 4).join("\n");
      const qrseed = String(d.wifi_ssid || "") + String(d.wifi_pass || "");
      if (tpl && tpl.geom) {
        const vals = {                                     // server mapping: build_welcome_template (rental_display.py)
          text_1: "Welcome, " + (guestName || "Guest") + "!", text_2: d.property_name || "",
          text_3: d.wifi_ssid ? "Wi-Fi: " + d.wifi_ssid : "", text_4: d.wifi_pass ? "Pass: " + d.wifi_pass : "",
          text_5: "Check-out", text_6: d.host_contact ? "Help: " + d.host_contact : "", text_7: rules,
          text_8: checkoutTime || "", text_9: d.quiet_hours ? "Quiet hours: " + d.quiet_hours : "", __qrseed: qrseed,
        };
        return ds3604SVG(tpl.w || 400, tpl.h || 300, tpl.geom, vals, null);
      }
      const vals = {
        property: d.property_name || "", welcome: "Welcome, " + (guestName || "Guest") + "!",
        rules, wifi: d.wifi_ssid ? "Wi-Fi: " + d.wifi_ssid : "", pass: d.wifi_pass ? "Pass: " + d.wifi_pass : "",
        checkout: "Check-out", time: checkoutTime || "", help: d.host_contact ? "Help: " + d.host_contact : "",
        quiet: d.quiet_hours ? "Quiet hours: " + d.quiet_hours : "", __qrseed: qrseed,
      };
      const underline = `<line x1="18" y1="94" x2="150" y2="94" stroke="#c62828" stroke-width="2"/>`;
      return this._tmplSVG(DS3604_T1, vals, underline);
    }
    // Template 2 — the warning screen (noise / occupancy over the limit)
    _warningPreview(d, kind, value, limit, heldS, tpl) {
      kind = kind || "noise";
      let headline = "", reading = "", held = "";
      if (kind === "noise") {
        headline = (d.warn_noise_headline || "TOO MUCH NOISE");
        reading = (value != null ? Math.round(value) + " dB" : "") + (limit != null ? "  ·  limit " + Math.round(limit) : "");
        if (heldS != null && heldS >= 60) held = "Loud for " + _flowDur(heldS);
      } else if (kind === "occupancy") { headline = "TOO MANY GUESTS"; reading = (value != null ? value + " inside" : "") + (limit != null ? "  ·  max " + limit : ""); }
      else { headline = (d.warn_headline || "PLEASE TAKE NOTE"); reading = ""; }
      if (tpl && tpl.geom) {
        const vals = {                                     // server mapping: build_warning_template (rental_display.py)
          text_1: (d.warn_title || "NOTICE"), text_2: headline, text_3: reading.replace(/^\s*·\s*/, ""), text_4: held,
          text_5: d.warn_message || (kind === "noise" ? "Please keep it down." : kind === "occupancy" ? "This booking is over its guest limit." : ""),
          text_6: d.host_contact ? "Help: " + d.host_contact : "", text_7: d.quiet_hours ? "Quiet hours: " + d.quiet_hours : "",
        };
        return ds3604SVG(tpl.w || 400, tpl.h || 300, tpl.geom, vals, null);
      }
      const vals = {
        title: (d.warn_title || "NOTICE"), headline, reading: reading.replace(/^\s*·\s*/, ""), held,
        message: d.warn_message || (kind === "noise" ? "Please keep it down." : kind === "occupancy" ? "This booking is over its guest limit." : ""),
        quiet: d.quiet_hours ? "Quiet hours: " + d.quiet_hours : "",
        help: d.host_contact ? "Help: " + d.host_contact : "",
      };
      return this._tmplSVG(DS3604_T2, vals);
    }
    _bookingEditor(key) {
      const d = this._draft || {};
      const set = (k) => (e) => { this._draft = Object.assign({}, this._draft, { [k]: e.target.value }); };
      const field = (label, fkey, type, flex) => h("label", { class: "pfl", style: flex ? { flex: flex } : null }, [h("span", {}, label),
        h("input", { class: "pfi", type, value: d[fkey] == null ? "" : String(d[fkey]), min: type === "number" ? "1" : undefined, step: type === "number" ? "1" : undefined, oninput: set(fkey) })]);
      const collect = () => { const dd = this._draft || {}; return {
        name: (dd.name || "").trim() || undefined, guests: parseInt(dd.guests, 10) || undefined,
        arrival: dd.arrival || undefined, departure: dd.departure || undefined }; };
      return h("div", { class: "pform" }, [
        h("div", { class: "pfrow" }, [field("Guest name", "name", "text", "2 1 220px"), field("Guests", "guests", "number", "0 1 90px")]),
        h("div", { class: "pfrow" }, [field("Arrival", "arrival", "datetime-local"), field("Departure", "departure", "datetime-local")]),
        h("div", { class: "pfbtns" }, [
          h("button", { class: "pfb primary", onclick: () => this._saveBooking(key, collect()) }, "Save"),
          h("button", { class: "pfb", onclick: () => { this._editKey = null; this._draft = null; this._render(); } }, "Cancel"),
          h("button", { class: "pfb danger", onclick: () => this._saveBooking(key, null) }, "Clear"),
        ]),
      ]);
    }
    _detailBlocks(ctx, sig, section) {
      const blocks = [];
      const st = msStayState(sig);
      const risk = msPartyRisk({ noiseDb: sig.noiseDb, noiseThreshold: sig.noiseThreshold, afterHours: sig.afterHours, co2: sig.co2, co2Rise: sig.co2Rise, people: sig.people, capacity: sig.capacity, vape: sig.vape, vapingIndex: sig.vapingIndex, hasVape: sig.hasVape });
      if (section === "all" || section === "stay") {
        blocks.push(this._stayHero(ctx, sig, st));
      }
      if (section === "all" || section === "kpi") {
        const gcb = this._guestCallBanner(ctx, sig);
        if (gcb) blocks.push(gcb);
        const tiles = this._kpis(sig);
        if (tiles.length) blocks.push(h("div", { class: "pkpi" }, tiles.map((t) => h("div", { class: "ptile " + (t.cls || "") }, [
          h("div", { class: "ptl" }, [h("ha-icon", { icon: t.ic }), t.label, t.pill ? h("span", { class: "ppl " + (t.cls || "") }, t.pill) : null]),
          h("div", { class: "ptv " + (t.cls || "") }, t.unit ? [t.value, h("small", {}, " " + t.unit)] : t.value),
          t.sub ? h("div", { class: "pts" }, esc(t.sub)) : null,
        ]))));
      }
      if (section === "all" || section === "risk") {
        blocks.push(h("div", {}, [
          h("div", { class: "prisk" }, [
            h("div", { class: "pring" }, [this._ring(risk.score, risk.tone), h("div", { class: "rv" }, [h("b", { style: { color: risk.tone === "bad" ? "var(--ms-bad)" : risk.tone === "warn" ? "var(--ms-warn)" : "var(--ms-good)" } }, risk.label), h("span", {}, "risk")])]),
            h("div", { class: "pbars" }, risk.bars.map((b) => h("div", { class: "pbar" }, [
              h("div", { class: "pbl" }, [b.label, h("b", {}, " " + b.value)]),
              h("div", { class: "pbt" }, h("i", { class: b.tone, style: { width: Math.max(3, b.pct) + "%" } })),
            ]))),
          ]),
          h("div", { class: "peco" }, [
            sig.hasVape ? "Blends sound, CO₂ trend, people count and the vape sensor into one host-friendly signal. "
              : "Blends sound, CO₂ trend and people count into one host-friendly signal. ",
            h("b", {}, "Flags"), " a sustained spike — loud after 22:00, people over the booking"
              + (sig.hasVape ? ", or any vaping." : "."),
          ]),
        ]));
      }
      if (section === "all" || section === "timeline") {
        const evs = this._timeline(ctx, sig);
        blocks.push(h("div", { class: "ptml" }, evs.map((e) => h("div", { class: "pev " + (e.cls || "") }, [
          e.time ? h("span", { class: "ptime" }, e.time) : null,
          h("div", { class: "pt" }, esc(e.title)), e.sub ? h("div", { class: "ps" }, esc(e.sub)) : null,
        ]))));
      }
      return blocks;
    }
  }

  // ================================================================ Ops Hub (tasks · expenses · utilities)
  const OPS_VCOL = { farm: "#3fb950", facilities: "#56d4dd", retail: "#a371f7", shortstay: "#4aa3ff", other: "#9aa3b2" };
  const OPS_VLABEL = { farm: "Farm", facilities: "Facilities", retail: "Retail", shortstay: "Short-stay", other: "Other" };
  const OPS_CAT = { fuel: "⛽ Fuel", electricity: "⚡ Electricity", water: "💧 Water", feed: "🌾 Feed & seed",
    supplies: "🧰 Supplies", maintenance: "🔧 Maintenance", services: "🧽 Services", rates: "🏛 Rates & taxes", other: "• Other" };
  const _opsToday = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  class OpsBase extends Base {
    setConfig(cfg) { this._cfg = cfg || {}; this._ops = null; this._edit = null; this._draft = null; this._render(); }
    _watch() { return null; }
    connectedCallback() { this._onSync = (e) => { if (e && e.detail) { this._ops = e.detail; if (!this._edit) this._render(); } }; window.addEventListener("ms-ops", this._onSync); }
    disconnectedCallback() { if (this._onSync) window.removeEventListener("ms-ops", this._onSync); }
    set hass(hass) { const first = !this._hass; this._hass = hass; if (this._edit) return; if (this._ops === null) { this._ops = {}; this._loadOps(); } else if (first) this._render(); }
    async _loadOps() { try { const r = await this._hass.callWS({ type: "milesight_lorawan/ops/list" }); this._ops = r || {}; } catch (e) { this._ops = {}; } this._render(); }
    async _set(coll, id, data) { this._edit = null; this._draft = null; try { const r = await this._hass.callWS({ type: "milesight_lorawan/ops/set", collection: coll, id: id || undefined, data }); if (r && r.all) { this._ops = r.all; this._bcast(); } } catch (e) { /* */ } this._render(); }
    async _del(coll, id) { try { const r = await this._hass.callWS({ type: "milesight_lorawan/ops/delete", collection: coll, id }); if (r && r.all) { this._ops = r.all; this._bcast(); } } catch (e) { /* */ } this._render(); }
    async _parse(text) { try { const r = await this._hass.callWS({ type: "milesight_lorawan/ops/ocr", text }); return (r && r.parsed) || {}; } catch (e) { return {}; } }
    _bcast() { try { window.dispatchEvent(new CustomEvent("ms-ops", { detail: this._ops })); } catch (e) { /* */ } }
    _cur() { return (this._ops && this._ops.settings && this._ops.settings.currency) || "R"; }
    _money(v) { const n = num(v); return n == null ? "—" : this._cur() + " " + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    _dstr(iso) { if (!iso) return "—"; const d = new Date(iso); return isNaN(d) ? esc(iso) : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); }
    _setd(k) { return (e) => { this._draft = Object.assign({}, this._draft, { [k]: e.target.value }); }; }
    _inp(label, k, type, extra) { const d = this._draft || {}; return h("label", { class: "ofl", style: extra && extra.flex ? { flex: extra.flex } : null }, [h("span", {}, label),
      h("input", { class: "ofi", type: type || "text", value: d[k] == null ? "" : String(d[k]), step: type === "number" ? "0.01" : undefined, oninput: this._setd(k) })]); }
    _self(label, k, opts) { const d = this._draft || {}; const s = h("select", { class: "ofi", onchange: this._setd(k) },
      opts.map(([v, l]) => { const o = h("option", { value: v }, l); if (String(d[k] || "") === String(v)) o.selected = true; return o; }));
      return h("label", { class: "ofl" }, [h("span", {}, label), s]); }
    // fetch metered consumption for a meter entity over a period (last − first of a cumulative counter)
    async _fetchMeasured(entityId, start, end) {
      if (!entityId || !start) return null;
      try {
        const r = await this._hass.callWS({ type: "history/history_during_period", start_time: new Date(start).toISOString(),
          end_time: end ? new Date(end).toISOString() : undefined, entity_ids: [entityId], minimal_response: true, no_attributes: true });
        const ser = (r && r[entityId]) || []; const nums = ser.map((p) => num(p.s != null ? p.s : p.state)).filter((v) => v != null);
        if (nums.length < 2) return null;
        const d = nums[nums.length - 1] - nums[0]; return d >= 0 ? Math.round(d * 100) / 100 : null;
      } catch (e) { return null; }
    }
    _css_ops() {
      return `
        .owrap{padding:14px 16px}
        .ottl{font-size:14px;font-weight:700;margin:0 0 2px}.osub{font-size:12px;color:var(--ms-ink2);margin-bottom:12px}
        .orow{display:flex;align-items:center;gap:8px}.ospacer{flex:1}
        .obtn{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:12.5px;font-weight:600;border:1px solid var(--ms-line);background:none;color:var(--ms-ink);border-radius:9px;padding:7px 12px;cursor:pointer}
        .obtn:hover{border-color:var(--ms-accent)}.obtn.primary{background:var(--ms-accent);border-color:var(--ms-accent);color:#fff}
        .obtn.sm{padding:4px 9px;font-size:11.5px}.obtn.danger{color:var(--ms-bad);border:0;background:none;padding:4px 7px}
        .okpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:11px}
        .okpi{border:1px solid var(--ms-line);border-radius:12px;padding:12px 13px}
        .okl{font-size:10.5px;color:var(--ms-ink2);text-transform:uppercase;letter-spacing:.03em}
        .okv{font-size:22px;font-weight:770;margin-top:7px;line-height:1;font-variant-numeric:tabular-nums}.okv small{font-size:12px;color:var(--ms-ink2);font-weight:600}
        .oks{font-size:11px;color:var(--ms-ink2);margin-top:6px}
        .ovbar{display:flex;align-items:center;gap:10px;margin:9px 0}.ovn{width:96px;font-size:12px;display:flex;align-items:center;gap:6px}
        .ovn i{width:9px;height:9px;border-radius:3px}.ovt{flex:1;height:18px;background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:6px;overflow:hidden}
        .ovt i{display:block;height:100%}.ovv{width:96px;text-align:right;font-size:12px;font-weight:650;font-variant-numeric:tabular-nums}
        .otab{width:100%;border-collapse:collapse;font-size:12.5px}
        .otab th{text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.03em;color:var(--ms-ink2);font-weight:600;padding:8px 10px;border-bottom:1px solid var(--ms-line)}
        .otab td{padding:9px 10px;border-bottom:1px solid var(--ms-line);font-variant-numeric:tabular-nums}.otab tr:last-child td{border-bottom:0}
        .otab .r{text-align:right}.vdot{width:8px;height:8px;border-radius:3px;display:inline-block;vertical-align:middle;margin-right:6px}
        .obadge{font-size:10px;font-weight:700;border-radius:6px;padding:2px 8px;display:inline-flex;gap:4px;align-items:center}
        .obadge.ok{background:color-mix(in srgb,var(--ms-good) 15%,transparent);color:var(--ms-good)}
        .obadge.over{background:color-mix(in srgb,var(--ms-bad) 15%,transparent);color:var(--ms-bad)}
        .obadge.under{background:color-mix(in srgb,var(--ms-warn) 15%,transparent);color:var(--ms-warn)}
        .obadge.none{background:var(--ms-surface);color:var(--ms-ink2);border:1px solid var(--ms-line)}
        .osrc{font-size:10px;color:var(--ms-ink2);border:1px solid var(--ms-line);border-radius:5px;padding:1px 6px}
        .oform{border:1px solid color-mix(in srgb,var(--ms-accent) 30%,var(--ms-line));border-radius:12px;padding:13px;margin-bottom:14px;background:color-mix(in srgb,var(--ms-accent) 5%,transparent)}
        .ofrow{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px}
        .ofl{display:flex;flex-direction:column;gap:4px;flex:1 1 130px;min-width:110px}.ofl span{font-size:11px;color:var(--ms-ink2)}
        .ofi{font:inherit;font-size:13px;color:var(--ms-ink);background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:8px;padding:8px 9px;color-scheme:dark light}
        .ofi:focus{outline:none;border-color:var(--ms-accent)}
        textarea.ofi{min-height:76px;resize:vertical;font-family:ui-monospace,Menlo,monospace;font-size:12px}
        .olanes{display:grid;grid-template-columns:repeat(3,1fr);gap:11px}
        .olane{background:var(--ms-surface);border:1px solid var(--ms-line);border-radius:11px;padding:10px}
        .olh{font-size:11.5px;font-weight:700;margin-bottom:8px;display:flex;gap:6px}.olh .c{margin-left:auto;color:var(--ms-ink2)}
        .otk{background:var(--ms-card,var(--card-background-color));border:1px solid var(--ms-line);border-radius:9px;padding:9px 10px;margin-bottom:8px;display:flex;gap:8px}
        .otk .pr{width:4px;border-radius:3px;flex:0 0 auto}.otk .tt{font-size:12.5px;font-weight:600;line-height:1.3}
        .otk .tm{font-size:10.5px;color:var(--ms-ink2);margin-top:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
        .ochip{font-size:9.5px;font-weight:700;border-radius:5px;padding:1px 6px}
        .onote{font-size:11px;color:var(--ms-ink2);line-height:1.5;margin-top:10px}
        .ott{display:flex;align-items:center;gap:8px;cursor:pointer}
      `;
    }
  }

  class OpsSummaryCard extends OpsBase {
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _render() {
      if (!this._ops) return; this._css = this._css_ops();
      const o = this._ops, s = o.summary || {}, bv = o.by_vertical || {};
      const kpi = (l, v, sub, cls) => h("div", { class: "okpi" }, [h("div", { class: "okl" }, l), h("div", { class: "okv" + (cls ? " " + cls : "") }, v), sub ? h("div", { class: "oks" }, sub) : null]);
      const tot = Object.values(bv).reduce((a, b) => a + (num(b) || 0), 0) || 1;
      const bars = Object.keys(OPS_VLABEL).filter((k) => bv[k]).map((k) => h("div", { class: "ovbar" }, [
        h("div", { class: "ovn" }, [h("i", { style: { background: OPS_VCOL[k] } }), OPS_VLABEL[k]]),
        h("div", { class: "ovt" }, h("i", { style: { width: Math.max(2, (num(bv[k]) / tot * 100)) + "%", background: OPS_VCOL[k] } })),
        h("div", { class: "ovv" }, this._money(bv[k])),
      ]));
      this._card(h("div", { class: "owrap" }, [
        h("p", { class: "ottl" }, "Overview"),
        h("div", { class: "okpis" }, [
          kpi("Spend · this month", this._money(s.spend_month), (s.month || "") + " to date"),
          kpi("Receipts to review", String(s.to_review || 0), s.to_review ? "tap Receipts to approve" : "all filed", s.to_review ? "wc" : ""),
          kpi("Utility flags", String(s.util_flags || 0), s.util_flags ? "measured ≠ billed" : "all matched", s.util_flags ? "bc" : "okc"),
          kpi("Open tasks", String(s.open_tasks || 0) + (s.overdue_tasks ? "" : ""), (s.overdue_tasks || 0) + " overdue", s.overdue_tasks ? "wc" : ""),
          kpi("VAT (input)", this._money(s.vat_total), "reclaimable", "okc"),
        ]),
        bars.length ? h("div", { style: { marginTop: "16px" } }, [h("p", { class: "osub", style: { marginBottom: "4px" } }, "Spend by vertical"), ...bars]) : null,
      ]));
    }
  }

  class OpsLedgerCard extends OpsBase {
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _openScan() { this._edit = "scan"; this._draft = { source: "scan", vertical: "other", category: "other", date: _opsToday(), _text: "" }; this._render(); }
    _openAdd() { this._edit = "manual"; this._draft = { source: "manual", vertical: "other", category: "other", date: _opsToday() }; this._render(); }
    async _read() { const p = await this._parse((this._draft && this._draft._text) || ""); this._draft = Object.assign({}, this._draft,
      { payee: p.payee || this._draft.payee, date: p.date || this._draft.date, amount: p.total != null ? p.total : this._draft.amount,
        vat: p.vat != null ? p.vat : this._draft.vat, category: p.category || this._draft.category }); this._render(); }
    _saveExp() { const d = this._draft || {}; this._set("expenses", d.id, { payee: d.payee, date: d.date, amount: d.amount,
      vat: d.vat, category: d.category, vertical: d.vertical, site: d.site, source: d.source || "manual", approved: true }); }
    _render() {
      if (!this._ops) return; this._css = this._css_ops();
      const exp = this._ops.expenses || [], body = [];
      body.push(h("div", { class: "orow", style: { marginBottom: "12px" } }, [
        h("div", {}, [h("p", { class: "ottl" }, "Expense ledger"), h("div", { class: "osub", style: { marginBottom: 0 } }, "Receipts, bills & manual entries")]),
        h("div", { class: "ospacer" }), h("button", { class: "obtn", onclick: () => this._openAdd() }, "＋ Expense"),
        h("button", { class: "obtn primary", onclick: () => this._openScan() }, "🧾 Scan / paste receipt"),
      ]));
      if (this._edit) {
        const d = this._draft || {};
        const form = [];
        if (this._edit === "scan") form.push(h("div", { class: "ofrow" }, [
          h("label", { class: "ofl", style: { flex: "1 1 100%" } }, [h("span", {}, "Paste receipt text (from your scanner / OCR app, or type it)"),
            h("textarea", { class: "ofi", oninput: this._setd("_text") }, d._text || "")]),
        ]), h("div", { class: "ofrow" }, [h("button", { class: "obtn sm", onclick: () => this._read() }, "↧ Read fields")]));
        form.push(h("div", { class: "ofrow" }, [this._inp("Payee", "payee"), this._inp("Date", "date", "date"), this._inp("Total (incl VAT)", "amount", "number"), this._inp("VAT", "vat", "number")]));
        form.push(h("div", { class: "ofrow" }, [
          this._self("Category", "category", Object.keys(OPS_CAT).map((k) => [k, OPS_CAT[k]])),
          this._self("Vertical", "vertical", Object.keys(OPS_VLABEL).map((k) => [k, OPS_VLABEL[k]])),
          this._inp("Site (optional)", "site"),
        ]));
        form.push(h("div", { class: "ofrow", style: { marginBottom: 0 } }, [
          h("button", { class: "obtn primary", onclick: () => this._saveExp() }, "✓ Post to ledger"),
          h("button", { class: "obtn", onclick: () => { this._edit = null; this._draft = null; this._render(); } }, "Cancel"),
        ]));
        body.push(h("div", { class: "oform" }, form));
      }
      const rows = exp.slice(0, 40).map((e) => h("tr", {}, [
        h("td", {}, this._dstr(e.date)), h("td", {}, esc(e.payee || "—")),
        h("td", {}, esc(OPS_CAT[e.category] || e.category || "—")),
        h("td", {}, [h("span", { class: "vdot", style: { background: OPS_VCOL[e.vertical] || OPS_VCOL.other } }), esc(e.site || OPS_VLABEL[e.vertical] || "")]),
        h("td", { class: "r", style: { fontWeight: 650 } }, this._money(e.amount)),
        h("td", {}, h("span", { class: "osrc" }, e.source === "scan" ? "🧾 scan" : e.source === "bill" ? "📄 bill" : "✎ manual")),
        h("td", { class: "r" }, h("button", { class: "obtn danger", title: "Delete", onclick: () => this._del("expenses", e.id) }, "✕")),
      ]));
      body.push(h("table", { class: "otab" }, [
        h("tr", {}, ["Date", "Payee", "Category", "Site", h("span", { class: "r" }, "Amount"), "Src", ""].map((t, i) => h("th", { class: i === 4 ? "r" : "" }, t))),
        ...(rows.length ? rows : [h("tr", {}, h("td", { colspan: "7", style: { color: "var(--ms-ink2)", padding: "16px 10px" } }, "No expenses yet — scan a receipt or add one."))]),
      ]));
      const vat = exp.reduce((a, e) => a + (num(e.vat) || 0), 0);
      body.push(h("div", { class: "onote" }, ["VAT on this ledger: ", h("b", { style: { color: "var(--ms-ink)" } }, this._money(vat)), " · export to CSV / your accountant from Reports."]));
      this._card(h("div", { class: "owrap" }, body));
    }
  }

  class OpsUtilitiesCard extends OpsBase {
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _openAdd() { this._edit = "bill"; this._draft = { utility: "electricity", vertical: "other" }; this._render(); }
    async _saveBill() {
      const d = this._draft || {};
      let measured = d.measured;
      if ((measured == null || measured === "") && d.meter_entity_id) { const m = await this._fetchMeasured(d.meter_entity_id, d.period_start, d.period_end); if (m != null) measured = m; }
      this._set("bills", d.id, { utility: d.utility, account: d.account, site: d.site, vertical: d.vertical,
        period_start: d.period_start, period_end: d.period_end, billed_qty: d.billed_qty, measured, amount: d.amount, meter_entity_id: d.meter_entity_id });
    }
    _render() {
      if (!this._ops) return; this._css = this._css_ops();
      const bills = this._ops.bills || [], body = [];
      body.push(h("div", { class: "orow", style: { marginBottom: "12px" } }, [
        h("div", {}, [h("p", { class: "ottl" }, "Utilities · bills vs measured"), h("div", { class: "osub", style: { marginBottom: 0 } }, "Reconciled against your meters")]),
        h("div", { class: "ospacer" }), h("button", { class: "obtn primary", onclick: () => this._openAdd() }, "＋ Add bill"),
      ]));
      if (this._edit === "bill") {
        body.push(h("div", { class: "oform" }, [
          h("div", { class: "ofrow" }, [this._self("Utility", "utility", [["electricity", "⚡ Electricity (kWh)"], ["water", "💧 Water (kL)"]]),
            this._inp("Account / site", "site"), this._self("Vertical", "vertical", Object.keys(OPS_VLABEL).map((k) => [k, OPS_VLABEL[k]]))]),
          h("div", { class: "ofrow" }, [this._inp("Period start", "period_start", "date"), this._inp("Period end", "period_end", "date"),
            this._inp("Billed qty", "billed_qty", "number"), this._inp("Amount (incl VAT)", "amount", "number")]),
          h("div", { class: "ofrow" }, [this._inp("Measured (blank = read from meter)", "measured", "number"), this._inp("Meter entity id (optional)", "meter_entity_id")]),
          h("div", { class: "ofrow", style: { marginBottom: 0 } }, [h("button", { class: "obtn primary", onclick: () => this._saveBill() }, "✓ Save & reconcile"),
            h("button", { class: "obtn", onclick: () => { this._edit = null; this._draft = null; this._render(); } }, "Cancel")]),
        ]));
      }
      const badge = (r, unit) => { const st = r.status; const map = { matched: ["ok", "✓ Matched"], over: ["over", "⚠ Over-billed"], under: ["under", "↩ Under / estimate"], nometer: ["none", "— no meter"] };
        const [cls, lbl] = map[st] || map.nometer; return h("span", { class: "obadge " + cls }, lbl + (r.variance_pct != null ? " · " + (r.variance_pct > 0 ? "+" : "") + r.variance_pct + "%" : "")); };
      const rows = bills.map((b) => h("tr", {}, [
        h("td", {}, [h("span", { class: "vdot", style: { background: OPS_VCOL[b.vertical] || OPS_VCOL.other } }), esc(b.site || b.account || OPS_VLABEL[b.vertical] || "—")]),
        h("td", {}, (b.utility === "water" ? "💧 Water" : "⚡ Electricity")),
        h("td", {}, this._dstr(b.period_start) + "–" + this._dstr(b.period_end)),
        h("td", { class: "r" }, b.measured != null ? b.measured + " " + b.unit : "—"),
        h("td", { class: "r" }, b.billed_qty != null ? b.billed_qty + " " + b.unit : "—"),
        h("td", { class: "r", style: { fontWeight: 650 } }, this._money(b.amount)),
        h("td", {}, badge(b.recon || {}, b.unit)),
        h("td", { class: "r" }, h("button", { class: "obtn danger", onclick: () => this._del("bills", b.id) }, "✕")),
      ]));
      body.push(h("table", { class: "otab" }, [
        h("tr", {}, ["Site", "Utility", "Period", h("span", { class: "r" }, "Measured"), h("span", { class: "r" }, "Billed"), h("span", { class: "r" }, "Amount"), "Status", ""].map((t, i) => h("th", { class: (i === 3 || i === 4 || i === 5) ? "r" : "" }, t))),
        ...(rows.length ? rows : [h("tr", {}, h("td", { colspan: "8", style: { color: "var(--ms-ink2)", padding: "16px 10px" } }, "No bills yet — add one and link a meter to reconcile."))]),
      ]));
      body.push(h("div", { class: "onote" }, "Set a meter entity id and leave Measured blank to read consumption straight from the meter for the period. Over-billed → dispute; Under → expect arrears (estimate); a measured spike with no activity is a likely leak."));
      this._card(h("div", { class: "owrap" }, body));
    }
  }

  class OpsTasksCard extends OpsBase {
    getGridOptions() { return { columns: "full", rows: "auto", min_columns: 12 }; }
    _openAdd() { this._edit = "task"; this._draft = { vertical: "other", priority: "med", status: "todo" }; this._render(); }
    _saveTask() { const d = this._draft || {}; this._set("tasks", d.id, { title: d.title, vertical: d.vertical, site: d.site, assignee: d.assignee, due: d.due, priority: d.priority, status: d.status || "todo" }); }
    _cycle(t) { const nx = { todo: "doing", doing: "done", done: "todo" }[t.status || "todo"]; this._set("tasks", t.id, Object.assign({}, t, { status: nx })); }
    _render() {
      if (!this._ops) return; this._css = this._css_ops();
      const tasks = this._ops.tasks || [], body = [];
      body.push(h("div", { class: "orow", style: { marginBottom: "12px" } }, [
        h("div", {}, [h("p", { class: "ottl" }, "Tasks"), h("div", { class: "osub", style: { marginBottom: 0 } }, "One board across every vertical")]),
        h("div", { class: "ospacer" }), h("button", { class: "obtn primary", onclick: () => this._openAdd() }, "＋ New task"),
      ]));
      if (this._edit === "task") {
        body.push(h("div", { class: "oform" }, [
          h("div", { class: "ofrow" }, [this._inp("Task", "title", "text", { flex: "2 1 220px" }), this._inp("Assignee", "assignee")]),
          h("div", { class: "ofrow" }, [this._self("Vertical", "vertical", Object.keys(OPS_VLABEL).map((k) => [k, OPS_VLABEL[k]])),
            this._inp("Site", "site"), this._inp("Due", "due", "date"), this._self("Priority", "priority", [["high", "High"], ["med", "Medium"], ["low", "Low"]])]),
          h("div", { class: "ofrow", style: { marginBottom: 0 } }, [h("button", { class: "obtn primary", onclick: () => this._saveTask() }, "✓ Save"),
            h("button", { class: "obtn", onclick: () => { this._edit = null; this._draft = null; this._render(); } }, "Cancel")]),
        ]));
      }
      const lanes = [["todo", "To do"], ["doing", "In progress"], ["done", "Done"]];
      const prc = { high: "var(--ms-bad)", med: "var(--ms-warn)", low: "var(--ms-accent)" };
      body.push(h("div", { class: "olanes" }, lanes.map(([k, lbl]) => {
        const items = tasks.filter((t) => (t.status || "todo") === k);
        return h("div", { class: "olane" }, [
          h("div", { class: "olh" }, [lbl, h("span", { class: "c" }, String(items.length))]),
          ...items.map((t) => h("div", { class: "otk" }, [
            h("div", { class: "pr", style: { background: prc[t.priority] || prc.med } }),
            h("div", { style: { flex: 1 } }, [
              h("div", { class: "ott", onclick: () => this._cycle(t), title: "Click to advance status" }, [h("div", { class: "tt" }, esc(t.title))]),
              h("div", { class: "tm" }, [
                h("span", { class: "ochip", style: { background: "color-mix(in srgb," + (OPS_VCOL[t.vertical] || OPS_VCOL.other) + " 18%,transparent)", color: OPS_VCOL[t.vertical] || OPS_VCOL.other } }, OPS_VLABEL[t.vertical] || "—"),
                t.site ? esc(t.site) : null, t.due ? "· due " + this._dstr(t.due) : null, t.assignee ? "· " + esc(t.assignee) : null,
                t.source === "sensor" ? h("span", { class: "osrc" }, "sensor") : null,
                h("span", { class: "ospacer" }), h("button", { class: "obtn danger", onclick: () => this._del("tasks", t.id) }, "✕"),
              ]),
            ]),
          ])),
          items.length ? null : h("div", { style: { fontSize: "11px", color: "var(--ms-ink2)", padding: "4px 2px" } }, "—"),
        ]);
      })));
      body.push(h("div", { class: "onote" }, "Click a task to advance it (To do → In progress → Done). Sensor alerts can open a task automatically and close it when the reading clears."));
      this._card(h("div", { class: "owrap" }, body));
    }
  }

  // ================================================================ dynamic layout (packed ⇄ rows, with a toggle)
  // Wraps a page's sections (each a heading + its cards) and flows the heading+widget blocks into a responsive
  // masonry so equal-size widgets fill the width instead of each section taking a full-width row. A built-in toggle
  // switches between "Packed" (masonry) and "Rows" (single column, the classic layout); the choice persists per
  // dashboard in localStorage. Child cards are real HA cards, mounted via loadCardHelpers (with a fallback for our
  // own custom elements), created once and kept across toggles so their state and history survive.
  class DynamicLayoutCard extends HTMLElement {
    constructor() { super(); this.attachShadow({ mode: "open" }); this._helpers = null; this._built = false; this._blocks = []; }
    setConfig(cfg) {
      this._cfg = cfg || {};
      this._sections = (this._cfg.sections || []).filter((s) => s && (s.cards || s.card));
      this._min = Math.max(220, this._cfg.min_width || 380);
      let saved = null; try { saved = localStorage.getItem(this._key()); } catch (e) { /* private */ }
      this._mode = saved || this._cfg.default || "packed";
      this._built = false; this._blocks = [];
      this._ensureAndBuild();
    }
    _key() { return "msLayoutMode:" + (this._cfg.id || (this._sections || []).map((s) => s.heading || "").join("|").slice(0, 120)); }
    async _ensureAndBuild() {
      if (this._building) return; this._building = true;
      if (!this._helpers && window.loadCardHelpers) { try { this._helpers = await window.loadCardHelpers(); } catch (e) { /* ignore */ } }
      this._building = false;
      this._build();
    }
    _mk(cardCfg) {
      let el = null;
      try { if (this._helpers && this._helpers.createCardElement) el = this._helpers.createCardElement(cardCfg); } catch (e) { el = null; }
      if (!el) {                                            // fallback: our own custom elements don't need the helpers
        const t = (cardCfg && cardCfg.type) || "";
        if (t.indexOf("custom:") === 0 && customElements.get(t.slice(7))) {
          el = document.createElement(t.slice(7));
          try { el.setConfig(cardCfg); } catch (e) { /* card validates later */ }
        } else {
          el = document.createElement("div"); el.className = "dl-missing"; el.textContent = "";
        }
      }
      if (this._hass) { try { el.hass = this._hass; } catch (e) { /* not ready */ } }
      return el;
    }
    _build() {
      // create each block's child card elements once (cached); rebuild only when the config changed
      this._blocks = this._sections.map((s) => {
        const cards = s.cards ? s.cards : (s.card ? [s.card] : []);
        return { heading: s.heading, icon: s.icon, els: cards.map((c) => this._mk(c)) };
      });
      this._built = true;
      this._render();
    }
    set hass(hass) {
      this._hass = hass;
      for (const b of this._blocks) for (const el of b.els) { try { el.hass = hass; } catch (e) { /* not ready */ } }
      if (!this._built) this._ensureAndBuild();
    }
    _setMode(m) {
      this._mode = m; try { localStorage.setItem(this._key(), m); } catch (e) { /* private */ }
      this._render();
    }
    _render() {
      // A lone section (e.g. a top "At a glance" band) spans the full width instead of one narrow masonry column,
      // so the band's tiles sit in one row like the rest of the page — multicol only helps with 2+ sections.
      const packed = this._mode !== "rows" && this._blocks.length > 1;
      const style = document.createElement("style");
      style.textContent = `
        :host{display:block}
        .bar{display:flex;align-items:center;justify-content:flex-end;margin:0 0 12px}
        .seg{display:inline-flex;background:var(--ms-card,var(--card-background-color,#15181e));border:1px solid var(--ms-line,var(--divider-color,#262b34));border-radius:10px;padding:3px;gap:2px}
        .seg button{border:0;background:none;color:var(--ms-ink2,var(--secondary-text-color,#9aa3b2));font:600 12.5px system-ui;padding:6px 13px;border-radius:7px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
        .seg button.on{background:color-mix(in srgb,var(--ms-accent,var(--primary-color,#4aa3ff)) 22%,transparent);color:var(--ms-ink,var(--primary-text-color,#e7eaef))}
        .seg ha-icon{--mdc-icon-size:16px}
        .board.packed{column-width:${this._min}px;column-gap:16px}
        .board.packed .block{break-inside:avoid;margin:0 0 16px}
        .board.rows{display:flex;flex-direction:column;gap:16px}
        .board.rows .block{width:100%}
        .hdr{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:650;margin:0 0 9px;color:var(--ms-ink,var(--primary-text-color,#e7eaef))}
        .hdr ha-icon{--mdc-icon-size:19px;color:var(--ms-ink2,var(--secondary-text-color,#9aa3b2))}
        .block > *:not(.hdr){display:block;margin-bottom:10px}
      `;
      const bar = document.createElement("div"); bar.className = "bar";
      const seg = document.createElement("div"); seg.className = "seg";
      for (const [m, label, icon] of [["packed", "Packed", "mdi:view-grid-outline"], ["rows", "Rows", "mdi:view-agenda-outline"]]) {
        const b = document.createElement("button");
        b.className = (m === this._mode) ? "on" : "";
        const ic = document.createElement("ha-icon"); ic.setAttribute("icon", icon);
        b.appendChild(ic); b.appendChild(document.createTextNode(label));
        b.addEventListener("click", () => this._setMode(m));
        seg.appendChild(b);
      }
      bar.appendChild(seg);
      const board = document.createElement("div"); board.className = "board " + (packed ? "packed" : "rows");
      for (const blk of this._blocks) {
        const wrap = document.createElement("div"); wrap.className = "block";
        if (blk.heading) {
          const hd = document.createElement("div"); hd.className = "hdr";
          if (blk.icon) { const ic = document.createElement("ha-icon"); ic.setAttribute("icon", blk.icon); hd.appendChild(ic); }
          hd.appendChild(document.createTextNode(blk.heading));
          wrap.appendChild(hd);
        }
        for (const el of blk.els) wrap.appendChild(el);
        board.appendChild(wrap);
      }
      const showBar = this._cfg.show_toggle !== false && this._blocks.length > 1;   // no Packed/Rows toggle for a lone band
      this.shadowRoot.replaceChildren(...(showBar ? [style, bar, board] : [style, board]));
    }
    getCardSize() { return 12; }
    getGridOptions() { return { columns: "full", rows: "auto" }; }
  }

  // ---------------------------------------------------------------- DS3604 guest-call (flashing + buzzer) card
  // A wall-tablet / dashboard card that goes big and red and buzzes when a guest presses a DS3604 button,
  // until the host hits Reset. Scope it to one property's area, or leave unscoped for every property.
  class GuestCallCard extends Base {
    static getStubConfig() { return {}; }
    getCardSize() { return 2; }
    _displays() {
      const S = (this._hass && this._hass.states) || {}, cfg = this._cfg || {};
      const areas = cfg.area ? String(cfg.area).split(",").map((x) => x.trim()).filter(Boolean) : null;
      const out = [];
      for (const d of byRole(S, "display")) {
        const a = d.attributes;
        if (areas && !areas.some((x) => areaEq(a.area, x))) continue;
        out.push(a);
      }
      return out;
    }
    _pending() { return this._displays().filter((a) => a.guest_call_pending && a.guest_call_at); }
    _watch() { return this._hass ? byRole(this._hass.states, "display").map((s) => s.entity_id || s.attributes.device) : null; }
    _sig() {
      if (!this._hass) return null;
      return byRole(this._hass.states, "display").map((s) => (s.attributes.device) + ":" + (s.attributes.guest_call_pending ? s.attributes.guest_call_at : "0")).join("|");
    }
    connectedCallback() { this._render(); }
    disconnectedCallback() { this._stopBuzz(); }
    // --- browser buzzer (WebAudio) ---
    _unlockAudio() {
      try {
        if (!this._actx) this._actx = new (window.AudioContext || window.webkitAudioContext)();
        if (this._actx.state === "suspended") this._actx.resume();
      } catch (e) { /* no audio */ }
      this._render();
    }
    _beep() {
      if (this._muted || !this._actx || this._actx.state !== "running") return;
      try {
        const t = this._actx.currentTime, o = this._actx.createOscillator(), g = this._actx.createGain();
        o.type = "square"; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(660, t + 0.18);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        o.connect(g); g.connect(this._actx.destination); o.start(t); o.stop(t + 0.36);
      } catch (e) { /* */ }
    }
    _startBuzz() { if (this._buzz) return; this._beep(); this._buzz = setInterval(() => this._beep(), 1300); }
    _stopBuzz() { if (this._buzz) { clearInterval(this._buzz); this._buzz = null; } }
    async _reset(areas) {
      this._unlockAudio();   // a tap also unlocks audio for next time
      for (const a of areas) { try { await this._hass.callWS({ type: "milesight_lorawan/rental/ack_display", area: a }); } catch (e) { /* */ } }
      const S = (this._hass && this._hass.states) || {};
      for (const id in S) { const at = S[id].attributes; if (at && at.milesight_role === "display" && areas.some((x) => areaEq(at.area, x))) at.guest_call_pending = false; }
      this._render();
    }
    _fmtWhen(ts) { try { return new Date(ts * 1000).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
    _render() {
      if (!this._hass) return;
      this._css = `
        .gc{display:flex;flex-direction:column;gap:10px}
        @keyframes gcflash{0%,100%{background:color-mix(in srgb,var(--ms-bad) 26%,transparent)}50%{background:color-mix(in srgb,var(--ms-bad) 7%,transparent)}}
        .gcrow{display:flex;align-items:center;gap:14px;border:2px solid var(--ms-bad);border-radius:14px;padding:16px 18px;animation:gcflash 1s ease-in-out infinite}
        .gcrow ha-icon{--mdc-icon-size:30px;color:var(--ms-bad);flex:0 0 auto}
        .gct{font-size:17px;font-weight:780;color:var(--ms-ink)}.gcs{font-size:12.5px;color:var(--ms-ink2);margin-top:2px}
        .gcsp{flex:1 1 auto}
        .gcbtn{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:13px;font-weight:650;color:#fff;background:var(--ms-bad);border:none;border-radius:10px;padding:10px 16px;cursor:pointer}
        .gcbtn ha-icon{--mdc-icon-size:17px;color:#fff}.gcbtn:hover{filter:brightness(1.08)}
        .gcidle{display:flex;align-items:center;gap:10px;color:var(--ms-ink2);font-size:13px;padding:14px 16px;border:1px solid var(--ms-line);border-radius:12px}
        .gcidle ha-icon{--mdc-icon-size:18px;color:var(--ms-good)}
        .gctools{display:flex;align-items:center;gap:8px;justify-content:flex-end}
        .gcmute{display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:11.5px;color:var(--ms-ink2);background:none;border:1px solid var(--ms-line);border-radius:8px;padding:5px 10px;cursor:pointer}
        .gcmute ha-icon{--mdc-icon-size:14px}
        .gctitle{font-size:13px;font-weight:650;color:var(--ms-ink);margin-bottom:2px}
      `;
      const cfg = this._cfg || {};
      const pend = this._pending();
      // buzzer on while something's pending (and not muted + audio unlocked)
      if (pend.length && !this._muted && this._actx && this._actx.state === "running") this._startBuzz(); else this._stopBuzz();
      const audioReady = !!(this._actx && this._actx.state === "running");
      const kids = [];
      if (cfg.title !== false) kids.push(h("div", { class: "gctitle" }, esc(cfg.title || "Guest call")));
      if (!pend.length) {
        kids.push(h("div", { class: "gcidle" }, [h("ha-icon", { icon: "mdi:bell-outline" }), "No active calls — the button is quiet."]));
      } else {
        for (const a of pend) {
          const areas = a.area ? [a.area] : [];
          kids.push(h("div", { class: "gcrow" }, [
            h("ha-icon", { icon: "mdi:bell-ring" }),
            h("div", { style: { minWidth: "0", flex: "1 1 auto" } }, [
              h("div", { class: "gct" }, esc((a.area || a.device || "Guest") + " — guest is calling")),
              h("div", { class: "gcs" }, esc(this._fmtWhen(a.guest_call_at))),
            ]),
            h("button", { class: "gcbtn", onclick: () => this._reset(areas) }, [h("ha-icon", { icon: "mdi:bell-check" }), "Reset"]),
          ]));
        }
      }
      // sound controls: enable (first gesture unlocks audio) + mute toggle
      const tools = [];
      if (!audioReady) tools.push(h("button", { class: "gcmute", onclick: () => this._unlockAudio() }, [h("ha-icon", { icon: "mdi:volume-high" }), "Enable sound"]));
      else tools.push(h("button", { class: "gcmute", onclick: () => { this._muted = !this._muted; this._render(); } }, [h("ha-icon", { icon: this._muted ? "mdi:volume-off" : "mdi:volume-high" }), this._muted ? "Muted" : "Sound on"]));
      kids.push(h("div", { class: "gctools" }, tools));
      this._card(h("div", { class: "gc" }, kids));
    }
  }

  // ---------------------------------------------------------------- register
  const GW_TAG = "milesight-gateway-card", DEV_TAG = "milesight-device-card",
        MINI_TAG = "milesight-trend-card", TLINE_TAG = "milesight-trendline-card",
        TGRID_TAG = "milesight-trendline-grid-card", MTREND_TAG = "milesight-multitrend-card",
        RTABLE_TAG = "milesight-readings-table-card",
        LVL_TAG = "milesight-level-card", TBL_TAG = "milesight-table-card",
        GAUGE_TAG = "milesight-gauge-card", PANEL_TAG = "milesight-device-panel", HEADER_TAG = "milesight-page-header",
        ONBOARD_TAG = "milesight-onboarding", ALERTS_TAG = "milesight-alerts-card",
        COLDLOG_TAG = "milesight-coldlog-card", ALSUM_TAG = "milesight-alert-summary-card",
        BAND_TAG = "milesight-status-band", DOMAIN_TAG = "milesight-domain-card",
        ALBAND_TAG = "milesight-alerts-band", ESC_TAG = "milesight-escalation-card",
        MAINS_TAG = "milesight-mains-card", LOADSUM_TAG = "milesight-load-summary-card",
        FLEET_TAG = "milesight-fleet-band", CCBAND_TAG = "milesight-coldchain-band",
        BLDBAND_TAG = "milesight-building-band", AIR_TAG = "milesight-air-card",
        RETAIL_TAG = "milesight-retail-band", FOOTFALL_TAG = "milesight-footfall-card", ZONES_TAG = "milesight-zones-card",
        TANKBAND_TAG = "milesight-tank-band", TANKSUPPLY_TAG = "milesight-tank-supply-card",
        TROUGH_TAG = "milesight-trough-card", FLOOD_TAG = "milesight-flood-card", FENCE_TAG = "milesight-fence-card",
        WASHBAND_TAG = "milesight-washroom-band", WASHROOM_TAG = "milesight-washroom-card",
        COMPLIANCE_TAG = "milesight-compliance-card",
        REPORTS_TAG = "milesight-reports-card",
        COSTS_TAG = "milesight-running-costs-card", COSTSTRIP_TAG = "milesight-cost-strip-card",
        RECIPES_TAG = "milesight-recipes-card", RECIPESTRIP_TAG = "milesight-recipe-strip-card",
        ATTENTION_TAG = "milesight-attention-card", SYSTEMS_TAG = "milesight-systems-card",
        GATEWAYS_TAG = "milesight-gateways-card", JOBS_TAG = "milesight-jobs-card",
        TEAM_TAG = "milesight-team-card",
        VIBRATION_TAG = "milesight-vibration-card",
        WEATHER_TAG = "milesight-weather-card",
        LEVELMODEL_TAG = "milesight-level-model-card",
        SOIL_TAG = "milesight-soil-card",
        LIQLEVEL_TAG = "milesight-liquid-level-card",
        AIRQ_TAG = "milesight-air-quality-card",
        ENVMON_TAG = "milesight-environment-card",
        ENERGY_TAG = "milesight-energy-card",
        THERMOSTAT_TAG = "milesight-climate-card",
        COOPCTL_TAG = "milesight-coop-control-card",
        DOORPANEL_TAG = "milesight-door-card",
        GAS_TAG = "milesight-gas-card",
        GASDET_TAG = "milesight-gas-detector-card",
        SOUND_TAG = "milesight-sound-card",
        LIGHT_TAG = "milesight-light-card",
        SPACES_TAG = "milesight-spaces-card",
        COUNTER_TAG = "milesight-people-counter-card",
        FALL_TAG = "milesight-fall-card",
        WORKPLACE_TAG = "milesight-workplace-card",
        OCCUPANCY_TAG = "milesight-occupancy-card",
        CONTROLLER_TAG = "milesight-controller-card",
        UCSENSOR_TAG = "milesight-controller-sensors-card",
        VALVE_TAG = "milesight-valve-card",
        EMREAD_TAG = "milesight-em-reading-card",
        GROWTH_TAG = "milesight-growth-card",
        INSIGHTS_TAG = "milesight-insights-card",
        PROPERTY_TAG = "milesight-property-card",
        GUESTCALL_TAG = "milesight-guest-call-card",
        OPSSUM_TAG = "milesight-ops-summary-card",
        OPSLEDGER_TAG = "milesight-ops-ledger-card",
        OPSUTIL_TAG = "milesight-ops-utilities-card",
        OPSTASKS_TAG = "milesight-ops-tasks-card",
        LAYOUT_TAG = "milesight-dynamic-layout",
        TEMPPROBE_TAG = "milesight-temp-probe-card",
        SCENE_TAG = "milesight-scene-card",
        DISPLAY_TAG = "milesight-display-card",
        TRACKER_TAG = "milesight-tracker-card",
        SUPPLIES_TAG = "milesight-supplies-card",
        PRESENCE_TAG = "milesight-presence-card",
        CHAT_TAG = "milesight-chat-card";
  const defs = [
    [GW_TAG, GatewayCard, "Milesight Gateway", "Gateway health: online, packets, connection, location, clock"],
    [DEV_TAG, DeviceCard, "Milesight Device", "Device status: battery ring, signal bars, last-seen, headline reading + sparkline"],
    [MINI_TAG, TrendCard, "Milesight Trend", "Self-contained mini trend chart for any sensor"],
    [TLINE_TAG, TrendlineCard, "Milesight Trendline", "Daily trendline that flashes over a threshold, with the day's min/max and the time each happened"],
    [TGRID_TAG, TrendlineGridCard, "Milesight Trendline Grid", "A self-discovering grid of trendlines — one per tank, fridge/freezer or CO₂ sensor"],
    [MTREND_TAG, MultiTrendCard, "Milesight Multi-trend", "Several properties on one chart, each auto-scaled, with a live legend"],
    [RTABLE_TAG, ReadingsTableCard, "Milesight Readings Log", "A time-aligned table of recent readings across several properties"],
    [LVL_TAG, LevelCard, "Milesight Level", "Animated tank / silo / dam / bin fill, by purpose"],
    [TBL_TAG, TableCard, "Milesight Table", "Device/status table that faintly highlights rows and cells with issues"],
    [GAUGE_TAG, GaugeCard, "Milesight Gauge", "Animated gauge for any value — arc, half, ring or bar, switchable live"],
    [PANEL_TAG, DevicePanel, "Milesight Device Page", "A per-device page laid out by device type (tank/climate/air/pump)"],
    [HEADER_TAG, PageHeader, "Milesight Page Header", "A page masthead: site, title, subtitle and a live health strip"],
    [ONBOARD_TAG, OnboardingCard, "Milesight Onboarding", "First-run setup checklist that ticks itself off and hides once set up"],
    [ALERTS_TAG, AlertsCard, "Milesight Alerts", "Open alerts with acknowledge / snooze and who is on call"],
    [COLDLOG_TAG, ColdLogCard, "Milesight Cold-chain Log", "Per-unit day strip of fridge/freezer min/max and excursions"],
    [ALSUM_TAG, AlertSummaryCard, "Milesight Alert Summary", "Last 7 days: how many alerts, ack time, noisiest sources"],
    [ALBAND_TAG, AlertsBand, "Milesight Alerts Band", "Alerts tiles: open now, escalated, acknowledged, avg ack, on call"],
    [ESC_TAG, EscalationCard, "Milesight Escalation", "Who's on call, escalation chain, quiet hours and notify channels"],
    [BAND_TAG, StatusBand, "Milesight Status Band", "Command-center tiles: alerts, health, gateways, devices, power"],
    [DOMAIN_TAG, DomainCard, "Milesight Domain Summary", "One operational domain at a glance, links to its dashboard"],
    [MAINS_TAG, MainsCard, "Milesight Mains Board", "Mains power: live/outage, phase currents, imbalance, total load"],
    [LOADSUM_TAG, LoadSummaryCard, "Milesight Load Summary", "Demand now, running loads and the top consumers"],
    [FLEET_TAG, FleetBand, "Milesight Fleet Band", "Fleet health tiles: online, batteries, offline, signal, firmware"],
    [CCBAND_TAG, ColdChainBand, "Milesight Cold-chain Band", "Cold-chain tiles: in range, excursions, 7-day, compressors, doors"],
    [BLDBAND_TAG, BuildingBand, "Milesight Building Band", "Building tiles: comfort, air quality, people, CO₂, temperature"],
    [AIR_TAG, AirCard, "Milesight Air Quality", "Site-wide average CO₂ / PM2.5 / TVOC / humidity as gauges"],
    [RETAIL_TAG, RetailBand, "Milesight Retail Band", "Retail tiles: people in today, in store now, dwell, staff, fridge compliance"],
    [FOOTFALL_TAG, FootfallCard, "Milesight Footfall", "Hourly in/out footfall chart with net-in-store line and entrances table"],
    [ZONES_TAG, ZonesCard, "Milesight Retail Zones", "Per-zone customer dwell and staff-counter coverage"],
    [TANKBAND_TAG, TankBand, "Milesight Tank Band", "Water/tank tiles: total stored, lowest, needs refill, days of supply, leaks"],
    [TANKSUPPLY_TAG, TankSupplyCard, "Milesight Tank Supply", "Days-of-supply bars and recent refills"],
    [TROUGH_TAG, TroughCard, "Milesight Water Troughs", "Animal drinking troughs: empty / full from a float switch"],
    [FLOOD_TAG, FloodCard, "Milesight Flood Warning", "Flood / drain / river level with rate of rise and a danger line"],
    [FENCE_TAG, FenceCard, "Milesight Electric Fence", "Perimeter electric fences: energized / fault from an energizer monitor"],
    [WASHBAND_TAG, WashroomBand, "Milesight Washroom Band", "Washroom tiles: need cleaning, low supplies, odour, alerts, occupied"],
    [WASHROOM_TAG, WashroomCard, "Milesight Washrooms", "One card per restroom: cleanliness, supplies, traffic, air, events"],
    [COMPLIANCE_TAG, ComplianceCard, "Milesight Compliance", "Time in range, PDF reports, corrective actions and recent reports"],
    [REPORTS_TAG, ReportsCard, "Milesight Reports", "Reporting hub: generate cold-chain, device-health and more reports; browse the report library"],
    [COSTS_TAG, RunningCostsCard, "Milesight Running Costs", "Spend today/month/projected with a live ticker and a cost leaderboard, from your tariffs"],
    [COSTSTRIP_TAG, CostStripCard, "Milesight Cost Strip", "A small water / diesel / feed cost-today strip for a page other than Energy"],
    [RECIPES_TAG, RecipesCard, "Milesight Rules", "Plain-language automations: browse, toggle, tune and add rules"],
    [RECIPESTRIP_TAG, RecipeStripCard, "Milesight Rule Strip", "A compact per-domain rule strip with toggles for a dashboard"],
    [ATTENTION_TAG, AttentionCard, "Milesight Needs Attention", "Open alerts, most severe first — collapses when all-clear (for the Overview)"],
    [SYSTEMS_TAG, SystemsCard, "Milesight Systems", "Every system the site has as equal-size panels — the Overview single pane of glass"],
    [GATEWAYS_TAG, GatewaysCard, "Milesight Gateway", "The gateway(s): live status, click-through to the device page, and a settings button"],
    [JOBS_TAG, JobsCard, "Milesight Jobs", "Plan → assign → record: a jobs board; sensor alerts raise jobs that close when the reading clears"],
    [TEAM_TAG, TeamCard, "Milesight Team", "Workers & clock-in from the mobile app; off-site clock-ins are blocked and recorded; timesheets"],
    [VIBRATION_TAG, VibrationCard, "Milesight Vibration", "WTVB01-485 condition monitoring: ISO 10816 velocity verdict, per-axis velocity, displacement and frequency"],
    [WEATHER_TAG, WeatherCard, "Milesight Weather", "Ecowitt WS90 weather station: temperature, wind compass, rain, pressure trend, UV and light — with wind / gust / temp limits that colour & animate the card and can turn on a siren or relay"],
    [LEVELMODEL_TAG, LevelModelCard, "Milesight Level Model", "A 2D cutaway model of each level sensor — tank, silo, dam, storm drain or waste bin — filled to the live level"],
    [SOIL_TAG, SoilCard, "Milesight Soil", "CWT 7-in-1 soil probe: moisture, temperature, pH, conductivity and N·P·K, with values flagged high/low"],
    [LIQLEVEL_TAG, LiquidLevelCard, "Milesight Liquid Level", "WoMaster WS101LL liquid level: a filled shaft with mm and % of range, plus a trend"],
    [AIRQ_TAG, AMAirCard, "Milesight Air Quality", "AM air monitor: a chip per property (CO₂, PM, TVOC, HCHO …); click one to drive the trend line"],
    [ENVMON_TAG, EnvMonitorCard, "Milesight Environment", "Temp / humidity / door / leak / motion sensor: numeric chips drive the trend, door/leak/motion show status"],
    [ENERGY_TAG, EnergyCard, "Milesight Energy", "CT clamp: phase currents (L1/L2/L3) as chips that drive the trend, total current, estimated power and imbalance"],
    [THERMOSTAT_TAG, ThermostatCard, "Milesight Climate", "WT thermostat control: current temp, −/+ setpoint, mode and fan chips, valve opening and a temperature trend"],
    [COOPCTL_TAG, CoopControlCard, "Milesight Coop Controls", "Coop lights by daylight + heater by temperature: pick the relays and sensors, set the thresholds, the gateway switches them"],
    [DOORPANEL_TAG, DoorPanelCard, "Milesight Door", "Door / leak contacts: live state, how long open, today's count and longest open — by area or purpose"],
    [GAS_TAG, GasCard, "Milesight Gas & Vape", "GS301 odour / GS601 vape: numeric chips drive the trend, odour / vape show status"],
    [GASDET_TAG, GasDetectorCard, "Milesight Gas Detector", "GS101 gas-leak detector: safe / gas-detected, shut-off valve + relay control, sensor life and events"],
    [SOUND_TAG, SoundCard, "Milesight Sound", "WS302 sound level with a learned baseline and continuous water-flow / 'left running' detection"],
    [LIGHT_TAG, LightControlCard, "Milesight Lights", "WS558 / switch control: per-channel on/off toggles and all-on / all-off"],
    [SPACES_TAG, SpacesCard, "Milesight Spaces", "Occupancy / PIR-motion sensors as a list: busy / free, people count and utilisation"],
    [COUNTER_TAG, PeopleCounterCard, "Milesight People Counter", "VS people counter: inside now, in / out / net today, capacity and the day's occupancy trend"],
    [FALL_TAG, FallCard, "Milesight Fall Detection", "VS373 radar: presence (in bed / out of bed / fall), respiration, dwell and alarms"],
    [WORKPLACE_TAG, WorkplaceCard, "Milesight Room", "VS321 room sensor: occupancy headline, seat regions and temp / humidity / light chips that drive the trend"],
    [OCCUPANCY_TAG, OccupancyCard, "Milesight Occupancy", "VS desk / room / bathroom occupancy: a utilisation ring with live in-use / free time and sessions today"],
    [CONTROLLER_TAG, ControllerCard, "Milesight Controller", "UC I/O controller: digital inputs, relay-output toggles, PT100 / analog chips that drive a trend, counters and RS485"],
    [UCSENSOR_TAG, UCSensorCard, "Milesight Controller Readings", "UC300 / UC50x readings (no RS485): every PT100 / analog input and counter as a chip that drives the trend, with a digital I/O state strip"],
    [VALVE_TAG, ValveCard, "Milesight Valves", "UC valve controller: solenoid open / close with an open-for timer, motorised % opening dial and pipe pressure"],
    [EMREAD_TAG, EmReadingCard, "Milesight EM500 Reading", "EM500 single-reading sensor: light / pressure / temperature as a gauge, UDL / SWL level as a filled shaft, each with a trend"],
    [GROWTH_TAG, GrowthCard, "Milesight Growth", "Overhead EM500-UDL / EM400-MUD over a crop or flock: height (mount − distance), recent + lifetime growth rate, a height trend and a target projection"],
    [INSIGHTS_TAG, InsightsCard, "Milesight Insights", "An 'At a glance' KPI strip for an area: comfort, temp (+min/max), humidity, CO₂, ammonia, light, water, feed, growth and door — each coloured and self-hiding"],
    [PROPERTY_TAG, PropertyCard, "Milesight Property Monitor", "Short-stay / Airbnb property: stay-state (vacant→checked in→occupied→checked out→turnover), a party & smoking risk score, at-a-glance KPIs, and a guest-activity timeline — by area; unscoped shows every property"],
    [GUESTCALL_TAG, GuestCallCard, "Milesight Guest Call", "A wall-tablet alarm card: goes big red and buzzes when a guest presses a DS3604 button, until the host hits Reset — scope to one property's area or leave unscoped"],
    [OPSSUM_TAG, OpsSummaryCard, "Milesight Ops · Overview", "Ops Hub overview: spend this month, receipts to review, utility flags, open tasks, input VAT, and spend by vertical"],
    [OPSLEDGER_TAG, OpsLedgerCard, "Milesight Ops · Expenses", "Expense ledger with receipt scan/paste → parse → review, VAT and site/vertical cost centres"],
    [OPSUTIL_TAG, OpsUtilitiesCard, "Milesight Ops · Utilities", "Water & electricity bills reconciled against measured meter consumption — over-billed / under-billed / matched"],
    [OPSTASKS_TAG, OpsTasksCard, "Milesight Ops · Tasks", "A cross-vertical to-do board: add tasks, advance status, per vertical/site"],
    [LAYOUT_TAG, DynamicLayoutCard, "Milesight Dynamic Layout", "Flows a page's sections (heading + widget) into a space-filling masonry with a Packed ⇄ Rows toggle that persists per dashboard"],
    [TEMPPROBE_TAG, TempProbeCard, "Milesight Temperature Probe", "TS probe: temperature with alarm badge + threshold trend, humidity / door chips, dual probe for TS302, cold-chain tilt / light"],
    [SCENE_TAG, SceneCard, "Milesight Scene Buttons", "WS101 / WS136 / WS156 buttons: each button's last press and today's count, and an editor to run a scene / script on short / double / long press"],
    [DISPLAY_TAG, DisplayCard, "Milesight Display", "DS3604 e-ink composer: template 1/2 tabs, editable text + QR blocks, a live preview and Send / Refresh / Beep"],
    [TRACKER_TAG, TrackerCard, "Milesight Asset Tracker", "AT101 GNSS / Wi-Fi tracker: a live OpenStreetMap view, moving / geofence status, distance travelled and tamper / tilt / temperature"],
    [SUPPLIES_TAG, SuppliesCard, "Milesight Supplies", "WS201 dispensers: a roll filled to what's left, % remaining, low / out badge, days-to-empty and last refill"],
    [PRESENCE_TAG, PresenceCard, "Milesight Presence", "WS202 PIR + light sensors: motion active / clear with how long, a bright / dim day badge, today's triggers and battery"],
    [CHAT_TAG, ChatCard, "Milesight Team Chat", "In-app team messaging: Site + topic channels and Alerts / Jobs threads, live, with optional push to phones"],
  ];
  window.customCards = window.customCards || [];
  for (const [tag, cls, name, desc] of defs) {
    const editorTag = tag + "-editor";
    if (!customElements.get(editorTag)) {
      customElements.define(editorTag, class extends CardEditor { constructor() { super(); this._schema = EDITORS[tag]; } });
    }
    cls.getConfigElement = () => document.createElement(editorTag);
    if (!customElements.get(tag)) customElements.define(tag, cls);
    window.customCards.push({ type: tag, name, description: desc, preview: true, documentationURL: "https://github.com/Juanko984/milesight-lorawan-ha" });
  }
  // eslint-disable-next-line no-console
  console.info("%cMilesight LoRaWAN cards loaded", "color:#1e88e5;font-weight:600");

  // expose the pure, DOM-free brains for the Property card so they can be unit-tested (tests/cards/property.test.cjs)
  try { window.__milesightTest = Object.assign(window.__milesightTest || {}, { msStayState, msPartyRisk, msDur }); } catch (e) { /* no window */ }

  // --- sidebar unread badge: this module loads on every page, so it can badge the "Team chat" panel item.
  (function chatSidebarBadge() {
    if (window.__msChatBadge) return; window.__msChatBadge = true;
    let total = 0, sub = null, busy = false;
    const hass = () => { try { return document.querySelector("home-assistant").hass; } catch (e) { return null; } };

    // ---- new-message alerts: a chime + a floating toast, unless the chat is open on that channel ----
    let _ac = null;
    const muted = () => { try { return localStorage.getItem("ms-chat-notify") === "off"; } catch (e) { return false; } };
    function ensureAC() { if (!_ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) _ac = new C(); } return _ac; }
    function prime() { try { const a = ensureAC(); if (a && a.state === "suspended") a.resume(); } catch (e) { /* */ } }
    window.addEventListener("pointerdown", prime, true);
    window.addEventListener("keydown", prime, true);
    function chime() {
      try {
        const a = ensureAC(); if (!a) return;
        if (a.state === "suspended") a.resume();
        const t0 = a.currentTime;
        [[880, 0], [1245, 0.11]].forEach(([f, dt]) => {       // a soft two-note rise (A5 → D#6)
          const o = a.createOscillator(), g = a.createGain();
          o.type = "sine"; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t0 + dt);
          g.gain.exponentialRampToValueAtTime(0.16, t0 + dt + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.3);
          o.connect(g).connect(a.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.32);
        });
      } catch (e) { /* audio blocked until a user gesture */ }
    }
    function toastStyle() {
      if (document.getElementById("ms-toast-style")) return;
      const s = document.createElement("style"); s.id = "ms-toast-style";
      s.textContent = `
        #ms-toast-host{position:fixed;right:16px;bottom:16px;z-index:2147483000;display:flex;flex-direction:column;gap:10px;max-width:360px;pointer-events:none}
        .ms-toast{pointer-events:auto;display:flex;gap:11px;align-items:flex-start;background:var(--card-background-color,#1c2229);color:var(--primary-text-color,#e8eef2);border:1px solid var(--divider-color,rgba(255,255,255,.12));border-radius:13px;padding:12px 13px;box-shadow:0 12px 34px rgba(0,0,0,.4);cursor:pointer;font-family:var(--paper-font-body1_-_font-family,Roboto,system-ui,sans-serif);animation:mstin .18s ease-out;max-width:360px}
        .ms-toast:hover{border-color:var(--primary-color,#1e88e5)}
        @keyframes mstin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        .ms-toast .ic{flex:0 0 auto;width:30px;height:30px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--primary-color,#1e88e5) 20%,transparent);color:var(--primary-color,#1e88e5)}
        .ms-toast .ic ha-icon{--mdc-icon-size:18px}
        .ms-toast .bd{min-width:0;flex:1}
        .ms-toast .tt{font-size:13px;font-weight:650;line-height:1.2;margin-bottom:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .ms-toast .bodytxt{font-size:12.5px;color:var(--secondary-text-color,#9aa6b0);line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        .ms-toast .cl{flex:0 0 auto;color:var(--secondary-text-color,#9aa6b0);font-size:16px;line-height:1;padding:0 2px;background:none;border:0;cursor:pointer}`;
      (document.head || document.documentElement).appendChild(s);
    }
    function openChat(channel) {
      try { history.pushState(null, "", "/milesight-chat" + (channel ? "?channel=" + encodeURIComponent(channel) : ""));
        window.dispatchEvent(new Event("location-changed")); } catch (e) { /* */ }
    }
    function toast(channel, title, body) {
      try {
        toastStyle();
        let host = document.getElementById("ms-toast-host");
        if (!host) { host = document.createElement("div"); host.id = "ms-toast-host"; document.body.appendChild(host); }
        const el = document.createElement("div"); el.className = "ms-toast";
        const ic = document.createElement("div"); ic.className = "ic"; ic.innerHTML = '<ha-icon icon="mdi:chat-outline"></ha-icon>';
        const bd = document.createElement("div"); bd.className = "bd";
        const tt = document.createElement("div"); tt.className = "tt"; tt.textContent = title;
        const bx = document.createElement("div"); bx.className = "bodytxt"; bx.textContent = body;
        bd.appendChild(tt); bd.appendChild(bx);
        const cl = document.createElement("button"); cl.className = "cl"; cl.textContent = "✕";
        const close = () => { try { el.remove(); } catch (e) { /* */ } };
        cl.onclick = (e) => { e.stopPropagation(); close(); };
        el.onclick = () => { openChat(channel); close(); };
        el.appendChild(ic); el.appendChild(bd); el.appendChild(cl);
        host.appendChild(el);
        while (host.children.length > 4) host.removeChild(host.firstChild);
        setTimeout(close, 7000);
      } catch (e) { /* DOM not ready */ }
    }
    function preview(m) { return m.text || (m.image ? "📷 Photo" : m.loc ? "📍 Location" : ""); }
    function osNotify(channel, title, body) {              // a persistent OS notification (survives a backgrounded tab)
      try {
        if (!("Notification" in window) || Notification.permission !== "granted") return;
        const n = new Notification(title, { body: body, tag: "ms-chat-" + channel, renotify: true });
        n.onclick = function () { try { window.focus(); } catch (e) { /* */ } openChat(channel); try { n.close(); } catch (e) { /* */ } };
      } catch (e) { /* */ }
    }
    function primeNotify() {                               // ask once, on a real user gesture, unless muted
      try { if (!muted() && window.Notification && Notification.permission === "default") Notification.requestPermission(); } catch (e) { /* */ }
      window.removeEventListener("pointerdown", primeNotify, true);
    }
    window.addEventListener("pointerdown", primeNotify, true);
    function notify(ev, h) {
      if (!ev || !ev.message || !h || muted()) return;
      const m = ev.message, me = h.user && h.user.id;
      if (m.user_id && me && m.user_id === me) return;        // my own message
      const act = window.__msChat, visible = document.visibilityState === "visible";
      if (act && act.open && act.channel === ev.channel && visible) return;   // silent while watching this very channel
      const chan = (ev.channel_meta && ev.channel_meta.title) || "Team chat";
      const title = (m.kind === "sys" || !m.author) ? chan : (m.author + " · " + chan);
      const body = preview(m);
      if (visible) { chime(); toast(ev.channel, title, body); }   // in-page toast + chime when you're looking
      osNotify(ev.channel, title, body);                          // and a durable OS notification either way
    }
    function link() {
      try {
        const ha = document.querySelector("home-assistant");
        const main = ha && ha.shadowRoot && ha.shadowRoot.querySelector("home-assistant-main");
        const sb = main && main.shadowRoot && main.shadowRoot.querySelector("ha-sidebar");
        return sb && sb.shadowRoot && sb.shadowRoot.querySelector('a[href="/milesight-chat"]');
      } catch (e) { return null; }
    }
    function paint() {
      const a = link(); if (!a) return;
      let b = a.querySelector(".ms-chat-badge");
      if (total > 0) {
        if (!b) { b = document.createElement("span"); b.className = "ms-chat-badge";
          b.style.cssText = "margin-left:auto;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--primary-color,#1e88e5);color:#fff;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center";
          a.appendChild(b); }
        b.textContent = total > 99 ? "99+" : String(total); b.style.display = "";
      } else if (b) { b.style.display = "none"; }
    }
    async function refresh(h) {
      if (busy) return; busy = true;
      try { const r = await h.connection.sendMessagePromise({ type: "milesight_lorawan/chat/list" });
        total = (r.channels || []).reduce((s, c) => s + (c.unread || 0), 0)
              + (r.dms || []).reduce((s, c) => s + (c.unread || 0), 0); paint(); }
      catch (e) { /* no messaging on this instance */ } finally { busy = false; }
    }
    async function connect() {
      const h = hass(); if (!h || !h.connection || sub) { return; }
      try {
        await refresh(h);
        sub = await h.connection.subscribeMessage((ev) => { const hh = hass(); if (hh) { refresh(hh); notify(ev, hh); } },
          { type: "milesight_lorawan/chat/subscribe" });
      } catch (e) { /* not available; try again later */ }
    }
    setInterval(() => { connect(); paint(); }, 5000);
    setTimeout(connect, 1500);
  })();
})();
