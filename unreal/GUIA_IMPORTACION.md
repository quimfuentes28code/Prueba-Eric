# Pasar el mapa a Unreal Engine 5

Esta carpeta contiene todo lo necesario para reconstruir el mapa en Unreal Engine 5 con el mismo relieve,
las mismas regiones, los mismos árboles y los mismos lugares que la versión web.

| Carpeta | Contenido |
|---|---|
| `Import/` | Datos del mapa: relieve (heightmap), capas del terreno, textura, árboles y lugares |
| `Source/` | Código C++: cámara de vuelo libre (`NoclipPawn`) y colocador de árboles (`MapCsvInstancer`) |
| `Scripts/` | Scripts de Python para el editor: crean los materiales y colocan los lugares y el mar |
| `Plantillas/` | `.gitignore` y `.gitattributes` para el repositorio del proyecto de Unreal |

**Escala:** 1 píxel de la ilustración = 4 metros. El mapa mide **8 × 6 km**. La montaña más alta llega a 485 m
y el fondo del mar baja a −138 m. El nivel del mar está en Z = 0.
Para otra escala o más relieve: `python3 tools/export_unreal.py --metros-por-unidad 6 --exageracion 1.5`.

---

## 0. Instalar (una vez en cada PC)

1. **Epic Games Launcher** → Unreal Engine → Biblioteca → instalar la **última versión 5.x**. Los dos tenéis que usar la misma.
2. **Visual Studio 2022 Community**, con la carga de trabajo **"Desarrollo de juegos con C++"**.
   En el panel derecho, marcad también **"Unreal Engine installer"** y el **Windows SDK** más reciente.
3. **Git para Windows** (incluye Git LFS). Después, en una terminal: `git lfs install`.

## 1. Crear el proyecto

1. Unreal → **Juegos → En blanco (Blank)**.
2. Tipo de proyecto **C++**, sin contenido de inicio. Nombre: `MundoMapa` (o el que queráis, sin espacios).
3. Cuando se abra el editor, **cerradlo**.

## 2. Copiar los archivos

Dentro de la carpeta del proyecto (donde está `MundoMapa.uproject`):

| Copiar desde este repositorio | A la carpeta del proyecto |
|---|---|
| `unreal/Import/` | `MapaImport/` (cambiar el nombre) |
| `unreal/Scripts/` | `MapaScripts/` (cambiar el nombre) |
| los 4 archivos de `unreal/Source/` | `Source/MundoMapa/` (junto a los `.cpp` que ya hay) |
| `unreal/Plantillas/gitignore.plantilla` | `.gitignore` |
| `unreal/Plantillas/gitattributes.plantilla` | `.gitattributes` |

## 3. Compilar

1. Clic derecho en `MundoMapa.uproject` → **Generate Visual Studio project files**.
2. Abrir `MundoMapa.sln` y elegir la configuración **Development Editor** y la plataforma **Win64**.
   Después, **Compilar → Compilar solución**. La primera vez tarda unos minutos.
3. Abrir el proyecto (doble clic en el `.uproject`).

> Si vuestro proyecto no se llama `MundoMapa`, no cambia nada: las clases no dependen del nombre del módulo.

## 4. Activar Python y crear los materiales

1. **Edit → Plugins** → buscar **"Python Editor Script Plugin"**. Marcadlo si no lo está y reiniciad el editor.
2. Abrir **Window → Output Log**. Abajo, en el campo **Cmd**, escribir (con la ruta real del proyecto):

   ```
   py "C:/Ruta/A/MundoMapa/MapaScripts/preparar_proyecto.py"
   ```

   El script crea en `Content/Mapa` la textura `T_MapaBase` y tres materiales:
   - `M_Mapa`, el material del terreno, con 11 capas;
   - `M_Agua`, el agua;
   - `M_Arbol`, los árboles.

## 5. Crear el nivel e importar el relieve

1. **File → New Level → Open World**. Este nivel trae cielo, sol, niebla y World Partition.
   Borrad su Landscape de ejemplo: seleccionadlo en el Outliner y pulsad *Supr*.
2. Guardad el nivel (por ejemplo, `Content/Mapa/L_Mapa`).
3. Pasad al modo **Landscape** (Shift+2) → **Manage → New → Import from File**.
4. **Heightmap File:** `MapaImport/heightmap_2017x1513.png`.
5. **Material:** `M_Mapa`. Al elegirlo aparecen sus 11 capas.
6. Configurad estos valores exactos. También están en `MapaImport/ajustes_importacion.json`.

   | Campo | Valor |
   |---|---|
   | Location | X **−400000**, Y **−300000**, Z **17352.82** |
   | Rotation | 0, 0, 0 |
   | Scale | X **396.8254**, Y **396.8254**, Z **124.1291** |
   | Section Size | **63×63 Quads** |
   | Sections Per Component | **1×1 Section** |
   | Number of Components | **32 × 24**, con resolución total 2017 × 1513 |

7. Cada capa de la lista (Nieve, Hielo, Volcanico, Roca, Hierba, SueloBosque, HierbaSeca, Arena, RocaRoja, Barro, FondoMarino) necesita dos cosas:
   - un *Layer Info*: pulsad el **+** → **Weight-Blended Layer (normal)** y guardadlo en `Content/Mapa/Capas`;
   - su archivo de pesos: elegid `MapaImport/capas/<NombreDeLaCapa>.png`.
8. Pulsad **Import**.

El color del terreno sale de la ilustración original, proyectada desde arriba. Las capas añaden un tinte por bioma
(parámetro `MezclaCapas` del material). Más adelante cada capa puede llevar sus propias texturas de roca, hierba o nieve
(por ejemplo de Fab/Quixel), y se pueden repintar con las herramientas de pintura del Landscape.

> **Si Unreal se queja del número de componentes**, elegid 32 × 24 a mano en *Number of Components*.
> **Si el relieve sale invertido o desplazado**, comprobad que la escala Z es positiva y la Location es la de la tabla.

## 6. Colocar los lugares y el mar

1. En **Window → World Partition**, seleccionad todas las celdas y pulsad **Load Region From Selection**.
   Así el terreno de todo el mapa queda cargado.
2. En el Output Log ejecutad:

   ```
   py "C:/Ruta/A/MundoMapa/MapaScripts/colocar_lugares.py"
   ```

Aparecen los 31 lugares en la carpeta `Mapa/Lugares` del Outliner, cada uno con un poste y su nombre flotando.
Son **marcadores**: marcan dónde va cada edificio (castillo, puertos, pirámide, portal…) para sustituirlos por los modelos definitivos.
También aparece el mar (`Mapa/Agua`), un plano a nivel del mar con el material `M_Agua`.

## 7. Plantar los árboles

1. En el **Place Actors** (o el Content Browser → C++ Classes), buscad **MapCsvInstancer** y arrastradlo al nivel.
2. En su panel de detalles:
   - **Placeholder Material:** `M_Arbol`. Cada árbol toma el color de la ilustración en su posición.
   - **Mesh Per Type** (opcional): asignad una malla de árbol a cada tipo (SNOWPINE, PINE, JUNGLE, PALM, OAK, CHERRY, ACACIA,
     POPLAR, DEAD, CACTUS, BUSH, SWAMPTREE, ROCK). Los tipos sin malla salen como conos provisionales.
3. Pulsad **Import Instances**. Se colocan los ~15.800 árboles en sus posiciones, pegados al terreno.
   **Clear Instances** los borra. Si cambiáis las mallas, volved a pulsar Import Instances.

## 8. Volar por el mapa (noclip)

1. **Window → World Settings** → **GameMode Override:** `GameModeBase`; **Default Pawn Class:** `NoclipPawn`.
2. Pulsad **Play** (Alt+P) y haced clic en la vista.

| Tecla | Acción |
|---|---|
| Ratón | Mirar |
| W A S D / flechas | Moverse hacia donde miras |
| Espacio / E | Subir |
| Ctrl / C / Q | Bajar |
| Shift | Turbo ×4 |
| Alt | Lento ×0,25 |
| Rueda | Velocidad base (50 m/s por defecto) |
| V | Vista general del mapa |
| Esc | Salir |

---

## Trabajar los dos a la vez

**Repositorio:** el proyecto de Unreal va en un **repositorio nuevo**, separado de este (que es la versión web), con Git LFS.

1. Uno de los dos crea el repositorio, copia las plantillas (paso 2), hace `git lfs install` y sube el proyecto.
   No se suben `Binaries/`, `Intermediate/`, `Saved/` ni `DerivedDataCache/`.
2. El otro lo clona, genera los archivos de Visual Studio y compila (paso 3).
3. Los niveles con **World Partition** guardan cada actor en un archivo propio (*One File Per Actor*).
   Así podéis mover cosas distintas del mismo mapa sin pisaros.
4. Los `.uasset` y `.umap` son binarios y no se pueden fusionar. Antes de editar un material o un Blueprint, bloqueadlo:
   `git lfs lock Content/Mapa/M_Mapa.uasset`. Al terminar: `git lfs unlock …`.
   El plugin gratuito **UEGitPlugin (Project Borealis)** hace estos bloqueos desde el propio editor.
5. **Edición en directo:** el plugin **Multi-User Editing** de Unreal permite estar los dos dentro del mismo nivel a la vez
   y ver los cambios del otro al instante. Necesita estar en la misma red local o en una VPN (por ejemplo Tailscale o ZeroTier).

**Con Claude:** cada uno puede usar Claude Code en su PC, abierto en la carpeta del proyecto. Claude puede encargarse de:
- escribir y modificar el código C++;
- escribir scripts de Python que el editor ejecuta (crear materiales, colocar actores, generar contenido);
- editar los `.ini`;
- regenerar los datos del mapa con `tools/export_unreal.py`.

Lo visual (pintar el terreno, colocar a mano, ajustar luces) se hace en el editor.
Conviene repartir por zonas o por tareas. Por ejemplo, uno hace el norte nevado y el otro el desierto, o uno los edificios y el otro el terreno.

## Regenerar los datos

Si cambian las regiones, el relieve o los lugares de la versión web:

```bash
python3 tools/build_data.py        # regenera public/data a partir de la ilustración
python3 tools/export_unreal.py     # vuelve a exportar unreal/Import
```

Después, en Unreal:
- el relieve se reimporta en el modo Landscape → **Manage → Import** sobre el Landscape existente;
- los árboles y los lugares se vuelven a colocar con sus botones o scripts.
