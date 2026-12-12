"""Cara de Juan a partir de sus fotos: mismo método que Puños de Barrio (tools/pipeline/facecam.py).

  1. Renderiza de frente la cabeza de MakeHuman de Juan y detecta en ella los 478 puntos de MediaPipe:
     así se sabe qué punto de la malla corresponde a cada punto de la cara (correspondencias).
  2. Detecta los mismos puntos en las fotos y resuelve la cámara de cada foto (perspectiva con búsqueda de focal).
  3. Deforma la cabeza para que sus puntos caigan donde están en la foto (residuos en el plano de la imagen
     + campo RBF de placa delgada con anclas fijas lejos de la cara).
  4. Proyecta la foto sobre la textura de la piel (visibilidad, orientación, óvalo de la cara, sin ojos),
     compensa el flash, rellena la boca con la segunda foto (en la principal la tapan los cigarrillos),
     iguala el color del resto de la piel y funde todo por bandas.

Uso (Python del sistema, con numpy, scipy y opencv):
  python3 fit.py <volcado.npz> <carpeta_landmarks> <foto_principal> <foto_boca> [<foto_actual>]
Escribe juan_fit.npz (desplazamientos) y juan_skin.jpg (textura) en esta carpeta. Ver README del proyecto.
"""
import os, sys, json, subprocess
import numpy as np
import cv2
from scipy.interpolate import RBFInterpolator
from scipy.spatial import cKDTree
import raster as R

HERE = os.path.dirname(os.path.abspath(__file__))
FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176,
             149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
L_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
R_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]
LIPS_OUT = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
LIPS_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
CHEEKS = [[117, 118, 101, 36, 205, 187, 123], [346, 347, 330, 266, 425, 411, 352]]   # zonas de piel limpia (color)
FLIP = np.array([1.0, -1.0, -1.0])   # MakeHuman (y arriba, z hacia el espectador) -> cámara OpenCV
UNIT = 10.0                           # dm -> cm


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)


def poly_mask(shape, pts, feather=0):
    m = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(m, [np.round(pts).astype(np.int32)], 255)
    m = m.astype(np.float32) / 255
    if feather > 0:
        k = int(feather) * 2 + 1; m = cv2.GaussianBlur(m, (k, k), feather / 2)
    return m


def lab_stats(img, mask):
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    sel = lab[mask > 0.5]; return sel.mean(0), sel.std(0)


def color_transfer(img, src, dst, amount=(1, 1, 1)):
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    for c in range(3):
        sc = (dst[1][c] / max(src[1][c], 1e-3)) ** 0.5
        lab[..., c] = (lab[..., c] - src[0][c]) * (1 + (sc - 1) * amount[c]) + src[0][c] + (dst[0][c] - src[0][c]) * amount[c]
    return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)


def pyr_blend(a, b, mask, levels=6):
    ga, gb, gm = [a], [b], [mask]
    for _ in range(levels):
        ga.append(cv2.pyrDown(ga[-1])); gb.append(cv2.pyrDown(gb[-1])); gm.append(cv2.pyrDown(gm[-1]))
    out = None
    for i in range(levels, -1, -1):
        if i == levels: la, lb = ga[i], gb[i]
        else:
            sz = (ga[i].shape[1], ga[i].shape[0])
            la = ga[i] - cv2.pyrUp(ga[i + 1], dstsize=sz); lb = gb[i] - cv2.pyrUp(gb[i + 1], dstsize=sz)
        l = la * gm[i][..., None] + lb * (1 - gm[i][..., None])
        out = l if out is None else cv2.pyrUp(out, dstsize=(l.shape[1], l.shape[0])) + l
    return out


# ------------------------------------------------------------------ malla
class Mesh:
    def __init__(self, dump):
        d = np.load(dump)
        self.mw = d['mw']
        bl = d['body_v']                                   # Blender (m, z arriba, cara hacia -y)
        self.V = np.stack([bl[:, 0], bl[:, 2], -bl[:, 1]], 1) * 10.0   # convención MakeHuman en dm
        mask = d['body_mask']
        T = d['body_t']; keep = mask[T].all(1)
        self.tris = T[keep]; self.tuv = d['body_uv'][keep]  # (T,3,2)
        self.skin_path = str(d['body_tex'])
        self.extra = {}
        for k in ('eyes', 'brows'):
            v = d[k + '_v']; self.extra[k] = (np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1) * 10.0, d[k + '_t'], d[k + '_uv'])

    @staticmethod
    def to_blender(D):                                     # desplazamientos dm (MakeHuman) -> m (Blender)
        return np.stack([D[:, 0], -D[:, 2], D[:, 1]], 1) / 10.0


# ------------------------------------------------------------------ render frontal + correspondencias
def render_front(mesh, skin, eye_tex, brow_tex, S=1024):
    V = mesh.V
    top = V[mesh.tris.ravel(), 1].max()
    cy, scale = top - 1.25, S / 3.2
    proj = lambda P: np.stack([(P[:, 0]) * scale + S / 2, -(P[:, 1] - cy) * scale + S / 2], 1)
    P2 = proj(V)
    ids = R.raster_ids(P2, V[:, 2], mesh.tris, S, S)
    nrm = R.vertex_normals(V, mesh.tris)
    img = np.full((S, S, 3), 200, np.float32)
    ys, xs, t, bc = R.barycentric(ids, P2, mesh.tris)
    uv = (mesh.tuv[t] * bc[:, :, None]).sum(1)
    col = R.sample(skin, np.stack([uv[:, 0] * skin.shape[1], (1 - uv[:, 1]) * skin.shape[0]], 1)).astype(np.float32)
    n = (nrm[mesh.tris[t]] * bc[:, :, None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    L = np.array([0.3, 0.4, 1.0]); L /= np.linalg.norm(L)
    img[ys, xs] = col[:, :3] * (0.45 + 0.6 * np.clip(n @ L, 0, 1))[:, None]
    bz = np.full((S, S), -1e9); bz[ys, xs] = (V[mesh.tris[t], 2] * bc).sum(1)
    for key, tex, alpha in (('eyes', eye_tex, False), ('brows', brow_tex, True)):
        EV, ET, EUV = mesh.extra[key]
        EP = proj(EV)
        eids = R.raster_ids(EP, EV[:, 2], ET, S, S)
        y2, x2, t2, b2 = R.barycentric(eids, EP, ET)
        ez = (EV[ET[t2], 2] * b2).sum(1)
        ok = ez > bz[y2, x2] - 1e-3
        uv = (EUV[t2] * b2[:, :, None]).sum(1)
        c = R.sample(tex, np.stack([uv[:, 0] * tex.shape[1], (1 - uv[:, 1]) * tex.shape[0]], 1)).astype(np.float32)
        if alpha:
            a = (c[:, 3:4] / 255.0) * ok[:, None]
            img[y2, x2] = img[y2, x2] * (1 - a) + c[:, :3] * 0.6 * a
        else:
            img[y2[ok], x2[ok]] = c[ok, :3] * 0.9
    return np.clip(img, 0, 255).astype(np.uint8), P2, ids


def correspondences(mesh, P2, ids, lm, S):
    pts = np.array(lm)[:, :2] * S
    ys, xs, t, bc = R.barycentric(ids, P2, mesh.tris)
    tmap = -np.ones((S, S), np.int64); tmap[ys, xs] = np.arange(len(ys))
    corr = []
    for x, y in pts:
        k = tmap[int(y), int(x)] if 0 <= int(y) < S and 0 <= int(x) < S else -1
        if k < 0: corr.append(None); continue
        tri = mesh.tris[t[k]]
        a_, b_, c_ = P2[tri]
        v0, v1, v2 = b_ - a_, c_ - a_, np.array([x, y]) - a_
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01
        vv = (d11 * d20 - d01 * d21) / den; ww = (d00 * d21 - d01 * d20) / den
        bb = np.clip([1 - vv - ww, vv, ww], 0, 1); bb /= bb.sum()
        corr.append((tri, bb))
    return corr


def landmarks_of(corr, V, idx):
    return np.array([(V[corr[i][0]] * corr[i][1][:, None]).sum(0) for i in idx])


# ------------------------------------------------------------------ cámara de la foto (como Puños de Barrio)
class PhotoCam:
    def __init__(self, lmjson, photo, face=0):
        d = lmjson[photo]
        L = np.array(d['faces'][face]['lm'])
        self.W, self.H = d['w'], d['h']
        self.P2 = L[:, :2] * [self.W, self.H]
        self.f = self.rv = self.tv = None
        # punto principal (por defecto, el centro de la imagen) y focal conocida (px). Si la foto es un recorte de otra
        # mayor y se sabe la focal de la cámara (EXIF), dar los dos: con la cabeza lejos del centro de la foto entera, la
        # perspectiva la estira, y con el punto principal en el centro del recorte eso se lo acaba comiendo la forma
        self.pp = (self.W / 2, self.H / 2); self.f_fijo = None

    def K(self, f): return np.array([[f, 0, self.pp[0]], [0, f, self.pp[1]], [0, 0, 1.0]])

    def _pnp(self, X, img, f, guess=None):
        o = (X * UNIT * FLIP).astype(np.float64); K = self.K(f)
        if guess is not None:
            ok, rv, tv = cv2.solvePnP(o, img, K, None, rvec=guess[0].copy(), tvec=guess[1].copy(), useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
        else:
            ok, rv, tv = cv2.solvePnP(o, img, K, None, flags=cv2.SOLVEPNP_EPNP)
            ok, rv, tv = cv2.solvePnP(o, img, K, None, rvec=rv, tvec=tv, useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
        pr, _ = cv2.projectPoints(o, rv, tv, K, None)
        return np.linalg.norm(pr[:, 0] - img, axis=1).mean(), rv, tv

    def solve(self, Lm, idx, search_f=False):
        img = self.P2[idx].astype(np.float64)
        if self.f_fijo and (search_f or self.f is None):
            self.f = float(self.f_fijo); e, self.rv, self.tv = self._pnp(Lm, img, self.f)
            return e
        if search_f or self.f is None:
            mx = max(self.W, self.H); best = None
            for fm in [0.6, 0.8, 1.0, 1.2, 1.5, 2.0, 3.0, 5.0, 8.0, 14.0]:
                e, rv, tv = self._pnp(Lm, img, fm * mx)
                if best is None or e < best[0] - 1e-6: best = (e, fm * mx, rv, tv)
            lo, hi = best[1] / 1.35, best[1] * 1.35
            for _ in range(14):
                m1, m2 = lo + (hi - lo) * 0.382, lo + (hi - lo) * 0.618
                if self._pnp(Lm, img, m1, (best[2], best[3]))[0] < self._pnp(Lm, img, m2, (best[2], best[3]))[0]: hi = m2
                else: lo = m1
            self.f = (lo + hi) / 2
            e, self.rv, self.tv = self._pnp(Lm, img, self.f, (best[2], best[3]))
            return e
        e, self.rv, self.tv = self._pnp(Lm, img, self.f, (self.rv, self.tv))
        return e

    def cam_points(self, X):
        Rm, _ = cv2.Rodrigues(self.rv); return (X * UNIT * FLIP) @ Rm.T + self.tv.ravel()

    def project(self, X):
        C = self.cam_points(X)
        return C[:, :2] / C[:, 2:3] * self.f + np.array(self.pp), C[:, 2]

    def jacobians(self, X):
        Rm, _ = cv2.Rodrigues(self.rv); C = self.cam_points(X); Mc = Rm * FLIP[None, :] * UNIT
        J = np.zeros((len(X), 2, 3)); z = C[:, 2]
        for k in range(2):
            J[:, k, :] = (self.f / z)[:, None] * Mc[k][None, :] - (self.f * C[:, k] / z ** 2)[:, None] * Mc[2][None, :]
        return J

    def residual_disp(self, Lm, idx):
        px, _ = self.project(Lm); J = self.jacobians(Lm)
        return np.array([np.linalg.pinv(J[k]) @ (self.P2[i] - px[k]) for k, i in enumerate(idx)])


def rbf_field(V, Lm, D, region_r=4.5, near_r=5.0, anchor_dist=1.3, smoothing=0.02):
    face_c = Lm.mean(0)
    near = np.where(np.linalg.norm(V - face_c, axis=1) < near_r)[0]
    dist, _ = cKDTree(Lm).query(V[near])
    anchor = near[dist > anchor_dist]
    if len(anchor) > 900: anchor = np.random.default_rng(0).choice(anchor, 900, replace=False)
    pts = np.concatenate([Lm, V[anchor]])
    vals = np.concatenate([D, np.zeros((len(anchor), 3))])
    rbf = RBFInterpolator(pts, vals, kernel='thin_plate_spline', smoothing=smoothing)
    region = np.where(np.linalg.norm(V - face_c, axis=1) < region_r)[0]
    disp = np.zeros_like(V); disp[region] = rbf(V[region])
    return disp


# ------------------------------------------------------------------ horneado de la foto en la textura
def bake(mesh, Vt, img, cam, skin_shape, valid_px=None, oval_grow=1.0, flash=0.0, exclude_eyes=True):
    H, W = img.shape[:2]
    qp, depth = cam.project(Vt); qz = -depth
    zb = R.raster_ids(qp, qz, mesh.tris, W, H)
    ys, xs, tt, bc = R.barycentric(zb, qp, mesh.tris)
    zbuf = np.full((H, W), -1e9, np.float32); zbuf[ys, xs] = (qz[mesh.tris[tt]] * bc).sum(1)
    Rm, _ = cv2.Rodrigues(cam.rv)
    nrm = (R.vertex_normals(Vt, mesh.tris) * FLIP) @ Rm.T
    C = cam.cam_points(Vt); view = -C / np.linalg.norm(C, axis=1, keepdims=True)
    facing_v = (nrm * view).sum(1)
    TH, TW = skin_shape[:2]
    uvp = np.stack([mesh.tuv.reshape(-1, 2)[:, 0] * TW, (1 - mesh.tuv.reshape(-1, 2)[:, 1]) * TH], 1)
    utris = np.arange(len(uvp)).reshape(-1, 3)
    # solo triángulos cerca de la cara (rápido)
    face_c = Vt[mesh.tris].mean(1)
    sel = np.where(np.linalg.norm(face_c - cam_face_center(cam, Vt), axis=1) < 3.2)[0]
    uids = R.raster_ids(uvp, np.zeros(len(uvp)), utris[sel], TW, TH)
    ys, xs, k, bc = R.barycentric(uids, uvp, utris[sel])
    tri_v = mesh.tris[sel][k]
    px = (qp[tri_v] * bc[:, :, None]).sum(1); pz = (qz[tri_v] * bc).sum(1); fz = (facing_v[tri_v] * bc).sum(1)
    col = R.sample(img, px).astype(np.float32)
    if flash > 0:
        shade = (1 - flash) + flash * np.clip(fz, 0.05, 1.0)
        col[:, :3] = np.clip(col[:, :3] / (shade ** (1 / 2.2))[:, None], 0, 255)
    xi = np.clip(px[:, 0].astype(int), 0, W - 1); yi = np.clip(px[:, 1].astype(int), 0, H - 1)
    face_w = np.ptp(cam.P2[FACE_OVAL, 0]); zr = np.ptp(qz)
    vis = (pz >= zbuf[yi, xi] - 0.012 * zr - 0.5).astype(np.float32)
    facing = smoothstep(0.12, 0.45, fz)
    oval = cam.P2[FACE_OVAL]; c = oval.mean(0); oval = c + (oval - c) * oval_grow
    w = vis * facing * poly_mask(img.shape, oval, feather=face_w * 0.04)[yi, xi]
    if exclude_eyes:
        em = np.zeros(img.shape[:2], np.float32)
        for poly in (L_EYE, R_EYE):
            p = cam.P2[poly]; cc = p.mean(0); em = np.maximum(em, poly_mask(img.shape, cc + (p - cc) * [1.12, 1.45], feather=face_w * 0.01))
        w = w * (1 - em[yi, xi])
    if valid_px is not None: w = w * valid_px[yi, xi]
    tex = np.zeros((TH, TW, 3), np.float32); wt = np.zeros((TH, TW), np.float32)
    tex[ys, xs] = col[:, :3]; wt[ys, xs] = w
    return tex, wt, (ys, xs, px)


def cam_face_center(cam, V):
    return cam._face_c


def stubble(shape, density, seed=0, length=(2, 5), thickness=1, count_scale=1.0):
    """Trazos cortos de pelo (cobertura 0..1) con densidad por texel (como headtex.stubble de Puños de Barrio)."""
    H, W = shape
    rng = np.random.default_rng(seed)
    n = int(density.sum() * 0.9 * count_scale)
    if n <= 0: return np.zeros(shape, np.float32)
    flat = density.ravel().astype(np.float64); p = flat / flat.sum()
    idx = rng.choice(flat.size, size=n, p=p); ys, xs = np.divmod(idx, W)
    ang = rng.uniform(0, np.pi, n); ln = rng.uniform(length[0], length[1], n)
    img = np.zeros((H, W), np.uint8)
    dx = (np.cos(ang) * ln).astype(np.int32); dy = (np.sin(ang) * ln).astype(np.int32)
    inten = rng.integers(120, 255, n)
    for x, y, a, b, c in zip(xs, ys, dx, dy, inten):
        cv2.line(img, (int(x), int(y)), (int(x + a), int(y + b)), int(c), thickness, cv2.LINE_AA)
    return img.astype(np.float32) / 255.0


def beard_maps(img, cam):
    """Dónde hay barba en la foto y cuánta cana tiene: píxeles más oscuros o más grises que la piel de las mejillas."""
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0]; chroma = np.hypot(lab[..., 1] - 128, lab[..., 2] - 128)
    cm = np.zeros(img.shape[:2], np.float32)
    for poly in CHEEKS: cm = np.maximum(cm, poly_mask(img.shape, cam.P2[poly]))
    # piel de referencia: la parte más clara y saturada de las mejillas (sin la barba)
    sel = (cm > 0.5)
    sk_L = np.percentile(L[sel], 75); sk_C = np.percentile(chroma[sel], 75)
    dL = sk_L - L; dC = sk_C - chroma
    beard = np.clip((np.maximum(dL, dC * 1.5) - 8) / 22, 0, 1)
    grey = np.clip((L - (sk_L - 50)) / 45, 0, 1) * np.clip(dC / 10, 0, 1)
    # zona posible: por debajo de la nariz (y las patillas), dentro del óvalo y fuera de los labios
    P = cam.P2
    eye_y = (P[33, 1] + P[263, 1]) / 2; chin_y = P[152, 1]; nose_y = P[2, 1]
    cx = (P[234, 0] + P[454, 0]) / 2; hw = abs(P[454, 0] - P[234, 0]) / 2
    yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]].astype(np.float32)
    u = np.abs(xx - cx) / hw
    v = (yy - eye_y) / max(chin_y - eye_y, 1)
    vn = (nose_y - eye_y) / max(chin_y - eye_y, 1)
    # borde superior: el bigote bajo la nariz, baja por la mejilla hasta la altura de la boca y sube a la patilla
    v_top = vn - 0.03 + 0.2 * smoothstep(0.22, 0.55, u) - 0.25 * smoothstep(0.6, 0.97, u)
    zone = smoothstep(-0.04, 0.04, v - v_top) * (poly_mask(img.shape, P[FACE_OVAL]) > 0.5) * (1 - smoothstep(0.9, 1.0, u))
    lp = P[LIPS_OUT]; c = lp.mean(0)
    lips = poly_mask(img.shape, c + (lp - c) * 1.06, feather=2)
    beard = cv2.GaussianBlur(beard * zone * (1 - lips), (0, 0), 1.2)
    grey = cv2.GaussianBlur(grey, (0, 0), 1.5)
    return beard, grey, zone, lips


# ------------------------------------------------------------------ principal
def main(dump, lmdir, photo_main, photo_mouth, photo_now=None, face_main=0, face_mouth=0):
    mesh = Mesh(dump)
    MPFB = os.environ.get('MPFB_DATA', os.path.expanduser('~/.config/blender/4.5/mpfb/data'))
    skin = cv2.imread(mesh.skin_path)
    eye_tex = cv2.imread(os.path.join(MPFB, 'eyes/materials/brown_eye.png'))
    brow_tex = cv2.imread(os.path.join(MPFB, 'eyebrows/eyebrow009/eyebrow009.png'), cv2.IMREAD_UNCHANGED)
    dbg = os.path.join(HERE, '_debug'); os.makedirs(dbg, exist_ok=True)

    # 1. correspondencias en un render frontal de la cabeza
    S = 1024
    img, P2, ids = render_front(mesh, skin, eye_tex, brow_tex, S)
    rpath = os.path.join(lmdir, '_mh_render.png'); cv2.imwrite(rpath, img)
    subprocess.run(['node', 'lm.mjs', '_mh_render.json', '_mh_render.png'], cwd=lmdir, check=True, stdout=subprocess.DEVNULL)
    rl = json.load(open(os.path.join(lmdir, '_mh_render.json')))['_mh_render.png']
    assert rl['faces'], 'MediaPipe no ha encontrado la cara en el render de MakeHuman'
    corr = correspondences(mesh, P2, ids, rl['faces'][0]['lm'], S)
    idx = np.array([i for i, c in enumerate(corr) if c is not None and i < 468])
    print('correspondencias:', len(idx), 'de 468')

    # 2. cámaras de las fotos
    lmj = json.load(open(os.path.join(lmdir, 'photos.json')))
    camA = PhotoCam(lmj, photo_main, face_main); camB = PhotoCam(lmj, photo_mouth, face_mouth)
    camC = PhotoCam(lmj, photo_now) if photo_now else None
    # foto frontal con los ojos bien abiertos (variable JF_EYES): solo decide la forma de los párpados
    camE = PhotoCam(lmj, os.environ['JF_EYES']) if os.environ.get('JF_EYES') else None
    V = mesh.V.copy()
    lips = np.array([k for k, i in enumerate(idx) if i in LIPS_OUT or i in LIPS_IN])
    eyes = np.array([k for k, i in enumerate(idx) if i in L_EYE or i in R_EYE])   # en la principal entorna los ojos por el humo
    # parte baja de la cara y contorno: la foto actual manda (más peso y barba completa)
    ry = np.array(rl['faces'][0]['lm'])[:, 1]
    lower = np.array([k for k, i in enumerate(idx) if ry[i] > ry[2] and i not in FACE_OVAL])   # el contorno no: barba y cuello lo confunden
    cams = [(camA, 'principal'), (camB, 'boca')] + ([(camC, 'actual')] if camC else []) + ([(camE, 'ojos')] if camE else [])
    for cam, name in cams:
        e = cam.solve(landmarks_of(corr, V, idx), idx, search_f=True)
        print(f'cámara {name}: f={cam.f:.0f}px  error {e:.2f}px  dist {cam.tv[2][0]:.0f} cm')

    # 3. ajuste de la forma: dos pasadas; la boca la da la foto sin cigarrillos
    disp_geo = np.zeros_like(V)
    for it in range(2):
        Vc = V + disp_geo; Lm = landmarks_of(corr, Vc, idx)
        camA.solve(Lm, idx); camB.solve(Lm, idx)
        D = camA.residual_disp(Lm, idx)
        Db = camB.residual_disp(Lm, idx)
        if camC:
            camC.solve(Lm, idx); Dc = camC.residual_disp(Lm, idx)
            D = 0.65 * D + 0.35 * Dc
            D[lower] = 0.3 * camA.residual_disp(Lm, idx)[lower] + 0.7 * Dc[lower]
            D[lips] = Db[lips]   # labios cerrados (en la foto actual respira con la boca entreabierta)
        else:
            D[lips] = Db[lips]
        D[eyes] = 0.5 * (D[eyes] + Db[eyes])
        if camE: camE.solve(Lm, idx); D[eyes] = camE.residual_disp(Lm, idx)[eyes]
        nrm = np.linalg.norm(D, axis=1, keepdims=True)
        D = D * np.minimum(1, 0.12 / np.maximum(nrm, 1e-9))           # como mucho 12 mm por punto
        disp_geo += rbf_field(Vc, Lm, D * 0.9)
        eA = camA.solve(landmarks_of(corr, V + disp_geo, idx), idx); eB = camB.solve(landmarks_of(corr, V + disp_geo, idx), idx)
        eC = camC.solve(landmarks_of(corr, V + disp_geo, idx), idx) if camC else 0
        print(f'pasada {it + 1}: error foto principal {eA:.2f}px, foto boca {eB:.2f}px' + (f', foto actual {eC:.2f}px' if camC else ''))
    Vg = V + disp_geo

    # campos de textura (alinean cada foto al píxel) sobre la forma ajustada
    LmG = landmarks_of(corr, Vg, idx)
    tex_fields = {}
    for cam, key in ((camA, 'A'), (camB, 'B')) + (((camC, 'C'),) if camC else ()):
        cam.solve(LmG, idx)
        cam._face_c = LmG.mean(0)
        tex_fields[key] = Vg + rbf_field(Vg, LmG, cam.residual_disp(LmG, idx))

    # 4. horneado
    imgA = cv2.imread(os.path.join(lmdir, photo_main)); imgB = cv2.imread(os.path.join(lmdir, photo_mouth))
    # cigarrillos de la foto principal: papel blanco y boquilla naranja, por debajo de la nariz
    hsv = cv2.cvtColor(imgA, cv2.COLOR_BGR2HSV)
    white = (hsv[..., 1] < 38) & (hsv[..., 2] > 205)
    orange = (hsv[..., 0] > 10) & (hsv[..., 0] < 26) & (hsv[..., 1] > 140) & (hsv[..., 2] > 165)
    zone = poly_mask(imgA.shape, camA.P2[[205, 425, 411, 433, 397, 365, 152, 136, 172, 213, 187]]) > 0.5
    cig = ((white | orange) & zone).astype(np.uint8)
    cig = cv2.morphologyEx(cig, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    fwA = np.ptp(camA.P2[FACE_OVAL, 0])
    # ceniza gris en las puntas, junto a los cigarrillos
    kk = int(fwA * 0.07) | 1
    near = cv2.dilate(cig, np.ones((kk, kk), np.uint8)) > 0
    ash = (hsv[..., 1] < 40) & (hsv[..., 2] > 125) & near & zone
    cig = np.maximum(cig, ash.astype(np.uint8))
    cig = cv2.dilate(cig, np.ones((9, 9), np.uint8), iterations=3).astype(np.float32)
    # mechones de pelo sobre la frente: líneas finas y oscuras por encima de las cejas
    brow_y = camA.P2[[70, 63, 105, 66, 107, 336, 296, 334, 293, 300], 1].min()
    fore = (poly_mask(imgA.shape, camA.P2[FACE_OVAL]) > 0.5)
    fore[int(brow_y - fwA * 0.02):] = False
    gray = cv2.cvtColor(imgA, cv2.COLOR_BGR2GRAY)
    k = max(5, int(fwA * 0.03) | 1)
    bh = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    strands = ((bh > 10) & fore).astype(np.uint8)
    strands = cv2.dilate(strands, np.ones((3, 3), np.uint8))
    imgA = cv2.inpaint(imgA, strands * 255, 5, cv2.INPAINT_TELEA)
    # se reconstruye la piel y la barba bajo los cigarrillos a partir de lo que los rodea
    imgA = cv2.inpaint(imgA, (cig > 0.5).astype(np.uint8) * 255, int(fwA * 0.03), cv2.INPAINT_TELEA)
    cig = cv2.GaussianBlur(cig, (0, 0), fwA * 0.012)
    cv2.imwrite(os.path.join(dbg, 'cig_mask.jpg'), (np.dstack([cig] * 3) * 200 + imgA * 0.4).astype(np.uint8))
    # zona de la boca y la perilla (se toma de la foto sin cigarrillos)
    lp = camA.P2[LIPS_OUT]; cc = lp.mean(0)
    mouth = poly_mask(imgA.shape, cc + (lp - cc) * [1.12, 1.35], feather=fwA * 0.02)
    validA = np.clip(1 - np.maximum(cig * 0.55, mouth), 0, 1)   # lo reconstruido cuenta menos que la otra foto
    texA, wA, (ysA, xsA, pxA) = bake(mesh, tex_fields['A'], imgA, camA, skin.shape, valid_px=validA, flash=0.12)
    lpB = camB.P2[LIPS_OUT]; ccB = lpB.mean(0); fwB = np.ptp(camB.P2[FACE_OVAL, 0])
    mouthB = poly_mask(imgB.shape, ccB + (lpB - ccB) * [1.45, 2.4], feather=fwB * 0.05)
    texB, wB, _ = bake(mesh, tex_fields['B'], imgB, camB, skin.shape, valid_px=mouthB, flash=0.12)

    beard_tex = None
    if camC:
        imgC = cv2.imread(os.path.join(lmdir, photo_now))
        bC, gC, zC, lC = beard_maps(imgC, camC)
        cv2.imwrite(os.path.join(dbg, 'beard_now.jpg'), np.dstack([bC * 255, gC * 255 * bC, zC * 120]).astype(np.uint8))
        texC, wC, (ys, xs, pxC) = bake(mesh, tex_fields['C'], imgC, camC, skin.shape, flash=0.0)
        TH, TW = skin.shape[:2]
        dens = np.zeros((TH, TW), np.float32); grey = np.zeros((TH, TW), np.float32); zone_t = np.zeros((TH, TW), np.float32)
        dens[ys, xs] = R.sample(bC, pxC)[:, 0]; grey[ys, xs] = R.sample(gC, pxC)[:, 0]; zone_t[ys, xs] = R.sample(np.ascontiguousarray(zC * (1 - lC)), pxC)[:, 0]   # los labios, de la foto neutra
        dens *= wC
        _, _, zA, lA = beard_maps(imgA, camA)
        _, zone_t, _ = bake(mesh, tex_fields['A'], imgA, camA, skin.shape, valid_px=np.ascontiguousarray(zA * (1 - lA)), exclude_eyes=False)
        beard_tex = (texC, wC, dens, grey, zone_t)

    # color: la foto de la boca al tono de la principal (mejillas de ambas)
    def cheek_mask(cam, shape):
        m = np.zeros(shape[:2], np.float32)
        for poly in CHEEKS: m = np.maximum(m, poly_mask(shape, cam.P2[poly]))
        return m
    stA = lab_stats(imgA, cheek_mask(camA, imgA.shape)); stB = lab_stats(imgB, cheek_mask(camB, imgB.shape))
    texB = color_transfer(np.clip(texB, 0, 255).astype(np.uint8), stB, stA, amount=(0.9, 0.9, 0.9)).astype(np.float32)
    # la piel base de MakeHuman al tono de Juan (cuello, orejas y cuerpo a juego con la cara)
    face_tex = texA.copy()
    tot = np.clip(wA + wB, 1e-6, None)
    both = (wA + wB) > 1e-3
    face_tex[both] = (texA[both] * wA[both, None] + texB[both] * wB[both, None]) / tot[both, None]
    wface = np.clip(np.maximum(wA, wB) + np.minimum(wA, wB), 0, 1)
    # algo más de contraste en la cara (la perilla y las cejas, tan oscuras como en la foto principal)
    m = wface > 0.5
    lab = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    Lm_ = np.median(lab[m, 0])
    lab[..., 0] = np.clip(Lm_ + (lab[..., 0] - Lm_) * 1.18, 0, 255)
    face_tex = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    if beard_tex is not None:
        texC, wC, dens, grey, zone_t = beard_tex
        # la cara de la foto principal al tono actual (luz natural de la foto nueva)
        def cheek_mask(cam, shape):
            m = np.zeros(shape[:2], np.float32)
            for poly in CHEEKS: m = np.maximum(m, poly_mask(shape, cam.P2[poly]))
            return m
        stC = lab_stats(imgC, cheek_mask(camC, imgC.shape))
        face_tex = color_transfer(np.clip(face_tex, 0, 255).astype(np.uint8), stA, stC, amount=(0.6, 0.8, 0.8)).astype(np.float32)
        # barba actual: la barba real (y nítida) de la foto principal, envejecida pelo a pelo con las canas de la foto
        # nueva, y extendida por la mandíbula y las mejillas, donde ahora también tiene barba
        lab = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
        Lf = lab[..., 0]
        skin_L = np.percentile(Lf[(zone_t < 0.05) & (wface > 0.9)], 60)
        hair = np.clip((skin_L - Lf - 12) / 45, 0, 1) * zone_t           # dónde ya hay pelo oscuro
        locC = cv2.GaussianBlur(texC, (0, 0), 3.0)
        LC = cv2.cvtColor(np.clip(locC, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB)[..., 0].astype(np.float32)
        ok = (wC > 0.6) & (zone_t > 0.5)
        lo, hi = (np.percentile(LC[ok], 15), np.percentile(LC[ok], 95)) if ok.sum() > 50 else (80, 160)
        g = np.clip((LC - lo) / max(hi - lo, 1), 0, 1) * 0.75 + 0.1      # fracción de canas: bigote ~0,1, barbilla ~0,85
        g = g * wC + 0.4 * (1 - wC)                                      # donde la foto nueva no lo ve, el valor típico
        g = cv2.GaussianBlur(g, (0, 0), 6)
        grey_col = np.array([150, 153, 160], np.float32)
        dark_col = np.array([34, 38, 46], np.float32)
        # canas: trazos claros sobre la barba que ya hay
        wh1 = stubble((TH, TW), hair * g * 0.8, seed=21, length=(4, 9), count_scale=1.0)
        bt = face_tex * (1 - wh1[..., None] * 0.8) + grey_col * wh1[..., None] * 0.8
        # pelo nuevo donde ahora hay barba y antes no (mandíbula y mejillas bajas)
        more = np.clip(zone_t * (1 - hair) * 0.8, 0, 1)
        bt = bt * (1 - 0.15 * more[..., None])
        dk = stubble((TH, TW), more * (1 - g), seed=5, length=(4, 9), count_scale=1.2)
        wh = stubble((TH, TW), more * g, seed=9, length=(4, 9), count_scale=1.2)
        bt = bt * (1 - dk[..., None] * 0.85) + dark_col * dk[..., None] * 0.85
        bt = bt * (1 - wh[..., None] * 0.75) + grey_col * wh[..., None] * 0.75
        # marcas de la edad (frente, entrecejo, pliegues junto a la nariz): el detalle fino de la foto actual,
        # sin su color, sobre la piel de la cara (fuera de ojos, boca y barba)
        Lc_img = cv2.cvtColor(imgC, cv2.COLOR_BGR2LAB)[..., 0].astype(np.float32)
        hp = Lc_img - cv2.GaussianBlur(Lc_img, (0, 0), 3.0)
        hp = np.clip(hp, -18, 18)
        detail = np.zeros((TH, TW), np.float32)
        detail[ys, xs] = R.sample(np.ascontiguousarray(hp), pxC)[:, 0]
        keep = wC * (1 - np.clip(zone_t * 1.5, 0, 1))
        detail = cv2.GaussianBlur(detail, (0, 0), 1.0) * keep * 0.7
        labf = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
        labf[..., 0] = np.clip(labf[..., 0] + detail, 0, 255)
        face_tex = cv2.cvtColor(labf.astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
        zsoft = cv2.GaussianBlur(np.clip(zone_t * 1.2, 0, 1), (0, 0), 2)
        face_tex = face_tex * (1 - zsoft[..., None]) + bt * zsoft[..., None]
        wface = np.maximum(wface, zsoft)
    base_lab_mask = np.zeros(skin.shape[:2], np.float32)
    base_lab_mask[wA > 0.95] = 1
    st_base = lab_stats(skin, base_lab_mask)
    st_face = lab_stats(np.clip(face_tex, 0, 255).astype(np.uint8), base_lab_mask)
    base2 = color_transfer(skin, st_base, st_face, amount=(0.85, 0.9, 0.9)).astype(np.float32)
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    # cuero cabelludo: oscuro y con textura de pelo corto bajo el borde del pelo (la línea del pelo no queda dura)
    y_top = landmarks_of(corr, Vg, [10])[0, 1]
    vy = Vg[:, 1]
    scalp_v = smoothstep(y_top - 0.34, y_top + 0.02, vy)
    TH, TW = skin.shape[:2]
    uvp = np.stack([mesh.tuv.reshape(-1, 2)[:, 0] * TW, (1 - mesh.tuv.reshape(-1, 2)[:, 1]) * TH], 1)
    utris = np.arange(len(uvp)).reshape(-1, 3)
    head = np.where(Vg[mesh.tris].mean(1)[:, 1] > y_top - 1.2)[0]
    uids = R.raster_ids(uvp, np.zeros(len(uvp)), utris[head], TW, TH)
    ys_, xs_, k_, bc_ = R.barycentric(uids, uvp, utris[head])
    scalp = np.zeros((TH, TW), np.float32)
    scalp[ys_, xs_] = (scalp_v[mesh.tris[head][k_]] * bc_).sum(1)
    scalp = cv2.GaussianBlur(scalp, (0, 0), 3)
    rng = np.random.default_rng(3)
    hairs = rng.random((TH, TW)).astype(np.float32)
    hairs = cv2.GaussianBlur(hairs, (0, 0), 0.7)
    hair_col = np.array([20, 24, 30], np.float32)   # BGR: castaño casi negro
    dens = np.clip(scalp * (0.75 + 0.5 * (hairs - 0.5)), 0, 0.92)[..., None]
    base2 = base2 * (1 - dens) + hair_col * dens
    out = pyr_blend(face_tex, base2, wsoft * (1 - scalp), levels=5)
    out = np.clip(out, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(HERE, 'juan_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 92])

    # debug: zona de la cara en la textura
    ysx = np.argwhere(wface > 0.1); y0, x0 = ysx.min(0); y1, x1 = ysx.max(0)
    cv2.imwrite(os.path.join(dbg, 'face_tex.jpg'), out[max(0, y0 - 40):y1 + 40, max(0, x0 - 40):x1 + 40])
    ov = imgA.copy()
    px, _ = camA.project(landmarks_of(corr, tex_fields['A'], idx))
    for (x, y) in px.astype(int): cv2.circle(ov, (x, y), 2, (0, 255, 0), -1)
    for (x, y) in camA.P2[idx].astype(int): cv2.circle(ov, (x, y), 1, (0, 0, 255), -1)
    cv2.imwrite(os.path.join(dbg, 'fit_overlay.jpg'), ov)
    np.savez_compressed(os.path.join(HERE, 'juan_fit.npz'), offset=Mesh.to_blender(disp_geo), skin=np.array('juan_skin.jpg'))
    print('máx. desplazamiento %.1f mm' % (np.abs(disp_geo).max() * 100), '· escrito juan_fit.npz y juan_skin.jpg')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], a[1], a[2], a[3], a[4] if len(a) > 4 else None)
