# Genera los jugadores de la Petanca 3D con MakeHuman (extensión MPFB de Blender) y los exporta a models/*.glb.
#
# Uso (desde la carpeta del proyecto):
#   blender -b --python tools/mkchars.py -- models            # los seis
#   blender -b --python tools/mkchars.py -- models juan       # solo uno
#
# Requisitos: Blender 4.5 con la extensión MPFB 2 instalada y su biblioteca de recursos (ropa, pelo, pieles…).
# Si la biblioteca no está en ~/.config/blender/4.5/mpfb/data, indica dónde con la variable MPFB_DATA.
# Cada jugador se define en el diccionario C: complexión (phenotype), rasgos de la cara (targets), piel, ojos,
# cejas, pelo, ropa, y retoques de textura (barba pintada, color de la camiseta).
import bpy, sys, os, math
import numpy as np
import addon_utils
_mods = [m.__name__ for m in addon_utils.modules() if m.__name__.endswith('mpfb')]
print('módulos mpfb:', _mods)
for _m in _mods:
    try: addon_utils.enable(_m, default_set=True, persistent=False); print('activado', _m)
    except Exception as e: print('no se pudo activar', _m, e)
from bl_ext.user_default.mpfb.services.humanservice import HumanService

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]; WHICH = args[1:]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MPFB_DATA = os.environ.get('MPFB_DATA', os.path.expanduser('~/.config/blender/4.5/mpfb/data'))
TMP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_mhtmp'); os.makedirs(TMP, exist_ok=True)

def age(years):  # escala de edad de MakeHuman: 0,5 = 25 años, 1 = 90 años
    return 0.5 + (years - 25) / 130.0 if years >= 25 else 0.1875 + (years - 11) / 14 * 0.3125

C = {
  'juan':  dict(ph=dict(gender=1.0, age=age(46), muscle=0.56, weight=0.74, height=0.64, proportions=0.6), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo',
                # bandana de camuflaje woodland, como en su foto más reciente (colores medidos en la foto)
                bandana=dict(palette=[(190, 184, 142), (108, 106, 76), (74, 60, 42), (36, 31, 24)], front=0.036, back=-0.04),
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit06/male_casualsuit06.mhclo', 'shoes04/shoes04.mhclo'],
                eyes=('brownlight', 0.42), skin_mul=(1.0, 0.93, 0.86),
                targets={'head/head-round': 0.5, 'head/head-fat-incr': 0.45, 'cheek/l-cheek-volume-incr': 0.55, 'cheek/r-cheek-volume-incr': 0.55, 'neck/neck-double-incr': 0.25,
                         'chin/chin-width-incr': 0.3, 'nose/nose-width1-incr': 0.3, 'nose/nose-volume-incr': 0.2, 'eyebrows/eyebrows-trans-down': 0.35,
                         'eyes/l-eye-height2-decr': 0.25, 'eyes/r-eye-height2-decr': 0.25, 'neck/neck-scale-horiz-incr': 0.3},
                facial=dict(kind='goatee', color=(0.085, 0.065, 0.055), stubble=0.22), shirt=dict(obj='male_casualsuit06', color=(0.05, 0.05, 0.055), above=-0.16, white=True),
                photo='tools/juanface/juan_fit.npz'),
  'rosi':  dict(ph=dict(gender=0.0, age=age(72), muscle=0.35, weight=0.7, height=0.25, proportions=0.45), race='caucasian',
                skin='old_caucasian_female/old_caucasian_female.mhmat', hair='bob02/bob02.mhclo', brows='eyebrow006/eyebrow006.mhclo', eyes=('grey', 0.9),
                targets={'head/head-oval': 0.4, 'cheek/l-cheek-volume-incr': 0.3, 'cheek/r-cheek-volume-incr': 0.3},
                lashes='eyelashes02/eyelashes02.mhclo', clothes=['female_elegantsuit01/female_elegantsuit01.mhclo', 'shoes01/shoes01.mhclo'], shirt=dict(obj='female_elegantsuit01', color=(0.36, 0.2, 0.45), above=0.05),
                hair_tint=(0.78, 0.76, 0.74)),
  'toni':  dict(ph=dict(gender=1.0, age=age(66), muscle=0.45, weight=0.72, height=0.5, proportions=0.5), race='caucasian',
                skin='old_caucasian_male/old_caucasian_male.mhmat', hair='short02/short02.mhclo', brows='eyebrow008/eyebrow008.mhclo', eyes=('brownlight', 0.75),
                targets={'head/head-square': 0.4, 'nose/nose-volume-incr': 0.4, 'nose/nose-hump-incr': 0.4, 'chin/chin-prominent-incr': 0.3},
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit03/male_casualsuit03.mhclo', 'shoes02/shoes02.mhclo', 'fedora01/fedora01.mhclo'],
                hair_tint=(0.62, 0.6, 0.58), facial=dict(kind='mustache', color=(0.55, 0.53, 0.5), stubble=0.15)),
  'marta': dict(ph=dict(gender=0.0, age=age(29), muscle=0.62, weight=0.48, height=0.55, proportions=0.6), race='caucasian',
                skin='young_caucasian_female/young_caucasian_female.mhmat', hair='ponytail01/ponytail01.mhclo', brows='eyebrow011/eyebrow011.mhclo', eyes=('green', 0.85),
                targets={'head/head-oval': 0.3, 'cheek/l-cheek-bones-incr': 0.4, 'cheek/r-cheek-bones-incr': 0.4},
                lashes='eyelashes03/eyelashes03.mhclo', clothes=['female_sportsuit01/female_sportsuit01.mhclo', 'shoes05/shoes05.mhclo'], shirt=dict(obj='female_sportsuit01', color=(0.78, 0.13, 0.16), above=0.12)),
  'pep':   dict(ph=dict(gender=1.0, age=age(74), muscle=0.38, weight=0.62, height=0.4, proportions=0.45), race='caucasian',
                skin='old_caucasian_male/old_caucasian_male.mhmat', hair='short02/short02.mhclo', brows='eyebrow004/eyebrow004.mhclo', eyes=('blue', 0.8),
                targets={'head/head-rectangular': 0.4, 'nose/nose-scale-vert-incr': 0.3, 'eyes/l-eye-bag-incr': 0.5, 'eyes/r-eye-bag-incr': 0.5},
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit05/male_casualsuit05.mhclo', 'shoes01/shoes01.mhclo'],
                hair_tint=(0.86, 0.85, 0.83)),
  'dani':  dict(ph=dict(gender=1.0, age=age(28), muscle=0.6, weight=0.5, height=0.7, proportions=0.6), race='caucasian',
                skin='young_caucasian_male2/young_caucasian_male2.mhmat', hair='short01/short01.mhclo', brows='eyebrow002/eyebrow002.mhclo', eyes=('brown', 0.5),
                targets={'head/head-square': 0.3, 'chin/chin-width-incr': 0.3, 'cheek/l-cheek-bones-incr': 0.3, 'cheek/r-cheek-bones-incr': 0.3},
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit01/male_casualsuit01.mhclo', 'shoes03/shoes03.mhclo'],
                facial=dict(kind='stubble', color=(0.06, 0.045, 0.035), stubble=0.3)),
}

def dump_head(path, body):
    """Vuelca la malla base (sin esqueleto ni máscaras), los ojos y las cejas para el ajuste con la foto (tools/juanface/fit.py)."""
    saved = [(m, m.show_viewport) for m in body.modifiers]
    for m, _ in saved: m.show_viewport = False
    out = {}
    def grab(obj, key):
        dg = bpy.context.evaluated_depsgraph_get(); ev = obj.evaluated_get(dg); me = ev.to_mesh()
        mw = obj.matrix_world
        V = np.array([tuple(mw @ v.co) for v in me.vertices], np.float64)
        me.calc_loop_triangles()
        T = np.array([lt.vertices[:] for lt in me.loop_triangles], np.int32)
        L = np.array([lt.loops[:] for lt in me.loop_triangles], np.int64)
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        out[key + '_v'] = V; out[key + '_t'] = T; out[key + '_uv'] = uv[L]
        im = img_of(obj)
        out[key + '_tex'] = np.array(bpy.path.abspath(im.filepath) if im else '')
        ev.to_mesh_clear()
    grab(body, 'body')
    gi = body.vertex_groups['body'].index
    out['body_mask'] = np.array([any(g.group == gi and g.weight > 0.5 for g in v.groups) for v in body.data.vertices])
    for o in bpy.data.objects:
        if o.type == 'MESH' and 'high-poly' in o.name: grab(o, 'eyes')
        if o.type == 'MESH' and 'eyebrow' in o.name: grab(o, 'brows')
    out['mw'] = np.array(body.matrix_world)
    np.savez_compressed(path, **out)
    for m, v in saved: m.show_viewport = v
    print('VOLCADO', path, len(out['body_v']), 'vértices')

def apply_photo(body, fit_path):
    """Aplica a la malla el ajuste a la foto (desplazamientos como shape key) y reajusta ojos, ropa y esqueleto."""
    fit = np.load(fit_path)
    off = fit['offset']                      # (N, 3) en coordenadas de mundo de Blender
    inv = np.array(body.matrix_world.inverted().to_3x3())
    off = off @ inv.T
    basis = body.data.shape_keys.key_blocks[0]
    co = np.empty(len(basis.data) * 3, np.float32); basis.data.foreach_get('co', co)
    sk = body.shape_key_add(name='photo_fit', from_mix=False)
    sk.data.foreach_set('co', (co + off.astype(np.float32).ravel()))
    sk.value = 1.0
    bpy.context.view_layer.update()
    HumanService.refit(body)
    skin = os.path.join(os.path.dirname(fit_path), str(fit['skin']))
    im = img_of(body)
    new = bpy.data.images.load(skin)
    for slot in body.material_slots:
        for n in slot.material.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image == im: n.image = new
    new.name = 'skin_' + CUR + '_diffuse'   # (img_of la reconoce por «diffuse»)
    print('FOTO aplicada:', fit_path, 'desplazamiento máx. %.1f mm' % (np.abs(fit['offset']).max() * 1000))

# ------------------------------------------------------------------ bandana
def _vnoise3(p, seed):
    """Ruido de valor 3D suave (N,3) -> (N,) en [0,1]."""
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f)
    def h(ix, iy, iz):
        n = (ix * 374761393 + iy * 668265263 + iz * 1274126177 + seed * 1442695041) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0
    x, y, z = i[:, 0], i[:, 1], i[:, 2]
    c = [[[h(x + a, y + b, z + c_) for c_ in (0, 1)] for b in (0, 1)] for a in (0, 1)]
    lx = lambda a, b, t: a + (b - a) * t
    return lx(lx(lx(c[0][0][0], c[0][0][1], f[:, 2]), lx(c[0][1][0], c[0][1][1], f[:, 2]), f[:, 1]),
              lx(lx(c[1][0][0], c[1][0][1], f[:, 2]), lx(c[1][1][0], c[1][1][1], f[:, 2]), f[:, 1]), f[:, 0])

def _fbm3(p, seed, oct=4):
    s, a, t = 0.0, 0.5, 0.0
    for o in range(oct):
        s = s + a * _vnoise3(p * (2 ** o), seed + o * 17); t += a; a *= 0.5
    return s / t

def make_bandana(body, rig, spec):
    """Bandana atada a la cabeza: superficie del cráneo recortada por una línea curva (frente baja, por encima de
    las orejas, nuca), separada unos milímetros, con grosor, nudo y dos puntas detrás. Camuflaje horneado con
    ruido 3D (sin costuras) y pesada al hueso de la cabeza."""
    import bmesh
    dg = bpy.context.evaluated_depsgraph_get()
    ev = body.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
    mw = body.matrix_world; n3 = mw.to_3x3().inverted().transposed()
    V = np.array([tuple(mw @ v.co) for v in me.vertices]); N = np.array([tuple((n3 @ v.normal).normalized()) for v in me.vertices])
    T = np.array([lt.vertices[:] for lt in me.loop_triangles]); ev.to_mesh_clear()
    eo = next(o for o in bpy.data.objects if 'high-poly' in o.name)
    ee = eo.evaluated_get(dg); em = ee.to_mesh(); E = np.array([tuple(eo.matrix_world @ v.co) for v in em.vertices]); ee.to_mesh_clear()
    eye_z = E[:, 2].mean()
    head = V[V[:, 2] > eye_z - 0.02]
    y_front = head[np.abs(head[:, 0]) < 0.01][:, 1].min(); y_back = head[:, 1].max()     # la cara mira hacia -y
    xmax = np.abs(head[:, 0]).max()
    front_z, back_z = eye_z + spec.get('front', 0.052), eye_z + spec.get('back', -0.035)
    def zcut(P):
        t = np.clip((P[:, 1] - y_front) / (y_back - y_front), 0, 1)
        side = np.clip(np.abs(P[:, 0]) / xmax, 0, 1) ** 2
        return front_z + (back_z - front_z) * (t * t * (3 - 2 * t)) + 0.016 * side * np.exp(-((t - 0.5) / 0.2) ** 2)
    f = V[:, 2] - zcut(V)
    # recorte limpio de los triángulos por la curva (como en "marching triangles")
    verts, vmap, emap, faces = [], {}, {}, []
    def vid(i):
        if i not in vmap: vmap[i] = len(verts); verts.append((V[i], N[i], f[i]))
        return vmap[i]
    def eid(i, j):
        k = (min(i, j), max(i, j))
        if k not in emap:
            t = f[k[0]] / (f[k[0]] - f[k[1]])
            p = V[k[0]] + (V[k[1]] - V[k[0]]) * t; n = N[k[0]] + (N[k[1]] - N[k[0]]) * t
            emap[k] = len(verts); verts.append((p, n / np.linalg.norm(n), 0.0))
        return emap[k]
    for tri in T:
        ins = f[tri] > 0
        if ins.all(): faces.append([vid(i) for i in tri]); continue
        if not ins.any(): continue
        poly = []
        for k in range(3):
            a, b = tri[k], tri[(k + 1) % 3]
            if f[a] > 0: poly.append(vid(a))
            if (f[a] > 0) != (f[b] > 0): poly.append(eid(a, b))
        for k in range(1, len(poly) - 1): faces.append([poly[0], poly[k], poly[k + 1]])
    gap = spec.get('gap', 0.0035)
    # el borde se enrolla (dobladillo): algo más separado de la piel en el último centímetro
    P = np.array([p + n * (gap + 0.003 * np.clip(1 - fv / 0.012, 0, 1)) for p, n, fv in verts])
    bm = bmesh.new()
    bv = [bm.verts.new(tuple(p)) for p in P]
    for fc in faces:
        try: bm.faces.new([bv[i] for i in fc])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0006)
    # nudo y puntas, detrás, en la línea de la nuca
    back = V[(np.abs(V[:, 0]) < 0.012) & (np.abs(V[:, 2] - (back_z + 0.004)) < 0.012)]
    kp = back[back[:, 1].argmax()] + np.array([0, 0.014, 0.004])
    knot = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=9, radius=0.019)
    for v in knot['verts']: v.co = (v.co.x * 1.35 + kp[0], v.co.y * 0.75 + kp[1], v.co.z * 0.95 + kp[2])
    for sgn in (-1, 1):
        tail = bmesh.ops.create_cube(bm, size=1.0)
        for v in tail['verts']:
            x, y, z = v.co.x * 0.036, v.co.y * 0.006, (v.co.z - 0.5) * 0.105           # 3,6 x 0,6 x 10,5 cm, cuelga hacia abajo
            a = sgn * 0.32                                                              # se abren un poco
            x, z = x * np.cos(a) - z * np.sin(a), x * np.sin(a) + z * np.cos(a)
            y += -z * 0.18                                                              # y se separan de la nuca
            v.co = (kp[0] + sgn * 0.006 + x, kp[1] + 0.006 + y, kp[2] - 0.004 + z)
    me2 = bpy.data.meshes.new('bandana'); bm.to_mesh(me2); bm.free()
    ob = bpy.data.objects.new('bandana', me2); bpy.context.scene.collection.objects.link(ob)
    for p_ in me2.polygons: p_.use_smooth = True
    sol = ob.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = 0.0022; sol.offset = 1.0
    sub = ob.modifiers.new('suave', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    # UV
    bpy.context.view_layer.objects.active = ob
    for o in bpy.data.objects: o.select_set(o == ob)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.015)
    bpy.ops.object.mode_set(mode='OBJECT')
    # textura: para cada texel, su punto 3D -> camuflaje woodland con ruido 3D (continuo a través de las costuras)
    S = 1024
    me2.calc_loop_triangles()
    uvl = me2.uv_layers.active.data
    Pv = np.array([tuple(v.co) for v in me2.vertices])
    pos = np.zeros((S, S, 3), np.float32); filled = np.zeros((S, S), bool)
    for lt in me2.loop_triangles:
        uv = np.array([tuple(uvl[l].uv) for l in lt.loops]) * S; P3 = Pv[list(lt.vertices)]
        x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, S - 1), min(y1, S - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = uv
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den; l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den; l3 = 1 - l1 - l2
        m = (l1 >= -0.01) & (l2 >= -0.01) & (l3 >= -0.01)
        p = l1[..., None] * P3[0] + l2[..., None] * P3[1] + l3[..., None] * P3[2]
        sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        pos[sl][m] = p[m]; filled[sl] |= m
    q = pos[filled].astype(np.float64) / 0.045                  # manchas de ~4-5 cm
    warp = np.stack([_fbm3(q * 0.7, 3 + k) for k in range(3)], 1) - 0.5
    qq = q + warp * 1.6
    pal = np.array(spec['palette'], np.float32) / 255.0
    col = np.tile(pal[0], (len(q), 1))
    for k, (seed, th, sc) in enumerate([(11, 0.47, 1.0), (23, 0.52, 1.15), (37, 0.6, 1.5)]):
        n = _fbm3(qq * sc, seed)
        col[n > th] = pal[k + 1]
    fine = _fbm3(q * 9.0, 91)[:, None]                          # trama de la tela
    col = np.clip(col * (0.9 + 0.2 * fine), 0, 1)
    img = np.zeros((S, S, 4), np.float32); img[..., 3] = 1
    img[filled, :3] = col
    # relleno de los bordes de cada isla (evita líneas en las costuras)
    for _ in range(6):
        grow = ~filled
        acc = np.zeros((S, S, 3), np.float32); cnt = np.zeros((S, S), np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sf = np.roll(filled, (dy, dx), (0, 1)); si = np.roll(img[..., :3], (dy, dx), (0, 1))
            acc += si * sf[..., None]; cnt += sf
        add = grow & (cnt > 0)
        img[add, :3] = acc[add] / cnt[add, None]; filled = filled | add
    im = bpy.data.images.new('bandana_' + CUR, S, S, alpha=False)
    im.pixels.foreach_set(img.ravel()); im.filepath_raw = os.path.join(TMP, 'bandana_' + CUR + '.png'); im.file_format = 'PNG'; im.save()
    mat = bpy.data.materials.new('bandana'); mat.use_nodes = True
    nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im
    nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color']); bsdf.inputs['Roughness'].default_value = 0.9
    me2.materials.append(mat)
    # piel: pesada 100 % a la cabeza
    vg = ob.vertex_groups.new(name='head'); vg.add(list(range(len(me2.vertices))), 1.0, 'REPLACE')
    arm = ob.modifiers.new('Armature', 'ARMATURE'); arm.object = rig
    mwo = ob.matrix_world.copy(); ob.parent = rig; ob.matrix_world = mwo
    # pelo corto y oscuro por debajo de la bandana: patillas, encima de las orejas y nuca (como en la foto)
    im_s = img_of(body)
    if im_s is not None:
        Ws, Hs = im_s.size
        sst = lambda a, b, x: float(np.clip((x - a) / (b - a), 0, 1)) ** 2 * (3 - 2 * float(np.clip((x - a) / (b - a), 0, 1)))
        def hair_w(c):
            t = (c[1] - y_front) / (y_back - y_front)
            zl = eye_z - 0.028 - 0.055 * max(0.0, (t - 0.55) / 0.45)            # de la patilla a la nuca
            return sst(0.36, 0.45, t) * sst(zl - 0.006, zl + 0.012, c[2])
        m = raster_value(body, hair_w, (Ws, Hs))
        arr = pixels(im_s)
        rng_ = np.random.default_rng(5)
        dots = (rng_.random((Hs, Ws)) > 0.5).astype(np.float32)               # pelo rapado: puntitos oscuros
        dots = 0.6 * dots + 0.4 * blur(dots, 1)
        k = (m * (0.38 + 0.5 * dots))[..., None]
        arr[..., :3] = arr[..., :3] * (1 - k) + np.array([0.06, 0.05, 0.042], np.float32) * k
        save_pixels(im_s, arr, 'skin_' + CUR)
    print('BANDANA', len(me2.vertices), 'vértices; frente %.1f cm sobre los ojos, nuca %.1f cm' % ((front_z - eye_z) * 100, (back_z - eye_z) * 100))

def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.armatures):
        for b in list(coll):
            try: coll.remove(b)
            except Exception: pass

def img_of(obj):
    for slot in obj.material_slots:
        m = slot.material
        if not m or not m.use_nodes: continue
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and ('diffuse' in n.image.name.lower() or 'color' in n.label.lower() or n.outputs[0].links and n.outputs[0].links[0].to_socket.name == 'Base Color'):
                return n.image
    return None

def pixels(img):
    w, h = img.size; a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(h, w, 4)

def save_pixels(img, arr, name):
    img.pixels.foreach_set(arr.ravel()); path = os.path.join(TMP, name + '.png')
    img.filepath_raw = path; img.file_format = 'PNG'; img.save()

def raster_mask(obj, sel, size):
    """Máscara en espacio UV de las caras cuyos vértices cumplen sel(co_mundo) (1 = dentro)."""
    dg = bpy.context.evaluated_depsgraph_get(); ev = obj.evaluated_get(dg); me = ev.to_mesh()
    mw = obj.matrix_world; uv = me.uv_layers.active.data
    W, H = size; mask = np.zeros((H, W), np.float32)
    co = np.array([tuple(mw @ v.co) for v in me.vertices])
    ok = np.array([sel(c) for c in co])
    for p in me.polygons:
        vs = list(p.vertices)
        if not ok[vs].all(): continue
        pts = [(uv[li].uv[0] * W, uv[li].uv[1] * H) for li in p.loop_indices]
        for k in range(1, len(pts) - 1):
            tri = np.array([pts[0], pts[k], pts[k + 1]])
            x0, y0 = np.floor(tri.min(0)).astype(int); x1, y1 = np.ceil(tri.max(0)).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W - 1), min(y1, H - 1)
            if x1 < x0 or y1 < y0: continue
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            (ax, ay), (bx, by), (cx, cy) = tri
            d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-9: continue
            l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d
            l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d
            inside = (l1 >= -0.02) & (l2 >= -0.02) & (1 - l1 - l2 >= -0.02)
            mask[y0:y1 + 1, x0:x1 + 1] = np.maximum(mask[y0:y1 + 1, x0:x1 + 1], inside)
    ev.to_mesh_clear()
    return mask

def raster_value(obj, fn, size):
    """Valor por vértice fn(co_mundo) interpolado (baricéntricas) sobre el mapa UV: transiciones suaves."""
    dg = bpy.context.evaluated_depsgraph_get(); ev = obj.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
    mw = obj.matrix_world; uv = me.uv_layers.active.data
    val = np.array([fn(np.array(tuple(mw @ v.co))) for v in me.vertices], np.float32)
    W, H = size; out = np.zeros((H, W), np.float32)
    for lt in me.loop_triangles:
        vv = val[list(lt.vertices)]
        if vv.max() <= 0: continue
        tri = np.array([(uv[l].uv[0] * W, uv[l].uv[1] * H) for l in lt.loops])
        x0, y0 = np.floor(tri.min(0)).astype(int); x1, y1 = np.ceil(tri.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W - 1), min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = tri
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9: continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / d; l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / d; l3 = 1 - l1 - l2
        m = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
        v = l1 * vv[0] + l2 * vv[1] + l3 * vv[2]
        sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        out[sl] = np.where(m, np.maximum(out[sl], v), out[sl])
    ev.to_mesh_clear()
    return out

def blur(m, r):
    k = np.ones(2 * r + 1) / (2 * r + 1)
    m = np.apply_along_axis(lambda x: np.convolve(x, k, 'same'), 0, m)
    return np.apply_along_axis(lambda x: np.convolve(x, k, 'same'), 1, m)

def face_marks(body):
    dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); me = ev.to_mesh()
    co = np.array([tuple(body.matrix_world @ v.co) for v in me.vertices]); ev.to_mesh_clear()
    top = co[:, 2].max()
    head = co[co[:, 2] > top - 0.26]
    mid = head[np.abs(head[:, 0]) < 0.004]
    nose = mid[mid[:, 1].argmin()]
    front = mid[(mid[:, 1] < nose[1] + 0.04) & (mid[:, 2] < nose[2] - 0.02)]
    chin = front[front[:, 2].argmin()]
    mouth_z = nose[2] - 0.42 * (nose[2] - chin[2])
    return nose, chin, mouth_z

def paint_facial(body, f):
    img = img_of(body)
    if img is None: print('sin imagen de piel'); return
    if img.size[0] > 2048: img.scale(2048, 2048)
    nose, chin, mz = face_marks(body)
    ny, nz, cz = nose[1], nose[2], chin[2]
    print('cara: nariz', nose.round(3), 'barbilla', chin.round(3), 'boca z', round(mz, 3))
    def front(c, extra): return c[1] < ny + extra
    regions = []
    if f['kind'] == 'goatee':
        regions += [lambda c: front(c, 0.045) and mz + 0.006 < c[2] < nz - 0.014 and abs(c[0]) < 0.025 - 0.004 * (c[2] - mz) / 0.02,
                    lambda c: front(c, 0.05) and cz - 0.016 < c[2] < mz - 0.008 and abs(c[0]) < 0.017 + 0.006 * (c[2] - cz + 0.016) / max(1e-3, mz - cz),
                    lambda c: front(c, 0.045) and mz - 0.012 < c[2] < mz + 0.007 and 0.018 < abs(c[0]) < 0.027]
    if f['kind'] == 'mustache':
        regions += [lambda c: front(c, 0.045) and mz + 0.005 < c[2] < nz - 0.011 and abs(c[0]) < 0.034]
    W, H = img.size; arr = pixels(img)
    rng = np.random.default_rng(7); noise = rng.random((H, W)).astype(np.float32)
    noise = 0.6 * noise + 0.4 * blur(noise, 2)
    col = np.array(f['color'], np.float32)
    if f.get('stubble'):
        st = raster_mask(body, lambda c: front(c, 0.11) and cz - 0.03 < c[2] < mz + 0.022 and abs(c[0]) < 0.07 and not (abs(c[0]) < 0.022 and mz - 0.006 < c[2] < mz + 0.006), (W, H))
        st = blur(blur(st, 9), 9) * f['stubble'] * (0.4 + 0.6 * noise)
        arr[..., :3] = arr[..., :3] * (1 - st[..., None]) + col * 1.8 * st[..., None]
    if regions:
        m = np.zeros((H, W), np.float32)
        for r in regions: m = np.maximum(m, raster_mask(body, r, (W, H)))
        m = blur(blur(m, 4), 3); m = np.clip(m * 1.25, 0, 1) * (0.55 + 0.45 * noise)
        hairy = col[None, None, :] * (0.6 + 0.9 * noise[..., None])
        arr[..., :3] = arr[..., :3] * (1 - m[..., None]) + hairy * m[..., None]
    save_pixels(img, arr, 'skin_' + CUR)

def recolor_obj(obj, sel, color, white=False):
    img = img_of(obj)
    if img is None: print('sin imagen en', obj.name); return
    if img.size[0] > 1024: img.scale(1024, 1024)
    W, H = img.size; arr = pixels(img)
    m = blur(raster_mask(obj, sel, (W, H)), 2)
    luma = (arr[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
    if white:   # solo la tela blanca de la camiseta (no el vaquero que comparte textura)
        sat = (arr[..., :3].max(-1) - arr[..., :3].min(-1))
        whiteish = np.clip((0.16 - sat) / 0.06, 0, 1) * np.clip((luma[..., 0] - 0.35) / 0.15, 0, 1)
        warm = np.clip((arr[..., 0] - arr[..., 2] - 0.12) / 0.08, 0, 1) * (arr[..., 0] >= arr[..., 1])   # el logo naranja de MakeHuman
        m = m * np.maximum(whiteish, warm)
        m = blur(m, 1)
    tinted = np.array(color, np.float32) * (0.45 + 1.1 * luma)
    arr[..., :3] = arr[..., :3] * (1 - m[..., None]) + tinted * m[..., None]
    save_pixels(img, arr, 'cloth_' + CUR)

def tint_hair(obj, color):
    img = img_of(obj)
    if img is None: return
    if img.size[0] > 1024: img.scale(1024, 1024)
    arr = pixels(img)
    luma = (arr[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
    lo, hi = np.percentile(luma, 5), np.percentile(luma, 95)
    t = np.clip((luma - lo) / max(hi - lo, 1e-3), 0, 1)          # conserva mechones y brillos
    arr[..., :3] = np.clip(np.array(color, np.float32) * (0.45 + 1.9 * t), 0, 1)
    save_pixels(img, arr, 'hair_' + CUR)

for CUR in (WHICH or list(C)):
    d = C[CUR]
    clear()
    use_photo = d.get('photo') and os.path.exists(os.path.join(ROOT, d['photo'])) and not os.environ.get('NOPHOTO') and not os.environ.get('JFACE_DUMP')
    info = HumanService._create_default_human_info_dict()
    ph = info['phenotype']; ph.update(d['ph'])
    ph['race'] = dict(african=0.0, asian=0.0, caucasian=0.0); ph['race'][d['race']] = 1.0
    # (con foto, las cejas son las suyas: van en la textura)
    info.update(rig='game_engine', eyes='high-poly/high-poly.mhclo', eyebrows='' if use_photo else d['brows'], eyelashes=d['lashes'],
                teeth='teeth_base/teeth_base.mhclo', hair=d.get('hair', ''), clothes=d['clothes'], skin_mhmat=d['skin'],
                skin_material_type='MAKESKIN', eyes_material_type='MAKESKIN', clothes_material_type='MAKESKIN', alternative_materials={})
    info['targets'] = [dict(target=k.split('/')[-1], value=v) for k, v in d.get('targets', {}).items()]
    st = HumanService.get_default_deserialization_settings(); st['subdiv_levels'] = 0
    body = HumanService.deserialize_from_dict(info, st)
    rig = body.parent
    print(CUR, 'objetos:', [o.name for o in bpy.data.objects])
    for o in bpy.data.objects:
        if o.type == 'MESH':
            for m in o.modifiers:
                if m.type == 'SUBSURF': m.levels = 0; m.render_levels = 0
    for img in bpy.data.images:
        lim = 2048 if 'skin' in img.name.lower() or 'diffuse' in img.name.lower() and img.name.lower().startswith(('young', 'old', 'middle')) else 1024
        if img.size[0] > lim: img.scale(lim, lim * img.size[1] // img.size[0])
    if use_photo: apply_photo(body, os.path.join(ROOT, d['photo']))
    if d.get('eyes'):
        eo = next(o for o in bpy.data.objects if 'high-poly' in o.name)
        im = img_of(eo)
        if im is not None:
            src = bpy.data.images.load(os.path.join(MPFB_DATA, 'eyes/materials', d['eyes'][0] + '_eye.png'))
            arr = pixels(src); k = d['eyes'][1]
            grey = arr[..., :3].mean(-1, keepdims=True); sat = np.abs(arr[..., :3] - grey).max(-1, keepdims=True)
            iris = np.clip(sat * 6, 0, 1)
            arr[..., :3] = arr[..., :3] * (1 - iris) + arr[..., :3] * k * iris
            if im.size[:] != src.size[:]: im.scale(*src.size)
            save_pixels(im, arr, 'eye_' + CUR)
    if os.environ.get('JFACE_DUMP'):
        dump_head(os.environ['JFACE_DUMP'], body); continue
    if d.get('skin_mul') and not use_photo:
        im = img_of(body)
        if im is not None:
            if im.size[0] > 2048: im.scale(2048, 2048)
            arr = pixels(im); arr[..., :3] *= np.array(d['skin_mul'], np.float32); save_pixels(im, arr, 'skin_' + CUR)
    if d.get('facial') and not os.environ.get('NOPAINT') and not use_photo: paint_facial(body, d['facial'])
    if d.get('shirt') and not os.environ.get('NOPAINT'):
        hip = (rig.matrix_world @ rig.data.bones['pelvis'].head_local)[2]
        o = next(o for o in bpy.data.objects if d['shirt']['obj'] in o.name.lower())
        above = d['shirt'].get('above', 0.07)
        recolor_obj(o, lambda c: c[2] > hip + above, d['shirt']['color'], d['shirt'].get('white', False))
    if d.get('hair_tint') and d.get('hair'):
        h = next((o for o in bpy.data.objects if d['hair'].split('/')[0] in o.name.lower()), None)
        if h: tint_hair(h, d['hair_tint'])
    if d.get('bandana'): make_bandana(body, rig, d['bandana'])
    path = os.path.join(OUT, CUR + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_apply=True, export_skins=True,
                              export_animations=False, export_morph=False, export_image_format='WEBP', export_image_quality=82,
                              export_yup=True, export_cameras=False, export_lights=False)
    print('EXPORTADO', path, os.path.getsize(path) // 1024, 'KB')
