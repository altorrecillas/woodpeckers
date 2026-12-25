"""Cara de Miguel a partir de sus dos fotos del 25-12-2026 (una de frente y una de perfil). El método es el de Rafa
(tools/rafaface/fit.py, que explica los pasos); aquí solo va su ficha. Lo suyo:
  - lleva gafas en las dos fotos: se quitan de las fotos antes de hornear (la montura, rellenada con la piel de alrededor)
    y en el juego las lleva en 3D (glasses, en tools/mkchars.py); las cejas, que la montura tapa, son las de MakeHuman;
  - en la de frente enseña los dientes y en la de perfil se ríe: la boca y la mandíbula cuentan poco en la forma (rigido)
    y de la foto de perfil solo se usan la frente y la nariz (y, para la textura, el lado de la cabeza, sin la boca);
  - pelo muy corto con entradas, pintado en la textura, y barba corta entrecana.

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py miguel_dump.npz .
Escribe miguel_fit.npz y miguel_skin.jpg; en _debug/ quedan imágenes para revisar.
"""
import os, sys, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('rafafit', os.path.join(HERE, '..', 'rafaface', 'fit.py'))
F = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(F)

CFG = dict(
    nombre='miguel', dir=HERE,
    recorte=dict(a=(300, 640, 800, 1290), p=(330, 100, 880, 700)), focal_a=11000,
    perfil=dict(puntos={10: (985, 410), 9: (1060, 560), 168: (1072, 630), 4: (1172, 775), 2: (1098, 830), 33: (985, 655)},
                oreja=dict(arriba=(540, 610), abajo=(640, 895), atras=(478, 700)),
                craneo=dict(alto=(640, 160), atras=(218, 600)),
                valido=[(985, 410), (900, 290), (780, 200), (640, 160), (450, 190), (300, 300), (225, 480), (220, 650), (270, 800), (330, 900),
                        (500, 1000), (640, 1100), (760, 1150), (850, 1050), (900, 900), (1000, 860), (1098, 830), (1170, 780), (1110, 690),
                        (1075, 630), (1060, 560)]),
    gafas=dict(umbral=105,
               trazos=[(26, [(247, 616), (330, 614), (430, 613), (520, 632)]), (36, [(525, 648), (610, 648)]),
                       (28, [(247, 616), (245, 665), (252, 730), (270, 775), (300, 805), (370, 822), (440, 818), (470, 792), (500, 750), (520, 700), (527, 655)]),
                       (28, [(608, 655), (612, 690), (622, 750), (645, 785), (672, 815), (730, 826), (790, 818), (840, 800), (870, 750), (881, 690), (881, 616)]),
                       (26, [(610, 632), (690, 613), (790, 611), (881, 616)]), (36, [(150, 665), (190, 630), (247, 616)]), (36, [(881, 622), (935, 642)])],
               perfil=[(540, 560, 1110, 625), (990, 590, 1115, 800)]),
    rigido=0.3,
    craneo=(0.2, 0.1),
    tono=(1.28, 0.93, 2.0),
    piel_lisa=0.5, sin_luz=0.45, detalle=dict(oscuro=[(0.62, [(420, 960), (440, 880), (520, 845), (620, 850), (690, 910), (730, 1010), (690, 1010), (620, 925), (500, 925), (440, 1000), (400, 1000)]),
                         (0.72, [(195, 900), (260, 985), (300, 1130), (225, 1100)]), (0.72, [(835, 900), (770, 985), (730, 1130), (830, 1110)])],
                 poros=1.3, densidad=0.55, barba=0.36,
                 zona=[(195, 900), (260, 985), (350, 985), (410, 900), (480, 850), (610, 850), (670, 900), (730, 990), (790, 985), (835, 900),
                       (840, 1110), (740, 1230), (560, 1285), (370, 1230), (225, 1100)]), frente_suave=0.25, fundido=12,
    pelo=dict(front=0.85, side=0.3, recede=0.0, color=(44, 47, 56), fuerza=0.95, canas=0.2, largo=(1, 3)),
    barba=dict(fuerza=0.35, hondo=0.3, cana=0.5),
    boca_abierta=(1.0, 1.06), sin_boca=True,   # (ni la forma ni la textura de la boca salen de la foto: la boca es la de MakeHuman)
)

if __name__ == '__main__':
    F.main(CFG, sys.argv[1])
