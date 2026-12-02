"""Paso 3 en el editor de Unreal: coloca en el nivel abierto los 31 lugares del mapa y el mar.

Ejecutar con el nivel del mapa abierto y el Landscape ya importado:
  Registro de salida (Output Log) > campo "Cmd" >  py "RUTA/AL/PROYECTO/MapaScripts/colocar_lugares.py"

Por cada lugar crea un poste de referencia y un rótulo con su nombre (carpeta "Mapa/Lugares" del Outliner).
Son marcadores provisionales: indican dónde va cada edificio para sustituirlos por los modelos definitivos.
También crea el plano de agua al nivel del mar (Z = 0). Se puede volver a ejecutar: borra lo que creó antes.
"""
import csv
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else ""
IMPORT_DIR = os.path.join(os.path.dirname(HERE), "MapaImport") if HERE else ""
if not os.path.isdir(IMPORT_DIR):
    IMPORT_DIR = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()), "MapaImport")

FOLDER = "Mapa"
POST_HEIGHT = 6000.0      # 60 m
LABEL_SIZE = 1800.0       # tamaño del texto en cm

eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
eal = unreal.EditorAssetLibrary


def log(msg):
    unreal.log("[Mapa] " + msg)


def clear_previous():
    n = 0
    for a in eas.get_all_level_actors():
        if str(a.get_folder_path()).startswith(FOLDER + "/"):
            eas.destroy_actor(a)
            n += 1
    if n:
        log(f"Borrados {n} actores anteriores")


def mesh_actor(mesh_path, loc, scale, label, folder, material=None):
    a = eas.spawn_actor_from_class(unreal.StaticMeshActor, loc, unreal.Rotator(0, 0, 0))
    smc = a.static_mesh_component
    smc.set_static_mesh(eal.load_asset(mesh_path))
    smc.set_collision_enabled(unreal.CollisionEnabled.NO_COLLISION)
    if material:
        smc.set_material(0, material)
    a.set_actor_scale3d(scale)
    a.set_actor_label(label)
    a.set_folder_path(folder)
    return a


def ground_z(x, y, fallback):
    """Altura real del Landscape en (x, y) mediante un rayo vertical."""
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    hit = unreal.SystemLibrary.line_trace_single(
        world, unreal.Vector(x, y, 200000), unreal.Vector(x, y, -200000),
        unreal.TraceTypeQuery.TRACE_TYPE_QUERY1, False, [], unreal.DrawDebugTrace.NONE, True)
    if hit:
        try:
            return hit.to_tuple()[4].z      # location: punto donde el rayo toca el suelo
        except Exception:
            pass
    return fallback


def main():
    path = os.path.join(IMPORT_DIR, "lugares.csv")
    if not os.path.isfile(path):
        raise RuntimeError(f"No encuentro {path}")
    clear_previous()

    with open(path, encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        x, y, z = float(r["X"]), float(r["Y"]), float(r["Z"])
        z = max(0.0, ground_z(x, y, z))
        mesh_actor("/Engine/BasicShapes/Cylinder", unreal.Vector(x, y, z + POST_HEIGHT / 2),
                   unreal.Vector(3, 3, POST_HEIGHT / 100), f"Poste_{r['Id']}", f"{FOLDER}/Lugares")
        t = eas.spawn_actor_from_class(unreal.TextRenderActor, unreal.Vector(x, y, z + POST_HEIGHT + 600),
                                       unreal.Rotator(0, 0, 90))
        tr = t.text_render
        tr.set_text(r["Nombre"])
        tr.set_world_size(LABEL_SIZE)
        tr.set_horizontal_alignment(unreal.HorizTextAligment.EHTA_CENTER)
        tr.set_text_render_color(unreal.Color(r=140, g=220, b=255, a=255))
        t.set_actor_label(f"Rotulo_{r['Id']}")
        t.set_folder_path(f"{FOLDER}/Lugares")
    log(f"Colocados {len(rows)} lugares")

    water = eal.load_asset("/Game/Mapa/M_Agua") if eal.does_asset_exist("/Game/Mapa/M_Agua") else None
    # Plano de 100 cm de Unreal escalado a 14 x 11 km (el mapa mide 8 x 6 km)
    mesh_actor("/Engine/BasicShapes/Plane", unreal.Vector(0, 0, 0), unreal.Vector(14000, 11000, 1),
               "Mar", f"{FOLDER}/Agua", water)
    log("Plano de agua creado a nivel del mar. Guarda el nivel con Ctrl+S.")


main()
