"""Cara de Juan con sus fotos actuales (gorra plana y barba de dos colores): sustituye al ajuste de fit.py, que
partía de fotos antiguas. Las funciones de render, correspondencias, cámaras, campo RBF y horneado siguen saliendo de
fit.py, y el ajuste con varias fotos a la vez, de multivista.py.

  Fotos (en photos/, no se publican). Desde el 05-12-2026 mandan las tres que se hicieron ese día en el bar, de cerca y
  con buena luz (antes mandaba la K, juan_k_head.jpg: pequeña, al sol y con la sombra de la visera):
    N  juan_n.jpg        de frente, de cerca y con mucha resolución: manda en la forma de frente, la piel, las cejas, los
                         ojos y la barba (el ajuste usa el recorte de la cabeza, juan_n_head.jpg). La luz le da de lado: su
                         lado izquierdo está en sombra, con el azul de un neón detrás, así que la textura de ese lado sale
                         del reflejo de la foto (E, juan_n_head_flip.jpg), o sea, de su lado derecho
    M  juan_m.jpg        cuerpo entero, la cara a tres cuartos y vista algo desde arriba: relieve (recorte: juan_m_head.jpg)
    O  juan_o_perfil.jpg perfil derecho: MediaPipe no encuentra caras de perfil, así que se usa aparte (ver perfil.py)
    J  juan_j_head.jpg   tres cuartos (un lado), con la gorra de antes: solo relieve, con poco peso
    L  juan_l_head.jpg   tres cuartos (el otro lado), cabeza agachada: solo relieve, con poco peso
    I  juan_i.jpg        tres cuartos sin gorra, mucha resolución: la frente (que hoy tapa la gorra) y relieve de cejas,
                         ojos y nariz; también su reflejo, para el lado que no ve

  1. Correspondencias entre los 478 puntos de MediaPipe y la cabeza de MakeHuman (render frontal); los puntos de los
     párpados que caen dentro del ojo se llevan al borde del párpado (multivista.a_la_piel).
  2. Forma con las cuatro fotos a la vez (multivista.forma). En las de la gorra no se cree a MediaPipe en lo que no se
     ve: la frente (bajo la gorra), la boca (bajo el bigote) y la mandíbula (bajo la barba); eso lo decide la foto I.
  3. Textura: cada foto se hornea, se le quita su luz (multivista.sin_luz) y se iguala de color a la K. Arriba de la cara
     manda la I (y su reflejo); en la barba y los lados, las de la gorra. Lo que tapa la gorra no se hornea.
  4. Lo que no ve ninguna foto: pelo corto oscuro en los lados y la nuca (bajo la gorra), y barba bajo la mandíbula.
  5. Mapas de la barba por vértice, para tools/mkchars.py (make_beard): cuánto sobresale y cuelga la barba en cada punto
     (beard_disp), el largo de los pelos (beard_len), cuánta cana (beard_tone), dónde hay barba (beard_cov), el bigote y
     la barbilla (beard_must, beard_chin) y la piel en la que puede haberla, sin la boca por dentro (beard_ok).

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit2.py juan_dump.npz .
Escribe juan_fit.npz y juan_skin.jpg; en _debug/ quedan imágenes para revisar.
"""
import os, sys, json, subprocess
import numpy as np
import cv2
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import multivista as M
J, R = M.J, M.R
FACE_OVAL, L_EYE, R_EYE, LIPS_OUT, LIPS_IN, CHEEKS, JAW, BROWS = M.FACE_OVAL, M.L_EYE, M.R_EYE, M.LIPS_OUT, M.LIPS_IN, M.CHEEKS, M.JAW, M.BROWS
sst, poly_mask, lab_stats, color_transfer, pyr_blend = J.smoothstep, J.poly_mask, J.lab_stats, J.color_transfer, J.pyr_blend
OJOS = 0.27                  # abertura de los ojos (alto/ancho), medida en la foto N (de serie salen a 0,31; al sol, en las
                             # fotos de antes, los entornaba: 0,21)
BARBA_MENOS = 0.0           # 0 = la barba de las fotos del 05-12-2026 (de frente, tres cuartos y perfil), que es con las que
                            # están medidos el contorno, el vuelo y los tonos de mapas_barba; más = recortada (0.35 = un
                            # tercio menos de largo bajo la barbilla, y menos grosor)
TONO = (1.3, 0.87, 2.5)      # saturación, brillo y giro del tono (hacia el moreno) finales de la piel (ver el final de main)
FOTOS = dict(N='photos/juan_n_head.jpg', E='photos/juan_n_head_flip.jpg', M='photos/juan_m_head.jpg', J='photos/juan_j_head.jpg', L='photos/juan_l_head.jpg', I='photos/juan_i_cara.jpg', F='photos/juan_i_cara_flip.jpg')
RECORTES = dict(N=('photos/juan_n.jpg', 150, 560, 2000, 2900), M=('photos/juan_m.jpg', 620, 230, 1600, 1330))   # la cabeza en las fotos enteras (x0, y0, x1, y1)
FOCAL = 2720.0               # focal de la cámara de esas fotos, en píxeles de la foto entera (2304 × 4096): su EXIF dice 6,06 mm,
                             # 23 mm equivalentes sobre el sensor 4:3 completo (4096 × 3072, diagonal 5120 px): 23 / 43,27 × 5120
CON_GORRA = 'NEMJL'          # fotos en las que lleva gorra (no se cree a MediaPipe en la frente ni se hornea lo que tapa)
PPAL = 'N'                   # la foto que manda en el color y en las comprobaciones
# la foto de perfil (O): MediaPipe no encuentra caras de perfil, así que sus puntos están marcados a mano (en píxeles del
# recorte juan_o_head.jpg): punta de la nariz (4), entrecejo en su punto más hundido (168), entre las cejas (9), base de la
# nariz (2), aleta derecha (129), rabillo del ojo derecho (33) y cola de la ceja derecha (46); y de su oreja derecha, lo
# más alto, el lóbulo y lo más atrasado. Con ellos se saca la cámara de esa foto (camara_perfil)
PERFIL = dict(foto='photos/juan_o_head.jpg', recorte=('photos/juan_o_perfil.jpg', 0, 560, 2000, 2700),
              puntos={4: (1250, 978), 168: (1136, 745), 9: (1150, 675), 2: (1145, 1022), 129: (1112, 978), 33: (1003, 768), 46: (990, 672)},
              oreja=dict(arriba=(430, 690), abajo=(500, 1078), atras=(255, 835)),
              # la gorra, en su silueta (plano medio de la cabeza): borde de la nuca, lo más atrasado, lo más alto, la punta de
              # delante (la copa apoyada en la visera) y donde la visera sale de la frente
              gorra=dict(nuca=(48, 630), atras=(40, 500), alto=(470, 100), punta=(1397, 548), frente=(1140, 605)))
CRANEO = 0.22                # el cráneo de MakeHuman es más alto y más largo por detrás que el suyo: en la foto de perfil, la gorra
                             # (con su tela y su aire) queda por dentro del cráneo del modelo, que sin tocar le saca 1,5 cm por
                             # arriba y 2 cm por detrás. Esa parte se encoge hacia el centro de la cabeza (0.22 = 1,7 cm en lo
                             # alto y 2 cm detrás; a lo ancho, menos de la mitad); la frente y la cara no se tocan
GORRA_N = ((140, 430), (1045, 465))   # los dos extremos de la gorra en la foto de frente (píxeles de juan_n_head.jpg): su ancho


def craneo_menos(V, ears, k):
    """Desplazamiento que encoge el cráneo por arriba y por detrás (ver CRANEO)."""
    e = V[ears]; yc = e[:, 1].max(); zc = 0.5 * (e[:, 2].min() + e[:, 2].max())
    r = V - np.array([e[:, 0].mean(), yc, zc])
    arriba = sst(-0.25, 0.4, V[:, 1] - yc) * (0.55 + 0.45 * sst(zc + 0.3, zc - 0.4, V[:, 2])) * (1 - sst(zc + 0.55, zc + 0.95, V[:, 2]))
    detras = sst(zc - 0.2, zc - 0.6, V[:, 2]) * sst(e[:, 1].min() - 0.1, e[:, 1].min() + 0.35, V[:, 1])     # el occipucio, del lóbulo para arriba
    w = np.maximum(arriba, detras) * ~ears
    return -k * r * w[:, None] * np.array([0.4, 1.0, 1.0])


def de_foto(c, pix, eje, valor):
    """Punto 3D (dm, convención de MakeHuman) de un píxel de una foto, sobre el plano en que la coordenada eje vale valor."""
    Rm, _ = cv2.Rodrigues(c.rv); d = np.array([(pix[0] - c.pp[0]) / c.f, (pix[1] - c.pp[1]) / c.f, 1.0]) @ Rm; o0 = -c.tv.ravel() @ Rm
    return (o0 + d * ((valor * J.UNIT * J.FLIP[eje] - o0[eje]) / d[eje])) / (J.UNIT * J.FLIP)


def camara_perfil(lmdir, lm3, Vg, ears, log=print):
    """Cámara de la foto de perfil, de sus puntos marcados a mano (PERFIL). Devuelve la cámara, la foto, y de cada punto:
    nombre, píxel marcado y píxel del modelo."""
    im = cv2.imread(os.path.join(lmdir, PERFIL['foto'])); src, x0, y0, x1, y1 = PERFIL['recorte']
    if im is None:
        c_ = cv2.imread(os.path.join(lmdir, src))[y0:y1, x0:x1]; e_ = min(1.0, 1600 / max(c_.shape[:2]))
        im = cv2.resize(c_, None, fx=e_, fy=e_, interpolation=cv2.INTER_AREA); cv2.imwrite(os.path.join(lmdir, PERFIL['foto']), im, [cv2.IMWRITE_JPEG_QUALITY, 96])
    h_, w_ = cv2.imread(os.path.join(lmdir, src)).shape[:2]; e_ = im.shape[1] / (x1 - x0)
    c = J.PhotoCam.__new__(J.PhotoCam); c.W, c.H = im.shape[1], im.shape[0]; c.f = c.f_fijo = FOCAL * e_; c.pp = ((w_ / 2 - x0) * e_, (h_ / 2 - y0) * e_)
    nom, X, P, pes = [], [], [], []
    for i, p in PERFIL['puntos'].items(): nom.append(str(i)); X.append(lm3(i)); P.append(p); pes.append(3)
    Ve = Vg[ears & (Vg[:, 0] < 0)]                                  # su oreja derecha (la del modelo es genérica: pesa menos)
    for k, v in (('arriba', Ve[Ve[:, 1].argmax()]), ('abajo', Ve[Ve[:, 1].argmin()]), ('atras', Ve[Ve[:, 2].argmin()])):
        nom.append('oreja ' + k); X.append(v); P.append(PERFIL['oreja'][k]); pes.append(1)
    X = np.array(X); P = np.array(P, float); rep_ = np.repeat(np.arange(len(X)), pes)
    o = X * J.UNIT * J.FLIP
    R0 = np.array([[0, 0, -1.0], [0, 1, 0], [1, 0, 0]]); rv0, _ = cv2.Rodrigues(R0)      # desde su derecha: él mira hacia la derecha de la foto
    d = 42.0; c0 = (o @ R0.T).mean(0)
    t0 = np.array([(P[:, 0].mean() - c.pp[0]) * d / c.f - c0[0], (P[:, 1].mean() - c.pp[1]) * d / c.f - c0[1], d - c0[2]]).reshape(3, 1)
    _, c.rv, c.tv = cv2.solvePnP(o[rep_], P[rep_], c.K(c.f), None, rvec=rv0, tvec=t0, useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
    px, z = c.project(X); mm = 10 * z / c.f                         # mm por píxel a la distancia de cada punto
    log('perfil: cámara a %.0f cm; cada punto, lo que le falta al modelo para caer en su sitio (mm; + = hacia delante, + = hacia abajo):' % z.mean())
    for n_, a, b, m_ in zip(nom, P, px, mm): log('   %-13s %+5.1f  %+5.1f' % (n_, (a[0] - b[0]) * m_, (a[1] - b[1]) * m_))
    return c, im, list(zip(nom, P, px))


def preparar(lmdir):
    """Recorta la cabeza de las fotos enteras (N, M), la cara de la foto I (y su reflejo) y detecta los puntos de todas."""
    for k, (src, x0, y0, x1, y1) in RECORTES.items():
        dst = os.path.join(lmdir, FOTOS[k])
        if not os.path.exists(dst):
            c = cv2.imread(os.path.join(lmdir, src))[y0:y1, x0:x1]; s_ = min(1.0, 1600 / max(c.shape[:2]))
            cv2.imwrite(dst, cv2.resize(c, None, fx=s_, fy=s_, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 96])
    src = os.path.join(lmdir, 'photos/juan_i.jpg'); dst = os.path.join(lmdir, FOTOS['I'])
    if not os.path.exists(dst):
        subprocess.run(['node', 'lm.mjs', 'photos2.json', 'photos/juan_i.jpg'], cwd=lmdir, check=True, stdout=subprocess.DEVNULL)   # (photos2.json se vuelve a escribir abajo, con todas)
        e = json.load(open(os.path.join(lmdir, 'photos2.json')))['photos/juan_i.jpg']
        L = np.array(e['faces'][0]['lm'])[:, :2] * [e['w'], e['h']]
        (x0, y0), (x1, y1) = L[:468].min(0), L[:468].max(0); m = 0.45 * (x1 - x0)
        im = cv2.imread(src)
        c = im[int(max(0, y0 - 1.3 * m)):int(min(e['h'], y1 + m)), int(max(0, x0 - m)):int(min(e['w'], x1 + m))]
        s = min(1.0, 1500 / max(c.shape[:2]))
        c = cv2.resize(c, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        cv2.imwrite(dst, c, [cv2.IMWRITE_JPEG_QUALITY, 96])
    for k, de in (('F', 'I'), ('E', 'N')):                   # los reflejos
        flip = os.path.join(lmdir, FOTOS[k])
        if not os.path.exists(flip): cv2.imwrite(flip, cv2.flip(cv2.imread(os.path.join(lmdir, FOTOS[de])), 1), [cv2.IMWRITE_JPEG_QUALITY, 96])
    subprocess.run(['node', 'lm.mjs', 'photos2.json'] + list(FOTOS.values()), cwd=lmdir, check=True, stdout=subprocess.DEVNULL)
    return json.load(open(os.path.join(lmdir, 'photos2.json')))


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

    # 1. correspondencias
    S = 1024
    img, P2, ids = J.render_front(mesh, skin, eye_tex, brow_tex, S)
    cv2.imwrite(os.path.join(lmdir, '_mh_render.png'), img)
    subprocess.run(['node', 'lm.mjs', '_mh_render.json', '_mh_render.png'], cwd=lmdir, check=True, stdout=subprocess.DEVNULL)
    rl = json.load(open(os.path.join(lmdir, '_mh_render.json')))['_mh_render.png']
    assert rl['faces'], 'MediaPipe no ha encontrado la cara en el render de MakeHuman'
    corr = J.correspondences(mesh, P2, ids, rl['faces'][0]['lm'], S)
    M.a_la_piel(mesh, corr, P2, ids, rl['faces'][0]['lm'], S)
    idx = np.array([i for i, c in enumerate(corr) if c is not None and i < 468])
    print('correspondencias:', len(idx), 'de 468')
    ysf, xsf, tvis, bcf = R.barycentric(ids, P2, mesh.tris)             # lo que se ve de frente (el interior de la boca, no)
    vis_front = np.zeros(len(mesh.V), bool); vis_front[mesh.tris[np.unique(tvis)].ravel()] = True
    # y cuánto queda cada vértice por detrás de lo que se ve de frente en su píxel: la piel que mira hacia abajo (bajo el labio)
    # no enseña de frente ninguna de sus caras, pero está en la superficie; el interior de la boca queda más de 1 cm detrás
    zb_ = np.full((S, S), -1e9, np.float32); zb_[ysf, xsf] = (mesh.V[mesh.tris[tvis], 2] * bcf).sum(1)
    pi_ = np.clip(np.round(P2).astype(int), 0, S - 1); zf_ = zb_[pi_[:, 1], pi_[:, 0]]
    a_flor = np.where(zf_ > -1e8, zf_ - mesh.V[:, 2], 0.0) < 0.1

    # 2. forma con todas las fotos a la vez
    cam = {k: J.PhotoCam(lmj, f) for k, f in FOTOS.items()}
    for k, (src, x0, y0, x1, y1) in RECORTES.items():         # las fotos nuevas: su focal y su punto principal (el centro de la foto entera)
        h_, w_ = cv2.imread(os.path.join(lmdir, src)).shape[:2]; e_ = cam[k].W / (x1 - x0)
        cam[k].f_fijo = FOCAL * e_; cam[k].pp = ((w_ / 2 - x0) * e_, (h_ / 2 - y0) * e_)
    cam['E'].f_fijo = cam['N'].f_fijo; cam['E'].pp = (cam['N'].W - cam['N'].pp[0], cam['N'].pp[1])
    Lm0 = J.landmarks_of(corr, mesh.V, idx)
    for k in 'FE': M.resolver(cam[k], Lm0, idx, None, buscar_f=True)     # (los reflejos no entran en la forma: sus cámaras, aparte)
    ry = np.array(rl['faces'][0]['lm'])[:, 1]
    es = lambda S_: np.array([i in S_ for i in idx])
    lips = es(set(LIPS_OUT) | set(LIPS_IN)); eyes = es(set(L_EYE) | set(R_EYE)); jaw = es(set(JAW)); oval = es(set(FACE_OVAL))
    brow_top = min(ry[i] for i in BROWS)
    frente = np.array([ry[i] < brow_top - 0.012 for i in idx])                     # por encima de las cejas: bajo la gorra
    bajo = np.array([ry[i] > ry[2] for i in idx]) & ~oval                           # por debajo de la nariz: bigote y barba
    lado = oval & ~jaw & ~frente & np.array([ry[i] < ry[2] for i in idx])        # contorno a la altura de ojos y pómulos: el ancho de la cara
    def pesos(ojos, ancho=0.3):
        lw = np.ones(len(idx)); lw[bajo] = 0.3; lw[lips] = 0.1; lw[jaw] = 0.12; lw[frente] = 0.2; lw[oval & ~jaw] = 0.2; lw[lado] = ancho; lw[eyes] = ojos
        return lw
    lw_i = np.ones(len(idx)); lw_i[oval] = 0.12; lw_i[bajo | lips | jaw] = 0.3          # la foto antigua: ojos, cejas y nariz; la cara la tiene hoy más llena
    rigido = ~(lips | bajo | jaw | frente | oval)
    # (la N, de cerca y sin sombra en los ojos, manda: también en los ojos y en el ancho de la cara)
    vistas = [dict(cam=cam['N'], w=1.0, lw=pesos(1.0, 0.9), pnp=rigido, nombre='N frente'),
              dict(cam=cam['M'], w=0.8, lw=pesos(0.8, 0.5), pnp=rigido, nombre='M tres cuartos'),
              dict(cam=cam['J'], w=0.35, lw=pesos(0.4), pnp=rigido, nombre='J tres cuartos (antes)'),
              dict(cam=cam['L'], w=0.35, lw=pesos(0.2), pnp=rigido, nombre='L tres cuartos (antes)'),
              dict(cam=cam['I'], w=0.5, lw=lw_i, pnp=None, nombre='I sin gorra (antes)')]
    disp_geo = M.forma(mesh, corr, idx, vistas, pasadas=4)
    disp_geo = disp_geo + M.entornar(corr, idx, mesh.V + disp_geo, OJOS, pasadas=4)
    disp_geo, n_int, d_int = M.interior_sigue(mesh, disp_geo, dd['body_mask'])
    disp_geo = disp_geo + craneo_menos(mesh.V + disp_geo, dd['ears_mask'], CRANEO)
    print('interior: %d vértices siguen a la piel de delante (corrección máx. %.1f mm)' % (n_int, d_int * 100))
    Vg = mesh.V + disp_geo
    LmG = J.landmarks_of(corr, Vg, idx)
    def lm3(i, alt=()):                                               # punto 3D de MediaPipe en la cabeza ajustada
        for k in (i,) + tuple(alt):
            if corr[k] is not None: return J.landmarks_of(corr, Vg, [k])[0]
        raise KeyError(i)
    ap = lambda a, b, c, d: np.linalg.norm(lm3(a) - lm3(b)) / np.linalg.norm(lm3(c) - lm3(d))
    print('abertura de los ojos (alto/ancho): %.2f y %.2f' % (ap(159, 145, 33, 133), ap(386, 374, 362, 263)))
    # proporciones de la cara: la foto N junto al modelo visto por la cámara de esa foto (está hecha de cerca: con
    # perspectiva). Es la comprobación de que la cara no sale más ancha ni más larga que la suya
    pf = M.proporciones(lambda i: cam[PPAL].P2[i].astype(float)); pm = M.proporciones(lambda i: cam[PPAL].project(lm3(i)[None])[0][0])
    print('proporciones (en distancias entre ojos): ojos-nariz, ojos-boca, ojos-barbilla | anchos 234-454, 93-323, 58-288, 172-397, 136-365')
    print('  foto %s: ' % PPAL + '  '.join('%.2f' % v for v in pf)); print('  modelo:  ' + '  '.join('%.2f' % v for v in pm))

    # 3. horneado de cada foto, sin su luz
    head_tris = np.where(Vg[mesh.tris].mean(1)[:, 1] > lm3(10)[1] - 3.6)[0]
    tp = M.puntos_texel(mesh, Vg, head_tris, TW, TH)
    ys, xs, Pt, tv, bc = tp
    def a_textura(valor_v):                                  # valor por vértice -> mapa de textura
        o = np.zeros((TH, TW), np.float32); o[ys, xs] = (valor_v[tv] * bc).sum(1); return o
    imgs = {k: cv2.imread(os.path.join(lmdir, f)) for k, f in FOTOS.items()}
    if os.environ.get('SOLO_BARBA'):                         # atajo para retocar la barba: solo sus siluetas sobre las fotos
        barba = mapas_barba(mesh, Vg, dd, lm3, corr, vis_front, a_flor)
        siluetas(mesh, Vg, LmG, idx, rigido, head_tris, barba, cam, imgs, lmdir, lm3, dd, dbg); return
    tex, wt, piel = {}, {}, {}
    for k in FOTOS:
        c = cam[k]; im = imgs[k]; fw = np.ptp(c.P2[FACE_OVAL, 0])
        campo = M.campo_textura(c, Vg, LmG, idx, None if k in 'IF' else rigido)
        valido = None
        hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(np.float32)
        if k in CON_GORRA:                                   # la gorra no se hornea
            by = c.P2[BROWS, 1].min(); ey = c.P2[[33, 133, 362, 263], 1].mean()
            yy = np.mgrid[0:im.shape[0], 0:im.shape[1]][0].astype(np.float32)
            if k in 'NEM':
                # la gorra de cuadros beis (más amarilla y menos saturada que la piel) y la sombra de debajo de la visera, que
                # le llega a las cejas: de las cejas para arriba no se ve frente. El límite sigue la línea de arriba de las
                # cejas, columna a columna (y, hacia las sienes, sigue a la altura de la cola de la ceja)
                ca = c.P2[[70, 63, 105, 66, 107, 336, 296, 334, 293, 300]]; o_ = np.argsort(ca[:, 0])
                linea_c = np.interp(np.arange(im.shape[1]), ca[o_, 0], ca[o_, 1]).astype(np.float32)[None, :]
                tela = (hsv[..., 0] >= 16) & (hsv[..., 0] <= 34) & (hsv[..., 1] < 100) & (hsv[..., 2] > 110) & (yy < ey)
                # (y lo azulado: el fondo —una tele y un neón azules— que se cuela por el borde de la cara, y su reflejo)
                azul = cv2.cvtColor(im, cv2.COLOR_BGR2LAB)[..., 2] < 127
                gorra = (tela | azul).astype(np.uint8)
                arriba = (yy < linea_c - fw * 0.008).astype(np.float32)
            else:                                                # la de antes: gris, poco saturada, por encima de las cejas
                gorra = ((hsv[..., 1] < 46) & (yy < by - fw * 0.02)).astype(np.uint8)
                arriba = (yy < by - fw * 0.16).astype(np.float32)            # y, en todo caso, nada de más arriba
            gorra = cv2.morphologyEx(gorra, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
            gorra = cv2.dilate(gorra, np.ones((int(fw * (0.02 if k in 'NEM' else 0.05)) | 1,) * 2, np.uint8)).astype(np.float32)
            valido = 1 - np.clip(cv2.GaussianBlur(np.maximum(gorra, arriba), (0, 0), fw * 0.012), 0, 1)
            cv2.imwrite(os.path.join(dbg, f'valido_{k}.jpg'), (im * (0.25 + 0.75 * valido[..., None])).astype(np.uint8))
        t_, w_, (y2, x2, px) = J.bake(mesh, campo, im, c, skin.shape, valid_px=valido)
        # piel limpia en la foto: mejillas, nariz y (sin gorra) frente; con color de piel (ni barba ni cejas ni sombra)
        pm, ref_s, ref_v = M.piel_en_foto(im, c, con_frente=k in 'IF')
        pt = np.zeros((TH, TW), np.float32); pt[y2, x2] = R.sample(np.ascontiguousarray(pm), px)[:, 0]
        print(f'  {k}: peso máx {w_.max():.2f}, texeles con peso {int((w_ > 0.6).sum())}, piel en la foto {int((pm > 0.5).sum())} px, piel en la textura {int((pt > 0.6).sum())}, ref sat {ref_s:.0f} val {ref_v:.0f}' + ('' if valido is None else f', válido {valido.mean():.2f}'))
        tex[k] = M.sin_luz(t_, w_, mesh, Vg, pt, tp, nombre=k); wt[k] = w_; piel[k] = pt
        cv2.imwrite(os.path.join(dbg, f'horneado_{k}.jpg'), np.clip(tex[k], 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # la N con su reflejo: su lado izquierdo (en sombra en la foto) sale del reflejo, o sea, de su lado derecho, que es el
    # que tiene buena luz. De aquí en adelante «N» es esa mezcla
    cx0 = 0.5 * (lm3(33)[0] + lm3(263)[0])
    izq = cv2.GaussianBlur(a_textura(sst(-0.05, 0.4, Vg[:, 0] - cx0)), (0, 0), 3)        # 1 = su lado izquierdo
    aN = (wt['N'] * (1 - 0.93 * izq)) ** 2.5; aE = (wt['E'] * izq) ** 2.5; s_ = np.maximum(aN + aE, 1e-9)
    tex['N'] = (tex['N'] * aN[..., None] + tex['E'] * aE[..., None]) / s_[..., None]
    piel['N'] = (piel['N'] * aN + piel['E'] * aE) / s_
    wt['N'] = np.maximum(wt['N'] * (1 - 0.93 * izq), wt['E'] * izq)
    cv2.imwrite(os.path.join(dbg, 'horneado_NE.jpg'), np.clip(tex['N'], 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])
    USADAS = [k for k in FOTOS if k != 'E']

    # color: todas al tono de la foto que manda (N), medido donde las dos ven piel limpia
    def st(t, m): return lab_stats(np.clip(t, 0, 255).astype(np.uint8), m)
    for k in USADAS:
        if k == PPAL: continue
        ov = ((wt[k] > 0.5) & (wt[PPAL] > 0.5) & (piel[k] > 0.5) & (piel[PPAL] > 0.5)).astype(np.float32)
        print(f'zona común {k}-{PPAL}: {int(ov.sum())} texeles')
        if ov.sum() > 250:
            tex[k] = color_transfer(np.clip(tex[k], 0, 255).astype(np.uint8), st(tex[k], ov), st(tex[PPAL], ov), amount=(1.0, 1.0, 1.0)).astype(np.float32)
            # y, zona a zona, la misma luz y el mismo tinte que la N (ganancia suave donde las dos ven piel, extendida alrededor)
            tex[k] = M.igualar_luz(tex[k], tex[PPAL], ov, 36 if k in 'MJL' else 60)

    # 5 (antes de mezclar, porque la mezcla lo usa). Barba por vértice
    barba = mapas_barba(mesh, Vg, dd, lm3, corr, vis_front, a_flor)
    zona_b = cv2.GaussianBlur(a_textura(barba['cov']), (0, 0), 2)
    y_nar = lm3(2)[1]
    alto = cv2.GaussianBlur(a_textura(sst(y_nar - 0.15, y_nar + 0.25, Vg[:, 1])), (0, 0), 3)   # 1 por encima de la nariz

    # mezcla: manda la N en todo lo que ve; la M, donde la N lo ve de lado; las de antes solo rellenan (la frente que hoy
    # tapa la gorra sale de la foto sin gorra y de su reflejo)
    pri = dict(N=1.0, M=0.55, J=0.2, L=0.2, I=(0.1 + 0.35 * alto) * (1 - 0.92 * zona_b), F=(0.04 + 0.25 * alto) * (1 - 0.95 * zona_b))
    a = {k: (wt[k] * pri[k]) ** 2.5 for k in USADAS}
    tot = sum(a.values())
    face_tex = np.zeros_like(tex[PPAL]); ok = tot > 1e-5
    for k in USADAS: face_tex[ok] += tex[k][ok] * (a[k][ok] / tot[ok])[:, None]
    wface = np.clip(np.maximum.reduce([wt[k] * np.clip(pri[k] * 3, 0, 1) for k in USADAS]), 0, 1)
    cv2.imwrite(os.path.join(dbg, 'pesos.jpg'), np.dstack([a['N'] / np.maximum(tot, 1e-5), (a['M'] + a['J'] + a['L']) / np.maximum(tot, 1e-5), (a['I'] + a['F']) / np.maximum(tot, 1e-5)])[TH // 5:, TW // 2:] * 255)

    # piel lisa: en la piel sin barba (frente, nariz, mejillas), el tinte y la luz gruesos se acercan a los de su piel
    # media. Quita las manchas que traen las fotos (sombra de la visera, un lado en sombra, reflejos de color) sin tocar el
    # detalle fino; cejas, ojos, labios y barba quedan fuera
    piel_v = M.piel_vertices(Vg, lm3, LmG[:, 2].max())
    # (la piel llega hasta donde la barba ya es tupida: así la mejilla por encima de la línea de la barba queda limpia, sin la
    # sombra gris de las fotos)
    piel_m = cv2.GaussianBlur(a_textura(piel_v), (0, 0), 3) * (1 - np.clip(zona_b * 2.5 - 0.75, 0, 1)) * np.clip(wface * 2 - 0.6, 0, 1)
    face_tex, ref_bgr = M.piel_lisa(face_tex, piel_m, fuerza=(0.7, 0.9, 0.9))
    print('piel lisa: %d texeles; piel media (BGR) %s' % ((piel_m > 0.7).sum(), ref_bgr))
    # la sombra de la visera alrededor de los ojos (en las fotos nuevas la luz viene de arriba y la gorra le deja en sombra
    # de las cejas a los párpados de abajo): en el juego la sombra la da su propia gorra, así que la de la foto se aclara
    oy = 0.25 * (lm3(33)[1] + lm3(133)[1] + lm3(362)[1] + lm3(263)[1])
    banda_v = sst(oy - 0.3, oy - 0.12, Vg[:, 1]) * sst(oy + 0.42, oy + 0.28, Vg[:, 1]) * sst(0.85, 0.65, np.abs(Vg[:, 0] - cx0)) * sst(LmG[:, 2].max() - 1.2, LmG[:, 2].max() - 0.9, Vg[:, 2])
    face_tex, g_v = M.sin_sombra_visera(face_tex, cv2.GaussianBlur(a_textura(banda_v), (0, 0), 3) * np.clip(wface * 2 - 0.6, 0, 1), ref_bgr)
    print('sombra de la visera: la piel de alrededor de los ojos se aclara, de media, un %.0f %%' % ((g_v - 1) * 100))
    cv2.imwrite(os.path.join(dbg, 'piel_lisa.jpg'), (piel_m * 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # piel base al tono de su cara
    base_mask = ((wface > 0.9) & (np.maximum(piel[PPAL], piel['I']) > 0.5)).astype(np.float32)
    base2 = color_transfer(skin, lab_stats(skin, base_mask), st(face_tex, base_mask), amount=(0.9, 0.95, 0.95)).astype(np.float32)

    # 4. lo que no ve ninguna foto: pelo corto oscuro (lados y nuca, bajo la gorra) y barba bajo la mandíbula
    ears = dd['ears_mask']
    ear_top, ear_bot = Vg[ears, 1].max(), Vg[ears, 1].min(); ear_back, ear_front = Vg[ears, 2].min(), Vg[ears, 2].max()
    face_front_z = LmG[:, 2].max(); ear_mid = 0.5 * (ear_top + ear_bot)
    e_tex = dd['ears_mask'][tv].any(1)
    detras = 1 - sst(ear_back, ear_front, Pt[:, 2])
    linea = ear_mid + 0.05 + (ear_bot - 0.1 - ear_mid - 0.05) * detras
    lados = sst(linea - 0.08, linea + 0.08, Pt[:, 1]) * (1 - sst(face_front_z - 1.05, face_front_z - 0.75, Pt[:, 2]))
    nuca = sst(ear_bot - 0.3, ear_bot - 0.02, Pt[:, 1]) * (1 - sst(ear_back - 0.1, ear_back + 0.25, Pt[:, 2]))
    pelo_v = np.clip(np.maximum.reduce([dd['scalp_mask'][tv].any(1).astype(np.float32), lados, nuca]), 0, 1) * ~e_tex
    pelo_m = np.zeros((TH, TW), np.float32); pelo_m[ys, xs] = pelo_v
    pelo_m = cv2.GaussianBlur(pelo_m, (0, 0), 4) * (1 - np.clip(wface * 1.6 - 0.4, 0, 1))
    rng = np.random.default_rng(1)
    oscuro = np.array([[30, 32, 38], [42, 44, 50], [24, 25, 30], [58, 60, 66]], np.float32)
    cano = np.array([[150, 152, 156], [176, 178, 182], [120, 122, 126]], np.float32)
    # (el pelo de los lados y la nuca, como en su foto de perfil: castaño oscuro con una cana de cada tres o cuatro pelos; de
    # lejos, gris pardo oscuro —en la foto, de media, (74, 62, 53) en RGB—, no negro azulado)
    pal_pelo = np.concatenate([oscuro[rng.integers(0, 4, 2100)] * np.array([0.95, 1.05, 1.2], np.float32), cano[rng.integers(0, 3, 900)] * np.array([0.78, 0.82, 0.86], np.float32)])
    out = base2.copy()
    k_ = (pelo_m * 0.9)[..., None]; out = out * (1 - k_) + np.array([38, 43, 50], np.float32) * k_
    cp, vp = M.trazos((TH, TW), pelo_m * 0.9, pal_pelo, seed=23, length=(3, 7), count_scale=1.3, ang_sd=0.8)
    out = out * (1 - vp[..., None] * 0.7) + cp * vp[..., None] * 0.7
    # barba donde no llega la foto (bajo la mandíbula, cuello): su tono según la cana
    tono = cv2.GaussianBlur(a_textura(barba['tone']), (0, 0), 3)
    falta = zona_b * (1 - np.clip(wface * 1.5 - 0.3, 0, 1))
    fondo = np.array([52, 54, 58], np.float32) * (1 - tono[..., None]) + np.array([150, 152, 154], np.float32) * tono[..., None]
    out = out * (1 - (falta * 0.9)[..., None]) + fondo * (falta * 0.9)[..., None]
    pal_b = np.concatenate([oscuro[rng.integers(0, 4, 1500)], cano[rng.integers(0, 3, 1500)] + 40])
    cb, vb = M.trazos((TH, TW), falta * 0.9, np.clip(pal_b, 0, 255), seed=11, length=(4, 9), count_scale=1.3)
    out = out * (1 - vb[..., None] * 0.6) + cb * vb[..., None] * 0.6
    cv2.imwrite(os.path.join(dbg, 'zonas.jpg'), np.dstack([pelo_m * 255, zona_b * 255, wface * 160])[TH // 5:, TW // 2:])

    # la cara encima
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    out = np.clip(pyr_blend(face_tex, out, wsoft, levels=5), 0, 255).astype(np.uint8)
    # tono final: la luz del juego (sol fuerte y mapeo de tonos) aclara y lava la piel, así que la textura va más morena y
    # saturada que las fotos; el pelo y la barba, casi grises, apenas cambian
    out = M.tono_final(out, TONO)
    cv2.imwrite(os.path.join(HERE, 'juan_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
    ysx = np.argwhere(wface > 0.1); y0, x0_ = ysx.min(0); y1, x1_ = ysx.max(0)
    cv2.imwrite(os.path.join(dbg, 'face_tex.jpg'), out[max(0, y0 - 60):y1 + 120, max(0, x0_ - 60):x1_ + 60])
    for k in FOTOS:
        ov = imgs[k].copy(); c = cam[k]
        px, _ = c.project(J.landmarks_of(corr, M.campo_textura(c, Vg, LmG, idx, None if k in 'IF' else rigido), idx))
        r_ = max(1, ov.shape[1] // 450)
        for (x, y) in px.astype(int): cv2.circle(ov, (int(x), int(y)), r_ + 1, (0, 255, 0), -1)
        for (x, y) in c.P2[idx].astype(int): cv2.circle(ov, (int(x), int(y)), r_, (0, 0, 255), -1)
        cv2.imwrite(os.path.join(dbg, f'ajuste_{k}.jpg'), ov)
    siluetas(mesh, Vg, LmG, idx, rigido, head_tris, barba, cam, imgs, lmdir, lm3, dd, dbg)
    np.savez_compressed(os.path.join(dbg, 'ajustada.npz'), V=Vg, tris=mesh.tris, head_tris=head_tris, idx=idx, lm=LmG, barba=barba['disp'], cov=barba['cov'],
                        tone=barba['tone'], ears=dd['ears_mask'], body=dd['body_mask'])
    # vista previa de frente (cabeza ajustada con su textura, sin gorra ni barba 3D)
    prev = J.Mesh(dump); prev.V = Vg
    pim, _, _ = J.render_front(prev, out, eye_tex, brow_tex, 1024)
    cv2.imwrite(os.path.join(dbg, 'previa.jpg'), pim)
    tb = J.Mesh.to_blender
    np.savez_compressed(os.path.join(HERE, 'juan_fit.npz'), offset=tb(disp_geo), skin=np.array('juan_skin.jpg'),
                        beard_disp=tb(barba['disp']), beard_len=barba['len'] / 10.0, beard_tone=barba['tone'], beard_cov=barba['cov'],
                        beard_must=barba['must'], beard_chin=barba['chin'], beard_ok=barba['ok'])
    print('máx. desplazamiento %.1f mm' % (np.abs(disp_geo).max() * 100), '· barba: %d vértices, cuelga hasta %.1f cm'
          % ((barba['cov'] > 0.05).sum(), np.abs(barba['disp'][:, 1]).max() * 10), '· escrito juan_fit.npz y juan_skin.jpg')


def siluetas(mesh, Vg, LmG, idx, rigido, head_tris, barba, cam, imgs, lmdir, lm3, dd, dbg):
    """Comprobación de la barba y del perfil: _debug/barba_{N,M,O}.jpg."""
    # la silueta de la cabeza (verde) y la de la barba 3D (amarillo) sobre las fotos nuevas, vistas por sus cámaras: es la
    # comprobación de que la barba del juego tiene el contorno de la suya
    t_b = mesh.tris[(barba['cov'][mesh.tris] > 0.05).all(1)]
    for k in 'NM':
        ov = imgs[k].copy(); c = cam[k]; M.resolver(c, LmG, idx, rigido)
        M.contorno(ov, c.project(Vg)[0], mesh.tris[head_tris], (0, 255, 0)); M.contorno(ov, c.project(Vg + barba['disp'])[0], t_b, (0, 255, 255))
        cv2.imwrite(os.path.join(dbg, f'barba_{k}.jpg'), ov)
    if os.environ.get('CUERPO'):                             # el cuerpo entero sobre la foto de cuerpo entero (M), con su cámara
        c = cam['M']; f_, x0_, y0_ = RECORTES['M'][:3]; full = cv2.imread(os.path.join(lmdir, f_))
        p2 = c.project(Vg)[0] + np.array([x0_, y0_])
        M.contorno(full, p2, mesh.tris, (0, 255, 0), 7)
        cv2.imwrite(os.path.join(dbg, 'cuerpo_M.jpg'), cv2.resize(full, (full.shape[1] // 3, full.shape[0] // 3), interpolation=cv2.INTER_AREA))
    co, imo, pts_o = camara_perfil(lmdir, lm3, Vg, dd['ears_mask'])
    M.contorno(imo, co.project(Vg)[0], mesh.tris[head_tris], (0, 255, 0)); M.contorno(imo, co.project(Vg + barba['disp'])[0], t_b, (0, 255, 255))
    for _, a_, b_ in pts_o:
        cv2.circle(imo, (int(b_[0]), int(b_[1])), 7, (0, 255, 0), -1); cv2.circle(imo, (int(a_[0]), int(a_[1])), 5, (0, 0, 255), -1)
    cv2.imwrite(os.path.join(dbg, 'barba_O.jpg'), imo)
    # la gorra de la foto de perfil, en medidas de la cabeza del modelo (para tools/mkchars.py, make_flatcap)
    g = {k: de_foto(co, v, 0, 0.5 * (lm3(33)[0] + lm3(263)[0])) for k, v in PERFIL['gorra'].items()}
    ojo = 0.25 * (lm3(33) + lm3(133) + lm3(362) + lm3(263)); ears = dd['ears_mask']
    print('gorra (foto de perfil): alto sobre los ojos %.1f cm; largo %.1f cm; borde en la frente %.1f cm sobre los ojos, en la nuca %+.1f cm; '
          'la punta, %.1f cm por delante de la frente y %+.1f cm sobre los ojos; lo más atrasado, %.1f cm por detrás de la oreja; la oreja acaba %.1f cm sobre los ojos'
          % (10 * (g['alto'][1] - ojo[1]), 10 * (g['punta'][2] - g['atras'][2]), 10 * (g['frente'][1] - ojo[1]), 10 * (g['nuca'][1] - ojo[1]),
             10 * (g['punta'][2] - g['frente'][2]), 10 * (g['punta'][1] - ojo[1]), 10 * (Vg[ears, 2].min() - g['atras'][2]), 10 * (Vg[ears, 1].max() - ojo[1])))
    cn = cam['N']; M.resolver(cn, LmG, idx, rigido); zo = 0.5 * (Vg[ears, 2].min() + Vg[ears, 2].max())
    a_, b_ = (de_foto(cn, q, 2, zo + 0.2) for q in GORRA_N)
    print('gorra (foto de frente): %.1f cm de ancho (a la altura de las orejas, 2 cm por delante de su centro); la cabeza del modelo ahí, con orejas, %.1f cm; sin ellas, %.1f cm'
          % (10 * abs(b_[0] - a_[0]), 10 * np.ptp(Vg[ears, 0]), 10 * np.ptp(Vg[~ears & (Vg[:, 1] > ojo[1]) & (np.abs(Vg[:, 2] - zo) < 0.3), 0])))
    print('cráneo del modelo: lo más alto %.1f cm sobre los ojos; lo más atrasado, %.1f cm por detrás de la oreja' % (10 * (Vg[:, 1].max() - ojo[1]), 10 * (Vg[ears, 2].min() - Vg[Vg[:, 1] > ojo[1], 2].min())))


def mapas_barba(mesh, Vg, dd, lm3, corr, vis_front, a_flor):
    """Barba de Juan por vértice (en dm, convención de MakeHuman: x a su izquierda, y arriba, z hacia delante):
    cov (0..1, dónde hay barba), tone (0 oscura … 1 blanca), len (largo de los pelos) y disp (cuánto se separa de la piel
    la superficie de la barba: poco en mejillas y bigote, y en la barbilla cuelga y se afila, como en sus fotos)."""
    V = Vg; nV = len(V)
    N = R.vertex_normals(V, mesh.tris)
    sn, ul, ml, ll, ch = lm3(2), lm3(0), lm3(13), lm3(17), lm3(152)
    cr, cl, tr_r, tr_l = lm3(61), lm3(291), lm3(234, (127, 93, 132)), lm3(454, (356, 323, 361))
    cx = 0.5 * (cr[0] + cl[0]); mw = 0.5 * abs(cl[0] - cr[0]); hw = 0.5 * abs(tr_l[0] - tr_r[0])
    X = np.abs(V[:, 0] - cx); u = X / hw; y = V[:, 1]; z = V[:, 2]
    ears = dd['ears_mask']; body = dd['body_mask']
    ear_front = V[ears, 2].max(); ear_mid_y = 0.5 * (V[ears, 1].max() + V[ears, 1].min()); ear_top = V[ears, 1].max(); ear_bot = V[ears, 1].min()
    # línea de arriba de la barba: bajo la nariz (bigote), baja un poco por el surco, y sube por la mejilla a la patilla
    vn = sn[1] - 0.03
    y_pat = ear_top - 0.12
    # (medido en sus fotos de frente y de perfil del 05-12-2026: junto al bigote hay un entrante de piel de 1 cm; la línea
    # cruza la mejilla en diagonal, por debajo de la base de la nariz hasta más allá de media mejilla, y solo cerca de la
    # oreja sube, ya como patilla estrecha)
    y_top = vn - 0.06 * sst(0.2, 0.4, u) * (1 - sst(0.5, 0.8, u)) + 0.19 * sst(0.5, 0.9, u) + (y_pat - vn - 0.19) * sst(0.88, 1.0, u)
    # línea de la mandíbula (altura según X), de los puntos del contorno
    jl = np.array([lm3(i) for i in JAW if corr[i] is not None]); o = np.argsort(np.abs(jl[:, 0] - cx))
    jaw_y = np.interp(X, np.abs(jl[o, 0] - cx), jl[o, 1])
    cara = body & ~ears & (z > ear_front - 0.12 - 0.5 * sst(ear_mid_y, ch[1], y))      # de la oreja hacia delante; bajo la mandíbula, algo más atrás
    kf = 0.3 + 0.7 * sst(mw * 1.2, mw * 1.9, X)                                        # el bigote nace de golpe bajo la nariz; la mejilla se va aclarando en 2 cm
    zona = sst(-0.1 * kf, 0.12 * kf, y_top - y)                                      # por debajo de la línea
    # bajo la mandíbula: hasta unos 4 cm por debajo, y solo la parte de delante del cuello
    # (y solo en el centro: a los lados del cuello no lleva barba; en su foto de frente, 2 cm por debajo de la barbilla la
    # barba mide menos de 10 cm de ancho)
    km = 1 - 0.6 * BARBA_MENOS                                                         # (recortada: llega menos abajo y abulta menos)
    t_bajo = sst(jaw_y, jaw_y - 0.35 * km, y)                                          # 0 en la línea de la mandíbula; 1, 3,5 cm más abajo
    wl = mw * (2.3 - 1.5 * t_bajo)                                                     # se estrecha al bajar por el cuello
    bajo = sst(jaw_y - 0.5 * km, jaw_y - 0.25 * km, y) * sst(ch[2] - 1.0, ch[2] - 0.55, z) * sst(wl, wl * 0.75, X)
    # a los lados, el borde de la barba se saca del contorno de la mandíbula visto de perfil (z hacia delante, y arriba). Ese
    # contorno baja por delante de la oreja, retrocede hasta el ángulo de la mandíbula -su punto más atrasado, bajo el lóbulo-
    # y sigue por el borde del hueso hasta la barbilla. De ahí salen dos límites: por detrás (z según la altura: de la patilla
    # al ángulo) y por abajo (y según la profundidad: del ángulo a la barbilla, un centímetro más abajo).
    # (Con la altura de la mandíbula según X, junto a la oreja -donde el contorno baja casi vertical- quedaban un entrante en
    # el ángulo y un mechón suelto bajo el lóbulo)
    def bordes(lado):
        q = jl[lado] if lado.sum() >= 4 else jl
        g = int(np.argmin(q[:, 2])); zg, yg = q[g, 2], q[g, 1]                          # el ángulo de la mandíbula
        arriba = (q[:, 1] > yg + 0.3) & (q[:, 2] < zg + 0.35)                           # los puntos de delante de la oreja
        ua = q[arriba][np.argsort(q[arriba][:, 1])]; ab = q[~arriba][np.argsort(q[~arriba][:, 2])]
        z_atras = np.interp(y, np.r_[yg, ua[:, 1]], np.r_[zg, ua[:, 2]]) if len(ua) else np.full(nV, ear_front)
        return z_atras, np.interp(z, ab[:, 2], ab[:, 1])
    (zaL, yaL), (zaR, yaR) = bordes(jl[:, 0] > cx), bordes(jl[:, 0] < cx)
    cuello = sst(-0.08, 0.04, y - (0.5 * (yaL + yaR) - 0.2 * km)) * sst(-0.1, 0.0, z - 0.5 * (zaL + zaR))
    lat = np.maximum(sst(0.5, 0.75, u), sst(ear_front + 0.35, ear_front + 0.1, z))    # los lados, y todo lo que queda a la altura de la oreja o detrás
    zona = zona * (np.where(y < jaw_y, bajo, 1.0) * (1 - lat) + cuello * lat)
    # labio de abajo a la vista (el de arriba lo tapa el bigote)
    labio = sst(mw * 0.95, mw * 0.7, X) * sst(ll[1] + 0.02, ll[1] + 0.07, y) * sst(ml[1] + 0.03, ml[1] - 0.02, y)
    # el interior de la boca: lo que no se ve de frente junto a ella, hasta 3 cm por debajo (el suelo de la boca). Menos la
    # piel del borde de abajo del labio de abajo y la de justo encima del de arriba: mira hacia abajo o hacia arriba y de
    # frente no enseña ninguna cara, pero está a flor de piel. (Tomada por interior, las caras que la tocan se quedaban
    # sin barba: un hueco rectangular bajo el labio por el que se veía la piel, más grande cuanto más cuelga la barba.)
    dentro = (X < mw * 1.3) & (y < ml[1] + 0.16) & (y > ml[1] - 0.32) & ~vis_front & ~(a_flor & ((y < ll[1] + 0.035) | (y > ul[1] + 0.005)))
    cov = np.clip(zona * (1 - labio), 0, 1) * cara * ~dentro
    if os.environ.get('SOLO_BARBA'):
        m_ = (X < mw * 0.9) & (y < ll[1] + 0.03) & (y > ll[1] - 0.3) & a_flor & body
        print('bajo el labio, a flor de piel: %d vértices; sin barba %d; tomados por interior %d' % (m_.sum(), (m_ & (cov < 0.5)).sum(), (m_ & dentro).sum()))
    # zonas
    wm = sst(ml[1] - 0.1, ml[1] + 0.02, y) * sst(mw * 1.5, mw * 1.05, X)                 # bigote (y sus puntas, que caen)
    wc = sst(mw * 2.6, mw * 1.5, X) * sst(ml[1] - 0.02, ll[1] - 0.06, y)                   # barbilla: la barba larga y blanca
    wc = np.maximum(wc, sst(mw * 2.8, mw * 1.6, X) * (y < jaw_y + 0.1) * sst(ch[2] - 0.95, ch[2] - 0.5, z))   # y bajo la barbilla
    wm = wm * (1 - wc)
    ws = np.clip(1 - wm - wc, 0, 1)
    # (tonos de sus fotos del 05-12-2026: el bigote es castaño oscuro y ese oscuro sigue por las comisuras y bajo el labio,
    # como un marco de la boca de 1 cm; la barbilla, blanca agrisada; las mejillas y la mandíbula, entrecanas, y hacia la
    # patilla, más oscuras)
    mosca = sst(ll[1] - 0.25, ll[1] - 0.1, y) * sst(mw * 1.55, mw * 1.15, X)           # bajo el labio y junto a las comisuras, más oscura
    tone = wm * 0.24 + wc * (0.8 - 0.5 * mosca) + ws * (0.54 + 0.1 * sst(jaw_y + 0.5, jaw_y + 0.1, y) - 0.12 * sst(0.75, 0.95, u) - 0.26 * mosca)
    ln = wm * 0.13 + wc * 0.2 + ws * (0.085 - 0.03 * sst(0.75, 0.95, u))
    # superficie de la barba
    down = np.array([0.0, -1.0, 0.0]); fwd = np.array([0.0, 0.0, 1.0])
    s = sst(ll[1] - 0.02, ch[1] + 0.05, y)                                             # 0 en el labio, 1 en la punta de la barbilla
    # (grosores de sus fotos del 05-12-2026: es una barba crespa y con cuerpo. De perfil, la barbilla llega tan adelante como
    # la punta de la nariz; de frente, de la oreja para abajo ensancha la cara casi 1 cm por lado; en la mejilla y la
    # patilla, junto a la piel. Junto a la boca, fina: el bigote, 7 mm (con más, las capas de fuera se despegan del labio y
    # de perfil salen picos delante de la boca), y bajo el labio la barba arranca pegada a la piel y gana cuerpo en 2,5 cm)
    bajo_oreja = sst(ear_bot + 0.15, ear_bot - 0.3, y)
    grosor = wm * 0.07 * (1 - 0.4 * BARBA_MENOS) + (wc * 0.17 * (0.3 + 0.7 * sst(ll[1] - 0.03, ll[1] - 0.28, y)) + ws * (0.02 + 0.06 * bajo_oreja - 0.008 * sst(0.7, 0.95, u) * (1 - bajo_oreja))) * km
    disp = N * grosor[:, None] + down * (wm * 0.035)[:, None]
    # la barbilla cuelga: lo que está a la altura del labio no baja, la punta de la barbilla baja H; es redonda, ancha
    # (medido en su foto de frente: la punta queda a 2,6 distancias entre ojos de la línea de los ojos, unos 4 cm por debajo
    # de la barbilla)
    HB = max(0.22 * (1 - 1.8 * BARBA_MENOS), 0.02)
    H = HB * np.clip(1 - (X / (mw * 2.3)) ** 2, 0, 1) ** 0.6
    atras = sst(ch[2] - 0.95, ch[2] - 0.2, z)                                            # bajo la barbilla, hacia el cuello, cuelga menos
    cae = wc * H * s * atras
    disp += down * cae[:, None] + fwd * (wc * 0.20 * (1 - BARBA_MENOS) * s * atras)[:, None]   # y sale hacia delante, en cuña
    disp[:, 0] -= (V[:, 0] - cx) * 0.25 * (1 - 0.8 * BARBA_MENOS) * (cae / HB)           # se cierra un poco hacia la punta
    # a lo largo de la mandíbula, la barba baja del borde
    borde = ws * 0.26 * sst(jaw_y + 0.3, jaw_y + 0.02, y) * sst(0.98, 0.6, u)
    disp += down * borde[:, None]
    disp *= cov[:, None]
    # suavizado sobre la malla (sin perder el volumen)
    e = np.concatenate([mesh.tris[:, [0, 1]], mesh.tris[:, [1, 2]], mesh.tris[:, [2, 0]]])
    for _ in range(6):
        acc = np.zeros_like(disp); cnt = np.zeros(nV)
        np.add.at(acc, e[:, 0], disp[e[:, 1]]); np.add.at(acc, e[:, 1], disp[e[:, 0]])
        np.add.at(cnt, e[:, 0], 1); np.add.at(cnt, e[:, 1], 1)
        disp = np.where((cnt > 0)[:, None], 0.5 * disp + 0.5 * acc / np.maximum(cnt, 1)[:, None], disp)
    disp *= (cov > 0.02)[:, None]
    # silueta de frente: por debajo de la mandíbula la barba no se sale del contorno medido en su foto de frente (N; semiancho
    # a cada altura, en distancias entre ojos desde la línea de los ojos, con un poco de holgura)
    od, oi = 0.5 * (lm3(33) + lm3(133)), 0.5 * (lm3(362) + lm3(263)); de = np.linalg.norm(oi - od); ye = 0.5 * (od[1] + oi[1])
    Pf = V + disp; q = (ye - Pf[:, 1]) / de
    # (con la barba recortada -BARBA_MENOS-, ese contorno se acorta en la misma proporción desde la mandíbula)
    w_max = np.interp(1.6 + (q - 1.6) / km, [1.6, 1.78, 1.95, 2.12, 2.28, 2.45, 2.53, 2.62, 2.7], [1.03, 0.98, 0.8, 0.66, 0.56, 0.38, 0.29, 0.12, 0.04]) * de
    libre = sst(jaw_y - 0.02, jaw_y - 0.15, Pf[:, 1])                                   # solo lo que cuelga por debajo de la mandíbula
    exceso = np.maximum(np.abs(Pf[:, 0] - cx) - w_max, 0) * libre * (cov > 0.02) * (cae > 0.01)   # (solo lo que cuelga: a los lados la barba sigue la piel)
    disp[:, 0] -= np.sign(Pf[:, 0] - cx) * exceso
    print('barba: %d vértices recogidos hacia dentro (hasta %.1f mm) para no salirse de la silueta de su foto' % ((exceso > 0.005).sum(), exceso.max() * 100))
    return dict(cov=cov.astype(np.float32), tone=np.clip(tone, 0, 1).astype(np.float32), len=(ln * cov).astype(np.float32), disp=disp,
                must=(wm * cov).astype(np.float32), chin=(wc * cov).astype(np.float32), ok=cara & ~dentro)     # ok: piel que puede llevar barba (no la boca por dentro)


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], a[1])
