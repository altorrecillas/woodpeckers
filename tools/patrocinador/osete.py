"""Logo de Transportes Osete, S.L. (patrocinador) para la web: img/patrocinador-osete-{400,800}.webp, con el fondo
blanco quitado (transparente).

La fuente es una captura del logo sobre una tarjeta blanca con sombra (tools/patrocinador/fuente/osete.jpg; no se
publica, como el resto de fuente/). Se recorta el interior de la tarjeta, se rellena desde los bordes lo que es blanco
y está conectado con el fondo (así el blanco de dentro del logo, rodeado por sus contornos, se queda), y en el borde
del dibujo se pasa el blanco a transparencia («color a alfa»), para que el contorno no deje un halo claro sobre fondos
oscuros. Uso: python3 tools/patrocinador/osete.py"""
import os, cv2, numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
im = cv2.imread(os.path.join(HERE, 'fuente', 'osete.jpg'))
im = im[10:926, 10:1070]                                           # sin la sombra de la tarjeta de la captura (abajo, desde la fila 928; a los lados, 7 px)
g = im.astype(np.float32)
casi_blanco = ((g.min(2) > 232) & (np.ptp(g, axis=2) < 20)).astype(np.uint8)
# fondo = lo casi blanco conectado con el borde
n, lab = cv2.connectedComponents(casi_blanco, connectivity=4)
borde = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]); borde = borde[borde > 0]
fondo = np.isin(lab, borde)
# alfa: 0 en el fondo, 1 dentro; en una franja de 3 px junto al fondo, «color a alfa» contra el blanco
franja = cv2.dilate(fondo.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool) & ~fondo
a = np.ones(fondo.shape, np.float32); a[fondo] = 0
af = ((255 - g).max(2) / 255.0)
a[franja] = np.clip(af[franja] * 1.15, 0, 1)
rgb = g.copy()
k = franja & (a > 0.02)
rgb[k] = np.clip(255 - (255 - g[k]) / a[k][:, None], 0, 255)
rgba = np.dstack([rgb[..., ::-1], a * 255]).astype(np.uint8)        # (a RGB para PIL)
ys, xs = np.where(a > 0.02); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
rgba = rgba[max(0, y0 - 4):y1 + 4, max(0, x0 - 4):x1 + 4]
print('logo recortado: %d × %d px; fondo quitado: %.0f %% de la imagen' % (rgba.shape[1], rgba.shape[0], fondo.mean() * 100))
src = Image.fromarray(rgba, 'RGBA')
for w in (400, 800):
    h = round(src.height * w / src.width)
    out = os.path.join(ROOT, 'img', 'patrocinador-osete-%d.webp' % w)
    src.resize((w, h), Image.LANCZOS).save(out, 'WEBP', quality=90, alpha_quality=100, method=6)
    print('escrito', os.path.relpath(out, ROOT), '%d × %d' % (w, h), '%.0f KB' % (os.path.getsize(out) / 1024))
