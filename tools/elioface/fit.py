"""Cara de Elio a partir de sus fotos, todas a la vez (tools/juanface/multivista.py; las funciones de render,
correspondencias, cámaras, campo RBF y horneado salen de tools/juanface/fit.py).

  Fotos (en photos/, no se publican; son capturas de pantalla de las que se recorta y se amplía la cabeza, RECORTES):
    A  elio_a_head.jpg  al aire libre, casi de frente, riendo con los ojos cerrados: forma de los ojos para arriba y el
                        ancho de la cara
    B  elio_b_head.jpg  en un interior, sonriendo, algo girado: forma
    C  elio_c_head.jpg  sentado, riendo, con la cabeza ladeada: forma (poco)
    D  elio_d_head.jpg  el cartel de la temporada, lanzando: serio, tres cuartos, la cara pequeña: forma de la boca y la
                        mandíbula
    E  elio_e_head.jpg  la cara grande del cartel: serio, tres cuartos, la más nítida, pero en una sola tinta (azul) y
                        cortada por el borde: manda en la forma en reposo y de ella sale la textura. F es su reflejo,
                        para el lado que no ve
  En todas lleva gorra: de las cejas para arriba no se cree a MediaPipe, y lo que tapan la gorra y el flequillo no se
  hornea. En A, B y C se ríe: boca, mejillas, mandíbula y párpados cuentan poco en la forma (los deciden D y E, en las
  que está serio).

  1. Correspondencias entre los 478 puntos de MediaPipe y la cabeza de MakeHuman (render frontal); los puntos de los
     párpados que caen dentro del ojo se llevan al borde del párpado (multivista.a_la_piel).
  2. Forma con las cinco fotos a la vez (multivista.forma); los ojos, algo entornados (OJOS). Lo de dentro de la cabeza
     sigue a la piel.
  3. Textura. Sus fotos en color son pequeñas, borrosas y riendo (los surcos de la risa quedarían pintados en una cara
     seria); la única nítida y en reposo es la E, sin color. La textura sale de ella: se hornea con su reflejo, se le
     quita su luz (multivista.sin_luz y un campo plano que se lleva la sombra de la visera) y su gris pasa a ser el
     claroscuro de una piel de su color (PIEL, moreno): cejas, párpados, arrugas, nariz y la línea de la boca son los
     suyos. Encima, lo poco de color que tiene una cara: labios, sombra de barba y el rubor de mejillas y nariz
     (medidos en las fotos en color).
  4. Lo que no ve la foto: pelo castaño oscuro pintado en el cuero cabelludo, los lados y la nuca, y el flequillo que le
     asoma bajo la gorra.

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py elio_dump.npz .
Escribe elio_fit.npz y elio_skin.jpg; en _debug/ quedan imágenes para revisar.
"""
import os, sys, json, subprocess, importlib.util
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('multivista', os.path.join(HERE, '..', 'juanface', 'multivista.py'))
M = importlib.util.module_from_spec(_spec); sys.modules['multivista'] = M; _spec.loader.exec_module(M)
J, R = M.J, M.R
FACE_OVAL, L_EYE, R_EYE, LIPS_OUT, LIPS_IN, JAW, BROWS, NOSE = M.FACE_OVAL, M.L_EYE, M.R_EYE, M.LIPS_OUT, M.LIPS_IN, M.JAW, M.BROWS, M.NOSE
sst, poly_mask, lab_stats, color_transfer, pyr_blend = J.smoothstep, J.poly_mask, J.lab_stats, J.color_transfer, J.pyr_blend
FOTOS = dict(A='photos/elio_a_head.jpg', B='photos/elio_b_head.jpg', C='photos/elio_c_head.jpg', D='photos/elio_d_head.jpg',
             E='photos/elio_e_head.jpg', F='photos/elio_e_head_flip.jpg')
# de dónde sale cada cabeza: captura original, recorte (x0, y0, x1, y1) y ampliación
RECORTES = dict(A=('photos/elio_a.jpg', (40, 520, 900, 1600), 1.0), B=('photos/elio_b.jpg', (200, 40, 820, 680), 1.5),
                C=('photos/elio_c.jpg', (290, 0, 770, 440), 2.0), D=('photos/elio_d.jpg', (320, 330, 660, 650), 3.0),
                E=('photos/elio_d.jpg', (640, 30, 1080, 470), 2.0))
TINTA = 'EF'
OJOS = 0.23                  # abertura de los ojos (alto/ancho): en las fotos en las que está serio los lleva entornados (0,22-0,25 en la E)
# color de su piel (Lab de OpenCV, 0..255): moreno y rojizo. El tono es el de sus fotos en color corrientes (A, B y C: unos
# 33 grados, más rojo que amarillo; el cartel, D, está virado a naranja) y va más oscuro y saturado de lo que se quiere ver,
# porque la luz del juego lo aclara y lo lava (medido en las capturas: de a,b = 22,24 en la textura a 20,17 en la cara)
PIEL = (128.0, 147.5, 148.0)
CONTRASTE = 0.9              # exponente del gris de la E al pasarlo a luz de la piel
BRILLOS = 0.5                # cuánto queda de lo que en la E es más claro que la piel media (los brillos del sol en mejillas y nariz)
SOMBRA = 0.92                # cuánto de la luz gruesa de la foto se quita (1 = toda)
MOTEADO = 0.25               # cuánto se alisa el moteado de la piel que trae el cartel (detalle de 3 a 24 texeles): poco, que es un hombre curtido
LABIOS = 0.88                # luz de los labios respecto a la de la piel
LISA = 0.3                   # cuánto se iguala la luz gruesa de la piel a la media (multivista.piel_lisa): manchas que quedan de la luz del cartel
# La edad. Sus fotos son pequeñas y el horneado sale blando: las arrugas grandes son las suyas (las de la E, sin alisar), y
# el relieve fino de una piel de su edad (arrugas de la frente, patas de gallo, poro) se toma de la piel mayor de MakeHuman,
# que comparte el mapa UV: su luz dividida por su media de alrededor (banda, texeles), elevada a fuerza
ARRUGAS = dict(piel='old_caucasian_male/old_lightskinned_male_diffuse.png', banda=11, fuerza=0.75, fuera=0.45)
# sombra de barba de un día (mandíbula, barbilla y bigote): cuánto oscurece, y los puntos de pelo (cuántos, y lo que tapan)
BARBA_DIA = dict(luz=0.06, a=-2.0, b=-1.5, puntos=0.24, fuerza=0.36, mejillas=0.18)   # (foto D: sutil; mejillas: lo que queda en ellas)
TONO = (1.0, 1.0, 0.0)       # saturación, brillo y giro del tono finales de la piel (multivista.tono_final); (1, 1, 0): se queda como está
GORRA = dict(front=0.42, side=0.09)      # borde de la gorra (dm sobre los ojos y sobre lo alto de las orejas): cap de 'elio' en tools/mkchars.py
FLEQUILLO = 0.1              # cuánto asoma el pelo por debajo de la gorra en la frente (dm)
PELO = np.array([[24, 30, 40], [34, 42, 56], [18, 22, 30], [46, 58, 76], [30, 37, 50]], np.float32)   # castaño oscuro (BGR)
CEJAS_ARRIBA = [70, 63, 105, 66, 107, 336, 296, 334, 293, 300]      # línea de arriba de las cejas, de su sien derecha a la izquierda
# cejas pintadas. De la nariz hacia fuera, el borde de arriba y el de abajo de cada ceja según MediaPipe (derecha e izquierda).
# Medido en sus fotos (perfil de luz subiendo desde el párpado en A, B y D): su ceja de verdad va por la mitad de abajo de
# esa zona (alto: lo que sube desde el borde de abajo), no llega al primer punto ni al último (de, a: en estaciones) y es
# gruesa (grosor, dm, en cada estación) y oscura
CEJA_ARRIBA = ([107, 66, 105, 63, 70], [336, 296, 334, 293, 300]); CEJA_ABAJO = ([55, 65, 52, 53, 46], [285, 295, 282, 283, 276])
CEJAS = dict(alto=0.0, de=0.25, a=3.7, grosor=(0.046, 0.058, 0.052, 0.036, 0.018), pelos=430, largo=(0.05, 0.09), sombra=0.18, fuerza=0.9, tono=0.62,
             recta=0.65, deshilachado=0.4)     # (foto D: oscuras pero finas, rectas, el borde de arriba deshilachado y la cola estrecha)
# La cara, tan ancha como en la foto de frente. En la forma mandan las fotos de tres cuartos (D y E): los puntos del
# contorno apenas cuentan en la de frente (miran de lado), y la cara salía más ancha que en la A, la única de frente:
# 2,31 distancias entre ojos en los pómulos y 1,70 en la mandíbula (puntos 136-365) frente a 2,26 y 1,61 (y 1,57 en la D).
# Después del ajuste se mide y se estrecha lo que sobre, hasta estos topes: (pómulos, mandíbula), en tanto por uno
ESTRECHAR = (0.05, 0.08)
BARBA = [172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 425, 327, 2, 98, 205]   # donde le sombrea la barba
NARIZ = [6, 351, 399, 420, 279, 4, 49, 198, 174, 122]


def gris(im):
    """La foto E va en una sola tinta (azul): se queda en gris, con los tres canales iguales."""
    return cv2.cvtColor(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)


def piel_gris(im, cam):
    """Como multivista.piel_en_foto para una foto sin color: mejillas y nariz, y solo lo que no está en sombra."""
    val = im[..., 0].astype(np.float32); pm = np.zeros(im.shape[:2], np.float32)
    for poly in M.CHEEKS: pm = np.maximum(pm, poly_mask(im.shape, cam.P2[poly]))
    pm = np.maximum(pm, poly_mask(im.shape, cam.P2[NARIZ]))
    ref_v = float(np.percentile(val[pm > 0.5], 60))
    return pm * (val > ref_v * 0.5), ref_v


def ejes(cam):
    """Punto entre los ojos, eje de los ojos y «arriba» de la cara en la foto (px): las cabezas van ladeadas."""
    P = cam.P2; cd, ci = 0.5 * (P[33] + P[133]), 0.5 * (P[362] + P[263]); c = 0.5 * (cd + ci)
    ex = (ci - cd) / np.linalg.norm(ci - cd); up = np.array([ex[1], -ex[0]])
    return c, ex, (up if up[1] < 0 else -up)


def sin_gorra(im, cam, ref_v):
    """Lo que vale de una foto con gorra (1) y lo que no (0). Por encima de la línea de arriba de las cejas (las cejas
    siempre valen) queda fuera lo oscuro (la gorra, el flequillo, la sombra dura de la visera) y, en todo caso, lo que
    está más de un quinto del ancho de la cara por encima; también el borde de la foto."""
    P = cam.P2; fw = np.ptp(P[FACE_OVAL, 0]); c, ex, up = ejes(cam)
    q = P[CEJAS_ARRIBA] + up * fw * 0.03
    if (q[-1] - q[0]) @ ex < 0: q = q[::-1]
    lejos = ex * fw * 3; alto = up * fw * 5
    encima = poly_mask(im.shape, np.concatenate([[q[0] - lejos], q, [q[-1] + lejos, q[-1] + lejos + alto, q[0] - lejos + alto]])) > 0.5
    yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]].astype(np.float32)
    h = (xx - c[0]) * up[0] + (yy - c[1]) * up[1]                       # altura sobre la línea de los ojos (px)
    hb = max(float((P[i] - c) @ up) for i in CEJAS_ARRIBA)
    val = cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2HSV)[..., 2].astype(np.float32), (0, 0), max(1.0, fw * 0.006))
    oscuro = ((val < ref_v * 0.55) & encima).astype(np.uint8)
    oscuro = cv2.morphologyEx(oscuro, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    oscuro = cv2.dilate(oscuro, np.ones((int(fw * 0.03) | 1,) * 2, np.uint8)) * encima
    fuera = np.maximum(oscuro, h > hb + fw * 0.2).astype(np.float32)
    v = 1 - np.clip(cv2.GaussianBlur(fuera, (0, 0), fw * 0.008), 0, 1)
    b = np.zeros(im.shape[:2], np.float32); b[5:-5, 5:-5] = 1
    return v * cv2.GaussianBlur(b, (0, 0), 2)


def campo_plano(G, w, sigma=40, pasadas=3):
    """Luz gruesa de la piel en la textura gris G (donde w > 0,5): media suave de alrededor sin contar lo que no es piel
    lisa (cejas, pelo, orificios y brillos se apartan solos por ser mucho más oscuros o claros que su entorno). Dividir
    por ella quita lo que le queda de la luz de la foto (la sombra de la visera sobre los ojos, un lado más oscuro).
    Devuelve la luz gruesa, cuánta piel la respalda en cada sitio y la máscara de piel lisa."""
    dentro = w > 0.5; m = dentro.astype(np.float32)
    for _ in range(pasadas):
        cnt = cv2.GaussianBlur(m, (0, 0), sigma)
        est = cv2.GaussianBlur(G * m, (0, 0), sigma) / np.maximum(cnt, 1e-3)
        r = G / np.maximum(est, 1e-3)
        m = (dentro & (r > 0.72) & (r < 1.35)).astype(np.float32)
    cnt = cv2.GaussianBlur(m, (0, 0), sigma)
    return cv2.GaussianBlur(G * m, (0, 0), sigma) / np.maximum(cnt, 1e-3), cnt, m


def luz_local(G, w, radio=38, pct=65, escala=4):
    """Nivel de la piel alrededor de cada texel de la textura gris G (donde w > 0,5): un percentil alto del entorno, que
    no cuenta lo oscuro que no es piel (cejas, pestañas, orificios) aunque ocupe media ventana. A diferencia de
    campo_plano, sigue a la piel también dentro de una sombra arrojada (la de la visera sobre los ojos y las cejas): al
    dividir por él, la sombra se va y las cejas quedan igual de oscuras respecto a la piel de al lado. Donde falta
    textura alrededor (la abertura del ojo, lo que tapa la gorra), el percentil se mide solo entre los texeles que
    hay. Se calcula a escala reducida."""
    from scipy.ndimage import percentile_filter, uniform_filter
    ok = w > 0.5; yy, xx = np.nonzero(ok)
    y0, y1, x0, x1 = max(0, yy.min() - 2 * radio), yy.max() + 2 * radio, max(0, xx.min() - 2 * radio), xx.max() + 2 * radio
    g = cv2.resize(np.where(ok, G, 0)[y0:y1, x0:x1], None, fx=1 / escala, fy=1 / escala, interpolation=cv2.INTER_AREA)
    m = cv2.resize(ok[y0:y1, x0:x1].astype(np.float32), (g.shape[1], g.shape[0]), interpolation=cv2.INTER_AREA)
    g = np.where(m > 0.5, g / np.maximum(m, 1e-3), 0.0); m = (m > 0.5).astype(np.float32)
    tam = 2 * (radio // escala) + 1
    f = uniform_filter(m, tam)                                          # fracción de la ventana con textura
    qs = np.array([pct, 72, 79, 86, 92, 96, 99], np.float32)
    mapas = np.stack([percentile_filter(g, float(q), size=tam) for q in qs])
    q = np.clip(100 - f * (100 - pct), pct, 99)                         # los que faltan valen 0: el percentil sube lo que haga falta
    k = np.clip(np.searchsorted(qs, q.ravel(), side='right') - 1, 0, len(qs) - 2).reshape(q.shape)
    t = (q - qs[k]) / (qs[k + 1] - qs[k])
    ii, jj = np.mgrid[0:g.shape[0], 0:g.shape[1]]
    est = mapas[k, ii, jj] * (1 - t) + mapas[k + 1, ii, jj] * t
    v = ((m > 0.5) & (f > 0.12)).astype(np.float32)
    est = cv2.GaussianBlur(est * v, (0, 0), 2.5) / np.maximum(cv2.GaussianBlur(v, (0, 0), 2.5), 1e-3)
    out = np.zeros_like(G); cnt = np.zeros_like(G)
    out[y0:y1, x0:x1] = cv2.resize(est, (min(x1, G.shape[1]) - x0, min(y1, G.shape[0]) - y0), interpolation=cv2.INTER_LINEAR)
    cnt[y0:y1, x0:x1] = cv2.resize(cv2.GaussianBlur(v, (0, 0), 2.5), (min(x1, G.shape[1]) - x0, min(y1, G.shape[0]) - y0), interpolation=cv2.INTER_LINEAR)
    return out, cnt


def suavizar(face_tex, cuanto, fino, grueso):
    """Como multivista.suavizar_arrugas con la banda que se quiera: baja el detalle de la luz entre fino y grueso
    (texeles) según el mapa cuanto (0..1). Quita el moteado que trae la foto del cartel sin tocar el poro ni el color."""
    lab = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0]; medio = cv2.GaussianBlur(L, (0, 0), fino) - cv2.GaussianBlur(L, (0, 0), grueso)
    lab[..., 0] = L - medio * np.clip(cuanto, 0, 1)
    out = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    return face_tex + (out - face_tex) * (np.clip(cuanto, 0, 1) > 0.01)[..., None]


def vista(mesh, Vg, tex, cam):
    """La cabeza ajustada, con su textura, vista por la cámara (ya resuelta) de una foto: para ponerla al lado de la foto."""
    px, z = cam.project(Vg)
    ids = R.raster_ids(px, -z, mesh.tris, cam.W, cam.H)
    ys, xs, t, bc = R.barycentric(ids, px, mesh.tris)
    uv = (mesh.tuv[t] * bc[:, :, None]).sum(1)
    col = R.sample(tex, np.stack([uv[:, 0] * tex.shape[1], (1 - uv[:, 1]) * tex.shape[0]], 1)).astype(np.float32)
    nz = R.vertex_normals(cam.cam_points(Vg), mesh.tris)[:, 2]
    nz = (nz[mesh.tris[t]] * bc).sum(1); nz = nz * (-1.0 if np.median(nz) > 0 else 1.0)       # (hacia la cámara, negativo)
    img = np.full((cam.H, cam.W, 3), 200, np.float32)
    img[ys, xs] = col[:, :3] * (0.5 + 0.55 * np.clip(-nz, 0, 1))[:, None]
    return np.clip(img, 0, 255).astype(np.uint8)


def estrechar(V, lm, ears, cuanto):
    """Desplazamiento que estrecha la cara (x hacia el plano medio) de los pómulos para abajo: cuanto[0] a la altura de
    los pómulos (puntos 234-454 y 93-323) y cuanto[1] en la mandíbula (136-365) y la barbilla; nada de los ojos para
    arriba, ni en el cuello, ni de las orejas para atrás. lm(i): punto 3D del punto i de MediaPipe sobre V."""
    y = lambda *ii: float(np.mean([lm(i)[1] for i in ii]))
    y_oj, y_pom, y_mej, y_man, y_bar = y(33, 133, 362, 263), y(234, 454), y(93, 323), y(136, 365), y(152)
    k = np.interp(V[:, 1], [y_bar - 0.6, y_bar - 0.15, y_man, y_mej, y_pom, y_oj + 0.3], [0, cuanto[1], cuanto[1], cuanto[0], cuanto[0], 0])
    z_or = V[ears, 2].min()                                             # por detrás de las orejas no se toca
    k = k * J.smoothstep(z_or - 0.1, z_or + 0.35, V[:, 2])
    d = np.zeros_like(V); d[:, 0] = -V[:, 0] * k
    return d


BOCA_ARRIBA = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308]      # borde de dentro del labio de arriba, de comisura a comisura
BOCA_ABAJO = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]       # y el del de abajo


def cerrar_boca(V, disp, lm, radio=0.1, lleno=0.03, sx=0.06, cruce=0.008):
    """Boca cerrada. En las fotos en las que está serio (D y E) habla, y el ajuste deja los labios separados unas décimas
    de milímetro: entre ellos asoman los dientes (una línea clara). Cerca de la línea entre los labios (a menos de radio dm,
    medido en la malla base V, donde se tocan) el desplazamiento de cada vértice pasa a ser la media de los de esa franja
    a su misma altura de la boca (la x, con un peso gaussiano de sx dm), sin mirar si están arriba o abajo: el labio de
    arriba y el de abajo se mueven igual en la línea y vuelven a tocarse como en la malla base. Del todo hasta lleno dm de
    la línea, mirando de frente (por dentro, donde los labios se tocan, el ajuste mueve la piel con la de delante y la
    abría), y de ahí a radio se vuelve poco a poco al ajuste, que es el que da el grosor de los labios. Aun así, los
    labios se tocan muy de refilón y cualquier diferencia de décimas de milímetro abre una rendija por la que asoman los
    dientes: por eso, por último, junto a la línea el labio de abajo sube y el de arriba baja cruce dm (se montan un poco). lm(i): punto 3D
    del punto i de MediaPipe sobre V. Devuelve el desplazamiento corregido y lo que se llegó a mover (dm)."""
    linea = np.array([0.5 * (lm(a) + lm(b)) for a, b in zip(BOCA_ARRIBA, BOCA_ABAJO)])
    # distancia a la línea vista de frente (x, y): lo que queda detrás de ella (la cara de dentro de los labios, por donde
    # se tocan, hasta 3,5 cm de fondo) cuenta como la propia línea
    d = np.full(len(V), 1e9); L2 = linea[:, :2]
    cerca = np.nonzero((np.linalg.norm(V[:, :2] - L2.mean(0), axis=1) < 1.2) & (V[:, 2] > linea[:, 2].min() - 0.35))[0]
    for p, q in zip(L2[:-1], L2[1:]):                                    # (por tramos)
        t = np.clip(((V[cerca, :2] - p) @ (q - p)) / ((q - p) @ (q - p)), 0, 1)
        d[cerca] = np.minimum(d[cerca], np.linalg.norm(V[cerca, :2] - (p + t[:, None] * (q - p)), axis=1))
    zona = np.nonzero(d < radio)[0]
    w_ = np.exp(-0.5 * ((V[zona, 0][:, None] - V[zona, 0][None, :]) / sx) ** 2)
    media = (w_ @ disp[zona]) / w_.sum(1, keepdims=True)
    k = J.smoothstep(radio, lleno, d[zona])[:, None]
    out = disp.copy(); out[zona] = disp[zona] + k * (media - disp[zona])
    o_ = np.argsort(linea[:, 0]); y_l = np.interp(V[zona, 0], linea[o_, 0], linea[o_, 1])
    junto = J.smoothstep(0.03, 0.01, d[zona]) * J.smoothstep(linea[:, 0].max() + 0.025, linea[:, 0].max() - 0.005, np.abs(V[zona, 0]))
    out[zona, 1] += cruce * junto * np.where(V[zona, 1] < y_l, 1.0, -1.0)
    return out, float(np.linalg.norm(out - disp, axis=1).max())


def rasgos(pt):
    """Medidas de la boca, las cejas y la nariz en distancias entre ojos: ancho de la boca, alto del labio de arriba y del
    de abajo, abertura, de cada ceja (borde de abajo) al párpado, y ancho de la nariz en la base y en las aletas.
    pt(i): punto i en 2D con la y hacia abajo."""
    od, oi = 0.5 * (pt(33) + pt(133)), 0.5 * (pt(362) + pt(263)); d = np.linalg.norm(oi - od)
    ex = (oi - od) / d; ey = np.array([-ex[1], ex[0]])
    def seguro(fn):
        try: return fn()
        except (KeyError, TypeError): return float('nan')
    h = lambda a, b: seguro(lambda: float((pt(b) - pt(a)) @ ey) / d)
    w = lambda a, b: seguro(lambda: abs(float((pt(b) - pt(a)) @ ex)) / d)
    return [w(61, 291), h(0, 13), h(14, 17), h(13, 14), h(52, 159), h(282, 386), w(98, 327), w(48, 278)]


def preparar(lmdir):
    """Las cabezas recortadas de las capturas, el reflejo de la E y los puntos de MediaPipe de todas."""
    for k, (src, (x0, y0, x1, y1), s) in RECORTES.items():
        dst = os.path.join(lmdir, FOTOS[k])
        if os.path.exists(dst): continue
        c = cv2.imread(os.path.join(lmdir, src))[y0:y1, x0:x1]
        if s != 1: c = cv2.resize(c, None, fx=s, fy=s, interpolation=cv2.INTER_LANCZOS4)
        cv2.imwrite(dst, c, [cv2.IMWRITE_JPEG_QUALITY, 96])
    flip = os.path.join(lmdir, FOTOS['F'])
    if not os.path.exists(flip): cv2.imwrite(flip, cv2.flip(cv2.imread(os.path.join(lmdir, FOTOS['E'])), 1), [cv2.IMWRITE_JPEG_QUALITY, 96])
    lmp = os.path.join(lmdir, 'photos2.json')
    if not os.path.exists(lmp) or any(f not in json.load(open(lmp)) for f in FOTOS.values()):
        subprocess.run(['node', 'lm.mjs', 'photos2.json'] + list(FOTOS.values()), cwd=lmdir, check=True, stdout=subprocess.DEVNULL)
    return json.load(open(lmp))


def main(dump, lmdir):
    mesh = J.Mesh(dump); dd = np.load(dump)
    MPFB = os.environ.get('MPFB_DATA', os.path.expanduser('~/.config/blender/4.5/mpfb/data'))
    skin = cv2.imread(mesh.skin_path)
    if skin.shape[0] > 2048: skin = cv2.resize(skin, (2048, 2048), interpolation=cv2.INTER_AREA)
    eye_tex = cv2.imread(os.path.join(MPFB, 'eyes/materials/brown_eye.png'))
    brow_tex = cv2.imread(os.path.join(MPFB, 'eyebrows/eyebrow009/eyebrow009.png'), cv2.IMREAD_UNCHANGED)
    dbg = os.path.join(HERE, '_debug'); os.makedirs(dbg, exist_ok=True)
    TH, TW = skin.shape[:2]
    lmj = preparar(lmdir)
    # (con ELIO_CACHE=1 se reutilizan la forma y el horneado de la vez anterior, _debug/cache.npz: para repetir solo la
    # pintura de la textura, que es lo rápido. Sin ella se calcula todo y se guarda)
    cache = os.path.join(dbg, 'cache.npz')
    guardado = np.load(cache) if os.environ.get('ELIO_CACHE') and os.path.exists(cache) else None

    # 1. correspondencias
    S = 1024
    img, P2, ids = J.render_front(mesh, skin, eye_tex, brow_tex, S)
    if guardado is None:
        cv2.imwrite(os.path.join(lmdir, '_mh_render.png'), img)
        subprocess.run(['node', 'lm.mjs', '_mh_render.json', '_mh_render.png'], cwd=lmdir, check=True, stdout=subprocess.DEVNULL)
    rl = json.load(open(os.path.join(lmdir, '_mh_render.json')))['_mh_render.png']
    assert rl['faces'], 'MediaPipe no ha encontrado la cara en el render de MakeHuman'
    corr = J.correspondences(mesh, P2, ids, rl['faces'][0]['lm'], S)
    M.a_la_piel(mesh, corr, P2, ids, rl['faces'][0]['lm'], S)
    idx = np.array([i for i, c in enumerate(corr) if c is not None and i < 468])
    print('correspondencias:', len(idx), 'de 468')

    # 2. forma con todas las fotos a la vez
    cam = {k: J.PhotoCam(lmj, f) for k, f in FOTOS.items()}
    ry = np.array(rl['faces'][0]['lm'])[:, 1]
    es = lambda S_: np.array([i in S_ for i in idx])
    lips = es(set(LIPS_OUT) | set(LIPS_IN)); eyes = es(set(L_EYE) | set(R_EYE)); jaw = es(set(JAW)); oval = es(set(FACE_OVAL))
    cejas = es(set(BROWS)); nariz = es(set(NOSE))
    frente = np.array([ry[i] < min(ry[j] for j in BROWS) - 0.012 for i in idx])               # por encima de las cejas: bajo la gorra
    bajo = np.array([ry[i] > ry[2] for i in idx]) & ~oval                                     # de la base de la nariz para abajo
    ojo_ry = float(np.mean(ry[[33, 133, 362, 263]]))
    mejillas = np.array([ojo_ry + 0.03 < ry[i] <= ry[2] for i in idx]) & ~nariz & ~oval & ~eyes   # de debajo de los ojos a la base de la nariz
    def pesos(**kw):
        lw = np.ones(len(idx))
        for nombre, m in (('mejillas', mejillas), ('nariz', nariz), ('bajo', bajo), ('jaw', jaw), ('lips', lips), ('frente', frente), ('cejas', cejas), ('eyes', eyes)):
            if nombre in kw: lw[m] = kw[nombre]
        return lw
    # (riendo: suben las mejillas, se abren las aletas de la nariz, se cierran los ojos y baja la mandíbula)
    rie = dict(mejillas=0.3, nariz=0.6, bajo=0.1, jaw=0.12, lips=0.03, frente=0.1, cejas=0.6, eyes=0.15)
    rig_rie = ~(lips | bajo | jaw | frente | mejillas | eyes)
    def dentro(k, m=8):                                                 # puntos que caen dentro de la foto (la E está cortada por un lado)
        P = cam[k].P2[idx]; return (P[:, 0] > m) & (P[:, 0] < cam[k].W - m) & (P[:, 1] > m) & (P[:, 1] < cam[k].H - m)
    en = {k: dentro(k) for k in FOTOS}
    print('puntos dentro de la foto: ' + ', '.join(f'{k} {int(en[k].sum())}' for k in FOTOS))
    rig = dict(A=rig_rie, B=rig_rie, C=rig_rie, D=~frente, E=~frente & en['E'], F=~frente & en['F'])
    vistas = [dict(cam=cam['A'], w=1.0, lw=pesos(**rie), pnp=rig['A'], nombre='A de frente'),
              dict(cam=cam['B'], w=0.7, lw=pesos(**dict(rie, bajo=0.2, jaw=0.3, lips=0.05, eyes=0.5, mejillas=0.5)), pnp=rig['B'], nombre='B sonriendo'),
              dict(cam=cam['C'], w=0.45, lw=pesos(**rie), pnp=rig['C'], nombre='C ladeado'),
              dict(cam=cam['D'], w=0.5, lw=pesos(frente=0.12), pnp=rig['D'], nombre='D serio'),
              dict(cam=cam['E'], w=1.0, lw=pesos(frente=0.12) * en['E'], pnp=rig['E'], nombre='E serio')]
    if guardado is not None:
        disp_geo = guardado['disp_geo']; print('forma y horneado: los de la vez anterior (ELIO_CACHE)')
    else:
        disp_geo = M.forma(mesh, corr, idx, vistas, pasadas=4, simetria=0.85)   # (la que manda en reposo, la E, solo ve un lado)
        disp_geo = disp_geo + M.entornar(corr, idx, mesh.V + disp_geo, OJOS, pasadas=4)
    disp_forma = disp_geo.copy()                                        # (lo que va a la caché)
    V1 = mesh.V + disp_geo
    def lm1(i):
        if corr[i] is None: raise KeyError(i)                           # (algún punto del contorno no tiene correspondencia)
        return J.landmarks_of(corr, V1, [i])[0]
    pA, p1 = M.proporciones(lambda i: cam['A'].P2[i].astype(float)), M.proporciones(lambda i: lm1(i)[:2] * np.array([1.0, -1.0]))
    sobra = (float(np.clip(1 - 0.5 * (pA[3] / p1[3] + pA[4] / p1[4]), 0, ESTRECHAR[0])), float(np.clip(1 - pA[7] / p1[7], 0, ESTRECHAR[1])))
    print('ancho de la cara respecto a la foto A: sobra un %.1f %% en los pómulos y un %.1f %% en la mandíbula; se estrecha' % (sobra[0] * 100, sobra[1] * 100))
    disp_geo = disp_geo + estrechar(V1, lm1, dd['ears_mask'], sobra)
    disp_geo, n_int, d_int = M.interior_sigue(mesh, disp_geo, dd['body_mask'])
    disp_geo, d_boca = cerrar_boca(mesh.V, disp_geo, lambda i: J.landmarks_of(corr, mesh.V, [i])[0])     # (lo último: nada la vuelve a abrir)
    print('boca: cerrada (los labios se mueven hasta %.1f mm)' % (d_boca * 100))
    print('interior: %d vértices siguen a la piel de delante (corrección máx. %.1f mm)' % (n_int, d_int * 100))
    Vg = mesh.V + disp_geo
    LmG = J.landmarks_of(corr, Vg, idx)
    def lm3(i, alt=()):
        for k in (i,) + tuple(alt):
            if corr[k] is not None: return J.landmarks_of(corr, Vg, [k])[0]
        raise KeyError(i)
    print('abertura de los ojos (alto/ancho): %.2f y %.2f de base, %.2f y %.2f ajustada' % tuple(M.abertura(corr, mesh.V) + M.abertura(corr, Vg)))
    # (la A es la única de frente, pero riendo: valen los anchos y la nariz; la boca y la barbilla, las de la D y la E, que
    # van de tres cuartos y con ellas los anchos no se pueden comparar)
    M.comparar_proporciones(cam['A'], lm3, 'A')
    for k in 'DE': print(f'  foto {k}: ' + '  '.join('%.2f' % v for v in M.proporciones(lambda i: cam[k].P2[i].astype(float))))
    print('rasgos (en distancias entre ojos): boca (ancho), labio de arriba, labio de abajo, abertura | ceja-párpado d, i | nariz: base, aletas')
    print('  modelo: ' + '  '.join('%.2f' % v for v in rasgos(lambda i: lm3(i)[:2] * np.array([1.0, -1.0]))))
    for k in 'ABDE': print(f'  foto {k}: ' + '  '.join('%.2f' % v for v in rasgos(lambda i: cam[k].P2[i].astype(float))))

    # 3. textura: la E y su reflejo, sin su luz
    head_tris = np.where(Vg[mesh.tris].mean(1)[:, 1] > lm3(10)[1] - 3.4)[0]
    tp = M.puntos_texel(mesh, Vg, head_tris, TW, TH)
    ys, xs, Pt, tv, bc = tp
    def a_textura(valor_v):
        o = np.zeros((TH, TW), np.float32); o[ys, xs] = (valor_v[tv] * bc).sum(1); return o
    imgs = {k: gris(cv2.imread(os.path.join(lmdir, FOTOS[k]))) for k in TINTA}
    def campo(k):
        """La cabeza ajustada, movida lo justo para que cada punto caiga en su píxel de la foto k (multivista.campo_textura,
        sin los puntos que quedan fuera de la foto: esos los inventa MediaPipe)."""
        c = cam[k]; M.resolver(c, LmG, idx, rig[k]); c._face_c = LmG.mean(0)
        D = c.residual_disp(LmG, idx)
        return Vg + J.rbf_field(Vg, LmG[en[k]], D[en[k]])
    tex, wt, campos = {}, {}, {}
    for k in TINTA:
        if guardado is not None:
            tex[k], wt[k] = guardado['tex_' + k].astype(np.float32), guardado['wt_' + k].astype(np.float32); continue
        im, c = imgs[k], cam[k]
        pm, ref_v = piel_gris(im, c)
        valido = sin_gorra(im, c, ref_v)
        campos[k] = campo(k)
        t_, w_, (y2, x2, px) = J.bake(mesh, campos[k], im, c, skin.shape, valid_px=valido)
        pt = np.zeros((TH, TW), np.float32); pt[y2, x2] = R.sample(np.ascontiguousarray(pm), px)[:, 0]
        wt[k] = np.clip(w_, 0, 1)
        print(f'  {k}: texeles con peso {int((wt[k] > 0.6).sum())}, piel en la textura {int((pt > 0.6).sum())}, válido {valido.mean():.2f}')
        tex[k] = M.sin_luz(t_, wt[k], mesh, Vg, pt, tp, nombre=k)[..., 1]
    if guardado is None:
        np.savez(cache, disp_geo=disp_forma, **{'tex_' + k: tex[k].astype(np.float16) for k in TINTA}, **{'wt_' + k: wt[k].astype(np.float16) for k in TINTA})
    # la E manda; su reflejo, en el lado que ve de refilón o le corta el borde
    xt = a_textura(Vg[:, 0]); wE_ = wt['E'][ys, xs]
    lejos = 1.0 if wE_[Pt[:, 0] > 0.25].mean() < wE_[Pt[:, 0] < -0.25].mean() else -1.0     # signo de x del lado que la E ve peor
    lado = cv2.GaussianBlur(sst(-0.05, 0.3, xt * lejos), (0, 0), 3)
    aE, aF = wt['E'] ** 5, (wt['F'] * 0.95 * lado) ** 5
    tot = aE + aF; ok = tot > 1e-7
    G = np.zeros((TH, TW), np.float32)
    G[ok] = (tex['E'][ok] * aE[ok] + tex['F'][ok] * aF[ok]) / tot[ok]
    wface = np.clip(np.maximum(wt['E'], wt['F'] * lado), 0, 1) * ok
    print('lado que la E ve peor: x', '+' if lejos > 0 else '-', '· texeles de cara:', int((wface > 0.5).sum()))
    # campo plano y paso del gris a la luz de su piel
    luz, cnt, lisa = campo_plano(G, wface)
    g_ref = float(np.median(G[lisa > 0.5]))
    luz = np.where(cnt > 0.02, luz, g_ref)
    loc, cnt2 = luz_local(G, wface)
    zf = LmG[:, 2].max()
    delante = cv2.GaussianBlur(a_textura(sst(zf - 1.15, zf - 0.85, Vg[:, 2]) * sst(0.8, 0.64, np.abs(Vg[:, 0]))), (0, 0), 4) * np.clip(cnt2 * 3, 0, 1)
    k_loc = float(np.median(loc[(lisa > 0.5) & (delante > 0.9)] / luz[(lisa > 0.5) & (delante > 0.9)]))     # (el percentil queda algo por encima de la media)
    luz = luz * (1 - delante) + np.clip(loc / k_loc, g_ref * 0.3, g_ref * 1.6) * delante
    Gp = G * (g_ref / np.maximum(luz, 1e-3)) ** SOMBRA
    rel = np.clip(Gp / g_ref, 0.05, 1.35)
    rel = np.where(rel > 1, 1 + (rel - 1) * BRILLOS, rel)
    L = PIEL[0] * rel ** CONTRASTE
    print('gris de la piel %.0f; luz gruesa de %.2f a %.2f (1 = media)' % (g_ref, (luz[lisa > 0.5] / g_ref).min(), (luz[lisa > 0.5] / g_ref).max()))

    # zonas dibujadas de frente (polígonos de puntos de MediaPipe sobre la cabeza ajustada), por texel
    sc = 300.0; fx0, fy1 = -1.3, lm3(10)[1] + 0.6
    def frontal(polys, pluma, crecer=1.0):
        m = np.zeros((int(3.4 * sc), int(2.6 * sc)), np.float32)
        for poly in polys:
            p = np.array([lm3(i)[:2] for i in poly if corr[i] is not None]); c = p.mean(0); p = c + (p - c) * crecer
            m = np.maximum(m, poly_mask(m.shape, np.stack([(p[:, 0] - fx0) * sc, (fy1 - p[:, 1]) * sc], 1)))
        m = cv2.GaussianBlur(m, (0, 0), pluma * sc)
        v = R.sample(np.ascontiguousarray(m), np.stack([(Pt[:, 0] - fx0) * sc, (fy1 - Pt[:, 1]) * sc], 1))[:, 0] * (Pt[:, 2] > zf - 1.3)
        o = np.zeros((TH, TW), np.float32); o[ys, xs] = v; return o
    labios_m = frontal([LIPS_OUT], 0.02)
    barba_m = frontal([BARBA], 0.09) * (1 - frontal([LIPS_OUT], 0.03, 1.12))
    # dónde se nota (foto D): bigote, barbilla y la línea de la mandíbula; en las mejillas, apenas
    bigote_m = frontal([[61, 98, 2, 327, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]], 0.03)
    menton_m = frontal([[61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136]], 0.03)
    q_ = np.array([lm3(i)[:2] for i in (132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361) if corr[i] is not None])
    dq = np.full(len(Vg), 1e9)
    for p_, r_ in zip(q_[:-1], q_[1:]):
        t_ = np.clip(((Vg[:, :2] - p_) @ (r_ - p_)) / ((r_ - p_) @ (r_ - p_)), 0, 1)
        dq = np.minimum(dq, np.linalg.norm(Vg[:, :2] - (p_ + t_[:, None] * (r_ - p_)), axis=1))
    quijada_m = cv2.GaussianBlur(a_textura(sst(0.13, 0.03, dq) * (Vg[:, 2] > zf - 1.3)), (0, 0), 3)
    barba_m = barba_m * np.clip(np.maximum.reduce([np.full_like(barba_m, BARBA_DIA['mejillas']), bigote_m, menton_m, 0.85 * quijada_m]), 0, 1)
    rubor_m = frontal(list(M.CHEEKS) + [NARIZ], 0.14)
    L = L * (1 - BARBA_DIA['luz'] * barba_m)
    # el color: el de su piel, algo más vivo en las medias sombras y casi sin color en lo muy oscuro (cejas, pestañas)
    s_ = np.interp(L / PIEL[0], [0.35, 0.55, 0.8, 1.0, 1.3], [0.4, 0.85, 1.12, 1.0, 0.9]).astype(np.float32)
    a_ = 128 + (PIEL[1] - 128) * s_ + 1.5 * rubor_m + BARBA_DIA['a'] * barba_m
    b_ = 128 + (PIEL[2] - 128) * s_ + BARBA_DIA['b'] * barba_m
    face_tex = cv2.cvtColor(np.clip(np.dstack([L, a_, b_]), 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    # arrugas algo más suaves (el cartel las trae marcadas), sobre todo las de los ojos
    cara_m = np.clip(wface * 2 - 0.6, 0, 1)
    piel_m = cv2.GaussianBlur(a_textura(M.piel_vertices(Vg, lm3, zf)), (0, 0), 3) * cara_m
    X_ = np.abs(Vg[:, 0]); Y_ = Vg[:, 1]
    ojo_y = 0.25 * (lm3(33)[1] + lm3(133)[1] + lm3(362)[1] + lm3(263)[1]); ojo_x = 0.5 * (abs(lm3(33)[0]) + abs(lm3(263)[0]))
    patas = sst(ojo_x - 0.12, ojo_x + 0.05, X_) * sst(0.34, 0.12, np.abs(Y_ - ojo_y)) * sst(zf - 1.5, zf - 1.2, Vg[:, 2])     # patas de gallo
    ojeras = sst(0.78, 0.58, X_) * sst(-0.45, -0.32, Y_ - ojo_y) * sst(-0.06, -0.14, Y_ - ojo_y)                             # bajo los ojos
    arrugas = cv2.GaussianBlur(a_textura(np.maximum(patas, ojeras)), (0, 0), 3)
    face_tex, _ = M.piel_lisa(face_tex, piel_m, sigma=26, fuerza=(LISA, 0.0, 0.0))
    face_tex = M.suavizar_arrugas(face_tex, np.maximum(piel_m * 0.08, arrugas * 0.12) * cara_m)    # (apenas: las de la E son las de su cara en reposo)
    face_tex = suavizar(face_tex, piel_m * MOTEADO, 3, 24)
    print('piel de la cara: %d texeles; color (BGR) %s' % ((piel_m > 0.7).sum(), np.round(np.median(face_tex[piel_m > 0.7], axis=0))))
    def st(t, m): return lab_stats(np.clip(t, 0, 255).astype(np.uint8), m)
    base_mask = ((wface > 0.9) & (piel_m > 0.5)).astype(np.float32)
    base2 = color_transfer(skin, lab_stats(skin, base_mask), st(face_tex, base_mask), amount=(0.9, 0.95, 0.95)).astype(np.float32)
    cv2.imwrite(os.path.join(dbg, 'gris.jpg'), np.clip(np.hstack([cv2.rotate(x[720:1400, 1560:2030], cv2.ROTATE_90_CLOCKWISE) for x in (G * 2, luz * 2, Gp * 2, L)]), 0, 255).astype(np.uint8))

    # 4. lo que no ve la foto: pelo castaño oscuro en el cuero cabelludo (bajo la gorra), los lados y la nuca
    ears = dd['ears_mask']
    ear_top, ear_bot = Vg[ears, 1].max(), Vg[ears, 1].min(); ear_back, ear_front = Vg[ears, 2].min(), Vg[ears, 2].max()
    ear_mid = 0.5 * (ear_top + ear_bot)
    cab = Vg[dd['body_mask'] & (Vg[:, 1] > ojo_y - 0.2)]; med = cab[np.abs(cab[:, 0]) < 0.12]
    zc = 0.5 * (med[:, 2].max() + med[:, 2].min()) - 0.04                                        # centro del cráneo (como C0 en mkchars.py)
    por_fuera = (np.linalg.norm(Pt - np.array([0.0, ojo_y + 0.12, zc]), axis=1) > 0.6) & ~ears[tv].any(1)   # ni las orejas ni lo de dentro de la cabeza
    detras = 1 - sst(ear_back, ear_front, Pt[:, 2])                                               # 1 detrás de la oreja, 0 delante
    linea = ear_mid + 0.05 + (ear_bot - 0.1 - ear_mid - 0.05) * detras                           # patilla hasta media oreja; detrás, hasta abajo
    lados = sst(linea - 0.08, linea + 0.08, Pt[:, 1]) * (1 - sst(zf - 1.05, zf - 0.75, Pt[:, 2]))
    nuca = sst(ear_bot - 0.3, ear_bot - 0.02, Pt[:, 1]) * (1 - sst(ear_back - 0.1, ear_back + 0.25, Pt[:, 2]))
    pelo_v = np.clip(np.maximum.reduce([dd['scalp_mask'][tv].any(1).astype(np.float32), lados, nuca]), 0, 1) * por_fuera
    pelo_m = np.zeros((TH, TW), np.float32); pelo_m[ys, xs] = pelo_v
    pelo_m = cv2.GaussianBlur(pelo_m, (0, 0), 4) * (1 - np.clip(wface * 1.6 - 0.4, 0, 1))
    rng = np.random.default_rng(1)
    pal = PELO[rng.integers(0, len(PELO), 3000)] * rng.uniform(0.8, 1.2, (3000, 1)).astype(np.float32)
    fondo = PELO.mean(0) * 0.85
    out = base2.copy()
    k_ = (pelo_m * 0.9)[..., None]; out = out * (1 - k_) + fondo * k_
    # (en la textura la cara va tumbada: hacia abajo de la cabeza es +x, así que los pelos caen con ángulo 0)
    cp, vp = M.trazos((TH, TW), pelo_m * 0.9, pal, seed=23, length=(4, 10), count_scale=1.3, ang_mu=0.0, ang_sd=0.5)
    out = out * (1 - vp[..., None] * 0.7) + cp * vp[..., None] * 0.7

    # la cara encima
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    out = np.clip(pyr_blend(face_tex, out, wsoft, levels=5), 0, 255)

    # los labios: en sus fotos en color son más oscuros que la piel (de 11 a 29 unidades de L) y casi del mismo color; en la
    # E el de abajo brilla al sol, y donde el horneado no llega asoma la textura base, que los trae rosas. Se llevan a su
    # tono con menos de la mitad de los brillos. La boca por dentro (lo que queda detrás de los labios) y la línea entre
    # ellos, oscuras: con los labios casi juntos no debe asomar nada claro
    lab = cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    l_loc = cv2.GaussianBlur(lab[..., 0] * labios_m, (0, 0), 6) / np.maximum(cv2.GaussianBlur(labios_m, (0, 0), 6), 1e-3)
    linea_b = frontal([LIPS_IN], 0.007) * 3.0
    # (por dentro: lo que, mirando de frente, queda tapado por la piel de delante, a más de 1,5 mm de fondo)
    gx = np.clip(((Pt[:, 0] - fx0) * sc).astype(int), 0, int(2.6 * sc) - 1); gy = np.clip(((fy1 - Pt[:, 1]) * sc).astype(int), 0, int(3.4 * sc) - 1)
    zb = np.full((int(3.4 * sc), int(2.6 * sc)), -1e9, np.float32); np.maximum.at(zb, (gy, gx), Pt[:, 2].astype(np.float32))
    zb = cv2.dilate(zb, np.ones((3, 3), np.uint8))
    dentro_b = np.zeros((TH, TW), np.float32); dentro_b[ys, xs] = (Pt[:, 2] < zb[gy, gx] - 0.15)
    dentro_b = cv2.GaussianBlur(dentro_b * (frontal([LIPS_OUT], 0.03, 1.15) > 0.3), (0, 0), 1.2)
    oscuro_b = np.clip(np.maximum(linea_b * 0.55, dentro_b), 0, 1)
    nuevo = np.dstack([(PIEL[0] * LABIOS + (lab[..., 0] - l_loc) * np.where(lab[..., 0] > l_loc, 0.4, 0.85)) * (1 - oscuro_b) + 38.0 * oscuro_b,
                       np.full((TH, TW), PIEL[1] + 2.0, np.float32) - 6.0 * oscuro_b, np.full((TH, TW), PIEL[2] - 5.0, np.float32) - 4.0 * oscuro_b])
    k_ = np.clip(np.maximum(labios_m, dentro_b), 0, 1)[..., None]
    out = out * (1 - k_) + cv2.cvtColor(np.clip(nuevo, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32) * k_

    # cara enjuta: bajo el pómulo la mejilla se hunde (sombra suave), el pómulo coge luz, y bajo la mandíbula el cuello
    # queda en sombra (marca el borde de la quijada). Pintado y suave: las fotos, pequeñas, no lo traen y la forma sola,
    # con la luz del juego, no basta
    X3, Y3, Z3 = Vg[:, 0], Vg[:, 1], Vg[:, 2]; hueco = np.zeros(len(Vg)); pomulo = np.zeros(len(Vg))
    y_nb = 0.5 * (lm3(1)[1] + lm3(13)[1])
    for boca_i, lado_i in ((61, 93), (291, 323)):
        m_, e_ = lm3(boca_i), lm3(lado_i); ax = abs(e_[0] - m_[0])
        cx = m_[0] + 0.62 * (e_[0] - m_[0]); px = m_[0] + 0.7 * (e_[0] - m_[0])
        hueco = np.maximum(hueco, np.exp(-((X3 - cx) / (0.3 * ax)) ** 2 - ((Y3 - (y_nb - 0.04)) / 0.3) ** 2))
        pomulo = np.maximum(pomulo, np.exp(-((X3 - px) / (0.28 * ax)) ** 2 - ((Y3 - (ojo_y - 0.36)) / 0.13) ** 2))
    menton = np.array([lm3(i)[:2] for i in JAW[2:-2] if corr[i] is not None]); menton = menton[np.argsort(menton[:, 0])]
    bajo = np.interp(X3, menton[:, 0], menton[:, 1], left=np.nan, right=np.nan) - Y3
    bajo = np.nan_to_num(sst(-0.03, 0.05, bajo) * sst(0.5, 0.12, bajo)) * (Z3 > zf - 1.3)
    delante = Z3 > zf - 1.3
    sombra_r = cv2.GaussianBlur(a_textura((0.09 * hueco - 0.045 * pomulo + 0.13 * bajo) * delante), (0, 0), 4)
    cv2.imwrite(os.path.join(dbg, 'relieve.jpg'), np.clip(128 + cv2.rotate(sombra_r[720:1400, 1560:2030], cv2.ROTATE_90_CLOCKWISE) * 900, 0, 255).astype(np.uint8))
    out = out * (1 - sombra_r)[..., None]

    # el relieve fino de una piel de su edad (ARRUGAS): en la cara y, con menos fuerza, en el resto de la cabeza y el cuello
    viejo = cv2.imread(os.path.join(MPFB, 'skins', ARRUGAS['piel']))
    if viejo.shape[:2] != (TH, TW): viejo = cv2.resize(viejo, (TW, TH), interpolation=cv2.INTER_AREA)
    Lv = cv2.cvtColor(viejo, cv2.COLOR_BGR2LAB)[..., 0].astype(np.float32) + 8
    relieve = np.clip(Lv / cv2.GaussianBlur(Lv, (0, 0), ARRUGAS['banda']), 0.6, 1.3)
    cabeza_m = np.zeros((TH, TW), np.float32); cabeza_m[ys, xs] = 1; cabeza_m = cv2.GaussianBlur(cabeza_m, (0, 0), 2)
    k_ar = (ARRUGAS['fuera'] + (ARRUGAS['fuerza'] - ARRUGAS['fuera']) * np.clip(wsoft, 0, 1)) * cabeza_m * (1 - np.clip(pelo_m * 1.5, 0, 1)) * (1 - labios_m)
    out = out * (relieve ** k_ar)[..., None]
    cv2.imwrite(os.path.join(dbg, 'arrugas.jpg'), np.clip(cv2.rotate((relieve ** k_ar)[720:1400, 1560:2030], cv2.ROTATE_90_CLOCKWISE) * 180, 0, 255).astype(np.uint8))

    # la sombra de barba, punto a punto: pelos de un día, oscuros y alguno cano
    rb = np.random.default_rng(7)
    pal_b = np.array([[34, 40, 50], [44, 50, 60], [28, 32, 40], [40, 46, 56], [88, 92, 100]], np.float32)[rb.choice(5, 2000, p=[0.27, 0.27, 0.2, 0.2, 0.06])] * rb.uniform(0.85, 1.15, (2000, 1)).astype(np.float32)
    cb, vb = M.trazos((TH, TW), barba_m * np.clip(wsoft * 1.5, 0, 1), pal_b, seed=57, length=(1.2, 2.8), count_scale=BARBA_DIA['puntos'], ang_mu=0.0, ang_sd=0.7)
    out = out * (1 - vb[..., None] * BARBA_DIA['fuerza']) + cb * vb[..., None] * BARBA_DIA['fuerza']

    # las cejas: en la E quedan dentro de la sombra de la visera y apenas se distinguen, así que se pintan. Se dibujan de
    # frente, pelo a pelo (cerca de la nariz, de punta; en el cuerpo de la ceja, los de arriba hacia fuera y abajo y los de
    # abajo hacia fuera y arriba; en la cola, tumbados), y de ahí pasan a la textura
    lienzo = np.zeros((int(3.4 * sc), int(2.6 * sc), 3), np.float32); cub = np.zeros(lienzo.shape[:2], np.float32); som = cub.copy()
    a_px = lambda p: (float((p[0] - fx0) * sc), float((fy1 - p[1]) * sc))
    rc = np.random.default_rng(41)
    for arriba, abajo in zip(CEJA_ARRIBA, CEJA_ABAJO):
        A_ = np.array([lm3(i)[:2] for i in arriba]); B_ = np.array([lm3(i)[:2] for i in abajo]); C_ = B_ + CEJAS['alto'] * (A_ - B_)
        recta_ = np.polyfit(C_[:, 0], C_[:, 1], 1)                       # más recta: el eje, hacia su recta de ajuste
        C_[:, 1] = (1 - CEJAS['recta']) * C_[:, 1] + CEJAS['recta'] * np.polyval(recta_, C_[:, 0])
        def eje(t):                                              # punto del eje de la ceja en la estación t (0..4) y su dirección (hacia fuera)
            i = int(np.clip(np.floor(t), 0, 3)); f = t - i
            return C_[i] * (1 - f) + C_[i + 1] * f, (C_[i + 1] - C_[i]) / np.linalg.norm(C_[i + 1] - C_[i])
        ts = np.linspace(CEJAS['de'], CEJAS['a'], 40)
        gr = np.interp(ts, np.arange(5), CEJAS['grosor']) * sst(CEJAS['de'] - 0.05, CEJAS['de'] + 0.5, ts) ** 0.5 * sst(CEJAS['a'] + 0.05, CEJAS['a'] - 0.9, ts) ** 0.6
        ej = [eje(t) for t in ts]
        nr = [np.array([-d[1], d[0]]) * (1.0 if d[0] > 0 else -1.0) for _, d in ej]      # normal del eje, hacia arriba
        borde = np.array([a_px(p + n_ * g / 2) for (p, _), n_, g in zip(ej, nr, gr)] + [a_px(p - n_ * g / 2) for (p, _), n_, g in list(zip(ej, nr, gr))[::-1]], np.int32)
        cv2.fillPoly(som, [borde.reshape(-1, 1, 2)], 1.0, cv2.LINE_AA)
        for _ in range(CEJAS['pelos']):
            j = int(rc.choice(len(ts), p=gr / gr.sum())); (p, d), n_, g = ej[j], nr[j], gr[j]; u = float(np.clip(rc.normal(0, 0.42), -1, 1)); t = ts[j]   # (más pelos donde es más gruesa)
            raiz = p + n_ * u * g / 2 + d * rc.normal(0, 0.01)
            punta = np.interp(t, [CEJAS['de'], CEJAS['de'] + 0.8, 2.0, CEJAS['a']], [1.15, 0.55, 0.0, 0.0])            # de punta junto a la nariz (rad)
            ang = punta - u * np.interp(t, [0.5, 1.5, CEJAS['a']], [0.1, 0.42, 0.25]) - 0.12 * sst(2.4, CEJAS['a'], t) + rc.normal(0, 0.16)
            lg = rc.uniform(*CEJAS['largo']) * (0.75 + 0.25 * g / max(CEJAS['grosor']))
            if u > 0.3 and rc.random() < CEJAS['deshilachado']:                  # el borde de arriba, deshilachado: alguno se levanta
                ang += rc.uniform(0.15, 0.5); lg *= rc.uniform(0.6, 1.1)
            dirp = d * np.cos(ang) + n_ * np.sin(ang)
            tono = pal[int(rc.integers(0, len(pal)))] * CEJAS['tono']
            q0, q1 = a_px(raiz), a_px(raiz + dirp * lg)
            cv2.line(lienzo, (int(q0[0] * 16), int(q0[1] * 16)), (int(q1[0] * 16), int(q1[1] * 16)), tuple(float(v) for v in tono), 1, cv2.LINE_AA, 4)
            cv2.line(cub, (int(q0[0] * 16), int(q0[1] * 16)), (int(q1[0] * 16), int(q1[1] * 16)), float(rc.uniform(0.7, 1.0)), 1, cv2.LINE_AA, 4)
    som = cv2.GaussianBlur(som, (0, 0), 0.02 * sc)
    def de_frente(lz):                                           # de ese dibujo de frente, a la textura
        v = R.sample(np.ascontiguousarray(lz if lz.ndim == 3 else lz[..., None]), np.stack([(Pt[:, 0] - fx0) * sc, (fy1 - Pt[:, 1]) * sc], 1)) * (Pt[:, 2] > zf - 1.3)[:, None]
        o = np.zeros((TH, TW, v.shape[1]), np.float32); o[ys, xs] = v; return o
    som_t, cub_t, col_t = de_frente(som)[..., 0], np.clip(de_frente(cub)[..., 0], 0, 1), de_frente(lienzo)
    k_ = (som_t * CEJAS['sombra'])[..., None]; out = out * (1 - k_) + fondo * 0.8 * k_
    k_ = (cub_t * CEJAS['fuerza'])[..., None]; out = out * (1 - k_) + col_t / np.maximum(cub_t, 0.35)[..., None] * k_
    ceja_m = np.maximum(som_t, cub_t)

    # el flequillo: bajo el borde de la gorra, en la frente, asoma el pelo (un dedo, desigual, sin llegar a las cejas)
    aph = np.abs(np.arctan2(Pt[:, 0], Pt[:, 2] - zc))                                            # 0 delante, π detrás
    y_borde = ojo_y + GORRA['front'] + (ear_top + GORRA['side'] - ojo_y - GORRA['front']) * sst(0, np.pi / 2, aph)
    cae = FLEQUILLO * (0.9 + 0.25 * np.sin(Pt[:, 0] * 9.0 + 1.0) + 0.18 * np.sin(Pt[:, 0] * 23.0 + 2.3))
    ceja_y = max(lm3(i)[1] for i in CEJAS_ARRIBA if corr[i] is not None)
    y_fl = np.maximum(y_borde - cae, ceja_y + 0.07)
    fl_v = sst(-0.025, 0.025, Pt[:, 1] - y_fl) * (1 - sst(1.0, 1.4, aph)) * por_fuera
    fl_m = np.zeros((TH, TW), np.float32); fl_m[ys, xs] = fl_v
    fl_m = cv2.GaussianBlur(fl_m, (0, 0), 1.5)
    k_ = (fl_m * 0.92)[..., None]; out = out * (1 - k_) + fondo * k_
    cf, vf = M.trazos((TH, TW), fl_m * 0.9, pal, seed=31, length=(5, 12), count_scale=1.4, ang_mu=0.0, ang_sd=0.35)
    out = out * (1 - vf[..., None] * 0.75) + cf * vf[..., None] * 0.75
    cv2.imwrite(os.path.join(dbg, 'zonas.jpg'), np.clip(np.dstack([pelo_m * 255, np.maximum(fl_m, barba_m * 0.6) * 255, wface * 160]), 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # tono final
    out = np.clip(out, 0, 255).astype(np.uint8)
    if TONO != (1.0, 1.0, 0.0): out = M.tono_final(out, TONO)
    cv2.imwrite(os.path.join(HERE, 'elio_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
    cv2.imwrite(os.path.join(dbg, 'cara_tex.jpg'), cv2.resize(cv2.rotate(out[720:1400, 1560:2030], cv2.ROTATE_90_CLOCKWISE), None, fx=1.8, fy=1.8, interpolation=cv2.INTER_CUBIC), [cv2.IMWRITE_JPEG_QUALITY, 92])
    for k in FOTOS:
        fk = os.path.join(lmdir, FOTOS[k]); ovl = imgs[k].copy() if k in imgs else cv2.imread(fk)
        px, _ = cam[k].project(J.landmarks_of(corr, campos[k] if k in campos else M.campo_textura(cam[k], Vg, LmG, idx, rig[k]), idx))
        r_ = max(1, ovl.shape[1] // 450)
        for (x, y) in px.astype(int): cv2.circle(ovl, (int(x), int(y)), r_ + 1, (0, 255, 0), -1)
        for (x, y) in cam[k].P2[idx].astype(int): cv2.circle(ovl, (int(x), int(y)), r_, (0, 0, 255), -1)
        cv2.imwrite(os.path.join(dbg, f'ajuste_{k}.jpg'), ovl)
    cv2.imwrite(os.path.join(dbg, 'cejas.jpg'), np.clip(np.hstack([cv2.resize(cv2.rotate(x[840:1280, 1600:1760], cv2.ROTATE_90_CLOCKWISE), None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
                                                                   for x in (np.dstack([Gp * 2.2] * 3), np.dstack([ceja_m * 255] * 3), out.astype(np.float32))]), 0, 255).astype(np.uint8))
    for k in 'ABDE':                                                    # la cabeza, vista como en cada foto
        M.resolver(cam[k], LmG, idx, rig[k])
        cv2.imwrite(os.path.join(dbg, f'vista_{k}.jpg'), np.hstack([cv2.imread(os.path.join(lmdir, FOTOS[k])), vista(mesh, Vg, out, cam[k])]), [cv2.IMWRITE_JPEG_QUALITY, 90])
    prev = J.Mesh(dump); prev.V = Vg
    for nombre, cejas_mh in (('previa.jpg', brow_tex), ('previa_sin_cejas.jpg', np.zeros_like(brow_tex))):   # (en el juego no lleva las cejas de MakeHuman)
        pim, _, _ = J.render_front(prev, out, eye_tex, cejas_mh, 1024)
        cv2.imwrite(os.path.join(dbg, nombre), pim)
    np.savez_compressed(os.path.join(HERE, 'elio_fit.npz'), offset=J.Mesh.to_blender(disp_geo), skin=np.array('elio_skin.jpg'))
    print('máx. desplazamiento %.1f mm' % (np.abs(disp_geo).max() * 100), '· escrito elio_fit.npz y elio_skin.jpg')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], a[1])
