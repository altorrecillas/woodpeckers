"""Retoque de la barba de Juan sobre la textura que genera fit.py (ejecutar SIEMPRE después de fit.py):
barba entrecana con pelo dibujado y bordes degradados, y sin los dientes pintados en los labios.
Uso: python3 retouch_beard.py   (lee y reescribe juan_skin.jpg; deja copia en juan_skin_fit.jpg)"""
import cv2, numpy as np, os, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
SRC, RAW = os.path.join(HERE, 'juan_skin.jpg'), os.path.join(HERE, 'juan_skin_fit.jpg')
shutil.copyfile(SRC, RAW)
full = cv2.imread(RAW)
x0, y0, x1, y1 = 1600, 820, 2030, 1320                       # zona de la cara en el mapa UV (girada 90°)
c = cv2.rotate(full[y0:y1, x0:x1], cv2.ROTATE_90_COUNTERCLOCKWISE).astype(np.float32)
H, W = c.shape[:2]
hsv = cv2.cvtColor(c.astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
S, V = hsv[..., 1] / 255, hsv[..., 2] / 255
yy, xx = np.mgrid[0:H, 0:W]; CX = 237
box = (xx > 85) & (xx < 440) & (yy > 45) & (yy < 262)
lips = ((hsv[..., 0] < 12) | (hsv[..., 0] > 165)) & (S > 0.42) & (((xx - CX) / 62) ** 2 + ((yy - 172) / 42) ** 2 < 1)
lips = cv2.morphologyEx(lips.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); lipsD = cv2.dilate(lips, np.ones((5, 5), np.uint8))
m = ((S < 0.2) & (V > 0.3) & (V < 0.82) & box).astype(np.uint8)
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8)); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(m); half = np.isin(lab, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] >= 120]).astype(np.uint8)   # todos los trozos de barba, no solo el mayor
mir = np.zeros_like(half); xs = np.arange(W); src = 2 * CX - xs; ok = (src >= 0) & (src < W); mir[:, xs[ok]] = half[:, src[ok]]   # simétrica respecto a la boca
m = cv2.morphologyEx(np.maximum(half, mir), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
m = (cv2.GaussianBlur(m.astype(np.float32), (0, 0), 5) > 0.5).astype(np.uint8)
m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))); m[lipsD > 0] = 0
hole = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))); hole[lipsD > 0] = 0
skin = cv2.inpaint(c.astype(np.uint8), hole, 15, cv2.INPAINT_TELEA).astype(np.float32)
hs = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 4)[..., None]
skin = cv2.GaussianBlur(skin, (0, 0), 7) * hs + c * (1 - hs)
skin += np.random.default_rng(3).normal(0, 2.2, (H, W, 1)).astype(np.float32) * hs
soft = np.clip((cv2.distanceTransform(m, cv2.DIST_L2, 5) - 2) / 26, 0, 1) ** 0.8
lo = cv2.GaussianBlur(np.random.default_rng(7).random((H, W)).astype(np.float32), (0, 0), 12); lo = (lo - lo.min()) / (lo.max() - lo.min())
soft *= 0.72 + 0.28 * lo
def strokes(count, length, seed):
    r = np.random.default_rng(seed); out = np.zeros((H, W), np.float32)
    ys, xs = np.nonzero(m); idx = r.integers(0, len(ys), count)
    for i in idx:
        a = np.arctan2(-(ys[i] - 172), xs[i] - CX) + r.normal(0, 0.5); L = r.uniform(*length)
        cv2.line(out, (int(xs[i]), int(ys[i])), (int(xs[i] + np.cos(a) * L), int(ys[i] - np.sin(a) * L)), float(r.uniform(.55, 1)), 1, cv2.LINE_AA)
    return out
dark, grey = strokes(5200, (5, 11), 1), strokes(4300, (5, 11), 2)
chin = np.clip((182 - yy) / 75, 0, 1); greyAmt = np.clip((0.3 + 0.55 * chin) * (0.55 + 0.9 * lo), 0, 1)
base = skin * 0.7 + np.array([52, 50, 56], np.float32) * 0.3
out = skin * (1 - soft[..., None] * 0.85) + base * (soft[..., None] * 0.85)
aD = np.clip(dark * np.sqrt(soft) * 0.85, 0, 1)[..., None]; out = out * (1 - aD) + np.array([34, 32, 36], np.float32) * aD
aG = np.clip(grey * np.sqrt(soft) * greyAmt, 0, 1)[..., None]; out = out * (1 - aG) + np.array([196, 194, 192], np.float32) * aG
teeth = ((V > 0.62) & (S < 0.38) & (lips > 0)).astype(np.uint8); teeth = cv2.dilate(teeth, np.ones((5, 5), np.uint8))
o8 = cv2.inpaint(np.clip(out, 0, 255).astype(np.uint8), teeth, 5, cv2.INPAINT_TELEA)
ml = np.exp(-((yy - 172) / 2.2) ** 2) * np.clip(1 - ((xx - CX) / 48) ** 2, 0, 1) * (lips > 0); o8 = (o8 * (1 - ml[..., None] * 0.4)).astype(np.uint8)
full[y0:y1, x0:x1] = cv2.rotate(o8, cv2.ROTATE_90_CLOCKWISE)
cv2.imwrite(SRC, full, [cv2.IMWRITE_JPEG_QUALITY, 95])
print('barba retocada:', int(m.sum()), 'px')
