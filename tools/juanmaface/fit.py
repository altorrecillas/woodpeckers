"""Cara de Juanma («el Titi») a partir de sus dos fotos del 25-12-2026 (una de frente y una de perfil). El método es el de
Rafa (tools/rafaface/fit.py, que explica los pasos); aquí solo va su ficha: recortes, puntos marcados a mano en la foto
de perfil y ajustes. Calvo (sin pelo pintado) y con barba corta canosa, que sigue por debajo de la mandíbula.

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py juanma_dump.npz .
Escribe juanma_fit.npz y juanma_skin.jpg; en _debug/ quedan imágenes para revisar.
"""
import os, sys, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('rafafit', os.path.join(HERE, '..', 'rafaface', 'fit.py'))
F = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(F)

CFG = dict(
    nombre='juanma', dir=HERE,
    recorte=dict(a=(430, 20, 980, 620), p=(440, 20, 1000, 640)),
    perfil=dict(puntos={10: (1010, 380), 9: (1048, 520), 168: (1050, 590), 4: (1170, 765), 2: (1085, 810), 0: (1080, 870),
                        17: (1072, 935), 18: (1058, 960), 199: (1062, 1030), 152: (1010, 1085), 33: (975, 600)},
                oreja=dict(arriba=(590, 515), abajo=(650, 790), atras=(525, 600)),
                craneo=dict(alto=(640, 140), atras=(238, 560)),
                valido=[(1010, 380), (950, 250), (800, 165), (640, 140), (450, 180), (300, 300), (245, 450), (240, 620), (280, 790), (520, 830),
                        (700, 900), (820, 1020), (900, 1130), (1000, 1090), (1055, 1040), (1060, 960), (1075, 930), (1068, 900), (1085, 865),
                        (1085, 812), (1170, 770), (1120, 690), (1050, 590), (1050, 520)]),
    craneo=(0.17, 0.12),
    tono=(1.12, 0.92, 2.0),
    piel_lisa=0.3,
    pelo=None,                                 # calvo
    barba=dict(fuerza=0.14, hondo=0.3, cana=0.55),
    fundido=16, sin_luz=0.85, calva=0.8, frente_suave=0.45,
)

if __name__ == '__main__':
    F.main(CFG, sys.argv[1])
