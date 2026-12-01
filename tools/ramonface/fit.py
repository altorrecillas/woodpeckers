"""Cara de Ramón a partir de sus fotos, con el mismo método que la de Juan (tools/juanface/fit.py, de donde salen
las funciones de render, correspondencias, cámaras, campo RBF y horneado).

  1. Renderiza de frente la cabeza de MakeHuman y detecta en ella los 478 puntos de MediaPipe (correspondencias).
  2. Resuelve la cámara de cada foto y deforma la cabeza para que sus puntos caigan donde están en las fotos:
     la foto neutra manda en boca y ojos (en las otras sonríe); la forma del resto sale de las tres a la vez
     (dos casi de frente y una de tres cuartos, que da la profundidad).
  3. Hornea las fotos en la textura de la piel por prioridad: la neutra primero, y las otras solo donde esa no ve
     (igualadas de color a la neutra). En la neutra se descartan la barra del visor del móvil y la persona de detrás.
  4. Completa lo que ninguna foto ve de frente: la barba por debajo de la mandíbula (pelo a pelo, con los colores de
     su barba) y el pelo rapado de los lados y la nuca (sin tocar las orejas). El cuero cabelludo queda calvo.

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py ramon_dump.npz . photos/ramon_a.jpg photos/ramon_b.jpg photos/ramon_c.jpg
Escribe ramon_fit.npz (desplazamientos) y ramon_skin.jpg (textura); en _debug/ quedan imágenes para revisar.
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
# media mandíbula, de oreja a oreja pasando por la barbilla (152)
JAW = [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234]


def cheek_mask(cam, shape):
    m = np.zeros(shape[:2], np.float32)
    for poly in CHEEKS: m = np.maximum(m, poly_mask(shape, cam.P2[poly]))
    return m


def texel_points(mesh, Vg, tri_sel, TW, TH):
    """Para los triángulos tri_sel: texeles (ys, xs) que cubren en la textura y su punto 3D en la malla ajustada."""
    uvp = np.stack([mesh.tuv.reshape(-1, 2)[:, 0] * TW, (1 - mesh.tuv.reshape(-1, 2)[:, 1]) * TH], 1)
    utris = np.arange(len(uvp)).reshape(-1, 3)
    uids = R.raster_ids(uvp, np.zeros(len(uvp)), utris[tri_sel], TW, TH)
    ys, xs, k, bc = R.barycentric(uids, uvp, utris[tri_sel])
    tv = mesh.tris[tri_sel][k]
    P = (Vg[tv] * bc[:, :, None]).sum(1)
    return ys, xs, P, tv, bc


def strokes(shape, density, colors, seed, length=(4, 9), count_scale=1.0, thickness=1):
    """Pelos: trazos cortos con color propio (tomado de la barba real) y su cobertura (0..1)."""
    H, W = shape
    rng = np.random.default_rng(seed)
    n = int(density.sum() * 0.9 * count_scale)
    col = np.zeros((H, W, 3), np.float32); cov = np.zeros((H, W), np.float32)
    if n <= 0: return col, cov
    flat = density.ravel().astype(np.float64); p = flat / flat.sum()
    idx = rng.choice(flat.size, size=n, p=p); ys, xs = np.divmod(idx, W)
    ang = rng.normal(np.pi / 2, 0.55, n)                     # pelos más bien hacia abajo, como crece la barba
    ln = rng.uniform(length[0], length[1], n)
    pick = colors[rng.integers(0, len(colors), n)]
    inten = rng.uniform(0.55, 1.0, n)
    for x, y, a, l, c, it in zip(xs, ys, ang, ln, pick, inten):
        p0 = (int(x), int(y)); p1 = (int(x + np.cos(a) * l), int(y + np.sin(a) * l))
        cv2.line(col, p0, p1, tuple(float(v) for v in c), thickness, cv2.LINE_AA)
        cv2.line(cov, p0, p1, float(it), thickness, cv2.LINE_AA)
    return col, np.clip(cov, 0, 1)


def main(dump, lmdir, photo_a, photo_b, photo_c):
    mesh = Mesh(dump)
    dd = np.load(dump)
    MPFB = os.environ.get('MPFB_DATA', os.path.expanduser('~/.config/blender/4.5/mpfb/data'))
    skin = cv2.imread(mesh.skin_path)
    eye_tex = cv2.imread(os.path.join(MPFB, 'eyes/materials/brown_eye.png'))
    brow_tex = cv2.imread(os.path.join(MPFB, 'eyebrows/eyebrow009/eyebrow009.png'), cv2.IMREAD_UNCHANGED)
    dbg = os.path.join(HERE, '_debug'); os.makedirs(dbg, exist_ok=True)
    TH, TW = skin.shape[:2]

    # 1. correspondencias en un render frontal de la cabeza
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
    camA, camB, camC = PhotoCam(lmj, photo_a), PhotoCam(lmj, photo_b), PhotoCam(lmj, photo_c)
    cams = ((camA, 'neutra'), (camB, 'frontal'), (camC, 'tres cuartos'))
    V = mesh.V.copy()
    for cam, name in cams:
        e = cam.solve(landmarks_of(corr, V, idx), idx, search_f=True)
        print(f'cámara {name}: f={cam.f:.0f}px  error {e:.2f}px  dist {cam.tv[2][0]:.0f} cm')
    k_of = lambda S_: np.array([k for k, i in enumerate(idx) if i in S_])
    lips = k_of(set(LIPS_OUT) | set(LIPS_IN))
    eyes = k_of(set(L_EYE) | set(R_EYE))
    oval = k_of(set(FACE_OVAL))
    ry = np.array(rl['faces'][0]['lm'])[:, 1]
    lower = np.array([k for k, i in enumerate(idx) if ry[i] > ry[2] and i not in FACE_OVAL])   # mejillas y boca: la sonrisa las cambia
    disp_geo = np.zeros_like(V)
    for it in range(2):
        Vc = V + disp_geo; Lm = landmarks_of(corr, Vc, idx)
        Ds = []
        for cam, _ in cams: cam.solve(Lm, idx); Ds.append(cam.residual_disp(Lm, idx))
        DA, DB, DC = Ds
        D = 0.45 * DA + 0.33 * DB + 0.22 * DC
        D[lower] = 0.7 * DA[lower] + 0.18 * DB[lower] + 0.12 * DC[lower]
        D[lips] = DA[lips]; D[eyes] = DA[eyes]
        D[oval] *= 0.6                                            # el contorno lo ensancha la barba: solo en parte
        nrm = np.linalg.norm(D, axis=1, keepdims=True)
        D = D * np.minimum(1, 0.12 / np.maximum(nrm, 1e-9))      # como mucho 12 mm por punto
        disp_geo += rbf_field(Vc, Lm, D * 0.9)
        Lm2 = landmarks_of(corr, V + disp_geo, idx)
        print(f'pasada {it + 1}: error ' + ', '.join(f'{n} {c.solve(Lm2, idx):.2f}px' for c, n in cams))
    Vg = V + disp_geo
    LmG = landmarks_of(corr, Vg, idx)
    fields = {}
    for cam, key in ((camA, 'A'), (camB, 'B'), (camC, 'C')):
        cam.solve(LmG, idx); cam._face_c = LmG.mean(0)
        fields[key] = Vg + rbf_field(Vg, LmG, cam.residual_disp(LmG, idx))

    # 3. horneado por prioridad
    imgA = cv2.imread(os.path.join(lmdir, photo_a)); imgB = cv2.imread(os.path.join(lmdir, photo_b)); imgC = cv2.imread(os.path.join(lmdir, photo_c))
    validA = np.ones(imgA.shape[:2], np.float32)
    validA[:300] = 0                                              # barra del visor del móvil (encima de la calva)
    validA = cv2.GaussianBlur(validA, (0, 0), 6)
    fwA = np.ptp(camA.P2[FACE_OVAL, 0])
    texA, wA, _ = bake(mesh, fields['A'], imgA, camA, skin.shape, valid_px=validA)
    # en las otras dos sonríe: fuera la boca (dientes) y un poco más alrededor de los ojos (los entorna)
    def no_mouth(cam, img_, grow=(1.5, 2.2)):
        lp = cam.P2[LIPS_OUT]; cc = lp.mean(0); fw = np.ptp(cam.P2[FACE_OVAL, 0])
        return 1 - poly_mask(img_.shape, cc + (lp - cc) * grow, feather=fw * 0.04)
    texB, wB, _ = bake(mesh, fields['B'], imgB, camB, skin.shape, valid_px=no_mouth(camB, imgB))
    texC, wC, _ = bake(mesh, fields['C'], imgC, camC, skin.shape, valid_px=no_mouth(camC, imgC))
    # cada foto al color de la neutra, medido en la zona de la cara que ven las dos (luz distinta en cada foto)
    LA = cv2.cvtColor(np.clip(texA, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB)[..., 0].astype(np.float32)
    L_hi = np.percentile(LA[wA > 0.8], 97)
    def match(texX, wX, name):
        ov = ((wX > 0.6) & (wA > 0.6)).astype(np.float32)
        print(f'igualado de color {name}: {int(ov.sum())} texeles en común')
        t8 = np.clip(texX, 0, 255).astype(np.uint8)
        out = color_transfer(t8, lab_stats(t8, ov), lab_stats(np.clip(texA, 0, 255).astype(np.uint8), ov), amount=(1.0, 1.0, 1.0))
        lab = cv2.cvtColor(out, cv2.COLOR_BGR2LAB).astype(np.float32)
        lab[..., 0] = np.where(lab[..., 0] > L_hi, L_hi + (lab[..., 0] - L_hi) * 0.25, lab[..., 0])   # sin brillos de sol o sudor
        return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    texB = match(texB, wB, 'frontal'); texC = match(texC, wC, 'tres cuartos')
    a = wA
    b = wB * (1 - a)
    c = wC * (1 - a) * (1 - b) * 0.2                                # la de tres cuartos tiene sol en una mejilla: solo rellena
    tot = a + b + c
    face_tex = np.zeros_like(texA)
    ok = tot > 1e-4
    face_tex[ok] = (texA[ok] * a[ok, None] + texB[ok] * b[ok, None] + texC[ok] * c[ok, None]) / tot[ok, None]
    wface = np.clip(tot, 0, 1)
    cv2.imwrite(os.path.join(dbg, 'pesos.jpg'), np.dstack([c, b, a]) * 255)
    for nm, tx_, ww in (('A', texA, a), ('B', texB, b), ('C', texC, c)):
        cv2.imwrite(os.path.join(dbg, f'aporta_{nm}.jpg'), np.clip(tx_ * np.clip(ww * 3, 0, 1)[..., None], 0, 255).astype(np.uint8))

    # 4a. piel base (cuello, orejas, cuerpo) al tono de su cara
    base_mask = (wA > 0.95).astype(np.float32)
    base2 = color_transfer(skin, lab_stats(skin, base_mask), lab_stats(np.clip(face_tex, 0, 255).astype(np.uint8), base_mask), amount=(0.85, 0.9, 0.9)).astype(np.float32)

    # 4b. colores de su barba, de la foto neutra (barbilla y bajo la boca)
    P = camA.P2
    lip_b = P[[146, 91, 181, 84, 17, 314, 405, 321, 375]]
    chin_c = P[[172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397]]
    region = poly_mask(imgA.shape, np.concatenate([lip_b + [0, fwA * 0.04], chin_c[::-1] - [0, fwA * 0.03]]))
    pix = imgA[region > 0.5].astype(np.float32)
    Lp = cv2.cvtColor(pix[None].astype(np.uint8), cv2.COLOR_BGR2LAB)[0, :, 0].astype(np.float32)
    hairpix = pix[Lp < np.percentile(Lp, 92)]                     # sin brillos de piel entre pelos
    beard_mean = hairpix.mean(0)
    pal = hairpix[np.random.default_rng(1).integers(0, len(hairpix), 4000)]
    print('barba: color medio BGR', beard_mean.round(0), '· oscuro', np.percentile(hairpix, 15, axis=0).round(0), '· claro', np.percentile(hairpix, 90, axis=0).round(0))

    # 4c. barba bajo la mandíbula y hacia el cuello (de frente no se ve): densidad según la distancia a la mandíbula
    jaw = [i for i in JAW if corr[i] is not None]
    print('mandíbula: %d de %d puntos' % (len(jaw), len(JAW)))
    Jl = landmarks_of(corr, Vg, jaw)
    seg = np.concatenate([np.linspace(Jl[k], Jl[k + 1], 12, endpoint=False) for k in range(len(Jl) - 1)] + [Jl[-1:]])
    s_par = np.linspace(0, 1, len(seg))
    top_y = LmG[[k for k, i in enumerate(idx) if i == 10]][0, 1]
    head_tris = np.where(Vg[mesh.tris].mean(1)[:, 1] > top_y - 3.2)[0]
    ys, xs, Pt, tv, bc = texel_points(mesh, Vg, head_tris, TW, TH)
    from scipy.spatial import cKDTree
    dist, nn = cKDTree(seg).query(Pt)
    Q = seg[nn]; s = s_par[nn]
    depth = 0.34 * (1 - 0.62 * np.abs(2 * s - 1) ** 1.6)          # dm: 3,4 cm bajo la barbilla, ~1,3 cm junto a las orejas
    below = Pt[:, 1] < Q[:, 1] + 0.06
    front = Pt[:, 2] > Q[:, 2] - 0.55                              # no la nuca
    ears = dd['ears_mask'][tv].any(1)
    dens_v = (1 - smoothstep(0.55 * depth, depth, dist)) * below * front * ~ears
    neck_beard = np.zeros((TH, TW), np.float32); neck_beard[ys, xs] = dens_v
    neck_beard = cv2.GaussianBlur(neck_beard, (0, 0), 3) * (1 - np.clip(wface * 1.4 - 0.3, 0, 1))   # donde ya hay foto, manda la foto
    # 4d. pelo rapado: lados por encima de las orejas, detrás de ellas y nuca; la coronilla, calva
    ear_top = Vg[dd['ears_mask'], 1].max(); ear_bot = Vg[dd['ears_mask'], 1].min()
    ear_back = Vg[dd['ears_mask'], 2].min()
    brow_y = LmG[[k for k, i in enumerate(idx) if i in (105, 334)]][:, 1].mean()
    face_front_z = LmG[:, 2].max()
    t_side = smoothstep(ear_bot - 0.25, ear_bot + 0.05, Pt[:, 1]) * (1 - smoothstep(ear_top + 0.3, ear_top + 0.55, Pt[:, 1]))   # banda de pelo (más arriba, calvo: lo tapa la gorra)
    behind = 1 - smoothstep(face_front_z - 1.05, face_front_z - 0.75, Pt[:, 2])        # por detrás de la sien
    sideburn = smoothstep(ear_bot - 0.1, ear_bot + 0.15, Pt[:, 1]) * (1 - smoothstep(brow_y - 0.05, brow_y + 0.25, Pt[:, 1])) * \
        smoothstep(face_front_z - 1.45, face_front_z - 1.25, Pt[:, 2]) * (1 - smoothstep(face_front_z - 1.0, face_front_z - 0.85, Pt[:, 2]))
    nape = smoothstep(ear_bot - 0.45, ear_bot - 0.1, Pt[:, 1]) * (1 - smoothstep(ear_top + 0.3, ear_top + 0.55, Pt[:, 1])) * (1 - smoothstep(ear_back - 0.1, ear_back + 0.25, Pt[:, 2]))
    shave_v = np.clip(np.maximum(np.maximum(t_side * behind, sideburn), nape), 0, 1) * ~ears
    shave = np.zeros((TH, TW), np.float32); shave[ys, xs] = shave_v
    shave = cv2.GaussianBlur(shave, (0, 0), 4) * (1 - np.clip(wface * 1.6 - 0.4, 0, 1))

    # pintar: base al tono, oscurecida por la barba y el rapado, y pelos encima
    out = base2.copy()
    k = (neck_beard * 0.72)[..., None]
    out = out * (1 - k) + beard_mean * k
    k = (shave * 0.2)[..., None]
    out = out * (1 - k) + (beard_mean * 1.15 + 18) * k      # rapado al cero: apenas oscurece, pelo más claro que la barba
    cb, vb = strokes((TH, TW), neck_beard * 0.9, pal, seed=11, length=(4, 10), count_scale=1.4)
    out = out * (1 - vb[..., None] * 0.9) + cb * vb[..., None] * 0.9
    cs, vs = strokes((TH, TW), shave * 0.45, pal * 1.25 + 14, seed=17, length=(1, 2.5), count_scale=1.3)
    out = out * (1 - vs[..., None] * 0.55) + cs * vs[..., None] * 0.55
    cv2.imwrite(os.path.join(dbg, 'zonas.jpg'), np.dstack([shave * 255, neck_beard * 255, wface * 160]))

    # 5. la cara encima, con fundido por bandas
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    out = pyr_blend(face_tex, out, wsoft, levels=5)
    out = np.clip(out, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(HERE, 'ramon_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
    ysx = np.argwhere(wface > 0.1); y0, x0 = ysx.min(0); y1, x1 = ysx.max(0)
    cv2.imwrite(os.path.join(dbg, 'face_tex.jpg'), out[max(0, y0 - 60):y1 + 120, max(0, x0 - 60):x1 + 60])
    for cam, key, im_ in ((camA, 'A', imgA), (camB, 'B', imgB), (camC, 'C', imgC)):
        ov = im_.copy(); px, _ = cam.project(landmarks_of(corr, fields[key], idx))
        for (x, y) in px.astype(int): cv2.circle(ov, (x, y), 2, (0, 255, 0), -1)
        for (x, y) in cam.P2[idx].astype(int): cv2.circle(ov, (x, y), 1, (0, 0, 255), -1)
        cv2.imwrite(os.path.join(dbg, f'ajuste_{key}.jpg'), ov)
    np.savez_compressed(os.path.join(HERE, 'ramon_fit.npz'), offset=Mesh.to_blender(disp_geo), skin=np.array('ramon_skin.jpg'))
    print('máx. desplazamiento %.1f mm' % (np.abs(disp_geo).max() * 100), '· escrito ramon_fit.npz y ramon_skin.jpg')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], a[1], a[2], a[3], a[4])
