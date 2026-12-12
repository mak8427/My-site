"""Generate offline city coordinates using the public-domain IANA tz database."""
import json
from pathlib import Path
import re


def degrees(field, digits):
    sign = -1 if field[0] == "-" else 1
    field = field[1:]
    value = int(field[:digits]) + int(field[digits:digits+2]) / 60
    if field[digits+2:]:
        value += int(field[digits+2:]) / 3600
    return round(sign * value, 2)


root = Path("/usr/share/zoneinfo")
zones = {}
for row in (root / "zone.tab").read_text().splitlines():
    if row and not row.startswith("#"):
        country, point, zone, *_ = row.split("\t")
        lat, lon = re.findall(r"[+-]\d+", point)
        zones[zone] = [degrees(lat, 2), degrees(lon, 3)]

# Older browsers still report aliases such as Asia/Calcutta.
for row in (root / "tzdata.zi").read_text().splitlines():
    if row.startswith("L "):
        _, target, alias = row.split()
        if target in zones:
            zones.setdefault(alias, zones[target])

Path(__file__).with_name("zones.json").write_text(
    json.dumps(zones, sort_keys=True, indent=None).replace('], "', '],\n"') + "\n"
)
