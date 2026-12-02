"""Paso 1 en el editor de Unreal: importa la textura del mapa y crea los materiales del terreno y del agua.

Ejecutar UNA vez desde el editor (con el plugin "Python Editor Script Plugin" activado):
  Registro de salida (Output Log) > campo "Cmd" >  py "RUTA/AL/PROYECTO/MapaScripts/preparar_proyecto.py"

Crea en /Game/Mapa:
  T_MapaBase   textura de la ilustración original
  M_Mapa       material del Landscape: color de la ilustración + 11 capas pintables (Nieve, Hielo, ...)
  M_Agua       material provisional del mar
  M_Arbol      material provisional de los árboles (usa el color de cada árbol del CSV)
"""
import os
import unreal

DEST = "/Game/Mapa"
HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else ""
IMPORT_DIR = os.path.join(os.path.dirname(HERE), "MapaImport") if HERE else ""
if not os.path.isdir(IMPORT_DIR):
    IMPORT_DIR = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()), "MapaImport")

# Tamaño del mapa en cm (8 x 6 km) y origen del Landscape; deben coincidir con ajustes_importacion.json
MAP_W, MAP_H = 800000.0, 600000.0

# Capas del terreno: nombre -> color provisional (se sustituye luego por texturas reales)
LAYERS = [
    ("Nieve", (0.85, 0.90, 0.95)),
    ("Hielo", (0.60, 0.80, 0.90)),
    ("Volcanico", (0.15, 0.12, 0.12)),
    ("Roca", (0.42, 0.40, 0.38)),
    ("Hierba", (0.30, 0.55, 0.20)),
    ("SueloBosque", (0.18, 0.32, 0.12)),
    ("HierbaSeca", (0.65, 0.50, 0.25)),
    ("Arena", (0.85, 0.75, 0.50)),
    ("RocaRoja", (0.60, 0.30, 0.18)),
    ("Barro", (0.25, 0.22, 0.15)),
    ("FondoMarino", (0.35, 0.38, 0.30)),
]

tools = unreal.AssetToolsHelpers.get_asset_tools()
mel = unreal.MaterialEditingLibrary
eal = unreal.EditorAssetLibrary


def log(msg):
    unreal.log("[Mapa] " + msg)


def fresh_material(name):
    path = f"{DEST}/{name}"
    if eal.does_asset_exist(path):
        eal.delete_asset(path)
    return tools.create_asset(name, DEST, unreal.Material, unreal.MaterialFactoryNew())


def expr(mat, cls, x, y, **props):
    e = mel.create_material_expression(mat, cls, x, y)
    for k, v in props.items():
        e.set_editor_property(k, v)
    return e


def import_texture():
    src = os.path.join(IMPORT_DIR, "basecolor_2048.png")
    if not os.path.isfile(src):
        raise RuntimeError(f"No encuentro {src}. ¿Has copiado la carpeta MapaImport al proyecto?")
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", src)
    task.set_editor_property("destination_path", DEST)
    task.set_editor_property("destination_name", "T_MapaBase")
    task.set_editor_property("automated", True)
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("save", True)
    tools.import_asset_tasks([task])
    tex = eal.load_asset(f"{DEST}/T_MapaBase")
    tex.set_editor_property("address_x", unreal.TextureAddress.TA_CLAMP)
    tex.set_editor_property("address_y", unreal.TextureAddress.TA_CLAMP)
    tex.set_editor_property("srgb", True)
    eal.save_loaded_asset(tex)
    log("Textura importada: T_MapaBase")
    return tex


def map_uv(mat, x, y):
    """UV 0..1 del mapa a partir de la posición en el mundo (para proyectar la ilustración)."""
    wp = expr(mat, unreal.MaterialExpressionWorldPosition, x, y)
    mask = expr(mat, unreal.MaterialExpressionComponentMask, x + 200, y, r=True, g=True, b=False, a=False)
    off = expr(mat, unreal.MaterialExpressionConstant2Vector, x + 200, y + 120, r=MAP_W / 2, g=MAP_H / 2)
    add = expr(mat, unreal.MaterialExpressionAdd, x + 400, y)
    size = expr(mat, unreal.MaterialExpressionConstant2Vector, x + 400, y + 120, r=MAP_W, g=MAP_H)
    div = expr(mat, unreal.MaterialExpressionDivide, x + 600, y)
    mel.connect_material_expressions(wp, "", mask, "")
    mel.connect_material_expressions(mask, "", add, "A")
    mel.connect_material_expressions(off, "", add, "B")
    mel.connect_material_expressions(add, "", div, "A")
    mel.connect_material_expressions(size, "", div, "B")
    return div


def create_landscape_material(tex):
    mat = fresh_material("M_Mapa")
    uv = map_uv(mat, -1600, -200)
    sample = expr(mat, unreal.MaterialExpressionTextureSampleParameter2D, -800, -200,
                  parameter_name="MapaBase", texture=tex)
    mel.connect_material_expressions(uv, "", sample, "UVs")

    blend = expr(mat, unreal.MaterialExpressionLandscapeLayerBlend, -800, 200)
    layers = []
    for name, (r, g, b) in LAYERS:
        li = unreal.LayerBlendInput()
        li.set_editor_property("layer_name", name)
        li.set_editor_property("blend_type", unreal.LandscapeLayerBlendType.LB_WEIGHT_BLEND)
        li.set_editor_property("const_layer_input", unreal.Vector(r, g, b))
        li.set_editor_property("preview_weight", 0.0)
        layers.append(li)
    blend.set_editor_property("layers", layers)

    mix = expr(mat, unreal.MaterialExpressionScalarParameter, -500, 450, parameter_name="MezclaCapas", default_value=0.2)
    lerp = expr(mat, unreal.MaterialExpressionLinearInterpolate, -300, 0)
    mel.connect_material_expressions(sample, "RGB", lerp, "A")
    mel.connect_material_expressions(blend, "", lerp, "B")
    mel.connect_material_expressions(mix, "", lerp, "Alpha")
    mel.connect_material_property(lerp, "", unreal.MaterialProperty.MP_BASE_COLOR)

    rough = expr(mat, unreal.MaterialExpressionScalarParameter, -300, 300, parameter_name="Rugosidad", default_value=0.9)
    mel.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)

    mel.recompile_material(mat)
    eal.save_loaded_asset(mat)
    log("Material del terreno creado: M_Mapa (capas: " + ", ".join(n for n, _ in LAYERS) + ")")


def create_water_material():
    mat = fresh_material("M_Agua")
    mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
    mat.set_editor_property("translucency_lighting_mode", unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    col = expr(mat, unreal.MaterialExpressionVectorParameter, -500, 0, parameter_name="Color",
               default_value=unreal.LinearColor(0.02, 0.13, 0.20, 1.0))
    rough = expr(mat, unreal.MaterialExpressionConstant, -500, 200, r=0.05)
    fres = expr(mat, unreal.MaterialExpressionFresnel, -700, 350)
    lerp = expr(mat, unreal.MaterialExpressionLinearInterpolate, -400, 350)
    a = expr(mat, unreal.MaterialExpressionConstant, -700, 500, r=0.7)
    b = expr(mat, unreal.MaterialExpressionConstant, -700, 600, r=0.95)
    mel.connect_material_expressions(a, "", lerp, "A")
    mel.connect_material_expressions(b, "", lerp, "B")
    mel.connect_material_expressions(fres, "", lerp, "Alpha")
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.connect_material_property(lerp, "", unreal.MaterialProperty.MP_OPACITY)
    mel.recompile_material(mat)
    eal.save_loaded_asset(mat)
    log("Material del agua creado: M_Agua")


def create_tree_material():
    """Usa el color de cada árbol (PerInstanceCustomData 0, 1, 2) como color base."""
    mat = fresh_material("M_Arbol")
    mat.set_editor_property("used_with_instanced_static_meshes", True)
    nodes = []
    for i in range(3):
        n = expr(mat, unreal.MaterialExpressionPerInstanceCustomData, -700, i * 150, data_index=i)
        nodes.append(n)
    rg = expr(mat, unreal.MaterialExpressionAppendVector, -450, 50)
    rgb = expr(mat, unreal.MaterialExpressionAppendVector, -250, 150)
    mel.connect_material_expressions(nodes[0], "", rg, "A")
    mel.connect_material_expressions(nodes[1], "", rg, "B")
    mel.connect_material_expressions(rg, "", rgb, "A")
    mel.connect_material_expressions(nodes[2], "", rgb, "B")
    # Las texturas de la ilustración son sRGB: pasar a lineal (aprox. potencia 2.2)
    pw = expr(mat, unreal.MaterialExpressionPower, -80, 150)
    exp = expr(mat, unreal.MaterialExpressionConstant, -250, 300, r=2.2)
    mel.connect_material_expressions(rgb, "", pw, "Base")
    mel.connect_material_expressions(exp, "", pw, "Exp")
    mel.connect_material_property(pw, "", unreal.MaterialProperty.MP_BASE_COLOR)
    rough = expr(mat, unreal.MaterialExpressionConstant, -250, 420, r=0.85)
    mel.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.recompile_material(mat)
    eal.save_loaded_asset(mat)
    log("Material de árboles creado: M_Arbol")


def main():
    if not eal.does_directory_exist(DEST):
        eal.make_directory(DEST)
    tex = import_texture()
    create_landscape_material(tex)
    create_water_material()
    create_tree_material()
    log("Listo. Siguiente paso: crear el Landscape importando MapaImport/heightmap_2017x1513.png con el material M_Mapa.")


main()
