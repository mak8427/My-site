"""Rebuild 160x160 elevation grids from Mapzen Terrain Tiles. Requires Pillow and NumPy."""
import json
import time
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'indovina-il-comune-il-gioco/data'
size = 160
zoom = 8
output = root / 'relief'
output.mkdir(exist_ok=True)


def points(coords):
    if isinstance(coords[0], list):
        for part in coords:
            yield from points(part)
    else:
        yield coords[:2]


def tile(key):
    x, y = key
    path = cache / f'{x}-{y}.png'
    for attempt in range(4):
        try:
            if not path.exists():
                url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{x}/{y}.png'
                with urlopen(url, timeout=16) as response:
                    path.write_bytes(response.read())
            with Image.open(path) as image:
                rgb = np.asarray(image, dtype=np.float32)
                return rgb[:, :, 0] * 256 + rgb[:, :, 1] + rgb[:, :, 2] / 256 - 32768
        except (OSError, ValueError):
            if attempt == 3:
                raise
            path.unlink(missing_ok=True)
            time.sleep(1 + attempt)


def grid(folder):
    data = json.loads((folder / 'municipalities.geojson').read_text())
    coords = np.array(list(points([f['geometry']['coordinates'] for f in data['features']])))
    west, south = coords.min(axis=0)
    east, north = coords.max(axis=0)
    lon, lat = np.meshgrid(np.linspace(west, east, size), np.linspace(north, south, size))
    pixels = 256 * 2**zoom
    x = (lon + 180) * pixels / 360 - .5
    y = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) * pixels / 2 - .5
    return x, y


def keys(x, y):
    return [(i, j) for i in range(int(x.min()//256), int((x.max()+1)//256)+1)
            for j in range(int(y.min()//256), int((y.max()+1)//256)+1)]


def write(folder, x, y):
    cells = keys(x, y)
    a, b = cells[0]
    c, d = cells[-1]
    heights = np.block([[tiles[i, j] for i in range(a, c+1)] for j in range(b, d+1)])
    x, y = x-a*256, y-b*256
    i, j = x.astype(int), y.astype(int)
    dx, dy = x-i, y-j
    elevation = ((1-dx)*heights[j, i] + dx*heights[j, i+1])*(1-dy) + ((1-dx)*heights[j+1, i] + dx*heights[j+1, i+1])*dy
    # Square-root quantization preserves lowland detail.
    data = np.round(np.sqrt(np.clip(elevation, 0, 5000)/5000)*255).astype('uint8')
    (output / (folder.name[:3] + '.bin')).write_bytes(data.tobytes())


if __name__ == '__main__':
    cache = Path(tempfile.gettempdir()) / 'comune-terrain-v1'
    cache.mkdir(exist_ok=True)
    folders = sorted((root / 'provinces').glob('*/municipalities.geojson'))
    grids = {p.parent: grid(p.parent) for p in folders}
    required = sorted({key for xy in grids.values() for key in keys(*xy)})
    print(f'{len(required)} terrain tiles', flush=True)
    with ThreadPoolExecutor(5) as executor:
        tiles = dict(zip(required, executor.map(tile, required)))
    for folder, xy in grids.items():
        write(folder, *xy)
    print(f'{len(grids)} relief grids')
