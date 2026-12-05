"""Cara de Pilar a partir de sus fotos, todas a la vez (tools/juanface/multivista.py; las funciones de render,
correspondencias, cámaras, campo RBF y horneado salen de tools/juanface/fit.py).

  Fotos (en photos/, no se publican):
    pilar_a.jpg   lanzando, casi de frente, seria y concentrada, con la boca cerrada: la buena
    pilar_b.jpg   la misma foto maquetada en una revista (a la misma escala: solo cambia la compresión)
    pilar_c.jpg   de pie, de tres cuartos y mirando hacia abajo; la cara, pequeña y borrosa
  De ellas salen (preparar), ya recortadas a la cabeza:
    F  pilar_f_head.jpg   la A y la B promediadas (menos ruido de compresión), al doble de tamaño: manda en todo
    G  su reflejo         para el lado de la cara que la F ve de refilón
    C  pilar_c_head.jpg   la C ampliada: forma (lo que no dice una foto de frente: cuánto salen nariz, barbilla y
                          mejillas) y relleno del lado izquierdo de la cara

  1. Correspondencias entre los 478 puntos de MediaPipe y la cabeza de MakeHuman (render frontal); los puntos de los
     párpados que caen dentro del ojo se llevan al borde del párpado (multivista.a_la_piel).
  2. Forma con las dos fotos a la vez (multivista.forma). En la C mira hacia abajo y habla: ni sus párpados ni su boca
     cuentan. Los ojos, entornados como en la F (OJOS). Lo de dentro de la cabeza sigue a la piel.
  3. Textura: cada foto se hornea y se le quita su luz (multivista.sin_luz); el reflejo y la C toman, zona a zona, la
     luz y el color de la F. En cada sitio manda una sola foto (F, luego su reflejo, luego la C).
  4. Su piel se queda como es: morena, curtida y con sus arrugas (son parte de su cara). Solo se igualan las manchas
     gruesas de luz (multivista.piel_lisa, suave) y no se alisa nada (ni suavizar_arrugas). El flequillo que cae sobre
     la frente en la foto se queda en la textura, debajo del pelo de verdad.
  5. Lo que no ve ninguna foto: el cuero cabelludo, las sienes, los lados y la nuca llevan pelo gris pintado (para que
     bajo el pelo generado -make_fluff en tools/mkchars.py- no asome piel), con los grises de su pelo en la foto.

Uso (en esta carpeta, con numpy, scipy y opencv):
  python3 fit.py pilar_dump.npz .
Escribe pilar_fit.npz y pilar_skin.jpg; en _debug/ quedan imágenes para revisar.
"""
import os, sys, json, subprocess, importlib.util
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location('multivista', os.path.join(HERE, '..', 'juanface', 'multivista.py'))
M = importlib.util.module_from_spec(_spec); sys.modules['multivista'] = M; _spec.loader.exec_module(M)
J, R = M.J, M.R
FACE_OVAL, L_EYE, R_EYE, LIPS_OUT, LIPS_IN, JAW, BROWS = M.FACE_OVAL, M.L_EYE, M.R_EYE, M.LIPS_OUT, M.LIPS_IN, M.JAW, M.BROWS
sst, poly_mask, lab_stats, color_transfer, pyr_blend = J.smoothstep, J.poly_mask, J.lab_stats, J.color_transfer, J.pyr_blend
FOTOS = dict(F='photos/pilar_f_head.jpg', G='photos/pilar_f_head_flip.jpg', C='photos/pilar_c_head.jpg')
CAJA_AB = (230, 0, 870, 720)      # la cabeza en pilar_a.jpg y pilar_b.jpg (x0, y0, x1, y1)
CAJA_C = (280, 130, 780, 620)     # la cabeza en pilar_c.jpg
ESCALA = 2.0                      # ampliación de los recortes (la cara mide unos 260 px de ancho en las fotos)
TONO = (1.15, 0.96, 0.0)          # saturación, brillo y giro del tono finales de la piel (multivista.tono_final): es morena, y
                                  # la luz del juego lava el color (medido en el juego: con 0,9 la saturación de su mejilla salía a 0,65 de la de la foto, y con 1,3 a 1,15)
OJOS = 0.14                       # abertura de los ojos (alto/ancho): los lleva entornados (párpados caídos). Medida con el mismo
                                  # detector en su foto (0,27) y en el juego: con 0,22 en la malla salía 0,31 en el juego, y con 0,195, 0,295
CEJAS = 1.0                       # cuánto se refuerzan sus cejas (finas y oscuras en la foto; con la luz del juego se lavan)
PELO = dict(front=0.56, side=-0.3, nape=0.15)       # dónde empieza el pelo pintado en la piel (dm): sobre los ojos por delante (el pelo le nace en
                                                    # lo alto de la frente, que se le ve), bajo lo alto de la oreja a los lados y bajo el lóbulo en la nuca


def boca(cam, shape, grow=(1.18, 1.45), feather=0.025, contorno=LIPS_OUT):
    lp = cam.P2[contorno]; cc = lp.mean(0); fw = np.ptp(cam.P2[FACE_OVAL, 0])
    return poly_mask(shape, cc + (lp - cc) * grow, feather=fw * feather)


def nitidez(im, sigma, cuanto):
    """Máscara de enfoque suave (la ampliación deja blandas las arrugas finas)."""
    f = im.astype(np.float32)
    return np.clip(f + (f - cv2.GaussianBlur(f, (0, 0), sigma)) * cuanto, 0, 255).astype(np.uint8)


def preparar(lmdir):
    """Los recortes de la cabeza (F: la A y la B promediadas; su reflejo; la C) y los puntos de MediaPipe de los tres."""
    ph = lambda f: os.path.join(lmdir, 'photos', f)
    q = [cv2.IMWRITE_JPEG_QUALITY, 96]
    tam = lambda caja: (int(round((caja[2] - caja[0]) * ESCALA)), int(round((caja[3] - caja[1]) * ESCALA)))
    def hecho(f, caja):
        p = os.path.join(lmdir, f)
        if not os.path.exists(p): return False
        im = cv2.imread(p); return im is not None and (im.shape[1], im.shape[0]) == tam(caja)
    if not hecho(FOTOS['F'], CAJA_AB):
        x0, y0, x1, y1 = CAJA_AB
        a = cv2.imread(ph('pilar_a.jpg'))[y0:y1, x0:x1]; b = cv2.imread(ph('pilar_b.jpg'))[y0:y1, x0:x1]
        cv2.imwrite(ph('pilar_a_head.jpg'), a, q); cv2.imwrite(ph('pilar_b_head.jpg'), b, q)
        subprocess.run(['node', 'lm.mjs', 'photos1.json', 'photos/pilar_a_head.jpg', 'photos/pilar_b_head.jpg'], cwd=lmdir, check=True, stdout=subprocess.DEVNULL)
        d = json.load(open(os.path.join(lmdir, 'photos1.json')))
        pa, pb = (np.array(d[k]['faces'][0]['lm'])[:, :2] * [d[k]['w'], d[k]['h']] for k in ('photos/pilar_a_head.jpg', 'photos/pilar_b_head.jpg'))
        T, _ = cv2.estimateAffinePartial2D(pb.astype(np.float32), pa.astype(np.float32))        # la B sobre la A (mismo encuadre, décimas de píxel)
        bw = cv2.warpAffine(b, T, (a.shape[1], a.shape[0]), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
        dif = float((a.astype(np.float32) - bw.astype(np.float32)).std())
        m = (a.astype(np.float32) + bw.astype(np.float32)) / 2 if dif < 8 else a.astype(np.float32)
        print('fotos A y B: diferencia %.1f niveles tras alinearlas -> %s' % (dif, 'promediadas' if dif < 8 else 'solo la A'))
        m = cv2.resize(np.clip(m, 0, 255).astype(np.uint8), tam(CAJA_AB), interpolation=cv2.INTER_LANCZOS4)
        cv2.imwrite(os.path.join(lmdir, FOTOS['F']), nitidez(m, 2.2, 0.55), q)
        cv2.imwrite(os.path.join(lmdir, FOTOS['G']), cv2.flip(cv2.imread(os.path.join(lmdir, FOTOS['F'])), 1), q)
    if not hecho(FOTOS['G'], CAJA_AB): cv2.imwrite(os.path.join(lmdir, FOTOS['G']), cv2.flip(cv2.imread(os.path.join(lmdir, FOTOS['F'])), 1), q)
    if not hecho(FOTOS['C'], CAJA_C):
        x0, y0, x1, y1 = CAJA_C
        c = cv2.resize(cv2.imread(ph('pilar_c.jpg'))[y0:y1, x0:x1], tam(CAJA_C), interpolation=cv2.INTER_LANCZOS4)
        cv2.imwrite(os.path.join(lmdir, FOTOS['C']), nitidez(c, 2.5, 0.4), q)
    lmp = os.path.join(lmdir, 'photos2.json')
    def al_dia():
        if not os.path.exists(lmp): return False
        d = json.load(open(lmp))
        for f in FOTOS.values():
            im = cv2.imread(os.path.join(lmdir, f))
            if f not in d or (d[f]['w'], d[f]['h']) != (im.shape[1], im.shape[0]) or not d[f]['faces']: return False
        return True
    if not al_dia():
        subprocess.run(['node', 'lm.mjs', 'photos2.json'] + list(FOTOS.values()), cwd=lmdir, check=True, stdout=subprocess.DEVNULL)
    return json.load(open(lmp))


def main(dump, lmdir):
    mesh = J.Mesh(dump); dd = np.load(dump)
    MPFB = os.environ.get('MPFB_DATA', os.path.expanduser('~/.config/blender/4.5/mpfb/data'))
    skin = cv2.imread(mesh.skin_path)
    if skin.shape[0] > 2048: skin = cv2.resize(skin, (2048, 2048), interpolation=cv2.INTER_AREA)
    eye_tex = cv2.imread(os.path.join(MPFB, 'eyes/materials/brown_eye.png'))
    brow_tex = cv2.imread(os.path.join(MPFB, 'eyebrows/eyebrow001/eyebrow001.png'), cv2.IMREAD_UNCHANGED)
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
    # cuánto queda cada vértice por detrás de la piel que se ve de frente (dm): para saber qué es «la boca por dentro»
    ysv, xsv, tvis, bcv = R.barycentric(ids, P2, mesh.tris)
    zf = np.full((S, S), -1e9, np.float32); zf[ysv, xsv] = (mesh.V[mesh.tris[tvis], 2] * bcv).sum(1)
    pxv = np.clip(np.floor(P2).astype(int), 0, S - 1)
    detras_piel = np.where(zf[pxv[:, 1], pxv[:, 0]] > -1e8, zf[pxv[:, 1], pxv[:, 0]] - mesh.V[:, 2], 0.0)

    # 2. forma con las dos fotos a la vez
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
    PF = cam['F'].P2
    ab_foto = [float(np.linalg.norm(PF[a[3]] - PF[b[3]]) / np.linalg.norm(PF[e0] - PF[e1])) for a, b, (e0, e1) in zip(M.PARP_ARR, M.PARP_ABA, M.PARP_ESQ)]
    print('abertura de los ojos en la foto F (alto/ancho, según MediaPipe): %.2f y %.2f' % tuple(ab_foto))
    # (en la F el flequillo tapa lo alto de la frente: ahí MediaPipe inventa los puntos, cuentan poco)
    vistas = [dict(cam=cam['F'], w=1.0, lw=pesos(frente=0.5), pnp=None, nombre='F de frente'),
              dict(cam=cam['C'], w=0.5, lw=pesos(lips=0.15, eyes=0.1, cejas=0.5, frente=0.3), pnp=~(lips | eyes), nombre='C tres cuartos')]
    disp_geo = M.forma(mesh, corr, idx, vistas, pasadas=4)
    for k_ in ('F', 'C'):                                          # (cómo tiene la cabeza en cada foto: para comparar con las capturas)
        Rm_, _ = cv2.Rodrigues(cam[k_].rv); fw = Rm_ @ (np.array([0.0, 0.0, 1.0]) * J.FLIP)
        print('cámara %s: f %.0f px, a %.0f cm; la cara mira %.0f° hacia abajo y %.0f° hacia un lado respecto a la cámara' % (
            k_, cam[k_].f, cam[k_].tv[2][0], np.degrees(np.arcsin(np.clip(fw[1], -1, 1))), np.degrees(np.arctan2(fw[0], -fw[2]))))
    disp_geo = disp_geo + M.entornar(corr, idx, mesh.V + disp_geo, OJOS, pasadas=6)
    disp_geo, n_int, d_int = M.interior_sigue(mesh, disp_geo, dd['body_mask'])
    print('interior: %d vértices siguen a la piel de delante (corrección máx. %.1f mm)' % (n_int, d_int * 100))
    Vg = mesh.V + disp_geo
    LmG = J.landmarks_of(corr, Vg, idx)
    def lm3(i, alt=()):
        for k in (i,) + tuple(alt):
            if corr[k] is not None: return J.landmarks_of(corr, Vg, [k])[0]
        raise KeyError(i)
    print('abertura de los ojos (alto/ancho): %.2f y %.2f de base, %.2f y %.2f ajustada' % tuple(M.abertura(corr, mesh.V) + M.abertura(corr, Vg)))
    if hasattr(M, 'comparar_proporciones'): M.comparar_proporciones(cam['F'], lm3, 'F')      # (la F es casi de frente)

    # 3. horneado
    head_tris = np.where(Vg[mesh.tris].mean(1)[:, 1] > lm3(10)[1] - 3.4)[0]
    tp = M.puntos_texel(mesh, Vg, head_tris, TW, TH)
    ys, xs, Pt, tv, bc = tp
    def a_textura(valor_v):
        o = np.zeros((TH, TW), np.float32); o[ys, xs] = (valor_v[tv] * bc).sum(1); return o
    TEX = 'FGC'
    imgs = {k: cv2.imread(os.path.join(lmdir, FOTOS[k])) for k in TEX}
    campo = {k: M.campo_textura(cam[k], Vg, LmG, idx, sub) for k, sub in (('F', None), ('G', None), ('C', ~(lips | eyes)))}
    fuera = dict(F=None, G=None, C=boca(cam['C'], imgs['C'].shape, (1.3, 1.6), 0.03))        # (en la C tiene la boca entreabierta)
    tex, wt, piel = {}, {}, {}
    for k in TEX:
        t_, w_, (y2, x2, px) = J.bake(mesh, campo[k], imgs[k], cam[k], skin.shape, valid_px=None if fuera[k] is None else 1 - fuera[k])
        pm, ref_s, ref_v = M.piel_en_foto(imgs[k], cam[k])
        pt = np.zeros((TH, TW), np.float32); pt[y2, x2] = R.sample(np.ascontiguousarray(pm), px)[:, 0]
        wt[k] = np.clip(w_, 0, 1); piel[k] = pt
        tex[k] = M.sin_luz(t_, wt[k], mesh, Vg, pt, tp, nombre=k)
        cv2.imwrite(os.path.join(dbg, f'horneado_{k}.jpg'), np.clip(tex[k], 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])
    def st(t, m): return lab_stats(np.clip(t, 0, 255).astype(np.uint8), m)
    # color y luz: la C (otra luz, otro día) y el reflejo, a los de la F
    ov = ((wt['C'] > 0.5) & (wt['F'] > 0.5) & (piel['C'] > 0.5) & (piel['F'] > 0.5)).astype(np.float32)
    print('zona común C-F:', int(ov.sum()), 'texeles de piel')
    if ov.sum() > 300:
        tex['C'] = color_transfer(np.clip(tex['C'], 0, 255).astype(np.uint8), st(tex['C'], ov), st(tex['F'], ov), amount=(1.0, 1.0, 1.0)).astype(np.float32)
        tex['C'] = M.igualar_luz(tex['C'], tex['F'], ((wt['C'] > 0.5) & (wt['F'] > 0.5)).astype(np.float32), 22, lim=(0.7, 1.5))
    tex['G'] = M.igualar_luz(tex['G'], tex['F'], ((wt['G'] > 0.5) & (wt['F'] > 0.5)).astype(np.float32), 18, lim=(0.7, 1.5), solo_luz=True)
    # mezcla: en cada sitio manda una foto. El reflejo solo entra en el lado que la F ve de refilón
    xt = a_textura(Vg[:, 0]); wF = wt['F'][ys, xs]
    lejos = 1.0 if wF[Pt[:, 0] > 0.25].mean() < wF[Pt[:, 0] < -0.25].mean() else -1.0     # signo de x del lado que la F ve peor
    lado = cv2.GaussianBlur(sst(-0.05, 0.3, xt * lejos), (0, 0), 3)
    pri = dict(F=1.25, G=0.9 * lado, C=0.45)
    a = {k: (wt[k] * pri[k]) ** 5 for k in TEX}
    tot = sum(a.values())
    face_tex = np.zeros_like(tex['F']); ok = tot > 1e-7
    for k in TEX: face_tex[ok] += tex[k][ok] * (a[k][ok] / tot[ok])[:, None]
    wface = np.clip(np.maximum.reduce([wt['F'], wt['G'] * lado, wt['C'] * 0.7]), 0, 1) * ok
    cv2.imwrite(os.path.join(dbg, 'pesos.jpg'), (np.dstack([a['C'] / np.maximum(tot, 1e-7), a['G'] / np.maximum(tot, 1e-7), a['F'] / np.maximum(tot, 1e-7)])[TH // 5:, TW // 2:] * 255).astype(np.uint8))

    # 4. su piel, como es: solo se igualan las manchas gruesas de luz. El flequillo de la foto (gris, sin color) no es piel
    ojo_y = 0.25 * (lm3(33)[1] + lm3(133)[1] + lm3(362)[1] + lm3(263)[1])
    hsv = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
    piel_v = M.piel_vertices(Vg, lm3, LmG[:, 2].max())
    piel_m = cv2.GaussianBlur(a_textura(piel_v), (0, 0), 3) * np.clip(wface * 2 - 0.6, 0, 1)
    s_ref = float(np.median(hsv[..., 1][piel_m > 0.7]))
    sobre_cejas = cv2.GaussianBlur(a_textura(sst(0.2, 0.3, Vg[:, 1] - ojo_y)), (0, 0), 2)
    flequillo = cv2.GaussianBlur(sst(0.62 * s_ref, 0.42 * s_ref, cv2.GaussianBlur(hsv[..., 1], (0, 0), 2.5)) * sobre_cejas * (wface > 0.3), (0, 0), 2.5)
    piel_m = piel_m * (1 - np.clip(flequillo * 1.5, 0, 1))
    face_tex, ref_bgr = M.piel_lisa(face_tex, piel_m, fuerza=(0.4, 0.6, 0.6))
    print('piel lisa (suave): %d texeles; piel media (BGR) %s; saturación de la piel %.0f; flequillo en la frente: %d texeles' % ((piel_m > 0.7).sum(), ref_bgr, s_ref, (flequillo > 0.5).sum()))
    # las cejas, más marcadas: se refuerza lo que ya es más oscuro que la piel de alrededor (no se inventa su forma), y sin
    # tocar el entrecejo (sus arrugas se quedan como están)
    X_ = np.abs(Vg[:, 0])
    ceja_v = sst(0.1, 0.16, X_) * sst(0.75, 0.62, X_) * sst(0.09, 0.14, Vg[:, 1] - ojo_y) * sst(0.38, 0.28, Vg[:, 1] - ojo_y) * sst(LmG[:, 2].max() - 1.0, LmG[:, 2].max() - 0.7, Vg[:, 2])
    ceja_m = cv2.GaussianBlur(a_textura(ceja_v), (0, 0), 2) * np.clip(wface * 2 - 0.6, 0, 1)
    lab_c = cv2.cvtColor(np.clip(face_tex, 0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    osc = np.minimum(lab_c[..., 0] - cv2.GaussianBlur(lab_c[..., 0], (0, 0), 7), 0)
    lab_c[..., 0] += CEJAS * osc * ceja_m
    lab_c[..., 1:] = 128 + (lab_c[..., 1:] - 128) * (1 - 0.4 * ceja_m * np.clip(-osc / 10, 0, 1))[..., None]      # (grises, no rojizas)
    cej = cv2.cvtColor(np.clip(lab_c, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)
    face_tex = face_tex + (cej - face_tex) * (ceja_m > 0.01)[..., None]
    base_mask = ((wface > 0.9) & (np.maximum(piel['F'], piel['G'] * lado) > 0.5) & (flequillo < 0.2)).astype(np.float32)
    base2 = color_transfer(skin, lab_stats(skin, base_mask), st(face_tex, base_mask), amount=(0.9, 0.95, 0.95)).astype(np.float32)

    # 5. pelo gris pintado en lo que no ve ninguna foto, con los grises de su pelo (encima de la frente, en la F)
    fwF = np.ptp(PF[FACE_OVAL, 0]); x0, x1 = PF[[103, 332], 0].min(), PF[[103, 332], 0].max(); ytop = PF[10, 1]
    hp = imgs['F'][int(max(0, ytop - fwF * 0.42)):int(max(1, ytop - fwF * 0.06)), int(x0):int(x1)].reshape(-1, 3).astype(np.float32)
    lab = cv2.cvtColor(hp[None].astype(np.uint8), cv2.COLOR_BGR2LAB)[0].astype(np.float32)
    pal_p = hp[np.hypot(lab[:, 1] - 128, lab[:, 2] - 128) < 14]
    if len(pal_p) < 200: pal_p = hp
    pal_p = 0.65 * pal_p.mean(1, keepdims=True) + 0.35 * pal_p                                     # (gris, sin el tinte cálido de la foto)
    print('pelo BGR', pal_p.mean(0).round(0), '(de %d píxeles; percentiles 10 y 90 de luz: %.0f y %.0f)' % (len(pal_p), np.percentile(pal_p.mean(1), 10), np.percentile(pal_p.mean(1), 90)))
    pal_p = pal_p[np.random.default_rng(2).integers(0, len(pal_p), 3000)]
    ears = dd['ears_mask']
    ear_top, ear_bot = Vg[ears, 1].max(), Vg[ears, 1].min(); ear_back, ear_front = Vg[ears, 2].min(), Vg[ears, 2].max()
    face_front_z = LmG[:, 2].max()
    e_tex = ears[tv].any(1)
    detras = 1 - sst(ear_back, ear_front, Pt[:, 2])                                              # 1 detrás de la oreja, 0 delante
    linea = ear_top + PELO['side'] + (ear_bot - PELO['nape'] - ear_top - PELO['side']) * detras  # delante de la oreja, hasta media oreja; detrás, hasta la nuca
    lados = sst(linea - 0.08, linea + 0.08, Pt[:, 1]) * (1 - sst(face_front_z - 0.95, face_front_z - 0.7, Pt[:, 2]))
    nuca = sst(ear_bot - PELO['nape'] - 0.1, ear_bot - PELO['nape'] + 0.1, Pt[:, 1]) * (1 - sst(ear_back - 0.1, ear_back + 0.25, Pt[:, 2]))
    cab = Vg[dd['body_mask'] & (Vg[:, 1] > ojo_y - 0.2)]; med = cab[np.abs(cab[:, 0]) < 0.12]
    zc = 0.5 * (med[:, 2].max() + med[:, 2].min()) - 0.04                                       # centro del cráneo (como C0 en mkchars.py)
    aph = np.abs(np.arctan2(Pt[:, 0], Pt[:, 2] - zc))                                           # 0 delante, π detrás
    yf, ysd = ojo_y + PELO['front'], ear_top + PELO['side']
    ycut = yf + (ysd - yf) * sst(0.35, np.pi / 2, aph)
    arriba = sst(ycut - 0.02, ycut + 0.06, Pt[:, 1])
    cuero = dd['scalp_mask'][tv].any(1).astype(np.float32) * np.where(aph < 1.2, arriba, 1.0)
    pelo_v = np.clip(np.maximum.reduce([cuero, lados, nuca, arriba * (aph < 1.2)]), 0, 1) * ~e_tex
    pelo_m = np.zeros((TH, TW), np.float32); pelo_m[ys, xs] = pelo_v
    pelo_m = cv2.GaussianBlur(pelo_m, (0, 0), 4) * (1 - np.clip(wface * 1.6 - 0.4, 0, 1))
    out = base2.copy()
    k_ = (pelo_m * 0.85)[..., None]; out = out * (1 - k_) + pal_p.mean(0) * 0.8 * k_           # (algo más oscuro: es el fondo entre mechones)
    cp, vp = M.trazos((TH, TW), pelo_m * 0.9, pal_p, seed=23, length=(4, 10), count_scale=1.3, ang_mu=-np.pi / 2, ang_sd=0.8)
    out = out * (1 - vp[..., None] * 0.7) + cp * vp[..., None] * 0.7
    cv2.imwrite(os.path.join(dbg, 'zonas.jpg'), np.clip(np.dstack([pelo_m * 255, flequillo * 255, wface * 160]), 0, 255).astype(np.uint8)[TH // 5:, TW // 2:])

    # la cara encima y el tono final
    wsoft = cv2.GaussianBlur(wface, (0, 0), 2.0)
    out = np.clip(pyr_blend(face_tex, out, wsoft, levels=5), 0, 255).astype(np.float32)
    # la boca por dentro (lo que no se ve de frente con los labios cerrados), oscura: entre los labios no asoma nada claro
    b3 = lm3(13); mw = 0.5 * abs(lm3(291)[0] - lm3(61)[0])
    dentro_v = ((np.abs(Vg[:, 0] - b3[0]) < mw * 1.25) & (np.abs(Vg[:, 1] - b3[1]) < 0.13) & (detras_piel > 0.04) & dd['body_mask']).astype(np.float32)
    print('boca por dentro: %d vértices oscurecidos' % int(dentro_v.sum()))
    dentro = np.clip(cv2.GaussianBlur(a_textura(dentro_v), (0, 0), 1.2) * 1.3, 0, 1)[..., None]
    out = out * (1 - dentro) + np.array([40.0, 44.0, 80.0], np.float32) * dentro
    out = M.tono_final(np.clip(out, 0, 255).astype(np.uint8), TONO)
    cv2.imwrite(os.path.join(HERE, 'pilar_skin.jpg'), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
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
    np.savez_compressed(os.path.join(HERE, 'pilar_fit.npz'), offset=J.Mesh.to_blender(disp_geo), skin=np.array('pilar_skin.jpg'))
    print('máx. desplazamiento %.1f mm' % (np.abs(disp_geo).max() * 100), '· escrito pilar_fit.npz y pilar_skin.jpg')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], a[1])
