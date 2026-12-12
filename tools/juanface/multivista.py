"""Ajuste de una cara con varias fotos a la vez (complemento de fit.py, que sigue teniendo el render, las
correspondencias, las cámaras, el campo RBF y el horneado).

Qué añade:
  - forma(): la forma de la cara se resuelve con todas las fotos a la vez. Cada punto de MediaPipe se mueve en 3D lo
    que mejor explica dónde cae en todas ellas (mínimos cuadrados con el jacobiano de cada cámara), así que una foto de
    frente fija el ancho y el alto y las de tres cuartos, el relieve (nariz, cejas, pómulos). Cada foto pesa según lo
    de frente que ve cada punto, y se puede decir qué puntos se le creen a cada una (por ejemplo, la boca solo a la foto
    en la que está cerrada). La cámara de cada foto se resuelve solo con los puntos rígidos que se le indiquen.
  - sin_luz(): quita de una foto ya horneada la luz que traía (sol de lado, sombra de un flanco), para que en el juego
    la cara solo tenga la luz del juego: ajusta a la piel una iluminación suave (armónicos esféricos de orden 2 sobre las
    normales) y la divide; después iguala los dos lados de la cara en lo grueso.
  - puntos_texel() y por_vertice(): posición y triángulo de cada texel de la cabeza, y medias por vértice de un mapa.
  - a_la_piel(): los puntos de los párpados que en el render de frente caen dentro del ojo pasan al borde del párpado
    (si no, se corresponden con el fondo de la cuenca y moverlos no mueve el párpado); abertura() y entornar() miden y
    fijan cuánto se abren los ojos.
  - interior_sigue(): cuencas, ojos, dientes y lengua se mueven con la piel que tienen delante.
  - piel_en_foto(), piel_vertices(), igualar_luz(), piel_lisa(), suavizar_arrugas() y tono_final(): la piel limpia de
    cada foto, la luz de una foto llevada a la de otra, piel sin manchas ni surcos marcados y el tono final.
  - trazos(): pelos dibujados (para el pelo y la barba pintados en la textura).
  - comparar_proporciones(): las proporciones de una foto de frente junto a las del modelo, para comprobarlas con números.

No lee archivos de fotos ni escribe nada: solo cálculo. Ver tools/juanface/fit2.py y tools/germanface/fit.py.
"""
import os, sys, importlib.util
import numpy as np
import cv2
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))


def _fit():
    if 'juanfit' not in sys.modules:
        spec = importlib.util.spec_from_file_location('juanfit', os.path.join(HERE, 'fit.py'))
        m = importlib.util.module_from_spec(spec); sys.modules['juanfit'] = m; spec.loader.exec_module(m)
    return sys.modules['juanfit']


J = _fit()
R = J.R
FACE_OVAL, L_EYE, R_EYE, LIPS_OUT, LIPS_IN, CHEEKS = J.FACE_OVAL, J.L_EYE, J.R_EYE, J.LIPS_OUT, J.LIPS_IN, J.CHEEKS
JAW = [454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234]
BROWS = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 300, 293, 334, 296, 336, 285, 295, 282, 283, 276]
NOSE = [1, 2, 4, 5, 6, 19, 94, 97, 98, 168, 195, 197, 326, 327, 48, 64, 278, 294, 115, 220, 344, 440, 45, 275]


def espejo(V, tol=0.02):
    """Para cada vértice, el del otro lado de la cara (la malla de MakeHuman es simétrica en x); -1 si no lo hay."""
    d, k = cKDTree(V).query(V * np.array([-1.0, 1.0, 1.0]))
    k = k.copy(); k[d > tol] = -1
    return k


def normales_puntos(corr, N, idx):
    n = np.array([(N[corr[i][0]] * corr[i][1][:, None]).sum(0) for i in idx])
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)


def visibilidad(cam, Lm, Ln, lo=0.12, hi=0.55):
    """0..1 por punto: cuánto de frente lo ve la cámara (los del lado que se pierde de vista los inventa MediaPipe)."""
    Rm, _ = cv2.Rodrigues(cam.rv)
    C = cam.cam_points(Lm); view = -C / np.linalg.norm(C, axis=1, keepdims=True)
    n = (Ln * J.FLIP) @ Rm.T
    return J.smoothstep(lo, hi, (n * view).sum(1))


def alto_cara(cam):
    return float(np.linalg.norm(cam.P2[10] - cam.P2[152]))


PARP_ARR = ([246, 161, 160, 159, 158, 157, 173], [466, 388, 387, 386, 385, 384, 398])     # párpado de arriba (ojo derecho e izquierdo)
PARP_ABA = ([7, 163, 144, 145, 153, 154, 155], [249, 390, 373, 374, 380, 381, 382])        # párpado de abajo
PARP_ESQ = ((33, 133), (263, 362))                                                          # comisuras


def a_la_piel(mesh, corr, P2, ids, lm, S, margen=0.1, radio=16, buscar=26, log=print):
    """Los puntos de los párpados que MediaPipe pone dentro de la abertura del ojo se corresponden, en el render de frente,
    con lo que la malla del cuerpo enseña por ese hueco: la pared de la cuenca, unos milímetros por detrás del párpado.
    Moverlos no mueve el párpado. Aquí cada uno pasa al borde de piel más cercano (los del párpado de arriba, hacia
    arriba; los del de abajo, hacia abajo). Cambia corr en el sitio y devuelve cuántos ha movido."""
    ys, xs, t, bc = R.barycentric(ids, P2, mesh.tris)
    z = np.full((S, S), -1e9, np.float32); z[ys, xs] = (mesh.V[mesh.tris[t], 2] * bc).sum(1)
    env = cv2.dilate(z, np.ones((2 * radio + 1,) * 2, np.uint8))                 # lo más saliente alrededor de cada píxel
    piel = (z > -1e8) & (z >= env - margen)
    tmap = -np.ones((S, S), np.int64); tmap[ys, xs] = np.arange(len(ys))
    yy, xx = np.mgrid[-buscar:buscar + 1, -buscar:buscar + 1]
    pts = np.array(lm)[:, :2] * S; n = 0
    lado = {k: -1 for g in PARP_ARR for k in g}; lado.update({k: 1 for g in PARP_ABA for k in g}); lado.update({k: 0 for g in PARP_ESQ for k in g})
    for i, sentido in lado.items():
        if corr[i] is None: continue
        x, y = int(pts[i, 0]), int(pts[i, 1])
        if not (buscar <= x < S - buscar and buscar <= y < S - buscar) or piel[y, x]: continue
        v = piel[y - buscar:y + buscar + 1, x - buscar:x + buscar + 1] & (yy * sentido >= 0)
        if not v.any(): continue
        d = np.where(v, (xx + 0.5 - (pts[i, 0] - x)) ** 2 + (yy + 0.5 - (pts[i, 1] - y)) ** 2, 1e9); k = int(d.argmin())
        y2, x2 = y + yy.ravel()[k], x + xx.ravel()[k]; kk = tmap[y2, x2]
        corr[i] = (mesh.tris[t[kk]], bc[kk] / bc[kk].sum()); n += 1
    log('párpados: %d puntos que caían dentro del ojo pasan al borde de la piel' % n)
    return n


def abertura(corr, V):
    """Abertura de cada ojo (alto entre párpados / ancho entre comisuras), vista de frente."""
    out = []
    for arr, aba, (e0, e1) in zip(PARP_ARR, PARP_ABA, PARP_ESQ):
        if any(corr[k] is None for k in (arr[3], aba[3], e0, e1)): out.append(np.nan); continue
        P = J.landmarks_of(corr, V, [arr[3], aba[3], e0, e1])
        out.append(float(abs(P[0, 1] - P[1, 1]) / max(abs(P[2, 0] - P[3, 0]), 1e-6)))
    return out


def resolver(cam, Lm, idx, sub=None, buscar_f=False):
    """Cámara de una foto. Primero con todos los puntos (con pocos, casi en un plano, la pose tiene dos soluciones y
    puede salir la del revés); después se afina solo con los rígidos (sub), partiendo de esa."""
    e = cam.solve(Lm, idx, search_f=buscar_f)
    if sub is not None and not sub.all(): e = cam.solve(Lm[sub], idx[sub])
    return e


def forma(mesh, corr, idx, vistas, pasadas=4, lam=0.04, max_mm=14.0, simetria=0.6, suav=0.02, log=print):
    """Desplazamiento de cada vértice (dm, convención de MakeHuman) que ajusta la cabeza a todas las fotos.
    vistas: lista de dict(cam=PhotoCam, w=peso, lw=peso por punto (len(idx)) o None, pnp=máscara de puntos rígidos o None,
    nombre=...)."""
    V = mesh.V; disp = np.zeros_like(V); mir = espejo(V)
    I3 = np.eye(3)
    Lm = J.landmarks_of(corr, V, idx)
    Ln = normales_puntos(corr, R.vertex_normals(V, mesh.tris), idx)
    for v in vistas:
        e = resolver(v['cam'], Lm, idx, v.get('pnp'), buscar_f=True)
        log(f"cámara {v['nombre']}: f={v['cam'].f:.0f}px  error {e:.2f}px  dist {v['cam'].tv[2][0]:.0f} cm  puntos de frente {visibilidad(v['cam'], Lm, Ln).mean() * 100:.0f}%")
    for it in range(pasadas):
        Vc = V + disp
        Lm = J.landmarks_of(corr, Vc, idx)
        Ln = normales_puntos(corr, R.vertex_normals(Vc, mesh.tris), idx)
        A = np.zeros((len(idx), 3, 3)); b = np.zeros((len(idx), 3))
        for v in vistas:
            cam = v['cam']
            resolver(cam, Lm, idx, v.get('pnp'))
            px, _ = cam.project(Lm); Jc = cam.jacobians(Lm); r = cam.P2[idx] - px
            s2 = 1.0 / alto_cara(cam) ** 2
            w = v['w'] * visibilidad(cam, Lm, Ln) * (1.0 if v.get('lw') is None else v['lw'])
            JT = Jc.transpose(0, 2, 1)
            A += w[:, None, None] * (JT @ Jc) * s2
            b += w[:, None] * (JT @ r[..., None])[..., 0] * s2
        tr = np.trace(A, axis1=1, axis2=2) / 3
        D = np.linalg.solve(A + (lam * max(float(np.median(tr)), 1e-9)) * I3[None], b[..., None])[..., 0]
        D[tr < 1e-9] = 0
        nrm = np.linalg.norm(D, axis=1, keepdims=True)
        D = D * np.minimum(1, (max_mm / 100.0) / np.maximum(nrm, 1e-9))
        f = J.rbf_field(Vc, Lm, D * 0.9, smoothing=suav)
        if simetria > 0:
            fm = np.where((mir >= 0)[:, None], f[np.maximum(mir, 0)] * np.array([-1.0, 1.0, 1.0]), f)
            f = (1 - simetria) * f + simetria * 0.5 * (f + fm)
        disp += f
        Lm2 = J.landmarks_of(corr, V + disp, idx); errs = []
        for v in vistas:
            sub = v.get('pnp'); sub = np.ones(len(idx), bool) if sub is None else sub
            resolver(v['cam'], Lm2, idx, v.get('pnp'))
            px, _ = v['cam'].project(Lm2)
            errs.append(f"{v['nombre']} {np.linalg.norm(v['cam'].P2[idx] - px, axis=1)[sub].mean() / alto_cara(v['cam']) * 100:.2f}%")
        log(f'pasada {it + 1}: error (en % del alto de la cara) ' + ', '.join(errs))
    return disp


def interior_sigue(mesh, disp, body_mask, hasta=0.6, fin=1.2, S=1024):
    """Lo que queda detrás de la piel vista de frente se mueve con la piel que tiene delante: las cuencas de los ojos,
    la boca por dentro y los «helpers» de MakeHuman con los que se recolocan ojos, dientes y lengua. El campo RBF solo
    conoce puntos de la superficie y hacia dentro extrapola (hasta centímetros): sin esto, el fondo de la cuenca puede
    acabar atravesando el ojo y asomando por la pupila. En la abertura de los ojos, «la piel de delante» es la de los
    párpados de alrededor (se rellena), así que ojo y cuenca se mueven juntos, sin deformarse.
    hasta/fin: profundidad (dm) hasta la que sigue del todo a la piel y a la que deja de seguirla."""
    V = mesh.V
    top = V[mesh.tris.ravel(), 1].max(); cy, sc = top - 1.25, S / 3.2
    proj = lambda P: np.stack([P[:, 0] * sc + S / 2, -(P[:, 1] - cy) * sc + S / 2], 1)
    P2 = proj(V)
    ids = R.raster_ids(P2, V[:, 2], mesh.tris, S, S)
    ys, xs, t, bc = R.barycentric(ids, P2, mesh.tris)
    zf = np.zeros((S, S), np.float32); ok = np.zeros((S, S), np.float32); df = np.zeros((S, S, 3), np.float32)
    zf[ys, xs] = (V[mesh.tris[t], 2] * bc).sum(1); ok[ys, xs] = 1; df[ys, xs] = (disp[mesh.tris[t]] * bc[:, :, None]).sum(1)
    EV, ET, _ = mesh.extra['eyes']; EP = proj(EV)                  # abertura de los ojos: donde el ojo queda por delante
    y2, x2, t2, b2 = R.barycentric(R.raster_ids(EP, EV[:, 2], ET, S, S), EP, ET)
    ab = np.zeros((S, S), np.uint8); ab[y2, x2] = (EV[ET[t2], 2] * b2).sum(1) > zf[y2, x2] - 1e-3
    ab = cv2.dilate(ab, np.ones((9, 9), np.uint8)) > 0
    ok[ab] = 0
    fz, fd, fo = zf * ok, df * ok[..., None], ok.copy()
    for sig in (5, 10, 20, 40):                                    # relleno de la abertura desde los párpados
        gz = cv2.GaussianBlur(zf * ok, (0, 0), sig); gd = cv2.GaussianBlur(df * ok[..., None], (0, 0), sig); go = cv2.GaussianBlur(ok, (0, 0), sig)
        m = (fo < 0.5) & (go > 0.02)
        fz[m] = gz[m] / go[m]; fd[m] = gd[m] / go[m][:, None]; fo[m] = 1
    px = np.floor(P2).astype(int); dentro = (px[:, 0] >= 0) & (px[:, 0] < S) & (px[:, 1] >= 0) & (px[:, 1] < S)
    i = np.nonzero(dentro)[0]; yy, xx = px[i, 1], px[i, 0]
    prof = fz[yy, xx] - V[i, 2]                                    # cuánto por detrás de la piel (dm)
    w = np.where(body_mask[i], J.smoothstep(0.03, 0.12, prof) * (1 - J.smoothstep(hasta, fin, prof)),
                 (prof > -0.25) * (1 - J.smoothstep(hasta + 1.0, fin + 1.0, prof)))      # los helpers (articulaciones), hasta más adentro
    w = w * (fo[yy, xx] > 0.5) * (1 - J.smoothstep(0.6, 0.8, np.abs(V[i, 0])))
    out = disp.copy(); out[i] = disp[i] * (1 - w[:, None]) + fd[yy, xx] * w[:, None]
    return out, int((w > 0.5).sum()), float(np.abs(out - disp).max())


def campo_textura(cam, Vg, LmG, idx, sub=None):
    """La cabeza ajustada, movida lo justo para que cada punto caiga en su píxel de esta foto (para hornearla)."""
    resolver(cam, LmG, idx, sub); cam._face_c = LmG.mean(0)
    return Vg + J.rbf_field(Vg, LmG, cam.residual_disp(LmG, idx))


def puntos_texel(mesh, Vg, tri_sel, TW, TH):
    """De cada texel cubierto por los triángulos tri_sel: fila, columna, punto 3D, vértices del triángulo y baricéntricas."""
    uvp = np.stack([mesh.tuv.reshape(-1, 2)[:, 0] * TW, (1 - mesh.tuv.reshape(-1, 2)[:, 1]) * TH], 1)
    utris = np.arange(len(uvp)).reshape(-1, 3)
    uids = R.raster_ids(uvp, np.zeros(len(uvp)), utris[tri_sel], TW, TH)
    ys, xs, k, bc = R.barycentric(uids, uvp, utris[tri_sel])
    tv = mesh.tris[tri_sel][k]
    return ys, xs, (Vg[tv] * bc[:, :, None]).sum(1), tv, bc


def por_vertice(valor_tex, peso_tex, ys, xs, tv, bc, nv):
    """Media por vértice de un mapa de textura (ponderada por las baricéntricas y un peso por texel)."""
    acc = np.zeros(nv); wt = np.zeros(nv)
    val = valor_tex[ys, xs]; pw = peso_tex[ys, xs]
    for c in range(3):
        np.add.at(acc, tv[:, c], val * bc[:, c] * pw); np.add.at(wt, tv[:, c], bc[:, c] * pw)
    return acc / np.maximum(wt, 1e-9), wt


def _sh9(n):
    x, y, z = n[:, 0], n[:, 1], n[:, 2]
    return np.stack([np.ones_like(x), x, y, z, x * y, x * z, y * z, x * x - y * y, 3 * z * z - 1], 1)


def sin_luz(tex, w, mesh, Vg, piel, tex_pts, fuerza=0.85, simetria=0.7, rango=(0.6, 1.7), log=print, nombre=''):
    """Quita de la textura horneada de una foto la luz que traía.
    tex (TH×TW×3, BGR 0..255), w (peso del horneado), piel (máscara 0..1 de piel sin barba, cejas ni labios, en la textura),
    tex_pts = puntos_texel() de la cabeza. Devuelve la textura corregida."""
    ys, xs, Pt, tv, bc = tex_pts
    N = R.vertex_normals(Vg, mesh.tris)
    n = (N[tv] * bc[:, :, None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    lin = (np.clip(tex, 0, 255) / 255.0) ** 2.2
    Y = lin @ np.array([0.0722, 0.7152, 0.2126])
    y = Y[ys, xs]; ok = (w[ys, xs] > 0.6) & (piel[ys, xs] > 0.6) & (y > 0.004)
    out = tex.copy()
    if ok.sum() < 400:
        log(f'sin_luz {nombre}: poca piel ({int(ok.sum())} texeles), se deja como está'); return out
    B = _sh9(n)
    sel = ok.copy()
    for _ in range(3):                                      # mínimos cuadrados con rechazo de sombras arrojadas y brillos
        coef, *_ = np.linalg.lstsq(B[sel], y[sel], rcond=None)
        S = B @ coef
        res = y / np.maximum(S, 1e-4)
        sel = ok & (res > 0.6) & (res < 1.6)
    S = np.clip(S / np.median(S[ok]), rango[0], rango[1])
    g = np.ones(Y.shape, np.float32); g[ys, xs] = (1.0 / S) ** fuerza
    lin = lin * g[..., None]
    log(f'sin_luz {nombre}: luz de {S[ok].min():.2f} a {S[ok].max():.2f} (1 = media)')
    if simetria > 0:                                        # lo grueso, igual a los dos lados
        Y2 = (lin @ np.array([0.0722, 0.7152, 0.2126])).astype(np.float32)
        wv = (w * piel).astype(np.float32)
        num = cv2.GaussianBlur(Y2 * wv, (0, 0), 14); den = cv2.GaussianBlur(wv, (0, 0), 14)
        low = num / np.maximum(den, 1e-4)
        lv, cov = por_vertice(low, np.clip(den * 4, 0, 1), ys, xs, tv, bc, len(Vg))
        mir = espejo(mesh.V)
        okv = (cov > 1e-3) & (mir >= 0); okv &= np.where(mir >= 0, cov[np.maximum(mir, 0)] > 1e-3, False)
        gain_v = np.ones(len(Vg))
        gain_v[okv] = np.clip(0.5 * (lv[okv] + lv[mir[okv]]) / np.maximum(lv[okv], 1e-4), 0.72, 1.4)
        g2 = np.ones(Y.shape, np.float32); g2[ys, xs] = (gain_v[tv] * bc).sum(1)
        g2 = cv2.GaussianBlur(g2, (0, 0), 6)
        lin = lin * (1 + (g2[..., None] - 1) * simetria)
    out = np.clip(lin, 0, 1) ** (1 / 2.2) * 255.0
    return out.astype(np.float32)


# ------------------------------------------------------------------ piezas comunes de los ajustes (fit2.py de Juan, fit.py de Germán)
def trazos(shape, density, colors, seed, length=(4, 9), count_scale=1.0, ang_mu=np.pi / 2, ang_sd=0.5, grosor=1):
    """Pelos: trazos cortos con color propio y su cobertura (0..1)."""
    H, W = shape
    rng = np.random.default_rng(seed)
    n = int(density.sum() * 0.9 * count_scale)
    col = np.zeros((H, W, 3), np.float32); cov = np.zeros((H, W), np.float32)
    if n <= 0: return col, cov
    flat = density.ravel().astype(np.float64); p = flat / flat.sum()
    idx = rng.choice(flat.size, size=n, p=p); ys, xs = np.divmod(idx, W)
    ang = rng.normal(ang_mu, ang_sd, n); ln = rng.uniform(length[0], length[1], n)
    pick = colors[rng.integers(0, len(colors), n)]; inten = rng.uniform(0.6, 1.0, n)
    for x, y, a, l, c, it in zip(xs, ys, ang, ln, pick, inten):
        p0 = (int(x), int(y)); p1 = (int(x + np.cos(a) * l), int(y + np.sin(a) * l))
        cv2.line(col, p0, p1, tuple(float(v) for v in c), grosor, cv2.LINE_AA)
        cv2.line(cov, p0, p1, float(it), grosor, cv2.LINE_AA)
    return col, np.clip(cov, 0, 1)


def entornar(corr, idx, Vg, objetivo, pasadas=1):
    """Ojos entornados, como en sus fotos (párpado de arriba caído): lleva la abertura (alto/ancho) hacia el objetivo
    bajando el párpado de arriba y subiendo algo el de abajo. Con la gorra, la sombra de la visera no deja a MediaPipe
    medirla bien. El campo que mueve la malla es suave, así que una pasada se queda a un tercio del camino: con
    pasadas=4 la abertura acaba casi en el objetivo. Devuelve el desplazamiento de cada vértice."""
    ARR, ABA, ESQ = PARP_ARR, PARP_ABA, PARP_ESQ
    pos = {int(k): n for n, k in enumerate(idx)}; total = np.zeros_like(Vg); primera = None
    def medir(Lm):
        return [np.linalg.norm(Lm[pos[arr[3]]] - Lm[pos[aba[3]]]) / np.linalg.norm(Lm[pos[e0]] - Lm[pos[e1]]) if all(k in pos for k in (arr[3], aba[3], e0, e1)) else None
                for arr, aba, (e0, e1) in zip(ARR, ABA, ESQ)]
    for _ in range(pasadas):
        Lm = J.landmarks_of(corr, Vg + total, idx); D = np.zeros_like(Lm); ab = medir(Lm)
        if primera is None: primera = ab
        for (arr, aba, _e), a0 in zip(zip(ARR, ABA, ESQ), ab):
            if a0 is None or objetivo / a0 >= 0.985: continue
            f = objetivo / a0
            for a_, b_ in zip(arr, aba):
                if a_ in pos and b_ in pos:
                    m = Lm[pos[b_]] + 0.3 * (Lm[pos[a_]] - Lm[pos[b_]])
                    D[pos[a_]] = (m - Lm[pos[a_]]) * (1 - f); D[pos[b_]] = (m - Lm[pos[b_]]) * (1 - f)
        if not D.any(): break
        total += J.rbf_field(Vg + total, Lm, D)
    fin = medir(J.landmarks_of(corr, Vg + total, idx))
    txt = lambda v: ' y '.join('%.2f' % a for a in v if a is not None)
    print('ojos: abertura', txt(primera), '->', txt(fin), '(objetivo %.2f)' % objetivo if total.any() else '(se queda)')
    return total


def proporciones(pt):
    """Proporciones de una cara vista de frente, en distancias entre ojos (entre los centros de sus comisuras): de la línea
    de los ojos a la base de la nariz, a la boca y a la barbilla, y anchos del contorno a cinco alturas (puntos 234-454,
    93-323, 58-288, 172-397 y 136-365). pt(i) devuelve el punto i en 2D con la y hacia abajo; si falta, KeyError."""
    od, oi = 0.5 * (pt(33) + pt(133)), 0.5 * (pt(362) + pt(263)); d = np.linalg.norm(oi - od); c = 0.5 * (od + oi)
    ex = (oi - od) / d; ey = np.array([-ex[1], ex[0]])
    def seguro(fn):
        try: return fn()
        except KeyError: return float('nan')                              # (algún punto sin correspondencia en la malla)
    h = lambda i: seguro(lambda: float((pt(i) - c) @ ey) / d)
    w = lambda i, j: seguro(lambda: abs(float((pt(j) - pt(i)) @ ex)) / d)
    return [h(2), h(13), h(152), w(234, 454), w(93, 323), w(58, 288), w(172, 397), w(136, 365)]


def comparar_proporciones(cam, lm3, nombre, log=print):
    """Escribe las proporciones (ver proporciones) de una foto junto a las del modelo ajustado, para comprobar con números
    que la cara no sale más ancha ni más larga que en la foto. Solo tiene sentido con una foto de frente y hecha de lejos
    (sin perspectiva); bajo una barba, MediaPipe se inventa la boca y la mandíbula."""
    pf = proporciones(lambda i: cam.P2[i].astype(float)); pm = proporciones(lambda i: lm3(i)[:2] * np.array([1.0, -1.0]))
    log('proporciones (en distancias entre ojos): ojos-nariz, ojos-boca, ojos-barbilla | anchos 234-454, 93-323, 58-288, 172-397, 136-365')
    log('  foto %s: ' % nombre + '  '.join('%.2f' % v for v in pf)); log('  modelo: ' + ' ' * len(nombre) + '  '.join('%.2f' % v for v in pm))
    return pf, pm


def piel_en_foto(im, cam, con_frente=True):
    """Piel limpia en una foto: mejillas, nariz y (si no la tapa una gorra) frente, y solo lo que tiene color de piel (ni
    barba ni cejas ni sombra). Devuelve la máscara y la saturación y el brillo de referencia."""
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(np.float32)
    pm = np.zeros(im.shape[:2], np.float32)
    for poly in CHEEKS: pm = np.maximum(pm, J.poly_mask(im.shape, cam.P2[poly]))
    pm = np.maximum(pm, J.poly_mask(im.shape, cam.P2[[6, 351, 399, 420, 279, 4, 49, 198, 174, 122]]))
    if con_frente: pm = np.maximum(pm, J.poly_mask(im.shape, cam.P2[[108, 109, 10, 338, 337, 336, 9, 107]]))
    sat = hsv[..., 1]; val = hsv[..., 2]
    ref_s = np.percentile(sat[pm > 0.5], 60); ref_v = np.percentile(val[pm > 0.5], 60)
    return pm * (sat > ref_s * 0.55) * (val > ref_v * 0.5), ref_s, ref_v


def igualar_luz(tex, ref, comun, sigma, lim=(0.6, 1.6), solo_luz=False):
    """Lleva tex, zona a zona, a la luz y el tinte de ref: ganancia suave medida donde las dos ven lo mismo (comun) y
    extendida alrededor. Con solo_luz, la ganancia es una sola para los tres canales (cambia la luz, no el color)."""
    num = cv2.GaussianBlur(ref * comun[..., None], (0, 0), sigma); den = cv2.GaussianBlur(tex * comun[..., None], (0, 0), sigma)
    cnt = cv2.GaussianBlur(comun, (0, 0), sigma)
    if solo_luz:
        k = np.array([0.114, 0.587, 0.299], np.float32); num = (num @ k)[..., None]; den = (den @ k)[..., None]
    g = np.clip(num / np.maximum(den, 1e-3), *lim)
    return np.clip(tex * (1 + (g - 1) * np.clip(cnt / 0.08, 0, 1)[..., None]), 0, 255)


def piel_vertices(Vg, lm3, z_frente):
    """Por vértice, cuánto es piel de la cara a la vista (frente, nariz, mejillas): fuera quedan ojos, cejas y boca."""
    sst = J.smoothstep
    X_ = np.abs(Vg[:, 0]); ojo_y = 0.25 * (lm3(33)[1] + lm3(133)[1] + lm3(362)[1] + lm3(263)[1]); ojo_x = 0.5 * (abs(lm3(33)[0]) + abs(lm3(133)[0]))
    boca = lm3(13); ancho_b = 0.5 * abs(lm3(291)[0] - lm3(61)[0])
    fuera = np.maximum.reduce([sst(0.3, 0.2, np.abs(X_ - ojo_x)) * sst(0.14, 0.08, np.abs(Vg[:, 1] - ojo_y)),          # ojos
                               sst(0.72, 0.6, X_) * sst(0.04, 0.08, Vg[:, 1] - ojo_y) * sst(0.3, 0.22, Vg[:, 1] - ojo_y),  # cejas
                               sst(ancho_b * 1.35, ancho_b * 1.1, X_) * sst(0.2, 0.12, np.abs(Vg[:, 1] - boca[1]))])        # boca
    return (1 - fuera) * sst(z_frente - 1.15, z_frente - 0.85, Vg[:, 2]) * (Vg[:, 1] > lm3(152)[1] - 0.2)


def piel_lisa(face_tex, piel_m, sigma=26, fuerza=(0.55, 0.85, 0.85)):
    """En la piel (piel_m), el tinte y la luz gruesos se acercan a los de la piel media. Quita las manchas que traen las
    fotos (sombra de una visera, un lado en sombra, reflejos de color) sin tocar el detalle fino."""
    lab = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    ref = np.median(lab[piel_m > 0.7], axis=0)
    cnt_ = np.maximum(cv2.GaussianBlur(piel_m, (0, 0), sigma), 1e-4)
    low = cv2.GaussianBlur(lab * piel_m[..., None], (0, 0), sigma) / cnt_[..., None]
    lab += (ref - low) * np.array(fuerza, np.float32) * piel_m[..., None]
    liso = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    return face_tex + (liso - face_tex) * np.clip(piel_m * 1.2, 0, 1)[..., None], np.round(cv2.cvtColor(ref[None, None].astype(np.uint8), cv2.COLOR_LAB2BGR)[0, 0])


def suavizar_arrugas(face_tex, cuanto):
    """Arrugas y pliegues más suaves: baja el detalle medio de la luz (entre 1,6 y 9 texeles) según el mapa cuanto (0..1) y
    deja el poro fino y el color. Las fotos al sol, con otra expresión, traen surcos muy marcados que en el juego, con su
    propia luz, envejecen y enfadan la cara."""
    lab = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0]; medio = cv2.GaussianBlur(L, (0, 0), 1.6) - cv2.GaussianBlur(L, (0, 0), 9)
    lab[..., 0] = L - medio * np.clip(cuanto, 0, 1)
    out = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    return face_tex + (out - face_tex) * (np.clip(cuanto, 0, 1) > 0.01)[..., None]


def tono_final(out, tono):
    """Tono final de la textura (uint8): la luz del juego (sol fuerte y mapeo de tonos) aclara y lava la piel, así que va
    más morena y saturada que en las fotos. tono = (saturación, brillo, giro del tono hacia el moreno); el pelo y la
    barba, casi grises, apenas cambian."""
    hsv = cv2.cvtColor(out, cv2.COLOR_BGR2HSV).astype(np.float32)
    es_piel = (hsv[..., 0] < 22) | (hsv[..., 0] > 168)                                 # (rojos y naranjas)
    hsv[..., 0] = np.where(es_piel, (hsv[..., 0] + tono[2]) % 180, hsv[..., 0])
    # (lo que no tiene color de piel -sombras azuladas de una visera, barba entrecana- pierde color en vez de ganarlo: si no,
    # salen manchas moradas en las mejillas)
    hsv[..., 1] = np.clip(hsv[..., 1] * np.where(es_piel, tono[0], 0.5), 0, 255); hsv[..., 2] = np.clip(hsv[..., 2] * tono[1], 0, 255)
    return cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR)



def contorno(im, p2, tris, color, grosor=2):
    """Dibuja en im (en el sitio) el contorno de la silueta de unos triángulos proyectados (p2: píxel de cada vértice)."""
    m = np.zeros(im.shape[:2], np.uint8)
    for t in p2[tris].astype(np.int32): cv2.fillConvexPoly(m, t, 255)
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(im, cs, -1, color, grosor, cv2.LINE_AA)
    return m


def sin_sombra_visera(face_tex, banda, ref_bgr, objetivo=0.86, tope=1.5, sigma=10):
    """Aclara la sombra que la visera de una gorra deja en las fotos alrededor de los ojos (párpados, bajo las cejas,
    entrecejo, sienes): en la banda (mapa 0..1 en la textura), la luz gruesa de la piel sube hacia la de la piel media
    (ref_bgr, la que devuelve piel_lisa) por objetivo. La ganancia es multiplicativa y se mide solo en lo que tiene color
    de piel, así que las cejas y las pestañas siguen oscuras; nunca oscurece y no pasa de tope."""
    lab = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    Lref = float(cv2.cvtColor(np.uint8([[ref_bgr]]), cv2.COLOR_BGR2LAB)[0, 0, 0])
    piel = ((lab[..., 1] >= 134) & (lab[..., 0] > 60)).astype(np.float32) * (banda > 0.05)
    cnt = cv2.GaussianBlur(piel, (0, 0), sigma); low = cv2.GaussianBlur(lab[..., 0] * piel, (0, 0), sigma) / np.maximum(cnt, 1e-4)
    g = np.where(cnt > 0.04, np.clip(Lref * objetivo / np.maximum(low, 1.0), 1.0, tope), 1.0)
    g = cv2.GaussianBlur(g.astype(np.float32), (0, 0), 3)
    suave = cv2.GaussianBlur(piel, (0, 0), 1.5)                      # las cejas y pestañas (sin color de piel) apenas se aclaran
    lab[..., 0] = lab[..., 0] * (1 + (g - 1) * banda * (0.3 + 0.7 * suave))
    out = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    return face_tex + (out - face_tex) * (banda > 0.01)[..., None], float(g[banda > 0.5].mean()) if (banda > 0.5).any() else 1.0
