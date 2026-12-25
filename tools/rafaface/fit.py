"""Cara de Rafa a partir de sus dos fotos del 25-12-2026 (una de frente y una de perfil). Este guion es también la base
de los de Juanma y Miguel (tools/juanmaface/fit.py y tools/miguelface/fit.py), que lo cargan con su propia ficha (CFG).
Las funciones de render, correspondencias, cámaras, campo RBF y horneado salen de tools/juanface/fit.py, y las de varias
fotos, de tools/juanface/multivista.py.

  Fotos (en photos/, no se publican; el ajuste usa los recortes de la cabeza, ampliados):
    A  <nombre>_a_head.jpg       de frente: manda en la forma vista de frente y en la textura de la cara
    G  <nombre>_a_head_flip.jpg  su reflejo: relleno y simetría
    P  <nombre>_p_head.jpg       perfil derecho. MediaPipe no encuentra caras de perfil, así que sus puntos están marcados
                                 a mano (CFG['perfil']): con ellos se saca la cámara de esa foto, se corrige el relieve de
                                 la línea media (frente, nariz, labios, barbilla), que la foto de frente no ve, y se hornea
                                 el lado de la cabeza (mejilla, oreja, sien, patilla); el otro lado, con su reflejo

  1. Correspondencias entre los 478 puntos de MediaPipe y la cabeza de MakeHuman (render frontal).
  2. Forma de frente (multivista.forma, con la foto y su reflejo) y relieve con el perfil (relieve_perfil).
  3. Textura: la de frente, sin su luz (multivista.sin_luz); el perfil y su reflejo, igualados de color y de luz a ella.
  4. Lo que no ve ninguna foto: pelo corto pintado (CFG['pelo']) y barba por debajo de la mandíbula (CFG['barba']).

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py rafa_dump.npz .
Escribe rafa_fit.npz (desplazamientos) y rafa_skin.jpg (textura); en _debug/ quedan imágenes para revisar.
"""
import os, sys, json, subprocess, importlib.util
import numpy as np
import cv2
from scipy.interpolate import RBFInterpolator

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('multivista', os.path.join(HERE, '..', 'juanface', 'multivista.py'))
M = importlib.util.module_from_spec(_spec); sys.modules['multivista'] = M; _spec.loader.exec_module(M)
J, R = M.J, M.R
FACE_OVAL, L_EYE, R_EYE, LIPS_OUT, LIPS_IN, JAW, BROWS = M.FACE_OVAL, M.L_EYE, M.R_EYE, M.LIPS_OUT, M.LIPS_IN, M.JAW, M.BROWS
sst, poly_mask, lab_stats, color_transfer, pyr_blend = J.smoothstep, J.poly_mask, J.lab_stats, J.color_transfer, J.pyr_blend

FOCAL = 1790.0     # focal (px) de las fotos enteras (1449 × 2576, el gran angular normal de un móvil: unos 24 mm equivalentes)
ESCALA = 2.5       # ampliación de los recortes de la cabeza
MEDIA = (10, 9, 168, 6, 4, 2, 0, 17, 18, 199, 152)     # línea media, de la frente a la barbilla (puntos de MediaPipe)

CFG = dict(
    nombre='rafa', dir=HERE,
    # recortes de la cabeza en las fotos enteras (x0, y0, x1, y1)
    recorte=dict(a=(440, 180, 960, 760), p=(420, 120, 980, 760)),
    # foto de perfil (píxeles del recorte ampliado): línea media, comisura del ojo derecho (33) y su oreja derecha
    perfil=dict(puntos={10: (1062, 470), 9: (1092, 600), 168: (1083, 690), 4: (1180, 893), 2: (1100, 952), 0: (1103, 1012),
                        17: (1088, 1082), 18: (1062, 1108), 199: (1078, 1168), 152: (1030, 1232), 33: (992, 716)},
                oreja=dict(arriba=(545, 640), abajo=(600, 897), atras=(455, 725)),
                craneo=dict(alto=(650, 165), atras=(240, 620)),
                # lo que vale de la foto para la textura (fuera, el fondo y la ropa): contorno de la cabeza y el cuello
                valido=[(1050, 440), (900, 250), (650, 170), (420, 230), (270, 400), (240, 620), (300, 900), (360, 1080), (520, 1250),
                        (780, 1330), (960, 1290), (1040, 1235), (1085, 1170), (1075, 1105), (1100, 1080), (1085, 1040), (1112, 1010),
                        (1108, 955), (1185, 900), (1140, 800), (1088, 690), (1100, 610)]),
    craneo=(0.26, 0.18),                         # cuánto se encoge el cráneo de MakeHuman por arriba y por detrás (craneo_menos)
    tono=(1.12, 0.93, 1.5),                    # saturación, brillo y giro del tono finales (multivista.tono_final)
    piel_lisa=0.35,                            # cuánto se alisa la piel (0 = tal cual: sus pecas y poros son suyos)
    # pelo pintado en el cuero cabelludo (debajo del pelo en volumen de tools/mkchars.py): línea del pelo en dm sobre los
    # ojos (front) y sobre las orejas (side), entradas (recede) y color BGR (None = medido en la foto de perfil)
    pelo=dict(front=0.54, side=0.3, recede=0.03, color=None, fuerza=1.0, canas=0.08),
    barba=dict(fuerza=0.45),                   # barba por debajo de la mandíbula, donde no llegan las fotos (0 = nada)
)


def zona_barba(im, cam):
    """Zona de la barba en una foto de frente (0..1 por píxel): de la línea que va de cada oreja a la aleta de la nariz y
    por debajo de ella, hasta algo por debajo de la mandíbula; sin los labios."""
    P = cam.P2; fw = np.ptp(P[FACE_OVAL, 0])
    jaw = P[JAW] + (P[JAW] - P[JAW].mean(0)) * 0.06                # (JAW va de su oreja izquierda, 454, a la derecha, 234)
    lado = lambda o, c, n: [P[o], 0.5 * (P[o] + P[c]) + [0, -0.03 * fw], P[n] + [0, 0.035 * fw]]
    arriba = lado(234, 61, 48) + [P[2] + [0, 0.012 * fw]] + lado(454, 291, 278)[::-1]
    m = poly_mask(im.shape, np.concatenate([jaw, np.array(arriba)]), feather=fw * 0.03)
    lp = P[LIPS_OUT]; cc = lp.mean(0)
    return m * (1 - poly_mask(im.shape, cc + (lp - cc) * [1.02, 1.08], feather=fw * 0.012))


def gafas_cajas(im, cajas, umbral):
    """Máscara de la montura dentro de unas cajas (x0, y0, x1, y1): lo oscuro."""
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); m = np.zeros(g.shape, np.uint8)
    for x0, y0, x1, y1 in cajas: m[y0:y1, x0:x1] = (g[y0:y1, x0:x1] < umbral) * 255
    return m


def gafas_frente(im, cam, gf):
    """Máscara de las gafas en la foto de frente: la montura (lo oscuro y sin color) y los reflejos de los cristales, en la
    franja que va de las cejas a la punta de la nariz; sin los ojos (que no se hornean)."""
    P = cam.P2; fw = np.ptp(P[FACE_OVAL, 0]); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    x0, x1 = int(P[FACE_OVAL, 0].min() - 0.02 * fw), int(P[FACE_OVAL, 0].max() + 0.02 * fw)
    y0, y1 = int(min(P[105, 1], P[334, 1]) - gf.get('arriba', 0.1) * fw), int(P[4, 1] + gf.get('abajo', 0.04) * fw)
    m = np.zeros(g.shape, np.uint8)
    m[y0:y1, x0:x1] = (g[y0:y1, x0:x1] < gf.get('umbral', 80)) * 255
    ye = int(0.25 * (P[33, 1] + P[133, 1] + P[362, 1] + P[263, 1]))   # los reflejos de los cristales, solo de los ojos para abajo
    m[ye:y1, x0:x1] |= ((g[ye:y1, x0:x1] > gf.get('brillo', 238)) * 255).astype(np.uint8)
    ojos = np.zeros(g.shape, np.float32)
    for poly in (L_EYE, R_EYE):
        p = P[poly]; cc = p.mean(0); ojos = np.maximum(ojos, poly_mask(im.shape, cc + (p - cc) * [1.0, 1.2]))
    m[ojos > 0.5] = 0
    nx0, nx1 = int(min(P[48, 0], P[278, 0]) - 0.01 * fw), int(max(P[48, 0], P[278, 0]) + 0.01 * fw)
    m[int(P[4, 1] - 0.03 * fw):, nx0:nx1] = 0                      # (los agujeros de la nariz no son montura)
    return m


def sin_gafas(im, m, crece=13):
    """Rellena la montura (máscara m, algo engordada) con la piel de alrededor."""
    m = cv2.dilate(cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (crece, crece)))
    return cv2.inpaint(im, m, 7, cv2.INPAINT_TELEA)


def camara(c, im_shape, recorte, flip=False):
    """Punto principal y focal de un recorte ampliado de la foto entera (la cabeza no está en el centro de la foto)."""
    x0, y0 = recorte[:2]
    ppx = (1449 / 2 - x0) * ESCALA; c.pp = ((im_shape[1] - 1 - ppx) if flip else ppx, (2576 / 2 - y0) * ESCALA); c.f_fijo = FOCAL * ESCALA
    return c


def preparar(cfg):
    """Recortes de la cabeza (ampliados), el reflejo del de frente y los puntos de MediaPipe."""
    n, d = cfg['nombre'], cfg['dir']
    for s, (x0, y0, x1, y1) in cfg['recorte'].items():
        dst = os.path.join(d, f'photos/{n}_{s}_head.jpg')
        if not os.path.exists(dst):
            im = cv2.resize(cv2.imread(os.path.join(d, f'photos/{n}_{s}.jpg'))[y0:y1, x0:x1], None, fx=ESCALA, fy=ESCALA, interpolation=cv2.INTER_LANCZOS4)
            cv2.imwrite(dst, im, [cv2.IMWRITE_JPEG_QUALITY, 96])
    a, g = f'photos/{n}_a_head.jpg', f'photos/{n}_a_head_flip.jpg'
    if not os.path.exists(os.path.join(d, g)): cv2.imwrite(os.path.join(d, g), cv2.flip(cv2.imread(os.path.join(d, a)), 1), [cv2.IMWRITE_JPEG_QUALITY, 96])
    lmp = os.path.join(d, 'photos.json')
    if not os.path.exists(lmp) or any(f not in json.load(open(lmp)) for f in (a, g)):
        subprocess.run(['node', 'lm.mjs', 'photos.json', a, g], cwd=d, check=True, stdout=subprocess.DEVNULL)
    return json.load(open(lmp)), a, g, f'photos/{n}_p_head.jpg'


class Espejo:
    """La cámara de una foto vista en su reflejo (la foto volteada): ve el otro lado de la cabeza."""
    def __init__(self, c, W):
        Sx = np.diag([-1.0, 1.0, 1.0]); Rm, _ = cv2.Rodrigues(c.rv)
        self.rv, _ = cv2.Rodrigues(Sx @ Rm @ Sx); self.tv = Sx @ c.tv.reshape(3, 1)
        self.f = c.f; self.pp = (W - 1 - c.pp[0], c.pp[1]); self.W, self.H = c.W, c.H
    cam_points = J.PhotoCam.cam_points; project = J.PhotoCam.project


def camara_perfil(cfg, im, lm3, Vg, ears):
    """Cámara de la foto de perfil, de sus puntos marcados a mano. Devuelve la cámara y, de cada punto, nombre, punto 3D,
    píxel marcado y peso."""
    pf = cfg['perfil']
    c = J.PhotoCam.__new__(J.PhotoCam); c.W, c.H = im.shape[1], im.shape[0]; camara(c, im.shape, cfg['recorte']['p']); c.f = c.f_fijo
    nom, X, P, pes = [], [], [], []
    for i, p in pf['puntos'].items(): nom.append(str(i)); X.append(lm3(i)); P.append(p); pes.append(3)
    Ve = Vg[ears & (Vg[:, 0] < 0)]                                  # su oreja derecha (la del modelo es genérica: pesa menos)
    for k, v in (('arriba', Ve[Ve[:, 1].argmax()]), ('abajo', Ve[Ve[:, 1].argmin()]), ('atras', Ve[Ve[:, 2].argmin()])):
        nom.append('oreja ' + k); X.append(v); P.append(pf['oreja'][k]); pes.append(2)
    X = np.array(X); P = np.array(P, float); rep_ = np.repeat(np.arange(len(X)), pes)
    o = X * J.UNIT * J.FLIP
    R0 = np.array([[0, 0, -1.0], [0, 1, 0], [1, 0, 0]]); rv0, _ = cv2.Rodrigues(R0)      # desde su derecha: mira hacia la derecha de la foto
    d = 60.0; c0 = (o @ R0.T).mean(0)
    t0 = np.array([(P[:, 0].mean() - c.pp[0]) * d / c.f - c0[0], (P[:, 1].mean() - c.pp[1]) * d / c.f - c0[1], d - c0[2]]).reshape(3, 1)
    _, c.rv, c.tv = cv2.solvePnP(o[rep_], P[rep_], c.K(c.f), None, rvec=rv0, tvec=t0, useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
    return c, nom, X, P


def relieve_perfil(cfg, mesh, corr, idx, disp, im, ears, pasadas=3, log=print):
    """Corrige el relieve de la línea media con la foto de perfil: cada punto marcado se lleva (hacia delante o atrás, y
    una parte hacia arriba o abajo) a donde cae en la foto; el resto de la cara lo sigue con suavidad y los lados quedan
    quietos. Devuelve el desplazamiento nuevo y la cámara."""
    V = mesh.V
    fijos = [i for i in set(FACE_OVAL) | {33, 133, 362, 263, 50, 280, 61, 291, 205, 425} if corr[i] is not None and i not in MEDIA]
    for it in range(pasadas + 1):
        Vg = V + disp
        lm3 = lambda i: J.landmarks_of(corr, Vg, [i])[0]
        c, nom, X, P = camara_perfil(cfg, im, lm3, Vg, ears)
        px, z = c.project(X); Jc = c.jacobians(X); mm = 100 * z / c.f / J.UNIT        # mm por píxel
        if it in (0, pasadas):
            log('perfil (%s): cámara a %.0f cm; lo que le falta a cada punto del modelo (mm; + delante, + abajo):' % ('antes' if it == 0 else 'después', z.mean()))
            log('   ' + '  '.join('%s %+.1f/%+.1f' % (n_, (a[0] - b[0]) * m_, (a[1] - b[1]) * m_) for n_, a, b, m_ in zip(nom, P, px, mm)))
        if it == pasadas: break
        ctl, D = [], []
        for k, n_ in enumerate(nom):
            if not n_.isdigit() or int(n_) not in MEDIA: continue
            d3 = np.linalg.pinv(Jc[k]) @ (P[k] - px[k]); d3[0] = 0; d3[1] *= 0.35
            nrm = np.linalg.norm(d3); d3 *= min(1.0, 0.16 / max(nrm, 1e-9))                # como mucho 16 mm por pasada
            ctl.append(X[k]); D.append(d3 * 0.85)
        F = J.landmarks_of(corr, Vg, fijos)
        lejos = Vg[(np.linalg.norm(Vg - np.mean(ctl, 0), axis=1) > 1.5) & (np.linalg.norm(Vg - np.mean(ctl, 0), axis=1) < 4.5)]
        lejos = lejos[np.random.default_rng(0).choice(len(lejos), min(500, len(lejos)), replace=False)]
        pts = np.concatenate([ctl, F, lejos]); vals = np.concatenate([D, np.zeros((len(F) + len(lejos), 3))])
        rbf = RBFInterpolator(pts, vals, kernel='thin_plate_spline', smoothing=0.01)
        reg = np.where(np.linalg.norm(Vg - np.mean(ctl, 0), axis=1) < 4.5)[0]
        f = np.zeros_like(V); f[reg] = rbf(Vg[reg]); f[:, 0] = 0
        disp = disp + f
    return disp, c


def hornear(mesh, Vt, img, cam, skin_shape, valido):
    """Hornea una foto en la textura con una cámara cualquiera (sin puntos de MediaPipe): pesa lo que la cámara ve de
    frente y solo donde la foto vale (valido, máscara 0..1 en píxeles)."""
    H, W = img.shape[:2]
    qp, depth = cam.project(Vt); qz = -depth
    zb = R.raster_ids(qp, qz, mesh.tris, W, H)
    ys, xs, tt, bc = R.barycentric(zb, qp, mesh.tris)
    zbuf = np.full((H, W), -1e9, np.float32); zbuf[ys, xs] = (qz[mesh.tris[tt]] * bc).sum(1)
    Rm, _ = cv2.Rodrigues(cam.rv)
    nrm = (R.vertex_normals(Vt, mesh.tris) * J.FLIP) @ Rm.T
    C = cam.cam_points(Vt); view = -C / np.linalg.norm(C, axis=1, keepdims=True)
    facing_v = (nrm * view).sum(1)
    TH, TW = skin_shape[:2]
    uvp = np.stack([mesh.tuv.reshape(-1, 2)[:, 0] * TW, (1 - mesh.tuv.reshape(-1, 2)[:, 1]) * TH], 1)
    utris = np.arange(len(uvp)).reshape(-1, 3)
    sel = np.where(Vt[mesh.tris].mean(1)[:, 1] > Vt[:, 1].max() - 4.0)[0]          # la cabeza y el cuello
    uids = R.raster_ids(uvp, np.zeros(len(uvp)), utris[sel], TW, TH)
    ys, xs, k, bc = R.barycentric(uids, uvp, utris[sel])
    tri_v = mesh.tris[sel][k]
    px = (qp[tri_v] * bc[:, :, None]).sum(1); pz = (qz[tri_v] * bc).sum(1); fz = (facing_v[tri_v] * bc).sum(1)
    dentro = (px[:, 0] >= 0) & (px[:, 0] < W - 1) & (px[:, 1] >= 0) & (px[:, 1] < H - 1)
    col = R.sample(img, px).astype(np.float32)
    xi = np.clip(px[:, 0].astype(int), 0, W - 1); yi = np.clip(px[:, 1].astype(int), 0, H - 1)
    vis = (pz >= zbuf[yi, xi] - 0.012 * np.ptp(qz) - 0.5).astype(np.float32)
    w = vis * sst(0.3, 0.65, fz) * valido[yi, xi] * dentro
    tex = np.zeros((TH, TW, 3), np.float32); wt = np.zeros((TH, TW), np.float32)
    tex[ys, xs] = col[:, :3]; wt[ys, xs] = w
    return tex, wt


def main(cfg, dump):
    n, lmdir = cfg['nombre'], cfg['dir']
    mesh = J.Mesh(dump); dd = np.load(dump)
    MPFB = os.environ.get('MPFB_DATA', os.path.expanduser('~/.config/blender/4.5/mpfb/data'))
    skin = cv2.imread(mesh.skin_path)
    if skin.shape[0] > 2048: skin = cv2.resize(skin, (2048, 2048), interpolation=cv2.INTER_AREA)
    eye_tex = cv2.imread(os.path.join(MPFB, 'eyes/materials/brown_eye.png'))
    brow_tex = cv2.imread(os.path.join(MPFB, 'eyebrows/eyebrow009/eyebrow009.png'), cv2.IMREAD_UNCHANGED)
    dbg = os.path.join(lmdir, '_debug'); os.makedirs(dbg, exist_ok=True)
    TH, TW = skin.shape[:2]
    lmj, fa, fg, fp = preparar(cfg)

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

    # 2. forma: de frente (la foto y su reflejo) y relieve con el perfil
    imA, imG, imP = (cv2.imread(os.path.join(lmdir, f)) for f in (fa, fg, fp))
    camA = camara(J.PhotoCam(lmj, fa), imA.shape, cfg['recorte']['a']); camG = camara(J.PhotoCam(lmj, fg), imG.shape, cfg['recorte']['a'], flip=True)
    if cfg.get('focal_a'):                                        # (foto de frente que no es un recorte de una entera de móvil: focal en píxeles y centro del recorte)
        for c_ in (camA, camG): c_.pp = (imA.shape[1] / 2, imA.shape[0] / 2); c_.f_fijo = cfg['focal_a']
    if cfg.get('gafas'):                                          # las gafas se quitan de las fotos (en el juego las lleva en 3D)
        if cfg['gafas'].get('trazos'):                            # la montura, marcada a mano: (grosor, puntos) de cada tramo
            mA = np.zeros(imA.shape[:2], np.uint8)
            for g_, t_ in cfg['gafas']['trazos']: cv2.polylines(mA, [np.array(t_, np.int32)], False, 255, g_, cv2.LINE_8)
            mA = cv2.dilate(mA, np.ones((9, 9), np.uint8)); v_ = (mA == 0).astype(np.float32); f_ = imA.astype(np.float32)
            for sg_ in (9, 18):                                   # (relleno suave, sin los trazos que deja INPAINT_TELEA en tramos anchos)
                d_ = cv2.GaussianBlur(v_, (0, 0), sg_)[..., None]; rel = cv2.GaussianBlur(f_ * v_[..., None], (0, 0), sg_) / np.maximum(d_, 1e-3)
                f_ = np.where((mA > 0)[..., None] & (d_ > 0.02), rel, f_); v_ = np.maximum(v_, (d_[..., 0] > 0.02) * 1.0).astype(np.float32)
            bl = cv2.GaussianBlur((mA > 0).astype(np.float32), (0, 0), 3)[..., None]; imA = np.clip(imA * (1 - bl) + f_ * bl, 0, 255).astype(np.uint8)
        else: imA = sin_gafas(imA, gafas_frente(imA, camA, cfg['gafas']))
        imG = cv2.flip(imA, 1)
        imP = sin_gafas(imP, gafas_cajas(imP, cfg['gafas']['perfil'], cfg['gafas'].get('umbral', 80)))
        cv2.imwrite(os.path.join(dbg, 'sin_gafas_A.jpg'), imA); cv2.imwrite(os.path.join(dbg, 'sin_gafas_P.jpg'), imP)
    for k_, z_ in cfg.get('detalle', {}).get('oscuro', []):       # (bigote y lados de la barba: más oscuros que la perilla; sin_luz los aclara de más)
        mk_ = poly_mask(imA.shape, np.array(z_, float), feather=20)[..., None]; imA = np.clip(imA * (1 - (1 - k_) * mk_), 0, 255).astype(np.uint8); imG = cv2.flip(imA, 1)
    es = lambda S_: np.array([i in S_ for i in idx])
    lips = es(set(LIPS_OUT) | set(LIPS_IN)); jaw = es(set(JAW)); oval = es(set(FACE_OVAL))
    ry = np.array(rl['faces'][0]['lm'])[:, 1]
    bajo = np.array([ry[i] > ry[2] for i in idx]) & ~oval
    rig = cfg.get('rigido')                                                     # None = todos los puntos son rígidos (cara seria)
    pnp = None if rig is None else ~(lips | bajo | jaw)
    lw = None
    if rig is not None: lw = np.ones(len(idx)); lw[bajo] = 0.0 if cfg.get('sin_boca') else rig * 0.4; lw[jaw] = rig; lw[lips] = 0.0
    vistas = [dict(cam=camA, w=1.0, lw=lw, pnp=pnp, nombre='A de frente'), dict(cam=camG, w=1.0, lw=lw, pnp=pnp, nombre='G reflejo')]
    disp = M.forma(mesh, corr, idx, vistas, pasadas=4, simetria=cfg.get('simetria', 0.5))
    if cfg.get('craneo'): disp = disp + craneo_menos(mesh.V + disp, dd['ears_mask'], cfg['craneo'])
    disp, camP = relieve_perfil(cfg, mesh, corr, idx, disp, imP, dd['ears_mask'])
    disp, n_int, d_int = M.interior_sigue(mesh, disp, dd['body_mask'])
    print('interior: %d vértices siguen a la piel de delante (corrección máx. %.1f mm)' % (n_int, d_int * 100))
    Vg = mesh.V + disp
    LmG = J.landmarks_of(corr, Vg, idx)
    def lm3(i, alt=()):
        for k in (i,) + tuple(alt):
            if corr[k] is not None: return J.landmarks_of(corr, Vg, [k])[0]
        raise KeyError(i)
    camP = camara_perfil(cfg, imP, lm3, Vg, dd['ears_mask'])[0]
    ojo_y = 0.25 * (lm3(33)[1] + lm3(133)[1] + lm3(362)[1] + lm3(263)[1]); ears = dd['ears_mask']
    # el cráneo de la foto de perfil junto al del modelo (para la ficha de tools/mkchars.py)
    de = lambda pix, eje, valor: _de_foto(camP, pix, eje, valor)
    bm = dd['body_mask']                                       # (solo la piel: la malla trae también piezas de ayuda)
    cr = cfg['perfil']['craneo']; alto = de(cr['alto'], 0, 0.0); atras = de(cr['atras'], 0, 0.0)
    print('cráneo: en la foto de perfil, lo más alto %.1f cm sobre los ojos y lo más atrasado %.1f cm por detrás de la oreja; en el modelo, %.1f y %.1f'
          % (10 * (alto[1] - ojo_y), 10 * (Vg[ears, 2].min() - atras[2]), 10 * (Vg[bm, 1].max() - ojo_y), 10 * (Vg[ears, 2].min() - Vg[bm & (Vg[:, 1] > ojo_y), 2].min())))

    # 3. horneado
    head_tris = np.where(Vg[mesh.tris].mean(1)[:, 1] > lm3(10)[1] - 3.4)[0]
    tp = M.puntos_texel(mesh, Vg, head_tris, TW, TH)
    ys, xs, Pt, tv, bc = tp
    def a_textura(valor_v):
        o = np.zeros((TH, TW), np.float32); o[ys, xs] = (valor_v[tv] * bc).sum(1); return o
    tex, wt, piel = {}, {}, {}
    for k, c_, im_ in (('A', camA, imA), ('G', camG, imG)):
        campo = M.campo_textura(c_, Vg, LmG, idx, pnp)
        vp = None
        if cfg.get('boca_abierta'):                               # enseña los dientes: lo de entre los labios no se hornea
            lp = c_.P2[LIPS_OUT if cfg.get('sin_boca') else LIPS_IN]; cc = lp.mean(0); vp = 1 - poly_mask(im_.shape, cc + (lp - cc) * cfg['boca_abierta'], feather=np.ptp(c_.P2[FACE_OVAL, 0]) * 0.012)
        t_, w_, (y2, x2, px) = J.bake(mesh, campo, im_, c_, skin.shape, valid_px=vp)
        pm, _, _ = M.piel_en_foto(im_, c_)
        pt = np.zeros((TH, TW), np.float32); pt[y2, x2] = R.sample(np.ascontiguousarray(pm), px)[:, 0]
        wt[k] = np.clip(w_, 0, 1); piel[k] = pt
        if k == 'A':                                              # zona de la barba en la foto de frente, llevada a la textura
            zb_ = np.zeros((TH, TW), np.float32); zb_[y2, x2] = R.sample(np.ascontiguousarray(zona_barba(im_, c_)), px)[:, 0]
            if cfg.get('detalle', {}).get('zona'):               # contorno de la barba marcado en la foto
                zb_ = np.zeros((TH, TW), np.float32); zb_[y2, x2] = R.sample(np.ascontiguousarray(poly_mask(im_.shape, np.array(cfg['detalle']['zona'], float), feather=26) * zona_barba(im_, c_) ** 0.3), px)[:, 0]
        tex[k] = M.sin_luz(t_, wt[k], mesh, Vg, pt, tp, fuerza=cfg.get('sin_luz', 0.7), nombre=k)
        ov = im_.copy(); pxl, _ = c_.project(J.landmarks_of(corr, campo, idx))
        for (x, y) in pxl.astype(int): cv2.circle(ov, (int(x), int(y)), 3, (0, 255, 0), -1)
        for (x, y) in c_.P2[idx].astype(int): cv2.circle(ov, (int(x), int(y)), 2, (0, 0, 255), -1)
        cv2.imwrite(os.path.join(dbg, f'ajuste_{k}.jpg'), ov)
    if cfg.get('frente_suave'):                                   # la foto de frente se va apagando hacia lo alto de la frente
        fs = cv2.GaussianBlur(a_textura(sst(lm3(10)[1] + 0.02, lm3(10)[1] - cfg['frente_suave'], Vg[:, 1])), (0, 0), 3)
    else: fs = 1.0
    val = poly_mask(imP.shape, np.array(cfg['perfil']['valido'], float), feather=12)
    tex['P'], wt['P'] = hornear(mesh, Vg, imP, camP, skin.shape, val)
    tex['Q'], wt['Q'] = hornear(mesh, Vg, cv2.flip(imP, 1), Espejo(camP, imP.shape[1]), skin.shape, cv2.flip(val, 1))
    ovp = imP.copy(); M.contorno(ovp, camP.project(Vg)[0], mesh.tris[head_tris], (0, 255, 0))
    cv2.polylines(ovp, [np.array(cfg['perfil']['valido'], np.int32)], True, (255, 0, 255), 2)
    for i, p in cfg['perfil']['puntos'].items():
        q = camP.project(lm3(i)[None])[0][0]; cv2.circle(ovp, (int(q[0]), int(q[1])), 7, (0, 255, 0), -1); cv2.circle(ovp, (int(p[0]), int(p[1])), 5, (0, 0, 255), -1)
    cv2.imwrite(os.path.join(dbg, 'ajuste_P.jpg'), ovp)
    def st(t, m): return lab_stats(np.clip(t, 0, 255).astype(np.uint8), m)
    # el perfil y su reflejo, al color y a la luz de la de frente (medidos donde las dos ven lo mismo: la mejilla)
    frente_w = np.maximum(wt['A'], wt['G'] * 0.8)
    frente_t = np.where((wt['A'] >= wt['G'] * 0.8)[..., None], tex['A'], tex['G'])
    for k in 'PQ':
        o2 = ((wt[k] > 0.5) & (frente_w > 0.5)).astype(np.float32)
        print(f'zona común {k}-frente: {int(o2.sum())} texeles')
        if o2.sum() > 300:
            tex[k] = color_transfer(np.clip(tex[k], 0, 255).astype(np.uint8), st(tex[k], o2), st(frente_t, o2), amount=(1.0, 1.0, 1.0)).astype(np.float32)
            tex[k] = M.igualar_luz(tex[k], frente_t, o2, 22, lim=(0.7, 1.5))
    pri = dict(A=1.0, G=cfg.get('reflejo', 0.45), P=0.7, Q=0.62)
    a = {k: (wt[k] * pri[k]) ** 5 for k in 'AGPQ'}
    tot = sum(a.values())
    face_tex = np.zeros_like(tex['A']); ok = tot > 1e-7
    for k in 'AGPQ': face_tex[ok] += tex[k][ok] * (a[k][ok] / tot[ok])[:, None]
    # (el desvanecido de la frente va aquí, en cuánto manda la cara sobre la piel de base, no en la mezcla entre fotos)
    wface = np.clip(np.maximum.reduce([wt['A'] * fs, wt['G'] * 0.9 * fs, wt['P'] * (0.35 + 0.65 * fs) if cfg.get('frente_suave') else wt['P'], wt['Q'] * (0.35 + 0.65 * fs) if cfg.get('frente_suave') else wt['Q']]), 0, 1) * ok
    cv2.imwrite(os.path.join(dbg, 'pesos.jpg'), (np.dstack([(a['P'] + a['Q']) / np.maximum(tot, 1e-7), a['G'] / np.maximum(tot, 1e-7), a['A'] / np.maximum(tot, 1e-7)]) * wface[..., None] * 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # 4. piel (si se pide, alisada) y lo que no ve ninguna foto
    piel_v = M.piel_vertices(Vg, lm3, LmG[:, 2].max())
    piel_m = cv2.GaussianBlur(a_textura(piel_v), (0, 0), 3) * np.clip(wface * 2 - 0.6, 0, 1)
    if cfg.get('piel_lisa', 0) > 0:
        k_ = cfg['piel_lisa']; face_tex, _ = M.piel_lisa(face_tex, piel_m, fuerza=(0.55 * k_, 0.85 * k_, 0.85 * k_))
    base_mask = ((wt['A'] > 0.9) & (piel['A'] > 0.5)).astype(np.float32)
    base2 = color_transfer(skin, lab_stats(skin, base_mask), st(face_tex, base_mask), amount=(0.88, 0.93, 0.93)).astype(np.float32)
    # la piel de base, zona a zona, a la luz y el tinte de la cara horneada (medidos donde hay foto y es piel, no pelo):
    # si no, en una cabeza calva se nota dónde acaba la foto
    lum = face_tex @ np.array([0.114, 0.587, 0.299], np.float32)
    comun = ((wface > 0.6) & (lum > 0.62 * np.median(lum[base_mask > 0.5]))).astype(np.float32)
    base2 = M.igualar_luz(base2, face_tex, comun, 45, lim=(0.7, 1.45))
    out = base2.copy()
    ear_top, ear_bot = Vg[ears, 1].max(), Vg[ears, 1].min(); ear_back, ear_front = Vg[ears, 2].min(), Vg[ears, 2].max()
    face_front_z = LmG[:, 2].max(); ear_mid = 0.5 * (ear_top + ear_bot)
    e_tex = ears[tv].any(1)
    # barba: color medido en la barbilla de la foto de frente; se pinta bajo la mandíbula, donde no llegan las fotos
    PA = camA.P2; fwA = np.ptp(PA[FACE_OVAL, 0])
    reg = poly_mask(imA.shape, np.concatenate([PA[[146, 91, 181, 84, 17, 314, 405, 321, 375]] + [0, fwA * 0.05],
                                               PA[[172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397]][::-1] - [0, fwA * 0.02]])) > 0.5
    pix = imA[reg].astype(np.float32); Lp = pix @ np.array([0.114, 0.587, 0.299])
    # (solo los pelos, no la piel de entre ellos: los más oscuros, o, si la barba es cana, los de menos color)
    if cfg.get('barba', {}).get('cana'):
        sat = (pix.max(1) - pix.min(1)) / np.maximum(pix.max(1), 1); pal_b = pix[sat < np.percentile(sat, 30)]
    else: pal_b = pix[Lp < np.percentile(Lp, 35)]
    print('barba (barbilla, foto de frente): BGR medio', pal_b.mean(0).round(0), '· oscuro', np.percentile(pal_b, 15, axis=0).round(0), '· claro', np.percentile(pal_b, 90, axis=0).round(0))
    if cfg.get('barba', {}).get('cana'): pal_b = 0.25 * pal_b + 0.75 * (pal_b.mean(1, keepdims=True) * 1.12 + 8)
    pal_b = pal_b[np.random.default_rng(1).integers(0, len(pal_b), 4000)]
    bz = 0.0
    if cfg.get('barba', {}).get('fuerza', 0) > 0:
        from scipy.spatial import cKDTree
        jw = [i for i in JAW if corr[i] is not None]
        Jl = J.landmarks_of(corr, Vg, jw)
        seg = np.concatenate([np.linspace(Jl[k], Jl[k + 1], 12, endpoint=False) for k in range(len(Jl) - 1)] + [Jl[-1:]])
        s_par = np.linspace(0, 1, len(seg))
        dist, nn = cKDTree(seg).query(Pt); Q = seg[nn]; s = s_par[nn]
        hondo = cfg['barba'].get('hondo', 0.3) * (1 - 0.62 * np.abs(2 * s - 1) ** 1.6)
        dens_v = (1 - sst(0.55 * hondo, hondo, dist)) * (Pt[:, 1] < Q[:, 1] + 0.06) * (Pt[:, 2] > Q[:, 2] - 0.55) * ~e_tex
        bz = np.zeros((TH, TW), np.float32); bz[ys, xs] = dens_v
        bz = cv2.GaussianBlur(bz, (0, 0), 3) * (1 - np.clip(wface * 1.4 - 0.3, 0, 1)) * cfg['barba']['fuerza']
        k_ = (bz * 0.6)[..., None]; out = out * (1 - k_) + pal_b.mean(0) * k_
        cb, vb = M.trazos((TH, TW), bz * 0.9, pal_b, seed=11, length=(3, 7), count_scale=1.3)
        out = out * (1 - vb[..., None] * 0.8) + cb * vb[..., None] * 0.8
    # pelo: color medido en la foto de perfil (por encima de la oreja); pintado en el cuero cabelludo, los lados y la nuca
    pelo_m = np.zeros((TH, TW), np.float32)
    if cfg.get('pelo'):
        pl = cfg['pelo']
        if pl.get('color') is None:
            oa = np.array(cfg['perfil']['oreja']['arriba'], float); h_ = abs(cfg['perfil']['oreja']['abajo'][1] - oa[1])
            hp = imP[int(oa[1] - 1.1 * h_):int(oa[1] - 0.35 * h_), int(oa[0] - 0.5 * h_):int(oa[0] + 0.6 * h_)].reshape(-1, 3).astype(np.float32)
        else: hp = np.array([pl['color']], np.float32).repeat(400, 0) * np.random.default_rng(3).uniform(0.8, 1.2, (400, 1))
        print('pelo: BGR medio', hp.mean(0).round(0))
        pal_p = hp[np.random.default_rng(2).integers(0, len(hp), 3000)]
        cano = np.random.default_rng(4).random(len(pal_p)) < pl.get('canas', 0)
        pal_p[cano] = pal_p[cano] * 0.4 + np.array([175, 178, 182]) * 0.6
        detras = 1 - sst(ear_back, ear_front, Pt[:, 2])
        linea = ear_mid + 0.05 + (ear_bot - 0.08 - ear_mid - 0.05) * detras
        lados = sst(linea - 0.08, linea + 0.08, Pt[:, 1]) * (1 - sst(face_front_z - 1.05, face_front_z - 0.75, Pt[:, 2]))
        nuca = sst(ear_bot - 0.22, ear_bot + 0.02, Pt[:, 1]) * (1 - sst(ear_back - 0.1, ear_back + 0.25, Pt[:, 2]))
        cab = Vg[dd['body_mask'] & (Vg[:, 1] > ojo_y - 0.2)]; med = cab[np.abs(cab[:, 0]) < 0.12]
        zc = 0.5 * (med[:, 2].max() + med[:, 2].min()) - 0.04
        aph = np.abs(np.arctan2(Pt[:, 0], Pt[:, 2] - zc))
        yf, ysd = ojo_y + pl['front'], ear_top + pl['side']
        ycut = yf + (ysd - yf) * sst(0.25, np.pi / 2, aph) + pl['recede'] * np.exp(-((aph - 0.62) / 0.2) ** 2)
        arriba = sst(ycut - 0.02, ycut + 0.06, Pt[:, 1])
        cuero = dd['scalp_mask'][tv].any(1).astype(np.float32) * np.where(aph < 1.2, arriba, 1.0)
        pelo_v = np.clip(np.maximum.reduce([cuero, lados, nuca, arriba * (aph < 1.2)]), 0, 1) * ~e_tex
        pelo_m[ys, xs] = pelo_v
        pelo_m = cv2.GaussianBlur(pelo_m, (0, 0), 4) * (1 - np.clip(wface * 1.6 - 0.4, 0, 1)) * pl.get('fuerza', 0.85)
        k_ = np.clip(pelo_m * 1.15, 0, 1)[..., None]; out = out * (1 - k_) + pal_p.mean(0) * 0.9 * k_
        cp, vp = M.trazos((TH, TW), pelo_m * 0.9, pal_p, seed=23, length=pl.get('largo', (3, 8)), count_scale=1.3, ang_mu=-np.pi / 2, ang_sd=0.9)
        out = out * (1 - vp[..., None] * 0.5) + cp * vp[..., None] * 0.5
    cv2.imwrite(os.path.join(dbg, 'zonas.jpg'), np.clip(np.dstack([pelo_m * 255, bz * 255 + np.zeros((TH, TW), np.float32), wface * 160]), 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # la cara encima y el tono final
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    if cfg.get('fundido'):                                        # (calvo: la frente se funde con el cuero cabelludo en una banda ancha)
        ancho = cv2.GaussianBlur(np.clip(wface * 1.6 - 0.6, 0, 1), (0, 0), cfg['fundido'])
        arriba_t = cv2.GaussianBlur(a_textura(sst(ojo_y + 0.35, ojo_y + 0.6, Vg[:, 1])), (0, 0), 6)
        wsoft = wsoft * (1 - arriba_t) + np.minimum(wsoft, ancho) * arriba_t
    out = np.clip(pyr_blend(face_tex, out, wsoft, levels=5), 0, 255).astype(np.uint8)
    kc = cfg.get('barba', {}).get('cana', 0)
    if kc:                                                        # barba cana: los pelos (más claros que la piel de alrededor), a gris claro
        zb2 = np.maximum(cv2.GaussianBlur(zb_, (0, 0), 2) * np.clip(wt['A'] * 2, 0, 1), np.clip(bz if isinstance(bz, np.ndarray) else 0, 0, 1))
        hsv = cv2.cvtColor(out, cv2.COLOR_BGR2HSV).astype(np.float32); L_ = hsv[..., 2]
        claro = sst(-4.0, 10.0, L_ - cv2.GaussianBlur(L_, (0, 0), 5))
        m_ = zb2 * (0.3 + 0.7 * claro) * kc
        hsv[..., 1] *= 1 - 0.8 * m_
        out = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)
    if cfg.get('detalle'):                                        # foto borrosa de cerca: encima, los poros de la piel de base y pelos de barba nítidos
        dt = cfg['detalle']; o_ = out.astype(np.float32); sk_ = skin.astype(np.float32)
        zb3 = np.maximum(cv2.GaussianBlur(zb_, (0, 0), 3) * np.clip(wt['A'] * 2, 0, 1), np.clip(bz, 0, 1) if isinstance(bz, np.ndarray) else 0) * (1 - pelo_m)
        zb3 = zb3 * (1 - cv2.GaussianBlur(a_textura(ears.astype(np.float32)), (0, 0), 4))
        poros = (sk_ - cv2.GaussianBlur(sk_, (0, 0), 3)).mean(2); o_ += (poros * np.clip(piel_m, 0, 1) * (1 - zb3) * dt.get('poros', 1.0))[..., None]
        # la barba de la foto dice dónde es oscura y dónde cana: cada pelo sale algo más oscuro o más claro que lo que tiene debajo
        ce_ = np.linspace(-1, 1, 41)[:, None].repeat(3, 1).astype(np.float32) * 100 + 128
        dens_ = np.clip(zb3 * dt.get('densidad', 0.5), 0, 1)
        c1, v1 = M.trazos((TH, TW), dens_, ce_, seed=31, length=(4, 9), count_scale=0.6, ang_mu=0.0, ang_sd=0.55)      # (en la textura, la cara va tumbada)
        o_ += (c1 - 128 * (c1.sum(2, keepdims=True) > 0)) * (v1 * zb3 * dt.get('barba', 0.5))[..., None]
        out = np.clip(o_, 0, 255).astype(np.uint8)
    if cfg.get('calva'):                                          # calva lisa: fuera las manchas grandes de luz y de color entre fotos
        mk = cv2.GaussianBlur(a_textura(sst(ojo_y + 0.3, ojo_y + 0.48, Vg[:, 1]) * ~ears), (0, 0), 5)
        o_ = out.astype(np.float32); sg = 38
        med = cv2.GaussianBlur(o_ * mk[..., None], (0, 0), sg) / np.maximum(cv2.GaussianBlur(mk, (0, 0), sg), 1e-3)[..., None]
        ref = (o_ * mk[..., None]).reshape(-1, 3).sum(0) / max(mk.sum(), 1)
        g = np.clip(ref / np.maximum(med, 1), 0.6, 1.6) ** cfg['calva']
        out = np.clip(o_ * (1 + (g - 1) * mk[..., None]), 0, 255).astype(np.uint8)
    out = M.tono_final(out, cfg['tono'])
    cv2.imwrite(os.path.join(lmdir, f'{n}_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
    cv2.imwrite(os.path.join(dbg, 'face_tex.jpg'), out[TH // 5:, TW // 2:])
    prev = J.Mesh(dump); prev.V = Vg
    pim, _, _ = J.render_front(prev, out, eye_tex, brow_tex, 1024)
    cv2.imwrite(os.path.join(dbg, 'previa.jpg'), pim)
    np.savez_compressed(os.path.join(lmdir, f'{n}_fit.npz'), offset=J.Mesh.to_blender(disp), skin=np.array(f'{n}_skin.jpg'))
    print('máx. desplazamiento %.1f mm' % (np.abs(disp).max() * 100), f'· escrito {n}_fit.npz y {n}_skin.jpg')


def craneo_menos(V, ears, k):
    """Desplazamiento que encoge el cráneo por arriba y por detrás (el de MakeHuman es más alto y más largo que los suyos:
    se ve en la foto de perfil). k = (arriba, detrás), en tanto por uno de la distancia al centro."""
    ka, kd = k
    e = V[ears]; yc = e[:, 1].max(); zc = 0.5 * (e[:, 2].min() + e[:, 2].max())
    r = V - np.array([e[:, 0].mean(), yc, zc])
    arriba = sst(-0.25, 0.4, V[:, 1] - yc) * (0.55 + 0.45 * sst(zc + 0.3, zc - 0.4, V[:, 2])) * (1 - sst(zc + 0.55, zc + 0.95, V[:, 2]))
    detras = sst(zc - 0.2, zc - 0.6, V[:, 2]) * sst(e[:, 1].min() - 0.1, e[:, 1].min() + 0.35, V[:, 1])     # el occipucio, del lóbulo para arriba
    w = np.maximum(arriba * ka, detras * kd) * ~ears
    return -r * w[:, None] * np.array([0.4, 1.0, 1.0])


def _de_foto(c, pix, eje, valor):
    """Punto 3D (dm, convención de MakeHuman) de un píxel de una foto, sobre el plano en que la coordenada eje vale valor."""
    Rm, _ = cv2.Rodrigues(c.rv); d = np.array([(pix[0] - c.pp[0]) / c.f, (pix[1] - c.pp[1]) / c.f, 1.0]) @ Rm; o0 = -c.tv.ravel() @ Rm
    return (o0 + d * ((valor * J.UNIT * J.FLIP[eje] - o0[eje]) / d[eje])) / (J.UNIT * J.FLIP)


if __name__ == '__main__':
    main(CFG, sys.argv[1])
