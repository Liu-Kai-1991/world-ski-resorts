#!/usr/bin/env python3
import base64
import json
import math
import os
import struct
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEM_DIR = os.path.join(ROOT, 'data', 'rev_dem')
OSM_PATH = os.path.join(ROOT, 'data', 'revelstoke_osm.json')
OUT_PATH = os.path.join(ROOT, 'src', '02b_revelstoke_data.js')

# Coverage box (includes Village in W, Mt. Mackenzie & Montana Bowl in E, North Bowl in N, South side in S)
LAT_MIN, LAT_MAX = 50.938, 50.996
LON_MIN, LON_MAX = -118.180, -118.060
GRID_W, GRID_H = 256, 192  # lon columns (W->E), lat rows (S->N)
Z = 13

# Tile grid downloaded
TX0, TX1 = 1406, 1409
TY0, TY1 = 2742, 2744
TILE_PX = 256

def latlon_to_px(lat, lon):
    n = 2 ** Z
    x = (lon + 180.0) / 360.0 * n * TILE_PX - TX0 * TILE_PX
    lat_r = math.radians(lat)
    y = (1.0 - math.log(math.tan(lat_r) + 1.0 / math.cos(lat_r)) / math.pi) / 2.0 * n * TILE_PX - TY0 * TILE_PX
    return x, y

# Stitch tiles
stitched_w = (TX1 - TX0 + 1) * TILE_PX
stitched_h = (TY1 - TY0 + 1) * TILE_PX
mosaic = Image.new('RGB', (stitched_w, stitched_h))
for tx in range(TX0, TX1 + 1):
    for ty in range(TY0, TY1 + 1):
        im = Image.open(os.path.join(DEM_DIR, f'13_{tx}_{ty}.png')).convert('RGB')
        mosaic.paste(im, ((tx - TX0) * TILE_PX, (ty - TY0) * TILE_PX))

pix = mosaic.load()
def sample_elev(lat, lon):
    px, py = latlon_to_px(lat, lon)
    px = max(0.0, min(stitched_w - 1.001, px))
    py = max(0.0, min(stitched_h - 1.001, py))
    ix, iy = int(px), int(py)
    fx, fy = px - ix, py - iy
    def h(x, y):
        r, g, b = pix[x, y]
        return (r * 256.0 + g + b / 256.0) - 32768.0
    h00 = h(ix, iy)
    h10 = h(ix + 1, iy)
    h01 = h(ix, iy + 1)
    h11 = h(ix + 1, iy + 1)
    return (h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy

# Build DEM grid (row 0 = LAT_MIN (south), row H-1 = LAT_MAX (north); col 0 = LON_MIN (west), col W-1 = LON_MAX (east))
elev = [0] * (GRID_W * GRID_H)
min_e, max_e = 1e9, -1e9
for j in range(GRID_H):
    lat = LAT_MIN + (LAT_MAX - LAT_MIN) * j / (GRID_H - 1)
    for i in range(GRID_W):
        lon = LON_MIN + (LON_MAX - LON_MIN) * i / (GRID_W - 1)
        e = sample_elev(lat, lon)
        if e < min_e: min_e = e
        if e > max_e: max_e = e
        elev[j * GRID_W + i] = int(round(e * 4.0))  # 0.25m precision in int16!

print(f'DEM min={min_e:.1f}m max={max_e:.1f}m')

# Verify landmarks
landmarks = [
    ('mt_mackenzie', 'Mt. Mackenzie', 50.9609, -118.0882, 2456),
    ('sub_peak', 'Sub Peak', 50.9616, -118.0972, 2340),
    ('stoke_top', 'The Stoke Top', 50.9588, -118.1008, 2225),
    ('ripper_top', 'The Ripper Top', 50.9735, -118.1066, 2190),
    ('outpost', 'Mackenzie Outpost', 50.9631, -118.1333, 1690),
    ('lodge', 'Revelation Lodge', 50.9557, -118.1518, 790),
    ('village', 'Village Base', 50.9582, -118.1631, 512),
]

# Load OSM pistes & lifts
with open(OSM_PATH) as f:
    osm = json.load(f)

def latlon_to_m(lat, lon, lat0=50.963):
    m_lat = 111320.0
    m_lon = 111320.0 * math.cos(math.radians(lat0))
    return lon * m_lon, lat * m_lat

def dp_simplify(pts, eps_m=12.0):
    if len(pts) <= 2:
        return pts
    # Convert to local metres for perpendicular distance
    x0, y0 = latlon_to_m(pts[0][0], pts[0][1])
    x1, y1 = latlon_to_m(pts[-1][0], pts[-1][1])
    dx, dy = x1 - x0, y1 - y0
    l2 = dx * dx + dy * dy
    max_d = -1.0
    idx = 0
    for i in range(1, len(pts) - 1):
        px, py = latlon_to_m(pts[i][0], pts[i][1])
        if l2 < 1e-6:
            d = math.hypot(px - x0, py - y0)
        else:
            t = max(0.0, min(1.0, ((px - x0) * dx + (py - y0) * dy) / l2))
            d = math.hypot(px - (x0 + t * dx), py - (y0 + t * dy))
        if d > max_d:
            max_d = d
            idx = i
    if max_d > eps_m:
        left = dp_simplify(pts[:idx + 1], eps_m)
        right = dp_simplify(pts[idx:], eps_m)
        return left[:-1] + right
    return [pts[0], pts[-1]]

pistes = []
lifts = []
for el in osm.get('elements', []):
    tags = el.get('tags', {})
    geom = el.get('geometry')
    if not geom or len(geom) < 2:
        continue
    raw = [(round(g['lat'], 5), round(g['lon'], 5)) for g in geom]
    if tags.get('piste:type') == 'downhill':
        simp = dp_simplify(raw, 11.0)
        name = tags.get('name', '')
        diff = tags.get('piste:difficulty', 'intermediate')
        if diff == 'freeride': diff = 'expert'
        # flat [lat, lon, lat, lon, ...]
        flat = []
        for la, lo in simp:
            flat.extend([round(la, 5), round(lo, 5)])
        pistes.append({'n': name, 'd': diff, 'p': flat})
    elif tags.get('aerialway') in ('gondola', 'chair_lift'):
        simp = dp_simplify(raw, 15.0)
        name = tags.get('name', '')
        kind = tags.get('aerialway')
        flat = []
        for la, lo in simp:
            flat.extend([round(la, 5), round(lo, 5)])
        lifts.append({'n': name, 'k': kind, 'p': flat})

# Compute exact lift top/bottom landmarks from actual OSM lifts!
def lift_end(name, pick='top'):
    for lf in lifts:
        if lf['n'] and name.lower() in lf['n'].lower():
            pts = [(lf['p'][i], lf['p'][i + 1]) for i in range(0, len(lf['p']), 2)]
            pts.sort(key=lambda pt: sample_elev(pt[0], pt[1]), reverse=(pick == 'top'))
            la, lo = pts[0]
            return la, lo, round(sample_elev(la, lo))
    return None

for key, label, pick in [
    ('The Stoke', 'The Stoke Top', 'top'),
    ('The Ripper', 'The Ripper Top', 'top'),
    ('Revelation Gondola - Upper', 'Mackenzie Outpost', 'top'),
    ('Revelation Gondola - Upper', 'Revelation Lodge', 'bottom'),
    ('Revelation Gondola - Lower', 'Village Base', 'bottom'),
]:
    res = lift_end(key, pick)
    if res:
        print(f'Lift landmark {label}: lat={res[0]:.5f} lon={res[1]:.5f} dem_elev={res[2]}m')

# Update landmark coords from actual OSM lifts
lm_map = {k: (la, lo, e) for k, _, la, lo, e in landmarks}
for lk, nm, pk in [
    ('stoke_top', 'The Stoke', 'top'),
    ('ripper_top', 'The Ripper', 'top'),
    ('outpost', 'Revelation Gondola - Upper', 'top'),
    ('lodge', 'Revelation Gondola - Upper', 'bottom'),
    ('village', 'Revelation Gondola - Lower', 'bottom'),
]:
    res = lift_end(nm, pk)
    if res:
        lm_map[lk] = (round(res[0], 5), round(res[1], 5), res[2])

# Check real DEM values at landmarks
final_lms = []
for key, label, _, _, official_e in landmarks:
    la, lo, _ = lm_map[key]
    de = sample_elev(la, lo)
    print(f'  {label:20s}: lat={la:.5f} lon={lo:.5f} DEM={de:.1f}m (official {official_e}m)')
    final_lms.append({'id': key, 'n': label, 'lat': la, 'lon': lo, 'e': round(de)})

# Build fast trail-distance + glade mask (uint8 distance in units of 4m, 0=on trail)
# and nearest-piste index grid (uint8, 255 = none, else index into pistes)
INF = 999999.0
dist_grid = [INF] * (GRID_W * GRID_H)
glade_grid = [0] * (GRID_W * GRID_H)
near_idx = [255] * (GRID_W * GRID_H)

m_per_lat = 111320.0
m_per_lon = 111320.0 * math.cos(math.radians(50.967))
d_lat = (LAT_MAX - LAT_MIN) / (GRID_H - 1)
d_lon = (LON_MAX - LON_MIN) / (GRID_W - 1)

def rasterize_segment(idx, p, is_glade, width_m):
    for k in range(0, len(p) - 2, 2):
        la0, lo0 = p[k], p[k + 1]
        la1, lo1 = p[k + 2], p[k + 3]
        i0 = int(max(0, math.floor((min(lo0, lo1) - LON_MIN) / d_lon) - 3))
        i1 = int(min(GRID_W - 1, math.ceil((max(lo0, lo1) - LON_MIN) / d_lon) + 3))
        j0 = int(max(0, math.floor((min(la0, la1) - LAT_MIN) / d_lat) - 3))
        j1 = int(min(GRID_H - 1, math.ceil((max(la0, la1) - LAT_MIN) / d_lat) + 3))
        x0, y0 = (lo0 - LON_MIN) * m_per_lon, (la0 - LAT_MIN) * m_per_lat
        x1, y1 = (lo1 - LON_MIN) * m_per_lon, (la1 - LAT_MIN) * m_per_lat
        dx, dy = x1 - x0, y1 - y0
        l2 = dx * dx + dy * dy
        for j in range(j0, j1 + 1):
            py = j * d_lat * m_per_lat
            for i in range(i0, i1 + 1):
                px = i * d_lon * m_per_lon
                if l2 < 1e-6:
                    d = math.hypot(px - x0, py - y0)
                else:
                    t = max(0.0, min(1.0, ((px - x0) * dx + (py - y0) * dy) / l2))
                    d = math.hypot(px - (x0 + t * dx), py - (y0 + t * dy))
                eff = max(0.0, d - width_m)
                cell = j * GRID_W + i
                if eff < dist_grid[cell]:
                    dist_grid[cell] = eff
                    if eff < 28.0:
                        near_idx[cell] = min(254, idx)
                if is_glade and d < 65.0:
                    glade_grid[cell] = 1

for idx, ps in enumerate(pistes):
    nm = (ps['n'] or '').lower()
    is_glade = ('glade' in nm) or ('conifer' in nm) or ('tree' in nm)
    hw = 22.0 if ps['d'] == 'easy' else (18.0 if ps['d'] == 'intermediate' else 15.0)
    if is_glade:
        hw = 10.0
    rasterize_segment(idx, ps['p'], is_glade, hw)

# Build wider outer DEM (zoom 11, 128x128 covering ~49km x 49km Monashee & Selkirk mountains)
OUTER_DIR = os.path.join(ROOT, 'data', 'rev_outer')
OW, OH = 128, 128
OLAT_MIN, OLAT_MAX = 50.76, 51.16
OLON_MIN, OLON_MAX = -118.46, -117.80
OZ = 11
OTX0, OTX1 = 350, 353
OTY0, OTY1 = 684, 687

def olatlon_to_px(lat, lon):
    n = 2 ** OZ
    x = (lon + 180.0) / 360.0 * n * TILE_PX - OTX0 * TILE_PX
    lat_r = math.radians(lat)
    y = (1.0 - math.log(math.tan(lat_r) + 1.0 / math.cos(lat_r)) / math.pi) / 2.0 * n * TILE_PX - OTY0 * TILE_PX
    return x, y

omosaic = Image.new('RGB', ((OTX1 - OTX0 + 1) * TILE_PX, (OTY1 - OTY0 + 1) * TILE_PX))
for tx in range(OTX0, OTX1 + 1):
    for ty in range(OTY0, OTY1 + 1):
        im = Image.open(os.path.join(OUTER_DIR, f'11_{tx}_{ty}.png')).convert('RGB')
        omosaic.paste(im, ((tx - OTX0) * TILE_PX, (ty - OTY0) * TILE_PX))
opix = omosaic.load()
ow_px, oh_px = omosaic.size

def sample_outer(lat, lon):
    px, py = olatlon_to_px(lat, lon)
    px = max(0.0, min(ow_px - 1.001, px))
    py = max(0.0, min(oh_px - 1.001, py))
    ix, iy = int(px), int(py)
    fx, fy = px - ix, py - iy
    def h(x, y):
        r, g, b = opix[x, y]
        return (r * 256.0 + g + b / 256.0) - 32768.0
    return (h(ix, iy) * (1 - fx) + h(ix + 1, iy) * fx) * (1 - fy) + (h(ix, iy + 1) * (1 - fx) + h(ix + 1, iy + 1) * fx) * fy

outer_elev = [0] * (OW * OH)
for j in range(OH):
    lat = OLAT_MIN + (OLAT_MAX - OLAT_MIN) * j / (OH - 1)
    for i in range(OW):
        lon = OLON_MIN + (OLON_MAX - OLON_MIN) * i / (OW - 1)
        outer_elev[j * OW + i] = int(round(sample_outer(lat, lon) * 2.0))  # 0.5m precision in int16!
outer_b64 = base64.b64encode(struct.pack('<' + 'h' * len(outer_elev), *outer_elev)).decode('ascii')

# Pack grids as base64
elev_bytes = struct.pack('<' + 'h' * len(elev), *elev)
elev_b64 = base64.b64encode(elev_bytes).decode('ascii')

# Distance clipped to 0..255 (2m per unit? Let's do 1m per unit capped at 255m for super crisp edges!)
dist_u8 = bytearray(int(max(0, min(255, round(d)))) for d in dist_grid)
dist_b64 = base64.b64encode(bytes(dist_u8)).decode('ascii')

# Named trail index (only store piste index -> name, diff)
glade_u8 = bytearray(glade_grid)
glade_b64 = base64.b64encode(bytes(glade_u8)).decode('ascii')

near_u8 = bytearray(near_idx)
near_b64 = base64.b64encode(bytes(near_u8)).decode('ascii')

# Origin anchored at Sub Peak / Stoke top area? Better: anchor at Village/center for clean floating point,
# and rotate so world -Z points WEST (downhill from Mt. Mackenzie toward Village & Columbia River!)
# worldX = (lat - LAT_0) * m_per_lat   (North = +X = right when facing West downhill!)
# worldZ = (lon - LON_0) * m_per_lon   (East = +Z, so West = -Z = straight downhill!)
LAT_0 = 50.9616
LON_0 = -118.0972

js = f'''// Real-world Revelstoke Mountain Resort data (DEM from AWS Terrarium z13, trails & lifts from OpenStreetMap)
// Generated by tools/build-revelstoke-data.py — offline, zero runtime network fetches.
const REVELSTOKE = (() => {{
  const W = {GRID_W}, H = {GRID_H};
  const latMin = {LAT_MIN}, latMax = {LAT_MAX}, lonMin = {LON_MIN}, lonMax = {LON_MAX};
  const lat0 = {LAT_0}, lon0 = {LON_0};
  const mLat = {m_per_lat:.4f}, mLon = {m_per_lon:.4f};
  const baseElev = 512.0; // Village base elevation (m) subtracted for world Y

  function b64ToU8(s) {{
    const bin = atob(s), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }}
  const elevRaw = new Int16Array(b64ToU8('{elev_b64}').buffer);
  const outerW = {OW}, outerH = {OH};
  const oLatMin = {OLAT_MIN}, oLatMax = {OLAT_MAX}, oLonMin = {OLON_MIN}, oLonMax = {OLON_MAX};
  const outerRaw = new Int16Array(b64ToU8('{outer_b64}').buffer);
  const distRaw = b64ToU8('{dist_b64}');
  const gladeRaw = b64ToU8('{glade_b64}');
  const nearRaw = b64ToU8('{near_b64}');

  // Coordinate conversions:
  // World -Z points WEST (downhill toward Columbia River & Village)
  // World +X points NORTH (skier's right toward North Bowl & The Ripper)
  const llToXZ = (lat, lon) => [(lat - lat0) * mLat, (lon - lon0) * mLon];
  const xzToLL = (x, z) => [lat0 + x / mLat, lon0 + z / mLon];

  function outerAtLL(lat, lon) {{
    const fi = Math.max(0, Math.min(outerW - 1.001, (lon - oLonMin) / (oLonMax - oLonMin) * (outerW - 1)));
    const fj = Math.max(0, Math.min(outerH - 1.001, (lat - oLatMin) / (oLatMax - oLatMin) * (outerH - 1)));
    const i = fi | 0, j = fj | 0, fx = fi - i, fy = fj - j, o = j * outerW + i;
    const h00 = outerRaw[o], h10 = outerRaw[o + 1], h01 = outerRaw[o + outerW], h11 = outerRaw[o + outerW + 1];
    return ((h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy) * 0.5;
  }}
  function elevAtLL(lat, lon) {{
    // Inside the high-res zoom-13 resort box, blend smoothly into the 49km x 49km outer Monashee/Selkirk DEM
    const dx = Math.min(lon - lonMin, lonMax - lon);
    const dy = Math.min(lat - latMin, latMax - lat);
    const edge = Math.min(dx / 0.006, dy / 0.004);
    if (edge <= 0) return outerAtLL(lat, lon);
    const fi = Math.max(0, Math.min(W - 1.001, (lon - lonMin) / (lonMax - lonMin) * (W - 1)));
    const fj = Math.max(0, Math.min(H - 1.001, (lat - latMin) / (latMax - latMin) * (H - 1)));
    const i = fi | 0, j = fj | 0, fx = fi - i, fy = fj - j, o = j * W + i;
    const h00 = elevRaw[o], h10 = elevRaw[o + 1], h01 = elevRaw[o + W], h11 = elevRaw[o + W + 1];
    const inner = ((h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy) * 0.25;
    if (edge >= 1) return inner;
    const k = edge * edge * (3 - 2 * edge);
    return outerAtLL(lat, lon) * (1 - k) + inner * k;
  }}
  function elevAtXZ(x, z) {{
    const lat = lat0 + x / mLat, lon = lon0 + z / mLon;
    return elevAtLL(lat, lon);
  }}
  function trailDistAtXZ(x, z) {{
    const lat = lat0 + x / mLat, lon = lon0 + z / mLon;
    const fi = Math.max(0, Math.min(W - 1.001, (lon - lonMin) / (lonMax - lonMin) * (W - 1)));
    const fj = Math.max(0, Math.min(H - 1.001, (lat - latMin) / (latMax - latMin) * (H - 1)));
    const i = fi | 0, j = fj | 0, fx = fi - i, fy = fj - j, o = j * W + i;
    const a = distRaw[o], b = distRaw[o + 1], c = distRaw[o + W], d = distRaw[o + W + 1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }}
  function isGladeAtXZ(x, z) {{
    const lat = lat0 + x / mLat, lon = lon0 + z / mLon;
    const i = Math.max(0, Math.min(W - 1, Math.round((lon - lonMin) / (lonMax - lonMin) * (W - 1))));
    const j = Math.max(0, Math.min(H - 1, Math.round((lat - latMin) / (latMax - latMin) * (H - 1))));
    return gladeRaw[j * W + i];
  }}
  function nearestPisteAtXZ(x, z) {{
    const lat = lat0 + x / mLat, lon = lon0 + z / mLon;
    const i = Math.max(0, Math.min(W - 1, Math.round((lon - lonMin) / (lonMax - lonMin) * (W - 1))));
    const j = Math.max(0, Math.min(H - 1, Math.round((lat - latMin) / (latMax - latMin) * (H - 1))));
    const idx = nearRaw[j * W + i];
    return idx < pistes.length ? pistes[idx] : null;
  }}

  const landmarks = {json.dumps(final_lms, separators=(',', ':'))};
  const lifts = {json.dumps(lifts, separators=(',', ':'))};
  const pistes = {json.dumps(pistes, separators=(',', ':'))};

  return {{ W, H, latMin, latMax, lonMin, lonMax, lat0, lon0, mLat, mLon, baseElev, llToXZ, xzToLL, elevAtLL, elevAtXZ, trailDistAtXZ, isGladeAtXZ, nearestPisteAtXZ, landmarks, lifts, pistes }};
}})();
'''

with open(OUT_PATH, 'w') as f:
    f.write(js)
print(f'Wrote {OUT_PATH}: {len(js)/1024:.1f} KB ({len(pistes)} pistes, {len(lifts)} lifts, {len(final_lms)} landmarks)')
