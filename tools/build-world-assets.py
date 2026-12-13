#!/usr/bin/env python3
"""Build USA (States + Counties) and Germany (Bundesländer + Kreise) assets & 3D relief grids."""
from __future__ import annotations

import json
import math
import re
import tempfile
import time
import unicodedata
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / "indovina-il-comune-il-gioco/data"
PROVINCES_DIR = ROOT / "provinces"
RELIEF_DIR = ROOT / "relief"
RELIEF_DIR.mkdir(exist_ok=True)
SRC = Path("/tmp/geo-sources")
SIZE = 160

US_STATES = {
    "01": ("AL", "Alabama"), "02": ("AK", "Alaska"), "04": ("AZ", "Arizona"),
    "05": ("AR", "Arkansas"), "06": ("CA", "California"), "08": ("CO", "Colorado"),
    "09": ("CT", "Connecticut"), "10": ("DE", "Delaware"), "12": ("FL", "Florida"),
    "13": ("GA", "Georgia"), "15": ("HI", "Hawaii"), "16": ("ID", "Idaho"),
    "17": ("IL", "Illinois"), "18": ("IN", "Indiana"), "19": ("IA", "Iowa"),
    "20": ("KS", "Kansas"), "21": ("KY", "Kentucky"), "22": ("LA", "Louisiana"),
    "23": ("ME", "Maine"), "24": ("MD", "Maryland"), "25": ("MA", "Massachusetts"),
    "26": ("MI", "Michigan"), "27": ("MN", "Minnesota"), "28": ("MS", "Mississippi"),
    "29": ("MO", "Missouri"), "30": ("MT", "Montana"), "31": ("NE", "Nebraska"),
    "32": ("NV", "Nevada"), "33": ("NH", "New Hampshire"), "34": ("NJ", "New Jersey"),
    "35": ("NM", "New Mexico"), "36": ("NY", "New York"), "37": ("NC", "North Carolina"),
    "38": ("ND", "North Dakota"), "39": ("OH", "Ohio"), "40": ("OK", "Oklahoma"),
    "41": ("OR", "Oregon"), "42": ("PA", "Pennsylvania"), "44": ("RI", "Rhode Island"),
    "45": ("SC", "South Carolina"), "46": ("SD", "South Dakota"), "47": ("TN", "Tennessee"),
    "48": ("TX", "Texas"), "49": ("UT", "Utah"), "50": ("VT", "Vermont"),
    "51": ("VA", "Virginia"), "53": ("WA", "Washington"), "54": ("WV", "West Virginia"),
    "55": ("WI", "Wisconsin"), "56": ("WY", "Wyoming"),
}

US_DUP_COUNTY_NAMES = {
    "24005": "Baltimore County", "24510": "Baltimore City",
    "29189": "St. Louis County", "29510": "St. Louis City",
    "51059": "Fairfax County", "51600": "Fairfax City",
    "51067": "Franklin County", "51620": "Franklin City",
    "51159": "Richmond County", "51760": "Richmond City",
    "51161": "Roanoke County", "51770": "Roanoke City",
}

US_STATE_ALIASES = {
    "06": ["cali"],
    "36": ["nuova york"],
    "37": ["carolina del nord"],
    "45": ["carolina del sud"],
    "38": ["dakota del nord"],
    "46": ["dakota del sud"],
    "35": ["nuovo messico"],
    "54": ["virginia occidentale"],
}

DE_STATES = {
    "DE1": ("BW", "Baden-Württemberg", ["Baden-Wuerttemberg", "Baden Wurttemberg"]),
    "DE2": ("BY", "Bayern", ["Bavaria", "Baviera"]),
    "DE3": ("BE", "Berlin", ["Berlino"]),
    "DE4": ("BB", "Brandenburg", ["Brandeburgo"]),
    "DE5": ("HB", "Bremen", ["Brema"]),
    "DE6": ("HH", "Hamburg", ["Amburgo"]),
    "DE7": ("HE", "Hessen", ["Hesse", "Assia"]),
    "DE8": ("MV", "Mecklenburg-Vorpommern", ["Mecklenburg-Western Pomerania", "Meclemburgo-Pomerania Anteriore"]),
    "DE9": ("NI", "Niedersachsen", ["Lower Saxony", "Bassa Sassonia"]),
    "DEA": ("NW", "Nordrhein-Westfalen", ["North Rhine-Westphalia", "NRW", "Renania Settentrionale-Vestfalia"]),
    "DEB": ("RP", "Rheinland-Pfalz", ["Rhineland-Palatinate", "Renania-Palatinato"]),
    "DEC": ("SL", "Saarland", []),
    "DED": ("SN", "Sachsen", ["Saxony", "Sassonia"]),
    "DEE": ("ST", "Sachsen-Anhalt", ["Saxony-Anhalt", "Sassonia-Anhalt"]),
    "DEF": ("SH", "Schleswig-Holstein", []),
    "DEG": ("TH", "Thüringen", ["Thueringen", "Thuringia", "Turingia"]),
}

DE_CITY_EXONYMS = {
    "München": ["Munich", "Monaco di Baviera"],
    "Köln": ["Cologne", "Colonia"],
    "Nürnberg": ["Nuremberg", "Norimberga"],
    "Frankfurt am Main": ["Frankfurt", "Francoforte"],
    "Braunschweig": ["Brunswick"],
    "Regensburg": ["Ratisbona"],
    "Freiburg im Breisgau": ["Freiburg", "Friburgo"],
    "Aachen": ["Aquisgrana"],
    "Mainz": ["Magonza"],
    "Trier": ["Treviri"],
    "Augsburg": ["Augusta"],
    "Dresden": ["Dresda"],
    "Leipzig": ["Lipsia"],
    "Stuttgart": ["Stoccarda"],
    "Hannover": ["Hanover"],
    "Göttingen": ["Goettingen"],
    "Würzburg": ["Wuerzburg", "Wurzburg"],
    "Lübeck": ["Luebeck", "Lubecca"],
    "Düsseldorf": ["Duesseldorf"],
}


def normalize_guess(value: str) -> str:
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return " ".join("".join(ch if ch.isalnum() else " " for ch in value.lower()).split())


def umlaut_ascii(value: str) -> str:
    return (
        value.replace("ä", "ae").replace("ö", "oe").replace("ü", "ue")
        .replace("Ä", "Ae").replace("Ö", "Oe").replace("Ü", "Ue")
        .replace("ß", "ss")
    )


def slugify(label: str) -> str:
    return normalize_guess(umlaut_ascii(label)).replace(" ", "-")


def round_coords(coords):
    if isinstance(coords[0], (int, float)):
        return [round(coords[0], 5), round(coords[1], 5)]
    return [round_coords(c) for c in coords]


def geom_polygons(geom: dict) -> list:
    if geom["type"] == "Polygon":
        return [geom["coordinates"]]
    if geom["type"] == "MultiPolygon":
        return geom["coordinates"]
    return []


def ring_area_km2(ring: list) -> float:
    if len(ring) < 4:
        return 0.0
    xs = np.array([p[0] for p in ring], dtype=np.float64)
    ys = np.array([p[1] for p in ring], dtype=np.float64)
    mean_lat = math.radians(float(ys.mean()))
    kx = 111.320 * math.cos(mean_lat)
    ky = 110.574
    x = xs * kx
    y = ys * ky
    return abs(0.5 * float(np.dot(x[:-1], y[1:]) - np.dot(x[1:], y[:-1])))


def geom_area_km2(geom: dict) -> float:
    total = 0.0
    for poly in geom_polygons(geom):
        if not poly:
            continue
        a = ring_area_km2(poly[0])
        for hole in poly[1:]:
            a -= ring_area_km2(hole)
        total += max(0.0, a)
    return max(0.1, total)


def point_in_ring(px: float, py: float, ring: list) -> bool:
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / ((yj - yi) or 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def focus_point(geom: dict) -> dict:
    best_poly = None
    best_area = -1.0
    for poly in geom_polygons(geom):
        if not poly or len(poly[0]) < 3:
            continue
        a = ring_area_km2(poly[0])
        if a > best_area:
            best_area = a
            best_poly = poly
    if best_poly is None:
        pts = [p for poly in geom_polygons(geom) for r in poly for p in r]
        return {"lat": round(sum(p[1] for p in pts) / len(pts), 6), "lng": round(sum(p[0] for p in pts) / len(pts), 6)}
    outer = best_poly[0]
    holes = best_poly[1:]
    xs = [p[0] for p in outer]
    ys = [p[1] for p in outer]
    minx, maxx = min(xs), max(xs)
    miny, maxy = min(ys), max(ys)

    def inside_poly(px, py):
        if not point_in_ring(px, py, outer):
            return False
        return not any(point_in_ring(px, py, h) for h in holes)

    # Scanline midpoint along horizontal slices near centroid to guarantee an interior point.
    cy = sum(ys) / len(ys)
    cx = sum(xs) / len(xs)
    if inside_poly(cx, cy):
        return {"lat": round(cy, 6), "lng": round(cx, 6)}
    best_pt = (cx, cy)
    best_span = -1.0
    for frac in (0.5, 0.42, 0.58, 0.34, 0.66, 0.25, 0.75):
        y = miny + (maxy - miny) * frac
        hits = []
        for i in range(len(outer) - 1):
            x1, y1 = outer[i][0], outer[i][1]
            x2, y2 = outer[i + 1][0], outer[i + 1][1]
            if (y1 <= y < y2) or (y2 <= y < y1):
                hits.append(x1 + (y - y1) * (x2 - x1) / (y2 - y1))
        hits.sort()
        for k in range(0, len(hits) - 1, 2):
            span = hits[k + 1] - hits[k]
            mx = 0.5 * (hits[k] + hits[k + 1])
            if span > best_span and inside_poly(mx, y):
                best_span = span
                best_pt = (mx, y)
    return {"lat": round(best_pt[1], 6), "lng": round(best_pt[0], 6)}


def compute_base_chips(area_km2: float, min_area: float, max_area: float) -> int:
    min_area = max(min_area, 0.05)
    max_area = max(max_area, min_area + 0.01)
    log_min = math.log(min_area)
    log_max = math.log(max_area)
    log_area = math.log(max(area_km2, 0.05))
    inverse_scale = 1.0 - ((log_area - log_min) / (log_max - log_min))
    return int(round(90 + max(0.0, min(1.0, inverse_scale)) * 210))


def assign_quantiles(areas: list[float], bins: int) -> list[int]:
    n = len(areas)
    order = sorted(range(n), key=lambda i: areas[i])
    out = [1] * n
    for rank, idx in enumerate(order):
        q = min(bins, int(rank * bins / max(1, n)) + 1)
        out[idx] = q
    return out


# --- TopoJSON decoding ---
def decode_topo_arcs(topo: dict) -> list[list[list[float]]]:
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    decoded = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append([x * sx + tx, y * sy + ty])
        decoded.append(pts)
    return decoded


def topo_ring(arc_ids: list[int], arcs: list) -> list[list[float]]:
    pts = []
    for aid in arc_ids:
        seg = arcs[~aid][::-1] if aid < 0 else arcs[aid]
        if pts:
            pts.extend(seg[1:])
        else:
            pts.extend(seg)
    if pts and pts[0] != pts[-1]:
        pts.append(pts[0])
    return pts


def fix_degenerate_ring(ring: list[list[float]]) -> list[list[float]]:
    if len(ring) >= 4 and ring_area_km2(ring) > 0.01:
        return ring
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
    d = 0.012
    return [[cx - d, cy], [cx, cy + d], [cx + d, cy], [cx, cy - d], [cx - d, cy]]


def topo_geom_to_geojson(g: dict, arcs: list) -> dict:
    if g["type"] == "Polygon":
        return {"type": "Polygon", "coordinates": [fix_degenerate_ring(topo_ring(r, arcs)) for r in g["arcs"]]}
    if g["type"] == "MultiPolygon":
        return {"type": "MultiPolygon", "coordinates": [[fix_degenerate_ring(topo_ring(r, arcs)) for r in poly] for poly in g["arcs"]]}
    raise ValueError(g["type"])


def topo_arc_set(g: dict) -> set[int]:
    out = set()
    def walk(x):
        if isinstance(x, list):
            for i in x:
                walk(i)
        else:
            out.add(~x if x < 0 else x)
    walk(g["arcs"])
    return out


def wrap_antimeridian_ring(ring: list[list[float]]) -> list[list[float]]:
    # For Alaska: shift positive eastern-hemisphere Aleutian longitudes (> 0) to lon - 360.
    return [[(p[0] - 360.0 if p[0] > 0 else p[0]), p[1]] for p in ring]


def transform_geom(geom: dict, fn) -> dict:
    if geom["type"] == "Polygon":
        return {"type": "Polygon", "coordinates": [[fn(p) for p in r] for r in geom["coordinates"]]}
    return {"type": "MultiPolygon", "coordinates": [[[fn(p) for p in r] for r in poly] for poly in geom["coordinates"]]}


def filter_tiny_islands(geom: dict, min_km2: float) -> dict:
    if geom["type"] != "MultiPolygon":
        return geom
    polys = geom["coordinates"]
    if len(polys) <= 1:
        return geom
    kept = [p for p in polys if ring_area_km2(p[0]) >= min_km2]
    if not kept:
        kept = [max(polys, key=lambda p: ring_area_km2(p[0]))]
    if len(kept) == 1:
        return {"type": "Polygon", "coordinates": kept[0]}
    return {"type": "MultiPolygon", "coordinates": kept}


def simplify_ring(ring: list[list[float]], tol: float) -> list[list[float]]:
    if len(ring) <= 5 or tol <= 0:
        return ring
    pts = [ring[0]]
    for p in ring[1:-1]:
        if math.hypot(p[0] - pts[-1][0], p[1] - pts[-1][1]) >= tol:
            pts.append(p)
    if len(pts) < 3:
        return ring
    pts.append(pts[0])
    return pts


def simplify_geom(geom: dict, tol: float) -> dict:
    if geom["type"] == "Polygon":
        return {"type": "Polygon", "coordinates": [simplify_ring(r, tol) for r in geom["coordinates"]]}
    return {"type": "MultiPolygon", "coordinates": [[simplify_ring(r, tol) for r in poly] for poly in geom["coordinates"]]}


def geom_bbox(geom: dict) -> tuple[float, float, float, float]:
    xs, ys = [], []
    for poly in geom_polygons(geom):
        for r in poly:
            for p in r:
                xs.append(p[0]); ys.append(p[1])
    return min(xs), min(ys), max(xs), max(ys)


def features_neighbors_and_borders_from_edges(items: list[tuple[str, dict]]) -> tuple[dict[str, list[str]], dict[str, bool]]:
    """Compute exact shared-edge neighbors and exterior border flags for topologically clean GeoJSON."""
    edge_owners: dict[tuple, set[str]] = defaultdict(set)
    for code, geom in items:
        for poly in geom_polygons(geom):
            for ring in poly:
                for i in range(len(ring) - 1):
                    a = (round(ring[i][0], 4), round(ring[i][1], 4))
                    b = (round(ring[i + 1][0], 4), round(ring[i + 1][1], 4))
                    if a == b:
                        continue
                    edge = (a, b) if a < b else (b, a)
                    edge_owners[edge].add(code)
    neighbors: dict[str, set[str]] = {code: set() for code, _ in items}
    borders: dict[str, bool] = {code: False for code, _ in items}
    for owners in edge_owners.values():
        if len(owners) == 1:
            borders[next(iter(owners))] = True
        elif len(owners) >= 2:
            ol = list(owners)
            for i in range(len(ol)):
                for j in range(i + 1, len(ol)):
                    neighbors[ol[i]].add(ol[j])
                    neighbors[ol[j]].add(ol[i])
    return {k: sorted(v) for k, v in neighbors.items()}, borders


def write_map_bundle(
    code: str,
    country: str,
    kind: str,
    label: str,
    official_scope: str,
    sigla: str,
    slug: str,
    entries_raw: list[dict],
    outline_geom: dict,
) -> dict:
    areas = [e["areaKm2"] for e in entries_raw]
    min_a, max_a = min(areas), max(areas)
    quartiles = assign_quantiles(areas, 4)
    deciles = assign_quantiles(areas, 10)

    alias_candidates: dict[str, set[str]] = {}
    alias_owners: dict[str, set[str]] = defaultdict(set)
    official_norms = {normalize_guess(e["officialName"]) for e in entries_raw}

    for e in entries_raw:
        c = e["istatCode"]
        norm = normalize_guess(e["officialName"])
        cands = set()
        for a in e.get("extraAliases", []):
            na = normalize_guess(a)
            if na and na != norm:
                cands.add(na)
        ua = normalize_guess(umlaut_ascii(e["officialName"]))
        if ua and ua != norm:
            cands.add(ua)
        alias_candidates[c] = cands
        for a in cands:
            alias_owners[a].add(c)

    municipalities = []
    alias_index = {}
    geo_features = []
    for i, e in enumerate(entries_raw):
        c = e["istatCode"]
        norm = normalize_guess(e["officialName"])
        aliases = sorted(
            a for a in alias_candidates[c]
            if len(alias_owners[a]) == 1 and a not in official_norms
        )
        for a in aliases:
            alias_index[a] = c
        municipalities.append({
            "istatCode": c,
            "officialName": e["officialName"],
            "normalizedName": norm,
            "aliases": aliases,
            "areaKm2": round(e["areaKm2"], 3),
            "baseChips": compute_base_chips(e["areaKm2"], min_a, max_a),
            "sizeQuartile": quartiles[i],
            "sizeDecile": deciles[i],
            "isBorderMunicipality": bool(e["isBorder"]),
            "neighbors": e["neighbors"],
            "focusPoint": e["focusPoint"],
        })
        geo_features.append({
            "type": "Feature",
            "properties": {"istatCode": c, "officialName": e["officialName"]},
            "geometry": {
                "type": e["geometry"]["type"],
                "coordinates": round_coords(e["geometry"]["coordinates"]),
            },
        })

    folder_name = f"{code}-{slug}"
    folder = PROVINCES_DIR / folder_name
    folder.mkdir(parents=True, exist_ok=True)
    dump = lambda obj: json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    (folder / "municipalities.json").write_text(dump({
        "provinceCode": code,
        "country": country,
        "kind": kind,
        "label": label,
        "officialScopeLabel": official_scope,
        "sigla": sigla,
        "slug": slug,
        "sourceYear": 2024,
        "count": len(municipalities),
        "municipalities": municipalities,
    }), encoding="utf-8")
    (folder / "aliases.json").write_text(dump(alias_index), encoding="utf-8")
    (folder / "municipalities.geojson").write_text(dump({
        "type": "FeatureCollection",
        "features": geo_features,
    }), encoding="utf-8")
    (folder / "outline.geojson").write_text(dump({
        "type": "FeatureCollection",
        "features": [{
            "type": "Feature",
            "properties": {"provinceCode": code},
            "geometry": {
                "type": outline_geom["type"],
                "coordinates": round_coords(outline_geom["coordinates"]),
            },
        }],
    }), encoding="utf-8")

    return {
        "provinceCode": code,
        "country": country,
        "kind": kind,
        "label": label,
        "officialScopeLabel": official_scope,
        "sigla": sigla,
        "slug": slug,
        "count": len(municipalities),
        "assets": {
            "metadata": f"./data/provinces/{folder_name}/municipalities.json",
            "municipalities": f"./data/provinces/{folder_name}/municipalities.geojson",
            "outline": f"./data/provinces/{folder_name}/outline.geojson",
            "aliases": f"./data/provinces/{folder_name}/aliases.json",
        },
    }


def make_us_inset_fn(src_bbox, dst_bbox):
    sw, ss, se, sn = src_bbox
    dw, ds, de, dn = dst_bbox
    # Preserve visual aspect ratio (accounting for cos(lat) scaling in map-controller).
    src_cos = math.cos(math.radians(0.5 * (ss + sn)))
    dst_cos = math.cos(math.radians(0.5 * (ds + dn)))
    src_w = (se - sw) * src_cos
    src_h = sn - ss
    dst_w = (de - dw) * dst_cos
    dst_h = dn - ds
    scale = min(dst_w / src_w, dst_h / src_h)
    used_lon = (src_w * scale) / dst_cos
    used_lat = src_h * scale
    ox = dw + 0.5 * (de - dw - used_lon)
    oy = ds + 0.5 * (dn - ds - used_lat)

    def fwd(p):
        x = ox + (p[0] - sw) * (used_lon / (se - sw))
        y = oy + (p[1] - ss) * (used_lat / (sn - ss))
        return [x, y]

    def inv(lon_arr, lat_arr):
        rlon = sw + (lon_arr - ox) * ((se - sw) / used_lon)
        rlat = ss + (lat_arr - oy) * ((sn - ss) / used_lat)
        return rlon, rlat

    return fwd, inv, (ox, oy, ox + used_lon, oy + used_lat)


def build_usa():
    us_s_topo = json.loads((SRC / "us-states-10m.json").read_text())
    us_c_topo = json.loads((SRC / "us-counties-10m.json").read_text())
    s_arcs = decode_topo_arcs(us_s_topo)
    c_arcs = decode_topo_arcs(us_c_topo)

    state_geoms_topo = {
        str(g["id"]).zfill(2): g
        for g in us_s_topo["objects"]["states"]["geometries"]
        if str(g["id"]).zfill(2) in US_STATES
    }

    # --- 1. USA 50 States map (with inset Alaska & Hawaii) ---
    ak_raw = transform_geom(topo_geom_to_geojson(state_geoms_topo["02"], s_arcs), lambda p: [p[0] - 360.0 if p[0] > 0 else p[0], p[1]])
    ak_clean = filter_tiny_islands(ak_raw, 400.0)
    hi_raw = topo_geom_to_geojson(state_geoms_topo["15"], s_arcs)
    hi_clean = filter_tiny_islands(hi_raw, 50.0)

    ak_bbox = geom_bbox(ak_clean)
    hi_bbox = geom_bbox(hi_clean)
    ak_fwd, ak_inv, ak_dst = make_us_inset_fn(ak_bbox, (-125.0, 22.8, -108.5, 31.8))
    hi_fwd, hi_inv, hi_dst = make_us_inset_fn(hi_bbox, (-107.2, 23.4, -99.2, 28.0))

    # Neighbor computation from TopoJSON arcs on the 50 states.
    state_arc_sets = {fips: topo_arc_set(g) for fips, g in state_geoms_topo.items()}
    arc_to_states = defaultdict(set)
    for fips, aset in state_arc_sets.items():
        for a in aset:
            arc_to_states[a].add(fips)

    us_state_entries = []
    us_outline_polys = []
    for fips, (abbr, name) in sorted(US_STATES.items()):
        g_topo = state_geoms_topo[fips]
        raw_geom = topo_geom_to_geojson(g_topo, s_arcs)
        if fips == "02":
            raw_geom = ak_clean
            area = geom_area_km2(raw_geom)
            geom = transform_geom(raw_geom, ak_fwd)
        elif fips == "15":
            raw_geom = hi_clean
            area = geom_area_km2(raw_geom)
            geom = transform_geom(raw_geom, hi_fwd)
        else:
            area = geom_area_km2(raw_geom)
            geom = filter_tiny_islands(raw_geom, 40.0)
        geom = simplify_geom(geom, 0.04)
        nbrs = sorted({other for a in state_arc_sets[fips] for other in arc_to_states[a] if other != fips})
        is_border = any(len(arc_to_states[a]) == 1 for a in state_arc_sets[fips])
        extras = list(US_STATE_ALIASES.get(fips, []))
        us_state_entries.append({
            "istatCode": f"US{fips}",
            "officialName": name,
            "extraAliases": extras,
            "areaKm2": area,
            "isBorder": is_border,
            "neighbors": [f"US{n}" for n in nbrs],
            "focusPoint": focus_point(geom),
            "geometry": geom,
        })
        us_outline_polys.extend(geom_polygons(geom))

    # For us-states outline: use nation outer ring for lower-48 (clean single exterior!) + inset AK & HI.
    nation_topo = us_s_topo["objects"]["nation"]["geometries"][0]
    nation_raw = topo_geom_to_geojson(nation_topo, s_arcs)
    l48_polys = []
    for poly in geom_polygons(nation_raw):
        xs = [p[0] for p in poly[0]]
        ys = [p[1] for p in poly[0]]
        mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
        if -126 <= mx <= -65 and 23 <= my <= 50 and ring_area_km2(poly[0]) >= 40.0:
            l48_polys.append([simplify_ring(r, 0.04) for r in poly])
    ak_out = simplify_geom(transform_geom(ak_clean, ak_fwd), 0.04)
    hi_out = simplify_geom(transform_geom(hi_clean, hi_fwd), 0.04)
    us_outline = {"type": "MultiPolygon", "coordinates": l48_polys + geom_polygons(ak_out) + geom_polygons(hi_out)}

    manifest_entries = []
    relief_specs = []
    m_us = write_map_bundle(
        code="us-states",
        country="us",
        kind="states",
        label="United States · 50 States",
        official_scope="United States of America",
        sigla="US",
        slug="states",
        entries_raw=us_state_entries,
        outline_geom=us_outline,
    )
    manifest_entries.append(m_us)
    relief_specs.append(("us-states", "us-states-states", 5, {"ak": (ak_dst, ak_inv), "hi": (hi_dst, hi_inv)}))

    # --- 2. All 50 US States Counties ---
    counties_by_state = defaultdict(list)
    for g in us_c_topo["objects"]["counties"]["geometries"]:
        fid = str(g["id"]).zfill(5)
        st = fid[:2]
        if st in US_STATES:
            counties_by_state[st].append((fid, g))

    for fips, (abbr, st_name) in sorted(US_STATES.items()):
        c_list = counties_by_state[fips]
        arc_to_c = defaultdict(set)
        c_arc_sets = {}
        for fid, g in c_list:
            aset = topo_arc_set(g)
            c_arc_sets[fid] = aset
            for a in aset:
                arc_to_c[a].add(fid)

        entries = []
        for fid, g in sorted(c_list, key=lambda x: x[0]):
            geom = topo_geom_to_geojson(g, c_arcs)
            if fips == "02":
                geom = transform_geom(geom, lambda p: [p[0] - 360.0 if p[0] > 0 else p[0], p[1]])
                geom = filter_tiny_islands(geom, 20.0)
            area = geom_area_km2(geom)
            name = US_DUP_COUNTY_NAMES.get(fid, g["properties"]["name"])
            extras = []
            if name.startswith("St. "):
                extras.append("Saint " + name[4:])
            elif name.startswith("Ste. "):
                extras.append("Sainte " + name[5:])
            if not name.endswith(("County", "City", "Parish", "Borough")):
                if fips == "22":
                    extras.append(name + " Parish")
                elif fips == "02":
                    extras.append(name + " Borough")
                else:
                    extras.append(name + " County")
                if name.startswith("St. "):
                    extras.append("Saint " + name[4:] + (" Parish" if fips == "22" else " County"))
            nbrs = sorted({other for a in c_arc_sets[fid] for other in arc_to_c[a] if other != fid})
            is_border = any(len(arc_to_c[a]) == 1 for a in c_arc_sets[fid])
            entries.append({
                "istatCode": fid,
                "officialName": name,
                "extraAliases": extras,
                "areaKm2": area,
                "isBorder": is_border,
                "neighbors": nbrs,
                "focusPoint": focus_point(geom),
                "geometry": geom,
            })

        outline = topo_geom_to_geojson(state_geoms_topo[fips], s_arcs)
        if fips == "02":
            outline = transform_geom(outline, lambda p: [p[0] - 360.0 if p[0] > 0 else p[0], p[1]])
            outline = filter_tiny_islands(outline, 20.0)
        code = f"us-{abbr.lower()}"
        slug = slugify(st_name)
        m = write_map_bundle(
            code=code,
            country="us",
            kind="counties",
            label=st_name,
            official_scope=f"{st_name} Counties",
            sigla=abbr,
            slug=slug,
            entries_raw=entries,
            outline_geom=outline,
        )
        manifest_entries.append(m)
        w, s, e, n = geom_bbox(outline)
        span = max(e - w, n - s)
        z = 5 if fips == "02" else (6 if span > 9 else (7 if span > 3.5 else 8))
        relief_specs.append((code, f"{code}-{slug}", z, None))

    return manifest_entries, relief_specs


def clean_de_district_name(raw_name: str, base_counts: dict[str, int]) -> tuple[str, list[str]]:
    # Format Eurostat NUTS-3 names cleanly for gameplay.
    extras = []
    if ", " in raw_name:
        base, kind = raw_name.split(", ", 1)
        if base_counts[normalize_guess(base)] == 1:
            display = base
            extras.append(raw_name)
        else:
            short_kind = "Stadt" if "Stadt" in kind else "Landkreis"
            display = f"{base} ({short_kind})"
            extras.extend([raw_name, f"{base} {short_kind}", f"{short_kind} {base}"])
            if short_kind == "Landkreis":
                extras.append(f"LK {base}")
    else:
        display = raw_name
    for prefix in ("Landkreis ", "Kreis ", "Städteregion ", "Regionalverband "):
        if display.startswith(prefix):
            extras.append(display[len(prefix):])
    # Clean abbreviations like "i. d. Opf" / "a. d. "
    if " i. d. " in display or " a. d. " in display or " b. " in display:
        extras.append(display.split(" ", 1)[0])
    for de_city, exonyms in DE_CITY_EXONYMS.items():
        if display == de_city or display.startswith(de_city + " ("):
            if "(Landkreis)" not in display:
                extras.extend(exonyms)
    return display, extras


IT_REGIONS = {
    "ITC1": ("Piemonte", ["Piedmont"]),
    "ITC2": ("Valle d'Aosta", ["Valle d'Aosta/Vallée d'Aoste", "Val d'Aosta", "Vallee d'Aoste", "Aosta Valley", "Aosta"]),
    "ITC3": ("Liguria", []),
    "ITC4": ("Lombardia", ["Lombardy"]),
    "ITF1": ("Abruzzo", ["Abruzzi"]),
    "ITF2": ("Molise", []),
    "ITF3": ("Campania", []),
    "ITF4": ("Puglia", ["Apulia"]),
    "ITF5": ("Basilicata", ["Lucania"]),
    "ITF6": ("Calabria", []),
    "ITG1": ("Sicilia", ["Sicily"]),
    "ITG2": ("Sardegna", ["Sardinia"]),
    "ITH12": ("Trentino-Alto Adige", ["Trentino Alto Adige", "Trentino-Südtirol", "Trentino Sudtirol", "Trentino", "Alto Adige", "South Tyrol"]),
    "ITH3": ("Veneto", ["Venetia"]),
    "ITH4": ("Friuli-Venezia Giulia", ["Friuli Venezia Giulia", "Friuli"]),
    "ITH5": ("Emilia-Romagna", ["Emilia Romagna"]),
    "ITI1": ("Toscana", ["Tuscany"]),
    "ITI2": ("Umbria", []),
    "ITI3": ("Marche", ["The Marches", "Marches"]),
    "ITI4": ("Lazio", ["Latium"]),
}


def build_italy_regions():
    n2 = json.loads((SRC / "nuts2.geojson").read_text())
    it2 = {f["properties"]["NUTS_ID"]: f["geometry"] for f in n2["features"] if f["properties"]["CNTR_CODE"] == "IT"}
    # Merge ITH1 (Bolzano) + ITH2 (Trento) into Trentino-Alto Adige.
    geoms = {}
    for nid, geom in it2.items():
        if nid in ("ITH1", "ITH2"):
            continue
        geoms[nid] = geom
    geoms["ITH12"] = exterior_outline_from_geoms([it2["ITH1"], it2["ITH2"]])

    items = [(nid, geoms[nid]) for nid in sorted(IT_REGIONS)]
    nbrs, borders = features_neighbors_and_borders_from_edges(items)
    entries = []
    for nid, (name, extras) in sorted(IT_REGIONS.items()):
        geom = geoms[nid]
        entries.append({
            "istatCode": nid,
            "officialName": name,
            "extraAliases": extras,
            "areaKm2": geom_area_km2(geom),
            "isBorder": borders[nid],
            "neighbors": nbrs[nid],
            "focusPoint": focus_point(geom),
            "geometry": geom,
        })
    outline = exterior_outline_from_geoms([g for _, g in items])
    m = write_map_bundle(
        code="it-regions",
        country="it",
        kind="regions",
        label="Italia · 20 Regioni",
        official_scope="Regioni d'Italia",
        sigla="IT",
        slug="regioni",
        entries_raw=entries,
        outline_geom=outline,
    )
    return [m], [("it-regions", "it-regions-regioni", 6, None)]


def build_germany():
    n1 = json.loads((SRC / "nuts1.geojson").read_text())
    n3 = json.loads((SRC / "nuts3.geojson").read_text())
    de1 = {f["properties"]["NUTS_ID"]: f for f in n1["features"] if f["properties"]["CNTR_CODE"] == "DE"}
    de3_by_st = defaultdict(list)
    for f in n3["features"]:
        if f["properties"]["CNTR_CODE"] == "DE":
            de3_by_st[f["properties"]["NUTS_ID"][:3]].append(f)

    manifest_entries = []
    relief_specs = []

    # --- 1. Germany 16 Bundesländer ---
    st_items = [(nid, f["geometry"]) for nid, f in sorted(de1.items())]
    st_nbrs, st_borders = features_neighbors_and_borders_from_edges(st_items)
    st_entries = []
    all_de_polys = []
    for nid, (abbr, name, extras) in sorted(DE_STATES.items()):
        geom = de1[nid]["geometry"]
        st_entries.append({
            "istatCode": nid,
            "officialName": name,
            "extraAliases": extras,
            "areaKm2": geom_area_km2(geom),
            "isBorder": st_borders[nid],
            "neighbors": st_nbrs[nid],
            "focusPoint": focus_point(geom),
            "geometry": geom,
        })
        all_de_polys.extend(geom_polygons(geom))

    # Build clean outer outline of Germany from exterior edges? Even cleaner: MultiPolygon of all 16 states?
    # Wait: coast() draws 3D cliff walls along every ring in outline.geojson, so internal borders MUST NOT be in outline.geojson!
    # Let's stitch exterior-only edges (edges owned by exactly 1 Bundesland) into closed rings!
    de_outline = exterior_outline_from_geoms([g for _, g in st_items])
    m_de = write_map_bundle(
        code="de-states",
        country="de",
        kind="states",
        label="Deutschland · 16 Länder",
        official_scope="Bundesrepublik Deutschland",
        sigla="DE",
        slug="laender",
        entries_raw=st_entries,
        outline_geom=de_outline,
    )
    manifest_entries.append(m_de)
    relief_specs.append(("de-states", "de-states-laender", 6, None))

    # --- 2. 13 Territorial Bundesländer Districts (Kreise & kreisfreie Städte) ---
    for nid, (abbr, st_name, _) in sorted(DE_STATES.items()):
        feats = de3_by_st[nid]
        if len(feats) < 3:
            continue  # Skip Berlin (1), Hamburg (1), Bremen (2) — playable in de-states
        base_counts = defaultdict(int)
        for f in feats:
            raw = f["properties"]["NUTS_NAME"]
            base = raw.split(", ", 1)[0]
            base_counts[normalize_guess(base)] += 1
        d_items = [(f["properties"]["NUTS_ID"], f["geometry"]) for f in feats]
        d_nbrs, d_borders = features_neighbors_and_borders_from_edges(d_items)
        entries = []
        for f in sorted(feats, key=lambda x: x["properties"]["NUTS_ID"]):
            did = f["properties"]["NUTS_ID"]
            display, extras = clean_de_district_name(f["properties"]["NUTS_NAME"], base_counts)
            geom = f["geometry"]
            entries.append({
                "istatCode": did,
                "officialName": display,
                "extraAliases": extras,
                "areaKm2": geom_area_km2(geom),
                "isBorder": d_borders[did],
                "neighbors": d_nbrs[did],
                "focusPoint": focus_point(geom),
                "geometry": geom,
            })
        outline = de1[nid]["geometry"]
        code = f"de-{abbr.lower()}"
        slug = slugify(st_name)
        m = write_map_bundle(
            code=code,
            country="de",
            kind="districts",
            label=st_name,
            official_scope=f"{st_name} · Kreise",
            sigla=abbr,
            slug=slug,
            entries_raw=entries,
            outline_geom=outline,
        )
        manifest_entries.append(m)
        w, s, e, n = geom_bbox(outline)
        span = max(e - w, n - s)
        z = 7 if span > 2.8 else 8
        relief_specs.append((code, f"{code}-{slug}", z, None))

    return manifest_entries, relief_specs


def exterior_outline_from_geoms(geoms: list[dict]) -> dict:
    """Stitch exterior-only directed boundary edges into closed GeoJSON MultiPolygon rings."""
    directed_count = defaultdict(int)
    directed_edges = []
    for geom in geoms:
        for poly in geom_polygons(geom):
            for ring in poly:
                for i in range(len(ring) - 1):
                    a = (round(ring[i][0], 5), round(ring[i][1], 5))
                    b = (round(ring[i + 1][0], 5), round(ring[i + 1][1], 5))
                    if a == b:
                        continue
                    key = (a, b) if a < b else (b, a)
                    directed_count[key] += 1
                    directed_edges.append((a, b, key))
    adj = defaultdict(list)
    for a, b, key in directed_edges:
        if directed_count[key] == 1:
            adj[a].append(b)
    rings = []
    while adj:
        start = next(iter(adj))
        ring = [list(start)]
        curr = start
        while curr in adj and adj[curr]:
            nxt = adj[curr].pop()
            if not adj[curr]:
                del adj[curr]
            ring.append(list(nxt))
            curr = nxt
            if curr == start:
                break
        if len(ring) >= 4 and ring[0] == ring[-1]:
            if ring_area_km2(ring) >= 5.0:
                rings.append(ring)
    return {"type": "MultiPolygon", "coordinates": [[r] for r in rings]}


# --- 3D Terrain Relief Grid Builder (Mapzen Terrarium tiles) ---
TILE_CACHE = Path(tempfile.gettempdir()) / "comune-terrain-world-v1"
TILE_CACHE.mkdir(exist_ok=True)
TILES_MEM: dict[tuple[int, int, int], np.ndarray] = {}


def fetch_tile(key: tuple[int, int, int]) -> np.ndarray:
    z, x, y = key
    n = 1 << z
    wx = x % n
    wy = max(0, min(n - 1, y))
    path = TILE_CACHE / f"{z}-{wx}-{wy}.png"
    for attempt in range(4):
        try:
            if not path.exists():
                url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{wx}/{wy}.png"
                with urlopen(url, timeout=20) as resp:
                    path.write_bytes(resp.read())
            with Image.open(path) as img:
                rgb = np.asarray(img, dtype=np.float32)
                return rgb[:, :, 0] * 256.0 + rgb[:, :, 1] + rgb[:, :, 2] / 256.0 - 32768.0
        except (OSError, ValueError):
            if attempt == 3:
                raise
            path.unlink(missing_ok=True)
            time.sleep(1 + attempt)


def sample_elevation(lon: np.ndarray, lat: np.ndarray, zoom: int) -> np.ndarray:
    # Wrap longitudes into [-180, 180)
    lon_w = ((lon + 180.0) % 360.0) - 180.0
    lat_c = np.clip(lat, -85.0, 85.0)
    pixels = 256 * (1 << zoom)
    px = (lon_w + 180.0) * pixels / 360.0 - 0.5
    py = (1.0 - np.arcsinh(np.tan(np.radians(lat_c))) / math.pi) * pixels / 2.0 - 0.5
    px = np.clip(px, 0.0, pixels - 1.001)
    py = np.clip(py, 0.0, pixels - 1.001)

    tx = (px // 256).astype(int)
    ty = (py // 256).astype(int)
    needed = set()
    n = 1 << zoom
    for ix, iy in zip(tx.ravel(), ty.ravel()):
        needed.add((zoom, int(ix) % n, int(iy)))
        needed.add((zoom, (int(ix) + 1) % n, int(iy)))
        needed.add((zoom, int(ix) % n, min(n - 1, int(iy) + 1)))
        needed.add((zoom, (int(ix) + 1) % n, min(n - 1, int(iy) + 1)))
    missing = [k for k in sorted(needed) if k not in TILES_MEM]
    if missing:
        with ThreadPoolExecutor(8) as ex:
            for k, arr in zip(missing, ex.map(fetch_tile, missing)):
                TILES_MEM[k] = arr

    out = np.zeros_like(lon, dtype=np.float32)
    ix0 = px.astype(int)
    iy0 = py.astype(int)
    dx = px - ix0
    dy = py - iy0
    ix1 = (ix0 + 1) % pixels
    iy1 = np.minimum(pixels - 1, iy0 + 1)

    def lookup(gx, gy):
        res = np.empty_like(gx, dtype=np.float32)
        t_x = gx // 256
        t_y = gy // 256
        lx = gx % 256
        ly = gy % 256
        for tile_key in set(zip(t_x.ravel(), t_y.ravel())):
            mask = (t_x == tile_key[0]) & (t_y == tile_key[1])
            tile_arr = TILES_MEM[(zoom, int(tile_key[0]) % n, int(tile_key[1]))]
            res[mask] = tile_arr[ly[mask], lx[mask]]
        return res

    h00 = lookup(ix0, iy0)
    h10 = lookup(ix1, iy0)
    h01 = lookup(ix0, iy1)
    h11 = lookup(ix1, iy1)
    out = ((1 - dx) * h00 + dx * h10) * (1 - dy) + ((1 - dx) * h01 + dx * h11) * dy
    return out


def build_relief_for(code: str, folder_name: str, zoom: int, insets: dict | None):
    out_file = RELIEF_DIR / f"{code}.bin"
    geo = json.loads((PROVINCES_DIR / folder_name / "municipalities.geojson").read_text())
    xs, ys = [], []
    for f in geo["features"]:
        for poly in geom_polygons(f["geometry"]):
            for r in poly:
                for p in r:
                    xs.append(p[0]); ys.append(p[1])
    west, east, south, north = min(xs), max(xs), min(ys), max(ys)
    lon, lat = np.meshgrid(np.linspace(west, east, SIZE), np.linspace(north, south, SIZE))
    elev = sample_elevation(lon, lat, zoom)
    if insets:
        for _, (dst_box, inv_fn) in insets.items():
            dw, ds, de, dn = dst_box
            mask = (lon >= dw) & (lon <= de) & (lat >= ds) & (lat <= dn)
            if mask.any():
                rlon, rlat = inv_fn(lon[mask], lat[mask])
                elev[mask] = sample_elevation(rlon, rlat, zoom)
    quant = np.round(np.sqrt(np.clip(elev, 0.0, 5000.0) / 5000.0) * 255.0).astype("uint8")
    out_file.write_bytes(quant.tobytes())


def main():
    it_reg_manifest, it_reg_relief = build_italy_regions()
    print(f"Built {len(it_reg_manifest)} Italy regions map", flush=True)
    us_manifest, us_relief = build_usa()
    print(f"Built {len(us_manifest)} USA maps", flush=True)
    de_manifest, de_relief = build_germany()
    print(f"Built {len(de_manifest)} Germany maps", flush=True)

    all_relief = it_reg_relief + us_relief + de_relief
    print(f"Building {len(all_relief)} terrain relief grids...", flush=True)
    for idx, (code, folder_name, zoom, insets) in enumerate(all_relief, 1):
        build_relief_for(code, folder_name, zoom, insets)
        if idx % 15 == 0 or idx == len(all_relief):
            print(f"  relief {idx}/{len(all_relief)} ({code}, z={zoom})", flush=True)

    manifest_path = ROOT / "provinces-manifest.json"
    manifest = json.loads(manifest_path.read_text())
    it_provinces = []
    for p in manifest["provinces"]:
        if p.get("country", "it") == "it" and p.get("provinceCode") != "it-regions":
            p["country"] = "it"
            p["kind"] = "municipalities"
            it_provinces.append(p)
    combined = it_reg_manifest + it_provinces + us_manifest + de_manifest
    manifest["provinces"] = combined
    manifest["count"] = len(combined)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Updated manifest: {len(it_reg_manifest) + len(it_provinces)} IT + {len(us_manifest)} US + {len(de_manifest)} DE = {len(combined)} total maps")


if __name__ == "__main__":
    main()
