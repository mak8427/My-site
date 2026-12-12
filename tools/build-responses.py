"""Extract relative spectral responses from the USGS and Copernicus workbooks.

Usage: python tools/build-responses.py oli.xlsx tirs.xlsx s2.xlsx
Requires openpyxl. See the README for source links.
"""
import json
from pathlib import Path
import sys
import openpyxl


def curve(rows, column, scale=1):
    samples = [(round(r[0] * scale), max(0, r[column])) for r in rows if isinstance(r[0], (float, int))]
    peak = max(y for _, y in samples)
    # Keep both skirts around the main response, removing long empty tails.
    active = [i for i, (_, y) in enumerate(samples) if y > peak * .01]
    pad = max(3, len(active) // 8)
    segment = samples[max(0, active[0]-pad):active[-1]+pad+1]
    step = segment[1][0] - segment[0][0]
    assert all(x == segment[0][0] + i*step for i, (x, _) in enumerate(segment))
    return dict(start=segment[0][0], step=step, samples=[round(y/peak, 4) for x, y in segment])


oli, tirs, msi = [openpyxl.load_workbook(file, read_only=True, data_only=True) for file in sys.argv[1:]]
landsat = [curve(sheet.values, 1) for sheet in sorted(oli.worksheets, key=lambda s: s['B1'].value)]
thermal = list(tirs['TIRS BA RSR'].values)
landsat.extend(curve(thermal, col, 1000) for col in (1, 2))
optical = list(msi['Spectral Responses (S2A)'].values)
sentinel = [curve(optical, col) for col in range(1, 14)]
assert len(landsat) == 11 and optical[0][9] == 'S2A_SR_AV_B8A'
Path(__file__).with_name('responses.json').write_text(
    json.dumps([landsat, sentinel], separators=(',', ':')).replace('},{', '},\n{') + '\n')
