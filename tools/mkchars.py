# Genera los jugadores de la Petanca 3D con MakeHuman (extensión MPFB de Blender) y los exporta a models/*.glb.
#
# Uso (desde la carpeta del proyecto):
#   blender -b --python tools/mkchars.py -- models            # los seis (Juan, Rosi, Toni, Marta, Ramón y Dani)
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
  'juan':  dict(ph=dict(gender=1.0, age=age(46), muscle=0.56, weight=0.68, height=0.64, proportions=0.6), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo',
                # bandana de camuflaje woodland, como en su foto más reciente (colores medidos en la foto)
                bandana=dict(palette=[(190, 184, 142), (108, 106, 76), (74, 60, 42), (36, 31, 24)], front=0.036, back=-0.04),
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit06/male_casualsuit06.mhclo', 'shoes04/shoes04.mhclo'],
                eyes=('brownlight', 0.42), skin_mul=(1.0, 0.93, 0.86),
                # cara algo menos hinchada (01-12-2026): menos volumen de cabeza y mejillas, menos papada y algo de pómulo
                targets={'head/head-round': 0.3, 'cheek/l-cheek-volume-decr': 0.12, 'cheek/r-cheek-volume-decr': 0.12, 'neck/neck-double-incr': 0.05,
                         'cheek/l-cheek-bones-incr': 0.2, 'cheek/r-cheek-bones-incr': 0.2,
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
  # Ramón (capitán de Woodpetanker's Black): cara a partir de sus fotos (tools/ramonface/), calvo con los lados rapados,
  # barba entera oscura con canas, complexión ancha y su gorra (la crea make_cap: no hay gorras en la biblioteca de MakeHuman)
  'ramon': dict(ph=dict(gender=1.0, age=age(45), muscle=0.55, weight=0.82, height=0.6, proportions=0.55), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo',
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit06/male_casualsuit06.mhclo', 'shoes06/shoes06.mhclo'],
                eyes=('brownlight', 0.42),
                targets={'head/head-round': 0.45, 'head/head-fat-incr': 0.5, 'cheek/l-cheek-volume-incr': 0.45, 'cheek/r-cheek-volume-incr': 0.45,
                         'neck/neck-double-incr': 0.35, 'chin/chin-width-incr': 0.35, 'neck/neck-scale-horiz-incr': 0.4, 'nose/nose-width1-incr': 0.2},
                shirt=dict(obj='male_casualsuit06', color=(0.25, 0.52, 0.8), above=-0.16, white=True, flat=True),
                cap=dict(color=(0.028, 0.028, 0.032), under=(0.05, 0.075, 0.06), front=0.038, back=-0.035, crest='img/woodpetankers-escudo-320.webp'),
                photo='tools/ramonface/ramon_fit.npz'),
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
    for gname in ('ears', 'scalp'):                     # orejas y cuero cabelludo (para no pintar pelo en las orejas)
        if gname in body.vertex_groups:
            gk = body.vertex_groups[gname].index
            out[gname + '_mask'] = np.array([any(g.group == gk and g.weight > 0.5 for g in v.groups) for v in body.data.vertices])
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

# ------------------------------------------------------------------ gorra
def make_cap(body, rig, spec):
    """Gorra de béisbol (en la biblioteca de MakeHuman no hay ninguna): copa de seis paneles que sigue la forma de su
    cabeza (rayos desde el centro del cráneo), visera curvada, botón, abertura trasera con tira, costuras pespunteadas,
    ojales y el escudo de Woodpetanker's bordado delante. Va pesada al hueso de la cabeza, como la bandana de Juan."""
    import bmesh
    from mathutils.bvhtree import BVHTree
    # cabeza en reposo con los ajustes (sin modificadores: mismos índices que la malla, sin los «helpers» de MakeHuman)
    saved = [(m, m.show_viewport) for m in body.modifiers]
    for m, _ in saved: m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); me = ev.to_mesh()
    mw = body.matrix_world
    V = np.array([tuple(mw @ v.co) for v in me.vertices])
    gb = body.vertex_groups['body'].index; ge = body.vertex_groups['ears'].index
    in_body = np.array([any(g.group == gb and g.weight > 0.5 for g in v.groups) for v in body.data.vertices])
    in_ears = np.array([any(g.group == ge and g.weight > 0.5 for g in v.groups) for v in body.data.vertices])
    polys = [tuple(p.vertices) for p in me.polygons if in_body[list(p.vertices)].all()]
    ev.to_mesh_clear()
    for m, v in saved: m.show_viewport = v
    tree = BVHTree.FromPolygons([tuple(v) for v in V], polys)
    eo = next(o for o in bpy.data.objects if 'high-poly' in o.name)
    ee = eo.evaluated_get(dg); em = ee.to_mesh(); eye_z = np.mean([(eo.matrix_world @ v.co)[2] for v in em.vertices]); ee.to_mesh_clear()
    head = V[in_body & (V[:, 2] > eye_z - 0.02)]
    mid = head[np.abs(head[:, 0]) < 0.012]
    y_front, y_back = mid[:, 1].min(), mid[:, 1].max()
    C0 = np.array([0.0, (y_front + y_back) / 2 + 0.004, eye_z + 0.012])
    ear_top = V[in_ears, 2].max()
    zf, zs, zb = eye_z + spec.get('front', 0.04), ear_top + 0.009, eye_z + spec.get('back', -0.035)
    sst = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    def zcut(ph):
        a = np.abs(ph)
        return np.where(a <= np.pi / 2, zf + (zs - zf) * sst(0, np.pi / 2, a), zs + (zb - zs) * sst(np.pi / 2, np.pi, a))
    def ddir(th, ph): return np.array([np.sin(th) * np.sin(ph), -np.sin(th) * np.cos(ph), np.cos(th)])
    def rhead(th, ph):
        hit = tree.ray_cast(tuple(C0), tuple(ddir(th, ph)))
        return hit[3] if hit[0] is not None else None
    NT, NP = 30, 96
    PH = -np.pi + 2 * np.pi * np.arange(NP + 1) / NP          # u = j / NP: delante (φ = 0) en u = 0,5; la costura de la UV, detrás
    TC = np.zeros(NP + 1)
    for j, ph in enumerate(PH):
        lo, hi = 0.15, 2.5
        for _ in range(30):
            th = (lo + hi) / 2; r = rhead(th, ph) or 0.1
            if C0[2] + r * np.cos(th) > zcut(ph): lo = th
            else: hi = th
        TC[j] = (lo + hi) / 2
    T = np.arange(1, NT + 1) / NT
    RH = np.zeros((NT, NP + 1)); RC = np.zeros((NT, NP + 1))
    for i, t in enumerate(T):
        for j, ph in enumerate(PH):
            th = t * TC[j]; r = rhead(th, ph) or 0.1
            RH[i, j] = r
            gap = 0.0035 + 0.0085 * (1 - t) ** 1.6                                  # holgura: ajustada abajo, aire arriba
            front = 0.008 * np.clip(np.cos(ph), 0, 1) ** 3 * np.sin(np.pi * min(1.0, t * 1.15))   # frontal armado
            RC[i, j] = r + gap + front
    # suavizado (la copa es rígida: no copia los bultos del cráneo) y siempre por fuera de la cabeza
    def blur1(a, sig, axis, wrap):
        k = np.exp(-0.5 * (np.arange(-3 * int(np.ceil(sig)), 3 * int(np.ceil(sig)) + 1) / sig) ** 2); k /= k.sum()
        pad = len(k) // 2
        if wrap: a2 = np.concatenate([a.take(range(-pad, 0), axis=axis), a, a.take(range(0, pad), axis=axis)], axis=axis)
        else: a2 = np.concatenate([a.take([0] * pad, axis=axis), a, a.take([a.shape[axis] - 1] * pad, axis=axis)], axis=axis)
        return np.apply_along_axis(lambda x: np.convolve(x, k, 'valid'), axis, a2)
    core = RC[:, :NP]
    core = blur1(blur1(core, 2.5, 1, True), 1.5, 0, False)
    RC = np.concatenate([core, core[:, :1]], 1)
    RC = np.maximum(RC, RH + 0.0028)
    G = np.zeros((NT + 1, NP + 1, 3))
    top_r = RC[0].mean() + 0.001
    G[0] = C0 + np.array([0, 0, top_r])
    for i, t in enumerate(T):
        for j, ph in enumerate(PH): G[i + 1, j] = C0 + ddir(t * TC[j], ph) * RC[i, j]
    # malla de la copa (con la abertura trasera en arco; la tira de abajo se queda)
    def rh_of(i, j): return np.hypot(*(G[i, j, :2] - C0[:2]))
    w_at = lambda t: 0.034 * np.sqrt(max(0.0, 1 - ((0.92 - min(t, 0.92)) / 0.14) ** 2))
    skip = np.zeros((NT, NP), bool)
    for i in range(NT):
        for j in range(NP):
            tc = (i + 0.5) / NT; phc = (PH[j] + PH[j + 1]) / 2
            skip[i, j] = 0.78 < tc < 0.92 and (np.pi - abs(phc)) * rh_of(i + 1, j) < w_at(tc)
    Gm = G.copy()
    for a in range(1, NT + 1):
        for b in range(NP + 1):
            lat = False
            for band in (a - 1, a):
                if 0 <= band < NT:
                    l_, r_ = skip[band, (b - 1) % NP], skip[band, b % NP]
                    lat |= l_ != r_
            if not lat: continue
            side = 1.0 if PH[b] > 0 or (PH[b] == np.pi) else -1.0
            if b == 0: side = -1.0
            if b == NP: side = 1.0
            ph_new = side * (np.pi - w_at(a / NT) / max(rh_of(a, b), 1e-3))
            x = (ph_new + np.pi) / (2 * np.pi) * NP; jj = min(int(np.floor(x)), NP - 1); fr = x - jj
            Gm[a, b] = G[a, jj] * (1 - fr) + G[a, jj + 1] * fr
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    vg_ = [[bm.verts.new(tuple(Gm[i, j])) for j in range(NP + 1)] for i in range(NT + 1)]
    uvof = lambda i, j: (j / NP, 1 - 0.75 * (i / NT))
    for i in range(NT):
        for j in range(NP):
            if skip[i, j]: continue
            if i == 0: idxs = [(0, j), (1, j + 1), (1, j)]
            else: idxs = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            f = bm.faces.new([vg_[a][b] for a, b in idxs])
            for lp, (a, b) in zip(f.loops, idxs):
                lp[uvl].uv = ((j + 0.5) / NP, 1.0) if a == 0 else uvof(a, b)
    # botón de arriba
    btn = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=6, radius=0.0078)
    for v in btn['verts']: v.co = (v.co.x + G[0, 0, 0], v.co.y + G[0, 0, 1], v.co.z * 0.45 + G[0, 0, 2] + 0.0012)
    bfaces = {f for v in btn['verts'] for f in v.link_faces}
    for f in bfaces:
        for lp in f.loops: lp[uvl].uv = (0.25, 0.9)
    # normales hacia fuera
    for f in bm.faces:
        cc = f.calc_center_median(); f.normal_update()
        if f.normal.dot(cc - __import__('mathutils').Vector(tuple(C0))) < 0: f.normal_flip()
    me_c = bpy.data.meshes.new('gorra'); bm.to_mesh(me_c); bm.free()
    crown = bpy.data.objects.new('gorra', me_c); bpy.context.scene.collection.objects.link(crown)
    # visera: sale del borde delantero, cae un poco y se curva hacia los lados
    PB = 1.2; NB, NS = 41, 9; LMAX = 0.072; tilt = np.tan(np.radians(9)); droop = 0.021
    def edge(ph):                                              # borde de la copa en φ (interpolado en la última fila)
        x = (ph + np.pi) / (2 * np.pi) * NP; j = int(np.floor(x)); fr = x - j
        return G[NT, j] * (1 - fr) + G[NT, j + 1] * fr
    bm = bmesh.new(); uvb = bm.loops.layers.uv.new('UVMap')
    B = [[None] * NB for _ in range(NS)]
    for a in range(NB):
        ph = -PB + 2 * PB * a / (NB - 1)
        E = edge(ph); h = E[:2] - C0[:2]; h = h / np.linalg.norm(h)
        L = LMAX * max(0.0, np.cos(np.pi / 2 * ph / PB)) ** 0.55
        for s_i in range(NS):
            sN = s_i / (NS - 1)
            p = E.copy(); p[:2] += h * (L * sN - 0.005); p[2] += 0.003 - tilt * L * sN - droop * (ph / PB) ** 2 * sN ** 1.4
            B[s_i][a] = (bm.verts.new(tuple(p)), (0.5 + 0.4 * ph / PB, 0.02 + 0.2 * sN))
    for s_i in range(NS - 1):
        for a in range(NB - 1):
            q = [B[s_i][a], B[s_i][a + 1], B[s_i + 1][a + 1], B[s_i + 1][a]]
            f = bm.faces.new([x[0] for x in q])
            for lp, x in zip(f.loops, q): lp[uvb].uv = x[1]
    bm.normal_update()
    if np.mean([f.normal.z for f in bm.faces]) < 0:
        for f in bm.faces: f.normal_flip()
    me_b = bpy.data.meshes.new('gorra_visera'); bm.to_mesh(me_b); bm.free()
    brim = bpy.data.objects.new('gorra_visera', me_b); bpy.context.scene.collection.objects.link(brim)
    # textura: algodón negro con sarga, costuras pespunteadas, ojales y escudo bordado
    W, H = 2048, 1024
    img = np.zeros((H, W, 4), np.float32); img[..., 3] = 1
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = (xx + 0.5) / W; v = (yy + 0.5) / H                    # (fila 0 = abajo, como Blender)
    base = np.array(spec['color'], np.float32)
    rng = np.random.default_rng(4)
    twill = 0.5 + 0.5 * np.sin((xx + yy) * 2 * np.pi / 3.2)
    grain = rng.random((H, W)).astype(np.float32)
    fab = base[None, None, :] * (0.82 + 0.22 * twill[..., None] + 0.18 * grain[..., None])
    img[..., :3] = fab
    thread = np.minimum(base * 1.0 + 0.085, 1.0)
    # copa: posición 3D de cada texel (interpolación en la rejilla) -> costuras, ojales y escudo
    crown_m = v >= 0.25
    tq = np.clip((1 - v) / 0.75, 0, 1) * NT; jq = u * NP
    i0 = np.clip(np.floor(tq).astype(int), 0, NT - 1); j0 = np.clip(np.floor(jq).astype(int), 0, NP - 1)
    ft = (tq - i0)[..., None]; fj = (jq - j0)[..., None]
    P3 = (G[i0, j0] * (1 - ft) * (1 - fj) + G[i0 + 1, j0] * ft * (1 - fj) + G[i0, j0 + 1] * (1 - ft) * fj + G[i0 + 1, j0 + 1] * ft * fj)
    ph_t = u * 2 * np.pi - np.pi; t_t = tq / NT
    rh = np.hypot(P3[..., 0] - C0[0], P3[..., 1] - C0[1])
    seam_d = np.min([np.abs((ph_t - k * np.pi / 3 + np.pi) % (2 * np.pi) - np.pi) for k in range(-2, 4)], 0) * rh
    mer = t_t * 0.17                                          # longitud aproximada a lo largo del meridiano (m)
    groove = (seam_d < 0.0007) & crown_m & (t_t > 0.04)
    stitch = (np.abs(seam_d - 0.0026) < 0.00045) & ((mer / 0.0032) % 1 < 0.62) & crown_m & (t_t > 0.06)
    band = (np.abs((1 - t_t) * 0.17 - 0.006) < 0.00045) & ((u * 2 * np.pi * 0.1 / 0.0032) % 1 < 0.62) & crown_m
    img[groove, :3] *= 0.45
    img[stitch | band, :3] = thread
    for k in range(6):                                        # ojales: uno por panel, arriba
        phk = -np.pi + np.pi / 6 + k * np.pi / 3
        x = (phk + np.pi) / (2 * np.pi) * NP; jk = int(x); fr = x - jk; ik = int(0.3 * NT)
        Ek = G[ik, jk] * (1 - fr) + G[ik, jk + 1] * fr
        dk = np.linalg.norm(P3 - Ek, axis=-1)
        ring = crown_m & (dk > 0.0017) & (dk < 0.0033); hole = crown_m & (dk <= 0.0017)
        img[ring, :3] = thread * 0.95; img[hole, :3] = 0.004
    crest_path = os.path.join(ROOT, spec['crest']) if spec.get('crest') else None
    if crest_path and os.path.exists(crest_path):
        ci = bpy.data.images.load(crest_path); cw, ch = ci.size
        cp = np.empty(cw * ch * 4, np.float32); ci.pixels.foreach_get(cp); cp = cp.reshape(ch, cw, 4)   # fila 0 = abajo
        x = 0.5 * NP; jd = int(x); idd = int(0.665 * NT)
        D = G[idd, jd]; Wd = 0.043
        X = (P3[..., 0] - D[0]) / Wd + 0.5; Z = (P3[..., 2] - D[2]) / Wd + 0.5
        onf = crown_m & (np.abs(ph_t) < 1.1) & (X > 0) & (X < 1) & (Z > 0) & (Z < 1)
        cx = np.clip((X[onf] * cw).astype(int), 0, cw - 1); cy = np.clip((Z[onf] * ch).astype(int), 0, ch - 1)
        sample = cp[cy, cx]
        a = sample[:, 3:4]
        emb = 0.88 + 0.12 * np.sin((xx[onf] * 0.7 - yy[onf] * 0.7) * 2 * np.pi / 2.6)[:, None]   # hilo del bordado
        img[onf, :3] = img[onf, :3] * (1 - a) + np.clip(sample[:, :3] * emb, 0, 1) * a
        print('ESCUDO en la gorra: %d texeles' % onf.sum())
    # visera: pespuntes paralelos al borde
    brim_m = (v >= 0.02) & (v <= 0.22) & (u >= 0.1) & (u <= 0.9)
    sB = (v - 0.02) / 0.2
    rows = np.zeros_like(u, bool)
    for kk in range(1, 8):
        rows |= np.abs(sB - (1 - kk * 0.075)) < 0.0035
    rows &= ((xx / 5.0) % 1 < 0.62) & brim_m
    img[rows, :3] = thread
    img[brim_m & (sB > 0.985), :3] *= 0.5
    im = bpy.data.images.new('gorra_' + CUR, W, H, alpha=False)
    im.pixels.foreach_set(img.ravel()); im.filepath_raw = os.path.join(TMP, 'gorra_' + CUR + '.png'); im.file_format = 'PNG'; im.save()
    def mat(name, color=None, tex=None, rough=0.86):
        m = bpy.data.materials.new(name); m.use_nodes = True
        nt = m.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        if tex is not None:
            tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = tex; nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color'])
        else: bsdf.inputs['Base Color'].default_value = (*color, 1)
        bsdf.inputs['Roughness'].default_value = rough
        return m
    m_cap = mat('gorra', tex=im); m_under = mat('gorra_bajo', color=spec.get('under', (0.05, 0.07, 0.06)))
    me_c.materials.append(m_cap); me_b.materials.append(m_cap); me_b.materials.append(m_under)
    for o, th in ((crown, 0.0024), (brim, 0.0038)):
        for p_ in o.data.polygons: p_.use_smooth = True
        sol = o.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = th; sol.offset = -1.0
        if o is brim: sol.material_offset = 1
        vg = o.vertex_groups.new(name='head'); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        arm = o.modifiers.new('Armature', 'ARMATURE'); arm.object = rig
        mwo = o.matrix_world.copy(); o.parent = rig; o.matrix_world = mwo
    print('GORRA: copa %d vértices, visera %d; frente %.1f cm sobre los ojos, lados %.1f cm sobre las orejas, nuca %.1f cm' % (
        len(me_c.vertices), len(me_b.vertices), (zf - eye_z) * 100, (zs - ear_top) * 100, (zb - eye_z) * 100))

# ------------------------------------------------------------------ sudadera con capucha (la de todos los jugadores)
HOODIE = dict(color=(0.34, 0.085, 0.125), cord=(0.40, 0.11, 0.15), logo='img/woodpetankers-escudo-320.webp')

def _copy_weights(obj, P, srcP, srcW, bones):
    """Pesos de cada vértice de obj (posiciones P) = los del vértice más cercano de la sudadera."""
    from mathutils.kdtree import KDTree
    kd = KDTree(len(srcP))
    for i, q in enumerate(srcP): kd.insert(tuple(q), i)
    kd.balance()
    groups = {b: obj.vertex_groups.new(name=b) for b in bones}
    for i, q in enumerate(P):
        _, j, _ = kd.find(tuple(q))
        for k in np.nonzero(srcW[j] > 1e-3)[0]: groups[bones[k]].add([i], float(srcW[j, k]), 'REPLACE')

def _attach(obj, rig):
    arm = obj.modifiers.new('Armature', 'ARMATURE'); arm.object = rig
    mwo = obj.matrix_world.copy(); obj.parent = rig; obj.matrix_world = mwo

def _mat(name, color=None, tex=None, rough=0.95, alpha=False):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    if tex is not None:
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = tex; nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color'])
        if alpha: nt.links.new(tx.outputs['Alpha'], bsdf.inputs['Alpha'])
    else: bsdf.inputs['Base Color'].default_value = (*[((c + 0.055) / 1.055) ** 2.4 for c in color], 1)   # sRGB -> lineal
    bsdf.inputs['Roughness'].default_value = rough
    return m

def _raster_pos(tris_uv, tris_P, S):
    """Posición 3D de cada texel (S x S, fila 0 = abajo) a partir de triángulos con UV y posiciones."""
    pos = np.zeros((S, S, 3), np.float32); filled = np.zeros((S, S), bool)
    for uv, P3 in zip(tris_uv * S, tris_P):
        x0, y0 = np.floor(uv.min(0)).astype(int); x1, y1 = np.ceil(uv.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, S - 1), min(y1, S - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = uv
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den; l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den; l3 = 1 - l1 - l2
        m = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
        p = l1[..., None] * P3[0] + l2[..., None] * P3[1] + l3[..., None] * P3[2]
        sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        pos[sl][m] = p[m]; filled[sl] |= m
    return pos, filled

def _dilate(img, filled, n=4):
    for _ in range(n):
        acc = np.zeros(img.shape[:2] + (img.shape[2],), np.float32); cnt = np.zeros(img.shape[:2], np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sf = np.roll(filled, (dy, dx), (0, 1)); acc += np.roll(img, (dy, dx), (0, 1)) * sf[..., None]; cnt += sf
        add = ~filled & (cnt > 0); img[add] = acc[add] / cnt[add, None]; filled = filled | add
    return img

def _laplace(P, edges, n, lam=0.5, mu=-0.53, fixed=None):
    nb = [[] for _ in range(len(P))]
    for a, b in edges: nb[a].append(b); nb[b].append(a)
    idx = np.repeat(np.arange(len(P)), [len(x) for x in nb]); nbi = np.concatenate([np.array(x, int) for x in nb])
    cnt = np.maximum(np.bincount(idx, minlength=len(P)), 1)[:, None]
    for _ in range(n):
        for k in (lam, mu):
            avg = np.zeros_like(P); np.add.at(avg, idx, P[nbi]); avg /= cnt
            step = (avg - P) * k
            if fixed is not None: step[fixed] = 0
            P = P + step
    return P

def _cut_suits(hem_z, pel):
    """Quita la parte de arriba de la ropa (camiseta, blusa, top) y devuelve la superficie que queda (pantalón, falda)."""
    import bmesh
    keptV, keptT = [], []
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or 'suit' not in o.name.lower(): continue
        sv = [(m, m.show_viewport) for m in o.modifiers]
        for m, _ in sv: m.show_viewport = False
        dg = bpy.context.evaluated_depsgraph_get(); eo = o.evaluated_get(dg); mo = eo.to_mesh()
        Z = np.array([(o.matrix_world @ v.co)[2] for v in mo.vertices]); eo.to_mesh_clear()
        for m, v in sv: m.show_viewport = v
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
        comp = {}; cid = 0
        for f0 in bm.faces:                                                  # piezas sueltas de la prenda
            if f0.index in comp: continue
            stack = [f0]; comp[f0.index] = cid
            while stack:
                fx = stack.pop()
                for v in fx.verts:
                    for fy in v.link_faces:
                        if fy.index not in comp: comp[fy.index] = cid; stack.append(fy)
            cid += 1
        zmed = {c: np.median([Z[v.index] for fx in bm.faces if comp[fx.index] == c for v in fx.verts]) for c in range(cid)}
        upper = {c for c, z in zmed.items() if z > pel[2]} if cid > 1 else set()   # de una sola pieza: solo se recorta por altura
        print('ROPA', o.name, 'piezas:', cid, 'alturas', sorted(round(z, 2) for z in zmed.values()))
        kill = [fc for fc in bm.faces if comp[fc.index] in upper or (cid == 1 and all(Z[v.index] > hem_z + 0.035 for v in fc.verts))]
        bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free()
        Zw = np.array([tuple(o.matrix_world @ v.co) for v in o.data.vertices])
        o.data.calc_loop_triangles()
        off = sum(len(x) for x in keptV); keptV.append(Zw); keptT.append(np.array([lt.vertices[:] for lt in o.data.loop_triangles]).reshape(-1, 3) + off)
        print('ROPA recortada', o.name, len(kill), 'caras')
    return (np.concatenate(keptV), np.concatenate(keptT)) if keptV else (None, None)

def make_hoodie(body, rig, spec):
    """Sudadera con capucha granate: cuerpo y mangas salen de la piel (recortada por el bajo, el escote y los puños,
    separada y suavizada como tela, con los pesos de los huesos del cuerpo), canalé en puños y bajo, bolsillo canguro,
    capucha bajada sobre la espalda, cuello, cordones y el escudo de Woodpetanker's pequeño en el lado del corazón.
    La parte de arriba de la ropa que llevaba se recorta (se queda el pantalón o la falda)."""
    import bmesh
    from mathutils.bvhtree import BVHTree
    sst = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    bw = lambda n, tail=False: np.array(rig.matrix_world @ (rig.data.bones[n].tail_local if tail else rig.data.bones[n].head_local))
    # 1. piel en reposo (sin modificadores: mismos índices que la malla)
    saved = [(m, m.show_viewport) for m in body.modifiers]
    for m, _ in saved: m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
    mw = body.matrix_world; n3 = mw.to_3x3().inverted().transposed()
    V = np.array([tuple(mw @ v.co) for v in me.vertices]); NV = np.array([tuple((n3 @ v.normal).normalized()) for v in me.vertices])
    LT = np.array([lt.vertices[:] for lt in me.loop_triangles]); LL = np.array([lt.loops[:] for lt in me.loop_triangles])
    uvd = me.uv_layers.active.data; UVl = np.empty(len(uvd) * 2, np.float32); uvd.foreach_get('uv', UVl); UVl = UVl.reshape(-1, 2)
    ev.to_mesh_clear()
    for m, v in saved: m.show_viewport = v
    bones = [b.name for b in rig.data.bones]; bi = {b: k for k, b in enumerate(bones)}
    gname = {g.index: g.name for g in body.vertex_groups}
    W = np.zeros((len(V), len(bones)), np.float32); in_body = np.zeros(len(V), bool)
    for v in body.data.vertices:
        for g in v.groups:
            n = gname[g.group]
            if n in bi: W[v.index, bi[n]] = g.weight
            elif n == 'body' and g.weight > 0.5: in_body[v.index] = True
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    dom = np.array(bones)[W.argmax(1)]
    ARM = ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
    side = np.array([d_[-2:] if d_.startswith(ARM) else '' for d_ in dom])
    # 2. campo «dentro de la sudadera» (positivo dentro): bajo, escote y puños
    pel = bw('pelvis'); hem_z = pel[2] - 0.07
    nk = bw('neck_01'); base = nk[2]
    al = np.arctan2(V[:, 0] - nk[0], -(V[:, 1] - nk[1]))                       # 0 delante, ±π detrás
    zc = base - 0.00125 - 0.0225 * np.cos(al) - 0.00625 * np.cos(2 * al)       # escote: 3 cm más bajo delante
    f = zc - V[:, 2]
    f = np.where(side == '', np.minimum(f, V[:, 2] - hem_z), f)
    cuff = {}
    for sd in ('_l', '_r'):
        el, wr = bw('lowerarm' + sd), bw('hand' + sd); dvec = (wr - el) / np.linalg.norm(wr - el); Wc = wr - dvec * 0.012
        cuff[sd] = (Wc, dvec)
        fa = -((V - Wc) @ dvec)
        f = np.where(side == sd, np.minimum(f, fa), f)
    f = np.where(np.isin(dom, [b for b in bones if b.startswith(('thumb', 'index', 'middle', 'ring', 'pinky'))]), -1.0, f)
    f[~in_body] = -1.0
    # holgura (distancia a la piel): ancha abajo, ajustada en escote, puños y bajo (canalé)
    zrel = (V[:, 2] - hem_z) / max(base - hem_z, 0.1)
    th_t = 0.016 + 0.014 * (1 - sst(0.15, 0.55, zrel))
    th_t = th_t * (1 - sst(0.06, 0.0, V[:, 2] - hem_z) * 0.45)
    th_t = np.where(zc - V[:, 2] < 0.03, 0.006 + (th_t - 0.006) * sst(0.0, 0.03, zc - V[:, 2]), th_t)
    th = th_t.copy()
    for sd, (Wc, dvec) in cuff.items():
        dist = -((V - Wc) @ dvec)                                                # distancia al borde del puño
        a_th = 0.013 + 0.005 * sst(0.25, 0.08, dist)
        a_th = a_th * (0.45 + 0.55 * sst(0.0, 0.055, dist))
        th = np.where(side == sd, a_th, th)
    # 3. recorte por el campo («marching triangles»), con UV por esquina y pesos interpolados
    keep = (f[LT] > 0).any(1)
    verts, vmap, emap, faces = [], {}, {}, []
    def vid(i):
        if i not in vmap: vmap[i] = len(verts); verts.append((V[i], NV[i], W[i], th[i], i))
        return vmap[i]
    def eid(i, j):
        k = (min(i, j), max(i, j))
        if k not in emap:
            t = f[k[0]] / (f[k[0]] - f[k[1]])
            n_ = NV[k[0]] + (NV[k[1]] - NV[k[0]]) * t
            emap[k] = len(verts); verts.append((V[k[0]] + (V[k[1]] - V[k[0]]) * t, n_ / np.linalg.norm(n_), W[k[0]] + (W[k[1]] - W[k[0]]) * t, th[k[0]] + (th[k[1]] - th[k[0]]) * t, -1))
        return emap[k]
    for tri, lp in zip(LT[keep], LL[keep]):
        ins = f[tri] > 0
        if ins.all(): faces.append(([vid(i) for i in tri], [UVl[l] for l in lp])); continue
        poly, puv = [], []
        for k in range(3):
            a, b = tri[k], tri[(k + 1) % 3]; ua, ub = UVl[lp[k]], UVl[lp[(k + 1) % 3]]
            if f[a] > 0: poly.append(vid(a)); puv.append(ua)
            if (f[a] > 0) != (f[b] > 0):
                t = f[a] / (f[a] - f[b]); poly.append(eid(a, b)); puv.append(ua + (ub - ua) * t)
        for k in range(1, len(poly) - 1): faces.append(([poly[0], poly[k], poly[k + 1]], [puv[0], puv[k], puv[k + 1]]))
    P0 = np.array([v[0] for v in verts]); Nn = np.array([v[1] for v in verts]); Wn = np.array([v[2] for v in verts]); Th = np.array([v[3] for v in verts])
    # 4. tela: separada de la piel, suavizada (sin la anatomía) y siempre por fuera del cuerpo
    edges = set()
    for fc, _ in faces:
        for k in range(3): edges.add((min(fc[k], fc[(k + 1) % 3]), max(fc[k], fc[(k + 1) % 3])))
    edges = np.array(list(edges))
    P = P0 + Nn * Th[:, None]
    P = _laplace(P, edges, 6)
    btris = LT[in_body[LT].all(1)]
    tree = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(t) for t in btris])
    SV, ST = _cut_suits(hem_z, pel)                                         # pantalón o falda que queda debajo
    stree = BVHTree.FromPolygons([tuple(v) for v in SV], [tuple(t) for t in ST]) if SV is not None and len(ST) else None
    for i in range(len(P)):
        loc, nrm, _, _ = tree.find_nearest(tuple(P[i]))
        if loc is None: continue
        loc = np.array(loc); nrm = np.array(nrm)
        if nrm @ Nn[i] < 0: nrm = -nrm
        dmin = max(0.0045, Th[i] * 0.55)
        if (P[i] - loc) @ nrm < dmin: P[i] = loc + nrm * dmin
        if stree is not None and P[i][2] < hem_z + 0.2:                     # y por fuera del pantalón o la falda
            hit = stree.find_nearest(tuple(P[i]), 0.06)
            if hit[0] is not None:
                l2, n2 = np.array(hit[0]), np.array(hit[1])
                if n2 @ Nn[i] < 0: n2 = -n2
                if (P[i] - l2) @ n2 < 0.006: P[i] = l2 + n2 * 0.006
    # 5. malla, UV del cuerpo y textura (algodón perchado granate, canalé, bolsillo canguro)
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    bv = [bm.verts.new(tuple(p)) for p in P]
    for fc, uvs in faces:
        try: fb = bm.faces.new([bv[i] for i in fc])
        except ValueError: continue
        for lp_, uv_ in zip(fb.loops, uvs): lp_[uvl].uv = (float(uv_[0]), float(uv_[1]))
    me_h = bpy.data.meshes.new('sudadera'); bm.to_mesh(me_h); bm.free()
    hood = bpy.data.objects.new('sudadera', me_h); bpy.context.scene.collection.objects.link(hood)
    for p_ in me_h.polygons: p_.use_smooth = True
    S = 1024
    tuv = np.array([[uvs[0], uvs[1], uvs[2]] for _, uvs in faces], np.float32); tP0 = P0[np.array([fc for fc, _ in faces])]
    pos, filled = _raster_pos(tuv, tP0, S)
    armw = np.zeros((S, S, 2), np.float32)                  # cuánto de manga (izquierda, derecha) tiene cada texel
    rng = np.random.default_rng(12)
    col = np.array(spec['color'], np.float32)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    grain = rng.random((S, S)).astype(np.float32)
    heather = 0.5 + 0.5 * np.sin((xx * 0.8 + yy * 1.3) * 0.9) * np.sin((xx * 1.7 - yy * 0.6) * 0.45)
    img = np.zeros((S, S, 4), np.float32); img[..., 3] = 1
    img[..., :3] = col * (0.9 + 0.12 * grain[..., None] + 0.05 * heather[..., None])
    pz = pos[..., 2]; px = pos[..., 0]; py = pos[..., 1]
    # canalé del bajo: rayas verticales alrededor del cuerpo
    ang_b = np.arctan2(px - nk[0], -(py - nk[1]))
    hem_band = filled & (pz < hem_z + 0.055) & (pz > hem_z - 0.02)
    rib = 0.82 + 0.18 * (0.5 + 0.5 * np.sin(ang_b * 0.17 / 0.0032 * 2 * np.pi / (2 * np.pi) * 2 * np.pi))
    img[hem_band, :3] *= rib[hem_band, None]
    seam = filled & (np.abs(pz - (hem_z + 0.056)) < 0.0012)
    img[seam, :3] *= 0.6
    # canalé de los puños
    for sd, (Wc, dvec) in cuff.items():
        rel = pos - Wc; dist = -(rel @ dvec)
        u_ = np.cross(dvec, [0, 0, 1.0]); u_ /= np.linalg.norm(u_); v_ = np.cross(dvec, u_)
        ang = np.arctan2(rel @ v_, rel @ u_)
        sidex = (px > 0) if sd == '_l' else (px < 0)
        armlike = filled & sidex & (np.abs(px) > 0.2)
        band = armlike & (dist > -0.005) & (dist < 0.055)
        ribc = 0.82 + 0.18 * (0.5 + 0.5 * np.sin(ang * 0.035 / 0.0028 * 2 * np.pi / (2 * np.pi) * 2 * np.pi))
        img[band, :3] *= ribc[band, None]
        sm = armlike & (np.abs(dist - 0.056) < 0.0012); img[sm, :3] *= 0.6
    # bolsillo canguro: costura pespunteada y sombra bajo el borde de arriba
    front = filled & (py < nk[1] - 0.02)
    zb0, zb1 = hem_z + 0.06, hem_z + 0.24
    hw = 0.15 - 0.05 * np.clip((pz - zb0) / (zb1 - zb0), 0, 1)
    inside_p = front & (pz > zb0) & (pz < zb1) & (np.abs(px) < hw)
    edge_top = front & (np.abs(pz - zb1) < 0.0013) & (np.abs(px) < 0.10)
    edge_side = front & (pz > zb0) & (pz < zb1) & (np.abs(np.abs(px) - hw) < 0.0013)
    mouth_ = front & (pz > zb0 + 0.06) & (pz < zb1) & (np.abs(np.abs(px) - (hw + 0.012 * np.sin(np.clip((pz - zb0 - 0.06) / (zb1 - zb0 - 0.06), 0, 1) * np.pi))) < 0.004)
    stitch = (edge_top | edge_side) & ((xx + yy) % 6 < 3.5)
    img[inside_p, :3] *= (0.97 - 0.08 * sst(zb1 - 0.012, zb1, pz[inside_p]))[:, None]
    img[edge_top | edge_side, :3] *= 0.62
    img[stitch, :3] = np.minimum(col * 1.6, 1)
    img[mouth_, :3] *= 0.7
    img = _dilate(img, filled, 5)
    im = bpy.data.images.new('sudadera_' + CUR, S, S, alpha=False)
    im.pixels.foreach_set(img.ravel()); im.filepath_raw = os.path.join(TMP, 'sudadera_' + CUR + '.png'); im.file_format = 'PNG'; im.save()
    me_h.materials.append(_mat('sudadera', tex=im))
    sol = hood.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = 0.003; sol.offset = -1.0
    groups = {b: hood.vertex_groups.new(name=b) for b in bones}
    for i in range(len(P)):
        for k in np.nonzero(Wn[i] > 1e-3)[0]: groups[bones[k]].add([i], float(Wn[i, k]), 'REPLACE')
    _attach(hood, rig)
    # 6. cuello y capucha bajada (sobre la espalda), cordones y escudo
    me_h.calc_loop_triangles()
    Hverts = P; Htris = np.array([lt.vertices[:] for lt in me_h.loop_triangles])
    htree = BVHTree.FromPolygons([tuple(p) for p in Hverts], [tuple(t) for t in Htris])
    # borde del escote: aristas de borde cerca del cuello
    from collections import defaultdict
    ecount = defaultdict(int)
    for t in Htris:
        for k in range(3): ecount[(min(t[k], t[(k + 1) % 3]), max(t[k], t[(k + 1) % 3]))] += 1
    bnd = [e for e, c in ecount.items() if c == 1 and Hverts[e[0], 2] > base - 0.09 and Hverts[e[1], 2] > base - 0.09 and abs(Hverts[e[0], 0] - nk[0]) < 0.14]
    adj = defaultdict(list)
    for a, b in bnd: adj[a].append(b); adj[b].append(a)
    start = min(adj, key=lambda i: (np.arctan2(Hverts[i, 0] - nk[0], -(Hverts[i, 1] - nk[1])) % (2 * np.pi)))
    ring, prev, cur = [start], None, start
    for _ in range(len(adj) + 2):
        nxt = [x for x in adj[cur] if x != prev]
        if not nxt or nxt[0] == start: break
        prev, cur = cur, nxt[0]; ring.append(cur)
    R0 = Hverts[ring]
    a0_ = np.arctan2(R0[:, 0] - nk[0], -(R0[:, 1] - nk[1]))
    o_ = np.argsort(a0_); R0 = R0[o_]; a0_ = a0_[o_]
    NR = 72
    a_r = -np.pi + 2 * np.pi * (np.arange(NR) + 0.5) / NR
    ap = np.concatenate([a0_ - 2 * np.pi, a0_, a0_ + 2 * np.pi]); Rp = np.concatenate([R0, R0, R0])
    R = np.stack([np.interp(a_r, ap, Rp[:, k]) for k in range(3)], 1)
    for _ in range(6):                                                      # suavizado circular
        R = 0.5 * R + 0.25 * (np.roll(R, 1, 0) + np.roll(R, -1, 0))
    rad = R[:, :2] - nk[:2]; rad = np.concatenate([rad / np.linalg.norm(rad, axis=1, keepdims=True), np.zeros((len(R), 1))], 1)
    Hc = 0.024 + 0.014 * (-np.cos(a_r))                                         # cuello: 1 cm delante, 3,8 cm detrás
    rows = []
    for k, (h_, out) in enumerate([(0.0, 0.0), (0.35, 0.004), (0.7, 0.008), (1.0, 0.013), (1.0, 0.024), (0.82, 0.03)]):
        rows.append(R + rad * out + np.array([0, 0, 1.0]) * (Hc * h_)[:, None] - rad * 0.002 * (k == 0))
    bm = bmesh.new(); uvc = bm.loops.layers.uv.new('UVMap')
    G = [[bm.verts.new(tuple(p)) for p in row] for row in rows]
    n_ = len(R)
    for r_ in range(len(rows) - 1):
        for j in range(n_):
            j2 = (j + 1) % n_
            fb = bm.faces.new([G[r_][j], G[r_][j2], G[r_ + 1][j2], G[r_ + 1][j]])
            for lp_, (a, b) in zip(fb.loops, [(r_, j), (r_, j2), (r_ + 1, j2), (r_ + 1, j)]): lp_[uvc].uv = ((j + (b != j)) / n_, 0.02 + 0.12 * a / len(rows))
    # capucha: parche de la espalda con forma de gota, abombado como un cojín
    zb_ = R[np.argmax(np.abs(a_r))][2]                                         # escote detrás
    def g_of(p):
        v = zb_ - p[:, 2]
        w = np.where(v < 0.06, 0.115 + 0.02 * np.clip(v, 0, 0.06) / 0.06, 0.135 * np.sqrt(np.clip(1 - ((v - 0.06) / 0.2) ** 2, 0, 1)))
        return np.where((p[:, 1] > nk[1] - 0.01) & (v > -0.01), w - np.abs(p[:, 0] - nk[0]), -1.0)
    gH = g_of(Hverts)
    hv, hmap, hemap, hfaces = [], {}, {}, []
    def hvid(i):
        if i not in hmap: hmap[i] = len(hv); hv.append((Hverts[i], gH[i]))
        return hmap[i]
    def heid(i, j):
        k = (min(i, j), max(i, j))
        if k not in hemap:
            t = gH[k[0]] / (gH[k[0]] - gH[k[1]]); hemap[k] = len(hv); hv.append((Hverts[k[0]] + (Hverts[k[1]] - Hverts[k[0]]) * t, 0.0))
        return hemap[k]
    for tri in Htris:
        ins = gH[tri] > 0
        if not ins.any(): continue
        if ins.all(): hfaces.append([hvid(i) for i in tri]); continue
        poly = []
        for k in range(3):
            a, b = tri[k], tri[(k + 1) % 3]
            if gH[a] > 0: poly.append(hvid(a))
            if (gH[a] > 0) != (gH[b] > 0): poly.append(heid(a, b))
        for k in range(1, len(poly) - 1): hfaces.append([poly[0], poly[k], poly[k + 1]])
    if hv:
        HP = np.array([x[0] for x in hv]); Hg = np.array([x[1] for x in hv])
        nrm_h = []
        for p in HP:
            loc, nrm, _, _ = htree.find_nearest(tuple(p)); nrm_h.append(np.array(nrm) if nrm is not None else np.array([0, 1.0, 0]))
        nrm_h = np.array(nrm_h); nrm_h[nrm_h[:, 1] < 0] *= -1
        vH = zb_ - HP[:, 2]
        T = 0.006 + 0.024 * sst(0.0, 0.045, Hg) * (1 - 0.55 * sst(0.08, 0.22, vH)) + 0.007 * np.exp(-(Hg / 0.011) ** 2) * (vH > 0.02)
        HP2 = HP + nrm_h * T[:, None]
        he = set()
        for fc in hfaces:
            for k in range(3): he.add((min(fc[k], fc[(k + 1) % 3]), max(fc[k], fc[(k + 1) % 3])))
        HP2 = _laplace(HP2, np.array(list(he)), 4)
        print('CAPUCHA cojín: %d caras, grosor máx. %.1f cm, centro en x=%.3f y=%.3f z=%.3f' % (len(hfaces), T.max() * 100, *HP2.mean(0)))
        base_i = len(bm.verts)
        hb = [bm.verts.new(tuple(p)) for p in HP2]
        bm.verts.ensure_lookup_table()
        for fc in hfaces:
            try:
                fb = bm.faces.new([hb[i] for i in fc])
                for lp_, i in zip(fb.loops, fc): lp_[uvc].uv = (0.5 + (HP[i, 0] - nk[0]) * 2.5, 0.2 + (zb_ - HP[i, 2]) * 2.5)
            except ValueError: pass
    bm.normal_update()
    me_k = bpy.data.meshes.new('capucha'); bm.to_mesh(me_k); bm.free()
    capu = bpy.data.objects.new('capucha', me_k); bpy.context.scene.collection.objects.link(capu)
    for p_ in me_k.polygons: p_.use_smooth = True
    # normales hacia fuera (lejos del eje del cuerpo)
    for p_ in me_k.polygons:
        c_ = np.array(p_.center); out = c_[:2] - nk[:2]
        if np.array(p_.normal)[:2] @ out < 0: p_.flip()
    S2 = 512
    fl = col * (0.9 + 0.12 * np.random.default_rng(3).random((S2, S2, 1)).astype(np.float32))
    uu = (np.arange(S2) + 0.5) / S2
    UU, VV = np.meshgrid(uu, uu)                                            # fila 0 = abajo (v = 0)
    xh = (UU - 0.5) / 2.5; vh = (VV - 0.2) / 2.5
    wv = np.where(vh < 0.06, 0.115 + 0.02 * np.clip(vh, 0, 0.06) / 0.06, 0.135 * np.sqrt(np.clip(1 - ((vh - 0.06) / 0.2) ** 2, 0, 1)))
    gh = wv - np.abs(xh); pill = (VV > 0.18) & (gh > -0.01)
    shade = np.where(pill, 0.72 + 0.28 * sst(0.0, 0.02, gh), 1.0)
    cseam = pill & (np.abs(xh) < 0.0011) & (vh > 0.01)
    rimst = pill & (np.abs(gh - 0.009) < 0.0009) & (((UU + VV) * S2) % 6 < 3.5)
    fl = fl * shade[..., None]
    fl[cseam] *= 0.55; fl[rimst] = np.minimum(col * 1.6, 1)
    collar_top = (VV < 0.15) & (VV > 0.02 + 0.12 * 3.6 / 6)
    fl[collar_top] *= 0.85
    im2 = bpy.data.images.new('capucha_' + CUR, S2, S2, alpha=False)
    im2.pixels.foreach_set(np.concatenate([fl, np.ones((S2, S2, 1), np.float32)], 2).astype(np.float32).ravel()); im2.filepath_raw = os.path.join(TMP, 'capucha_' + CUR + '.png'); im2.file_format = 'PNG'; im2.save()
    me_k.materials.append(_mat('capucha', tex=im2))
    sol = capu.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = 0.0035; sol.offset = -1.0
    _copy_weights(capu, [capu.matrix_world @ v.co for v in me_k.vertices], P, Wn, bones); _attach(capu, rig)
    # cordones: salen del cuello por delante y caen sobre el pecho
    bm = bmesh.new()
    front_i = np.argsort(np.abs(a_r))[:1]
    for sgn in (-1, 1):
        a0 = sgn * 0.33; j = np.argmin(np.abs(a_r - a0)); st_ = R[j] + rad[j] * 0.006 + np.array([0, 0, Hc[j] * 0.5])
        pts = []
        for k in range(14):
            q = st_ + np.array([sgn * 0.004 * k / 13, 0, -0.018 * k])
            loc, nrm, _, _ = htree.find_nearest(tuple(q))
            if loc is not None and k > 0:
                nrm = np.array(nrm); nrm = -nrm if nrm[1] > 0 else nrm
                q = np.array(loc) + nrm * 0.0065
            pts.append(q)
        prevring = None
        for k, q in enumerate(pts):
            t_ = (pts[min(k + 1, 13)] - pts[max(k - 1, 0)]); t_ /= np.linalg.norm(t_)
            u_ = np.cross(t_, [0, 1.0, 0]); u_ /= np.linalg.norm(u_); v_ = np.cross(t_, u_)
            r = 0.0036 if k >= 12 else 0.0027
            ringv = [bm.verts.new(tuple(q + (u_ * np.cos(a) + v_ * np.sin(a)) * r)) for a in np.linspace(0, 2 * np.pi, 8, endpoint=False)]
            if prevring:
                for m_ in range(8): bm.faces.new([prevring[m_], prevring[(m_ + 1) % 8], ringv[(m_ + 1) % 8], ringv[m_]])
            prevring = ringv
        bm.faces.new(prevring[::-1])
    bm.normal_update()
    me_c = bpy.data.meshes.new('cordones'); bm.to_mesh(me_c); bm.free()
    cords = bpy.data.objects.new('cordones', me_c); bpy.context.scene.collection.objects.link(cords)
    for p_ in me_c.polygons: p_.use_smooth = True
    me_c.materials.append(_mat('cordones', color=spec.get('cord', (0.4, 0.11, 0.15)), rough=0.8))
    _copy_weights(cords, [v.co for v in me_c.vertices], P, Wn, bones); _attach(cords, rig)
    # escudo bordado en el lado del corazón (izquierda de quien la lleva = +x)
    lp_path = os.path.join(ROOT, spec['logo'])
    if os.path.exists(lp_path):
        ci = bpy.data.images.load(lp_path); cw, ch = ci.size
        cp = np.empty(cw * ch * 4, np.float32); ci.pixels.foreach_get(cp); cp = cp.reshape(ch, cw, 4)
        yy2, xx2 = np.mgrid[0:ch, 0:cw].astype(np.float32)
        cp[..., :3] *= (0.9 + 0.1 * np.sin((xx2 - yy2) * 2 * np.pi / 2.4))[..., None]       # hilo del bordado
        cp[..., 3] = np.clip((cp[..., 3] - 0.35) / 0.3, 0, 1)
        lim = bpy.data.images.new('escudo_' + CUR, cw, ch, alpha=True)
        lim.pixels.foreach_set(cp.ravel()); lim.filepath_raw = os.path.join(TMP, 'escudo_' + CUR + '.png'); lim.file_format = 'PNG'; lim.save()
        sh_w = bw('upperarm_l')[0] - nk[0]
        tgt = np.array([nk[0] + 0.48 * sh_w, nk[1] - 0.5, base - 0.115])
        hit = htree.ray_cast(tuple(tgt), (0, 1.0, 0))
        if hit[0] is not None:
            Hp = np.array(hit[0]); Hn = np.array(hit[1]); Hn = -Hn if Hn[1] > 0 else Hn
            ux = np.cross([0, 0, 1.0], Hn); ux /= np.linalg.norm(ux); ux = ux if ux[0] > 0 else -ux; uz = np.cross(Hn, ux); uz = uz if uz[2] > 0 else -uz
            Sz = 0.062; NG = 10
            bm = bmesh.new(); uvq = bm.loops.layers.uv.new('UVMap')
            grid = []
            for gy in range(NG + 1):
                row = []
                for gx in range(NG + 1):
                    q = Hp + ux * (gx / NG - 0.5) * Sz + uz * (gy / NG - 0.5) * Sz
                    h2 = htree.ray_cast(tuple(q + Hn * 0.05), tuple(-Hn))
                    if h2[0] is not None: q = np.array(h2[0])
                    row.append(bm.verts.new(tuple(q + Hn * 0.0022)))
                grid.append(row)
            for gy in range(NG):
                for gx in range(NG):
                    q4 = [(gy, gx), (gy, gx + 1), (gy + 1, gx + 1), (gy + 1, gx)]
                    fb = bm.faces.new([grid[a][b] for a, b in q4])
                    for lp_, (a, b) in zip(fb.loops, q4): lp_[uvq].uv = (b / NG, a / NG)
            bm.normal_update()
            me_e = bpy.data.meshes.new('escudo'); bm.to_mesh(me_e); bm.free()
            esc = bpy.data.objects.new('escudo', me_e); bpy.context.scene.collection.objects.link(esc)
            for p_ in me_e.polygons:
                if np.array(p_.normal) @ Hn < 0: p_.flip()
            me_e.materials.append(_mat('escudo', tex=lim, rough=0.7, alpha=True))
            _copy_weights(esc, [v.co for v in me_e.vertices], P, Wn, bones); _attach(esc, rig)
    print('SUDADERA', len(P), 'vértices; bajo a %.2f m, escote %.2f m; capucha %d vértices' % (hem_z, base, len(me_k.vertices)))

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

def recolor_obj(obj, sel, color, white=False, flat=False):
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
    if flat:   # sin estampados (el logotipo de MakeHuman en pecho y espalda): solo la sombra amplia de los pliegues
        luma = blur(blur(luma[..., 0], 6), 6)[..., None]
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
    if d.get('shirt') and not os.environ.get('NOPAINT') and os.environ.get('NOHOODIE'):   # con la sudadera, la parte de arriba de la ropa se quita
        hip = (rig.matrix_world @ rig.data.bones['pelvis'].head_local)[2]
        o = next(o for o in bpy.data.objects if d['shirt']['obj'] in o.name.lower())
        above = d['shirt'].get('above', 0.07)
        recolor_obj(o, lambda c: c[2] > hip + above, d['shirt']['color'], d['shirt'].get('white', False), d['shirt'].get('flat', False))
    if d.get('hair_tint') and d.get('hair'):
        h = next((o for o in bpy.data.objects if d['hair'].split('/')[0] in o.name.lower()), None)
        if h: tint_hair(h, d['hair_tint'])
    if d.get('bandana'): make_bandana(body, rig, d['bandana'])
    if d.get('cap'): make_cap(body, rig, d['cap'])
    if not os.environ.get('NOHOODIE'): make_hoodie(body, rig, HOODIE)
    path = os.path.join(OUT, CUR + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_apply=True, export_skins=True,
                              export_animations=False, export_morph=False, export_image_format='WEBP', export_image_quality=82,
                              export_yup=True, export_cameras=False, export_lights=False)
    print('EXPORTADO', path, os.path.getsize(path) // 1024, 'KB')
