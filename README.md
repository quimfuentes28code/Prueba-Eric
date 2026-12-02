# Mundo 3D

Mapa 3D navegable en el navegador, reconstruido a partir de la ilustración original del mapa (`tools/mapa_original.jpg`).
Se recorre en **vuelo libre sin colisiones** (modo noclip / "god mode"): atraviesas montañas, edificios y agua.

Todo es estático (HTML + JavaScript + datos), sin servidor ni paso de compilación. Three.js va incluido en `public/vendor/`.

## Qué incluye

- **Terreno fiel a la imagen**: la ilustración original se usa como textura del suelo, y el relieve se genera región por región
  (cordillera helada, volcanes con cráteres, altiplano rocoso, mesetas aterrazadas del cañón, dunas del desierto, meseta de la selva...).
  Las costas, lagos y ríos salen directamente de los colores del mapa, con la misma forma y proporciones.
- **17 regiones**: Lago Glaciar, Cordillera Helada, Bosque Nevado, Tundra de los Mamuts, Tierras Volcánicas, Altiplano Rocoso,
  Bosque de Pinos, Selva Profunda, Pantano Sombrío, Bosque de los Cerezos, Praderas del Este, Bosque Frondoso, Sabana Otoñal,
  Cañón Rojo, Tierras Muertas, Gran Desierto y el Mar Interior con las Islas del Portal.
- **~16.000 árboles 3D** de 13 tipos (pinos nevados, pinos, selva, palmeras, robles, cerezos, acacias, álamos, árboles muertos, cactus...),
  cada uno con el color de la imagen en su posición. Se mueven con el viento.
- **31 lugares modelados** en su posición exacta: Fortaleza Oscura, Base Tecnológica con sus reactores, Recinto de los Mamuts,
  aldeas nevadas, campamento del lago helado, templo de la selva, aldea del pantano en palafitos, templo de los cerezos con pagoda,
  cascada, faro con haz giratorio, Puerto Norte y Puerto Sur con barcos y puente, aldea de la granja, oasis con templo,
  gran pirámide, mercado de la costa, caravanas, remolino y el **Portal** de energía con sus cinco islas.
- **Efectos**: lava que brilla, humo y brasas de los volcanes, aurora boreal, nevada en el norte, nubes y niebla en los bordes,
  agua animada con espuma en la orilla, luciérnagas en el pantano de noche.
- **Ciclo de día y noche** (Ajustes → Hora del día): de noche se encienden ventanas, faroles, el faro y la lava.
- **Interfaz**: nombre de la región actual, minimapa (clic para teletransportarte), etiquetas de lugares, lista de lugares
  con vuelo automático, vista general, ajustes de calidad y controles táctiles para móvil y tableta.

## Controles

| Tecla | Acción |
|---|---|
| Ratón | Mirar (haz clic en la escena para capturar el ratón) |
| `W` `A` `S` `D` / flechas | Moverse hacia donde miras |
| `Espacio` / `E` | Subir |
| `Ctrl` / `C` / `Q` | Bajar |
| `Shift` | Turbo ×4 |
| `Alt` | Lento ×0,25 |
| Rueda | Ajustar la velocidad base |
| `V` | Vista general |
| `L` | Lista de lugares |
| `M` | Mostrar/ocultar minimapa |
| `N` | Mostrar/ocultar nombres |
| `H` | Ayuda |
| `Esc` | Soltar el ratón |

En móvil: joystick a la izquierda para moverse, arrastrar a la derecha para mirar, botones ▲ ▼ para subir y bajar y ⚡ para turbo.

## Probarlo en local

Hace falta un servidor HTTP cualquiera (los módulos JavaScript no funcionan abriendo el archivo directamente):

```bash
cd public
python3 -m http.server 8000
```

y abrir <http://localhost:8000>.

## Desplegar en Cloudflare Pages

**Opción A, conectando el repositorio de GitHub** (se actualiza solo con cada push):

1. En el panel de Cloudflare: *Workers & Pages* → *Create* → *Pages* → *Connect to Git* y elegir este repositorio.
2. Configuración de compilación:
   - Framework preset: `None`
   - Build command: *(vacío)*
   - Build output directory: `public`
3. *Save and Deploy*. La web queda en `https://<nombre>.pages.dev`.

**Opción B, desde la terminal** con Wrangler:

```bash
npx wrangler pages deploy public --project-name mundo-3d
```

El archivo `public/_headers` configura la caché de los recursos estáticos en Cloudflare.

## Regenerar los datos del mapa

Los datos de `public/data/` y `public/assets/` se generan con un script de Python a partir de la imagen original:

```bash
pip install numpy pillow scipy
python3 tools/build_data.py
```

- `tools/regions.py`: contornos de cada región, conos volcánicos, islas del portal, etc. (en píxeles de la imagen).
- `tools/landmarks.py`: posición de cada lugar y la zona de terreno que se allana para él.
- `tools/build_data.py`: genera el mapa de alturas, las regiones, la máscara de lava y la posición y color de cada árbol.

Con `--preview carpeta` guarda imágenes de control (regiones, alturas y vista sombreada con los árboles).

## Unreal Engine 5

La carpeta `unreal/` contiene el paquete para llevar el mapa a Unreal Engine 5:
- relieve en heightmap de 16 bits;
- capas del terreno;
- árboles y lugares en CSV;
- cámara noclip y colocador de árboles en C++;
- scripts de Python para el editor.

Los pasos están en [`unreal/GUIA_IMPORTACION.md`](unreal/GUIA_IMPORTACION.md).
El proyecto de Unreal ya montado está en el repositorio [Prueba-Eric-Unreal](https://github.com/quimfuentes28code/Prueba-Eric-Unreal).
Los datos se regeneran con `python3 tools/export_unreal.py`.

## Estructura

```
public/
  index.html, style.css     Página e interfaz
  src/main.js               Arranque, calidad, bucle de render
  src/world.js              Carga de datos, consulta de alturas y regiones
  src/terrain.js            Malla del terreno con la textura del mapa
  src/water.js              Agua (oleaje, reflejos, espuma)
  src/sky.js                Cielo, sol, sombras y ciclo de día
  src/vegetation.js         Árboles instanciados con LOD
  src/models.js             Piezas low-poly (casas, torres, barcos, animales...)
  src/landmarks.js          Los 31 lugares del mapa y el portal
  src/effects.js            Aurora, nieve, humo, nubes, luciérnagas
  src/controls.js           Vuelo libre (teclado, ratón y táctil)
  src/hud.js                Minimapa, etiquetas, lugares y ajustes
  data/, assets/            Datos generados y texturas
  vendor/                   Three.js r170
tools/                      Imagen original y scripts de generación
unreal/                     Paquete de migración a Unreal Engine 5
```
