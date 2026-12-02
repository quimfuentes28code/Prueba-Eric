"""Genera los datos del mapa 3D a partir de la imagen original.

Uso:  python3 tools/build_data.py [--preview DIR]

Salida (en public/data):
  height.bin    Uint16, HW x HH, alturas codificadas (ver meta.json)
  regions.png   índice de región por píxel (HW x HH)
  emissive.png  máscara de brillo (lava, reactores) a resolución de la textura
  trees.bin     instancias de vegetación (ver formato en write_trees)
  meta.json     dimensiones, escalas, nombres de regiones
Y en public/assets:
  map.jpg       textura de color del terreno
"""
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(__file__))
from regions import (REGIONS, RID, NORTH_LAND, LAND_POLYS, PORTAL, PORTAL_ISLANDS,  # noqa: E402
                     SWAMP_ZONE, INNER_SEA, VOLCANOES, MESETA, CHERRY_HILLS)
from landmarks import LANDMARKS  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "mapa_original.jpg")
OUT_DATA = os.path.join(ROOT, "public", "data")
OUT_ASSETS = os.path.join(ROOT, "public", "assets")

IW, IH = 2000, 1500          # imagen original
HW, HH = 1000, 750           # resolución del heightmap (1 muestra cada 2 px)
SEA = 0.0                    # nivel del mar (unidades del mundo)
HMIN, HMAX = -40.0, 160.0    # rango de codificación de alturas

RNG = np.random.default_rng(1234)


# ---------------------------------------------------------------- utilidades
def poly_mask(points, w=IW, h=IH, scale=1.0):
    img = Image.new("L", (w, h), 0)
    ImageDraw.Draw(img).polygon([(x * scale, y * scale) for x, y in points], fill=255)
    return np.array(img) > 127


def ellipse_mask(cx, cy, rx, ry, w=IW, h=IH, scale=1.0):
    yy, xx = np.mgrid[0:h, 0:w]
    return ((xx - cx * scale) / (rx * scale)) ** 2 + ((yy - cy * scale) / (ry * scale)) ** 2 <= 1.0


def fbm(h, w, base, octaves=5, persistence=0.5, seed=0):
    """Ruido fractal suave en [−1, 1] aproximado: suma de rejillas aleatorias interpoladas."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, total, cells = 1.0, 0.0, base
    for _ in range(octaves):
        gh, gw = max(2, int(h / cells) + 3), max(2, int(w / cells) + 3)
        grid = rng.uniform(-1, 1, (gh, gw)).astype(np.float32)
        z = nd.zoom(grid, (h / (gh - 3) * 1.0, w / (gw - 3) * 1.0), order=3, mode="reflect")
        out += amp * z[:h, :w]
        total += amp
        amp *= persistence
        cells /= 2.0
    return out / total


def ridged(h, w, base, octaves=5, seed=0):
    n = fbm(h, w, base, octaves, 0.55, seed)
    return 1.0 - np.abs(n) * 2.2


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- 1. regiones
def build_regions(img):
    arr = img.astype(np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    lum = (r + g + b) / 3

    # Agua por color: azul dominante.
    water = (b - r) > 14
    water = nd.median_filter(water.astype(np.uint8), 9) > 0
    north = poly_mask(NORTH_LAND)
    water &= ~north
    land = ~water

    reg = np.full((IH, IW), RID["ocean"], np.uint8)
    # Agua: profunda vs somera por luminosidad (suavizada).
    lum_s = nd.gaussian_filter(lum, 6)
    inner = poly_mask(INNER_SEA)
    near_land = nd.distance_transform_edt(water) < 14
    reg[water & (lum_s >= 118) & (inner | near_land)] = RID["shallow"]

    paint = np.zeros((IH, IW), np.uint8)
    for key, pts in LAND_POLYS:
        m = poly_mask(pts)
        paint[m] = RID[key]
    # Tierra no cubierta por ningún polígono: región del vecino más cercano pintado.
    unpainted = land & (paint == 0)
    if unpainted.any():
        idx = nd.distance_transform_edt(paint == 0, return_distances=False, return_indices=True)
        paint = paint[idx[0], idx[1]]
    reg[land] = paint[land]

    # Pantano: agua dentro de la zona del pantano.
    sw = poly_mask(SWAMP_ZONE)
    reg[water & sw] = RID["swamp"]

    # Portal: el interior del anillo es agua somera; islas forzadas como tierra.
    ring = ellipse_mask(PORTAL["cx"], PORTAL["cy"], PORTAL["r"] + 8, PORTAL["r"] + 8)
    reg[ring] = RID["shallow"]
    for cx, cy, rx, ry, _ in PORTAL_ISLANDS:
        reg[ellipse_mask(cx, cy, rx, ry)] = RID["portal"]
    return reg, lum


def preview_regions(img, reg, path):
    pal = np.array([
        [20, 50, 80], [90, 190, 220], [190, 230, 255], [140, 140, 160], [80, 110, 110],
        [235, 235, 240], [200, 60, 10], [190, 160, 100], [110, 130, 80], [60, 110, 30],
        [30, 80, 70], [230, 90, 140], [170, 210, 80], [30, 90, 20], [220, 150, 40],
        [170, 70, 50], [120, 90, 60], [240, 220, 160], [255, 255, 0]], np.uint8)
    col = pal[reg]
    out = (img * 0.45 + col * 0.55).astype(np.uint8)
    Image.fromarray(out).resize((1000, 750)).save(path)


# ---------------------------------------------------------------- 2. alturas
def region_masks_half(reg_h):
    return {k: (reg_h == i) for i, k, _ in REGIONS}


def build_heights(img, reg, lum):
    h, w = HH, HW
    s = IW / HW  # 2 px de imagen por muestra
    reg_h = reg[::2, ::2]
    lum_h = nd.zoom(nd.gaussian_filter(lum, 1.0), 0.5, order=1)[:h, :w]
    M = region_masks_half(reg_h)
    water = M["ocean"] | M["shallow"] | M["swamp"]
    land = ~water

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    n1 = fbm(h, w, 60, 5, 0.5, 1)
    n2 = fbm(h, w, 18, 4, 0.5, 2)
    rid = ridged(h, w, 34, 5, 3)

    def inside_dist(mask):
        return nd.distance_transform_edt(mask)

    def lnorm(region_mask, lo_pct=5, hi_pct=97, sigma=2.5):
        L = nd.gaussian_filter(lum_h, sigma)
        vals = L[region_mask]
        if vals.size == 0:
            return np.zeros_like(L)
        lo, hi = np.percentile(vals, lo_pct), np.percentile(vals, hi_pct)
        return np.clip((L - lo) / (hi - lo + 1e-6), 0, 1)

    H = {}
    H["icelake"] = np.full((h, w), 0.9, np.float32) + 0.15 * n2
    # Cordillera: luminancia (cumbres nevadas claras) + ruido ridged
    Ln = lnorm(M["snowmtn"])
    edge = smoothstep(0, 22, inside_dist(M["snowmtn"]))
    mt = np.clip(0.45 * rid + 0.55 * Ln + 0.15 * n2, 0, 1.2)
    H["snowmtn"] = 16 + 105 * (mt ** 1.6) * (0.35 + 0.65 * edge)
    H["snowforest"] = 9 + 5 * n1 + 2 * n2
    H["tundra"] = 3.2 + 2.2 * n1 + 0.6 * n2
    # Volcanes
    vol = 7 + 4 * n1 + 3 * rid
    for (vx, vy, vh, vr, vc) in VOLCANOES:
        d = np.hypot(xx - vx / s, yy - vy / s) * s  # en px de imagen
        cone = vh * np.clip(1 - d / vr, 0, 1) ** 1.35
        if vc > 0:
            crater = np.clip(1 - d / vc, 0, 1)
            cone = cone - vh * 0.28 * smoothstep(0, 1, crater) ** 0.7
        vol = np.maximum(vol, cone + 4 * n2 * np.clip(1 - d / vr, 0, 1))
    H["volcano"] = vol
    Lh = lnorm(M["highlands"])
    edge = smoothstep(0, 16, inside_dist(M["highlands"]))
    mh = np.clip(0.5 * rid + 0.5 * Lh, 0, 1.2)
    H["highlands"] = 9 + 62 * (mh ** 1.7) * (0.3 + 0.7 * edge)
    H["pines"] = 6.5 + 6 * n1 + 1.5 * n2
    jung = 5.5 + 5 * n1 + 1.5 * n2
    mes = nd.gaussian_filter(poly_mask(MESETA, w, h, 1 / s).astype(np.float32), 1.6) + 0.35 * n2
    H["jungle"] = jung + 17 * smoothstep(0.25, 0.75, mes)
    ch = 6.5 + 6 * n1 + 1.5 * n2
    hills = nd.gaussian_filter(poly_mask(CHERRY_HILLS, w, h, 1 / s).astype(np.float32), 6)
    H["cherry"] = ch + 34 * hills * np.clip(0.4 + 0.8 * rid, 0, 1.2)
    H["meadow"] = 3.5 + 3 * n1 + 0.8 * n2
    H["forest"] = 6 + 5.5 * n1 + 1.5 * n2
    H["savanna"] = 3.2 + 2.4 * n1 + 0.6 * n2
    # Cañón: mesetas aterrazadas guiadas por la luminancia
    Lc = lnorm(M["canyon"], 5, 95, 1.2)
    cm = 0.55 * Lc + 0.45 * (n2 * 0.5 + 0.5)
    mesa = smoothstep(0.46, 0.58, cm)
    raw = 3.5 + 30 * mesa + 4 * smoothstep(0.55, 0.8, cm)
    terr = np.floor(raw / 6.5) * 6.5 + 6.5 * smoothstep(0.7, 1.0, (raw / 6.5) % 1.0)
    edge = smoothstep(0, 8, inside_dist(M["canyon"]))
    H["canyon"] = 3.5 + (terr - 3.5) * edge
    H["deadlands"] = 3.2 + 2.2 * n1 + 0.6 * n2
    dune = 1 - np.abs(np.sin((xx * 0.62 + yy * 0.42) / 5.2 + 3.0 * n1))
    dune2 = 1 - np.abs(np.sin((xx * -0.4 + yy * 0.7) / 7.5 + 2.0 * n2))
    H["desert"] = 2.6 + 3.2 * dune ** 2.2 + 1.6 * dune2 ** 2 + 2.0 * n1
    H["portal"] = np.full((h, w), 2.0, np.float32)

    # Mezcla suave entre regiones de tierra
    land_keys = [k for _, k, _ in REGIONS if k not in ("ocean", "shallow", "swamp")]
    acc = np.zeros((h, w), np.float32)
    wsum = np.zeros((h, w), np.float32)
    for k in land_keys:
        m = M[k].astype(np.float32)
        if m.sum() == 0:
            continue
        wk = nd.gaussian_filter(m, 3.0 if k not in ("portal", "icelake") else 1.0)
        acc += wk * H[k]
        wsum += wk
    blended = np.where(wsum > 1e-4, acc / np.maximum(wsum, 1e-4), 3.0)

    # Costa: rampa de playa
    dl = nd.distance_transform_edt(land)
    dw = nd.distance_transform_edt(water)
    coast = smoothstep(0, 7, dl)
    out = np.where(land, 0.45 + (blended - 0.45) * coast, 0)
    # Profundidades de agua
    deep = -2.5 - 32 * smoothstep(0, 45, dw)
    shal = -1.0 - 6.5 * smoothstep(0, 22, dw)
    swmp = -0.6 - 1.4 * smoothstep(0, 5, dw)
    out = np.where(M["ocean"], deep, out)
    out = np.where(M["shallow"], shal, out)
    out = np.where(M["swamp"], swmp, out)
    # Islas del portal: forma redondeada
    for cx, cy, rx, ry, _ in PORTAL_ISLANDS:
        d = np.sqrt(((xx - cx / s) / (rx / s)) ** 2 + ((yy - cy / s) / (ry / s)) ** 2)
        isl = 0.4 + 3.2 * np.clip(1 - d, 0, 1) ** 0.6 + 0.5 * n2
        out = np.where(d < 1.0, isl, out)

    # Allanar zonas de monumentos
    for lm in LANDMARKS:
        if lm.get("flatpoly"):
            m = poly_mask(lm["flatpoly"], w, h, 1 / s)
            target = max(1.5, float(np.median(out[m])))
            wgt = smoothstep(0.1, 0.9, nd.gaussian_filter(m.astype(np.float32), 3))
            out = out * (1 - wgt) + target * wgt
            lm["_h"] = target
        elif lm.get("flat", 0) > 0:
            r = lm["flat"] / s
            d = np.hypot(xx - lm["x"] / s, yy - lm["y"] / s)
            core = d < r * 0.8
            vals = out[core & land] if (core & land).any() else out[core]
            target = max(1.3, float(np.median(vals)))
            wgt = smoothstep(r, r * 0.55, d)
            out = out * (1 - wgt) + target * wgt
            lm["_h"] = target
    # Peñasco del faro
    lh = next(l for l in LANDMARKS if l["id"] == "faro")
    d = np.hypot(xx - lh["x"] / s, yy - lh["y"] / s) * s
    bump = 4.0 * smoothstep(10, 3, d) - 0.6
    out = np.where(d < 10, np.maximum(out, bump), out)

    out = nd.gaussian_filter(out, 0.7)
    return out.astype(np.float32), reg_h


def sample_bilinear(H, px, py):
    """Altura en coordenadas de píxel de imagen (arrays)."""
    x = np.clip(px / (IW / HW), 0, HW - 1.001)
    y = np.clip(py / (IH / HH), 0, HH - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = x - x0, y - y0
    a = H[y0, x0] * (1 - fx) + H[y0, x0 + 1] * fx
    b = H[y0 + 1, x0] * (1 - fx) + H[y0 + 1, x0 + 1] * fx
    return a * (1 - fy) + b * fy


# ---------------------------------------------------------------- 3. emisivo (lava)
def build_emissive(img, reg):
    a = img.astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    hot = (r > 175) & (g > 60) & (b < 110) & ((r - b) > 110) & ((r - g) > 25)
    zone = (reg == RID["volcano"])
    mask = (hot & zone).astype(np.float32)
    mask = np.clip(nd.gaussian_filter(mask, 1.2) * 1.6, 0, 1)
    em = (a * mask[..., None])
    em[..., 0] = np.clip(em[..., 0] * 1.1, 0, 255)
    return em.astype(np.uint8)


# ---------------------------------------------------------------- 4. vegetación
T = dict(SNOWPINE=0, PINE=1, JUNGLE=2, PALM=3, OAK=4, CHERRY=5, ACACIA=6, POPLAR=7, DEAD=8,
         CACTUS=9, BUSH=10, SWAMPTREE=11, ROCK=12)

# región -> (spacing px, umbral de textura (desv. típica local), [(tipo, peso)], escala base)
VEG = {
    "snowforest": (6.5, 10, [("SNOWPINE", 1)], 1.0),
    "snowmtn": (8.0, 14, [("SNOWPINE", 1)], 0.95),
    "tundra": (11.0, 22, [("SNOWPINE", 1)], 0.9),
    "pines": (6.5, 11, [("PINE", 1)], 1.0),
    "jungle": (7.0, 12, [("JUNGLE", 0.62), ("PALM", 0.38)], 1.0),
    "highlands": (12.0, 16, [("BUSH", 0.7), ("PALM", 0.3)], 0.9),
    "volcano": (22.0, 18, [("DEAD", 1)], 0.8),
    "cherry": (7.0, 12, [("CHERRY", 1)], 1.0),
    "meadow": (26.0, 15, [("OAK", 1)], 0.9),
    "forest": (6.8, 10, [("OAK", 1)], 1.05),
    "savanna": (10.0, 13, [("ACACIA", 0.55), ("POPLAR", 0.45)], 1.0),
    "deadlands": (13.0, 14, [("DEAD", 0.75), ("BUSH", 0.25)], 0.9),
    "desert": (24.0, 0, [("CACTUS", 0.75), ("ROCK", 0.25)], 0.8),
    "canyon": (40.0, 0, [("ROCK", 1)], 1.0),
}


def build_trees(img, reg, H):
    a = img.astype(np.float32)
    lum = a.mean(-1)
    mu = nd.uniform_filter(lum, 9)
    var = nd.uniform_filter(lum * lum, 9) - mu * mu
    std = np.sqrt(np.clip(var, 0, None))
    col_s = np.stack([nd.gaussian_filter(a[..., c], 2.0) for c in range(3)], -1)

    # Zonas sin vegetación: monumentos
    yy, xx = np.mgrid[0:IH, 0:IW]
    clear = np.zeros((IH, IW), bool)
    for lm in LANDMARKS:
        if lm.get("clear", 0) > 0:
            clear |= (xx - lm["x"]) ** 2 + (yy - lm["y"]) ** 2 < lm["clear"] ** 2
        if lm.get("flatpoly"):
            clear |= poly_mask(lm["flatpoly"])
    # recinto de mamuts y meseta despejada parcialmente
    clear |= poly_mask([(1335, 300), (1580, 300), (1580, 515), (1335, 515)])
    swamp_zone = nd.distance_transform_edt(reg != RID["swamp"]) < 22
    # Pendiente (en unidades): evitar árboles en paredes muy empinadas
    gy, gx = np.gradient(H)
    slope = np.hypot(gx, gy) / (IW / HW)

    rng = np.random.default_rng(77)
    out = []
    names = {i: k for i, k, _ in REGIONS}
    for rid_, key in names.items():
        if key not in VEG:
            continue
        spacing, thr, types, base = VEG[key]
        mask = (reg == rid_)
        ys, xs = np.nonzero(mask)
        if len(xs) == 0:
            continue
        x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
        gx_ = np.arange(x0, x1, spacing)
        gy_ = np.arange(y0, y1, spacing * 0.866)
        GX, GY = np.meshgrid(gx_, gy_)
        GX = GX + (np.arange(GY.shape[0])[:, None] % 2) * spacing * 0.5
        px = GX.ravel() + rng.uniform(-0.45, 0.45, GX.size) * spacing
        py = GY.ravel() + rng.uniform(-0.45, 0.45, GX.size) * spacing
        ix, iy = np.clip(px.astype(int), 0, IW - 1), np.clip(py.astype(int), 0, IH - 1)
        ok = mask[iy, ix] & ~clear[iy, ix]
        if thr > 0:
            ok &= std[iy, ix] > thr * rng.uniform(0.75, 1.25, ix.size)
        hy = sample_bilinear(H, px, py)
        ok &= hy > 0.6
        sl = slope[np.clip((py / 2).astype(int), 0, HH - 1), np.clip((px / 2).astype(int), 0, HW - 1)]
        ok &= sl < (2.2 if key not in ("snowmtn", "highlands") else 1.4)
        if key == "snowmtn":
            ok &= hy < 52
        if key in ("forest", "meadow", "jungle", "cherry", "pines"):
            cc = col_s[iy, ix]
            mx, mn = cc.max(-1), cc.min(-1)
            sat = (mx - mn) / np.maximum(mx, 1)
            ok &= (sat > 0.2) & (cc[:, 2] < cc[:, 1] + 6)
            if key != "cherry":
                ok &= cc[:, 1] > cc[:, 0] * 0.88
        px, py, hy, ix, iy = px[ok], py[ok], hy[ok], ix[ok], iy[ok]
        tnames = [t for t, _ in types]
        tw = np.array([w_ for _, w_ in types], float)
        choice = rng.choice(len(tnames), size=len(px), p=tw / tw.sum())
        for j in range(len(px)):
            tname = tnames[choice[j]]
            if key == "jungle" and swamp_zone[iy[j], ix[j]]:
                tname = "SWAMPTREE"
            c = col_s[iy[j], ix[j]] if tname not in ("CHERRY",) else a[iy[j], ix[j]] * 0.6 + col_s[iy[j], ix[j]] * 0.4
            if key == "highlands":
                c = c * 0.35 + np.array([120, 140, 40]) * 0.65
            sc = base * rng.uniform(0.78, 1.25)
            out.append((px[j], hy[j], py[j], T[tname], c, sc, rng.uniform(0, 1)))

    # Islas del portal
    for cx, cy, rx, ry, biome in PORTAL_ISLANDS:
        n = {"pines": 16, "meadow": 5, "desert": 2, "grass": 1, "snow": 0}[biome]
        t = {"pines": "PINE", "meadow": "OAK", "desert": "CACTUS", "grass": "BUSH", "snow": "PINE"}[biome]
        for _ in range(n):
            ang, rr = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(0, 1)) * 0.7
            px_, py_ = cx + np.cos(ang) * rx * rr, cy + np.sin(ang) * ry * rr
            hy_ = float(sample_bilinear(H, np.array([px_]), np.array([py_]))[0])
            c = col_s[int(py_), int(px_)]
            out.append((px_, hy_, py_, T[t], c, rng.uniform(0.6, 0.85), rng.uniform(0, 1)))
    return out


def write_trees(trees, path):
    """Formato: por instancia 20 bytes -> f32 x, f32 y, f32 z (mundo), u8 tipo, u8 r, u8 g, u8 b,
    u8 escala*50, u8 rot*255, u16 relleno."""
    with open(path, "wb") as f:
        for px, hy, py, t, c, sc, rot in trees:
            f.write(struct.pack("<fffBBBBBBH", px - IW / 2, hy, py - IH / 2, t,
                                int(np.clip(c[0], 0, 255)), int(np.clip(c[1], 0, 255)),
                                int(np.clip(c[2], 0, 255)), int(np.clip(sc * 50, 0, 255)),
                                int(rot * 255) & 255, 0))


# ---------------------------------------------------------------- main
def main():
    img = np.array(Image.open(SRC).convert("RGB"))
    reg, lum = build_regions(img)
    prev = None
    if "--preview" in sys.argv:
        prev = sys.argv[sys.argv.index("--preview") + 1]
        os.makedirs(prev, exist_ok=True)
        preview_regions(img, reg, os.path.join(prev, "regions.png"))
    H, reg_h = build_heights(img, reg, lum)
    print("alturas: min %.1f max %.1f" % (H.min(), H.max()))
    os.makedirs(OUT_DATA, exist_ok=True)
    os.makedirs(OUT_ASSETS, exist_ok=True)
    q = np.clip((H - HMIN) / (HMAX - HMIN), 0, 1)
    (q * 65535).astype("<u2").tofile(os.path.join(OUT_DATA, "height.bin"))
    Image.fromarray(reg_h).save(os.path.join(OUT_DATA, "regions.png"))
    em = build_emissive(img, reg)
    Image.fromarray(em).save(os.path.join(OUT_ASSETS, "emissive.png"), optimize=True)
    Image.fromarray(img).save(os.path.join(OUT_ASSETS, "map.jpg"), quality=93)
    Image.fromarray(img).resize((500, 375), Image.LANCZOS).save(os.path.join(OUT_ASSETS, "minimap.jpg"), quality=85)
    trees = build_trees(img, reg, H)
    write_trees(trees, os.path.join(OUT_DATA, "trees.bin"))
    counts = np.bincount([t[3] for t in trees], minlength=len(T))
    print("árboles:", len(trees), dict(zip(T.keys(), counts.tolist())))

    def world_h(x, y):
        return float(sample_bilinear(H, np.array([x], float), np.array([y], float))[0])
    meta = dict(
        width=IW, depth=IH, hw=HW, hh=HH, hmin=HMIN, hmax=HMAX, sea=SEA,
        regions=[dict(id=i, key=k, name=n) for i, k, n in REGIONS],
        portal=dict(x=PORTAL["cx"] - IW / 2, z=PORTAL["cy"] - IH / 2, r=PORTAL["r"]),
        volcanoes=[dict(x=v[0] - IW / 2, z=v[1] - IH / 2, h=world_h(v[0], v[1]), crater=v[4]) for v in VOLCANOES],
        landmarks=[dict(id=l["id"], type=l["type"], name=l["name"], x=l["x"] - IW / 2, z=l["y"] - IH / 2,
                        h=l.get("_h", world_h(l["x"], l["y"])), groundH=world_h(l["x"], l["y"]))
                   for l in LANDMARKS],
        treeTypes=list(T.keys()),
    )
    with open(os.path.join(OUT_DATA, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    if prev:
        hv = ((H - H.min()) / (H.max() - H.min()) * 255).astype(np.uint8)
        Image.fromarray(hv).save(os.path.join(prev, "height.png"))
        # Vista con sombreado + árboles
        gy, gx = np.gradient(H)
        shade = np.clip(0.6 + (gx * -0.6 + gy * -0.6) * 0.5, 0, 1.4)
        base = np.array(Image.fromarray(img).resize((HW, HH)), np.float32)
        sh = (base * shade[..., None]).clip(0, 255).astype(np.uint8)
        im = Image.fromarray(sh)
        dr = ImageDraw.Draw(im)
        for px, hy, py, t, c, sc, rot in trees[::3]:
            dr.point((px / 2, py / 2), fill=(255, 0, 255))
        im.save(os.path.join(prev, "shaded.png"))
    print("ok")


if __name__ == "__main__":
    main()
