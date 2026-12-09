"""Unit tests for decoders, analytics and models (no Home Assistant needed).

Run:  python -m pytest tests/test_pure.py   (or: python tests/test_pure.py)
"""
import base64
import importlib.util
import json
import pathlib
import sys
import types
from datetime import datetime
from zoneinfo import ZoneInfo

PKG = pathlib.Path(__file__).resolve().parents[1] / "custom_components" / "milesight_lorawan"

# Load the pure modules without executing the package __init__ (which needs HA).
pkg = types.ModuleType("mlw"); pkg.__path__ = [str(PKG)]; sys.modules["mlw"] = pkg
def _load(name):
    spec = importlib.util.spec_from_file_location(f"mlw.{name}", PKG / f"{name}.py")
    mod = importlib.util.module_from_spec(spec); sys.modules[f"mlw.{name}"] = mod
    spec.loader.exec_module(mod); return mod
dec = _load("decoders"); ana = _load("analytics"); mdl = _load("models"); lnk = _load("link"); bc = _load("building_calc"); dcfg = _load("dashboard_config")
cms = _load("commissioning"); chm = _load("channel_map"); tnk = _load("tank"); alr = _load("alerts"); nsa = _load("ns_api")
spt = _load("setpoints"); mtp = _load("modbus_templates"); mcf = _load("modbus_config"); pmp = _load("pump"); pvt = _load("pivot"); irr = _load("irrigation"); prp = _load("purposes"); usg = _load("usage"); vbc = _load("vibration_calc"); wcl = _load("weather_calc"); scl = _load("soil_calc")
cst = _load("costs_calc"); rcp = _load("recipes_calc"); jbc = _load("jobs_calc"); tmc = _load("team_calc")
coc = _load("coop_calc"); grw = _load("growth_calc")


def _dash_blocks(view):
    """(heading, cards) for every block of a dashboard view, descending into a milesight-dynamic-layout wrapper.
    A native heading section yields (its heading, its non-heading cards); the wrapper yields each of its blocks."""
    out = []
    for sec in view.get("sections", []) or []:
        cards = sec.get("cards", []) or []
        wrap = next((c for c in cards if c.get("type") == "custom:milesight-dynamic-layout"), None)
        if wrap:
            for b in wrap.get("sections", []) or []:
                out.append((b.get("heading"), b.get("cards", []) or []))
        else:
            head = next((c.get("heading") for c in cards if c.get("type") == "heading"), None)
            out.append((head, [c for c in cards if c.get("type") != "heading"]))
    return out


def _dcards(view):
    """Every card in a dashboard view, descending into the dynamic-layout wrapper and into stacks."""
    out = []
    def add(cards):
        for c in cards:
            out.append(c)
            add(c.get("cards", []) or [])
    for _head, cards in _dash_blocks(view):
        add(cards)
    return out

TZ = ZoneInfo("Africa/Johannesburg")
CAL = ana.Calendar(TZ)
def T(s): return datetime.fromisoformat(s).replace(tzinfo=TZ).timestamp()
MIN = 60


def test_envelope_milesight():
    raw = bytes([0x04, 0xC9, 2, 0, 0, 0])
    msg = {"devEUI": "24E124600B251990", "data": base64.b64encode(raw).decode(), "rssi": -90,
           "snr": 8.5, "time": "2026-10-14T14:08:45+02:00", "fPort": 85, "deviceName": "VS121"}
    up = dec.parse_envelope(json.dumps(msg))
    assert up.deveui == "24e124600b251990" and up.raw == raw
    assert up.rssi == -90 and up.snr == 8.5 and up.fport == 85 and up.time.utcoffset().seconds == 7200


def test_envelope_chirpstack_and_garbage():
    msg = {"deviceInfo": {"devEui": "24e124136b322135", "deviceName": "door"},
           "data": "AXVkA2cJAQRoTgYAAQ==", "rxInfo": [{"rssi": -100, "snr": 3.8}]}
    up = dec.parse_envelope(json.dumps(msg))
    assert up.deveui == "24e124136b322135" and up.rssi == -100 and up.device_name == "door"
    assert dec.parse_envelope("not json") is None
    assert dec.parse_envelope(json.dumps({"foo": 1})) is None


def test_decode_em300_mcs():
    d = dec.decode_em300(base64.b64decode("AXVkA2cJAQRoTgYAAQ=="))
    assert d == {"battery": 100, "temperature": 26.5, "humidity": 39.0, "magnet_status": 1}


def test_decode_em300_zld_official_sample():
    # sample + expected values from Milesight's official em300-zld decoder
    d = dec.decode_em300(bytes.fromhex("01755c03673401046865050000"))
    assert d == {"battery": 92, "temperature": 30.8, "humidity": 50.5, "input_05": 0}


def test_decode_am308_official_sample():
    d = dec.decode_am300(bytes.fromhex("03670a0104685805000106cb01077dff02087de3000973fe270b7d07000c7d0800017562"))
    assert d == {"temperature": 26.6, "humidity": 44.0, "pir": 1, "light_level": 1, "co2": 767,
                 "tvoc_iaq": 2.27, "pressure": 1023.8, "pm2_5": 7, "pm10": 8, "battery": 98}


def test_decode_em300_negative_and_unknown_channel():
    d = dec.decode_em300(bytes([0x03, 0x67, 0x9C, 0xFF, 0xFE, 0x99, 0x01]))  # -10.0 °C then junk
    assert d["temperature"] == -10.0


def test_decode_vs121():
    d = dec.decode_vs121(bytes([0xFF, 0x01, 0x01, 0x04, 0xC9, 3, 2, 0x00, 0x02]))
    assert d["people_count_all"] == 3 and d["region_count"] == 2 and d["region_1"] == 0 and d["region_2"] == 1


def test_guess_model():
    assert mdl.guess_model(bytes([0x04, 0xC9, 1, 0, 0, 0]))[0] == "VS121"
    best, cands = mdl.guess_model(base64.b64decode("AXVkA2cJAQRoTgYAAQ=="))
    assert best == "EM300-MCS"
    best, cands = mdl.guess_model(bytes([0x03, 0x67, 0x09, 0x01]))        # temperature only
    assert best == "EM500-PT100" and "EM300-TH" in cands
    assert mdl.guess_model(bytes.fromhex("0367090104684e"))[0] == "EM300-TH"
    assert mdl.guess_model(bytes([0x05, 0xC8, 1, 0, 0, 0]))[0] == "EM300-DI"
    assert mdl.guess_model(bytes.fromhex("01755c03673401046865050000"))[0] == "EM300-SLD"
    am = "03670a0104685805000106cb01077dff02087de3000973fe270b7d07000c7d0800017562"
    assert mdl.guess_model(bytes.fromhex(am))[0] == "AM308"
    assert mdl.guess_model(bytes.fromhex("077d2003"))[0] == "AM103"            # CO2 only: AM103 (AM307 also sends PIR / light)
    assert mdl.guess_model(bytes.fromhex("0367f40004688005000106cb01077d2003"))[0] == "AM307"
    assert mdl.guess_model(bytes.fromhex("077d20030a7d10000c7d0500"))[0] == "AM319-HCHO"
    assert mdl.guess_model(bytes.fromhex("077d20030d7d1000"))[0] == "AM319-O3"


def test_decode_vs_range():
    assert dec.decode_vs_occupancy(bytes.fromhex("017564030001")) == {"battery": 100, "occupancy": 1}   # official VS340 sample
    assert dec.decode_vs_occupancy(bytes.fromhex("0300010400 01".replace(" ", ""))) == {"occupancy": 1, "illuminance": "bright"}
    d = dec.decode_vs321(bytes.fromhex("0367ffff05fd030006fe03000100"))
    assert d["temperature_sensor_status"] == "read_failed" and d["people_count_all"] == 3
    assert d["region_1"] == 1 and d["region_2"] == 0 and d["region_1_enable"] == "enable"
    d = dec.decode_vs373(bytes.fromhex("07b0040010000020000006fb0100000101"))
    assert d["detection_status"] == "fall" and d["use_time_now"] == 16 and d["use_time_today"] == 32
    assert d["events"] == [{"alarm_id": 1, "alarm_type": "fall", "alarm_status": "alarm_triggered"}]


def test_guess_vs_range():
    assert mdl.guess_model(bytes.fromhex("017564030001"))[0] == "VS340"
    assert mdl.guess_model(bytes.fromhex("030001040001"))[0] == "VS370"
    assert mdl.guess_model(bytes.fromhex("0367f00005fd0200"))[0] == "VS321"
    assert mdl.guess_model(bytes.fromhex("07b0010000000000000000"))[0] == "VS373"


EM500_SAMPLES = {   # official sample payloads from Milesight's codec files
    "EM500-CO2": ("01756403671901046873057D670406736827",
                  {"battery": 100, "temperature": 28.1, "humidity": 57.5, "co2": 1127, "pressure": 1008.8}),
    "EM500-LGT": ("017564039450000000", {"battery": 100, "illumination": 80}),
    "EM500-PP": ("017564037B0A00", {"battery": 100, "pressure_kpa": 10}),
    "EM500-PT100": ("01756403671901", {"battery": 100, "temperature": 28.1}),
    "EM500-SMTC": ("01756403671901046873057FF000", {"battery": 100, "temperature": 28.1, "moisture": 57.5, "electricity": 240}),
    "EM500-SWL": ("01756403770200", {"battery": 100, "depth": 2}),
    "EM500-UDL": ("01756403821E00", {"battery": 100, "distance": 30}),
}


def test_em500_official_samples_and_guess():
    for model, (hexstr, expected) in EM500_SAMPLES.items():
        d = mdl.MODELS[model].decoder(bytes.fromhex(hexstr))
        for k, v in expected.items():
            assert d[k] == v, (model, k, d)
        best, cands = mdl.guess_model(bytes.fromhex(hexstr))
        assert model == best or model in cands, (model, best, cands)


def test_em500_sensor_error():
    d = dec.decode_em500(bytes.fromhex("0377ffff"))
    assert "depth" not in d and d["depth_error"] == "collection failed" and d["sensor_error"] == "Depth: collection failed"
    assert dec.decode_em500(bytes.fromhex("03770a00"))["sensor_error"] == "OK"


def test_ts_alarm_normalisation():
    # TS301 current firmware: code 2 = below threshold alarm (active), 3 = its release
    d = dec.decode_ts301(bytes.fromhex("8367c8ff02"))
    assert d["temperature"] == -5.6 and d["temperature_alarm_status"] == "below_threshold_alarm" and d["temperature_alarm_active"] is True
    assert dec.decode_ts301(bytes.fromhex("8367c8ff03"))["temperature_alarm_active"] is False
    # older firmware: code 0 = release, 1 = alarm
    assert dec.decode_ts301_v1(bytes.fromhex("8367c8ff00"))["temperature_alarm_active"] is False
    assert dec.decode_ts101(bytes.fromhex("8367c8ff01"))["temperature_alarm_active"] is True
    # mutation alarm doesn't latch
    d = dec.decode_ts101(bytes.fromhex("93d7c8ff2c0102"))
    assert d["temperature_mutation"] == 3.0 and "temperature_alarm_active" not in d
    # TS302 dual channels + contact
    d = dec.decode_ts302(bytes.fromhex("0367fa000467e6ff030001"))
    assert d["temperature_1"] == 25.0 and d["temperature_2"] == -2.6 and d["magnet_status_1"] == 1
    # TS201 v2 sensor status
    assert dec.decode_ts201(bytes.fromhex("b36700"))["sensor_error"] == "Temperature: read error"


def test_ts60x():
    raw = bytes.fromhex("016404ce09000005f4010c010811d0070000")
    d = dec.decode_ts60x(raw)
    assert d["battery"] == 100 and d["temperature"] == 20.0 and d["humidity"] == 50.0 and d["probe_connected"] is True
    assert d["temperature_alarm_status"] == "below_alarm" and d["temperature_alarm_active"] is True
    assert dec.ts60x_parses_completely(raw)
    assert mdl.guess_model(raw)[0] == "TS601"


def test_guess_ts():
    assert mdl.guess_model(bytes.fromhex("017564036710010300 01".replace(" ", "")))[0] == "TS301"
    assert mdl.guess_model(bytes.fromhex("0367fa000467e6ff"))[0] == "TS302"
    assert mdl.guess_model(bytes.fromhex("0367fa0093d7fa002c0102"))[0] == "TS301-V1"
    best, cands = mdl.guess_model(bytes.fromhex("0367fa00"))
    assert "TS101" in cands


def test_uc_dynamic_specs_and_guess():
    s = mdl.dynamic_spec("modbus_chn_3_reg_2")
    assert s.name == "Modbus channel 3 register 2" and s.platform == "sensor"
    assert mdl.dynamic_spec("gpio_input_2").platform == "binary_sensor"
    assert mdl.dynamic_spec("pt100_1").unit == "°C"
    assert mdl.dynamic_spec("adc_1_max").enabled_default is False
    assert mdl.dynamic_spec("modbus_chn_4_alarm").name == "Modbus channel 4 alarm"
    assert mdl.dynamic_spec("firmware_version") is None
    assert mdl.guess_model(bytes.fromhex("f97300030a00"))[0] == "UC100-V2"
    assert mdl.guess_model(bytes.fromhex("0967350007010100"))[0] == "UC300"
    assert mdl.guess_model(bytes.fromhex("01673501026850037564"))[0] == "UC11-T1"
    d = dec.decode_uc300(bytes.fromhex("ff1900040b0000a040"))          # Modbus float type 11? -> hi word
    assert "modbus_chn_1" in d


def test_em400():
    d = dec.decode_em400(bytes.fromhex("01755C0367010104824408050001"))        # official sample
    assert d == {"battery": 92, "temperature": 25.7, "distance": 2116, "position": "tilt", "tilted": True}
    d = dec.decode_em400(bytes.fromhex("8482d00701"))
    assert d["distance"] == 2000 and d["distance_alarm_active"] is True and d["distance_alarm_status"] == "threshold_alarm"
    assert mdl.guess_model(bytes.fromhex("01755C0367010104824408050001"))[0] == "EM400-UDL"


def test_entity_specs_unique_keys():
    for m in mdl.MODELS:
        keys = [s.key for s in mdl.entity_specs(m)]
        assert len(keys) == len(set(keys)), m


def test_door_tracker_midnight_week_month():
    tr = ana.BinaryEventTracker(CAL, max_gap_s=7200, left_open_s=600)
    tr.update(T("2026-10-11T23:00:00"), False)       # Sunday
    tr.update(T("2026-10-11T23:50:00"), True)
    tr.tick(T("2026-10-12T00:05:00"))                 # live crediting across midnight
    v = tr.values(T("2026-10-12T00:05:00"))
    assert v["today_s"] == 5 * MIN and v["yesterday_s"] == 10 * MIN and v["count_yesterday"] == 1
    assert v["week_s"] == 5 * MIN and v["last_week_s"] == 10 * MIN   # Monday = new week
    tr.update(T("2026-10-12T00:10:00"), False)
    v = tr.values(T("2026-10-12T00:10:00"))
    assert v["today_s"] == 10 * MIN and v["last_duration_s"] == 20 * MIN and v["active"] is False
    assert v["longest_today_s"] == 20 * MIN
    tr.update(T("2026-10-12T08:00:00"), True)
    v = tr.values(T("2026-10-12T08:15:00"))
    assert v["current_s"] == 15 * MIN and v["left_open"] is True and v["count_today"] == 1
    tr.update(T("2026-10-12T08:20:00"), False)
    v = tr.values(T("2026-11-02T09:00:00"))
    assert v["last_month_s"] == 40 * MIN and v["count_last_month"] == 2 and v["today_s"] == 0


def test_door_gap_cap():
    tr = ana.BinaryEventTracker(CAL, max_gap_s=2 * 3600)
    tr.update(T("2026-10-14T08:00:00"), False)
    tr.update(T("2026-10-14T09:00:00"), True)
    tr.tick(T("2026-10-14T15:00:00"))                 # sensor silent 6 h
    assert tr.values(T("2026-10-14T15:00:00"))["today_s"] == 2 * 3600


def test_occupancy_debounce_and_person_minutes():
    oc = ana.OccupancyTracker(CAL, grace_s=120, max_gap_s=1800)
    t0 = T("2026-10-13T08:00:00")                      # Tuesday, inside 08-17
    for i, n in enumerate([1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1]):   # flickering single person
        oc.update(t0 + i * MIN, n)
    v = oc.values(t0 + 10 * MIN)
    assert v["sessions_today"] == 1 and v["occupied_today_s"] == 10 * MIN
    assert v["person_minutes_today"] == 10 and v["avg_people_today"] == 1.0
    oc.update(t0 + 11 * MIN, 2); oc.update(t0 + 13 * MIN, 0)
    oc.tick(t0 + 16 * MIN)                             # grace expires without new uplink
    v = oc.values(t0 + 16 * MIN)
    assert v["occupied"] is False and v["last_session_s"] == 13 * MIN
    assert v["person_minutes_today"] == 10 + 1 + 4 and v["peak_today"] == 2
    assert v["utilisation_today_pct"] == round(13 / 16 * 100, 1)


def test_occupancy_yesterday_and_weekend():
    oc = ana.OccupancyTracker(CAL)
    oc.update(T("2026-10-16T09:00:00"), 1)             # Friday
    oc.update(T("2026-10-16T09:30:00"), 0)
    oc.tick(T("2026-10-16T09:35:00"))
    v = oc.values(T("2026-10-17T10:00:00"))            # Saturday (closed)
    assert v["occupied_yesterday_s"] == 30 * MIN
    assert v["utilisation_yesterday_pct"] == round(30 / 540 * 100, 1)
    assert v["utilisation_today_pct"] is None and v["open_now"] is False


def test_decode_ct_range():
    # official samples (ct-series READMEs)
    assert dec.decode_ct10x(bytes.fromhex("0397102700000498B80B")) == {"total_current": 100, "current": 30, "sensor_error": "OK"}
    d = dec.decode_ct10x(bytes.fromhex("8498B80BD007C40905"))
    assert d["current"] == 25 and d["current_max"] == 30 and d["current_min"] == 20
    assert d["current_alarm_active"] is True and d["current_alarm_status"] == "threshold_alarm, over_range_alarm"
    assert dec.decode_ct10x(bytes.fromhex("0498FFFF"))["sensor_error"] == "Current: read failed"
    assert dec.decode_ct10x(bytes.fromhex("8498B80BD007C4090A"))["current_alarm_active"] is False
    assert dec.decode_ct10x(bytes.fromhex("1063e8030000137501")) == {"energy": 10, "low_voltage_alarm": True}
    d = dec.decode_ct30x(bytes.fromhex("0499B80B0699640008990A00039710270000"))
    assert d["current_1"] == 300 and d["current_2"] == 10 and d["current_3"] == 1 and d["total_current_1"] == 100
    d = dec.decode_ct30x(bytes.fromhex("8699B80BD007C40901896710 0101".replace(" ", "")))
    assert d["current_2_alarm_active"] is True and d["temperature"] == 27.2 and d["temperature_alarm_active"] is True
    assert dec.decode_ct30x(bytes.fromhex("1263102700000967fdff")) == {"energy_3": 100, "sensor_error": "Temperature: over range"}


def test_guess_ct_range():
    assert mdl.guess_model(bytes.fromhex("0397102700000498B80B"))[0] == "CT101"
    assert mdl.guess_model(bytes.fromhex("0499B80B"))[0] == "CT303"
    best, cands = mdl.guess_model(bytes.fromhex("0899FFFF"))
    assert best == "CT303" and cands == ["CT303", "CT305", "CT310"]


def test_decode_gs_range():
    d = dec.decode_gs101(bytes.fromhex("058e01060101070100089000e1f505ff3f04"))
    assert d["gas_alarm"] is True and d["valve_status"] is True and d["relay_output_status"] is False
    assert d["life_remain"] == 100_000_000 and d["device_alarm"] == "device_will_be_invalid_soon" and d["end_of_life"] is True
    d = dec.decode_gs301(bytes.fromhex("01756402671C01036864047D0000057D0100"))      # official sample
    assert d == {"battery": 100, "temperature": 28.4, "humidity": 50.0, "nh3": 0.0, "h2s": 0.01, "sensor_error": "OK"}
    assert dec.decode_gs301(bytes.fromhex("047dfeff067d6400")) == {"h2s": 0.1, "sensor_error": "NH3: polarizing"}
    d = dec.decode_gs524n(bytes.fromhex("121164051Bff"))
    assert d["smoke_alarm"] is True and d["event"] == "alarm" and d["battery"] == 100 and d["temperature"] == 27
    assert dec.decode_gs524n(bytes.fromhex("12145a00140000")) == {}                  # not 6 bytes
    assert dec.decode_gs524n(bytes.fromhex("12145a001400"))["battery_low_alarm"] is True
    d = dec.decode_gs601(bytes.fromhex("0050013205200007300009f4000b2c010d6400120102114b"))
    assert d["battery"] == 80 and d["vaping_index"] == 75 and d["pm2_5"] == 32 and d["temperature"] == 24.4
    assert d["humidity"] == 30.0 and d["tvoc"] == 100 and d["occupancy"] == 1 and d["vaping_index_alarm_active"] is True
    assert dec.decode_gs601(bytes.fromhex("0a21"))["burning_alarm"] is True
    assert dec.decode_gs601(bytes.fromhex("0600"))["sensor_error"] == "pm2.5: collection error"


def test_guess_gs_range():
    assert mdl.guess_model(bytes.fromhex("058e00060100"))[0] == "GS101"
    assert mdl.guess_model(bytes.fromhex("01756402671C01036864047D0000057D0100"))[0] == "GS301"
    assert mdl.guess_model(bytes.fromhex("121764000019"))[0] == "GS524N"
    assert mdl.guess_model(bytes.fromhex("0050013205200007300009f4000b2c010d64001201"))[0] == "GS601"


def test_decode_at101():
    d = dec.decode_at101(bytes.fromhex("01756403671B01050000048836BF7701F000090722"))     # official sample
    assert d["battery"] == 100 and d["temperature"] == 28.3 and d["tilted"] is False
    assert d["latitude"] == 24.62495 and d["longitude"] == 118.030576
    assert d["motion_status"] == "moving" and d["geofence_status"] == "unset"
    d = dec.decode_at101(bytes.fromhex("06d900ffffffffffff0003" "06d901112233445566c502" "070001" "83670e0101"))
    assert d["wifi_scan_result"] == "finish" and d["wifi_ap_count"] == 1 and d["wifi"][0]["mac"] == "11:22:33:44:55:66"
    assert d["tamper"] is True and d["temperature_alarm_active"] is True and d["temperature"] == 27.0
    assert mdl.guess_model(bytes.fromhex("01756403671B01050000048836BF7701F000090722"))[0] == "AT101"


def test_distance_tracker():
    dtk = ana.DistanceTracker(CAL)
    t0 = T("2026-10-14T08:00:00")
    dtk.update(t0, -33.918861, 18.4233)
    dtk.update(t0 + 60, -33.918900, 18.4233)                 # 4 m jitter -> ignored
    dtk.update(t0 + 600, -33.928861, 18.4233)                # ~1.11 km
    dtk.update(t0 + 601, 10.0, 10.0)                         # impossible jump -> not counted
    v = dtk.values(t0 + 700)
    assert 1.10 <= v["distance_today_km"] <= 1.12 and v["distance_week_km"] == v["distance_today_km"]
    assert dtk.values(T("2026-10-15T09:00:00"))["distance_yesterday_km"] == v["distance_today_km"]


def test_decode_ws_range():
    assert dec.decode_ws101(bytes.fromhex("01755CFF2E03"))["button_events"] == [("button", "double_press")]
    assert dec.decode_ws136(bytes.fromhex("01755CFF34012150"))["button_events"] == [("button_1", "press")]
    d = dec.decode_ws156(bytes.fromhex("01755CFF34010300FF34060201"))
    assert d["button_events"] == [("button_1", "short_press"), ("button_6", "double_press")]
    assert dec.decode_ws201(bytes.fromhex("01756403823E0004D645")) == {"battery": 100, "distance": 62, "remaining": 69}
    assert dec.decode_ws202(bytes.fromhex("01755C030001040000")) == {"battery": 92, "pir": True, "daylight": "dim"}
    d = dec.decode_ws203(bytes.fromhex("01756403673401046865050000"))
    assert d == {"battery": 100, "temperature": 30.8, "humidity": 50.5, "occupancy": 0}
    assert dec.decode_ws301(bytes.fromhex("01755D030001040000")) == {"battery": 93, "magnet_status": 1, "tamper": False}
    d = dec.decode_ws302(bytes.fromhex("017564055B053F02DA016A02"))
    assert d["sound_weighting"] == "LAF" and d["sound_level"] == 57.5 and d["sound_level_eq"] == 47.4 and d["sound_level_max"] == 61.8
    assert dec.decode_ws303(bytes.fromhex("017564030001")) == {"battery": 100, "leak": 1}
    d = dec.decode_ws52x(bytes.fromhex("08700105816407c9020003742e0906834a000000048000000000"))
    assert d == {"switch_1": True, "power_factor": 100, "current": 0.002, "voltage": 235.0, "energy": 0.074, "power": 0}
    d = dec.decode_ws558(bytes.fromhex("0831000105816407C902000374B208068301000000048001000000"))
    assert d["switch_1"] is True and d["switch_2"] is False and d["voltage"] == 222.6 and d["power"] == 1 and d["current"] == 0.002
    assert dec.decode_ws502(bytes.fromhex("FF2903")) == {"switch_1": True, "switch_2": True}
    assert dec.encode_ws_switch("ff29", 3, True).hex() == "ff2944" and dec.encode_ws_switch("0831", 8, False).hex() == "088000"


def test_guess_ws_range():
    g = mdl.guess_model
    assert g(bytes.fromhex("01755CFF2E03"))[0] == "WS101"
    assert g(bytes.fromhex("01755CFF34010300FF34060201"))[0] == "WS156"
    assert g(bytes.fromhex("01756403823E0004D645"))[0] == "WS201"
    assert g(bytes.fromhex("017564055B053F02DA016A02"))[0] == "WS302"
    assert g(bytes.fromhex("0831000105816407C902000374B208068301000000048001000000"))[0] == "WS558"
    assert g(bytes.fromhex("08700105816407c9020003742e0906834a000000048000000000"))[0] == "WS523"
    assert g(bytes.fromhex("08291105816407c902000374b208068301000000048001000000"))[0] == "WS501-EU"
    assert g(bytes.fromhex("FF2903"))[0] == "WS501" and "WS502" in g(bytes.fromhex("FF2903"))[1]
    assert "WS301" in g(bytes.fromhex("01755D030001040000"))[1] and "WS303" in g(bytes.fromhex("017564030001"))[1]
    assert mdl.guess_from_name("WS301 - back door") == "WS301" and mdl.guess_from_name("ws513-v3 kettle") == "WS513-V3"
    assert mdl.guess_from_name("Kitchen") is None


def test_decode_wt_range():
    d = dec.decode_wt101(bytes.fromhex("01756104672C0103670A01059264099000000B900000"))      # official sample
    assert d["battery"] == 97 and d["temperature"] == 26.6 and d["target_temperature"] == 30.0
    assert d["valve_opening"] == 100 and d["motor_stroke"] == 0
    d = dec.decode_wt201(bytes.fromhex("036702010467A60005E70006E80007BC00"))               # official sample
    assert d == {"temperature": 25.8, "target_temperature": 16.6, "temperature_control_mode": "heat",
                 "temperature_control_status": "standby", "fan_mode": "auto", "fan_status": "standby", "plan_type": "not executed"}
    d = dec.decode_wt303(bytes.fromhex("016a0802e40203d208040005120664071208ff1013000000c801"))
    assert d["temperature"] == 21.54 and d["humidity"] == 74 and d["temperature_control_mode"] == "heat"
    assert d["temperature_control_status"] == "cool" and d["fan_mode"] == "low" and d["fan_status"] == "medium"
    assert d["valve_opening"] == 100 and d["relay_low"] and d["valve_2"] and not d["relay_high"]
    assert dec.decode_wt303(bytes.fromhex("0913b80b"))["temperature_alarm_active"] is True
    d = dec.decode_wt102(bytes.fromhex("0e01660832340855"))
    assert d == {"temperature": 21.5, "valve_opening": 50, "target_temperature": 21.0, "battery": 85}
    d = dec.decode_wt401(bytes.fromhex("0055016608020d02080103000400066408079809"))
    assert d["temperature"] == 21.5 and d["humidity"] == 52.5 and d["occupancy"] == 1 and d["fan_mode"] == "auto"
    assert d["target_temperature"] == 21.48 and d["target_temperature_2"] == 24.56
    frame = bytes.fromhex("5502000a0f01000102282c010030")
    frame += bytes([sum(frame) & 0xFF])
    d = dec.decode_wt30x(frame)
    assert d["system_status"] is True and d["mode"] == "heat" and d["fan_speed"] == "medium" and d["temperature"] == 20.0
    assert d["target_temperature"] == 22.0 and d["card_inserted"] is True and d["server_temperature"] == 24.0
    assert dec.encode_wt("wt303", "target", 21.5, mode="heat").hex() == "6b6608"
    assert dec.encode_wt("wt30x", "target", 21.5).hex() == "55010002052b88"


def test_guess_wt_range():
    g = mdl.guess_model
    assert g(bytes.fromhex("01756104672C0103670A01059264099000000B900000"))[0] == "WT101"
    assert g(bytes.fromhex("036702010467A60005E70006E80007BC00"))[0] == "WT201-V2"
    assert g(bytes.fromhex("016a0802e40203d208040005120664071208ff1013000000c801"))[0] == "WT303"
    assert g(bytes.fromhex("0055016608020d02080103000400066408079809"))[0] == "WT401"
    assert g(bytes.fromhex("0164080664080432075000550501"))[0] == "WT102"
    frame = bytes.fromhex("5502000a0f01000102282c010030")
    assert g(frame + bytes([sum(frame) & 0xFF]))[0] == "WT301"


CTH_EX = open(pathlib.Path(__file__).parent / "cth01_samples.txt").read().split()


def test_decode_cth01():
    d = dec.decode_cth01(bytes.fromhex(CTH_EX[0]))
    assert d["temperature"] == 23.45 and d["voltage_l1"] == 230.12 and "voltage_l3" not in d
    assert d["current_ct1"] == 12.34 and d["current_ct7"] == 100.5 and "current_ct8" not in d
    assert d["sensor_error"].startswith("Read error: voltage l3") and d["power_loss_alarm"] is False
    d = dec.decode_cth01(bytes.fromhex(CTH_EX[1]))
    assert d["power_factor_ct1"] == 0.98 and d["power_factor_b"] == 0.9 and d["active_power_a"] == 1.5
    assert d["active_power_ct4"] == -0.25 and d["active_power_c"] == 4.2 and d["forward_active_energy_ct1"] == 123.456
    d = dec.decode_cth01(bytes.fromhex(CTH_EX[2]))
    assert d["current_ct4_alarm_active"] is True and d["voltage_l2_alarm_status"] == "lower_range_alarm_trigger"
    assert d["power_loss_alarm"] is True
    assert mdl.guess_model(bytes.fromhex(CTH_EX[0]))[0] == "CTH01"
    assert dec.cth01_parses_cleanly(bytes.fromhex(CTH_EX[1])) and not dec.cth01_parses_cleanly(bytes.fromhex("99016aff"))


NEW_SAMPLES = {   # official codec.json samples -> expected model
    "0175640367040104687B077DAC02": "AM103",
    "0175640367000104688206653100c2001b00056a0000": "AM104",
    "01756403ED01": "EM300-CL",
    "01756403D4000001005046": "EM320-TILT",
    "01755C03824408040001": "EM310-UDL",
    "01756202820F00038E01048E01": "VS330",
    "03D24800000004D2C800000006D20000000007D20000000009D2000000000AD2000000000CD2B41400000DD28D1A0000": "VS133",
    "01756403670C0184CC011108110185CCE803E90301": "VS350",
}


def test_guess_new_ranges():
    for hx, model in NEW_SAMPLES.items():
        best, cands = mdl.guess_model(bytes.fromhex(hx))
        assert best == model, (hx, best, cands)


def test_decode_new_ranges():
    d = dec.decode_am104(bytes.fromhex("0175640367000104688206653100c2001b00056a0000"))
    assert d["illuminance_lux"] == 49 and d["pir_activity"] == 0 and d["temperature"] == 25.6
    d = dec.decode_vs330(bytes.fromhex("01756202820F00038E01048E01"))
    assert d["occupancy"] == 1 and d["distance"] == 15 and d["battery"] == 98
    d = dec.decode_vs350(bytes.fromhex("01756403670C0184CC011108110185CCE803E90301"))
    assert d["people_total_in"] == 4353 and d["people_in"] == 1000 and d["people_out"] == 1001
    d = dec.decode_vs133(bytes.fromhex("03D24800000004D2C800000006D20000000007D20000000009D2000000000AD2000000000CD2B41400000DD28D1A0000"))
    assert d["people_total_in"] == 72 and d["line_4_total_in"] == 5300
    assert dec.decode_em300_cl(bytes.fromhex("01756403ED01"))["liquid"] == "full"
    assert dec.decode_em300_mld(bytes.fromhex("0175640500 01".replace(" ", "")))["leak"] == 1


def test_bulk_parse():
    text = """DevEUI,Model,Name,Area
24E124136B322135, EM300-MCS, Back door, Warehouse
24-e1-24-13-6b-32-21-36;ws501 v4;Light
24e124136b322137\tvs350\t\tEntrance
bad, EM300-TH
24e124136b322138, nonsense
24E124136B322135, EM300-TH
"""
    devices, errors = mdl.parse_bulk(text)
    assert [d["model"] for d in devices] == ["EM300-MCS", "WS501-V4", "VS350"]
    assert devices[0] == {"deveui": "24e124136b322135", "model": "EM300-MCS", "name": "Back door", "area": "Warehouse"}
    assert devices[1]["name"] == "Light" and devices[1]["area"] is None and devices[2]["name"] is None
    assert len(errors) == 3 and "invalid DevEUI" in errors[0] and "unknown model" in errors[1] and "twice" in errors[2]



def test_envelope_radio_metadata():
    ms = {"devEUI": "24E124126B316403", "fCnt": 12, "fPort": 85, "data": "AXVk",
          "rxInfo": [{"loRaSNR": -3, "mac": "24e124fffefa0aaa", "rssi": -110},
                     {"loRaSNR": 6.2, "mac": "24e124fffefa0fa8", "name": "Local Gateway", "rssi": -49}],
          "txInfo": {"frequency": 904700000, "dataRate": {"modulation": "LORA", "bandwidth": 125, "spreadFactor": 8}}}
    up = dec.parse_envelope(json.dumps(ms))
    assert [g["id"] for g in up.gateways] == ["24e124fffefa0fa8", "24e124fffefa0aaa"]      # strongest first
    assert up.rssi == -49 and up.snr == 6.2 and up.sf == 8 and up.frequency == 904700000 and up.fcnt == 12
    cs = {"deviceInfo": {"devEui": "0102030405060708"}, "fCnt": 5, "data": "AXVk",
          "rxInfo": [{"gatewayId": "0016C001FF10A235", "rssi": -80, "snr": 9.5}],
          "txInfo": {"modulation": {"lora": {"spreadingFactor": 12}}}}
    up = dec.parse_envelope(json.dumps(cs))
    assert up.gateways[0]["id"] == "0016c001ff10a235" and up.sf == 12
    ttn = {"end_device_ids": {"dev_eui": "0102030405060709"},
           "uplink_message": {"frm_payload": "AXVk", "f_cnt": 7,
                              "rx_metadata": [{"gateway_ids": {"gateway_id": "roof", "eui": "B827EBFFFE000001"},
                                               "rssi": -101, "snr": 2.5}],
                              "settings": {"data_rate": {"lora": {"spreading_factor": 10}}, "frequency": "868300000"}}}
    up = dec.parse_envelope(json.dumps(ttn))
    assert up.gateways == [{"id": "b827ebfffe000001", "name": "roof", "rssi": -101, "snr": 2.5}]
    assert up.sf == 10 and up.fcnt == 7 and up.frequency == 868300000


def test_notifications():
    ack = dec.parse_notification(json.dumps({"applicationID": 1, "devEUI": "24E124527F418093", "acknowledged": True,
                                             "fcnt": 4996, "time": "2026-03-12T06:10:30Z"}))
    assert ack["kind"] == "ack" and ack["deveui"] == "24e124527f418093" and ack["acknowledged"] and ack["fcnt"] == 4996
    join = dec.parse_notification(json.dumps({"devEUI": "24e124527f418093", "devAddr": "0642fa41"}))
    assert join["kind"] == "join" and join["dev_addr"] == "0642fa41"
    info = dec.parse_notification(json.dumps({"tunnel_support": True, "device_info": {
        "eui": "24E124FFFEF00001", "model": "UG63", "firmware_version": "64.0.0.5", "cpu_tempeture": "47"},
        "network_info": {"wan_status": 1, "wan_ip": "10.0.0.2"}}))
    assert info["kind"] == "gateway_info" and info["gateway_id"] == "24e124fffef00001"
    assert info["info"]["cpu_tempeture"] == "47" and info["info"]["wan_ip"] == "10.0.0.2"
    st = dec.parse_notification(json.dumps({"gatewayId": "0016c001ff10a235", "rxPacketsReceived": 10,
                                            "rxPacketsReceivedOk": 9, "txPacketsReceived": 2, "txPacketsEmitted": 2}))
    assert st == {"kind": "gateway_stats", "gateway_id": "0016c001ff10a235", "rx_received": 10, "rx_ok": 9,
                  "tx_received": 2, "tx_emitted": 2}
    conn = dec.parse_notification(json.dumps({"gatewayId": "0016c001ff10a235", "state": "OFFLINE"}))
    assert conn == {"kind": "gateway_state", "gateway_id": "0016c001ff10a235", "online": False}
    # device uplinks are not notifications
    assert dec.parse_notification(json.dumps({"devEUI": "24e1", "data": "AXVk", "fCnt": 1})) is None
    assert dec.parse_notification(json.dumps({"deviceInfo": {"devEui": "0102"}, "devAddr": "01", "fCnt": 3,
                                              "data": "AXVk"})) is None


def test_commands_echo_retry_fail():
    pc = lnk.PendingCommands()
    pc.add("report_interval", bytes.fromhex("ff035802"), 85, 0)
    # first uplink after sending (delivers the downlink) – nothing yet
    assert pc.on_uplink("017564", {}, 10, retries=2) == ([], [])
    # device never answered a setting so far -> unconfirmable: 'sent', and it learns the device does not echo
    resend, done = pc.on_uplink("017564", {}, 20, retries=2)
    assert not resend and done[0]["status"] == "sent" and pc.echoes is False
    # a device that does echo: retried twice, then failed
    pc = lnk.PendingCommands({"echoes": True})
    pc.add("report_interval", bytes.fromhex("ff035802"), 85, 0)
    statuses = []
    for t in range(1, 8):
        resend, done = pc.on_uplink("017564", {}, t, retries=2)
        statuses += [("resend", r["attempts"]) for r in resend] + [(d["status"], d["attempts"]) for d in done]
    assert statuses == [("resend", 2), ("resend", 3), ("failed", 3)], statuses
    # echo on fe channel confirms
    pc.add("report_interval", bytes.fromhex("ff035802"), 85, 100)
    resend, done = pc.on_uplink("0175" + "fe035802", {}, 101, retries=2)
    assert done[0]["status"] == "confirmed" and pc.last["status"] == "confirmed" and not pc.items


def test_commands_state_ack_display():
    pc = lnk.PendingCommands()
    pc.add("switch_1", bytes.fromhex("080100ff"), 85, 0, state={"switch_1": True}, prev={"switch_1": False})
    _, done = pc.on_uplink("", {"switch_1": "on"}, 1, retries=1)
    assert done[0]["status"] == "confirmed" and done[0]["detail"] == "device reports the new state"
    # still the old state after two uplinks -> resent, then failed with prev kept for the revert
    pc.add("switch_1", bytes.fromhex("080100ff"), 85, 0, state={"switch_1": True}, prev={"switch_1": False})
    r1, _ = pc.on_uplink("", {"switch_1": False}, 1, retries=1)
    r2, _ = pc.on_uplink("", {"switch_1": False}, 2, retries=1)
    assert not r1 and r2 and r2[0]["attempts"] == 2
    pc.on_uplink("", {}, 3, retries=1)
    _, done = pc.on_uplink("", {}, 4, retries=1)
    assert done[0]["status"] == "failed" and done[0]["prev"] == {"switch_1": False}
    # confirmed downlink with nothing else to check: the network ACK confirms it
    pc = lnk.PendingCommands({"echoes": False})
    pc.add("reboot", bytes.fromhex("ff10ff"), 85, 0, confirmed=True)
    done = pc.on_ack(True, 5)
    assert done[0]["status"] == "confirmed" and done[0]["detail"] == "acknowledged by the device"
    # NACK -> resent at the next uplink
    pc.add("reboot", bytes.fromhex("ff10ff"), 85, 10, confirmed=True)
    assert pc.on_ack(False, 11) == [] and pc.items["reboot"]["status"] == "not acknowledged"
    resend, _ = pc.on_uplink("", {}, 12, retries=2)
    assert resend and resend[0]["attempts"] == 2
    # DS3604: per-block results
    pc = lnk.PendingCommands()
    pc.add("display text_1, text_2", b"\xfb\x01", 85, 0, results=[[1, 0], [1, 1]])
    _, done = pc.on_uplink("", {"update_content_result": [{"template_id": 1, "block_id": 0, "result": "success"}]}, 1, 2)
    assert not done and pc.items["display text_1, text_2"]["results"] == [[1, 1]]
    _, done = pc.on_uplink("", {"update_content_result": [{"template_id": 1, "block_id": 1, "block_name": "text_2",
                                                            "result": "content is too long"}]}, 2, 2)
    assert done[0]["status"] == "failed" and done[0]["detail"] == "text_2: content is too long"
    # migration from the 0.17 format
    meta = {"pending": {"report_interval": {"hex": "ff035802", "value": 600, "sent": 5}}}
    pc = lnk.PendingCommands.from_meta(meta)
    assert pc.items["report_interval"]["value"] == 600 and "pending" not in meta


def test_commands_regressions():
    # a device that echoes settings must not get a reboot resent (reboot is never echoed)
    pc = lnk.PendingCommands({"echoes": True})
    pc.add("reboot", bytes.fromhex("ff10ff"), 85, 0, echo=False)
    pc.on_uplink("017564", {}, 1, retries=2)
    resend, done = pc.on_uplink("017564", {}, 2, retries=2)
    assert not resend and done[0]["status"] == "sent" and pc.echoes is True
    # an un-echoed reboot does not teach "this device never echoes"
    pc = lnk.PendingCommands()
    pc.add("reboot", bytes.fromhex("ff10ff"), 85, 0, echo=False)
    pc.on_uplink("", {}, 1, 2); pc.on_uplink("", {}, 2, 2)
    assert pc.echoes is None
    # the ACK of a resend belongs to the resend, not to the next command
    pc = lnk.PendingCommands({"echoes": True})
    pc.add("report_interval", bytes.fromhex("ff035802"), 85, 0, confirmed=True)
    pc.on_ack(True, 1)                                       # delivered, waiting for the echo
    pc.on_uplink("", {}, 2, 2)
    resend, _ = pc.on_uplink("", {}, 3, 2)                   # no echo -> resent
    pc.add("led_indicator", bytes.fromhex("ff2f01"), 85, 4, confirmed=True)
    pc.on_ack(True, 5)
    assert pc.items["report_interval"]["status"] == "delivered" and "delivered" not in pc.items["led_indicator"]
    # byte-aligned echo match only
    pc = lnk.PendingCommands({"echoes": True})
    pc.add("x", bytes.fromhex("ff0358"), 85, 0)
    _, done = pc.on_uplink("0ff03580", {}, 1, 2)             # 'ff0358' appears half a byte off
    assert not done


def test_link_stats_and_quality():
    ls = lnk.LinkStats()
    for f in (1, 2, 3, 6, 7):                       # 4 and 5 lost
        ls.update("2026-10-15", f * 600.0, f, [{"id": "gw1", "name": "Roof", "rssi": -100, "snr": 3}])
    assert ls.received == 5 and ls.expected == 7 and ls.loss() == 28.6
    assert ls.is_duplicate(7, 7 * 600.0 + 2) and not ls.is_duplicate(8, 7 * 600.0 + 2)
    ls.update("2026-10-15", 5000.0, 1, [])           # counter reset (rejoin) is not loss
    assert ls.expected == 8 and ls.received == 6
    ls.update("2026-10-16", 90000.0, 2, [])
    assert ls.loss_yesterday == 25.0 and ls.received == 1 and ls.heard_by(90000.0, 86400)[0]["name"] == "Roof"
    assert lnk.link_quality(-60, 9, 7) == "excellent"        # margin 16.5
    assert lnk.link_quality(-110, -6, 12) == "good"          # margin 14
    assert lnk.link_quality(-115, -14, 12) == "fair"         # margin 6
    assert lnk.link_quality(-121, -18, 12) == "poor"
    assert lnk.link_quality(-127, 9, 7) == "poor"            # RSSI cap
    assert lnk.link_quality(None, None, 7) is None
    assert "SF12" in lnk.link_advice("fair", 12, None, 1) and lnk.link_advice("excellent", 7, 0, 2) == "OK"


def test_gateway_stats():
    gs = lnk.GatewayStats()
    rx = [{"id": "gw1", "name": "Local Gateway", "rssi": -60}, {"id": "gw2", "name": None, "rssi": -100}]
    assert gs.uplink("2026-10-15", 3600 * 10 + 5, "dev1", rx) == ["gw1", "gw2"]
    assert gs.uplink("2026-10-15", 3600 * 10 + 65, "dev2", rx[:1]) == []
    gs.uplink("2026-10-15", 3600 * 10 + 70, "dev2", rx[:1], duplicate=True)
    assert gs.counts["uplinks"] == 2 and gs.counts["duplicates"] == 1
    assert gs.gateways["gw1"]["packets_today"] == 3 and gs.gateways["gw1"]["devices_today"] == ["dev1", "dev2"]
    assert gs.packets_last_hour("gw1", 3600 * 10 + 100) == 3 and gs.hourly("gw1", 3600 * 10 + 100)[-1] == 3
    assert gs.online("gw2", 3600 * 10 + 300, 900) is True and gs.online("gw2", 3600 * 12, 900) is False
    gs.state("gw2", 3600 * 12 + 1, True)                      # ChirpStack connection state wins
    assert gs.online("gw2", 3600 * 12 + 2, 900) is True
    assert gs.info("gw3", 50000, {"model": "UG63", "cpu_tempeture": "45"}) and gs.gateways["gw3"]["name"] == "UG63 gw3"
    gs.count("joins", "2026-10-16")
    assert gs.counts == {"uplinks": 0, "duplicates": 0, "downlinks": 0, "joins": 1, "acks": 0, "nacks": 0,
                         "errors": 0} and gs.gateways["gw1"]["packets_today"] == 0


def test_ds3604_encode_and_decode():
    f = dec.encode_ds3604_content(2, "text_3", "Free")
    assert f.hex() == "fb0142" + "04" + b"Free".hex()
    d = dec.decode_ds3604(bytes.fromhex("fb0100054d696c6573" + "fa010000" + "fa010a03" + "ff7301"))
    assert d["template_1"] == {"text_1": "Miles"} and d["current_template_id"] == 2
    assert d["update_content_result"] == [{"template_id": 1, "block_id": 0, "block_name": "text_1", "result": "success"},
                                          {"template_id": 1, "block_id": 10, "block_name": "qrcode",
                                           "result": "content is too long"}]
    frames = [dec.encode_ds3604_content(1, f"text_{n}", "x" * 20) for n in range(1, 6)]   # 24 bytes each
    assert [len(p) for p in dec.ds3604_frames(frames, 51)] == [48, 48, 24]
    try:
        dec.ds3604_frames([dec.encode_ds3604_content(1, "text_1", "x" * 60)], 51)
        raise AssertionError("expected ValueError")
    except ValueError:
        pass



def _dev(name, online=True, battery=80, low=False, **values):
    return {"deveui": name.upper(), "name": name, "model": "AM307", "online": online, "battery": battery,
            "battery_low": low, "values": values, "units": {"tvoc": "μg/m³"}, "last_seen_text": "15 Oct 09:12",
            "command_failed": None}


def test_air_quality_levels():
    assert bc.air_quality({"co2": 600, "pm2_5": 5}) == ("Good", 100)
    level, score = bc.air_quality({"co2": 1000, "pm2_5": 5})
    assert level == "Moderate" and 80 < score < 100
    assert bc.air_quality({"co2": 1300}, co2_alert=1200)[0] == "Poor"
    assert bc.air_quality({"pm2_5": 80})[0] == "Unhealthy"
    assert bc.air_quality({"temperature": 22}) == (None, None)


def test_compute_building():
    devices = [_dev("Office AM307", co2=948, temperature=23.6, humidity=41, pm2_5=9, tvoc=200),
               _dev("Meeting AM307", co2=1340, temperature=25.1, humidity=58, pm2_5=7, tvoc=400),
               _dev("GS601", co2=None, tvoc=3),                       # TVOC index -> different unit, ignored
               _dev("Back door", online=False), _dev("Fridge", battery=14, low=True)]
    devices[2]["units"] = {"tvoc": None}
    areas = {"Open office": {"temperature": 23.6, "humidity": 41, "co2": 948, "comfort": 85, "occupied": True,
                             "people": 34},
             "Meeting room 1": {"temperature": 25.1, "humidity": 58, "co2": 1340, "comfort": 54, "occupied": True,
                                "people": 8},
             "Kitchen": {"temperature": 22.9, "humidity": 63, "co2": 720, "comfort": 72, "occupied": False,
                         "people": None}}
    gws = [{"name": "Roof", "online": True}, {"name": "Basement", "online": False}]
    b = bc.compute_building(devices, areas, gws, co2_alert=1200, area_order=["Meeting room 1", "Open office"])
    assert b["areas"] == ["Meeting room 1", "Open office"]                    # configured order, others left out
    assert b["averages"]["co2"] == 1144 and b["averages"]["tvoc"] == 300      # GS601 index not averaged
    assert b["air_quality"] == "Moderate" and b["comfort"] == 70 and b["comfortable_areas"] == 1
    assert b["systems"] == round(100 * 4 / 7)            # 3 healthy devices + 1 gateway of 5 + 2
    assert b["people"] == 42 and b["occupied_areas"] == 2
    assert b["health"] == round(0.4 * 70 + 0.4 * b["air_score"] + 0.2 * b["systems"])
    kinds = [(a["severity"], a["where"], a["what"]) for a in b["alerts"]]
    assert ("serious", "Meeting room 1", "CO₂ 1,340 ppm") in kinds and ("serious", "Back door", "Offline") in kinds
    assert ("warning", "Fridge", "Battery 14 %") in kinds and ("serious", "Basement", "Gateway offline") in kinds
    assert kinds[0][0] == "serious" and kinds[-1][0] == "warning"
    assert not any(a["where"] == "Kitchen" for a in b["alerts"])             # not on the dashboard list
    empty = bc.compute_building([], {}, [])
    assert empty["health"] is None and empty["alerts"] == [] and empty["systems"] is None


def test_compute_retail():
    rc = _load("retail_calc")
    devices = [
        {"name": "Front door", "area": "Store", "kind": "counter", "in_today": 912, "out_today": 890},
        {"name": "Mall entrance", "area": "Store", "kind": "counter", "in_today": 301, "out_today": 286},
        {"name": "Promo end-cap", "area": "Store", "kind": "zone", "occ_person_minutes": 160, "occ_sessions": 40,
         "people_now": 4},
        {"name": "Checkout", "area": "Store", "kind": "staff", "occ_occupied_s": 6 * 3600 + 12 * 60, "people_now": 1},
    ]
    r = rc.compute_retail(devices, person_minutes=18000, peak=118, peak_at="13:00", visitors_yesterday=1150)
    assert r["visitors_today"] == 1213 and r["out_today"] == 1176 and r["in_store_now"] == 37
    assert r["peak_today"] == 118 and r["peak_today_at"] == "13:00" and r["compare_pct"] == 5
    # no measured dwell on these devices -> Little's-Law estimate (person-minutes / visitors)
    assert r["dwell_source"] == "estimated" and r["avg_dwell"] == "14m"
    # entrances sorted by footfall, store total is not a row (the card adds it)
    assert [e["device"] for e in r["entrances"]] == ["Front door", "Mall entrance"]
    assert r["entrances"][0]["net"] == 22
    # one customer zone (dwell) and one staff zone (coverage)
    assert len(r["zones"]) == 1 and r["zones"][0]["avg_dwell"] == "4m 00s"
    assert r["staff_coverage"] == "6h 12m" and r["staff_zones"][0]["name"] == "Checkout"
    # a device that reports dwell directly (VS350) switches the source to measured
    r2 = rc.compute_retail([{"name": "Passage", "kind": "counter", "in_today": 100, "out_today": 90, "dwell_s": 300}],
                           person_minutes=5000, visitors_yesterday=None)
    assert r2["dwell_source"] == "measured" and r2["avg_dwell"] == "5m 00s" and r2["compare_pct"] is None
    empty = rc.compute_retail([])
    assert empty["visitors_today"] == 0 and empty["avg_dwell"] is None and empty["entrances"] == []


def test_persistence_save_delays():
    # A tracker that saves from a 60 s interval must use a delay < 60 s; otherwise the next tick resets the timer
    # before it fires and the history only ever persists on a clean shutdown (lost on a crash). Regression guard
    # for the area / retail / hub trackers.
    import re
    for mod in ("fleet", "retail", "hub"):
        src = (PKG / f"{mod}.py").read_text(encoding="utf-8")
        for m in re.finditer(r"async_delay_save\([^,]+,\s*(\d+)\s*\)", src):
            assert int(m.group(1)) < 60, f"{mod}: {m.group(0)} resets against the 60 s tick"


def test_compute_washroom():
    wc = _load("washroom_calc")
    devs = [
        {"area": "L1 Men", "name": "odour", "core": True, "odour": "Fresh", "co2": 620, "sound_db": 48},
        {"area": "L1 Men", "name": "vape", "core": True, "vape": True},
        {"area": "L1 Men", "name": "Soap", "core": True, "remaining": 64, "supply_name": "Soap"},
        {"area": "L1 Men", "name": "Paper", "core": True, "remaining": 31, "supply_name": "Paper"},
        {"area": "L1 Men", "name": "ctr", "core": True, "visits_since_clean": 74, "clean_due": False,
         "clean_visits": 100, "occupied": True, "people": 2},
        {"area": "L2 Women", "name": "odour2", "core": True, "odour": "Strong", "co2": 1180},
        {"area": "L2 Women", "name": "Soap2", "core": True, "remaining": 4, "supply_name": "Soap"},
        {"area": "L2 Women", "name": "ctr2", "core": True, "visits_since_clean": 103, "clean_due": True,
         "clean_visits": 100},
        {"area": "Office", "name": "office co2", "core": False, "co2": 900},   # no core device → not a washroom
    ]
    r = wc.compute_washroom(devs)
    assert r["count"] == 2 and r["need_cleaning"] == 1 and r["low_supplies"] == 1 and r["alerts"] == 1
    assert r["occupied_now"] == 1 and r["odour_issues"] == 1          # L2 Strong odour
    assert [rm["area"] for rm in r["rooms"]] == ["L1 Men", "L2 Women"]  # the vaping room sorts first
    l1 = r["rooms"][0]
    assert l1["supplies"][0]["name"] == "Paper" and l1["supplies"][0]["remaining"] == 31   # lowest first
    assert any(i["text"] == "Vaping detected" for i in l1["issues"]) and l1["attention"]
    assert not any(rm["area"] == "Office" for rm in r["rooms"])
    assert wc.compute_washroom([])["count"] == 0


def test_washroom_dashboard_and_tags():
    import yaml as _yaml
    w = _yaml.safe_load((PKG.parents[1] / "dashboards" / "washroom.yaml").read_text(encoding="utf-8"))
    types = {c["type"] for v in w["views"] for c in _dcards(v)}
    assert {"custom:milesight-washroom-band", "custom:milesight-washroom-card", "custom:milesight-page-header"} <= types
    # washroom devices (odour / supplies / occupancy / vape) and the toilet purpose tag the site "washroom"
    assert "washroom" in mdl.device_tags("GS301") and "washroom" in mdl.device_tags("WS201")
    assert "washroom" in mdl.device_tags("VS330") and "washroom" in mdl.device_tags("GS601")
    assert "washroom" in mdl.device_tags("AM307", {"purpose": "toilet"})
    assert "washroom" not in mdl.device_tags("AM307")
    res = (PKG / "resources.py").read_text(encoding="utf-8")
    assert '"washroom.yaml"' in res and '{"washroom"}' in res


def test_retail_dashboard_structure():
    import yaml as _yaml
    r = _yaml.safe_load((PKG.parents[1] / "dashboards" / "retail.yaml").read_text(encoding="utf-8"))
    cards = [c for v in r["views"] for c in _dcards(v)]
    types = {c["type"] for c in cards}
    assert {"custom:milesight-retail-band", "custom:milesight-footfall-card", "custom:milesight-zones-card"} <= types
    # it reuses the cold-chain, power and air cards, so a store sees one page for everything
    assert {"custom:milesight-coldchain-band", "custom:milesight-mains-card", "custom:milesight-air-card"} <= types
    # retail installs only on a people-counter site, and the people counters tag the site "retail"
    res = (PKG / "resources.py").read_text(encoding="utf-8")
    assert '"retail.yaml"' in res and '{"retail"}' in res
    assert "retail" in mdl.device_tags("VS133") and "retail" in mdl.device_tags("VS121")
    assert "retail" not in mdl.device_tags("VS341")      # presence-only, not people counting


def test_dashboard_config_and_templates():
    import jinja2
    # production command-center landing: status band + alerts + purpose-fit domain grid, by site tags
    ctx = {"title": "Green Acres", "site": "sensor.site", "open_alerts": "sensor.open", "outside": "sensor.out",
           "tags": ["tank", "cold_chain", "pump", "comfort"],
           "nav": [("Farm", "milesight-farm", "mdi:tractor-variant"), ("Water", "milesight-water", "mdi:water-percent")]}
    cfg = dcfg.build_config(ctx)
    view = cfg["views"][0]
    assert view["type"] == "sections" and [b["name"] for b in view["badges"]] == ["Outside"]
    secs = view["sections"]
    heads = [next((c.get("heading") for c in s_["cards"] if c["type"] == "heading"), None) for s_ in secs]
    # single pane of glass: header, status hero, needs-attention (all headless), then the Systems grid — no Site
    assert heads == [None, None, None, "Systems"], heads
    assert not any(c["type"] == "custom:milesight-alerts-card" for s_ in secs for c in s_["cards"])
    # masthead (with the shortcut nav on — not disabled) + first-run checklist lead
    assert secs[0]["cards"][0]["type"] == "custom:milesight-page-header"
    assert secs[0]["cards"][0].get("nav") is not False
    assert secs[0]["cards"][1]["type"] == "custom:milesight-onboarding"
    assert secs[0]["cards"][0].get("grid_options", {}).get("columns") == "full"
    # status hero (lead) + collapsing needs-attention card
    assert any(c["type"] == "custom:milesight-status-band" and c.get("lead") for c in secs[1]["cards"])
    assert any(c["type"] == "custom:milesight-attention-card" for c in secs[2]["cards"])
    # one Systems card lays out every system as equal-size panels (it self-discovers; no per-domain cards)
    assert any(c["type"] == "custom:milesight-systems-card" for c in secs[3]["cards"])
    assert not any(c["type"] == "custom:milesight-domain-card" for s_ in secs for c in s_["cards"])
    # no separate "Dashboards" button grid, and no "Site" footer any more
    assert not any(c["type"] == "button" for s_ in secs for c in s_["cards"])
    assert not any(c.get("content", "").startswith("{% set s") for s_ in secs for c in s_["cards"])
    json.dumps(cfg)                                                       # storable
    # the classic-gauge fallback helper still works (used by the Live views)
    dl_ = _load("dashboard_live")
    dc_ = _load("dashboard_config")
    dc_.set_classic(True)
    g2 = dc_._gauge("sensor.x", "T", 0, 100, [(0, "var(--success-color)")])
    dc_.set_classic(False)
    assert dl_.gauge_of(g2)["type"] == "gauge"
    # the Systems card self-discovers, so it is present even with no operational tags (no Site footer either)
    bare = dcfg.build_config({"title": "X", "site": "sensor.s", "tags": [], "nav": []})
    bare_cards = [c for s_ in bare["views"][0]["sections"] for c in s_["cards"]]
    assert any(c["type"] == "custom:milesight-systems-card" for c in bare_cards)
    assert not any(c.get("content", "").startswith("{% set s") for c in bare_cards)

    env = jinja2.Environment()
    env.filters["select"] = lambda xs: [x for x in xs if x]
    site = {"logo": "/local/logo.png", "site": "Head office", "address": "1 Main Rd, Cape Town",
            "contact": "Sam Smith", "phone": "+27 21 000 0000", "email": "fm@example.com", "alerts": 2,
            "status": "2 items need attention"}
    class Now:
        def strftime(self, f): return "Wednesday 15 October 2026 · 14:32"
    # the site banner helper is still unit-tested directly (it is reused for the site identity block)
    banner = env.from_string(dcfg._banner("sensor.s")).render(
        state_attr=lambda e, a: site.get(a), states=lambda e: "Acme Facilities", now=Now)
    assert "<h2>Acme Facilities</h2>" in banner and "Head office · 1 Main Rd, Cape Town" in banner
    assert "Facilities: Sam Smith · +27 21 000 0000 · <a href=\"mailto:fm@example.com\">" in banner
    assert '<ha-alert alert-type="warning">2 items need attention</ha-alert>' in banner
    site.update(contact=None, phone=None, email=None, alerts=0, logo=None)
    banner = env.from_string(dcfg._banner("sensor.s")).render(
        state_attr=lambda e, a: site.get(a), states=lambda e: "Acme", now=Now)
    assert "Facilities" not in banner and "<img" not in banner and "All systems normal" in banner



def test_uc300_modbus_after_setting_reply():
    import struct
    # a reply to 'reporting interval' (ff03) or 'output control' (ff93) before the Modbus values must not hide them
    d = dec.decode_uc300(bytes.fromhex("ff035802" + "ff19000102d204"))
    assert d == {"report_interval": 600, "modbus_chn_1": 1234}
    d = dec.decode_uc300(bytes.fromhex("ff93010100000000" + "ff190104" + "07" + struct.pack("<f", 23.5).hex()
                                       + "ff1502"))
    assert d == {"modbus_chn_2": 23.5, "modbus_chn_3_alarm": "read error"}
    assert mdl.dynamic_spec("modbus_chn_2").name == "Modbus channel 2"


def test_channel_map():
    m, err = chm.parse_channel_map(
        "# comment\n3; Tank pressure; bar; 0.01\n3.2 | Flow | m³/h | 0.1 | 0 | volume_flow_rate | 1\n"
        "adc_1; Borehole level; m; 4-20>0-10; ; ; 2\npt100_1; Cold room; °C\ngpio_counter_1; Water; L; ; ; water\n"
        "ch5; ; kPa; -; 2   # inline comment\n")
    assert err == [], err
    p = m["modbus_chn_3"]
    assert (p.name, p.unit, p.device_class, p.state_class) == ("Tank pressure", "bar", "pressure", "measurement")
    assert p.apply(1234) == 12.34 and p.apply("read error") == "read error" and p.apply(True) is True
    f = m["modbus_chn_3_reg_2"]
    assert f.device_class == "volume_flow_rate" and f.decimals == 1 and f.apply(123) == 12.3
    lvl = m["adc_1"]
    assert lvl.apply(4) == 0 and lvl.apply(20) == 10 and lvl.apply(12) == 5 and lvl.device_class == "distance"
    assert m["pt100_1"].device_class == "temperature" and m["pt100_1"].scale == 1
    assert m["gpio_counter_1"].state_class == "total_increasing"
    c5 = m["modbus_chn_5"]
    assert c5.name == "Modbus channel 5" and c5.apply(10) == 12 and c5.device_class == "pressure"
    _, err = chm.parse_channel_map("x9; a\n3; a; b; abc\n2; ok\n2; dup\n4; a; u; 1; 0; colour\n6;a;;;;;9\n7;a;;;;;;sum")
    assert len(err) == 6 and "unknown channel" in err[0] and "numbers" in err[1] and "twice" in err[2]
    assert "device class" in err[3] and "decimals" in err[4] and "state class" in err[5]
    assert chm.channel_key("3/2") == "modbus_chn_3_reg_2" and chm.channel_key("ADC_2") == "adc_2"
    specs = mdl.channel_specs(m)
    assert {s.key for s in specs} == set(m) and next(s for s in specs if s.key == "adc_1").precision == 2


def test_level_models_contents_and_card():
    # dam + waste were added as contents (they also pick the level-model card's shape)
    assert {"water", "fuel", "feed", "dam", "waste"} <= set(tnk.CONTENTS)
    assert tnk.DEFAULT_DENSITY["dam"] == 1000 and tnk.DEFAULT_DENSITY["waste"] == 0
    cfg = tnk.tank_config({"tank_contents": "waste"})
    assert cfg.contents == "waste" and not cfg.is_silo
    assert tnk.tank_config({"tank_contents": "feed"}).is_silo
    # the level-model card is on the Water dashboard and the contents have UI labels
    import yaml
    wd = yaml.safe_load((PKG.parents[1] / "dashboards" / "tanks_and_alerts.yaml").read_text(encoding="utf-8"))
    types = {c["type"] for v in wd["views"] for c in _dcards(v)}
    assert "custom:milesight-level-model-card" in types
    import json
    # the tank_contents select has UI labels for dam and waste
    tc = _find_tank_contents(json.loads((PKG / "strings.json").read_text(encoding="utf-8")))
    assert tc and "dam" in tc and "waste" in tc


def _find_tank_contents(obj):
    if isinstance(obj, dict):
        if "tank_contents" in obj and isinstance(obj["tank_contents"], dict) and "options" in obj["tank_contents"]:
            return obj["tank_contents"]["options"]
        for v in obj.values():
            r = _find_tank_contents(v)
            if r:
                return r
    return None


def test_tank_geometry():
    vc = tnk.TankConfig("vertical_cylinder", height_mm=2000, diameter_mm=1000)
    assert abs(tnk.capacity_l(vc) - 1570.8) < 0.1 and abs(tnk.volume_l(vc, 1000) - 785.4) < 0.1
    assert tnk.volume_l(vc, 5000) == tnk.capacity_l(vc) and tnk.volume_l(vc, -5) == 0
    hc = tnk.tank_config({"tank_shape": "horizontal_cylinder", "tank_diameter_mm": 1000, "tank_length_mm": 2000,
                          "install_height_mm": 1200})
    assert hc.height_mm == 1000 and hc.empty_distance_mm == 1200
    full = tnk.capacity_l(hc)
    assert abs(full - 1570.8) < 0.1 and abs(tnk.volume_l(hc, 500) - full / 2) < 0.1
    assert tnk.volume_l(hc, 250) < full * 0.25                       # less than linear near the bottom
    assert tnk.level_mm(hc, "distance", 700) == 500 and tnk.level_mm(hc, "distance", 1300) == 0
    rect = tnk.TankConfig("rectangular", height_mm=1000, length_mm=2000, width_mm=1000)
    assert tnk.capacity_l(rect) == 2000
    silo = tnk.TankConfig("cone_bottom", height_mm=6000, diameter_mm=3000, cone_mm=2000)
    cone = 3.14159265 * 1500 ** 2 * 2000 / 3 / 1e6
    assert abs(tnk.volume_l(silo, 2000) - cone) < 1 and abs(tnk.volume_l(silo, 1000) - cone / 8) < 1
    lin = tnk.TankConfig("linear", height_mm=1000, capacity_l=5000)
    assert tnk.volume_l(lin, 250) == 1250 and tnk.capacity_l(lin) == 5000
    swl = tnk.tank_config({"tank_shape": "vertical_cylinder", "tank_height_mm": 3000, "tank_diameter_mm": 2000,
                           "tank_probe_offset_mm": 100})
    assert tnk.level_mm(swl, "depth", 150) == 1600 and tnk.level_mm(swl, "depth", None) is None
    assert not tnk.tank_config({}).enabled and tnk.tank_config({"tank_shape": "rectangular"}).enabled is False
    assert mdl.tank_source("EM400-UDL") == "distance" and mdl.tank_source("EM500-SWL") == "depth"
    assert mdl.tank_source("EM400-TLD") is None and mdl.tank_source("EM300-TH") is None
    assert mdl.tank_source("EM310-UDL") == mdl.tank_source("EM410-RDL") == mdl.tank_source("EM500-UDL") == "distance"


def test_tank_usage_refill_and_drop():
    cfg = tnk.TankConfig("linear", height_mm=1000, capacity_l=10000, drop_pct=5, drop_minutes=60, density=840)
    tr = tnk.TankTracker()
    t0 = T("2026-10-01 00:00")
    for h in range(0, 48):                     # 2 days, hourly, 240 L/day with ±20 L jitter
        jitter = 20 if h % 2 else -20
        assert tr.update(cfg, t0 + h * 3600, 8000 - h * 10 + jitter) == []
    v = tr.values(cfg, t0 + 47 * 3600, 8000 - 470 + 20)
    assert 200 <= v["tank_usage_per_day"] <= 270, v
    assert 25 <= v["tank_days_left"] <= 40 and v["tank_fill"] == 75.5 and v["tank_mass"] == round(7550 * 0.84, 1)
    assert v["tank_low"] is False and v["tank_sudden_drop"] is False and v["tank_empty_at"] > t0
    t = t0 + 48 * 3600
    assert tr.update(cfg, t, 9900) == []                      # big rise: waits for confirmation
    ev = tr.update(cfg, t + 600, 9895)
    assert ev and ev[0]["type"] == "refill" and ev[0]["added"] > 2000, ev
    use = tr.values(cfg, t + 600, 9895)["tank_usage_per_day"]
    assert 200 <= use <= 270, use                              # a refill is not 'negative usage'
    # one echo glitch (drop and back) is ignored: no alarm, no refill
    assert tr.update(cfg, t + 1200, 8000) == [] and tr.update(cfg, t + 1800, 9890) == []
    assert tr.values(cfg, t + 1800, 9890)["tank_sudden_drop"] is False
    # a real drop: 600 L within 30 minutes, confirmed by the next reading
    assert tr.update(cfg, t + 2400, 9300) == []
    ev = tr.update(cfg, t + 3000, 9295)
    assert ev and ev[0]["type"] == "sudden_drop" and ev[0]["amount"] >= 595, ev
    v = tr.values(cfg, t + 3000, 9295)
    assert v["tank_sudden_drop"] is True and v["tank_drop_amount"] >= 595
    assert tr.update(cfg, t + 3600, 9290) == []                # latched, no repeat event
    tr.clear_alarm(t + 3700)
    assert tr.update(cfg, t + 4200, 9285) == []                # cleared: the old drop does not fire again
    assert tr.values(cfg, t + 4200, 9285)["tank_sudden_drop"] is False
    tr.mark_refilled(t + 5000, 9285)
    assert tr.values(cfg, t + 5000, 9285)["tank_last_refill"] == t + 5000
    low = tnk.TankConfig("linear", height_mm=1000, capacity_l=1000, low_pct=20)
    assert tnk.TankTracker().values(low, 0, 150)["tank_low"] is True
    assert tnk.TankTracker().values(low, 0, None)["tank_low"] is None
    # slow pump refill (+60 L per reading, below the 5 % step) is a refill, and does not wipe out usage
    slow = tnk.TankConfig("linear", height_mm=1000, capacity_l=1560, refill_pct=5)
    tr = tnk.TankTracker()
    for h in range(72):
        tr.update(slow, t0 + h * 3600, 1500 - h * 20)
    before = tr.values(slow, t0 + 71 * 3600, 80)["tank_usage_per_day"]
    evs = []
    for k in range(1, 6):
        evs += tr.update(slow, t0 + 71 * 3600 + k * 900, 80 + 60 * k)
    assert [e["type"] for e in evs] == ["refill"] and tr.s["last_refill"]["added"] == 300
    after = tr.values(slow, t0 + 71 * 3600 + 5 * 900, 380)["tank_usage_per_day"]
    assert before > 400 and after > 400, (before, after)
    # thinning: readings every 2 or 5 minutes keep about one sample per 10 minutes
    for step in (120, 300):
        tr = tnk.TankTracker()
        for i in range(60):
            tr.update(cfg, t0 + i * step, 5000 - i)
        assert len(tr.s["samples"]) <= 60 * step / 480 + 2, (step, len(tr.s["samples"]))
    assert tr.update(cfg, t0 - 10, 1) == []                    # out of order ignored
    st = tnk.TankTracker(json.loads(json.dumps(tr.s)))         # survives a restart
    assert st.s["samples"] == tr.s["samples"]
    st.check_config(cfg)
    assert st.s["samples"]
    st.check_config(tnk.TankConfig("linear", height_mm=1000, capacity_l=20000))   # new size: start afresh
    assert st.s["samples"] == []


def test_alert_escalation():
    cfg = alr.AlertSettings(primary=["notify.a"], backup=["notify.b"], escalate_min=15, repeat_min=30,
                            quiet_start=22, quiet_end=6, dedupe_min=30, action_title="Start pump")
    eng = alr.AlertEngine()
    day = datetime(2026, 10, 16, 14, 0, tzinfo=TZ)
    night = datetime(2026, 10, 16, 23, 0, tzinfo=TZ)
    t = T("2026-10-16 14:00")
    low = {"t:low": {"title": "Tank low – Diesel", "message": "low", "severity": "warning", "category": "tank",
                     "action": True}}
    out = eng.update(low, t, day, cfg)
    assert [m["kind"] for m in out] == ["new"] and out[0]["targets"] == ["notify.a"] and out[0]["action"] == "Start pump"
    aid = out[0]["id"]
    data = alr.notify_data(out[0])
    assert [a["action"] for a in data["data"]["actions"]] == [f"MSL_ACK_{aid}", f"MSL_SNZ_{aid}", f"MSL_RUN_{aid}"]
    assert data["data"]["tag"] == f"milesight_{aid}" and "push" not in data["data"]
    assert eng.update(low, t + 600, day, cfg) == []                    # not yet
    out = eng.update(low, t + 900, day, cfg)
    assert out[0]["kind"] == "escalated" and out[0]["targets"] == ["notify.a", "notify.b"]
    out = eng.update(low, t + 900 + 1800, day, cfg)
    assert out[0]["kind"] == "reminder" and out[0]["targets"] == ["notify.a", "notify.b"]
    # clear(): manually resolve an alert now — it leaves the open list and the phones get a 'cleared' notice
    ce = alr.AlertEngine()
    ce.update(low, t, day, cfg)
    caid = ce.alerts["t:low"]["id"]
    cleared = ce.clear(caid, t + 100, "Juan")
    assert cleared and cleared[0]["kind"] == "cleared" and "by Juan" in cleared[0]["message"]
    assert ce.alerts["t:low"]["resolved_at"] == t + 100 and not ce.open_alerts()   # off the open list
    assert ce.clear(caid, t + 200) == []                                            # already cleared → no-op

    acks = eng.acknowledge(aid, t + 3000, "Juan")
    assert acks[0]["kind"] == "acknowledged" and "by Juan" in acks[0]["message"] and not eng.unacknowledged()
    assert "actions" not in alr.notify_data(acks[0])["data"]
    assert eng.update(low, t + 9000, day, cfg) == []                   # acknowledged: quiet
    assert eng.update({}, t + 9100, day, cfg) == []                     # resolved – but wait 5 min for flapping
    assert eng.update(low, t + 9200, day, cfg) == [] and eng.alerts["t:low"]["flaps"] == 1   # back: continues
    assert eng.update({}, t + 9300, day, cfg) == []
    out = eng.update({}, t + 9300 + 300, day, cfg)
    assert out[0]["kind"] == "resolved" and set(out[0]["targets"]) == {"notify.a", "notify.b"}
    out = eng.update(low, t + 9300 + 600, day, cfg)                   # back after 'resolved' was sent: tell again
    assert out[0]["kind"] == "again" and out[0]["id"] == aid and out[0]["title"].startswith("Again")
    eng.update({}, t + 9300 + 700, day, cfg)
    eng.update({}, t + 9300 + 1000, day, cfg)                          # resolved again
    out = eng.update(low, t + 9300 + 1000 + 3600, day, cfg)           # much later: a new alert with a new id
    assert out[0]["kind"] == "new" and out[0]["id"] != aid
    # escalation is not postponed by reminders
    e2 = alr.AlertEngine()
    c2 = alr.AlertSettings(primary=["notify.a"], backup=["notify.b"], escalate_min=15, repeat_min=5)
    kinds = [m["kind"] for i in range(0, 21) for m in e2.update(low, t + i * 60, day, c2)]
    assert kinds[:4] == ["new", "reminder", "reminder", "escalated"], kinds
    # alerts of a device that is not loaded yet are kept, not resolved
    e3 = alr.AlertEngine()
    e3.update({"dev1:leak": {"title": "Leak", "message": "m", "severity": "critical", "category": "safety"}}, t, day, cfg)
    assert e3.update({}, t + 900, day, cfg, keep=("dev1:",)) == [] and e3.alerts["dev1:leak"]["resolved_at"] is None
    # quiet hours: warnings wait, critical go out
    eng = alr.AlertEngine()
    leak = {"d:leak": {"title": "Water leak", "message": "leak", "severity": "critical", "category": "safety"}}
    out = eng.update({**low, **leak}, t, night, cfg)
    assert [m["key"] for m in out] == ["d:leak"] and out[0]["critical"]
    crit = alr.notify_data(out[0])["data"]
    assert crit["push"]["interruption-level"] == "critical" and crit["channel"] == "alarm_stream"
    assert eng.alerts["t:low"]["held"] is True
    morning = datetime(2026, 10, 17, 6, 5, tzinfo=TZ)
    out = eng.update({**low, **leak}, t + 8 * 3600, morning, cfg)
    assert {m["key"]: m["kind"] for m in out} == {"t:low": "new", "d:leak": "escalated"}
    # categories filter and disabled
    assert alr.AlertEngine().update(low, t, day, alr.AlertSettings(primary=["notify.a"], categories=("safety",))) == []
    eng = alr.AlertEngine()
    assert eng.update(low, t, day, alr.AlertSettings()) == [] and len(eng.unacknowledged()) == 1
    assert alr.in_quiet(23.5, 22, 6) and alr.in_quiet(1, 22, 6) and not alr.in_quiet(12, 22, 6)
    assert alr.in_quiet(13, 12, 14) and not alr.in_quiet(14, 12, 14) and not alr.in_quiet(3, None, 6)
    # device alerts from values
    al = alr.device_alerts("Diesel", "abc", {"leak_active": True, "tank_low": True, "tank_fill": 12.0,
                                             "tank_days_left": 3.5, "tank_sudden_drop": True,
                                             "tank_drop_amount": 450.0, "online": False, "battery_low": True,
                                             "battery": 9}, "Yard")
    assert set(al) == {"abc:leak_active", "abc:tank_low", "abc:tank_drop", "abc:offline", "abc:battery"}
    assert al["abc:tank_low"]["message"] == "Diesel (Yard) is low (12 % left, about 3.5 days)."
    assert "450 L" in al["abc:tank_drop"]["message"] and al["abc:tank_drop"]["severity"] == "critical"
    assert alr.device_alerts("x", "e", {"online": None, "leak_active": False}) == {}

    # sensor-widget alerts: air quality, weather, vibration, soil (flags set by the role sensors)
    sa = alr.device_alerts("Line 2 motor", "m2", {
        "air_breaches": [{"label": "CO₂", "value": 1180, "unit": "ppm", "limit": 1000},
                         {"label": "HCHO", "value": 0.14, "unit": "mg/m³", "limit": 0.1}],
        "wx_wind": {"severity": "critical", "gust": 68, "unit": "km/h"},
        "wx_storm": {"trend": "falling fast", "forecast": "stormy"},
        "vib_alert": {"zone": "D", "verdict": "Unacceptable", "severity": "critical", "value": 11.4, "axis": "Y"},
        "soil_breaches": [{"key": "moisture", "kind": "low", "value": 12},
                          {"key": "ph", "kind": "low", "value": 4.9},
                          {"key": "ec", "kind": "high", "value": 2400}],
    }, "Packshed")
    assert {"m2:air_co₂", "m2:air_hcho", "m2:wx_wind", "m2:wx_storm", "m2:vibration",
            "m2:soil_dry", "m2:soil_ph", "m2:soil_ec"} <= set(sa)
    assert sa["m2:air_co₂"]["category"] == "building" and "over 1000 ppm" in sa["m2:air_co₂"]["message"]
    assert sa["m2:wx_wind"]["severity"] == "critical" and sa["m2:wx_wind"]["title"].startswith("Gale")
    assert sa["m2:vibration"]["severity"] == "critical" and sa["m2:vibration"]["category"] == "pumps"
    # a temp probe / vibration sensor fitted to a non-default purpose routes to that purpose's category
    pc = alr.device_alerts("Server room", "s1", {"purpose_group": "security",
        "vib_alert": {"zone": "C", "value": 5.1, "axis": "X"},
        "temp_breaches": [{"tone": "high", "label": "Rack", "value": 41, "badge": "Above 35 °C"}]})
    assert pc["s1:vibration"]["category"] == "security" and pc["s1:temp_rack"]["category"] == "security"
    assert sa["m2:soil_ph"]["category"] == "irrigation" and "too acidic" in sa["m2:soil_ph"]["message"]
    assert alr.device_alerts("ok", "o", {"air_breaches": [], "soil_breaches": []}) == {}   # no breaches → nothing
    wf = alr.device_alerts("Gents WC", "w3", {"sound_flow": {"db": 61, "minutes": 12, "alert": True, "limit_min": 5}}, "Block C")
    assert wf["w3:sound_flow"]["category"] == "facilities" and "left running" in wf["w3:sound_flow"]["message"]
    assert wf["w3:sound_flow"]["title"].startswith("Water left running")
    # a rental / workplace noise monitor (purpose carries noise:true) is framed as a disturbance, not a running tap
    nz = alr.device_alerts("Unit 4", "w4", {"sound_flow": {"db": 72, "minutes": 18, "alert": True, "limit_min": 5, "noise": True}}, "Rental Unit")
    assert nz["w4:sound_flow"]["title"].startswith("Noise / nuisance") and "party or disturbance" in nz["w4:sound_flow"]["message"]
    assert "water" not in nz["w4:sound_flow"]["message"].lower()
    assert alr.device_alerts("q", "q", {"sound_flow": {"alert": False}}) == {}   # flowing but under the time → no alert
    oc = alr.device_alerts("Main entrance", "e1", {"capacity_alert": {"inside": 62, "capacity": 50}}, "Lobby")
    assert oc["e1:over_capacity"]["category"] == "building" and "62 people inside" in oc["e1:over_capacity"]["message"]
    fa = alr.device_alerts("Room 12", "r1", {"alarm_fall": True, "alarm_motionless": True})
    assert fa["r1:alarm_fall"]["severity"] == "critical" and fa["r1:alarm_motionless"]["severity"] == "critical"
    # TS temperature probe: an over-threshold breach → a critical cold-chain alert; tilt → a warning
    tp = alr.device_alerts("Vaccine fridge", "t1", {
        "temp_breaches": [{"label": "Probe 1", "tone": "high", "value": 9.8, "badge": "Above 8 °C"}], "probe_tilt": True})
    assert tp["t1:temp_probe_1"]["severity"] == "critical" and tp["t1:temp_probe_1"]["category"] == "cold_chain"
    assert "Above 8 °C" in tp["t1:temp_probe_1"]["message"] and tp["t1:probe_tilt"]["severity"] == "warning"
    assert alr.device_alerts("ok", "o2", {"temp_breaches": []}) == {}
    # AT101 tracker: geofence breach (security) and tamper (critical security)
    tk = alr.device_alerts("Forklift 3", "a1", {"geofence_breach": True, "tracker_tamper": True}, "Yard")
    assert tk["a1:geofence"]["category"] == "security" and tk["a1:tracker_tamper"]["severity"] == "critical"
    # WS201 supplies: empty → a facilities alert; low is separate; nothing when in stock
    su = alr.device_alerts("Office tissue", "s1", {"supply_out": 3}, "Office")
    assert su["s1:supply_out"]["category"] == "facilities" and "replace now" in su["s1:supply_out"]["message"]
    assert "s1:supply_low" not in alr.device_alerts("x", "s1", {"supply_out": 3})       # out, not also low
    assert alr.device_alerts("y", "s2", {"supply_low": 18})["s2:supply_low"]["severity"] == "warning"


def test_ns_api_helpers():
    rid, text = nsa.build_request("post", "/api/urdevices", {"a": 1}, "24E124FFFEF00001", rid="r1")
    msg = json.loads(text)
    assert msg == {"type": "ns-api", "id": "r1", "method": "POST", "url": "/api/urdevices",
                   "gatewayEUI": "24e124fffef00001", "body": {"a": 1}}
    assert "gatewayEUI" not in json.loads(nsa.build_request("GET", "/x")[1])
    ok = json.dumps({"type": "ns-api", "id": "r1", "method": "POST", "url": "/api/urdevices",
                     "body": {"code": 200, "error": ""}})
    assert nsa.parse_response(ok) == ("r1", 200, "", {"code": 200, "error": ""})
    dup = json.dumps({"type": "ns-api", "id": "r2", "body": json.dumps({"code": 6, "error": "device exist"})})
    assert nsa.parse_response(dup)[1:3] == (6, "device exist")
    assert nsa.parse_response('{"devEUI": "x"}') is None and nsa.parse_response(b"garbage") is None
    assert "already exists" in str(nsa.NsApiError(6)) and "no answer" in str(nsa.NsApiError(None))
    body = nsa.device_body("24E124136D000001", "Tank", "1", "uuid-a")
    assert body["devEUI"] == "24e124136d000001" and body["appKey"] == nsa.DEFAULT_APP_KEY and body["fPort"] == 85
    assert body["applicationID"] == "1" and body["profileID"] == "uuid-a"
    listing = {"code": 200, "deviceResult": [{"devEUI": "24E124136D000001", "name": "EM300-TH Office",
                                              "applicationID": "1", "profileName": "ClassA-OTAA", "active": True}],
               "appResult": [{"appName": "cloud", "applicationID": "1"}],
               "profileResult": [{"profileID": "uuid-a", "profileName": "ClassA-OTAA"}]}
    assert nsa.parse_devices(listing)[0]["deveui"] == "24e124136d000001"
    assert nsa.parse_applications(listing) == {"1": "cloud"} and nsa.parse_profiles(listing) == {"uuid-a": "ClassA-OTAA"}
    profs = {"result": [{"name": "ClassC-OTAA", "profile": {"profileID": "uuid-c", "supportsJoin": True}}]}
    assert nsa.parse_profiles(profs) == {"uuid-c": "ClassC-OTAA"}
    assert nsa.valid_key("5572404c696e6b4c6f52613230313823") and not nsa.valid_key("55")
    # a UG65's real answer: no "type", no "code", keys in the device list
    real = json.dumps({"id": "ff3f9022d28244cb", "gatewayEUI": "24E124FFFEFA2994", "method": "GET",
                       "url": "/api/urdevices?applicationID=0&offset=0&limit=9999",
                       "body": {"devTotalCount": "1", "deviceResult": [
                           {"devEUI": "24E124329F088306", "name": "EM400-MUD", "applicationID": "6",
                            "appKey": "5572404c696e6b4c6f52613230313823", "appSKey": "2ec7f93a91a5e3a835e82ec0d73d7ce6",
                            "lastSeenAt": "24 seconds ago", "lastSeenAtTime": "2026-10-16 19:16:01.926484 +0800 CST",
                            "active": True}],
                           "appResult": [{"appName": "HA Milesight Integration", "applicationID": "6"}],
                           "profileResult": [{"profileID": "33a910a5", "profileName": "ClassA-OTAA", "supportsJoin": True}]}})
    rid, code, err, body = nsa.parse_response(real)
    assert rid == "ff3f9022d28244cb" and code is None and err == ""
    d = nsa.parse_devices(body)[0]
    assert d["application_id"] == "6" and d["last_seen"].startswith("2026-10-16 19:16") and "appKey" not in d
    masked = nsa.mask_secrets(real)
    assert "5572404c" not in masked and "2ec7f93a" not in masked and '"appKey": "***"' in masked
    devs, errs = mdl.parse_bulk("24E124136D000001, EM300-TH, Office, , 00112233445566778899AABBCCDDEEFF\n"
                                "24E124136D000002, EM300-TH, , , 1234")
    assert devs[0]["app_key"] == "00112233445566778899aabbccddeeff" and "AppKey" in errs[0]


def test_envelope_gateway_codec():
    # gateway payload codec on: decoded fields next to devEUI, no "data"
    up = dec.parse_envelope(json.dumps({"devEUI": "24E124128C140924", "deviceName": "AM107", "fCnt": 5,
                                        "temperature": 22.1, "humidity": 50, "co2": 600, "rssi": -80}))
    assert up.raw is None and up.predecoded == {"temperature": 22.1, "humidity": 50, "co2": 600}
    assert mdl.guess_from_name(up.device_name) == "AM107"
    assert dec.parse_envelope(json.dumps({"devEUI": "24E124128C140924", "deviceName": "x"})).predecoded is None


def test_bundled_resources_match_repo():
    root = PKG.parents[1]
    for src, dst in ((root / "blueprints" / "automation" / "milesight_lorawan", PKG / "resources" / "blueprints"),
                     (root / "dashboards", PKG / "resources" / "dashboards")):
        for f in src.glob("*.yaml"):
            if f.name == "building_overview.example.yaml":
                continue
            assert (dst / f.name).read_bytes() == f.read_bytes(), f"run tools/sync_resources.py ({f.name})"


def test_commissioning_qr_and_walk():
    g = mdl.guess_from_name
    assert cms.parse_qr("24E124136D058239", g)["deveui"] == "24e124136d058239"
    tr = cms.parse_qr("LW:D0:24E124C0002A0001:24E124136D058239:FF0C0001:O123:S6136D05823900:C1A2B", g)
    assert tr["format"] == "tr005" and tr["deveui"] == "24e124136d058239" and tr["sn"] == "6136D05823900"
    js = cms.parse_qr('{"DevEUI":"24E124136D058239","AppKey":"5572404c696e6b4c6f52613230313823","Model":"EM300-ZLD"}', g)
    assert js["app_key"] == "5572404c696e6b4c6f52613230313823" and js["model"] == "EM300-ZLD"
    tx = cms.parse_qr("Model: AM307\nSN: 6707D1234567\nDevEUI: 24 E1 24 70 7D 22 33 93\nAppKey: 5572404C696E6B4C6F52613230313823", g)
    assert tx["deveui"] == "24e124707d223393" and tx["model"] == "AM307" and tx["app_key"].startswith("5572")
    both = cms.parse_qr("24E124136D058239 5572404c696e6b4c6f52613230313823", g)
    assert both["deveui"] == "24e124136d058239" and both["app_key"] == "5572404c696e6b4c6f52613230313823"
    assert cms.parse_qr("0004A30B0021C668 24E124126A211292", g)["deveui"] == "24e124126a211292"   # Milesight EUI first
    assert cms.parse_qr("hello", g)["deveui"] is None and cms.parse_qr("", g)["deveui"] is None
    pts = [{"rssi": -88, "snr": 6.5, "sf": 7, "quality": "good", "margin": 14, "gateways": [{"name": "UG65"}]},
           {"rssi": -109, "snr": -4, "sf": 9, "quality": "fair", "margin": 8.5, "gateways": [{"name": "UG56"}]},
           {"rssi": -60, "snr": 9, "sf": 7, "quality": "excellent", "duplicate": True}]
    s = cms.walk_summary(pts)
    assert s["count"] == 2 and s["verdict"] == "fair" and s["rssi"]["min"] == -109 and s["gateways"] == ["UG56", "UG65"]
    assert "little margin" in s["advice"] and cms.walk_summary([])["verdict"] is None
    assert cms.fast_interval({"unit": "s", "min": 60}) == (60, "s") and cms.fast_interval({"unit": "min", "min": 1}) == (1, "min")
    assert cms.fast_interval({"unit": "s", "min": 300}) == (300, "s") and cms.default_interval("min") == 10
    up = dec.Uplink(deveui="x", rssi=None, snr=None, sf=9, fcnt=4, gateways=[{"id": "gw", "name": "UG65", "rssi": -100, "snr": 2}])
    smp = cms.sample(up, False, 1.0)
    assert smp["rssi"] == -100 and smp["quality"] in ("fair", "good") and smp["gateways"][0]["name"] == "UG65"


def test_pump_analytics():
    cfg = pmp.pump_config({"pump_enabled": True, "pump_max_starts": 3, "mains_voltage": 230}, 0.5)
    assert cfg.enabled and cfg.max_starts_hour == 3 and cfg.normal_a == 0
    t, day = T("2026-10-14 06:00"), "2026-10-14"
    pt = pmp.PumpTracker()
    evs = []
    for i in range(8):                       # 8 readings, 10 A, every 5 min → learns normal = 10 A
        evs += pt.update(cfg, t + i * 300, 10.0 if i else 0.0, day)
    assert [e["type"] for e in evs] == ["start"]
    v = pt.values(cfg, t + 7 * 300, None, None)
    assert v["pump_running"] and v["pump_normal_current"] == 10.0 and abs(v["pump_run_hours"] - 0.5) < 0.01
    assert abs(v["pump_energy_today"] - 10 * 230 * 0.85 * 1800 / 3.6e6) < 0.002          # estimate from amps × volts
    # dry-run: two readings below 60 % of normal
    t2 = t + 8 * 300
    assert pt.update(cfg, t2, 4.0, day) == []
    ev = pt.update(cfg, t2 + 60, 4.0, day)
    assert ev[0]["type"] == "dry_run" and pt.values(cfg, t2 + 60, None, None)["pump_dry_run"]
    pt.update(cfg, t2 + 120, 10.0, day)
    assert not pt.values(cfg, t2 + 120, None, None)["pump_dry_run"]
    # overload, then a stop clears it
    pt.update(cfg, t2 + 180, 14.0, day)
    assert pt.update(cfg, t2 + 240, 14.0, day)[0]["type"] == "overload"
    assert pt.update(cfg, t2 + 300, 0.0, day)[0]["type"] == "stop"
    assert not pt.values(cfg, t2 + 300, None, None)["pump_overload"]
    # short-cycling: the 4th start within an hour (max 3)
    t3, kinds = t2 + 400, []
    for i in range(4):
        kinds += [e["type"] for e in pt.update(cfg, t3 + i * 600, 10.0, day)]
        pt.update(cfg, t3 + i * 600 + 120, 0.0, day)
    assert kinds.count("short_cycling") == 1
    assert pt.values(cfg, t3 + 1900, None, None)["pump_short_cycling"]
    # energy counter + water meter → m³ per kWh; a new day starts the counters again
    p2 = pmp.PumpTracker()
    p2.update(cfg, t, 10.0, day, 100.0, 50.0)
    p2.update(cfg, t + 3600, 10.0, day, 102.0, 80.0)
    v = p2.values(cfg, t + 3600, 102.0, 80.0)
    assert v["pump_energy_today"] == 2.0 and v["pump_water_today"] == 30.0 and v["pump_m3_per_kwh"] == 15.0
    p2.update(cfg, t + 86400, 10.0, "2026-10-15", 110.0, 90.0)
    assert p2.values(cfg, t + 86400, 110.0, 90.0)["pump_energy_today"] == 0.0
    # restored from storage
    assert pmp.PumpTracker(json.loads(json.dumps(p2.s))).s == p2.s
    assert pmp.pump_config({}, 0.5).enabled is False


def _pivot_point(b, r=400.0, lat0=-26.0, lon0=28.0):
    import math
    return (lat0 + r * math.cos(math.radians(b)) / 111195,
            lon0 + r * math.sin(math.radians(b)) / (111195 * math.cos(math.radians(lat0))))


def test_pivot_analytics():
    cfg = pvt.pivot_config({"pivot_centre": {"latitude": -26.0, "longitude": 28.0}, "pivot_stall_min": 30})
    assert cfg.enabled and cfg.sector == 360 and not pvt.pivot_config({}).enabled
    assert abs(pvt.bearing(-26.0, 28.0, *_pivot_point(90)) - 90) < 0.1
    assert abs(pvt.distance_m(-26.0, 28.0, *_pivot_point(200)) - 400) < 1
    pt, t = pvt.PivotTracker(), T("2026-10-14 06:00")
    assert pt.update(cfg, t, *_pivot_point(10)) == []                       # first fix
    ev = pt.update(cfg, t + 3600, *_pivot_point(25))                         # 15°/h clockwise
    assert ev[0]["type"] == "started" and ev[0]["direction"] == "clockwise"
    pt.update(cfg, t + 7200, *_pivot_point(40))
    v = pt.values(cfg, t + 7200)
    assert v["pivot_status"] == "running" and abs(v["pivot_angle"] - 40) < 0.2 and abs(v["pivot_speed"] - 15) < 0.3
    assert abs(v["pivot_progress"] - 30 / 360 * 100) < 0.2 and abs(v["pivot_finish_in"] - 330 / 15) < 0.5
    assert v["pivot_radius"] and abs(v["pivot_radius"] - 400) < 1
    # GPS noise does not count as movement; no movement for 30 min = stalled
    assert pt.update(cfg, t + 7200 + 600, *_pivot_point(40.3)) == []
    assert pt.check(cfg, t + 7200 + 1500) == []
    st = pt.check(cfg, t + 7200 + 1800)
    assert st[0]["type"] == "stalled" and pt.values(cfg, t + 9000)["pivot_stalled"] is True
    assert pt.check(cfg, t + 9100) == []                                     # once
    assert pt.values(cfg, t + 9000)["pivot_finish_in"] is None
    pt.update(cfg, t + 10800, *_pivot_point(55))                             # moves again: stall clears
    assert pt.values(cfg, t + 10800)["pivot_stalled"] is False
    # a bad fix far away is ignored
    assert pt.update(cfg, t + 10900, -25.0, 28.0) == [] and abs(pt.values(cfg, t + 10900)["pivot_angle"] - 55) < 0.3
    # complete the round (crossing north)
    ts, ang, fin = t + 10800, 55, []
    while ang < 380 and not fin:
        ang += 15; ts += 3600
        fin = [e for e in pt.update(cfg, ts, *_pivot_point(ang % 360)) if e["type"] == "finished"]
    assert fin and pt.values(cfg, ts)["pivot_status"] == "finished" and pt.values(cfg, ts)["pivot_progress"] == 100
    # the 'Pivot stopped' button clears a stall
    p2 = pvt.PivotTracker(json.loads(json.dumps(pt.s)))
    p2.update(cfg, ts + 3600, *_pivot_point(30)); p2.update(cfg, ts + 7200, *_pivot_point(45))
    p2.check(cfg, ts + 7200 + 3600)
    assert p2.values(cfg, ts + 11000)["pivot_stalled"]
    p2.stop()
    assert p2.values(cfg, ts + 11000)["pivot_stalled"] is False and p2.values(cfg, ts + 11000)["pivot_status"] == "stopped"
    # part circle (90°) that reverses
    c90 = pvt.pivot_config({"pivot_centre": {"latitude": -26.0, "longitude": 28.0}, "pivot_sector": 90})
    p3 = pvt.PivotTracker()
    p3.update(c90, t, *_pivot_point(0)); p3.update(c90, t + 3600, *_pivot_point(30))
    assert p3.values(c90, t + 3600)["pivot_progress"] == round(30 / 90 * 100, 1)
    p3.update(c90, t + 7200, *_pivot_point(10))                             # reversed: a new pass
    v = p3.values(c90, t + 7200)
    assert v["pivot_direction"] == "anticlockwise" and abs(v["pivot_progress"] - 20 / 90 * 100) < 0.5


def test_irrigation_advice_and_frost():
    tz = TZ
    now = datetime(2026, 10, 14, 17, 0, tzinfo=tz)
    hourly = [{"datetime": (now.replace(minute=0) + __import__("datetime").timedelta(hours=h)).isoformat(),
               "temperature": 12 - h * 0.8, "precipitation": 0.0, "precipitation_probability": 10} for h in range(30)]
    cfg = irr.irrigation_config({"irr_weather": "weather.home", "irr_soil": ["sensor.soil"], "irr_target": 30,
                                 "irr_frost_c": 2, "irr_base_minutes": 60})
    r = irr.rain_ahead(hourly, now, 24)
    assert r["mm"] == 0 and r["probability"] == 10 and r["periods"] == 24
    a = irr.advice([15.0, 15.0], r, cfg)
    assert a["advice"] == "irrigate" and a["minutes"] == 30 and a["soil_moisture"] == 15
    assert irr.advice([31.0], r, cfg)["advice"] == "skip"
    assert irr.advice([29.0], r, cfg)["advice"] == "skip"                     # < 5 min needed
    assert irr.advice([], r, cfg)["minutes"] == 60                             # no soil sensor: full time
    wet = [dict(f, precipitation=1.0, precipitation_probability=80) for f in hourly]
    rw = irr.rain_ahead(wet, now, 24)
    assert rw["mm"] == 24 and irr.advice([10.0], rw, cfg)["advice"] == "skip" and "rain" in irr.advice([10.0], rw, cfg)["reason"]
    unlikely = [dict(f, precipitation=1.0, precipitation_probability=30) for f in hourly]
    a2 = irr.advice([15.0], irr.rain_ahead(unlikely, now, 24), cfg)
    assert a2["advice"] == "irrigate" and a2["minutes"] < 30                    # some rain credited, not skipped
    # frost: lowest temperature until 10:00 tomorrow
    f = irr.frost_tonight(hourly, now, 2)
    assert f["expected"] and f["active"] and f["low"] <= 2
    noon = datetime(2026, 10, 14, 12, 0, tzinfo=tz)
    hf = [dict(x, datetime=(noon + __import__("datetime").timedelta(hours=i)).isoformat()) for i, x in enumerate(hourly)]
    fn = irr.frost_tonight(hf, noon, 2)
    assert fn["expected"] and not fn["active"]                                # known at noon, warned from 15:00
    warm = [dict(x, temperature=15) for x in hourly]
    assert not irr.frost_tonight(warm, now, 2)["expected"]
    # daily forecasts: tomorrow's templow, rain of the days in the window
    daily = [{"datetime": "2026-10-14T00:00:00+02:00", "temperature": 18, "templow": 9, "precipitation": 10},
             {"datetime": "2026-10-15T00:00:00+02:00", "temperature": 14, "templow": 1, "precipitation": 2}]
    fd = irr.frost_tonight(daily, now, 2, daily=True)
    assert fd["active"] and fd["low"] == 1
    rd = irr.rain_ahead(daily, now, 24, daily=True)
    assert abs(rd["mm"] - (10 * 7 / 24 + 2)) < 0.11


def test_pump_pivot_alerts_and_categories():
    v = {"pump_dry_run": True, "pump_short_cycling": True, "pump_starts_last_hour": 9, "pivot_stalled": True,
         "pivot_angle": 123.4}
    al = alr.device_alerts("Borehole", "abc", v, "North")
    assert al["abc:pump_dry"]["severity"] == "critical" and al["abc:pump_dry"]["category"] == "pumps"
    assert "9 times" in al["abc:pump_cycling"]["message"] and "123°" in al["abc:pivot_stalled"]["message"]
    assert al["abc:pivot_stalled"]["category"] == "irrigation"
    assert "pumps" in alr.effective_categories({}) and "irrigation" in alr.effective_categories({})
    old = {"alert_categories": ["safety", "devices"]}                          # saved before 0.24
    assert set(alr.effective_categories(old)) == {"safety", "devices"} | (set(alr.DEFAULT_CATEGORIES) - set(alr._CATEGORIES_V1))
    new = {"alert_categories": ["safety"], "alert_categories_known": list(alr.CATEGORIES)}
    assert alr.effective_categories(new) == ("safety",)
    assert "pump" not in mdl.device_tags("CT101") and {"pump"} <= mdl.device_tags("CT101", {"pump_enabled": True})
    assert "irrigation" not in mdl.device_tags("AT101")
    assert "irrigation" in mdl.device_tags("AT101", {"pivot_centre": {"latitude": 1, "longitude": 2}})
    assert "irrigation" in mdl.device_tags("UC511")
    # electricity-monitoring devices install the Energy dashboard even with no purpose set…
    assert "energy" in mdl.device_tags("CT101") and "energy" in mdl.device_tags("CT103")
    assert "energy" in mdl.device_tags("WS302", {"meter_type": "energy"})
    # …but a CT wired as a pump lives on the Farm dashboard, not Energy
    assert "energy" not in mdl.device_tags("CT101", {"pump_enabled": True})
    # the per-device "Dashboard" override pins a device to one dashboard instead of its auto tags
    assert mdl.device_tags("AM307", {"dashboard": "auto"}) == mdl.device_tags("AM307")       # auto = unchanged
    assert mdl.device_tags("AM307", {"dashboard": "energy"}) == frozenset({"energy"})          # pinned → Energy only
    assert mdl.device_tags("EM500-CO2", {"dashboard": "cold_chain"}) == frozenset({"cold_chain"})
    assert mdl.device_tags("CT101", {"dashboard": "farm"}) == frozenset({"irrigation"})         # override beats auto energy
    assert mdl.pump_capable("CT103") and not mdl.pump_capable("AM307")
    assert {s.key for s in mdl.pump_specs(True)} >= {"pump_m3_per_kwh", "pump_dry_run"}
    assert "cmd_pivot_stop" in {s.key for s in mdl.pivot_specs()}


def test_purposes_catalogue():
    assert mdl.families("CT101") == {"load"} and "load" in mdl.families("WS523")
    assert {"contact", "temperature"} <= mdl.families("EM300-MCS") and "contact" in mdl.families("TS301")
    assert mdl.families("EM300-TH") == {"temperature"} and "temperature" not in mdl.families("CT101")
    assert {"leak", "temperature"} <= mdl.families("EM300-SLD") and "level" in mdl.families("EM400-TLD")
    assert "button" in mdl.families("WS101") and "pulse" in mdl.families("EM300-DI") and "soil" in mdl.families("EM500-SMTC")
    keys = [p.key for p in mdl.purposes_for("WS301")]
    assert {"door", "window", "gate", "fridge", "cabinet"} <= set(keys) and "pump" not in keys
    assert {"fridge", "ac", "pump", "mains"} <= {p.key for p in mdl.purposes_for("CT303")} and mdl.load_channels("CT303") == 3
    # the EM500 / level range offers tank & level purposes (fit-for-purpose, not just the Tank section)
    for _m in ("EM500-UDL", "EM500-SWL", "EM310-UDL", "EM410-RDL", "EM400-UDL"):
        assert {"water_tank", "fuel_tank", "silo", "flood"} <= {p.key for p in mdl.purposes_for(_m)}, _m
    assert mdl.purposes_for("WS558") == []           # a switch maps to no purpose → selector falls back to the full list
    # growth / yield: an overhead distance sensor (EM500-UDL / EM400-MUD) can be a crop-canopy or flock growth monitor
    for _m in ("EM500-UDL", "EM400-MUD", "EM400-UDL"):
        assert {"crop_growth", "flock_growth"} <= {p.key for p in mdl.purposes_for(_m)}, _m
    # relevance: an air monitor that also reads temperature offers air / comfort purposes, not fridge / silo / pool
    _am = {p.key for p in mdl.purposes_for("AM107")}
    assert {"room", "meeting_room", "classroom", "coop_climate"} <= _am
    assert not ({"fridge", "freezer", "silo", "pool", "pipe", "geyser"} & _am), _am
    assert mdl.primary_family("AM107") == "air" and mdl.primary_family("EM300-MCS") == "contact"
    # WS302 sound → noise purposes (incl. the short-stay noise purpose); EM500-PP pipe pressure → pressure purposes
    assert {p.key for p in mdl.purposes_for("WS302")} == {"machine_noise", "noise_level", "rental_noise"}
    assert {p.key for p in mdl.purposes_for("EM500-PP")} == {"water_pressure", "steam_pressure", "compressed_air"}
    assert "pressure" not in mdl.families("AM107")    # an AM board's barometric pressure is not the pipe-pressure family
    # the new poultry / growing / energy purposes exist and sit in a sector
    for _k in ("incubator", "brooder", "barn", "greenhouse_climate", "grow_room", "ev_charger", "generator",
               "wine_cellar", "process_tank", "machine_noise", "water_pressure"):
        assert _k in prp.PURPOSES, _k
        assert prp.industry_of(_k) in prp.INDUSTRIES, _k
    # every purpose is tagged to a known sector; the industry filter narrows a device's list
    assert all(prp.industry_of(k) in prp.INDUSTRIES for k in prp.PURPOSES)
    _ct = mdl.purposes_for("CT103")
    assert {p.key for p in prp.for_industry(_ct, "energy")} == {"geyser", "lighting", "mains", "appliance",
                                                                "ev_charger", "generator", "inverter"}
    assert "poultry" in prp.industries_for(mdl.purposes_for("AM107"))
    assert prp.get("crop_growth").group == "growth" and prp.get("flock_growth").group == "growth"
    assert "growth" in prp.GROUPS
    for k, p in prp.PURPOSES.items():
        assert p.group is None or p.group in prp.GROUPS, k
        assert set(p.defaults) <= set(prp.SETTINGS), k
        assert any(mdl.families(m) & p.families for m in mdl.MODELS), f"no model fits {k}"
    cfg = prp.settings("fridge", {"p_temp_high": 8})
    assert cfg["temp_low"] == 0 and cfg["temp_high"] == 8 and cfg["left_open_min"] == 2
    assert prp.settings(None, {}) == {} and prp.settings("door", {})["after_hours"] is True
    assert "temp_low" not in prp.settings("geyser", {"p_temp_low": "off"})           # a default limit switched off
    assert prp.PURPOSES["fridge"].door_noun == "Door" and prp.PURPOSES["gate"].door_noun == "Gate"
    assert prp.resolve("Fridge / cold room") == "fridge" and prp.resolve("fridge") == "fridge"
    assert prp.resolve("gate") == "gate" and prp.resolve("AC") == "ac" and prp.resolve("nonsense") is None
    # poultry coop purposes: in the dropdown, use existing groups, and a coop purpose tags the site "coop"
    assert set(prp.COOP_PURPOSES) == {"coop_drinker", "coop_feeder", "coop_door", "coop_climate", "coop_light",
                                      "coop_controller"}
    assert prp.get("coop_drinker").group == "tank" and prp.get("coop_feeder").group == "tank"
    assert prp.get("coop_door").group == "security" and prp.get("coop_climate").group == "comfort"
    assert prp.get("coop_light").group == "comfort" and "light" in mdl.families("EM500-LGT")
    # the lights / heater controller fits the UC range (controller family) so a UC relay device can run the coop
    assert prp.get("coop_controller").group == "comfort" and "controller" in prp.get("coop_controller").families
    assert "coop_controller" in [p.key for p in prp.for_families({"controller"})]
    assert "coop" in mdl.device_tags("EM500-LGT", {"purpose": "coop_light"})
    assert "coop" in mdl.device_tags("UC300", {"purpose": "coop_controller"})
    assert prp.get("coop_door").defaults.get("left_open_min") == 15 and prp.get("coop_climate").defaults.get("temp_low") == 2
    assert "coop" in mdl.device_tags("EM400-MUD", {"purpose": "coop_drinker"})
    assert "coop" in mdl.device_tags("AM307", {"purpose": "coop_climate"})
    assert "coop" not in mdl.device_tags("EM400-MUD", {"purpose": "water_tank"})
    # short-stay / Airbnb purposes: new hospitality sector, and any of them tags the site "rental" (installs the page)
    assert set(prp.RENTAL_PURPOSES) == {"guest_door", "guest_occupancy", "rental_climate", "rental_hvac",
                                        "rental_air", "rental_noise", "rental_safety"}
    assert prp.get("rental_hvac").group == "hvac" and prp.industry_of("rental_hvac") == "hospitality"
    assert "rental" in mdl.device_tags("WT304", {"purpose": "rental_hvac"}) and "hvac" in mdl.device_tags("WT304", {"purpose": "rental_hvac"})
    assert "hospitality" in prp.INDUSTRIES and "hospitality" in prp.GROUPS
    for _k in prp.RENTAL_PURPOSES:
        assert prp.industry_of(_k) == "hospitality", _k
    assert prp.get("guest_door").group == "security" and prp.get("guest_door").defaults.get("left_open_min") == 10
    assert prp.get("rental_climate").group == "comfort" and prp.get("rental_climate").defaults.get("co2_limit") == 1500
    assert "contact" in mdl.families("WS301") and "guest_door" in {p.key for p in mdl.purposes_for("WS301")}
    assert "rental" in mdl.device_tags("WS301", {"purpose": "guest_door"})
    assert "rental" in mdl.device_tags("VS121", {"purpose": "guest_occupancy"})
    assert "rental" in mdl.device_tags("GS101", {"purpose": "rental_safety"})
    assert "rental" not in mdl.device_tags("WS301", {"purpose": "door"})
    assert "rental" in mdl.DASHBOARD_PINS and mdl.DASHBOARD_PINS["rental"] == frozenset({"rental"})
    assert prp.for_industry(mdl.purposes_for("AM307"), "hospitality")  # an air monitor offers rental purposes
    assert "temp_low" in prp.setting_fields("fridge", mdl.families("EM300-MCS"))
    assert "left_open_min" in prp.setting_fields("fridge", mdl.families("EM300-MCS"))
    assert "max_run_h" in prp.setting_fields("fridge", {"load"}) and prp.setting_fields("doorbell", {"button"}) == []
    tz = TZ
    assert prp.in_hours(datetime(2026, 10, 14, 9, 0, tzinfo=tz), 8, 17, (0, 1, 2, 3, 4))           # Wednesday
    assert not prp.in_hours(datetime(2026, 10, 14, 19, 0, tzinfo=tz), 8, 17, (0, 1, 2, 3, 4))
    assert not prp.in_hours(datetime(2026, 10, 17, 9, 0, tzinfo=tz), 8, 17, (0, 1, 2, 3, 4))          # Saturday
    assert prp.in_hours(datetime(2026, 10, 14, 23, 0, tzinfo=tz), 22, 6, ())                          # night shift
    assert mdl.device_tags("EM300-TH", {"purpose": "fridge"}) >= {"cold_chain", "comfort"}
    assert mdl.device_tags("CT303", {"purpose_1": "ac", "purpose_2": "lighting"}) >= {"hvac", "energy"}
    assert mdl.TAGS["cold_chain"][0] == "Milesight · Cold chain"
    devs, errs = mdl.parse_bulk("24E124136B322135, EM300-MCS, Cold room door, Kitchen, , fridge\n"
                                "24E124136B322136, WS301, Gate, Yard, , pump")
    assert devs[0]["purpose"] == "fridge" and "does not fit" in errs[0]


def test_rental_bookings():
    rt = _load("rental")
    # valid booking: guests + arrival / departure kept, notes trimmed
    b = rt.clean_booking({"name": "  Jane Doe  ", "guests": 2, "arrival": "2026-11-14T15:02",
                          "departure": "2026-11-16T10:00", "notes": "  late check-in  "})
    assert b == {"name": "Jane Doe", "guests": 2, "arrival": "2026-11-14T15:02", "departure": "2026-11-16T10:00",
                 "notes": "late check-in"}
    assert rt.clean_booking({"name": "Guest"}) == {"name": "Guest"}   # a name alone is a valid booking
    # a date-only arrival is fine
    assert rt.clean_booking({"arrival": "2026-12-01"}) == {"arrival": "2026-12-01"}
    # rubbish values are dropped; out-of-range / non-int guests cleared
    assert rt.clean_booking({"guests": 0}) is None and rt.clean_booking({"guests": 999}) is None
    assert rt.clean_booking({"guests": True}) is None          # a bool is not a guest count
    assert rt.clean_booking({"arrival": "not-a-date"}) is None
    assert rt.clean_booking({}) is None and rt.clean_booking("nope") is None
    # guests kept even if one date is bad
    assert rt.clean_booking({"guests": 4, "departure": "bad"}) == {"guests": 4}


def test_mold_risk():
    mc = _load("mold_calc")
    assert mc.mold_risk(None, 80) is None and mc.mold_risk(20, None) is None
    # below the critical humidity for the temperature → no risk
    assert mc.mold_risk(20, 70)["index"] == 0 and mc.mold_risk(20, 70)["text"] == "No mold growth risk"
    # 20 °C: 85 % → 8+ weeks (level 1), 88 % → 4–8 weeks (level 2), 92 % → <4 weeks (level 3)
    assert mc.mold_risk(20, 85)["index"] == 1 and "8+ weeks" in mc.mold_risk(20, 85)["text"]
    assert mc.mold_risk(20, 88)["index"] == 2 and "4–8 weeks" in mc.mold_risk(20, 88)["text"]
    assert mc.mold_risk(20, 92)["index"] == 3 and "<4 weeks" in mc.mold_risk(20, 92)["text"]
    # cold walls need more humidity: 5 °C critical ≈ 88 %, so 85 % is still safe but 95 % is a risk
    assert round(mc.rh_critical(5)) == 88 and mc.mold_risk(5, 85)["index"] == 0
    assert mc.mold_risk(5, 95)["index"] >= 1
    # too cold / too hot → no growth
    assert mc.rh_critical(-2) is None and mc.mold_risk(-2, 99)["index"] == 0
    assert mc.rh_critical(55) is None and mc.mold_risk(55, 99)["index"] == 0
    # severity is a 0–100 % above the critical humidity
    m = mc.mold_risk(20, 90)
    assert 0 < m["severity"] <= 100 and m["rh_critical"] == 80.0 and m["weeks"] is not None


def test_ops_calc():
    oc = _load("ops_calc")
    assert oc.vat_split(1346.50) == {"net": 1170.87, "vat": 175.63, "total": 1346.5}
    assert oc.reconcile(19.0, 28.0)["status"] == "over" and oc.reconcile(19.0, 28.0)["variance_pct"] == 47.4
    assert oc.reconcile(4183, 4210)["status"] == "matched"
    assert oc.reconcile(3920, 3610)["status"] == "under"
    assert oc.reconcile(None, 10)["status"] == "nometer" and oc.reconcile(0, 10)["status"] == "nometer"
    # receipt parser pulls payee / date / total / vat / vat no / litres / category out of raw text
    p = oc.parse_receipt_text("ENGEN Stellenbosch\nVAT 4210199876\n2026-11-28 14:32\nDiesel 50ppm\n62.30 L\n"
                              "Fuel R1,248.50\nVAT 15% R175.63\nTOTAL R1,346.50")
    assert p["payee"].startswith("ENGEN") and p["date"] == "2026-11-28" and p["total"] == 1346.5
    assert p["vat"] == 175.63 and p["vat_no"] == "4210199876" and p["litres"] == 62.3 and p["category"] == "fuel"
    assert oc.parse_receipt_text("")["total"] is None
    # validation
    assert oc.clean_expense({"payee": "Makro", "amount": 230.0, "category": "supplies", "vertical": "retail"})["vat"] == 30.0
    assert oc.clean_expense({}) is None
    assert oc.clean_bill({"utility": "water", "billed_qty": 28, "measured": 19, "amount": 1192})["unit"] == "kL"
    assert oc.clean_bill({"utility": "nonsense"}) is None
    assert oc.clean_task({"title": "Fix leak", "vertical": "farm", "priority": "high"})["status"] == "todo"
    assert oc.clean_task({"title": ""}) is None
    assert oc.rollup([{"vertical": "farm", "amount": 10}, {"vertical": "farm", "amount": 5}], "vertical") == {"farm": 15.0}
    s = oc.summary([{"date": "2026-11-28", "amount": 1346.5, "vat": 175.63, "source": "scan", "approved": False}],
                   [{"utility": "water", "billed_qty": 28, "measured": 19}],
                   [{"status": "todo", "due": "2000-01-01"}], month="2026-11")
    assert s["spend_month"] == 1346.5 and s["to_review"] == 1 and s["util_flags"] == 1 and s["open_tasks"] == 1 and s["overdue_tasks"] == 1


def test_rental_display():
    rd = _load("rental_display")
    assert rd.wifi_qr("Cottage-Guest", "welcome2026") == "WIFI:T:WPA;S:Cottage-Guest;P:welcome2026;;"
    assert rd.wifi_qr("Net", None) == "WIFI:T:nopass;S:Net;;"           # open network
    assert rd.wifi_qr("a;b", "p,w") == "WIFI:T:WPA;S:a\\;b;P:p\\,w;;"    # special chars escaped
    assert rd.wifi_qr(None, "x") is None
    cfg = rd.clean_display_config({"property_name": "The Cottage", "wifi_ssid": "Guest", "wifi_pass": "pw12345",
                                   "house_rules": "No smoking\nQuiet after 11pm\nBins out Tuesday\n4th rule",
                                   "host_contact": "Sam 0401", "checkout_time": "10:00",
                                   "guest_notify": "notify.mobile_app_host", "button_target": "switch.doorbell_chime"})
    assert cfg["property_name"] == "The Cottage" and cfg["wifi_ssid"] == "Guest"
    assert cfg["guest_notify"] == "notify.mobile_app_host" and cfg["button_target"] == "switch.doorbell_chime"
    # template-2 warning config + builder
    cfg2 = rd.clean_display_config({"warn_title": "NOTICE", "warn_message": "Keep it down", "noise_limit": "70",
                                    "max_guests": 2, "noise_source": "sensor.ws302_lounge", "warn_auto": True,
                                    "host_contact": "Sam 0401", "warn_noise_headline": "KEEP IT DOWN!",
                                    "quiet_hours": "22:00 - 07:00"})
    assert cfg2["noise_limit"] == 70.0 and cfg2["max_guests"] == 2.0
    assert cfg2["noise_source"] == "sensor.ws302_lounge" and cfg2["warn_auto"] == 1
    assert cfg2["warn_noise_headline"] == "KEEP IT DOWN!" and cfg2["quiet_hours"] == "22:00 - 07:00"
    assert rd.fmt_duration(5100) == "1h 25m" and rd.fmt_duration(320) == "5m" and rd.fmt_duration(45) == "45s"
    wn = rd.build_warning_template("noise", 53, 35, cfg2, held_s=5100)
    assert wn["text_1"] == "NOTICE" and wn["text_2"] == "KEEP IT DOWN!"                      # editable headline
    assert wn["text_3"] == "53 dB  ·  limit 35" and wn["text_4"] == "Loud for 1h 25m"       # live dB + sustained time
    assert wn["text_5"] == "Keep it down" and wn["text_6"] == "Help: Sam 0401"
    assert wn["text_7"] == "Quiet hours: 22:00 - 07:00"                                      # editable quiet hours
    assert rd.build_warning_template("noise", 50, 50, {})["text_2"] == "TOO MUCH NOISE"      # default headline
    # quiet hours: on the welcome card (text_9) + the parser (incl. overnight wrap)
    wcard = rd.build_welcome_template({"name": "Al"}, {"wifi_ssid": "N", "quiet_hours": "22:00 - 07:00"})
    assert wcard["text_9"] == "Quiet hours: 22:00 - 07:00"
    assert rd.in_quiet_hours("22:00 - 07:00", 23 * 60) is True       # 23:00 is within 22:00→07:00
    assert rd.in_quiet_hours("22:00 - 07:00", 12 * 60) is False      # noon is outside
    assert rd.in_quiet_hours("09:00 - 17:00", 10 * 60) is True       # same-day window
    assert rd.in_quiet_hours("", 60) is None and rd.in_quiet_hours("nope", 60) is None
    wo = rd.build_warning_template("occupancy", 4, 2, cfg2)
    assert wo["text_2"] == "TOO MANY GUESTS" and wo["text_3"] == "4 inside  ·  max 2"
    wc = rd.build_warning_template("custom", None, None, {"warn_headline": "QUIET PLEASE"})
    assert wc["text_2"] == "QUIET PLEASE"
    assert rd.clean_display_config({}) is None
    blk = rd.build_welcome_template({"name": "Juan", "departure": "2026-11-30T10:00"}, cfg)
    # Mapping matches the device's real template: text_N == text element id N-1 (elements 0-7 only).
    assert blk["text_1"] == "Welcome, Juan!" and blk["text_2"] == "The Cottage"
    assert blk["text_3"] == "Wi-Fi: Guest" and blk["text_4"] == "Pass: pw12345"
    assert blk["text_5"] == "Check-out" and blk["text_6"] == "Help: Sam 0401"   # banner label, time separate
    assert blk["text_7"] == "No smoking\nQuiet after 11pm\nBins out Tuesday\n4th rule"  # el 6 tall box: up to 4 rules
    assert blk["text_8"] == "10:00"                                             # el 7: the time
    assert "text_9" not in blk and "text_10" not in blk                         # device has no such elements
    assert blk["qrcode"] == "WIFI:T:WPA;S:Guest;P:pw12345;;"
    # check-out time falls back to the booking's departure time when not set per-property
    blk2 = rd.build_welcome_template({"name": "Al", "departure": "2026-12-01T11:30"}, {"wifi_ssid": "N"})
    assert blk2["text_1"] == "Welcome, Al!" and blk2["text_8"] == "11:30" and blk2["text_5"] == "Check-out"
    assert rd.build_welcome_template(None, None)["text_1"] == "Welcome, Guest!"


def test_display_auto():
    da = _load("display_auto")
    cfg = da.clean_display_auto({"source": "sensor.co2_room", "threshold": "1000", "direction": "above",
                                 "beeps": 3, "enabled": True, "hysteresis": 50})
    assert cfg["source"] == "sensor.co2_room" and cfg["threshold"] == 1000.0
    assert cfg["direction"] == "above" and cfg["beeps"] == 3 and cfg["enabled"] == 1 and cfg["hysteresis"] == 50.0
    assert da.clean_display_auto({"source": "sensor.x", "threshold": 5, "direction": "below"})["direction"] == "below"
    assert da.clean_display_auto({}) is None            # nothing worth storing
    assert da.clean_display_auto({"enabled": False}) is None


def test_ds3604_template():
    dt = _load("ds3604_template")
    # A trimmed but faithful ToolBox export: welcome (id0, black), property (id1, red), wifi/pass, check-out box
    # (id4, white-on-red), help (id5), house-rules (id6, tall → multi, font_type 1 → bold), time (id7, style 1).
    sample = {
        "model": "DS3604",
        "image": [{"id": 0, "common": {"startx": 0, "starty": 0, "endx": 400, "endy": 300, "bg_color": 5}}],
        "qrcode": [{"id": 0, "common": {"enable": True, "startx": 280, "starty": 160, "endx": 380, "endy": 260,
                                        "fg_color": 1, "bg_color": 1},
                    "specific": {"content": "WIFI:T:WPA;S:Unify;P:sk@@ph0nd;;"}}],
        "text": [
            {"id": 0, "common": {"enable": True, "startx": 16, "starty": 44, "endx": 392, "endy": 92,
                                 "horizon_align": 0, "fg_color": 1, "bg_color": 0},
             "specific": {"font_type": 5, "font_size": 32, "style": 0, "text": "Welcome, Guest!"}},
            {"id": 1, "common": {"enable": True, "startx": 16, "starty": 4, "endx": 384, "endy": 44,
                                 "horizon_align": 1, "fg_color": 2, "bg_color": 0},
             "specific": {"font_type": 5, "font_size": 32, "style": 0, "text": "MyRental"}},
            {"id": 2, "common": {"enable": True, "startx": 24, "starty": 218, "endx": 208, "endy": 250,
                                 "horizon_align": 0, "fg_color": 1, "bg_color": 0},
             "specific": {"font_type": 5, "font_size": 24, "style": 0, "text": "Wi-Fi: Unify"}},
            {"id": 3, "common": {"enable": True, "startx": 24, "starty": 245, "endx": 296, "endy": 277,
                                 "horizon_align": 0, "fg_color": 1, "bg_color": 0},
             "specific": {"font_type": 5, "font_size": 24, "style": 0, "text": "Pass: sk@@ph0nd"}},
            {"id": 4, "common": {"enable": True, "startx": 280, "starty": 85, "endx": 384, "endy": 109,
                                 "horizon_align": 1, "fg_color": 0, "bg_color": 2},
             "specific": {"font_type": 5, "font_size": 24, "style": 0, "text": "Check-out"}},
            {"id": 5, "common": {"enable": True, "startx": 224, "starty": 272, "endx": 384, "endy": 296,
                                 "horizon_align": 2, "fg_color": 1, "bg_color": 0},
             "specific": {"font_type": 5, "font_size": 16, "style": 0, "text": "Help: Juan - 0837769752"}},
            {"id": 6, "common": {"enable": True, "startx": 16, "starty": 75, "endx": 256, "endy": 219,
                                 "horizon_align": 0, "fg_color": 1, "bg_color": 0},
             "specific": {"font_type": 1, "font_size": 24, "style": 0, "text": "House Rules"}},
            {"id": 7, "common": {"enable": True, "startx": 288, "starty": 113, "endx": 392, "endy": 163,
                                 "horizon_align": 1, "fg_color": 1, "bg_color": 0},
             "specific": {"font_type": 1, "font_size": 24, "style": 1, "text": "10:00"}},
        ],
    }
    out = dt.parse_ds3604_template(sample)
    assert out["model"] == "DS3604" and out["w"] == 400 and out["h"] == 300
    by = {g["key"]: g for g in out["geom"]}
    # device id → text_<id+1>, device-exact box + colour
    assert by["text_1"]["x"] == 16 and by["text_1"]["y"] == 44 and by["text_1"]["w"] == 376 and by["text_1"]["fg"] == 1
    assert by["text_2"]["fg"] == 2 and by["text_2"]["align"] == 1          # property, red, centred
    assert by["text_5"]["fg"] == 0 and by["text_5"]["bg"] == 2             # check-out white on red
    assert by["text_7"]["bold"] is True and by["text_7"]["multi"] is True  # house rules: heavier face, tall box
    assert by["text_8"]["bold"] is True and by["text_8"]["size"] == 24     # time, style-1 bold
    assert by["__qr"]["x"] == 280 and by["__qr"]["w"] == 100
    slots = {s["key"]: s["default"] for s in out["slots"]}
    assert slots["text_1"] == "Welcome, Guest!" and slots["text_2"] == "MyRental"
    # accepts a JSON string too; rejects non-DS3604 and empty
    assert dt.parse_ds3604_template(json.dumps(sample))["w"] == 400
    try:
        dt.parse_ds3604_template({"model": "DS3755", "text": []}); assert False
    except ValueError:
        pass
    try:
        dt.parse_ds3604_template("not json"); assert False
    except ValueError:
        pass


def test_scene_actions():
    sa = _load("scene_actions")
    cfg = sa.clean_scene_actions({"button_1": {"short_press": "scene.bright", "long_press": "scene.off", "bogus": "x"},
                                  "button_2": {"double_press": " script.gate "}, "button_3": {}, "button_4": {"short_press": ""}})
    assert cfg["button_1"] == {"short_press": "scene.bright", "long_press": "scene.off"}   # unknown event + empty dropped
    assert cfg["button_2"] == {"double_press": "script.gate"}                              # trimmed
    assert "button_3" not in cfg and "button_4" not in cfg                                  # no usable targets
    assert sa.clean_scene_actions({}) is None and sa.clean_scene_actions("x") is None


def test_weather_settings():
    ws = _load("weather_settings")
    cfg = ws.clean_weather_settings({"wind_limit": "20", "gust_limit": 40, "temp_high": 35,
                                     "wind_action": " switch.siren ", "auto_off": True, "hysteresis": 3})
    assert cfg["wind_limit"] == 20.0 and cfg["gust_limit"] == 40.0 and cfg["temp_high"] == 35.0
    assert cfg["wind_action"] == "switch.siren" and cfg["auto_off"] is True and cfg["hysteresis"] == 3.0
    assert "temp_low" not in cfg and "gust_action" not in cfg
    # an action with no limit does nothing → not stored
    assert ws.clean_weather_settings({"wind_action": "switch.x"}) is None
    assert ws.clean_weather_settings({}) is None and ws.clean_weather_settings("x") is None


def test_device_limits():
    dl = _load("device_limits")
    cfg = dl.clean_device_limits({
        "co2": {"limit": "1000", "direction": "above", "action": " switch.fan ", "auto_off": True, "hysteresis": 50, "unit": "ppm", "label": "CO₂"},
        "level": {"limit": 20, "direction": "below"},
        "bad": {"direction": "above"},            # no limit → dropped
        "empty": {}})
    assert cfg["co2"] == {"limit": 1000.0, "direction": "above", "action": "switch.fan", "auto_off": True, "hysteresis": 50.0, "unit": "ppm", "label": "CO₂"}
    assert cfg["level"] == {"limit": 20.0, "direction": "below"}
    assert "bad" not in cfg and "empty" not in cfg
    assert dl.clean_one({"limit": 5}) == {"limit": 5.0, "direction": "above"}
    assert dl.clean_one({}) is None and dl.clean_device_limits({}) is None and dl.clean_device_limits("x") is None
    # notify target rides along: a persistent notice, the on-call person, or a specific notify.<service>
    assert dl.clean_one({"limit": 8, "notify": "persistent"})["notify"] == "persistent"
    assert dl.clean_one({"limit": 8, "notify": " oncall "})["notify"] == "oncall"
    assert dl.clean_one({"limit": 8, "notify": "notify.mobile_app_juan"})["notify"] == "notify.mobile_app_juan"
    assert "notify" not in dl.clean_one({"limit": 8, "notify": ""})   # blank → no notify


def test_load_tracker():
    t0 = T("2026-10-14 00:00"); day = "2026-10-14"
    tr = usg.LoadTracker()
    cfg = prp.settings("fridge", {})
    # compressor cycles 20 min on / 40 min off for 6 hours, readings every 10 min
    for i in range(37):
        ts = t0 + i * 600
        tr.update(ts, (i % 6) < 2, day, t0, False)
    v = tr.values(t0 + 36 * 600, cfg)
    assert 30 <= v["load_duty_today"] <= 37 and v["load_starts_today"] == 6 and not v["load_ran_too_long"]
    assert v["load_duty_24h"] is not None and 30 <= v["load_duty_24h"] <= 37
    # stuck on for 3 hours → ran too long
    ts = t0 + 37 * 600
    for i in range(20):
        tr.update(ts + i * 600, True, day, t0, False)
    v = tr.values(ts + 19 * 600, cfg)
    assert v["load_ran_too_long"] and v["load_running_for_h"] >= 3
    # stops and stays off for 3 h → not running
    ts2 = ts + 20 * 600
    tr.update(ts2, False, day, t0, False)
    tr.update(ts2 + 3 * 3600, False, day, t0, False)
    assert tr.values(ts2 + 3 * 3600, cfg)["load_not_running"] is True
    # after hours: an AC running 40 min outside working hours, reset when work starts
    ac = usg.LoadTracker(); acfg = prp.settings("ac", {})
    evs = []
    for i in range(5):
        evs += ac.update(t0 + 20 * 3600 + i * 600, True, day, t0, False)
    assert ac.values(t0 + 20 * 3600 + 2400, acfg)["load_after_hours"] and [e["type"] for e in evs].count("after_hours") == 1
    ac.update(t0 + 32 * 3600, True, "2026-10-15", t0 + 86400, True)
    assert ac.values(t0 + 32 * 3600, acfg)["load_after_hours"] is False
    # service interval
    m = usg.LoadTracker(); mcfg = {"service_h": 2}
    for i in range(14):
        m.update(t0 + i * 600, True, day, t0, True)
    assert m.values(t0 + 13 * 600, mcfg)["load_service_due"] is True
    m.serviced()
    assert m.values(t0 + 13 * 600, mcfg)["load_service_due"] is False
    assert usg.LoadTracker(json.loads(json.dumps(tr.s))).s == tr.s


def test_temp_watch_and_trend():
    t0 = T("2026-10-14 08:00"); day = "2026-10-14"
    w, cfg = usg.TempWatch(), prp.settings("fridge", {})
    evs = []
    seq = [3, 3, 7, 4, 3]                     # door opening: 10 min out of range – no alarm
    for i, t in enumerate(seq):
        evs += w.update(t0 + i * 600, t, day, cfg)
    assert not evs and w.values(t0 + 2400, cfg)["temp_alarm"] is False and w.values(t0 + 2400, cfg)["temp_out_today"] == 10
    for i in range(4):                       # 7 °C for 30 min → alarm after 15 min
        evs += w.update(t0 + 3000 + i * 600, 7.5, day, cfg)
    assert [e["type"] for e in evs] == ["out_of_range"] and w.values(t0 + 4800, cfg)["temp_alarm"]
    evs = w.update(t0 + 5400, 4, day, cfg)
    assert evs[0]["type"] == "back_in_range" and w.values(t0 + 5400, cfg)["temp_excursions_today"] == 1
    # door open: the delay only starts once it closes
    dw = usg.TempWatch()
    for i in range(4):
        dw.update(t0 + i * 600, 9, day, cfg, door_open=True)
    assert dw.values(t0 + 1800, cfg)["temp_alarm"] is False
    dw.update(t0 + 2400, 9, day, cfg); dw.update(t0 + 2400 + 900, 9, day, cfg)
    assert dw.values(t0 + 3300, cfg)["temp_alarm"] is True
    w.update(t0 + 86400, 3, "2026-10-15", cfg)
    assert w.s["log"][-1]["day"] == day and w.s["log"][-1]["max"] == 7.5 and w.s["log"][-1]["excursions"] == 1
    # silo hot spot: +4 °C in a day
    sw, scfg = usg.TempWatch(), prp.settings("silo", {})
    for h in range(26):
        sw.update(t0 + h * 3600, 20 + h * 0.17, day if h < 16 else "2026-10-15", scfg)
    v = sw.values(t0 + 25 * 3600, scfg)
    assert v["temp_rise_24h"] >= 3.9 and v["temp_hot_spot"] is True and "temp_alarm" not in v
    tr = usg.Trend()
    for i in range(13):
        tr.add(t0 + i * 600, 50 + i)          # +6 per hour
    assert abs(tr.rate_per_h(t0 + 7200, 1) - 6) < 0.01 and tr.change(t0 + 7200, 24) is None
    assert usg.bin_fill(300, 1000) == 70 and usg.water_level_cm(2500, 3000) == 50.0


def test_purpose_alerts():
    v = {"purpose": "Fridge / cold room", "purpose_group": "cold_chain", "purpose_severity": "critical",
         "temp_alarm": True, "temperature_now": 8.2, "temp_out_today": 25, "door_left_open": True, "door_current_s": 300,
         "load_ran_too_long": True, "load_label": "Compressor", "load_group": "cold_chain", "load_running_for_h": 3.5}
    al = alr.device_alerts("Fridge 3", "f3", v, "Kitchen")
    assert al["f3:temp_range"]["category"] == "cold_chain" and al["f3:temp_range"]["severity"] == "critical"
    assert "8.2 °C" in al["f3:temp_range"]["message"] and "5 min" in al["f3:left_open"]["message"]
    assert al["f3:load_long"]["severity"] == "critical" and "3.5 h" in al["f3:load_long"]["message"]
    al2 = alr.device_alerts("AC", "a1", {"purpose": "Air conditioner / heat pump", "purpose_group": "hvac",
                                         "load_after_hours": True, "load_label": "Air conditioner", "load_group": "hvac"})
    assert al2["a1:load_after"]["category"] == "energy"
    al3 = alr.device_alerts("B", "b", {"panic_active": True, "bin_full": True, "bin_fill": 85, "water_rising": True,
                                       "mains_outage": True, "load1_service_due": True, "load1_label": "Motor 1"})
    assert al3["b:panic"]["severity"] == "critical" and al3["b:bin_full"]["category"] == "facilities"
    assert al3["b:flood"]["severity"] == "critical" and "b:outage" in al3 and "b:load1_service" in al3
    assert {"cold_chain", "security", "energy", "facilities"} <= set(alr.effective_categories(
        {"alert_categories": ["safety"], "alert_categories_known": list(alr._CATEGORIES_V2)}))



def test_config_flow_selectors_have_no_none_options():
    """HA's selector schemas reject None values (e.g. unit_of_measurement=None) – the form then shows an empty Error."""
    src = (PKG / "config_flow.py").read_text()
    import re as _re
    assert "unit_of_measurement=unit" not in src
    for call in _re.findall(r"_float_box\(([^()]*)\)", src):
        args = [a.strip() for a in call.split(",")]
        assert len(args) < 3 or args[2] != "None", call

def test_config_flow_local_helpers_in_scope():
    """A method that calls the per-step `sv()` helper must define it — otherwise building that step's form raises
    NameError and the Configure dialog shows a blank Error (regression: the CT voltage-source field)."""
    import ast
    tree = ast.parse((PKG / "config_flow.py").read_text())
    LOCALS = ("sv",)                                   # helpers defined inside a step method, not at module scope

    def defines(node, name):
        return any(isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)) and n.name == name
                   for n in ast.walk(node))

    def calls(node, name):
        return any(isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == name
                   for n in ast.walk(node))

    for fn in ast.walk(tree):
        if isinstance(fn, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for name in LOCALS:
                if calls(fn, name):
                    assert defines(fn, name), f"{fn.name}() calls {name}() but never defines it"

def test_growth_settings_step_wired():
    """A new feature must bring its settings: the growth monitor has a dedicated options step, offered in the menu
    when the purpose is crop/flock growth, with translated labels in both strings files."""
    src = (PKG / "config_flow.py").read_text(encoding="utf-8")
    assert "async def async_step_growth" in src                      # the dedicated step exists
    assert '_growth = entry.options.get("purpose") in ("crop_growth", "flock_growth")' in src
    assert '(["growth"] if _growth else [])' in src                  # the menu offers the growth step
    assert 'tank_source(model) and not _growth' in src               # …and hides the tank/silo step for growth
    assert "CONF_GROWTH_TARGET_MM" in src and "CONF_INSTALL_HEIGHT_MM" in src
    for fn in ("strings.json", "translations/en.json"):
        data = json.loads((PKG / fn).read_text(encoding="utf-8"))
        opt = data["options"]["step"]
        assert opt["init"]["menu_options"]["growth"], fn            # menu label
        g = opt["growth"]                                            # the step's own strings
        assert "install_height_mm" in g["data"] and "growth_target_mm" in g["data"], fn
        assert "install_height_mm" in g["data_description"] and "growth_target_mm" in g["data_description"], fn


def test_modbus_templates():
    # Ecowitt WS90 on channels 1–10 (UC300): the raw values the UC300 reported
    rows, errs = mtp.plan("ecowitt_ws90", None, 1)
    assert not errs and [r["channel"] for r in rows] == list(range(1, 11)) and rows[0]["address"] == 357
    m, problems = chm.parse_channel_map(mtp.merge_map("1; Wind Speed; KM/h;1\nadc_1; Level; m", rows, "WS90"))
    assert not problems and m["modbus_chn_1"].name == "Light" and "adc_1" in m
    raw = {1: 4409, 2: 30, 3: 629, 4: 43, 5: 12, 6: 25, 7: 202, 8: 3, 9: 8576}
    got = {m[f"modbus_chn_{c}"].name: m[f"modbus_chn_{c}"].apply(v) for c, v in raw.items()}
    assert got["Light"] == 44090 and got["UV index"] == 3.0 and got["Temperature"] == 22.9 and got["Humidity"] == 43
    # wind speed/gust default to km/h (register 0.1 m/s × 3.6): raw 12 -> 4.3 km/h, raw 25 -> 9.0 km/h
    assert got["Wind speed"] == 4.3 and got["Wind direction"] == 202 and got["Gust speed"] == 9.0
    assert m["modbus_chn_5"].unit == "km/h" and m["modbus_chn_5"].device_class == "wind_speed"
    assert got["Rainfall"] == 0.3 and got["Pressure"] == 857.6
    assert m["modbus_chn_3"].apply(65535) is None and m["modbus_chn_3"].device_class == "temperature"
    # wind direction carries the compass flag, and a companion text sensor shows N/NE/… (202° -> SSW)
    assert m["modbus_chn_7"].compass is True
    assert chm.compass_point(0) == "N" and chm.compass_point(202) == "SSW" and chm.compass_point(258) == "WSW"
    assert chm.compass_point(90) == "E" and chm.compass_point(359) == "N" and chm.compass_point(None) is None
    comp = {s.key: s for s in mdl.channel_specs(m)}
    assert comp["modbus_chn_7_compass"].name == "Wind direction (compass)" and comp["modbus_chn_7_compass"].kind == "text"
    tb = mtp.toolbox_table(mtp.TEMPLATES["ecowitt_ws90"], rows)
    assert "| 1 | Light | 144 | 357 | 1 | Holding Register(INT16) | AB | ☐ |" in tb

    # UC50x: CWT 7-in-1 NPK on slave 1 (channels 1–9) + WoMaster WS101LL on slave 2 (channels 10–16), as in ToolBox
    npk, errs = mtp.plan("cwt_soil_thcph", None, 1)
    assert not errs and [r["address"] for r in npk] == list(range(9)) and npk[0]["slave_id"] == 1
    assert [r["toolbox_name"] for r in npk] == ["Humidity", "Temperature", "Conductivity", "PH", "Nitrogen",
                                                 "Phosphorus", "Potassium", "Salinity", "TDS"]
    assert all(r["signed"] and r["type"] == "Input Register(INT16)" for r in npk)
    lvl_t = mtp.TEMPLATES["womaster_ws101ll"]
    lvl, errs = mtp.plan("womaster_ws101ll", [r.key for r in lvl_t.regs], 10, 2)
    assert not errs and [(r["channel"], r["toolbox_name"], r["address"]) for r in lvl] == [
        (10, "Unit Type", 2), (11, "Decimal Points", 3), (12, "Measure Value", 4), (13, "Zero Point", 5),
        (14, "Full Point", 6), (15, "Offset", 13), (16, "SlaveID", 2000)]
    assert [r["name"] for r in mtp.plan("womaster_ws101ll", None, 10, 2)[0]] == [
        "Level unit code", "Level decimal points", "Water level", "Level full point"]          # defaults
    t_npk = mtp.TEMPLATES["cwt_soil_thcph"]
    text = mtp.merge_map(mtp.merge_map("", npk, mtp.block_title(t_npk, npk)), lvl, mtp.block_title(lvl_t, lvl))
    m, problems = chm.parse_channel_map(text)
    assert not problems and len(m) == 16 and m["modbus_chn_1"].name == "Soil moisture"
    assert m["modbus_chn_2"].apply(254) == 25.4 and m["modbus_chn_2"].apply(0xFF9B) == -10.1
    assert m["modbus_chn_4"].apply(30) == 3.0 and m["modbus_chn_4"].device_class == "ph"
    assert m["modbus_chn_3"].device_class == "conductivity" and m["modbus_chn_5"].name == "Soil nitrogen (N)"
    assert m["modbus_chn_12"].name == "Water level" and m["modbus_chn_12"].device_class == "distance"
    assert m["modbus_chn_14"].apply(3000) == 3000 and m["modbus_chn_16"].apply(2) == 2
    assert "Input Register(INT16) | AB | ☑ |" in mtp.toolbox_table(t_npk, npk)
    assert mtp.plan("cwt_soil_thcph", None, 9)[1]                     # 9 values from channel 9 do not fit
    again = mtp.merge_map(text, lvl, mtp.block_title(lvl_t, lvl))     # re-applying replaces, does not duplicate
    assert len(chm.parse_channel_map(again)[0]) == 16 and again.count("WoMaster") == 1

    # remove a template again: its channels and title go, other lines stay
    left = mtp.remove_from_map(text, 10, 16, mtp.block_title(lvl_t, lvl))
    assert set(chm.parse_channel_map(left)[0]) == {f"modbus_chn_{c}" for c in range(1, 10)}
    assert "WoMaster" not in left and "CWT" in left
    old = "# Ecowitt WS90 / WN90LP weather station (RS485) (slave 144)\n1; Light; lx; 10"   # 0.26.0 format
    assert mtp.remove_from_map(old, 1, 10, None, mtp.TEMPLATES["ecowitt_ws90"].name) == ""
    assert "Ecowitt" in mtp.describe_applied([{"template": "ecowitt_ws90", "first": 1, "last": 10, "slave_id": 1}])
    assert mtp.plan("nope", None, 1)[1] and mtp.plan("ecowitt_ws90", [], 1)[1]


def test_luxpower_template_uc100():
    t = mtp.TEMPLATES["luxpower_lxp"]
    assert mtp.max_channels("UC100") == 32 and mtp.max_channels("UC300") == 32 and mtp.max_channels("UC501") == 16
    assert mtp.plan("luxpower_lxp", None, 1, 1)[1]                                   # 26 values do not fit a UC50x
    rows, errs = mtp.plan("luxpower_lxp", None, 1, 1, max_channels=mtp.max_channels("UC100"))
    assert not errs and len(rows) == len(t.defaults()) == 26 and rows[-1]["channel"] == 26
    by = {r["toolbox_name"]: r for r in rows}
    assert by["Epv1_all"]["quantity"] == 2 and by["Epv1_all"]["type"] == "Input Register(INT32)"
    assert by["Epv1_all"]["byte_order"] == "CDAB" and by["Vbat"]["type"] == "Input Register(INT16)"
    assert by["SOC"]["address"] == 5 and "SOH" not in by
    rows, errs = mtp.plan("luxpower_lxp", [k for k in t.defaults() if k != "fault"] + ["soh"], 1, 1, max_channels=32)
    m, problems = chm.parse_channel_map(mtp.merge_map("", rows, mtp.block_title(t, rows)))
    assert not errs and not problems and len(m) == 26
    ch = {c.name: c for c in m.values()}
    assert ch["Battery SOC"].apply(0x6450) == 80 and ch["Battery SOH"].apply(0x6450) == 100
    assert ch["Battery voltage"].apply(532) == 53.2
    assert ch["Battery current"].apply(0xFF38) == -2.0 and ch["Cell voltage max"].apply(3345) == 3.345
    assert ch["PV1 energy total"].apply(123456) == 12345.6 and ch["PV1 energy total"].state_class == "total_increasing"
    assert ch["Grid import total"].device_class == "energy" and ch["Battery SOC"].device_class == "battery"
    assert mtp.plan("luxpower_lxp", [r.key for r in t.regs], 1, 1, max_channels=32)[1]   # 46 > 32 channels


def test_witmotion_wtvb01_template():
    t = mtp.TEMPLATES["witmotion_wtvb01"]
    assert t.slave_id == 0x50 and t.baud == 9600 and t.function.startswith("03") and t.register_type == "Holding Register(INT16)"
    # the ten default channels are the three velocity + three displacement + three frequency axes and temperature
    rows, errs = mtp.plan("witmotion_wtvb01", None, 1)
    assert not errs and len(rows) == 10
    by = {r["key"]: r for r in rows}
    assert by["vx"]["address"] == 0x3A and by["vz"]["address"] == 0x3C      # velocity 0x3A–0x3C
    assert by["dx"]["address"] == 0x41 and by["hzx"]["address"] == 0x44 and by["temp"]["address"] == 0x40
    assert all(r["signed"] and r["data_type"] == "INT16" and r["quantity"] == 1 for r in rows)
    assert by["temp"]["toolbox_name"] == "Temp" and by["vx"]["toolbox_name"] == "VibVelX"
    # scaling: velocity/displacement/frequency are raw units; temperature is raw ÷ 100 and signed
    m, problems = chm.parse_channel_map(mtp.merge_map("", rows, mtp.block_title(t, rows)))
    assert not problems and len(m) == 10
    ch = {c.name: c for c in m.values()}
    assert ch["Vibration velocity X"].apply(17) == 17 and ch["Vibration displacement X"].apply(67) == 67
    assert ch["Vibration frequency X"].apply(37) == 37 and ch["Vibration frequency X"].device_class == "frequency"
    assert ch["Temperature"].apply(2790) == 27.9 and ch["Temperature"].apply(0xFE0C) == -5.0   # signed, raw ÷ 100
    assert ch["Vibration velocity X"].unit == "mm/s" and ch["Vibration displacement X"].unit == "µm"
    # angle / acceleration / angular velocity are optional raw IMU values (not in the defaults)
    assert {"adx", "ax", "gx"} <= {r.key for r in t.regs if r.optional} and len(t.regs) == 19
    tb = mtp.toolbox_table(t, rows)
    assert "Holding Register(INT16) | AB | ☑ |" in tb and "| 80 |" in tb       # slave 80, signed
    # fits a UC100 with every value ticked, but not a 16-channel UC50x
    assert not mtp.plan("witmotion_wtvb01", [r.key for r in t.regs], 1, max_channels=32)[1]
    assert mtp.plan("witmotion_wtvb01", [r.key for r in t.regs], 1)[1]          # 19 > 16 channels


def test_vibration_iso10816_and_purpose():
    # ISO 10816 worst-axis verdict, small machine defaults 2.8 / 4.5 / 7.1 mm/s
    a = vbc.assess({"x": 1.8, "y": 2.1, "z": 1.4})
    assert a["zone"] == "A" and a["verdict"] == "Good" and a["severity"] == "ok" and a["worst_axis"] == "Y"
    c = vbc.assess({"x": 2.9, "y": 4.9, "z": 2.1})
    assert c["zone"] == "C" and c["verdict"] == "Unsatisfactory" and c["severity"] == "warning"
    assert c["per_axis"] == {"x": "B", "y": "C", "z": "A"} and c["worst_value"] == 4.9
    assert vbc.assess({"x": 12.0, "y": 1, "z": 1})["zone"] == "D"               # above 7.1 → unacceptable
    assert vbc.assess({"x": 2.9, "y": 4.9, "z": 2.1}, "large")["zone"] == "B"   # large machine tolerates more
    assert vbc.assess({"x": None, "y": None, "z": None})["verdict"] is None     # no data yet
    assert vbc.thresholds_for("small") == (2.8, 4.5, 7.1) and vbc.thresholds_for(None) == (2.8, 4.5, 7.1)
    # the "fitted to" purposes exist and are offered for a UC controller (controller family)
    assert {"vibration", "vibration_large"} <= set(prp.PURPOSES)
    assert prp.PURPOSES["vibration"].group == "pump" and "controller" in prp.PURPOSES["vibration"].families
    fams = mdl.families("UC100")
    assert "controller" in fams and {p.key for p in prp.for_families(fams)} >= {"vibration", "vibration_large"}
    # the vibration card is on the Maintenance dashboard
    import yaml
    mnt = yaml.safe_load((PKG.parents[1] / "dashboards" / "maintenance.yaml").read_text(encoding="utf-8"))
    types = {c["type"] for v in mnt["views"] for c in _dcards(v)}
    assert "custom:milesight-vibration-card" in types


def test_weather_helpers_and_purpose():
    assert wcl.compass(258) == "WSW" and wcl.compass(0) == "N" and wcl.compass(350) == "N" and wcl.compass(None) is None
    assert wcl.condition(7.2, 1, 3000) == "Rain" and wcl.condition(0, 5, 58000) == "Sunny"
    assert wcl.condition(0, 1, 3000) == "Cloudy" and wcl.condition(0, None, 0.5) == "Clear"
    assert wcl.uv_risk(6) == ("High", "warning") and wcl.uv_risk(1) == ("Low", "ok")
    assert wcl.pressure_trend(-4) == ("falling fast", "stormy", "warning") and wcl.pressure_trend(2) == ("rising", "fair", "ok")
    assert wcl.pressure_trend(0.3)[0] == "steady" and wcl.pressure_trend(None)[0] == "steady"
    assert wcl.wind_severity(61) == "warning" and wcl.wind_severity(65) == "critical" and wcl.wind_severity(5) == "ok"
    # the "Weather station" purpose exists, labels a controller, and installs the Building-analytics dashboard
    assert "weather" in prp.PURPOSES and prp.PURPOSES["weather"].group == "weather"
    assert "controller" in prp.PURPOSES["weather"].families and "weather" in prp.GROUPS
    assert {p.key for p in prp.for_families(mdl.families("UC100"))} >= {"weather"}
    res = (PKG / "resources.py").read_text(encoding="utf-8")
    assert '{"comfort", "people", "weather"}' in res
    import yaml
    ba = yaml.safe_load((PKG.parents[1] / "dashboards" / "building_analytics.yaml").read_text(encoding="utf-8"))
    types = {c["type"] for v in ba["views"] for c in _dcards(v)}
    assert "custom:milesight-weather-card" in types


def test_soil_thresholds_and_purposes():
    # value banding: high (red), low (amber), ok
    assert scl.status("ph", 6.4) == "ok" and scl.status("ph", 5.0) == "low" and scl.status("ph", 8.0) == "high"
    assert scl.status("ec", 2400) == "high" and scl.status("nitrogen", 10) == "low"
    assert scl.status("salinity", 500) == "high" and scl.status("salinity", 100) == "ok"   # salinity has no low band
    assert scl.moisture_label(12) == "dry" and scl.moisture_label(34) == "moist" and scl.moisture_label(70) == "wet"
    assert scl.ph_label(5.0) == "acidic" and scl.ph_label(6.4) == "optimal" and scl.ph_label(8.0) == "alkaline"
    assert scl.worst(["ok", "low", "high"]) == "high" and scl.worst(["ok", "low"]) == "low"
    # the soil + liquid-level purposes exist for a UC controller
    assert {"soil", "liquid_level"} <= set(prp.PURPOSES)
    assert "controller" in prp.PURPOSES["soil"].families and "controller" in prp.PURPOSES["liquid_level"].families
    assert {p.key for p in prp.for_families(mdl.families("UC100"))} >= {"soil", "liquid_level"}
    # the cards are on the Farm (soil) and Water (liquid level) dashboards
    import yaml
    farm = yaml.safe_load((PKG.parents[1] / "dashboards" / "farm.yaml").read_text(encoding="utf-8"))
    water = yaml.safe_load((PKG.parents[1] / "dashboards" / "tanks_and_alerts.yaml").read_text(encoding="utf-8"))
    ft = {c["type"] for v in farm["views"] for c in _dcards(v)}
    wt = {c["type"] for v in water["views"] for c in _dcards(v)}
    assert "custom:milesight-soil-card" in ft and "custom:milesight-liquid-level-card" in wt


def test_modbus_config_downlinks():
    # byte-identical to Milesight's uc100-encoder.js / uc100-v2-encoder.js (checked with node)
    cmds = (mcf.channel_cmd(1, 1, 0, 2) + mcf.channel_cmd(28, 1, 40, 6, 2) + mcf.channel_cmd(11, 1, 98, 2, 1, True)
            + mcf.name_cmd(1, "State") + mcf.remove_cmd(5))
    assert cmds.hex() == "ffef01010100000201ffef011c0128000602ffef010b0162000211ffef0201055374617465ffef0005"
    assert mcf.serial_cmd(19200, 8, 1, "N").hex() == "f978004b0000080100"
    assert mcf.parse_serial("8N1") == (8, "N", 1)
    assert mcf.register_type("input", 1, "AB") == 2 and mcf.register_type("input", 2, "CDAB") == 6
    assert mcf.register_type("holding", 1, "AB") == 14 and mcf.register_type("holding", 2, "ABCD") == 16
    assert mcf.register_type("input", 2, "CDAB", True) == 12 and mcf.kind_of("Holding Register(INT16)") == "holding"
    assert mcf.can_push("UC100") and mcf.can_push("UC100-V2") and not mcf.can_push("UC300")
    assert len(mcf.name_cmd(3, "A very long channel name")) == 5 + 16
    # the LuxPower template on a UC100: 32 channels + names, packed into downlinks of at most 50 bytes
    rows, errs = mtp.plan("luxpower_lxp", None, 1, 1, max_channels=mtp.max_channels("UC100"))
    assert not errs and len(rows) == 26 and mtp.max_channels("UC100") == 32
    commands = mcf.template_commands(rows)
    assert len(commands) == 52 and commands[0] == ("modbus_channel_1", bytes.fromhex("ffef01010100000201"))
    by = {r["toolbox_name"]: r for r in rows}
    epv = dict(commands)[f"modbus_channel_{by['Epv1_all']['channel']}"]
    assert epv[7] == 6 and epv[8] == 0x02                       # INT32 CDAB, quantity 2
    ibat = dict(commands)[f"modbus_channel_{by['BatCurrent']['channel']}"]
    assert ibat[8] == 0x11                                       # signed, 1 register
    frames = mcf.pack(commands)
    assert all(sum(len(c) for _, c in f) <= 50 for f in frames) and sum(len(f) for f in frames) == 52
    assert [c for f in frames for c in f] == commands             # order kept
    assert mcf.remove_commands(3, 4) == [("modbus_remove_3", b"\xff\xef\x00\x03"), ("modbus_remove_4", b"\xff\xef\x00\x04")]
    # the UC100 echoes the commands: decoded, not mistaken for measurements
    up = dec.decode_uc100(bytes.fromhex("feef01060100000612feef020606535441544531ff190102023412"))
    assert up["modbus_channels_set"][0] == {"channel": 6, "slave_id": 1, "address": 0, "type": 6, "quantity": 2,
                                            "signed": True}
    assert up["modbus_channels_named"][0]["name"] == "STATE1" and up["modbus_chn_2"] == 0x1234
    assert dec.decode_uc100_v2(bytes.fromhex("ffef0006"))["modbus_channels_removed"] == [6]


def test_setpoints():
    sp = spt.DEVICE["tank_low_pct"]
    assert spt.clamp(sp, 33.4) == 33 and spt.clamp(sp, 120) == 90 and spt.clamp(sp, -5) == 0
    t = spt.DEVICE["p_temp_high"]
    assert spt.clamp(t, 5.2) == 5.0 and spt.clamp(t, 5.3) == 5.5 and spt.key("irr_target") == "sp_irr_target"
    assert set(spt.hub_values(irr.irrigation_config({}))) == set(spt.HUB)


def test_edit_applied_template():
    t = mtp.TEMPLATES["luxpower_lxp"]
    rows, _ = mtp.plan("luxpower_lxp", None, 1, 1, max_channels=32)
    sent = {label: cmd.hex() for label, cmd in mcf.template_commands(rows)}
    applied = {"template": t.key, "first": 1, "last": len(rows), "slave_id": 1, "keys": [r["key"] for r in rows],
               "prefix": "", "sent_to_device": True, "sent": sent}
    d = mtp.applied_defaults(t, applied)
    assert d["values"] == t.defaults() and d["first_channel"] == 1 and d["slave_id"] == 1
    # add one value at the end: only that channel (and its name) is sent again
    rows2, _ = mtp.plan("luxpower_lxp", t.defaults() + ["bms_warning"], 1, 1, max_channels=32)
    changed = mcf.changed_commands(mcf.template_commands(rows2), sent)
    assert {c[0] for c in changed} == {f"modbus_channel_{len(rows2)}", f"modbus_name_{len(rows2)}"}
    # change the address: every channel changes, names do not
    rows3, _ = mtp.plan("luxpower_lxp", None, 1, 2, max_channels=32)
    changed = mcf.changed_commands(mcf.template_commands(rows3), sent)
    assert len(changed) == len(rows3) and all(l.startswith("modbus_channel_") for l, _ in changed)
    assert mcf.changed_commands(mcf.template_commands(rows), sent) == []
    # records saved before 0.30 (names only, with a prefix)
    old = {"template": "cwt_soil_thcph", "first": 11, "last": 16, "slave_id": 2,
           "values": ["Field Soil moisture", "Field Soil temperature", "Field Soil pH"]}
    d = mtp.applied_defaults(mtp.TEMPLATES["cwt_soil_thcph"], old)
    assert d["values"] == ["moisture", "temperature", "ph"] and d["prefix"] == "Field" and d["first_channel"] == 11


def test_bundled_dashboard_templates_render():
    """The markdown cards of the shipped dashboards render (phone-friendly: no wide tables)."""
    import jinja2
    import yaml
    S = types.SimpleNamespace
    env = jinja2.Environment(extensions=["jinja2.ext.loopcontrols"])
    env.filters["int"] = lambda v, d=0: int(float(v)) if str(v).replace(".", "", 1).lstrip("-").isdigit() else d
    env.filters["timestamp_custom"] = lambda v, f: "17 Oct 09:00"
    sensors = [
        S(state="72", attributes={"kind": "comfort", "area": "Lab", "temperature": 22.5, "humidity": 48, "co2": None}),
        S(state="40", attributes={"area": "Lab", "hourly_today": [0] * 7 + [30, 80] + [None] * 15,
                                   "hourly_yesterday": [0] * 24, "occupied_now": True, "people_now": 2,
                                   "utilisation_today": None}),
        S(state="1200", attributes={"milesight_role": "tank", "device": "Tank 1", "area": "Yard", "fill": 34.6,
                                     "capacity_l": 5000, "usage_per_day": 210.4, "days_left": 8, "low": False,
                                     "sudden_drop": False}),
        S(state="1", attributes={"milesight_role": "alerts_open", "alerts": [
            {"severity": "critical", "title": "Pump dry-run", "message": "2.1 A", "since": "08:10", "status": "open"}]}),
        S(state="12", attributes={"milesight_role": "pump", "device": "Borehole", "area": None, "running": True,
                                   "dry_run": True, "overload": False, "short_cycling": False, "current": 2.1,
                                   "normal_current": 9.8, "starts_last_hour": 1}),
        S(state="55", attributes={"milesight_role": "pivot", "device": "Pivot 1", "status": "running", "angle": 198.2,
                                   "speed": 12, "finish_in_h": 3.24}),
        S(state="irrigate", attributes={"milesight_role": "irrigation", "site": "Farm", "minutes": 40, "reason": "dry",
                                         "soil_moisture": 18, "target_moisture": 30, "rain_window_h": 24,
                                         "rain_mm": 0.4, "rain_probability": 10, "forecast_error": None}),
    ]
    states = S(sensor=sensors, binary_sensor=[S(state="off", attributes={"milesight_role": "frost", "expected": False})])
    out = {}
    for f in ("building_analytics", "tanks_and_alerts", "farm"):
        cfg = yaml.safe_load((PKG.parents[1] / "dashboards" / f"{f}.yaml").read_text(encoding="utf-8"))
        for view in cfg["views"]:
            for head, cards in _dash_blocks(view):
                for card in cards:
                    if card.get("type") == "markdown":
                        text = env.from_string(card["content"]).render(states=states, as_timestamp=lambda v: 0)
                        assert "|---|" not in text, (f, text)          # no wide tables any more
                        out[f"{f}:{head}"] = text
    # Occupancy stays a per-hour heatmap, irrigation stays a status card
    assert "**Lab** · 🧑 2 · 40 % today" in out["building_analytics:Occupancy today"]
    assert "Irrigate about 40 min" in out["farm:Irrigation and frost"]
    # open alerts moved to the dedicated Alerts page — the Water dashboard no longer carries the alerts card
    ta = yaml.safe_load((PKG.parents[1] / "dashboards" / "tanks_and_alerts.yaml").read_text(encoding="utf-8"))
    ta_types = {c["type"] for v in ta["views"] for c in _dcards(v)}
    assert "custom:milesight-alerts-card" not in ta_types
    assert {"custom:milesight-tank-band", "custom:milesight-tank-supply-card", "custom:milesight-trough-card",
            "custom:milesight-flood-card"} <= ta_types
    # the water-trough purpose is a tank-group contact (installs Water Level) — "fit for purpose" dropdown entry
    _pur = _load("purposes")
    wt = _pur.get("water_trough")
    assert wt is not None and wt.group == "tank" and "contact" in wt.families
    assert "tank" in mdl.device_tags("EM300-MCS", {"purpose": "water_trough"})
    # the flood / drain early-warning purpose: level family, critical, carries a danger-level setting, installs Water Level
    fl = _pur.get("flood")
    assert fl is not None and fl.severity == "critical" and "level" in fl.families
    assert "flood_danger_cm" in _pur.setting_fields("flood", {"level"})
    assert "tank" in mdl.device_tags("EM500-UDL", {"purpose": "flood"})
    # the electric-fence purpose: a security-group contact boolean (energizer monitor), critical
    ef = _pur.get("electric_fence")
    assert ef is not None and ef.group == "security" and "contact" in ef.families and ef.severity == "critical"
    ft = mdl.device_tags("EM300-MCS", {"purpose": "electric_fence"})
    assert "fence" in ft and "security" in ft
    # the site landing page shows a perimeter-security section with the fence card when a fence is present
    fcfg = dcfg.build_config({"title": "X", "site": "sensor.s", "open_alerts": "sensor.a", "tags": ["fence"], "nav": []})
    fheads = [next((c.get("heading") for c in s_["cards"] if c["type"] == "heading"), None)
              for s_ in fcfg["views"][0]["sections"]]
    assert "Perimeter and security" in fheads
    assert any(c["type"] == "custom:milesight-fence-card" for s_ in fcfg["views"][0]["sections"] for c in s_["cards"])
    # Record-style lists are now table cards, not markdown. Check each converted section carries the right preset.
    def _preset(dash, head):
        cfg = yaml.safe_load((PKG.parents[1] / "dashboards" / f"{dash}.yaml").read_text(encoding="utf-8"))
        cards = next(cs for v in cfg["views"] for hd, cs in _dash_blocks(v) if hd == head)
        return next(c for c in cards if c["type"] == "custom:milesight-table-card")["preset"]
    assert _preset("farm", "Pumps") == "pumps" and _preset("farm", "Centre pivots") == "pivots"
    # building's per-area comfort is now the insights KPI strip (per_area), not a comfort table
    _ba = yaml.safe_load((PKG.parents[1] / "dashboards" / "building_analytics.yaml").read_text(encoding="utf-8"))
    assert any(c["type"] == "custom:milesight-insights-card" and c.get("per_area")
               for v in _ba["views"] for c in _dcards(v))
    assert _preset("building_analytics", "Utilisation today (opening hours)") == "utilisation"
    assert _preset("tanks_and_alerts", "Tanks") == "tanks"
    assert _preset("farm", "Silos") == "silos"
    # grain/feed silos tag as 'silo' (→ Farm); water/fuel tanks tag as 'tank' (→ Water)
    assert "silo" in mdl.device_tags("EM500-UDL", {"tank_shape": "cone_bottom", "tank_contents": "feed"})
    assert "tank" in mdl.device_tags("EM500-UDL", {"tank_shape": "vertical_cylinder", "tank_contents": "water"})
    assert "tank" in mdl.device_tags("EM500-UDL", {"tank_shape": "vertical_cylinder", "tank_contents": "fuel"})
    assert _preset("maintenance", "Batteries") == "batteries_due"       # Overview shows only batteries needing attention
    assert _preset("maintenance", "Service history") == "service"
    assert _preset("maintenance", "Gateways") == "gateways"
    assert _preset("devices", "All devices") == "devices"               # the standalone Devices page
    # every non-subview view carries a page header
    for dash in ("alerts", "devices", "maintenance", "tanks_and_alerts", "farm", "cold_chain", "energy", "building_analytics", "coop", "retail", "washroom"):
        for v in yaml.safe_load((PKG.parents[1] / "dashboards" / f"{dash}.yaml").read_text(encoding="utf-8"))["views"]:
            if v.get("subview"):
                continue
            cards = [c for s in v.get("sections", []) for c in s.get("cards", [])] + v.get("cards", [])
            assert any(c["type"] == "custom:milesight-page-header" for c in cards), (dash, v.get("title"))
    # the chicken-coop page scopes our cards to the coop area, and no wide markdown tables
    def _all_cards(sections):
        # flatten a view's cards, descending into milesight-dynamic-layout (holds its own `sections`) and stacks
        out = []
        for s in sections:
            for c in s.get("cards", []):
                out.append(c)
                out += _all_cards(c.get("sections", []))
                out += [x for x in c.get("cards", [])]
        return out
    coop = yaml.safe_load((PKG.parents[1] / "dashboards" / "coop.yaml").read_text(encoding="utf-8"))
    coop_cards = [c for v in coop["views"] for c in _all_cards(v["sections"])]
    coop_types = {c["type"] for c in coop_cards}
    assert {"custom:milesight-level-model-card", "custom:milesight-table-card", "custom:milesight-door-card",
            "custom:milesight-coop-control-card"} <= coop_types
    assert "custom:milesight-alerts-card" not in coop_types      # open alerts live on the Alerts page now
    assert all(c.get("area") == "Chicken coop" for c in coop_cards
               if c["type"] in ("custom:milesight-level-model-card",) or (c["type"] == "custom:milesight-table-card"))
    assert not any("|---|" in c.get("content", "") for c in coop_cards)
    # coop auto-installs only when a device is in a coop area, and ships the two blueprints
    from importlib.util import spec_from_file_location, module_from_spec  # noqa: F401
    assert {"custom:milesight-page-header"} <= coop_types
    bp = PKG.parents[1] / "blueprints" / "automation" / "milesight_lorawan"
    assert (bp / "coop_lights.yaml").exists() and (bp / "coop_heater.yaml").exists()
    # the Power & Energy page uses the new mains board + load summary cards
    energy = yaml.safe_load((PKG.parents[1] / "dashboards" / "energy.yaml").read_text(encoding="utf-8"))
    energy_types = {c["type"] for v in energy["views"] for c in _dcards(v)}
    assert {"custom:milesight-mains-card", "custom:milesight-load-summary-card", "custom:milesight-table-card"} <= energy_types
    # the dedicated Alerts page owns open alerts, the 7-day summary and escalation / notifications
    al = yaml.safe_load((PKG.parents[1] / "dashboards" / "alerts.yaml").read_text(encoding="utf-8"))
    al_types = {c["type"] for v in al["views"] for c in _dcards(v)}   # descends the wrapper + stacks
    assert {"custom:milesight-alerts-band", "custom:milesight-alerts-card",
            "custom:milesight-alert-summary-card", "custom:milesight-escalation-card"} <= al_types
    # and the duplicated open-alerts card is gone from the operational dashboards
    for _d in ("tanks_and_alerts", "coop", "washroom"):
        _dd = yaml.safe_load((PKG.parents[1] / "dashboards" / f"{_d}.yaml").read_text(encoding="utf-8"))
        assert not any(c["type"] == "custom:milesight-alerts-card"
                       for v in _dd["views"] for c in _dcards(v)), _d
    # alerts.yaml installs on every site (no tag gate)
    assert '"alerts.yaml": ("milesight-alerts", "mdi:bell-ring", None)' in (PKG / "resources.py").read_text(encoding="utf-8")


# ---------------------------------------------------------------- built-in network server (lns/)
def _lns():
    sub = types.ModuleType("mlw.lns"); sub.__path__ = [str(PKG / "lns")]; sys.modules["mlw.lns"] = sub
    import importlib
    return (importlib.import_module("mlw.lns.crypto"), importlib.import_module("mlw.lns.phy"),
            importlib.import_module("mlw.lns.semtech"), importlib.import_module("mlw.lns.server"),
            importlib.import_module("mlw.lns.region"))


class _Device:
    """A LoRaWAN 1.0.x end device, written from the device's point of view (decrypts the join-accept with AES
    *encrypt*, derives its own keys) to check the server end to end."""
    def __init__(self, crypto, phy, dev_eui, join_eui, app_key):
        self.c, self.p = crypto, phy
        self.dev_eui, self.join_eui, self.app_key = dev_eui, join_eui, app_key
        self.nonce, self.fcnt, self.addr, self.nwk, self.app = 0x1234, 0, None, None, None

    def join_request(self):
        self.nonce += 1
        msg = b"\x00" + bytes.fromhex(self.join_eui)[::-1] + bytes.fromhex(self.dev_eui)[::-1] \
            + self.nonce.to_bytes(2, "little")
        return msg + self.c.aes_cmac(self.app_key, msg)[:4]

    def join_accept(self, phy):
        clear = self.c.join_accept_decrypt(self.app_key, phy)
        body, mic = clear[:-4], clear[-4:]
        assert self.c.aes_cmac(self.app_key, phy[:1] + body)[:4] == mic, "join-accept MIC"
        jn, nid, self.addr = body[0:3], body[3:6], int.from_bytes(body[6:10], "little")
        self.dl, self.rxdelay, self.cflist = body[10], body[11], body[12:]
        self.nwk, self.app = self.c.session_keys(self.app_key, jn, nid, self.nonce.to_bytes(2, "little"))
        self.fcnt = 0

    def uplink(self, port, payload, confirmed=False, fopts=b"", ack=False, adr_ack_req=False):
        enc = self.c.crypt_payload(self.app if port else self.nwk, payload, self.addr, self.fcnt, True)
        frame = self.p.build_data(self.p.CONF_UP if confirmed else self.p.UNCONF_UP, self.addr, self.fcnt, ack=ack,
                                  fopts=fopts, fport=port, enc_payload=enc, adr_ack_req=adr_ack_req)
        frame += self.c.data_mic(self.nwk, frame, self.addr, self.fcnt, True)
        self.fcnt += 1
        return frame

    def downlink(self, phy):
        df = self.p.parse_data(phy)
        assert df.dev_addr == self.addr
        assert self.c.data_mic(self.nwk, df.signed, self.addr, df.fcnt16, False) == df.mic, "downlink MIC"
        data = self.c.crypt_payload(self.app if df.fport else self.nwk, df.frm_payload, self.addr, df.fcnt16, False)
        return df, data


def _rxpk(phy, rssi=-90, snr=7.5, tmst=1_000_000, freq=868.1, datr="SF7BW125"):
    return {"tmst": tmst, "freq": freq, "chan": 0, "rfch": 0, "stat": 1, "modu": "LORA", "datr": datr,
            "codr": "4/5", "rssi": rssi, "lsnr": snr, "size": len(phy), "data": base64.b64encode(phy).decode()}


def test_lns_crypto_reference_vector():
    crypto, phy, *_ = _lns()
    # lora-packet's published example: "test" on FPort 1, DevAddr 49be7df1, FCnt 2
    p = bytes.fromhex("40F17DBE4900020001954378762B11FF0D")
    df = phy.parse_data(p)
    nwk, app = bytes.fromhex("44024241ed4ce9a68c6a8bc055233fd3"), bytes.fromhex("ec925802ae430ca77fd3dd73cb2cc588")
    assert df.dev_addr == 0x49BE7DF1 and df.fcnt16 == 2 and df.fport == 1
    assert crypto.data_mic(nwk, df.signed, df.dev_addr, 2, True) == df.mic
    assert crypto.crypt_payload(app, df.frm_payload, df.dev_addr, 2, True) == b"test"
    assert phy.full_fcnt(None, 5) == 5 and phy.full_fcnt(0x1FFFE, 3) == 0x20003 and phy.full_fcnt(70000, 4463) == 4463 + 65536


def test_lns_semtech_protocol():
    _c, _p, sem, *_ = _lns()
    gw = bytes.fromhex("24e124fffefa2994")
    push = b"\x02\xab\xcd\x00" + gw + json.dumps({"rxpk": [{"data": "QA==", "stat": 1}], "stat": {"rxok": 3}}).encode()
    d = sem.parse(push)
    assert d.ident == sem.PUSH_DATA and d.gateway == "24e124fffefa2994" and d.body["stat"]["rxok"] == 3
    assert sem.ack(d) == b"\x02\xab\xcd\x01"
    pull = sem.parse(b"\x02\x01\x02\x02" + gw)
    assert pull.ident == sem.PULL_DATA and sem.ack(pull) == b"\x02\x01\x02\x04"
    pk = sem.txpk(b"\x60\x01", 868.1, "SF7BW125", 4_294_967_000 + 3_000_000)
    assert pk["tmst"] == (4_294_967_000 + 3_000_000) & 0xFFFFFFFF and pk["ipol"] is True and pk["size"] == 2
    dg, tok = sem.pull_resp(pk, 2, b"\x00\x07")
    assert dg[:4] == b"\x02\x00\x07\x03" and json.loads(dg[4:])["txpk"]["data"] == "YAE="
    assert sem.rxpk_phy({"stat": -1, "data": "QA=="}) is None
    assert sem.rxpk_radio({"rsig": [{"rssic": -101, "lsnr": -3.5}]})["rssi"] == -101
    ack = sem.parse(b"\x02\x00\x07\x05" + gw + b'{"txpk_ack":{"error":"TOO_LATE"}}')
    assert ack.ident == sem.TX_ACK and ack.body["txpk_ack"]["error"] == "TOO_LATE"


def test_lns_join_uplink_downlink():
    crypto, phy, sem, srv, region = _lns()
    key = bytes.fromhex("5572404c696e6b4c6f52613230313823")
    dev = _Device(crypto, phy, "24e124136b316453", "24e124c0002a0001", key)
    keys = {"24e124136b316453": srv.DeviceKeys("24e124136b316453", key)}
    ns = srv.NetworkServer(lambda eui: keys.get(eui), srv.Settings(farm_id=7, rx1_delay=3))
    gw1, gw2 = "24e124fffefa2994", "24e124fffe000001"
    ns.gateway_seen(gw1, 100.0, pull=True)
    ns.gateway_seen(gw2, 100.0, pull=True)

    # join heard by two gateways: one join-accept through the stronger one, 5 s after the request
    jr = dev.join_request()
    assert ns.receive(gw1, _rxpk(jr, -110, -2.0, tmst=10_000_000), 101.0) == jr
    assert ns.receive(gw2, _rxpk(jr, -80, 9.0, tmst=50_000_000), 101.1) is None          # copy
    ev = ns.process(jr, 101.3)
    kinds = [e.kind for e in ev]
    assert kinds == ["join", "tx"], kinds
    tx = ev[1].data["tx"]
    assert tx.gateway == gw2 and tx.tmst == 55_000_000 and tx.freq == 868.1 and tx.datr == "SF7BW125"
    dev.join_accept(tx.phy)
    assert dev.addr >> 16 == 7 and dev.rxdelay == 3 and dev.cflist[:3] == (8671000).to_bytes(3, "little")
    assert ns.has_session("24e124136b316453") and ns.receive(gw1, _rxpk(jr), 102.0) is None   # late copy ignored

    # same DevNonce again → replay refused
    dev.nonce -= 1
    jr2 = dev.join_request()
    ns.gateway_seen(gw1, 200.0, pull=True); ns.gateway_seen(gw2, 200.0, pull=True)
    ns.receive(gw1, _rxpk(jr2), 200.0)
    assert ns.process(jr2, 200.3)[0].kind == "join_rejected"
    dev.nonce += 0
    # wrong key → refused, unknown device → offered
    bad = _Device(crypto, phy, "24e124136b316453", "24e124c0002a0001", bytes(16))
    jr3 = bad.join_request(); jr3 = jr3[:-4] + crypto.aes_cmac(bytes(16), jr3[:-4])[:4]
    ns.gateway_seen(gw1, 201.0, pull=True); ns.gateway_seen(gw2, 201.0, pull=True)
    ns.receive(gw1, _rxpk(jr3), 201.0)
    assert "wrong AppKey" in ns.process(jr3, 201.3)[0].data["reason"]
    other = _Device(crypto, phy, "24e1240000000099", "0000000000000000", key).join_request()
    ns.gateway_seen(gw1, 202.0, pull=True); ns.gateway_seen(gw2, 202.0, pull=True)
    ns.receive(gw1, _rxpk(other), 202.0)
    e = ns.process(other, 202.3)[0]
    assert e.kind == "join_unknown" and e.dev_eui == "24e1240000000099"

    # uplink (AM307-style payload) decoded and delivered once, best gateway first
    payload = bytes.fromhex("0367f600046882")
    up = dev.uplink(85, payload)
    ns.gateway_seen(gw1, 300.0, pull=True); ns.gateway_seen(gw2, 300.0, pull=True)
    ns.receive(gw1, _rxpk(up, -100, 1.0, tmst=20_000_000), 300.0)
    ns.gateway_seen(gw1, 300.05, pull=True); ns.gateway_seen(gw2, 300.05, pull=True)
    ns.receive(gw2, _rxpk(up, -70, 10.0, tmst=60_000_000), 300.05)
    ev = ns.process(up, 300.3)
    assert [e.kind for e in ev] == ["uplink"]
    u = ev[0].data
    assert u["payload"] == payload and u["fport"] == 85 and u["fcnt"] == 0 and u["gateways"][0]["id"] == gw2
    assert u["sf"] == 7 and u["frequency"] == 868100000
    # replay of the same frame later → nothing
    ns.gateway_seen(gw1, 400.0, pull=True); ns.gateway_seen(gw2, 400.0, pull=True)
    ns.receive(gw1, _rxpk(up), 400.0)
    assert [e.kind for e in ns.process(up, 400.3)] == []

    # queued downlink goes out in RX1 after the next uplink, 3 s later, through the best gateway
    assert ns.enqueue("24E124136B316453", 85, bytes.fromhex("ff03b004"), confirmed=True, item_id="cmd1")
    up2 = dev.uplink(85, payload)
    ns.gateway_seen(gw1, 500.0, pull=True); ns.gateway_seen(gw2, 500.0, pull=True)
    ns.receive(gw1, _rxpk(up2, tmst=70_000_000), 500.0)
    ev = ns.process(up2, 500.3)
    assert [e.kind for e in ev] == ["uplink", "tx"]
    tx = ev[1].data["tx"]
    assert tx.tmst == 73_000_000 and ev[1].data["id"] == "cmd1" and ev[1].data["confirmed"]
    df, data = dev.downlink(tx.phy)
    assert data == bytes.fromhex("ff03b004") and df.fport == 85 and df.mtype == phy.CONF_DOWN and df.fcnt16 == 0
    # the device acknowledges in its next uplink → ack event
    up3 = dev.uplink(85, payload, ack=True)
    ns.gateway_seen(gw1, 600.0, pull=True); ns.gateway_seen(gw2, 600.0, pull=True)
    ns.receive(gw1, _rxpk(up3), 600.0)
    ev = ns.process(up3, 600.3)
    assert ev[0].kind == "ack" and ev[0].data["acknowledged"] is True and ev[0].data["id"] == "cmd1"

    # confirmed uplink + LinkCheckReq + DeviceTimeReq in FOpts → ACK with both answers, no payload
    up4 = dev.uplink(85, payload, confirmed=True, fopts=bytes([0x02, 0x0D]))
    ns.gateway_seen(gw1, 1_760_000_000.0, pull=True); ns.gateway_seen(gw2, 1_760_000_000.0, pull=True)
    ns.receive(gw2, _rxpk(up4, -75, 8.0, tmst=90_000_000), 1_760_000_000.0)
    ev = ns.process(up4, 1_760_000_000.5)
    tx = next(e for e in ev if e.kind == "tx").data["tx"]
    df, data = dev.downlink(tx.phy)
    assert df.ack and df.fport is None and df.fopts[0] == 0x02 and df.fopts[1] == 15 and df.fopts[2] == 1
    gps = int.from_bytes(df.fopts[4:8], "little")
    assert gps == int(1_760_000_000.5 - 315964800 + 18) and df.fcnt16 == 1

    # frame with a broken MIC, and a frame from another network (unknown address)
    bad_up = bytearray(dev.uplink(85, payload)); bad_up[-1] ^= 0xFF
    ns.gateway_seen(gw1, 700.0, pull=True); ns.gateway_seen(gw2, 700.0, pull=True)
    ns.receive(gw1, _rxpk(bytes(bad_up)), 700.0)
    assert ns.process(bytes(bad_up), 700.3)[0].kind == "mic_failed"
    foreign = phy.build_data(phy.UNCONF_UP, 0x26011234, 1, fport=1, enc_payload=b"x") + b"\0\0\0\0"
    ns.gateway_seen(gw1, 701.0, pull=True); ns.gateway_seen(gw2, 701.0, pull=True)
    ns.receive(gw1, _rxpk(foreign), 701.0)
    assert ns.process(foreign, 701.3)[0].kind == "foreign"

    # too long for the data rate → dropped with a reason; gateway that never pulled → no route
    assert ns.enqueue("24e124136b316453", 85, bytes(60))
    up5 = dev.uplink(85, payload)
    ns.gateway_seen(gw1, 800.0, pull=True); ns.gateway_seen(gw2, 800.0, pull=True)
    ns.receive(gw1, _rxpk(up5, datr="SF12BW125"), 800.0)
    ev = ns.process(up5, 800.3)
    assert any(e.kind == "dropped" and "too long" in e.data["reason"] for e in ev)

    # state survives a restart (sessions only, keys in Home Assistant's storage), info has no keys
    state = json.loads(json.dumps(ns.to_dict()))
    ns2 = srv.NetworkServer(lambda eui: keys.get(eui), srv.Settings(farm_id=7), state)
    info = ns2.session_info("24e124136b316453")
    assert info["fcnt_up"] == dev.fcnt - 1 and "nwk_s_key" not in info and "app_s_key" not in json.dumps(info)
    ns2.gateway_seen(gw1, 900.0, pull=True)
    up6 = dev.uplink(85, payload)
    ns2.gateway_seen(gw1, 900.0, pull=True); ns2.gateway_seen(gw2, 900.0, pull=True)
    ns2.receive(gw1, _rxpk(up6), 900.0)
    assert ns2.process(up6, 900.3)[0].kind == "uplink"
    # a confirmed uplink repeated by the device (it missed our ACK) is ACKed again but delivered once
    up7 = dev.uplink(85, payload, confirmed=True)
    for t in (1000.0, 1006.0):
        ns2.gateway_seen(gw1, t, pull=True)
        ns2.receive(gw1, _rxpk(up7), t)
        ev = ns2.process(up7, t + 0.3)
        assert [e.kind for e in ev] == (["uplink", "tx"] if t == 1000.0 else ["tx"]), ev
        assert dev.downlink(ev[-1].data["tx"].phy)[0].ack
    assert region.EU868.rx1(868.1, "SF7BW250")[1] == "SF7BW250"
    assert region.airtime_ms(7, 13) < region.airtime_ms(12, 13) and 40 < region.airtime_ms(7, 13) < 50


def test_smart_alerts_rota_snooze_summary():
    # on-call rota: weekdays by day, an overnight shift, weekends; first matching line wins
    rota = alr.parse_rota("""
        Mon-Fri 07:00-17:00: notify.mobile_app_juan
        weekdays 17-07: notify.mobile_app_piet   # overnight
        Weekend: notify.mobile_app_sam, notify.mobile_app_ann
    """)
    assert len(rota) == 3 and rota[2].targets == ("notify.mobile_app_sam", "notify.mobile_app_ann")
    cfg = alr.AlertSettings(primary=["notify.boss"], rota=rota, backup=["notify.b1", "notify.b2"], escalate_min=10,
                            category_quiet=alr.parse_category_quiet("building: 18-07\nsafety: none"),
                            quiet_start=22, quiet_end=6,
                            dashboards={"tank": "/milesight-water", "*": "/building-farm"})
    fri_day, fri_night = datetime(2026, 10, 16, 9, 0, tzinfo=TZ), datetime(2026, 10, 16, 23, 0, tzinfo=TZ)
    sat_early, sat_noon = datetime(2026, 10, 17, 5, 0, tzinfo=TZ), datetime(2026, 10, 17, 12, 0, tzinfo=TZ)
    assert cfg.first_line(fri_day) == ["notify.mobile_app_juan"]
    assert cfg.first_line(fri_night) == ["notify.mobile_app_piet"]
    assert cfg.first_line(sat_early) == ["notify.mobile_app_piet"]          # Friday's night shift runs into Saturday
    assert cfg.first_line(sat_noon) == ["notify.mobile_app_sam", "notify.mobile_app_ann"]
    assert alr.AlertSettings(primary=["notify.boss"]).first_line(fri_day) == ["notify.boss"]
    evening = datetime(2026, 10, 16, 19, 0, tzinfo=TZ)
    assert cfg.quiet("building", evening) and not cfg.quiet("tank", evening)
    assert cfg.quiet("tank", fri_night) and not cfg.quiet("safety", fri_night)
    for bad in ("Mon-Fri 07-17 notify.x", "Funday 07-17: notify.x", "Mon 25-26: notify.x"):
        try:
            alr.parse_rota(bad)
            raise AssertionError(bad)
        except alr.RotaError:
            pass
    try:
        alr.parse_category_quiet("kitchen: 18-07")
        raise AssertionError("unknown category")
    except alr.RotaError:
        pass

    # escalation one person at a time along the backup list; Open dashboard link per category
    eng = alr.AlertEngine()
    t = T("2026-10-16 09:00")
    low = {"t1:tank_low": {"title": "Tank low – Diesel", "message": "low", "severity": "warning", "category": "tank"}}
    out = eng.update(low, t, fri_day, cfg)
    assert out[0]["targets"] == ["notify.mobile_app_juan"] and out[0]["url"] == "/milesight-water"
    d = alr.notify_data(out[0])["data"]
    assert [a["title"] for a in d["actions"]] == ["Acknowledge", "Snooze 1 h", "Open dashboard"]
    assert d["actions"][2] == {"action": "URI", "title": "Open dashboard", "uri": "/milesight-water"}
    assert "url" not in d and "clickAction" not in d                # tapping only opens the notification
    # a device with a location: 'View on map' instead
    cfg_m = alr.AlertSettings(primary=["notify.a"], dashboards={"tank": "/milesight-water", "map": "/milesight-maintenance/map"})
    loc_alert = {"t9:tank_low": {**low["t1:tank_low"], "located": True}}
    m = alr.AlertEngine().update(loc_alert, t, fri_day, cfg_m)[0]
    assert alr.notify_data(m)["data"]["actions"][2] == {"action": "URI", "title": "View on map",
                                                         "uri": "/milesight-maintenance/map"}
    out = eng.update(low, t + 600, fri_day, cfg)
    assert out[0]["kind"] == "escalated" and out[0]["targets"] == ["notify.b1", "notify.mobile_app_juan"]
    out = eng.update(low, t + 1200, fri_day, cfg)
    assert out[0]["targets"] == ["notify.b1", "notify.b2", "notify.mobile_app_juan"]
    assert eng.update(low, t + 1800, fri_day, cfg) == []                 # end of the list, no reminders set

    # snooze: no escalation for an hour, then 'still active' to everyone notified so far
    eng2 = alr.AlertEngine()
    out = eng2.update(low, t, fri_day, cfg)
    aid2 = out[0]["id"]
    sn = eng2.snooze(aid2, t + 60, 60, "Juan")
    assert sn[0]["kind"] == "snoozed" and "Snoozed for 1 h by Juan" in sn[0]["message"]
    assert [a["title"] for a in alr.notify_data(sn[0])["data"]["actions"]] == ["Acknowledge", "Open dashboard"]
    assert eng2.update(low, t + 1200, fri_day, cfg) == []                # would have escalated at +10 min
    out = eng2.update(low, t + 3700, fri_day, cfg)
    assert out[0]["kind"] == "snooze_over" and out[0]["title"].startswith("Still active")
    out = eng2.update(low, t + 3700 + 600, fri_day, cfg)
    assert out[0]["kind"] == "escalated"                                  # the clock restarted after the snooze
    assert eng2.snooze("nope", t, 60) == []

    # weekly summary: counts, categories, noisiest sources, mean time to acknowledge
    eng3 = alr.AlertEngine()
    leak = {"d9:leak_active": {"title": "Water leak – Kitchen", "message": "m", "severity": "critical",
                               "category": "safety"}}
    a1 = eng3.update(low, t, fri_day, cfg)[0]["id"]
    eng3.acknowledge(a1, t + 300, "Juan")                                  # 5 min
    eng3.update({**low, **leak}, t + 400, fri_day, cfg)
    leak_id = eng3.alerts["d9:leak_active"]["id"]
    eng3.acknowledge(leak_id, t + 400 + 900, "Sam")                        # 15 min
    eng3.update({}, t + 2000, fri_day, cfg)
    eng3.update({}, t + 2400, fri_day, cfg)
    eng3.update(low, t + 2500, fri_day, cfg)                              # tank low flaps back
    s = eng3.summary(t + 3000, names={"t1": "Diesel tank"})
    assert s["alerts"] == 2 and s["critical"] == 1 and s["mtta_min"] == 10.0 and s["acknowledged"] == 2, s
    assert s["by_category"] == {"tank": 1, "safety": 1}
    assert s["noisiest"][0] == {"source": "Diesel tank", "alerts": 1, "flaps": 1}
    text = alr.summary_text(s)
    assert "2 alerts (1 critical)" in text and "Mean time to acknowledge: 10 min" in text
    assert "Diesel tank 1 (+1 repeats)" in text
    assert alr.summary_text(alr.AlertEngine().summary(t)).startswith("No alerts")
    st = json.loads(json.dumps(eng3.to_dict()))
    assert alr.AlertEngine(st).summary(t + 3000)["alerts"] == 2           # survives a restart
    assert eng3.summary(t + 9 * 86400)["alerts"] == 0                      # only the last 7 days


def test_battery_forecast():
    bat = _load("battery")
    fc = bat.BatteryForecast()
    day0, t0 = 740000, T("2026-01-01 12:00")
    assert fc.forecast(day0, 20)["reason"] == "no battery readings yet"
    for i in range(10):
        fc.add(day0 + i, 100, t0 + i * 86400)
    assert fc.forecast(day0 + 9, 20)["reason"].startswith("collecting")
    for i in range(10, 40):
        fc.add(day0 + i, 100, t0 + i * 86400)
    f = fc.forecast(day0 + 39, 20)
    assert f["days_left"] is None and f["method"] == "flat" and "no drop yet" in f["reason"]
    # 1 % every 6 days from day 40: ~5 % per month
    fc2 = bat.BatteryForecast()
    for i in range(0, 120):
        fc2.add(day0 + i, 100 - i // 6, t0 + i * 86400)
        fc2.add(day0 + i, 100 - i // 6, t0 + i * 86400 + 600)      # two readings a day: lowest kept, count 2
    f = fc2.forecast(day0 + 119, 20)
    assert f["method"] == "trend" and -5.5 < f["pct_per_month"] < -4.5 and fc2.days[-1][2] == 2
    now_pct = 100 - 119 // 6
    assert abs(f["days_left"] - (now_pct - 20) * 6) <= 6 and f["replace_on"] == day0 + 119 + f["days_left"]
    # reporting twice as often now → drains twice as fast
    f2 = fc2.forecast(day0 + 119, 20, uplinks_per_day_now=4)
    assert abs(f2["days_left"] - f["days_left"] / 2) <= 3 and "adjusted" in f2["method"]
    # new batteries: history restarts, replacement noted; a jump to a low value is not a replacement
    fc2.add(day0 + 120, 55, t0 + 120 * 86400)
    assert fc2.add(day0 + 121, 100, t0 + 121 * 86400) is True and len(fc2.days) == 1 and fc2.replaced
    fc3 = bat.BatteryForecast()
    fc3.add(day0, 30, t0)
    assert fc3.add(day0 + 1, 60, t0 + 86400) is False
    assert fc3.forecast(day0 + 1, 40)["method"] is None
    low = bat.BatteryForecast({"days": [[day0, 15, 1]]})
    assert low.forecast(day0, 20)["days_left"] == 0
    assert bat.pct_from_voltage(3.6) == 100 and bat.pct_from_voltage(3.3) == 50 and bat.pct_from_voltage(2.5) == 0
    assert bat.BatteryForecast(json.loads(json.dumps(fc2.to_dict()))).replaced == fc2.replaced


def test_settings_profiles():
    prf = _load("profiles")
    opts = {"model": "EM300-TH", "battery_low_pct": 25, "max_gap_min": 60, "purpose": "fridge", "p_temp_high": 8,
            "channel_map": "1; x", "pivot_centre": {"lat": 1}, "meter_offset": 5, "channel_templates": [{"t": 1}]}
    meta = {"config": {"report_interval": 5}, "settings": {"temperature_alarm": {"condition": "above", "max": 8}}}
    p = prf.capture("EM300-TH", opts, meta, "Fridge", "Fridge 1", 1.0)
    assert "pivot_centre" not in p["options"] and "meter_offset" not in p["options"] and "model" not in p["options"]
    assert p["options"]["p_temp_high"] == 8 and p["config"] == {"report_interval": 5}
    target = {"model": "EM300-TH", "battery_low_pct": 10, "meter_offset": 2, "channel_map": "2; y", "old": 1}
    new = prf.merged_options(target, p, channels=False)
    assert new["battery_low_pct"] == 25 and new["meter_offset"] == 2 and new["channel_map"] == "2; y"
    assert new["model"] == "EM300-TH" and "old" not in new and new["purpose"] == "fridge"
    assert prf.merged_options(target, p)["channel_map"] == "1; x"
    steps = prf.over_the_air(p, {"config": {"report_interval": 5}, "settings": {}})
    assert steps == [("setting", ("temperature_alarm", {"condition": "above", "max": 8}))]
    assert prf.over_the_air(p, meta) == []
    assert "Fridge (EM300-TH, 5 options, 2 device settings, from Fridge 1)" == prf.describe(p)


def test_handover_report():
    ho = _load("handover")
    devs = [{"name": "Cold room", "model": "EM300-TH", "deveui": "24E1", "area": "Kitchen", "purpose": "Freezer",
             "network_server": "Gateway (Embedded NS)", "online": True, "signal": "good", "rssi": -98, "snr": 6.5,
             "sf": 9, "gateway": "UG65", "gateways_heard": 2, "packet_loss": 0, "battery": 93,
             "battery_replace_by": "2029-03-01", "firmware": "1.3", "last_seen": "2026-10-17T09:00:00+00:00",
             "battery_low": False, "walk_test": {"verdict": "good", "spot": "door", "count": 12}},
            {"name": "Gate <b>", "model": "WS101", "deveui": "24E2", "area": None, "online": False, "signal": "poor",
             "gateways_heard": 1, "battery": 15, "battery_low": True, "last_seen": None}]
    csv_text = ho.report_csv(devs)
    rows = csv_text.strip().splitlines()
    assert rows[0].startswith("Device,Model,DevEUI,Area") and rows[1].startswith("Cold room,EM300-TH")
    assert "good at door (12 readings)" in rows[1] and "2026-10-17 09:00" in rows[1] and ",no," in rows[2]
    todo = ho.checks(devs)
    assert any(t.startswith("Offline: Gate") for t in todo) and any("No area set" in t for t in todo)
    page = ho.report_html({"site": "Farm", "company": "Acme", "address": "R1", "contact": "Juan"}, devs,
                          [{"id": "24e124fffefa2994", "name": "UG65", "packets_today": 120}], "17 October 2026 10:00")
    assert "Gate &lt;b&gt;" in page and "<b>2</b> devices" in page and "window.print()" in page
    assert "UG65" in page and "due 2029-03-01" in page and "Installer – name" in page


def test_maintenance_dashboard_renders():
    import jinja2
    import yaml
    env = jinja2.Environment(extensions=["jinja2.ext.loopcontrols", "jinja2.ext.do"])
    env.filters["timestamp_custom"] = lambda v, f: "17 Oct"
    S = types.SimpleNamespace
    devs = [{"name": "Cold room", "model": "EM300-TH", "area": "Kitchen", "online": True, "battery": 40,
             "battery_low": False, "battery_days_left": 45, "battery_replace_by": "2026-12-01",
             "battery_forecast": "trend", "signal": "fair", "rssi": -112, "snr": -6, "sf": 10, "gateways_heard": 1,
             "packet_loss": 2, "firmware": "1.2", "offline_hours": None, "last_seen": "x",
             "service": [{"at": "2026-10-10T09:00:00", "kind": "battery_replaced", "text": "Battery replaced", "by": "Juan"}]},
            {"name": "Freezer", "model": "EM300-TH", "area": None, "online": False, "battery": 90, "battery_low": False,
             "battery_days_left": None, "battery_replace_by": None, "battery_forecast": "collecting", "signal": "good",
             "rssi": -90, "snr": 8, "sf": 7, "gateways_heard": 2, "packet_loss": 0, "firmware": "1.3",
             "offline_hours": 30.5, "last_seen": "x", "service": []}]
    states = S(sensor=[S(state="2", attributes={"milesight_role": "fleet_total", "devices": devs})])
    cfg = yaml.safe_load((PKG.parents[1] / "dashboards" / "maintenance.yaml").read_text(encoding="utf-8"))
    gws = [{"name": "UG65", "online": True, "packets_today": 120, "devices_today": 9}]
    states.sensor.append(S(state="1", attributes={"milesight_role": "net_gateways_online", "gateways": gws}))
    assert [v["path"] for v in cfg["views"]] == ["maintenance", "devices", "signal", "device"]
    assert next(v for v in cfg["views"] if v["path"] == "device").get("subview") is True
    out = {}
    for view in cfg["views"]:
        for head, cards in _dash_blocks(view):
            for card in cards:
                if card.get("type") == "markdown":
                    key = head or "summary"
                    out[key] = env.from_string(card["content"]).render(states=states, as_timestamp=lambda v: 0,
                                                                       dict=dict)
                    assert "|---|" not in out[key], key            # phone-friendly, no wide tables
    # the plain-text summary line is replaced by the self-discovering fleet-health band
    all_cards = [c for v in cfg["views"] for c in _dcards(v)]
    assert any(c["type"] == "custom:milesight-fleet-band" for c in all_cards)
    # All the fleet lists are now custom table cards with presets, not markdown
    def table_preset(head):
        cards = next(cs for v in cfg["views"] for hd, cs in _dash_blocks(v) if hd == head)
        return next(c for c in cards if c["type"] == "custom:milesight-table-card")["preset"]
    assert table_preset("All devices") == "devices"
    assert table_preset("Offline more than 24 h or never heard") == "offline"
    assert table_preset("Firmware") == "firmware"
    assert table_preset("Weak or lossy devices") == "weak"
    assert table_preset("Batteries") == "batteries_due"      # Overview: only batteries needing attention
    assert table_preset("Service history") == "service"
    assert table_preset("Gateways") == "gateways"
    # the Devices and Signal views now carry a page header too
    for p in ("maintenance", "devices", "signal"):
        v = next(x for x in cfg["views"] if x["path"] == p)
        assert any(c["type"] == "custom:milesight-page-header" for s in v["sections"] for c in s["cards"]), p


def test_run_threshold_and_ct_energy():
    # 0 / the old stored default 0.5 = automatic: 30 % of the pump normal current, else 0.2 A
    assert pmp.run_threshold({}) == 0.2 and pmp.run_threshold({"run_threshold_a": 0.5}) == 0.2
    assert pmp.run_threshold({"run_threshold_a": 0.5, "pump_normal_a": 0.8}) == 0.24
    assert pmp.run_threshold({"run_threshold_a": 0.5, "run_threshold_set": True, "pump_normal_a": 0.8}) == 0.5
    assert pmp.run_threshold({"run_threshold_a": 2}) == 2 and pmp.run_threshold({"pump_normal_a": 0.1}) == 0.05
    assert pmp.run_threshold_setting({"run_threshold_a": 0.5}) == 0 and pmp.run_threshold_setting({"run_threshold_a": 1.5}) == 1.5
    assert pmp.power_factor({}) == 0.85 and pmp.power_factor({"pump_power_factor": 0.9}) == 0.9
    assert pmp.power_factor({"power_factor": 0.95, "pump_power_factor": 0.9}) == 0.95 and pmp.power_factor({"power_factor": 3}) == 0.85
    assert pmp.energy_from_ah(9521.81, 230, 0.85) == round(9521.81 * 230 * 0.85 / 1000, 3)
    for k in ("pump_normal_a", "pump_max_starts", "mains_voltage", "run_threshold_a", "power_factor"):
        assert spt.DEVICE[k].box and spt.DEVICE[k].config, k
    assert not spt.DEVICE["tank_low_pct"].box
    assert spt.extra_options("run_threshold_a") == {"run_threshold_set": True} and spt.extra_options("mains_voltage") == {}
    assert spt.clamp(spt.DEVICE["pump_normal_a"], 0.49) == 0.49 and spt.clamp(spt.DEVICE["mains_voltage"], 230.4) == 230



def test_pdfmini_and_compliance():
    pm = _load("pdfmini"); cp = _load("compliance")
    assert pm.text_width("Hello", 10) == round((722 + 556 + 222 + 222 + 556) * 10 / 1000, 3)
    assert pm.fit("A very long unit name indeed", 8, 40).endswith("...") and pm.clean("≥ 5 °C ✓") == ">= 5 °C OK"
    doc = pm.Pdf("t"); pg = doc.page(); pg.text(10, 20, "Fridge (1) \\ °C"); pg.rect(0, 0, 10, 10, fill="#ff0000")
    out = doc.output()
    assert out.startswith(b"%PDF-1.4") and out.rstrip().endswith(b"%%EOF") and b"/Count 1" in out
    tz = ZoneInfo("Africa/Johannesburg")
    s, e, label = cp.period_bounds("week", datetime(2026, 10, 18, 7, tzinfo=tz))
    assert (s.isoformat(), e.isoformat()) == ("2026-10-05T00:00:00+02:00", "2026-10-12T00:00:00+02:00") and "Week 41" in label
    s2, e2, l2 = cp.period_bounds("month", datetime(2026, 10, 1, 6, tzinfo=tz))
    assert s2.day == 1 and s2.month == 9 and e2.month == 10 and l2 == "September 2026"
    t0, t1 = s.timestamp(), e.timestamp()
    temps = [(t0 - 300 + i * 600, 3.0) for i in range(7 * 144 + 1)]
    temps = [(ts, 8.0 if t0 + 86400 <= ts < t0 + 86400 + 1800 else (7.0 if t0 + 2 * 86400 <= ts < t0 + 2 * 86400 + 600 else v))
             for ts, v in temps]
    temps = [x for x in temps if not (t0 + 3 * 86400 < x[0] < t0 + 3 * 86400 + 5 * 3600)]       # 5 h without data
    doors = [(t0 + 3600, "on"), (t0 + 3700, "off"), (t0 + 7200, "on"), (t0 + 7200 + 600, "off")]
    unit = cp.Unit("Fridge 3", "Kitchen", low=0, high=5, delay_min=15, left_open_min=2, max_gap_s=7200)
    res = cp.analyse(unit, temps, doors, t0, t1, tz)
    assert res["min"] == 3.0 and res["max"] == 8.0 and len(res["excursions"]) == 1 and res["brief"] == 1, res["excursions"]
    ex = res["excursions"][0]
    assert ex["minutes"] == 30 and ex["peak"] == 8.0 and ex["action"] is None
    assert res["out_min"] == 40 and res["status"] == "not_compliant" and len(res["gaps"]) == 1
    assert res["door"]["count"] == 2 and res["door"]["open_s"] == 700 and res["door"]["long"][0]["minutes"] == 10
    assert len(res["days"]) == 7 and res["days"][1]["excursions"] == 1 and res["days"][1]["out_min"] == 30
    assert res["days"][3]["coverage"] < 100 and 97 < res["coverage"] < 100 and 2.9 < res["mkt"] < 3.2
    act = [{"ts": t0 + 86400 + 2400, "text": "Seal fixed", "by": "Juan"}]
    res2 = cp.analyse(unit, temps, doors, t0, t1, tz, act)
    assert res2["excursions"][0]["action"]["text"] == "Seal fixed" and res2["status"] == "deviations"
    clean = cp.analyse(unit, [(t0 - 60 + i * 600, 3.0) for i in range(7 * 144 + 1)], None, t0, t1, tz)
    assert clean["status"] == "compliant" and clean["reasons"] == [] and clean["coverage"] == 100.0
    assert cp.analyse(unit, [], None, t0, t1, tz)["status"] == "not_compliant"
    pdf = cp.report_pdf({"company": "Korb", "site": "Farm"}, unit, res2, temps, label, "now", tz)
    assert pdf.startswith(b"%PDF") and b"/Count 2" in pdf or b"/Count 1" in pdf
    hourly = [(t0 + h * 3600, 2.0, 3.0, 6.5) for h in range(48)]
    merged, cut = cp.merge_hourly([(t0 + 47 * 3600 + 10, 3.1)], hourly, t0)
    assert cut == t0 + 47 * 3600 + 10 and max(v for _, v in merged) == 6.5 and merged[-1] == (cut, 3.1)
    assert cp.merge_hourly([(t0 + 60, 3.0)], hourly, t0) == ([(t0 + 60, 3.0)], None)
    many = [(t0 + i * 60, 3.0 + (i % 7)) for i in range(7 * 1440)]
    pts = cp.chart_points(many, t0, t1, 100)
    assert len(pts) <= 200 and max(v for _, v in pts) == 9.0



def test_gateway_discovery():
    gd = _load("gateway_discovery")
    assert gd.mac_to_eui("24:E1:24:FA:29:94") == "24e124fffefa2994" and gd.eui_to_mac("24E124FFFEFA2994") == "24:e1:24:fa:29:94"
    assert gd.is_gateway_eui("24e124fffefa2994") and not gd.is_gateway_eui("24e124136d058239")
    assert gd.is_milesight_mac("24e124fa2994") and not gd.is_milesight_mac("aabbccddeeff")
    assert gd.default_name("24e124fffefa2994", "UG65") == "UG65 FA2994" and gd.default_name("24e124fffefa2994") == "Gateway FA2994"
    j = gd.parse_gateway_code('{"gateway_eui": "24E124FFFEFA2994", "model": "UG65-868M", "sn": "6223D1234567"}')
    assert j == {"eui": "24e124fffefa2994", "mac": "24e124fa2994", "sn": "6223D1234567", "model": "UG65"}
    t = gd.parse_gateway_code("Milesight UG67\nMAC: 24:E1:24:FA:29:94\nSN: 6223D7654321")
    assert t["eui"] == "24e124fffefa2994" and t["model"] == "UG67" and t["sn"] == "6223D7654321"
    assert gd.parse_gateway_code("24E1-24FF-FEFA-2994")["eui"] == "24e124fffefa2994"
    assert gd.parse_gateway_code("Gateway EUI: 24E124FFFEFA2994")["eui"] == "24e124fffefa2994"
    assert gd.parse_gateway_code("24E124136D058239") is None                     # a sensor DevEUI
    assert gd.parse_gateway_code("LW:D0:24E124C0002A0001:24E124136D058239:...") is None
    assert gd.parse_gateway_code("") is None
    exp = {"24e124fffefa2994": {"ip": "192.168.1.50"}, "24e124fffe000001": {"ip": "192.168.1.51"}}
    assert gd.match_expected(exp, "24E124FFFEFA2994", None) == "24e124fffefa2994"
    assert gd.match_expected(exp, "24e124fffefa2995", "192.168.1.50") == "24e124fffefa2994"   # Wi-Fi MAC, same IP
    assert gd.match_expected(exp, "0016c001ff10a235", "10.0.0.9") is None
    assert gd.connection_label(["embedded"]) == "MQTT · gateway network server"
    assert gd.connection_label(["embedded", "built-in"], short=True) == "MQTT + Semtech UDP" and gd.connection_label([]) == "Not heard yet"
    assert gd.found_label("lan_scan", "192.168.1.5") == "LAN · network scan (192.168.1.5)" and gd.found_label(None) == "Traffic"
    arp = ("IP address       HW type     Flags       HW address            Mask     Device\n"
           "192.168.1.50     0x1         0x2         24:e1:24:fa:29:94     *        eth0\n"
           "192.168.1.60     0x1         0x0         00:00:00:00:00:00     *        eth0\n"
           "192.168.1.1      0x1         0x2         AA:BB:CC:00:11:22     *        eth0\n")
    assert gd.parse_arp(arp) == [("192.168.1.50", "24:e1:24:fa:29:94"), ("192.168.1.1", "aa:bb:cc:00:11:22")]
    hosts = gd.subnet_hosts("192.168.1.20")
    assert len(hosts) == 253 and "192.168.1.20" not in hosts and hosts[0] == "192.168.1.1" and gd.subnet_hosts("x") == []



def test_gateway_api():
    import json as _json
    ga = _load("gateway_api")
    fix = _json.load(open(PKG.parent.parent / "tests" / "gateway_fixtures.json"))
    # login password transform reproduces what the gateway page sends (verified against a real login)
    tok = ga.encrypt_password("admin")
    assert ga.decrypt_password(tok) == "admin" and len(__import__("base64").b64decode(tok)) == 16
    assert ga.encrypt_password("a long admin password 123") and ga.decrypt_password(ga.encrypt_password("xy")) == "xy"
    # adding a Semtech destination to a real gateway's general_conf keeps the embedded one and matches the gateway's own write
    out = ga.with_semtech(fix["general_conf_before"], "192.168.1.174")
    types = [s["serv_type"] for s in out["servs"]]
    assert types == ["ursalink", "semtech"] and out["servs"][0] == fix["general_conf_before"]["servs"][0]
    sem = out["servs"][1]
    assert sem["serv_addr"] == "192.168.1.174" and sem["serv_port_up"] == 1700 and sem["serv_port_down"] == 1700
    assert sem["band"] == "EU868" and sem["region"] == "EU(Europe)" and sem["serv_enabled"] is True
    assert ga.has_semtech(out, "192.168.1.174") and not ga.has_semtech(fix["general_conf_before"], "192.168.1.174")
    # idempotent: running it again updates the same entry, does not add a second
    again = ga.with_semtech(out, "192.168.1.174")
    assert [s["serv_type"] for s in again["servs"]] == ["ursalink", "semtech"]
    # a different band
    assert ga.semtech_destination("10.0.0.1", band="US915")["region"] == "US(United States)"
    # MQTT integration body carries the HA topics; keys match the gateway's own request
    m = ga.mqtt_integration("7", "192.168.1.174", 1883, "home", "pw", "milesight")
    for k in fix["mqtt_body"]:
        assert k in m, k
    assert m["uplinkTopic"] == "milesight/uplink" and m["downlinkTopic"] == "milesight/downlink"
    assert m["requestTopic"] == "milesight/request" and m["responseTopic"] == "milesight/response"
    assert m["useAuth"] is True and m["username"] == "home" and m["host"] == "192.168.1.174"
    # a per-gateway management channel keeps the shared data topics but gives request/response their own prefix,
    # so a device can be registered on THIS gateway's embedded network server specifically
    mg = ga.mqtt_integration("7", "192.168.1.174", 1883, "home", "pw", "milesight",
                             ns_prefix="milesight/ns/24e124fffefa2994")
    assert mg["uplinkTopic"] == "milesight/uplink"              # data still shared
    assert mg["requestTopic"] == "milesight/ns/24e124fffefa2994/request"
    assert mg["responseTopic"] == "milesight/ns/24e124fffefa2994/response"
    t = ga.ha_topics("milesight")
    assert t["topic"] == "milesight/uplink/#" and t["downlink_topic"] == "milesight/downlink/{deveui}"
    assert t["ns_request_topic"] == "milesight/request"
    # the bundled Lovelace cards ship and register all four custom elements
    import pathlib as _pl
    cards = (_pl.Path(ga.__file__).parent / "frontend" / "milesight-cards.js").read_text(encoding="utf-8")
    for _tag in ("milesight-gateway-card", "milesight-device-card", "milesight-trend-card", "milesight-trendline-card",
                 "milesight-trendline-grid-card", "milesight-multitrend-card", "milesight-readings-table-card",
                 "milesight-level-card", "milesight-table-card", "milesight-gauge-card", "milesight-device-panel",
                 "milesight-page-header", "milesight-onboarding", "milesight-alerts-card",
                 "milesight-coldlog-card", "milesight-alert-summary-card",
                 "milesight-alerts-band", "milesight-escalation-card",
                 "milesight-status-band", "milesight-domain-card",
                 "milesight-mains-card", "milesight-load-summary-card", "milesight-fleet-band",
                 "milesight-coldchain-band", "milesight-building-band", "milesight-air-card",
                 "milesight-retail-band", "milesight-footfall-card", "milesight-zones-card",
                 "milesight-tank-band", "milesight-tank-supply-card", "milesight-trough-card",
                 "milesight-flood-card", "milesight-fence-card", "milesight-washroom-band",
                 "milesight-washroom-card", "milesight-compliance-card",
                 "milesight-running-costs-card", "milesight-cost-strip-card",
                 "milesight-recipes-card", "milesight-recipe-strip-card", "milesight-attention-card",
                 "milesight-systems-card", "milesight-gateways-card", "milesight-jobs-card", "milesight-team-card"):
        assert f'customElements.define(tag' in cards and _tag in cards, _tag
    assert "window.customCards" in cards
    # the sidebar-branding routine that sets the top-left title to the site name
    assert "_msBrandSidebar" in cards and "sidebar_title" in cards and "ha-sidebar" in cards
    # shared empty-state + all-offline safety warning helpers are present
    assert "function emptyState" in cards and "function emptyOpts" in cards and "allStale" in cards
    # cross-page navigation in the page header
    assert "_pages()" in cards and "location-changed" in cards
    # the new table presets (batteries, service, gateways, tanks, comfort, utilisation) and the attribute-match source
    for _p in ("batteries:", "service:", "gateways:", "tanks:", "comfort:", "utilisation:"):
        assert _p in cards, _p
    assert "p.match" in cards
    # the alerts card calls the acknowledge / snooze services, and the services are declared
    assert "acknowledge_alert" in cards and "snooze_alert" in cards
    # area scoping (for the coop page etc.) and its registration
    assert "function areaEq" in cards and "this._cfg.area" in cards
    import pathlib as _pl4
    res = (_pl4.Path(ga.__file__).parent / "resources.py").read_text(encoding="utf-8")
    assert '"coop.yaml"' in res and '{"coop"}' in res and '"coop"' in res  # dashboard + tag gate + area detection
    import pathlib as _pl3
    svc = (_pl3.Path(ga.__file__).parent / "services.yaml").read_text(encoding="utf-8")
    assert "snooze_alert:" in svc and "acknowledge_alert:" in svc
    # the committed render guard and its CI job exist
    assert (PKG.parents[1] / "tests" / "cards" / "render.cjs").exists()
    wf = (PKG.parents[1] / ".github" / "workflows" / "validate.yml").read_text(encoding="utf-8")
    assert "tests/cards/render.cjs" in wf
    # every shipped dashboard carries the page header
    import pathlib as _pl2
    dash_dir = _pl2.Path(ga.__file__).parent / "resources" / "dashboards"
    for _dp in dash_dir.glob("*.yaml"):
        assert "custom:milesight-page-header" in _dp.read_text(encoding="utf-8"), _dp.name
    # gateway timezone label → IANA name (for setting the clock in the gateway's own zone)
    assert ga._gateway_tz_iana("UTC+2 Africa/Johannesburg") == "Africa/Johannesburg"
    assert ga._gateway_tz_iana("UTC Europe/London") == "Europe/London"
    assert ga._gateway_tz_iana("") is None and ga._gateway_tz_iana("UTC+2") is None
    # application body matches the gateway's own create call shape
    a = ga.application_body("Home Assistant", "f6f7d81d-647f-4c7f-8409-3e5218c0c523")
    assert set(a) >= set(k for k in fix["app_body"] if k != "id") and a["serviceProfileID"] == fix["app_body"]["serviceProfileID"]
    # device registration on the NS is handled by ns_api.py (keyed by profileID); see its own test in this file


def test_running_costs():
    # currency_symbol: HA stores an ISO-4217 code (ZAR) which we show as its symbol (R); a symbol passes through
    assert cst.currency_symbol("ZAR") == "R" and cst.currency_symbol("zar") == "R"
    assert cst.currency_symbol("USD") == "$" and cst.currency_symbol("EUR") == "€" and cst.currency_symbol("GBP") == "£"
    assert cst.currency_symbol("R") == "R" and cst.currency_symbol("$") == "$"       # already a symbol
    assert cst.currency_symbol(None) == "R" and cst.currency_symbol("") == "R"        # default
    assert cst.currency_symbol("XYZ") == "XYZ"                                        # unknown code: leave as-is
    # r_per_unit: electricity is cents/kWh (÷100), the rest are currency per unit; blank / 0 hides the resource
    assert cst.r_per_unit("electricity", 285) == 2.85
    assert cst.r_per_unit("water", 18.5) == 18.5 and cst.r_per_unit("diesel", 23.4) == 23.4
    assert cst.r_per_unit("feed", None) is None and cst.r_per_unit("feed", 0) is None and cst.r_per_unit("feed", "") is None

    tr = cst.CostTracker(CAL)
    meta = {"d1:elec": {"label": "Borehole pump", "icon": "⚙️", "res": "electricity"},
            "d2:diesel": {"label": "Genset", "icon": "⛽", "res": "diesel"},
            "d3:feed": {"label": "Silo A", "icon": "🌾", "res": "feed"},
            "d4:water": {"label": "Municipal", "icon": "🚰", "res": "water"}}
    tariffs = {"electricity": 285, "water": 18.5, "diesel": 23.4, "feed": 6400}

    t0 = T("2026-10-13T06:00:00")
    tr.roll(t0)
    tr.observe("d1:elec", "electricity", "accum", 100.0)   # baselines — no spend yet
    tr.observe("d2:diesel", "diesel", "drain", 500.0)
    tr.observe("d3:feed", "feed", "drain", 2.0)
    tr.observe("d4:water", "water", "accum", 10.0)
    assert tr.report(tariffs, meta, t0)["today"] == 0.0

    t1 = T("2026-10-13T12:00:00")
    tr.roll(t1)
    tr.observe("d1:elec", "electricity", "accum", 112.0)   # +12 kWh → 12×2.85 = 34.20
    tr.observe("d2:diesel", "diesel", "drain", 499.0)      # −1 L  → 23.40
    tr.observe("d3:feed", "feed", "drain", 1.95)           # −0.05 t → 320.00
    tr.observe("d4:water", "water", "accum", 10.26)        # +0.26 kL → 4.81
    rep = tr.report(tariffs, meta, t1, currency="R")
    assert rep["currency"] == "R"
    assert rep["by_resource_today"]["electricity"] == 34.20
    assert rep["by_resource_today"]["diesel"] == 23.40 and rep["by_resource_today"]["feed"] == 320.00
    assert abs(rep["by_resource_today"]["water"] - 4.81) < 0.001
    assert rep["today"] == round(34.20 + 23.40 + 320.00 + 4.81, 2)
    # leaderboard sorted by today's spend, feed first
    assert [r["id"] for r in rep["leaderboard"]][0] == "d3:feed"
    assert rep["leaderboard"][0]["unit"] == "t" and abs(rep["leaderboard"][0]["qty_today"] - 0.05) < 1e-6
    # projection runs this month's spend to month-end (13th of 31 days)
    assert rep["day_of_month"] == 13 and rep["days_in_month"] == 31
    assert rep["projected"] == round(rep["month"] / 13 * 31, 2) and rep["projected"] > rep["month"]

    # a blank tariff hides that resource everywhere
    rep2 = tr.report({**tariffs, "feed": None}, meta, t1)
    assert "feed" not in rep2["priced_resources"] and "feed" not in rep2["by_resource_today"]
    assert all(r["resource"] != "feed" for r in rep2["leaderboard"])
    assert rep2["today"] == round(34.20 + 23.40 + 4.81, 2)

    # counter reset (new < last) banks the new value; a tank refill (level rises) banks nothing
    tr.observe("d1:elec", "electricity", "accum", 3.0)     # reset → +3 kWh
    tr.observe("d2:diesel", "diesel", "drain", 520.0)      # refill → ignored
    rep3 = tr.report(tariffs, meta, t1)
    assert rep3["by_resource_today"]["electricity"] == round((12.0 + 3.0) * 2.85, 2)
    assert rep3["by_resource_today"]["diesel"] == 23.40   # unchanged by the refill

    # day then month rollover: yesterday / last-month totals come from the archived buckets
    t_next = T("2026-10-14T06:00:00")
    tr.roll(t_next)
    assert tr.report(tariffs, meta, t_next)["yesterday"] == rep3["today"]
    assert tr.report(tariffs, meta, t_next)["today"] == 0.0
    oct_month = tr.report(tariffs, meta, t_next)["month"]
    t_nov = T("2026-11-01T06:00:00")
    tr.roll(t_nov)
    assert tr.report(tariffs, meta, t_nov)["last_month"] == oct_month


def test_recipes():
    from datetime import datetime as _dt

    def L(ts):
        return _dt.fromtimestamp(ts, TZ)

    def tank(name, fill, silo=False, days=None, area=None):
        a = {"milesight_role": "tank", "fill": fill, "is_silo": silo, "device": name}
        if days is not None:
            a["days_left"] = days
        return {"id": f"s.{name}", "name": name, "area": area, "attrs": a, "num": fill}

    # catalog is complete and every default recipe produces a sentence
    assert len(rcp.CATALOG) == 11
    for k in rcp.CATALOG:
        assert rcp.sentence(rcp.default_recipe(k)).startswith("If ")

    # --- low tank: threshold held for a duration, role-resolved, debounced ---
    r = rcp.default_recipe("low_tank"); r["params"]["duration_min"] = 60
    eng = rcp.RecipeEngine(CAL)
    t0 = T("2026-10-13T06:00:00")
    ctx = {"roles": {"tank": [tank("Rainwater 1", 55), tank("Rainwater 2", 15)]}, "devices": [], "costs": {}, "site": {}}
    fires, snaps = eng.evaluate([r], ctx, t0, L(t0))
    assert fires == [] and snaps[0]["covers"] == 2 and snaps[0]["firing_now"] == 1   # low one is counting
    # not yet an hour in → still no fire
    fires, _ = eng.evaluate([r], ctx, t0 + 59 * 60, L(t0 + 59 * 60))
    assert fires == []
    # past the hour → fires once, for the low tank only
    fires, _ = eng.evaluate([r], ctx, t0 + 61 * 60, L(t0 + 61 * 60))
    assert len(fires) == 1 and fires[0]["target_name"] == "Rainwater 2"
    # stays low but already fired → no repeat (debounce / fired flag)
    fires, _ = eng.evaluate([r], ctx, t0 + 70 * 60, L(t0 + 70 * 60))
    assert fires == []
    # tank recovers → the sustain clock resets; a disabled recipe never fires
    ctx2 = {"roles": {"tank": [tank("Rainwater 2", 80)]}, "devices": [], "costs": {}, "site": {}}
    eng.evaluate([r], ctx2, t0 + 80 * 60, L(t0 + 80 * 60))
    r["enabled"] = False
    ctx3 = {"roles": {"tank": [tank("Rainwater 2", 10)]}, "devices": [], "costs": {}, "site": {}}
    fires, snaps = eng.evaluate([r], ctx3, t0 + 300 * 60, L(t0 + 300 * 60))
    assert fires == [] and snaps[0]["enabled"] is False

    # --- silo days-left filters to silos only ---
    rs = rcp.default_recipe("silo_days")
    eng2 = rcp.RecipeEngine(CAL)
    ctx = {"roles": {"tank": [tank("Water A", 50, days=10), tank("Feed silo A", 18, silo=True, days=2)]},
           "devices": [], "costs": {}, "site": {}}
    fires, snaps = eng2.evaluate([rs], ctx, t0, L(t0))
    assert snaps[0]["covers"] == 1 and len(fires) == 1 and fires[0]["target_name"] == "Feed silo A"

    # --- fridge over its own limit attr, sustained 15 min ---
    rf = rcp.default_recipe("fridge_over")
    eng3 = rcp.RecipeEngine(CAL)
    fridge = {"id": "s.f", "name": "Dairy fridge", "attrs": {"milesight_role": "cold_chain", "temperature": 9.2, "high": 8}}
    ok = {"id": "s.o", "name": "Beer fridge", "attrs": {"milesight_role": "cold_chain", "temperature": 3, "high": 8}}
    ctx = {"roles": {"cold_chain": [fridge, ok]}, "devices": [], "costs": {}, "site": {}}
    assert eng3.evaluate([rf], ctx, t0, L(t0))[0] == []
    fires, _ = eng3.evaluate([rf], ctx, t0 + 16 * 60, L(t0 + 16 * 60))
    assert len(fires) == 1 and fires[0]["target_name"] == "Dairy fridge"

    # --- pump dry-run: 3 rising edges within the window ---
    rp = rcp.default_recipe("pump_dry_run"); rp["params"] = {"count": 3, "window_min": 60}
    eng4 = rcp.RecipeEngine(CAL)

    def pump(dry):
        return {"roles": {"pump": [{"id": "s.p", "name": "Borehole", "attrs": {"milesight_role": "pump", "dry_run": dry}}]},
                "devices": [], "costs": {}, "site": {}}
    seq = [(0, True), (2, False), (4, True), (6, False), (8, True)]   # 3 rising edges by minute 8
    last = None
    for m, dry in seq:
        last = eng4.evaluate([rp], pump(dry), t0 + m * 60, L(t0 + m * 60))[0]
    assert len(last) == 1 and last[0]["recipe_id"] == "pump_dry_run"

    # --- device offline (fleet, not a role) ---
    ro = rcp.default_recipe("device_offline"); ro["params"]["duration_min"] = 60
    eng5 = rcp.RecipeEngine(CAL)
    ctx = {"roles": {}, "costs": {}, "site": {},
           "devices": [{"id": "A", "name": "Barn sensor", "online": True, "last_seen_ts": t0 - 2 * 3600},
                       {"id": "B", "name": "Gate sensor", "online": True, "last_seen_ts": t0 - 10 * 60}]}
    fires, _ = eng5.evaluate([ro], ctx, t0, L(t0))
    assert len(fires) == 1 and fires[0]["target_name"] == "Barn sensor"      # 2h silent fires, 10 min does not

    # --- mains outage: boolean on, instant ---
    rm = rcp.default_recipe("mains_outage")
    eng6 = rcp.RecipeEngine(CAL)
    ctx = {"roles": {"mains": [{"id": "b.m", "name": "Main board", "state": "on", "attrs": {"milesight_role": "mains"}}]},
           "devices": [], "costs": {}, "site": {}}
    assert len(eng6.evaluate([rm], ctx, t0, L(t0))[0]) == 1

    # --- geofence: GPS device beyond the radius from the site centre ---
    rg = rcp.default_recipe("left_farm"); rg["params"]["radius_m"] = 500
    eng7 = rcp.RecipeEngine(CAL)
    far = {"id": "d.t", "name": "Trailer", "lat": -33.930, "lon": 18.423, "site_lat": -33.918, "site_lon": 18.423,
           "attrs": {"latitude": -33.930}}
    near = {"id": "d.u", "name": "Quad bike", "lat": -33.9185, "lon": 18.423, "site_lat": -33.918, "site_lon": 18.423,
            "attrs": {}}
    ctx = {"roles": {"gps": [far, near]}, "devices": [], "costs": {}, "site": {}}
    fires, _ = eng7.evaluate([rg], ctx, t0, L(t0))
    assert len(fires) == 1 and fires[0]["target_name"] == "Trailer"

    # --- scope: restrict to one area ---
    ra = rcp.default_recipe("low_tank"); ra["params"]["duration_min"] = 0; ra["scope"] = {"mode": "area", "area": "Dairy"}
    eng8 = rcp.RecipeEngine(CAL)
    ctx = {"roles": {"tank": [tank("Dairy tank", 10, area="Dairy"), tank("Yard tank", 5, area="Yard")]},
           "devices": [], "costs": {}, "site": {}}
    fires, snaps = eng8.evaluate([ra], ctx, t0, L(t0))
    assert snaps[0]["covers"] == 1 and {f["target_name"] for f in fires} == {"Dairy tank"}

    # --- the "create a job" action is recognised and a fire carries a target_key (for auto-close) ---
    assert rcp._action_label({"type": "create_job"}) == "create a job"
    rj = rcp.default_recipe("fridge_over"); rj["params"]["duration_min"] = 0
    assert any(x.get("type") == "create_job" for x in rcp.CATALOG["fridge_over"]["actions"])
    eng9 = rcp.RecipeEngine(CAL)
    fr = {"id": "d.f", "name": "Fridge 1", "area": "Cold room", "attrs": {"temperature": 9.1, "high": 5}}
    fires, _ = eng9.evaluate([rj], {"roles": {"cold_chain": [fr]}, "devices": [], "costs": {}, "site": {}}, t0, L(t0))
    assert fires and fires[0]["target_key"] == "d.f" and fires[0]["area"] == "Cold room"


def test_jobs():
    # make_id picks the next free slot
    assert jbc.make_id([]) == "job_1"
    assert jbc.make_id(["job_1", "job_2"]) == "job_3"

    # a manual job starts in "todo", info priority, no source rule
    j = jbc.new_job("Service pump 4", priority="warn", assignee="JM", ts=100.0)
    assert j["status"] == "todo" and j["priority"] == "warn" and j["assignee"] == "JM" and j["source"] == "manual"
    jbc.advance(j, "doing", ts=101.0); assert j["status"] == "doing" and j["done_ts"] is None
    jbc.advance(j, "done", ts=102.0, resolved_by="person"); assert j["done_ts"] == 102.0 and j["resolved_by"] == "person"
    jbc.advance(j, "todo", ts=103.0); assert j["done_ts"] is None and j["resolved_by"] is None   # reopen clears

    # a job built from a rule fire: condition half kept, action half dropped; keyed for auto-close
    fire = {"recipe_id": "fridge_over", "catalog": "fridge_over", "icon": "❄️", "title": "Fridge over limit → notify",
            "target_name": "Fridge 1", "target_key": "sensor.t1", "area": "Cold room", "message": "Fridge 1: 9.1 over 5"}
    rj = jbc.from_rule_fire(fire, priority="crit", auto_close=True, ts=200.0)
    assert rj["title"] == "Fridge over limit · Fridge 1" and rj["priority"] == "crit" and rj["auto_close"] is True
    assert rj["source"] == "rule" and rj["source_rule"]["rule_id"] == "fridge_over"
    assert jbc.rule_job_key("fridge_over", "sensor.t1") == "fridge_over::sensor.t1"
    assert jbc.CAT_PRIORITY["cold_chain"] == "crit" and "threshold" in jbc.SUSTAINED and "edge_count" not in jbc.SUSTAINED

    # summarize: open vs done, overdue, and how many open jobs came from sensors
    now = 1000.0
    jobs = [jbc.new_job("A", ts=0), jbc.new_job("B", source="rule", ts=0), jbc.new_job("C", due=500.0, ts=0)]
    jbc.advance(jbc.new_job("D", ts=0), "done")   # a separate done job
    done = jbc.new_job("D", ts=0); jbc.advance(done, "done", ts=1); jobs.append(done)
    s = jbc.summarize(jobs, now)
    assert s["total"] == 4 and s["open"] == 3 and s["done"] == 1 and s["from_sensor_open"] == 1 and s["overdue"] == 1

    # the "Run now" sweep source: a job built from an open alert, self-closing, priority from severity
    assert jbc.severity_priority("critical") == "crit" and jbc.severity_priority("warning") == "warn" and jbc.severity_priority("x") == "info"
    assert jbc.alert_key({"key": "k1", "id": "i1"}) == "k1" and jbc.alert_key({"id": "i1"}) == "i1"
    aj = jbc.from_alert({"id": "a1", "key": "gw:offline", "title": "Gateway offline", "message": "no packets",
                         "severity": "critical", "category": "gateway"}, 300.0, assignee="juan")
    assert aj["source"] == "alert" and aj["auto_close"] is True and aj["priority"] == "crit"
    assert aj["source_alert"]["alert_id"] == "a1" and aj["source_alert"]["alert_key"] == "gw:offline" and aj["assignee"] == "juan"
    # alert-sourced open jobs also count toward "from sensors"
    sj = jbc.summarize([jbc.new_job("m", ts=0), jbc.from_alert({"id": "a2", "title": "x", "severity": "warning"}, 0)], now)
    assert sj["from_sensor_open"] == 1

    # trigger count = first alert + each flap; carried onto the swept job, and a reason is captured
    assert jbc.alert_triggers({"flaps": 2}) == 3 and jbc.alert_triggers({}) == 1 and jbc.alert_triggers({"flaps": "x"}) == 1
    aj2 = jbc.from_alert({"id": "a3", "key": "d:offline", "title": "Offline", "message": "WS301 quiet",
                          "severity": "warning", "flaps": 4, "since": "13 Oct 14:00"}, 300.0)
    assert aj2["trigger_count"] == 5 and aj2["reason"] == "WS301 quiet" and aj2["source_alert"]["since"] == "13 Oct 14:00"
    assert aj2["last_seen_ts"] == 300.0 and aj2["clear_seen_ts"] is None

    # clearing_remaining: None until the alert goes quiet (clear_seen_ts set), then counts down to 0
    assert jbc.clearing_remaining(aj2, 300.0) is None
    aj2["clear_seen_ts"] = 1000.0
    assert jbc.clearing_remaining(aj2, 1000.0) == jbc.CLEAR_GRACE_S
    assert jbc.clearing_remaining(aj2, 1000.0 + jbc.CLEAR_GRACE_S + 50) == 0.0
    jbc.advance(aj2, "done", ts=5.0); assert jbc.clearing_remaining(aj2, 9e9) is None   # closed → no countdown

    # a resolution note rides advance→done, and reopening wipes it and the clearance stamp
    rj2 = jbc.new_job("fix me", source="alert", auto_close=True, ts=0)
    rj2["clear_seen_ts"] = 7.0
    jbc.advance(rj2, "done", ts=9.0, resolved_by="Piet", resolution="swapped antenna")
    assert rj2["resolution"] == "swapped antenna" and rj2["resolved_by"] == "Piet"
    jbc.advance(rj2, "todo", ts=10.0); assert rj2["resolution"] == "" and rj2["clear_seen_ts"] is None

    # summarize surfaces unassigned + clearing counts for the header
    cj = jbc.from_alert({"id": "a4", "key": "x:y", "title": "t", "severity": "warning"}, 0.0)
    cj["clear_seen_ts"] = 0.0
    s2 = jbc.summarize([cj, jbc.new_job("u", ts=0)], 10.0)
    assert s2["unassigned"] == 2 and s2["clearing"] == 1

    # migrate backfills new fields onto a job stored by an older version
    old = {"id": "job_9", "title": "old", "status": "todo", "source": "manual", "detail": "d", "created_ts": 50.0}
    m = jbc.migrate(old)
    assert m["resolution"] == "" and m["trigger_count"] == 1 and m["reason"] == "d" and m["clear_seen_ts"] is None and m["last_seen_ts"] == 50.0


def test_team():
    assert tmc.initials("John Mokoena") == "JM" and tmc.initials("Anna") == "AN" and tmc.initials("") == "?"
    assert tmc.make_id([]) == "w_1" and tmc.make_id(["w_1"]) == "w_2"
    w = tmc.new_worker("John Mokoena", role="Supervisor", tracker="device_tracker.john", wid="w_1")
    assert w["initials"] == "JM" and w["tracker"] == "device_tracker.john" and w["active"] is True

    # geofence: within radius → on_site; beyond → blocked; missing coords → allowed with no distance
    ok, d, s = tmc.validate_clock_in(-33.900, 18.400, -33.9005, 18.4005, 300)
    assert ok and s == tmc.ON_SITE and d is not None and d < 300
    ok, d, s = tmc.validate_clock_in(-33.900, 18.400, -33.88, 18.42, 300)
    assert not ok and s == tmc.OFF_SITE_BLOCKED and d > 300
    ok, d, s = tmc.validate_clock_in(None, None, -33.9, 18.4, 300)
    assert ok and s == tmc.ON_SITE and d is None

    # timesheet: in 08:00 → out 12:00 = 4 h today; a blocked clock-in never opens an interval
    day = 1_000_000.0
    evs = [tmc.clock_event("w_1", "in", day + 8 * 3600, status=tmc.ON_SITE),
           tmc.clock_event("w_1", "out", day + 12 * 3600, status=tmc.CLOCKED_OUT),
           tmc.clock_event("w_1", "in", day + 13 * 3600, status=tmc.OFF_SITE_BLOCKED)]
    ts = tmc.timesheet(evs, "w_1", now=day + 14 * 3600, day_start=day, week_start=day)
    assert round(ts["today_s"] / 3600, 2) == 4.0 and ts["on_site"] is False
    # a still-open clock-in counts up to now
    evs2 = evs + [tmc.clock_event("w_1", "in", day + 13.5 * 3600, status=tmc.ON_SITE)]
    ts2 = tmc.timesheet(evs2, "w_1", now=day + 14 * 3600, day_start=day, week_start=day)
    assert ts2["on_site"] is True and round(ts2["today_s"] / 3600, 2) == 4.5 and ts2["since"] == day + 13.5 * 3600

    # summarize: on-site count, blocked-today count, and recent events newest-first
    sm = tmc.summarize([w], evs2, now=day + 14 * 3600, day_start=day, week_start=day)
    assert sm["on_site"] == 1 and sm["total"] == 1 and sm["blocked_today"] == 1
    assert sm["workers"][0]["on_site"] is True and sm["workers"][0]["week_h"] == 4.5
    assert sm["events"][0]["worker_name"] == "John Mokoena" and sm["events"][0]["ts"] >= sm["events"][-1]["ts"]

    # --- payroll (lite) ---
    assert tmc.work_weekdays(5) == {0, 1, 2, 3, 4} and tmc.work_weekdays(6) == {0, 1, 2, 3, 4, 5}
    assert tmc.work_weekdays(7) == set(range(7)) and tmc.work_weekdays(4) == {0, 1, 2, 3}
    assert tmc.gross_pay({"pay_type": "hourly", "rate": 50}, 10) == 500.0
    assert tmc.gross_pay({"pay_type": "salary", "salary": 8000}, 10) == 8000.0 and tmc.gross_pay({"pay_type": "none"}, 10) == 0.0

    d0 = 1_700_000_000.0
    dayk = lambda ts: str(int((ts - d0) // 86400))  # noqa: E731 - test helper mapping ts → day index
    wh = tmc.new_worker("H", pay_type="hourly", rate=100, days_per_week=5, wid="h")
    wsal = tmc.new_worker("S", pay_type="salary", salary=9000, days_per_week=6, wid="s")
    wnone = tmc.new_worker("N", wid="n")
    pe = lambda wid, k, ts, stt: tmc.clock_event(wid, k, ts, status=stt)  # noqa: E731
    pevs = [pe("h", "in", d0 + 8 * 3600, tmc.ON_SITE), pe("h", "out", d0 + 16 * 3600, tmc.CLOCKED_OUT),
            pe("h", "in", d0 + 86400 + 8 * 3600, tmc.ON_SITE), pe("h", "out", d0 + 86400 + 16 * 3600, tmc.CLOCKED_OUT),
            pe("s", "in", d0 + 8 * 3600, tmc.ON_SITE), pe("s", "out", d0 + 12 * 3600, tmc.CLOCKED_OUT)]
    cal = [(dayk(d0), 0), (dayk(d0 + 86400), 1)]  # two elapsed days: Mon, Tue (both working days)
    pr = tmc.payroll([wh, wsal, wnone], pevs, d0, d0 + 30 * 86400, d0 + 2 * 86400 + 1, dayk, cal)
    rows = {r["id"]: r for r in pr["rows"]}
    assert rows["h"]["hours"] == 16.0 and rows["h"]["days_worked"] == 2 and rows["h"]["gross"] == 1600.0 and rows["h"]["days_absent"] == 0
    assert rows["s"]["gross"] == 9000.0 and rows["s"]["days_worked"] == 1 and rows["s"]["expected_days"] == 2 and rows["s"]["days_absent"] == 1
    assert rows["n"]["gross"] == 0.0 and rows["n"]["pay_type"] == "none"
    assert pr["total"] == 1600.0 + 9000.0

    # --- v0.99: accountability, shifts/late-early, overtime, leave, export ---
    # minutes_of + shift_deviation: late on clock-in (grace 5), early on clock-out
    assert tmc.minutes_of("08:30") == 510 and tmc.minutes_of("") is None and tmc.minutes_of("bad") is None
    wsh = tmc.new_worker("Sh", shift_start="08:00", shift_end="17:00", ot_weekly_h=45, wid="sh")
    assert wsh["shift_start"] == "08:00" and wsh["ot_weekly_h"] == 45.0
    assert tmc.shift_deviation(wsh, "in", 8 * 60 + 20) == 15        # 20 late − 5 grace
    assert tmc.shift_deviation(wsh, "in", 8 * 60 + 3) == 0          # inside grace
    assert tmc.shift_deviation(wsh, "out", 16 * 60 + 30) == 25      # 30 early − 5 grace
    assert tmc.shift_deviation(tmc.new_worker("x"), "in", 500) is None   # no shift → None

    # clock_event accountability: by / self / note / late_min
    e_self = tmc.clock_event("w_1", "in", 1.0, status=tmc.ON_SITE, worker_name="John", by="john")
    assert e_self["self"] is True and e_self["by"] is None or e_self["by"] == "john"
    e_bhf = tmc.clock_event("w_1", "in", 1.0, status=tmc.ON_SITE, worker_name="John", by="Juan", late_min=15, note="forgot phone")
    assert e_bhf["self"] is False and e_bhf["by"] == "Juan" and e_bhf["late_min"] == 15 and e_bhf["note"] == "forgot phone"
    assert tmc.is_self(None, "John") is True and tmc.is_self("JOHN", "john") is True and tmc.is_self("Juan", "John") is False

    # overtime: 5 days × 10 h = 50 h in one ISO week, threshold 45 → 5 h OT; hourly pay adds OT at 1.5×
    bd = {f"2026-11-0{d}": 10 for d in range(2, 7)}  # Mon–Fri same ISO week
    assert tmc.overtime_hours(bd, 45) == 5.0 and tmc.overtime_hours(bd, None) == 0.0
    assert tmc.gross_pay({"pay_type": "hourly", "rate": 100}, 50, 5) == 45 * 100 + 5 * 100 * 1.5

    # leave keeps an absence from counting as an unexplained no-show
    wlv = tmc.new_worker("L", pay_type="hourly", rate=100, days_per_week=5, wid="lv")
    cal2 = [("2026-11-02", 0), ("2026-11-03", 1), ("2026-11-04", 2)]  # Mon-Wed, all working days
    lev = [pe("lv", "in", d0, tmc.ON_SITE)]  # worked only d0's bucket day (counts as 1 day via day_of)
    leave = [{"worker": "lv", "date": "2026-11-03", "kind": "sick"}]
    pr2 = tmc.payroll([wlv], lev, d0, d0 + 30 * 86400, d0 + 3 * 86400, dayk, cal2, leave=leave)
    r = pr2["rows"][0]
    # 3 expected days; 1 is sick-leave, so only the remaining unworked day is "absent"
    assert r["leave_days"] == 1 and r["days_absent"] == 2 and r["leave_by_kind"]["sick"] == 1

    # overtime surfaced in payroll row + CSV export has a header and a TOTAL line
    wot = tmc.new_worker("OT", pay_type="hourly", rate=100, days_per_week=5, ot_weekly_h=8, wid="ot")
    otevs = [pe("ot", "in", d0 + 8 * 3600, tmc.ON_SITE), pe("ot", "out", d0 + 20 * 3600, tmc.CLOCKED_OUT)]  # 12 h one day
    pr3 = tmc.payroll([wot], otevs, d0, d0 + 30 * 86400, d0 + 86400, dayk, [(dayk(d0), 0)])
    ro = pr3["rows"][0]
    assert ro["ot_hours"] == 4.0 and ro["ot_pay"] == 4 * 100 * 1.5 and pr3["ot_hours"] == 4.0  # total OT pay at 1.5×
    csv = tmc.payroll_csv({"currency": "R", "rows": pr3["rows"], "total": pr3["total"], "ot_hours": pr3["ot_hours"]})
    assert csv.startswith("Worker,Role") and "TOTAL" in csv and "Overtime h" in csv

    # migrate_worker backfills the new fields onto an old stored worker
    oldw = tmc.migrate_worker({"id": "w", "name": "Old", "pay_type": "hourly", "rate": 50})
    assert oldw["shift_start"] is None and oldw["shift_end"] is None and oldw["ot_weekly_h"] is None

    # summarize surfaces late-today + on-behalf counts
    lt = tmc.clock_event("w_1", "in", day + 8 * 3600, status=tmc.ON_SITE, worker_name="John", by="Juan", late_min=10)
    sm2 = tmc.summarize([w], [lt], now=day + 9 * 3600, day_start=day, week_start=day)
    assert sm2["late_today"] == 1 and sm2["on_behalf_today"] == 1 and sm2["workers"][0]["late_today"] == 10


def test_messaging_calc():
    msc = _load("messaging_calc")
    # a message carries id / channel / author / mentions; @mention matches on the worker's first name
    m = msc.new_message("site", "Hi @Piet and @anna, fridge fixed", author="Juan", user_id="u1", role="Manager",
                        mentions=msc.parse_mentions("Hi @Piet and @anna", ["Piet Botha", "Anna Smit", "Koos"]))
    assert m["channel"] == "site" and m["author"] == "Juan" and set(m) >= {"id", "ts", "text", "mentions"}
    assert m["mentions"] == ["Piet Botha", "Anna Smit"] and "Koos" not in m["mentions"]
    # unread: messages after the last-read that the viewer didn't write; system messages always count
    msgs = [msc.new_message("site", "a", author="A", user_id="u2", ts=10),
            msc.new_message("site", "b", author="Me", user_id="u1", ts=20),
            msc.new_message("site", "sys", author="Alerts", user_id=None, kind="sys", ts=30)]
    assert msc.unread_count(msgs, 0, "u1") == 2 and msc.unread_count(msgs, 25, "u1") == 1   # the system one
    assert msc.unread_count(msgs, 30, "u1") == 0
    # trim caps history; channel summary previews the last line + unread
    assert len(msc.trim(list(range(500)), 300)) == 300
    cs = msc.channel_summary({"id": "site", "kind": "topic", "title": "Site"}, msgs, 0, "u1")
    assert cs["unread"] == 2 and cs["last_text"] == "sys" and cs["last_ts"] == 30
    # fixed channels sort before dynamic alert / job threads
    chans = [{"id": "alerts", "last_ts": 5}, {"id": "site"}, {"id": "job:1", "kind": "job", "last_ts": 99}]
    order = [c["id"] for c in sorted(chans, key=msc.channel_sort_key)]
    assert order[0] == "site" and order[-1] == "job:1"
    # a message can carry a photo and a location; the preview names them when there's no text
    pm = msc.new_message("site", "", author="Piet", user_id="u2", image="/local/milesight_chat/x.jpg",
                         loc={"lat": -33.9249123, "lon": 18.4241567})
    assert pm["image"].endswith("x.jpg") and pm["loc"]["lat"] == -33.924912 and pm["loc"]["lon"] == 18.424157
    assert msc.preview_text(pm) == "📷 Photo" and msc.preview_text({"loc": {"lat": 1, "lon": 2}}) == "📍 Location"
    assert msc.preview_text({"text": "hi"}) == "hi"
    # read receipts: who read a channel, excluding the viewer, most recent first
    readers = msc.channel_readers({"u1": 50, "u2": 90, "u3": 0}, {"u1": "Anna", "u2": "Piet", "u3": "Koos"}, "u1")
    assert [r["name"] for r in readers] == ["Piet"]       # u1 excluded (viewer), u3 has ts 0 (never read)
    # a phone reply carries a via marker; a normal message leaves it off; the action id is stable
    assert msc.REPLY_ACTION == "MLW_CHAT_REPLY"
    rp = msc.new_message("site", "on it", author="Piet", user_id="u2", via="phone")
    assert rp["via"] == "phone" and "via" not in msc.new_message("site", "hi", author="A")
    # a message posted on behalf of a worker carries the as_worker marker (so the UI shows it as that worker, left)
    aw = msc.new_message("site", "hi", author="Riaan", user_id="u1", as_worker="Riaan")
    assert aw["as_worker"] == "Riaan" and aw["user_id"] == "u1"
    assert "as_worker" not in msc.new_message("site", "hi", author="Juan", user_id="u1")


def test_coop_controller():
    # window, including one that wraps past midnight
    assert coc.in_window(6, 5, 21) and not coc.in_window(22, 5, 21) and not coc.in_window(4, 5, 21)
    assert coc.in_window(23, 20, 6) and coc.in_window(2, 20, 6) and not coc.in_window(12, 20, 6)
    assert coc.in_window(12, 8, 8)
    # rule_active: hysteresis both ways; stale / out-of-window → inactive (safe)
    assert coc.rule_active(6, "below", 8, 12, False, True) is True       # cold → on
    assert coc.rule_active(10, "below", 8, 12, True, True) is True       # in band, on → stays on
    assert coc.rule_active(13, "below", 8, 12, True, True) is False      # warm → off
    assert coc.rule_active(3200, "above", 3000, 2500, False, True) is True   # CO₂ high → on
    assert coc.rule_active(2700, "above", 3000, 2500, True, True) is True    # in band, on → stays
    assert coc.rule_active(2400, "above", 3000, 2500, True, True) is False   # cleared → off
    assert coc.rule_active(6, "below", 8, 12, True, fresh=False) is False    # stale → off (safety)
    assert coc.rule_active(0, "below", 8, 12, True, True, within_window=False) is False  # out of window → off
    # presets exist for the fans / flaps / foggers the user asked about
    keys = coc.PRESET_BY_KEY
    for k in ("lights", "heater", "frost", "fan_heat", "fan_co2", "fan_nh3", "fan_humidity", "flap", "foggers",
              "circulation", "dust"):
        assert k in keys, k
    assert keys["fan_co2"]["metric"] == "co2" and keys["fan_co2"]["mode"] == "above"
    assert keys["fan_nh3"]["metric"] == "nh3" and keys["flap"]["mode"] == "above"
    # migrate the old {lights, heater} config into two rules
    old = {"lights": {"enabled": True, "relay": "switch.l", "lux_entity": "sensor.lux", "on_lux": 15, "off_lux": 40,
                      "start_hour": 5, "end_hour": 21},
           "heater": {"enabled": True, "relay": "switch.h", "temp_entity": "sensor.t", "on_temp": 8, "off_temp": 12}}
    mig = coc.normalise(old)["rules"]
    assert [r["metric"] for r in mig] == ["light", "temperature"] and mig[0]["relay"] == "switch.l"
    assert "start_hour" in mig[0] and "start_hour" not in mig[1]
    # evaluate: two rules on ONE extractor relay — on when EITHER CO₂ or heat is high (OR per relay)
    cfg = {"rules": [
        {"id": "co2", "name": "Fan CO₂", "metric": "co2", "mode": "above", "relay": "switch.fan",
         "on_value": 3000, "off_value": 2500, "enabled": True},
        {"id": "heat", "name": "Fan heat", "metric": "temperature", "mode": "above", "relay": "switch.fan",
         "on_value": 28, "off_value": 26, "enabled": True},
        {"id": "lights", "name": "Lights", "metric": "light", "mode": "below", "relay": "switch.lamp",
         "on_value": 15, "off_value": 40, "start_hour": 5, "end_hour": 21, "enabled": True}]}
    r = coc.evaluate(cfg, hour=6, readings={"co2": (3200, True), "temperature": (22, True), "light": (10, True)},
                     prev_active={}, relay_on={})
    assert r["relays"]["switch.fan"] is True and r["relays"]["switch.lamp"] is True     # CO₂ high; dark in window
    act = {x["id"]: x["active"] for x in r["rules"]}
    assert act["co2"] is True and act["heat"] is False and act["lights"] is True
    # clear the air and brighten: the shared fan relay goes off, lamp off
    r2 = coc.evaluate(cfg, hour=6, readings={"co2": (2400, True), "temperature": (22, True), "light": (80, True)},
                      prev_active={"co2": True, "heat": False, "lights": True}, relay_on={"switch.fan": True})
    assert r2["relays"]["switch.fan"] is False and r2["relays"]["switch.lamp"] is False
    # a stale CO₂ reading makes the fan rule inactive (safety)
    r3 = coc.evaluate(cfg, hour=12, readings={"co2": (9999, False), "temperature": (20, True), "light": (80, True)},
                      prev_active={"co2": True}, relay_on={"switch.fan": True})
    assert r3["relays"]["switch.fan"] is False and "safety" in {x["id"]: x["reason"] for x in r3["rules"]}["co2"]

def test_reports():
    rep = _load("reports"); rha = _load("reports_ha")
    # registry: 5 types, all now ready (cold_chain, device_health, energy, team, occupancy)
    pub = rep.types_public()
    assert [t["id"] for t in pub] == ["cold_chain", "device_health", "energy", "team", "occupancy"]
    assert all(rep.BY_ID[i].status == "ready" for i in ("cold_chain", "device_health", "energy", "team", "occupancy"))
    assert "csv" in rep.BY_ID["device_health"].formats and rep.BY_ID["cold_chain"].formats == ("pdf",)
    # period resolution
    now = datetime(2026, 11, 17, 9, 0)
    _s, _e, lbl = rep.resolve_period("week", now); assert "Week 46" in lbl
    _s, _e, lbl = rep.resolve_period("month", now); assert lbl == "October 2026"
    _s, _e, lbl = rep.resolve_period("custom", now, datetime(2026, 11, 1), datetime(2026, 11, 15))
    assert lbl == "01 Nov 2026 – 14 Nov 2026"
    # records merge newest-first and de-dupe by url/id
    a = [rep.make_record("device_health", period="w", created="2026-11-17T09:00", url="/local/a.pdf")]
    b = [rep.make_record("cold_chain", period="w", created="2026-11-16T09:00", url="/local/b.pdf"),
         rep.make_record("cold_chain", period="w", created="2026-11-16T09:00", url="/local/a.pdf")]  # dup url
    m = rep.merge_records(a, b)
    assert [r["type"] for r in m] == ["device_health", "cold_chain"] and len(m) == 2
    # PDF + CSV builders produce valid output
    pdf = rha.build_pdf("Device health", "Site", "Week 46",
                        [{"heading": "Devices", "cols": [("Device", 200, "left"), ("Status", 100, "right")],
                          "rows": [["AM107", "Online"], ["WS202", "Offline"]], "row_colours": [None, "#c62828"]}],
                        status=("1 OFFLINE", "#c62828"))
    assert pdf[:5] == b"%PDF-" and len(pdf) > 500
    csv = rha.to_csv(["Device", "Status"], [["AM107", "Online"], ["WS202", None]])
    assert csv.startswith(b"\xef\xbb\xbf") and b"AM107,Online" in csv and b"WS202," in csv


def test_growth_calc():
    # height = mount - distance, clamped at 0
    assert grw.height_mm(3000, 2160) == 840 and grw.height_mm(2000, 2100) == 0.0
    assert grw.height_mm(None, 2000) is None and grw.height_mm(3000, None) is None
    # a clean +26 mm/day crop canopy over 10 days: recent and lifetime rates both ≈ +2.6 cm/day
    samples = [[d, 100 + 26 * d] for d in range(0, 11)]     # day 0..10, 100mm + 26mm/day
    assert grw.rate_cm_day_recent(samples, now_day=10) == 2.6
    assert grw.rate_cm_day_life(samples) == 2.6
    # the recent window only looks back 7 days: a growth spurt in the last week reads higher than the lifetime avg
    slow_then_fast = [[d, 100 + 5 * d] for d in range(0, 20)] + [[d, 195 + 40 * (d - 19)] for d in range(20, 27)]
    assert grw.rate_cm_day_recent(slow_then_fast, now_day=26) > grw.rate_cm_day_life(slow_then_fast)
    # fewer than two distinct days → no rate (not a crash)
    assert grw.rate_cm_day_recent([[5, 300]], now_day=5) is None and grw.rate_cm_day_life([[5, 300]]) is None
    # daily fold keeps one row per day (running median), newest last, capped
    log = grw.fold_day([], 1, 200.0); log = grw.fold_day(log, 1, 210.0)   # same day replaced
    assert log == [[1, 210.0]]
    log = grw.fold_day(log, 2, 240.0)
    assert log == [[1, 210.0], [2, 240.0]]
    # summary: current live reading overrides today, projection to target uses the recent rate
    s = grw.summary(3000, samples[:-1], now_day=10, current_mm=360, start_day=0, target_mm=1500, kind="crop")
    assert s["height_cm"] == 36.0 and s["distance_mm"] == 2640 and s["days"] == 10
    assert s["rate_cm_day"] is not None and s["total_cm"] == 26.0      # 360mm now − 100mm first day = 260mm = 26cm
    assert s["target_cm"] == 150.0 and isinstance(s["to_target_days"], int) and s["to_target_days"] > 0
    # no target → no projection; flock kind carried through
    s2 = grw.summary(2000, [[0, 80], [10, 150]], now_day=10, kind="flock")
    assert s2["to_target_days"] is None and s2["kind"] == "flock" and s2["height_cm"] == 15.0
    print("growth calc ok")


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn(); print("ok", name)
