"""Exercise hub -> runtime -> entities with a minimal Home Assistant stub.

This checks the integration's own wiring and value mapping for every model.
It does NOT replace a test inside a real Home Assistant instance.
"""
import asyncio
import time, base64, json, pathlib, sys, time, types, enum
from zoneinfo import ZoneInfo

ROOT = pathlib.Path(__file__).resolve().parents[1] / "custom_components"
sys.path.insert(0, str(ROOT))

# ---------------- minimal stubs -----------------
def mod(name, **attrs):
    m = types.ModuleType(name); m.__dict__.update(attrs); sys.modules[name] = m; return m

signals = {}
def dispatcher_connect(hass, sig, fn):
    signals.setdefault(sig, []).append(fn); return lambda: signals[sig].remove(fn)
def dispatcher_send(hass, sig, *a):
    for fn in list(signals.get(sig, [])): fn(*a)

class Store:
    def __init__(self, hass, v, key): self.key = key
    async def async_load(self): return None
    def async_delay_save(self, fn, d): self.saved = fn()
    async def async_save(self, d): self.saved = d
    async def async_remove(self): pass

class StrE(str, enum.Enum): pass
SensorDeviceClass = StrE("SDC", {k.upper(): k for k in ['date', 'enum', 'timestamp', 'uptime', 'absolute_humidity', 'apparent_power', 'aqi', 'area', 'atmospheric_pressure', 'battery', 'blood_glucose_concentration', 'carbon_monoxide', 'carbon_dioxide', 'conductivity', 'current', 'data_rate', 'data_size', 'distance', 'duration', 'energy', 'energy_distance', 'energy_storage', 'frequency', 'gas', 'humidity', 'illuminance', 'irradiance', 'moisture', 'monetary', 'nitrogen_dioxide', 'nitrogen_monoxide', 'nitrous_oxide', 'ozone', 'ph', 'pm1', 'pm10', 'pm25', 'pm4', 'power_factor', 'power', 'precipitation', 'precipitation_intensity', 'pressure', 'radon', 'reactive_energy', 'reactive_power', 'signal_strength', 'sound_pressure', 'speed', 'sulphur_dioxide', 'temperature', 'temperature_delta', 'volatile_organic_compounds', 'volatile_organic_compounds_parts', 'voltage', 'volume', 'volume_storage', 'volume_flow_rate', 'water', 'weight', 'wind_direction', 'wind_speed']})  # copied from HA core
SensorStateClass = StrE("SSC", {k.upper(): k for k in ["measurement","total_increasing"]})
BinarySensorDeviceClass = StrE("BDC", {k.upper(): k for k in ['battery', 'battery_charging', 'carbon_monoxide', 'cold', 'connectivity', 'door', 'garage_door', 'gas', 'glass_break', 'heat', 'light', 'lock', 'moisture', 'motion', 'moving', 'occupancy', 'opening', 'plug', 'power', 'presence', 'problem', 'running', 'safety', 'smoke', 'sound', 'tamper', 'update', 'vibration', 'window']})  # copied from HA core
EntityCategory = StrE("EC", {"DIAGNOSTIC": "diagnostic", "CONFIG": "config"})
callback = lambda f: f

class Entity:
    def async_on_remove(self, f): pass
    def async_write_ha_state(self): self.writes = getattr(self, "writes", 0) + 1


from datetime import datetime, timezone
dt_mod = types.SimpleNamespace(get_time_zone=lambda z: ZoneInfo(z), UTC=timezone.utc,
                               utc_from_timestamp=lambda ts: datetime.fromtimestamp(ts, timezone.utc))

mod("homeassistant"); mod("homeassistant.components")
PUBLISHED = []
async def _publish(hass, topic, payload, qos=0, retain=False): PUBLISHED.append((topic, json.loads(payload)))
mod("homeassistant.components.mqtt", ReceiveMessage=object, async_subscribe=None, async_wait_for_mqtt_client=None,
    async_publish=_publish)
mod("homeassistant.config_entries", ConfigEntry=object, SOURCE_INTEGRATION_DISCOVERY="integration_discovery")
mod("homeassistant.core", HomeAssistant=object, callback=callback, Event=object)
mod("homeassistant.helpers"); mod("homeassistant.util", dt=dt_mod); mod("homeassistant.util.dt", **vars(dt_mod))
mod("homeassistant.helpers.dispatcher", async_dispatcher_connect=dispatcher_connect, async_dispatcher_send=dispatcher_send)
LATER = []
mod("homeassistant.helpers.event", async_track_time_interval=lambda h, f, i: (lambda: None),
    async_call_later=lambda h, d, f: (LATER.append(f), (lambda: None))[1],
    async_track_state_change_event=lambda h, ids, f: (lambda: None))
mod("homeassistant.helpers.storage", Store=Store)
class _DevReg:
    def async_get_device(self, **kw): return None
mod("homeassistant.helpers.device_registry", DeviceInfo=dict, async_get=lambda h: _DevReg(),
    async_entries_for_area=lambda reg, area_id: [])
class _EntReg:
    def async_get_entity_id(self, platform, domain, unique_id): return f"{platform}.{unique_id}"
mod("homeassistant.helpers.entity_registry", async_get=lambda h: _EntReg())
class _AreaReg:
    def async_get_area_by_name(self, n): return None
    def async_get_area(self, i): return types.SimpleNamespace(name={"a1": "Meeting room 1", "a2": "Open office"}.get(i, i))
mod("homeassistant.helpers.area_registry", async_get=lambda h: _AreaReg())
PANELS = {}
mod("homeassistant.components.frontend", async_register_built_in_panel=lambda hass, comp, **kw: PANELS.update({kw["frontend_url_path"]: kw}),
    async_remove_panel=lambda hass, url: PANELS.pop(url, None))
class _LovelaceStorage:
    def __init__(self, hass, config): self.config, self.saved = config, None
    async def async_save(self, cfg): self.saved = cfg
    async def async_load(self, force): return self.saved
mod("homeassistant.components.lovelace"); mod("homeassistant.components.lovelace.dashboard", LovelaceStorage=_LovelaceStorage)
mod("homeassistant.helpers.entity", Entity=Entity, EntityCategory=EntityCategory)
mod("homeassistant.helpers.entity_platform", AddEntitiesCallback=object)
mod("homeassistant.components.sensor", SensorDeviceClass=SensorDeviceClass, SensorEntity=object, SensorStateClass=SensorStateClass)
class _Ev:
    def _trigger_event(self, t, a=None): self.last_event = t
class _HV(str, enum.Enum):
    OFF = "off"; HEAT = "heat"; COOL = "cool"; HEAT_COOL = "heat_cool"; AUTO = "auto"; DRY = "dry"; FAN_ONLY = "fan_only"
class _HA(str, enum.Enum):
    OFF = "off"; HEATING = "heating"; COOLING = "cooling"; IDLE = "idle"; FAN = "fan"
class _CF(enum.IntFlag):
    TARGET_TEMPERATURE = 1; FAN_MODE = 8; TURN_OFF = 128; TURN_ON = 256
class _Climate:
    native_target_temperature = None                   # behave like Home Assistant 2026.x
mod("homeassistant.components.climate", ClimateEntity=_Climate, ClimateEntityFeature=_CF, HVACAction=_HA, HVACMode=_HV)
mod("homeassistant.components.button", ButtonDeviceClass=StrE("BTDC", {"RESTART": "restart", "IDENTIFY": "identify", "UPDATE": "update"}), ButtonEntity=object)
mod("homeassistant.components.select", SelectEntity=object)
mod("homeassistant.components.text", TextEntity=object, TextMode=types.SimpleNamespace(TEXT="text"))
mod("homeassistant.components.number", NumberEntity=object, NumberMode=types.SimpleNamespace(BOX="box", SLIDER="slider"))
mod("homeassistant.components.switch", SwitchDeviceClass=StrE("SWDC", {"OUTLET": "outlet", "SWITCH": "switch"}), SwitchEntity=object)
mod("homeassistant.components.event", EventDeviceClass=types.SimpleNamespace(BUTTON="button"), EventEntity=_Ev)
mod("homeassistant.components.device_tracker", SourceType=types.SimpleNamespace(GPS="gps"), TrackerEntity=object)
mod("homeassistant.components.binary_sensor", BinarySensorDeviceClass=BinarySensorDeviceClass, BinarySensorEntity=object)
mod("homeassistant.const", ATTR_TEMPERATURE="temperature", UnitOfTemperature=types.SimpleNamespace(CELSIUS="°C"), Platform=types.SimpleNamespace(SENSOR="sensor", BINARY_SENSOR="binary_sensor"),
    EntityCategory=EntityCategory)
mod("homeassistant.exceptions", ConfigEntryNotReady=Exception, HomeAssistantError=Exception)

# Load modules directly (skip package __init__)
import importlib.util
PKG = ROOT / "milesight_lorawan"
pkg = types.ModuleType("milesight_lorawan"); pkg.__path__ = [str(PKG)]; sys.modules["milesight_lorawan"] = pkg
def load(n):
    spec = importlib.util.spec_from_file_location(f"milesight_lorawan.{n}", PKG / f"{n}.py")
    m = importlib.util.module_from_spec(spec); sys.modules[spec.name] = m; spec.loader.exec_module(m); return m
for n in ["const", "decoders", "analytics", "link", "models", "hub", "runtime", "entity", "gateway", "fleet", "sensor", "binary_sensor", "device_tracker", "switch", "event", "climate", "button", "number", "select", "text", "building_calc", "building", "costs_calc", "costs", "jobs_calc", "jobs", "team_calc", "team", "recipes_calc", "recipes",
          "dashboard_config", "dashboard"]:
    globals()[n] = load(n)

class FakeEntries:
    def __init__(self): self.known = set(); self.flows = []; self.items = []
    def async_entries(self, d=None): return list(self.items)
    def async_entry_for_domain_unique_id(self, d, u): return u in self.known
class FakeFlow:
    def __init__(self, entries): self.entries = entries
    def async_init(self, domain, context, data):
        (GW_FLOWS if ("gateway_id" in data or "lan" in data) else entries.flows).append(data); return None
    def async_progress_by_handler(self, d): return list(OPEN_FLOWS)
    def async_abort(self, flow_id): ABORTED.append(flow_id)
GW_FLOWS, OPEN_FLOWS, ABORTED = [], [], []
entries = FakeEntries(); entries.flow = FakeFlow(entries)
fired = []
class _States:
    def __init__(self): self._d = {}
    def set(self, eid, state, attrs=None): self._d[eid] = types.SimpleNamespace(entity_id=eid, state=str(state), attributes=attrs or {})
    def get(self, eid): return self._d.get(eid)
hass = types.SimpleNamespace(bus=types.SimpleNamespace(async_fire=lambda e, d: fired.append((e, d))),
                             config=types.SimpleNamespace(time_zone="Africa/Johannesburg"),
                             states=_States(),
                             config_entries=entries, data={}, async_create_task=lambda c: c.close() if asyncio.iscoroutine(c) else None)

hub_entry = types.SimpleNamespace(data={"entry_type": "hub", "topic": "x/#", "payload_encoding": "base64"}, options={},
                                  entry_id="h", title="Site gateway")
hb = hub.Hub(hass, hub_entry)
hass.data["milesight_lorawan"] = {"hubs": {"h": hb}}

FCNT = {}
def send(deveui, raw, **kw):
    FCNT[deveui] = FCNT.get(deveui, 0) + 1
    msg = {"devEUI": deveui.upper(), "data": base64.b64encode(raw).decode(), "fCnt": FCNT[deveui],
           "rxInfo": [{"mac": "24e124fffef00001", "name": "Local Gateway", "rssi": -95, "loRaSNR": 7.0}],
           "txInfo": {"frequency": 868100000, "dataRate": {"spreadFactor": 9}}, **kw}
    hb._message_received(types.SimpleNamespace(payload=json.dumps(msg)))

def make_device(deveui, model):
    e = types.SimpleNamespace(data={"entry_type": "device", "deveui": deveui, "model": model},
                              options={}, title=f"{model} test")
    rt = runtime.DeviceRuntime(hass, e)
    asyncio.run(rt.async_load()); entries.known.add(deveui); rt.async_start()
    ents = []
    for s in models.entity_specs(model):
        cls = {"sensor": sensor.MilesightSensor, "device_tracker": device_tracker.MilesightTracker,
               "switch": switch.MilesightSwitch, "event": event.MilesightButton,
               "climate": climate.MilesightClimate, "button": button.MilesightCommandButton,
               "number": number.MilesightNumber, "text": text.DisplayText,
               "select": select.DisplayTemplateSelect if s.key == "display_template" else select.MilesightSettingSelect,
               }.get(s.platform, binary_sensor.MilesightBinarySensor)
        ents.append(cls(rt, s))
    return rt, ents

def states(ents):
    return {e.spec.key: (e.native_value if hasattr(e, "native_value") else getattr(e, "is_on", None)) for e in ents}

# 1) discovery of unknown device
send("24e124136b322135", base64.b64decode("AXVkA2cJAQRoTgYAAQ=="))
assert entries.flows and entries.flows[0]["guess"] == "EM300-MCS", entries.flows
send("24e124136b322135", base64.b64decode("AXVkA2cJAQRoTgYAAQ=="))
assert len(entries.flows) == 1, "should announce once"

# 2) confirm -> device picks up the cached uplink immediately
rt, ents = make_device("24e124136b322135", "EM300-MCS")
st = states(ents)
assert st["temperature"] == 26.5 and st["door_active"] is True and st["door_status"].startswith("Open since")
assert st["rssi"] == -95 and st["last_seen"] is not None
send("24e124136b322135", bytes([0x06, 0x00, 0x00]))
st = states(ents)
assert st["door_active"] is False and st["door_status"] == "Closed" and st["door_last_off_at"] is not None
missing = [k for k, v in st.items() if v is None]
print("EM300-MCS ok; still-empty entities:", missing)

# 3) every model builds entities and maps values without errors
samples = {
    "VS121": bytes([0x04, 0xC9, 2, 1, 0, 1]),
    "EM300-TH": bytes([0x01, 0x75, 90, 0x03, 0x67, 0x10, 0x01, 0x04, 0x68, 0x60]),
    "EM300-SLD": bytes([0x03, 0x67, 0x10, 0x01, 0x05, 0x00, 0x01]),
    "EM300-ZLD": bytes.fromhex("01755c03673401046865050000"),
    "AM307": bytes.fromhex("03670a01046858077d5004087de300"),
    "VS321": bytes.fromhex("01755003670a01046858""05fd0200""06fe03000100""07ff01"),
    "VS340": bytes.fromhex("017564030001"),
    "TS101": bytes.fromhex("01756403670a01"),
    "TS201": bytes.fromhex("01756403670a01046850"),
    "TS301": bytes.fromhex("01756403670a018367c8ff02"),
    "TS301-V1": bytes.fromhex("01756403670a01030001"),
    "TS302": bytes.fromhex("01756403670a010467e6ff8467e6ff02"),
    "TS302-V1": bytes.fromhex("01756403670a010467e6ff"),
    "TS601": bytes.fromhex("016404ce09000005f4010c010811d0070000"),
    "TS602": bytes.fromhex("016404ce09000005f401"),
    "EM500-CO2": bytes.fromhex("01756403671901046873057D670406736827"),
    "EM500-LGT": bytes.fromhex("017564039450000000"),
    "EM500-PP": bytes.fromhex("017564037B0A00"),
    "EM500-PT100": bytes.fromhex("01756403671901"),
    "EM500-SMTC": bytes.fromhex("01756403671901046873057FF000"),
    "EM500-SWL": bytes.fromhex("01756403770200"),
    "EM500-UDL": bytes.fromhex("01756403821E00"),
    "VS341": bytes.fromhex("017564030000"),
    "VS370": bytes.fromhex("017564030001040000"),
    "VS373": bytes.fromhex("07b0040010000020000006fb0100000101""08b1026c07"),
    "AM308": bytes.fromhex("03670a0104685805000106cb01077dff02087de3000973fe270b7d07000c7d0800017562"),
    "AM319-HCHO": bytes.fromhex("077d20030a7d10000b7d07000c7d0800"),
    "AM319-HCHO-WELL": bytes.fromhex("077d20030f7d1000"),
    "AM319-O3": bytes.fromhex("077d20030d7d1000"),
    "EM300-DI": bytes([0x05, 0x00, 0x01, 0x05, 0xC8, 10, 0, 0, 0]),
}
for i, (model, raw) in enumerate(samples.items()):
    dev = f"00000000000000{i:02x}"
    entries.known.add(dev)
    rt, ents = make_device(dev, model)
    send(dev, raw)
    rt._tick(None)
    st = states(ents)
    print(model, "->", {k: st[k] for k in list(st)[:4]})
    if model == "EM300-SLD":
        assert st["leak_active"] is True and st["leak_status"].startswith("Leak since"), st
    if "feels_like" in st and st.get("temperature") is not None and st.get("humidity") is not None:
        assert st["feels_like"] is not None, model
    if model.startswith("EM500"):
        empty = [k for k, v in st.items() if v is None and not k.endswith(("_at", "_since")) and k not in ("snr",)
                 and not k.startswith(("cmd_", "cfg_", "set_", "mold_")) and k not in ("last_command", "last_backfill", "command_status", "battery_replace_by", "battery_days_left")]
        assert not empty, (model, empty)
    if model == "EM500-CO2":
        assert st["co2"] == 1127 and st["co2_status"] == "Moderate" and st["co2high_active"] is True
    if model == "EM500-SMTC":
        assert st["moisture"] == 57.5 and st["electricity_max_today"] == 240 and st["sensor_error"] == "OK"
    if model.startswith("TS"):
        enabled = [e.spec.key for e in ents if e.spec.enabled_default]
        empty = [k for k in enabled if st.get(k) is None and not k.endswith(("_at", "_since", "snr"))
                 and not k.endswith(("_alarm_active", "_alarm_status", "probe_connected"))
                 and not k.startswith(("cmd_", "cfg_", "set_", "mold_")) and k not in ("last_command", "last_backfill", "command_status", "battery_replace_by", "battery_days_left")]
        assert not empty, (model, empty)
    if model == "TS301":
        assert st["temperature"] == -5.6 and st["temperature_alarm_active"] is True and st["temperature_alarm_status"] == "Below threshold alarm"
    if model == "TS302":
        assert st["temperature_2"] == -2.6 and st["temperature_2_alarm_active"] is True and st["temperature_1_alarm_active"] is False
    if model == "TS601":
        assert st["probe_connected"] is True and st["temperature_alarm_active"] is True and st["humidity"] == 50.0
    if model == "VS321":
        assert st["occ_occupied"] is True and "2 people" in st["occ_status"] and st["region_1"] is True and st["illuminance"] == "Bright", st
    if model == "VS340":
        assert st["occ_occupied"] is True and "people" not in st["occ_status"] and "occ_peak_today" not in st, st
    if model == "VS370":
        assert st["illuminance"] == "Dim" and st["occ_occupied"] is True
    if model == "VS373":
        assert st["alarm_fall"] is True and st["detection_status"] == "Fall" and st["last_alarm"] == "Fall", st
        assert st["respiratory_rate"] == 19.0 and st["respiratory_status"] == "Normal" and st["occ_occupied"] is True
        alarms = [f for f in fired if f[0] == "milesight_lorawan_alarm"]
        assert alarms and alarms[-1][1]["alarm_type"] == "fall"
        send(dev, bytes.fromhex("06fb0100000201"))          # fall alarm deactivated
        assert states(ents)["alarm_fall"] is False
    if model == "AM307":
        assert st["co2"] == 1104 and st["co2_status"] == "Moderate" and st["co2high_active"] is True, st
    if model == "AM308":
        assert st["pm10"] == 8 and st["pir"] is True and st["co2_max_today"] == 767 and st["co2_status"] == "Good"
st = states(make_device("0000000000000000", "VS121")[1])
assert st["occ_occupied"] is True and st["people_count_all"] == 2 and "2 people" in st["occ_status"]
print("all models ok")


# ---------------- UC range: entities appear per channel as data arrives ----------------
def dynamic_device(deveui, model):
    e = types.SimpleNamespace(data={"entry_type": "device", "deveui": deveui, "model": model}, options={},
                              title=f"{model} test", async_on_unload=lambda f: None)
    rt = runtime.DeviceRuntime(hass, e)
    asyncio.run(rt.async_load()); entries.known.add(deveui)
    e.runtime_data = rt
    ents = []
    for plat, cls in (("sensor", sensor.MilesightSensor), ("binary_sensor", binary_sensor.MilesightBinarySensor)):
        entity.setup_platform_entities(e, lambda new: ents.extend(list(new)), plat, cls)
    rt.async_start()
    return rt, ents

uc_samples = {
    "UC300": "030001070101096735000b02e8030000ff1900040200fa00ff1501",
    "UC501": "017564030001ff1410050288130000000000000000000808db00302b31322e352b332e3200000000000000000000000000000000000000000000000000",
    "UC511": "0175500301010409640000000701010097b2c00"[:0] + "01755003010104c86400000007010109 7b2c01".replace(" ", ""),
    "UC521": "01755003f600320af6013a097bf4010b f50002000000000100 01".replace(" ", ""),
    "UC100": "ff190004067b000000",
    "UC100-V2": "f97300030a00",
    "UC11XX": "010001090100ff0e010214 00".replace(" ", ""),
    "UC11-N1": "0175640300010401",
}

# EM400 with fill level from the "empty distance" option
e = types.SimpleNamespace(data={"entry_type": "device", "deveui": "0000000000000400", "model": "EM400-TLD"},
                          options={"install_height_mm": 1000}, title="Bin")
rt = runtime.DeviceRuntime(hass, e); asyncio.run(rt.async_load()); entries.known.add("0000000000000400"); rt.async_start()
send("0000000000000400", bytes.fromhex("01755C036701010482fa00050000"))
assert rt.values["fill_level"] == 75 and rt.values["tilted"] is False and rt.values["distance_alarm_active"] is False, rt.values
print("em400 ok")

# CT310: running time from the current threshold, combined current and estimated power
e = types.SimpleNamespace(data={"entry_type": "device", "deveui": "0000000000000310", "model": "CT310"},
                          options={"run_threshold_a": 2, "mains_voltage": 230}, title="Compressor")
rt = runtime.DeviceRuntime(hass, e); asyncio.run(rt.async_load()); entries.known.add("0000000000000310"); rt.async_start()
send("0000000000000310", bytes.fromhex("049900000699000008990000"))     # all 0 A -> off
send("0000000000000310", bytes.fromhex("0499320006990a0008990000"))     # 5.0 A, 1.0 A, 0 A
v = rt.values
assert v["load_active"] is True and v["load_status"].startswith("Running since"), v
assert v["current_total"] == 6.0 and v["apparent_power_1"] == 1150 and v["apparent_power"] == 1380, v
assert v["current_1_alarm_active"] is False and v["sensor_error"] == "OK"
send("0000000000000310", bytes.fromhex("049905000699000008990000"))     # 0.5 A -> below threshold
assert rt.values["load_active"] is False and rt.values["load_status"] == "Off" and rt.values["load_count_today"] == 1, rt.values
print("ct ok")

# GS601: vaping alarm is latched until the device reports the deactivation
e = types.SimpleNamespace(data={"entry_type": "device", "deveui": "0000000000000601", "model": "GS601"},
                          options={}, title="Toilets")
rt = runtime.DeviceRuntime(hass, e); asyncio.run(rt.async_load()); entries.known.add("0000000000000601"); rt.async_start()
send("0000000000000601", bytes.fromhex("0050010a05200012000d6400"))         # periodic report, no alarm
assert rt.values["vape_active"] is False and rt.values["vape_status"] == "Clear", rt.values
send("0000000000000601", bytes.fromhex("021150"))                           # vaping alarm trigger
send("0000000000000601", bytes.fromhex("01400520001201"))                   # periodic report while vaping
assert rt.values["vape_active"] is True and rt.values["vape_status"].startswith("Vaping detected since"), rt.values
send("0000000000000601", bytes.fromhex("021005"))                           # deactivation
assert rt.values["vape_active"] is False and rt.values["vape_count_today"] == 1
assert "space" not in {s.key for s in rt.extra_specs()}                       # GS601 is not an occupancy/space sensor
print("gs ok")

# AT101: map position, moving statistics and distance travelled
rt, ents = make_device("00000000000b0101", "AT101")
tracker = next(e for e in ents if e.spec.platform == "device_tracker")
send("00000000000b0101", bytes.fromhex("01755a0488" + (-33_918_861).to_bytes(4, "little", signed=True).hex()
                                       + (18_423_300).to_bytes(4, "little", signed=True).hex() + "03"),
     time=datetime.fromtimestamp(time.time() - 300, timezone.utc).isoformat())                       # Cape Town, stopped, 5 min ago
assert tracker.latitude == -33.918861 and tracker.longitude == 18.4233 and rt.values["moving_active"] is False
send("00000000000b0101", bytes.fromhex("0488" + (-33_928_861).to_bytes(4, "little", signed=True).hex()
                                       + (18_423_300).to_bytes(4, "little", signed=True).hex() + "12"))   # ~1.1 km south, moving, outside
v = rt.values
assert v["moving_active"] is True and v["away_active"] is True and v["away_status"].startswith("Outside since"), v
assert 1.0 < v["distance_today_km"] < 1.2, v["distance_today_km"]
assert tracker.extra_state_attributes == {"motion_status": "moving", "geofence_status": "outside"}
print("at ok")

# WS: button events, switch control via downlink, socket energy
fired = []
hass.bus.async_fire = lambda name, data: fired.append((name, data))
rt, ents = make_device("0000000000000156", "WS156")
btn2 = next(e for e in ents if e.spec.key == "button_2")
btn2.hass = hass; asyncio.run(btn2.async_added_to_hass())
send("0000000000000156", bytes.fromhex("01755cff34020302"))                     # button 2 long press
assert btn2.last_event == "long_press" and fired[-1] == ("milesight_lorawan_button", {
    "deveui": "0000000000000156", "device": "WS156 test", "model": "WS156", "button": "button_2", "event_type": "long_press"}), fired
rt, ents = make_device("0000000000000503", "WS503-V4")
sw3 = next(e for e in ents if e.spec.key == "switch_3")
send("0000000000000503", bytes.fromhex("ff2901037454000480200000000581640683e8030000"))   # sw1 on; 84 V, 32 W, 1 kWh
assert sw3.is_on is False and rt.values["switch_1"] is True and rt.values["energy"] == 1.0 and rt.values["voltage"] == 84
asyncio.run(sw3.async_turn_on())
assert PUBLISHED[-1] == ("milesight/downlink/0000000000000503", {"confirmed": False, "fPort": 85, "data": "/ylE"}), PUBLISHED
assert sw3.is_on is True                                                           # optimistic until the device reports
rt, ents = make_device("0000000000000523", "WS523")
send("0000000000000523", bytes.fromhex("080701"))
send("0000000000000523", bytes.fromhex("08700104800a00000007c9e803"))
assert rt.values["switch_1"] is True and rt.values["power"] == 10 and rt.values["current"] == 1.0
asyncio.run(next(e for e in ents if e.spec.key == "switch_1").async_turn_off())
assert PUBLISHED[-1][1]["data"] == base64.b64encode(bytes.fromhex("0800ffff")).decode()
print("ws ok")

# WT: thermostat state and control
rt, ents = make_device("00000000000a0303", "WT303")
th = next(e for e in ents if e.spec.platform == "climate")
send("00000000000a0303", bytes.fromhex("016a0802e40203d208040005120664071208ff1013000000c801"))
assert th.native_current_temperature == 21.54 and th.current_humidity == 74 and th.native_target_temperature == 22.58
assert th.hvac_mode == "heat" and th.hvac_action == "cooling" and th.fan_mode == "low"
assert rt.values["heating_status"] == "Idle" and rt.values["cooling_status"].startswith("Cooling since")
asyncio.run(th.async_set_temperature(temperature=21.5))
assert PUBLISHED[-1] == ("milesight/downlink/00000000000a0303", {"confirmed": False, "fPort": 85,
                                                               "data": base64.b64encode(bytes.fromhex("6b6608")).decode()})
assert th.native_target_temperature == 21.5
asyncio.run(th.async_set_hvac_mode("off"))
assert PUBLISHED[-1][1]["data"] == base64.b64encode(bytes.fromhex("6700")).decode() and th.hvac_mode == "off"
asyncio.run(th.async_set_hvac_mode("cool"))
assert [base64.b64decode(p[1]["data"]).hex() for p in PUBLISHED[-2:]] == ["6701", "6802"] and th.hvac_mode == "cool"
# WT304 (same wt303 command set): a cool-mode setpoint must hold across a stale report and confirm when applied.
# The card reads cooling_target_temperature in cool mode, so the optimistic hold must track that key, not only
# target_temperature — otherwise the next uplink (still showing the old setpoint) snaps the target back.
rt4, ents4 = make_device("00000000000a0304", "WT304")
th4 = next(e for e in ents4 if e.spec.platform == "climate")
send("00000000000a0304", bytes.fromhex("6701") + bytes([0x68, 0x02, 0x6c]) + (2050).to_bytes(2, "little"))  # cool, 20.5
assert th4.hvac_mode == "cool" and th4.native_target_temperature == 20.5
asyncio.run(th4.async_set_temperature(temperature=21.5))
assert base64.b64decode(PUBLISHED[-1][1]["data"]).hex() == "6c6608" and th4.native_target_temperature == 21.5  # 0x6c = cooling
send("00000000000a0304", bytes.fromhex("6701") + bytes([0x68, 0x02, 0x6c]) + (2050).to_bytes(2, "little"))  # stale 20.5
assert th4.native_target_temperature == 21.5, "cool setpoint must hold over a stale report"
send("00000000000a0304", bytes.fromhex("6701") + bytes([0x68, 0x02, 0x6c]) + (2150).to_bytes(2, "little"))  # applied 21.5
assert th4.native_target_temperature == 21.5 and not rt4.commands.items, "command confirmed → pending cleared"
rt, ents = make_device("00000000000a0101", "WT101")
th = next(e for e in ents if e.spec.platform == "climate")
send("00000000000a0101", bytes.fromhex("01756104672C0103670A01059264099000000B900000"))
assert th.native_current_temperature == 26.6 and th.native_target_temperature == 30.0 and th.hvac_action == "heating"
asyncio.run(th.async_set_temperature(temperature=21))
assert base64.b64decode(PUBLISHED[-1][1]["data"]).hex() == "ffb1150a00"
rt, ents = make_device("00000000000a0201", "WT201-V2")
th = next(e for e in ents if e.spec.platform == "climate")
send("00000000000a0201", bytes.fromhex("036702010467a60005e70006e80007bc00088e01"))
asyncio.run(th.async_set_hvac_mode("cool"))
assert base64.b64decode(PUBLISHED[-1][1]["data"]).hex() == "f9450102a600", PUBLISHED[-1]
print("wt ok")

# every model's entities can be created with real HA device / state classes
for i, model in enumerate(models.MODELS):
    make_device(f"00000000000f{i:04x}", model)
print("entity classes ok")
for i, (model, hexstr) in enumerate(uc_samples.items()):
    raw = bytes.fromhex(hexstr)
    best, cands = models.guess_model(raw)
    assert model == best or model in cands, (model, best, cands)
    dev = f"00000000000001{i:02x}"
    rt, ents = dynamic_device(dev, model)
    before = {e.spec.key for e in ents}
    send(dev, raw)
    after = {e.spec.key: (e.native_value if hasattr(e, "native_value") else getattr(e, "is_on", None)) for e in ents}
    new = sorted(set(after) - before)
    assert new, (model, "no channel entities created")
    assert all(after[k] is not None for k in new), (model, {k: after[k] for k in new})
    print(model, "->", {k: after[k] for k in new})
print("uc ok")

# CTH01: channel entities appear as the meter reports them
rt, ents = dynamic_device("00000000000c0001", "CTH01")
send("00000000000c0001", bytes.fromhex(open(pathlib.Path(__file__).parent / "cth01_samples.txt").read().split()[1]))
keys = {e.spec.key: e for e in ents}
assert "active_power_a" in keys and keys["active_power_a"].spec.unit == "kW" and "forward_active_energy_ct1" in keys
assert keys["forward_active_energy_ct1"].spec.device_class == "energy" and keys["power_factor_b"].native_value == 0.9
print("cth ok")

# VS350: people in / out summed per day
rt, ents = make_device("00000000000d0350", "VS350")
send("00000000000d0350", bytes.fromhex("05cc03000200"))
send("00000000000d0350", bytes.fromhex("05cc04000100"))
assert rt.values["people_in_today"] == 7 and rt.values["people_out_today"] == 3 and rt.values["people_net_today"] == 4, rt.values
print("people counter ok")

# Downlink commands: buttons, interval number, UC outputs
def last_hex():
    return base64.b64decode(PUBLISHED[-1][1]["data"]).hex()
rt, ents = make_device("00000000000e0300", "UC300")
by_key = {e.spec.key: e for e in ents}
asyncio.run(by_key["cmd_reboot"].async_press()); assert last_hex() == "ff10ff"
asyncio.run(by_key["cmd_sync_time"].async_press()); assert last_hex() == "ff4aff"
asyncio.run(by_key["cmd_report_status"].async_press()); assert last_hex() == "ff94ff"
asyncio.run(by_key["cfg_report_interval"].async_set_native_value(600)); assert last_hex() == "ff035802"
assert by_key["cfg_report_interval"].native_value == 600
sw = by_key["gpio_output_2"]
assert type(sw).__name__ == "MilesightSwitch"
asyncio.run(sw.async_turn_on()); assert last_hex() == "0801ff" and sw.is_on is True
asyncio.run(rt.async_output("gpio_output_1", "on_for", 5000)); assert last_hex() == "ff93010188130000"
rt, ents = make_device("00000000000e0521", "UC521")
by_key = {e.spec.key: e for e in ents}
asyncio.run(by_key["valve_1_opening"].async_set_native_value(40)); assert last_hex() == "f919000028"
rt, ents = make_device("00000000000e0102", "AM102")
by_key = {e.spec.key: e for e in ents}
asyncio.run(by_key["cmd_sync_time"].async_press()); assert last_hex().startswith("ff11") and len(last_hex()) == 12
print("downlinks ok")

# Online / battery low / command confirmation
rt, ents = make_device("00000000000f0300", "EM300-TH")
send("00000000000f0300", bytes.fromhex("01750f03671001046860"))
assert rt.values["online"] is True and rt.values["battery_low"] is True
rt.meta["last_seen"] -= rt.max_gap_s + 60
rt._tick(None)
assert rt.values["online"] is False
asyncio.run(rt.async_command("report_interval", 600))
assert rt.values["last_command"] == "report interval: pending" and rt.meta["confirmed"]["report_interval"] is False
assert rt.values["command_status"] == "pending"
send("00000000000f0300", bytes.fromhex("01755aff035802"))          # device echoes the new interval
assert rt.values["last_command"] == "report interval: confirmed" and rt.meta["confirmed"]["report_interval"] is True
assert rt.values["command_status"] == "confirmed" and rt.commands.echoes is True
assert [e for e in fired if e[0] == "milesight_lorawan_command"][-1][1]["status"] == "confirmed"
assert rt.values["online"] is True and rt.values["battery_low"] is False

# Default offline time is a flat 24 h (auto off by default) — keeps offline alerts quiet for devices/sensors
rt_def, _ = make_device("00000000000f03de", "EM300-TH")
assert rt_def._offline_auto is False
assert rt_def._offline_threshold_s()[0] == 86400.0         # 24 h fixed, not 3 x cadence

# Auto offline timeout from the reporting cadence (opt-in per device)
rt_iv, _ = make_device("00000000000f0301", "EM300-TH")
rt_iv._offline_auto = True                                 # this block tests the auto path
# no cadence known yet -> Milesight factory default (10 min, EM300 report interval is in seconds)
assert rt_iv._report_interval_s() == (600.0, "default")
off, iv, src = rt_iv._offline_threshold_s()
assert (off, iv, src) == (1800.0, 600.0, "default")        # 3 x 10 min
# an interval we commanded via HA wins over the factory default
rt_iv.meta.setdefault("config", {})["report_interval"] = 1200
assert rt_iv._report_interval_s() == (1200.0, "configured")
assert rt_iv._offline_threshold_s()[0] == 3600.0           # 3 x 20 min
# measured cadence (>= 5 gaps) wins over everything; median is robust to one outage outlier
rt_iv.meta["_gaps"] = [300, 300, 305, 295, 300, 86400]
assert rt_iv._report_interval_s() == (300.0, "measured")
assert rt_iv._offline_threshold_s()[0] == 900.0            # 3 x 5 min
# clamped to a sane band: a 1-min device never flags in under the 10-min floor
rt_iv.meta["_gaps"] = [60, 60, 61, 59, 60]
assert rt_iv._offline_threshold_s()[0] == 600.0            # floor
# the Online sensor exposes what it learned, and goes offline at the learned threshold (not max_gap)
rt_iv.meta["_gaps"] = [300, 300, 300, 300, 300]
rt_iv.meta["last_seen"] = time.time()
rt_iv._publish(time.time())
assert rt_iv.values["online"] is True
assert rt_iv.attrs["online"]["offline_after"] == "15 min" and rt_iv.attrs["online"]["reports_every"] == "5 min"
assert rt_iv.attrs["online"]["interval_source"] == "measured from uplinks"
rt_iv.meta["last_seen"] -= 20 * 60                          # 20 min of silence > 15 min threshold
rt_iv._tick(None)
assert rt_iv.values["online"] is False                     # offline well before the 120-min max_gap
# turning auto off falls back to the fixed max_gap
rt_iv._offline_auto = False
assert rt_iv._offline_threshold_s()[0] == rt_iv.max_gap_s
# cadence learning ignores bursts (< 20 s) and outages (> 24 h)
rt_iv.meta["_gaps"] = []
rt_iv._learn_interval(1000.0, 1005.0); assert rt_iv.meta["_gaps"] == []      # 5 s burst dropped
rt_iv._learn_interval(1000.0, 1300.0); assert rt_iv.meta["_gaps"] == [300]   # 5 min kept
print("offline cadence ok")

# Fleet sensors
import importlib
fleet = importlib.import_module("milesight_lorawan.fleet")
dev_entry = types.SimpleNamespace(data={"entry_type": "device", "deveui": rt.deveui, "area": "Lab"}, title="TH lab",
                                  runtime_data=rt)
hub_entry = types.SimpleNamespace(data={"entry_type": "hub"}, entry_id="h1", title="GW", runtime_data=hb)
fake = types.SimpleNamespace(config_entries=types.SimpleNamespace(async_entries=lambda d: [hub_entry, dev_entry]))
devs = fleet.fleet_devices(fake, hub_entry)
assert [{k: d[k] for k in list(d)[:16]} for d in devs] == [{"name": "TH lab", "model": "EM300-TH", "deveui": rt.deveui.upper(), "area": "Lab", "online": True,
                 "battery": 90, "battery_low": False, "rssi": -95, "snr": 7.0, "sf": 9, "gateway": "Local Gateway",
                 "gateways_heard": 1, "signal": "excellent", "packet_loss": 0.0, "command": "confirmed",
                 "last_seen": devs[0]["last_seen"]}], devs
assert devs[0]["network_server"] == "Gateway (Embedded NS)" and "battery_forecast" in devs[0]
print("fleet ok")

# Settings (alarm thresholds, LED / child lock), stored history, pulse meter
rt, ents = make_device("0000000000100300", "EM300-TH")
by_key = {e.spec.key: e for e in ents}
cond = by_key["set_temperature_alarm__condition"]
assert cond._attr_options == ["disable", "below", "above", "between", "outside"]
asyncio.run(by_key["set_temperature_alarm__max"].async_set_native_value(30))
asyncio.run(cond.async_select_option("above"))
assert last_hex() == "ff060a" + (-300).to_bytes(2, "little", signed=True).hex() + (300).to_bytes(2, "little").hex() + "00000000", last_hex()
assert cond.current_option == "above" and by_key["set_temperature_alarm__max"].native_value == 30
rt, ents = make_device("0000000000100307", "AM307")
by_key = {e.spec.key: e for e in ents}
asyncio.run(by_key["set_led_indicator"].async_turn_off())
assert by_key["set_led_indicator"].is_on is False
asyncio.run(by_key["cmd_fetch_history"].async_press())
assert last_hex().startswith("fd6c") and len(last_hex()) == 20
# EM300-TH history record arrives -> parsed and handed to the statistics importer
rt, ents = make_device("0000000000100301", "EM300-TH")
recs = []
rt._import_history = lambda records, measures: recs.append((records, measures)) or asyncio.sleep(0)
hass.async_create_task = lambda coro: asyncio.run(coro) if asyncio.iscoroutine(coro) else None
send("0000000000100301", bytes.fromhex("20ce" + (1760000000).to_bytes(4, "little").hex() + "1001" + "60" + "00"))
assert recs and recs[0][0] == [(1760000000, {"temperature": 27.2, "humidity": 48.0})], recs
assert "temperature" in recs[0][1] and "humidity" in recs[0][1]
# pulse meter
e = types.SimpleNamespace(data={"entry_type": "device", "deveui": "0000000000100302", "model": "EM300-DI"},
                          options={"meter_type": "water", "meter_unit": "L", "meter_pulses_per_unit": 2, "meter_offset": 1000},
                          title="Water")
rt = runtime.DeviceRuntime(hass, e); asyncio.run(rt.async_load()); entries.known.add("0000000000100302"); rt.async_start()
send("0000000000100302", bytes.fromhex("05c8e8030000"))       # 1000 pulses
assert rt.values["meter_reading"] == 1500 and rt.extra_specs()[0].device_class == "water"
print("settings / history / meter ok")

# Building analytics
assert fleet.comfort_score(22, 45, 600) == 100 and fleet.comfort_score(27, 45, 1300) == 63
assert fleet.comfort_score(None, None, None) is None
print("analytics ok")

# ---------------- 0.18: downlink confirmation, signal quality, DS3604, gateway health ----------------
hass.async_create_task = lambda c: asyncio.run(c) if asyncio.iscoroutine(c) else None
fired.clear()
# switch command confirmed by the status report
rt, ents = make_device("0000000000180503", "WS503-V4")
sw3 = next(e for e in ents if e.spec.key == "switch_3")
send("0000000000180503", bytes.fromhex("ff2901"))
asyncio.run(sw3.async_turn_on())
assert rt.values["command_status"] == "pending" and sw3.is_on is True
send("0000000000180503", bytes.fromhex("ff2905"))                       # sw1 + sw3 on
assert rt.values["command_status"] == "confirmed" and rt.values["last_command"] == "switch 3: confirmed"
# not switched: resent once (retries=1), then failed and the optimistic state is undone
rt.entry.options = {"downlink_retries": 1}
n0 = len(PUBLISHED)
asyncio.run(next(e for e in ents if e.spec.key == "switch_2").async_turn_on())
for _ in range(2):
    send("0000000000180503", bytes.fromhex("ff2905"))
assert len(PUBLISHED) == n0 + 2 and PUBLISHED[-1] == PUBLISHED[-2]             # the retry
for _ in range(2):
    send("0000000000180503", bytes.fromhex("ff2905"))
assert rt.values["command_status"] == "failed" and rt.values["switch_2"] is False, rt.values["last_command"]
ev = [d for e, d in fired if e == "milesight_lorawan_command"]
assert [d["status"] for d in ev] == ["confirmed", "failed"] and ev[-1]["attempts"] == 2
print("confirmation ok")

# confirmed downlinks + network ACK (Milesight ACK notification on an extra topic)
rt, ents = make_device("0000000000180300", "EM300-TH")
rt.entry.options = {"confirmed_downlinks": True}
send("0000000000180300", bytes.fromhex("0175640367100104686000"))
asyncio.run(rt.async_command("reboot"))
assert PUBLISHED[-1][1]["confirmed"] is True
hb._message_received(types.SimpleNamespace(payload=json.dumps(
    {"applicationID": 1, "devEUI": "0000000000180300", "acknowledged": True, "fcnt": 12})))
assert rt.values["command_status"] == "confirmed" and rt.values["last_ack"] == "acknowledged"
assert hb.stats.counts["acks"] == 1 and hb.stats.counts["downlinks"] >= 1
hb._message_received(types.SimpleNamespace(payload=json.dumps({"devEUI": "0000000000180300", "devAddr": "01020304"})))
assert fired[-1][0] == "milesight_lorawan_device_joined" and hb.stats.counts["joins"] == 1
print("ack / join ok")

# signal quality, packet loss, duplicates
send("0000000000180300", bytes.fromhex("0175640367100104686000"))           # first frame after the join
FCNT["0000000000180300"] += 3                                              # 3 frames lost
send("0000000000180300", bytes.fromhex("0175640367100104686000"))
up_before = rt.link.received
hb._message_received(types.SimpleNamespace(payload=json.dumps({        # same frame via a second gateway
    "devEUI": "0000000000180300", "data": base64.b64encode(bytes.fromhex("0175640367100104686000")).decode(),
    "fCnt": FCNT["0000000000180300"], "rxInfo": [{"mac": "24e124fffef00002", "name": "Roof", "rssi": -118,
                                                    "loRaSNR": -9}]})))
assert rt.link.received == up_before and hb.stats.counts["duplicates"] == 1
by_key = {e.spec.key: e for e in ents}
assert rt.values["packet_loss_today"] == 50.0 and rt.values["gateways_heard"] == 2, (rt.values["packet_loss_today"], rt.values["gateways_heard"], rt.link.to_dict())
assert rt.values["signal_quality"] == "excellent" and rt.values["spreading_factor"] == 9
assert [g["name"] for g in by_key["gateway"].extra_state_attributes["gateways"]] == ["Local Gateway", "Roof"]
assert "lost" in by_key["signal_quality"].extra_state_attributes["advice"]
print("signal ok")

# DS3604: blocks packed into downlinks, confirmed per block, failures reported
rt, ents = make_device("0000000000183604", "DS3604")
by_key = {e.spec.key: e for e in ents}
send("0000000000183604", bytes.fromhex("017564"))
n0 = len(PUBLISHED)
sent = asyncio.run(rt.async_display(1, {"text_1": "Meeting room 1", "text_2": "Free",
                                        "text_3": "Next: 14:00 Board meeting"}, show=True))
frames = [base64.b64decode(p[1]["data"]).hex() for p in PUBLISHED[n0:]]
assert sent == 2 and all(len(f) // 2 <= 51 for f in frames), frames
assert "".join(frames) == (dec := sys.modules["milesight_lorawan.decoders"]).encode_ds3604_content(
    1, "text_1", "Meeting room 1").hex() + dec.encode_ds3604_content(1, "text_2", "Free").hex() + \
    dec.encode_ds3604_content(1, "text_3", "Next: 14:00 Board meeting").hex() + "ff7300"
assert by_key["display_t1_text_2"].native_value == "Free"
send("0000000000183604", bytes.fromhex("fa010000fa010100"))              # text_1 + text_2 updated
assert rt.values["command_status"] == "confirmed"
send("0000000000183604", bytes.fromhex("fa010203"))                       # text_3 too long
assert rt.values["command_status"] == "failed" and rt.values["display_error"] == "text_3: content is too long"
send("0000000000183604", bytes.fromhex("fb010204" + b"Busy".hex()))       # device reports its content
assert by_key["display_t1_text_3"].native_value == "Busy"
asyncio.run(by_key["display_t1_text_1"].async_set_value("Room 2"))
assert base64.b64decode(PUBLISHED[-1][1]["data"]) == dec.encode_ds3604_content(1, "text_1", "Room 2")
asyncio.run(by_key["display_template"].async_select_option("2"))
assert base64.b64decode(PUBLISHED[-1][1]["data"]).hex() == "ff7301" and by_key["display_template"].current_option == "2"
asyncio.run(by_key["cmd_display_refresh"].async_press())
assert base64.b64decode(PUBLISHED[-1][1]["data"]).hex() == "ff3d02"
# warning push: template 2 + three beeps (ff3d01 x3)
n1 = len(PUBLISHED)
asyncio.run(rt.async_display(2, {"text_1": "NOTICE", "text_2": "TOO MUCH NOISE"}, show=True, refresh=True, beeps=3))
wf = "".join(base64.b64decode(p[1]["data"]).hex() for p in PUBLISHED[n1:])
assert wf.count("ff3d01") == 3 and "ff7301" in wf and "ff3d02" in wf, wf
# an over-long line must be truncated to fit the downlink, not abort the whole push
sent2 = asyncio.run(rt.async_display(1, {"text_1": "X" * 200}, show=True))
assert sent2 >= 1   # it sent something instead of raising "does not fit"
print("ds3604 ok")

# Gateway health: per-gateway devices from traffic + status reports
gw = sys.modules["milesight_lorawan.gateway"]
added = []
hub_entry = hb.entry
hub_entry.runtime_data = hb
hub_entry.async_on_unload = lambda f: None
gw.async_setup_gateway_entities(hass, hub_entry, lambda es: added.extend(es), "sensor")
gw.async_setup_gateway_entities(hass, hub_entry, lambda es: added.extend(es), "binary_sensor")
names = {(getattr(e, "gid", None), e._attr_name) for e in added}
assert ("24e124fffef00001", "Packets today") in names and ("24e124fffef00002", "Online") in names
online = next(e for e in added if getattr(e, "gid", None) == "24e124fffef00001" and e._attr_name == "Online")
assert online.is_on is True and online.extra_state_attributes["source"] == "device traffic"
pk = next(e for e in added if getattr(e, "gid", None) == "24e124fffef00001" and e._attr_name == "Packets today")
assert pk.native_value == hb.stats.gateways["24e124fffef00001"]["packets_today"] > 5
gwon = next(e for e in added if getattr(e, "kind", None) == "gateways_online")
assert gwon.native_value == 2
hb._message_received(types.SimpleNamespace(payload=json.dumps({"device_info": {
    "eui": "24E124FFFEF00009", "model": "UG63", "firmware_version": "64.0.0.5", "cpu_tempeture": "51"}})))
cpu = next(e for e in added if getattr(e, "gid", None) == "24e124fffef00009" and e.kind == "cpu_temperature")
assert cpu.native_value == 51.0 and cpu._attr_device_info["model"] == "UG63"
hb._tick()                                                                 # baseline: everything online
hb.stats.gateways["24e124fffef00002"]["last_heard"] -= 3600
hb._tick()
assert fired[-1][0] == "milesight_lorawan_gateway_offline" and fired[-1][1]["gateway"] == "Roof", fired[-1]
print("gateway ok")

# ---------------- 0.19: site information, building overview, dashboard ----------------
bmod, dmod = sys.modules["milesight_lorawan.building"], sys.modules["milesight_lorawan.dashboard"]
def am307(t, rh, co2):
    return bytes.fromhex("0367" + int(t * 10).to_bytes(2, "little").hex() + "0468" + bytes([int(rh * 2)]).hex()
                         + "077d" + co2.to_bytes(2, "little").hex())
dev_entries = []
for eui, area, payload in (("0000000000190001", "Open office", am307(23.6, 41, 948)),
                           ("0000000000190002", "Meeting room 1", am307(25.1, 58, 1340))):
    e = types.SimpleNamespace(data={"entry_type": "device", "deveui": eui, "model": "AM307", "area": area},
                              options={}, title=f"{area} AM307", entry_id=eui)
    rt = runtime.DeviceRuntime(hass, e); asyncio.run(rt.async_load()); entries.known.add(eui); rt.async_start()
    e.runtime_data = rt
    send(eui, payload)
    dev_entries.append(e)
site_entry = types.SimpleNamespace(
    data={"entry_type": "hub"}, entry_id="site1", title="Head office", runtime_data=hb,
    options={"site_address": "1 Main Rd, Cape Town", "site_contact": "person.sam", "site_phone": "+27 21 000 0000",
             "site_email": "fm@example.com", "site_areas": ["a1", "a2"], "co2_alert": 1200},
    async_on_unload=lambda f: None)
hass2 = types.SimpleNamespace(
    config=types.SimpleNamespace(location_name="Acme Facilities", time_zone="Africa/Johannesburg", country="ZA",
                                 latitude=-33.9, longitude=18.4, path=lambda f: "/tmp/" + f),
    states=types.SimpleNamespace(get=lambda e: types.SimpleNamespace(attributes={"friendly_name": "Sam Smith",
                                                                                 "entity_picture": "/api/x"})),
    config_entries=types.SimpleNamespace(async_entries=lambda d: [site_entry] + dev_entries),
    data={"lovelace": types.SimpleNamespace(dashboards={})}, bus=hass.bus, async_create_task=hass.async_create_task)
areas_tr = types.SimpleNamespace(summary=sys.modules["milesight_lorawan.fleet"].area_summary(hass2, site_entry),
                                 today_share=lambda a: 40)
hb.areas = areas_tr
tracker, bents = bmod.building_sensors(hass2, site_entry, areas_tr)
by = {e._attr_unique_id.removeprefix("site1_"): e for e in bents}
assert by["site"].native_value == "Acme Facilities"                         # Home Assistant's name
attrs = by["site"].extra_state_attributes
assert attrs["contact"] == "Sam Smith" and attrs["site"] == "Head office" and attrs["areas"] == ["Meeting room 1", "Open office"]
assert attrs["logo"] == "/local/logo.png" and attrs["country"] == "ZA"
assert by["building_air_quality"].native_value == "Moderate" and by["building_avg_co2"].native_value == 1144
assert by["building_alerts"].native_value >= 1
assert by["building_alerts"].extra_state_attributes["alerts"][0]["where"] == "Meeting room 1"
assert by["building_health"].native_value is not None and "building_avg_pm2_5" not in by   # AM307 has no PM
site_entry.options["site_company"] = "Acme Ltd"
assert by["site"].native_value == "Acme Ltd"                                # override
class _DashStore:
    data = None
    async def async_load(self): return _DashStore.data
    async def async_save(self, d): _DashStore.data = json.loads(json.dumps(d))
dmod._store = lambda h, e: _DashStore()
# a landing page made before 0.30 (no fingerprint) is replaced once by the automatic update, old copy kept
_old = dmod._register(hass2, "building-head-office", "Building – Head office", "milesight_site1")
_old.saved = {"title": "old", "views": []}
_DashStore.data = {"url": "building-head-office", "title": "Building – Head office", "id": "milesight_site1", "own": True}
assert asyncio.run(dmod.async_update_dashboard(hass2, site_entry, auto=True)) == "/building-head-office"
assert _DashStore.data["backup"] == {"title": "old", "views": []} and _DashStore.data["hash"]
hass2.data["lovelace"].dashboards.pop("building-head-office"); _DashStore.data = None
where = asyncio.run(dmod.async_update_dashboard(hass2, site_entry))
dash = hass2.data["lovelace"].dashboards["building-head-office"]
assert where == "/building-head-office" and PANELS["building-head-office"]["sidebar_title"] == "Acme Ltd"
_first_cards = dash.saved["views"][0]["sections"][0]["cards"]
assert _first_cards[0]["type"] == "custom:milesight-page-header"                             # masthead leads every page
assert _first_cards[1]["type"] == "custom:milesight-onboarding"                              # then the first-run checklist
_all_cards = [c for sec in dash.saved["views"][0]["sections"] for c in sec["cards"]]
assert any(c["type"] == "custom:milesight-status-band" for c in _all_cards)                 # command-center status band
heads = [c.get("heading") for sec in dash.saved["views"][0]["sections"] for c in sec["cards"] if c["type"] == "heading"]
assert heads == ["Systems"], heads                                                          # single-pane: only the Systems heading
assert any(c["type"] == "custom:milesight-systems-card" for c in _all_cards)                 # equal-size systems grid
assert any(c["type"] == "custom:milesight-attention-card" for c in _all_cards)               # needs-attention card
assert not any(c["type"] == "button" for c in _all_cards)                                    # no duplicate dashboards grid
assert not any(c.get("content", "").startswith("{% set s") for c in _all_cards)              # no Site banner footer
saved_hash = dmod._hash(dash.saved)
assert asyncio.run(dmod.async_update_dashboard(hass2, site_entry, auto=True)) is None      # up to date
assert _DashStore.data["own"] is True and _DashStore.data["title"] == "Acme Ltd"
dash.saved = {"title": "Mine", "views": []}                                                  # edited by hand
assert asyncio.run(dmod.async_update_dashboard(hass2, site_entry, auto=True)) is None and dash.saved["title"] == "Mine"
assert asyncio.run(dmod.async_update_dashboard(hass2, site_entry)) == "/building-head-office"  # the button rewrites
assert dmod._hash(dash.saved) == saved_hash
print("building ok")

# ---------------- retail: classification + footfall tracker snapshot ----------------
rmod = sys.modules.get("milesight_lorawan.retail") or load("retail")
assert rmod._classify("VS133", None) == "counter"       # ToF people counter: entrance in/out
assert rmod._classify("VS121", None) == "zone"          # AI people counting in an area
assert rmod._classify("VS341", None) is None            # presence only, not counting
assert rmod._classify("AM307", "counter_zone") == "staff"   # any sensor flagged as the till
# a tracker fed two entrances + a counter zone produces the store snapshot the card reads
rtk = rmod.RetailTracker(hass2, site_entry)
rtk._devices = lambda: [
    {"name": "Front", "area": "Store", "kind": "counter", "in_today": 900, "out_today": 880,
     "people_now": 20, "dwell_s": None, "occ_person_minutes": None, "occ_sessions": None, "occ_occupied_s": None},
    {"name": "Side", "area": "Store", "kind": "counter", "in_today": 300, "out_today": 290,
     "people_now": 10, "dwell_s": None, "occ_person_minutes": None, "occ_sessions": None, "occ_occupied_s": None},
    {"name": "Aisle", "area": "Store", "kind": "zone", "in_today": None, "out_today": None,
     "people_now": 3, "dwell_s": None, "occ_person_minutes": 120, "occ_sessions": 40, "occ_occupied_s": None},
]
rtk.update()
d = rtk.data
assert d["visitors_today"] == 1200 and d["in_store_now"] == 30 and len(d["entrances"]) == 2
assert len(d["hourly_in"]) == 24 and len(d["zones"]) == 1
by = {s._attr_unique_id.split("_")[-1]: s for s in [rmod.RetailSensor(hass2, site_entry, rtk)]}
rs = by["retail"]
assert rs.native_value == 1200 and rs.extra_state_attributes["milesight_role"] == "retail"
print("retail ok")

# ---------------- 0.20: channel map, tanks, alert escalation, gateway provisioning ----------------
def make_with(deveui, model, options, title=None, area=None):
    e = types.SimpleNamespace(data={"entry_type": "device", "deveui": deveui, "model": model, **({"area": area} if area else {})},
                              options=options, title=title or f"{model} test", entry_id=deveui)
    rt = runtime.DeviceRuntime(hass, e); asyncio.run(rt.async_load()); entries.known.add(deveui); rt.async_start()
    e.runtime_data = rt
    entries.items.append(e)
    return e, rt

e_uc, rt = make_with("00000000000e0301", "UC300", {"channel_map": "1; Line pressure; bar; 0.01\n2.1; Flow; m³/h; 0.1"})
specs = {s.key: s for s in rt.extra_specs()}
assert specs["modbus_chn_1"].name == "Line pressure" and specs["modbus_chn_1"].device_class == "pressure"
assert specs["modbus_chn_2_reg_1"].unit == "m³/h"
send("00000000000e0301", bytes.fromhex("ff19000102d204"))
assert rt.raw["modbus_chn_1"] == 1234 and rt.values["modbus_chn_1"] == 12.34
s = sensor.MilesightSensor(rt, specs["modbus_chn_1"])
assert s.native_value == 12.34 and s._attr_native_unit_of_measurement == "bar" and s._attr_unique_id.endswith("_modbus_chn_1")
print("channel map ok")

# A UC300's controller role: the Controller-sensors card trends the analog metrics (PT100) and counters, so those
# must carry a resolvable entity_id; RS485 channels are kept out of `metrics` (they live in `rs485`).
_e_ucc, _rt_ucc = make_with("00000000000e03c0", "UC300", {"purpose": "coop_controller"},
                            title="Coop controller", area="Chicken coop")
send("00000000000e03c0", bytes.fromhex("030001070101096735000b02e8030000ff1900040200fa00ff1501"))
_ctrl = _rt_ucc._controller(_rt_ucc.values)
assert _ctrl is not None and any(m["key"] == "pt100_1" for m in _ctrl["metrics"]), _ctrl
for _m in _ctrl["metrics"]:
    assert "entity_id" in _m, _m          # every analog metric is trendable
for _c in _ctrl["counters"]:
    assert "entity_id" in _c, _c          # counters are trendable too
assert not any(m["key"].startswith("modbus_chn") for m in _ctrl["metrics"]), _ctrl  # no RS485 in the metric chips
print("uc300 controller sensors card data ok")

# WitMotion WTVB01-485 vibration role sensor on a UC100 (ISO 10816 verdict from the Modbus channel values)
_, rtv = make_with("00000000000e9001", "UC100", {"channel_templates": [
    {"template": "witmotion_wtvb01", "first": 1, "last": 10, "slave_id": 80,
     "keys": ["vx", "vy", "vz", "dx", "dy", "dz", "hzx", "hzy", "hzz", "temp"]}]}, title="Packshed compressor", area="Packshed")
assert "vibration" in {sp.key for sp in rtv.extra_specs()}
for _i, _v in enumerate([2.9, 4.9, 2.1, 44, 83, 26, 48, 48, 96, 58.2], start=1):
    rtv.raw[f"modbus_chn_{_i}"] = _v
rtv.meta["last_seen"] = time.time(); rtv._publish(time.time())
va = rtv.attrs["vibration"]
assert va["milesight_role"] == "vibration" and va["device"] == "Packshed compressor" and va["area"] == "Packshed"
assert va["zone"] == "C" and va["verdict"] == "Unsatisfactory" and va["worst_axis"] == "Y" and va["worst_value"] == 4.9
assert va["severity"] == "warning" and va["per_axis"] == {"x": "B", "y": "C", "z": "A"}
assert rtv.values["vib_alert"]["zone"] == "C" and rtv.values["vib_alert"]["axis"] == "Y"   # zone C → an alert flag
assert va["velocity"]["y"] == 4.9 and va["displacement"]["y"] == 83 and va["frequency"]["z"] == 96 and va["temperature"] == 58.2
assert rtv.values["vibration"] == 4.9
# the same readings on a large machine (purpose) sit one zone lower
_, rtvl = make_with("00000000000e9002", "UC100", {"purpose": "vibration_large", "channel_templates": [
    {"template": "witmotion_wtvb01", "first": 1, "last": 3, "slave_id": 80, "keys": ["vx", "vy", "vz"]}]})
for _i, _v in enumerate([2.9, 4.9, 2.1], start=1):
    rtvl.raw[f"modbus_chn_{_i}"] = _v
rtvl._publish(time.time())
assert rtvl.attrs["vibration"]["zone"] == "B" and rtvl.attrs["vibration"]["machine_class"] == "large"
# a UC100 without the template has no vibration sensor
_, rtn = make_with("00000000000e9003", "UC100", {})
rtn._publish(time.time())
assert "vibration" not in rtn.attrs and "vibration" not in {sp.key for sp in rtn.extra_specs()}
print("vibration ok")

# Ecowitt WS90 weather role sensor on a UC100 (condition, wind compass, rain-today, pressure trend)
_, rtw = make_with("00000000000e9101", "UC100", {"purpose": "weather", "channel_templates": [
    {"template": "ecowitt_ws90", "first": 1, "last": 10, "slave_id": 144,
     "keys": ["light", "uvi", "temperature", "humidity", "wind_speed", "gust", "wind_direction", "rain", "pressure", "rain_counter"]}]},
    title="Rooftop weather", area="Main yard")
assert "weather" in {sp.key for sp in rtw.extra_specs()}
_now = time.time()
# first reading (pressure seeds the history; rain counter seeds the daily base)
for _k, _v in {1: 3000, 2: 1, 3: 16.8, 4: 92, 5: 38, 6: 61, 7: 315, 8: 7.2, 9: 1001, 10: 800.0}.items():
    rtw.raw[f"modbus_chn_{_k}"] = _v
rtw.meta["_wx_p"] = [[round(_now - 3 * 3600), 1001.0]]      # a reading 3 h ago at 1001 hPa
rtw.meta["last_seen"] = _now; rtw._publish(_now)
wa = rtw.attrs["weather"]
assert wa["milesight_role"] == "weather" and wa["device"] == "Rooftop weather" and wa["model"] == "WS90"
assert wa["condition"] == "Rain" and wa["wind_compass"] == "NW" and wa["wind_severity"] == "warning"
assert wa["uv_risk"] == "Low" and wa["temperature"] == 16.8 and round(wa["feels_like"], 1) == wa["feels_like"]
assert wa["rain_today"] == 0.0 and wa["rain_total"] == 800.0            # first reading of the day → base set
assert rtw.values["weather"] == 16.8
# pressure has since fallen 3 hPa over 3 h → "falling fast", stormy
rtw.raw["modbus_chn_9"] = 998
rtw._publish(_now + 1); wa = rtw.attrs["weather"]
assert wa["pressure_trend"] == "falling fast" and wa["forecast"] == "stormy" and wa["pressure_severity"] == "warning"
# more rain accumulates in the counter → rain today grows
rtw.raw["modbus_chn_10"] = 814.6
rtw._publish(_now + 2)
assert rtw.attrs["weather"]["rain_today"] == 14.6
# a UC100 without the template has no weather sensor
assert "weather" not in rtn.attrs and "weather" not in {sp.key for sp in rtn.extra_specs()}
print("weather ok")

# CWT 7-in-1 soil role sensor on a UC100 (readings tagged high / low / ok)
_, rts = make_with("00000000000e9201", "UC100", {"purpose": "soil", "channel_templates": [
    {"template": "cwt_soil_thcph", "first": 1, "last": 9, "slave_id": 1,
     "keys": ["moisture", "temperature", "ec", "ph", "nitrogen", "phosphorus", "potassium", "salinity", "tds"]}]},
    title="North field", area="Bed 3")
assert "soil" in {sp.key for sp in rts.extra_specs()}
for _k, _v in {1: 34, 2: 18.2, 3: 2400, 4: 5.1, 5: 18, 6: 90, 7: 60, 8: 520, 9: 700}.items():
    rts.raw[f"modbus_chn_{_k}"] = _v
rts.meta["last_seen"] = time.time(); rts._publish(time.time())
sa = rts.attrs["soil"]
assert sa["milesight_role"] == "soil" and sa["device"] == "North field" and sa["moisture"] == 34 and sa["ph"] == 5.1
assert sa["status"]["ec"] == "high" and sa["status"]["ph"] == "low" and sa["status"]["phosphorus"] == "high"
assert sa["status"]["nitrogen"] == "low" and sa["status"]["salinity"] == "high" and sa["status"]["moisture"] == "ok"
assert sa["moisture_label"] == "moist" and sa["ph_label"] == "acidic" and sa["severity"] == "warning"
assert rts.values["soil"] == 34
# soil breach flags for alerts: ec high + ph low + salinity high surface; N/P/K are not alerted on
_sbk = {b["key"]: b["kind"] for b in rts.values.get("soil_breaches", [])}
assert _sbk == {"ph": "low", "ec": "high", "salinity": "high"}

# WoMaster WS101LL liquid-level role sensor on a UC100 (mm, % of range; decimals scales the value)
_, rtl = make_with("00000000000e9202", "UC100", {"purpose": "liquid_level", "channel_templates": [
    {"template": "womaster_ws101ll", "first": 1, "last": 4, "slave_id": 1, "keys": ["unit", "decimals", "level", "full"]}]},
    title="Borehole sump", area="Pump house")
assert "liquid_level" in {sp.key for sp in rtl.extra_specs()}
for _k, _v in {1: 11, 2: 0, 3: 1420, 4: 3000}.items():
    rtl.raw[f"modbus_chn_{_k}"] = _v
rtl._publish(time.time())
la = rtl.attrs["liquid_level"]
assert la["milesight_role"] == "liquid_level" and la["level_mm"] == 1420 and la["range_mm"] == 3000 and la["pct"] == 47.3
assert rtl.values["liquid_level"] == 1420
rtl.raw["modbus_chn_2"] = 1; rtl.raw["modbus_chn_3"] = 14200; rtl.raw["modbus_chn_4"] = 30000   # 1 decimal → ÷10
rtl._publish(time.time() + 1)
assert rtl.attrs["liquid_level"]["level_mm"] == 1420 and rtl.attrs["liquid_level"]["range_mm"] == 3000
# a UC100 without the templates has neither sensor
assert "soil" not in rtn.attrs and "liquid_level" not in rtn.attrs

# Two RS485 sensors on one UC502 (a soil probe AND a liquid-level probe): both role sensors must light up from
# one device, their values scaled through the channel map (raw register 1000 → 100 %), even when the applied
# records predate the stored register keys (an older build) – the template's own register order fills them in.
_mt = sys.modules.get("milesight_lorawan.modbus_templates") or load("modbus_templates")
_sr, _ = _mt.plan("cwt_soil_thcph", None, 1)
_wr, _ = _mt.plan("womaster_ws101ll", None, 10)
_cmap = _mt.merge_map(_mt.merge_map("", _sr, _mt.block_title(_mt.TEMPLATES["cwt_soil_thcph"], _sr)),
                      _wr, _mt.block_title(_mt.TEMPLATES["womaster_ws101ll"], _wr))
_raw = {1: 1000, 2: 218, 3: 410, 4: 30, 5: 47, 6: 154, 7: 148, 8: 225, 9: 205,   # soil, raw registers
        10: 11, 11: 0, 12: 147, 13: 3000}                                        # WoMaster, raw registers
_dual_from = len(entries.items)                              # these devices are removed after, so later tests
for _tag, _keys in (("keys", True), ("legacy", False)):      # (irrigation discovery) don't see their soil probes
    _tpls = [{"template": "cwt_soil_thcph", "first": 1, "last": 9, "slave_id": 1},
             {"template": "womaster_ws101ll", "first": 10, "last": 13, "slave_id": 2}]
    if _keys:
        _tpls[0]["keys"] = [r["key"] for r in _sr]
        _tpls[1]["keys"] = [r["key"] for r in _wr]
    _, _rd = make_with("00000000000edu" + _tag[:2], "UC502",
                       {"purpose": "soil", "channel_map": _cmap, "channel_templates": _tpls}, title="UC502 - Soil")
    for _k, _v in _raw.items():
        _rd.raw[f"modbus_chn_{_k}"] = _v
    _rd.meta["last_seen"] = time.time(); _rd._publish(time.time())
    _sa, _la = _rd.attrs["soil"], _rd.attrs["liquid_level"]
    assert _sa["moisture"] == 100 and _sa["ph"] == 3.0 and _sa["ec"] == 410, (_tag, _sa)   # scaled, not raw 1000/30
    assert _sa["status"]["ph"] == "low" and _rd.values["soil"] == 100, (_tag, _sa)
    assert _la["level_mm"] == 147 and _la["range_mm"] == 3000 and _rd.values["liquid_level"] == 147, (_tag, _la)
# one UC502 with both templates installs both the Farm (soil) and Water (liquid-level) dashboards
assert {"irrigation", "tank"} <= models.device_tags("UC502", {"channel_templates": [
    {"template": "cwt_soil_thcph"}, {"template": "womaster_ws101ll"}]})
del entries.items[_dual_from:]                               # keep these test devices out of later global state
print("soil + level ok")

# AM air-quality monitor role sensor (AM307): one metric per property, CO₂ headline, chip status from limits
_air_from = len(entries.items)
_, _am = make_with("00000000000eair07", "AM307", {}, title="Office AM307", area="Office")
assert "air_monitor" in {sp.key for sp in _am.extra_specs()}
for _k, _v in {"co2": 782, "temperature": 23.4, "humidity": 48, "pm2_5": 44, "tvoc_iaq": 1.8, "pressure": 1013}.items():
    _am.raw[_k] = _v
_am.meta["last_seen"] = time.time(); _am._publish(time.time())
_am_a = _am.attrs["air_monitor"]
assert _am_a["milesight_role"] == "air_monitor" and _am_a["device"] == "Office AM307" and _am_a["primary"] == "co2"
_mk = {m["key"]: m for m in _am_a["metrics"]}
assert _mk["co2"]["value"] == 782 and _mk["co2"]["status"] == "ok" and _mk["co2"]["limit_high"] == 1000   # device CO₂ limit
assert _mk["pm2_5"]["status"] == "high" and _mk["pm2_5"]["limit_high"] == 35                               # 44 > 35 → red
assert [m["key"] for m in _am_a["metrics"]][0] == "co2" and _am.values["air_monitor"] == 782
assert "temperature" in _mk and "humidity" in _mk and "pressure" in _mk
# a plain temperature/humidity AM102 is not an air monitor; a non-AM sensor never is
_, _am102 = make_with("00000000000eair02", "AM102", {})
assert "air_monitor" not in {sp.key for sp in _am102.extra_specs()} and _am102._air_monitor({"temperature": 21}) is None
del entries.items[_air_from:]
print("air monitor ok")

# Environment monitor role sensor (EM300-MCS: temperature + humidity + door, status-only binary)
_env_from = len(entries.items)
_, _em = make_with("00000000000eenv01", "EM300-MCS", {}, title="Cold room door", area="Cold room")
assert _em._env_applies() and "env_monitor" in {sp.key for sp in _em.extra_specs()}
_ev = _em._env_monitor({"temperature": 4.6, "humidity": 61, "battery": 88, "door_active": False, "door_since": None})
assert _ev["milesight_role"] == "env_monitor" and _ev["primary"] == "temperature" and _ev["device"] == "Cold room door"
_evm = {m["key"]: m for m in _ev["metrics"]}
assert _evm["temperature"]["value"] == 4.6 and "humidity" in _evm and "battery" not in _evm   # battery is not an env reading
_evs = {s["key"]: s for s in _ev["states"]}
assert _evs["door"]["text"] == "Closed" and _evs["door"]["tone"] == "ok"      # door closed → green, status only
assert _em._env_monitor({"temperature": 4.6, "humidity": 61, "door_active": True, "door_since": 1})["states"][0]["tone"] == "warning"
# EM300-TH (temp+humidity) qualifies; a UC controller, an AM air monitor and a door-only WS301 do not
_, _th = make_with("00000000000eenv02", "EM300-TH", {}); assert _th._env_applies()
_, _uc = make_with("00000000000eenv03", "UC300", {}); assert not _uc._env_applies()
_, _am7 = make_with("00000000000eenv04", "AM307", {}); assert not _am7._env_applies()   # uses the air card instead
_, _ws3 = make_with("00000000000eenv05", "WS301", {}); assert not _ws3._env_applies()   # door only (single property)
# WS202 (PIR + daylight only, no numeric reading) is NOT an environment monitor – its motion / light are binary sensors
_, _w2 = make_with("00000000000eenv06", "WS202", {}); assert not _w2._env_applies()
assert "env_monitor" not in {sp.key for sp in _w2.extra_specs()}
# EM500-CO2: CO₂ and pressure surface as trendable chips on the environment card (not only temp + humidity)
_, _co2 = make_with("00000000000eenv07", "EM500-CO2", {}, title="Toilets", area="Toilets")
send("00000000000eenv07", bytes.fromhex("01756403671901046873057D670406736827")); _co2._tick(None)
_co2m = {m["key"]: m for m in _co2._env_monitor(_co2.values)["metrics"]}
assert _co2m["co2"]["value"] == 1127 and _co2m["co2"]["unit"] == "ppm" and "pressure" in _co2m, _co2m
# EM300-DI: water usage surfaces – a configured meter reading in its unit, else raw pulses
_, _diw = make_with("00000000000eenv08", "EM300-DI",
                    {"meter_type": "water", "meter_unit": "L", "meter_pulses_per_unit": 10}, title="Barn water", area="Barn")
send("00000000000eenv08", bytes.fromhex("01755a03672c0104686405c864000000")); _diw._tick(None)
_diwm = {m["key"]: m for m in _diw._env_monitor(_diw.values)["metrics"]}
assert _diwm["meter_reading"]["label"] == "Water" and _diwm["meter_reading"]["value"] == 10.0 and _diwm["meter_reading"]["unit"] == "L", _diwm
_, _dip = make_with("00000000000eenv09", "EM300-DI", {}, title="Yard pulses")
send("00000000000eenv09", bytes.fromhex("01755a03672c0104686405c80a000000")); _dip._tick(None)
_dipm = {m["key"]: m for m in _dip._env_monitor(_dip.values)["metrics"]}
assert _dipm["pulse_count"]["label"] == "Pulses" and _dipm["pulse_count"]["value"] == 10, _dipm
# Door / leak read the resting state (Closed / Dry) once online, even on a periodic uplink that omits the contact channel
_, _mcs = make_with("00000000000eenv10", "EM300-MCS", {}, title="Store room door", area="Store")
send("00000000000eenv10", bytes.fromhex("0175590367300104685e")); _mcs._tick(None)   # temp + humidity, no magnet byte
_mcss = {s["key"]: s for s in _mcs._env_monitor(_mcs.values)["states"]}
assert _mcss["door"]["text"] == "Closed" and _mcss["door"]["active"] is False, _mcss
# ...but a reported OPEN door must show "Open" on the card, matching the binary sensor. The contact state is
# seeded into the values before the role cards are built, so the env card doesn't read None and fall back to Closed.
send("00000000000eenv10", bytes.fromhex("01755903673001046860060001"))   # magnet open (0x06 0x00 0x01)
assert _mcs.values.get("door_active") is True and _mcs.values.get("door_status", "").startswith("Open")
_mcso = {s["key"]: s for s in _mcs._env_monitor(_mcs.values)["states"]}
assert _mcso["door"]["text"] == "Open" and _mcso["door"]["active"] is True, _mcso
del entries.items[_env_from:]
print("env monitor ok")

# Energy monitor role sensor: CT303 three-phase (phase chips + imbalance) and CT101 single-channel
_en_from = len(entries.items)
_, _ct3 = make_with("00000000000eeng03", "CT303", {"mains_voltage": 230}, title="Main board", area="Plant room")
assert _ct3._energy_applies() and "energy_monitor" in {sp.key for sp in _ct3.extra_specs()}
for _k, _v in {"current_1": 12.4, "current_2": 11.8, "current_3": 14.1}.items():
    _ct3.raw[_k] = _v
_ct3.meta["last_seen"] = time.time(); _ct3._publish(time.time())
_em = _ct3.attrs["energy_monitor"]
assert _em["three_phase"] is True and _em["primary"] == "current_1" and [m["label"] for m in _em["metrics"]] == ["L1", "L2", "L3"]
# power is ESTIMATED from current × voltage × power-factor (default 230 V, 0.85) — not reported by the clamp;
# and computed before the summary is built, so it's never blank (38.3 A × 230 × 0.85 = 7488 W)
assert _em["metrics"][2]["value"] == 14.1 and _em["summary"]["total_current"] == 38.3
assert _em["summary"]["power"] == 7488 and _em["summary"]["volts"] == 230
assert _em["summary"]["imbalance"] == 18.0 and _em["summary"]["imbalance_status"] == "high"   # (14.1-11.8)/12.77*100
assert _ct3.values["energy_monitor"] == 12.4
_, _ct1 = make_with("00000000000eeng01", "CT101", {}, title="Feeder")
for _k, _v in {"current": 9.2, "power": 2040, "energy": 41.6}.items():
    _ct1.raw[_k] = _v
_ct1._publish(time.time())
_em1 = _ct1.attrs["energy_monitor"]
assert _em1["three_phase"] is False and [m["label"] for m in _em1["metrics"]] == ["Current"] and _em1["summary"]["energy"] == 41.6
# CTH01 (12-circuit) and a non-CT device are not energy monitors
_, _cth = make_with("00000000000eeng12", "CTH01", {}); assert not _cth._energy_applies()
_, _th = make_with("00000000000eeng99", "EM300-TH", {}); assert not _th._energy_applies()
del entries.items[_en_from:]
print("energy monitor ok")

# GS / VS / WS roles
_gvw_from = len(entries.items)
# GS601 vape detector → gas_monitor with a vape-detected state
_, _gs = make_with("00000000000egsv01", "GS601", {}, title="Boys bathroom", area="Block C")
assert _gs._gas_applies() and "gas_monitor" in {sp.key for sp in _gs.extra_specs()}
_gm = _gs._gas_monitor({"vaping_index": 78, "pm2_5": 24, "tvoc": 310, "temperature": 24.0, "humidity": 50,
                        "vaping_index_alarm_active": True})
assert _gm["primary"] == "vaping_index" and {m["key"] for m in _gm["metrics"]} >= {"vaping_index", "pm2_5"}
assert any(s["key"] == "vape" and s["tone"] == "critical" for s in _gm["states"])
# WS302 sound → learned/manual baseline, continuous-flow + "left running" alert past the set time
_, _ws = make_with("00000000000ewss02", "WS302", {"sound_baseline": 40, "sound_margin": 8, "sound_minutes": 5},
                   title="Gents WC", area="Block C")
assert "sound_monitor" in {sp.key for sp in _ws.extra_specs()}
_t0 = time.time()
_sa = _ws._sound_assess({"sound_level": 61.0, "sound_level_eq": 60.0, "sound_level_max": 68.0}, _t0)
assert _sa["baseline"] == 40 and _sa["threshold"] == 48 and _sa["flowing"] is True and _sa["alert"] is False
_sa2 = _ws._sound_assess({"sound_level": 61.0, "sound_level_eq": 60.0}, _t0 + 330)   # continuous > 5 min
assert _sa2["alert"] is True and _sa2["flow_s"] >= 300
assert _ws._sound_assess({"sound_level": 41.0, "sound_level_eq": 41.0}, _t0 + 400)["flowing"] is False   # quiet → reset
# VS occupancy → a space (per-device Occupancy card), with occupied / empty time
_now = time.time()
_, _vs = make_with("00000000000evs340", "VS340", {}, title="Desk 4", area="Floor 2")
assert _vs.occupancy is not None and "space" in {sp.key for sp in _vs.extra_specs()}
assert "workplace" not in {sp.key for sp in _vs.extra_specs()}            # a VS340 is not a VS321 room
_sp = _vs._space({"occ_occupied": True, "occ_status": "Occupied since 09:40", "occ_utilisation_today_pct": 61,
                  "occ_occupied_duration_s": 360, "occ_sessions_today": 5}, _now)
assert _sp["occupied"] is True and _sp["utilisation"] == 61 and _sp["occupied_s"] == 360 and _sp["empty_s"] is None
# once empty, empty-for is tracked from the first empty reading
assert _vs._space({"occ_occupied": False, "occ_status": "Empty"}, _now + 10)["empty_s"] == 0
assert _vs._space({"occ_occupied": False, "occ_status": "Empty"}, _now + 70)["empty_s"] == 60
# VS321 room → the AM-style Workplace card (chips + occupancy headline + seats), not a plain Space
_, _wp = make_with("00000000000evs321", "VS321", {}, title="Meeting room A", area="Floor 2")
assert "workplace" in {sp.key for sp in _wp.extra_specs()} and "space" not in {sp.key for sp in _wp.extra_specs()}
_wpr = _wp._workplace({"temperature": 22.4, "humidity": 45, "illuminance": 310, "occ_utilisation_today_pct": 61,
                       "occ_occupied": True, "occ_people_count": 2, "occ_occupied_duration_s": 7200,
                       "region_1": True, "region_2": False, "region_3": True}, _now)
assert _wpr["primary"] == "temperature" and {m["key"] for m in _wpr["metrics"]} >= {"temperature", "humidity", "illuminance", "utilisation"}
assert _wpr["people"] == 2 and _wpr["occupied_s"] == 7200 and _wpr["seats_used"] == 2 and _wpr["seats_total"] == 3
# WS558 → a switch panel with 8 channels
_, _w5 = make_with("00000000000ews558", "WS558", {}, title="Open-plan lighting", area="Floor 2")
assert "switch_panel" in {sp.key for sp in _w5.extra_specs()}
_pan = _w5._switch_panel({f"switch_{n}": (n % 2 == 1) for n in range(1, 9)})
assert _pan["gangs"] == 8 and len(_pan["channels"]) == 8 and _pan["channels"][0]["on"] is True
del entries.items[_gvw_from:]
print("gs/vs/ws roles ok")

# VS people counter + VS373 fall detection
_vs_from = len(entries.items)
_, _pc = make_with("00000000000evs133", "VS133", {"capacity": 50}, title="Main entrance", area="Lobby")
assert _pc._counter_applies() and "people_counter" in {sp.key for sp in _pc.extra_specs()}
assert "space" not in {sp.key for sp in _pc.extra_specs()}            # a pure counter is not also a Space
_pcr = _pc._people_counter({"people_count_all": 24, "people_in_today": 312, "people_out_today": 288})
assert _pcr["inside"] == 24 and _pcr["in_today"] == 312 and _pcr["net"] == 24 and _pcr["capacity"] == 50 and _pcr["over"] is False
assert _pc._people_counter({"people_count_all": 60, "people_in_today": 1, "people_out_today": 0})["over"] is True  # over 50
# VS373 fall → fall_monitor role (critical) and the existing SAFETY fall alert
_, _fd = make_with("00000000000evs373", "VS373", {}, title="Room 12", area="Care wing")
assert "fall_monitor" in {sp.key for sp in _fd.extra_specs()}
_fm = _fd._fall_monitor({"detection_status": "fall", "alarm_fall": True, "dwell_time_max": 120})
assert _fm["state"] == "fall" and _fm["tone"] == "critical" and _fm["alarms"] == ["fall"]
_ok = _fd._fall_monitor({"detection_status": "in_bed", "respiratory_rate": 16.0, "respiratory_status": "normal"})
assert _ok["state"] == "in_bed" and _ok["tone"] == "ok" and _ok["respiration"] == 16.0
del entries.items[_vs_from:]
print("vs counter/fall ok")

# UC I/O controller + valve controllers
_uc_from = len(entries.items)
_, _uc = make_with("00000000000euc300", "UC300", {"uc_labels": {"gpio_output_1": "Irrigation pump", "pt100_1": "Line temp"}},
                   title="Pump house", area="Borehole 2")
assert _uc._controller_applies() and "controller" in {sp.key for sp in _uc.extra_specs()}
_cr = _uc._controller({"gpio_input_1": 1, "gpio_input_2": 0, "gpio_output_1": 1, "gpio_output_2": 0,
                       "pt100_1": 41.2, "adc_1": 14.2, "adv_1": 6.4, "gpio_counter_1": 184230})
assert [i["on"] for i in _cr["inputs"]] == [True, False]
assert _cr["outputs"][0]["label"] == "Irrigation pump" and _cr["outputs"][1]["label"] == "DO2"   # custom + fallback
assert {m["key"] for m in _cr["metrics"]} == {"pt100_1", "adc_1", "adv_1"} and _cr["primary"] == "pt100_1"
assert next(m for m in _cr["metrics"] if m["key"] == "pt100_1")["label"] == "Line temp"            # custom label
assert _cr["counters"][0]["value"] == 184230
# the label-text entities are discovered from the label_* keys emitted during publish
assert models.dynamic_spec("label_gpio_output_1").platform == "text"
# UC511 solenoid valve: open / closed + pressure
_, _v5 = make_with("00000000000euc511", "UC511", {}, title="Field valves", area="Block A")
assert _v5._valve_applies() and "valve_controller" in {sp.key for sp in _v5.extra_specs()}
_vr = _v5._valve_controller({"valve_1": 1, "valve_1_pulse": 4820, "valve_2": 0, "pressure": 210, "battery": 86})
assert _vr["motorised"] is False and _vr["valves"][0]["kind"] == "switch" and _vr["valves"][0]["open"] is True
assert _vr["valves"][0]["pressure"] == 210 and _vr["pressures"][0]["value"] == 210 and _vr["battery"] == 86
# UC521 motorised: % opening
_, _v2 = make_with("00000000000euc521", "UC521", {}, title="Main line", area="Pump house")
_vr2 = _v2._valve_controller({"valve_1_opening": 65, "valve_1_type": "3_way_ball_valve", "valve_1_direction": "right",
                             "pressure_1": 280, "pressure_2": 260})
assert _vr2["motorised"] is True and _vr2["valves"][0]["kind"] == "opening" and _vr2["valves"][0]["opening"] == 65
assert _vr2["valves"][0]["key"] == "valve_1_opening" and len(_vr2["pressures"]) == 2
del entries.items[_uc_from:]
print("uc controller/valve ok")

# EM500 range: adaptive reading card (gauge + level) and the native soil probe
_em_from = len(entries.items)
_, _lg = make_with("00000000000eem5lg", "EM500-LGT", {}, title="Greenhouse light", area="Tunnel 3")
assert _lg._em_reading_applies() and "em_reading" in {sp.key for sp in _lg.extra_specs()}
_lr = _lg._em_reading({"illumination": 18400, "illumination_min_today": 120, "illumination_max_today": 62000, "battery": 91})
assert _lr["kind"] == "gauge" and _lr["unit"] == "lx" and _lr["value"] == 18400 and 20 < _lr["pct"] < 35   # no range → scaled to today's max
_, _pp = make_with("00000000000eem5pp", "EM500-PP", {}, title="Main line", area="Pump house")
_pr = _pp._em_reading({"pressure_kpa": 300, "range_min": 0, "range_max": 600})
assert _pr["kind"] == "gauge" and _pr["unit"] == "kPa" and _pr["gmax"] == 600 and _pr["pct"] == 50.0    # device range drives the gauge
# EM500-UDL: distance to surface → water column from the bottom of the range
_, _ud = make_with("00000000000eem5ud", "EM500-UDL", {}, title="Reservoir", area="Dam")
_ur = _ud._em_reading({"distance": 710, "range_min": 0, "range_max": 2560})
assert _ur["kind"] == "level" and _ur["fill_value"] == 1850 and _ur["headroom"] == 710 and 71 < _ur["pct"] < 73
assert _ud._em_reading({"distance": 710})["pct"] is None                                               # no range → no %
# Growth monitor: an EM500-UDL over a crop canopy. height = mount(3000) − distance; a daily-median height log gives
# the growth rate, with a role entity, a height trend entity and a reset button.
_eg, _rt_g = make_with("00000000000eem5gr", "EM500-UDL",
                       {"purpose": "crop_growth", "install_height_mm": 3000, "growth_target_mm": 1500},
                       title="Pivot 3 canopy", area="Field 7")
_gspecs = {sp.key for sp in _rt_g.extra_specs()}
assert {"growth", "growth_height", "cmd_growth_reset"} <= _gspecs, _gspecs
_gday = _rt_g._growth_day(time.time())
# seed four earlier daily medians (mm) so there is a history to fit a rate to
_rt_g.meta["_growth"] = {"day": _gday, "vals": [], "log": [[_gday - 30, 100.0], [_gday - 20, 300.0],
                                                           [_gday - 10, 560.0], [_gday - 3, 760.0]], "start": _gday - 30}
send("00000000000eem5gr", bytes.fromhex("03827008"))        # distance 0x0870 = 2160 mm → height 840 mm = 84 cm
_g = _rt_g.attrs.get("growth")
assert _g is not None and _g["milesight_role"] == "growth" and _g["kind"] == "crop", _g
assert _g["height_cm"] == 84.0 and _g["mount_mm"] == 3000 and _g["distance_mm"] == 2160, _g
assert _g["total_cm"] == 74.0 and _g["days"] == 30, _g                         # 840−100 mm = 74 cm over 30 days
assert _g["rate_cm_day"] is not None and _g["rate_cm_day_life"] is not None, _g
assert _g["target_cm"] == 150.0 and isinstance(_g["to_target_days"], int), _g
assert _rt_g.values["growth_height"] == 84.0                                   # the trend entity records the height
# the reset button clears the history and restarts day 0 from now
_rt_g.growth_reset()
assert _rt_g.meta.get("_growth", {}).get("log") in (None, []), _rt_g.meta.get("_growth")
# a growth monitor is NOT a tank: no tank config, tracker, tank role or tank/silo entity specs
assert _rt_g.tank_cfg is None and _rt_g.tank is None, _rt_g.tank_cfg
_gspec = {s.key for s in _rt_g.extra_specs()}
assert not ({"tank_fill", "tank_volume", "tank_days_left", "tank_capacity"} & _gspec), _gspec
assert "tank" not in models.device_tags("EM500-UDL", {"purpose": "crop_growth"})     # tags Growth, not Tank
# flock growth also works on an EM310-UDL (same ultrasonic distance → height)
_e310, _rt310 = make_with("00000000000e310g", "EM310-UDL",
                          {"purpose": "flock_growth", "install_height_mm": 2000}, title="Coop roof", area="Chicken coop")
send("00000000000e310g", bytes.fromhex("0382d003"))          # distance 0x03d0 = 976 mm → height 1024 mm = 102.4 cm
_g310 = _rt310.attrs.get("growth")
assert _g310 is not None and _g310["kind"] == "flock" and _g310["height_cm"] == 102.4, _g310
assert _g310["distance_mm"] == 976 and _g310["mount_mm"] == 2000, _g310
assert _rt310.tank_cfg is None
print("growth monitor role ok (incl. EM310-UDL + tank suppression)")

# EM500-SWL: submersible depth is the water column itself
_, _sw = make_with("00000000000eem5sw", "EM500-SWL", {}, title="Borehole", area="Borehole 2")
_sr = _sw._em_reading({"depth": 320, "range_min": 0, "range_max": 780})
assert _sr["fill_value"] == 320 and 40 < _sr["pct"] < 42
# EM500-SMTC native soil → the shared Soil card, only the three readings it measures
_, _sm = make_with("00000000000eem5sm", "EM500-SMTC", {}, title="Field 4 soil", area="North block")
assert "soil" in {sp.key for sp in _sm.extra_specs()} and "em_reading" not in {sp.key for sp in _sm.extra_specs()}
_mr = _sm._em_soil({"moisture": 47, "temperature": 21.4, "electricity": 1420})
assert _mr["milesight_role"] == "soil" and _mr["moisture"] == 47 and _mr["ec"] == 1420 and _mr["ph"] is None
assert _mr["model"] == "EM500-SMTC" and set(_mr["status"]) == {"moisture", "ec"}
del entries.items[_em_from:]
print("em500 reading/soil ok")

# TS temperature probes → the Temperature-probe card (and no longer the Environment card)
_ts_from = len(entries.items)
_, _t1 = make_with("00000000000ets101", "TS101", {}, title="Blast freezer", area="Cold store")
assert _t1._temp_probe_applies() and "temp_probe" in {sp.key for sp in _t1.extra_specs()}
assert "env_monitor" not in {sp.key for sp in _t1.extra_specs()}            # TS excluded from the Environment card
_pr = _t1._temp_probe({"temperature": -22.4, "temperature_min_today": -24.1, "temperature_max_today": -19.8, "battery": 84})
assert len(_pr["probes"]) == 1 and _pr["probes"][0]["value"] == -22.4 and _pr["alarm"] is False
# device-side threshold alarm (no configured limits) → a generic high badge
_, _t3 = make_with("00000000000ets301", "TS301", {}, title="Vaccine fridge", area="Pharmacy")
_p3 = _t3._temp_probe({"temperature": 9.8, "humidity": 52, "door_active": True,
                       "temperature_alarm_active": True, "temperature_alarm_status": "above_threshold_alarm"})
assert _p3["probes"][0]["tone"] == "high" and _p3["probes"][0]["badge"] == "Above threshold"
assert _p3["humidity"] == 52 and _p3["door"] is True and _p3["alarm"] is True
# TS302 dual probe: probe 2 below threshold
_, _t302 = make_with("00000000000ets302", "TS302", {}, title="Reefer", area="Bay 3")
_p302 = _t302._temp_probe({"temperature_1": 2.1, "temperature_2": -0.4,
                           "temperature_2_alarm_active": True, "temperature_2_alarm_status": "below_threshold_alarm"})
assert [p["key"] for p in _p302["probes"]] == ["temperature_1", "temperature_2"]
assert _p302["probes"][1]["tone"] == "low" and _p302["alarm"] is True
# TS601 cold-chain: tilt alarm surfaces as an extra chip
_, _t601 = make_with("00000000000ets601", "TS601", {}, title="Pallet", area="Transit")
_p601 = _t601._temp_probe({"temperature": 4.6, "humidity": 61, "tilt_alarm_active": True, "tilt_alarm_status": "tilt_alarm"})
assert any(e["label"] == "Tilt" and e["active"] for e in _p601["extra"]) and _p601["alarm"] is True
# TS302 door channels: one probe + one door, and a two-door config (no probe)
_p_mix = _t302._temp_probe({"temperature_1": 3.4, "magnet_status_2": 1})
assert [p["key"] for p in _p_mix["probes"]] == ["temperature_1"]
assert [d["key"] for d in _p_mix["doors"]] == ["magnet_status_2"] and _p_mix["doors"][0]["open"] is True
_p_doors = _t302._temp_probe({"magnet_status_1": 0, "magnet_status_2": 1})
assert _p_doors["probes"] == [] and [d["open"] for d in _p_doors["doors"]] == [False, True]  # a 2-door TS302 still gets a card
# TS301 wired as a single contact (no temperature) still produces the card as one door channel
_p_1door = _t3._temp_probe({"magnet_status": 1})
assert _p_1door["probes"] == [] and _p_1door["doors"][0]["key"] == "magnet_status" and _p_1door["doors"][0]["open"] is True
assert _p_1door["door"] is None          # not double-counted as the legacy device-level door
# configured cold-chain limits put the number in the badge
assert runtime.DeviceRuntime._probe_badge(9.8, 2.0, 8.0, None, None) == ("high", "Above 8 °C")
assert runtime.DeviceRuntime._probe_badge(1.0, 2.0, 8.0, None, None) == ("low", "Below 2 °C")
assert runtime.DeviceRuntime._probe_badge(5.0, 2.0, 8.0, None, None) == ("ok", "In range")
del entries.items[_ts_from:]
print("ts temp probe ok")

# WS scene buttons / panels → the Scene card; DS3604 → the Display composer
_wd_from = len(entries.items)
_, _wb = make_with("00000000000ews101", "WS101", {}, title="Desk button", area="Office")
assert _wb._scene_applies() and "scene_panel" in {sp.key for sp in _wb.extra_specs()}
_today = time.strftime("%Y%m%d", time.localtime())
_wb.meta["_btn"] = {"button": {"type": "short_press", "at": time.time() - 60, "count": 3, "day": _today}}
_sc = _wb._scene_panel({"battery": 90})
assert len(_sc["buttons"]) == 1 and _sc["buttons"][0]["last_label"] == "Short press" and _sc["buttons"][0]["count_today"] == 3
assert _sc["summary"] == "Button · Short press" and _sc["events"] == ["Short press", "Double press", "Long press"]
# firing a button records the last press + today's count
_wb._fire_button("button", "double_press")
assert (_wb.meta["_btn"]["button"]["type"], _wb.meta["_btn"]["button"]["count"]) == ("double_press", 4)
# WS156 six-key panel
_, _wp = make_with("00000000000ews156", "WS156", {}, title="Lobby panel", area="Lobby")
assert [b["label"] for b in _wp._scene_panel({})["buttons"]] == [f"Button {n}" for n in range(1, 7)]
# DS3604 e-ink display → the Display composer (and not the Scene card)
_, _ds = make_with("00000000000eds3604", "DS3604", {}, title="Room sign", area="Floor 2")
assert "display" in {sp.key for sp in _ds.extra_specs()} and "scene_panel" not in {sp.key for sp in _ds.extra_specs()}
_ds.display = {"reported": {"1": {"text_1": "Meeting Room A", "text_2": "Booked"}}, "sent": {"2": {"text_1": "Free"}}}
_dp = _ds._display({"current_template_id": 2})
assert _dp["active"] == 2 and _dp["templates"]["1"]["blocks"][0]["text"] == "Meeting Room A"
assert _dp["templates"]["2"]["blocks"][0]["text"] == "Free" and len(_dp["templates"]["1"]["blocks"]) == 10
# guest-call button: a press flags a pending call on the display role; ack clears it
assert _ds._display({})["guest_call_pending"] is False
_ds._fire_button("button", "single_click")
_dp2 = _ds._display({})
assert _dp2["guest_call_pending"] is True and _dp2["guest_call_at"] and _dp2["guest_call_type"] == "single_click"
_ds.ack_guest_call()
assert _ds._display({})["guest_call_pending"] is False
del entries.items[_wd_from:]
print("ws scene / ds3604 display + guest call ok")

# AT101 GNSS / Wi-Fi asset tracker → the Tracker card
_at_from = len(entries.items)
_, _at = make_with("00000000000eat101", "AT101", {}, title="Forklift 3", area="Yard")
assert _at._tracker_applies() and "asset_tracker" in {sp.key for sp in _at.extra_specs()}
_tr = _at._asset_tracker({"latitude": -33.9249, "longitude": 18.4241, "motion_status": "moving",
                          "geofence_status": "inside", "tamper": False, "temperature": 28.5, "distance_today_km": 8.4})
assert _tr["moving"] is True and _tr["motion_label"] == "Moving" and _tr["geofence"] == "inside" and _tr["alarm"] is False
assert _tr["lat"] == -33.9249 and _tr["distance_today"] == 8.4
# left geofence + tamper → the card's alarm highlight
_tr2 = _at._asset_tracker({"motion_status": "stop", "geofence_status": "outside", "tamper": True})
assert _tr2["motion_label"] == "Stopped" and _tr2["geofence"] == "outside" and _tr2["tamper"] is True and _tr2["alarm"] is True
# Wi-Fi positioning (no GNSS fix)
_tr3 = _at._asset_tracker({"motion_status": "stop", "wifi_ap_count": 5})
assert _tr3["wifi_only"] is True and _tr3["lat"] is None
del entries.items[_at_from:]
print("at101 tracker ok")

# WS201 consumables dispenser → the Supplies card (drain rate, days-to-empty, refill detection)
_su_from = len(entries.items)
_, _su = make_with("00000000000ews201", "WS201", {}, title="Office tissue", area="Office")
assert _su._supplies_applies() and "supplies" in {sp.key for sp in _su.extra_specs()}
_t0 = time.time()
assert _su._supplies({"remaining": 80, "battery": 88}, _t0)["days_left"] is None      # first reading, no rate yet
_s1 = _su._supplies({"remaining": 60}, _t0 + 2 * 86400)                                # −20 % over 2 days = 10 %/day
assert _s1["rate"] == 10.0 and _s1["days_left"] == 6 and _s1["status"] == "ok"
assert _su._supplies({"remaining": 18}, _t0 + 3 * 86400)["status"] == "low"            # ≤20 %
assert _su._supplies({"remaining": 4}, _t0 + 4 * 86400)["status"] == "out"             # ≤5 %
_s2 = _su._supplies({"remaining": 96}, _t0 + 5 * 86400)                                # jump up = refill
assert _s2["refilled_at"] is not None and _s2["status"] == "ok"
del entries.items[_su_from:]
print("ws201 supplies ok")

# WS202 PIR + light sensor → the Presence card (motion active/clear, bright/dim, battery)
_pr_from = len(entries.items)
_, _pr = make_with("00000000000ews202", "WS202", {}, title="Warehouse aisle", area="Warehouse")
assert _pr._presence_applies() and "presence" in {sp.key for sp in _pr.extra_specs()}
_p_on = _pr._presence({"motion_active": True, "motion_since": 111, "motion_count_today": 37,
                       "motion_today_s": 2460, "daylight": "bright", "battery": 82}, time.time())
assert _p_on["milesight_role"] == "presence" and _p_on["active"] is True and _p_on["since"] == 111
assert _p_on["light"] == "bright" and _p_on["count_today"] == 37 and _p_on["battery"] == 82
_p_off = _pr._presence({"motion_active": False, "motion_since": 999, "motion_last_on_at": 500,
                        "daylight": "unknown", "battery": 64}, time.time())
assert _p_off["active"] is False and _p_off["since"] is None          # 'since' only while active
assert _p_off["last_motion"] == 500 and _p_off["light"] is None       # 'unknown' daylight → no badge
# a non-WS202 device never grows the role
assert _su._presence({"motion_active": True}, time.time()) is None
del entries.items[_pr_from:]
print("ws202 presence ok")

# model mismatch: an EM300-DI payload (temp + humidity + pulse/water counter) on a device set to EM300-ZLD
_mm_from = len(entries.items)
_raw_di = bytes.fromhex("0175380367fc0004685805e164000a0000086846")
_, _zld = make_with("00000000000ezld1", "EM300-ZLD", {}, title="Leak sensor 4")
_zld._check_model(_raw_di)
assert _zld.meta["model_mismatch"]["suggested"] == "EM300-DI", _zld.meta.get("model_mismatch")
_zld._check_model(_raw_di)                 # same shape → cached, still flagged
assert _zld.meta.get("model_mismatch")
from milesight_lorawan.alerts import device_alerts as _dal
_al = _dal("Leak sensor 4", "00000000000ezld1", {"model_mismatch": _zld.meta["model_mismatch"]["suggested"]})
assert any(a["category"] == "devices" and "EM300-DI" in a["message"] for a in _al.values()), _al
# a correctly-configured EM300-DI sees no mismatch for the same payload
_, _di = make_with("00000000000edi01", "EM300-DI", {}, title="Water meter 1")
_di._check_model(_raw_di)
assert "model_mismatch" not in _di.meta
del entries.items[_mm_from:]
print("model mismatch ok")

def em400(distance_mm):
    return bytes.fromhex("0482") + distance_mm.to_bytes(2, "little")
e_tank, rt = make_with("0000000000400001", "EM400-UDL",
                       {"tank_shape": "vertical_cylinder", "tank_diameter_mm": 1000, "install_height_mm": 2100,
                        "tank_height_mm": 2000, "tank_drop_pct": 10, "tank_low_pct": 20, "tank_density": 840},
                       title="Diesel tank", area="Yard")
keys = {s.key for s in rt.extra_specs()}
assert {"tank_volume", "tank_days_left", "tank_sudden_drop", "tank_mass", "cmd_tank_refilled",
        "cmd_tank_clear_alarm"} <= keys
send("0000000000400001", em400(1100))                 # level 1000 mm = half
v = rt.values
assert v["tank_level"] == 1000 and abs(v["tank_volume"] - 785.4) < 0.1 and v["tank_fill"] == 50.0
assert abs(v["tank_capacity"] - 1570.8) < 0.1 and v["tank_low"] is False and v["tank_sudden_drop"] is False
n = len(fired)
rt.tank.s["samples"][-1][0] -= 600                    # previous reading 10 minutes ago
send("0000000000400001", em400(1500))                 # level 600: −314 L (20 %) quickly
assert rt.values["tank_sudden_drop"] is False         # one reading could be a glitch …
send("0000000000400001", em400(1502))
assert rt.values["tank_sudden_drop"] is True          # … the next one confirms it
ev = [d for e, d in fired[n:] if e == "milesight_lorawan_tank"]
assert ev and ev[0]["type"] == "sudden_drop" and ev[0]["device"] == "Diesel tank" and ev[0]["area"] == "Yard"
b = button.MilesightCommandButton(rt, next(s for s in rt.extra_specs() if s.key == "cmd_tank_clear_alarm"))
asyncio.run(b.async_press())
assert rt.values["tank_sudden_drop"] is False
send("0000000000400001", em400(1950))                 # level 150 mm < 20 %
send("0000000000400001", em400(1951))
assert rt.values["tank_low"] is True and rt.values["tank_sudden_drop"] is True    # fell fast again
asyncio.run(b.async_press())
send("0000000000400001", em400(1952))
assert rt.values["tank_sudden_drop"] is False         # cleared stays cleared
assert rt._data_to_save()["trackers"]["tank"]["samples"]
print("tank ok")

# alert escalation through the hub
CALLS = []
class _Services:
    async def async_call(self, domain, service, data, blocking=False): CALLS.append((domain, service, data))
    def async_services(self): return {"notify": {"mobile_app_juan": None, "mobile_app_sam": None}}
esc = sys.modules.get("milesight_lorawan.escalation") or load("escalation")
alert_entry = types.SimpleNamespace(data={"entry_type": "hub"}, entry_id="h", title="Site gateway",
                                    options={"alert_primary": ["notify.mobile_app_juan"],
                                             "alert_backup": ["notify.mobile_app_sam"], "alert_escalate_min": 15,
                                             "alert_categories": ["safety", "tank", "gateways"],
                                             "alert_action_entity": "switch.transfer_pump"})
hass3 = types.SimpleNamespace(config=hass.config, data=hass.data, bus=hass.bus, services=_Services(),
                              config_entries=types.SimpleNamespace(async_entries=lambda d: [e_tank, e_uc]),
                              auth=types.SimpleNamespace(async_get_user=None), async_create_task=hass.async_create_task)
mgr = esc.AlertManager(hass3, alert_entry, hb)
assert mgr.cfg.action_title == "Start pump"
for gid in hb.stats.gateways:                         # keep the gateways out of this test
    hb.stats.gateways[gid]["last_heard"] = time.time()
asyncio.run(mgr._run())
sent = [c for c in CALLS if c[1] == "mobile_app_juan"
        and not c[2].get("title", "").startswith("Weekly alert summary")]   # the weekly summary is tested below
assert len(sent) == 1 and sent[0][2]["title"] == "Tank low – Diesel tank", CALLS
acts = sent[0][2]["data"]["actions"]
assert acts[2]["title"] == "Start pump" and acts[0]["action"].startswith("MSL_ACK_")
assert acts[1]["title"] == "Snooze 1 h" and acts[1]["action"].startswith("MSL_SNZ_")
aid = acts[0]["action"].removeprefix("MSL_ACK_")
key = next(k for k in mgr.engine.alerts)
mgr.engine.alerts[key]["level_at"] -= 16 * 60         # nobody answered for 16 minutes
CALLS.clear(); asyncio.run(mgr._run())
assert {c[1] for c in CALLS} == {"mobile_app_juan", "mobile_app_sam"} and "Not acknowledged" in CALLS[0][2]["title"]
CALLS.clear()
asyncio.run(mgr._on_action(types.SimpleNamespace(data={"action": f"MSL_RUN_{aid}"}, context=None)))
assert ("switch", "turn_on", {"entity_id": "switch.transfer_pump"}) in CALLS
assert any(c[2].get("title", "").startswith("✔") for c in CALLS) and not mgr.engine.unacknowledged()
asyncio.run(mgr._on_action(types.SimpleNamespace(data={"action": "MSL_ACK_unknown"}, context=None)))   # ignored
alerts_sensor = gateway.OpenAlertsSensor(hass3, types.SimpleNamespace(**{**vars(alert_entry), "runtime_data": hb}))
hb.alerts = mgr
assert alerts_sensor.native_value == 0 and alerts_sensor.extra_state_attributes["alerts"][0]["status"] == "acknowledged"
# snooze from the phone, weekly summary on its day and hour (once), summary sensor
mgr.engine.alerts.clear()
CALLS.clear(); asyncio.run(mgr._run())
aid2 = next(iter(mgr.engine.alerts.values()))["id"]
CALLS.clear()
asyncio.run(mgr._on_action(types.SimpleNamespace(data={"action": f"MSL_SNZ_{aid2}"}, context=None)))
assert any(c[2]["title"].startswith("⏸") for c in CALLS) and next(iter(mgr.engine.alerts.values()))["snoozed_until"]
from datetime import datetime as _dt
mon8 = _dt(2026, 10, 19, 8, 3, tzinfo=ZoneInfo("Africa/Johannesburg"))
CALLS.clear(); asyncio.run(mgr._weekly(time.time(), mon8)); asyncio.run(mgr._weekly(time.time(), mon8))
summ = [c for c in CALLS if c[2].get("title", "").startswith("Weekly alert summary")]
assert len(summ) == 1 and "alerts" in summ[0][2]["message"] and "actions" not in summ[0][2]["data"]
week_sensor = gateway.AlertSummarySensor(hass3, types.SimpleNamespace(**{**vars(alert_entry), "runtime_data": hb}))
assert week_sensor.native_value >= 1 and "summary" in week_sensor.extra_state_attributes
assert week_sensor.extra_state_attributes["on_call_now"] == ["notify.mobile_app_juan"]
print("alerts ok")

# gateway provisioning over ns-api
prov = load("provisioning")
SUBS = {}
async def _subscribe(hass_, topic, cb, qos=0):
    SUBS[topic] = cb; return lambda: SUBS.pop(topic, None)
GW_DEVICES = {"24e124136d000001": "EM300-TH Office"}
async def _publish_ns(hass_, topic, payload, qos=0, retain=False):
    req = json.loads(payload)
    if req.get("type") != "ns-api":
        return
    body = {"code": 200, "error": ""}
    if req["method"] == "GET" and req["url"].startswith("/api/urdevices"):
        body.update(deviceResult=[{"devEUI": k.upper(), "name": n, "applicationID": "1"} for k, n in GW_DEVICES.items()],
                    appResult=[{"appName": "farm", "applicationID": "1"}],
                    profileResult=[{"profileID": "p-a", "profileName": "ClassA-OTAA"}])
    elif req["method"] == "POST":
        eui = req["body"]["devEUI"]
        if eui in GW_DEVICES:
            body = {"code": 6, "error": "device already exist"}
        else:
            GW_DEVICES[eui] = req["body"]["name"]
            assert req["body"]["appKey"] == "5572404c696e6b4c6f52613230313823" and req["body"]["profileID"] == "p-a"
    asyncio.get_running_loop().call_soon(SUBS["ms/resp"], types.SimpleNamespace(
        payload=json.dumps({"type": "ns-api", "id": req["id"], "method": req["method"], "url": req["url"], "body": body})))
sys.modules["homeassistant.components.mqtt"].async_subscribe = _subscribe
sys.modules["homeassistant.components.mqtt"].async_publish = _publish_ns
async def _prov():
    loop = asyncio.get_running_loop()
    h = types.SimpleNamespace(loop=loop)
    c = prov.NsApiClient(h, "ms/req", "ms/resp")
    ov = await c.async_overview()
    assert ov["applications"] == {"1": "farm"} and ov["profiles"] == {"p-a": "ClassA-OTAA"} and len(ov["devices"]) == 1
    assert await c.async_add_device("24e124136d000002", "Pump", "1", "p-a") == "added"
    assert await c.async_add_device("24e124136d000001", "Office", "1", "p-a") == "exists"
    hb.ns, hb.ns_application, hb.ns_profile = c, "1", "p-a"
    assert hb.can_provision and await hb.async_provision("24e124136d000003", "Tank 3") == "added"
    flows = len(entries.flows)
    entries.async_entry_for_domain_unique_id = lambda d, u: u == "24e124136d000003"
    data = await hb.async_sync_devices()
    assert len(data["devices"]) == 3 and len(entries.flows) == flows + 2      # 0001 and 0002 offered, 0003 known
    assert {f["device_name"] for f in entries.flows[-2:]} == {"EM300-TH Office", "Pump"}
    assert entries.flows[-2]["guess"] == "EM300-TH"
    # a device already on the gateway is reported as 'exists' from the device list even when the firmware would
    # reject a duplicate POST with a generic parameter error (code 3) rather than 'already exists' (code 6)
    GW_DEVICES["24e124136d0000ff"] = "Already there"
    assert await c.async_add_device("24e124136d0000ff", "Dupe", "1", "p-a") == "exists"   # pre-check, no POST
    # a missing gateway application / profile is a clear, actionable error, not the raw 'required fields' message
    try:
        await c.async_add_device("24e124136d0000ab", "No app", "", "")
    except prov.NsApiError as err:
        assert err.code == 3 and "application or device profile" in str(err), err
    else:
        raise AssertionError("expected a parameter error for the empty application / profile")
    c2 = prov.NsApiClient(h, "ms/req", "ms/nobody")
    try:
        await c2.async_request("GET", "/api/urdevices", timeout=0.2)
    except prov.NsApiError as err:
        assert "no answer" in str(err)
    else:
        raise AssertionError("expected a timeout")
    # async_provision_on a gateway with no management channel of its own falls back to the hub-wide server
    assert await hb.async_provision_on("24e124fffef00000", "24e124136d000009", "Tank 9") == "added"
    await c.async_stop()
asyncio.run(_prov())
print("provisioning ok")


# ---------------- blueprints and dashboards shipped inside the integration ----------------
import tempfile
res = load("resources")
STORES = {}
class _MemStore(Store):
    async def async_load(self): return STORES.get(self.key)
    async def async_save(self, d): STORES[self.key] = json.loads(json.dumps(d))
res.Store = _MemStore
cfgdir = pathlib.Path(tempfile.mkdtemp())
async def _executor(fn, *a): return fn(*a)
SITE = [types.SimpleNamespace(data={"entry_type": "device", "deveui": "a1", "model": "AM307"}, options={})]
hass4 = types.SimpleNamespace(config=types.SimpleNamespace(path=lambda *p: str(cfgdir.joinpath(*p))),
                              data={"lovelace": types.SimpleNamespace(dashboards={})}, async_add_executor_job=_executor,
                              config_entries=types.SimpleNamespace(async_entries=lambda d: SITE))
out0 = asyncio.run(res.async_install(hass4, "0.21.0"))
assert "milesight-water" not in hass4.data["lovelace"].dashboards          # no tank sensor yet
assert asyncio.run(res.async_sync(hass4)) == {}                            # nothing changed
SITE.append(types.SimpleNamespace(data={"entry_type": "device", "deveui": "a2", "model": "EM410-RDL"}, options={}))
out = asyncio.run(res.async_sync(hass4))                                   # a radar level sensor arrives
assert out["dashboards"]["written"] == ["Water"] and "Water" in res.summary(out)
assert models.device_tags("EM410-RDL") == {"tank"} and models.device_tags("VS121") >= {"people"}
assert "comfort" in models.device_tags("AM307") and models.device_tags("WS101") == frozenset()
assert "rental" in models.device_tags("GS101", {"purpose": "rental_safety"})
assert res.wanted_dashboards({"rental"})["milesight-rental"] and not res.wanted_dashboards({"comfort"})["milesight-rental"]
bp = cfgdir / "blueprints" / "automation" / "milesight_lorawan"
assert len(out0["blueprints"]["written"]) == 15 and (bp / "leak.yaml").exists()
assert (bp / "limit_action.yaml").exists()
assert (bp / "coop_lights.yaml").exists() and (bp / "coop_heater.yaml").exists()
assert (bp / "rental_auto_eco.yaml").exists()
dashes = hass4.data["lovelace"].dashboards
assert set(dashes) == {"milesight-alerts", "milesight-recipes", "milesight-jobs", "milesight-team", "milesight-devices", "milesight-maintenance", "milesight-reports", "milesight-ops", "milesight-water", "milesight-analytics"}
assert dashes["milesight-water"].saved["title"] == "Water" and "milesight-water" in PANELS
assert asyncio.run(res.async_install(hass4, "0.21.0")) == {}                 # same version: nothing to do
SITE.pop()                                                                   # the tank sensor is removed …
out = asyncio.run(res.async_sync(hass4))
assert out["dashboards"]["removed"] == ["Water"] and "milesight-water" not in dashes
SITE.append(types.SimpleNamespace(data={"entry_type": "device", "deveui": "a2", "model": "EM410-RDL"}, options={}))
assert asyncio.run(res.async_sync(hass4))["dashboards"]["written"] == ["Water"] and "milesight-water" in dashes
# rename cleanup: a leftover pre-0.76 "milesight-tanks" dashboard is removed and reported as renamed
dmod._register(hass4, "milesight-tanks", "Tanks & alerts", "milesight_milesight_tanks")
_rstate = STORES["milesight_lorawan.resources"]
_rstate.setdefault("dashboards", {})["milesight-tanks"] = {"title": "Tanks & alerts", "icon": "mdi:water-percent",
                                                           "hash": "stale", "hidden": False}
_rout = asyncio.run(res.async_install_dashboards(hass4, _rstate, {"tank"}))
assert ("milesight-tanks", "milesight-water") in _rout.get("renamed", [])
assert "milesight-tanks" not in dashes and "milesight-tanks" not in _rstate["dashboards"]
print("rename cleanup ok")
(bp / "leak.yaml").write_text("# my own version\n")                         # user edits a blueprint …
dashes["milesight-maintenance"].saved = {"title": "Mine", "views": []}       # … and a dashboard
(bp / "alarm.yaml").unlink()
out = asyncio.run(res.async_install(hass4, "0.22.0"))
assert out["blueprints"]["written"] == ["alarm.yaml"] and out["blueprints"]["kept"] == ["leak.yaml"]
assert out["dashboards"]["kept"] == ["Maintenance"] and dashes["milesight-maintenance"].saved["title"] == "Mine"
assert "kept" in res.summary(out)
# the old Fleet / Signal dashboards (before 0.34) are taken out of the sidebar: they are Maintenance tabs now
st_r = {"dashboards": {"milesight-fleet": {"title": "LoRaWAN fleet", "hash": "x"},
                       "milesight-signal": {"title": "LoRaWAN signal", "hash": "y"}}}
dashes["milesight-fleet"] = object()
out_r = asyncio.run(res.async_install_dashboards(hass4, st_r))
assert out_r["merged"] == ["LoRaWAN fleet", "LoRaWAN signal"] and "milesight-fleet" not in dashes
assert "milesight-fleet" not in st_r["dashboards"] and "tabs of the Maintenance dashboard" in res.summary({"dashboards": out_r})
print("resources ok")


# area occupancy history survives a restart
from datetime import date as _date
fl = sys.modules["milesight_lorawan.fleet"]
today = datetime.now(ZoneInfo("Africa/Johannesburg")).date().isoformat()
SAVED = {"Reception": {"day": today, "occ": [0] * 24, "n": [0] * 24, "prev": [5] * 24, "occ_pct": [None] * 9 + [80] + [None] * 14}}
class _AreaStore(Store):
    async def async_load(self): return SAVED
sys.modules["homeassistant.helpers.storage"].Store = _AreaStore
unloads = []
ae = types.SimpleNamespace(entry_id="h", title="Site gateway", data={"entry_type": "hub"}, async_on_unload=unloads.append)
hass5 = types.SimpleNamespace(config_entries=types.SimpleNamespace(async_entries=lambda d: []), async_create_task=lambda c: c.close())
fl.async_track_time_interval = lambda h, f, i: (lambda: None)
fl.dt_util = types.SimpleNamespace(now=lambda: datetime.now(ZoneInfo("Africa/Johannesburg")))
tr = asyncio.run(fl.async_setup_areas(hass5, ae, lambda ents: None))
assert tr.hourly("Reception")[9] == 80 and tr.hourly("Reception", yesterday=True)[0] == 5
sys.modules["homeassistant.helpers.storage"].Store = Store
print("areas ok")

# commissioning: fast reporting for a walk test, then the old interval comes back
sys.modules["homeassistant.components.mqtt"].async_publish = _publish
PUBLISHED.clear()
e_wt, rt = make_with("0000000000ee0001", "EM300-TH", {})
rt.meta.setdefault("config", {})["report_interval"] = 1200
info = asyncio.run(rt.async_walk_test(30))
assert info["fast"] == 60 and info["restore"] == 1200 and rt.meta["config"]["report_interval"] == 60
assert bytes.fromhex("ff033c00") == base64.b64decode(PUBLISHED[-1][1]["data"])
assert rt.attrs["signal_quality"]["walk_test_until"] is not None and "walk_test" not in rt.values
info2 = asyncio.run(rt.async_walk_test(30))                      # pressed twice: still restores the original
assert info2["restore"] == 1200
assert asyncio.run(rt.async_end_walk_test()) == 1200 and rt.meta["config"]["report_interval"] == 1200
assert bytes.fromhex("ffb004") != base64.b64decode(PUBLISHED[-1][1]["data"])
assert base64.b64decode(PUBLISHED[-1][1]["data"]) == bytes.fromhex("ff03b004")
rt.save_commissioning({"spot": "Cold room door", "verdict": "good", "count": 3})
assert rt.attrs["signal_quality"]["commissioning"]["spot"] == "Cold room door"
e_vs, rt2 = make_with("0000000000ee0002", "VS340", {})
try:
    asyncio.run(rt2.async_walk_test(30)) if "report_interval" not in models.downlinks("VS340") else None
except ValueError as err:
    assert "button" in str(err)
print("walk test ok")


# ---------------- 0.24: pumps, pivots, forecast-aware irrigation ----------------
import math, struct
entries.async_entry_for_domain_unique_id = lambda d, u: u in entries.known      # undo the provisioning test's patch
WATER = {"state": "10.0"}
hass.states = types.SimpleNamespace(get=lambda eid: types.SimpleNamespace(
    state=WATER["state"], attributes={"unit_of_measurement": "m³"}) if eid == "sensor.borehole_water" else None)
def ct101(amps):
    return bytes([0x04, 0x98]) + int(amps * 100).to_bytes(2, "little")
e_p, rt = make_with("0000000000c70101", "CT101", {"pump_enabled": True, "pump_normal_a": 10, "pump_max_starts": 2,
                                                   "pump_water_entity": "sensor.borehole_water", "mains_voltage": 230},
                    title="Borehole pump", area="Field 3")
keys = {s.key for s in rt.extra_specs()}
assert {"pump_run_hours", "pump_dry_run", "pump_m3_per_kwh", "pump_water_today"} <= keys
n = len(fired)
send("0000000000c70101", ct101(0))
send("0000000000c70101", ct101(10))
assert rt.values["pump_running"] is True and rt.values["pump_starts_last_hour"] == 1
assert [d["type"] for e, d in fired[n:] if e == "milesight_lorawan_pump"] == ["start"]
send("0000000000c70101", ct101(3)); send("0000000000c70101", ct101(3))       # 30 % of normal, twice
assert rt.values["pump_dry_run"] is True and rt.attrs["pump_dry_run"]["below_a"] == 6.0
assert any(d["type"] == "dry_run" and d["device"] == "Borehole pump" and d["area"] == "Field 3"
           for e, d in fired[n:] if e == "milesight_lorawan_pump")
al = alr_mod = sys.modules["milesight_lorawan.alerts"].device_alerts(e_p.title, rt.deveui, rt.values)
assert "0000000000c70101:pump_dry" in al
assert rt.attrs["pump_run_hours"]["milesight_role"] == "pump" and rt.attrs["pump_run_hours"]["current"] == 3.0
rt.pump.s["last_ts"] -= 3600                                                   # an hour of running at 3 A …
WATER["state"] = "16.0"
send("0000000000c70101", ct101(10))
v = rt.values
assert v["pump_water_today"] == 6.0 and v["pump_energy_today"] and v["pump_m3_per_kwh"] == round(6.0 / v["pump_energy_today"], 2)
assert rt._data_to_save()["trackers"]["pump"]["run_s"] > 3600

def at101(lat, lon):
    return bytes([0x04, 0x88]) + struct.pack("<ii", round(lat * 1e6), round(lon * 1e6)) + bytes([0x01])
def pt(b, r=400.0, lat0=-26.0, lon0=28.0):
    return (lat0 + r * math.cos(math.radians(b)) / 111195,
            lon0 + r * math.sin(math.radians(b)) / (111195 * math.cos(math.radians(lat0))))
e_v, rt = make_with("0000000000a70101", "AT101", {"pivot_centre": {"latitude": -26.0, "longitude": 28.0},
                                                   "pivot_stall_min": 30}, title="Pivot 1")
assert "cmd_pivot_stop" in {s.key for s in rt.extra_specs()}
send("0000000000a70101", at101(*pt(100)))
rt.pivot.s["moved_ts"] -= 3600; rt.pivot.s["ts"] -= 3600
n = len(fired)
send("0000000000a70101", at101(*pt(112)))
v = rt.values
assert v["pivot_status"] == "running" and abs(v["pivot_angle"] - 112) < 0.5 and abs(v["pivot_speed"] - 12) < 0.5
assert [d["type"] for e, d in fired[n:] if e == "milesight_lorawan_pivot"] == ["started"]
rt.pivot.s["moved_ts"] -= 1900
rt._tick(None)                                                                  # no fixes: the minute tick spots it
assert rt.values["pivot_stalled"] is True and rt.attrs["pivot_progress"]["status"] == "stalled"
assert any(d["type"] == "stalled" for e, d in fired[n:] if e == "milesight_lorawan_pivot")
assert "0000000000a70101:pivot_stalled" in sys.modules["milesight_lorawan.alerts"].device_alerts("P", rt.deveui, rt.values)
b = button.MilesightCommandButton(rt, next(s for s in rt.extra_specs() if s.key == "cmd_pivot_stop"))
asyncio.run(b.async_press())
assert rt.values["pivot_stalled"] is False and rt.values["pivot_status"] == "stopped"
saved = rt._data_to_save()["trackers"]["pivot"]
assert saved["centre"] == [-26.0, 28.0]
e_v.options = {**e_v.options, "pivot_centre": {"latitude": -26.1, "longitude": 28.0}}   # centre moved
rt2 = runtime.DeviceRuntime(hass, e_v); rt2.store.async_load = lambda: asyncio.sleep(0, {"trackers": {"pivot": saved}})
asyncio.run(rt2.async_load())
assert rt2.pivot.s["angle"] is None
print("pump and pivot ok")

irr_ha = load("irrigation_ha")
now_local = datetime(2026, 10, 14, 18, 0, tzinfo=ZoneInfo("Africa/Johannesburg"))
dt_mod.now = lambda: now_local
dt_mod.utcnow = lambda: now_local.astimezone(timezone.utc)
dt_mod.parse_datetime = lambda s: datetime.fromisoformat(s)
dt_mod.as_local = lambda d: d.astimezone(ZoneInfo("Africa/Johannesburg"))
from datetime import timedelta as _td
FORECAST = [{"datetime": (now_local + _td(hours=h)).isoformat(), "temperature": 9 - h * 0.6,
             "precipitation": 0.0, "precipitation_probability": 5} for h in range(36)]
CALLS = []
async def _svc(domain, service, data, blocking=False, return_response=False):
    CALLS.append((domain, service, data["type"]))
    if data["type"] == "hourly":
        raise RuntimeError("hourly forecast not supported")
    return {data["entity_id"]: {"forecast": FORECAST}}
hass.services = types.SimpleNamespace(async_call=_svc)
SOIL = {"sensor.soil_1": "12", "sensor.soil_2": "unavailable"}
_old_get = hass.states.get
hass.states = types.SimpleNamespace(get=lambda eid: types.SimpleNamespace(state=SOIL[eid], attributes={}) if eid in SOIL else _old_get(eid))
irr_entry = types.SimpleNamespace(entry_id="h", title="Farm gateway", options={
    "irr_weather": "weather.farm", "irr_soil": ["sensor.soil_1", "sensor.soil_2"], "irr_target": 30,
    "irr_base_minutes": 60, "irr_frost_c": 2})
mgr = irr_ha.IrrigationManager(hass, irr_entry)
assert mgr.enabled
n = len(fired)
asyncio.run(mgr._refresh())
assert CALLS == [("weather", "get_forecasts", "hourly"), ("weather", "get_forecasts", "daily")] and mgr.daily
# daily fallback with hourly-looking data still gives an answer; use hourly directly for the checks below
mgr.daily = False; mgr._evaluate()
a = mgr.data["advice"]
assert a["advice"] == "irrigate" and a["minutes"] == 36 and a["soil_moisture"] == 12.0
assert mgr.data["frost"]["active"] is True
frost_ev = [d for e, d in fired[n:] if e == "milesight_lorawan_frost"]
assert len(frost_ev) == 1 and frost_ev[0]["site"] == "Farm gateway"
mgr._evaluate()
assert len([1 for e, d in fired[n:] if e == "milesight_lorawan_frost"]) == 1          # once per night
al = mgr.alerts()
assert al["frost:h"]["category"] == "irrigation" and "around" in al["frost:h"]["message"]
hub_entry.runtime_data = types.SimpleNamespace(irrigation=mgr)
ents = irr_ha.irrigation_entities(hass, hub_entry, "sensor") + irr_ha.irrigation_entities(hass, hub_entry, "binary_sensor")
by = {x._attr_name: x for x in ents}
assert by["Irrigation advice"].native_value == "irrigate" and by["Irrigation advice"].extra_state_attributes["minutes"] == 36
assert by["Frost tonight"].is_on is True and by["Rain expected"].is_on is False
FORECAST[:] = [dict(f, precipitation=2.0, precipitation_probability=90) for f in FORECAST]
mgr._evaluate()
assert by["Irrigation advice"].native_value == "skip" and by["Rain expected"].is_on is True
assert "rain" in by["Irrigation advice"].extra_state_attributes["reason"]
assert irr_ha.irrigation_entities(hass, types.SimpleNamespace(runtime_data=types.SimpleNamespace(
    irrigation=irr_ha.IrrigationManager(hass, types.SimpleNamespace(entry_id="x", title="x", options={})))), "sensor") == []
res2 = load("resources")
assert res2.wanted_dashboards({"pump"})["milesight-farm"] and not res2.wanted_dashboards({"tank"})["milesight-farm"]
# the coop page installs only when a device is in a coop area (the "coop" tag)
assert res2.wanted_dashboards({"coop"})["milesight-coop"] and not res2.wanted_dashboards({"tank"})["milesight-coop"]
print("irrigation ok")


# ---------------- 0.25: purposes ----------------
import dataclasses
def th(t):
    return bytes([0x03, 0x67]) + int(round(t * 10)).to_bytes(2, "little", signed=True) + bytes([0x04, 0x68, 0x60])
e_f, rt = make_with("0000000000f00001", "EM300-TH", {"purpose": "fridge"}, title="Fridge 3", area="Kitchen")
keys = {s.key for s in rt.extra_specs()}
assert {"temp_alarm", "temp_out_today", "temp_excursions_today"} <= keys
send("0000000000f00001", th(3.0))
assert rt.values["temp_alarm"] is False and rt.values["purpose"] == "Fridge / cold room"
n = len(fired)
send("0000000000f00001", th(8.0))
assert rt.values["temp_alarm"] is False                        # within the 15-minute delay
rt.tempw.s["out_since"] -= 1200
send("0000000000f00001", th(8.4))
assert rt.values["temp_alarm"] is True
assert any(e == "milesight_lorawan_temperature" and d["type"] == "out_of_range" for e, d in fired[n:])
al = sys.modules["milesight_lorawan.alerts"].device_alerts(e_f.title, rt.deveui, rt.values, "Kitchen")
assert al["0000000000f00001:temp_range"]["category"] == "cold_chain" and al["0000000000f00001:temp_range"]["severity"] == "critical"
assert rt.attrs["temp_out_today"]["milesight_role"] == "cold_chain" and rt.attrs["temp_out_today"]["high"] == 5
spec = next(s for s in models.entity_specs("EM300-TH") if s.key == "temperature")
assert rt.adjust_spec(spec).icon == "mdi:fridge-outline"
assert models.device_tags("EM300-TH", {**e_f.data, **e_f.options}) >= {"cold_chain"}

e_g, rt = make_with("0000000000a30101", "WS301", {"purpose": "gate", "open_hour": 0, "close_hour": 24,
                                                   "open_days": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]},
                    title="Yard gate")
assert rt.binary["door"].left_open_s == 30 * 60
specs = {s.key: rt.adjust_spec(s) for s in models.entity_specs("WS301")}
assert specs["door_active"].name == "Gate" and specs["door_active"].device_class == "opening"
assert specs["door_left_open"].name == "Gate left open"
send("0000000000a30101", bytes.fromhex("030001"))
assert rt.values["door_active"] is True and rt.values["after_hours_activity"] is False   # inside working hours
e_g2, rt = make_with("0000000000a30102", "WS301", {"purpose": "garage"}, title="Roller door")
rt._work_hours = lambda ts: False                                                       # night
send("0000000000a30102", bytes.fromhex("030001"))
assert rt.values["after_hours_activity"] is True                                        # never working hours
assert "0000000000a30102:after_hours" in sys.modules["milesight_lorawan.alerts"].device_alerts("R", rt.deveui, rt.values)

e_c, rt = make_with("0000000000c70201", "CT101", {"purpose": "fridge"}, title="Cold room compressor")
keys = {s.key for s in rt.extra_specs()}
assert {"load_duty_today", "load_ran_too_long", "load_not_running"} <= keys and "load_running" not in keys
send("0000000000c70201", ct101(5)); send("0000000000c70201", ct101(5))
rt.loads["load_"][0].s["since"] -= 4 * 3600
rt._tick(None)
assert rt.values["load_ran_too_long"] is True and rt.attrs["load_run_today_h"]["group"] == "cold_chain"
lspec = next(s for s in models.entity_specs("CT101") if s.key == "load_active")
assert rt.adjust_spec(lspec).name == "Compressor"

def ct303(a, b, c):
    return (bytes([0x04, 0x99]) + int(a * 10).to_bytes(2, "little") + bytes([0x06, 0x99]) + int(b * 10).to_bytes(2, "little")
            + bytes([0x08, 0x99]) + int(c * 10).to_bytes(2, "little"))
e_m, rt = make_with("0000000000c70303", "CT303", {"purpose": "mains", "purpose_2": "ac"}, title="DB board")
keys = {s.key for s in rt.extra_specs()}
assert {"mains_outage", "phase_imbalance", "load2_running", "load2_duty_today"} <= keys
send("0000000000c70303", ct303(10, 20, 10))
assert rt.values["phase_imbalance"] == 75 and rt.values["phase_imbalance_high"] is True
assert rt.values["load2_running"] is True and rt.values["mains_outage"] is False
send("0000000000c70303", ct303(0, 0, 0)); send("0000000000c70303", ct303(0, 0, 0))
assert rt.values["mains_outage"] is True and models.device_tags("CT303", e_m.options) >= {"energy", "hvac"}
assert "load2_" in rt._data_to_save()["trackers"]

def em400tld(d):
    return bytes([0x04, 0x82]) + d.to_bytes(2, "little")
e_b, rt = make_with("0000000000b10001", "EM400-TLD", {"purpose": "bin", "p_bin_depth_mm": 1000}, title="Bin 4")
send("0000000000b10001", em400tld(700))
assert rt.values["bin_fill"] == 30 and rt.values["bin_full"] is False
rt.trend.samples = [[time.time() - 86400, 10.0]]
send("0000000000b10001", em400tld(150))
assert rt.values["bin_full"] is True and rt.values["bin_fill_per_day"] and rt.values["bin_fill_per_day"] > 70

e_p, rt = make_with("0000000000b20001", "WS101", {"purpose": "panic"}, title="Reception panic")
assert {"panic_active", "cmd_panic_clear"} <= {s.key for s in rt.extra_specs()}
n = len(fired)
send("0000000000b20001", bytes.fromhex("ff2e01"))
assert rt.values["panic_active"] is True and any(e == "milesight_lorawan_panic" for e, d in fired[n:])
assert sys.modules["milesight_lorawan.alerts"].device_alerts("P", rt.deveui, rt.values)["0000000000b20001:panic"]["severity"] == "critical"
b = button.MilesightCommandButton(rt, next(s for s in rt.extra_specs() if s.key == "cmd_panic_clear"))
asyncio.run(b.async_press())
assert rt.values["panic_active"] is False

e_r, rt = make_with("0000000000d10001", "EM300-DI", {"purpose": "rain_gauge", "meter_pulses_per_unit": 5}, title="Rain gauge")
assert "meter_reading" in {s.key for s in rt.extra_specs()} and "rain_today" in {s.key for s in rt.extra_specs()}
send("0000000000d10001", bytes([0x05, 0xC8, 10, 0, 0, 0]))
send("0000000000d10001", bytes([0x05, 0xC8, 60, 0, 0, 0]))
assert rt.values["meter_reading"] == 12.0 and rt.values["rain_today"] == 10.0
rt.trend.samples.insert(0, [time.time() - 86400, 0.0])
rt._publish(time.time())
assert rt.values["rain_24h"] == 12.0
assert irr_ha.gauge_rain(hass) == 12.0
adv = sys.modules["milesight_lorawan.irrigation"].advice([10.0], {"mm": 0, "probability": None}, mgr.cfg, irr_ha.gauge_rain(hass))
assert adv["advice"] == "skip" and "fell" in adv["reason"]

e_s, rt = make_with("0000000000e50001", "EM500-SMTC", {"purpose": "field"}, title="Field 3 soil")
send("0000000000e50001", bytes.fromhex("01756403671901046873057FF000"))
assert isinstance(rt.values.get("moisture"), (int, float)) and rt.values["moisture"] in irr_ha.soil_values(hass, ())
assert models.device_tags("EM500-SMTC", e_s.options) >= {"irrigation"}
e_w, rt = make_with("0000000000a30103", "WS301", {"purpose": "fridge"}, title="Fridge door")
specs = {s.key: rt.adjust_spec(s) for s in models.entity_specs("WS301")}
assert specs["door_active"].name == "Door" and specs["door_left_open"].name == "Door left open"
assert rt.binary["door"].left_open_s == 120
print("purposes ok")

mt = sys.modules.get("milesight_lorawan.modbus_templates") or load("modbus_templates")
rows, _ = mt.plan("ecowitt_ws90", None, 1)
e_ws, rt = make_with("00000000000e0390", "UC300", {"channel_map": mt.merge_map("", rows, "WS90")}, title="Weather")
assert {s.key: s for s in rt.extra_specs()}["modbus_chn_1"].device_class == "illuminance"
send("00000000000e0390", bytes.fromhex("ff19000102d204"))
assert rt.values["modbus_chn_1"] == 12340
send("00000000000e0390", bytes.fromhex("ff19000102ffff"))
assert rt.values["modbus_chn_1"] is None                       # 0xFFFF = no reading
t = mt.TEMPLATES["luxpower_lxp"]
rows, _ = mt.plan("luxpower_lxp", None, 1, 1, max_channels=mt.max_channels("UC100"))
e_lx, rt = make_with("00000000001c0100", "UC100", {"channel_map": mt.merge_map("", rows, mt.block_title(t, rows))},
                     title="LuxPower")
def ff19(ch, dtype, payload):
    return bytes([0xFF, 0x19, ch - 1, len(payload), dtype]) + payload
chn = {r["toolbox_name"]: r["channel"] for r in rows}
send("00000000001c0100", ff19(chn["Vbat"], 2, (532).to_bytes(2, "little"))
     + ff19(chn["SOC"], 2, (0x6450).to_bytes(2, "little")) + ff19(chn["Epv1_all"], 4, (123456).to_bytes(4, "little")))
v = rt.values
assert v[f"modbus_chn_{chn['Vbat']}"] == 53.2 and v[f"modbus_chn_{chn['SOC']}"] == 80
assert v[f"modbus_chn_{chn['Epv1_all']}"] == 12345.6
specs = {s.key: s for s in rt.extra_specs()}
assert specs[f"modbus_chn_{chn['SOC']}"].device_class == "battery"
assert specs[f"modbus_chn_{chn['Epv1_all']}"].state_class == "total_increasing"
mc = load("modbus_config")
rows32, _ = mt.plan("luxpower_lxp", None, 1, 1, max_channels=mt.max_channels("UC100"))
n0 = len(PUBLISHED)
frames = asyncio.run(rt.async_modbus_push(mc.template_commands(rows32), label="LuxPower"))
sent = [m for m in PUBLISHED[n0:] if m[0].endswith("00000000001c0100")]
assert frames == len(sent) and all(m[1]["fPort"] == 85 for m in sent)
assert base64.b64decode(sent[0][1]["data"]).startswith(bytes.fromhex("ffef01010100000201"))
assert "modbus_channel_1" in rt.commands.items and rt.meta["modbus_push"]["commands"] == 52
send("00000000001c0100", bytes.fromhex("feef01010100000201"))       # the UC100 echoes channel 1
assert "modbus_channel_1" not in rt.commands.items and rt.commands.last["status"] == "confirmed"
print("templates ok")


# ---------------- 0.29: live dashboard view (gauges, sliders, pivot map) and setpoints ----------------
dl = load("dashboard_live")
rts = [e.runtime_data for e in entries.items if getattr(e, "runtime_data", None) is not None]
eid = lambda plat, uid: f"{plat}.{uid}"
farm = dl.farm_cards(eid, rts, [])
flat = json.dumps(farm)
assert '"type": "map"' in flat and "device_tracker.0000000000a70101_location" in flat
assert "sensor.0000000000a70101_pivot_radius" in flat and "number.0000000000a70101_sp_pivot_stall_min" in flat
assert '"numeric-input"' in flat and "button.press" in flat
pump_stack = next(c for c in farm if c["cards"][0]["heading"].startswith("Pump"))
g = next(dl.gauge_of(c) for c in pump_stack["cards"] if dl.gauge_of(c))
assert g["segments"][1]["from"] == 6.0 and g["segments"][2]["from"] == 12.5          # dry 60 %, overload 125 % of 10 A
piv = next(e for e in entries.items if e.data["deveui"] == "0000000000a70101").runtime_data
assert piv.attrs["pivot_radius"]["latitude"] == piv.pivot_cfg.lat
tanks = dl.tank_cards(eid, rts, [])
assert tanks and "sensor.0000000000400001_tank_fill" in json.dumps(tanks) and "sp_tank_low_pct" in json.dumps(tanks)
cold = json.dumps(dl.cold_chain_cards(eid, rts, []))
assert "sensor.0000000000f00001_temperature" in cold and "sp_p_temp_high" in cold and '"from": 5' in cold
energy = json.dumps(dl.energy_cards(eid, rts, []))
assert "phase_imbalance" in energy and "load2_duty_24h" in energy
cfg = dl.with_live_view("farm.yaml", {"title": "Farm", "views": [{"title": "Farm"}]}, eid, rts, [])
assert cfg["views"][0]["path"] == "live" and cfg["views"][1]["title"] == "Farm"
assert dl.with_live_view("fleet_overview.yaml", {"views": []}, eid, rts, []) == {"views": []}
# every GENERATED Live view carries the page-header masthead (farm / tanks / energy / retail)
def _generated_has_header(view):
    return any(c.get("type") == "custom:milesight-page-header" for s in view.get("sections", []) for c in s.get("cards", []))
assert _generated_has_header(cfg["views"][0]), "farm Live view missing header"
for fn in ("tanks_and_alerts.yaml", "energy.yaml", "retail.yaml"):
    gen = dl.with_live_view(fn, {"views": [{"title": "Bundled", "sections": []}]}, eid, rts, [])
    live = next((v for v in gen["views"] if v.get("path") == "live"), None)
    if live is not None:
        assert _generated_has_header(live), f"{fn} Live view missing header"
# setpoint sliders change the options
num = load("number")
tank_rt = next(e for e in entries.items if e.data["deveui"] == "0000000000400001").runtime_data
assert tank_rt.values["sp_tank_low_pct"] == 20
spec = next(s for s in tank_rt.extra_specs() if s.key == "sp_tank_low_pct")
n = num.MilesightNumber(tank_rt, spec)
UPDATED = []
hass.config_entries.async_update_entry = lambda e, options: UPDATED.append(options)
n.hass = hass
assert n._attr_mode == num.NumberMode.SLIDER and n._attr_native_max_value == 90
asyncio.run(n.async_set_native_value(33.4))
assert UPDATED[-1]["tank_low_pct"] == 33
# site landing page sections and building analytics
site = dl.site_sections(eid, rts, [])
heads = [sec["cards"][0]["heading"] for sec in site]
assert "Tanks and silos" in heads and "Pivots" in heads and "Pumps" in heads, heads
assert all(len(sec["cards"]) > 1 for sec in site)
hubx = types.SimpleNamespace(entry=types.SimpleNamespace(entry_id="h1"),
                             areas=types.SimpleNamespace(summary={"Board room": {}, "Lab": {}}))
ana = dl.analytics_cards(eid, rts, [hubx])
assert [sec["cards"][0]["heading"] for sec in ana][:3] == ["Occupancy today", "Occupancy yesterday", "Board room"]
assert any(c.get("entity") == "sensor.h1_area_board_room_comfort" for c in ana[2]["cards"])
nav = dl.nav_section([("Farm", "milesight-farm", "mdi:tractor-variant")])
assert nav["cards"][1]["tap_action"]["navigation_path"] == "/milesight-farm"
print("live dashboards ok")

# ---------------- 0.31: built-in network server (Semtech packet forwarder → hub) ----------------
import importlib
lns_ha = load("lns_ha")
lcrypto = importlib.import_module("milesight_lorawan.lns.crypto")
lphy = importlib.import_module("milesight_lorawan.lns.phy")
KEY = bytes.fromhex("5572404c696e6b4c6f52613230313823")
EUI, GW = "24e1241122334455", bytes.fromhex("24e124fffefa2994")
hub_lns_entry = types.SimpleNamespace(data={"entry_type": "hub", "topic": "x/#", "payload_encoding": "base64"},
                                      options={"lns_enabled": True, "lns_port": 1700, "lns_farm_id": 9},
                                      entry_id="hl", title="Farm gateway")
later = []
hass.loop = types.SimpleNamespace(call_later=lambda d, fn, *a: later.append((fn, a)))
hbl = hub.Hub(hass, hub_lns_entry)
assert hbl.lns is not None and hbl.lns.port == 1700
class _UDP:
    def __init__(self): self.sent = []
    def sendto(self, data, addr): self.sent.append((data, addr))
    def close(self): pass
udp = _UDP()
async def _start():
    await hbl.lns.async_start()
loop_ = asyncio.new_event_loop()
async def _fake_endpoint(factory, local_addr):
    return udp, factory()
loop_.create_datagram_endpoint = _fake_endpoint
loop_.run_until_complete(_start())
hbl.lns.server.keys = lambda eui: lns_ha.DeviceKeys(EUI, KEY) if eui == EUI else None
assert hbl.lns.server.cfg.farm_id == 9 and hbl.lns.error is None
ADDR = ("192.168.1.20", 41000)
hbl.lns.datagram_received(b"\x02\x00\x01\x02" + GW, ADDR)                                # PULL_DATA
assert udp.sent[-1] == (b"\x02\x00\x01\x04", ADDR)
def push(phy, tmst=5_000_000):
    rx = {"tmst": tmst, "freq": 868.3, "stat": 1, "modu": "LORA", "datr": "SF9BW125", "codr": "4/5", "rssi": -88,
          "lsnr": 6.5, "size": len(phy), "data": base64.b64encode(phy).decode()}
    hbl.lns.datagram_received(b"\x02\x00\x02\x00" + GW + json.dumps({"rxpk": [rx]}).encode(), ADDR)
    while later:
        fn, a = later.pop(0); fn(*a)
# join
nonce = (77).to_bytes(2, "little")
msg = b"\x00" + bytes(8) + bytes.fromhex(EUI)[::-1] + nonce
push(msg + lcrypto.aes_cmac(KEY, msg)[:4])
resp = json.loads(udp.sent[-1][0][4:])["txpk"]
assert udp.sent[-1][0][3] == 3 and resp["tmst"] == 10_000_000 and resp["freq"] == 868.3 and resp["datr"] == "SF9BW125"
acc = base64.b64decode(resp["data"])
clear = lcrypto.join_accept_decrypt(KEY, acc)
addr = int.from_bytes(clear[6:10], "little")
nwk, app = lcrypto.session_keys(KEY, clear[0:3], clear[3:6], nonce)
assert addr >> 16 == 9 and hbl.stats.counts.get("joins") == 1
# uplink from an EM300-TH: delivered to the device through the normal hub path
entries.known.add(EUI)
got = []
signals.setdefault(const.SIGNAL_UPLINK.format(EUI), []).append(lambda up: got.append(up))
def uplink(fcnt, port, payload, confirmed=False):
    enc = lcrypto.crypt_payload(app, payload, addr, fcnt, True)
    fr = lphy.build_data(lphy.CONF_UP if confirmed else lphy.UNCONF_UP, addr, fcnt, fport=port, enc_payload=enc)
    return fr + lcrypto.data_mic(nwk, fr, addr, fcnt, True)
push(uplink(0, 85, bytes.fromhex("0367f40004687b")), tmst=20_000_000)
assert got and got[0].raw == bytes.fromhex("0367f40004687b") and got[0].fport == 85 and got[0].sf == 9
assert got[0].gateways[0]["id"] == "24e124fffefa2994" and got[0].extra["network_server"] == "built-in"
assert EUI in hbl.last_uplink and "24e124fffefa2994" in hbl.stats.gateways
# a command for this device goes into the network server queue, then out after the next uplink
asyncio.run(hbl.async_send_downlink(EUI, bytes.fromhex("ff100001"), 85))
n_sent = len(udp.sent)
push(uplink(1, 85, bytes.fromhex("0367f40004687b")), tmst=30_000_000)
assert [d[0][3] for d in udp.sent[n_sent:]] == [1, 3]           # PUSH_ACK, then PULL_RESP
pk = json.loads(udp.sent[-1][0][4:])["txpk"]
dl = lphy.parse_data(base64.b64decode(pk["data"]))
assert pk["tmst"] == 33_000_000 and lcrypto.crypt_payload(app, dl.frm_payload, addr, dl.fcnt16, False) == bytes.fromhex("ff100001")
assert hbl.stats.counts.get("downlinks") == 1
# devices not joined here still use the gateway's MQTT downlink
assert not hbl.lns.handles("24e1240000000001")
# unknown device joining → offered in Discovered with the network-server form
before = len(entries.flows)
other = b"\x00" + bytes(8) + bytes.fromhex("24e12400000000aa")[::-1] + b"\x01\x00"
push(other + bytes(4))
assert len(entries.flows) == before + 1 and entries.flows[-1]["lns"] is True
# summary for the sensor / diagnostics has no keys
summ = hbl.lns.summary()
assert summ["devices"][EUI]["dev_addr"] == f"{addr:08x}" and "app_s_key" not in json.dumps(summ)
assert summ["gateways"]["24e124fffefa2994"]["connected"] is True
# gateway that never sent PULL_DATA can't be used → join refused with a hint
hbl.lns.server.gateways["24e124fffefa2994"]["pull"] = 0
nonce2 = (78).to_bytes(2, "little")
msg2 = b"\x00" + bytes(8) + bytes.fromhex(EUI)[::-1] + nonce2
push(msg2 + lcrypto.aes_cmac(KEY, msg2)[:4])
assert hbl.lns.last_events[0]["kind"] == "join_rejected" and "Port Down" in hbl.lns.last_events[0]["reason"]
# connection shown per device: entity text + one label that swaps when the device moves
rt_mqtt = dev_entries[0].runtime_data
assert rt_mqtt.values["network_server"] == "Gateway (Embedded NS)"
e_l, rt_l = make_with(EUI, "EM300-TH", {}, title="EM300 via LNS")
up_l = decoders.Uplink(deveui=EUI, raw=bytes.fromhex("0367f40004687b"), fport=85, fcnt=5)
up_l.extra["network_server"] = "built-in"
rt_l.handle_uplink(up_l)
assert rt_l.values["network_server"] == "Home Assistant (packet forwarder)" and rt_l.meta["network_server"] == "built-in"
# devices that have not reported since the update: worked out from their set-up
mdl_ = sys.modules["milesight_lorawan.models"]
assert mdl_.network_of(None, {}) == "embedded" and mdl_.network_of(None, {"lns_app_key": "00" * 16}) == "built-in"
assert mdl_.network_of(None, {}, chirpstack_hub=True) == "chirpstack" and mdl_.network_of("built-in", {}) == "built-in"
quiet = types.SimpleNamespace(data={"deveui": "x"}, runtime_data=types.SimpleNamespace(meta={}))
res_c = load("resources")
class _Lab:
    def __init__(self): self.by = {}
    def async_get_label_by_name(self, n): return self.by.get(n)
    def async_create(self, n, icon=None):
        self.by[n] = types.SimpleNamespace(label_id=n.lower().replace(" ", "_"), icon=icon); return self.by[n]
class _Dev:
    def __init__(self): self.d = types.SimpleNamespace(id="d1", labels={"keep"})
    def async_update_device(self, i, labels): self.d.labels = set(labels)
labs, devs, st = _Lab(), _Dev(), {}
assert res_c._connection_label(e_l, devs.d, labs, devs, st)
assert devs.d.labels == {"keep", "lorawan_·_home_assistant_network_server"}
assert not res_c._connection_label(e_l, devs.d, labs, devs, st)                 # unchanged → nothing to do
rt_l.meta["network_server"] = "embedded"
assert res_c._connection_label(e_l, devs.d, labs, devs, st)
assert devs.d.labels == {"keep", "lorawan_·_gateway_network_server"}             # swapped, user's label kept
dq = types.SimpleNamespace(id="d2", labels=set())
devs2 = _Dev(); devs2.d = dq
assert res_c._connection_label(quiet, dq, labs, devs2, st) and dq.labels == {"lorawan_·_gateway_network_server"}
loop_.run_until_complete(hbl.lns.async_stop())
loop_.close()
print("network server ok")

# ---------------- 0.31b5: battery forecast, service history, settings profiles, handover report ----------------
from datetime import datetime as _dt2
mh = load("maintenance_ha")
class _MemStore:
    data = None
    async def async_load(self): return _MemStore.data
    async def async_save(self, d): _MemStore.data = json.loads(json.dumps(d))
mh._store = lambda h: _MemStore()
e_a, rt_a = make_with("00000000000b0001", "EM300-TH", {"battery_low_pct": 20, "max_gap_min": 120}, title="Fridge A")
e_b, rt_b = make_with("00000000000b0002", "EM300-TH", {"battery_low_pct": 10, "meter_offset": 3}, title="Fridge B")
# 40 days of battery readings dropping 1 % every 4 days → a replacement date ~ (pct-20)*4 days away
day0 = _dt2.now(rt_a.cal.tz).date().toordinal() - 40
for i in range(41):
    rt_a.battery_fc.add(day0 + i, 90 - i // 4, time.time() - (40 - i) * 86400)
rt_a._publish(time.time())
assert 220 <= rt_a.values["battery_days_left"] <= 260, rt_a.values["battery_days_left"]
assert rt_a.values["battery_replace_by"] > time.time() + 200 * 86400
assert rt_a.attrs["battery_replace_by"]["method"] == "trend"
rt_a.battery_replaced("Juan")
assert rt_a.values.get("battery_days_left") is None and rt_a.meta["_service_log"][-1]["kind"] == "battery_replaced"
# firmware change is logged
rt_a.raw["firmware_version"] = "1.1"; rt_a._update_registry()
rt_a.raw["firmware_version"] = "1.2"; rt_a._update_registry()
assert rt_a.meta["_service_log"][-1]["text"] == "Firmware 1.1 → 1.2"
fields = fleet.maintenance_fields(rt_a, e_a, time.time())
assert fields["firmware"] == "1.2" and fields["service"][0]["text"] == "Firmware 1.1 → 1.2"
# settings profile: A's options + over-the-air settings onto B
rt_a.meta.setdefault("config", {})["report_interval"] = 5
sentdl = []
async def _cmd(name, value=None): sentdl.append((name, value)); rt_b.meta.setdefault("config", {})[name] = value
rt_b.async_command = _cmd
updated = []
hass.config_entries.async_update_entry = lambda e, options: (updated.append((e.title, options)), setattr(e, "options", options))
prof = asyncio.run(mh.async_save_profile(hass, e_a, "Fridge"))
assert asyncio.run(mh.async_profiles(hass))["Fridge"]["model"] == "EM300-TH"
res = asyncio.run(mh.async_apply_profile(hass, prof, e_b, True, True, "Juan"))
assert sentdl == [("report_interval", 5)] and res["sent"] == 1 and res["options"] >= 2
assert e_b.options["battery_low_pct"] == 20 and e_b.options["max_gap_min"] == 120 and e_b.options["meter_offset"] == 3
assert rt_b.meta["_service_log"][-1]["kind"] == "profile" and "'Fridge' applied" in rt_b.meta["_service_log"][-1]["text"]
_titles = [e.title for e in mh.same_model_entries(hass, "EM300-TH", e_a.entry_id)]
assert "Fridge B" in _titles and "Fridge A" not in _titles and "Button" not in _titles
_, rt_c = make_with("00000000000b0003", "WS101", {}, title="Button")
try:
    asyncio.run(mh.async_apply_profile(hass, prof, rt_c.entry))
    raise AssertionError("other model")
except ValueError:
    pass
# handover report files
import tempfile, os
tmpd = tempfile.mkdtemp()
hass.config.path = lambda *p: os.path.join(tmpd, *p)
async def _exec(fn, *a): return fn(*a)
hass.async_add_executor_job = _exec
hub_ho = types.SimpleNamespace(data={"entry_type": "hub"}, entry_id="hho", title="Farm gate", options={}, runtime_data=hb)
hass.states = types.SimpleNamespace(get=lambda e: None)
hass.config.location_name, hass.config.country, hass.config.latitude, hass.config.longitude = "Acme", "ZA", 0, 0
entries.async_entry_for_domain_unique_id = lambda d, u: next((e for e in entries.items if e.data.get("deveui") == u), None)
out_ho = asyncio.run(mh.async_handover_report(hass, hub_ho))
assert out_ho["html"].startswith("/local/milesight/handover-farm-gate-") and int(out_ho["devices"]) >= 3
page = open(os.path.join(tmpd, "www", "milesight", out_ho["html"].rsplit("/", 1)[1]), encoding="utf-8").read()
assert "Fridge A" in page and "LoRaWAN installation handover" in page
entries.async_entry_for_domain_unique_id = lambda d, u: u in entries.known
# fixed device location: Location tracker entity, map tab, fleet / handover fields
assert rt_b.fixed_location() is None and not any(sp.key == "fixed_location" for sp in rt_b.extra_specs())
e_b.options = {**e_b.options, "location": {"latitude": -33.91234, "longitude": 18.41234, "accuracy": 6, "by": "Juan"}}
assert rt_b.fixed_location() == (-33.91234, 18.41234)
spec_loc = next(sp for sp in rt_b.extra_specs() if sp.key == "fixed_location")
dtrk = load("device_tracker")
trk = dtrk.MilesightTracker(rt_b, spec_loc)
rt_b._publish(time.time())
assert trk.latitude == -33.91234 and trk.longitude == 18.41234 and trk.location_accuracy == 6
assert trk.extra_state_attributes["milesight_role"] == "device_location" and rt_b.values["fixed_location"] == "fixed"
dlive = sys.modules["milesight_lorawan.dashboard_live"]
mv = dlive.map_view(lambda plat, uid: f"{plat}.{uid}", [rt_a, rt_b])
# the Map tab is a sections view with the page-header masthead and the map card full width
assert mv["type"] == "sections"
assert any(c.get("type") == "custom:milesight-page-header" for s in mv["sections"] for c in s["cards"])
mapcard = next(c for s in mv["sections"] for c in s["cards"] if c.get("type") == "map")
assert mapcard["entities"] == [{"entity": "device_tracker.00000000000b0002_fixed_location", "name": "Fridge B"}]
assert dlive.with_live_view("maintenance.yaml", {"views": [{"path": "maintenance"}]}, lambda p_, u: f"{p_}.{u}",
                         [rt_b], [])["views"][-1]["path"] == "map"
fb = fleet.maintenance_fields(rt_b, e_b, time.time())
assert fb["latitude"] == -33.91234 and "location" in __import__("milesight_lorawan.profiles", fromlist=["x"]).DEVICE_ONLY
ho_mod = load("handover")
assert "-33.912340, 18.412340" in ho_mod.report_csv([{"name": "x", **fb}])
print("maintenance ok")

# ---------------- 0.34.1: phone location from the Home Assistant app's tracker ----------------
_ident = lambda *a, **k: (lambda f: f)
if "voluptuous" not in sys.modules and "probatio" not in sys.modules:
    mod("voluptuous", Required=lambda *a, **k: a[0], Optional=lambda *a, **k: a[0], Any=lambda *a: None,
        All=lambda *a: None, Range=lambda *a, **k: None, Schema=lambda *a, **k: None)
sys.modules["homeassistant.config_entries"].SOURCE_IMPORT = "import"
mod("homeassistant.components.websocket_api", websocket_command=_ident, require_admin=lambda f: f,
    async_response=lambda f: f, event_message=lambda i, m: m)
from datetime import datetime as _dtx, timezone as _tzx
class _St:
    def __init__(self, eid, attrs, ts): self.entity_id, self.attributes, self.last_updated = eid, attrs, ts
TRK = {"device_tracker.juans_iphone": _St("device_tracker.juans_iphone", {"latitude": -25.88, "longitude": 28.22,
                                                                          "gps_accuracy": 8}, _dtx.now(_tzx.utc))}
PERSON = _St("person.juan", {"user_id": "u1", "device_trackers": ["device_tracker.juans_iphone"]}, None)
_ents = {"device_tracker.juans_iphone": types.SimpleNamespace(entity_id="device_tracker.juans_iphone", domain="device_tracker",
                                                               platform="mobile_app", device_id="dev9")}
mod("homeassistant.helpers.entity_registry", async_get=lambda h: types.SimpleNamespace(
    entities=types.SimpleNamespace(values=lambda: _ents.values()), async_get=lambda e: _ents.get(e)))
sys.modules["homeassistant.helpers.device_registry"].async_get = lambda h: types.SimpleNamespace(
    async_get=lambda i: types.SimpleNamespace(name="Juan's iPhone", name_by_user=None))
sys.modules.setdefault("homeassistant.util", mod("homeassistant.util"))
sys.modules["homeassistant.util"].slugify = lambda t: "".join(c if c.isalnum() else "_" for c in t.lower()).replace("__", "_")
NOTIFIED = []
async def _notify_call(domain, service, data, blocking=False):
    NOTIFIED.append(service)
    TRK["device_tracker.juans_iphone"] = _St("device_tracker.juans_iphone", {"latitude": -25.881, "longitude": 28.221,
                                                                             "gps_accuracy": 5}, _dtx.now(_tzx.utc))
UPD = []
e_loc, rt_loc = make_with("00000000000c0001", "EM300-TH", {}, title="Gate sensor")
hass_l = types.SimpleNamespace(
    states=types.SimpleNamespace(async_all=lambda d: [PERSON] if d == "person" else [], get=lambda e: TRK.get(e)),
    services=types.SimpleNamespace(has_service=lambda d, n: n == "mobile_app_juan_s_iphone", async_call=_notify_call),
    config_entries=types.SimpleNamespace(async_entries=lambda d: [e_loc],
                                         async_update_entry=lambda e, options: (UPD.append(options), setattr(e, "options", options))))
cws = load("commissioning_ws")
assert cws.phone_trackers(hass_l, "u1") == ["device_tracker.juans_iphone"]
RES = {}
conn = types.SimpleNamespace(user=types.SimpleNamespace(id="u1", name="Juan"),
                             send_result=lambda i, r: RES.update(r), send_error=lambda i, c, m: RES.update(error=m))
asyncio.run(cws.ws_phone_location(hass_l, conn, {"id": 1, "deveui": "00000000000c0001"}))
assert NOTIFIED == ["mobile_app_juan_s_iphone"] and RES["fresh"] and RES["accuracy"] == 5, RES
assert e_loc.options["location"]["latitude"] == -25.881 and e_loc.options["location"]["source"] == "device_tracker.juans_iphone"
RES.clear()
asyncio.run(cws.ws_phone_location(types.SimpleNamespace(**{**vars(hass_l), "states": types.SimpleNamespace(
    async_all=lambda d: [], get=lambda e: None)}), conn, {"id": 2, "deveui": "00000000000c0001"}))
print("phone location ok")

# alerts_ws: setting the on-call person writes the hub's alert_primary option
aws = load("alerts_ws")
_const = sys.modules["milesight_lorawan.const"]
_hube = types.SimpleNamespace(entry_id="h1", data={_const.CONF_ENTRY_TYPE: _const.ENTRY_TYPE_HUB}, options={"keep": 1})
_UPD2 = {}
hass_a = types.SimpleNamespace(config_entries=types.SimpleNamespace(
    async_entries=lambda d: [_hube], async_update_entry=lambda e, options: _UPD2.update(options)))
RES2 = {}
conn2 = types.SimpleNamespace(user=None, send_result=lambda i, r: RES2.update(r), send_error=lambda i, c, m: RES2.update(error=m))
aws.ws_set_oncall(hass_a, conn2, {"id": 1, "targets": ["notify.mobile_app_piet", ""]})
assert _UPD2.get(_const.CONF_ALERT_PRIMARY) == ["notify.mobile_app_piet"] and _UPD2.get("keep") == 1, _UPD2
assert RES2.get("primary") == ["notify.mobile_app_piet"]
aws.ws_set_oncall(hass_a, conn2, {"id": 2, "targets": []})           # clearing → no one paged by default
assert _UPD2.get(_const.CONF_ALERT_PRIMARY) == []
print("alerts_ws ok")


# ---------------- 0.35: CT103 energy from voltage, automatic running threshold, typed-in setpoints ----------------
import base64
e_ct, rt = make_with("24e124746e359611", "CT103", {"pump_enabled": True, "pump_normal_a": 0.8, "run_threshold_a": 0.5,
                                                    "mains_voltage": 230}, title="Farm pump")
assert rt.limits["run_a"] == 0.24                                       # old stored 0.5 A = automatic
send("24e124746e359611", base64.b64decode("A5d1hw4ABJgtAAln//8="))       # 0.45 A, 9521.81 Ah
v = rt.values
assert v["current"] == 0.45 and v["pump_running"] is True, v
assert v["energy"] == round(9521.81 * 230 * 0.85 / 1000, 3) and v["apparent_power"] == 104, v
sp = {s.key for s in rt.extra_specs() if s.platform == "number"}
assert {"sp_mains_voltage", "sp_power_factor", "sp_run_threshold_a", "sp_pump_normal_a"} <= sp, sp
assert v["sp_mains_voltage"] == 230 and v["sp_run_threshold_a"] == 0 and v["sp_power_factor"] == 0.85
e_nv, rt2 = make_with("24e124746e359612", "CT103", {}, title="No voltage")
send("24e124746e359612", base64.b64decode("A5d1hw4ABJgtAAln//8="))
assert rt2.values.get("energy") is None and rt2.limits["run_a"] == 0.2
# Live voltage source: a CT reading a WS558 / CTH01 voltage sensor uses that reading (not the fixed value).
_VS = {"sensor.ws558_voltage": "240"}
hass.states = types.SimpleNamespace(get=lambda e: types.SimpleNamespace(entity_id=e, state=_VS[e], attributes={}) if e in _VS else None)
e_vs, rtvs = make_with("24e124746e359613", "CT103", {"voltage_source": "sensor.ws558_voltage", "mains_voltage": 230},
                       title="Live-volt feeder")
send("24e124746e359613", base64.b64decode("A5d1hw4ABJgtAAln//8="))
assert rtvs._mains_voltage() == 240 and rtvs.values["mains_volts"] == 240          # live 240 V wins over fixed 230
assert rtvs.values["apparent_power"] == round(0.45 * 240), rtvs.values.get("apparent_power")
_VS["sensor.ws558_voltage"] = "unavailable"                                        # source drops out → fixed fallback
send("24e124746e359613", base64.b64decode("A5d1hw4ABJgtAAln//8="))
assert rtvs._mains_voltage() == 230 and rtvs.values["mains_volts"] == 230
hass.states = types.SimpleNamespace(get=lambda e: None)
print("ct103 energy ok")

# ---------------- running costs: device metering, tracker tick, sensor attributes ----------------
costs = sys.modules["milesight_lorawan.costs"]
# a CT clamp with a cumulative kWh reading → one electricity meter (icon by purpose)
_, cost_pump = make_with("24e124746e35cc01", "CT103", {"pump_enabled": True, "mains_voltage": 230}, title="Borehole pump")
cost_pump.values["energy"] = 100.0
pm = costs.device_meters(cost_pump)
assert len(pm) == 1 and pm[0]["res"] == "electricity" and pm[0]["kind"] == "accum"
assert pm[0]["reading"] == 100.0 and pm[0]["icon"] == "⚙️"
# a water meter (meter_type=water) → a water accumulator; a fuel tank → a diesel drain; a feed silo → a feed drain
water_rt = types.SimpleNamespace(deveui="watercc02", values={"meter_reading": 12.5},
                                 entry=types.SimpleNamespace(title="Municipal", options={"meter_type": "water"}),
                                 model=types.SimpleNamespace(features=frozenset()), tank_cfg=None)
wm = costs.device_meters(water_rt)
assert len(wm) == 1 and wm[0]["res"] == "water" and wm[0]["kind"] == "accum" and wm[0]["reading"] == 12.5
_, cost_fuel = make_with("0000000000cc0f01", "EM400-UDL",
                         {"tank_shape": "vertical_cylinder", "tank_diameter_mm": 1000, "tank_height_mm": 2000,
                          "install_height_mm": 2100, "tank_density": 840, "tank_contents": "fuel"}, title="Genset fuel")
_, cost_feed = make_with("0000000000cc0f02", "EM400-UDL",
                         {"tank_shape": "vertical_cylinder", "tank_diameter_mm": 2000, "tank_height_mm": 3000,
                          "install_height_mm": 3100, "tank_density": 650, "tank_contents": "feed"}, title="Feed silo A")
cost_fuel.values["tank_volume"] = 500.0
cost_feed.values["tank_mass"] = 2000.0                 # kg
fm, gm = costs.device_meters(cost_fuel), costs.device_meters(cost_feed)
assert len(fm) == 1 and fm[0]["res"] == "diesel" and fm[0]["kind"] == "drain" and fm[0]["reading"] == 500.0
assert len(gm) == 1 and gm[0]["res"] == "feed" and gm[0]["kind"] == "drain" and gm[0]["reading"] == 2.0  # 2000 kg → 2 t

# tracker over the whole fleet: baseline, then real consumption on the three loads
hub_cost = types.SimpleNamespace(options={"tariff_elec_c_kwh": 285, "tariff_water_kl": 18.5,
                                          "tariff_diesel_l": 23.4, "tariff_feed_t": 6400},
                                 entry_id="hubcost", title="Green Acres")
tracker = costs.CostsTracker(hass, hub_cost)
tracker.update()                                       # baselines everything
cost_pump.values["energy"] = 112.0                     # +12 kWh  → 34.20
cost_fuel.values["tank_volume"] = 499.0                # −1 L     → 23.40
cost_feed.values["tank_mass"] = 1950.0                 # −0.05 t  → 320.00
tracker.update()
d = tracker.data
by = {r["id"]: r for r in d["leaderboard"]}
assert by[cost_pump.deveui + ":elec"]["today"] == 34.20, by
assert by[cost_fuel.deveui + ":diesel"]["today"] == 23.40
assert by[cost_feed.deveui + ":feed"]["today"] == 320.00
assert d["currency"] == "R" and d["rate_per_h"] is not None and d["today"] >= 377.60
# the sensor exposes it under the costs role
cs = costs.CostSensor(hass, hub_cost, tracker)
assert cs.extra_state_attributes["milesight_role"] == "costs" and cs.native_value == d["today"]
# has_costs: true with a tariff + a billable device, false with no tariffs
assert costs.has_costs(hass, hub_cost) is True
assert costs.any_tariff(types.SimpleNamespace(options={})) is False
print("running costs ok")

# ---------------- recipes: manager mutations, ctx build, action execution, WS lookup ----------------
import time as _rtime
recipes_mod = sys.modules["milesight_lorawan.recipes"]
REC_CALLS: list = []


class _RecSvc:
    async def async_call(self, domain, service, data, blocking=False):
        REC_CALLS.append((domain, service, data))


_tank_state = types.SimpleNamespace(entity_id="sensor.rtank", state="18",
    attributes={"milesight_role": "tank", "fill": 18, "is_silo": False, "friendly_name": "Rainwater 2", "device": "Rainwater 2"})
_alert_cfg = types.SimpleNamespace(primary=["notify.ops"], rota=[])
_rhub = types.SimpleNamespace(data={"entry_type": "hub"}, options={}, entry_id="rhub", title="Green Acres",
    runtime_data=types.SimpleNamespace(alerts=types.SimpleNamespace(cfg=_alert_cfg)))
_rhass = types.SimpleNamespace(
    config=types.SimpleNamespace(time_zone="Africa/Johannesburg", latitude=-33.9, longitude=18.4),
    states=types.SimpleNamespace(async_all=lambda: [_tank_state]),
    services=_RecSvc(), bus=types.SimpleNamespace(async_fire=lambda e, d: None),
    config_entries=types.SimpleNamespace(async_entries=lambda dm: [_rhub]),
    async_create_task=lambda c: (c.close() if asyncio.iscoroutine(c) else None))
rmgr = recipes_mod.RecipeManager(_rhass, _rhub)
_rhub.runtime_data.recipes = rmgr

# mutations: enable (unique ids), tune, toggle, delete
i1 = rmgr.enable("low_tank"); assert i1["id"] == "low_tank" and len(rmgr.recipes) == 1
i2 = rmgr.enable("low_tank"); assert i2["id"] == "low_tank_2"          # duplicate gets a fresh id
rmgr.delete("low_tank_2"); assert len(rmgr.recipes) == 1
rmgr.update_recipe({"id": "low_tank", "params": {"threshold": 20, "duration_min": 0}})
assert rmgr.recipes[0]["params"]["duration_min"] == 0
rmgr.toggle("low_tank", False); assert rmgr.recipes[0]["enabled"] is False
rmgr.toggle("low_tank", True)

# _ctx reads the live role sensor + the (hub-only) fleet
ctx = rmgr._ctx()
assert len(ctx["roles"].get("tank", [])) == 1 and ctx["roles"]["tank"][0]["attrs"]["fill"] == 18

# a tick evaluates and (duration 0, 18 < 20) wants to fire; the snapshot reflects it
rmgr.update()
assert rmgr.data["running"] == 1 and rmgr.data["recipes"][0]["covers"] == 1

# action execution: notify "on_call" resolves via the alert primary; raise_alert makes a persistent notice
fire = {"recipe_id": "low_tank", "catalog": "low_tank", "icon": "💧", "title": "Low tank → notify",
        "target_name": "Rainwater 2", "detail": "18%", "message": "Rainwater 2: 18%",
        "actions": [{"type": "notify", "target": "on_call"}, {"type": "raise_alert"}], "ts": _rtime.time()}
asyncio.run(rmgr._run_fire(fire))
assert ("notify", "ops", {"title": "💧 Low tank → notify", "message": "Rainwater 2: 18%"}) in REC_CALLS
assert any(c[0] == "persistent_notification" and c[1] == "create" for c in REC_CALLS)

# the manager is reachable off the hub's runtime_data (how the WebSocket layer finds it), and Test fires a sample
assert _rhub.runtime_data.recipes is rmgr
assert rmgr.test("low_tank") is not None
print("recipes ok")

# ---------------- jobs: manager mutations + the sensor → job loop (rules raise & auto-close jobs) ----------------
jobs_mod = sys.modules["milesight_lorawan.jobs"]
_jstates: list = []
_jhub = types.SimpleNamespace(entry_id="jhub", title="Green Acres",
    runtime_data=types.SimpleNamespace(alerts=types.SimpleNamespace(cfg=_alert_cfg)))
_jperson = types.SimpleNamespace(name="Thabo Admin",
    attributes={"friendly_name": "Thabo Admin", "user_id": "uthabo"})
_jhass = types.SimpleNamespace(
    config=types.SimpleNamespace(time_zone="Africa/Johannesburg", latitude=-33.9, longitude=18.4),
    states=types.SimpleNamespace(async_all=lambda d=None: ([_jperson] if d == "person" else list(_jstates))),
    services=_RecSvc(), bus=types.SimpleNamespace(async_fire=lambda e, d: None),
    config_entries=types.SimpleNamespace(async_entries=lambda dm: []),
    async_create_task=lambda c: (asyncio.run(c) if asyncio.iscoroutine(c) else None))
jm = jobs_mod.JobsManager(_jhass, _jhub)
_jhub.runtime_data.jobs = jm

# manual job lifecycle: create → start → assign → done → delete
j = jm.create("Service pump 4", priority="warn", assignee="JM")
assert jm.data["open"] == 1 and j["status"] == "todo" and jm.data["total"] == 1
jm.set_status(j["id"], "doing"); assert jm.data["doing"] == 1
jm.assign(j["id"], "AT"); assert jm._get(j["id"])["assignee"] == "AT"
jm.set_status(j["id"], "done"); assert jm.data["done"] == 1 and jm.data["open"] == 0
jm.delete(j["id"]); assert jm.data["total"] == 0

# the loop: a rule with a create_job action raises a job when it fires and closes it when the reading clears
rm = recipes_mod.RecipeManager(_jhass, _jhub)
_jhub.runtime_data.recipes = rm
inst = rm.enable("fridge_over"); inst["params"]["duration_min"] = 0          # fires on first over-limit tick
assert any(a.get("type") == "create_job" for a in inst["actions"])          # create_job is in the default
_fridge = types.SimpleNamespace(entity_id="sensor.fridge1", state="9.1",
    attributes={"milesight_role": "cold_chain", "temperature": 9.1, "high": 5, "device": "Fridge 1", "area": "Cold room"})
_jstates[:] = [_fridge]
rm.update()                                                                 # over limit → raise a self-closing job
_open = [x for x in jm.jobs if x["status"] != "done"]
assert len(_open) == 1 and _open[0]["source"] == "rule" and _open[0]["auto_close"] is True, jm.jobs
assert _open[0]["source_rule"]["catalog"] == "fridge_over" and _open[0]["priority"] == "crit"
rm.update()                                                                 # still over limit → no duplicate
assert len([x for x in jm.jobs if x["status"] != "done"]) == 1
_fridge.attributes["temperature"] = 3.0; _fridge.state = "3.0"              # reading clears
rm.update()                                                                 # → the job closes itself
_done = [x for x in jm.jobs if x["status"] == "done"]
assert len(_done) == 1 and _done[0]["resolved_by"] == "sensor", jm.jobs

# the "Run now" sweep: open site alerts → jobs, keyed on the stable alert key, auto-assigned to on-call
_alerts = [{"id": "al1", "key": "gw1:offline", "title": "Gateway offline – UG65", "message": "no packets",
            "severity": "critical", "category": "gateway", "notified": ["juan"], "acknowledged_by": None},
           {"id": "al2", "key": "tank1:low", "title": "Tank low – Rainwater", "message": "8%",
            "severity": "warning", "category": "tank", "notified": [], "acknowledged_by": None}]
_alo = types.SimpleNamespace(entity_id="sensor.alo", state="2",
                             attributes={"milesight_role": "alerts_open", "alerts": _alerts})
_jstates.append(_alo)
_sw = jm.sweep(); assert _sw["created"] == 2 and _sw["total"] == 2, _sw
assert jm.sweep()["created"] == 0                                   # idempotent — no duplicate jobs
_aj = {x["source_alert"]["alert_key"]: x for x in jm.jobs if x["source"] == "alert" and x["status"] != "done"}
assert set(_aj) == {"gw1:offline", "tank1:low"}
assert _aj["gw1:offline"]["assignee"] == "juan"                     # auto-assigned to the on-call person paged
assert _aj["tank1:low"]["assignee"] is None                        # none paged → unassigned ("needs assigning")
# guard: an unreadable alerts sensor must NOT close open jobs
_alo.state = "unavailable"
jm.sync_alerts()
assert len([x for x in jm.jobs if x["source"] == "alert" and x["status"] != "done"]) == 2, "guard failed"
_alo.state = "2"
# live trigger count: the alert flaps (resolved then re-raised) → the job's trigger_count tracks flaps+1
_alerts[0]["flaps"] = 3
jm.sync_alerts()
_gw = next(x for x in jm.jobs if x["source"] == "alert" and x["source_alert"]["alert_key"] == "gw1:offline")
assert _gw["trigger_count"] == 4, _gw["trigger_count"]
# one fault drops off the open list — but a single blip must NOT close the job (the offline flapping bug):
# the grace starts, the job stays open, and clear_seen_ts is stamped
_alerts.pop(0)
jm.sync_alerts()
assert _gw["status"] != "done" and isinstance(_gw["clear_seen_ts"], (int, float)), "closed on a blip!"
# the alert comes back within the grace → clearance is cancelled, job stays open and un-stamped
_alerts.insert(0, {"id": "al1b", "key": "gw1:offline", "title": "Gateway offline – UG65", "message": "no packets",
                   "severity": "critical", "category": "gateway", "notified": ["juan"], "acknowledged_by": None, "flaps": 4})
jm.sync_alerts()
assert _gw["status"] != "done" and _gw["clear_seen_ts"] is None, "grace not reset on reappear"
# now it clears and STAYS clear past the grace window → only then does it auto-close, keyed on alert_key
_alerts.pop(0)
jm.sync_alerts()
_gw["clear_seen_ts"] -= sys.modules["milesight_lorawan.jobs_calc"].CLEAR_GRACE_S + 1   # simulate the grace elapsing
jm.sync_alerts()
_still = {x["source_alert"]["alert_key"] for x in jm.jobs if x["source"] == "alert" and x["status"] != "done"}
assert _still == {"tank1:low"}, _still
_gwdone = next(x for x in jm.jobs if x["source_alert"]["alert_key"] == "gw1:offline")
assert _gwdone["resolved_by"] == "sensor" and _gwdone["resolution"], _gwdone
# resolution note on a manual done, and reopening clears it
jm.set_status(_aj["tank1:low"]["id"], "done", resolved_by="Piet", resolution="Refilled the tank")
_t = next(x for x in jm.jobs if x["source_alert"]["alert_key"] == "tank1:low")
assert _t["resolved_by"] == "Piet" and _t["resolution"] == "Refilled the tank", _t
jm.set_status(_t["id"], "todo")
assert _t["resolution"] == "" and _t["clear_seen_ts"] is None, "reopen didn't reset"

# v0.100 REGRESSION GUARD: sync_auto must NEVER close an alert-sourced job (only rule-sourced ones).
# This was the bug where every offline/alert job was marked "cleared by sensor" within a minute.
_alerts[:] = [{"id": "alx", "key": "vs132:offline", "title": "Offline – VS132", "message": "VS132 has not reported for a while.",
               "severity": "warning", "category": "devices", "notified": [], "acknowledged_by": None}]
_alo.state = "2"
jm.sweep()
_vj = next(x for x in jm.jobs if x.get("source_alert", {}).get("alert_key") == "vs132:offline")
assert _vj["status"] != "done" and _vj["device"] == "VS132", _vj   # device parsed from the title
jm.sync_auto(set())                                                 # no rules firing at all
assert _vj["status"] != "done", "sync_auto wrongly closed an alert job!"   # the whole point of the fix
jm.sync_auto({"some_rule::target"})
assert _vj["status"] != "done", "sync_auto still closing alert jobs"

# activity history: create → assign (with push) → start → done, each logged; description/device stored
REC_CALLS.clear()
mj = jm.create("Service pump 4", description="Grease the bearings and check the seal", device="Pump 1", priority="warn")
assert mj["description"].startswith("Grease") and mj["device"] == "Pump 1"
assert [h["kind"] for h in mj["history"]] == ["created"]
jm.assign(mj["id"], "Ops", notify="notify.ops", by="Juan")
assert mj["assignee"] == "Ops" and mj["assignee_notify"] == "notify.ops"
assert mj["history"][-1]["kind"] == "assigned" and mj["history"][-1]["by"] == "Juan"
assert any(d == "notify" and s == "ops" for d, s, _ in REC_CALLS), "assignment did not push"
jm.set_status(mj["id"], "doing")
jm.set_status(mj["id"], "done", resolved_by="Piet", resolution="Done and tested")
kinds = [h["kind"] for h in mj["history"]]
assert kinds == ["created", "assigned", "started", "done"], kinds
assert mj["history"][-1]["note"] == "Done and tested"

# people(): assignable list = alert notify targets + every Home Assistant user (person entities), not only workers
_ppl = jm.people()
assert any(p["notify"] == "notify.ops" for p in _ppl), _ppl
assert any(p["name"] == "Thabo Admin" and p["source"] == "user" for p in _ppl), _ppl   # HA user surfaced
print("jobs ok")

# ---------------- team: workers, geofenced clock-in (on-site vs off-site blocked), timesheets ----------------
team_mod = sys.modules["milesight_lorawan.team"]
_tstates: dict = {}
_thub = types.SimpleNamespace(entry_id="thub", title="Green Acres")
_thass = types.SimpleNamespace(
    config=types.SimpleNamespace(time_zone="Africa/Johannesburg", latitude=-33.900, longitude=18.400),
    states=types.SimpleNamespace(get=lambda eid: _tstates.get(eid)),
    data={}, services=types.SimpleNamespace(has_service=lambda d, s: True, async_register=lambda *a, **k: None))
tm = team_mod.TeamManager(_thass, _thub)
w1 = tm.add_worker("John Mokoena", role="Supervisor", tracker="device_tracker.john")
w2 = tm.add_worker("Anna Theron", tracker="device_tracker.anna")
_tstates["device_tracker.john"] = types.SimpleNamespace(attributes={"latitude": -33.9005, "longitude": 18.4005, "gps_accuracy": 8})
_tstates["device_tracker.anna"] = types.SimpleNamespace(attributes={"latitude": -33.88, "longitude": 18.42, "gps_accuracy": 10})

# clock in on-site (reads the phone tracker GPS, within radius)
r1 = tm.clock(w1["id"], "in")
assert r1["ok"] and r1["status"] == "on_site" and tm.data["on_site"] == 1, (r1, tm.data)
# clock in off-site → blocked, recorded, NOT counted as on-site
r2 = tm.clock(w2["id"], "in")
assert r2["ok"] is False and r2["status"] == "off_site_blocked" and r2["distance_m"] > 300, r2
assert tm.data["on_site"] == 1 and tm.data["blocked_today"] == 1, tm.data
# explicit coordinates (the mobile-app clock_in service path) override the tracker → on-site
r3 = tm.clock(w2["id"], "in", lat=-33.9003, lon=18.4002)
assert r3["ok"] and r3["status"] == "on_site" and tm.data["on_site"] == 2, (r3, tm.data)
# resolve by name, clock out
r4 = tm.clock("John Mokoena", "out")
assert r4["ok"] and r4["status"] == "clocked_out" and tm.data["on_site"] == 1, (r4, tm.data)
# the clock_in / clock_out services register and call through to the manager
_thub.team = tm
mod("voluptuous", Schema=lambda *a, **k: None, Required=lambda *a, **k: None, Optional=lambda *a, **k: None,
    Coerce=lambda t: t, In=lambda o: o)
registered = {}
_svc_data = {"milesight_lorawan": {"hubs": {"thub": _thub}}}   # isolated — don't touch the shared hass.data
_thass2 = types.SimpleNamespace(data=_svc_data, services=types.SimpleNamespace(
    has_service=lambda d, s: False, async_register=lambda d, s, fn, schema=None: registered.__setitem__(s, fn)))
team_mod._register_services(_thass2)
assert "clock_in" in registered and "clock_out" in registered
asyncio.run(registered["clock_in"](types.SimpleNamespace(data={"worker": "Anna Theron", "latitude": -33.9001, "longitude": 18.4001})))
assert tm.events[-1]["status"] == "on_site" and tm.events[-1]["kind"] == "in"

# payroll: pay fields persist, the snapshot carries a payroll block, and a past month can be fetched
tm.update_worker(w1["id"], {"pay_type": "salary", "salary": 15000, "days_per_week": 5})
tm.update_worker(w2["id"], {"pay_type": "hourly", "rate": 90, "days_per_week": 6})
assert tm._get(w1["id"])["pay_type"] == "salary" and tm._get(w1["id"])["salary"] == 15000.0
_pr = tm.data["payroll"]
assert _pr["months_ago"] == 0 and "rows" in _pr and _pr["currency"]
_prows = {r["id"]: r for r in _pr["rows"]}
assert _prows[w1["id"]]["pay_type"] == "salary" and _prows[w1["id"]]["gross"] == 15000.0
assert _prows[w2["id"]]["pay_type"] == "hourly" and _prows[w2["id"]]["rate"] == 90.0
_last = tm.payroll(1)
assert _last["months_ago"] == 1 and _last["label"] != _pr["label"]

# reports: the three period generators (energy / team / occupancy) produce real PDF + CSV files and library rows
import os as _os
_rep_tmp = tempfile.mkdtemp()
dt_mod.DEFAULT_TIME_ZONE = ZoneInfo("Africa/Johannesburg")
sys.modules["homeassistant.util.dt"].__dict__.update(vars(dt_mod))   # keep the submodule copy in step with dt_mod
hass.config.path = lambda *p: _os.path.join(_rep_tmp, *p)
hass.async_create_task = lambda c: c.close() if asyncio.iscoroutine(c) else None   # don't nest asyncio.run
reports_ha = load("reports_ha")
_rep_entry = types.SimpleNamespace(entry_id="h", title="Green Acres",
                                   options={"tariff_elec_c_kwh": 285, "tariff_water_kl": 18.5}, data={})
_rep_hub = types.SimpleNamespace(entry_id="h", title="Green Acres", team=tm, compliance=None)
rmgr = reports_ha.ReportsManager(hass, _rep_entry, _rep_hub)
asyncio.run(rmgr.async_start())
# every type is advertised as ready (no "soon" left)
assert all(t["status"] == "ready" for t in rmgr.types()), [t for t in rmgr.types() if t["status"] != "ready"]
# team report: real worker data from the live team manager, as PDF and payroll CSV
_rt_team = asyncio.run(rmgr.async_generate("team", period="month", fmt="pdf"))
assert _rt_team["ok"] and open(_rt_team["record"]["path"], "rb").read(5) == b"%PDF-", _rt_team
_rt_team_csv = asyncio.run(rmgr.async_generate("team", period="month", fmt="csv"))
assert _rt_team_csv["ok"] and open(_rt_team_csv["record"]["path"], "rb").read().startswith(b"\xef\xbb\xbfWorker"), _rt_team_csv
# energy + occupancy: run over real devices (consumption/utilisation dashed without a recorder) → valid PDF + CSV
for _t in ("energy", "occupancy"):
    _rp = asyncio.run(rmgr.async_generate(_t, period="month", fmt="pdf"))
    assert _rp["ok"] and open(_rp["record"]["path"], "rb").read(5) == b"%PDF-", (_t, _rp)
    _rc = asyncio.run(rmgr.async_generate(_t, period="week", fmt="csv"))
    assert _rc["ok"] and _os.path.getsize(_rc["record"]["path"]) > 0, (_t, _rc)
assert len(rmgr.recent()) >= 6 and {r["type"] for r in rmgr.recent()} >= {"energy", "team", "occupancy"}
# a report with no team set up is refused, not a crash
_rep_hub.team = types.SimpleNamespace(workers=[])
assert asyncio.run(rmgr.async_generate("team", period="month"))["ok"] is False
_rep_hub.team = tm
print("reports energy/team/occupancy ok")

# ---------------- coop controller: reads sensors, switches the lights / heater relays on the gateway ----------------
coop_ha = load("coop_ha")
_coop_states = {}
_coop_calls = []
_coop_hass = types.SimpleNamespace(
    states=types.SimpleNamespace(get=lambda eid: _coop_states.get(eid)),
    services=types.SimpleNamespace(async_call=lambda d, s, data, blocking=False: _coop_calls.append((d, s, data["entity_id"]))),
    config_entries=types.SimpleNamespace(async_update_entry=lambda e, options: setattr(e, "options", options)),
    async_create_task=lambda c: c.close() if asyncio.iscoroutine(c) else None)
def _cstate(eid, state, age_s=10):
    _coop_states[eid] = types.SimpleNamespace(entity_id=eid, state=str(state), attributes={},
                                              last_updated=types.SimpleNamespace(timestamp=lambda a=age_s: time.time() - a))
_cstate("switch.lights", "off"); _cstate("switch.heater", "off")
_cstate("sensor.coop_lux", 8); _cstate("sensor.coop_temp", 5)
_cstate("switch.fan", "off"); _cstate("sensor.coop_co2", 3200)
_coop_entry = types.SimpleNamespace(entry_id="h", title="Green Acres", runtime_data=None, options={"coop_control": {"rules": [
    {"id": "lights", "name": "Lights", "metric": "light", "mode": "below", "relay": "switch.lights",
     "sensor": "sensor.coop_lux", "on_value": 15, "off_value": 40, "start_hour": 0, "end_hour": 24, "enabled": True},
    {"id": "heater", "name": "Heater", "metric": "temperature", "mode": "below", "relay": "switch.heater",
     "sensor": "sensor.coop_temp", "on_value": 8, "off_value": 12, "enabled": True},
    {"id": "fan_co2", "name": "Extractor CO₂", "metric": "co2", "mode": "above", "relay": "switch.fan",
     "sensor": "sensor.coop_co2", "on_value": 3000, "off_value": 2500, "enabled": True},
    {"id": "fan_heat", "name": "Extractor heat", "metric": "temperature", "mode": "above", "relay": "switch.fan",
     "sensor": "sensor.coop_temp", "on_value": 28, "off_value": 26, "enabled": True}]}})
_coop = coop_ha.CoopManager(_coop_hass, _coop_entry, None)
# dark (8 lx) → lights on; cold (5 °C) → heater on; CO₂ 3200 ≥ 3000 → extractor fan on
asyncio.run(_coop._async_tick())
for want in (("switch", "turn_on", "switch.lights"), ("switch", "turn_on", "switch.heater"), ("switch", "turn_on", "switch.fan")):
    assert want in _coop_calls, (want, _coop_calls)
_rules = {r["id"]: r for r in _coop.data["rules"]}
assert _rules["fan_co2"]["active"] is True and _rules["fan_heat"]["active"] is False     # fan on from CO₂, not heat
# clear CO₂ and warm/bright: lights off, heater off, and the shared fan relay off (neither fan rule active)
_coop_calls.clear(); _cstate("switch.lights", "on"); _cstate("switch.heater", "on"); _cstate("switch.fan", "on")
_cstate("sensor.coop_lux", 80); _cstate("sensor.coop_temp", 15); _cstate("sensor.coop_co2", 2200)
asyncio.run(_coop._async_tick())
for want in (("switch", "turn_off", "switch.lights"), ("switch", "turn_off", "switch.heater"), ("switch", "turn_off", "switch.fan")):
    assert want in _coop_calls, (want, _coop_calls)
# a stale probe (3 h) turns the heater off for safety even if the last reading was cold
_coop_calls.clear(); _cstate("switch.heater", "on"); _cstate("sensor.coop_temp", 5, age_s=3 * 3600)
asyncio.run(_coop._async_tick())
assert ("switch", "turn_off", "switch.heater") in _coop_calls
assert "safety" in {r["id"]: r["reason"] for r in _coop.data["rules"]}["heater"]
print("coop controller ok")

# v0.99: clock-on-behalf is recorded and flagged; a self clock-in is not
rb = tm.clock(w2["id"], "in", lat=-33.9003, lon=18.4002, by="Juan", note="forgot phone")
assert rb["self"] is False and rb["by"] == "Juan"
assert tm.events[-1]["self"] is False and tm.events[-1]["by"] == "Juan" and tm.events[-1]["note"] == "forgot phone"
rs = tm.clock("John Mokoena", "in", lat=-33.9003, lon=18.4002, by="John Mokoena")
assert rs["self"] is True and tm.data["on_behalf_today"] >= 1

# shifts → the clock-in carries minutes-late and the roster surfaces it (0 if on time; wall-clock independent)
w3 = tm.add_worker("Early Riser", shift_start="06:00", shift_end="14:00")
rl = tm.clock(w3["id"], "in", lat=-33.9003, lon=18.4002)
assert isinstance(rl["late_min"], int) and tm.events[-1]["late_min"] == rl["late_min"]
_r3 = {r["id"]: r for r in tm.data["workers"]}[w3["id"]]
assert _r3["late_today"] == rl["late_min"]
# a worker with no shift set gets no lateness number
assert tm.clock(w2["id"], "in", lat=-33.9003, lon=18.4002)["late_min"] is None

# leave: marking a day keeps it from being an unexplained absence; it's counted and persisted
_today = __import__("datetime").datetime.now().strftime("%Y-%m-%d")
tm.add_leave(w2["id"], _today, kind="sick", note="flu")
assert any(lv["worker"] == w2["id"] and lv["kind"] == "sick" for lv in tm.leave)
_pr2 = tm.payroll(0)
_r2 = {r["id"]: r for r in _pr2["rows"]}[w2["id"]]
assert _r2["leave_days"] == 1
tm.remove_leave(w2["id"], _today)
assert not any(lv["worker"] == w2["id"] for lv in tm.leave)

# export: a CSV with a header + total line and a sensible filename
_exp = tm.export_csv(0)
assert _exp["csv"].startswith("Worker,Role") and "TOTAL" in _exp["csv"] and _exp["filename"].endswith(".csv")

# the clock_in service now accepts a 'by' actor (clock-on-behalf from an automation)
asyncio.run(registered["clock_in"](types.SimpleNamespace(data={"worker": "Anna Theron", "latitude": -33.9001, "longitude": 18.4001, "by": "Supervisor"})))
assert tm.events[-1]["by"] == "Supervisor" and tm.events[-1]["self"] is False
print("team ok")

# ---------------- 0.36: power in W, cold storage views, corrective actions, compliance reports ----------------
e_w, rt = make_with("24e124746e359614", "CT103", {"mains_voltage": 230, "power_factor": 0.9}, title="Pump W")
send("24e124746e359614", base64.b64decode("A5cWiA4ABJhWAQlniwE="))           # 3.42 A
assert rt.values["power"] == round(3.42 * 230 * 0.9) and rt.values["apparent_power"] == round(3.42 * 230), rt.values
spec = {s.key: s for s in models.entity_specs("CT103")}
assert spec["power"].unit == "W" and spec["power"].device_class == "power" and spec["apparent_power"].name == "Apparent power"

fr = e_f.runtime_data
keys = {s.key: s for s in fr.extra_specs()}
assert keys["corrective_action"].platform == "text" and "temp_in_range_7d" in keys
txt = load("text")
ent = txt.CorrectiveActionText(fr, keys["corrective_action"])
class _U: name = "Juan"
async def _gu(uid): return _U()
ent.hass = types.SimpleNamespace(auth=types.SimpleNamespace(async_get_user=_gu))
ent._context = types.SimpleNamespace(user_id="u1")
asyncio.run(ent.async_set_value("Door seal replaced, product moved"))
assert fr.meta["_service_log"][-1]["kind"] == "corrective_action" and fr.meta["_service_log"][-1]["by"] == "Juan"
assert fr.values["corrective_action"] == "Door seal replaced, product moved"
assert isinstance(fr.values["temp_in_range_7d"], (int, float)) or fr.values["temp_in_range_7d"] is None

dl = load("dashboard_live")
eid = lambda plat, uid: f"{plat}.{uid}"
hubobj = types.SimpleNamespace(entry=types.SimpleNamespace(entry_id="hubX", title="Site"))
# cold storage is now a single bundled page (coldchain-band, units table, trends, probes, compressors, compliance)
# built from self-discovering widgets — no generated Units / Trends tabs. with_live_view leaves the bundled config.
assert "cold_chain.yaml" not in dl.VIEWS
cfg = dl.with_live_view("cold_chain.yaml", {"views": [{"title": "Overview", "path": "cold-chain"}]}, eid, [fr], [hubobj])
assert [v["title"] for v in cfg["views"]] == ["Overview"]                      # the bundled single page is used as-is

# compliance manager end to end with a stubbed recorder
import tempfile, time as _time
from zoneinfo import ZoneInfo as _ZI
TZ = _ZI("Africa/Johannesburg")
NOW = datetime(2026, 10, 19, 6, 5, tzinfo=TZ)                     # Monday morning
import os
dtu = sys.modules["homeassistant.util.dt"]; sys.modules["homeassistant.util"].dt = dtu
dtu.now = lambda: NOW; dtu.as_local = lambda d: d.astimezone(TZ); dtu.parse_datetime = datetime.fromisoformat
wk0 = datetime(2026, 10, 12, tzinfo=TZ).timestamp()
class _S:
    def __init__(self, ts, st): self.last_updated = datetime.fromtimestamp(ts, timezone.utc); self.state = st
def _changes(hass, start, end, eid, **kw):
    if eid.endswith("_temperature"):
        return {eid: [_S(wk0 - 600 + i * 600, str(3.0 if not 1000 < i < 1010 else 9.0)) for i in range(7 * 144 + 2)]}
    return {eid: []}
class _Inst:
    async def async_add_executor_job(self, f, *a): return f(*a)
mod("homeassistant.components.recorder", get_instance=lambda h: _Inst(),
    history=types.SimpleNamespace(state_changes_during_period=_changes))
mod("homeassistant.components.recorder.statistics", statistics_during_period=lambda *a: {})
mod("homeassistant.helpers.entity_registry", async_get=lambda h: _EntReg())
NOTES, CALLS, FIRED2 = [], [], []
mod("homeassistant.components.persistent_notification", async_create=lambda h, m, title=None, notification_id=None: NOTES.append((title, m)))
sys.modules["homeassistant.components"].persistent_notification = sys.modules["homeassistant.components.persistent_notification"]
sys.modules["homeassistant.helpers.event"].async_track_time_change = lambda h, f, **kw: (lambda: None)
async def _call(domain, name, data, blocking=False): CALLS.append((domain, name, data))
tmp = tempfile.mkdtemp()
bld = load("building")
# sidebar branding: site_info exposes the sidebar title (custom → company → "" when off)
_si_cfg = types.SimpleNamespace(location_name="Home", country="ZA", time_zone="Africa/Johannesburg",
                                latitude=0, longitude=0)
_si_hass = types.SimpleNamespace(config=_si_cfg, states=types.SimpleNamespace(get=lambda e: None))
_mk = lambda opts: types.SimpleNamespace(title="Water", options=opts)
assert bld.site_info(_si_hass, _mk({"site_company": "Green Acres"}))["sidebar_title"] == "Green Acres"
assert bld.site_info(_si_hass, _mk({}))["sidebar_title"] == "Home"                       # falls back to HA name
assert bld.site_info(_si_hass, _mk({"brand_sidebar": False}))["sidebar_title"] == ""       # off → leave default
assert bld.site_info(_si_hass, _mk({"sidebar_title": "Farm HQ"}))["sidebar_title"] == "Farm HQ"
bld.site_info = lambda h, e: {"company": "Korb Farms", "site": "Packhouse"}
hub_e = types.SimpleNamespace(entry_id="hubX", title="Site", options={"compliance_notify": "smtp_haccp"})
hass_c = types.SimpleNamespace(
    config=types.SimpleNamespace(time_zone="Africa/Johannesburg", path=lambda *p: os.path.join(tmp, *p)),
    config_entries=types.SimpleNamespace(async_entries=lambda d: [e_f]),
    services=types.SimpleNamespace(has_service=lambda d, n: n == "smtp_haccp", async_call=_call),
    bus=types.SimpleNamespace(async_fire=lambda ev, d: FIRED2.append((ev, d))),
    async_add_executor_job=lambda f, *a: asyncio.sleep(0, f(*a)))
cha = load("compliance_ha")
assert cha.notify_services("smtp_a, notify.b") == ["notify.smtp_a", "notify.b"]
assert [u["temp"] for u in cha.cold_units(hass_c)] == ["sensor.0000000000f00001_temperature"]
mgr = cha.ComplianceManager(hass_c, hub_e)
out = asyncio.run(mgr.async_create("week"))
r = out["reports"][0]
assert r["unit"] == "Fridge 3" and r["status"] in ("deviations", "not_compliant") and r["excursions"] == 1, r
assert r["max"] == 9.0 and r["url"].startswith("/local/milesight/compliance/2026/fridge-3-week-20261012-") and r["coverage"] > 99
assert open(r["path"], "rb").read(5) == b"%PDF-"
assert CALLS and CALLS[0][:2] == ("notify", "smtp_haccp") and CALLS[0][2]["data"]["images"] == [r["path"]]
assert out["sent_to"] == ["notify.smtp_haccp"] and NOTES and FIRED2[-1][0] == "milesight_lorawan_compliance_report"
assert mgr.reports()[0]["unit"] == "Fridge 3" and "path" not in mgr.reports()[0]
# the scheduled run on Monday makes it once
asyncio.run(mgr._run_period("week", NOW)); n1 = len(mgr.data["reports"])
asyncio.run(mgr._run_period("week", NOW)); assert len(mgr.data["reports"]) == n1
print("compliance ok")


# ---------------- 0.37: gateway discovery (network / first packet / QR) ----------------
assert GW_FLOWS and GW_FLOWS[0]["gateway_id"] == "24e124fffef00001" and GW_FLOWS[0]["hub_entry_id"] == "h", GW_FLOWS[:2]
lns_offer = [f for f in GW_FLOWS if f["gateway_id"] == "24e124fffefa2994"]
assert lns_offer and lns_offer[0]["ip"] == "192.168.1.20" and lns_offer[0]["hub_entry_id"] == "hl"
assert "packet forwarder" in lns_offer[0]["connection"]
# a gateway that already sends: naming it adopts it at once and closes its discovery card
OPEN_FLOWS.append({"flow_id": "f1", "context": {"unique_id": "gateway:24e124fffefa2994"}})
dreg_calls = []
sys.modules["homeassistant.helpers.device_registry"].async_get = lambda h: types.SimpleNamespace(
    async_get_device=lambda identifiers: types.SimpleNamespace(id="d1", name_by_user=None, area_id=None),
    async_update_device=lambda i, **kw: dreg_calls.append(kw))
sys.modules.setdefault("homeassistant.helpers.area_registry", mod("homeassistant.helpers.area_registry"))
sys.modules["homeassistant.helpers.area_registry"].async_get = lambda h: types.SimpleNamespace(
    async_get_or_create=lambda n: types.SimpleNamespace(id="area_" + n.lower().replace(" ", "_")))
assert hbl.expect_gateway("24e124fffefa2994", {"name": "Pump house gateway", "area": "Pump house"}) == "connected"
g = hbl.stats.gateways["24e124fffefa2994"]
assert g["approved"] and g["name"] == "Pump house gateway" and g["area"] == "Pump house" and "f1" in ABORTED
assert dreg_calls[-1] == {"name": "Pump house gateway", "area_id": "area_pump_house", "configuration_url": "http://192.168.1.20"}, dreg_calls
assert hbl.gateway_known("24e124fffefa2994")
# a gateway announced by DHCP / QR before it sends: adopted from its first packet, by EUI or by IP
n = len(GW_FLOWS)
assert hbl.expect_gateway("24e124fffe000777", {"name": "Barn", "area": "Barn", "ip": "192.168.1.77"}) == "waiting"
assert hbl.gateway_known("24e124fffe000777") and "24e124fffe000777" in hbl.stats.to_dict()["expected"]
NOTES_GW = []
sys.modules["homeassistant.components.persistent_notification"].async_create = lambda h, m, title=None, notification_id=None: NOTES_GW.append((title, m))
hbl.lns.datagram_received(b"\x02\x00\x01\x02" + bytes.fromhex("24e124fffe000778"), ("192.168.1.77", 41000))  # Wi-Fi EUI
g2 = hbl.stats.gateways["24e124fffe000778"]
assert g2["approved"] and g2["name"] == "Barn" and g2["ip"] == "192.168.1.77" and len(GW_FLOWS) == n, GW_FLOWS[n:]
assert not hbl.stats.expected and NOTES_GW and "Barn" in NOTES_GW[-1][1]
assert any(e == "milesight_lorawan_gateway_connected" for e, d in fired)
gwmod = load("gateway")
info = gwmod._gw_device(hub_lns_entry, "24e124fffe000778", g2)
assert info["suggested_area"] == "Barn" and info["configuration_url"] == "http://192.168.1.77"
# an unknown gateway is offered once
hbl.lns.datagram_received(b"\x02\x00\x01\x02" + bytes.fromhex("24e124fffe000999"), ("192.168.1.99", 41000))
hbl.lns.datagram_received(b"\x02\x00\x01\x02" + bytes.fromhex("24e124fffe000999"), ("192.168.1.99", 41000))
assert [f["gateway_id"] for f in GW_FLOWS[n:]] == ["24e124fffe000999"]
# pending gateways from the set-up flow are expected after a restart
hub_new = types.SimpleNamespace(data={"entry_type": "hub", "topic": ""}, entry_id="hn", title="Network",
                                options={"lns_enabled": False, "pending_gateways": {"24e124fffe0000aa": {"name": "Shed"}}})
hn = hub.Hub(hass, hub_new)
async def _st():
    hn.stats = hub.GatewayStats() if hasattr(hub, "GatewayStats") else hn.stats
    for eui, info in hub_new.options["pending_gateways"].items():
        if not hn.gateway_known(eui): hn.stats.expected[eui] = dict(info)
asyncio.run(_st())
assert hn.stats.expected == {"24e124fffe0000aa": {"name": "Shed"}}
# how gateways connect: MQTT uplinks (gateway network server) and Semtech packets (built-in network server)
gwm = hb.stats.gateways["24e124fffef00001"]
assert gwm["conn"] == ["embedded"] and gwm["found"] == "mqtt", gwm
assert hbl.stats.gateways["24e124fffefa2994"]["conn"] == ["built-in"]
hub_lns_entry.runtime_data = hbl
conn = gwmod.GatewaySensor(hass, hub_lns_entry, "24e124fffe000778", "connection")
assert conn.native_value == "Semtech UDP · Home Assistant network server"
assert conn.extra_state_attributes["found_via"] == "Semtech UDP · first packet (192.168.1.77)" and conn.extra_state_attributes["web_page"] == "http://192.168.1.77"
assert gwmod._gw_device(hub_lns_entry, "24e124fffe000778", g2)["model"] == "LoRaWAN gateway · Semtech UDP"
# network scan: a known gateway gets its address, an unknown Milesight one is offered
import builtins
_open = builtins.open
ARP = ("IP address HW type Flags HW address Mask Device\n"
       "192.168.1.50 0x1 0x2 24:e1:24:f0:00:01 * eth0\n192.168.1.88 0x1 0x2 24:e1:24:00:00:88 * eth0\n"
       "192.168.1.1 0x1 0x2 aa:bb:cc:dd:ee:ff * eth0\n")
class _F:
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def read(self): return ARP
builtins.open = lambda f, *a, **k: _F() if f == "/proc/net/arp" else _open(f, *a, **k)
async def _exec(f, *a): return f(*a)
hass.async_add_executor_job = _exec
n = len(GW_FLOWS)
try:
    out = asyncio.run(hb.async_scan_lan(prime=False))
finally:
    builtins.open = _open
assert out == {"known": ["24e124fffef00001"], "offered": ["24e124fffe000088"]}, out
assert hb.stats.gateways["24e124fffef00001"]["ip"] == "192.168.1.50"
assert GW_FLOWS[n:][-1:] == [{"lan": True, "mac": "24:e1:24:00:00:88", "ip": "192.168.1.88", "hub_entry_id": "h"}], GW_FLOWS[n:]
# forget a gateway: it is removed from stats, expected and the device registry, so it can be found again
rm_dev=[]
sys.modules["homeassistant.helpers.device_registry"].async_get = lambda h: types.SimpleNamespace(
    async_get_device=lambda identifiers: types.SimpleNamespace(id="gwdev1"),
    async_remove_device=lambda i: rm_dev.append(i))
assert hbl.gateway_known("24e124fffefa2994")
assert hbl.forget_gateway("24E124FFFEFA2994") is True
assert not hbl.gateway_known("24e124fffefa2994") and "24e124fffefa2994" not in hbl.stats.gateways and "gwdev1" in rm_dev
assert hbl.forget_gateway("24e124fffe999999") is False
# an announced-but-not-heard gateway is forgettable too
hbl.stats.expected["24e124fffe0000bb"] = {"name": "x"}
assert hbl.forget_gateway("24e124fffe0000bb") is True and "24e124fffe0000bb" not in hbl.stats.expected
print("gateway discovery ok")

# ---- team chat: 2-way phone reply + @mention targeting ----
msg_mod = load("messaging")
CHATCALLS = []
class _ChatSvc:
    async def async_call(self, domain, service, data, blocking=False): CHATCALLS.append((service, data))
    def async_services(self): return {"notify": {"mobile_app_piet": None, "mobile_app_anna": None}}
_PEND = []
def _chat_task(c):
    if asyncio.iscoroutine(c): _PEND.append(c)
def _drain():
    while _PEND: asyncio.run(_PEND.pop(0))
async def _getuser(uid): return types.SimpleNamespace(name="Piet Botha") if uid == "upiet" else None
_cperson = types.SimpleNamespace(name="Nomsa Dlamini",
    attributes={"friendly_name": "Nomsa Dlamini", "user_id": "unomsa"})
chat_hass = types.SimpleNamespace(
    config=types.SimpleNamespace(path=lambda *p: "/tmp/" + "/".join(p)),
    states=types.SimpleNamespace(async_all=lambda d=None: [_cperson] if d == "person" else []),
    services=_ChatSvc(), auth=types.SimpleNamespace(async_get_user=_getuser),
    async_add_executor_job=lambda fn, *a: _getuser, async_create_task=_chat_task)
_cteam = types.SimpleNamespace(workers=[{"name": "Piet Botha"}, {"name": "Anna Smit"}],
                               data={"workers": [{"name": "Piet Botha"}, {"name": "Anna Smit"}]})
_crt = types.SimpleNamespace(team=_cteam,
                             alerts=types.SimpleNamespace(cfg=types.SimpleNamespace(
                                 primary=["notify.mobile_app_piet"], rota=[], backup=["notify.mobile_app_anna"])))
_centry = types.SimpleNamespace(entry_id="chat1", runtime_data=_crt)
mgrc = msg_mod.MessagingManager(chat_hass, _centry)
asyncio.run(mgrc.async_load())
# a broadcast pushes every phone with an actionable text-reply carrying the channel + hub for routing back
mgrc.post("site", "fridge down", author="Juan", user_id="ujuan", push=True); _drain()
assert {s for s, _ in CHATCALLS} == {"mobile_app_piet", "mobile_app_anna"}, CHATCALLS
_d0 = CHATCALLS[0][1]["data"]
assert _d0["chat_channel"] == "site" and _d0["chat_hub"] == "chat1"
assert _d0["url"] == "/milesight-chat?channel=site" and _d0["clickAction"] == _d0["url"]   # tap deep-links to the channel
assert _d0["actions"][0]["action"] == "MLW_CHAT_REPLY" and _d0["actions"][0]["behavior"] == "textInput"
# an @mention pings just that worker's phone even with the broadcast toggle off
CHATCALLS.clear()
mgrc.post("site", "can you check @Piet?", author="Juan", user_id="ujuan", push=False); _drain()
assert [s for s, _ in CHATCALLS] == ["mobile_app_piet"], CHATCALLS
# a reply typed on the phone lands back in its channel as that user, marked as a phone reply
CHATCALLS.clear(); _before = len(mgrc.messages.get("site", []))
mgrc.on_mobile_action(types.SimpleNamespace(
    data={"action": "MLW_CHAT_REPLY", "chat_channel": "site", "chat_hub": "chat1", "reply_text": "on my way"},
    context=types.SimpleNamespace(user_id="upiet"))); _drain()
_last = mgrc.messages["site"][-1]
assert len(mgrc.messages["site"]) == _before + 1
assert _last["text"] == "on my way" and _last["author"] == "Piet Botha" and _last["via"] == "phone"
# a reply for another hub, or a non-chat action, is ignored
_n = len(mgrc.messages["site"])
mgrc.on_mobile_action(types.SimpleNamespace(
    data={"action": "MLW_CHAT_REPLY", "chat_channel": "site", "chat_hub": "other", "reply_text": "nope"},
    context=None)); _drain()
mgrc.on_mobile_action(types.SimpleNamespace(data={"action": "MSL_ACK_x"}, context=None)); _drain()
assert len(mgrc.messages["site"]) == _n
print("team chat 2-way push ok")

# ---- team chat: presence, typing, channel management ----
from milesight_lorawan.messaging import SIGNAL_CHAT as _SIG_CHAT
CHATEVENTS = []
dispatcher_connect(chat_hass, _SIG_CHAT.format("chat1"), lambda d=None: CHATEVENTS.append(d))
_cteam.data = {"workers": [{"name": "Piet Botha", "on_site": True}, {"name": "Anna Smit", "on_site": False}]}
# presence: joining dispatches a presence event; roster carries online + clocked-in; a guest (non-worker) shows too
mgrc.presence_add("ujuan", "Juan"); _drain()
assert any(isinstance(d, dict) and d.get("presence") for d in CHATEVENTS)
snap = mgrc.snapshot("ujuan", "site", is_admin=True)
_rb = {r["name"]: r for r in snap["roster"]}
assert _rb["Piet Botha"]["clocked_in"] is True and _rb["Piet Botha"]["online"] is False
assert _rb["Juan"]["online"] is True and _rb["Juan"].get("guest") is True
assert any(o["user_id"] == "ujuan" for o in snap["online"]) and snap["can_manage"] is True
# a second open view keeps the user online until the last one closes
mgrc.presence_add("ujuan", "Juan"); mgrc.presence_drop("ujuan")
assert any(o["user_id"] == "ujuan" for o in mgrc.online_list())
mgrc.presence_drop("ujuan"); assert not mgrc.online_list()
# typing: dispatched for a known channel, ignored for an unknown one
CHATEVENTS.clear()
mgrc.typing("ujuan", "Juan", "site")
assert CHATEVENTS[-1]["typing"]["channel"] == "site" and CHATEVENTS[-1]["typing"]["name"] == "Juan"
_n = len(CHATEVENTS); mgrc.typing("ujuan", "Juan", "ghost"); assert len(CHATEVENTS) == _n
# channel management: create (slugged + unique), rename, archive (admin-only visibility), device channel
c = mgrc.create_channel("Night shift")
assert c["id"] == "topic:night-shift" and c["kind"] == "topic"
assert mgrc.create_channel("Night shift")["id"] == "topic:night-shift-2"
assert mgrc.rename_channel(c["id"], "Nights")["title"] == "Nights"
mgrc.archive_channel(c["id"], True)
assert any(ch.get("archived") for ch in mgrc.snapshot("ujuan", is_admin=True)["channels"])
assert all(ch["id"] != c["id"] for ch in mgrc.snapshot("ujuan", is_admin=False)["channels"])
assert mgrc.archive_channel("alerts", True) is None and mgrc.archive_channel("jobs", True) is None
assert mgrc.archive_channel(c["id"], False)["id"] == c["id"]
dc = mgrc.ensure_device_channel("devA", "Borehole 2 pump")
assert dc["id"] == "dev:devA" and dc["kind"] == "device" and dc["meta"]["device_id"] == "devA"
assert mgrc.ensure_device_channel("devA", "Borehole 2 pump")["id"] == "dev:devA"
# persistence: created / device / renamed channels are saved; a pristine built-in is not
_pc = {x["id"] for x in mgrc._persist_channels()}
assert "topic:night-shift" in _pc and "dev:devA" in _pc and "site" not in _pc
mgrc.rename_channel("washroom", "Restrooms")
assert "washroom" in {x["id"] for x in mgrc._persist_channels()}
print("team chat presence/channels ok")

# ---- team chat: direct messages (1:1) + privacy ----
mc = msg_mod.mc
CHATCALLS.clear()
# a DM id is a stable sorted pair; create it once
d = mgrc.dm_channel("ujuan", "Juan", mc.user_token("uriaan"), "Riaan")
assert d["kind"] == "dm" and d["id"] == mc.dm_id(mc.user_token("ujuan"), mc.user_token("uriaan"))
assert mgrc.dm_channel("uriaan", "Riaan", mc.user_token("ujuan"), "Juan")["id"] == d["id"]   # same convo from the other side
# access is limited to the two participants
assert mgrc.can_access("ujuan", "Juan", d["id"]) and mgrc.can_access("uriaan", "Riaan", d["id"])
assert not mgrc.can_access("upiet", "Piet Botha", d["id"])
# each participant sees the OTHER person as the title; an outsider doesn't see the DM at all
_sj = mgrc.snapshot("ujuan"); assert any(x["id"] == d["id"] and x["title"] == "Riaan" for x in _sj["dms"])
_sr = mgrc.snapshot("uriaan"); assert any(x["id"] == d["id"] and x["title"] == "Juan" for x in _sr["dms"])
assert all(x["id"] != d["id"] for x in mgrc.snapshot("upiet")["dms"])
# DMs never appear in the shared 'channels' list
assert all(not mc.is_dm(c["id"]) for c in _sj["channels"])
# the people picker offers workers + known users, never yourself
_ppl = {p["token"]: p for p in _sj["people"]}
assert mc.user_token("ujuan") not in _ppl and any(p["kind"] == "worker" for p in _ppl.values())
# a DM to a worker pushes only that peer's phone — never a team-wide broadcast
_dw = mgrc.dm_channel("ujuan", "Juan", mc.worker_token("Piet Botha"), "Piet Botha")
CHATCALLS.clear()
mgrc.post(_dw["id"], "you around?", author="Juan", user_id="ujuan", push=True); _drain()
assert [s for s, _ in CHATCALLS] == ["mobile_app_piet"], CHATCALLS
# a DM persists across restarts
assert d["id"] in {c["id"] for c in mgrc._persist_channels()}
print("team chat direct messages ok")

# ---- team chat: edit / delete ----
_ma = mgrc.post("site", "frist draft", author="Juan", user_id="ujuan")
CHATEVENTS.clear()
_ed = mgrc.edit_message("site", _ma["id"], "first draft", user_id="ujuan")
assert _ed["text"] == "first draft" and _ed.get("edited") and any(isinstance(d, dict) and d.get("edit") for d in CHATEVENTS)
assert mgrc.edit_message("site", _ma["id"], "hijack", user_id="usomeone") is None    # only the author edits
assert mgrc.edit_message("site", _ma["id"], "   ", user_id="ujuan") is None           # empty edit is rejected
CHATEVENTS.clear()
assert mgrc.delete_message("site", _ma["id"], user_id="ujuan") == {"id": _ma["id"]}    # author deletes own
assert all(m["id"] != _ma["id"] for m in mgrc.messages.get("site", []))
assert any(isinstance(d, dict) and d.get("delete") for d in CHATEVENTS)
_mb = mgrc.post("site", "from piet", author="Piet Botha", user_id="upiet")
assert mgrc.delete_message("site", _mb["id"], user_id="ujuan") is None                 # not yours, not admin
assert mgrc.delete_message("site", _mb["id"], user_id="ujuan", is_admin=True) == {"id": _mb["id"]}   # admin can
print("team chat edit/delete ok")

# ---- team chat: posting "as" a worker keeps your identity, marks the message, and left-aligns in the UI ----
mgrc.post("site", "as myself", author="Juan", user_id="ujuan")
assert mgrc.users.get("ujuan") == "Juan"
_aw = mgrc.post("site", "on behalf", author="Riaan du Plessis", user_id="ujuan", as_worker="Riaan du Plessis")
assert _aw["as_worker"] == "Riaan du Plessis" and _aw["user_id"] == "ujuan"
assert mgrc.users.get("ujuan") == "Juan"                        # the worker name did NOT overwrite the real name
assert mgrc.edit_message("site", _aw["id"], "fixed", user_id="ujuan")["text"] == "fixed"   # still editable by me
_snap = mgrc.snapshot("ujuan")
assert _snap.get("me") == "ujuan" and _snap.get("me_name") == "Juan"
# the DM people picker surfaces every HA user (person entity), not only Team workers
assert any(p["name"] == "Nomsa Dlamini" and p["kind"] == "user" for p in mgrc.people("ujuan"))
print("team chat post-as-worker ok")

# ---- team chat: job assignment posts a rich card into the Jobs channel ----
CHATEVENTS.clear()
mgrc.on_job_assigned({"id": "j7", "title": "Swap filter", "priority": "warn", "device": "AM307", "area": "Office", "assignee": "Piet Botha"})
_jm = mgrc.messages["jobs"][-1]
assert _jm["kind"] == "sys" and _jm["job"]["id"] == "j7" and _jm["job"]["url"] == "/milesight-jobs?job=j7"
assert _jm["job"]["assignee"] == "Piet Botha" and "Piet Botha" in _jm["text"]
assert mc.preview_text(_jm) == _jm["text"]
assert mc.preview_text({"job": {"title": "Swap filter"}}) == "📋 Swap filter"   # text-less fallback
assert any(isinstance(d, dict) and (d.get("message") or {}).get("job") for d in CHATEVENTS)
print("team chat job assignment ok")

# ---- team chat: a job assignment also arrives as a private DM to the assignee ----
_bot = mc.user_token("jobs"); _tok = mgrc._assignee_token("Piet Botha")
_dmid = mc.dm_id(_bot, _tok)
assert _dmid in mgrc.channels and mgrc.messages.get(_dmid), _dmid
assert mgrc.messages[_dmid][-1]["job"]["id"] == "j7"
assert mgrc.can_access("upiet", "Piet Botha", _dmid)        # the assignee can read it
assert not mgrc.can_access("ujuan", "Juan", _dmid)          # no one else can
_sp = mgrc.snapshot("upiet")
assert any(x["id"] == _dmid and x["title"] == "Jobs" for x in _sp["dms"])   # shows as a DM from "Jobs"
print("team chat job DM ok")

# ---- TS302: a channel reconfigured from temperature to door clears the stale probe and shows the door ----
_e_ts, _rt_ts = make_with("00000000000ets302d", "TS302", {}, title="ColdRoom 1")
_rt_ts.handle_uplink(decoders.Uplink(deveui="00000000000ets302d", raw=bytes.fromhex("0175410367ec000467e6ff"), fport=85, fcnt=1))
_p = _rt_ts._temp_probe(_rt_ts.values)
assert [x["key"] for x in _p["probes"]] == ["temperature_1", "temperature_2"] and not _p["doors"], _p
# channel 2 is now wired as a door → the stale temperature_2 is dropped, the door shows open
_rt_ts.handle_uplink(decoders.Uplink(deveui="00000000000ets302d", raw=bytes.fromhex("0175410367ec00040001"), fport=85, fcnt=2))
assert "temperature_2" not in _rt_ts.raw
_p2 = _rt_ts._temp_probe(_rt_ts.values)
assert [x["key"] for x in _p2["probes"]] == ["temperature_1"], _p2
assert [d["key"] for d in _p2["doors"]] == ["magnet_status_2"] and _p2["doors"][0]["open"] is True
# the door/contact reader falls back to a TS302's per-channel contact
assert runtime._contact_of({"magnet_status_2": 1}) == 1 and runtime._contact_of({}) is None
assert runtime.BINARY_FEATURES["door"][0]({"magnet_status_2": 1}, {}) is True
print("ts302 door + stale-probe fix ok")

# ---- TS301 (single channel) + TS60x: the same temp/contact cleanup applies ----
_e_t301, _rt_t301 = make_with("00000000000ets301d", "TS301", {}, title="Cold room door")
_rt_t301.handle_uplink(decoders.Uplink(deveui="00000000000ets301d", raw=bytes.fromhex("01756403670a01"), fport=85, fcnt=1))
assert [x["key"] for x in _rt_t301._temp_probe(_rt_t301.values)["probes"]] == ["temperature"]
# the channel is rewired as a contact only → the stale temperature is dropped, the door shows open
_rt_t301.handle_uplink(decoders.Uplink(deveui="00000000000ets301d", raw=bytes.fromhex("017564030001"), fport=85, fcnt=2))
assert "temperature" not in _rt_t301.raw
_pt2 = _rt_t301._temp_probe(_rt_t301.values)
assert _pt2["probes"] == [] and [d["key"] for d in _pt2["doors"]] == ["magnet_status"] and _pt2["doors"][0]["open"] is True
# a TS60x whose probe disconnects stops showing the last temperature
_e_t60, _rt_t60 = make_with("00000000000ets601d", "TS601", {}, title="Pallet probe")
_rt_t60.raw["temperature"] = 4.6                         # a prior good reading
_rt_t60.handle_uplink(decoders.Uplink(deveui="00000000000ets601d", raw=bytes.fromhex("0c00"), fport=85, fcnt=3))  # probe disconnected
assert "temperature" not in _rt_t60.raw
print("ts301 + ts60x cleanup ok")

# ---- TS302 / EM300-MCS as a drinking trough: float switch (magnet) = empty/full, probe = water temp ----
_e_tr, _rt_tr = make_with("0000000000etrough", "TS302", {"purpose": "water_trough"}, title="Coop trough")
# channel 3 = temperature probe (water), channel 4 = magnet contact (float switch)
_rt_tr.handle_uplink(decoders.Uplink(deveui="0000000000etrough", raw=bytes.fromhex("0175410367ec00040001"), fport=85, fcnt=1))
_tr = _rt_tr.attrs.get("door_active")
assert _tr and _tr["milesight_role"] == "water_trough", _tr
assert _tr["water_temp"] is not None and _tr["empty"] in (True, False), _tr   # probe → water temp; magnet → empty/full
# EM300-MCS trough: no probe, so ambient temp + humidity instead of a water temp
_e_m, _rt_m = make_with("0000000000etroughm", "EM300-MCS", {"purpose": "water_trough"}, title="Paddock trough")
_rt_m.handle_uplink(decoders.Uplink(deveui="0000000000etroughm", raw=bytes.fromhex("0175410367ec000468600500ff"), fport=85, fcnt=1))
_trm = _rt_m.attrs.get("door_active")
assert _trm and _trm["water_temp"] is None and _trm["ambient_temp"] is not None, _trm
print("trough sensors ok")

# ---- Spaces now lists any occupancy / PIR device, not just the VS range ----
_e_w202, _rt_w202 = make_with("0000000000ews202x", "WS202", {}, title="Back corridor")
assert _rt_w202._space_applies()                          # a plain PIR / motion sensor
_rt_w202.handle_uplink(decoders.Uplink(deveui="0000000000ews202x", raw=bytes.fromhex("030001"), fport=85, fcnt=1))
_sp = _rt_w202.attrs.get("space")
assert _sp and _sp["milesight_role"] == "space" and _sp["occupied"] is True and _sp["motion_only"] is True, _sp
assert _sp["utilisation"] is None                         # motion-only → no usage stats
_e_w203, _rt_w203 = make_with("0000000000ews203x", "WS203", {}, title="Store room")
assert _rt_w203._space_applies()                          # a non-VS occupancy sensor
_rt_w203.handle_uplink(decoders.Uplink(deveui="0000000000ews203x", raw=bytes.fromhex("050001"), fport=85, fcnt=1))
_sp2 = _rt_w203.attrs.get("space")
assert _sp2 and _sp2["occupied"] is True and _sp2["motion_only"] is False, _sp2
print("spaces occupancy + motion ok")

# ---- VS132: cumulative in/out totals drive the day counter (periodic fields stay 0) ----
_e_vs, _rt_vs = make_with("00000000000evs132d", "VS132", {}, title="Front door")
# the user's real frame: totals 7 in / 5 out, periodic 0 / 0  (A9IHAAAABNIFAAAABcwAAAAA)
_f1 = bytes.fromhex("03d20700000004d20500000005cc00000000")
_rt_vs.handle_uplink(decoders.Uplink(deveui="00000000000evs132d", raw=_f1, fport=85, fcnt=1))
_v1 = _rt_vs.values
assert _v1.get("people_total_in") == 7 and _v1.get("people_total_out") == 5, _v1   # lifetime totals surfaced
assert _v1.get("people_in_today") == 0 and _v1.get("people_out_today") == 0        # first frame: baseline only
_pc1 = _rt_vs._people_counter(_v1)
assert _pc1 is not None and _pc1["total_in"] == 7 and _pc1["total_out"] == 5, _pc1  # card shows the device totals
# next frame: totals grew to 10 in / 6 out, periodic still 0 → the day counter picks up the deltas (+3 / +1)
_f2 = bytes.fromhex("03d20a00000004d20600000005cc00000000")
_rt_vs.handle_uplink(decoders.Uplink(deveui="00000000000evs132d", raw=_f2, fport=85, fcnt=2))
_v2 = _rt_vs.values
assert _v2.get("people_in_today") == 3 and _v2.get("people_out_today") == 1, _v2
assert _v2.get("people_total_in") == 10 and _v2.get("people_total_out") == 6
print("vs132 cumulative counter ok")

# ---- WS558: the switch panel surfaces the power metering (voltage / current / PF / energy), not just power ----
_e_ws, _rt_ws = make_with("00000000000ews558d", "WS558", {}, title="Open-plan lighting")
# metering frame: switch state (ch1/2 on) + voltage 245.6 V, power 420 W, PF 96 %, energy 0.502 kWh, current 1.82 A
_wsf = bytes.fromhex("0831000303749809" "0480a4010000" "058160" "0683f6010000" "07c91c07")
_rt_ws.handle_uplink(decoders.Uplink(deveui="00000000000ews558d", raw=_wsf, fport=85, fcnt=1))
_pan = _rt_ws._switch_panel(_rt_ws.values)
assert _pan is not None and _pan["metered"] is True, _pan
assert _pan["power"] == 420 and _pan["voltage"] == 245.6 and _pan["power_factor"] == 96, _pan
assert _pan["current"] == 1.82 and _pan["energy"] == 0.502, _pan
assert len(_pan["channels"]) == 8
# a non-metered wall switch exposes no metering strip
_e_w2, _rt_w2 = make_with("00000000000ews503d", "WS503", {}, title="Hall switch")
_rt_w2.handle_uplink(decoders.Uplink(deveui="00000000000ews503d", raw=bytes.fromhex("073e00ff2905"), fport=85, fcnt=1))
_pan2 = _rt_w2._switch_panel(_rt_w2.values)
assert _pan2 is not None and _pan2["metered"] is False and _pan2["voltage"] is None, _pan2
print("ws558 metering panel ok")

# ---- short-stay booking store: set / get / clear round-trip ----
_rent = load("rental")
_bs = _rent.BookingStore(hass)
asyncio.run(_bs.async_load())
assert _bs.all() == {} and _bs.get("The Cottage") is None
_b = asyncio.run(_bs.async_set("The Cottage", {"guests": 2, "arrival": "2026-11-14T15:02", "departure": "2026-11-16T10:00"}))
assert _b == {"guests": 2, "arrival": "2026-11-14T15:02", "departure": "2026-11-16T10:00"}
assert _bs.get("The Cottage") == _b and "The Cottage" in _bs.all()
assert asyncio.run(_bs.async_set("The Cottage", {"guests": 999})) is None   # invalid -> cleared
assert _bs.get("The Cottage") is None
assert asyncio.run(_bs.async_set_config("The Cottage", {"wifi_ssid": "Guest", "wifi_pass": "pw", "house_rules": "No smoking"})) == {"wifi_ssid": "Guest", "wifi_pass": "pw", "house_rules": "No smoking"}
assert _bs.get_config("The Cottage")["wifi_ssid"] == "Guest" and "The Cottage" in _bs.config_all()
assert asyncio.run(_bs.async_set("The Cottage", {"guests": 2})) == {"guests": 2}   # booking + config coexist
assert _bs.get("The Cottage") == {"guests": 2} and _bs.get_config("The Cottage")["wifi_ssid"] == "Guest"
# booking_for: a device in any area sees the combined "__site__" booking (so the guest name reaches the display)
asyncio.run(_bs.async_set("__site__", {"name": "Juan Korb", "guests": 2}))
assert _bs.booking_for("Some Area")["name"] == "Juan Korb"       # falls back to __site__
assert _bs.booking_for("The Cottage") == {"guests": 2}           # a per-area booking still wins
# generic per-display auto-switch store (keyed by DevEUI)
_DisplayAutoStore = importlib.import_module("milesight_lorawan.display_auto").DisplayAutoStore
_das = _DisplayAutoStore(hass)
asyncio.run(_das.async_load())
_ac = asyncio.run(_das.async_set("24e124000000aaaa", {"source": "sensor.co2", "threshold": 1000, "enabled": True}))
assert _ac["source"] == "sensor.co2" and _ac["threshold"] == 1000.0 and _ac["enabled"] == 1
assert _das.get("24e124000000aaaa")["direction"] == "above"
assert asyncio.run(_das.async_set("24e124000000aaaa", {})) is None and _das.get("24e124000000aaaa") is None
# uploaded DS3604 templates store (per device + slot): parse ToolBox JSON → geometry, round-trip, clear
_DS3604TemplateStore = importlib.import_module("milesight_lorawan.ds3604_tpl").DS3604TemplateStore
_tpl_raw = {"model": "DS3604",
            "text": [{"id": 0, "common": {"enable": True, "startx": 16, "starty": 44, "endx": 392, "endy": 92,
                                           "horizon_align": 0, "fg_color": 1, "bg_color": 0},
                      "specific": {"font_type": 5, "font_size": 32, "style": 0, "text": "Welcome, Guest!"}}],
            "qrcode": [{"id": 0, "common": {"enable": True, "startx": 280, "starty": 160, "endx": 380, "endy": 260,
                                            "fg_color": 1, "bg_color": 1}, "specific": {"content": "WIFI:..."}}]}
_tps = _DS3604TemplateStore(hass)
asyncio.run(_tps.async_load())
_g = asyncio.run(_tps.async_set("24e124000000aaaa", 1, _tpl_raw))
assert _g["geom"][0]["key"] == "text_1" and _g["geom"][0]["x"] == 16 and _g["w"] == 400
assert _tps.get("24e124000000aaaa")["1"]["geom"][0]["key"] == "text_1"
assert asyncio.run(_tps.async_set("24e124000000aaaa", 2, json.dumps(_tpl_raw)))["geom"]      # JSON string accepted too
try:
    asyncio.run(_tps.async_set("24e124000000aaaa", 1, {"model": "DS9999", "text": []})); assert False
except ValueError:
    pass
asyncio.run(_tps.async_clear("24e124000000aaaa", 1))
assert "1" not in _tps.get("24e124000000aaaa") and _tps.get("24e124000000aaaa")["2"]         # slot 2 survives
# scene-panel per-button actions store (WS101/WS136/WS156)
_SceneActionStore = importlib.import_module("milesight_lorawan.scene_actions").SceneActionStore
_sas = _SceneActionStore(hass)
asyncio.run(_sas.async_load())
_sc = asyncio.run(_sas.async_set("24e124000000c156", {"button_1": {"short_press": "scene.bright"}, "button_2": {}}))
assert _sc == {"button_1": {"short_press": "scene.bright"}}
assert _sas.action_for("24e124000000c156", "button_1", "short_press") == "scene.bright"
assert _sas.action_for("24e124000000c156", "button_1", "long_press") is None
assert asyncio.run(_sas.async_set("24e124000000c156", {})) is None and _sas.get("24e124000000c156") == {}
# weather-station limit settings store
_WeatherSettingsStore = importlib.import_module("milesight_lorawan.weather_settings").WeatherSettingsStore
_wss = _WeatherSettingsStore(hass)
asyncio.run(_wss.async_load())
_wc2 = asyncio.run(_wss.async_set("24e124000000ws90", {"wind_limit": 20, "wind_action": "switch.siren", "auto_off": True}))
assert _wc2["wind_limit"] == 20.0 and _wc2["wind_action"] == "switch.siren" and _wc2["auto_off"] is True
assert _wss.get("24e124000000ws90")["wind_limit"] == 20.0
assert asyncio.run(_wss.async_set("24e124000000ws90", {})) is None and _wss.get("24e124000000ws90") == {}
print("rental booking store ok")

# ---- mould growth risk on a temp+humidity device ----
_rt_mold, _ = make_device("00000000000fmold", "EM300-TH")
send("00000000000fmold", bytes.fromhex("017590" + "0367c800" + "0468b4"))   # 20.0 °C, 90 % RH
assert _rt_mold.values["mold_risk_index"] == 2 and "4" in _rt_mold.values["mold_risk"]
assert _rt_mold.values["mold_index"] == 50 and _rt_mold.attrs["mold_risk"]["rh_critical"] == 80.0
send("00000000000fmold", bytes.fromhex("017590" + "0367c800" + "046896"))   # 20.0 °C, 75 % RH -> no risk
assert _rt_mold.values["mold_risk_index"] == 0 and _rt_mold.values["mold_risk"] == "No mold growth risk"
print("mould risk ok")

# ---- Ops Hub store: expense / bill / task round-trip + reconcile + summary ----
_ops = load("ops").OpsStore(hass)
asyncio.run(_ops.async_load())
_e = asyncio.run(_ops.async_set("expenses", None, {"payee": "Engen", "amount": 1346.50, "category": "fuel", "vertical": "farm", "date": "2026-11-28", "source": "scan"}))
assert _e["vat"] == 175.63 and _e["id"]
_b = asyncio.run(_ops.async_set("bills", None, {"utility": "water", "billed_qty": 28, "measured": 19, "amount": 1192, "vertical": "shortstay"}))
_t = asyncio.run(_ops.async_set("tasks", None, {"title": "Fix borehole leak", "vertical": "farm", "priority": "high"}))
_all = _ops.all()
assert len(_all["expenses"]) == 1 and len(_all["bills"]) == 1 and len(_all["tasks"]) == 1
assert _all["bills"][0]["recon"]["status"] == "over"
assert _all["summary"]["util_flags"] == 1 and _all["summary"]["open_tasks"] == 1
assert _all["by_vertical"].get("farm") == 1346.50
assert asyncio.run(_ops.async_delete("tasks", _t["id"])) and len(_ops.all()["tasks"]) == 0
assert asyncio.run(_ops.async_set("expenses", None, {})) is None    # nothing to store
print("ops store ok")

# ---- device reading-limits store: round-trip + listener + one/async_set_limit ----
_DeviceLimitStore = importlib.import_module("milesight_lorawan.device_limits").DeviceLimitStore
_dls = _DeviceLimitStore(hass)
asyncio.run(_dls.async_load())
_added = []
_dls.add_listener(lambda dev, key: _added.append((dev, key)))
_lc = asyncio.run(_dls.async_set("24e124000000lim1", {
    "temperature": {"limit": 8, "direction": "above", "action": "switch.cold_alarm", "auto_off": True, "unit": "°C", "label": "Temperature"},
    "humidity": {"limit": "", "action": "switch.x"},        # no numeric limit -> dropped
}))
assert _lc == {"temperature": {"limit": 8.0, "direction": "above", "action": "switch.cold_alarm", "auto_off": True, "unit": "°C", "label": "Temperature"}}
assert _added == [("24e124000000lim1", "temperature")]        # only the kept reading fired the listener
assert _dls.get("24e124000000lim1")["temperature"]["limit"] == 8.0
assert _dls.one("24e124000000lim1", "temperature")["action"] == "switch.cold_alarm"
assert _dls.one("24e124000000lim1", "nope") is None
# the number entity path: set just the limit value
asyncio.run(_dls.async_set_limit("24e124000000lim1", "temperature", 6))
assert _dls.one("24e124000000lim1", "temperature")["limit"] == 6.0
asyncio.run(_dls.async_set_limit("24e124000000lim1", "temperature", None))   # clearing the last one drops the device
assert _dls.get("24e124000000lim1") == {}
assert asyncio.run(_dls.async_set("24e124000000lim1", {})) is None
print("device limits store ok")

# ---- washroom vs rental allocation: dashboard tags + role `tags` injection ----
_dt = importlib.import_module("milesight_lorawan.models").device_tags
# a WS302 with no purpose is a washroom device by model
assert "washroom" in _dt("WS302", {})
# a WS302 allocated to the rental (rental_noise) is a rental device, NOT a washroom one
_t302 = _dt("WS302", {"purpose": "rental_noise"})
assert "rental" in _t302 and "washroom" not in _t302, _t302
# GS601 (vape) stays washroom by model when unpurposed; a rental purpose moves it off washrooms
assert "washroom" in _dt("GS601", {})
assert "washroom" not in _dt("GS601", {"purpose": "rental_safety"})
# a WS203 fitted to a toilet is a washroom + occupancy device, and its space role carries the tags for `tag:` scoping
_e203t = types.SimpleNamespace(data={"entry_type":"device","deveui":"24e124000000w203","model":"WS203","area":"Toilets"},
                               options={"purpose":"toilet"}, title="WS203")
_rt203t = runtime.DeviceRuntime(hass, _e203t)
asyncio.run(_rt203t.async_load()); entries.known.add("24e124000000w203"); _rt203t.async_start()
send("24e124000000w203", bytes.fromhex("05000101750a03670901046832"))   # occupancy + battery + temp/humidity
_sp = _rt203t.attrs.get("space")
assert _sp and _sp["occupied"] is True, _sp
assert "washroom" in (_sp.get("tags") or []), _sp.get("tags")   # role carries dashboard tags → tag: washroom matches
print("washroom/rental allocation tags ok")

# ---- device-limit notifications fire on the crossing (persistent + notify.<service>) ----
_dlctl_mod = importlib.import_module("milesight_lorawan.device_limits_ctl")
import homeassistant.components.persistent_notification as _pn
_nstore = importlib.import_module("milesight_lorawan.device_limits").DeviceLimitStore(hass)
asyncio.run(_nstore.async_load())
asyncio.run(_nstore.async_set("24e124000000ntfy", {
    "co2": {"limit": 1000, "direction": "above", "notify": "persistent", "unit": "ppm", "label": "CO2"},
    "nh3": {"limit": 5, "direction": "above", "notify": "notify.mobile_app_juan", "unit": "ppm", "label": "NH3"},
}))
_ctl = _dlctl_mod.DeviceLimitController(hass, _nstore)
_frt = types.SimpleNamespace(deveui="24e124000000ntfy", values={"co2": 1200, "nh3": 7}, meta={},
                             entry=types.SimpleNamespace(title="Barn air"), _publish=lambda ts: None)
_ctl._runtime = lambda deveui: _frt
_rec, _pn_rec = [], []
async def _rec_call(domain, service, data, **kw): _rec.append((domain, service, data)); return None
_old_svc, _old_task = hass.services.async_call, getattr(hass, "async_create_task", None)
_old_pn = _pn.async_create
hass.services.async_call = _rec_call
hass.async_create_task = lambda coro: asyncio.run(coro) if asyncio.iscoroutine(coro) else None
_pn.async_create = lambda h, m, title=None, notification_id=None: _pn_rec.append((title, m))
_ctl.evaluate("24e124000000ntfy", publish=False)
hass.services.async_call, _pn.async_create = _old_svc, _old_pn
if _old_task is not None: hass.async_create_task = _old_task
assert _pn_rec and "Barn air" in _pn_rec[0][0], _pn_rec
assert any(d == "notify" and s == "mobile_app_juan" for d, s, _ in _rec), _rec
assert isinstance(_ctl._oncall_targets(), list)   # on-call resolution works (targets depend on the hub rota)
print("device limit notifications ok")

# ---- soil readings are flattened so a per-reading limit can watch any of them ----
_vflat = {}
runtime._soil_flatten(_vflat, {"moisture": 23.0, "temperature": 18.5, "ec": 420, "ph": 6.4,
                               "nitrogen": 120, "phosphorus": None, "potassium": 85, "salinity": None, "tds": 300})
assert _vflat == {"soil_moisture": 23.0, "soil_temperature": 18.5, "soil_ec": 420.0, "soil_ph": 6.4,
                  "soil_nitrogen": 120.0, "soil_potassium": 85.0, "soil_tds": 300.0}, _vflat   # Nones dropped
print("soil flatten ok")
