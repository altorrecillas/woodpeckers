"""Cara de Germán a partir de sus fotos, todas a la vez (tools/juanface/multivista.py; las funciones de render,
correspondencias, cámaras, campo RBF y horneado salen de tools/juanface/fit.py).

  Fotos (en photos/, no se publican):
    F  german_f_head.jpg  la más reciente y nítida, al sol, lanzando (tres cuartos, cabeza agachada, boca abierta):
                          manda en la forma de media cara para arriba y en la textura (su piel, su color, sus cejas,
                          el bigote y la perilla). La boca por dentro no cuenta
    G  su reflejo         para el lado de la cara que la F ve de refilón
    A  german_a.jpg       primer plano de frente, con luz pareja (y filtro de color y morritos): forma, la luz de
                          referencia para quitarle a la F las sombras del sol, y relleno
    B  german_b.jpg       de frente, boca cerrada: manda en la boca y la mandíbula (forma)
    C  german_c.jpg       de noche, con flash: forma, y rellenar lo poco que no ven las otras
    D  german_d.jpg       en la pista, la cara pequeña: solo forma
    E  german_e_head.jpg  con gorra, a la sombra: solo forma (de cejas para abajo)

  1. Correspondencias entre los 478 puntos de MediaPipe y la cabeza de MakeHuman (render frontal); los puntos de los
     párpados que caen dentro del ojo se llevan al borde del párpado (multivista.a_la_piel).
  2. Forma con las seis fotos a la vez (multivista.forma): cada foto cuenta solo en lo que enseña bien (en la F y la A la
     boca tiene otra expresión; en la E la gorra tapa la frente). Los ojos, algo entornados (OJOS). Lo de dentro de la
     cabeza sigue a la piel.
  3. Textura: cada foto se hornea y se le quita su luz (multivista.sin_luz); la A toma el color de la F (el real) y la F
     y su reflejo, zona a zona, la luz pareja de la A (así se van las sombras duras del sol sin perder el detalle).
     En cada sitio manda una sola foto (F, luego su reflejo, luego A; B y C rellenan).
  4. Piel lisa (multivista.piel_lisa) y lo que no ve ninguna foto: la perilla sigue bajo la barbilla, y el cuero
     cabelludo, los lados y la nuca llevan pelo gris pintado (para que entre los mechones no asome piel).
  5. Mapas del bigote y la perilla por vértice, para darles volumen (tools/mkchars.py, make_beard).

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py german_dump.npz .
Escribe german_fit.npz y german_skin.jpg; en _debug/ quedan imágenes para revisar.
"""
import os, sys, json, subprocess, importlib.util
import numpy as np
import cv2
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('multivista', os.path.join(HERE, '..', 'juanface', 'multivista.py'))
M = importlib.util.module_from_spec(_spec); sys.modules['multivista'] = M; _spec.loader.exec_module(M)
J, R = M.J, M.R
FACE_OVAL, L_EYE, R_EYE, LIPS_OUT, LIPS_IN, JAW, BROWS = M.FACE_OVAL, M.L_EYE, M.R_EYE, M.LIPS_OUT, M.LIPS_IN, M.JAW, M.BROWS
sst, poly_mask, lab_stats, color_transfer, pyr_blend = J.smoothstep, J.poly_mask, J.lab_stats, J.color_transfer, J.pyr_blend
FOTOS = dict(F='photos/german_f_head.jpg', G='photos/german_f_head_flip.jpg', A='photos/german_a.jpg', B='photos/german_b.jpg', C='photos/german_c.jpg',
             D='photos/german_d.jpg', E='photos/german_e_head.jpg')
TONO = (0.92, 0.97, 0.5)      # saturación, brillo y giro del tono finales de la piel (multivista.tono_final)
OJOS = 0.25                  # abertura de los ojos (alto/ancho): al aire libre los lleva algo entornados
PELO = dict(front=0.62, side=0.48, recede=0.12)      # línea del pelo (dm sobre los ojos y las orejas): la de quiff en tools/mkchars.py


def boca(cam, shape, grow=(1.18, 1.45), feather=0.025, contorno=LIPS_OUT):
    lp = cam.P2[contorno]; cc = lp.mean(0); fw = np.ptp(cam.P2[FACE_OVAL, 0])
    return poly_mask(shape, cc + (lp - cc) * grow, feather=fw * feather)


def preparar(lmdir):
    """El reflejo de la foto F y los puntos de MediaPipe de todas las fotos."""
    flip = os.path.join(lmdir, FOTOS['G'])
    if not os.path.exists(flip): cv2.imwrite(flip, cv2.flip(cv2.imread(os.path.join(lmdir, FOTOS['F'])), 1), [cv2.IMWRITE_JPEG_QUALITY, 96])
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
    _, _, tvis, _ = R.barycentric(ids, P2, mesh.tris)
    vis_front = np.zeros(len(mesh.V), bool); vis_front[mesh.tris[np.unique(tvis)].ravel()] = True

    # 2. forma con todas las fotos a la vez
    cam = {k: J.PhotoCam(lmj, f) for k, f in FOTOS.items()}
    ry = np.array(rl['faces'][0]['lm'])[:, 1]
    es = lambda S_: np.array([i in S_ for i in idx])
    lips = es(set(LIPS_OUT) | set(LIPS_IN)); eyes = es(set(L_EYE) | set(R_EYE)); jaw = es(set(JAW)); oval = es(set(FACE_OVAL))
    frente = np.array([ry[i] < min(ry[j] for j in BROWS) - 0.012 for i in idx]); cejas = es(set(BROWS))
    bajo = np.array([ry[i] > ry[2] for i in idx]) & ~oval
    def pesos(**kw):
        lw = np.ones(len(idx))
        for nombre, m in (('bajo', bajo), ('jaw', jaw), ('lips', lips), ('frente', frente), ('cejas', cejas), ('eyes', eyes)):
            if nombre in kw: lw[m] = kw[nombre]
        return lw
    # (en la F frunce el ceño y mira hacia abajo: las cejas y los párpados los deciden las fotos de frente)
    vistas = [dict(cam=cam['F'], w=1.0, lw=pesos(bajo=0.15, jaw=0.15, lips=0.03, cejas=0.1, eyes=0.15), pnp=~(lips | bajo | jaw), nombre='F reciente'),
              dict(cam=cam['A'], w=0.8, lw=pesos(bajo=0.3, jaw=0.6, lips=0.05), pnp=~(lips | bajo), nombre='A nítida'),
              dict(cam=cam['B'], w=1.0, lw=None, pnp=None, nombre='B neutra'),
              dict(cam=cam['C'], w=0.5, lw=None, pnp=None, nombre='C noche'),
              dict(cam=cam['D'], w=0.25, lw=None, pnp=None, nombre='D pista'),
              dict(cam=cam['E'], w=0.4, lw=pesos(bajo=0.3, lips=0.1, frente=0.15, eyes=0.5), pnp=~(lips | bajo | frente), nombre='E con gorra')]
    disp_geo = M.forma(mesh, corr, idx, vistas, pasadas=4)
    disp_geo = disp_geo + M.entornar(corr, idx, mesh.V + disp_geo, OJOS)
    disp_geo, n_int, d_int = M.interior_sigue(mesh, disp_geo, dd['body_mask'])
    print('interior: %d vértices siguen a la piel de delante (corrección máx. %.1f mm)' % (n_int, d_int * 100))
    Vg = mesh.V + disp_geo
    LmG = J.landmarks_of(corr, Vg, idx)
    def lm3(i, alt=()):
        for k in (i,) + tuple(alt):
            if corr[k] is not None: return J.landmarks_of(corr, Vg, [k])[0]
        raise KeyError(i)
    print('abertura de los ojos (alto/ancho): %.2f y %.2f de base, %.2f y %.2f ajustada' % tuple(M.abertura(corr, mesh.V) + M.abertura(corr, Vg)))

    # 3. horneado
    head_tris = np.where(Vg[mesh.tris].mean(1)[:, 1] > lm3(10)[1] - 3.4)[0]
    tp = M.puntos_texel(mesh, Vg, head_tris, TW, TH)
    ys, xs, Pt, tv, bc = tp
    def a_textura(valor_v):
        o = np.zeros((TH, TW), np.float32); o[ys, xs] = (valor_v[tv] * bc).sum(1); return o
    TEX = 'FGABC'
    imgs = {k: cv2.imread(os.path.join(lmdir, FOTOS[k])) for k in TEX}
    arriba_f = ~(lips | bajo | jaw)
    campo = {k: M.campo_textura(cam[k], Vg, LmG, idx, sub) for k, sub in (('F', arriba_f), ('G', arriba_f), ('A', ~(lips | bajo)), ('B', None), ('C', None))}
    # de cada foto, lo que no vale: en la F (y su reflejo) la boca por dentro; en la A, los morritos y su alrededor
    fuera = dict(F=boca(cam['F'], imgs['F'].shape, (1.12, 1.2), 0.012, LIPS_IN), G=boca(cam['G'], imgs['G'].shape, (1.12, 1.2), 0.012, LIPS_IN),
                 A=boca(cam['A'], imgs['A'].shape, (1.3, 1.6), 0.03), B=None, C=boca(cam['C'], imgs['C'].shape, (1.4, 2.0)))
    tex, wt, piel = {}, {}, {}
    for k in TEX:
        t_, w_, (y2, x2, px) = J.bake(mesh, campo[k], imgs[k], cam[k], skin.shape, valid_px=None if fuera[k] is None else 1 - fuera[k])
        pm, ref_s, ref_v = M.piel_en_foto(imgs[k], cam[k])
        pt = np.zeros((TH, TW), np.float32); pt[y2, x2] = R.sample(np.ascontiguousarray(pm), px)[:, 0]
        wt[k] = np.clip(w_, 0, 1); piel[k] = pt
        tex[k] = M.sin_luz(t_, wt[k], mesh, Vg, pt, tp, nombre=k) if k in 'FGA' else t_
        if k in 'FGA': cv2.imwrite(os.path.join(dbg, f'horneado_{k}.jpg'), np.clip(tex[k], 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])
    def st(t, m): return lab_stats(np.clip(t, 0, 255).astype(np.uint8), m)
    # color: la A, al de la F (el real, sin filtro), medido donde las dos ven piel limpia
    ov = ((wt['A'] > 0.5) & (wt['F'] > 0.5) & (piel['A'] > 0.5) & (piel['F'] > 0.5)).astype(np.float32)
    print('zona común A-F:', int(ov.sum()), 'texeles de piel')
    tex['A'] = color_transfer(np.clip(tex['A'], 0, 255).astype(np.uint8), st(tex['A'], ov), st(tex['F'], ov), amount=(0.85, 1.0, 1.0)).astype(np.float32)
    # luz: la F y su reflejo, zona a zona, a la de la A (solo la luz, no el color): fuera las sombras de las cuencas, de la
    # nariz y del lado que no da al sol
    for k in 'FG':
        o2 = ((wt['A'] > 0.5) & (wt[k] > 0.5)).astype(np.float32)
        tex[k] = M.igualar_luz(tex[k], tex['A'], o2, 18, lim=(0.65, 1.7), solo_luz=True)
    for k in 'BC':                                               # las de relleno, al tono de la A ya igualada
        o2 = ((wt[k] > 0.6) & (wt['A'] > 0.6)).astype(np.float32)
        if o2.sum() > 300: tex[k] = color_transfer(np.clip(tex[k], 0, 255).astype(np.uint8), st(tex[k], o2), st(tex['A'], o2), amount=(1.0, 1.0, 1.0)).astype(np.float32)
    # mezcla: en cada sitio manda una foto. El reflejo solo entra en el lado que la F ve de refilón
    xt = a_textura(Vg[:, 0]); wF = wt['F'][ys, xs]
    lejos = 1.0 if wF[Pt[:, 0] > 0.25].mean() < wF[Pt[:, 0] < -0.25].mean() else -1.0     # signo de x del lado que la F ve peor
    lado = cv2.GaussianBlur(sst(-0.05, 0.3, xt * lejos), (0, 0), 3)
    pri = dict(F=1.25, G=0.95 * lado, A=0.75, B=0.3, C=0.12)
    a = {k: (wt[k] * pri[k]) ** 5 for k in TEX}
    tot = sum(a.values())
    face_tex = np.zeros_like(tex['A']); ok = tot > 1e-7
    for k in TEX: face_tex[ok] += tex[k][ok] * (a[k][ok] / tot[ok])[:, None]
    wface = np.clip(np.maximum.reduce([wt['F'], wt['G'] * lado, wt['A'], wt['B'] * 0.9, wt['C'] * 0.35]), 0, 1) * ok
    cv2.imwrite(os.path.join(dbg, 'pesos.jpg'), (np.dstack([(a['B'] + a['C'] + a['G']) / np.maximum(tot, 1e-7), (a['A'] + a['G']) / np.maximum(tot, 1e-7), a['F'] / np.maximum(tot, 1e-7)])[TH // 5:, TW // 2:] * 255).astype(np.uint8))

    # 5 (antes, porque la piel lisa lo usa). Bigote y perilla por vértice
    barba = mapas_perilla(mesh, Vg, dd, lm3, vis_front)
    zona_b = cv2.GaussianBlur(a_textura(barba['cov']), (0, 0), 2)

    # 4. piel lisa y lo que no ve ninguna foto
    piel_v = M.piel_vertices(Vg, lm3, LmG[:, 2].max())
    piel_m = cv2.GaussianBlur(a_textura(piel_v), (0, 0), 3) * (1 - np.clip(zona_b * 1.4, 0, 1)) * np.clip(wface * 2 - 0.6, 0, 1)
    face_tex, ref_bgr = M.piel_lisa(face_tex, piel_m, fuerza=(0.55, 0.85, 0.85))
    # arrugas más suaves en toda la piel y, sobre todo, entre las cejas (en la F frunce el ceño)
    ojo_y = 0.25 * (lm3(33)[1] + lm3(133)[1] + lm3(362)[1] + lm3(263)[1])
    ceno = a_textura(sst(0.2, 0.1, np.abs(Vg[:, 0])) * sst(-0.02, 0.06, Vg[:, 1] - ojo_y) * sst(0.5, 0.3, Vg[:, 1] - ojo_y) * sst(LmG[:, 2].max() - 0.8, LmG[:, 2].max() - 0.5, Vg[:, 2]))
    face_tex = M.suavizar_arrugas(face_tex, np.maximum(piel_m * 0.5, cv2.GaussianBlur(ceno, (0, 0), 3) * 0.75) * np.clip(wface * 2 - 0.6, 0, 1))
    print('piel lisa: %d texeles; piel media (BGR) %s' % ((piel_m > 0.7).sum(), ref_bgr))
    base_mask = ((wface > 0.9) & (np.maximum.reduce([piel['F'], piel['G'] * lado, piel['A']]) > 0.5)).astype(np.float32)
    base2 = color_transfer(skin, lab_stats(skin, base_mask), st(face_tex, base_mask), amount=(0.88, 0.93, 0.93)).astype(np.float32)
    # colores del pelo (encima de la frente, en la F) y de la perilla (en la A): los píxeles claros y poco saturados
    def grises(px, minL, n_min, fallback):
        lab = cv2.cvtColor(px[None].astype(np.uint8), cv2.COLOR_BGR2LAB)[0].astype(np.float32)
        sel = px[(np.hypot(lab[:, 1] - 128, lab[:, 2] - 128) < 11) & (lab[:, 0] > minL)]
        return sel if len(sel) >= n_min else np.array([fallback], np.float32).repeat(n_min, 0)
    PA = cam['A'].P2; fwA = np.ptp(PA[FACE_OVAL, 0])
    reg = poly_mask(imgs['A'].shape, np.concatenate([PA[[146, 91, 181, 84, 17, 314, 405, 321, 375]] + [0, fwA * 0.05],
                                                     PA[[172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397]][::-1] - [0, fwA * 0.02]])) > 0.5
    pal_b = grises(imgs['A'][reg].astype(np.float32), 120, 60, (196, 198, 204))
    PF = cam['F'].P2; fwF = np.ptp(PF[FACE_OVAL, 0]); x0, x1 = PF[[103, 332], 0].min(), PF[[103, 332], 0].max(); ytop = PF[10, 1]
    hp = imgs['F'][int(max(0, ytop - fwF * 0.5)):int(max(1, ytop - fwF * 0.1)), int(x0):int(x1)].reshape(-1, 3).astype(np.float32)
    pal_p = grises(hp, 105, 60, (172, 174, 180)); pal_p = 0.6 * pal_p.mean(1, keepdims=True) + 0.4 * pal_p      # (gris plata, sin el tinte cálido del sol)
    print('perilla BGR', pal_b.mean(0).round(0), '· pelo BGR', pal_p.mean(0).round(0))
    pal_b = pal_b[np.random.default_rng(1).integers(0, len(pal_b), 3000)]; pal_p = pal_p[np.random.default_rng(2).integers(0, len(pal_p), 3000)]
    # zonas: pelo gris en el cuero cabelludo, los lados y la nuca; perilla donde no llegan las fotos (bajo la barbilla)
    ears = dd['ears_mask']
    ear_top, ear_bot = Vg[ears, 1].max(), Vg[ears, 1].min(); ear_back, ear_front = Vg[ears, 2].min(), Vg[ears, 2].max()
    face_front_z = LmG[:, 2].max(); ear_mid = 0.5 * (ear_top + ear_bot); top_y = lm3(10)[1]
    e_tex = ears[tv].any(1)
    detras = 1 - sst(ear_back, ear_front, Pt[:, 2])                                              # 1 detrás de la oreja, 0 delante
    linea = ear_mid + 0.05 + (ear_bot - 0.08 - ear_mid - 0.05) * detras                         # patilla hasta media oreja; detrás, hasta abajo
    lados = sst(linea - 0.08, linea + 0.08, Pt[:, 1]) * (1 - sst(face_front_z - 1.05, face_front_z - 0.75, Pt[:, 2]))
    nuca = sst(ear_bot - 0.22, ear_bot + 0.02, Pt[:, 1]) * (1 - sst(ear_back - 0.1, ear_back + 0.25, Pt[:, 2]))
    # por delante, el pelo empieza en la línea del pelo de los mechones (con sus entradas), ni antes ni después
    cab = Vg[dd['body_mask'] & (Vg[:, 1] > ojo_y - 0.2)]; med = cab[np.abs(cab[:, 0]) < 0.12]
    zc = 0.5 * (med[:, 2].max() + med[:, 2].min()) - 0.04                                       # centro del cráneo (como C0 en mkchars.py)
    aph = np.abs(np.arctan2(Pt[:, 0], Pt[:, 2] - zc))                                           # 0 delante, π detrás
    yf, ysd = ojo_y + PELO['front'], ear_top + PELO['side']
    ycut = yf + (ysd - yf) * sst(0.25, np.pi / 2, aph) + PELO['recede'] * np.exp(-((aph - 0.62) / 0.2) ** 2)
    arriba = sst(ycut - 0.02, ycut + 0.06, Pt[:, 1])
    cuero = dd['scalp_mask'][tv].any(1).astype(np.float32) * np.where(aph < 1.2, arriba, 1.0)
    pelo_v = np.clip(np.maximum.reduce([cuero, lados, nuca, arriba * (aph < 1.2)]), 0, 1) * ~e_tex
    pelo_m = np.zeros((TH, TW), np.float32); pelo_m[ys, xs] = pelo_v
    pelo_m = cv2.GaussianBlur(pelo_m, (0, 0), 4) * (1 - np.clip(wface * 1.6 - 0.4, 0, 1))
    falta = zona_b * (1 - np.clip(wface * 1.5 - 0.3, 0, 1))
    out = base2.copy()
    k_ = (falta * 0.6)[..., None]; out = out * (1 - k_) + pal_b.mean(0) * k_
    cb, vb = M.trazos((TH, TW), falta * 0.8, pal_b, seed=11, length=(3, 7), count_scale=1.2)
    out = out * (1 - vb[..., None] * 0.8) + cb * vb[..., None] * 0.8
    k_ = (pelo_m * 0.8)[..., None]; out = out * (1 - k_) + pal_p.mean(0) * 0.8 * k_           # (algo más oscuro: es el fondo entre mechones)
    cp, vp = M.trazos((TH, TW), pelo_m * 0.9, pal_p, seed=23, length=(3, 8), count_scale=1.3, ang_mu=-np.pi / 2, ang_sd=0.9)
    out = out * (1 - vp[..., None] * 0.7) + cp * vp[..., None] * 0.7
    cv2.imwrite(os.path.join(dbg, 'zonas.jpg'), np.clip(np.dstack([pelo_m * 255, zona_b * 255, wface * 160]), 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # la cara encima y el tono final
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    out = np.clip(pyr_blend(face_tex, out, wsoft, levels=5), 0, 255).astype(np.uint8)
    out = M.tono_final(out, TONO)
    cv2.imwrite(os.path.join(HERE, 'german_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
    ysx = np.argwhere(wface > 0.1); y0, x0_ = ysx.min(0); y1, x1_ = ysx.max(0)
    cv2.imwrite(os.path.join(dbg, 'face_tex.jpg'), out[max(0, y0 - 60):y1 + 120, max(0, x0_ - 60):x1_ + 60])
    for k in TEX:
        ovl = imgs[k].copy(); px, _ = cam[k].project(J.landmarks_of(corr, campo[k], idx))
        r_ = max(1, ovl.shape[1] // 450)
        for (x, y) in px.astype(int): cv2.circle(ovl, (int(x), int(y)), r_ + 1, (0, 255, 0), -1)
        for (x, y) in cam[k].P2[idx].astype(int): cv2.circle(ovl, (int(x), int(y)), r_, (0, 0, 255), -1)
        cv2.imwrite(os.path.join(dbg, f'ajuste_{k}.jpg'), ovl)
    prev = J.Mesh(dump); prev.V = Vg
    pim, _, _ = J.render_front(prev, out, eye_tex, brow_tex, 1024)
    cv2.imwrite(os.path.join(dbg, 'previa.jpg'), pim)
    tb = J.Mesh.to_blender
    np.savez_compressed(os.path.join(HERE, 'german_fit.npz'), offset=tb(disp_geo), skin=np.array('german_skin.jpg'),
                        beard_disp=tb(barba['disp']), beard_tone=barba['tone'], beard_cov=barba['cov'], beard_chin=barba['chin'], beard_ok=barba['ok'])
    print('máx. desplazamiento %.1f mm' % (np.abs(disp_geo).max() * 100), '· bigote y perilla: %d vértices' % (barba['cov'] > 0.05).sum(),
          '· escrito german_fit.npz y german_skin.jpg')


def mapas_perilla(mesh, Vg, dd, lm3, vis_front):
    """Bigote y perilla de Germán por vértice (dm, convención de MakeHuman): cov (dónde hay pelo), tone (0 oscuro … 1
    blanco: el bigote, gris; la perilla, casi blanca), chin (la perilla) y disp (cuánto se separa de la piel: poco, van
    recortados; la perilla baja unos milímetros de la barbilla)."""
    V = Vg; nV = len(V)
    N = R.vertex_normals(V, mesh.tris)
    sn, ul, ml, ll, ch = lm3(2), lm3(0), lm3(13), lm3(17), lm3(152)
    cr, cl = lm3(61), lm3(291)
    cx = 0.5 * (cr[0] + cl[0]); mw = 0.5 * abs(cl[0] - cr[0])
    X = np.abs(V[:, 0] - cx); y = V[:, 1]; z = V[:, 2]
    cara = dd['body_mask'] & ~dd['ears_mask'] & (z > ch[2] - 1.0)
    # bigote: de la base de la nariz al borde del labio de arriba (que baja hacia las comisuras)
    y_lab = ul[1] - (ul[1] - 0.5 * (cr[1] + cl[1])) * np.clip(X / mw, 0, 1.2) ** 2
    wm = sst(y_lab - 0.015, y_lab + 0.04, y) * sst(sn[1] - 0.005, sn[1] - 0.06, y) * sst(mw * 1.3, mw * 1.05, X)
    # perilla: de debajo del labio de abajo a debajo de la barbilla; se ensancha hacia abajo
    hw = mw * (0.34 + 0.62 * sst(ll[1] - 0.04, ch[1] + 0.18, y))
    wc = sst(ll[1] - 0.015, ll[1] - 0.09, y) * sst(hw * 1.2, hw * 0.85, X) * sst(ch[1] - 0.07, ch[1] - 0.01, y) * sst(ch[2] - 0.3, ch[2] - 0.12, z)
    dentro = (X < mw * 1.3) & (np.abs(y - ml[1]) < 0.16) & ~vis_front
    cov = np.clip(np.maximum(wm, wc), 0, 1) * cara * ~dentro
    tone = (wm * 0.4 + wc * 0.86) / np.maximum(wm + wc, 1e-6)
    down = np.array([0.0, -1.0, 0.0])
    disp = N * (wm * 0.012 + wc * 0.022)[:, None] + down * (wc * 0.02 * sst(ch[1] + 0.3, ch[1] + 0.02, y))[:, None]
    disp *= cov[:, None]
    e = np.concatenate([mesh.tris[:, [0, 1]], mesh.tris[:, [1, 2]], mesh.tris[:, [2, 0]]])
    for _ in range(4):
        acc = np.zeros_like(disp); cnt = np.zeros(nV)
        np.add.at(acc, e[:, 0], disp[e[:, 1]]); np.add.at(acc, e[:, 1], disp[e[:, 0]])
        np.add.at(cnt, e[:, 0], 1); np.add.at(cnt, e[:, 1], 1)
        disp = np.where((cnt > 0)[:, None], 0.5 * disp + 0.5 * acc / np.maximum(cnt, 1)[:, None], disp)
    disp *= (cov > 0.02)[:, None]
    return dict(cov=cov.astype(np.float32), tone=np.clip(tone, 0, 1).astype(np.float32), chin=(wc * cov).astype(np.float32), disp=disp,
                ok=cara & ~dentro)                                   # ok: piel que puede llevar barba (no la boca por dentro)


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], a[1])
