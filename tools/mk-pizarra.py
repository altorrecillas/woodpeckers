#!/usr/bin/env python3
"""Genera pizarra.html: la portada tal cual, con el tema de prueba «Pizarra de bar» encima.

Uso (desde la carpeta de la web):  python3 tools/mk-pizarra.py [versión del css]

La prueba no se enlaza desde ninguna página ni se indexa. Si cambias index.html y quieres que
la prueba lo refleje, vuelve a ejecutar esto. El aspecto está entero en css/pizarra.css.
"""
import os
import re
import sys

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
V = sys.argv[1] if len(sys.argv) > 1 else '1'
t = open('index.html', encoding='utf-8').read()


def rep1(a, b):
    global t
    assert t.count(a) == 1, (a[:60], t.count(a))
    t = t.replace(a, b)


rep1('<html lang="es">', '<html lang="es" class="tema-pizarra">')
rep1('<meta name="robots" content="index, follow" />', '<meta name="robots" content="noindex, nofollow" />')
rep1('<meta name="theme-color" content="#0e0a08" />', '<meta name="theme-color" content="#23322d" />')
t, n = re.subn(r'<title>[^<]*</title>', "<title>Prueba de diseño «Pizarra» · Woodpecker's Gavà</title>", t, count=1)
assert n == 1
# la prueba no es una versión de idioma ni debe competir con la portada
t, n = re.subn(r'<link rel="alternate" hreflang="[^"]+" href="[^"]+" />\n', '', t)
assert n == 3, n
rep1('<link rel="preload" href="fonts/bricolage-grotesque-latin.woff2" as="font" type="font/woff2" crossorigin>',
     '<link rel="preload" href="fonts/caveat-brush-latin.woff2" as="font" type="font/woff2" crossorigin>\n'
     '<link rel="preload" href="fonts/patrick-hand-latin.woff2" as="font" type="font/woff2" crossorigin>')
rep1('<link rel="preload" as="image" href="img/hero.webp" fetchpriority="high" />\n', '')
m = re.search(r'<link rel="stylesheet" href="css/burger\.css\?v=\d+">\n', t)
assert m
t = t.replace(m.group(0), m.group(0)
              + '<!-- PRUEBA: tema «Pizarra de bar». Todo lo que cambia el aspecto está en este archivo. -->\n'
              + '<link rel="stylesheet" href="css/pizarra.css?v=' + V + '">\n', 1)
# los datos estructurados son de la portada real, no de la prueba
t, n = re.subn(r'<script type="application/ld\+json">.*?</script>\n', '', t, flags=re.S)
assert n >= 1
# filtro que da a los titulares el borde irregular de la tiza
m = re.search(r'<body[^>]*>\n', t)
assert m
t = t.replace(m.group(0), m.group(0)
              + '<svg class="tiza-defs" aria-hidden="true" focusable="false"><filter id="tiza" x="-3%" y="-12%" width="106%" height="124%">'
              + '<feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4" result="n"></feTurbulence>'
              + '<feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"></feDisplacementMap></filter></svg>\n', 1)
open('pizarra.html', 'w', encoding='utf-8').write(t)
print('pizarra.html generado (%d líneas, css v=%s)' % (len(t.splitlines()), V))
