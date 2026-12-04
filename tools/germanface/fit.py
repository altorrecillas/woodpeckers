"""Cara de Germán a partir de sus fotos, con el mismo método que las de Juan y Ramón (las funciones de render,
correspondencias, cámaras, campo RBF y horneado salen de tools/juanface/fit.py).

  Fotos (en photos/, no se publican):
    A  german_a.jpg   primer plano muy nítido (con filtro de color y otra expresión de boca): detalle de ojos, cejas, nariz, piel y barba
    B  german_b.jpg   de frente, boca cerrada, foto real: manda en la boca y en el tono de piel
    C  german_c.jpg   de noche, con flash: solo forma (y rellenar lo poco que no ven las otras)
    D  german_d.jpg   en la pista, la cara pequeña: solo forma

  1. Correspondencias entre los 478 puntos de MediaPipe y la cabeza de MakeHuman (render frontal).
  2. Forma: las cuatro fotos a la vez, con más peso de las reales; la boca, de la neutra (B); los ojos, de A y B.
  3. Textura por prioridad: A (sin la boca, que tiene otra expresión), la boca de B, y B y C donde A no ve. A se iguala al
     tono de B (A lleva un filtro de color más saturado).
  4. Lo que no ve ninguna foto: la perilla canosa sigue un poco bajo la barbilla, y el cuero cabelludo y los lados
     llevan pelo gris pintado (bajo el pelo de MakeHuman, para que no asome piel entre mechones).

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py german_dump.npz . photos/german_a.jpg photos/german_b.jpg photos/german_c.jpg photos/german_d.jpg
Escribe german_fit.npz (desplazamientos) y german_skin.jpg (textura); en _debug/ quedan imágenes para revisar.
"""
import os, sys, json, subprocess, importlib.util
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
_spec = importlib.util.spec_from_file_location('juanfit', os.path.join(HERE, '..', 'juanface', 'fit.py'))
J = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(J)
R = J.R
FACE_OVAL, L_EYE, R_EYE, LIPS_OUT, LIPS_IN, CHEEKS = J.FACE_OVAL, J.L_EYE, J.R_EYE, J.LIPS_OUT, J.LIPS_IN, J.CHEEKS
smoothstep, poly_mask, lab_stats, color_transfer, pyr_blend = J.smoothstep, J.poly_mask, J.lab_stats, J.color_transfer, J.pyr_blend
Mesh, PhotoCam, landmarks_of, rbf_field, bake = J.Mesh, J.PhotoCam, J.landmarks_of, J.rbf_field, J.bake
JAW = [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234]


def texel_points(mesh, Vg, tri_sel, TW, TH):
    uvp = np.stack([mesh.tuv.reshape(-1, 2)[:, 0] * TW, (1 - mesh.tuv.reshape(-1, 2)[:, 1]) * TH], 1)
    utris = np.arange(len(uvp)).reshape(-1, 3)
    uids = R.raster_ids(uvp, np.zeros(len(uvp)), utris[tri_sel], TW, TH)
    ys, xs, k, bc = R.barycentric(uids, uvp, utris[tri_sel])
    tv = mesh.tris[tri_sel][k]
    return ys, xs, (Vg[tv] * bc[:, :, None]).sum(1), tv, bc


def strokes(shape, density, colors, seed, length=(4, 9), count_scale=1.0, ang_mu=np.pi / 2, ang_sd=0.55):
    """Pelos: trazos cortos con color propio y su cobertura (0..1)."""
    H, W = shape
    rng = np.random.default_rng(seed)
    n = int(density.sum() * 0.9 * count_scale)
    col = np.zeros((H, W, 3), np.float32); cov = np.zeros((H, W), np.float32)
    if n <= 0: return col, cov
    flat = density.ravel().astype(np.float64); p = flat / flat.sum()
    idx = rng.choice(flat.size, size=n, p=p); ys, xs = np.divmod(idx, W)
    ang = rng.normal(ang_mu, ang_sd, n); ln = rng.uniform(length[0], length[1], n)
    pick = colors[rng.integers(0, len(colors), n)]; inten = rng.uniform(0.55, 1.0, n)
    for x, y, a, l, c, it in zip(xs, ys, ang, ln, pick, inten):
        p0 = (int(x), int(y)); p1 = (int(x + np.cos(a) * l), int(y + np.sin(a) * l))
        cv2.line(col, p0, p1, tuple(float(v) for v in c), 1, cv2.LINE_AA)
        cv2.line(cov, p0, p1, float(it), 1, cv2.LINE_AA)
    return col, np.clip(cov, 0, 1)


def boca(cam, shape, grow=(1.18, 1.45), feather=0.025):
    lp = cam.P2[LIPS_OUT]; cc = lp.mean(0); fw = np.ptp(cam.P2[FACE_OVAL, 0])
    return poly_mask(shape, cc + (lp - cc) * grow, feather=fw * feather)


def main(dump, lmdir, photo_a, photo_b, photo_c, photo_d):
    mesh = Mesh(dump)
    dd = np.load(dump)
    MPFB = os.environ.get('MPFB_DATA', os.path.expanduser('~/.config/blender/4.5/mpfb/data'))
    skin = cv2.imread(mesh.skin_path)
    eye_tex = cv2.imread(os.path.join(MPFB, 'eyes/materials/brown_eye.png'))
    brow_tex = cv2.imread(os.path.join(MPFB, 'eyebrows/eyebrow009/eyebrow009.png'), cv2.IMREAD_UNCHANGED)
    dbg = os.path.join(HERE, '_debug'); os.makedirs(dbg, exist_ok=True)
    TH, TW = skin.shape[:2]

    # 1. correspondencias
    S = 1024
    img, P2, ids = J.render_front(mesh, skin, eye_tex, brow_tex, S)
    cv2.imwrite(os.path.join(lmdir, '_mh_render.png'), img)
    subprocess.run(['node', 'lm.mjs', '_mh_render.json', '_mh_render.png'], cwd=lmdir, check=True, stdout=subprocess.DEVNULL)
    rl = json.load(open(os.path.join(lmdir, '_mh_render.json')))['_mh_render.png']
    assert rl['faces'], 'MediaPipe no ha encontrado la cara en el render de MakeHuman'
    corr = J.correspondences(mesh, P2, ids, rl['faces'][0]['lm'], S)
    idx = np.array([i for i, c in enumerate(corr) if c is not None and i < 468])
    print('correspondencias:', len(idx), 'de 468')

    # 2. cámaras y forma
    lmj = json.load(open(os.path.join(lmdir, 'photos.json')))
    camA, camB, camC, camD = (PhotoCam(lmj, p) for p in (photo_a, photo_b, photo_c, photo_d))
    cams = ((camA, 'nítida'), (camB, 'neutra'), (camC, 'noche'), (camD, 'pista'))
    V = mesh.V.copy()
    for cam, name in cams:
        e = cam.solve(landmarks_of(corr, V, idx), idx, search_f=True)
        print(f'cámara {name}: f={cam.f:.0f}px  error {e:.2f}px  dist {cam.tv[2][0]:.0f} cm')
    k_of = lambda S_: np.array([k for k, i in enumerate(idx) if i in S_])
    lips = k_of(set(LIPS_OUT) | set(LIPS_IN)); eyes = k_of(set(L_EYE) | set(R_EYE)); oval = k_of(set(FACE_OVAL))
    ry = np.array(rl['faces'][0]['lm'])[:, 1]
    lower = np.array([k for k, i in enumerate(idx) if ry[i] > ry[2] and i not in FACE_OVAL])
    disp_geo = np.zeros_like(V)
    for it in range(2):
        Vc = V + disp_geo; Lm = landmarks_of(corr, Vc, idx)
        Ds = []
        for cam, _ in cams: cam.solve(Lm, idx); Ds.append(cam.residual_disp(Lm, idx))
        DA, DB, DC, DD = Ds
        D = 0.32 * DA + 0.36 * DB + 0.2 * DC + 0.12 * DD
        D[lower] = 0.12 * DA[lower] + 0.5 * DB[lower] + 0.24 * DC[lower] + 0.14 * DD[lower]   # en A, la otra expresión de la boca cambia boca y mejillas
        D[lips] = DB[lips]
        D[eyes] = 0.5 * DA[eyes] + 0.5 * DB[eyes]
        D[oval] *= 0.8
        nrm = np.linalg.norm(D, axis=1, keepdims=True)
        D = D * np.minimum(1, 0.12 / np.maximum(nrm, 1e-9))
        disp_geo += rbf_field(Vc, Lm, D * 0.9)
        Lm2 = landmarks_of(corr, V + disp_geo, idx)
        print(f'pasada {it + 1}: error ' + ', '.join(f'{n} {c.solve(Lm2, idx):.2f}px' for c, n in cams))
    Vg = V + disp_geo
    LmG = landmarks_of(corr, Vg, idx)
    fields = {}
    for cam, key in ((camA, 'A'), (camB, 'B'), (camC, 'C')):
        cam.solve(LmG, idx); cam._face_c = LmG.mean(0)
        fields[key] = Vg + rbf_field(Vg, LmG, cam.residual_disp(LmG, idx))

    # 3. horneado
    imgA, imgB, imgC = (cv2.imread(os.path.join(lmdir, p)) for p in (photo_a, photo_b, photo_c))
    fwA = np.ptp(camA.P2[FACE_OVAL, 0])
    texA, wA, _ = bake(mesh, fields['A'], imgA, camA, skin.shape, valid_px=1 - boca(camA, imgA.shape, (1.06, 1.12), 0.015))   # de A, todo menos los labios: su bigote y su perilla son los nítidos
    texBm, wBm, _ = bake(mesh, fields['B'], imgB, camB, skin.shape, valid_px=boca(camB, imgB.shape, (1.1, 1.22), 0.02))        # de B, solo los labios (en A tienen otra expresión)
    texB, wB, _ = bake(mesh, fields['B'], imgB, camB, skin.shape)
    texC, wC, _ = bake(mesh, fields['C'], imgC, camC, skin.shape, valid_px=1 - boca(camC, imgC.shape, (1.4, 2.0)))
    # tono: A (con filtro, más saturada) hacia el tono de B, medido donde las dos ven bien la piel
    def stats(t, m): t8 = np.clip(t, 0, 255).astype(np.uint8); return lab_stats(t8, m)
    ovAB = ((wA > 0.7) & (wB > 0.7)).astype(np.float32)
    print('zona común A-B:', int(ovAB.sum()), 'texeles')
    texA = color_transfer(np.clip(texA, 0, 255).astype(np.uint8), stats(texA, ovAB), stats(texB, ovAB), amount=(0.55, 0.75, 0.75)).astype(np.float32)
    def igualar(tX, wX):
        ov = ((wX > 0.6) & (wA > 0.6)).astype(np.float32)
        if ov.sum() < 300: return tX
        t8 = np.clip(tX, 0, 255).astype(np.uint8)
        return color_transfer(t8, lab_stats(t8, ov), stats(texA, ov), amount=(1.0, 1.0, 1.0)).astype(np.float32)
    texB = igualar(texB, wB); texBm = igualar(texBm, wBm); texC = igualar(texC, wC)
    m = np.clip(wBm * 1.15, 0, 1)
    a = wA * (1 - m)
    bm = m
    b = wB * np.clip(1 - a - bm, 0, 1)
    c = wC * np.clip(1 - a - bm - b, 0, 1) * 0.35
    tot = a + bm + b + c
    face_tex = np.zeros_like(texA); ok = tot > 1e-4
    face_tex[ok] = (texA[ok] * a[ok, None] + texBm[ok] * bm[ok, None] + texB[ok] * b[ok, None] + texC[ok] * c[ok, None]) / tot[ok, None]
    wface = np.clip(tot, 0, 1)
    cv2.imwrite(os.path.join(dbg, 'pesos.jpg'), np.dstack([c, b + bm, a]) * 255)

    # 4a. piel base al tono de su cara
    base_mask = (wA > 0.95).astype(np.float32)
    base2 = color_transfer(skin, lab_stats(skin, base_mask), stats(face_tex, base_mask), amount=(0.85, 0.9, 0.9)).astype(np.float32)

    # 4b. colores: barba (perilla) de A y pelo de B (encima de la frente)
    P = camA.P2
    lip_b = P[[146, 91, 181, 84, 17, 314, 405, 321, 375]]
    chin_c = P[[172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397]]
    reg = poly_mask(imgA.shape, np.concatenate([lip_b + [0, fwA * 0.05], chin_c[::-1] - [0, fwA * 0.02]])) > 0.5
    def grises(px, minL, n_min, fallback):
        # pelo canoso: píxeles claros y poco saturados (la piel tiene mucho más croma)
        lab = cv2.cvtColor(px[None].astype(np.uint8), cv2.COLOR_BGR2LAB)[0].astype(np.float32)
        cro = np.hypot(lab[:, 1] - 128, lab[:, 2] - 128)
        sel = px[(cro < 11) & (lab[:, 0] > minL)]
        return sel if len(sel) >= n_min else np.array([fallback], np.float32).repeat(n_min, 0)
    barba = grises(imgA[reg].astype(np.float32), 120, 60, (196, 198, 204))
    PB = camB.P2; fwB = np.ptp(PB[FACE_OVAL, 0])
    x0, x1 = PB[[103, 332], 0].min(), PB[[103, 332], 0].max(); ytop = PB[10, 1]
    hp = imgB[int(max(0, ytop - fwB * 0.55)):int(max(1, ytop - fwB * 0.05)), int(x0):int(x1)].reshape(-1, 3).astype(np.float32)
    pelo = grises(hp, 110, 60, (172, 174, 180))
    pal_b = barba[np.random.default_rng(1).integers(0, len(barba), 3000)]
    pal_p = pelo[np.random.default_rng(2).integers(0, len(pelo), 3000)]
    print('perilla BGR', barba.mean(0).round(0), '· pelo BGR', pelo.mean(0).round(0))

    # 4c. zonas en la malla: bajo la barbilla (perilla) y cuero cabelludo, lados y nuca (pelo gris)
    jaw = [i for i in JAW if corr[i] is not None]
    Jl = landmarks_of(corr, Vg, jaw)
    seg = np.concatenate([np.linspace(Jl[k], Jl[k + 1], 12, endpoint=False) for k in range(len(Jl) - 1)] + [Jl[-1:]])
    s_par = np.linspace(0, 1, len(seg))
    top_y = LmG[[k for k, i in enumerate(idx) if i == 10]][0, 1]
    head_tris = np.where(Vg[mesh.tris].mean(1)[:, 1] > top_y - 3.4)[0]
    ys, xs, Pt, tv, bc = texel_points(mesh, Vg, head_tris, TW, TH)
    from scipy.spatial import cKDTree
    dist, nn = cKDTree(seg).query(Pt)
    Q = seg[nn]; s = s_par[nn]
    depth = 0.15 * np.exp(-((2 * s - 1) / 0.26) ** 2)                # dm: perilla, solo bajo la barbilla (1,5 cm), no por la mandíbula
    below = Pt[:, 1] < Q[:, 1] + 0.05
    ears = dd['ears_mask'][tv].any(1)
    chin = np.zeros((TH, TW), np.float32); chin[ys, xs] = (1 - smoothstep(0.45 * depth, depth + 1e-6, dist)) * below * ~ears * (depth > 0.045)
    chin = cv2.GaussianBlur(chin, (0, 0), 3) * (1 - np.clip(wface * 1.4 - 0.3, 0, 1))
    scalp_v = dd['scalp_mask'][tv].any(1).astype(np.float32)
    ear_top = Vg[dd['ears_mask'], 1].max(); ear_bot = Vg[dd['ears_mask'], 1].min(); ear_back = Vg[dd['ears_mask'], 2].min()
    face_front_z = LmG[:, 2].max()
    ear_mid = 0.5 * (ear_top + ear_bot); ear_front = Vg[dd['ears_mask'], 2].max()
    detras = 1 - smoothstep(ear_back, ear_front, Pt[:, 2])                                       # 1 detrás de la oreja, 0 delante
    bajo = ear_mid + 0.05 + (ear_bot - 0.08 - ear_mid - 0.05) * detras                         # patilla hasta media oreja; detrás, hasta abajo
    lados = smoothstep(bajo - 0.08, bajo + 0.08, Pt[:, 1]) * (1 - smoothstep(face_front_z - 1.05, face_front_z - 0.75, Pt[:, 2]))
    nuca = smoothstep(ear_bot - 0.22, ear_bot + 0.02, Pt[:, 1]) * (1 - smoothstep(ear_back - 0.1, ear_back + 0.25, Pt[:, 2]))
    arriba = smoothstep(top_y - 0.1, top_y + 0.25, Pt[:, 1])                                    # por encima de la frente
    pelo_v = np.clip(np.maximum.reduce([scalp_v, lados, nuca, arriba]), 0, 1) * ~ears
    pelo_m = np.zeros((TH, TW), np.float32); pelo_m[ys, xs] = pelo_v
    pelo_m = cv2.GaussianBlur(pelo_m, (0, 0), 4) * (1 - np.clip(wface * 1.6 - 0.4, 0, 1))

    # pintar
    out = base2.copy()
    k = (chin * 0.55)[..., None]; out = out * (1 - k) + barba.mean(0) * k
    cb, vb = strokes((TH, TW), chin * 0.8, pal_b, seed=11, length=(3, 7), count_scale=1.2)
    out = out * (1 - vb[..., None] * 0.8) + cb * vb[..., None] * 0.8
    k = (pelo_m * 0.78)[..., None]; out = out * (1 - k) + pelo.mean(0) * k
    cp, vp = strokes((TH, TW), pelo_m * 0.9, pal_p, seed=23, length=(3, 8), count_scale=1.3, ang_mu=-np.pi / 2, ang_sd=0.9)
    out = out * (1 - vp[..., None] * 0.7) + cp * vp[..., None] * 0.7
    cv2.imwrite(os.path.join(dbg, 'zonas.jpg'), np.dstack([pelo_m * 255, chin * 255, wface * 160]))

    # 5. la cara encima
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    out = np.clip(pyr_blend(face_tex, out, wsoft, levels=5), 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(HERE, 'german_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
    ysx = np.argwhere(wface > 0.1); y0, x0_ = ysx.min(0); y1, x1_ = ysx.max(0)
    cv2.imwrite(os.path.join(dbg, 'face_tex.jpg'), out[max(0, y0 - 60):y1 + 120, max(0, x0_ - 60):x1_ + 60])
    for cam, key, im_ in ((camA, 'A', imgA), (camB, 'B', imgB), (camC, 'C', imgC)):
        ov = im_.copy(); px, _ = cam.project(landmarks_of(corr, fields[key], idx))
        for (x, y) in px.astype(int): cv2.circle(ov, (x, y), 2, (0, 255, 0), -1)
        for (x, y) in cam.P2[idx].astype(int): cv2.circle(ov, (x, y), 1, (0, 0, 255), -1)
        cv2.imwrite(os.path.join(dbg, f'ajuste_{key}.jpg'), ov)
    np.savez_compressed(os.path.join(HERE, 'german_fit.npz'), offset=Mesh.to_blender(disp_geo), skin=np.array('german_skin.jpg'))
    print('máx. desplazamiento %.1f mm' % (np.abs(disp_geo).max() * 100), '· escrito german_fit.npz y german_skin.jpg')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(*a[:6])
