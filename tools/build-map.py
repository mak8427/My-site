"""Draw the playground's Turin map using the game’s municipality boundaries."""
import json
from pathlib import Path
from math import cos, radians

root = Path(__file__).resolve().parents[1]
folder = root / "indovina-il-comune-il-gioco/data/provinces/001-torino"
features = json.loads((folder / "municipalities.geojson").read_text())["features"]
paths = []
for feature in features:
    geometry = feature["geometry"]
    polygons = geometry["coordinates"]
    if geometry["type"] == "Polygon":
        polygons = [polygons]
    rings = []
    for polygon in polygons:
        for ring in polygon:
            rings.append([(x * cos(radians(45)), -y) for x, y in ring])
    paths.append((feature["properties"]["officialName"], rings))
xs, ys = zip(*(point for name, rings in paths for ring in rings for point in ring))
left, top = min(xs), min(ys)
scale = 720 / (max(xs) - left)
height = round((max(ys) - top) * scale)
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 728 {height+8}" stroke="#111826" stroke-width="1.25" stroke-linejoin="round">']
for name, rings in paths:
    color = "#ffd08b" if name == "Torino" else "#90b8ff"
    d = ""
    for ring in rings:
        points = [f"{round((x-left)*scale)},{round((y-top)*scale)}" for x, y in ring]
        d += "M" + " ".join(points) + "Z"
    svg.append(f'<path fill="{color}" d="{d}"/>')
svg.append("</svg>")
(root / "playground/torino.svg").write_text("\n".join(svg))
