"""Puntos de interés del mapa (coordenadas en píxeles de la imagen original).

flat: radio (px) de la zona que se allana en el terreno para asentar el modelo (0 = no allanar).
clear: radio (px) sin vegetación alrededor.
"""

LANDMARKS = [
    # id, tipo, nombre, x, y, flat, clear, extra
    dict(id="iglu", type="hutvillage", name="Campamento del Lago", x=636, y=212, flat=40, clear=46),
    dict(id="cueva", type="cave", name="Cueva de Hielo", x=815, y=196, flat=0, clear=40),
    dict(id="aldea_nieve", type="snowcabins", name="Aldea del Leñador", x=1100, y=236, flat=42, clear=48),
    dict(id="castillo", type="castle", name="Fortaleza Oscura", x=1610, y=172, flat=72, clear=82),
    dict(id="mamuts", type="mammothpen", name="Recinto de los Mamuts", x=1440, y=410, flat=0, clear=0),
    dict(id="aldea_pinos", type="snowvillage", name="Aldea de los Pinos", x=1116, y=492, flat=55, clear=62),
    dict(id="base", type="techbase", name="Base Tecnológica", x=700, y=420, flat=0, clear=0,
         flatpoly=[(600, 362), (808, 362), (808, 505), (768, 505), (756, 452), (690, 440), (640, 432), (600, 426)]),
    dict(id="fortin", type="fortress", name="Fortín del Altiplano", x=255, y=532, flat=42, clear=40),
    dict(id="templo_selva", type="junglepyramid", name="Templo de la Selva", x=420, y=664, flat=30, clear=34),
    dict(id="vortice", type="vortex", name="Remolino", x=612, y=600, flat=18, clear=22),
    dict(id="aldea_roja", type="redhuts", name="Poblado Carmesí", x=725, y=600, flat=48, clear=56),
    dict(id="meseta", type="ruins", name="Ruinas de la Meseta", x=600, y=680, flat=0, clear=26),
    dict(id="pantano", type="stilts", name="Aldea del Pantano", x=495, y=920, flat=0, clear=70),
    dict(id="granja", type="farm", name="Campos de Cultivo", x=732, y=950, flat=80, clear=82),
    dict(id="carromato", type="wagonhouse", name="Carromato", x=752, y=888, flat=20, clear=22),
    dict(id="rebano", type="sheepcart", name="Carreta del Pastor", x=756, y=996, flat=14, clear=16),
    dict(id="choza", type="savannahut", name="Choza de la Sabana", x=757, y=1170, flat=48, clear=54),
    dict(id="campamento", type="canyoncamp", name="Campamento del Cañón", x=1090, y=1092, flat=55, clear=60),
    dict(id="oasis", type="oasis", name="Oasis del Templo", x=1130, y=1282, flat=0, clear=95),
    dict(id="piramide", type="pyramid", name="Gran Pirámide", x=1462, y=1312, flat=55, clear=60),
    dict(id="mercado", type="market", name="Mercado de la Costa", x=845, y=1388, flat=60, clear=60),
    dict(id="carretas", type="carts", name="Caravana", x=1037, y=1420, flat=34, clear=30),
    dict(id="templo_cerezo", type="pagoda", name="Templo de los Cerezos", x=1400, y=642, flat=55, clear=62),
    dict(id="cascada", type="waterfall", name="Cascada Escondida", x=1712, y=782, flat=0, clear=34),
    dict(id="casita", type="cottage", name="Casa de la Pradera", x=1835, y=730, flat=18, clear=20),
    dict(id="faro", type="lighthouse", name="Faro", x=1718, y=852, flat=0, clear=0),
    dict(id="puerto_norte", type="porttown", name="Puerto Norte", x=1905, y=835, flat=66, clear=72),
    dict(id="puerto_sur", type="porttown2", name="Puerto Sur", x=1915, y=990, flat=66, clear=72),
    dict(id="aldea_granja", type="farmvillage", name="Aldea de la Granja", x=1350, y=1000, flat=110, clear=115),
    dict(id="aldea_bosque", type="hamlet", name="Aldehuela del Bosque", x=1710, y=975, flat=40, clear=44),
    dict(id="portal", type="portal", name="El Portal", x=1030, y=782, flat=0, clear=0),
]
