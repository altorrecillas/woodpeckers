"""Estampado del patrocinador (Peluquería de Caballeros Guillermo) para la espalda de las sudaderas del juego.

Sale de una foto de la espalda de una sudadera del equipo (fuente/espalda.jpg, no se publica porque sale una persona):
  1. Recorta el estampado y separa la tinta amarilla de la tela granate (G - 0,3·R, umbral de Otsu).
  2. Endereza: la espalda es curva y la foto está algo girada, así que las líneas de texto bajan hacia la derecha;
     se corrige con un cizallado vertical (mantiene vertical el poste de barbero), medido en la línea de arriba y en la
     del teléfono (bajan unos 0,10-0,11 por cada unidad de ancho).
  3. Lo amplía ×4 con la máscara suave y la vuelve a cortar con un umbral suave: bordes limpios y sin el grano de la tela.
  4. Quita motas sueltas y guarda estampado.png: color plano de la tinta y alfa = forma del estampado.

Uso: python3 tools/patrocinador/extraer.py   (escribe tools/patrocinador/estampado.png)
"""
import os
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'fuente', 'espalda.jpg')
OUT = os.path.join(HERE, 'estampado.png')
BOX = (210, 690, 700, 1010)            # x0, y0, x1, y1 del estampado en la foto
INK = (249, 202, 64)                   # color de la tinta (RGB): el amarillo dorado de la foto, limpio de la luz
K = 4                                  # ampliación
SHEAR = 0.105                          # inclinación de las líneas de texto en la foto


def main():
    im = cv2.imread(SRC)
    x0, y0, x1, y1 = BOX
    c = cv2.bilateralFilter(im[y0:y1, x0:x1], 7, 40, 5).astype(np.float32)   # quita el grano de la tela, respeta los bordes
    ink = c[..., 1] - 0.3 * c[..., 2]
    t, _ = cv2.threshold(np.clip(ink, 0, 255).astype(np.uint8), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    soft = np.clip((ink - (t - 22)) / 44, 0, 1)                                 # máscara suave alrededor del umbral
    H, W = soft.shape
    k = SHEAR
    print('cizallado: %.3f (%.1f°)' % (k, np.degrees(np.arctan(k))))
    pad = int(abs(k) * W / 2) + 8
    M = np.float32([[K, 0, K * 8], [-k * K, K, K * (k * W / 2 + pad)]])
    big = cv2.warpAffine(soft, M, (K * (W + 16), K * (H + 2 * pad)), flags=cv2.INTER_CUBIC)
    big = cv2.GaussianBlur(big, (0, 0), 0.9 * K / 4)
    a = np.clip((big - 0.42) / 0.16, 0, 1)                                     # umbral suave: borde nítido y antialias
    # motas sueltas fuera (componentes diminutas)
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.5).astype(np.uint8), 8)
    keep = np.zeros(n, bool); keep[1:] = st[1:, cv2.CC_STAT_AREA] > 30 * K * K / 16
    a *= cv2.dilate(keep[lab].astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
    ys, xs = np.nonzero(a > 0.02)
    a = a[max(0, ys.min() - 6): ys.max() + 7, max(0, xs.min() - 6): xs.max() + 7]
    out = np.zeros(a.shape + (4,), np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = INK[2], INK[1], INK[0]
    out[..., 3] = np.round(a * 255).astype(np.uint8)
    cv2.imwrite(OUT, out)
    print('escrito', OUT, out.shape[1], '×', out.shape[0])


if __name__ == '__main__':
    main()
