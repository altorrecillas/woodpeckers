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
    recorte=dict(a=(440, 150, 1010, 780), p=(330, 100, 880, 700)),
    perfil=dict(puntos={10: (985, 410), 9: (1060, 560), 168: (1072, 630), 4: (1172, 775), 2: (1098, 830), 33: (985, 655)},
                oreja=dict(arriba=(540, 610), abajo=(640, 895), atras=(478, 700)),
                craneo=dict(alto=(640, 160), atras=(218, 600)),
                valido=[(985, 410), (900, 290), (780, 200), (640, 160), (450, 190), (300, 300), (225, 480), (220, 650), (270, 800), (330, 900),
                        (500, 1000), (640, 1100), (760, 1150), (850, 1050), (900, 900), (1000, 860), (1098, 830), (1170, 780), (1110, 690),
                        (1075, 630), (1060, 560)]),
    gafas=dict(umbral=105, brillo=185, abajo=0.24, arriba=0.14, perfil=[(540, 560, 1110, 625), (990, 590, 1115, 800)]),
    rigido=0.3,
    craneo=(0.2, 0.1),
    tono=(1.15, 0.94, 2.0),
    piel_lisa=0.75, sin_luz=0.8, frente_suave=0.25, fundido=12,
    pelo=dict(front=0.8, side=0.32, recede=0.14, color=None, fuerza=0.95, canas=0.25, largo=(1, 3)),
    barba=dict(fuerza=0.35, hondo=0.3, cana=0.4),
    boca_abierta=(1.0, 1.06), sin_boca=True,   # (ni la forma ni la textura de la boca salen de la foto: la boca es la de MakeHuman)
)

if __name__ == '__main__':
    F.main(CFG, sys.argv[1])
