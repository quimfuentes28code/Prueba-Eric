"""Exporta los datos del mapa a formatos que Unreal Engine 5 importa directamente.

Uso:  python3 tools/export_unreal.py [--metros-por-unidad 4] [--exageracion 1.0]

Entrada: public/data (generado por build_data.py) y tools/mapa_original.jpg
Salida (unreal/Import):
  heightmap_2017x1513.png   PNG 16 bits en escala de grises para el Landscape
  capas/<Capa>.png          mapas de peso (8 bits) para las capas del material del Landscape
  basecolor_2048.png        la ilustración original en 2048x2048 (color del terreno a gran escala)
  regiones.png              índice de región por píxel (referencia)
  arboles.csv               una fila por árbol: tipo, posición (cm), giro, escala, color
  lugares.csv               los 31 lugares: id, nombre, tipo, posición (cm)
  ajustes_importacion.json  valores exactos de escala y posición del Landscape
"""
import argparse
import csv
import json
import os
import struct

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "public", "data")
OUT = os.path.join(ROOT, "unreal", "Import")

# Tamaño del Landscape: (componentes x 63 quads) + 1. 32 x 24 componentes mantiene la proporción 4:3.
LW, LH = 2017, 1513

# Capas del material del terreno y qué regiones pintan cada una
LAYERS = {
    "Nieve": ["snowmtn", "snowforest", "tundra"],
    "Hielo": ["icelake"],
    "Volcanico": ["volcano"],
    "Roca": ["highlands"],
    "Hierba": ["meadow", "cherry", "portal"],
    "SueloBosque": ["pines", "forest", "jungle"],
    "HierbaSeca": ["savanna", "deadlands"],
    "Arena": ["desert"],
    "RocaRoja": ["canyon"],
    "Barro": [],
    "FondoMarino": ["ocean", "shallow", "swamp"],
}

TREE_TYPES = ["SNOWPINE", "PINE", "JUNGLE", "PALM", "OAK", "CHERRY", "ACACIA", "POPLAR", "DEAD",
              "CACTUS", "BUSH", "SWAMPTREE", "ROCK"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--metros-por-unidad", type=float, default=4.0,
                    help="metros reales por píxel de la imagen original (4 => mapa de 8 x 6 km)")
    ap.add_argument("--exageracion", type=float, default=1.0, help="multiplicador vertical del relieve")
    args = ap.parse_args()
    U = args.metros_por_unidad * 100.0          # cm por unidad
    VZ = args.exageracion

    meta = json.load(open(os.path.join(DATA, "meta.json"), encoding="utf-8"))
    hw, hh = meta["hw"], meta["hh"]
    W, D = meta["width"], meta["depth"]
    q = np.fromfile(os.path.join(DATA, "height.bin"), dtype="<u2").reshape(hh, hw).astype(np.float64)
    H = meta["hmin"] + q / 65535.0 * (meta["hmax"] - meta["hmin"])   # unidades del mundo
    reg = np.array(Image.open(os.path.join(DATA, "regions.png")))
    keys = {r["key"]: r["id"] for r in meta["regions"]}

    os.makedirs(os.path.join(OUT, "capas"), exist_ok=True)

    # ------------------------------------------------ heightmap
    # Muestra (i, j) del heightmap original = píxel (2i, 2j). Vértice k del Landscape = píxel k * W / (LW - 1).
    ys = np.linspace(0, (D - 1) / 2.0, LH) * ((hh - 1) / ((D - 1) / 2.0))
    xs = np.linspace(0, (W - 1) / 2.0, LW) * ((hw - 1) / ((W - 1) / 2.0))
    gy, gx = np.meshgrid(ys, xs, indexing="ij")
    Hl = nd.map_coordinates(H, [gy, gx], order=3, mode="nearest")
    Hcm = Hl * U * VZ
    hmin, hmax = float(Hcm.min()), float(Hcm.max())
    zloc = (hmin + hmax) / 2.0
    zscale = (hmax - hmin) * 1.02 * 128.0 / 65535.0     # 2 % de margen
    val = np.clip(np.round((Hcm - zloc) / zscale * 128.0 + 32768.0), 0, 65535).astype(np.uint16)
    Image.fromarray(val).save(os.path.join(OUT, f"heightmap_{LW}x{LH}.png"))
    quad = W * U / (LW - 1)
    print(f"heightmap: {LW}x{LH}, alturas {hmin / 100:.0f} m .. {hmax / 100:.0f} m")

    # ------------------------------------------------ capas (mapas de peso)
    ry = np.clip(np.round(gy).astype(int), 0, hh - 1)
    rx = np.clip(np.round(gx).astype(int), 0, hw - 1)
    R = reg[ry, rx]
    w = {}
    for name, regs in LAYERS.items():
        m = np.zeros(R.shape, np.float32)
        for k in regs:
            m[R == keys[k]] = 1.0
        w[name] = m
    land = Hcm > 0
    # Playas: tierra baja junto al agua (salvo hielo y nieve)
    dist_w = nd.distance_transform_edt(land)
    beach = land & (dist_w < 4) & (Hcm < 250) & (w["Nieve"] < 0.5) & (w["Hielo"] < 0.5) & (w["Volcanico"] < 0.5)
    for k in w:
        w[k][beach] = 0
    w["Arena"][beach] = 1
    # Barro: orillas del pantano
    swamp = R == keys["swamp"]
    near_swamp = land & (nd.distance_transform_edt(~swamp) < 10)
    for k in w:
        w[k][near_swamp] *= 0.25
    w["Barro"][near_swamp] = 0.75
    # Roca en pendientes fuertes (> ~38°)
    gyh, gxh = np.gradient(Hcm, quad)
    slope = np.degrees(np.arctan(np.hypot(gxh, gyh)))
    steep = np.clip((slope - 32) / 12, 0, 1) * land
    for k in w:
        if k != "Roca":
            w[k] *= (1 - steep)
    w["Roca"] = np.maximum(w["Roca"], steep)
    # Suavizar transiciones y normalizar (suma = 255)
    for k in w:
        w[k] = nd.gaussian_filter(w[k], 1.5)
    tot = sum(w.values()) + 1e-6
    for k, m in w.items():
        img = np.clip(np.round(m / tot * 255), 0, 255).astype(np.uint8)
        Image.fromarray(img).save(os.path.join(OUT, "capas", f"{k}.png"))
    print("capas:", ", ".join(w.keys()))

    Image.fromarray(R.astype(np.uint8)).save(os.path.join(OUT, "regiones.png"))
    # Textura cuadrada potencia de 2 (Unreal genera mipmaps); se estira, el material la muestrea con UV 0..1
    Image.open(os.path.join(ROOT, "tools", "mapa_original.jpg")).convert("RGB").resize((2048, 2048), Image.LANCZOS) \
        .save(os.path.join(OUT, "basecolor_2048.png"))

    # ------------------------------------------------ árboles
    buf = open(os.path.join(DATA, "trees.bin"), "rb").read()
    n = len(buf) // 20
    with open(os.path.join(OUT, "arboles.csv"), "w", newline="", encoding="utf-8") as f:
        wr = csv.writer(f)
        wr.writerow(["Tipo", "X", "Y", "Z", "Giro", "Escala", "R", "G", "B"])
        for i in range(n):
            x, y, z, t, r, g, b, sc, rot, _ = struct.unpack_from("<fffBBBBBBH", buf, i * 20)
            wr.writerow([TREE_TYPES[t], round(x * U, 1), round(z * U, 1), round(y * U * VZ, 1),
                         round(rot / 255 * 360, 1), round(sc / 50, 3), r, g, b])
    print("árboles:", n)

    # ------------------------------------------------ lugares
    with open(os.path.join(OUT, "lugares.csv"), "w", newline="", encoding="utf-8") as f:
        wr = csv.writer(f)
        wr.writerow(["Id", "Nombre", "Tipo", "X", "Y", "Z"])
        for l in meta["landmarks"]:
            wr.writerow([l["id"], l["name"], l["type"], round(l["x"] * U, 1), round(l["z"] * U, 1),
                         round(max(0.0, l["h"]) * U * VZ, 1)])
    print("lugares:", len(meta["landmarks"]))

    ajustes = {
        "descripcion": "Valores para Landscape > Import from File en Unreal Engine 5",
        "metros_por_unidad": args.metros_por_unidad,
        "exageracion_vertical": VZ,
        "heightmap": f"heightmap_{LW}x{LH}.png",
        "resolucion": [LW, LH],
        "tamano_mapa_km": [round(W * U / 100000, 2), round(D * U / 100000, 2)],
        "section_size": "63x63 Quads",
        "sections_per_component": "1x1 Section",
        "number_of_components": [(LW - 1) // 63, (LH - 1) // 63],
        "location_cm": [round(-W / 2 * U, 2), round(-D / 2 * U, 2), round(zloc, 2)],
        "scale": [round(quad, 4), round(quad, 4), round(zscale, 4)],
        "nivel_del_mar_z_cm": 0,
        "altura_min_m": round(hmin / 100, 1),
        "altura_max_m": round(hmax / 100, 1),
        "capas": list(LAYERS.keys()),
    }
    with open(os.path.join(OUT, "ajustes_importacion.json"), "w", encoding="utf-8") as f:
        json.dump(ajustes, f, ensure_ascii=False, indent=2)
    print(json.dumps(ajustes, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
