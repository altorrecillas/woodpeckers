"""Tela de la bufanda de Woodpetanker's que lleva Pilar en sus fotos (petición del 05-12-2026), para tools/mkchars.py.

Es una bufanda de punto azul marino de 140 cm × 11,5 cm con flecos blancos de 5 cm en las puntas. En cada mitad pone
WOODPETANKER'S en letras blancas a lo largo y, junto a cada punta, el escudo del equipo (img/woodpetankers-escudo-320.webp)
de pie cuando la bufanda cuelga. Las letras van en el mismo sentido en toda la bufanda: puesta al cuello, en una punta se
leen hacia arriba (empiezan junto al escudo) y en la otra hacia abajo (acaban junto al escudo), como en sus fotos.

Sale tools/parches/woodpetankers-bufanda.png (2048 × 256, con transparencia en los flecos): el ancho de la imagen es el
largo de la bufanda con los flecos (150 cm: de la punta que le cae por su izquierda a la de su derecha) y el alto, su
ancho. mkchars.py la pone en la sudadera de Pilar (hoodie=dict(scarf=…) en su ficha). Uso: python3 tools/parches/bufanda.py"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
W, H = 2048, 256                                      # largo × ancho, en píxeles
LARGO, FLECO = 1.50, 0.05                             # metros: todo (con flecos) y cada fleco
px = W / LARGO                                        # píxeles por metro a lo largo
AZUL = np.array([0.09, 0.12, 0.38])                   # azul marino (sRGB), algo más claro que en las fotos, que están a la sombra
BLANCO = np.array([0.93, 0.93, 0.95])
FUENTE = '/usr/share/fonts/truetype/noto/NotoSans-CondensedBlack.ttf'
rng = np.random.default_rng(7)
u = (np.arange(W) + 0.5)[None, :] / px                # metros desde la punta de su izquierda
v = (np.arange(H) + 0.5)[:, None] / H                 # 0 arriba de la imagen … 1 abajo

# 1. punto: columnas de puntos en V a lo largo (cada 2,7 mm a lo ancho, cada 2 mm a lo largo) y algo de ruido
col_ = (np.arange(H)[:, None] // 6) % 2; fila = (np.arange(W)[None, :] // 3) % 2
punto = 0.93 + 0.05 * np.sin(np.pi * ((np.arange(H)[:, None] % 6) + 0.5) / 6) + 0.03 * (col_ ^ fila)
img = AZUL[None, None, :] * (punto + 0.04 * rng.standard_normal((H, W)))[..., None]

# 2. dibujos en blanco (letras) y escudos, a 4× y reducidos (bordes suaves)
K = 4
capa = Image.new('L', (W * K, H * K), 0)
alto_letra = 0.056 * px * K                           # 5,6 cm de alto de mayúscula (algo menos de la mitad del ancho)
f = ImageFont.truetype(FUENTE, int(alto_letra / 0.714))
TXT = "WOODPETANKER'S"
for u0, u1 in ((0.22, 0.70), (0.80, 1.28)):           # de junto al escudo hasta el centro (la nuca), en cada mitad
    # la palabra, con 0,12 em entre letras, y estrechada hasta que quepa: en la bufanda las letras son altas y estrechas
    tr = 0.12 * f.size; ancho = sum(f.getlength(ch) for ch in TXT) + tr * (len(TXT) - 1)
    pal = Image.new('L', (int(ancho) + 8, H * K), 0); dp = ImageDraw.Draw(pal)
    caja = dp.textbbox((0, 0), 'W', font=f); x = 4; y = H * K / 2 - (caja[1] + caja[3]) / 2
    for ch in TXT:
        dp.text((x, y), ch, font=f, fill=255); x += f.getlength(ch) + tr
    largo = int((u1 - u0) * px * K)
    print('letras: %.0f %% de su ancho natural' % (100 * largo / pal.width))
    capa.paste(pal.resize((largo, H * K), Image.LANCZOS), (int(u0 * px * K), 0))
letras = np.asarray(capa.resize((W, H), Image.LANCZOS), np.float32) / 255
img = img * (1 - letras[..., None]) + BLANCO * (0.95 + 0.05 * punto[..., None]) * letras[..., None]

esc = Image.open(os.path.join(ROOT, 'img', 'woodpetankers-escudo-320.webp')).convert('RGBA')
esc = esc.crop(esc.getchannel('A').getbbox())
alto_e = int(0.095 * H / 0.115)                       # 9,5 cm de ancho de bufanda
for centro, giro in ((FLECO + 0.085, -90), (LARGO - FLECO - 0.085, 90)):   # de pie al colgar: la cabeza del escudo, hacia el cuello
    lado_largo = int(0.105 * px)                      # 10,5 cm a lo largo
    e = esc.resize((int(lado_largo * esc.width / esc.height), lado_largo), Image.LANCZOS).rotate(giro, expand=True)
    if e.height > alto_e: e = e.resize((int(e.width * alto_e / e.height), alto_e), Image.LANCZOS)
    a = np.asarray(e, np.float32) / 255
    x0 = int(centro * px - e.width / 2); y0 = (H - e.height) // 2
    zona = img[y0:y0 + e.height, x0:x0 + e.width]
    img[y0:y0 + e.height, x0:x0 + e.width] = zona * (1 - a[..., 3:]) + a[..., :3] * (0.94 + 0.06 * punto[y0:y0 + e.height, x0:x0 + e.width, None]) * a[..., 3:]

# 3. remate blanco de 5 mm y flecos: borlas de hilos blancos, de 4 a 5 cm, separadas por huecos
alfa = np.ones((H, W), np.float32)
dist = np.minimum(u, LARGO - u)                       # metros hasta la punta
remate = (dist >= FLECO) & (dist < FLECO + 0.005)
img[np.broadcast_to(remate, (H, W))] = BLANCO * 0.92
fleco = np.broadcast_to(dist < FLECO, (H, W))
borla = 0.0065 * H / 0.115                            # una borla cada 6,5 mm a lo ancho
jj = np.arange(H)
idx = np.floor(jj / borla).astype(int); dentro = (jj / borla) % 1
largo_b = FLECO * (0.82 + 0.18 * rng.random(idx.max() + 1))[idx]           # largo de cada borla
hilo = (dentro > 0.12) & (dentro < 0.88)                                      # hueco entre borlas
brillo = 0.82 + 0.18 * np.abs(np.sin(dentro * np.pi * 4))                     # hilos retorcidos
for lado in (0, 1):
    cols = np.where(u[0] < FLECO)[0] if lado == 0 else np.where(u[0] > LARGO - FLECO)[0]
    dd = dist[0, cols]                                                        # 0 en la punta … FLECO junto al remate
    on = hilo[:, None] & ((FLECO - dd)[None, :] < largo_b[:, None])
    alfa[:, cols] = on
    img[:, cols] = BLANCO * (brillo[:, None] * (0.9 + 0.1 * (dd / FLECO))[None, :])[..., None]
img = np.clip(img, 0, 1)
out = np.dstack([img, alfa[..., None]])
dst = os.path.join(HERE, 'woodpetankers-bufanda.png')
Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(dst, optimize=True)
print('escrito', os.path.relpath(dst, ROOT), '%d × %d' % (W, H), '%.0f KB' % (os.path.getsize(dst) / 1024))
