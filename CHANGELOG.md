# Changelog

All notable changes to this integration. Versions follow the GitHub releases / HACS updates.

## 0.209.0
- **Alert audit — every device alert checked against purpose.** Following the WS302 fix, all device alerts were
  reviewed so none describe the wrong thing for how a device is fitted. The purpose-driven alerts (openings,
  cold chain, loads, bins, flood, buttons …) were already framed by purpose; the sensor alerts (air, weather,
  vibration, soil, temperature, supplies …) are worded neutrally and fire only for the sensor that produces them.
- **Temperature-probe and vibration alerts now route by purpose.** These two sensors can be fitted to very
  different things, so when the device carries a purpose their alert lands on that purpose's dashboard / escalation
  bucket (a rack-temperature probe on a Security purpose no longer pages the cold-chain rota). With no purpose set,
  the previous default category (cold chain / pumps) is unchanged.

## 0.208.0
- **Fix: a WS302's alert now matches its purpose.** A sound sensor fitted to a rental (or any "noise / nuisance"
  purpose) was raising "Water left running – check for a tap or cistern" — a washroom/flow message — when it
  detected a sustained loud period. It now raises "Noise / nuisance – possible party or disturbance" instead; the
  "water left running" wording is reserved for washroom/flow-purpose sensors. (The card already showed the right
  wording; this brings the alert and notification into line.)

## 0.207.0
- **The pop-up dialog + notify now cover every widget.** The weather card and the WS button-panel ("button
  actions") editor open in the same centred modal as the sensor widgets, and the weather card gained the same
  notify choice (persistent / on-call / any notify.<service>), fired by its controller on a crossing.
- **Soil & RS485 probes: a limit per reading.** The soil card's ⚙ panel now lists every reading the probe
  reports — moisture, temperature, conductivity, pH, N · P · K, salinity and TDS — each with its own limit, action
  and alert, instead of moisture alone. Each reading is published so its limit (and the `… limit` number entity)
  can watch it. (UC controllers / RS485 sensors already exposed all their channels.)
- **Fix:** a widget whose role had not yet reported a DevEUI could render its settings dialog open on load; the
  dialog now only appears when you open it.

## 0.206.0
- **The limit panel is now a pop-up dialog.** The ⚙ settings on every widget open in a centred modal ("Limits,
  actions & alerts") instead of pushing the card open — click the backdrop, Cancel, the × or press Esc to close.
- **Notify when a limit is crossed.** Alongside the turn-on action, each widget can now send an alert when a
  reading crosses: a **persistent notification** in Home Assistant, the **on-call person** (resolved live from the
  gateway's alert rota / primary target), or any specific **notify.<service>** (a phone app, e-mail, etc.). The
  controller fires it once on the crossing, with a message naming the device, reading and limit.

## 0.205.0
- **Fix: a device shows on the Washrooms dashboard only when it's allocated there.** A noise / vape / supplies /
  occupancy sensor was treated as a washroom device purely by model, so a WS302 fitted to a rental unit still
  appeared under the washroom noise card. Now a washroom-capable model that's been given a rental purpose is a
  rental device and drops off Washrooms (a device with the Toilet / washroom purpose still opts in, as before).
- **Washrooms cards are now scoped to washroom devices.** The supplies, odour & vape and sound cards previously
  listed every such device on the site regardless of where it was fitted; they now show only washroom-allocated
  ones. Cards can scope by dashboard membership with a new `tag:` option (e.g. `tag: washroom`), and each device's
  memberships ride along on its role so the scope works even for devices set up by area alone.
- **Washrooms dashboard gains an Occupancy section** (spaces + per-device occupancy), scoped to washroom sensors —
  so a VS330 or a WS203 fitted to a toilet shows its occupancy there, not only in the per-room summary. (Occupancy
  sensors already appear on the building Spaces/Occupancy cards once they report.)

## 0.204.0
- **Reading limits + actions now on every sensor widget.** The ⚙ limit panel reaches the rest of the device
  cards: energy / CT clamps (per-phase current), rooms (VS workplace sensors), UC controllers and UC analog
  sensors (PT100 / 4–20 mA / 0–10 V channels and pulse counters), soil moisture, crop & flock growth height,
  EM500 readings, liquid level and machine vibration. Fifteen card types in all now take a limit and action
  straight from the dashboard.
- Each limit still saves to the shared store, is enforced by the background controller, and is exposed as a
  `… limit` number entity the *"reading over a widget limit"* blueprint follows — so changing it on the widget
  retargets the automation, no YAML. Multi-reading cards (energy phases, controller channels) get one row per
  reading; single-reading cards (growth, level, vibration, soil moisture) get one. A crossed reading turns red.

## 0.203.0
- **Reading limits + actions on every core sensor widget.** The ⚙ limit panel that the weather card pioneered is
  now on the environment, air-quality, gas & vape, sound/noise, tank & level and cold-chain (temperature-probe)
  cards. For each reading you set a limit (over / under) and, optionally, an entity to switch on when it's crossed
  (a siren, relay or light), with a shared auto-off that turns it back off when the reading clears. A crossed
  reading pulses red on the card.
- **The limits your automations follow come straight from the widget.** Each limit is saved to a shared store, is
  enforced by a background controller (with hysteresis so it doesn't chatter), **and** is exposed as a `… limit`
  number entity. A new blueprint — *"reading over a widget limit"* — references that number entity, so changing the
  limit on the dashboard updates the automation automatically, with no YAML to edit.
- Backend: generic `DeviceLimitStore` + `DeviceLimitController`, `device_limits/get|set` WebSocket commands, and a
  per-reading number entity created on demand. Covered by new pure, stubbed-store and card-render tests.

## 0.202.0
- **Fix: "Air quality now" cards cut off on mobile.** The air-quality trend cards (CO₂ / PM2.5 / PM10 / TVOC /
  humidity) were forced into two columns on phones, so the right-hand card overflowed off-screen. They now use a
  responsive grid that drops to a single full-width column on narrow screens and fans out to several columns on
  wider ones.

## 0.201.0
- **Weather card: pressure, UV and light limits + an interactive trend.**
  - The ⚙ limits panel now also covers **pressure (under)**, **UV (over)** and **light / lux (over)** — each
    colours and pulses its tile when crossed, and can turn on a siren / relay / light (with auto-off), exactly
    like the wind/gust/temp limits. (Lux is edited in klx.)
  - **Click any property to chart it** — tap the temperature, wind, rain, pressure, UV or light tile and the
    embedded trendline re-points to that reading (today / 24 h / 7 d, with min/max and a hover tooltip), the same
    way the AM air-quality card works. Each WS90 property is resolved to its own sensor so it has real history.
- *Placement reminder:* the weather card appears on both the Building and Farm dashboards (it finds the WS90
  wherever it is — in your case the Chicken Coop area).

## 0.200.0
- **Weather card: limits, colours, animation and actions.** The WS90 weather card gains a ⚙ settings panel to
  set **wind, gust and temperature limits**:
  - **Colours & animation when a limit is crossed** — the wind speed and the compass arrow turn red and the
    compass grows a spinning "gust ring", a **High wind** badge appears, and the temperature pulses red (over
    high) or blue (under low).
  - **Actions on a limit** — optionally pick a siren, relay, switch or light to **turn on** when wind / gust /
    temperature crosses its limit (e.g. wind over 20 km/h → siren), and turn it **back off** when it clears if
    auto-off is set. Hysteresis stops it chattering around the limit. Runs server-side, so it fires whether or
    not the dashboard is open.
  - Settings are stored per station (by DevEUI).
- *Placement note:* the weather card self-discovers the WS90 wherever it lives, and already appears on both the
  Building and Farm dashboards (on Farm it sits beside the soil card).

## 0.199.0
- **Button actions for WS scene panels (WS101 / WS136 / WS156).** The Scene-buttons card now has an **Edit
  button actions** editor: pick a scene, script, switch or light to turn on for each button and each press type
  — **short, double and long press**. When the panel reports a press, the integration fires the mapped action
  (`homeassistant.turn_on`). Each button tile also shows its configured actions at a glance. Mappings are stored
  per device (by DevEUI).
  - *Note:* the WS156's e-ink button labels can only be set locally on the device via Milesight ToolBox + NFC —
    Milesight provides no LoRaWAN downlink for the screen — so labels can't be edited/pushed from the dashboard
    the way the DS3604 content is. This release adds the button **actions**; the on-screen labels stay a ToolBox step.

## 0.198.0
- **GS601 no longer appears as an occupancy sensor.** The GS601 is a vape detector with no occupancy/PIR
  hardware, so it was wrongly listed on the Occupancy / Spaces dashboards (a utilisation ring stuck at "Free ·
  0 sessions"). It no longer gets a "space" role. Its payload is still decoded unchanged for Milesight-decoder
  parity; the occupancy channel is simply not surfaced as a tracked space. It remains a vape / air-quality
  sensor and still drives the Washrooms dashboard.

## 0.197.0
- **TS302 (two-probe) widget fixes.** A TS probe has two channels — 2 temperatures, 2 doors, or one of each —
  never two temperatures *and* a door. When both probes are temperature, the card no longer shows a stray door
  row, door chip or "+ 1 contact" in the header.
- **Timestamps on the two-probe graph.** The combined Probe 1 / Probe 2 chart now has the same timeline as the
  single-probe charts: a hover tooltip showing the date/time and each probe's value at that point, a vertical
  cursor, and start/now time labels under the chart.

## 0.196.0
- **"At a glance" band no longer squashed — it spans the full width like the coop page.** The KPI band was
  being packed into one narrow masonry column (so 7 tiles crammed into ~380 px and wrapped vertically). Two fixes:
  a lone "At a glance" section now renders full-width instead of in a column, and every band's tiles now flow
  responsively (wrap to fit) instead of being forced into one rigid row. Affects Energy, Farm, Building, Water
  and Cold storage. The redundant second Packed/Rows toggle above the band is gone too.
- **DS3604 composer shows every text slot your device template has.** When a device template is uploaded, the
  generic Display card now lists a field for each text element it defines (not a fixed six), each labelled with
  the element's own default text — so slots like house rules and the check-out time are editable.
- **Bigger device-template preview** on the Display card, sized to match the short-stay guest preview.
- **Text is clipped to its box** in the preview, so long entries no longer spill outside their element (matching
  how the panel renders them).

## 0.195.0
- **Upload your device's DS3604 template → the dashboard preview matches it exactly.** On both the short-stay
  **Guest display** editor (Template 1 / Template 2) and the generic **Display** composer, there's now an
  **Upload .json** button. Export a template from Milesight ToolBox and drop it in: the preview is then drawn
  from the device's own geometry — real box positions, colours (black / white / red), font sizes, bold and
  alignment — instead of our estimated layout, so what you see on the dashboard is what shows on the panel.
  - Each text element maps by position to the text slot we already fill (device text id 0 → text_1, id 1 →
    text_2 …), so your Welcome / Warning content lands in the right boxes automatically.
  - Stored per display (by DevEUI) and per template slot; a **Reset** link drops back to the built-in layout.
  - If your device template has no element for something (e.g. quiet hours), the preview simply won't show it —
    a nudge that you need to add that element to the device template in ToolBox.

## 0.194.0
- **"At a glance" KPI band right under the menu on every overview dashboard.** The summary band now sits
  directly below the page header on every monitoring dashboard, before the weather / level / recipe strips:
  - **Building, Water, Cold storage** — the existing band (building / tank / cold-chain) moved up to the top,
    so you no longer scroll past the weather or level cards to see the headline numbers.
  - **Farm, Power & Energy** — gained an "At a glance" status band (alerts, health, gateways, devices, power)
    at the top, which previously had none.
  - Alerts, Retail, Washrooms, Maintenance, Chicken coop, Ops Hub and Short-stay already led with their glance
    section, so they're unchanged.

## 0.193.0
- **DS3604 auto-switch for any dashboard (not just short-stay).** The generic e-ink composer (the Display card on
  the Building / Facilities and other dashboards) gains the same engine we built for the rental: an **Auto-switch**
  section where you pick **any numeric sensor + a threshold** (at/above or at/below) and it flips the display from
  **Template 1 (normal) → Template 2 (alert)** when crossed, and back when clear — with the 3 beeps, hysteresis,
  a live "Armed · <sensor> now X → ALERT/normal" status, switch history, and the same self-healing reliability.
  Classic uses: CO₂ over 1000 ppm in a meeting room, occupancy over a limit, or noise in a quiet zone. The alert
  content is whatever you author in Template 2 with the composer, so no new device-template elements are needed.

## 0.192.0
- **Quiet hours on the welcome card too** — the same quiet-hours value now shows on Template 1 (add a `text_9`
  element to your device's Template 1 to display it).
- **"Only during quiet hours" option for the auto-switch** — a new "When to auto-warn" choice: *Any time it's
  loud* (default) or *Only during quiet hours*. When set, the noise warning only flips the display during your
  quiet-hours window, so the day-time bustle doesn't nag guests. The status line shows when it's gated
  ("quiet-hours only — outside now").

## 0.191.0
- **Editable noise headline & quiet hours on the warning screen.** The "TOO MUCH NOISE" line is now a **Noise
  headline** field you can change, and a new **Quiet hours** field (e.g. "22:00 – 07:00") is sent to the display.
  Both update the live preview. The quiet-hours line uses a new `text_7` element — add a `text_7` to your device's
  Template 2 to show it (everything else keeps its existing slot).

## 0.190.0
- **Fixed the real auto-switch bug.** The controller's concurrency guard could get stuck on a property's area —
  after that, every switch was silently blocked (the heartbeat still ticked, the display never moved, and no
  error appeared, because the push was never even attempted). The guard is replaced with self-healing task
  tracking plus a 25-second timeout, so a finished or hung push can never deadlock future switches. This is what
  caused "wants welcome, sees display on T2" to sit there doing nothing.

## 0.189.0
- **Surfaces why an auto-switch push fails.** The Template 2 tab now shows what the controller wants, what
  template it thinks the display is on, and — if a push throws — a red "⛔ Last auto-switch push FAILED —
  <error>" line with the actual exception, instead of silently swallowing it.
- **A single over-long text line no longer aborts the whole push.** Blocks that don't fit one downlink are
  truncated to fit rather than raising, so one long message can't stop the warning from showing.

## 0.188.0
- **The auto-switch now shows whether it's actually running.** The controller writes a heartbeat the dashboard
  reads, so the Template 2 tab says either "Auto-switch **ARMED** · … controller checked 8s ago" (it's live) or
  "⚠ set to ON here but the controller isn't running yet — click 'Save only' to arm it". This is almost always
  the cause of "it didn't switch": the toggle was On in the form but never **saved**, so the backend was never
  told to start watching. Clicking **Save only** arms it, and it immediately reconciles a stuck display.
- The history and heartbeat only appear once the controller has run at least once, so an empty history is itself
  the tell that it wasn't armed.

## 0.187.0
- **Auto-switch history.** The Template 2 tab now shows when the display flipped to the warning and when it
  switched back — "⚠ Warning showing since 28 Nov 19:30", plus a "Recent switches" list (to warning / to welcome,
  with the time and the dB at each). Stored on the display, so it survives a dashboard refresh.

## 0.186.0
- **Auto-switch made reliable, both directions.** The controller now re-checks on a timer, evaluates once the
  moment it's armed, and — crucially — reconciles against the DS3604's *actual* current template, so it switches
  to the warning when it goes loud and back to the welcome card when it quiets, even recovering a display that
  was changed some other way. It logs when it arms and switches (look for "DS3604 noise auto-switch" in the HA
  log) so you can see it working.
- **One threshold everywhere.** A rental-noise WS302 now uses the Template-2 **Noise limit (dB)** as its
  threshold, so the sensor's "Too loud" alarm, the Party & smoking watch, and the display auto-switch all agree.
- **Live dB on the display — no more hardcoded 82.** Both the auto-switch and the manual "Show warning now"
  button send the WS302's real reading, e.g. "53 dB · limit 35".
- **Sustained-noise time on the warning screen:** a new line, "Loud for 1h 25m". (Add a `text_4` element to your
  device's Template 2 for it; help moves to `text_6` — see the layout note below.)

## 0.185.0
- **Auto-switch now fires on the WS302's own noise alarm, not just a 70 dB spike.** The sustained-noise alarm
  you see on the sound card (53 dB held for 1h 25m) now flips the display to the warning template (and back when
  it clears), so it matches what the sensor is telling you. You no longer have to set the dB limit below the
  actual level.
- **A live auto-switch status line** in the Template 2 editor — it shows the linked WS302, the current reading,
  whether it's alarming, the limit, and whether the warning *would* show right now, so it's clear why it does or
  doesn't fire.
- **WS302 on a rental-noise purpose reads as a noise monitor, not a water tap.** "Left running / Water flowing /
  flow threshold / tap or cistern" become "Too loud / Loud / noise threshold / a party or gathering", and the
  card title is "Noise monitor".
- **Welcome card aligned to the device:** the check-out time is now a red banner under "Check-out", matching
  the real DS3604 layout.

## 0.184.0
- **Fixed: the device showed "Welcome, Guest!" instead of the booking's guest name.** The Short-stay page
  stores the booking under one combined key for the whole property, but the push to the DS3604 was looking it up
  by area and finding nothing, so it fell back to "Guest". The push now resolves the property's booking (the
  combined one, or the single booking if there's just one), so the real name — "Welcome, Juan Korb!" — reaches
  the e-ink. Re-push the welcome card to update the display.

## 0.183.0
- **Preview now matches the device exactly.** The dashboard preview is drawn from the DS3604's real template
  geometry — each element at its true position, size, colour (black/red/white), weight and alignment — so what
  you see is what the e-ink shows. (Fonts, colours and positions are configured once in the Milesight template
  editor on the device; the integration fills the text — it can't restyle elements over LoRaWAN.)
- **Template 2 = a noise/occupancy warning screen.** The editor now has **Template 1 · Welcome** and
  **Template 2 · Warning** tabs, both editable with live previews. Template 2 shows a red "NOTICE" banner,
  "TOO MUCH NOISE" / "TOO MANY GUESTS", the reading vs the limit, and your message.
- **Auto-switch on noise.** Pick a **WS302** (or any in the property's area) and a dB limit, turn on
  **Auto-switch**, and the gateway flips the DS3604 to Template 2 (with **three beeps**) when it gets loud, then
  back to the welcome card when it quiets down (5 dB hysteresis so it doesn't flap). A manual **"Show warning
  now (3 beeps)"** button is there too.

## 0.182.0
- **Better guest-display editor with a live, true-to-device preview.** Using the DS3604's real template
  geometry, the editor now shows a 400×300 preview of exactly what the e-ink will render — property name (red),
  welcome title, house rules, the Check-out banner + time, Wi-Fi lines and the Wi-Fi QR — updating live as you
  type.
- **Button actions.** A new "When the guest presses the display's button" section: raise a **persistent
  notification** (always), **alert a person** via a chosen `notify.*` service, and **trigger an entity** — a
  relay, chime, script or scene — picked from a dropdown of your switches/lights/scripts/scenes.
- **New "Guest Call" wall card** (`milesight-guest-call-card`): a dashboard/tablet card that goes big and red
  and **buzzes** (browser tone, with Enable-sound + mute) when a guest presses the button, until you hit
  **Reset**. Scope it to one property's area or leave it unscoped for every property.

## 0.181.0
- **Guest-card layout now matches the device's real template.** The welcome card's blocks are mapped to the
  DS3604's actual text elements (ids 0–7) instead of the old 1–10 guess, so text lands in the right box instead
  of being shuffled: house rules fill the tall rules box (up to 4, one wrapped block), the check-out time sits
  under its banner, and nothing is sent to elements the device doesn't have.
- **DS3604 battery** is shown on the Short-stay page — an "at a glance" tile (amber/red when low) and in the
  Guest-display editor alongside the last button-press time.
- **Guest-call button.** When a guest presses the DS3604's button, the host gets a **persistent notification**
  ("Guest button pressed at <property> — <date time>") and, optionally, a push to a **notify service** picked
  per property. The Short-stay page shows a **flashing red "Guest pressed the button" banner** with the time,
  which stays until the host hits **Reset**.

## 0.180.0
- **Guest welcome card on a DS3604 e-ink display.** When a DS3604 is in a short-stay property's area, the Stay
  status card gets a **"Guest display"** button: set the property's Wi-Fi, house rules, host contact and check-out
  time once, and **Push to display** composes a welcome card (Welcome, <guest>! · house rules · check-out · a
  **Wi-Fi QR** the guest scans to join) from the current booking and sends it to the e-ink over LoRaWAN (only the
  changed blocks, so it's battery-friendly). New per-property guest-display settings are stored on the gateway.

## 0.179.0
- **Fixed for real: the WT thermostat now shows in the Short-stay Climate control.** The thermostat was the one
  role that read only the integration's own `area` field, so assigning the device to a Home Assistant area (as you
  did) left its area blank — which defeated both the purpose match and the area fallback. It now uses the same
  area source as every other sensor, so a thermostat in your rental's area appears, no dashboard reinstall needed.

## 0.178.0
- **New Ops Hub dashboard** — a lightweight management layer on top of your sites, meters and team, generic across
  all verticals (farm / facilities / retail / short-stay). First cut (thin slice of all three):
  - **Tasks** — one to-do board across verticals; click a card to advance To do → In progress → Done.
  - **Expenses** — scan/paste a receipt, the built-in parser pre-fills vendor / date / total / VAT / fuel litres
    and auto-categorises; review and post to the ledger against a site + vertical, with input-VAT tracked.
  - **Utilities** — capture water / electricity bills and reconcile them against what your meters measured for the
    period (over-billed → dispute · under-billed → estimate/arrears · matched); leave "measured" blank to read it
    straight from a linked meter entity.
  - Everything is stored on the gateway and shared by every viewer. Receipt OCR uses a pluggable backend — the
    built-in text parser works out of the box; a cloud OCR API or a local engine can supply the text later.

## 0.177.0
- **Fixed: the booking now saves.** The Save button was submitting an empty form (it read a stale snapshot), which
  the gateway then stored as "no booking". It now saves the guests and arrival / departure you typed, and shows them.
- **Added a Guest name** field to the booking, shown on the Stay status card.
- **Fixed: a WT thermostat now appears in the Short-stay Climate control** even if its purpose isn't in the card's
  list — any thermostat sharing an area with your rental devices is shown. (So you don't have to reinstall the
  dashboard after setting a new purpose.)

## 0.176.0
- **Built-in mould (mold) growth risk** on every device that reports both temperature and humidity — no more
  external Template / Mould-Indicator helpers. Each gets:
  - **Mould risk** — a 0–3 level with the familiar wording (No risk / after 8+ weeks / in 4–8 weeks / in <4 weeks),
    from Viitanen's critical-time model, with the weeks-to-mould and critical-humidity as attributes.
  - **Mould index** — 0–100 %, how far the air sits above the critical humidity for its temperature.
  - A compact **mould-risk badge** now also shows on the Environment and Air-quality cards.
  (Air-based estimate from indoor T/RH — colder surfaces need higher humidity before the risk kicks in.)

## 0.175.0
- **New purpose: "Rental climate control (thermostat / HVAC)".** Set a WT thermostat to this and it shows in the
  Short-stay page's Climate control section (and gets the HVAC label / dashboard). The ambient "Rental climate
  (temp / humidity / air)" purpose still works for a thermostat too — both are in the Climate control card's scope.

## 0.174.0
- **The Short-stay page now treats the whole rental as one property.** Devices spread across several areas
  (Kitchen, Lounge, Bedroom …) are combined into a single Stay status, a single At-a-glance strip and a single
  Party & smoking widget — no more one block per area. (`combine: false` on a card restores per-area blocks for a
  true multi-property site.)
- **Stay status counts people from people-counting devices only, combined into one total** across all the rooms.
- **Booking now saves and shows reliably.** It's stored once for the whole rental and every section updates live
  when you save it (and an older per-area booking you'd entered is picked up automatically).

## 0.173.0
- **Enter booking details on the Stay status card.** Add the number of guests the booking is for and the arrival /
  departure date-times, right on the card. The stay line then shows "Booking for N · checked in …", a live
  **check-out countdown**, and over-capacity is judged against the **booked** count (not the sensor's capacity).
  Bookings are stored on the gateway and shared by every viewer.
- **The vaping bar only shows when a vape sensor (GS601) is fitted** to that property — the party & smoking score
  renormalises over the signals that exist, and the caption drops the vaping mention when there's none.
- **Fixed the AM308 (and other AM) air monitor not appearing** on the Short-stay page: the air-monitor role now
  carries its Purpose, so a purpose-scoped Air & comfort card finds it.

## 0.172.0
- **Short-stay page is now one scrollable page** (not two tabs), and shows **every device's own widget** alongside
  the stay status, party & smoking watch, guest activity and comfort: Occupancy (VS counter + presence), Air &
  comfort (AM monitor + EM300 temp/humidity/leak), Climate control (WT thermostat), Noise (WS302) and Safety
  (GS101 gas, GS601 vape, door/leak contacts).
- **Short-stay widgets now scope to just your rental devices.** The people-counter, sound, occupancy, thermostat,
  gas-detector and fall cards can be filtered by area / purpose, so a mixed site (retail counters, washroom sound,
  coop sensors) no longer bleeds onto the Short-stay page. These device roles now also carry their Purpose.
- Removed the per-area "insights" strip that could render empty (the per-property **At a glance** tiles replace it).

## 0.171.0
- **New Short-stay / Airbnb property monitor.** A new ready-made dashboard for holiday-let and short-stay hosts,
  with a per-property detail page **and** a multi-property overview. Set each property's devices to one of the new
  **Short-stay purposes** (Guest front door, Guest occupancy, Rental climate, Rental air quality, Rental noise,
  Rental safety) or just put them in an area named after the property, and the page installs and fills itself.
- **Out-of-the-box, computed from the sensors you already have:**
  - **Stay-state machine** — Vacant → Checked in → Occupied → Checked out → Turnover, inferred from occupancy and
    the front-door contact (no booking system needed).
  - **Party & smoking risk** — one 0–100 score blending noise, CO₂ rise, people-vs-booking and the GS601 vape
    sensor, with a ring and per-signal bars; flags a sustained spike (loud after 22:00, over the booking, vaping).
  - **Over-capacity alert** — guests over the booked count (set the people counter's Capacity).
  - **Guest-activity timeline** — door opens, arrivals / departures and CO₂ peaks over the last day.
  - **Auto-eco HVAC** — a new *Short-stay auto-eco HVAC* blueprint holds the thermostat at Comfort while a guest is
    in and falls back to Eco once the property has been empty for a set delay (never heats an empty house).
- Adds a **Short-stay & hospitality** sector to the purpose picker and a *Milesight · Short-stay* device label.

## 0.170.0
- **A growth monitor is no longer also a tank.** When a UDL is set to Crop/Flock growth, the "Tank or silo" setup
  step is hidden and all the tank behaviour is switched off — no Bin fill / Contents / Days-until-empty entities,
  no Tank-refilled control, no "Tank / silo" label, and the install-height option is used only as the growth mount
  height (which fixes the inflated canopy/flock height that came from reusing the tank's empty-distance).
- **Flock / crop growth now supported on the EM310-UDL** (same overhead ultrasonic distance → height), alongside
  the EM500-UDL and EM400-UDL / MUD.

## 0.169.0
- **Coop tile on the Overview now shows real values.** It picked water vs feed by the device's name, so a tank
  named "EM400-MUD" showed "—". It now identifies them by what the tank holds / its coop purpose, and **adds an air
  tile** (CO₂ from a coop climate sensor, or ammonia NH₃ from a GS301) — flagging the system when air goes high.
- **Manual override of UC relay outputs.** On the Controller-readings card, the **DO1 / DO2** output pills are now
  tap-to-toggle switches (turn a relay on/off by hand); digital inputs stay read-only.

## 0.168.0
- **Cold storage is now one page**, like the Coop and Building pages: a single Overview built from the
  self-discovering widgets (status band, units table, temperature trends, probes, environment, compressors and
  compliance), inside the Packed ⇄ Rows layout. The old Units / Trends / Compliance / Compressors tabs and the
  entity-id "Live" tab are gone.
- **Every per-device widget shows a "last updated" time top-right.** Each device role now carries its `last_seen`,
  so cards that showed "—" (level/tank model) or nothing (WS201 supplies) now show e.g. "2m ago" consistently.

## 0.167.0
- **Fit-for-purpose overhaul.** The purpose picker now matches a device's **primary role**, not any incidental
  channel — so an AM107 air monitor no longer offers Fridge / Silo / Pool just because it reads temperature, and a
  door sensor stops offering silo/pipe/pool. Much shorter, more relevant lists.
- **Industry / sector filter.** The purpose step has an optional **Industry** dropdown (Agriculture, Poultry, Cold
  chain, Buildings, Facilities, Retail, Water, Energy, Industrial, Security, Logistics, Weather) that trims the
  "Fitted to" list to that sector; "All sectors" shows everything the device can do.
- **~20 new purposes.** Poultry/livestock (incubator, brooder, barn), growing (greenhouse climate, grow room,
  compost), energy & backup (EV charger, generator, solar inverter, boiler/plant room), storage & industrial (wine
  cellar / humidor, process/chemical tank, dust / PM air quality, parking bay).
- **Two device types now have purposes they lacked:** the **WS302 sound sensor** → machine / plant noise and
  workplace / nuisance noise; the **EM500-PP pressure sensor** → water main / large-pipe pressure, steam pressure
  and compressed-air pressure.

## 0.166.0
- **Packed ⇄ Rows layout rolled out to every dashboard.** The space-filling masonry toggle now covers all the
  multi-section pages (Farm, Water, Energy, Cold chain, Building, Devices, Maintenance, Retail, Washroom, Alerts),
  not just the coop. Single-widget pages (Jobs, Rules, Team, device panels) are unchanged. Each page remembers its
  own Packed / Rows choice. Dashboards are wrapped by `tools/pack_dashboards.py` (page headers and summary bands
  stay on top, outside the toggle).
- **Per-area insights strip on the Building page.** The old "Comfort per area" table is now a KPI strip per area —
  comfort, temperature (+min/max), humidity, CO₂, ammonia, light, water, feed, growth and door — each coloured
  against its safe range. The insights card gained a `per_area` mode for multi-area pages.

## 0.165.0
- **Richer "At a glance" — an insights KPI strip.** The coop's At-a-glance row is now a strip of tiles, one per
  headline reading, each coloured against its safe range and each hiding when its sensor isn't set up: comfort,
  temperature (with today's min / max), humidity (ideal 50–70 %), CO₂ (limit 3000), **ammonia NH₃** (limit 20 — the
  key coop air risk), light, **water** and **feed** level (+ days left), **flock growth** (height + cm/day) and the
  **pop-hole** door. Built as a reusable `milesight-insights-card` scoped by area / purpose, so other dashboards can
  use the same strip. Grounded in poultry-house guidance (air quality and water intake are the leading welfare
  indicators).

## 0.164.0
- **Growth monitor now has its own settings step.** Configure → **Growth monitor (mount height)** on a crop/flock
  growth sensor asks for the mount height above the ground (height = mount − distance) and an optional target height
  for the projection — no longer buried in Device settings. A growth sensor also stops showing the generic EM500
  "Reading" gauge (it shows the Growth card instead).

## 0.163.0
- **Dynamic dashboard layout with a Packed ⇄ Rows toggle (on the coop page first).** Instead of every section
  taking a full-width row (leaving two-thirds of a wide screen empty), the sections now flow into a space-filling
  masonry — same-size widgets sit side by side, headings kept. A toggle in the card's top-right switches back to the
  classic one-per-row **Rows** layout, and the choice is remembered per dashboard. Shipped on the **Coop** page as
  the proving ground; once confirmed it rolls out to the other dashboards unchanged.
- Added a reusable `milesight-dynamic-layout` card that wraps a page's sections and mounts the existing widgets
  inside the masonry (no change to the widgets themselves).

## 0.162.0
- **New use case: growth monitoring with an overhead distance sensor.** Mount an EM500-UDL or EM400-MUD looking
  down from a pivot boom / mast over a crop, or from the coop roof over a flock, set it to the new **Crop height /
  growth** or **Flock growth** purpose and give it a mount height — the integration tracks **height = mount −
  distance** and its **growth rate**. The new Growth card shows the current height, the recent rate (7-day fit) and
  the lifetime average, a rising height trend, mount / distance / age / total-growth stats, and an optional
  projection to a target height. A **"New crop / flock"** button resets it for the next cycle. Flock height is a
  daily median, which smooths the birds moving under the sensor.
- Added the **Growth & yield** purpose group with the two new purposes (fit for purpose), a **Crop growth** section
  on the Farm page and a **Flock growth** section on the coop page, a height trend entity and the reset button.

## 0.161.0
- **Fixes the coop "Controller readings" card showing "Configuration error".** The card bundle is cache-busted by
  the integration version; shipping it meant the browser needed a fresh version number to re-fetch the JS that
  defines the new UC300 card. Updating to 0.161.0 and reloading clears it.
- **GS301 odour detector now shows on the coop page — ammonia (NH₃) & H₂S.** New "Air quality — ammonia & odour"
  section, right under Climate, using the gas-detector card: each gas is a chip that drives a trend, with the odour
  level. The gas card is now area/purpose-scoped (like the other coop cards), so a GS301 put in the Chicken coop
  area shows here. Ammonia from droppings is the main coop air risk, and an NH₃ rule can already drive an extractor
  fan from the coop controls.

## 0.160.0
- **New UC300 / UC50x "Controller readings" widget**, modelled on the air-quality card: every PT100 temperature
  and 4-20 mA / 0-10 V analog input (and any pulse counter) is a chip — tap one and the trendline below switches
  to it. The controller's digital inputs and relay outputs show as a live on/off state strip above the chips.
  RS485 / Modbus channels are intentionally left out (they keep their own named entities and the Controller card).
  Added to the coop page in place of the earlier per-property list, so a UC300 in the coop shows its PT100 and
  analog readings in one tidy widget instead of duplicating properties the device cards already show.

## 0.159.0
- **Coop controls are now a rules engine — fans, flaps, foggers and more, not just lights & heater.** Each rule
  is a metric (temperature, humidity, CO₂, ammonia, H₂S, dust/PM2.5 or light) that rises *above* or drops *below*
  a threshold, with hysteresis and an optional time window, driving one relay. Several rules can share a relay —
  it runs while *any* of its rules is active — so one extractor fan can run on heat **or** CO₂ **or** ammonia.
  "Add a rule" offers ready-made, poultry-grounded presets: extractor fan (heat / CO₂ / ammonia / humidity /
  dust), fresh-air flap, foggers / cooling, circulation fan, water-line frost protection, heater and lights. A
  rule whose sensor is missing or stale stays off (safety). Existing lights/heater setups migrate automatically.
- **The relay and sensor pickers now show only coop devices** — switches and sensors on devices in the Chicken
  coop area (or with a coop purpose) — instead of every entity in Home Assistant. A UC300's PT100 / analog
  channels in the coop are therefore pickable as a rule's temperature (etc.) sensor.
- **Coop-page visibility fixed "once and for all".** The CO₂, light, tank and door sections now find a device by
  the Chicken coop **area OR** a Coop purpose (either is enough) — so an EM500-LGT set up either way shows up.
- **Nicer coop widgets, matching the other pages.** Tanks use the same cutaway model card as the Water page, and
  a new **door card** shows the pop-hole's live Open / Closed, how long it has been open, today's open count and
  the longest open — replacing the plain text line.
- **More purposes for light sensors.** An EM500-LGT (or any light sensor) can now be Daylight / light level,
  Grow light / greenhouse or Security / yard light, as well as Coop light sensor.

## 0.158.0
- **Coop lights & heater now run from the Chicken coop page — no blueprint.** A new **Coop controls** card lets
  you pick the lights relay + light sensor and the heater relay + temperature sensor, set the on/off thresholds
  and the lighting window, and the gateway switches the relays itself each minute:
  - **Lights by daylight** — within the lighting window the lights come on when it's too dark and off once it's
    bright enough (hysteresis between the two levels); outside the window they stay off so the birds get a real
    dark period.
  - **Heater by temperature** — on below your "on" temperature, off above the "off" temperature, with a safety
    cut-out: if the probe stops reporting (stale for 2 h) the heater is turned off.
  - Each panel shows its live state (on/off, the current reading and the reason). The old Import-two-blueprints
    section is replaced by this on-page card.
- **The UC range can now be fitted to the coop.** Added a **Coop lights / heater controller** purpose for the
  UC300 / UC500 controllers (and other RS485 controllers), so the UC relay device shows on the coop page and is
  available to pick as the lights / heater relay. Any device in the Chicken coop area (or with a Coop purpose)
  appears in the matching coop-page section.

## 0.157.1
- **Fix: opening Configure on a CT clamp no longer shows a blank "Error".** The CT options form crashed while it
  was being built — the live-voltage-source field (added in 0.155.0) referenced a helper that isn't defined in
  that step, so the whole dialog failed before it could render. The form now opens, and the **Live voltage
  source** picker (with the fixed-voltage box below it) is there under the CT device's Configure.

## 0.157.0
- **Rebuilt Chicken coop page — graphs and trendlines, aligned with the other pages.** The coop dashboard now
  uses the same card family as Building analytics instead of generic entity/markdown cards:
  - **Climate** — the coop's AM monitor as a chip card (temperature, humidity, CO₂, light) with a live trend for
    whichever chip you tap, plus the EM300 temp / humidity / door sensors.
  - **CO₂ trend** and **Light level** — one trendline per sensor, scoped to the coop, with the CO₂ limit marked.
  - **Pop-hole door** — door open / closed discovered by the coop area (any door sensor), and **Feed & water**
    fill gauges for coop drinkers / feeders set up as tanks.
  - The old "Live controls" card that showed **"Area not found"** is gone: every card now finds coop devices by
    the area *name* (or the Coop purpose), so there is no area id to hand-edit. Lights and heating are still run
    by the two coop blueprints.
- **Light sensors are now trendable by area.** Illuminance / light readings are tagged so a `trend: light`
  trendline grid can show one graph per light sensor in an area (used by the coop's Light level section), and
  CO₂ trend grids can now be scoped to a single area too.

## 0.156.3
- **Fix: an open door / wet leak now shows correctly on the Environment card.** The card could show "Closed"
  (or "Dry") while the device page and the binary sensor showed "Open" (or "Leak"). The contact and motion state
  was written into the device's values just after the Environment card was built, so the card read "no value yet"
  and fell back to the resting state. The state is now seeded before any card is built, so the Environment,
  temperature-probe and space cards all match the actual door / leak / motion sensor.

## 0.156.2
- **DS3604 display card: live preview and a mobile-friendly layout.** The preview now updates as you type in the
  text / QR fields, instead of only refreshing when you switched template tabs or pressed Send — so the "Empty"
  preview that stayed blank while you typed is fixed. On a phone the editor and preview now stack: the preview
  drops below the fields and fits the screen instead of overflowing off the right edge.

## 0.156.1
- **Commissioning: a device already on the gateway is reported, not rejected.** When adding a device whose
  DevEUI is already registered on the gateway, the add previously failed with the gateway's raw "parameter
  error – required fields are not filled in" (some gateway firmwares answer a duplicate registration that way
  instead of "already exists"). Commissioning now checks the gateway's device list first: an already-registered
  device is reported as "added (already on the gateway)" and still added to Home Assistant, rather than erroring.
- **Clearer message when the gateway has no application / device profile set.** Registering into a gateway whose
  network-server application or device profile hasn't been selected now says exactly that — "open the gateway's
  Configure → Add devices to the gateway and choose them first" — instead of the raw "required fields" error. And
  any gateway rejection now adds a reminder that you can turn off "Register on the gateway" to add the device to
  Home Assistant only.

## 0.156.0
- **The Reports page now generates all five report types.** The three that were marked "soon" are live, each as
  a PDF or CSV over the chosen period (last complete week / month, or a custom range):
  - **Energy & cost** — consumption and tariff cost per billable load (electricity, water, fuel, feed), with a
    per-resource and total-cost summary. Period consumption comes from each meter's long-term statistics; set
    tariffs in the gateway options to price it.
  - **Team attendance & timesheets** — payroll-ready: hours worked, days worked vs expected, absences, overtime
    and gross pay per worker, with a site total. The CSV is the same payroll export used on the Team page.
  - **Occupancy & area use** — average utilisation per area over the period (the mean of each area's daily
    occupied-share from statistics), plus device count and current occupancy.

  All three appear in the same report library with download links, alongside Cold-chain compliance and Device
  health. No new setup — pick a type, period and format and generate.

## 0.155.1
- **Fix: the GS101 gas-detector card is now actually on the dashboard.** The card was added in 0.153.0 but the
  "Gas & safety" section never made it into the dashboard source template, so it appeared on no dashboard. It is
  now in the Building analytics dashboard, between "Fall detection & presence" and "Buttons & displays". Updating
  regenerates that dashboard automatically; if you have hand-edited it, toggle "Update dashboard" in the gateway
  options to pull in the new section.

## 0.155.0
- **Fix: thermostat setpoint now holds in cool mode.** On WT303 / WT304 (and WT401) the −/+ target buttons
  appeared to do nothing in cool mode: the card reads the cooling setpoint, but the optimistic value tracked only
  the generic target, so the next uplink — still reporting the old setpoint until the device applied the queued
  command — snapped the number back. The pending command now mirrors the mode-specific setpoint and holds it
  across uplinks until the device confirms the change, so the new target sticks. (The command itself was always
  sent correctly; this is about what the card shows while the device catches up.)
- **CT clamps can read a live voltage source.** A CT device's options now include a "Live voltage source" picker:
  choose any voltage sensor — a WS558, a CTH01 phase, or any other — and the power / energy estimate uses that
  live reading instead of a fixed number, tracking the real supply. Leave it empty to keep using the fixed
  voltage you enter below it; an out-of-range reading falls back to the fixed value automatically.
- **Currency shows the symbol, not the ISO code.** Home Assistant stores the locale currency as a code (ZAR,
  USD, EUR …); the cards now show its symbol (R, $, €) everywhere — running costs, team wages, recipes. Unknown
  codes and a custom symbol you type are left as-is.

## 0.154.0
- **Environment cards now surface every channel the sensor reports.** Three gaps are fixed on the Environment /
  Air sensor cards:
  - **EM500-CO2** now shows **CO₂** (ppm) and **barometric pressure** (hPa) chips, not just temperature and
    humidity — and either chip drives the trend below like any other reading.
  - **EM300-DI** now shows a **water-usage** chip: the configured meter reading in its own unit (e.g. litres or
    m³) when a water / gas / energy meter is set up for the device, otherwise the device's own water total, and
    failing that the raw pulse count.
  - **EM300-MCS (door)** and **EM300-ZLD (leak)** now show their **resting state** — Closed / Dry — as soon as
    the device is online, instead of a blank "—". These contact sensors only transmit the channel when it
    changes, so on a plain temperature / humidity uplink the card previously had nothing to show; it now reads
    the safe state until an open / leak event says otherwise.

## 0.153.0
- **New: a GS101 gas-detector widget.** Combustible-gas detectors (GS101) now get their own card on the
  Building analytics dashboard, under a new "Gas & safety" section. Each detector shows a clear Safe / **Gas
  detected** banner (with the time it started), one-tap **shut-off valve** and **relay output** controls,
  health chips (device fault / end-of-life, and the gas sensor's remaining life in days with a warning under
  90 days and an alert under 30), and today / this week / this month event counts. Alarming detectors sort to
  the top; the card hides itself where no GS101 is fitted. A gas alarm is a critical **Safety** alert.
- **Fix: CT energy-clamp cards now show est. power and energy.** On CT101/103/303 energy-monitor cards the
  "est. power" and "energy" tiles could read "—" even with a mains voltage configured, because the estimate
  was computed after the card's summary was built. The estimate now runs first, so power (I × V × PF) and
  energy appear whenever a mains voltage is set, labelled with the voltage used (e.g. "est. power @ 230 V").
  With no voltage set the cards still show measured current only, unchanged.

## 0.152.0
- **New: a dedicated Reports page.** A reporting hub for point-in-time, archival reports (PDF / CSV) — distinct
  from the live dashboards. Pick a report type, choose the period (last week / month, or a custom range) and
  format, generate it, and download it from the report library. Files are written under
  `www/milesight/reports/<year>/` and served at `/local/…`; cold-chain reports made from the Cold chain page
  appear in the same library. This first release ships two working reports:
  - **Cold-chain compliance** — the existing HACCP record, now also launchable from the hub.
  - **Device health & uptime** — an SLA / support PDF (or CSV): fleet summary plus every device's status, last
    seen, battery and link quality, with offline devices flagged.

  **Energy & cost**, **Team attendance & timesheets** and **Occupancy & area use** are listed and coming next.
  Also adds a `milesight_lorawan.generate_report` service.

## 0.151.2
- **Spaces now lists every occupancy and motion sensor, not just the VS range.** The Spaces list previously
  showed only VS34x/37x occupancy sensors. It now includes any device that senses whether a space is in use —
  other presence sensors (WS203, WT401, AM-L, VS330, GS601 …) and plain PIR / motion sensors (WS202, AM PIR).
  Presence sensors keep their full busy/free + utilisation stats; a plain motion sensor shows busy/free with the
  last-motion time (no usage bar). People counters and the VS321 workplace sensor keep their own cards.

## 0.151.1
- **Chicken-coop page now finds devices by the Home Assistant area you set, and any “coop” area name.** Two
  fixes to the long-standing "coop page is empty" problem: (1) a device's area now falls back to its **Home
  Assistant area** when the integration's own area field is unset — so simply assigning a device to an area
  (Settings → Devices) makes the area-scoped dashboard cards find it, no separate field to fill in; (2) the coop
  page now matches **any area whose name contains “coop”** (e.g. "Coop", "Chicken coop", "The Coop"), not just the
  exact name "Chicken coop". The Feed & water, Climate and Door & light sections, plus the live-controls list, all
  use this. (Cards can now also scope to a comma-separated list of areas, or a `*text` wildcard.)
- The coop **Live controls** no longer shows a bare "Area not found"; it lists the controllable devices (lights,
  relays, pop-hole motor, fans) in any coop area with their live state.

## 0.151.0
- **Air quality shown as trendlines instead of gauges.** The "Air quality now" row (Building analytics) and
  "Shopper comfort and air" row (Retail) now render each metric — CO₂, PM2.5, PM10, TVOC, Humidity — as a
  sparkline card at the same size: live value, today's min/max, a dotted threshold line, and a tap-through to the
  full trend. The gauges are retired.
- **Richer drinking-trough widget, now also from TS301 / TS302.** The trough card shows **Full / Empty** from the
  float switch plus the sensor's temperatures and humidity, and the last-fill / time-empty line. It works with an
  **EM300-MCS** (ambient temp + humidity) and with a **TS301 / TS302** used as a trough sensor — magnet only
  (empty/full), or magnet + a temperature probe sitting in the water (**water temp**), with a TS302's second probe
  shown as **ambient temp**. Set the device's purpose to "Water trough (float switch)".

## 0.150.1
- **Team chat: editing and deleting messages now works.** The message id was being sent in a field that collided
  with Home Assistant's own websocket request id, so every edit / delete was silently dropped. Fixed — the pencil
  and trash actions now apply live for everyone in the channel.
- **Team chat: message alignment fixed.** Your own messages sit on the right; everyone else's on the left. A
  message you post **on behalf of a worker** (the "as …" selector) now shows as that worker on the left, instead
  of every message you send — as yourself or as a worker — stacking on the right. Posting as a worker also no
  longer overwrites your own display name.
- **Assignee & people pickers now list every Home Assistant user, not only Team workers.** The job "Assign to"
  dropdown and the chat direct-message picker now include everyone with a Home Assistant login (person entities),
  merged with Team workers and alert notify targets. A user with no mobile app shows as "no phone" (assignable,
  no push).

## 0.150.0
- **Quieter offline alerts: the default "time to trigger" is now 24 hours for every device and sensor.**
  Previously each device auto-derived its offline time from its own reporting cadence (≈3 missed reports), so a
  chatty sensor could raise an "Offline" alert after only ~30 minutes of silence — a lot of noise. Now a device
  (or sensor) must be silent for a full **24 hours** before it's flagged offline. This applies to all devices and
  sensors; **gateways are unchanged** (they keep their own, shorter offline time — 15 min by default). You can
  still tune any single device under its **Configure → offline settings**: lower the fixed time, or switch the
  per-cadence "automatic" option back on. Existing devices that never had these settings touched pick up the new
  24 h default automatically.

## 0.149.3
- **Chicken-coop page now fills in from Purpose, not just a Home Assistant area.** Previously the coop cards
  found devices only by an HA area called "Chicken coop", so setting a device's *Purpose* (Coop pop-hole / door,
  Coop climate …) installed the page but left it empty. Now the Feed & water, Climate, and Door & light sections
  also discover devices by their coop **purpose** — a device matches if it is in the coop area **or** carries a
  coop purpose. Added a **"Coop light sensor"** purpose so an EM500-LGT (or any lux sensor) can be fitted properly
  instead of the scene-button purpose. Note: an occupancy device like the VS321 reports its climate per HA area,
  so for that one specifically the coop climate still needs the device placed in the "Chicken coop" area; a
  dedicated climate sensor (EM300-TH, AM-series) shows from its purpose alone.
- Entities now expose their `purpose` so dashboards can discover them by what they're fitted to (env monitors,
  tanks, contacts and EM readings).

## 0.149.2
- **WS558 (and metered wall switches) now show their power metering on the Lights & switches card.** A metered
  switch controller reports voltage, current, active power, power factor and total energy, but the Lights card
  only showed the channel toggles and a "… W" in the header. It now has a metering strip — **Power · Voltage ·
  Current · Power factor · Energy** — above the toggles. Non-metered wall switches (WS501/502/503 v1–v3, CN
  variants) are unchanged and show no strip.

## 0.149.1
- **Existing alerts upgrade to cards too.** Alerts posted *before* the card upgrade were stored as plain
  "Title · new" / "✅ Resolved: … · resolved" lines with no detail, so an already-populated Alerts channel kept
  showing the old centred pills after updating. The card renderer now recognises those legacy lines and shows them
  as proper messages (avatar, "Alerts", time, title and a Warning / Resolved badge) — a clean flat card, since the
  old lines carry no extra detail to expand. New alerts fired after the update still get the full card with
  category, message and a View button. No need to clear the channel.

## 0.149.0
- **Team chat: alerts & jobs now read as proper messages.** In the Alerts and Jobs channels (and anywhere a
  system event appears), an alert or a job is no longer a tiny centred pill. It renders like any other message —
  a tinted avatar, the sender ("Alerts" / "Jobs"), a timestamp — with a card you can tap to expand for the full
  detail (severity, category, the message, and a **View** / **View job** button). Critical open alerts and open
  jobs start expanded; everything else is collapsed to "Tap for detail". Every channel now looks and feels the
  same.
- **Dual-probe TS302 shown as one widget with a two-line trend.** A two-probe TS302 (e.g. a reefer with two
  sensors) now shows both probes as compact value tiles **and a single combined chart drawing both lines**
  (Probe 1 blue, Probe 2 orange) instead of two separate side-by-side cards.
- **VS132 (and VS13x) in / out counts now show on the dashboard.** The VS132 reports a running *lifetime* total
  (`people_total_in` / `people_total_out`) and often leaves the per-report in/out at 0, so "today" summed to
  nothing even when people had crossed. The day counter now derives each interval's count from the **delta of the
  running total** (robust to dropped frames and to 0-valued periodic fields), and the People counter card shows
  the device's **lifetime total** ("Device total 7 in · 5 out") so the numbers are always visible. Applies to any
  VS people counter that reports cumulative totals.

## 0.148.0
- **Door + stale-reading fixes extended across the whole TS range.** The channel-aware door/contact reader and
  the "clear the stale reading when a port is rewired" logic now apply to **TS101 / TS201 / TS301 / TS302**, not
  just the TS302: a single-channel TS301 switched between a temperature probe and a door now drops the old value
  and shows the new one, and the door status reads the device's actual contact channel. For the **TS60x range**
  (TS601 / TS602, which have no contact input) a disconnected probe now stops showing its last temperature /
  humidity instead of freezing on the old value. The cleanup only fires when a payload reports one of
  temperature/contact (not both), so mixed diagnostic frames are left untouched.

## 0.147.0
- **TS302 door fixes + a tidier dual-probe layout.**
  - **Door status now works on a TS302** whose contact is on the second channel. The door / contact tracking
    (Door status, Door left-open, events, etc.) now reads the device's per-channel contact (`magnet_status_2`),
    not just the first channel — so a TS302 wired as "one probe + one door" reports the door instead of sitting on
    "Waiting for data".
  - **Reconfigured channels no longer show a stale reading.** When a TS302 probe port is switched from temperature
    to a door (or back), the old value is cleared, so the card correctly shows "1 probe + 1 contact" instead of a
    frozen second temperature.
  - **Two temperature probes render side by side** on the Temperature-probe card instead of stacked under each
    other (the card widens to fit, and collapses back to a single column on narrow screens).

## 0.146.0
- **Job cards: a private DM to the assignee, plus due date and Start / Done on the card.**
  - Assigning a job now also sends the job card as a **private DM** from a "Jobs" bot straight to the assignee
    (in addition to the Jobs channel post and the phone push), so it lands in their own conversation list.
  - The job card now shows the **due date** and, for an open job, **Start** and **Done** buttons that move the job
    on the board without leaving chat (it reflects "In progress" / "Done" once actioned). "View job" still opens the
    full detail.

## 0.145.0
- **Team chat: unread total, edit / delete, and job cards.**
  - **Unread count on the home screen** — the header now shows the total number of unread messages (channels +
    DMs) next to "Team chat", matching the per-conversation badges and the sidebar badge.
  - **Edit & delete messages** — hover (or tap) your own message for pencil / trash actions; edits show an
    "edited" marker and re-resolve @mentions, deletes remove the message live. Admins can delete anyone's message.
    In a DM these stay private to the two participants like everything else.
  - **Job assignments come through as a message** — assigning a job (or creating one with an assignee) now posts a
    **job card** into the Jobs channel: title, assignee, device and area, with a **View job** button that opens
    that job's detail on the Jobs board (`?job=<id>` deep-link). The phone push to the assignee is unchanged.

## 0.144.0
- **Team chat: direct (1:1) messages and a conversation-list home screen.**
  - **Conversation list is now the main screen.** Opening Team chat shows a list of conversations — Channels,
    Direct messages, and people to start a chat with — and tapping one opens the thread (back arrow returns to the
    list). WhatsApp-style, and much nicer on a phone.
  - **Direct messages.** Start a 1:1 with any Home Assistant user who's used chat, or a Team worker (a worker whose
    name matches a login resolves to that login). DMs are **private** — their messages, read receipts and typing
    only ever reach the two participants (enforced on every read, send and live event), and a DM's "push to phones"
    notifies only the other person, never the whole team.
  - The sidebar unread badge and the chime / banner / browser notifications all cover DMs too; a chat push
    deep-links straight to its conversation.

## 0.143.0
- **Team chat fixes: push tap, @mention autocomplete, and browser notifications.**
  - **Tapping a chat push no longer errors.** The card now retries while the connection is still coming up
    (instead of showing "Team chat isn't available" the instant a call fails right after the app opens), showing
    "Connecting to Team chat…" until it's ready. Chat pushes also deep-link, so tapping one opens that channel.
  - **@mention autocomplete.** Typing `@` now shows a suggestion list of workers and people in chat; arrow-keys or
    tap to pick (matches on name / word prefixes), and it inserts the mention for you.
  - **Browser notifications.** Besides the in-page toast, a new message now raises a native browser notification
    (requested once, respects the bell mute) so you're alerted even when the Home Assistant tab is in the
    background — click it to jump to that channel.

## 0.142.0
- **Team chat: a chime + banner for new messages.** A new message from someone else now plays a short chime and
  shows a floating toast (sender · channel + preview) on any Home Assistant page — click it to jump straight to
  that channel. Because the card script already loads globally, you get pinged even when you're on a different
  dashboard.
  - **Quiet when you're already there** — no sound or banner while you're actively viewing that channel in the
    chat; you still get pinged for other channels you'd otherwise miss.
  - **Per-viewer toggle** — a bell button in the chat header mutes / un-mutes the chime + banner (remembered in
    the browser). Your own messages never ping you.
  - The chime is synthesised in the browser (no audio file), and unlocks after your first click/keypress on the
    page, per browser autoplay rules.

## 0.141.0
- **TS probes: door / contact channels now show on the Temperature-probe card.** The TS301 and TS302 channels
  can each be wired as a temperature probe *or* a door / contact input, and the TS302 can mix them. Previously the
  card only drew channels that reported a temperature, so a channel wired as a door was dropped — and a TS302 set
  up as two contacts showed no card at all. Now each channel is read as whatever it reports:
  - **Two probes**, **two contacts**, or **one of each** on a TS302 all render correctly, and a TS301 wired as a
    single contact gets a card too.
  - A door channel shows as an **Open / Closed** tile (amber when open), and the card header reflects the mix
    (e.g. "TS302 · 1 probe + 1 contact"). The per-channel contact decodes from the payload, so it works even with
    the (optional, disabled-by-default) contact binary-sensor entities left off.

## 0.140.0
- **"Check model" alert when a device is set to the wrong model.** Every uplink is now re-checked against the
  same model sniffer used at onboarding. When a device's configured model isn't even a plausible match for its
  payload — e.g. an **EM300-DI** (which sends a pulse / water counter) set to **EM300-ZLD** (a leak sensor), so
  the counter is dropped and a phantom "Leak —" tile appears — a **warning alert** is raised (category *devices*)
  naming the model the data looks like, so you can correct it in the device's settings. The check is strict (it
  only fires when the configured model isn't one of the sniffer's candidates) to avoid false positives, and is
  recomputed only when a payload's shape changes.

## 0.139.0
- **WS202 Presence & motion card.** The WS202 PIR + light sensor now has its own widget (it previously only
  surfaced as a motion binary sensor + a daylight state). A self-discovering card shows, per sensor: motion
  **Active / Clear** with how long it's been active (or "last seen N ago" when clear), a **Daylight / Dark**
  badge from the sensor's light reading, today's trigger count and total active time, and battery. Added to the
  **Devices** dashboard under a "Presence & motion" heading; it hides itself when there are no WS202 sensors.

## 0.138.0
- **Team chat: presence, a typing indicator, and channel management.**
  - **Presence** — a people button in the chat header shows how many are in chat right now; opening it lists
    everyone with a live green dot (chat open now) and a **clocked-in** badge (from the Team shift / geofence).
    Only an open chat view counts as present — the background sidebar badge doesn't mark you online.
  - **Typing indicator** — "Piet is typing…" appears live under the thread while a teammate types, and clears
    on its own. Sent at most every couple of seconds, never stored.
  - **Channels (admins)** — admins can create, rename and archive channels from the chat header (a **＋ New**
    chip, and rename / archive buttons on the open channel). Archived channels are hidden for everyone else and
    kept out of the way (dashed, greyed) for admins, who can unarchive them. The Alerts and Jobs streams can't
    be archived. New / renamed / archived channels now persist across restarts.
  - **Per-device channel** — every device page gains a **Discuss** button (admins) that opens, creating if
    needed, a channel scoped to that device and jumps straight to it in Team chat.

## 0.137.0
- **Team chat: reply from your phone (2-way push), and @mentions ping just that person.**
  - **Reply from the phone** — a pushed chat message is now an actionable notification with a **Reply** text field.
    Type a reply on the lock screen and it posts straight back into the thread as you, no need to open Home Assistant.
    Phone-origin replies are marked with a 📱 in the chat so it's clear they came in from the field.
  - **Targeted @mentions** — mentioning a teammate (`@Piet`) pings that person's phone directly, even when the
    channel's "push to phones" toggle is off. A broadcast still reaches everyone; a mention always reaches the named
    worker (resolved to their notify target via the same roster the alerts and jobs use).
  - Replies route by hub, so a site only receives replies to its own notifications; non-chat notification actions
    are ignored. Requires the Home Assistant companion app on the phone.

## 0.136.0
- **Team chat: read receipts, photo & location sharing, and a sidebar unread badge.**
  - **Read receipts** — the last message you sent shows "Read by …" once teammates have seen it, updating live.
  - **Photo sharing** — a camera button attaches a photo (downscaled in the browser, stored under the gateway's
    `www/milesight_chat/` and shown inline).
  - **Location sharing** — a pin button shares your current location (browser GPS); it renders as a small
    OpenStreetMap preview with a tap-through to the full map.
  - **Sidebar unread badge** — a new **Team chat** page is added to the Home Assistant sidebar, and its item shows a
    badge with the total unread count across channels (updated live).

## 0.135.0
- **New: in-app team messaging (Team chat card).** A chat card you drop on a dashboard, backed by the integration's
  own websocket API — no external service.
  - **Channels** — a Site broadcast plus Maintenance / Washroom topic channels, and system-fed **Alerts** and
    **Jobs** threads (a new alert posts into Alerts; a new job posts into Jobs) so a conversation sits next to the
    thing it's about.
  - **Live + persistent** — messages arrive in real time over a websocket subscription; history is stored on the
    gateway (last 300 per channel).
  - **Identity** — the sender is the logged-in Home Assistant user; a shared tablet can **post as** a Team worker
    (installer / cleaner) picked from the clock-in roster. Names show with their role; **@mentions** of workers
    highlight.
  - **Push to phones** — an optional per-message toggle also sends the message to every mobile-app notifier, so
    off-screen people get it.
  - On the **Team** dashboard. (Per-incident alert threads and read receipts are a natural next step.)

## 0.134.0
- **The newest widgets now raise central alerts, not just card badges:**
  - **TS temperature probes** — an over / under threshold reading raises a **critical Cold-chain** alert (a
    rapid-change/mutation alarm is a warning); a **tilt** alarm (TS601/602) is a warning.
  - **AT101 tracker** — leaving its **geofence** raises a **Security** alert, and being **removed from its mount**
    (tamper) a critical one. (AT101 tamper is handled here because its tamper field differs from the WS/GS tamper
    sensors the Safety path already covered.)
  - **WS201 supplies** — **empty (≤5 %)** or **low (≤20 %)** raises a **Facilities** restock alert.
  - These flow through the normal Alerts pipeline, so they appear on the Alerts dashboard, send mobile
    notifications, honour quiet hours / escalation, and can be acknowledged — alongside the existing air, weather,
    vibration, soil, sound, capacity and fall alerts.

## 0.133.1
- **Renamed the sidebar panel "LoRaWAN commissioning" → "Commissioning"** (panel title, in-page header, and the
  references to it in the location help text and the Maintenance signal tip).

## 0.133.0
- **Supplies card for WS201 dispensers (tissue / soap / paper towels):** each dispenser on its own with a roll
  graphic filled to what's left, the **% remaining**, a **Low (≤20 %) / Replace (≤5 %)** badge, an estimated
  **days-to-empty** from the measured drain rate, and a **last-refilled** note (a jump in level is detected as a
  refill, which also restarts the rate learning). A low or empty dispenser highlights its tile. On the **Washroom**
  dashboard under *Supplies*; self-hides when there are no WS201s. (WS201s still roll up into the Washroom room
  cards too — this adds a per-dispenser view.)

## 0.132.1
- **Fix: a PIR + daylight sensor (WS202) showed "Environment = 92" (its battery %).** Battery was wrongly listed as
  a numeric environment reading, so on a device with no temperature / humidity / lux it became the Environment
  card's headline. Battery is no longer treated as an environment metric (it remains its own diagnostic entity),
  and a motion + daylight-only sensor is no longer given an Environment card — its motion and light are already
  their own binary sensors. Environment sensors that have a contact but no number now headline a status word
  (Open / Closed / Clear) instead of a stray value. Existing WS202 "Environment" entities will go unavailable and
  can be deleted from the device page.

## 0.132.0
- **Building analytics dashboard reordered** into a cleaner top-to-bottom flow: overview band → air (now + per-device
  monitors) → environment & temperature probes → people & occupancy (spaces, people counters, fall) → buttons &
  displays → CO₂ trends → per-area tables. The occupancy widgets now sit together instead of being split by the
  trends/tables, and the buttons/displays controls moved below the sensing widgets.
- No content was removed and no device tables were dropped — every widget built this cycle (air, environment,
  temperature-probe, spaces/workplace/occupancy, people-counter, fall, scene, display, controller, valve,
  em-reading, soil, tracker, …) is in use on its dashboard, and each remaining table shows something the widgets
  don't (fleet / device-health lists, per-area roll-ups). The Farm, Cold-chain, Energy, Water, Washroom, Retail and
  Maintenance dashboards were already in a coherent order and were left as-is.

## 0.131.0
- **Asset-tracker card for the AT101 (GNSS / Wi-Fi):** a live **OpenStreetMap** view (keyless embed) with the asset
  marked, the **moving / stopped** status and **geofence** badge (Inside / Left geofence), **distance travelled**
  (today / week / month), and **temperature / tamper / tilt** chips. When there's no GNSS fix it shows a **Wi-Fi
  positioning** state with the access-point count instead of the map. A tamper, geofence breach or temperature
  alarm highlights the card. On the **Devices** dashboard under *Asset trackers*; self-hides when no AT101 is set up.

## 0.130.0
- **Scene-buttons card (WS101 / WS136 / WS156):** one tile per button showing its **last press** (short / double /
  long) and **today's press count**, so the triggers are visible on a dashboard instead of being events-only. A
  pressed button highlights.
- **DS3604 display composer:** tabs for **template 1 / 2**, editable **text + QR** blocks with a live **e-ink
  preview**, and **Send & show / Refresh / Beep** (via the `display_content` service). Shows which template the
  device is currently displaying; edits are local until you send.
- Both self-discover their devices, hide when none are present, and sit under **Buttons & displays** on the
  **Building analytics** dashboard.

## 0.129.0
- **Temperature-probe card for the TS range (TS101 / 201 / 301 / 302 / 601 / 602):** each probe's temperature shown
  big and **coloured + badged by its alarm state** — "In range", "Above X °C", "Below Y °C" or a rapid-change
  (mutation) alarm. The badge uses the configured cold-chain limits (with the number) when a cold-chain purpose is
  set, otherwise the device's own threshold alarm. Today's min/max and a trend that draws the limit line when known.
  - Humidity and the door/contact show as chips; the **TS302** shows **both probes** stacked; cold-chain
    **TS601/602** add **tilt / light** alarm chips. A probe in alarm highlights the whole card.
  - On the **Cold chain** and **Building analytics** dashboards. TS probes are no longer shown on the generic
    Environment card (they have their own card now), so there's no duplication.

## 0.128.0
- **Per-device "Dashboard" setting** (Device settings → Dashboard). Leave it on **Auto** to group the device by
  what it is (a soil probe → Farm, a CO₂ sensor → Building analytics…), or pick a specific dashboard —
  **Building analytics / Farm / Water & tanks / Cold chain / Energy & HVAC / Retail / Washroom / Chicken coop** —
  to pin it there. Pinning installs that dashboard for the device and labels it accordingly; the site's dashboards
  and "used for" labels update a few seconds after you save.
  - Note: a device's *widget* still renders wherever its card is placed (the cards self-discover their devices), so
    this controls which dashboards are created and how the device is labelled, not where its reading is drawn.
  - Also hardened device labelling so Retail / Washroom / Chicken-coop tags get a proper "used for" label.

## 0.127.0
- **Widgets for the EM500 range:**
  - **EM500 reading card** — one adaptive card covering **EM500-LGT** (light), **EM500-PP** (pipe pressure),
    **EM500-PT100** (temperature) as a **radial gauge**, and **EM500-UDL / EM500-SWL** level sensors as a **filled
    shaft** (% of the device's configured range — or just the raw distance/depth when no range is set). Each shows
    the day's min/max and an embedded trend.
  - **EM500-SMTC** native soil probe now gets the existing **Soil card** (moisture / temperature / EC, flagged
    high/low) — the pH, N·P·K and salinity/TDS sections hide themselves since this probe doesn't measure them.
  - On the **Farm** dashboard (EM500 sensors section + the Soil card). EM500-CO2 continues to use the Environment
    card.

## 0.126.0
- **Two widgets for the UC range:**
  - **Controller card (UC300 / UC501 / UC502 / UC11xx / UC11-N1)** — digital **inputs** as live status lamps,
    relay **outputs** as on/off toggles (sent as downlinks), **PT100 & analog** (mA/V) readings as chips that drive
    the trend line, **pulse counters** and the attached **RS485 purposes** (soil / liquid-level / weather / vibration)
    along the bottom.
  - **Valve card (UC511 / UC512 solenoid, UC521 motorised)** — one tile per valve: **Open / Close** with an
    **open-for** timer for solenoids, a live **% opening dial + slider** for the motorised UC521, plus the run's
    flow count and pipe **pressure**.
  - **Custom channel labels** — name each DI / DO / AI / PT100 / counter / valve in the device's **Configuration**
    section; the cards show your label (DI1 / DO1 / AI1 shown faintly as a fallback).
  - Both self-discover their devices and hide when none are present. On the **Farm** dashboard under *Controllers
    and valves*.

## 0.125.1
- **Fix: the Occupancy card showed nothing and the VS321 Room headline was blank.** The occupancy values
  (occupied / empty, people, utilisation) were being computed *after* the Room and Occupancy cards read them, so
  every VS desk / room / bathroom sensor (VS330 / VS340 / VS341 / VS370) was skipped and the VS321 headline had no
  state. They're now populated first, so the per-device Occupancy cards appear and the Room shows its occupancy.

## 0.125.0
- **Per-device VS cards for the room / desk / bathroom sensors (VS321, VS330, VS340, VS341, VS370):**
  - **Room (VS321)** — reuses the AM range's chip-and-trend design: an **occupancy headline** (people count,
    occupied-for / empty-for), **per-seat regions**, and **temperature / humidity / light / utilisation** chips —
    click one to drive the trend line.
  - **Occupancy (VS330 / VS340 / VS341 / VS370)** — a card per device with a **utilisation ring**, a live
    **occupied / free** status showing **how long** it's been in that state ("in use for 6m", "free for 18m"),
    and the day's **sessions / in-use time / longest** (plus **light** for the VS370 radar).
  - Both use the **calculated metrics** — current occupied time, empty time and today's utilisation — and self-discover
    their devices, hiding when none are present. On the **Building analytics** dashboard under Spaces.

## 0.124.0
- **Two more VS cards, completing the VS range:**
  - **People counter (VS121 / VS132 / VS133 / VS135 / VS350 / VS351 / VS360)** — a card per entrance / passage:
    how many **inside now**, **in / out / net today**, **capacity** and the day's occupancy trend. Set a capacity
    per device to get the bar and an **over-capacity** alert. (The site-wide Footfall card still shows the roll-up.)
  - **Fall detection (VS373)** — radar presence: **in bed / out of bed / vacant / fall**, respiration where
    monitored, dwell and the last alarm. A **fall / motionless / abnormal-breathing** alarm now raises a critical
    **Safety** alert (dwell → warning). On the **Building analytics** dashboard with the other occupancy widgets.
  Together with the Spaces card (0.123), this covers VS occupancy, people counting and fall detection.

## 0.123.0
- **New cards for the GS, VS and WS ranges:**
  - **Gas & vape (GS301 / GS601)** — odour (NH₃ / H₂S) and vape detectors: numeric chips drive the trend, odour
    level and vape detection show as status. On the **Washroom** dashboard.
  - **Sound & water-flow (WS302)** — sound level with a **learned quiet baseline** and **continuous-flow
    detection**: flags "water flowing" above the baseline and raises a **"water left running"** alert once it
    stays up past the set time (default **+8 dB for 5 min**, tunable per device, with an optional manual
    baseline). On the **Washroom** dashboard; the alert is a *Facilities* alert.
  - **Lights & switches (WS558 / sockets / wall switches)** — interactive **per-channel on/off toggles** and
    all-on / all-off, calling the switch services. On the **Energy & HVAC** dashboard.
  - **Spaces (VS occupancy / people counters)** — a live list of each space: busy / free, people count and
    today's utilisation. On the **Building analytics** dashboard.
  All four self-hide when their devices aren't present.

## 0.122.0
- **New Climate control card for WT thermostats** (WT101/102 radiator valves, WT201/211, WT301/401). Current
  temperature and what it's doing, a **−/+ setpoint**, **mode** (heat / cool / auto / off) and **fan** chips that
  send the change to the device (via the standard climate services), the **valve opening** for radiator heads, and
  a temperature trend. Interactive — unlike the monitoring cards.
- **New Energy card for CT current-transformer clamps** (CT101/103 single, CT303/305/310 three-phase). The **phase
  currents (L1/L2/L3) are clickable chips that drive the trend**, with **total current, estimated power and phase
  imbalance** alongside; single-channel clamps show current / power / energy. (The 12-circuit CTH01 gets its own
  view in a later release.)
- Both cards live on the **Energy & HVAC** dashboard and hide themselves when the matching devices aren't present;
  WT thermostats now tag that dashboard so it installs for a thermostat-only site.

## 0.121.0
- **Air, weather, vibration and soil sensors now raise alerts.** The new widgets fed the dashboards; now their
  thresholds flow into the Alerts engine too (dedup, acknowledge, escalation, notifications and the Alerts page):
  - **Air quality** — CO₂ over the device's limit, PM2.5 / PM10, TVOC, HCHO or O₃ over their limits → *Building*.
  - **Weather** — strong wind / gale from the gust, and a "storm likely" warning when pressure is falling fast → *Facilities*.
  - **Vibration** — ISO 10816 zone C (unsatisfactory, warning) or zone D (unacceptable, critical) → *Pumps*.
  - **Soil** — dry soil, pH out of range, or high conductivity / salinity → *Irrigation*.
  Each alert carries the live value and an "open dashboard" action. Thresholds reuse the same limits the chips
  already colour by, so there's nothing to configure. The **Building** alert category is now on by default (so
  air-quality alerts fire out of the box); anyone who had explicitly turned it off keeps it off.

## 0.120.0
- **Hover tooltip on every trend line.** Moving the pointer across a trendline now snaps to the nearest reading
  and shows its **value and date / time** in a small tooltip, with a guide line and a dot on the point. Works on
  the standalone trendlines (cold-chain, tanks, CO₂) and on the trends embedded in the Air-quality and
  Environment cards. Touch is supported too (drag along the line).

## 0.119.0
- **New Environment widget for multi-property sensors** — EM300-TH / MCS / SLD / ZLD, EM320-TH, TS201/301/302,
  WS202/203, AM102/104 and similar. Built on the AM card: one card per device with a **chip for each property**.
  **Numeric properties (temperature, humidity, battery, light) are clickable and drive the trend** below (reusing
  the trendline — threshold line, min/max, Today / 24 h / 7 d toggle), and the temperature trend picks up the
  device's own alarm band automatically. **Door, leak and motion show as status chips** — green when safe, amber
  or red when open / wet / moving — with how long they've held that state. Added to **Building analytics** and
  **Cold storage** (self-hiding when no such sensors are present). Single-property sensors (a door-only WS301,
  the AM air monitors) keep their existing cards.

## 0.118.0
- **New Air-quality widget for the AM range** (AM103/107, AM307/308, AM319 HCHO/O₃, AM305L). One card per AM
  monitor with a **chip for every property it measures** — temperature, humidity, CO₂, PM2.5/PM10, TVOC, HCHO,
  O₃, pressure, light. **Click a chip and the trend line below switches to that property**, reusing the existing
  trendline (dashed threshold line, live min/max with the time each happened, and the Today / 24 h / 7 d toggle).
  Chips flag **red when a reading is over its limit, amber when under**; it opens on CO₂ by default. Added to the
  **Building analytics** dashboard (self-hiding when no AM monitors are present).

## 0.117.0
- **Soil, Weather and Level widgets are more compact and lay out side by side.** The soil and weather cards had
  oversized hero numbers and glyphs and stretched across the whole width; they're now sized proportionally.
- **Weather station added to the Farm dashboard, next to the soil probe.** The two sit side by side (each
  half-width), and the row collapses to whichever sensor is actually fitted.
- **Level widgets tile side by side.** The **Levels** card (tanks / silos / dams / drains / bins) and the
  **Liquid level** card now arrange their vessels in a responsive grid instead of one tall column per vessel, so
  several fit across the Water dashboard.

## 0.116.0
- **More than one RS485 sensor on a single UC controller now works end to end.** A UC502 (or any UC) carrying
  both a soil probe **and** a liquid-level probe used to show values on only one of them, because one device
  Purpose couldn't cover both. Each applied RS485 template now contributes its own dashboard automatically —
  the CWT soil probe lights up **Farm**, the WoMaster level probe lights up **Water**, the WS90 lights up
  **Building analytics**, and so on — stacked on top of whatever Purpose the device is set to. Apply the
  templates and every widget appears; the single Purpose field no longer has to choose between them.
- **Fixed: the Soil and Liquid-level widgets showing only dashes.** The role sensors now read their channel
  values **scaled the same way their named channel entities are** (so soil moisture reads 100 %, not the raw
  register 1000, and pH 3.0 not 30), and they recover the register layout from the template itself when an
  applied record was saved by an earlier build without it — so widgets that sat empty after upgrading fill in
  on the next report.

## 0.115.0
- **New Soil widget for the CWT 7-in-1 (THCPH-S).** When the CWT template is applied to a UC controller, the
  integration adds a **Soil** sensor and a card (on the **Farm** dashboard) showing moisture with a soil-profile
  glyph, soil temperature, conductivity, a colour-coded **pH scale** and the **N·P·K** nutrient bars, plus
  salinity / TDS. **Each value's text is coloured by its band — red when high, amber when low** — against
  sensible agronomic defaults.
- **New Liquid-level widget for the WoMaster WS101LL.** Adds a **Liquid level** sensor and a card (on the
  **Water** dashboard) showing the level as a filled shaft with **mm and % of the configured range** plus a
  trend. It reads the sensor's own decimals/full-point registers so the numbers match.
- **Two new "Fitted to" purposes:** **Soil probe** and **Liquid level probe** for a UC controller; the cards
  self-discover, no entity ids.

## 0.114.0
- **New Level model card** — a 2D cutaway of each level sensor, filled to the live level with a subtle
  isometric-3D look. The shape is chosen automatically from the sensor's **contents**: a liquid **tank**
  (water blue / fuel amber), a grain **silo** (cone + hopper), an earth **dam**, a storm-water **drain**
  (rising level + danger line, from the flood sensors), or a **waste bin**. Each shows the headline figure
  (% for a container, cm + rate for a drain), volume/mass vs capacity, a status line (days of supply, rising
  rate, or "collection due") and a colour chip. It's on the **Water** dashboard and self-discovers.
- **Two new tank contents: Dam / reservoir and Waste bin / skip** — set a level sensor's *What it holds* to
  one of these to get the dam or bin model (they install the Water dashboard like other tanks).

## 0.113.0
- **New Weather widget for the Ecowitt WS90.** When the WS90 template is applied to a UC controller, the
  integration adds a **Weather** sensor and a card (on the **Building analytics** dashboard) showing current
  **temperature + condition + feels-like**, a **wind compass** (direction, speed, gust), and tiles for
  **rain today**, **pressure** with a rising/steady/falling **trend → fair/change/stormy forecast**,
  **UV index** (risk-coloured) and **light**. Rain-today and the 3-hour pressure trend are tracked on the
  device; the condition and feels-like are derived (feels-like from temp + humidity).
- **New "Fitted to" purpose: Weather station.** A UC controller can be set to **Weather station**; it is
  labelled **Milesight · Weather** and brings in the Building-analytics dashboard. The card self-discovers —
  no entity ids.

## 0.112.0
- **New Vibration widget for the WitMotion WTVB01-485** (motor & pump condition monitoring). When the
  WTVB01-485 template is applied to a UC controller, the integration adds a **Vibration** sensor that works
  out the **ISO 10816 velocity verdict** (Good / Satisfactory / Unsatisfactory / Unacceptable) from the
  worst of the three axes. A new card on the **Maintenance** dashboard shows the verdict, a zone bar, the
  per-axis velocity, and displacement (µm) / frequency (Hz) / temperature — one block per sensor, worst first.
- **New "Fitted to" purpose: Vibration.** A UC controller can now be set to **Vibration — motor / pump** or
  **Vibration — large machine**; the machine class picks the ISO 10816 zone edges (small/medium default
  2.8 / 4.5 / 7.1 mm/s, large 4.5 / 7.1 / 11). The card and sensor appear automatically — no entity ids.

## 0.111.0
- **New RS485 sensor template: WitMotion WTVB01-485 triaxial vibration sensor** (for motor & pump condition
  monitoring). Apply it to a UC100/UC300/UC50x and it maps the registers to Modbus channels and lists the
  ToolBox settings. Default values are **vibration velocity, displacement and frequency on X/Y/Z, plus
  temperature** (10 channels); vibration angle, acceleration (g) and angular velocity (°/s) are optional.
  Register map taken from WitMotion's WTVB01-485 manual (holding registers, default address 0x50, 9600 8N1,
  velocity 0x3A–0x3C mm/s, temperature 0x40 = raw ÷ 100, displacement 0x41–0x43 µm, frequency 0x44–0x46 Hz).

## 0.110.0
- **Removed the "Ready-made automations" section from the Rules page.** Its "Set up" button couldn't reliably
  open Home Assistant's Blueprints page (HA routes same-origin links through its own navigation, which
  wouldn't resolve the target on this setup), so the section is gone. The blueprints themselves are
  unchanged and still available under **Settings → Automations & Scenes → Blueprints**.

## 0.109.0
- **Fixed the "Set up" button on the Rules page blueprints** doing nothing. It's now a real link to Home
  Assistant's Blueprints page (`/config/blueprints/dashboard`) instead of a scripted navigation that some
  themes/HA versions swallowed, so it always opens.

## 0.108.0
- **The Rules page now lists the ready-made automation blueprints** the integration ships (leak, door left
  open, temperature out of range, battery / device / gateway offline, alarms, button actions, coop heater
  and lights, valve schedule …), under a new **"Ready-made automations"** heading. Each shows what it does
  and a **Set up** button that opens Home Assistant's Blueprints page to create an automation from it. The
  card self-discovers the installed blueprints — no entity ids to set.

## 0.107.0
- **Offline alerts now set themselves from each device's reporting interval.** Milesight sensors don't
  broadcast their reporting interval, so the integration now **learns it from the uplink cadence** (the
  median gap over the last ~20 uplinks), falling back to the interval you set through Home Assistant, then
  the model's factory default. A device is marked **offline after ~3 missed reports** (configurable),
  clamped to a sane 10 min – 24 h band — so a fridge reporting every 10 min alerts in ~30 min, while a
  once-a-day sensor isn't flagged early.
  - New per-device options: **"Set the offline time automatically"** (on by default) and **"Offline after
    this many missed reports"** (default 3). Turn auto off to keep a fixed offline gap.
  - The **Online** sensor now shows what it worked out — `reports_every`, `offline_after`, and whether the
    interval was *measured*, *configured* or a *model default*.

## 0.106.0
- **The Alerts "Last 7 days" / "Escalation" widgets now sit side by side at equal size and height**, for
  real this time. The 0.104/0.105 attempts used two half-width grid columns, which some Home Assistant
  themes/versions render at a third of the width with empty space beside them. They now use a
  **horizontal-stack**, which fills the width and forces both cards to the same height regardless of theme.
- **"Install dashboards and blueprints" now always refreshes the dashboards.** Previously, once a
  dashboard's stored copy drifted from what the integration last wrote — which a regenerated "Live" view
  (e.g. **Building analytics**) does on its own between restarts — the integration treated it as
  hand-edited and left it frozen, so dashboard changes from an update never appeared. The button now
  overwrites the integration's own dashboards, so after updating you can press it once to pull in the
  latest layouts. **After upgrading, press the gateway's "Install dashboards and blueprints" button** (or
  it is applied on the next version install) to get the new Alerts layout and the Building-analytics
  trendlines.

## 0.105.0
- **Fixed the Alerts "Last 7 days" / "Escalation" widgets** — in 0.104.0 they collapsed to about a third
  of the width with empty space beside them (an invalid `rows` value on the cards). They are now **two
  equal half-page cards, side by side, forced to the same height** so their bottom edges line up, under
  the single "Summary and setup" heading. On a phone they reflow cleanly (the summary tiles stack) instead
  of overflowing.

## 0.104.0
- **Alerts page now spans the full page width** like every other dashboard (it was rendering one column
  narrower), so the status band, open-alerts table and widgets all use the available space.
- **The "Last 7 days" and "Escalation & notifications" widgets** were moved under a single "Summary and
  setup" heading. (Their side-by-side sizing is corrected in 0.105.0.)

## 0.103.0
- **Building analytics area views redesigned.** Each area's Live view now shows a clean **trendline per metric**
  — **Temperature, Humidity and CO₂**, each with the **Today / 24 h / 7 d** toggle, the day's **min/max** and the
  threshold line — the same look as the Water page's "Level trends", in place of the old flat history graph.
  The Comfort and Occupancy gauges stay on top.

## 0.102.0
- **Set who's on call straight from the Alerts page.** The Escalation card now has an **On call dropdown** —
  pick anyone from your notification services (mobile apps, platform) and it's saved immediately, no need to
  open the integration options.
- **"persistent_notification" now reads "Platform only"** everywhere it showed before (the On-call status tile,
  the Open-alerts header, and the Escalation card's on-call / primary / last-sent rows), and `mobile_app_` push
  targets still show as just the person's name.
- **Alerts page reordered:** the **Last 7 days** summary and **Escalation & notifications** now sit between
  **Status** and **Open alerts**, so the context is above the live list instead of below it.

## 0.101.0
- **A proper device install on the commissioning screen.** The **"New device"** form now captures everything
  needed to set a device up in one go, not just model + name + area:
  - **Area is a dropdown** of your existing Home Assistant areas — pick one or type a new name.
  - **"Fitted to" (purpose) is always shown**, even for models that have no typical purpose (it used to be
    hidden for e.g. tilt sensors), so every device gets categorised at install.
  - **Location** — a **"📍 Use my location"** button stamps where the device is installed (the installer's GPS),
    so it appears on the device map straight away.
  - **Apply a settings profile** — copy a saved device's limits, intervals and settings onto the new one in a
    single step (filtered to matching models), for a consistent install.

## 0.100.0
- **Fixed: open faults showed no job.** A device that was offline for days (or any open alert) often had **no
  job at all**, while the Done column filled with "cleared by sensor". The rules loop was closing **every**
  auto-close job each minute — including alert-raised ones, whose rule key never matches — so they were marked
  done seconds after being raised. Alert jobs are now only reconciled by the alert sync (with its 20-minute
  clearance grace); they stay open until the fault actually clears. This is the big one.
- **Click a job to open it.** Every card now opens a **detail view**: description, area, device, source and
  trigger count, assignee, timestamps, the resolution write-up, and a full **activity timeline** (created →
  assigned → started → done, each with who and when). You can finally see *what was done* on a finished job.
- **Search and filters.** A search box (title, device, area, person) plus **priority** and **source** filters
  across the board.
- **Done no longer buries everything.** The Done column shows the most recent few; **"View all N completed"**
  opens a searchable **history** of every finished job — the standard fix for a Kanban board whose Done column
  has grown to hundreds of cards.
- **Assignee is a dropdown, and assigning sends a push.** Pick from your **Team workers and alert notify
  targets**; assigning a job **pushes a notification** to that person's phone (when a mobile target is known).
- **Richer "New job".** Creating a job is now a dialog with **heading, description, priority, area, assignee and
  an optional device**, instead of a single title box.
- **Alerts: Acknowledge *and* Clear.** Every open alert (including already-acknowledged ones) now has a **Clear**
  button, plus **Clear all** in the header — resolve a handled or stale alert and clear it off the board (a fault
  that's still present will be raised again). New `clear_alert` service for automations.

## 0.99.0
- **Clock in/out for each other — tracked and flagged.** Supervisors can still clock a worker in or out, but
  every clock now records **who did it**. When it wasn't the worker themselves, the event is tagged
  **“👤 by <name>”** and the header shows a **“clocked by someone else”** count — a clean audit trail against
  buddy-punching, with no extra friction. The `clock_in` / `clock_out` services take an optional **`by`** (and
  **`note`**), so NFC tags and automations can attribute the action too.
- **Shifts with late / early flags.** Give a worker a **scheduled start and end**; a clock-in after the start
  shows **“N min late”** (on the roster and in the event log) and a clock-out before the end shows **“N min
  early”**. A 5-minute grace keeps normal arrivals from being flagged.
- **Overtime.** Set a **weekly overtime threshold** per worker (e.g. 45 h). Hours over it each week are split out
  as **overtime** and, for hourly staff, paid at **1.5×** — shown in a new Overtime column and in the monthly
  total.
- **Leave & absence.** Mark a day as **annual leave, sick, day-off or public holiday** (🏖 on the roster). A day
  on leave is **no longer counted as an unexplained absence**, and leave is tallied per worker on the Payroll
  tab.
- **Export to CSV.** The Payroll tab has an **⇩ Export CSV** button that downloads the month's
  attendance and pay (days, hours, overtime, leave, gross) as a spreadsheet.
- Worker edit form now includes shift times and the overtime threshold; stored workers are migrated
  automatically, so nothing needs re-entering.
- **Mobile fixes.** The **Gateways** card's metrics now reflow to a 2×2 grid on a phone (the "connection"
  tile was clipping), and the **Team** roster cards no longer run a hair past the card edge. Audited every
  card at phone width — the status/fleet/tank bands and the rest already scale correctly.

## 0.98.0
- **Fixed: offline devices closing themselves.** A still-offline device could have its job marked **Done
  ("cleared by sensor")** and then re-raised, so the same device showed up in both **To do** and **Done**. The
  cause was a flapping alert: a device that misses a few uplinks briefly drops off the open-alerts list, and the
  job was closed on that blip. A swept job now only auto-closes after its alert has **stayed clear for 20
  minutes** — a momentary reappearance cancels the close. While the alert is live, the job's trigger count stays
  up to date.
- **New: jobs auto-create every 30 minutes.** You no longer have to press the button for jobs to appear. A
  background check runs **every 30 minutes** (and shortly after startup) to raise a job for each open site alert
  and reconcile the existing ones. The button is now **⟳ Check now** — the same check, on demand.
- **Richer job cards.** Each card now shows **when it was created and how long it's been open**, **how many times
  the fault has triggered** (e.g. *triggered 4×*), an **urgent** flag for critical jobs, and — for a self-closing
  job whose fault has cleared — a live **"✓ fault cleared · closing in 15m"** countdown. Auto-created jobs state
  the **reason** they were raised and are marked **auto-created**.
- **New: a write-up when you mark a job done.** Marking a job **Done** now opens a short dialog to record **who
  resolved it** and **what was done** (with one-tap chips for common fixes). The note shows on the done card, so
  there's a history of how each fault was handled. When the sensor closes a job itself, it records its own reason.

## 0.97.0
- **New: lite payroll on the Team page.** A **Payroll** tab shows, per worker and per month: **hours worked,
  days worked vs expected, days absent, and gross pay** — with a **total to pay** for the month and
  **‹ month ›** navigation to look back at previous months.
- **Pay per worker.** Each worker can be set to an **hourly rate** or a **fixed monthly salary**, plus their
  **days per week** (so "days not worked" is counted against what each person is expected to work — e.g. 6 days
  for farm staff). Hourly pay = clocked hours × rate; salaried pay shows in full with attendance alongside (not
  docked). Amounts use your site currency.
- Edit a worker (name, role, phone, pay) from a pencil on either the Roster or Payroll tab.

## 0.96.0
- **Fixed: swept jobs disappearing into Done.** Jobs raised by **Run now** were being auto-closed even while
  their alert was still open, so open (even critical) faults showed no job. Jobs are now matched to alerts by a
  **stable key** (not a volatile id), and — importantly — a job is **never auto-closed on a moment when the
  alerts can't be read** (e.g. during a restart). Open-alert jobs now stay in **To do** until the fault clears.
- **Auto-assign to on-call.** A swept job is **assigned to whoever is on call** for that alert (the person it was
  paged to, or whoever acknowledged it). If nobody is on call, the job is left unassigned.
- **"Needs assigning" warning.** Any open job with no one assigned now shows a **⚠ needs assigning** badge, so an
  unassigned job can't quietly sit on the board.

## 0.95.0
- **Jobs: a "Run now" button.** On the Jobs page, **⟳ Run now** scans the site's **open alerts** and raises a job
  for each one that doesn't have one yet — so existing / historic faults become jobs you can assign and track,
  not just alerts. Each swept job is tagged **"from an alert"** and **closes itself when the alert clears**
  (and the button never creates a duplicate for an alert that already has an open job).
- **Fixed: the Team card on mobile.** The roster now lays out as a labelled card per worker (clock-in method,
  status, today / this-week hours, location, and a full-width clock button) instead of an unreadable squashed
  table.

## 0.94.0
- **New: Team & clock-in.** A new **Team** dashboard: add your workers, and clock them in and out from the
  **Home Assistant mobile app** — new `milesight_lorawan.clock_in` / `clock_out` services you can wire to an
  actionable notification, a dashboard widget or an NFC tag. Each clock-in **stamps the time and the worker's
  GPS** (from their linked phone, or from latitude/longitude passed to the service).
- **Off-site clock-ins are blocked and recorded.** If a worker clocks in **beyond the site's radius** (default
  300 m from your Home Assistant location) the clock-in is **blocked, shown as "off-site clock-in blocked" and
  logged** with the distance — never counted as on-site. On-site hours roll up into **today / this-week
  timesheets**.
- **Team on the Overview.** A new **Team** tile on the single-pane Overview: who's on site, how many workers, and
  a badge when an off-site clock-in was blocked today.
- **Team sensor** on the gateway (`milesight_role: team`) exposes who's on site, timesheets and recent clock
  events for your own automations.

## 0.93.0
- **Jobs on the Overview.** The single-pane Overview now has a **Jobs** tile alongside the other systems: open
  jobs, how many are in progress and how many were **raised by the sensors**, with a red badge when a job is
  overdue — and a click straight through to the Jobs board.
- **Turn "create a job" on or off per rule.** The rule editor (Tune) now has a **＋ also create a job** toggle in
  the THEN clause, so you choose which rules raise a work order. For a rule that resolves itself (a tank low, a
  fridge over limit, a device offline) the toggle notes that the job **closes itself when the reading clears**.

## 0.92.0
- **New: Jobs — the plan → assign → record layer.** A new **Jobs** dashboard with a board (To do / In progress /
  Done): create a job, assign it to someone, start it and mark it done — all on the gateway, no entity ids to set.
- **The sensor → job loop.** Rules can now **raise a job** when they fire: the new *create a job* action is built
  into the Low-tank, Pump dry-run, Fridge-over-limit, Device-silent and Empty-trough rules by default. A job
  raised by a *sustained* rule (a tank low, a fridge over limit, a device offline) **closes itself when the
  reading clears** — marked "cleared by sensor" — so the loop runs end to end with no one having to tick it off.
  One open job per rule + target, so a flapping sensor never floods the board.
- **Jobs sensor** on the gateway (`milesight_role: jobs`) exposes open / in-progress / done counts and how many
  open jobs came from the sensors, for the Overview and your own automations.

## 0.91.0
- **The gateway is now on the Devices page.** A new **Gateway** section at the top shows each gateway with live
  status (online, packets today, devices heard, connection), a **click-through to its Home Assistant device
  page**, and a single **⚙ Gateway settings** button that opens the gateway's configuration (the Configure menu)
  — so you can reach Site information, Running costs, Alert escalation, Rules, network server and the rest from
  the dashboard. Extra gateways on the same hub appear as compact status rows.

## 0.90.3
- **"Recipes" is now "Rules"** (the dashboard, the card and the menus) — same feature, clearer name, and room to
  grow as we expand what rules can do.
- **Fixed: the rule Test / toggle / delete buttons.** They sent the rule id in a field (`id`) that the
  Home-Assistant WebSocket protocol reserves for its own request id, so the gateway rejected them
  ("expected str at 'id'"). Renamed to `recipe_id` — Test, the on/off toggles and Delete all work now.

## 0.90.2
- **Recipes: pick an area or device from a dropdown.** Scoping a recipe to "one area" or "one device" now lists
  the actual areas / devices that recipe can match (instead of a free-text box) — so there's nothing to type or
  mis-spell.
- **Recipes: "Test now" fixed.** It now always leaves a visible confirmation (a notification saying what the
  recipe would do, e.g. "would notify …, raise an alert") and shows an inline ✓/failure note on the button, so a
  test is never a silent no-op — even when no notify target is configured yet.

## 0.90.1
- **Overview tidy-up.** The system panels are now one **Systems** card that lays them out as **equal-size**,
  responsive tiles (uniform height, single-line labels) instead of separate cards that sized raggedly. Removed
  the **Site** identity block from the Overview — it was redundant on a glance page.

## 0.90.0
- **The Overview is now a real single pane of glass.** Rebuilt the site landing page so one screen shows the
  whole site:
  - **Header shortcuts are back** — the Overview now carries the same dashboard shortcut chips every other page
    has (with Recipes added), current page highlighted. The separate "Dashboards" button grid that **duplicated**
    them is gone.
  - **Status hero** — an at-a-glance "all systems normal / N need attention" with live tiles: open alerts,
    devices online, gateways, low battery and spend today, each a tap-through.
  - **Needs attention** — the open alerts, most severe first; it **collapses to nothing when all-clear**.
  - **Systems grid** — one summary card per system the site has, each with its real live numbers: **Energy &
    cost** (kW now, spent today, projected), **Water**, **Cold storage**, **Farm**, **Air & comfort**, **Fleet &
    devices**, **Recipes** and **Gateways** — tap any to drill in. Energy, Fleet, Recipes and Gateways are new
    here; the others now show three numbers instead of two.

## 0.89.1
- **Recipes: the tune editor is now fill-in-the-blank.** Editing a recipe reads as a sentence with inline
  editable chips — **WHEN** “any matching ▾ drops below `20`% for `2 h` ▾” / **THEN** “notify `on-call` ▾, + raise
  an alert” — instead of a plain form. Same fields, clearer at a glance. (Frontend only.)

## 0.89.0
- **Recipes — plain-language automations. 📋** A new **Recipes** page (and a small per-domain recipe strip on
  the Water, Energy, Farm, Cold storage and Devices dashboards). Set a condition in plain language, choose what
  happens — no YAML, no node graphs.
  - **Role-aware conditions:** "any tank", "any pump", "any fridge/freezer", "the lowest silo" resolve to the
    live set of matching devices every minute, so a device added next week is covered automatically. Scope a
    recipe to one area or one device instead if you prefer.
  - **Actions:** notify (reusing your alert on-call / primary targets, or any `notify.*` service), raise an
    alert, press a downlink button (pump off, valve, refill-ack), or log. Guards for "only during working
    hours" and "don't repeat within N minutes".
  - **Ten starter recipes**, one-tap enable: low tank, pump dry-run, fridge over limit, device silent, silo
    running low, spend spike, overnight flow, mains outage, weekly low-battery sweep, empty trough, left-the-farm
    (geofence). Browse them by category and tune any of them.
  - Runs entirely on the gateway — **engine-only, no cloud**. (A Home-Assistant-automation mirror for power users
    is planned for a later release.)

## 0.88.0
- **Running costs. 💰** Set four tariffs on the gateway (Gateway → Configure → **Running costs**) — electricity
  (c/kWh), water (per kL), diesel (per litre) and feed (per tonne) — and the integration turns the meters you
  already have into money. No new hardware.
  - A **Running costs** card on the **Energy** dashboard: a big **spend-today** figure with a **live ticker**
    (it ticks up at the current R/hour rate between readings, then snaps to the true meter total), **today /
    this month / projected month-end** tiles with vs-yesterday and vs-last-month trends, and a **cost
    leaderboard** ranking every load and resource by what it's costing today.
  - A small **water / diesel / feed cost-today strip** on the **Water** dashboard.
  - How it's worked out: electricity from each device's own kWh meter × your tariff (real metered energy);
    diesel and feed from how much the tank / silo level dropped × your per-litre / per-tonne price (refills and
    counter resets are never billed); water from metered flow. Currency follows your Home Assistant locale
    (defaults to **R**) and is overridable. Leave any tariff blank to hide that resource.
- **The Energy dashboard now installs for plain CT clamps and meters.** Any electricity-monitoring device
  (CT clamp, smart socket, electricity/gas meter) now adds the Energy dashboard automatically, even before you
  set a purpose on it — previously it stayed hidden until a device was given an energy/HVAC purpose. (Pump-wired
  clamps stay on the Farm dashboard.)

## 0.87.0
- **A few little touches. 🎃** Entirely optional, self-contained, and off-switchable (Gateway → Configure → Site
  → "Fun touches").
  - **Party mode** — type the Konami code (↑ ↑ ↓ ↓ ← → ← → B A) on any Milesight dashboard for a confetti burst
    and a hidden card showing your live fleet stats (devices, gateways online, uplinks today), the version and a
    cheeky one-liner.
  - **Seasonal micro-touches** — a small emoji joins the page-header titles around Halloween, the winter holidays
    and New Year's, with matching confetti/greeting in party mode (and a gentle snow drift in deep December).
  - Reads only data you already have; nothing is sent anywhere, and it never touches your sensors or dashboards'
    data. Turn it off and it all vanishes.

## 0.86.0
- **Water tanks and grain/feed silos are now separated.** The tank setup gained a **"What it holds"** choice —
  Water, Fuel/diesel, Grain or feed (silo), or Other liquid. Water, fuel and other liquids stay on the **Water**
  dashboard; **grain/feed silos move to a new "Silos" section on the Farm dashboard** (with their own band,
  table and level trends, and contents shown in tonnes). So silos no longer clutter the Water page.
  - Existing tanks default to "Water", so nothing moves until you set a tank to "Grain or feed".
- **Renaming a device now updates the main name everywhere.** Previously the discovered name was baked into the
  config-entry title, and renaming the device in Home Assistant only changed the device-registry name — the group
  header, cards and dashboards kept the old name. Now, when you rename a Milesight device, the integration syncs
  that name to the entry title, so the new name shows across the group header, the cards and every dashboard.

## 0.85.0
- **Much simpler "Tank or silo" setup.** The old form showed every field at once (Length, Width, Cone height,
  density, theft settings…) no matter the shape — confusing, since an upright cylinder only needs a diameter and a
  height. It's now a short two-step flow:
  1. **Pick the shape.**
  2. **Enter only that shape's measurements** — e.g. an upright cylinder asks for diameter + height only; a silo
     adds the cone height; "any other shape" just asks for capacity. Each step shows plain guidance for what to
     measure, and the live capacity so you can sanity-check it.
  - The **optional alerts** (low level, refill detection, theft/sudden-drop, density-for-weight) come after the
    measurements, clearly marked optional with sensible defaults — no need to touch them for a basic tank.
  - Measurements that don't apply to the chosen shape are cleared automatically, so switching shape can't leave
    stale values skewing the capacity.

## 0.84.0
- **"Purpose (what it is fitted to)" now shows on every device.** The step used to appear only when the model had
  a matching purpose, so sensors like the EM500-PP (pipe pressure) or EM500-LGT (light) showed no Purpose option
  at all. It's now offered on every device; when a model matches no specific purpose, the selector falls back to
  the full catalogue so you can still categorise it.
  - Note: the EM500 / level range (EM500-UDL, EM500-SWL, EM310-UDL, EM410-RDL, EM400-UDL) already map to the tank
    & level purposes (water tank, fuel tank, silo, flood…). If a level device wasn't showing Purpose before, it
    will now.
  - A purpose only *takes effect* when it suits the device's sensor type (a temperature purpose needs a
    temperature sensor); the dashboards and alerts it drives stay correct, so an unmatched pick simply does
    nothing rather than creating broken cards.

## 0.83.0
- **Site name in the sidebar header (top-left), at last.** Home Assistant has no built-in setting for that
  "Home Assistant" title — it's hard-coded in the frontend, and the earlier "use the company name as HA's name"
  option only changed the instance name (browser tab), not the sidebar. Because this integration already loads
  its card bundle across the whole frontend, it now sets the sidebar title itself:
  - **On by default**, showing your **Site company name** (Gateway → Configure → Site), falling back to the Home
    Assistant instance name if no company is set.
  - **Set a custom title** or **turn it off** under Gateway → Configure → Site ("Show the site name in the
    sidebar header" + an optional custom title).
  - Applied for every user and re-applied after navigation/theme changes; it degrades silently if a future HA
    frontend changes the sidebar's structure (your dashboards are unaffected).

## 0.82.0
- **Richer device pages (all device types).** Opening a device now shows:
  - **Key metrics as a row of gauges** — the 4–5 most important readings for that device type, each colour-zoned
    (e.g. an air sensor: CO₂, temperature, humidity, PM2.5, pressure; a fridge: temperature band; a pump: current,
    power, duty). The gauges carry the alert colour, so a value out of range is obvious at a glance. (A tank keeps
    its animated level visual.)
  - **A multi-property trend** (`custom:milesight-multitrend-card`) — those same key readings on one chart, each
    auto-scaled so the shapes are comparable, with a live legend showing each one's current value, and a
    Today / 24 h / 7 d toggle.
  - **A "Readings log" table** (`custom:milesight-readings-table-card`) — the raw Activity timestamp list is
    replaced with a time-aligned table of the actual values (Time + one column per key property, ~12 rows, most
    recent first). Values past a limit are highlighted.
  - The remaining readings stay in a compact **"Other readings"** grid; controls and the walk-test action are
    unchanged. These two new cards can also be dropped onto any dashboard on their own.

## 0.81.0
- **Trendlines wired into the dashboards + device pages.**
  - **New self-discovering grid (`custom:milesight-trendline-grid-card`)** — drops a small grid of trendlines, one
    per matching sensor, found automatically (no entity ids to type). It's placed on:
    - **Cold chain → "Temperature trends"** — one per fridge/freezer.
    - **Water → "Level trends"** — one per tank.
    - **Building analytics → "CO₂ trends"** — one per CO₂ sensor.
  - **Device pages** now show the full trendline (threshold flash + day min/max) for the primary reading when that
    sensor has a purpose limit (fridge temp, tank %, CO₂); other sensors keep the compact sparkline.
  - Sensors that carry a purpose limit are tagged (`ms_trend` = `cold_chain` / `temperature` / `tank` / `air`) so
    the grid can find them; the grid also accepts a custom `match`, an `area` filter, `columns` and a `window`.

## 0.80.0
- **New trendline card (`custom:milesight-trendline-card`) with threshold flashing.** A compact daily trendline
  for any sensor:
  - **Flashes when the value crosses a threshold** — a red glow + pulsing value for a high limit, amber for a low
    one. The breached part of the line turns the alert colour with a pulsing marker at the live point, and an
    `OVER` / `UNDER` pill appears next to the reading.
  - **Day min and max with the time each happened**, marked on the line (blue = min, orange = max).
  - **Thresholds are reused from the device's purpose limits** — the cold-chain temperature alarm band, the tank
    low-level %, and the CO₂ limit are exposed on their entities (`ms_limit_high` / `ms_limit_low`) so the card
    flashes on the same limits your alerts use. Both a high and a low limit together draw a band (flash when
    outside either edge). You can also set `max` / `min` directly on the card.
  - **Window toggle** — Today (midnight→now) by default, with Last 24 h and Last 7 d; min/max follow the window.
  - The existing mini `milesight-trend-card` sparkline is unchanged.

## 0.79.0
- **New dedicated "Devices" page.** The full device list used to be a tab buried under Maintenance (and before
  that, a standalone page that was merged away); it's now back as its own always-visible sidebar page, installed
  on every site.
  - **Header + fleet-health band** at the top (online, batteries due, offline, weak signal, firmware).
  - **Every device in one sortable table** — Device, Model, Area, **Battery %**, **Last update**, RSSI, SNR, SF,
    packet loss and firmware. "Last update" shows a relative time for the last day (e.g. "4m ago") and the date
    beyond that.
  - **Filters at the top:** quick-filter chips (All / Online / Offline / Low battery / Weak signal), an **area
    dropdown**, and the free-text filter box. Click any column header to sort (your choice is remembered).
  - **Row highlighting** — a row tints amber for a low battery and red when a device is offline, with an icon in
    the first cell; individual cells past their threshold (weak RSSI/SNR, high SF, packet loss) are emphasised.
  - **Click a row to open that device's page** (signal history, battery forecast, service log and its sensors).
  - The table card gained reusable **filter chips** (`filters:`) and an **area dropdown** (`area_filter:`) that
    any dashboard can use.

## 0.78.1
- **Ecowitt WS90 wind now reads in km/h, with a readable compass direction.**
  - **Wind speed and gust default to km/h.** The station's register is 0.1 m/s; the template now scales it ×3.6
    (scale `0.36`, unit `km/h`) so the entities read in km/h out of the box. For example 0.5 m/s now shows as
    **1.8 km/h**. (Prefer m/s? Edit those two channel-map lines back to scale `0.1`, unit `m/s`.)
  - **Wind direction gets a companion "Wind direction (compass)" sensor** showing the 16-point compass point
    (N, NNE, NE, … — e.g. 258° → **WSW**). The numeric degrees sensor stays, so wind-rose history and graphs are
    unaffected.
  - New channel-map option **`compass`**: mark any bearing-in-degrees channel with it to get the readable
    compass text sensor alongside the degrees.

  **To apply to an already-configured WS90:** re-apply the Ecowitt WS90 template (integration → Configure →
  Modbus templates), or edit the stored channel-map lines — set the wind-speed/gust lines to `… ; km/h ; 0.36`
  and append ` ; compass` to the wind-direction line.

## 0.78.0
- **Overview landing page decluttered.** The masthead was repeating what the page already showed below it, and
  carried stale labels now that the dashboards have been reorganised:
  - **Removed the duplicate stat chips and nav tabs from the Overview masthead.** Those online/gateway/alert chips
    duplicated the Status band directly beneath them, and the sidebar nav tabs duplicated the Dashboards grid at
    the foot of the page. The masthead is now just the title and subtitle; the Status band and Dashboards grid are
    the single source for each. (Operational dashboards keep their masthead chips and nav — only the landing page
    drops them.)
  - **"Tanks & water" → "Water"** on the Operations domain card and its editor dropdown, matching the renamed
    Water dashboard.
  - **Open-alerts count now matches the Status band.** The masthead and the band disagreed (e.g. "19" vs "6")
    because the masthead counted every open alert including acknowledged ones. Both now count unacknowledged
    alerts, so the number is consistent everywhere.
  - **Refreshed the sibling-dashboard nav order** (`alerts, maintenance, water, analytics, farm, cold-chain,
    energy, retail, washroom, coop`) — the old order still referenced the retired `tanks` slug and omitted the
    newer Alerts, Retail and Washroom pages.

## 0.77.0
- **New dedicated Alerts dashboard — one home for every alert.** The open-alerts card was repeated on Water, Coop,
  Washroom and the landing page, all showing the same site-wide list. It's now consolidated onto a single
  **always-visible Alerts page**:
  - **Status band** (`milesight-alerts-band`): open now, escalated, acknowledged, average ack time, who's on call.
  - **Open alerts** — the interactive acknowledge / snooze card.
  - **Last 7 days** — the alert summary (count, MTTA, by category, noisiest sources).
  - **Escalation & notifications** (`milesight-escalation-card`): who's on call, the escalation chain, escalate-after
    time, quiet hours, snooze window and the notify channels — read from the gateway — with a **Configure
    notifications** button that opens the integration's settings.
  - The duplicated alerts card was removed from the other dashboards; their status bands' "Open alerts" tile now
    links to the Alerts page. The Alerts page installs on every site.

## 0.76.0
- **"Water Level" renamed to "Water" under a fresh sidebar slug (`milesight-water`).** If you'd hand-edited or
  half-deleted the old "Tanks & alerts" dashboard, it could come back blank and refuse to delete because the old
  `milesight-tanks` slug was stuck in the integration's stored state. On update the old slug is now removed and a
  **brand-new "Water" dashboard** is created with the full Water command center (band, alerts, tanks table,
  supply & refills, troughs, flood), so there's nothing stale to fight. Alert deep-links and card navigation now
  point at the new slug.

## 0.75.0
- **Distribution & quality pass.**
  - **Persistence robustness sweep.** Audited every tracker's save scheduling. Fixed a second instance of the
    "delay resets before it fires" bug (after the area / retail fix in 0.69): the gateway-stats save was scheduled
    with a 60 s delay from the 60 s tick, so on a quiet gateway it never flushed and packet counts / last-heard
    only persisted on a clean shutdown (lost on a crash). Now saved within each tick. A regression test guards the
    pattern across the area, retail and hub trackers.
  - **System Health panel.** Settings → System → System information now shows a Milesight section: gateways online,
    devices set up, and whether the built-in LoRaWAN server is running.
  - **Code owner** added to the manifest (required for HACS / hassfest and the HA Quality Scale).

## 0.74.0
- **New Smart Washroom / Facilities dashboard.** A whole new use case built from the device catalogue — Milesight's
  smart-restroom stack. Auto-installs when a washroom sensor (GS301 odour, WS201 supplies, VS330 occupancy,
  GS601 vape) or a **Toilet / washroom** purpose is present.
  - A new gateway `washroom` sensor groups every washroom device **by Home Assistant area into one card per
    restroom**, rolling up cleanliness (odour from NH₃/H₂S), consumables (soap / paper / towels %), traffic
    (visits since clean, with a cleaning-progress bar), air (CO₂), noise (dB) and events (vaping, leak, smoke).
  - **Band** (`milesight-washroom-band`): need cleaning, low supplies, odour / air, alerts, occupied now.
  - **Per-room cards** (`milesight-washroom-card`): cleanliness, occupancy, CO₂, noise, consumable bars with low
    (amber) / out (red) thresholds, cleaning progress, and red/amber event flags — the worst rooms sort first.
  - Reuses the alerts card for acknowledge / snooze, so a vaping event or an empty dispenser is actionable.

## 0.73.0
- **Electric fence monitor — new fit-for-purpose security use case.** Wire an energizer's fault relay to an
  EM300-MCS contact (closed = energized, **open = fault**) and set the device's purpose to **Electric fence
  (energizer monitor)**. A boolean per fence line, grouped under **Security**.
  - New **Perimeter and security** section on the site landing page with a `milesight-fence-card`: one tile per
    fence line, **Energized** (green) or **Fault** (red, with how long), self-discovering and area-scopeable.
  - Alerts: a **critical "Electric fence fault"** (security category) when the line stays faulted past its
    debounce — power loss, a break or a short — with acknowledge / snooze and phone push.
  - Appears automatically on the landing page once a fence is set up.

## 0.72.0
- **Flood / drain early-warning sensor — new fit-for-purpose use case.** Set a level sensor (EM500-UDL, radar …)
  mounted over a drain, culvert, under a bridge or on a river to the **Flood / drain level (early warning)**
  purpose. It reports water level (cm) and rate of rise, and now has a **danger level** setting:
  - New **Flood & early warning** section on the Water Level dashboard with a `milesight-flood-card`: a dam /
    channel visual showing the water rising toward a dashed **danger line**, the level, the rate of rise
    (↑ cm/h) and a **Normal / Rising / DANGER** status per sensor.
  - Alerts: **"Flood warning"** (critical) when the level reaches the danger mark — early warning to act — on top
    of the existing "Water rising fast" rate alarm.
  - A flood sensor installs the Water Level dashboard on its own.
- **Dam / water-body visual.** The animated level vessel already draws tanks, silos and bins; this confirms and
  uses the **dam** shape for open water bodies (dams, pools, rivers) and the flood channel, so a dam renders as a
  banked water body, not a cylinder.

## 0.71.0
- **Water troughs for livestock on the Water Level dashboard.** A new **Water trough (float switch)** purpose
  (fit-for-purpose dropdown) turns an EM300-MCS magnetic contact into a drinking-trough monitor: wire a float
  switch so the contact **opens when the trough is empty**.
  - New **Drinking troughs** card (`milesight-trough-card`): one tile per trough, Empty (red, with how long) or
    OK (green), self-discovering and area-scopeable.
  - The supply band gains a **Troughs** tile (e.g. "2/3 · 1 empty") when any trough is set up.
  - Alerts: a trough empty beyond its debounce raises **"Water trough empty"** (tank category) with
    acknowledge / snooze, instead of a generic "left open".
  - A trough tags the site for the Water Level dashboard, so the page installs itself for a trough-only site too.

## 0.70.0
- **"Tanks & alerts" is now "Water Level" — rebuilt as a production command center.** Same dashboard
  (URL unchanged, so existing links keep working), reworked from the ground up for tank / water-level operations,
  informed by how industrial tank-monitoring systems present this data:
  - **Supply band** (`milesight-tank-band`): **total stored** (auto-scaled L → m³, or tonnes for silos with a
    density), **lowest tank**, **needs refill** (with soonest days), **days of supply** (soonest to empty), and
    **leaks / drops** — self-discovering, colour-coded, tap through to the tanks.
  - **Needs attention**: the interactive open-alerts card (low / critical level, leak / sudden drop, offline) with
    acknowledge / snooze.
  - **Tanks & silos** table and a new **Supply & refills** card (`milesight-tank-supply-card`): days-of-supply
    bars sorted soonest-first with a reorder flag, plus a recent-refills list (when + amount added).
  - **Overview + Live tabs**: the Overview leads; the per-tank gauges, sliders and a combined **30-day level
    history** (native Home Assistant graph) move to the Live tab.
- Tank sensors now expose free space, mass, empty-at time and last-refill (time + amount) on the `tank` role, so
  the cards can show supply and refills without extra setup.

## 0.69.0
- **Fixed: occupancy history was lost on a crash / hard restart.** The hourly occupancy heat-map (and the new
  retail footfall series) scheduled its save with a 120 s delay, but the tracker samples every 60 s — so the
  timer was reset on every sample and *never fired*. The data only reached disk on a clean shutdown; a crash or a
  hard restart lost the day's history. The save delay is now shorter than the sample interval, so the history
  persists continuously (every ~30 s) and survives restarts. Per-device occupancy analytics (peak, sessions,
  person-minutes, people in/out) were already saved on every uplink and were not affected.
- **Every generated tab now has the full-width header.** The Maintenance **Map** tab was a panel view with no
  masthead; it is now a sections view with the standard page header. (The farm / tanks / energy / retail "Live"
  tabs already carry it — a regression test now locks that in for all of them.)
  - Note: a dashboard you edited by hand in Home Assistant is kept as-is and not regenerated. If a tab is missing
    its header, delete that dashboard (Settings → Dashboards) and reload the Milesight integration — it rebuilds
    fresh with the current layout.

## 0.68.0
- **New Retail dashboard — one page for a store.** Auto-installs when a VS-series people counter is present.
  A command-center Overview brings together footfall, dwell, cold-chain compliance, power and air:
  - **Store insights band** (`milesight-retail-band`): people in today (vs yesterday), in store now (+ peak),
    average dwell, staff-at-counter coverage, and fridge compliance — self-discovering, tap through to detail.
  - **Footfall today** (`milesight-footfall-card`): hourly in/out bars with the net-in-store line, plus a
    per-entrance in / out / net table and a store total.
  - **Zones** (`milesight-zones-card`): average customer dwell per zone (from VS121/321 AI counters) and
    staff-coverage time for any sensor set to the new **Counter / staff zone** purpose.
  - Reuses the cold-chain band + table, the mains / load-summary power cards, and the air-quality gauges, so a
    store sees fridges, energy and shopper comfort on the same page.
- **Store-level footfall engine.** A new gateway `retail` sensor aggregates the people counters: visitors today,
  in-store-now (net in − out), peak and peak time, per-entrance totals, and an hourly in/out series that survives
  restarts. **Average dwell** is measured directly from passage counters (VS350) when available, otherwise
  estimated store-wide from footfall and occupancy (Little's Law) — the tile says which.
- **New purpose: Counter / staff zone.** Assign it to a people/occupancy sensor at the till to track staff
  coverage; VS-series people counters now also tag a site "retail" so the page installs itself.

## 0.67.0
- **Grid sizing made correct by default on every always-full-width card.** Audited all eight dashboards:
  the per-device page (`milesight-device-panel`), the table card (`milesight-table-card`) and the level/fill card
  (`milesight-level-card`) now declare `getGridOptions` (columns full, min 12) in the card itself — so they size
  to full width and never show Home Assistant's "this card doesn't support resizing" notice, even when dropped in
  without `grid_options:` in YAML. The small tiles that belong in multi-column rows (gauge, trend, device, gateway)
  stay flexible on purpose. No visible change to the shipped dashboards — they already set these explicitly — this
  just makes the standard hold by default.

## 0.66.0
- **Building dashboard rebuilt as a command center.** The old single "Areas" view is now an **Overview** that
  opens with an at-a-glance **building band** of five self-discovering tiles — **Comfort** (with how many areas
  are comfortable), **Air quality** (worst-pollutant level + score), **People** (occupied areas), **Avg CO₂**,
  and **Avg temperature** — colour-coded and tapping through to the per-area detail. New `milesight-building-band`.
- **Air quality, back where it belongs.** The CO₂ / PM2.5 / TVOC / humidity gauges (pulled off the landing page in
  0.62) return here as a self-discovering **Air quality now** row — new `milesight-air-card` draws a gauge for each
  average the site actually measures (an AM307 with no PM simply shows fewer), with good / warn / bad zones and ticks.
- **Comfort, occupancy and utilisation kept.** Comfort-per-area table, the today / yesterday occupancy heatmaps,
  and the opening-hours utilisation table all stay, now under the new header.
- **Overview + Live tabs.** The generated per-area gauges (comfort, occupancy, temp, CO₂, 24 h history) move to a
  second **Live** tab behind the Overview — same two-tier pattern as Cold storage, nothing lost.

## 0.65.0
- **Cold storage rebuilt — now compliance-first.** The Overview is a cold-chain command center: a **status band**
  (in range now, excursions today, 7-day time-in-range, compressors, doors) over the units table and day-log.
  New `milesight-coldchain-band` card.
- **Compliance brought front and centre.** New `milesight-compliance-card` surfaces the report engine that was
  buried in markdown: the **time in range**, **one-tap PDF reports** (last week / month), **corrective actions**
  (excursions needing an action flagged red, click to log one), and the **recent reports** with a PDF link and a
  compliant / attention status each. Exactly what a food-safety or HACCP audit asks for.
- **Tabs rationalized.** Cold storage had a duplicate "Units" tab (one from the bundled dashboard, one generated).
  It's now one clean set — **Overview · Units · Trends · Compliance · Compressors** — and every tab has the
  full-width header.

## 0.64.0
- **Maintenance is now a fleet-health command center.** The plain-text summary line on the Overview is replaced
  by a **fleet-health band** of five self-discovering tiles — online, batteries due (with the soonest date),
  offline > 24 h (with the longest), weak signal, and firmware (mixed models) — colour-coded and tapping through
  to the relevant tab. New `milesight-fleet-band` card.
  - The Overview's **Batteries** table now lists only batteries that **need attention** (low or due within 90
    days) instead of every device; the full battery list stays on the Devices tab and in the CSV export. New
    `batteries_due` table preset.

## 0.63.0
- **Power & Energy page rebuilt.** The energy dashboard was just a loads table and a one-line mains alert; it's
  now a power command center: a **demand** strip (load now in kW — or total amps when no voltage is set —
  running loads, after-hours, highest duty) with the **top consumers by run time**, a **mains board** showing
  live/outage, the three **phase currents** as bars, **phase imbalance** and total load, and the loads table.
  - New `milesight-mains-card` and `milesight-load-summary-card` — self-discovering by role (`mains`, `load`).
  - The mains sensor now also reports **total current and total kW** (when the mains voltage is configured), so
    the cards can show real demand — data the clamp was collecting but the dashboard never showed.

## 0.62.0
- **Production command-center landing page.** The site overview is rebuilt as an operations dashboard: a
  **status band** (open alerts, site health, gateways, devices, power/mains) answering "is everything OK right
  now", the live **alerts** card, and a **purpose-fit operations grid** — one summary card per operational
  domain the site actually has (tanks, cold chain, energy, climate, farm, coop), each showing a status badge,
  two headline numbers and the one thing wrong, linking to its dashboard. The site banner moves to the foot.
  The detailed building / air-quality / per-area views remain on the Building analytics dashboard.
  - New `milesight-status-band` and `milesight-domain-card` cards — both self-discovering by role, no entity ids.
  - The grid is driven by the site's device tags, so a site only sees the domains it has.
- **Every tab now has the header.** The auto-generated **"Live" views** (per-device tank, cold-chain, farm and
  site gauges) were the last pages without a masthead — they now get the same full-width page-header, so there
  are no header-less tabs left anywhere.

## 0.61.0
- **New Chicken coop dashboard.** A ready-made coop page built from the existing cards: full-width header, open
  alerts (with acknowledge / snooze), **feed & water** levels (the feed renders as a silo, water as a tank),
  **climate** (temperature / humidity / CO₂), **door & light-level** status, a live-controls area card, and
  links to the two coop automations. It installs itself when any device is assigned to a **"Chicken coop"**
  area, and finds the sensors by that area — no entity ids to edit. Add a sensor to the coop area and it appears.
- **Coop purposes in the dropdown.** Configure → Purpose now offers **Coop drinker (water)**, **Coop feeder
  (feed)**, **Coop pop-hole / door** and **Coop climate**. They use the usual device groups (so alerts and the
  cards keep working) but set poultry-friendly defaults — frost alert at 2 °C, pop-hole left-open at 15 min — and
  tagging any device with one installs the coop page. You can set up the coop by purpose, by area, or both.
- **Cards can scope to a Home Assistant area.** The level and table cards gained an `area:` option, so the same
  cards can be pointed at one area (coop, nursery, barn 2 …). This is what makes the coop page dynamic.
- **Two coop automations (blueprints).** *Coop lights by daylight* — the EM500-LGT drives supplemental lights to
  hold a steady day length for laying, on below a lux threshold during a lighting window and off after it.
  *Coop heater by temperature* — a heater on a UC relay (or any switch) holds a minimum temperature with
  hysteresis and a fail-safe cut-out if the probe drops out. Both target any switch, including UC relay outputs.

## 0.60.0
- **Cold-chain log is now phone-friendly.** The last wide markdown table is gone. The per-unit 7-day log is a
  new `milesight-coldlog-card`: one block per fridge/freezer with a horizontally-scrollable strip of day cells,
  each showing min–max and coloured green (in range), amber (minutes out of range) or red (excursions). Reads
  cleanly on a phone, where cold-chain is most often checked.
- **See how the alerting itself is doing.** New `milesight-alert-summary-card` surfaces the "last 7 days" data
  the integration was already computing but never showed: total alerts and how many were critical, **mean time
  to acknowledge**, how many were never acknowledged or escalated, a by-category breakdown, and the **noisiest
  sources** — so you can tune thresholds and quiet the sensors that cry wolf. Added to the Tanks & Alerts page.
- **Acknowledge all.** The alerts card gained an "Acknowledge all" button when more than one alert is open.

## 0.59.0
- **The page header is always full width.** The masthead now declares a full-width layout, so it spans the page
  edge-to-edge in the sections view and no longer shows the "doesn't support resizing" warning. Same for the
  onboarding and alerts cards. Every shipped header also carries an explicit full-width option.
- **Gauges show their scale again.** The generated gauges (CO₂, PM2.5, TVOC, building health, device thresholds …)
  now draw their tick/number scale around the dial, so you can read the value against the coloured zones at a
  glance — consistently on every page, not just the per-device views.
- **Every page has the header — including the landing page.** The site landing/Overview page now leads with the
  same full-width header (site, title, live health strip and cross-page navigation) above its info banner, so it
  matches the other dashboards instead of being the odd one out.

## 0.58.0
- **Act on alerts from the dashboard.** New `milesight-alerts-card` lists the open alerts the escalation engine
  is tracking and lets anyone **Acknowledge** or **Snooze** them right there — the same actions as the phone
  push, so a problem can be closed out from the wall tablet without digging through notifications. Each alert
  shows its severity (red/amber), category, when it started, its escalation status (waiting → paged → escalated
  → acknowledged) and who acknowledged it. The card also shows **who is on call now**, so it's clear who was
  paged; it reads "All clear" when nothing is open. Deployed on the Tanks & Alerts dashboard.
  - New **`snooze_alert`** service (alert_id, optional minutes) to match the existing `acknowledge_alert`.
  - The gateway's alerts sensor now also reports **on-call / backup people** and the snooze default, so the
    card needs no configuration.
  - The first-run onboarding checklist gained an **"Alerting set up"** step, so a new install is nudged to set
    up who gets paged — not just to wire up sensors.
- **A render guard in CI so a broken card can't ship.** Every push and tag now runs a headless browser that
  instantiates every card and every table preset against sample data and **fails the build on any console
  error or empty render** (`tests/cards/render.cjs`, wired into `.github/workflows/validate.yml`). This is the
  same check that was being run by hand each release — now automatic, before HACS pushes an update to a farm.

## 0.57.0
- **Every list is now a table.** The sections that were still markdown lists are rebuilt with the highlighting
  table card, so they sort, filter, export to CSV and tint problem rows red/amber like the rest of the app:
  - **Batteries** and **Service history** (Maintenance), **Gateways** (Signal) — new `batteries`, `service`
    and `gateways` presets. Batteries sort by time-to-replace and go red when a cell is critical.
  - **Comfort per area** and **Utilisation** (Building analytics) — new `comfort` and `utilisation` presets.
    The table card gained an **attribute-match** source so it can tabulate the analytics sensors (tagged by
    `kind` / area), not only role sensors.
  - **Tanks & silos** (Tanks) now has a sortable table under the vessel graphics.
  - The occupancy heatmap, the open-alerts and irrigation/frost banners stay as they are — a table would be a
    worse fit for status and per-hour data.
- **The page header is on every tab.** The Maintenance **Devices** and **Signal** sub-views now carry the same
  masthead (site, title, health strip and cross-page nav) as every other page, so no tab looks half-built.

## 0.56.0
- **First-run onboarding checklist.** A new `milesight-onboarding` card guides a brand-new install through
  setup with a live, self-checking list — **gateway online, devices added, data arriving, purposes assigned** —
  each step reading the real state and ticking itself off as the system comes up. The whole card hides once the
  system is set up, so it never clutters an established site. It leads both the site landing page and the
  always-present Maintenance dashboard, so a fresh install sees it even before the landing page is generated.
  - Production-minded: the **"data arriving"** step turns **red** when devices are added but none are reporting
    (silent sensors are a safety risk on a farm, not a cosmetic issue) and the card stays visible in that state
    even after it was dismissed. Steps link straight to the integration/device pages that fix them.
- **Cross-page navigation in the header.** The page header now shows a navigation strip linking every Milesight
  dashboard in the sidebar (and the site landing page), with the current page highlighted, so the generated
  pages feel like one app. It discovers the pages itself from the sidebar; set `nav: false` to hide the strip.
- **Polished empty states across the cards.** Tables, the level card and the device page now show a clear,
  icon-led empty state that distinguishes **"not set up yet"** (actionable guidance — which sensor to add and
  where to assign its purpose) from **"data not arriving"**. In particular, a device table whose rows are all
  offline now shows a red **safety banner** ("Every device is offline — check the gateway and its network link")
  above the data, so an all-quiet fleet reads as a warning rather than a normal-looking table.

## 0.55.0
- **The remaining dashboards rebuilt with the card system.** Cold chain, Energy and Farm no longer use plain
  markdown tables — they now use the highlighting table card, so a problem row tints red/amber with an icon, cells
  past a threshold stand out, and each table has filtering, CSV export, sorting and click-through to the device,
  like the rest of the app.
  - New table presets: **cold_chain** (fridges/freezers — now, allowed range, min/max, time out of range, door),
    **compressors**, **loads** (energy), **pumps** and **pivots**.
  - The table card gained an **entities-by-role** data source, so it can tabulate one row per device from the
    device sensors directly (not only from a single aggregate sensor).
  - Irrigation/frost and mains stay as status alerts (the right form for them); per-unit history logs stay as a
    drill-down beneath the tables.

## 0.54.0
- **A consistent page header on every generated dashboard.** New `milesight-page-header` card gives each page a
  masthead: the site name, the page title and a one-line description of what the page is for, plus a live health
  strip — **devices online, gateways online, open alerts** — so "is everything OK?" is answered at the top of
  every page. It derives those figures itself (no entity IDs to set) and themes to light/dark.
- Deployed to all six shipped dashboards — **Maintenance, Tanks & Alerts, Farm, Cold chain, Energy, Analytics** —
  each with a fitting title, subtitle and icon. The site landing page keeps its richer banner; the device page
  keeps its own device header; so every page now reads as part of one product.

## 0.53.0
- **Gauge scale labels.** Arc and half gauges now draw a tick scale with value labels around the dial (with the
  min/max endpoints labelled), like a classic instrument — so you can read the value against the zones at a
  glance. On by default for arc/half; set `ticks: false` to hide, `tick_count:` to change density. The compact
  gauges in the generated dashboards keep ticks off to stay tidy.
- **Classic-gauge fallback.** A new **"Use Home Assistant's built-in gauges"** option (gateway → Configure → site
  info) makes the generated dashboards emit the built-in `gauge` instead of the custom card — a safety switch if
  the custom cards ever don't load. (The custom cards auto-load and Home Assistant upgrades them once the bundle
  registers, so this is rarely needed.)

## 0.52.0
- **Gauge zones drawn on the track.** The gauge now paints its severity bands as coloured arcs on the dial —
  a green safe zone with amber/red danger zones — *behind* the needle (a value marker on the ring and bar),
  so you can see how close a reading is to its limits even when it's fine. Plain gauges (no severity) keep the
  single progress fill.
- **The gauge card now replaces the built-in gauges in the generated dashboards** (building analytics, the Live
  views, cold-chain temperature), so they get the zone bands, animation and light/dark theming automatically.
- Fixed a config clash: the gauge style is now set with **`shape:`** (arc / semicircle / ring / bar) instead of
  `type:`, which Lovelace reserves for the card type — so the style is settable from YAML and the editor, not
  only the live switcher.

## 0.51.0
- **Device page: threshold-aware gauge, real controls, and an activity timeline.**
  - **Cold-chain / climate gauge** now colours itself by the device's own temperature alarm band — green in range,
    red when too cold or too warm — and sizes its scale around the thresholds. (The temperature entity now exposes
    `alarm_low` / `alarm_high` / `min_today` / `max_today`.)
  - **Controls** are now real actions: a button entity presses, a switch toggles (showing On/Off), plus a quick
    **Walk test** link to the commissioning panel.
  - **Alerts** show as chips at the top of the page (out-of-range, low level/battery, problem sensors).
  - **Activity** timeline lists the device's recent events from the Home Assistant logbook.

## 0.50.0
- **Per-device page.** Clicking a device in any table now opens a dedicated, designed **device page** laid out
  by device type: a header (name, model · area, online, signal, battery), a type-specific **hero** (a tank's
  animated vessel, a probe's temperature gauge, an air sensor's CO₂ gauge, a pump's run-state + current gauge),
  a **trend** of the key metric, a tidy grid of the device's other **readings**, and any **controls**. It's a new
  self-contained card (`milesight-device-panel`) that reads the device from the page URL, shown in a new
  **Device** sub-view (with a back button) on the maintenance dashboard.
  - The device cards gained a chrome-less **bare mode** so they compose cleanly inside the page.
  - Table rows route to this page by default; set `link: more-info` on a table to keep the old dialog behaviour.

## 0.49.0
- **Table card: filter box, CSV export, remembered sort.** Tables with more than a few rows get a live **Filter**
  box; any table offers a **⭳ CSV** download of the current (filtered + sorted) rows; and the column sort you pick
  is **remembered per card** between visits.
- **New animated gauge card** (`milesight-gauge-card`) — a general gauge for any numeric entity that can replace
  the built-in ones. Four styles — **Arc**, **Half**, **Ring** and **Bar** — and the viewer can **switch style
  live** on the card (the choice is remembered). The value **animates** smoothly when it changes (needle sweep /
  arc fill), with severity bands (good / warning / critical) via `segments` or Home-Assistant-style `severity`.
  Themes to light and dark, with a visual config editor.

## 0.48.0
- **Table card: three more presets, click-through and sorting.**
  - **Presets** `offline`, `weak` and `firmware` join `devices`. The maintenance dashboard's **Offline**, **Weak or
    lossy** and **Firmware** sections are now tables too (the firmware table groups by model and flags mixed
    versions). Each preset carries its own columns, filter and highlight rules.
  - **Click a row → the device.** Rows open the device's more-info dialog (or its device page), so you can jump
    straight from a problem to the device. (A `device_id` is now included per device for this.)
  - **Click a column header to sort** (numeric or text, ascending/descending), with an arrow on the active column.
- The table remains fully overridable (columns, thresholds, row rules) and self-contained.

## 0.47.0
- **New table card with issue highlighting** (`milesight-table-card`). A compact, sortable device table that
  **faintly tints a whole row** when something's wrong — red for offline, amber for low battery — and **emphasises
  individual cells** past their threshold (weak RSSI/SNR, high spreading factor, packet loss), so problems jump out
  at a glance. Works in light and dark, with an optional "only show issues" mode. Ships a `devices` preset (columns
  + thresholds for the Milesight device shape); columns and rules are fully overridable.
- **Maintenance dashboard "All devices" is now this table** instead of a text list.
- Fixed: the **Tanks dashboard** animated-level grid (added in 0.46.0) is now actually wired into the shipped
  dashboard — the earlier change had been reverted by the resource-sync step before release.

## 0.46.0
- **Visual config editors for every card.** Adding a Milesight card now shows a proper form — entity pickers,
  dropdowns (vessel shape, contents), number boxes and toggles — instead of hand-edited YAML.
- **The Level card has an auto mode.** With no `entity` set it finds every tank/silo device on the site and draws
  a responsive grid of animated vessels (shape and colour per device, low/critical states). The shipped **Tanks &
  alerts** dashboard now shows this grid above the existing text summary — the emoji fill bar is replaced by real
  animated vessels, still with zero entity IDs to configure.

## 0.45.0
- **Four self-contained Lovelace cards**, shipped with the integration and auto-loaded — no HACS, no ApexCharts,
  no manual resource. They appear in the dashboard "Add card" picker as "Milesight …" and theme themselves to
  the user's dashboard (light and dark):
  - **Milesight Gateway** (`milesight-gateway-card`) — online, packets today, devices heard, connection path,
    location and clock.
  - **Milesight Device** (`milesight-device-card`) — battery ring, signal bars (RSSI quality), online + last-seen,
    the headline reading and an inline trend sparkline. Finds the device's battery/signal siblings automatically.
  - **Milesight Trend** (`milesight-trend-card`) — a lightweight SVG line/area chart over history for any sensor.
  - **Milesight Level** (`milesight-level-card`) — an animated fill that takes the shape of the vessel from the
    device's purpose: tank, silo, dam or waste bin, with a moving liquid surface, low-level colour states, and
    volume / capacity / days-left read from the sensor's attributes.
  Point a card at an entity and it fills in the rest; the cards also work with any Home Assistant entity, not
  only Milesight ones.

## 0.44.1
- **Configure now also sets the gateway clock.** Since "Configure gateway" is already logged in, it now pushes
  Home Assistant's time to the gateway as part of the same run (reported as "clock set from Home Assistant"). So
  every gateway setup/re-apply keeps the clock right — the closest to hands-off off-grid timekeeping without
  storing the admin password. Refresh stays read-only and does not touch the clock. The standalone "Sync clock
  from Home Assistant" button remains for on-demand use.

## 0.44.0
- **Sync the gateway clock from Home Assistant (off-grid time source).** A new "Sync clock from Home Assistant"
  button on a gateway's Settings sets the gateway's time to Home Assistant's current time, in the gateway's own
  timezone. For off-grid sites with no internet NTP, Home Assistant is the time source — no NTP server needed.
  Verified on UG65 fw60 (`yruo_system` set `time`, `set_type` 2). The admin password is used only for that login
  and never stored, so the sync is a deliberate action rather than an automatic background job.

## 0.43.0
- **Gateway location, stored in Home Assistant.** Each gateway's Settings now has a Latitude / Longitude field
  (with "Use Home Assistant's location" to fill it from HA's own coordinates). It's saved in Home Assistant, not
  on the gateway, so it works on every model regardless of whether the gateway firmware has a location field. The
  coordinates show in the Gateways list and are available for maps and coverage.

## 0.42.2
- **Clearer button label.** The gateway setup button is now "Configure gateway" for both a new and an
  already-added gateway (it previously read "Re-apply settings" when editing one, which didn't match the
  "Configure" wording used elsewhere).

## 0.42.1
- **Fix `POST …/integrations/mqtt → HTTP 409` when re-configuring a gateway.** A gateway whose application
  already had an MQTT integration (e.g. it was set up before on the old shared topics) rejected a second POST
  with 409. Configure now updates the existing integration in place (PUT) instead of trying to create another,
  so moving a gateway onto its per-gateway `milesight/ns/<eui>/…` topics works on gateways that were already
  configured.

## 0.42.0
- **Register a new device on a specific gateway's embedded network server.** When you add a device by hand
  (scan or type it in) and more than one gateway has its embedded MQTT server set up, the Add screen now shows
  an **"On which gateway"** picker, and the device is registered on that gateway's own network server only.
  - Each gateway configured for MQTT now gets its **own ns-api management channel** (`milesight/ns/<eui>/request`
    and `/response`) while the data pipeline stays shared (`milesight/uplink`), so Home Assistant can address one
    gateway's embedded server without the add-device request going to every gateway at once (which previously
    risked duplicate OTAA joins).
  - **Discovered** devices are unaffected: they register on the gateway that heard them, with no picker — the
    picker is only for a new device you add by hand.
  - Existing gateways get their per-gateway channel the next time you run **Configure → Add devices to the
    gateway** in the panel. The config-flow gateway remains a registration target via the hub-wide connection.
- Only the embedded-MQTT path is affected. The Semtech path is unchanged: there, all gateways feed Home
  Assistant's built-in network server and a device is registered once and heard by every gateway.

## 0.41.1
- **Add-a-device screen now names the gateways that will cover a device.** The per-network-server picker only
  appears when there is more than one network server set up; with a single network server (the usual case) the
  two gateways share one topic namespace and feed one network server, so a registered device is heard by both
  automatically. The screen now says so — e.g. "Covered by both gateways: Local Gateway, UG65 …" — instead of
  showing nothing. (The "On which gateway" dropdown was correctly hidden before; it is for multiple independent
  networks, not multiple gateways on one network.)

## 0.41.0
Milestone release consolidating the gateway and commissioning work since 0.40.0.

### Highlights
- **Zero-touch gateway configuration over the LAN, verified on real hardware (UG65 fw 60, UG56):** Home Assistant
  logs into the gateway and sets it up — points the Semtech packet forwarder at HA and/or creates the embedded
  network-server MQTT application — with nothing touched on the gateway's own web page. The firmware-specific login
  (router web session for `/cgi`, JWT for the REST API) is handled automatically.
- **Commissioning panel — Gateways tab:** add & configure, a live gateway list with status, **Refresh from gateway**
  (reads the real Semtech/MQTT config and sets the connection label authoritatively), re-apply settings, and forget.
- **Discovered devices & gateways in the panel:** the items Home Assistant auto-discovers now appear in the panel
  with Add / Configure / Ignore, so an installer never has to leave the screen.
- **Choose which gateway to register a device on** when more than one is set up for provisioning.
- Connection labels reflect what was configured (not only what has been heard), and the Gateways tab shows the real
  connection paths ("Semtech UDP + MQTT").

### Fixed
- Integration going red after a reload (an unload callback returned a Task on HA/Python 3.14).
- Gateway device-list attributes trimmed under the recorder's 16 KB limit.
- Removed dead/conflicting gateway device-registration helpers that used the wrong profile key.

(See 0.40.1–0.40.11 below for the detailed per-release notes.)

## 0.40.11
### Changed
- The Gateways tab's status column now shows the real **connection paths** (e.g. "Semtech UDP + MQTT") instead of
  the raw discovery code ("lan_dhcp"), so a Configure or Refresh is reflected there. Gateways not heard yet show how
  they were found.

## 0.40.10
### Added
- **"Refresh from gateway"** in the Gateways tab: logs into the gateway and reads its *actual* configuration — the
  Semtech destinations and the MQTT application — then sets the connection label authoritatively from that
  (`Semtech UDP`, `MQTT`, or both), without changing anything on the gateway. Use it to reconcile a gateway whose
  label is stale, or that was set up outside the panel. The admin password is sent only to the gateway and never stored.

## 0.40.9
### Fixed
- **A gateway's connection label now reflects what was configured, not only what has been heard.** Configuring a
  gateway (Semtech + MQTT) from the panel now records both paths immediately, so it shows "Semtech UDP + MQTT"
  right away instead of only "Semtech UDP" until the first MQTT uplink happens to arrive. (Re-run **Configure** on
  an already-set-up gateway to correct its label.)

## 0.40.8
### Fixed
- **Add a device → "register on the gateway" now lets you choose which gateway** when more than one is set up for
  provisioning. Previously it silently used the first one. The New-device form shows an "On which gateway" picker
  (labelled by gateway name) whenever there are two or more; with a single gateway it's unchanged.

## 0.40.7
### Added
- **Discovered devices and gateways now appear in the commissioning panel.** The same items Home Assistant shows
  under Settings → Devices & services → Discovered are now listed right where the installer works:
  - **Add a device tab** → a *Discovered devices* list (heard but not set up), each with its guessed model and
    **Add** / **Ignore** — Add opens the pre-filled device form so there's no need to leave the panel.
  - **Gateways tab** → a *Discovered gateways* list (found on the network), each with its IP and **Configure** /
    **Ignore** — Configure pre-fills the gateway IP so you just enter the admin login.

## 0.40.6
### Added
- **Gateways tab in the commissioning panel.** The installer panel now manages gateways end to end, not just devices:
  - **Add & configure a gateway over the LAN** — enter the gateway IP and admin login, pick *Semtech + MQTT*,
    *Semtech only* or *MQTT only* and the frequency band, and Home Assistant logs in and sets it up (points the
    Semtech packet forwarder at HA and/or creates the network-server MQTT application) with nothing touched on the
    gateway's own web page. MQTT credentials default to Home Assistant's own broker.
  - **A live list of gateways** with online status, IP, model, firmware, connection type and packets today.
  - **Update settings / re-apply** (e.g. after Home Assistant's IP changes) and **Forget** per gateway.
  - The admin password is sent only to the gateway and is never stored or logged.
### Changed
- The gateway LAN configuration used by the panel, the `configure_gateway` service and the config flow now share one
  verified helper (`run_gateway_config`), so all three behave identically.

## 0.40.5
### Changed
- Maintenance release — version bump to publish a clean HACS release. No functional changes since 0.40.4; the gateway
  LAN flow (router login, Semtech, and the network-server MQTT application) remains verified end-to-end against a
  real UG65 (firmware 60.0.0.50).

## 0.40.4
### Changed
- Removed dead, conflicting gateway device-registration helpers (`pick_profile`, `device_body`, `async_add_device`
  in `gateway_api.py`) that were never wired in and used the wrong profile key (`deviceProfileID` instead of
  `profileID`). Device registration on the network server is handled solely by the MQTT provisioning path
  (`ns_api.py` / `provisioning.py`), which uses `profileID` correctly. No behaviour change.
- Verified end-to-end against a real UG65 (fw 60.0.0.50): the gateway LAN flow logs in, points the Semtech packet
  forwarder at Home Assistant, and creates the network-server application with its MQTT integration (Manual mode,
  broker = HA IP:1883, `milesight/*` topics, `%devEUI%` payload).

## 0.40.3
### Fixed
- **Gateway LAN configuration now works on UG65 firmware 60** ("gateway refused yruo_status.get (summary)" /
  "Session not found"). The gateway has two separate logins: the router OS (`/cgi`, the `yruo_*` calls) uses a
  `td` session cookie set by the web login (`core: user`, `function: login`, `base: web_login`), while the embedded
  network server (`/api/...`) uses the JWT. The client now performs the router web login first, holds the `td`
  session, and the v0.40.0 change that sent HTTP Basic auth on every request — which this firmware rejects as
  "wrong password" — has been removed (Basic is kept only as a fall-back for older firmware). Verified end-to-end
  against real UG65 (fw 60.0.0.50) traffic.
- Gateway errors now include the gateway's actual reply, so a refusal is diagnosable instead of opaque.

### Changed
- The gateway login is bounded to very few attempts and the real request shape is tried first, so a wrong password
  can no longer walk the account into its lockout.

## 0.40.1
### Fixed
- A failed or interrupted reload could leave the gateway entry stuck ("Error unloading entry"): unload is now
  resilient — a cleanup or stop error is logged and the entry still unloads, so a reload or restart recovers it.
- "State attributes … exceed maximum size of 16384 bytes" on the *Devices on gateway* sensor: the device list is
  now compact and capped (with `devices_total` kept as a count), so it stays well under the recorder limit on
  gateways with many devices.

## 0.40.0
### Fixed
- **Gateway configuration over the LAN now logs in correctly** (UG65 / firmware 60 returned HTTP 500): the gateway
  authenticates its web calls with HTTP Basic auth, which the client now sends (and the network-server REST calls
  use the login token). Verified against real UG56 and UG65 traffic.
### Added
- Gateway → Configure → **Site information**: *Use the company name as Home Assistant's name* renames this Home
  Assistant instance (the name shown top-left) to your site's company name.
### Changed
- Gateway login is also tried in several forms (the password transform and content-type have varied across gateway
  firmware), so configuring works on more UG firmware versions.
- A gateway server error (HTTP 5xx) during configuration is reported as such instead of "wrong username or
  password", and the MQTT step shows the broker address the gateway will actually use (Home Assistant's IP when the
  broker is the Mosquitto add-on).

## 0.39.3
### Fixed
- Configuring a gateway over the LAN failed with *gateway refused …*: the gateway expects its web calls as a
  form-encoded JSON body and authorises with the login token as both a header and a cookie. The client now matches
  the gateway's own web page exactly (verified against real UG56 / UG65 traffic).
### Changed
- The MQTT step now **prefills the broker login from Home Assistant's own MQTT integration** – leave it blank to
  reuse it, so there is nothing to type for the common case.
- Choosing *Semtech* no longer shows the MQTT fields: the MQTT broker login is asked on a second step, only when
  *MQTT* or *Both* is selected.

## 0.39.2
### Added
- **Configure over LAN** button on every gateway device: set a gateway up from its device page even when Home
  Assistant already has it (so it never appears under Discovered). Press it, enter the gateway's admin login and
  what to set up (Semtech / MQTT / both). The gateway's IP is used when known, or you can type it in.

## 0.39.1
### Added
- **Forget a gateway**: delete a gateway from the Home Assistant device page (a *Delete* option is now offered), or
  the service `milesight_lorawan.forget_gateway` (by EUI). It is removed from the integration's statistics so it can
  be discovered and set up again – useful for re-testing the automatic configuration.
- **Configure the gateway from Home Assistant over the LAN** – no visit to its web page. On a discovered gateway
  (with an IP address) tick *Configure this gateway for me* and enter its admin login; Home Assistant can:
  - point the gateway's packet forwarder at Home Assistant's built-in network server (a Semtech destination), and / or
  - set up the gateway's own embedded network server: create an application and its MQTT data transmission (broker,
    uplink/downlink/ack/join and ns-api request/response topics) so uplinks arrive over the broker.
  Also as a service `milesight_lorawan.configure_gateway` (host, admin login, mode: semtech / mqtt / both) for
  gateways already added. The admin password is sent only to the gateway, encrypted the way its own login page does,
  and is never stored or logged. Works with UG65 / UG67 / UG56 / UG63 firmware that has the web API.
  For the off-the-shelf product: the customer plugs the gateway in, it is discovered, they enter its password once,
  and both the gateway and Home Assistant are set up end to end.

## 0.38.0
### Added
- **How each gateway is connected and was found**: gateway devices show the connection in their model line
  (*LoRaWAN gateway · MQTT*, *· Semtech UDP*, *· MQTT + Semtech UDP*) and get a **Connection** sensor (diagnostic) –
  *MQTT · gateway network server*, *MQTT · ChirpStack* or *Semtech UDP · Home Assistant network server* – with
  *found via* (LAN · DHCP, LAN · network scan, QR code, Semtech UDP · first packet, MQTT · first uplink), IP and MAC
  address, web page and first seen as attributes. Discovery cards say how the gateway was found
  (e.g. *UG65 FA2994 (LAN · 192.168.1.50)*).
- **Network scan for gateways**: 90 s after start, every 6 hours and with the new **Scan network for gateways**
  button, Home Assistant looks for Milesight gateways on its network. Known gateways get their IP address and a
  link to their web page; new ones are offered under *Discovered*. DHCP discovery alone only sees a gateway when it
  asks for an address (after a restart or lease renewal), so gateways that were already running were missed.

## 0.37.0
### Added
- **Gateway discovery on the network**: a Milesight gateway that joins the network (DHCP, MAC prefix 24:E1:24) is
  offered under *Discovered*. Name it and pick an area; the card shows what to set on the gateway (Semtech packet
  forwarder → Home Assistant's IP, port 1700). On a new installation it sets up the integration with the built-in
  network server, no MQTT broker needed; on an MQTT site it can switch the built-in network server on.
- **Gateway discovery from traffic**: a gateway heard for the first time (built-in network server or MQTT uplinks)
  is offered as *New gateway sending to Home Assistant*.
- **Gateway QR codes** in *LoRaWAN commissioning*: gateway EUI, MAC, JSON or label text → name and area; adopted
  at once if it already sends, else from its first packet.
- Gateways announced beforehand are matched to their first packet by EUI or IP address, renamed, put in their
  area, linked to their web page, with a notification and the event `milesight_lorawan_gateway_connected`.
### Changed
- MQTT is no longer a hard dependency: an installation that only uses the built-in network server works without
  an MQTT broker (MQTT is still used when a gateway entry has an uplink topic).

## 0.36.0
### Added
- **Cold storage dashboard** (was *Cold chain*), built for production sites: **Overview** with the site status (units
  in range, in alarm, drifting within the delay, doors open, worst time in range over 7 days), red / amber alerts and
  every unit by area; **Units** detail; **Trends** (hourly and daily min / mean / max over 7 and 30 days);
  **Compliance**; plus the existing **Table** and **Compressors** tabs.
- **Cold-room compliance reports**: a PDF per fridge, freezer or cold room, weekly and / or monthly, e-mailed
  automatically through a notify service (PDFs attached) – min / max / mean / mean kinetic temperature, time out of
  range, excursions with peak, duration and corrective action, door-open time, data coverage and gaps, daily table,
  chart and sign-off. Gateway → Configure → *Cold-chain compliance reports*; buttons for last week / last month;
  service `milesight_lorawan.compliance_report`; sensor *Compliance reports*; event
  `milesight_lorawan_compliance_report`. No extra Python packages (built-in PDF writer).
- **Corrective actions** for cold units: a *Log corrective action* field on the device (saved with the user's name),
  also `log_service` kind `corrective_action`; they are printed in the reports.
- *Time in range 7 days* sensor for every fridge / freezer probe.
### Changed
- Current clamps: **Estimated power** is now real power in **W** (current × voltage × power factor) and is enabled
  by default; the VA value is now called *Apparent power*.

## 0.35.0
### Added
- Current clamps (CT101/CT103/CT303/CT310…): **Voltage**, **Power factor** and **Running above** are now typed-in
  fields under *Configuration* on the device page.
- **Energy for clamps without an energy counter**: once a voltage is entered, *Energy* (kWh) is worked out from the
  clamp's cumulative current: Ah × voltage × power factor (default 0.85). It counts up like a meter, so it works
  in the HA Energy dashboard, and *Pump energy today* and *m³ per kWh* use it.
### Changed
- *Pump normal current* and *Pump max starts per hour* are typed-in boxes (under Configuration) instead of
  sliders, with steps of 0.01 A.
- **Running threshold is automatic by default**: 30 % of the pump normal current when one is set (0.8 A →
  running from 0.24 A), otherwise 0.2 A. The old fixed 0.5 A that earlier versions saved without asking counts as
  automatic; type a value into *Running above* to fix it.

## 0.34.2
### Fixed
- Gauges on the farm, tank, cold-chain, energy, analytics and landing pages showed "Entity is non-numeric" while
  their sensor had no value yet (device not heard yet, offline, or a value the model does not report). They now
  show a small tile with the sensor's state until a number arrives, then the gauge.
- Maintenance → Overview lists devices that were **never heard** since they were added, with what to check.
- The *Network server* sensor keeps its capitals ("Gateway (Embedded NS)").

## 0.34.1
### Fixed
- **Alert notifications**: tapping a notification no longer jumps to a dashboard (the app asked "Open URL?" and
  the alert itself could not be read). The dashboard is a button instead – **View on map** for devices that have a
  location, otherwise **Open dashboard** – next to Acknowledge and Snooze.
- **"Use my phone's location" said permission denied** although the app had location access: pages served over
  http:// are not allowed to read GPS. The button now falls back to the Home Assistant app's own location tracking:
  it asks your phone for a fresh position (up to 20 s) and saves it with its accuracy and which phone it came from.

## 0.34.0
### Added
- **Device location**: every device can have a fixed location – on site in **LoRaWAN commissioning → Walk test →
  Use my phone's location** (the phone's GPS, with its accuracy), or device → Configure → *Location* with a map
  picker. It becomes the device's **Location** entity (shown on Home Assistant's map), a **Map** tab on the
  Maintenance dashboard, and a column / map link in the handover report ("No location captured" is listed as an
  open point). Settings profiles never copy it.
### Changed
- **One Maintenance dashboard with tabs**: *Overview* (batteries, offline, firmware, service history), *Devices*
  (every device once: status, battery and due date, signal, network server, firmware, last command, last seen),
  *Signal* (gateways, weak or lossy devices) and *Map*. The separate *LoRaWAN fleet* and *LoRaWAN signal*
  dashboards are removed from the sidebar – their content is in the tabs, without the duplicated lists (the old
  "needs attention" and two "all devices" tables). Phone links for gateway and command alerts open the matching tab.
- The built-in network server, network-server label, smart alerts and maintenance features are out of beta.

## 0.33.1
### Fixed
- **Site landing page did not appear**: a landing page made before 0.30 (no fingerprint) was treated as "edited by
  hand" and never updated, and problems were only logged at debug level. It is now replaced once (your old copy
  is kept in storage), retried while the gateway's sensors are still starting, and failures are logged as warnings.
- The landing page is named after the **site / company** (Site information → Company, else Home Assistant's
  location name) instead of the gateway entry ("Milesight gateway (milesight/uplink/#)"), and a notification with
  a link appears when it is created.

## 0.33.0
### Added – battery and maintenance
- **Battery forecast**: *Battery replacement due* (date) and *Battery days left* on every battery device, from the
  daily battery trend, corrected for changes in the reporting rate; new batteries detected by themselves or via
  the **Battery replaced** action.
- **Maintenance dashboard** (every site): batteries due, offline more than 24 h, weak signal, firmware per model
  (mixed versions flagged) and the **service history** – battery replacements, firmware changes and applied
  profiles are logged automatically; **Log service** action for your own entries. Device alerts open it.
- **Settings profiles**: device → Configure → *Settings profile* – copy a device's options and over-the-air
  settings to other devices of the same model, save / load / delete named profiles; action
  `apply_settings_profile`. Only differing settings are sent and confirmed like any command.
- **Installer handover report**: gateway button *Create handover report* / action `handover_report` – printable
  page (print or save as PDF) and CSV in /config/www/milesight/ with open points, gateways and every device's
  area, purpose, network server, signal, battery and due date, firmware, last seen and walk-test result.

## 0.32.0
### Added – smart alerts
- **Phone buttons**: *Acknowledge*, *Snooze 1 h* and *Open dashboard* on every alert (tapping the notification
  opens the dashboard too). The dashboard matches the alert: Tanks & alerts, Farm, Cold chain, Energy & HVAC,
  Building analytics, Signal / Fleet, otherwise the site landing page. A snoozed alert pauses reminders and
  escalation and comes back as *Still active* if it has not cleared; snooze time is a setting.
- **On-call rota**: lines like `Mon-Fri 07:00-17:00: notify.mobile_app_juan`, overnight shifts and weekends;
  the person on call is told first, outside the rota *Notify first*.
- **Escalation to the next person**: *Escalate to* is now an ordered list – each escalation adds the next person,
  one at a time (with one backup it behaves as before).
- **Quiet hours per category**: e.g. `building: 18-07`, `tank: none`; other categories keep the general quiet hours.
- **Weekly alert summary** (default Monday 08:00): alerts by category, the noisiest devices and the mean time to
  acknowledge, to *Notify first* and the rota. Gateway sensor **Alerts last 7 days** (with who is on call now)
  and button **Send alert summary**. Alert history is kept 5 weeks.

## 0.31.2
### Fixed
- Network-server label missing on most devices: it was only added after a device's next uplink, and devices set
  up together with the gateway at start-up were skipped. All devices are now labelled about a minute after
  start-up (and at every start); a device that has not reported yet is labelled from its set-up (AppKey for the
  built-in network server → Home Assistant, otherwise the gateway's network server).

## 0.31.1
### Added
- **How each device is connected**: a *Network server* diagnostic sensor on every device (*Gateway (Embedded NS)*,
  *ChirpStack* or *Home Assistant (packet forwarder)*) and a matching device label – **LoRaWAN · Gateway network
  server** / **LoRaWAN · Home Assistant network server** – shown as a chip in Settings → Devices and usable as a
  filter. The label swaps by itself when a device moves from one network server to the other; your own labels
  are kept.

## 0.31.0
### Added
- **Built-in LoRaWAN network server.** Gateways send their packet forwarder traffic (Semtech UDP, port 1700)
  to Home Assistant – on Milesight gateways as an extra *Multi-Destination* row next to the Embedded NS. Devices
  join Home Assistant directly with their AppKey: no device list on the gateway, and any gateway forwarding to
  Home Assistant carries any of your devices.
  - OTAA joins (LoRaWAN 1.0.x) with MIC check and DevNonce replay protection; join-accept through the gateway
    that heard the device best; device addresses from the site's own block (site number 0–511).
  - Data frames: MIC, 32-bit frame counters, replay protection, decryption, duplicates from several gateways
    merged (best signal first); uplinks go through the normal path, so decoders, entities, dashboards, alerts and
    command confirmation work unchanged.
  - Class A downlinks: commands for devices joined here are queued and sent in the receive window after the next
    uplink; confirmed downlinks report the device's ACK; LinkCheck and DeviceTime (clock sync) answered.
  - Devices that try to join appear in **Discovered** with a form for the AppKey; **Configure → Network server
    keys** on each device; **Configure → Built-in network server** on the gateway.
  - Gateway sensor **Network server devices** with gateways, downlink airtime, counters and recent
    joins / refusals. Keys are stored in Home Assistant only and never logged or shown in diagnostics.
- Scope: EU868, class A, no ADR yet. The gateway's MQTT feed keeps working alongside.

## 0.30.0
### Added
- **Site landing page** for each gateway, now created and refreshed **automatically** (at start-up and when
  devices change – not only with the button). Sidebar title: the site's name. It shows the banner (site name,
  company, address, facilities contact, logo, status), **buttons to every installed dashboard**, overall health,
  **open alerts** and *Needs attention*, air quality, system health, **People** (in the building now, people per
  area, compact heat map), a section per area, and the site's **tanks, irrigation, pivot map, pumps, cold chain
  and energy**. A landing page you edited by hand is left alone; the gateway button (renamed **Update site
  dashboard**) regenerates it. If you had generated the old Building dashboard before, press the button once.
- **Building analytics** gets a *Live* view: per area comfort and occupancy gauges, temperature, CO₂, humidity and
  a 24 h graph.

### Changed
- **Building analytics**, **Farm** and **Tanks & alerts** dashboards rebuilt as sections views with
  phone-friendly cards instead of wide tables:
  - occupancy heat maps are one row of squares per area (06:00–21:00) with people now and today's share – no more
    sideways scrolling;
  - utilisation shows a bar, or *closed today / outside opening hours* instead of "– %";
  - comfort per area: score with a coloured dot, temperature, humidity and CO₂ on one line;
  - tanks: fill bar, litres, use per day and days left; pumps and pivots: status line, progress bar and details;
  - irrigation advice as a coloured banner with a soil-moisture bar.

## 0.29.1
### Added
- **Edit applied sensor templates** (device → Configure → Sensor templates → *Edit*): the form opens with the
  template's values, first channel, address and name prefix; change them and submit. The old channels are replaced
  in the channel map and, on a UC100, **only the channels that changed** are sent again (moved or dropped channels
  are removed from the controller). No more remove-and-re-apply.

## 0.29.0
### Added
- **Live view** on the Farm, Tanks & alerts, Cold chain and Energy & HVAC dashboards, built from the devices that
  are set up (rebuilt when devices change, unless you edited the dashboard):
  - **Pivot map**: the AT101 on the end tower with its track of the last 12 hours and the pivot centre, plus a
    *Round done* gauge, status, angle, speed, finish time and the *Pivot stopped* button.
  - **Gauges** with coloured bands from the device's own limits: pump current (dry-run / normal / overload),
    starts per hour, tank fill (low alarm), soil moisture (irrigation target), cold-chain temperature (allowed
    band), compressor and load duty cycle, phase imbalance.
  - **Sliders** to change limits from the dashboard.
- **Setpoint sliders** (number entities): tank low alarm, pump normal current and max starts per hour, pivot
  stall time, temperature alarm below / above and left-open time (purposes), and on the gateway the irrigation
  target soil moisture, irrigation time and frost temperature. Moving one updates the device's options.
- The pivot centre is drawn on map cards (*Distance from pivot centre* carries its coordinates).

## 0.28.1
### Changed
- LuxPower template: *Energy today* values are unticked by default (the Energy dashboard and utility meters work
  out daily kWh from the lifetime totals) – 26 values by default, leaving 6 of the UC100's 32 channels free.
- The UC300 has 32 Modbus channels (Milesight's codec), not 16; the UC50x keeps 16.

## 0.28.0
### Added
- **Send sensor templates to the UC100** (firmware v1 and v2) over LoRaWAN: Modbus channels (slave ID, register,
  type, quantity, signed), channel names and – on v2 – the RS485 port settings, packed into downlinks of at most
  50 bytes. Each channel is tracked in *Command status* and confirmed when the UC100 echoes it. Optional 1-minute
  reporting for 30 minutes so the queued downlinks arrive sooner. Byte format identical to Milesight's encoders.
- Removing a template can also delete its channels on the UC100; applying a template over another one removes the
  old channels the new one does not reuse.
- The UC100 decoders read the device's answers to channel commands instead of stopping at them.

### Changed
- The UC100 has 32 Modbus channels (not 64): the LuxPower template ticks 32 values by default (SOH, grid frequency
  and min cell voltage are optional).

### Note
- The UC300 and UC50x have no Modbus channel downlinks in Milesight's protocol; their channels stay a ToolBox job.

## 0.27.0
### Added
- Sensor template **LuxPower LXP / EG4 hybrid inverter** for the **UC100** (Modbus RTU converter): 46 values in
  groups – PV, Battery (SOC, SOH, charge / discharge power, BMS current, cell voltages and temperatures), Grid
  (voltage, frequency, import / export power), Inverter (output, backup, temperature), Energy today and lifetime
  totals (Energy dashboard ready), fault and warning codes. 35 ticked by default.
- Sensor templates know each controller's channel count: 64 on the UC100, 16 on the UC300 / UC50x.
- 32-bit values in templates (quantity 2, INT32, byte order CDAB in ToolBox) and channel-map options `lo8` / `hi8`
  for values packed into one byte of a register (LuxPower SOC / SOH).
- Channel map device class `battery`.

## 0.26.2
### Changed
- CWT 7-in-1 soil / NPK template follows the tested UC50x setup: address 1, 9600 baud, input registers 0–8, all
  signed, nitrogen / phosphorus / potassium included by default, ToolBox names (Humidity, Temperature,
  Conductivity, PH, Nitrogen, Phosphorus, Potassium, Salinity, TDS).
- The ToolBox list shows each template's register type (Holding / Input Register) and the ToolBox channel name.

### Added
- Sensor template **WoMaster WS101LL liquid level sensor** (RS485): Measure Value as *Water level* (mm), Unit
  Type, Decimal Points, Full Point; Zero Point, Offset and SlaveID optional.

## 0.26.1
### Changed
- Sensor templates: the ToolBox list now has ToolBox's own columns (Channel ID, Name, Slave ID, Address, Quantity,
  Type, Byte order, Signed), WS90 names match ToolBox (Gust speed, Pressure) and the rain counter is included by
  default (10 channels, registers 357–366).
- Device → Configure → *Sensor templates* shows the templates applied to the controller (sensor, channels, slave
  ID) and can **remove** them (their channels leave the channel map). Applying a template on channels another one
  uses replaces that one as a whole.

## 0.26.0
### Added
- **Sensor templates for RS485 / Modbus probes** on UC controllers (device → Configure → *Apply a sensor
  template*): Ecowitt WS90 / WN90LP weather station and CWT THCPH-S / 7-in-1 NPK soil sensor. Pick the values, the
  first channel and the address; the channel map gets named, scaled lines and a confirmation page lists what to
  set in Milesight ToolBox (slave ID, register, data type), with a warning when the probes' baud rates differ.
  Several templates per controller.
- Channel map options column: `s16` / `s32` (signed registers) and `invalid=65535` (no reading → unknown).
- Soil-moisture channels of UC controllers join the irrigation advice.

### Fixed
- The integration's documentation and issue links pointed to a placeholder instead of the GitHub repository.

## 0.25.1
### Fixed
- Device → Configure → *Pump (current clamp)* showed an empty "Error" dialog: the power-factor box was built with
  an empty unit, which Home Assistant rejects.

## 0.25.0
### Added
- **Purpose** per device – what it is fitted to (≈50 purposes: fridge, freezer, pump, air conditioner, compressor,
  motor, geyser, lighting, mains, door, window, gate, garage door, cabinet, tank lid, server room, pipe, silo, bin,
  flood level, rain gauge, toilet, panic button, vehicle, field soil …). Chosen on the commissioning page, *Add a
  device*, the discovery card, the bulk list (6th column) or device → Configure → Purpose; 3-channel clamps per
  channel.
- The purpose sets grouped labels (*Milesight · Cold chain*, *· HVAC*, *· Energy*, *· Security*, *· Water*,
  *· Facilities*, *· Assets & vehicles* …), entity names / device classes / icons (Window, Gate, Compressor …) and
  default limits, editable on an *Alarm limits* page.
- Cold chain: delayed out-of-range alarm, time out of range and excursions per day, 31-day log; compressor duty
  cycle, running too long, not running.
- Loads on clamps and smart sockets: duty cycle, run time, starts, on after hours, service interval; mains outage
  and phase imbalance.
- After-hours activity for doors, gates, cabinets, lids and intrusion motion; geyser / pipe / server-room
  temperature watch; silo hot spots; waste-bin fill and full-in; flood level rising fast; rain gauge (rain today /
  24 h, used by the irrigation advice); soil sensors join the irrigation advice by themselves; toilet visits and
  cleaning due; panic and service-request buttons.
- **Cold chain** and **Energy & HVAC** dashboards, installed when the site has such a device.
- Alert categories *cold chain*, *security*, *energy*, *facilities* (switched on, also for older saved settings).
- Binary sensors now show their attributes (alarm since / peak, button pressed at …).

### Changed
- The *Pump / motor* label is now *Milesight · Pumps & motors*.

## 0.24.0
### Added
- **Pump analytics** for current clamps (device → Configure → Pump): run hours, starts in the last hour / 24 h,
  short-cycling, dry-run (current below normal) and overload (above normal) against a set or learned normal
  current, energy today (counter or estimate), and with a water meter *Pumped today* and *Water per kWh*.
  Event `milesight_lorawan_pump`.
- **Centre-pivot analytics** from an AT101 on the end tower (device → Configure → Centre pivot): arm angle, % of
  the round done, speed, time to finish / finish time, status, and a **stall alarm** when the position stops
  changing during a round (checked every minute). *Pivot stopped (end round)* button. Event
  `milesight_lorawan_pivot`.
- **Forecast-aware irrigation and frost** (gateway → Configure → Irrigation and frost): *Irrigation advice*
  (irrigate / skip with reason and minutes) from the weather forecast and soil moisture, *Rain expected*, *Frost
  tonight* from the afternoon before. Event `milesight_lorawan_frost`.
- The valve schedule blueprint can follow the irrigation advice (skip on rain / moist soil, shorter runs).
- **Farm** dashboard (irrigation & frost, pumps, pivots); installed when the site has a pump, pivot, valve
  controller or irrigation forecast. Tags *Milesight · Pump / motor* and *Milesight · Irrigation*.
- Alert categories *pumps* (dry-run, overload, short-cycling) and *irrigation* (pivot stalled, frost); they start
  switched on, also for alert settings saved with an earlier version.

## 0.23.1
### Changed
- Version bump (same features as 0.23.0) so HACS offers the update.

## 0.23.0
### Added
- **Commissioning mode** for installers: sidebar page *LoRaWAN commissioning* (administrators).
  - Scan a device's QR code with the Companion app's scanner (offline), the phone camera or a photo, or type the
    DevEUI. TR005, JSON, labelled text and bare DevEUI codes are read; DevEUI, AppKey and model are filled in.
    *Add device* creates it in Home Assistant and registers it on the gateway in one step.
  - Live walk test: every uplink of the device with verdict, RSSI, SNR, SF, margin and gateways, beep and
    vibration, the spot you are standing at, *Fast reporting (30 min)* with automatic restore of the normal
    interval, and *Save result* as the device's commissioning record (Signal quality attributes, diagnostics).

## 0.22.2
### Fixed
- Occupancy today / yesterday (per area, per hour) was only kept in memory, so every restart, update or change of
  the gateway's options started the day again with "no data". It is now saved and restored. Hours while Home
  Assistant was not running stay "no data".

## 0.22.1
### Fixed
- *Devices on gateway* stayed "unknown" until *Sync devices with gateway* was pressed: the gateway's device list is
  now read 45 s after start and every 6 hours. The Tanks & alerts card says "not read yet" instead of
  "unknown devices … All registered devices are in Home Assistant".

## 0.22.0
### Added
- Devices are tagged by what they are used for, from their model: Tank / silo, People & occupancy, Air & comfort.
  The tags become Home Assistant labels on the devices (*Milesight · …*), for filtering devices, entities and
  automations.
- Dashboards follow the tags: Tanks & alerts is only in the sidebar when the site has a tank or silo sensor and
  Building analytics only with comfort or occupancy sensors; they appear as soon as such a device is added (and
  leave the sidebar when the last one is removed). LoRaWAN fleet and LoRaWAN signal are always there.

## 0.21.1
### Fixed
- LoRaWAN fleet, LoRaWAN signal and Tanks & alerts dashboards showed "UndefinedError: … has no attribute
  'milesight_role'": the cards now skip sensors without that attribute. The installed dashboards are updated
  automatically after the update (unless you edited them).

## 0.21.0
### Added
- Blueprints and ready-made dashboards now ship inside the integration (HACS only installs the integration
  folder). After every update they are put in place automatically: blueprints in
  `config/blueprints/automation/milesight_lorawan/`, and the LoRaWAN fleet, LoRaWAN signal (installer), Tanks &
  alerts and Building analytics dashboards in the sidebar. Copies edited in Home Assistant are kept. New gateway
  button *Install dashboards and blueprints*; a notification lists what was installed.
- tools/sync_resources.py copies blueprints/ and dashboards/ into the package before a release.

## 0.20.3
### Fixed
- Devices with a payload codec switched on in the Milesight gateway (e.g. AM107 with the gateway's AM107 codec)
  send their decoded values instead of the raw payload; these uplinks were ignored, so the device was never
  discovered. They are now accepted (the model is taken from the gateway's device name).

## 0.20.2
### Changed
- Add a device: the AppKey field is filled in with the gateway's default AppKey; the model list is alphabetical
  (discovery guesses still come first).

## 0.20.1
### Fixed
- Add devices to the gateway: answers from gateway firmware that does not echo the request's `type` / `id` were
  ignored, so the connection test timed out. Any answer on the response topic is now matched to the waiting request.
- The "gateway did not answer" message now says whether nothing arrived on the response topic or what did arrive,
  and every answer is logged at debug level.
- *Sync devices with gateway* only offers devices of the gateway application chosen for Home Assistant (not every
  application on the gateway); *Last seen* uses the gateway's timestamp.
- AppKeys and session keys in the gateway's answers are masked in logs and error messages.


## 0.20.0
### Added
- **Add devices to the gateway** from Home Assistant: gateway → Configure → *Add devices to the gateway* (Milesight
  ns-api request / response topics; the connection is tested and the application and device profile are picked
  from the gateway's lists). Manual and bulk add can register the DevEUI (with an optional AppKey – new 5th column
  in the bulk list) on the gateway. *Devices on gateway* sensor, *Sync devices with gateway* button (devices on the
  gateway but not in Home Assistant are offered under Discovered) and services `add_to_gateway`,
  `remove_from_gateway`, `sync_gateway_devices`.
- **Tanks and silos** for level / distance sensors (Configure → *Tank or silo*): upright / lying cylinder,
  rectangular, cone-bottom silo or any shape → Contents (L), Tank fill, Liquid level, Usage per day, Days until
  empty, Empty around, Last refill, optional Contents weight, Tank low, Sudden drop (theft / leak) with *Clear* and
  *Tank refilled* buttons, `milesight_lorawan_tank` events and service `tank_refilled`. Jumps are confirmed by the
  next reading; slow refills are recognised. Dashboard dashboards/tanks_and_alerts.yaml.
- **Alert escalation** (gateway → Configure → *Alert escalation*): Companion-app notifications with Acknowledge
  (and an optional *Start pump*-style action), escalation to backup people, reminders, quiet hours (critical alerts
  always go through as critical notifications), flapping suppression, resolved messages. *Open alerts* sensor,
  *Acknowledge all alerts* button, service `acknowledge_alert`, event `milesight_lorawan_alert`.
- **Modbus / analog channel map** for UC controllers (Configure → *Channels*): name, unit, scale (or a range like
  `4-20>0-10`), offset, device class, decimals and state class per channel; existing entities keep their history.
- Diagnostics include the last raw payload and fPort of each device (for decoder questions).

### Changed
- Device options are a menu (Device settings / Channels / Tank or silo) for controllers and level sensors; the
  empty distance of level sensors moved to *Tank or silo*. Gateway options menu: Site information, Alert
  escalation, Add devices to the gateway, Gateway connection.

### Fixed
- UC300: Modbus and other readings that follow a reply to a settings command (reporting interval, output control
  …) in the same uplink were dropped.

## 0.19.1
### Fixed
- Example and ready-made dashboards used wrong entity ids (`sensor.milesight_gateway_…`). A gateway added with
  the default topic is called "Milesight gateway (milesight/uplink/#)", so its entities are
  `sensor.milesight_gateway_milesight_uplink_…`. fleet_overview.yaml and signal_quality.yaml now find the gateway
  sensors themselves (no entity ids to edit, works for any gateway name); building_overview.example.yaml uses the
  correct defaults (tools/make_example_dashboard.py).
- Gateway sensors (fleet, building, site, network counters) carry `milesight_role` and `site` attributes so
  dashboards and templates can find them whatever their entity id.

## 0.19.0
### Added
- **Building dashboard**: the gateway's new *Update building dashboard* button (or *Site information* → submit)
  creates a *Building – <site>* dashboard from built-in cards only: company banner, badges, overall health gauge,
  air quality gauges and CO₂ history, system health with *Needs attention*, a section per area and the occupancy
  heat map. Example: dashboards/building_overview.example.yaml.
- **Site information** (gateway → Configure → Site information): uses Home Assistant's name, country, time zone,
  Home zone, areas and a person as facilities contact; adds address, phone, e-mail, logo, area order, outside sensor
  and CO₂ alert level. The gateway options are now a menu (Site information / Gateway connection).
- Gateway sensors: Site, Building health, Building comfort, Air quality, Systems health, People in building, Alerts
  (with the list and start time) and building averages (temperature, humidity, CO₂, PM2.5, PM10, TVOC,
  formaldehyde, pressure – only for measures the site's devices have).

### Fixed
- PM2.5 / PM10 / TVOC (μg/m³) and soil conductivity (μS/cm) now use Home Assistant's unit spelling (Greek μ instead
  of the micro sign µ), which removes the "unit not valid for device class" warnings. Home Assistant may ask once
  (Developer tools → Statistics) to confirm the unit change for these sensors' long-term statistics.

## 0.18.0
### Added
- Command confirmation: every command, setting and display update is tracked (*Command status*: pending /
  retrying / delivered / confirmed / failed / sent) and confirmed by the device's echo, its status report
  (switches, outputs, valves, thermostat target) or the DS3604's update result. Unanswered commands are resent
  after two uplinks (Configure → Retries, default 2); failed switches / outputs fall back to the reported state.
  Optional LoRaWAN confirmed downlinks with network ACKs. `milesight_lorawan_command` event and
  *Command not confirmed* blueprint.
- Signal quality per device: Signal quality (with advice), Spreading factor, Gateway (all gateways in range as an
  attribute), Gateways in range, Packet loss today (from frame-counter gaps); link margin, uplinks today,
  frequency, frame counter (disabled by default). Duplicate frames from several gateways are counted once.
  Installer dashboard dashboards/signal_quality.yaml; the fleet device list includes the signal data.
- DS3604 display content: text entities per block (both templates, QR code), Displayed template select,
  Refresh / Beep / Read display content buttons, Button and Template switch button switches, service
  `milesight_lorawan.display_content` (packs blocks into as few downlinks as fit, skips unchanged blocks) and the
  *DS3604 room sign* blueprint. Encoders checked against Milesight's ds3604-encoder.js (tools/checks/ds3604_enc.py);
  the decoder now reads display content and update results.
- Gateway health: a device per gateway (Online, Packets today / this hour, Devices heard today, Last packet; CPU
  temperature, firmware and WAN / cellular status from Milesight Gateway Information reports; ChirpStack gateway
  stats and connection state), network counters on the gateway entry (Gateways online, Uplinks, Downlinks, Joins,
  ACKs today), gateway offline / online events and blueprint. ACK, join and gateway status topics are set under the
  gateway entry's *Notification / gateway status topics*.
- Join notifications fire `milesight_lorawan_device_joined`.

## 0.17.0
### Added
- Device settings as entities for 89 models: child lock, LED indicator, buzzer switches and alarm thresholds
  (condition select + low / high numbers), generated from Milesight's encoders and checked against them in CI
  (tools/checks/set_g1.py, set_g23.py).
- Stored data (57 models): *Fetch stored data* button, *Data storage* / *Resend missed data* switches,
  *Stored data received* sensor and an option to fetch automatically after an outage. Stored readings are imported into
  long-term statistics for the hours that are missing (tools/checks/hist_*.py).
- Pulse meters: EM300-DI / DI-HALL, UC11xx, UC300, UC50x pulse counters as water / gas / energy meter sensors
  (unit, pulses per unit, starting reading) for the Energy dashboard.
- Building analytics: per-area comfort score and occupancy sensors (hourly heat map, utilisation) on the gateway,
  plus dashboards/building_analytics.yaml.

### Fixed
- dashboards/fleet_overview.yaml: tables rendered on one line (folded YAML block); now literal blocks.

## 0.16.0
### Added
- Bulk onboarding: paste a list of DevEUI, model, name, area (from a spreadsheet) to add many devices at once;
  devices are assigned to Home Assistant areas. Area field on the single-device forms too.
- Fleet overview: gateway sensors for devices total / online / offline / low battery with device lists, plus a
  ready-made dashboard (dashboards/fleet_overview.yaml).
- Per device: Online (connectivity) and Battery low sensors (threshold under Configure), online / offline events.
- Blueprints: device offline, battery low, door left open, leak, alarms, temperature out of range, button actions,
  valve schedule.
- Settings confirmation: Last command sensor (sent / confirmed / no confirmation) and confirmed_by_device attribute
  on interval settings; firmware / hardware version on the device page follow the device's reports.

## 0.15.0
### Added
- Device commands for 112 models: Reboot, Sync time and Request update buttons, Reporting interval and Collection
  interval settings (number entities), generated from Milesight's official encoders (downlinks.json) and checked
  against them in CI (tools/checks/dl_*.py, 1,600+ cases).
- UC controllers: UC300 DO1 / DO2, UC501 / UC502 GPIO outputs and UC511 / UC512 valves as switches, UC521 valve
  opening (0–100 %); GS101 valve and relay; VS373 digital output.
- Services `milesight_lorawan.output_command` (on / off / timed / pulse-count / opening) and
  `milesight_lorawan.send_downlink` (raw hex).
- Downlinks use the fPort from the device's encoder (85 for all current models).

## 0.14.0
### Added
- AM range: AM102 / AM102L, AM103 / AM103L, AM104, AM107, AM304L, AM305L.
- EM range: EM300-CL, EM300-MLD, EM300-DI-HALL, EM310-UDL, EM310-TILT, EM320-TILT, EM320-TH (firmware v1 and v2),
  EM410-RDL, EM411-RDL.
- VS range: VS132, VS133, VS135, VS330, VS350, VS351, VS360.
- DS3604 e-ink display (button events).
- People-counter statistics: people in / out today, yesterday, this / last week, this / last month and people
  inside today; VS133 / VS135 lines and regions appear as they report.
- Extra decoder checks (tools/checks/) against Milesight's official decoders for the new models, run in CI.
### Fixed
- Hardware version minor digit shown in decimal like Milesight's decoders (e.g. v1.10 instead of v1.a).
- EM300-DI water value rounding matches the official decoder on exact ties.

## 0.13.0
### Added
- CTH01 multi-circuit energy meter: current per CT (12), voltage per phase (3), active / reactive / apparent power,
  imported / exported active and reactive energy and apparent energy (per circuit A–D or per CT), power factor,
  current / voltage THD, voltage unbalance, temperature, power-loss alarm and per-channel threshold alarms.
- Entities are created per channel as the meter reports them (unused CTs never appear).
- Crosscheck covers the CTH01 decoder (both official variants, 20,500+ payloads in total).

## 0.12.0
### Added
- WT range: WT101 and WT102 radiator thermostats, WT201 (firmware v1 and v2) and WT211 HVAC thermostats, WT301 /
  WT302 and WT303 / WT304 fan-coil thermostats, WT401 smart thermostat.
- New climate platform: current / target temperature, HVAC mode (heat, cool, heat-cool, dry, fan only, off) and
  fan mode, all settable from Home Assistant via gateway downlinks. All 32 command types are checked against
  Milesight's official encoders.
- Heating and cooling run-time statistics (time and starts per day / week / month), valve opening, window open,
  freeze protection, mode and stage status, fan status, schedules, relays, temperature alarms.
- WT401: occupancy statistics from its presence sensor, F1–F3 keys as event entities.
- Crosscheck covers the WT decoders (20,000+ payloads in total against Milesight's official decoders).
- Supports the renamed thermostat properties of Home Assistant 2026.x as well as older versions.

## 0.11.0
### Added
- WS range: WS101, WS136, WS156 buttons / scene panels; WS201, WS202, WS203, WS301, WS302, WS303 sensors;
  WS501 / WS502 / WS503 wall switches (firmware v1–v3, EU / US, CN and v4); WS513 / WS515 (incl. v3) wall sockets;
  WS523 / WS525 portable sockets; WS558 8-channel light controller.
- **Control:** new switch platform – switches and sockets are switched from Home Assistant via gateway downlinks
  (Milesight gateway or ChirpStack v4 format; new *Downlink MQTT topic* / *Downlink format* gateway settings).
  Commands are checked against Milesight's official encoders.
- New event platform: button presses as event entities, plus a `milesight_lorawan_button` bus event.
- Power metering (power, energy for the Energy dashboard, voltage, current, power factor), socket on-time statistics,
  motion statistics (WS202), door (WS301), leak (WS303) and occupancy (WS203) statistics.
- Discovery picks the model named in the gateway's device name (e.g. "WS301 back door").
- Crosscheck covers the WS decoders and downlinks (18,000+ payloads against Milesight's official decoders / encoders).

## 0.10.0
### Added
- AT range: AT101 GNSS / Wi-Fi asset tracker.
- New device tracker platform: the tracker's position appears on the Home Assistant map and works with zones.
- Moving statistics (moving since, time moving, trips per day / week / month, longest trip) and geofence statistics
  (time outside, exits).
- Distance travelled today / yesterday / this week / last week / this month / last month (GNSS jitter and
  impossible jumps are ignored).
- Tests now check every entity's device class against the list in Home Assistant core.
- Crosscheck covers the AT101 decoder (12,400+ payloads against Milesight's official decoders).

## 0.9.0
### Added
- GS range: GS101 gas detector, GS301 odour detector (NH3 / H2S), GS524N smoke detector, GS601 vape detector.
- Gas / smoke / vaping *detected* binary sensors with statistics (since, duration, today / week / month, events,
  longest), latched until the device reports the all-clear.
- GS101: valve and relay state, remaining sensor life, device fault and end-of-life warning.
- GS301: odour level (Fresh / Noticeable / Strong) from NH3 and H2S.
- GS601: vaping index, PM1 / PM2.5 / PM10, TVOC, burning alarm, interference, tamper, buzzer and occupancy statistics.
- Crosscheck covers the GS decoders (12,200+ payloads against Milesight's official decoders).

## 0.8.0
### Added
- CT range: CT101, CT103, CT105 (1 channel) and CT303, CT305, CT310 (3 channels), firmware v1 and v2.
- Current, cumulative current (Ah), energy (kWh, firmware v2), current alarms (threshold / over range), temperature,
  temperature alarm, low-voltage event and sensor status.
- Load running statistics for CT devices (running since, run time and starts per day / week / month, longest and
  average run), based on the new *Running above (A)* setting.
- Optional estimated power (VA) from the new *Voltage for power estimate (V)* setting.
- Crosscheck covers the CT decoders (11,400+ payloads against Milesight's official decoders).

## 0.7.1
### Changed
- Integration icon is now the Milesight "M" (`brand/icon.png`, `brand/icon@2x.png`).

## 0.7.0
### Added
- EM400 range: EM400-UDL, EM400-TLD, EM400-MUD (distance, temperature, tilt, distance / temperature alarms, battery).
- Fill level % for bins and tanks, calculated from the new *Empty distance (mm)* setting under **Configure**.
- Crosscheck covers the EM400 decoders (9,000+ payloads against Milesight's official decoders).

## 0.6.0
### Added
- UC range: UC11-T1, UC11xx (UC1114 / UC1122 / UC1152), UC11-N1, UC300, UC501, UC502, UC511, UC512, UC521,
  UC100 (firmware v1 and v2).
- Per-channel entities for controllers: digital inputs / outputs, pulse counters, PT100, analog inputs (with
  statistics), Modbus channels (incl. multi-register and 64-bit values on UC100 v2), SDI-12, valves, pipe pressure.
- Entities for configurable controllers are created the first time a channel reports, so unused channels never
  appear as *unknown*.
- Crosscheck covers the UC decoders (now 8,400+ payloads against Milesight's official decoders).
### Fixed
- Floating-point values are rounded exactly like Milesight's decoders (ties away from zero).
### Notes
- UC711 (thermostat controller) is not supported yet.

## 0.5.0
### Added
- TS101, TS201 / TS201 v2, TS301, TS302, TS601, TS602.
- TS301 / TS302 *(older firmware)* models for devices that use the older alarm codes; picked automatically when detectable.
- Alarm binary sensors + alarm status text for all TS models (threshold alarms latch until the device reports the release).
- TS601 / TS602: tilt and light alarms, probe connected, battery low, location and tilt angles (disabled by default).
### Changed
- Alarm binary sensors start as *off* instead of *unknown*.

## 0.4.0
### Added
- EM500-CO2, EM500-LGT, EM500-PP, EM500-PT100, EM500-SMTC, EM500-SWL, EM500-UDL with daily min/max.
- *Sensor status* for probe errors (0xFFFF / 0xFFFD) instead of false readings.

## 0.3.0
### Added
- VS321 (people counting + temperature / humidity), VS340 / VS341 desk occupancy, VS370 radar occupancy.
- VS373 fall detection: fall and other alarms, room / person / breathing status, `milesight_lorawan_alarm` event.
- Presence-only sensors use the same occupancy analytics as the VS121 (without people-specific values).

## 0.2.0
### Added
- AM307, AM308, AM319 HCHO / HCHO-IR / HCHO (Well) / O3 with CO2-limit statistics.
- `tools/crosscheck.py` and CI job comparing decoders with Milesight's official decoders.
### Fixed
- EM300-SLD / EM300-ZLD leak status was read from the wrong channel.
- EM300-DI water meter value.

## 0.1.1
### Added
- Integration icon, *Add device* button, change model under **Configure**.
### Fixed
- Raw payload is always decoded, even when a gateway payload codec is set.

## 0.1.0
- First release: gateway hub with auto-discovery, VS121 occupancy analytics, EM300 door / leak / input statistics.
