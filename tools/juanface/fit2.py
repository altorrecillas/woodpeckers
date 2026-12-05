"""Cara de Juan con sus fotos actuales (gorra plana y barba larga de dos colores): sustituye al ajuste de fit.py, que
partía de fotos antiguas. Las funciones de render, correspondencias, cámaras, campo RBF y horneado siguen saliendo de
fit.py, y el ajuste con varias fotos a la vez, de multivista.py.

  Fotos (en photos/, no se publican):
    K  juan_k_head.jpg   de frente, con la gorra: manda en la forma de frente, el color de la piel y la barba
    J  juan_j_head.jpg   tres cuartos (un lado), con la gorra: relieve y ese lado de la cara
    L  juan_l_head.jpg   tres cuartos (el otro lado), cabeza agachada, con la gorra: relieve y el otro lado
    I  juan_i.jpg        tres cuartos sin gorra, mucha resolución: frente, cejas, ojos y nariz (ahí las otras tienen
                         la sombra de la visera y poca resolución); también su reflejo, para el lado que no ve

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
OJOS = 0.21                  # abertura de los ojos (alto/ancho): los tiene entornados (de serie salen a 0,31)
BARBA_MENOS = 0.35          # la barba la lleva ahora más corta y con menos volumen que en las fotos (lo dijo el usuario el
                            # 04-12-2026): 0 = como en las fotos; 0.35 = un tercio menos de largo bajo la barbilla, y menos grosor
TONO = (1.25, 0.9, 2.5)      # saturación, brillo y giro del tono (hacia el moreno) finales de la piel (ver el final de main)
FOTOS = dict(K='photos/juan_k_head.jpg', J='photos/juan_j_head.jpg', L='photos/juan_l_head.jpg', I='photos/juan_i_cara.jpg', F='photos/juan_i_cara_flip.jpg')


def preparar(lmdir):
    """Recorta la cara de la foto I (y su reflejo) y detecta los puntos de todas."""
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
    flip = os.path.join(lmdir, FOTOS['F'])
    if not os.path.exists(flip): cv2.imwrite(flip, cv2.flip(cv2.imread(dst), 1), [cv2.IMWRITE_JPEG_QUALITY, 96])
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
    _, _, tvis, _ = R.barycentric(ids, P2, mesh.tris)                 # lo que se ve de frente (el interior de la boca, no)
    vis_front = np.zeros(len(mesh.V), bool); vis_front[mesh.tris[np.unique(tvis)].ravel()] = True

    # 2. forma con las cuatro fotos a la vez
    cam = {k: J.PhotoCam(lmj, f) for k, f in FOTOS.items()}
    Lm0 = J.landmarks_of(corr, mesh.V, idx)
    for k in 'F': M.resolver(cam[k], Lm0, idx, None, buscar_f=True)      # (el reflejo no entra en la forma: su cámara, aparte)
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
    vistas = [dict(cam=cam['K'], w=1.0, lw=pesos(0.6, 0.9), pnp=rigido, nombre='K frente'),
              dict(cam=cam['J'], w=0.8, lw=pesos(0.7), pnp=rigido, nombre='J tres cuartos'),
              dict(cam=cam['L'], w=0.8, lw=pesos(0.25), pnp=rigido, nombre='L tres cuartos'),
              dict(cam=cam['I'], w=0.9, lw=lw_i, pnp=None, nombre='I sin gorra')]
    disp_geo = M.forma(mesh, corr, idx, vistas, pasadas=4)
    disp_geo = disp_geo + M.entornar(corr, idx, mesh.V + disp_geo, OJOS, pasadas=4)
    disp_geo, n_int, d_int = M.interior_sigue(mesh, disp_geo, dd['body_mask'])
    print('interior: %d vértices siguen a la piel de delante (corrección máx. %.1f mm)' % (n_int, d_int * 100))
    Vg = mesh.V + disp_geo
    LmG = J.landmarks_of(corr, Vg, idx)
    def lm3(i, alt=()):                                               # punto 3D de MediaPipe en la cabeza ajustada
        for k in (i,) + tuple(alt):
            if corr[k] is not None: return J.landmarks_of(corr, Vg, [k])[0]
        raise KeyError(i)
    ap = lambda a, b, c, d: np.linalg.norm(lm3(a) - lm3(b)) / np.linalg.norm(lm3(c) - lm3(d))
    print('abertura de los ojos (alto/ancho): %.2f y %.2f' % (ap(159, 145, 33, 133), ap(386, 374, 362, 263)))
    # proporciones de la cara vista de frente: la foto K (de frente y de lejos, casi sin perspectiva) junto al modelo. Es
    # la comprobación de que la cara no sale más ancha ni más larga que la suya
    M.comparar_proporciones(cam['K'], lm3, 'K')

    # 3. horneado de cada foto, sin su luz
    head_tris = np.where(Vg[mesh.tris].mean(1)[:, 1] > lm3(10)[1] - 3.6)[0]
    tp = M.puntos_texel(mesh, Vg, head_tris, TW, TH)
    ys, xs, Pt, tv, bc = tp
    def a_textura(valor_v):                                  # valor por vértice -> mapa de textura
        o = np.zeros((TH, TW), np.float32); o[ys, xs] = (valor_v[tv] * bc).sum(1); return o
    imgs = {k: cv2.imread(os.path.join(lmdir, f)) for k, f in FOTOS.items()}
    tex, wt, piel = {}, {}, {}
    for k in FOTOS:
        c = cam[k]; im = imgs[k]; fw = np.ptp(c.P2[FACE_OVAL, 0])
        campo = M.campo_textura(c, Vg, LmG, idx, None if k in 'IF' else rigido)
        valido = None
        hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(np.float32)
        if k in 'KJL':                                       # la gorra (gris, poco saturada, por encima de las cejas) no se hornea
            by = c.P2[BROWS, 1].min()
            yy = np.mgrid[0:im.shape[0], 0:im.shape[1]][0].astype(np.float32)
            gorra = ((hsv[..., 1] < 46) & (yy < by - fw * 0.02)).astype(np.uint8)
            gorra = cv2.morphologyEx(gorra, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
            gorra = cv2.dilate(gorra, np.ones((int(fw * 0.05) | 1,) * 2, np.uint8)).astype(np.float32)
            arriba = (yy < by - fw * 0.16).astype(np.float32)                # y, en todo caso, nada de más arriba
            valido = 1 - np.clip(cv2.GaussianBlur(np.maximum(gorra, arriba), (0, 0), fw * 0.012), 0, 1)
        t_, w_, (y2, x2, px) = J.bake(mesh, campo, im, c, skin.shape, valid_px=valido)
        # piel limpia en la foto: mejillas, nariz y (sin gorra) frente; con color de piel (ni barba ni cejas ni sombra)
        pm, ref_s, ref_v = M.piel_en_foto(im, c, con_frente=k in 'IF')
        pt = np.zeros((TH, TW), np.float32); pt[y2, x2] = R.sample(np.ascontiguousarray(pm), px)[:, 0]
        print(f'  {k}: peso máx {w_.max():.2f}, texeles con peso {int((w_ > 0.6).sum())}, piel en la foto {int((pm > 0.5).sum())} px, piel en la textura {int((pt > 0.6).sum())}, ref sat {ref_s:.0f} val {ref_v:.0f}' + ('' if valido is None else f', válido {valido.mean():.2f}'))
        tex[k] = M.sin_luz(t_, w_, mesh, Vg, pt, tp, nombre=k); wt[k] = w_; piel[k] = pt
        cv2.imwrite(os.path.join(dbg, f'horneado_{k}.jpg'), np.clip(tex[k], 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # color: todas al tono de la K, medido donde las dos ven piel limpia
    def st(t, m): return lab_stats(np.clip(t, 0, 255).astype(np.uint8), m)
    for k in 'JLIF':
        ov = ((wt[k] > 0.5) & (wt['K'] > 0.5) & (piel[k] > 0.5) & (piel['K'] > 0.5)).astype(np.float32)
        print(f'zona común {k}-K: {int(ov.sum())} texeles')
        if ov.sum() > 250:
            tex[k] = color_transfer(np.clip(tex[k], 0, 255).astype(np.uint8), st(tex[k], ov), st(tex['K'], ov), amount=(1.0, 1.0, 1.0)).astype(np.float32)
            # y, zona a zona, la misma luz y el mismo tinte que la K (ganancia suave donde las dos ven piel, extendida alrededor)
            tex[k] = M.igualar_luz(tex[k], tex['K'], ov, 36 if k in 'JL' else 60)

    # 5 (antes de mezclar, porque la mezcla lo usa). Barba por vértice
    barba = mapas_barba(mesh, Vg, dd, lm3, corr, vis_front)
    zona_b = cv2.GaussianBlur(a_textura(barba['cov']), (0, 0), 2)
    y_nar = lm3(2)[1]
    alto = cv2.GaussianBlur(a_textura(sst(y_nar - 0.15, y_nar + 0.25, Vg[:, 1])), (0, 0), 3)   # 1 por encima de la nariz

    # mezcla: arriba manda la foto sin gorra (y su reflejo, donde no llega); en la barba y los lados, las de la gorra
    pri = dict(K=1.0, J=0.8, L=0.8, I=(0.3 + 2.2 * alto) * (1 - 0.92 * zona_b), F=(0.05 + 0.9 * alto) * (1 - 0.95 * zona_b))
    a = {k: (wt[k] * pri[k]) ** 2.5 for k in FOTOS}
    tot = sum(a.values())
    face_tex = np.zeros_like(tex['K']); ok = tot > 1e-5
    for k in FOTOS: face_tex[ok] += tex[k][ok] * (a[k][ok] / tot[ok])[:, None]
    wface = np.clip(np.maximum.reduce([wt[k] * np.clip(pri[k] * 3, 0, 1) for k in FOTOS]), 0, 1)
    cv2.imwrite(os.path.join(dbg, 'pesos.jpg'), np.dstack([a['K'] / np.maximum(tot, 1e-5), (a['J'] + a['L']) / np.maximum(tot, 1e-5), (a['I'] + a['F']) / np.maximum(tot, 1e-5)])[TH // 5:, TW // 2:] * 255)

    # piel lisa: en la piel sin barba (frente, nariz, mejillas), el tinte y la luz gruesos se acercan a los de su piel
    # media. Quita las manchas que traen las fotos (sombra de la visera, un lado en sombra, reflejos de color) sin tocar el
    # detalle fino; cejas, ojos, labios y barba quedan fuera
    piel_v = M.piel_vertices(Vg, lm3, LmG[:, 2].max())
    # (la piel llega hasta donde la barba ya es tupida: así la mejilla por encima de la línea de la barba queda limpia, sin la
    # sombra gris de las fotos)
    piel_m = cv2.GaussianBlur(a_textura(piel_v), (0, 0), 3) * (1 - np.clip(zona_b * 2.5 - 0.75, 0, 1)) * np.clip(wface * 2 - 0.6, 0, 1)
    face_tex, ref_bgr = M.piel_lisa(face_tex, piel_m, fuerza=(0.7, 0.9, 0.9))
    print('piel lisa: %d texeles; piel media (BGR) %s' % ((piel_m > 0.7).sum(), ref_bgr))
    cv2.imwrite(os.path.join(dbg, 'piel_lisa.jpg'), (piel_m * 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # piel base al tono de su cara
    base_mask = ((wface > 0.9) & (np.maximum(piel['K'], piel['I']) > 0.5)).astype(np.float32)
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
    pal_pelo = np.concatenate([oscuro[rng.integers(0, 4, 2700)], cano[rng.integers(0, 3, 300)] * 0.8])
    out = base2.copy()
    k_ = (pelo_m * 0.9)[..., None]; out = out * (1 - k_) + np.array([30, 31, 35], np.float32) * k_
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


def mapas_barba(mesh, Vg, dd, lm3, corr, vis_front):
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
    ear_front = V[ears, 2].max(); ear_mid_y = 0.5 * (V[ears, 1].max() + V[ears, 1].min()); ear_top = V[ears, 1].max()
    # línea de arriba de la barba: bajo la nariz (bigote), baja un poco por el surco, y sube por la mejilla a la patilla
    vn = sn[1] - 0.03
    y_pat = ear_top - 0.12
    # (baja muy poco en el surco junto al bigote, sube en la mejilla hasta casi 2 cm por encima de la base de la nariz y, ya
    # junto a la oreja, sube por la patilla. Medido en su foto de frente: junto al bigote la barba empieza a la altura de la
    # base de la nariz, sin entrante)
    y_top = vn - 0.025 * sst(0.16, 0.34, u) * (1 - sst(0.36, 0.56, u)) + 0.19 * sst(0.36, 0.76, u) + (y_pat - vn - 0.19) * sst(0.76, 1.0, u)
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
    cuello = sst(-0.08, 0.04, y - (0.5 * (yaL + yaR) - 0.13 * km)) * sst(-0.1, 0.0, z - 0.5 * (zaL + zaR))
    lat = np.maximum(sst(0.5, 0.75, u), sst(ear_front + 0.35, ear_front + 0.1, z))    # los lados, y todo lo que queda a la altura de la oreja o detrás
    zona = zona * (np.where(y < jaw_y, bajo, 1.0) * (1 - lat) + cuello * lat)
    # labio de abajo a la vista (el de arriba lo tapa el bigote)
    labio = sst(mw * 0.95, mw * 0.7, X) * sst(ll[1] + 0.02, ll[1] + 0.07, y) * sst(ml[1] + 0.03, ml[1] - 0.02, y)
    dentro = (X < mw * 1.3) & (np.abs(y - ml[1]) < 0.16) & ~vis_front                # el interior de la boca
    cov = np.clip(zona * (1 - labio), 0, 1) * cara * ~dentro
    # zonas
    wm = sst(ml[1] - 0.1, ml[1] + 0.02, y) * sst(mw * 1.5, mw * 1.05, X)                 # bigote (y sus puntas, que caen)
    wc = sst(mw * 2.1, mw * 1.2, X) * sst(ml[1] - 0.02, ll[1] - 0.06, y)                   # barbilla: la barba larga y blanca
    wc = np.maximum(wc, sst(mw * 2.3, mw * 1.3, X) * (y < jaw_y + 0.1) * sst(ch[2] - 0.95, ch[2] - 0.5, z))   # y bajo la barbilla
    wm = wm * (1 - wc)
    ws = np.clip(1 - wm - wc, 0, 1)
    mosca = sst(ll[1] - 0.2, ll[1] - 0.05, y) * sst(mw * 1.0, mw * 0.45, X)             # bajo el labio, más oscura
    # (tonos medidos en su foto de frente, comparada con el juego: la barba de la barbilla es gris clara, no blanca -algo más
    # oscura que la piel-, y la de la mandíbula, poco más clara que la de las mejillas)
    tone = wm * 0.17 + wc * (0.63 - 0.3 * mosca) + ws * (0.5 + 0.08 * sst(jaw_y + 0.5, jaw_y + 0.1, y) - 0.2 * sst(0.75, 0.95, u))
    ln = wm * 0.13 + wc * 0.2 + ws * (0.085 - 0.03 * sst(0.75, 0.95, u))
    # superficie de la barba
    down = np.array([0.0, -1.0, 0.0]); fwd = np.array([0.0, 0.0, 1.0])
    # (en las mejillas y la mandíbula la lleva corta: ahí la barba sigue la cara, apenas la ensancha)
    grosor = wm * 0.075 * (1 - 0.4 * BARBA_MENOS) + (wc * 0.085 + ws * (0.02 + 0.012 * sst(jaw_y + 0.5, jaw_y + 0.05, y) * (1 - sst(0.7, 0.98, u)) - 0.008 * sst(0.7, 0.95, u))) * km
    disp = N * grosor[:, None] + down * (wm * 0.035)[:, None]
    # la barbilla cuelga: lo que está a la altura del labio no baja, la punta de la barbilla baja H; se afila hacia abajo
    # (medido en su foto de frente: la punta queda a unos 17 cm de los ojos -2,7 distancias entre ojos- y es roma)
    HB = max(0.30 * (1 - 1.8 * BARBA_MENOS), 0.02)                                     # (0,30 dm con la barba de las fotos)
    H = HB * np.clip(1 - (X / (mw * 1.7)) ** 2, 0, 1) ** 0.8
    s = sst(ll[1] - 0.02, ch[1] + 0.05, y)                                             # 0 en el labio, 1 en la punta de la barbilla
    atras = sst(ch[2] - 0.95, ch[2] - 0.2, z)                                            # bajo la barbilla, hacia el cuello, cuelga menos
    cae = wc * H * s * atras
    disp += down * cae[:, None] + fwd * (wc * 0.22 * (1 - BARBA_MENOS) * s * atras)[:, None]   # y sale hacia delante, en cuña
    disp[:, 0] -= (V[:, 0] - cx) * 0.5 * (1 - 0.8 * BARBA_MENOS) * (cae / HB)            # se afila (recortada, menos: sigue la barbilla)
    # a lo largo de la mandíbula, la barba baja un poco del borde
    borde = ws * 0.18 * sst(jaw_y + 0.3, jaw_y + 0.02, y) * sst(0.95, 0.6, u)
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
    # silueta de frente: por debajo de la mandíbula la barba no se sale del contorno medido en su foto de frente (ancho a
    # cada altura, en distancias entre ojos desde la línea de los ojos; la foto está hecha de lejos, casi sin perspectiva)
    od, oi = 0.5 * (lm3(33) + lm3(133)), 0.5 * (lm3(362) + lm3(263)); de = np.linalg.norm(oi - od); ye = 0.5 * (od[1] + oi[1])
    Pf = V + disp; q = (ye - Pf[:, 1]) / de
    # (con la barba recortada -BARBA_MENOS-, ese contorno se acorta en la misma proporción desde la mandíbula)
    w_max = np.interp(1.58 + (q - 1.58) / km, [1.58, 1.85, 2.11, 2.37, 2.64, 2.85], [0.94, 0.83, 0.725, 0.55, 0.36, 0.08]) * de
    libre = sst(jaw_y - 0.02, jaw_y - 0.15, Pf[:, 1])                                   # solo lo que cuelga por debajo de la mandíbula
    exceso = np.maximum(np.abs(Pf[:, 0] - cx) - w_max, 0) * libre * (cov > 0.02) * (cae > 0.01)   # (solo lo que cuelga: a los lados la barba sigue la piel)
    disp[:, 0] -= np.sign(Pf[:, 0] - cx) * exceso
    print('barba: %d vértices recogidos hacia dentro (hasta %.1f mm) para no salirse de la silueta de su foto' % ((exceso > 0.005).sum(), exceso.max() * 100))
    return dict(cov=cov.astype(np.float32), tone=np.clip(tone, 0, 1).astype(np.float32), len=(ln * cov).astype(np.float32), disp=disp,
                must=(wm * cov).astype(np.float32), chin=(wc * cov).astype(np.float32), ok=cara & ~dentro)     # ok: piel que puede llevar barba (no la boca por dentro)


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], a[1])
