"""Parche bordado redondo con el logo de Woodpecker's (el pájaro carpintero de la web, img/mascota-busto.webp) para la
sudadera de Pilar, que es jugadora invitada y no lleva el escudo de Woodpetanker's (petición del 05-12-2026).

Disco crema con el busto del pájaro dentro (recortado por el círculo, así el traje no acaba en recto) y un borde rojo
(--ketchup de la web), como los parches de tela. Sale tools/parches/woodpeckers-pajaro.png (320 × 320, con
transparencia), que tools/mkchars.py borda en el pecho (hoodie=dict(logo=…) en la ficha de Pilar).
Uso: python3 tools/parches/pajaro.py"""
import os
from PIL import Image, ImageDraw, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
S = 4 * 320                                        # se dibuja a 4× y se reduce (bordes suaves)
CREMA, ROJO = (254, 245, 231, 255), (230, 57, 70, 255)
R_FUERA, R_DENTRO = S // 2 - 6, S // 2 - 6 - 4 * 15

def disco(r):
    m = Image.new('L', (S, S), 0); ImageDraw.Draw(m).ellipse((S / 2 - r, S / 2 - r, S / 2 + r, S / 2 + r), fill=255); return m

out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
out.paste(Image.new('RGBA', (S, S), ROJO), (0, 0), disco(R_FUERA))
out.paste(Image.new('RGBA', (S, S), CREMA), (0, 0), disco(R_DENTRO))
busto = Image.open(os.path.join(ROOT, 'img', 'mascota-busto.webp')).convert('RGBA')
lado = int(R_DENTRO * 2 * 0.9)                     # el penacho y el pico caben; lo que sobra por abajo (el traje) lo recorta el círculo
busto = busto.resize((lado, lado), Image.LANCZOS)
capa = Image.new('RGBA', (S, S), (0, 0, 0, 0)); capa.paste(busto, ((S - lado) // 2 - int(0.03 * lado), (S - lado) // 2 + int(0.09 * lado)), busto)
capa.putalpha(ImageChops.multiply(capa.getchannel('A'), disco(R_DENTRO - 4)))
out.alpha_composite(capa)
out = out.resize((320, 320), Image.LANCZOS)
dst = os.path.join(HERE, 'woodpeckers-pajaro.png'); out.save(dst, optimize=True)
print('escrito', os.path.relpath(dst, ROOT), out.size, '%.0f KB' % (os.path.getsize(dst) / 1024))
