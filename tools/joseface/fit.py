"""Cara de José a partir de sus fotos, con el mismo método que las de Juan, Ramón y Germán (las funciones de render,
correspondencias, cámaras, campo RBF y horneado salen de tools/juanface/fit.py).

  Fotos (en photos/, no se publican):
    A  jose_a.jpg   de pie en la pista, girado un poco: la mejor resolución; manda en la textura del lado que ve
    B  jose_b.jpg   sentado, de frente (pequeña): forma y el otro lado de la cara

  1. Correspondencias entre los 478 puntos de MediaPipe y la cabeza de MakeHuman (render frontal).
  2. Forma: las dos fotos a la vez; el contorno, solo en parte (lo ensancha la barba). En las dos fotos habla, así que
     para la forma se cierra la boca (los puntos de debajo de los labios suben lo que se abre el hueco).
  3. Las gafas se borran de las fotos antes de hornear (en el juego lleva unas en 3D): se proyecta dónde caen los aros,
     el puente y las varillas con la cámara de cada foto, se marcan los píxeles oscuros de esa franja y se rellenan.
     Tampoco se hornea la gorra (lo que hay por encima de la frente).
  4. Textura por prioridad: A, y B donde A no ve (igualada de color a A).
  5. Lo que no ve ninguna foto: la barba sigue bajo la mandíbula pelo a pelo (con los colores de su barba) y los lados y
     la nuca llevan pelo corto canoso (sin tocar las orejas); arriba, bajo la gorra, piel.
  6. Detalle: la barba se oscurece y pierde algo de rosa (en las fotos, pequeñas, se mezcla con la piel), pelos sueltos
     encima (con su propio color) y poros de la piel base en el resto de la cara, porque las fotos quedan blandas.
  7. Volumen de la barba: la piel de debajo se empuja hacia fuera (7 mm en la barbilla, menos hacia las patillas y
     bajo la mandíbula), sin tocar labios ni orejas.

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py jose_dump.npz . photos/jose_a.jpg photos/jose_b.jpg
Escribe jose_fit.npz (desplazamientos) y jose_skin.jpg (textura); en _debug/ quedan imágenes para revisar.
"""
import os, sys, json, subprocess, importlib.util
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
_spec = importlib.util.spec_from_file_location('juanfit', os.path.join(HERE, '..', 'juanface', 'fit.py'))
J = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(J)
R = J.R
FACE_OVAL, L_EYE, R_EYE, LIPS_OUT, LIPS_IN = J.FACE_OVAL, J.L_EYE, J.R_EYE, J.LIPS_OUT, J.LIPS_IN
smoothstep, poly_mask, lab_stats, color_transfer, pyr_blend = J.smoothstep, J.poly_mask, J.lab_stats, J.color_transfer, J.pyr_blend
Mesh, PhotoCam, landmarks_of, rbf_field, bake = J.Mesh, J.PhotoCam, J.landmarks_of, J.rbf_field, J.bake
JAW = [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234]
FOREHEAD = [54, 103, 67, 109, 10, 338, 297, 332, 284]
# gafas (como las de tools/mkchars.py, en dm): lente de 5 × 3,2 cm a 1,2 cm por delante de los ojos
LENS_W, LENS_H, LENS_D = 0.5, 0.32, 0.12


def texel_points(mesh, Vg, tri_sel, TW, TH):
    uvp = np.stack([mesh.tuv.reshape(-1, 2)[:, 0] * TW, (1 - mesh.tuv.reshape(-1, 2)[:, 1]) * TH], 1)
    utris = np.arange(len(uvp)).reshape(-1, 3)
    uids = R.raster_ids(uvp, np.zeros(len(uvp)), utris[tri_sel], TW, TH)
    ys, xs, k, bc = R.barycentric(uids, uvp, utris[tri_sel])
    tv = mesh.tris[tri_sel][k]
    return ys, xs, (Vg[tv] * bc[:, :, None]).sum(1), tv, bc


def strokes(shape, density, colors, seed, length=(4, 9), count_scale=1.0, ang_mu=np.pi / 2, ang_sd=0.55, local=None, jitter=(0.75, 1.25)):
    """Pelos: trazos cortos y su cobertura. Con local (imagen), cada pelo toma el color de la textura donde nace,
    más claro u oscuro (sal y pimienta); si no, un color de la paleta."""
    H, W = shape
    rng = np.random.default_rng(seed)
    n = int(density.sum() * 0.9 * count_scale)
    col = np.zeros((H, W, 3), np.float32); cov = np.zeros((H, W), np.float32)
    if n <= 0: return col, cov
    flat = density.ravel().astype(np.float64); p = flat / flat.sum()
    idx = rng.choice(flat.size, size=n, p=p); ys, xs = np.divmod(idx, W)
    ang = rng.normal(ang_mu, ang_sd, n); ln = rng.uniform(length[0], length[1], n); inten = rng.uniform(0.55, 1.0, n)
    if local is not None: pick = local[ys, xs] * rng.uniform(jitter[0], jitter[1], n)[:, None]
    else: pick = colors[rng.integers(0, len(colors), n)]
    for x, y, a, l, c, it in zip(xs, ys, ang, ln, pick, inten):
        p0 = (int(x), int(y)); p1 = (int(x + np.cos(a) * l), int(y + np.sin(a) * l))
        cv2.line(col, p0, p1, tuple(float(v) for v in np.clip(c, 0, 255)), 1, cv2.LINE_AA)
        cv2.line(cov, p0, p1, float(it), 1, cv2.LINE_AA)
    return col, np.clip(cov, 0, 1)


def glasses_band(cam, corr, Vg, shape):
    """Franja donde caen las gafas en la foto: aros (rectángulos redondeados delante de cada ojo), puente y varillas,
    proyectados con la cámara de la foto. Es holgada: luego solo se borra lo oscuro de dentro."""
    band = np.zeros(shape[:2], np.float32); area = np.zeros(shape[:2], np.uint8)
    P = lambda X: cam.project(np.asarray(X, np.float64))[0]
    t = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    sq = lambda a, n=4.5: np.sign(a) * np.abs(a) ** (2 / n)
    fw = np.ptp(cam.P2[FACE_OVAL, 0])
    hinges, inners = [], []
    for EYE in (L_EYE, R_EYE):
        ids = [i for i in EYE if corr[i] is not None]
        e = landmarks_of(corr, Vg, ids)
        c = e.mean(0) + np.array([0, 0.015, LENS_D])
        side = np.sign(c[0])
        def ring(grow):
            x = (LENS_W / 2 + grow) * sq(np.cos(t)); y = (LENS_H / 2 + grow) * sq(np.sin(t))
            return P(np.stack([c[0] + x, c[1] + y, np.full_like(x, c[2])], 1))
        outer = ring(0.075); inner = ring(-0.035)
        cv2.fillPoly(area, [ring(0.065).astype(np.int32)], 1)
        m = np.zeros(shape[:2], np.uint8)
        cv2.fillPoly(m, [outer.astype(np.int32)], 1); cv2.fillPoly(m, [inner.astype(np.int32)], 0)
        band = np.maximum(band, m.astype(np.float32))
        hinges.append(np.array([c[0] + side * LENS_W / 2, c[1] + LENS_H * 0.3, c[2]]))
        inners.append(np.array([c[0] - side * LENS_W / 2, c[1] + LENS_H * 0.25, c[2]]))
    th = max(3, int(fw * 0.045))
    br = P(np.array(inners)).astype(np.int32)
    cv2.line(band, tuple(br[0]), tuple(br[1]), 1.0, th); cv2.line(area, tuple(br[0]), tuple(br[1]), 1, th)
    # varillas: de la bisagra hacia la oreja, a la misma altura (solo se ven en la foto girada)
    for hg in hinges:
        for ear in (hg + np.array([0, -0.05, -0.95]), hg + np.array([0, 0.08, -0.95])):
            pts = P(np.array([hg + (ear - hg) * u for u in np.linspace(0, 1, 12)])).astype(np.int32)
            cv2.polylines(band, [pts], False, 1.0, th * 2)
    return band, cv2.GaussianBlur(area.astype(np.float32), (0, 0), max(1.0, fw * 0.015))


def sin_gafas(img, band, area, cam, name, dbg):
    """Borra las gafas: píxeles de la franja más oscuros que la piel de alrededor, un poco ensanchados, y se rellenan."""
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32); L = lab[..., 0]
    fw = np.ptp(cam.P2[FACE_OVAL, 0])
    cheek = poly_mask(img.shape, cam.P2[[50, 101, 36, 205, 187, 123, 116, 117, 118]]) + poly_mask(img.shape, cam.P2[[280, 330, 266, 425, 411, 352, 345, 346, 347]])
    ref = np.median(L[cheek > 0.5]) if (cheek > 0.5).sum() > 20 else np.percentile(L[band > 0], 70)
    dark = (L < ref - 22) & (band > 0)
    k = max(1, int(round(fw * 0.012)))
    mask = cv2.dilate(dark.astype(np.uint8), np.ones((2 * k + 1, 2 * k + 1), np.uint8)) | (area > 0.3).astype(np.uint8)
    out = cv2.inpaint(img, mask, max(3, int(fw * 0.03)), cv2.INPAINT_TELEA)
    dbg_im = img.copy(); dbg_im[band > 0] = (dbg_im[band > 0] * 0.6 + np.array([0, 90, 0]) * 0.4).astype(np.uint8); dbg_im[mask > 0] = (0, 0, 255)
    cv2.imwrite(os.path.join(dbg, f'gafas_{name}.jpg'), np.concatenate([dbg_im, out], 1))
    print(f'gafas {name}: piel L={ref:.0f}, {int(mask.sum())} píxeles borrados')
    return out


def main(dump, lmdir, photo_a, photo_b):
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
    camA, camB = PhotoCam(lmj, photo_a), PhotoCam(lmj, photo_b)
    cams = ((camA, 'de pie'), (camB, 'sentado'))
    V = mesh.V.copy()
    for cam, name in cams:
        e = cam.solve(landmarks_of(corr, V, idx), idx, search_f=True)
        print(f'cámara {name}: f={cam.f:.0f}px  error {e:.2f}px  dist {cam.tv[2][0]:.0f} cm')
    # en las dos fotos tiene la boca entreabierta: para la forma se «cierra» (lo que queda por debajo de la boca sube lo que
    # mide el hueco entre los labios; la barbilla entera, las esquinas de la mandíbula menos). Para hornear, los puntos reales.
    P2_real = {}
    for cam, name in cams:
        P2_real[name] = cam.P2.copy()
        gap = cam.P2[14, 1] - cam.P2[13, 1]
        if gap > 0:
            yc = cam.P2[[13, 14], 1].mean(); xc = cam.P2[[13, 14], 0].mean(); fw = np.ptp(cam.P2[FACE_OVAL, 0])
            low = cam.P2[:, 1] > yc
            w = np.clip(1 - np.abs(cam.P2[:, 0] - xc) / (0.75 * fw), 0.25, 1)
            cam.P2[low, 1] -= gap * w[low]
            print(f'boca {name}: se cierra {gap:.1f} px')
    k_of = lambda S_: np.array([k for k, i in enumerate(idx) if i in S_])
    oval = k_of(set(FACE_OVAL)); lips = k_of(set(LIPS_OUT) | set(LIPS_IN)); lips_o = k_of(set(LIPS_OUT))
    disp_geo = np.zeros_like(V)
    for it in range(2):
        Vc = V + disp_geo; Lm = landmarks_of(corr, Vc, idx)
        Ds = []
        for cam, _ in cams: cam.solve(Lm, idx); Ds.append(cam.residual_disp(Lm, idx))
        DA, DB = Ds
        D = 0.58 * DA + 0.42 * DB
        D[oval] *= 0.55                                            # el contorno lo ensancha la barba: solo en parte
        nrm = np.linalg.norm(D, axis=1, keepdims=True)
        D = D * np.minimum(1, 0.12 / np.maximum(nrm, 1e-9))
        disp_geo += rbf_field(Vc, Lm, D * 0.9)
        Lm2 = landmarks_of(corr, V + disp_geo, idx)
        print(f'pasada {it + 1}: error ' + ', '.join(f'{n} {c.solve(Lm2, idx):.2f}px' for c, n in cams))
    Vg = V + disp_geo
    LmG = landmarks_of(corr, Vg, idx)
    for cam, name in cams: cam.P2 = P2_real[name]
    L3 = lambda X, i: landmarks_of(corr, X, [i])[0]
    print('labios 13-14: base %.1f mm, ajustada %.1f mm' % (np.linalg.norm(L3(V, 13) - L3(V, 14)) * 100, np.linalg.norm(L3(Vg, 13) - L3(Vg, 14)) * 100))
    fields = {}
    for cam, key in ((camA, 'A'), (camB, 'B')):
        cam.solve(LmG, idx); cam._face_c = LmG.mean(0)
        fields[key] = Vg + rbf_field(Vg, LmG, cam.residual_disp(LmG, idx))

    # 3. fotos sin gafas y sin gorra
    imgA0, imgB0 = (cv2.imread(os.path.join(lmdir, p)) for p in (photo_a, photo_b))
    bandA, areaA = glasses_band(camA, corr, fields['A'], imgA0.shape); bandB, areaB = glasses_band(camB, corr, fields['B'], imgB0.shape)
    imgA = sin_gafas(imgA0, bandA, areaA, camA, 'A', dbg)            # quita las varillas y lo que asome de la montura
    imgB = sin_gafas(imgB0, bandB, areaB, camB, 'B', dbg)
    def bajo_la_gorra(img_, cam, drop):
        fw = np.ptp(cam.P2[FACE_OVAL, 0]); top = cam.P2[FOREHEAD]
        xs = np.arange(img_.shape[1]); ycut = np.interp(xs, top[:, 0], top[:, 1]) + drop * fw
        m = (np.arange(img_.shape[0])[:, None] > ycut[None, :]).astype(np.float32)
        return cv2.GaussianBlur(m, (0, 0), max(1.0, fw * 0.02))
    # dentro de las gafas no se hornea nada (reflejos del cristal): ahí queda la piel base con sus párpados, a su tono
    def boca(cam, shape, grow):
        lp = cam.P2[LIPS_OUT]; cc = lp.mean(0); fw = np.ptp(cam.P2[FACE_OVAL, 0])
        return poly_mask(shape, cc + (lp - cc) * grow, feather=fw * 0.02)
    vA = bajo_la_gorra(imgA, camA, 0.06) * (1 - areaA) * (1 - boca(camA, imgA.shape, (1.06, 1.12)))   # en las dos entreabre la boca:
    vB = bajo_la_gorra(imgB, camB, 0.1) * (1 - areaB) * (1 - boca(camB, imgB.shape, (1.06, 1.12)))    # los labios, de la piel base
    for nm, im_, v_ in (('A', imgA, vA), ('B', imgB, vB)):
        cv2.imwrite(os.path.join(dbg, f'valido_{nm}.jpg'), (im_ * (0.35 + 0.65 * v_[..., None])).astype(np.uint8))

    # 4. horneado: A primero, B donde A no ve (igualada de color a A en lo que ven las dos)
    texA, wA, _ = bake(mesh, fields['A'], imgA, camA, skin.shape, valid_px=vA)
    texB, wB, _ = bake(mesh, fields['B'], imgB, camB, skin.shape, valid_px=vB)
    ov = ((wA > 0.6) & (wB > 0.6)).astype(np.float32)
    print('zona común A-B:', int(ov.sum()), 'texeles')
    t8 = np.clip(texB, 0, 255).astype(np.uint8)
    stA, stB = lab_stats(np.clip(texA, 0, 255).astype(np.uint8), ov), lab_stats(t8, ov)
    texB = color_transfer(t8, stB, stA, amount=(1.0, 1.0, 1.0)).astype(np.float32)
    a = wA; b = wB * np.clip(1 - a, 0, 1)
    tot = a + b
    face_tex = np.zeros_like(texA); ok = tot > 1e-4
    face_tex[ok] = (texA[ok] * a[ok, None] + texB[ok] * b[ok, None]) / tot[ok, None]
    wface = np.clip(tot, 0, 1)
    cv2.imwrite(os.path.join(dbg, 'pesos.jpg'), np.dstack([np.zeros_like(a), b, a]) * 255)

    # 5a. piel base al tono de su cara (medido en la frente y los pómulos, sin barba)
    sk = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    chroma = np.hypot(sk[..., 1] - 128, sk[..., 2] - 128)
    base_mask = ((wface > 0.9) & (chroma > 12) & (sk[..., 0] > np.percentile(sk[..., 0][wface > 0.9], 40))).astype(np.float32)
    base2 = color_transfer(skin, lab_stats(skin, base_mask), lab_stats(np.clip(face_tex, 0, 255).astype(np.uint8), base_mask), amount=(0.85, 0.9, 0.9)).astype(np.float32)

    # 5b. colores de su barba (de la foto A: mejillas bajas, barbilla y bigote)
    P = camA.P2; fwA = np.ptp(P[FACE_OVAL, 0])
    reg = poly_mask(imgA.shape, P[[132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 410, 322, 391, 393, 164, 167, 165, 92, 186]]) > 0.5
    reg &= ~(poly_mask(imgA.shape, P[LIPS_OUT]) > 0.3)
    pix = imgA[reg].astype(np.float32)
    labp = cv2.cvtColor(pix[None].astype(np.uint8), cv2.COLOR_BGR2LAB)[0].astype(np.float32)
    crp = np.hypot(labp[:, 1] - 128, labp[:, 2] - 128)
    hairpix = pix[crp < np.percentile(crp, 60)]                   # sin la piel que asoma (más color)
    beard_mean = hairpix.mean(0)
    pal = hairpix[np.random.default_rng(1).integers(0, len(hairpix), 4000)]
    print('barba: color medio BGR', beard_mean.round(0), '· oscuro', np.percentile(hairpix, 15, axis=0).round(0), '· claro', np.percentile(hairpix, 90, axis=0).round(0))

    # 5c. zonas en la malla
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
    depth = 0.34 * (1 - 0.6 * np.abs(2 * s - 1) ** 1.6)          # barba bajo la mandíbula: 3,4 cm bajo la barbilla
    below = Pt[:, 1] < Q[:, 1] + 0.06
    front = Pt[:, 2] > Q[:, 2] - 0.55
    ears = dd['ears_mask'][tv].any(1)
    nb = np.zeros((TH, TW), np.float32); nb[ys, xs] = (1 - smoothstep(0.55 * depth, depth, dist)) * below * front * ~ears
    neck_beard = cv2.GaussianBlur(nb, (0, 0), 3) * (1 - np.clip(wface * 1.4 - 0.3, 0, 1))
    # barba en la cara (para los pelos de detalle): por debajo de la línea de la patilla a la aleta de la nariz
    lm3 = lambda i: LmG[[k for k, j in enumerate(idx) if j == i]][0]
    y_sub, z_sub = lm3(2)[1], lm3(2)[2]
    ear_top = Vg[dd['ears_mask'], 1].max(); ear_bot = Vg[dd['ears_mask'], 1].min()
    ear_back = Vg[dd['ears_mask'], 2].min(); ear_front = Vg[dd['ears_mask'], 2].max()
    ear_mid = 0.5 * (ear_top + ear_bot)
    zl = np.clip((Pt[:, 2] - ear_front) / max(z_sub - ear_front, 1e-3), 0, 1)
    y_line = (ear_mid + 0.1) + (y_sub + 0.02 - ear_mid - 0.1) * zl     # de media oreja (patilla) a la base de la nariz
    lips_c = LmG[[k for k, i in enumerate(idx) if i in LIPS_OUT]]
    in_lips = (np.abs(Pt[:, 0] - lips_c[:, 0].mean()) < np.ptp(lips_c[:, 0]) * 0.47) & (np.abs(Pt[:, 1] - lips_c[:, 1].mean()) < np.ptp(lips_c[:, 1]) * 0.42) & (Pt[:, 2] > lips_c[:, 2].min() - 0.15)
    bf = np.zeros((TH, TW), np.float32); bf[ys, xs] = (Pt[:, 1] < y_line) * (Pt[:, 2] > ear_front - 0.05) * ~ears * ~in_lips
    beard_face = cv2.GaussianBlur(bf, (0, 0), 3)
    # pelo corto canoso en los lados (patilla hasta media oreja) y la nuca; arriba, bajo la gorra, piel
    face_front_z = LmG[:, 2].max()
    detras = 1 - smoothstep(ear_back, ear_front, Pt[:, 2])
    bajo = ear_mid + 0.05 + (ear_bot - 0.08 - ear_mid - 0.05) * detras
    t_side = smoothstep(bajo - 0.08, bajo + 0.08, Pt[:, 1]) * (1 - smoothstep(ear_top + 0.45, ear_top + 0.7, Pt[:, 1]))
    behind = 1 - smoothstep(face_front_z - 1.05, face_front_z - 0.75, Pt[:, 2])
    nape = smoothstep(ear_bot - 0.22, ear_bot + 0.02, Pt[:, 1]) * (1 - smoothstep(ear_top + 0.45, ear_top + 0.7, Pt[:, 1])) * (1 - smoothstep(ear_back - 0.1, ear_back + 0.25, Pt[:, 2]))
    sv = np.clip(np.maximum(t_side * behind, nape), 0, 1) * ~ears
    shave = np.zeros((TH, TW), np.float32); shave[ys, xs] = sv
    shave = cv2.GaussianBlur(shave, (0, 0), 4) * (1 - np.clip(wface * 1.6 - 0.4, 0, 1))

    # pintar lo que no ven las fotos
    out = base2.copy()
    k = (neck_beard * 0.78)[..., None]; out = out * (1 - k) + beard_mean * k
    k = (shave * 0.62)[..., None]; out = out * (1 - k) + (beard_mean * 0.95 + 22) * k
    cb, vb = strokes((TH, TW), neck_beard * 0.9, pal, seed=11, length=(4, 10), count_scale=1.5)
    out = out * (1 - vb[..., None] * 0.9) + cb * vb[..., None] * 0.9
    cs, vs = strokes((TH, TW), shave * 0.7, pal * 1.1 + 25, seed=17, length=(2, 5), count_scale=1.4, ang_sd=0.9)
    out = out * (1 - vs[..., None] * 0.6) + cs * vs[..., None] * 0.6
    cv2.imwrite(os.path.join(dbg, 'zonas.jpg'), np.dstack([shave * 255, neck_beard * 255 + beard_face * 120, wface * 160]))

    # 6. huecos de la cara sin foto (gafas, labios): piel base con el color de alrededor (la diferencia foto - base se
    #    extiende hacia dentro del hueco), así conserva párpados y labios de la base pero al tono de su cara
    have = (wface > 0.8).astype(np.float32)
    closed = cv2.morphologyEx((wface > 0.5).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (91, 91)))
    holes = cv2.GaussianBlur(np.clip(closed.astype(np.float32) - (wface > 0.5), 0, 1), (0, 0), 6)
    Dd = (face_tex - base2) * have[..., None]
    num = cv2.GaussianBlur(Dd, (0, 0), 14); den = cv2.GaussianBlur(have, (0, 0), 14)[..., None]
    fill = base2 + num / np.maximum(den, 1e-3) * (den > 0.02)
    hk = np.clip(holes * 1.5, 0, 1)[..., None]
    out = out * (1 - hk) + fill * hk
    cv2.imwrite(os.path.join(dbg, 'huecos.jpg'), holes * 255)
    # la cara encima; pelos sueltos sobre la barba de la foto y poros de la piel base en el resto
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    out = pyr_blend(face_tex, out, wsoft, levels=5)
    hp = base2 - cv2.GaussianBlur(base2, (0, 0), 3)
    out = out + hp * (wface * (1 - beard_face) * 0.75)[..., None]
    # barba más tupida: en la foto (pequeña) se mezcla con la piel; se oscurece y se le quita el rosa, conservando dónde es
    # oscura (mejillas, bigote) y dónde canosa (barbilla)
    lab = cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    lab[..., 0] *= 0.82; lab[..., 1:] = 128 + (lab[..., 1:] - 128) * 0.4
    dense = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    kb = np.clip(beard_face * wface * 1.1, 0, 1)[..., None] * 0.8
    out = out * (1 - kb) + dense * kb
    loc = cv2.GaussianBlur(out, (0, 0), 2.5)
    cd, vd = strokes((TH, TW), beard_face * wface * 0.6, None, seed=29, length=(3, 9), count_scale=2.4, local=loc, jitter=(0.55, 1.45))
    out = out * (1 - vd[..., None] * 0.85) + cd * vd[..., None] * 0.85
    out = np.clip(out, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(HERE, 'jose_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
    ysx = np.argwhere(wface > 0.1); y0, x0 = ysx.min(0); y1, x1 = ysx.max(0)
    cv2.imwrite(os.path.join(dbg, 'face_tex.jpg'), out[max(0, y0 - 60):y1 + 120, max(0, x0 - 60):x1 + 60])
    for cam, key, im_ in ((camA, 'A', imgA0), (camB, 'B', imgB0)):
        ov_ = im_.copy(); px, _ = cam.project(landmarks_of(corr, fields[key], idx))
        for (x, y) in px.astype(int): cv2.circle(ov_, (x, y), 1, (0, 255, 0), -1)
        cv2.imwrite(os.path.join(dbg, f'ajuste_{key}.jpg'), ov_)
    # 7. volumen de la barba: la piel de debajo se empuja hacia fuera (7 mm en la barbilla, menos hacia las patillas, algo
    #    bajo la mandíbula), sin tocar labios ni orejas; el borde, suavizado por la malla
    dv, nv = cKDTree(seg).query(Vg); Qv = seg[nv]; sv = s_par[nv]
    zlv = np.clip((Vg[:, 2] - ear_front) / max(z_sub - ear_front, 1e-3), 0, 1)
    ylv = (ear_mid + 0.1) + (y_sub + 0.02 - ear_mid - 0.1) * zlv
    lips_v = (np.abs(Vg[:, 0] - lips_c[:, 0].mean()) < np.ptp(lips_c[:, 0]) * 0.62) & (np.abs(Vg[:, 1] - lips_c[:, 1].mean()) < np.ptp(lips_c[:, 1]) * 0.7) & (Vg[:, 2] > lips_c[:, 2].min() - 0.2)
    near = dv < 1.6
    face_v = (1 - smoothstep(ylv - 0.15, ylv + 0.05, Vg[:, 1])) * (Vg[:, 2] > ear_front - 0.05)
    depth_v = 0.34 * (1 - 0.6 * np.abs(2 * sv - 1) ** 1.6)
    under_v = (1 - smoothstep(0.55 * depth_v, depth_v, dv)) * (Vg[:, 1] < Qv[:, 1] + 0.06) * (Vg[:, 2] > Qv[:, 2] - 0.55) * 0.7
    wv = np.maximum(face_v, under_v) * near * ~dd['ears_mask'] * ~lips_v
    import scipy.sparse as sps
    E = np.concatenate([mesh.tris[:, [0, 1]], mesh.tris[:, [1, 2]], mesh.tris[:, [2, 0]]])
    A = sps.coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(Vg), len(Vg))).tocsr()
    deg = np.asarray(A.sum(1)).ravel()
    for _ in range(8): wv = (A @ wv + wv) / (deg + 1)
    Nv = np.zeros_like(Vg); T3 = Vg[mesh.tris]
    fn = np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0])
    for k in range(3): np.add.at(Nv, mesh.tris[:, k], fn)
    Nv /= np.maximum(np.linalg.norm(Nv, axis=1, keepdims=True), 1e-9)
    thick = 0.03 + 0.045 * np.exp(-((2 * sv - 1) / 0.55) ** 2)
    push = Nv * (wv * thick)[:, None]
    print('barba con volumen: %d vértices, máx. %.1f mm' % ((wv > 0.05).sum(), np.linalg.norm(push, axis=1).max() * 100))
    np.savez_compressed(os.path.join(HERE, 'jose_fit.npz'), offset=Mesh.to_blender(disp_geo + push), skin=np.array('jose_skin.jpg'))
    print('máx. desplazamiento %.1f mm' % (np.abs(disp_geo).max() * 100), '· escrito jose_fit.npz y jose_skin.jpg')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(*a[:4])
