# Genera los jugadores de la Petanca 3D con MakeHuman (extensión MPFB de Blender) y los exporta a models/*.glb.
#
# Uso (desde la carpeta del proyecto):
#   blender -b --python tools/mkchars.py -- models            # los seis (Juan, Germán, José, Pilar, Ramón y Elio)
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
  'juan':  dict(ph=dict(gender=1.0, age=age(50), muscle=0.58, weight=0.7, height=0.64, proportions=0.6), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo',
                # como en sus fotos del 05-12-2026 (de frente, tres cuartos y perfil): gorra plana de cuadros en crema y barba
                # crespa, blanca en la barbilla y con el bigote castaño oscuro (make_flatcap y make_beard). La gorra, con las
                # medidas de la foto de perfil (las saca tools/juanface/fit2.py): el borde, casi a nivel todo alrededor (3 cm
                # sobre los ojos delante, 2 cm detrás y sobre las orejas), más ancha que la cabeza con orejas, y la visera,
                # corta, algo levantada y tapada casi entera por la copa. Hasta ese día llevaba una gris de espiga, más
                # calada: flatcap=dict(front=0.036, side=0.004, back=-0.035, wide=0.026, deep=0.014, top=0.003, flat=0.008,
                # brim=0.062, cover=0.84, tilt=10). Y antes, la bandana de camuflaje: bandana=dict(palette=[(190, 184, 142),
                # (108, 106, 76), (74, 60, 42), (36, 31, 24)], front=0.036, back=-0.04)
                flatcap=dict(front=0.031, side=0.007, back=0.021, wide=0.046, deep=0.024, top=0.006, flat=0.008, brim=0.052, cover=0.93, tilt=-10,
                             fabric='cuadros', light=(0.87, 0.79, 0.61), dark=(0.36, 0.33, 0.3), under=(0.4, 0.36, 0.29)),
                # (barba crespa y con cuerpo: capas de fuera algo más separadas que por defecto en la barbilla)
                # (y las canas, crema: en sus fotos la barba blanca tiene el tinte cálido de la piel —medido, 1 : 0,89 : 0,73—;
                # blancas del todo, junto a la piel de las fotos y con la luz del cielo del juego, salían azuladas; y el
                # bigote y lo de bajo el labio, castaños —1 : 0,72 : 0,52—, no negros)
                beard=dict(fit='tools/juanface/juan_fit.npz', lift=(0.0008, 0.001), step=0.0011, step_chin=0.002, len=0.011, len_chin=0.024,
                           tint=(1.0, 0.77, 0.57), tint_light=(1.0, 0.94, 0.85), tint_at=(0.24, 0.6)),
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit06/male_casualsuit06.mhclo', 'shoes04/shoes04.mhclo'],
                eyes=('brownlight', 0.5), skin_mul=(1.0, 0.93, 0.86),      # (castaño oscuro: con el iris 'brown' y el tinte del juego salían morados)
                # rasgos de partida (el resto lo decide el ajuste con sus fotos): cejas bajas, nariz ancha y algo de barriga. La
                # cabeza, sin hinchar (como se dejó el 01-12-2026): medida en su foto de frente, la cara con barba mide a la altura
                # de la boca 2 distancias entre ojos; con la cabeza y el cuello más llenos salía un 12 % más ancha
                targets={'head/head-round': 0.3, 'cheek/l-cheek-volume-decr': 0.2, 'cheek/r-cheek-volume-decr': 0.2,
                         'neck/neck-double-incr': 0.05, 'cheek/l-cheek-bones-incr': 0.2, 'cheek/r-cheek-bones-incr': 0.2,
                         'chin/chin-width-incr': 0.2, 'nose/nose-width1-incr': 0.3, 'nose/nose-volume-incr': 0.2, 'eyebrows/eyebrows-trans-down': 0.35,
                         'eyes/l-eye-height2-decr': 0.1, 'eyes/r-eye-height2-decr': 0.1, 'neck/neck-scale-horiz-incr': 0.2,
                         # cuerpo, como en su foto de cuerpo entero del 05-12-2026: corpulento, ancho de hombros y de pecho, con
                         # barriga redonda y brazos y piernas gruesos (antes salía delgado y desgarbado). Solo formas del tronco y
                         # de los brazos y las piernas, que no tocan ni un vértice de la cabeza: su ajuste a las fotos no cambia
                         # (ph, en cambio, sí movería la cabeza). Hasta ese día: barriga 0.5, cintura 0.3 y fondo del tronco 0.1
                         'stomach/stomach-pregnant-incr': 0.55, 'torso/measure-waist-circ-incr': 0.6, 'torso/torso-scale-depth-incr': 0.45,
                         'torso/torso-scale-horiz-incr': 0.35, 'torso/measure-bust-circ-incr': 0.35, 'torso/measure-shoulder-dist-incr': 0.2,
                         'hip/hip-scale-horiz-incr': 0.2, 'buttocks/buttocks-volume-incr': 0.2,
                         'arms/l-upperarm-fat-incr': 0.6, 'arms/r-upperarm-fat-incr': 0.6, 'arms/measure-upperarm-circ-incr': 0.4,
                         'arms/l-lowerarm-fat-incr': 0.45, 'arms/r-lowerarm-fat-incr': 0.45,
                         'legs/l-upperleg-fat-incr': 0.7, 'legs/r-upperleg-fat-incr': 0.7, 'legs/measure-thigh-circ-incr': 0.45,
                         'legs/l-lowerleg-fat-incr': 0.5, 'legs/r-lowerleg-fat-incr': 0.5},
                facial=dict(kind='goatee', color=(0.085, 0.065, 0.055), stubble=0.22), shirt=dict(obj='male_casualsuit06', color=(0.05, 0.05, 0.055), above=-0.16, white=True),
                pants=dict(color=(0.11, 0.14, 0.26), flat=False),     # vaquero azul oscuro, como en su foto (el de serie es gastado y claro)
                hoodie=dict(drape=40),                                # (la tela cae algo desde el pecho: con 10, la barriga salía como un bulto)
                photo='tools/juanface/juan_fit.npz'),
  # Germán (capitán de Woodpetanker's Gold): cara a partir de sus fotos (tools/germanface/), pelo gris plata largo arriba
  # y echado hacia atrás, corto a los lados (todo de make_quiff, sin pelo de MakeHuman), bigote y perilla canosos,
  # vaqueros grises oscuros y zapatillas blancas, como en la pista
  # Corpulento, como en la pista: ancho de hombros y de torso, algo de barriga, cuello ancho y cara llena y cuadrada.
  'german': dict(ph=dict(gender=1.0, age=age(52), muscle=0.66, weight=0.84, height=0.55, proportions=0.45), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', brows='eyebrow009/eyebrow009.mhclo',
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit01/male_casualsuit01.mhclo', 'shoes05/shoes05.mhclo'],
                eyes=('brownlight', 0.9),
                targets={'head/head-round': 0.25, 'head/head-square': 0.25, 'head/head-fat-incr': 0.3, 'cheek/l-cheek-volume-incr': 0.3, 'cheek/r-cheek-volume-incr': 0.3,
                         'chin/chin-width-incr': 0.3, 'nose/nose-width1-incr': 0.25, 'eyebrows/eyebrows-trans-down': 0.3,
                         'eyes/l-eye-height2-decr': 0.15, 'eyes/r-eye-height2-decr': 0.15, 'neck/neck-scale-horiz-incr': 0.45, 'neck/neck-double-incr': 0.2,
                         'stomach/stomach-pregnant-incr': 0.22, 'torso/torso-scale-horiz-incr': 0.3, 'torso/torso-scale-depth-incr': 0.2},
                quiff=dict(color=(0.81, 0.8, 0.775), mix_short=(0.2, 0.42), length=0.065, width=0.014, spacing=0.0065, volume=0.03, front=0.062, side=0.048, back=0.03,
                           recede=0.012, temple=0.95, fill_spacing=0.006, fuzz_spacing=0.0045, nape=0.024),
                hoodie=dict(neck_up=0.012),                           # con el cuello ancho, el escote de la sudadera va algo más arriba
                # bigote y perilla recortados, en volumen (pocos milímetros) sobre los que trae la textura
                beard=dict(fit='tools/germanface/german_fit.npz', size=512, strands=1500, layers=3, step=0.0006, step_chin=0.0005, sparse=True, fan=1.2,
                           lift=(0.0004, 0.0007), len=0.004, len_chin=0.003, tint=(1.0, 0.97, 0.94), mech=(6.0, 22.0, 2.6, 12.0)),
                photo='tools/germanface/german_fit.npz'),
  # José (José Antonio M., de Woodpetanker's Black): cara a partir de sus fotos (tools/joseface/), barba entera oscura con
  # canas en la barbilla, gafas de pasta, la gorra negra del equipo del revés, pantalón negro y botas de montaña marrones
  'jose':  dict(ph=dict(gender=1.0, age=age(50), muscle=0.42, weight=0.92, height=0.5, proportions=0.45), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', brows='eyebrow009/eyebrow009.mhclo', eyes=('brown', 0.9),
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit06/male_casualsuit06.mhclo', 'shoes02/shoes02.mhclo'],
                # (barriga redonda y cintura ancha, como en sus fotos con la sudadera: el 05-12-2026 se subió, con formas
                # solo del tronco y la cadera, porque salía demasiado delgado)
                targets={'stomach/stomach-pregnant-incr': 0.6, 'torso/measure-waist-circ-incr': 0.7, 'torso/torso-scale-depth-incr': 0.2,
                         'hip/hip-scale-horiz-incr': 0.15, 'neck/neck-scale-horiz-incr': 0.3, 'head/head-round': 0.25,
                         'cheek/l-cheek-volume-incr': 0.2, 'cheek/r-cheek-volume-incr': 0.2},
                pants=dict(color=(0.045, 0.045, 0.05)), shoes_tint=(0.5, 0.4, 0.3),
                cap=dict(color=(0.028, 0.028, 0.032), under=(0.05, 0.075, 0.06), front=0.015, back=0.055,
                         crest='img/woodpetankers-escudo-320.webp', reverse=True),
                glasses=dict(color=(0.045, 0.035, 0.03), rim=0.0019, depth=0.0028, top=1.25, bridge=(0.0013, 0.0017),
                             temple=(0.0009, 0.0024, 0.0015)), teeth_dark=0.4, mh_brows=True,
                hoodie=dict(drape=10),                                # (pocas pasadas: la tela no marca el ombligo, y la barriga se queda)
                photo='tools/joseface/jose_fit.npz'),
  # Pilar (la veterana; desde el 04-12-2026 en lugar de Marta, que era inventada): cara a partir de sus fotos
  # (tools/pilarface/). Mujer mayor, baja y robusta, algo cargada de hombros, con el pelo gris corto. Lleva la sudadera en
  # ROJO (petición expresa del 05-12-2026; antes, azul) y, encima, su bufanda azul marino de Woodpetanker's, como en sus
  # fotos (make_hoodie → _bufanda; la tela, tools/parches/bufanda.py); pantalón recto color camel y zapato oscuro
  'pilar': dict(ph=dict(gender=0.0, age=age(84), muscle=0.3, weight=0.74, height=0.25, proportions=0.4, cupsize=0.4, firmness=0.6), race='caucasian',
                skin='old_caucasian_female/old_caucasian_female.mhmat',
                # pelo generado (make_fluff; los de MakeHuman, con la cabeza ajustada, quedaban como un casco suelto): melena corta,
                # canosa y ahuecada, peinada de su izquierda a su derecha. Medido en su foto de frente (en distancias entre ojos): le
                # nace a 0,95 sobre los ojos (la frente queda a la vista), sube hasta 2,2, mide 3,2 de ancho y a los lados le tapa
                # las orejas hasta 0,4 por debajo de los ojos; arriba, canas claras, y más oscuro a los lados
                # (color: gris cálido medido en la captura del juego, donde el cielo lo azulea: con (0.5, 0.5, 0.51) salía azulado
                # (b* -6 a -8), con (0.6, 0.57, 0.53) malva a la sombra (b* -3 a -4) y con (0.6, 0.58, 0.5) verdoso; con este, b* +0,5 a +3,5)
                # (12-12-2026: más corto y pegado, y algo revuelto: con volume=(0.036, 0.032, 0.026), length=(0.09, 0.065, 0.04) y mess=0.08
                # —peinado liso y ahuecado— en el juego quedaba como un casco alto, más voluminoso que en sus fotos)
                fluff=dict(color=(0.6, 0.57, 0.495), dark=(0.1, 0.8), front_clip=0.004, part=0.045, front=0.056, volume=(0.026, 0.023, 0.02), length=(0.065, 0.05, 0.034),
                           side_end=0.045, nape=0.012, width=0.024, wisps=0.0, spacing=0.0075, comb_over=True,
                           # suave y ahuecada, sin puntas: cada mechón hace un arco (el medio en la superficie del peinado y la punta
                           # metida debajo), con la tarjeta de canto estrecha y la raya hundida (si no, sale en abanico); part_back: a lo largo
                           # de la raya, hacia atrás (con 0, en la coronilla salía un remolino en flor); comb_up: lo peinado por encima no cae
                           part_back=1.2, comb_up=0.9, edge=0.014,
                           mess=0.22, mid=(0.97, 1.03), tip=(0.55, 0.75), taper=0.85, fin=0.3, part_flat=0.6, edge_w=0.5, root_in=0.006),
                # sin pestañas de MakeHuman (en el juego parecían rímel; en sus fotos no se le ven). Ojos castaños: eye_node hace que
                # se apliquen de verdad eyes y teeth_dark (img_of no encuentra la textura de los ojos ni la de los dientes, y se
                # quedaba la de serie: la de los ojos, rojiza, en el juego salía morada)
                brows='eyebrow001/eyebrow001.mhclo', eyes=('brownlight', 0.6), eye_node='diffuseTexture', lashes='', teeth_dark=0.35,
                clothes=['male_elegantsuit01/male_elegantsuit01.mhclo', 'shoes04/shoes04.mhclo'],
                # rasgos de partida (el resto lo decide el ajuste con sus fotos): mejillas caídas, papada, cuello corto, nariz ancha
                # de punta redonda y párpados caídos; barriga, torso ancho y cabeza algo adelantada. La cara, sin hinchar: medida en
                # su foto de frente y en el juego con el mismo detector, con head-round 0.4 y head-fat 0.35 salía entre un 3 % (los
                # pómulos) y un 6 % (la mandíbula) más ancha; y la base de MakeHuman a esa edad trae la cara un 10 % más larga de
                # ojos a barbilla que la suya (nariz, boca y barbilla suben)
                targets={'head/head-invertedtriangular': 0.3, 'cheek/l-cheek-volume-incr': 0.15, 'cheek/r-cheek-volume-incr': 0.15,
                         'nose/nose-scale-vert-decr': 0.25, 'mouth/mouth-trans-up': 0.4, 'chin/chin-height-decr': 0.5,
                         'cheek/l-cheek-trans-down': 0.4, 'cheek/r-cheek-trans-down': 0.4, 'neck/neck-double-incr': 0.45, 'neck/neck-scale-horiz-incr': 0.1,
                         'neck/neck-scale-vert-decr': 0.4, 'nose/nose-width1-incr': 0.3, 'nose/nose-point-width-incr': 0.4, 'nose/nose-volume-incr': 0.2,
                         'eyes/l-eye-eyefold-down': 0.5, 'eyes/r-eye-eyefold-down': 0.5, 'eyes/l-eye-height2-decr': 0.3, 'eyes/r-eye-height2-decr': 0.3,
                         'mouth/mouth-angles-down': 0.3, 'stomach/stomach-pregnant-incr': 0.15, 'torso/torso-scale-depth-incr': 0.3,
                         'torso/torso-scale-horiz-incr': 0.2, 'neck/neck-trans-forward': 0.4, 'head/head-trans-forward': 0.3},
                # (drape: la sudadera cae recta desde el pecho, sin marcar la barriga)
                pants=dict(color=(1.15, 0.9, 0.6)), hoodie=dict(color=(0.66, 0.07, 0.09), cord=(0.78, 0.12, 0.13), drape=200,
                            logo='tools/parches/woodpeckers-pajaro.png', logo_size=0.07,    # invitada: el pájaro de Woodpecker's (el bar), no el escudo del equipo
                            logo_at='manga',                                                # (en la manga: en el pecho lo tapa la bufanda)
                            scarf=dict(tex='tools/parches/woodpetankers-bufanda.png', length=1.4, fringe=0.05, width=0.115, neck_width=0.045,
                                       spread=0.095, turn=1.05)),
                photo='tools/pilarface/pilar_fit.npz'),
  # Ramón (capitán de Woodpetanker's Black): cara a partir de sus fotos (tools/ramonface/), calvo con los lados rapados,
  # barba entera oscura con canas, complexión ancha y su gorra (la crea make_cap: no hay gorras en la biblioteca de MakeHuman)
  'ramon': dict(ph=dict(gender=1.0, age=age(45), muscle=0.55, weight=0.82, height=0.6, proportions=0.55), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo',
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit06/male_casualsuit06.mhclo', 'shoes06/shoes06.mhclo'],
                eyes=('brownlight', 0.9),
                targets={'head/head-round': 0.45, 'head/head-fat-incr': 0.5, 'cheek/l-cheek-volume-incr': 0.45, 'cheek/r-cheek-volume-incr': 0.45,
                         'neck/neck-double-incr': 0.35, 'chin/chin-width-incr': 0.35, 'neck/neck-scale-horiz-incr': 0.4, 'nose/nose-width1-incr': 0.2},
                shirt=dict(obj='male_casualsuit06', color=(0.25, 0.52, 0.8), above=-0.16, white=True, flat=True),
                cap=dict(color=(0.028, 0.028, 0.032), under=(0.05, 0.075, 0.06), front=0.038, back=-0.035, crest='img/woodpetankers-escudo-320.webp'),
                photo='tools/ramonface/ramon_fit.npz'),
  # Elio (desde el 04-12-2026 en lugar de Dani, que era inventado): cara a partir de sus fotos (tools/elioface/). Cincuenta
  # y tantos años, delgado tirando a medio, moreno de piel y curtido, cara larga y enjuta, con sombra de barba; gorra negra
  # hacia delante y calada, con el escudo bordado en hilo de plata (la de Ramón lo lleva en color), vaqueros claros gastados
  # y zapatillas grises. Estatura supuesta (no consta): 1,74 m a lo alto de la cabeza, con zapatillas; en CHARS, 1.752
  # (characters.js escala por la caja entera, gorra incluida, y la piel del cráneo queda al 99,3 % de ella)
  'elio':  dict(ph=dict(gender=1.0, age=age(56), muscle=0.55, weight=0.42, height=0.55, proportions=0.5), race='caucasian',
                skin='middleage_caucasian_male/middleage_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo', eyes=('brown', 0.9),
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit04/male_casualsuit04.mhclo', 'shoes02/shoes02.mhclo'],
                # rasgos de partida (lo que sus fotos, pequeñas y con gorra, no dejan medir al ajuste: el fondo de la cara): enjuta,
                # de mejillas hundidas y pómulos marcados, mandíbula y barbilla fuertes, sin papada, nariz grande de puente ancho,
                # cejas bajas y salientes sobre ojos pequeños, labios finos y los surcos de la nariz a la boca marcados
                targets={'head/head-rectangular': 0.35, 'head/head-fat-decr': 0.7, 'head/head-age-incr': 0.3,
                         'cheek/l-cheek-volume-decr': 1.0, 'cheek/r-cheek-volume-decr': 1.0, 'cheek/l-cheek-bones-incr': 0.7, 'cheek/r-cheek-bones-incr': 0.7,
                         'cheek/l-cheek-inner-decr': 0.5, 'cheek/r-cheek-inner-decr': 0.5,
                         'chin/chin-prominent-incr': 0.3, 'chin/chin-bones-incr': 0.4, 'chin/chin-height-incr': 0.2, 'neck/neck-double-decr': 0.6,
                         'nose/nose-volume-incr': 0.5, 'nose/nose-width1-incr': 0.8, 'nose/nose-width2-incr': 0.6, 'nose/nose-scale-depth-incr': 0.3,
                         'eyebrows/eyebrows-trans-down': 0.4, 'eyebrows/eyebrows-trans-forward': 0.35,
                         'eyes/l-eye-scale-decr': 0.4, 'eyes/r-eye-scale-decr': 0.4,
                         'mouth/mouth-upperlip-height-decr': 1.0, 'mouth/mouth-lowerlip-height-decr': 0.8,
                         'mouth/mouth-upperlip-volume-decr': 0.8, 'mouth/mouth-lowerlip-volume-decr': 0.9, 'mouth/mouth-laugh-lines-out': 0.6},
                teeth_dark=0.3, teeth_back=0.004,                     # (boca cerrada y labios finos: los dientes, más adentro, no asoman entre ellos)
                shoes_tint=(0.5, 0.52, 0.6),
                cap=dict(color=(0.028, 0.028, 0.032), under=(0.035, 0.035, 0.04), front=0.042, back=-0.035,
                         brim=0.068, brim_tilt=12, brim_arc=0.03,                                  # la visera, más arqueada que la de Ramón
                         crest='img/woodpetankers-escudo-320.webp', crest_mono=(0.8, 0.81, 0.84)),
                cap_hair=dict(color=(0.26, 0.19, 0.14), front=0.011, side=0.022, back=0.028),      # castaño oscuro: le asoma bajo la gorra
                photo='tools/elioface/elio_fit.npz'),
  # Rafa, Juanma y Miguel (25-12-2026): caras a partir de sus fotos de ese día en el bar (una de frente y una de perfil cada
  # uno; tools/rafaface/, tools/juanmaface/ y tools/miguelface/). Los tres, con la sudadera del equipo. Edades y estaturas,
  # supuestas (no constan).
  # Rafa: cuarenta y tantos, complexión media, pelo corto castaño muy oscuro peinado hacia arriba y atrás, con alguna cana
  # (make_quiff, en corto), barba de tres días (va en la textura), vaqueros claros y zapatillas blancas
  'rafa':  dict(ph=dict(gender=1.0, age=age(43), muscle=0.55, weight=0.6, height=0.55, proportions=0.5), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo', eyes=('brownlight', 1.0),
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit04/male_casualsuit04.mhclo', 'shoes05/shoes05.mhclo'],
                targets={'stomach/stomach-pregnant-incr': 0.2, 'torso/measure-waist-circ-incr': 0.25, 'neck/neck-scale-horiz-incr': 0.25},
                quiff=dict(color=(0.15, 0.12, 0.1), length=0.04, width=0.013, spacing=0.0046, volume=0.02, front=0.054, side=0.03, back=0.03,
                           recede=0.004, temple=1.2, fill_spacing=0.0042, fuzz_spacing=0.0042, nape=0.004, rebels=0.03, wisps=0.04, ear_clear=0.03),
                photo='tools/rafaface/rafa_fit.npz'),
  # Juanma («el Titi»): cincuenta y tantos, corpulento y ancho, con barriga; calvo (rapado), barba corta canosa (en la
  # textura), pantalón verde oliva y zapatillas blancas
  'juanma': dict(ph=dict(gender=1.0, age=age(52), muscle=0.6, weight=0.95, height=0.5, proportions=0.45), race='caucasian',
                skin='young_caucasian_male/young_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo', eyes=('brown', 0.9),
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit06/male_casualsuit06.mhclo', 'shoes05/shoes05.mhclo'],
                targets={'stomach/stomach-pregnant-incr': 0.55, 'torso/measure-waist-circ-incr': 0.6, 'torso/torso-scale-depth-incr': 0.3,
                         'torso/torso-scale-horiz-incr': 0.3, 'neck/neck-scale-horiz-incr': 0.5, 'neck/neck-double-incr': 0.3},
                pants=dict(color=(0.3, 0.31, 0.2)),
                hoodie=dict(drape=10),
                photo='tools/juanmaface/juanma_fit.npz'),
  # Miguel: cerca de sesenta, complexión media con algo de barriga, pelo muy corto con entradas (pintado en la textura),
  # barba corta canosa, gafas de pasta negra, vaqueros grises y zapatos negros
  'miguel': dict(ph=dict(gender=1.0, age=age(58), muscle=0.5, weight=0.68, height=0.55, proportions=0.5), race='caucasian',
                skin='middleage_caucasian_male/middleage_caucasian_male.mhmat', hair='', brows='eyebrow009/eyebrow009.mhclo', eyes=('brown', 0.9),
                lashes='eyelashes01/eyelashes01.mhclo', clothes=['male_casualsuit01/male_casualsuit01.mhclo', 'shoes02/shoes02.mhclo'],
                # (gesto amable: en sus fotos enseña los dientes o se ríe, y con la boca de esas fotos salía con cara de enfado;
                # la boca es la de MakeHuman, con las comisuras algo hacia arriba, y las cejas, un poco levantadas)
                targets={'stomach/stomach-pregnant-incr': 0.35, 'torso/measure-waist-circ-incr': 0.4, 'neck/neck-scale-horiz-incr': 0.3,
                         'mouth/mouth-angles-up': 0.85, 'eyebrows/eyebrows-trans-up': 0.45, 'eyebrows/eyebrows-angle-up': 0.2},
                pants=dict(color=(0.3, 0.31, 0.32)), shoes_tint=(0.12, 0.12, 0.13),
                # pelo corto y de punta arriba, castaño oscuro con canas, con la línea del pelo alta y entradas (make_quiff, en corto)
                quiff=dict(color=(0.27, 0.235, 0.215), length=0.016, width=0.009, spacing=0.0048, volume=0.007, front=0.087, side=0.028, back=0.03,
                           recede=0.0, temple=1.2, fill_spacing=0.0044, fuzz_spacing=0.0046, nape=0.004, rebels=0.08, wisps=0.02, ear_clear=0.03, mess=0.5),
                glasses=dict(color=(0.022, 0.022, 0.026), width=0.049, height=0.038, rim=0.0021, forma=4.0, depth=0.003, top=1.35, bridge=(0.0024, 0.003), temple=(0.0014, 0.0036, 0.0025)), mh_brows=True, teeth_dark=0.4,
                photo='tools/miguelface/miguel_fit.npz'),
  # El animador del balcón (26-12-2026): personaje INVENTADO, no sale de ninguna foto ni se parece a nadie del equipo. Alto y
  # delgado, afeitado y canoso, con uniforme de animadora granate y dorado (make_uniform); los pompones los pone el juego
  'animador': dict(ph=dict(gender=1.0, age=age(48), muscle=0.55, weight=0.42, height=0.72, proportions=0.7), race='caucasian',
                   skin='middleage_caucasian_male/middleage_caucasian_male.mhmat', skin_mul=(1.0, 0.94, 0.88), hair='short02/short02.mhclo', hair_tint=(0.40, 0.375, 0.345),
                   brows='eyebrow009/eyebrow009.mhclo', lashes='eyelashes01/eyelashes01.mhclo', eyes=('green', 0.9), clothes=['shoes05/shoes05.mhclo'], uniforme=dict(falda=True),
                   targets={'head/head-oval': 0.7, 'nose/nose-scale-vert-incr': 0.4, 'chin/chin-height-incr': 0.4, 'cheek/l-cheek-bones-incr': 0.5, 'cheek/r-cheek-bones-incr': 0.5}),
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
def _head(body):
    """Cabeza en reposo con los ajustes (sin modificadores: mismos índices que la malla, sin los «helpers» de MakeHuman):
    vértices, árbol para lanzar rayos, altura de los ojos, centro del cráneo (C0), arriba de las orejas y los dos ojos."""
    from types import SimpleNamespace
    from mathutils.bvhtree import BVHTree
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
    ee = eo.evaluated_get(dg); em = ee.to_mesh(); EV = np.array([tuple(eo.matrix_world @ v.co) for v in em.vertices]); ee.to_mesh_clear()
    eye_z = EV[:, 2].mean()
    eyes = [EV[EV[:, 0] > 0], EV[EV[:, 0] < 0]]                        # ojo izquierdo (+x) y derecho
    head = V[in_body & (V[:, 2] > eye_z - 0.02)]
    mid = head[np.abs(head[:, 0]) < 0.012]
    y_front, y_back = mid[:, 1].min(), mid[:, 1].max()
    C0 = np.array([0.0, (y_front + y_back) / 2 + 0.004, eye_z + 0.012])
    return SimpleNamespace(V=V, polys=polys, tree=tree, in_body=in_body, in_ears=in_ears, eye_z=eye_z, C0=C0,
                           ear_top=V[in_ears, 2].max(), y_front=y_front, y_back=y_back,
                           eye_c=[e.mean(0) for e in eyes], eye_front=min(e[:, 1].min() for e in eyes),
                           eye_r=np.mean([np.ptp(e[:, 0]) / 2 for e in eyes]))


def make_cap(body, rig, spec):
    """Gorra de béisbol (en la biblioteca de MakeHuman no hay ninguna): copa de seis paneles que sigue la forma de su
    cabeza (rayos desde el centro del cráneo), visera curvada, botón, abertura trasera con tira, costuras pespunteadas,
    ojales y el escudo de Woodpetanker's bordado delante. Va pesada al hueso de la cabeza, como la bandana de Juan.
    Con reverse=True se lleva del revés (José): visera y escudo detrás, abertura con la tira sobre la frente; entonces
    front es la altura del borde en la nuca y back la de la frente (los dos sobre los ojos)."""
    import bmesh
    h = _head(body)
    V, tree, eye_z, C0, ear_top = h.V, h.tree, h.eye_z, h.C0, h.ear_top
    zf, zs, zb = eye_z + spec.get('front', 0.04), ear_top + 0.009, eye_z + spec.get('back', -0.035)
    sst = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    def zcut(ph):
        a = np.abs(ph)
        return np.where(a <= np.pi / 2, zf + (zs - zf) * sst(0, np.pi / 2, a), zs + (zb - zs) * sst(np.pi / 2, np.pi, a))
    rv = -1.0 if spec.get('reverse') else 1.0                     # del revés: lo de delante de la gorra va detrás
    def ddir(th, ph): return np.array([rv * np.sin(th) * np.sin(ph), -rv * np.sin(th) * np.cos(ph), np.cos(th)])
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
    PB = 1.2; NB, NS = 41, 9; LMAX = spec.get('brim', 0.072); tilt = np.tan(np.radians(spec.get('brim_tilt', 9))); droop = 0.021
    arc = spec.get('brim_arc', 0.0)                            # visera más arqueada (Elio): lo que bajan de más los lados del borde de delante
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
            p = E.copy(); p[:2] += h * (L * sN - 0.005); p[2] += 0.003 - tilt * L * sN - droop * (ph / PB) ** 2 * sN ** 1.4 - arc * (ph / PB) ** 2 * sN * np.sqrt(L / LMAX)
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
        X = rv * (P3[..., 0] - D[0]) / Wd + 0.5; Z = (P3[..., 2] - D[2]) / Wd + 0.5      # del revés se mira desde detrás
        onf = crown_m & (np.abs(ph_t) < 1.1) & (X > 0) & (X < 1) & (Z > 0) & (Z < 1)
        cx = np.clip((X[onf] * cw).astype(int), 0, cw - 1); cy = np.clip((Z[onf] * ch).astype(int), 0, ch - 1)
        sample = cp[cy, cx]
        if spec.get('crest_mono'):                             # escudo bordado en un solo hilo de ese color (Elio: plata sobre negro)
            lum = sample[:, :3] @ np.array([0.3, 0.59, 0.11], np.float32)
            sample = np.concatenate([0.04 + np.clip((lum - 0.14) / 0.6, 0, 1)[:, None] ** 0.8 * np.array(spec['crest_mono'], np.float32)[None, :], sample[:, 3:4]], 1)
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


def _blur1(a, sig, axis, wrap):
    """Desenfoque gaussiano a lo largo de un eje (wrap: el eje da la vuelta)."""
    n = 3 * int(np.ceil(sig)); k = np.exp(-0.5 * (np.arange(-n, n + 1) / sig) ** 2); k /= k.sum()
    if wrap: a2 = np.concatenate([a.take(range(-n, 0), axis=axis), a, a.take(range(0, n), axis=axis)], axis=axis)
    else: a2 = np.concatenate([a.take([0] * n, axis=axis), a, a.take([a.shape[axis] - 1] * n, axis=axis)], axis=axis)
    return np.apply_along_axis(lambda x: np.convolve(x, k, 'valid'), axis, a2)


def make_flatcap(body, rig, spec):
    """Gorra plana (inglesa, de visera corta) de Juan, la que lleva en sus fotos actuales. La copa sigue su cabeza
    (rayos desde el centro del cráneo, como make_cap) con más aire a los lados y detrás; por delante se adelanta hasta
    apoyarse en la visera, con la tela tensa desde lo alto de la cabeza, y arriba queda aplanada. La visera es corta y
    asoma poco por delante de la copa. Tela de espiga gris claro (o, con fabric='cuadros', de cuadros príncipe de Gales
    en crema, la de sus fotos del 05-12-2026) en tres piezas, como las de verdad: el paño de arriba
    (que por delante llega hasta la visera, con dos costuras a lo largo), la banda de los lados y la nuca (cosida al paño
    y a sí misma detrás) y la visera forrada. Va pesada al hueso de la cabeza.
    front, side y back: altura del borde sobre los ojos, sobre las orejas y en la nuca."""
    import bmesh
    from mathutils import Vector
    h = _head(body)
    tree, eye_z, C0, ear_top = h.tree, h.eye_z, h.C0, h.ear_top
    sst = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
    zf, zs, zb = eye_z + spec.get('front', 0.03), ear_top + spec.get('side', 0.006), eye_z + spec.get('back', -0.03)
    def zcut(ph):
        a = abs(ph)
        return float(zf + (zs - zf) * sst(0, np.pi / 2, a) if a <= np.pi / 2 else zs + (zb - zs) * sst(np.pi / 2, np.pi, a))
    def ddir(th, ph): return np.array([np.sin(th) * np.sin(ph), -np.sin(th) * np.cos(ph), np.cos(th)])
    def rhead(th, ph):
        hit = tree.ray_cast(tuple(C0), tuple(ddir(th, ph)))
        return hit[3] if hit[0] is not None else 0.1
    NT, NP = 28, 96
    PH = -np.pi + 2 * np.pi * np.arange(NP + 1) / NP              # delante en φ = 0; la costura de la banda, detrás
    TC = np.zeros(NP + 1)
    for j, ph in enumerate(PH):
        lo, hi = 0.15, 2.5
        for _ in range(30):
            th = (lo + hi) / 2
            if C0[2] + rhead(th, ph) * np.cos(th) > zcut(ph): lo = th
            else: hi = th
        TC[j] = (lo + hi) / 2
    wide, deep, top_g = spec.get('wide', 0.017), spec.get('deep', 0.012), spec.get('top', 0.004)
    RH = np.zeros((NT, NP + 1)); RC = np.zeros((NT, NP + 1))
    for i in range(NT):
        t = (i + 1) / NT                                           # holgura: ceñida en el borde, con vuelo justo encima
        bump = float(0.45 + 0.55 * sst(0.3, 0.76, t)) if t <= 0.76 else np.cos(np.pi / 2 * (t - 0.76) / 0.24) ** 0.75
        for j, ph in enumerate(PH):
            a = abs(ph); r = rhead(t * TC[j], ph); RH[i, j] = r
            vuelo = wide * np.sin(a) ** 2 + deep * float(sst(0.55 * np.pi, np.pi, a)) + 0.004 * float(sst(0.45 * np.pi, 0, a))
            RC[i, j] = r + 0.0032 + vuelo * bump + top_g * (1 - t) ** 1.3
    core = _blur1(_blur1(RC[:, :NP], 2.5, 1, True), 1.2, 0, False)
    RC = np.maximum(np.concatenate([core, core[:, :1]], 1), RH + 0.0028)
    G = np.zeros((NT + 1, NP + 1, 3))
    G[0] = C0 + np.array([0, 0, RC[0].mean() + 0.0005])
    for i in range(NT):
        for j, ph in enumerate(PH): G[i + 1, j] = C0 + ddir((i + 1) / NT * TC[j], ph) * RC[i, j]
    E0 = G[NT].copy()                                              # el borde sin adelantar: por donde ciñe la cabeza
    # visera: del borde hacia delante, algo caída; la copa se adelanta hasta apoyarse en ella
    PB, Lb, cover = spec.get('brim_half', 1.05), spec.get('brim', 0.05), spec.get('cover', 0.76)
    PBc = PB + spec.get('wrap', 0.35)                             # la copa se adelanta en un arco más ancho que la visera: la tapa entera
    tilt, droop = np.tan(np.radians(spec.get('tilt', 15))), spec.get('droop', 0.012)
    def edge0(ph):
        x = (ph + np.pi) / (2 * np.pi) * NP; j = min(int(np.floor(x)), NP - 1); fr = x - j
        return E0[j] * (1 - fr) + E0[j + 1] * fr
    def caida(ph, d): return tilt * d + droop * min(1.0, (ph / PB) ** 2) * d / Lb
    def brimP(ph, s):
        E = edge0(ph); hd = E[:2] - C0[:2]; hd = hd / np.linalg.norm(hd)
        d = Lb * max(0.0, np.cos(np.pi / 2 * ph / PB)) ** 0.6 * s
        p = E.copy(); p[:2] += hd * (d - 0.004); p[2] += 0.001 - caida(ph, d)
        return p
    for j, ph in enumerate(PH):
        if abs(ph) >= PBc: continue
        Lc = Lb * cover * np.cos(np.pi / 2 * ph / PBc) ** 0.6; k_ = min(1.0, Lc / 0.012)
        hd = E0[j, :2] - C0[:2]; hd = hd / np.linalg.norm(hd)
        delta = np.array([*(hd * (Lc - 0.004 * k_)), 0.0045 * k_ - caida(ph, Lc)])
        for i in range(1, NT + 1): G[i, j] += delta * max(0.0, (i / NT - 0.2) / 0.8) ** 1.1
        # la tela, tensa de lo alto de la cabeza al borde: envolvente convexa del perfil
        # (solo por delante, y solo hasta donde el perfil sigue saliendo: a los lados el borde se mete hacia la cabeza)
        winh = float(sst(PBc - 0.1, PB * 0.7, abs(ph)))
        hd = np.array([np.sin(ph), -np.cos(ph)])
        a = (G[:, j, :2] - C0[:2]) @ hd; z = G[:, j, 2]
        imx = int(np.argmax(a)); o = np.argsort(a[:imx + 1], kind='stable'); hull = []
        for k in o:
            while len(hull) >= 2 and ((a[hull[-1]] - a[hull[-2]]) * (z[k] - z[hull[-2]]) - (z[hull[-1]] - z[hull[-2]]) * (a[k] - a[hull[-2]])) >= 0: hull.pop()
            hull.append(k)
        zh = np.interp(a[:imx + 1], a[hull], z[hull])
        G[1:imx + 1, j, 2] += np.maximum(zh[1:] - z[1:imx + 1], 0) * winh
    # arriba, aplanada (sin tocar la cabeza)
    zt = G[..., 2].max(); c0 = zt - spec.get('flat', 0.006) - 0.006
    z = G[..., 2]; G[..., 2] = np.where(z > c0, c0 + 0.006 * np.tanh((z - c0) / 0.006), z)
    for i in range(NT + 1):
        for j in range(NP + 1):
            d = G[i, j] - C0; r = np.linalg.norm(d); hit = tree.ray_cast(tuple(C0), tuple(d / r))
            if hit[0] is not None and hit[3] + 0.0028 > r: G[i, j] = C0 + d / r * (hit[3] + 0.0028)
    # piezas: el paño de arriba llega al borde por delante; a los lados y detrás, hasta la costura de la banda
    ts, phb = spec.get('seam', 0.72), spec.get('seam_from', PB + 0.02)
    phb = PH[int(round((phb + np.pi) / (2 * np.pi) * NP))]        # (en una columna de la rejilla)
    PHc = (PH[:-1] + PH[1:]) / 2
    i_ref = int(round(NT * ts))
    IS = np.array([NT if abs(p_) < phb else i_ref for p_ in PHc])
    # la banda nace en la esquina de la visera y gana altura hacia atrás: se recolocan las filas a lo largo de cada meridiano
    for j, ph in enumerate(PH):
        m = max(0.04, float(sst(phb, phb + 0.55, abs(ph)))) if abs(ph) >= phb - 1e-6 else 1.0
        if m >= 0.999: continue
        ii = np.arange(NT + 1.0)
        r = np.where(ii <= i_ref, ii * (i_ref + (NT - i_ref) * (1 - m)) / i_ref, NT - (NT - ii) * m)
        col = G[:, j].copy(); i0 = np.clip(np.floor(r).astype(int), 0, NT - 1); fr = (r - i0)[:, None]
        G[:, j] = col[i0] * (1 - fr) + col[i0 + 1] * fr
    Sm = np.zeros((NT + 1, NP + 1))                                # largo a lo largo de cada meridiano, desde arriba
    for i in range(1, NT + 1): Sm[i] = Sm[i - 1] + np.linalg.norm(G[i] - G[i - 1], axis=1)
    Cc = np.concatenate([[0], np.cumsum(np.linalg.norm(G[NT, 1:] - G[NT, :-1], axis=1))])      # largo a lo largo del borde
    A = Sm * np.sin(PH)[None, :]; B = -Sm * np.cos(PH)[None, :]    # paño de arriba, extendido (delante, abajo)
    used = np.zeros((NT + 1, NP + 1), bool)
    for j in range(NP): used[:IS[j] + 1, j] = True; used[:IS[j] + 1, j + 1] = True
    k_uv = min(0.625 / np.ptp(A[used]), 0.955 / np.ptp(B[used]))
    cu, cv = 0.015 - A[used].min() * k_uv, 0.02 - B[used].min() * k_uv
    wband = (Sm[NT] - Sm[i_ref]).max() * k_uv
    uL, uR, v0b = 0.665, 0.665 + wband + 0.02, 0.02
    def uv_of(i, j, top):
        if top: return (cu + A[i, j] * k_uv, cv + B[i, j] * k_uv)
        izq = j < NP / 2
        return ((uL if izq else uR) + (Sm[i, j] - Sm[i_ref, j]) * k_uv, v0b + (Cc[j] if izq else Cc[NP] - Cc[j]) * k_uv)
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    vg_ = [[bm.verts.new(tuple(G[i, j])) for j in range(NP + 1)] for i in range(NT + 1)]
    tris_uv, tris_at = [], []                                     # para dibujar costuras: (distancia a la costura, al borde, a lo largo)
    for i in range(NT):
        for j in range(NP):
            top = i < IS[j]
            idxs = [(0, j), (1, j + 1), (1, j)] if i == 0 else [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            f = bm.faces.new([vg_[a][b] for a, b in idxs])
            uq = [uv_of(a, b, top) for a, b in idxs]
            for lp, q in zip(f.loops, uq): lp[uvl].uv = q
            at = [((Sm[IS[j], b] - Sm[a, b]) if top else (Sm[a, b] - Sm[IS[j], b]), Sm[NT, b] - Sm[a, b], 1.0 if top else 2.0) for a, b in idxs]
            for k in range(1, len(idxs) - 1):
                tris_uv.append([uq[0], uq[k], uq[k + 1]]); tris_at.append([at[0], at[k], at[k + 1]])
    for f in bm.faces:
        cc = f.calc_center_median(); f.normal_update()
        if f.normal.dot(cc - Vector(tuple(C0))) < 0: f.normal_flip()
    me_c = bpy.data.meshes.new('gorra_plana'); bm.to_mesh(me_c); bm.free()
    crown = bpy.data.objects.new('gorra_plana', me_c); bpy.context.scene.collection.objects.link(crown)
    # visera
    NB, NS = 41, 7; kb = k_uv * 0.5; ub0, vb0 = 0.665, 0.9
    ubw, vbh = 2 * PB * 0.105 * kb, Lb * kb
    bm = bmesh.new(); uvb = bm.loops.layers.uv.new('UVMap'); Bv = [[None] * NB for _ in range(NS)]
    for a in range(NB):
        ph = -PB + 2 * PB * a / (NB - 1)
        for s_i in range(NS):
            sN = s_i / (NS - 1)
            Bv[s_i][a] = (bm.verts.new(tuple(brimP(ph, sN))), (ub0 + ubw * a / (NB - 1), vb0 + vbh * sN))
    for s_i in range(NS - 1):
        for a in range(NB - 1):
            q = [Bv[s_i][a], Bv[s_i][a + 1], Bv[s_i + 1][a + 1], Bv[s_i + 1][a]]
            f = bm.faces.new([x[0] for x in q])
            for lp, x in zip(f.loops, q): lp[uvb].uv = x[1]
    bm.normal_update()
    if np.mean([f.normal.z for f in bm.faces]) < 0:
        for f in bm.faces: f.normal_flip()
    me_b = bpy.data.meshes.new('gorra_plana_visera'); bm.to_mesh(me_b); bm.free()
    brim = bpy.data.objects.new('gorra_plana_visera', me_b); bpy.context.scene.collection.objects.link(brim)
    # textura: espiga (columnas de hilos en diagonal que cambian de sentido), costuras y pespuntes
    S = 1024
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); u = (xx + 0.5) / S; v = (yy + 0.5) / S
    en_visera = (u >= 0.655) & (v >= 0.88); en_banda = (u >= 0.655) & ~en_visera
    a_m = np.where(en_visera, (u - ub0) / kb, np.where(en_banda, v / k_uv, (u - cu) / k_uv))     # metros, a lo ancho de las columnas
    b_m = np.where(en_visera, (v - vb0) / kb, np.where(en_banda, u / k_uv, (v - cv) / k_uv))
    wc, pitch = spec.get('herring', 0.0085), spec.get('thread', 0.0027)
    col_i = np.floor(a_m / wc); xl = a_m - col_i * wc; sg = np.where(col_i % 2 == 0, 1.0, -1.0)
    hilo = 0.5 + 0.5 * np.cos(2 * np.pi * (b_m + sg * (xl - wc / 2)) / pitch)
    rng = np.random.default_rng(spec.get('seed', 9))
    grano = rng.random((S, S)).astype(np.float32)
    P3n = np.stack([a_m * 60, b_m * 60, np.zeros_like(a_m)], -1).reshape(-1, 3)
    mota = _fbm3(P3n, 3, 3).reshape(S, S)                          # manchas suaves del paño
    hebra = _vnoise3(np.stack([a_m / wc * 3.0, b_m / pitch * 0.5, col_i], -1).reshape(-1, 3), 5).reshape(S, S)
    claro, oscuro = np.array(spec.get('light', (0.7, 0.7, 0.67)), np.float32), np.array(spec.get('dark', (0.43, 0.44, 0.43)), np.float32)
    if spec.get('fabric') == 'cuadros':
        # tela de cuadros fina (príncipe de Gales claro), como en sus fotos: hilos crema dorado con una raya fina gris pardo
        # cada 4 mm, a lo ancho y a lo largo; cada 1,6 cm las rayas pasan de marcadas a suaves, y entre unas y otras va un
        # hilo ocre o uno azul pálido. En cada cruce se ve el hilo que queda encima (uno sí, uno no), así que las rayas
        # salen punteadas: de lejos, líneas finas y suaves sobre un paño claro; de cerca, cuadritos.
        # Cada hilo mide 3 píxeles justos de la textura (1,3 mm en el paño y en la banda; en la visera, que va a la mitad
        # de escala, el doble): con hilos de ancho no entero el dibujo hace aguas
        tp, per = 3.0 / (k_uv * S), spec.get('period', 24)        # (period: hilos que tarda en repetirse el dibujo; múltiplo de 6)
        e_ = np.where(en_visera, 0.5, 1.0)
        ia, ib = np.floor(a_m * e_ / tp), np.floor(b_m * e_ / tp)
        def hilos(i):                                             # color de cada hilo: 0 crema, 1 raya marcada, 2 ocre, 3 azul, 4 raya suave
            k = np.mod(i, per).astype(np.int32); c = np.zeros(k.shape, np.int8)
            raya = (k % 3) == 1
            c[raya & (k < per // 2)] = 1; c[raya & (k >= per // 2)] = 4
            c[k == per // 4 - 1] = 3; c[k == 3 * per // 4 - 1] = 2
            return c
        encima = ((ia + ib) % 2) == 0                             # urdimbre encima; si no, trama
        ci = np.where(encima, hilos(ia), hilos(ib))
        ci[en_visera & ((v - vb0) / vbh > 0.9)] = 0               # el canto de la visera, liso: ahí cada raya se estiraba en una barra
        pal = np.array([claro, oscuro, spec.get('ochre', (0.76, 0.58, 0.3)), spec.get('blue', (0.6, 0.67, 0.75)), 0.55 * np.asarray(claro) + 0.45 * np.asarray(oscuro)], np.float32)
        relieve = np.where(encima, np.sin(np.pi * (a_m * e_ / tp - ia)), np.sin(np.pi * (b_m * e_ / tp - ib)))    # cada hilo, redondo
        rgb = pal[ci] * (0.86 + 0.1 * relieve + 0.1 * mota + 0.05 * grano)[..., None]
    else:
        k_h = sst(0.3, 0.7, hilo + (hebra - 0.5) * 0.35)[..., None]
        rgb = oscuro * (1 - k_h) + claro * k_h
        rgb = rgb * (0.9 + 0.12 * mota + 0.1 * grano)[..., None] * (1 + 0.035 * sg * (0.5 - np.abs(xl / wc - 0.5)) * 2)[..., None]
        rgb *= (1 - 0.1 * np.exp(-((np.minimum(xl, wc - xl)) / 0.00045) ** 2))[..., None]            # donde cambia el sentido, un surco
    at, filled = _raster_pos(np.array(tris_uv, np.float32), np.array(tris_at, np.float32), S)
    at = _dilate(at, filled, 3)
    d_s, d_e, pz = at[..., 0], at[..., 1], at[..., 2]
    pano = filled & (pz < 1.5); banda = filled & (pz >= 1.5)
    dash = ((np.where(banda, v, np.where(np.abs(u - cu) > np.abs(v - cv), v, u)) / k_uv / 0.0034) % 1) < 0.6
    surco = (pano & (np.abs(d_s) < 0.0011)) | (banda & (np.abs(d_s) < 0.0011)) | (banda & (np.abs(v - v0b) / k_uv < 0.0011))
    punto = dash & ((pano & (np.abs(d_s - 0.0036) < 0.00045)) | (banda & (np.abs(d_s - 0.0036) < 0.00045)) | (banda & (np.abs(d_e - 0.004) < 0.00045)))
    for xs_ in (-1.0, 1.0):                                       # las dos costuras a lo largo del paño de arriba
        dx = np.abs((u - cu) / k_uv - xs_ * spec.get('panel', 0.046))
        surco |= pano & (dx < 0.0009); punto |= pano & (np.abs(dx - 0.0032) < 0.0004) & (((v / k_uv / 0.0034) % 1) < 0.6)
    sB = (v - vb0) / vbh
    punto |= en_visera & (np.abs(sB - 0.9) < 0.012) & (((u / kb / 0.0034) % 1) < 0.6)
    rgb[surco] *= 0.55
    rgb[punto] = rgb[punto] * 0.35 + (claro * 1.06) * 0.65
    rgb[en_visera & (sB > 0.97)] *= 0.7
    img = np.dstack([np.clip(rgb, 0, 1), np.ones((S, S), np.float32)]).astype(np.float32)
    im = bpy.data.images.new('gorra_plana_' + CUR, S, S, alpha=False)
    im.pixels.foreach_set(img.ravel()); im.filepath_raw = os.path.join(TMP, 'gorra_plana_' + CUR + '.png'); im.file_format = 'PNG'; im.save()
    m_cap = _mat('gorra_plana', tex=im, rough=0.92)
    for o, th in ((crown, 0.0026), (brim, 0.0042)):
        o.data.materials.append(m_cap)
        for p_ in o.data.polygons: p_.use_smooth = True
        sol = o.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = th; sol.offset = -1.0
        if o is brim and spec.get('under'):                       # la cara de abajo de la visera, de un color liso más oscuro
            # (en el juego la visera no da sombra —ver characters.js— y vista desde abajo, como en la pantalla de elegir
            # jugador, su cara de abajo salía tan clara como la de arriba, como un segundo aro)
            o.data.materials.append(_mat('gorra_plana_bajo', color=spec['under'], rough=0.95)); sol.material_offset = 1
        vg = o.vertex_groups.new(name='head'); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
        _attach(o, rig)
    print('GORRA PLANA: copa %d vértices, visera %d; ancho %.1f cm, largo %.1f cm, alto sobre los ojos %.1f cm; visera %.1f cm por delante de la frente'
          % (len(me_c.vertices), len(me_b.vertices), np.ptp(G[..., 0]) * 100, np.ptp(G[..., 1]) * 100, (G[..., 2].max() - eye_z) * 100,
             (E0[NP // 2, 1] - brimP(0.0, 1.0)[1]) * 100))


def make_glasses(body, rig, spec):
    """Gafas de pasta (José): dos aros rectangulares redondeados delante de los ojos (más gruesos arriba), puente sobre
    la nariz, varillas por encima de las orejas que bajan por detrás y lentes con un reflejo suave (en el juego son
    transparentes: material «gafas_lente»). Van pesadas al hueso de la cabeza."""
    import bmesh
    h = _head(body)
    V, tree, C0 = h.V, h.tree, h.C0
    EAR = V[h.in_ears]
    ear_x = np.abs(EAR[:, 0]).max(); ear_front_y = EAR[:, 1].min(); ear_back_y = EAR[:, 1].max(); ear_top = EAR[:, 2].max()
    Wl, Hl = spec.get('width', 0.05), spec.get('height', 0.032)
    dist = spec.get('dist', 0.012); rim = spec.get('rim', 0.0029); dep = spec.get('depth', 0.0036); top = spec.get('top', 1.3)
    tilt = np.radians(spec.get('tilt', 8)); wrap = np.radians(spec.get('wrap', 7))
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    lens_faces = []
    def tube(rings, closed_ring=True):
        """Une anillos consecutivos (listas de vértices) con caras; devuelve las caras."""
        fs = []
        for a, b in zip(rings[:-1], rings[1:]):
            n = len(a)
            for k in range(n if closed_ring else n - 1):
                k2 = (k + 1) % n
                fs.append(bm.faces.new([a[k], a[k2], b[k2], b[k]]))
        return fs
    hinge = {}
    NO = 64
    for s_ in (1.0, -1.0):
        ec = h.eye_c[0] if s_ > 0 else h.eye_c[1]
        c = np.array([s_ * (abs(ec[0]) + 0.0015), h.eye_front - dist, ec[2] + 0.0015])
        ex = np.array([s_ * np.cos(wrap), np.sin(wrap), 0.0])               # hacia fuera (el lado de fuera va un poco atrás)
        ez = np.array([0.0, -np.sin(tilt), np.cos(tilt)])                   # arriba (el borde de arriba, un poco más adelante)
        nf = np.cross(ez, ex) * s_; nf = nf if nf[1] < 0 else -nf           # hacia delante
        t = np.linspace(0, 2 * np.pi, NO, endpoint=False)
        ce, se_ = np.cos(t), np.sin(t)
        x = Wl / 2 * np.sign(ce) * np.abs(ce) ** (2 / spec.get('forma', 4.5))
        z = Hl / 2 * np.sign(se_) * np.abs(se_) ** (2 / spec.get('forma', 4.5))
        x = x - 0.06 * Wl * (1 - np.abs(se_)) * (ce < 0) * (z < 0)           # por la nariz, abajo, un poco recortada
        Q = c + ex[None] * x[:, None] + ez[None] * z[:, None]
        T = np.roll(Q, -1, 0) - np.roll(Q, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True)
        nin = np.cross(nf, T); nin = np.where(((Q - c) * nin).sum(1, keepdims=True) < 0, -nin, nin)   # hacia fuera del aro, en su plano
        wv = rim * (1 + (top - 1) * np.clip(z / (Hl / 2), 0, 1))            # más gruesa arriba
        rings = []
        for (o_, d_) in ((0.0, -0.5), (1.0, -0.5), (1.0, 0.5), (0.0, 0.5)):
            rings.append([bm.verts.new(tuple(Q[k] + nin[k] * wv[k] * o_ + nf * dep * d_)) for k in range(NO)])
        tube(rings + rings[:1])                                              # sección cerrada: un aro macizo
        # lente: abombada 1 mm, un poco por detrás del frente de la montura
        cen = bm.verts.new(tuple(c + nf * 0.001))
        inner = [bm.verts.new(tuple(Q[k] - nf * dep * 0.1)) for k in range(NO)]
        for k in range(NO):
            f = bm.faces.new([cen, inner[k], inner[(k + 1) % NO]]); lens_faces.append(f)
        k_top_out = int(np.argmin(np.abs(t - np.radians(12))))               # bisagra: arriba por fuera
        hinge[s_] = Q[k_top_out] + nin[k_top_out] * wv[k_top_out] + nf * (-dep * 0.3)
        hinge[('in', s_)] = Q[int(np.argmin(np.abs(t - np.radians(158))))]  # arriba por dentro (puente)
    # puente: arco sobre la nariz
    pL, pR = hinge[('in', 1.0)], hinge[('in', -1.0)]
    mid = (pL + pR) / 2 + np.array([0, -0.002, 0.002])
    pts = [(1 - u) ** 2 * pL + 2 * u * (1 - u) * mid + u ** 2 * pR for u in np.linspace(0, 1, 9)]
    def path_tube(pts, rw, rh, up=np.array([0, 0, 1.0]), n=8):
        rings = []
        for k, q in enumerate(pts):
            tg = pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]; tg = tg / np.linalg.norm(tg)
            a = np.cross(up, tg); a = a / np.linalg.norm(a); b = np.cross(tg, a)
            w_ = rw[k] if hasattr(rw, '__len__') else rw; h_ = rh[k] if hasattr(rh, '__len__') else rh
            rings.append([bm.verts.new(tuple(q + a * w_ * np.cos(al) + b * h_ * np.sin(al))) for al in np.linspace(0, 2 * np.pi, n, endpoint=False)])
        tube(rings)
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bw, bh = spec.get('bridge', (0.0021, 0.0026))
    path_tube(pts, bw, bh, up=np.array([0, -1.0, 0]))
    # varillas: de la bisagra hacia atrás, por encima de la oreja (separadas de la cabeza) y bajando por detrás
    for s_ in (1.0, -1.0):
        H0 = hinge[s_]
        ctrl = [H0,
                H0 + np.array([s_ * 0.004, 0.012, -0.001]),
                np.array([s_ * (ear_x - 0.004), ear_front_y - 0.004, ear_top + 0.001]),
                np.array([s_ * (ear_x - 0.006), (ear_front_y + ear_back_y) / 2, ear_top + 0.002]),
                np.array([s_ * (ear_x - 0.009), ear_back_y - 0.004, ear_top - 0.012]),
                np.array([s_ * (ear_x - 0.011), ear_back_y - 0.008, ear_top - 0.03])]
        P_ = []
        for a, b in zip(ctrl[:-1], ctrl[1:]):
            for u in np.linspace(0, 1, 5, endpoint=False): P_.append(a * (1 - u) + b * u)
        P_.append(ctrl[-1]); P_ = np.array(P_)
        for _ in range(3): P_[1:-1] = 0.5 * P_[1:-1] + 0.25 * (P_[:-2] + P_[2:])
        # siempre por fuera de la cabeza (3 mm)
        for k in range(len(P_)):
            d_ = P_[k] - C0; dn = d_ / np.linalg.norm(d_)
            hit = tree.ray_cast(tuple(C0), tuple(dn))
            if hit[0] is not None:
                rr = np.linalg.norm(np.array(hit[0]) - C0)
                if np.linalg.norm(d_) < rr + 0.003: P_[k] = C0 + dn * (rr + 0.003)
        nP = len(P_); fr = np.linspace(0, 1, nP)
        tw, th0, th1 = spec.get('temple', (0.0013, 0.0032, 0.002))
        path_tube(list(P_), tw, th0 - (th0 - th1) * fr, up=np.array([s_, 0, 0]), n=6)
    lens_set = set(lens_faces)
    bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f not in lens_set])   # montura: normales hacia fuera
    for f in lens_faces:
        f.normal_update()
        if f.normal.y > 0: f.normal_flip()                                   # lentes: hacia delante
        f.material_index = 1
    bm.normal_update()
    me = bpy.data.meshes.new('gafas'); bm.to_mesh(me); bm.free()
    obj = bpy.data.objects.new('gafas', me); bpy.context.scene.collection.objects.link(obj)
    me.materials.append(_mat('gafas_montura', color=spec.get('color', (0.03, 0.026, 0.026)), rough=0.3))
    me.materials.append(_mat('gafas_lente', color=(0.8, 0.86, 0.9), rough=0.05))
    for p_ in me.polygons: p_.use_smooth = p_.material_index == 0
    vg = obj.vertex_groups.new(name='head'); vg.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
    _attach(obj, rig)
    print('GAFAS: %d vértices; lentes de %.1f × %.1f cm a %.1f cm de los ojos; aro de %.1f mm' % (len(me.vertices), Wl * 100, Hl * 100, dist * 100, rim * 1000))


def _hair_atlas(color, seed=7, H=512, mezcla=None, niveles=((0.86, 1.0), (0.6, 0.82), (0.3, 0.52)), punta=1.0, base=0.26, corto=None):
    """Atlas del pelo de Germán, dibujado pelo a pelo (fila 0 = raíz, abajo, como Blender; 1024 × H):
    - 8 mechones de punta (columnas de 96 px): 300 pelos que nacen a lo ancho de la base y convergen en 1-3 puntas; cada
      uno acaba a una altura distinta, así que el mechón se afila y la punta se deshilacha. Canas de varios tonos
      (blancas, grises y algunas oscuras), raíz en sombra y un brillo suave hacia los dos tercios (la gomina).
    - 4 de pelo corto para los lados y la nuca (columnas de 64 px), con la raíz apenas en sombra.
    Donde no hay pelo el color es el medio, para que al reducir la textura no salga un borde oscuro.
    mezcla: por cada mechón de punta, la probabilidad de pelo claro y de pelo medio (el resto, oscuro); niveles: el
    brillo de cada uno. punta: 1, los pelos se juntan en las puntas; hacia 0, van casi paralelos (un mechón abierto, como
    un pincel). base: altura de la base maciza. corto: lo mismo que mezcla, para el pelo corto (más oscuro a los lados).
    Devuelve la imagen (H × 1024 × 4) y las columnas de cada tipo: (u0, ancho) de las puntas y del pelo corto."""
    rng = np.random.default_rng(seed)
    CS, NSV, CF, NFV = 96, 8, 64, 4
    W = CS * NSV + CF * NFV
    acc = np.zeros(H * W); lum = np.zeros(H * W)

    def flush(buf):
        ids = np.concatenate(buf[0]); wts = np.concatenate(buf[1]); brs = np.concatenate(buf[2])
        acc[:] += np.bincount(ids, wts, H * W); lum[:] += np.bincount(ids, brs, H * W)
        for b_ in buf: b_.clear()

    def draw(buf, xs, ys, th, br):
        for off in (-0.35, 0.35):
            x = xs + off * th
            ix = np.floor(x).astype(int); iy = np.floor(ys).astype(int); fx = x - ix; fy = ys - iy
            for dx, dy, ww in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
                xx = np.clip(ix + dx, 0, W - 1); yy = np.clip(iy + dy, 0, H - 1)
                buf[0].append(yy * W + xx); buf[1].append(ww * 0.75 * th); buf[2].append(ww * 0.75 * th * br)

    def tone(p_claro=0.5, p_medio=0.345):                              # claro, medio u oscuro (niveles), con esa probabilidad
        r = rng.random()
        return rng.uniform(*(niveles[0] if r < p_claro else niveles[1] if r < p_claro + p_medio else niveles[2]))
    mezcla = mezcla or [(0.5, 0.345)] * NSV

    buf = ([], [], [])
    for k in range(NSV):                                              # mechones de punta
        xc = k * CS + CS / 2
        nt = int(rng.choice([1, 2, 2, 3]))
        tips = [(xc + np.clip(rng.normal(0, CS * 0.1), -CS * 0.2, CS * 0.2), rng.uniform(0.84, 0.99) * (H - 2)) for _ in range(nt)]
        for _ in range(300):
            rx = xc + np.clip(rng.normal(0, CS * 0.22), -CS * 0.46, CS * 0.46); ry = rng.uniform(0, 0.05) * H
            tx, ty = tips[int(rng.integers(nt))]; tx += rng.normal(0, CS * 0.05)
            if punta < 1: tx = rx + (tx - rx) * punta
            te = rng.uniform(0.25, 1.0)
            t = np.linspace(0, te, max(8, int(H * te * 1.3)))
            xs = rx + (tx - rx) * t ** 0.9 + rng.normal(0, CS * 0.04) * np.sin(np.pi * t)
            ys = ry + (ty - ry) * t
            draw(buf, xs, ys, 1.25 - 0.6 * t / te, tone(*mezcla[k]))
        flush(buf)
    for k in range(NFV):                                              # pelo corto
        xc = CS * NSV + k * CF + CF / 2
        for _ in range(170):
            rx = xc + rng.uniform(-0.46, 0.46) * CF; ry = rng.uniform(0, 0.12) * H
            te = rng.uniform(0.55, 1.0)
            ex = rx + (rx - xc) * 0.25 + rng.normal(0, CF * 0.06)
            t = np.linspace(0, 1, max(8, int(H * te * 1.3)))
            xs = rx + (ex - rx) * t + rng.normal(0, CF * 0.03) * np.sin(np.pi * t)
            ys = ry + (te * (H - 2) - ry) * t
            draw(buf, np.clip(xs, xc - CF / 2 + 1, xc + CF / 2 - 2), ys, 1.3 - 0.6 * t, tone(*(corto or (0.5, 0.345))) * 0.95)
        flush(buf)
    acc = acc.reshape(H, W); lum = lum.reshape(H, W)
    b = np.where(acc > 1e-4, lum / np.maximum(acc, 1e-6), 0.78)
    cov = 1 - np.exp(-acc * 1.5)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); t = yy / H
    spk = xx < CS * NSV
    dx = np.abs((xx % CS) - CS / 2) / (CS * 0.44)
    core = np.clip((base - t) / base * 1.6, 0, 1) * np.clip((1 - dx) * 3, 0, 1) * spk      # base maciza: sin huecos
    alpha = np.clip(np.maximum(cov, core), 0, 1)
    shade = np.where(spk, (0.5 + 0.5 * np.clip(t / 0.4, 0, 1) ** 0.8) * (1 + 0.1 * np.exp(-((t - 0.62) / 0.12) ** 2)),
                     0.74 + 0.26 * np.clip(t / 0.3, 0, 1))                     # el pelo corto, casi sin sombra
    rgb = np.array(color, np.float32)[None, None, :] * (b * shade)[..., None]
    img = np.dstack([np.clip(rgb, 0, 1), alpha]).astype(np.float32)
    return img, (0.0, CS / W, NSV), (CS * NSV / W, CF / W, NFV)


def make_quiff(body, rig, spec):
    """Pelo de Germán como en sus fotos de ahora, todo generado (sin el pelo de MakeHuman): largo arriba y echado hacia
    atrás en mechones sueltos, con tupé sobre la frente y entradas en las sienes; corto y más oscuro a los lados y en la
    nuca. Cuatro capas con la misma textura (_hair_atlas):
    - mechones: cada uno, dos tarjetas cruzadas (una tumbada y otra de canto, más estrecha) que nacen en la parte de
      arriba de la cabeza, suben hasta la superficie del peinado y siguen por ella hacia atrás. Esa superficie queda
      a volume metros del cuero cabelludo sobre la frente (el tupé) y baja hacia la coronilla y los lados; en la
      coronilla el pelo cae hacia abajo y a los lados de arriba, algo hacia fuera. Cada mechón se desvía un poco al azar
      (mess) y unos pocos se salen por arriba (rebels);
    - pelos sueltos: tarjetas finas que se salen del peinado;
    - relleno: mechones cortos y tumbados debajo, para que entre los de arriba no se vea el cuero cabelludo;
    - lados y nuca: pelo corto pegado a la cabeza, peinado hacia atrás y abajo, desde la patilla (a media oreja) y por
      detrás de las orejas hasta un poco por debajo de ellas (nape), sin tocar las orejas.
    Zona del pelo largo: front, side y back dicen hasta dónde baja sobre los ojos, las orejas y la nuca; recede sube la
    línea del pelo en las sienes (las entradas) y temple dice dónde empieza el pelo corto por delante. Cada tarjeta va
    por las dos caras, con las normales desde el centro del cráneo (la luz de un volumen). Todo va pesado al hueso de la
    cabeza."""
    from mathutils import Vector
    from mathutils.kdtree import KDTree
    h = _head(body)
    V, C0, eye_z, ear_top = h.V, h.C0, h.eye_z, h.ear_top
    E = V[h.in_ears]; ear_bot = E[:, 2].min(); ear_mid = (ear_top + ear_bot) / 2
    rng = np.random.default_rng(spec.get('seed', 5))
    sst = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
    up = np.array([0, 0, 1.0]); back = np.array([0, 1.0, 0]); down = -up
    unit = lambda v: v / np.linalg.norm(v)
    # superficie de la cabeza (sin orejas), de un poco por debajo de las orejas hacia arriba: puntos al azar por área
    T = []
    for pl in h.polys:
        for k in range(1, len(pl) - 1): T.append((pl[0], pl[k], pl[k + 1]))
    T = np.array(T)
    cen = V[T].mean(1)
    T = T[(cen[:, 2] > ear_bot - 0.035) & ~h.in_ears[T].any(1) & (np.abs(cen[:, 0]) < 0.12)]
    A = V[T]
    cr = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); area = 0.5 * np.linalg.norm(cr, axis=1)
    nrm = cr / np.maximum(2 * area, 1e-12)[:, None]
    nrm[((A.mean(1) - C0) * nrm).sum(1) < 0] *= -1
    M = 60000
    pick = rng.choice(len(T), M, p=area / area.sum())
    r1 = np.sqrt(rng.random(M)); r2 = rng.random(M)
    Pa = A[pick, 0] * (1 - r1)[:, None] + A[pick, 1] * (r1 * (1 - r2))[:, None] + A[pick, 2] * (r1 * r2)[:, None]
    Na = nrm[pick]
    d = Pa - C0; aph = np.abs(np.arctan2(d[:, 0], -d[:, 1]))                    # 0 delante, π detrás
    z = Pa[:, 2]
    # zona del pelo largo (con las entradas: en las sienes la línea del pelo sube)
    zf, zs, zb = eye_z + spec.get('front', 0.062), ear_top + spec.get('side', 0.048), eye_z + spec.get('back', 0.03)
    zcut = np.where(aph <= np.pi / 2, zf + (zs - zf) * sst(0.25, np.pi / 2, aph), zs + (zb - zs) * sst(np.pi / 2, np.pi, aph))
    zcut = zcut + spec.get('recede', 0.012) * np.exp(-((aph - 0.62) / 0.2) ** 2)
    w_top = sst(zcut, zcut + 0.008 + 0.012 * sst(0.5, 1.2, aph), z)        # (delante la línea del pelo es neta; a los lados y detrás se va haciendo)
    # zona del pelo corto: por encima de la línea del pelo (patilla, detrás de la oreja, nuca) y por debajo del largo
    Ed = E - C0; ae = np.abs(np.arctan2(Ed[:, 0], -Ed[:, 1])); a_ef, a_eb = ae.min(), ae.max()
    a_face = spec.get('temple', 0.95)                                           # más adelante que esto, cara
    u = np.clip((a_ef - aph) / max(a_ef - a_face, 1e-3), 0, 1); u = u * u * (3 - 2 * u)
    zh = np.where(aph < a_ef, ear_mid + 0.004 + (zf - 0.012 - ear_mid - 0.004) * u,
                  np.where(aph < a_eb, ear_mid + 0.004 + (ear_bot - 0.008 - ear_mid - 0.004) * sst(a_ef, a_eb, aph),
                           ear_bot - 0.008 - (spec.get('nape', 0.024) - 0.008) * sst(a_eb, np.pi, aph)))
    zh = np.where(aph < a_face, 9.0, zh)
    kd_e = KDTree(len(E))
    for i, q in enumerate(E): kd_e.insert(tuple(q), i)
    kd_e.balance()
    clear = np.array([kd_e.find(tuple(q))[2] > spec.get('ear_clear', 0.005) for q in Pa])   # (ear_clear: lo que el pelo corto se aparta de la oreja)
    w_side = sst(zh, zh + 0.005, z) * (1 - sst(zcut + 0.012, zcut + 0.03, z)) * clear

    col = spec.get('color', (0.8, 0.79, 0.77))
    # (de los 8 mechones de la textura, 5 claros para los de arriba y 3 más oscuros para el relleno, que queda debajo)
    atlas, (su0, sw, snv), (fu0, fw, fnv) = _hair_atlas(col, mezcla=[spec.get('mix', (0.5, 0.36))] * 5 + [spec.get('mix_under', (0.2, 0.45))] * 3,
                                                        punta=spec.get('tips', 0.45), base=0.2, corto=spec.get('mix_short', (0.3, 0.42)))
    cards = _Cards(rng, C0)

    def sobre(Q, c):                              # a c metros del cuero cabelludo, en la dirección de Q desde el centro del cráneo
        u_ = unit(Q - C0); hit = h.tree.ray_cast(Vector(C0 + u_ * 0.4), Vector(-u_), 0.4)[0]
        S_ = np.array(hit) if hit is not None else C0 + u_ * 0.1
        return S_ + u_ * c

    def flujo(p_, n_):                            # hacia dónde cae el pelo: atrás; en la coronilla, abajo; a los lados de arriba, algo hacia fuera
        ax = abs(p_[0]); sx = np.sign(p_[0]) if ax > 1e-4 else 0.0
        g = back + down * (1.3 * sst(0.3, 0.9, n_ @ back) + 0.3 * sst(0.035, 0.075, ax)) + np.array([sx, 0, 0]) * (0.45 * sst(0.025, 0.07, ax))
        return unit(g - n_ * (n_ @ g))

    def columna(u0, w, v):
        a, b = u0 + v * w, u0 + (v + 1) * w
        return (a, b) if rng.random() < 0.5 else (b, a)

    def zona(q):                                  # cuánto es zona de pelo largo un punto cualquiera (como w_top)
        dq = q - C0; a = abs(np.arctan2(dq[0], -dq[1]))
        zc = (zf + (zs - zf) * sst(0.25, np.pi / 2, a) if a <= np.pi / 2 else zs + (zb - zs) * sst(np.pi / 2, np.pi, a)) + spec.get('recede', 0.012) * np.exp(-((a - 0.62) / 0.2) ** 2)
        return float(sst(zc, zc + 0.02, q[2]))

    Vol = spec.get('volume', 0.03)
    def alto(q):                                  # altura del peinado sobre el cuero cabelludo en ese punto
        fr = sst(-0.06, 0.07, -(q[1] - C0[1]))                                  # 1 sobre la frente, 0 en la coronilla
        return Vol * (0.32 + 0.68 * fr) * (0.4 + 0.6 * zona(q)) * (1 - 0.35 * sst(0.03, 0.075, abs(q[0])))

    Lmax = spec.get('length', 0.065); Wd = spec.get('width', 0.014); mess = spec.get('mess', 0.3)
    tops = _thin(Pa, w_top, spec.get('spacing', 0.0065), 0.6, rng); n_reb = 0; zmax = -9.0
    for i in tops:                                                    # mechones
        p_, n_, w_ = Pa[i], Na[i], w_top[i]
        fr = float(sst(-0.06, 0.07, -(p_[1] - C0[1])))
        tb = flujo(p_, n_); ang = rng.normal(0, mess); lat = np.cross(n_, tb)
        tb = unit(tb * np.cos(ang) + lat * np.sin(ang)); lat = np.cross(n_, tb)
        L = Lmax * (0.5 + 0.5 * fr) * (0.75 + 0.25 * w_) * rng.uniform(0.85, 1.15)
        k1, k2 = rng.uniform(0.85, 1.15), rng.uniform(0.55, 0.95)
        if rng.random() < spec.get('rebels', 0.08): k1 *= 1.3; k2 = 1.5; L *= 0.8; n_reb += 1
        P0 = p_ - n_ * 0.004
        Q1 = P0 + tb * L * 0.45; Mm = sobre(Q1, alto(Q1) * k1)                 # a media altura ya está en la superficie del peinado
        Q2 = P0 + tb * L; P2 = sobre(Q2, max(alto(Q2) * k2, 0.004))
        P1 = 2 * Mm - 0.5 * (P0 + P2)
        wd = Wd * rng.uniform(0.8, 1.25); tw = rng.normal(0, 0.3)
        v = int(rng.integers(5)) if rng.random() > 0.15 else 5 + int(rng.integers(3))
        cards.tuft(P0, P1, P2, wd, 1, 6, *columna(su0, sw, v), tw, 0.3, e0=lat)
        cards.tuft(P0, P1, P2, wd * 0.6, 1, 6, *columna(su0, sw, int(rng.integers(5))), tw, 0.25, e0=n_)
        zmax = max(zmax, Mm[2], P2[2])
    n_sueltos = 0
    for i in tops:                                                    # pelos sueltos: finos, se salen del peinado
        if rng.random() > spec.get('wisps', 0.1): continue
        p_, n_ = Pa[i], Na[i]; tb = flujo(p_, n_)
        a = unit(n_ * 0.7 + up * 0.3 + tb * 0.5 + rng.normal(0, 0.25, 3))
        L = alto(p_) + rng.uniform(0.012, 0.028); P0 = p_ - n_ * 0.003
        cards.tuft(P0, P0 + a * L * 0.55, P0 + unit(a + tb * 0.6 + rng.normal(0, 0.2, 3)) * L, rng.uniform(0.004, 0.007), 2, 4, *columna(su0, sw, int(rng.integers(5))), rng.normal(0, 0.4), 0.3)
        n_sueltos += 1
    fills = _thin(Pa, np.clip(w_top * 1.3, 0, 1), spec.get('fill_spacing', 0.006), 0.8, rng)
    for i in fills:                                                   # relleno, por debajo (a media altura del peinado)
        p_, n_ = Pa[i], Na[i]
        tb = flujo(p_, n_); ang = rng.normal(0, mess * 0.7); lat = np.cross(n_, tb)
        tb = unit(tb * np.cos(ang) + lat * np.sin(ang)); lat = np.cross(n_, tb)
        L = rng.uniform(0.024, 0.034)
        P0 = p_ - n_ * 0.003
        Q1 = P0 + tb * L * 0.5; Mm = sobre(Q1, alto(Q1) * rng.uniform(0.4, 0.6) + 0.002); Q2 = P0 + tb * L; P2 = sobre(Q2, alto(Q2) * rng.uniform(0.3, 0.5) + 0.002)
        cards.tuft(P0, 2 * Mm - 0.5 * (P0 + P2), P2, Wd * rng.uniform(1.0, 1.4), 1, 4, *columna(su0, sw, 5 + int(rng.integers(3))), rng.normal(0, 0.2), 0.4, e0=lat)
    fuzz = _thin(Pa, w_side, spec.get('fuzz_spacing', 0.0058), 1.0, rng)
    for i in fuzz:                                                    # lados y nuca, pegado a la cabeza, hacia atrás y abajo
        p_, n_, a_ = Pa[i], Na[i], aph[i]
        g = down * 0.9 + back * 0.15 if a_ > a_eb else back * 0.85 + down * 0.35
        tg = unit(g - n_ * (n_ @ g))
        a = unit(tg * 0.9 + n_ * 0.22 + rng.normal(0, 0.1, 3))
        L = rng.uniform(0.006, 0.01) * (0.7 + 0.3 * w_side[i])
        P0 = p_ - n_ * 0.0015
        cards.tuft(P0, P0 + a * L * 0.5, P0 + unit(a + rng.normal(0, 0.08, 3)) * L, rng.uniform(0.008, 0.01), 2, 1, *columna(fu0, fw, int(rng.integers(fnv))), 0.0, 0.35)
    obj = cards.build('pelo_mechones', atlas, rig, rough=0.6)
    print('PELO: %d mechones (%d rebeldes), %d pelos sueltos, %d de relleno y %d de pelo corto; %d caras; línea del pelo a %.1f cm sobre los ojos; sube %.1f cm sobre lo alto de la cabeza'
          % (len(tops), n_reb, n_sueltos, len(fills), len(fuzz), len(obj.data.polygons), (zf - eye_z) * 100, (zmax - V[h.in_body, 2].max()) * 100))

def make_cap_hair(body, rig, spec, cap):
    """Pelo que asoma por debajo de la gorra (Elio): mechones cortos que nacen bajo el borde de la copa y caen sobre la
    frente (un flequillo corto que se abre hacia los lados), por las sienes y por encima de las orejas, y en la nuca.
    Las mismas tarjetas y la misma textura que el pelo de Germán (_Cards y _hair_atlas), en dos capas: la de debajo, más
    oscura y corta. spec: color y cuánto asoma en la frente, a los lados y en la nuca (front, side y back, en metros);
    cap es la ficha de la gorra (de ahí sale la altura del borde). Va pesado al hueso de la cabeza."""
    from mathutils import Vector
    h = _head(body)
    C0, eye_z, ear_top = h.C0, h.eye_z, h.ear_top
    rng = np.random.default_rng(spec.get('seed', 9))
    sst = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
    zf, zs, zb = eye_z + cap.get('front', 0.04), ear_top + 0.009, eye_z + cap.get('back', -0.035)
    def borde(a):                                 # altura del borde de la copa en el acimut a (0 delante, π detrás), como en make_cap
        return zf + (zs - zf) * sst(0, np.pi / 2, a) if a <= np.pi / 2 else zs + (zb - zs) * sst(np.pi / 2, np.pi, a)
    def radio(ph, z):                             # a qué distancia del eje de la cabeza queda la piel (orejas incluidas) en ese acimut y a esa altura
        d = np.array([np.sin(ph), -np.cos(ph), 0.0]); o = np.array([C0[0], C0[1], z])
        dist = h.tree.ray_cast(Vector(o + d * 0.3), Vector(-d), 0.3)[3]
        return 0.3 - dist if dist is not None else 0.08
    def piel(ph, z, c=0.0, holgura=0.0):          # punto a c metros por fuera de la piel; con holgura, pasa por encima de lo que sobresale cerca (la oreja)
        d = np.array([np.sin(ph), -np.cos(ph), 0.0])
        r = max(radio(ph, z + dz) for dz in ((-holgura, 0.0, 0.6 * holgura) if holgura else (0.0,)))
        return np.array([C0[0], C0[1], z]) + d * (r + c)
    Lf, Ls, Lb = spec.get('front', 0.011), spec.get('side', 0.022), spec.get('back', 0.028)
    largo = lambda a: Lf + (Ls - Lf) * sst(0.75, 1.35, a) + (Lb - Ls) * sst(2.0, 2.6, a)
    atlas, (su0, sw, _), _ = _hair_atlas(spec.get('color', (0.26, 0.19, 0.14)), mezcla=[spec.get('mix', (0.25, 0.45))] * 5 + [spec.get('mix_under', (0.08, 0.4))] * 3,
                                         punta=spec.get('tips', 0.6), base=0.2)
    cards = _Cards(rng, C0)
    def columna(v):
        a, b = su0 + v * sw, su0 + (v + 1) * sw
        return (a, b) if rng.random() < 0.5 else (b, a)
    n = [0, 0]
    for capa, (N, kl, lift, cols) in enumerate(((spec.get('n_under', 120), 0.8, 0.0025, (5, 8)), (spec.get('n', 170), 1.0, 0.0045, (0, 5)))):
        for i in range(N):
            ph = -np.pi + 2 * np.pi * (i + rng.uniform(0, 1)) / N; a = abs(ph); sg = 1.0 if ph >= 0 else -1.0
            L = largo(a) * kl * rng.uniform(0.75, 1.15)
            zr = borde(a); z0 = zr + rng.uniform(0.0005, 0.003)                                      # (la raíz, justo dentro de la copa)
            # hacia dónde cae: en la frente se abre hacia los lados; en las sienes y sobre las orejas, hacia atrás; en la nuca, recto
            dph = sg * (0.16 * sst(0.05, 0.5, a) * (1 - sst(0.75, 1.2, a)) + 0.14 * sst(0.9, 1.4, a) * (1 - sst(2.2, 2.7, a))) + rng.normal(0, 0.04)
            zm = z0 - L * 0.5
            sube = lift * rng.uniform(0.8, 1.2) * sst(0.003, -0.004, zm - zr)                      # bajo el borde de la copa no cabe: se despega al salir
            punta = lift * (1.0 + 1.2 * sst(1.2, 1.7, a)) * rng.uniform(0.7, 1.4)                  # a los lados y detrás las puntas se despegan algo más
            P0 = piel(ph, z0, -0.005)                                                              # (hundida: la copa va a 1-3 mm de la piel y no debe asomar por ella)
            Mm = piel(ph + dph * 0.5, zm, sube, 0.006)
            P2 = piel(ph + dph, z0 - L, punta, 0.006)
            cards.tuft(P0, 2 * Mm - 0.5 * (P0 + P2), P2, spec.get('width', 0.013) * rng.uniform(0.8, 1.25), 1, 5, *columna(int(rng.integers(*cols))),
                       rng.normal(0, 0.12), 0.4, e0=np.array([np.cos(ph), np.sin(ph), 0.0]))
            n[capa] += 1
    # por encima del borde de la copa, siempre por dentro de la piel: la copa va a 1-3 mm de ella y, si no, alguna tarjeta
    # asoma a través de la copa (manchas claras junto a la visera)
    Vc = np.array(cards.verts, float); c2 = np.array([C0[0], C0[1]]); n_dentro = 0
    for k_, q in enumerate(Vc):
        rel = q[:2] - c2; ph = float(np.arctan2(rel[0], -rel[1])); w_ = sst(borde(abs(ph)) - 0.004, borde(abs(ph)), q[2])
        if w_ <= 0: continue
        rq = float(np.linalg.norm(rel)); tope = radio(ph, q[2]) - 0.0015
        if rq > tope: Vc[k_, :2] = c2 + rel / rq * (rq + w_ * (tope - rq)); n_dentro += 1
    cards.verts = list(Vc)
    obj = cards.build('pelo_gorra', atlas, rig, rough=0.6)
    print('  (%d vértices de los mechones, metidos bajo la copa)' % n_dentro)
    print('PELO bajo la gorra: %d mechones (%d de debajo), %d caras; asoma %.1f cm en la frente, %.1f a los lados y %.1f en la nuca'
          % (n[0] + n[1], n[0], len(obj.data.polygons), Lf * 100, Ls * 100, Lb * 100))

# ------------------------------------------------------------------ barba en volumen
class _Trazos:
    """Pelos dibujados uno a uno sobre una imagen (fila 0 = abajo): acumula cobertura y brillo de cada trazo."""
    def __init__(self, W, H):
        self.W, self.H = W, H; self.acc = np.zeros(W * H); self.lum = np.zeros(W * H); self.buf = ([], [], [])

    def draw(self, xs, ys, th, br):
        W, H = self.W, self.H
        for off in (-0.35, 0.35):
            x = xs + off * th
            ix = np.floor(x).astype(int); iy = np.floor(ys).astype(int); fx = x - ix; fy = ys - iy
            for dx, dy, ww in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
                ok = (ix + dx >= 0) & (ix + dx < W) & (iy + dy >= 0) & (iy + dy < H)
                wv = (ww * 0.75 * th)[ok]
                self.buf[0].append(((iy + dy) * W + ix + dx)[ok]); self.buf[1].append(wv); self.buf[2].append(wv * br)
        if len(self.buf[0]) > 6000: self.flush()

    def flush(self):
        if not self.buf[0]: return
        ids = np.concatenate(self.buf[0]); n = self.W * self.H
        self.acc += np.bincount(ids, np.concatenate(self.buf[1]), n); self.lum += np.bincount(ids, np.concatenate(self.buf[2]), n)
        for b_ in self.buf: b_.clear()

    def result(self):
        self.flush(); return self.acc.reshape(self.H, self.W), self.lum.reshape(self.H, self.W)


class _Cards:
    """Mechones de tarjetas con textura de pelos (_hair_atlas). Cada tarjeta va por las dos caras (vértices propios) y con
    las normales desde un centro, para que la luz sea la de un volumen y no la de cada tarjeta."""
    def __init__(self, rng, centro):
        self.rng, self.c = rng, np.asarray(centro, float); self.verts, self.faces, self.uvs, self.nrm = [], [], [], []

    def tuft(self, P0, P1, P2, wd, ncards, NS, u0, u1, twist, taper, e0=None):
        """Mechón curvo (Bézier P0-P1-P2) de ncards tarjetas cruzadas, de ancho wd que se estrecha hasta taper·wd.
        e0: hacia dónde se abre la primera tarjeta (si no, al azar)."""
        a = P1 - P0; a = a / np.linalg.norm(a)
        if e0 is None:
            b_ = np.cross(a, [1.0, 0, 0] if abs(a[0]) < 0.9 else [0, 1.0, 0]); al0 = self.rng.uniform(0, np.pi)
        else:
            b_ = e0 - a * (a @ e0); al0 = self.rng.normal(0, 0.25)
        b_ = b_ / np.linalg.norm(b_); c_ = np.cross(a, b_)
        for ci in range(ncards):
            al = al0 + ci * np.pi / ncards
            for side in (0, 1):
                base = len(self.verts)
                for si in range(NS + 1):
                    t = si / NS
                    B = (1 - t) ** 2 * P0 + 2 * t * (1 - t) * P1 + t ** 2 * P2
                    e = b_ * np.cos(al + twist * t) + c_ * np.sin(al + twist * t)
                    hw = wd / 2 * (1 - (1 - taper) * t)
                    self.verts.extend((B - e * hw, B + e * hw)); self.nrm.extend((B - self.c, B - self.c))
                for si in range(NS):
                    i0 = base + 2 * si
                    q = [i0, i0 + 1, i0 + 3, i0 + 2]
                    uq = [(u0, si / NS), (u1, si / NS), (u1, (si + 1) / NS), (u0, (si + 1) / NS)]
                    if side: q, uq = q[::-1], uq[::-1]
                    self.faces.append(q); self.uvs.extend(uq)

    def build(self, name, atlas, rig, rough=0.55):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(q) for q in self.verts], [], [tuple(f) for f in self.faces])
        uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', np.array(self.uvs, np.float32).ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
        nr = np.array(self.nrm); nr /= np.linalg.norm(nr, axis=1, keepdims=True)
        me.normals_split_custom_set_from_vertices([tuple(r) for r in nr])
        obj = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(obj)
        im = bpy.data.images.new(name + '_' + CUR, atlas.shape[1], atlas.shape[0], alpha=True)
        im.pixels.foreach_set(atlas.ravel()); im.filepath_raw = os.path.join(TMP, name + '_' + CUR + '.png'); im.file_format = 'PNG'; im.save()
        me.materials.append(_mat(name, tex=im, rough=rough, alpha=True))
        vg = obj.vertex_groups.new(name='head'); vg.add(list(range(len(me.vertices))), 1.0, 'REPLACE')
        _attach(obj, rig)
        return obj


def _thin(P, wgt, spacing, power, rng):
    """Elige puntos de P al azar según su peso, sin dos más cerca que spacing (un número o uno por punto)."""
    from mathutils.kdtree import KDTree
    idx = np.nonzero(rng.random(len(P)) < np.clip(wgt, 0, 1) ** power)[0]
    idx = idx[rng.permutation(len(idx))]
    kd = KDTree(len(idx)); chosen = []
    for i in idx:
        q = tuple(P[i])
        if chosen and kd.find_range(q, spacing if np.isscalar(spacing) else float(spacing[i])): continue
        kd.insert(q, i); kd.balance(); chosen.append(i)
    return chosen


def make_beard(body, rig, spec):
    """Barba en volumen (la larga de Juan; el bigote y la perilla recortados de Germán), con los mapas por vértice que
    deja el ajuste de la cara (tools/juanface/fit2.py, tools/germanface/fit.py) en el npz: dónde hay barba, cuánto se
    separa de la piel y cuelga, y cuánta cana.
    Es pelo «por capas»: las caras de la piel con barba se copian a la superficie de la barba y, sobre ella, varias
    capas más, cada una un poco más fuera (más separadas y algo caídas en la barbilla, donde el pelo es más largo). Todas
    comparten una textura dibujada pelo a pelo (según el tono de cada zona: oscuros, entrecanos o blancos) cuyo canal
    alfa es la altura de cada mechón: la capa de abajo se ve entera y cada capa de fuera solo donde el mechón llega
    hasta ella (el juego recorta cada una con un umbral más alto, ver CUTOUT en characters.js). Así el contorno queda
    deshilachado y con volumen desde cualquier lado, y en el borde la barba se aclara en mechones sueltos. Lleva los
    pesos de la piel de la que sale, así que se mueve con ella.
    spec: fit (el npz), layers y step/step_chin (capas de fuera y su separación), lift (separación de la capa de abajo),
    len/len_chin (largo de los pelos dibujados), strands, size, tint (tinte de los pelos oscuros), mech (tamaño de los
    mechones en la textura, en píxeles), tint_light (tinte de las canas), tint_at (entre qué claridades se pasa del tinte oscuro al de las canas), fan (los pelos se abren hacia los lados) y sparse (solo los pelos dibujados,
    sin fondo: para una barba recortada sobre la que ya trae la textura de la piel)."""
    fit = np.load(os.path.join(ROOT, spec['fit']))
    if 'beard_cov' not in fit.files: print('BARBA: el ajuste no trae mapas de barba'); return
    cov, tone, chin = (fit[k].astype(float) for k in ('beard_cov', 'beard_tone', 'beard_chin'))
    disp = fit['beard_disp'].astype(float) * spec.get('volume', 1.0)
    h = _head(body); V, C0 = h.V, h.C0
    sst = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
    rng = np.random.default_rng(spec.get('seed', 3))
    def normales(Pv, caras):
        N = np.zeros_like(Pv)
        for pl in caras:
            p = Pv[list(pl)]; n = np.zeros(3)
            for k in range(1, len(pl) - 1): n += np.cross(p[k] - p[0], p[k + 1] - p[0])
            N[list(pl)] += n
        return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    # (la barba tupida llega hasta la primera cara sin barba: ahí la corta la textura, no la malla, y el borde no sale
    # escalonado; pero no entra en la boca. La recortada -sparse-, solo las caras con barba en todos sus vértices)
    okv = fit['beard_ok'] if 'beard_ok' in fit.files else np.ones(len(cov), bool)
    en = (lambda c: c.min() > 0.02) if spec.get('sparse') else (lambda c: c.max() > 0.02)
    polys = [pl for pl in h.polys if en(cov[list(pl)]) and okv[list(pl)].all()]
    used = np.array(sorted({i for pl in polys for i in pl}))
    N = normales(V, [pl for pl in h.polys if cov[list(pl)].max() > 0])
    if (N[used] * (V[used] - (C0 + np.array([0, 0, -0.06])))).sum(1).mean() < 0: N = -N
    lf = spec.get('lift', (0.0012, 0.0016))
    P = V + disp + N * (lf[0] + lf[1] * cov)[:, None]
    Ns = normales(P, polys)
    if (Ns[used] * N[used]).sum(1).mean() < 0: Ns = -Ns
    # UV cilíndrica (el pelo cae hacia abajo: -v)
    ya = C0[1] + 0.035
    az = np.arctan2(P[:, 0], -(P[:, 1] - ya))
    AZ = np.abs(az[used]).max() * 1.03; z0, z1 = P[used, 2].min() - 0.004, P[used, 2].max() + 0.004
    UV = np.stack([0.5 + az / (2 * AZ) * 0.98, (P[:, 2] - z0) / (z1 - z0)], 1)
    T = np.array([(pl[0], pl[k], pl[k + 1]) for pl in polys for k in range(1, len(pl) - 1)])
    S = spec.get('size', 1024)
    at, filled = _raster_pos(UV[T].astype(np.float32), np.stack([cov[T], tone[T], chin[T]], -1).astype(np.float32), S)
    at = _dilate(at, filled, 8)
    covT, toneT, chinT = (np.clip(at[..., k], 0, 1) for k in range(3))
    px_m = S / (2 * AZ * 0.1)                                      # píxeles por metro, más o menos
    # pelos, uno a uno: la mayoría del tono de la zona; algunos, canas u oscuros
    tz = _Trazos(S, S); abre = spec.get('fan', 0.0)                   # fan: los pelos se abren hacia los lados (bigote)
    pr = covT.ravel().astype(np.float64); pr /= pr.sum()
    roots = rng.choice(S * S, spec.get('strands', 16000), p=pr); ry, rx = np.divmod(roots, S)
    for x0, y0 in zip(rx, ry):
        tau = float(toneT[y0, x0]); ch = float(chinT[y0, x0]); r = rng.random()
        mu = 0.1 + 0.74 * tau ** 1.1
        br = rng.uniform(0.8, 0.98) if r < 0.05 + 0.2 * tau else rng.uniform(0.05, 0.14) if r > 0.92 - 0.1 * (1 - tau) else float(np.clip(mu + rng.normal(0, 0.08), 0.05, 0.98))
        L = (spec.get('len', 0.012) + spec.get('len_chin', 0.03) * ch) * px_m * rng.uniform(0.6, 1.25)
        t = np.linspace(0, 1, max(8, int(L * 1.2)))
        xs = x0 + (rng.normal(0, 0.09) + abre * (x0 - S / 2) / (S / 2)) * L * t + rng.uniform(0.6, 2.4) * min(1.0, L / 40) * np.sin(2 * np.pi * rng.uniform(0.7, 2.0) * t + rng.uniform(0, 6.28))
        tz.draw(xs, y0 - L * t, 1.4 - 0.6 * t, br)
    acc, lum = tz.result()
    b_str = np.where(acc > 1e-4, lum / np.maximum(acc, 1e-6), 0.0); cvr = 1 - np.exp(-acc * 1.6)
    # altura de los mechones (alfa): ruido alargado en el sentido del pelo; más largo donde la barba es larga
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    def ruido(sx, sy, seed, oct):
        n = _fbm3(np.stack([xx / sx, yy / sy, np.zeros_like(xx)], -1).reshape(-1, 3), seed, oct).reshape(S, S)
        return np.clip((n - 0.5) / 0.34 + 0.5, 0, 1)
    mc = spec.get('mech', (8.0, 60.0, 3.2, 34.0))
    alto = 0.55 * ruido(mc[0], mc[1], 21, 3) + 0.45 * ruido(mc[2], mc[3], 5, 2)
    base = (0.09 + 0.5 * toneT ** 1.3)                               # el fondo, del tono de la zona
    b = base * (1 - cvr) + b_str * cvr
    b = b * (0.66 + 0.5 * alto)                                      # el fondo de los mechones, en sombra; lo alto, a la luz
    k_ = sst(*spec.get('tint_at', (0.22, 0.6)), b)[..., None]         # (tint_at: entre qué claridades se pasa de un tinte al otro)
    rgb = b[..., None] * (np.array(spec.get('tint', (1.0, 0.88, 0.78))) * (1 - k_) + np.array(spec.get('tint_light', (1.0, 1.0, 0.985))) * k_)     # los oscuros, castaños (tint); las canas, blancas o algo crema (tint_light)
    # (en el borde, la capa de abajo se deshace en pelos sueltos, los dibujados, y las de fuera se quedan antes: la barba se
    # aclara hacia la mejilla en vez de acabar en una línea)
    lleno = sst(0.3, 0.55, covT + 0.1 * (ruido(2.6, 9.0, 33, 2) - 0.5))
    borde = lleno + (1 - lleno) * sst(0.3, 0.7, cvr) * sst(0.06, 0.25, covT)
    alpha = np.clip(np.maximum((0.5 + 0.5 * alto) * sst(0.3, 0.65, covT), 0.52 * borde), 0, 1)
    if spec.get('sparse'):                                           # barba recortada: solo los pelos dibujados (entre ellos se ve la de la textura de la piel)
        alpha = np.clip((0.44 + 0.56 * alto) * sst(0.15, 0.5, covT) * (0.3 + 0.7 * sst(0.25, 0.75, cvr)), 0, 1)
    rgb[covT <= 0.001] = rgb[covT > 0.3].mean(0)
    img = np.dstack([np.clip(rgb, 0, 1), alpha]).astype(np.float32)
    im = bpy.data.images.new('barba_' + CUR, S, S, alpha=True)
    im.pixels.foreach_set(img.ravel()); im.filepath_raw = os.path.join(TMP, 'barba_' + CUR + '.png'); im.file_format = 'PNG'; im.save()
    remap = {int(i): k for k, i in enumerate(used)}
    faces = [tuple(remap[i] for i in pl) for pl in polys]
    uvs = np.array([UV[i] for pl in polys for i in pl], np.float32).ravel()
    bones = {b.name for b in rig.data.bones}; gname = {g.index: g.name for g in body.vertex_groups}
    pesos = [[(gname[g.group], g.weight) for g in body.data.vertices[int(i)].groups if gname[g.group] in bones and g.weight > 1e-3] for i in used]
    down = np.array([0, 0, -1.0]); n_capas = spec.get('layers', 3)
    paso = spec.get('step', 0.0013) + spec.get('step_chin', 0.0027) * chin
    for k in range(n_capas + 1):
        Pk = P + (Ns * 0.85 + (down * 0.5 + np.array([0, -0.3, 0]))[None, :] * chin[:, None]) * (k * paso)[:, None]
        name = 'barba' if k == 0 else 'barba_c%d' % k
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(Pk[i]) for i in used], [], faces)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uvs)
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
        obj = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(obj)
        me.materials.append(_mat(name, tex=im, rough=0.8, alpha=True))
        groups = {}
        for vi, ws in enumerate(pesos):
            for nm, w in ws:
                if nm not in groups: groups[nm] = obj.vertex_groups.new(name=nm)
                groups[nm].add([vi], w, 'REPLACE')
        _attach(obj, rig)
    print('BARBA: %d caras por capa, %d capas; cuelga %.1f cm por debajo de la barbilla; de %.1f cm de ancho; capas de fuera hasta %.1f mm'
          % (len(polys), n_capas + 1, (V[used, 2].min() - P[used, 2].min()) * 100, np.ptp(P[used, 0]) * 100, n_capas * paso[used].max() * 1000))

# ------------------------------------------------------------------ sudadera con capucha (la de todos los jugadores)
HOODIE = dict(color=(0.34, 0.085, 0.125), cord=(0.40, 0.11, 0.15), logo='img/woodpetankers-escudo-320.webp',
              back='tools/patrocinador/estampado.png')            # back: estampado del patrocinador (tools/patrocinador/extraer.py)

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

def _bufanda(sp, rig, nk, R, rad, a_r, Hc, trees, P, Wn, bones):
    """Bufanda de punto puesta al cuello, sin anudar, como la de Woodpetanker's que lleva Pilar en sus fotos: rodea el cuello
    de la sudadera por detrás (ahí va recogida, más estrecha: neck_width) y las dos puntas caen por delante, sobre el pecho y
    algo abiertas (spread: distancia del centro del cuerpo al centro de cada punta), hasta donde da su largo (length, sin los
    flecos; fringe, el largo de los flecos). La tela es la de tools/parches/bufanda.py (tex): su ancho es el largo de la
    bufanda, de la punta de su izquierda a la de su derecha, así que el escudo queda de pie y las letras se leen como en sus
    fotos. Va pesada como la sudadera (sin las mangas: si no, se movería con los brazos)."""
    import bmesh
    sst = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    Lk, fr = sp.get('length', 1.4), sp.get('fringe', 0.05)
    Wf, Wc = sp.get('width', 0.115), sp.get('neck_width', 0.055)
    a0, spread, gap, th = sp.get('turn', 1.05), sp.get('spread', 0.095), sp.get('gap', 0.009), sp.get('thick', 0.005)
    htree = trees[0]
    ap = np.concatenate([a_r - 2 * np.pi, a_r, a_r + 2 * np.pi]); Rp = np.concatenate([R, R, R]); Hp = np.concatenate([Hc, Hc, Hc])
    def anillo(a):                                         # escote, dirección hacia fuera y alto del cuello en el ángulo a (0 delante)
        a = ((a + np.pi) % (2 * np.pi)) - np.pi
        return np.array([np.interp(a, ap, Rp[:, k]) for k in range(3)]), np.array([np.sin(a), -np.cos(a), 0.0]), np.interp(a, ap, Hp)
    # 1. línea central: la parte del cuello (de su izquierda, por la nuca, a su derecha) y las dos puntas, que caen
    cuello = []
    for a in np.linspace(a0, 2 * np.pi - a0, 64):
        r_, d_, h_ = anillo(a); cuello.append(r_ + d_ * sp.get('neck_out', 0.034) + np.array([0, 0, 0.35 * h_ + 0.004]))
    cuello = np.array(cuello)
    def punta(T, sgn):
        x_t = abs(T[0] - nk[0]); pts = []; y_prev = T[1]
        for k in range(1, 150):
            z = T[2] - 0.005 * k; bj = T[2] - z
            w_ = Wc + (Wf - Wc) * sst(0.0, 0.2, bj)
            xc = nk[0] + sgn * (x_t + (spread - x_t) * sst(0.0, 0.16, bj))
            ys = []
            for t_ in np.linspace(-0.5, 0.5, 7):
                hit = htree.ray_cast((xc + t_ * w_, nk[1] - 0.6, z), (0, 1.0, 0))
                if hit[0] is not None: ys.append(hit[0][1])
            y_ = (min(ys) - gap) if ys else y_prev
            y_prev = min(y_, y_prev)                       # cuelga: no se mete por debajo del pecho
            pts.append((xc, y_prev, z))
        return np.array(pts)
    pA, pB = punta(cuello[0], 1), punta(cuello[-1], -1)
    C = np.concatenate([pA[::-1], cuello, pB])
    fijo = np.zeros(len(C), bool)
    for _ in range(30):                                    # redondea el paso del cuello al pecho
        Cs = C.copy(); Cs[1:-1] = 0.5 * C[1:-1] + 0.25 * (C[:-2] + C[2:]); C = np.where(fijo[:, None], C, Cs)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    s_mid = seg[len(pA) + len(cuello) // 2]; s_TA = seg[len(pA)]; s_TB = seg[len(pA) + len(cuello) - 1]
    s0, s1 = s_mid - Lk / 2, s_mid + Lk / 2
    if s0 < 0 or s1 > seg[-1]: print('BUFANDA: las puntas no llegan a todo su largo (faltan %.1f y %.1f cm)' % (max(0, -s0) * 100, max(0, s1 - seg[-1]) * 100))
    ss = np.arange(s0 - fr, s1 + fr + 1e-6, 0.005)
    Cq = np.stack([np.interp(np.clip(ss, 0, seg[-1]), seg, C[:, k]) for k in range(3)], 1)
    fuera = np.clip(ss, None, 0) + np.clip(ss - seg[-1], 0, None)          # lo que no llega: sigue recto hacia abajo
    Cq[:, 2] -= np.abs(fuera)
    # 2. marcos: a lo largo (Tg), a lo ancho (Wd) y hacia fuera (N); en el cuello, ancho en vertical; en las puntas, en horizontal
    Tg = np.gradient(Cq, axis=0); Tg /= np.linalg.norm(Tg, axis=1, keepdims=True)
    radial = np.c_[Cq[:, 0] - nk[0], Cq[:, 1] - nk[1], np.zeros(len(Cq))]; radial /= np.linalg.norm(radial, axis=1, keepdims=True)
    bA = sst(0.0, 0.08, s_TA - ss); bB = sst(0.0, 0.08, ss - s_TB); b_ = np.maximum(bA, bB)
    N = (1 - b_)[:, None] * radial + b_[:, None] * np.array([0, -1.0, 0])
    Wd = np.cross(N, Tg); Wd /= np.linalg.norm(Wd, axis=1, keepdims=True); N = np.cross(Tg, Wd)
    lejos = np.maximum(s_TA - ss, ss - s_TB)                                # cuánto se ha separado del cuello
    w = Wc + (Wf - Wc) * sst(0.0, 0.2, lejos)
    NWj = 10; tj = np.linspace(-0.5, 0.5, NWj + 1)
    G = Cq[:, None, :] + Wd[:, None, :] * (tj[None, :, None] * w[:, None, None])
    # 3. que no se meta en la sudadera, la capucha, el cuello ni la cara: se empuja hacia fuera y se suaviza, varias veces
    def empuja(G):
        G2 = G.reshape(-1, 3); Nn = np.repeat(N, NWj + 1, 0); mov = 0.0
        for tr in trees:
            for i, p in enumerate(G2):
                loc, nrm, _, dist = tr.find_nearest(tuple(p), 0.05)
                if loc is None: continue
                h = (p - np.array(loc)) @ Nn[i]
                if h < gap: G2[i] = p + Nn[i] * (gap - h); mov = max(mov, gap - h)
        return G2.reshape(G.shape), mov
    for it in range(4):
        G, mov = empuja(G)
        if it < 3:
            Gs = G.copy()
            Gs[1:-1] = 0.5 * G[1:-1] + 0.25 * (G[:-2] + G[2:])
            Gs[:, 1:-1] = 0.5 * Gs[:, 1:-1] + 0.25 * (Gs[:, :-2] + Gs[:, 2:])
            G = Gs
    print('BUFANDA: %.0f cm de largo (más %.0f de flecos a cada lado), %.1f cm de ancho; puntas hasta %.2f m (cadera: %.2f m); '
          'último empuje %.1f mm' % (Lk * 100, fr * 100, Wf * 100, G[..., 2].min(), (rig.matrix_world @ rig.data.bones['pelvis'].head_local)[2], mov * 1000))
    # 4. malla, UV (u a lo largo, de la punta de su izquierda a la de su derecha; v a lo ancho) y tela
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    Vv = [[bm.verts.new(tuple(G[i, j])) for j in range(NWj + 1)] for i in range(len(ss))]
    uu = (ss - ss[0]) / (ss[-1] - ss[0])
    for i in range(len(ss) - 1):
        for j in range(NWj):
            q4 = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            fb = bm.faces.new([Vv[a][b] for a, b in q4])
            for lp_, (a, b) in zip(fb.loops, q4): lp_[uvl].uv = (float(uu[a]), b / NWj)
    bm.normal_update()
    me_b = bpy.data.meshes.new('bufanda'); bm.to_mesh(me_b); bm.free()
    buf = bpy.data.objects.new('bufanda', me_b); bpy.context.scene.collection.objects.link(buf)
    for p_ in me_b.polygons: p_.use_smooth = True
    tim = bpy.data.images.load(os.path.join(ROOT, sp['tex']))
    me_b.materials.append(_mat('bufanda', tex=tim, rough=0.9, alpha=True))
    sol = buf.modifiers.new('grosor', 'SOLIDIFY'); sol.thickness = th; sol.offset = -1.0
    ARM = ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
    brazo = np.array([b.startswith(ARM) for b in bones])
    tronco = Wn[:, brazo].sum(1) < 0.02
    _copy_weights(buf, [v.co for v in me_b.vertices], P[tronco], Wn[tronco], bones); _attach(buf, rig)
    return buf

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
    nk = bw('neck_01'); base = nk[2] + spec.get('neck_up', 0.0)             # neck_up: sube el escote (cuellos anchos)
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
    if spec.get('drape'):                                                   # drape = pasadas (solo quien lo pida): la tela del tronco cuelga
        # y no marca el pecho ni la barriga. Solo hacia fuera y en horizontal: los salientes no se mueven y los huecos se rellenan
        wt = 1 - Wn[:, [k for k, b in enumerate(bones) if b.startswith(ARM)]].sum(1)
        mk = wt ** 2 * sst(base - 0.05, base - 0.12, P[:, 2])
        ey = pel[1] + (nk[1] - pel[1]) * np.clip((P[:, 2] - pel[2]) / (nk[2] - pel[2]), 0, 1)       # eje del tronco (de la pelvis al cuello)
        Rd = np.stack([P[:, 0] - pel[0], P[:, 1] - ey], 1); Rd /= np.linalg.norm(Rd, axis=1, keepdims=True) + 1e-9
        ei = np.concatenate([edges[:, 0], edges[:, 1]]); ej = np.concatenate([edges[:, 1], edges[:, 0]])
        tr_ = wt[ej] > 0.5; ei, ej = ei[tr_], ej[tr_]
        cn = np.bincount(ei, minlength=len(P)).astype(float); P_d = P.copy()
        for _ in range(int(spec['drape'])):
            av = np.zeros((len(P), 2)); np.add.at(av, ei, P[ej, :2])
            out = np.where(cn > 0, ((av / np.maximum(cn, 1)[:, None] - P[:, :2]) * Rd).sum(1), 0.0) * 0.6
            P[:, :2] += Rd * (np.maximum(out, 0) * mk)[:, None]
        print('SUDADERA caída: %d vértices movidos, hasta %.1f cm hacia fuera' % ((np.abs(P - P_d).sum(1) > 1e-4).sum(), np.linalg.norm(P - P_d, axis=1).max() * 100))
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
    print('SUDADERA: escote de %d puntos (de %d en el borde), %.1f cm de ancho y %.1f de fondo; a %.1f cm del hueso del cuello por delante'
          % (len(ring), len(adj), np.ptp(R0[:, 0]) * 100, np.ptp(R0[:, 1]) * 100, (nk[2] - R0[np.argmin(R0[:, 1]), 2]) * 100))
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
    # bufanda (Pilar): alrededor del cuello y la capucha, sin meterse en la sudadera, la capucha ni la piel
    if spec.get('scarf'):
        kv = np.array([tuple(v.co) for v in me_k.vertices]); kp = [tuple(p_.vertices) for p_ in me_k.polygons]
        ktree = BVHTree.FromPolygons([tuple(p) for p in kv], kp)
        stree = BVHTree.FromPolygons([tuple(p) for p in V], [tuple(t) for t in LT])
        _bufanda(spec['scarf'], rig, nk, R, rad, a_r, Hc, [htree, ktree, stree], P, Wn, bones)
    # escudo bordado en el lado del corazón (izquierda de quien la lleva = +x); logo y logo_size, en la ficha de cada uno
    # (Pilar, invitada, lleva el pájaro de Woodpecker's en un parche redondo: tools/parches/pajaro.py)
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
        if spec.get('logo_at') == 'manga':
            # en la manga izquierda, a un tercio del hombro al codo, entre delante y el lado (se ve de frente y de lado), con
            # la cabeza del dibujo hacia el hombro: en el juego, con el brazo caído, queda de pie
            A_ = bw('upperarm_l'); B_ = bw('upperarm_l', True); ax_ = (B_ - A_) / np.linalg.norm(B_ - A_)
            lat = np.array([-ax_[2], 0.0, ax_[0]]); lat = lat if lat[0] > 0 else -lat; lat /= np.linalg.norm(lat)
            d_ = lat * 0.6 + np.array([0, -1.0, 0]) * 0.8; d_ /= np.linalg.norm(d_)
            hit = htree.ray_cast(tuple(A_ + (B_ - A_) * 0.33 + d_ * 0.3), tuple(-d_))
        else:
            tgt = np.array([nk[0] + 0.48 * sh_w, nk[1] - 0.5, base - 0.115])
            hit = htree.ray_cast(tuple(tgt), (0, 1.0, 0))
        if hit[0] is not None:
            Hp = np.array(hit[0]); Hn = np.array(hit[1])
            if spec.get('logo_at') == 'manga':
                Hn = -Hn if Hn @ d_ < 0 else Hn
                uz = -ax_ - (-ax_ @ Hn) * Hn; uz /= np.linalg.norm(uz); ux = np.cross(uz, Hn)          # (ux: a la derecha de quien lo mira)
            else:
                Hn = -Hn if Hn[1] > 0 else Hn
                ux = np.cross([0, 0, 1.0], Hn); ux /= np.linalg.norm(ux); ux = ux if ux[0] > 0 else -ux; uz = np.cross(Hn, ux); uz = uz if uz[2] > 0 else -uz
            Sz = spec.get('logo_size', 0.062); NG = 10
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
    # estampado del patrocinador en la espalda, debajo de la capucha (de detrás se lee de izquierda a derecha: hacia -x)
    bp_path = os.path.join(ROOT, spec['back']) if spec.get('back') else None
    if bp_path and os.path.exists(bp_path):
        bi = bpy.data.images.load(bp_path); bw_, bh_ = bi.size
        bp = np.empty(bw_ * bh_ * 4, np.float32); bi.pixels.foreach_get(bp); bp = bp.reshape(bh_, bw_, 4)
        yy3, xx3 = np.mgrid[0:bh_, 0:bw_].astype(np.float32)
        bp[..., :3] *= (0.93 + 0.07 * np.sin((xx3 + yy3) * 2 * np.pi / 3.1))[..., None]      # la trama de la tela se nota un poco
        pim = bpy.data.images.new('patrocinador_' + CUR, bw_, bh_, alpha=True)
        pim.pixels.foreach_set(bp.ravel()); pim.filepath_raw = os.path.join(TMP, 'patrocinador_' + CUR + '.png'); pim.file_format = 'PNG'; pim.save()
        sh_w = bw('upperarm_l')[0] - nk[0]
        Sx = float(np.clip(1.62 * sh_w, 0.24, 0.31)); Sy = Sx * bh_ / bw_
        cz = zb_ - 0.275 - Sy / 2
        hit = htree.ray_cast((nk[0], nk[1] + 0.5, cz), (0, -1.0, 0))
        if hit[0] is not None:
            Hp = np.array(hit[0]); Hn = np.array(hit[1]); Hn = -Hn if Hn[1] < 0 else Hn
            ux = np.cross([0, 0, 1.0], Hn); ux /= np.linalg.norm(ux); ux = ux if ux[0] < 0 else -ux
            uz = np.cross(Hn, ux); uz = uz if uz[2] > 0 else -uz
            NX, NY = 28, 16
            bm = bmesh.new(); uvq = bm.loops.layers.uv.new('UVMap')
            grid = []
            for gy in range(NY + 1):
                row = []
                for gx in range(NX + 1):
                    q = Hp + ux * (gx / NX - 0.5) * Sx + uz * (gy / NY - 0.5) * Sy
                    h2 = htree.ray_cast(tuple(q + Hn * 0.08), tuple(-Hn))
                    nl = Hn
                    if h2[0] is not None:
                        q = np.array(h2[0]); nl = np.array(h2[1]); nl = -nl if nl @ Hn < 0 else nl
                    row.append(bm.verts.new(tuple(q + nl * 0.0024)))
                grid.append(row)
            for gy in range(NY):
                for gx in range(NX):
                    q4 = [(gy, gx), (gy, gx + 1), (gy + 1, gx + 1), (gy + 1, gx)]
                    fb = bm.faces.new([grid[a][b] for a, b in q4])
                    for lp_, (a, b) in zip(fb.loops, q4): lp_[uvq].uv = (b / NX, a / NY)
            bm.normal_update()
            me_p = bpy.data.meshes.new('patrocinador'); bm.to_mesh(me_p); bm.free()
            pat = bpy.data.objects.new('patrocinador', me_p); bpy.context.scene.collection.objects.link(pat)
            for p_ in me_p.polygons:
                p_.use_smooth = True
                if np.array(p_.normal) @ Hn < 0: p_.flip()
            me_p.materials.append(_mat('patrocinador', tex=pim, rough=0.62, alpha=True))
            _copy_weights(pat, [v.co for v in me_p.vertices], P, Wn, bones); _attach(pat, rig)
            print('PATROCINADOR: %.0f × %.0f cm, de %.1f a %.1f cm por debajo del escote' % (Sx * 100, Sy * 100, (zb_ - cz - Sy / 2) * 100, (zb_ - cz + Sy / 2) * 100))
    print('SUDADERA', len(P), 'vértices; bajo a %.2f m, escote %.2f m; capucha %d vértices' % (hem_z, base, len(me_k.vertices)))

# ---------------------------------------------------------------- el animador del balcón (personaje inventado, sin fotos de nadie)
def _recorta(P, F, f, extra):
    """Recorta una malla de triángulos por donde el campo f (por vértice) vale 0: se queda con f > 0 y el borde sale liso."""
    P = list(map(tuple, P)); E = list(map(tuple, extra)); f = list(f); corte = {}; out = []
    def medio(a, b):
        k = (min(a, b), max(a, b))
        if k not in corte:
            t = f[a] / (f[a] - f[b]); corte[k] = len(P)
            P.append(tuple(np.array(P[a]) * (1 - t) + np.array(P[b]) * t)); E.append(tuple(np.array(E[a]) * (1 - t) + np.array(E[b]) * t)); f.append(0.0)
        return corte[k]
    for t in F:
        d = [f[i] > 0 for i in t]; n = sum(d)
        if n == 3: out.append(tuple(t))
        elif n:
            k = next(j for j in range(3) if d[j] == (n == 1)); a, b, c = t[k], t[(k + 1) % 3], t[(k + 2) % 3]; ab, ac = medio(a, b), medio(a, c)
            if n == 1: out.append((a, ab, ac))
            else: out += [(ab, b, c), (ab, c, ac)]
    P = np.array(P); E = np.array(E); us = np.unique(np.array(out)); m = -np.ones(len(P), int); m[us] = np.arange(len(us))
    return P[us], m[np.array(out)], E[us]

def make_uniform(body, rig, spec):
    """Camiseta sin mangas con cuello de pico y malla corta de una pieza (la piel que tapa se quita), falda plisada y lazo."""
    dg = bpy.context.evaluated_depsgraph_get()
    n = 13380; V = _mezcla(body)[:n]                         # (los primeros 13380 vértices son la piel)
    bones = [b.name for b in rig.data.bones]; bi = {b: k for k, b in enumerate(bones)}; gi = {g.index: bi.get(g.name) for g in body.vertex_groups}
    Wt = np.zeros((n, len(bones)), np.float32)
    for v in body.data.vertices[:n]:
        for g in v.groups:
            if gi.get(g.group) is not None: Wt[v.index, gi[g.group]] = g.weight
    Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-6)
    polys = [tuple(q.vertices) for q in body.data.polygons if max(q.vertices) < n]
    tri = np.array([(q[0], q[k], q[k + 1]) for q in polys for k in range(1, len(q) - 1)])
    edges = np.unique(np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0)
    H = lambda b: np.array(rig.matrix_world @ rig.data.bones[b].head_local)
    pel, cue, mus = H('pelvis'), H('neck_01'), H('thigh_l')
    col = lambda pref: sum(Wt[:, k] for b, k in bi.items() if b.startswith(pref))
    brazo = col('upperarm') + col('lowerarm') + col('hand') + sum(col(p) for p in ('thumb', 'index', 'middle', 'ring', 'pinky')); cuello = col('neck') + col('head')
    suave = lambda a: _laplace(np.repeat(a[:, None], 3, 1).astype(np.float64), edges, 6)[:, 0]
    x, y, z = V.T
    pico = np.where(y < cue[1], cue[2] - 0.085 + 1.15 * np.abs(x) - z, 1.0)          # (delante, el cuello en V)
    f = np.minimum.reduce([(0.42 - suave(brazo)) * 0.12, (0.42 - suave(cuello)) * 0.12, pico, z - (mus[2] - 0.30)])
    # la prenda: la piel de esa zona, alisada y separada
    A, B, C_ = V[tri[:, 0]], V[tri[:, 1]], V[tri[:, 2]]; fn = np.cross(B - A, C_ - A); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, tri[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    Q = _laplace((V + N * 0.007).astype(np.float64), edges, 5)
    hol = ((Q - V) * N).sum(1); Q += N * np.maximum(0, 0.005 - hol)[:, None]
    P, F, E = _recorta(Q, tri, f, Wt)
    if f.max() <= 0: raise RuntimeError('uniforme vacío')
    z0, z1 = mus[2] - 0.17, P[:, 2].max(); yc = float(np.median(P[np.abs(P[:, 2] - (pel[2] + 0.2)) < 0.05][:, 1]))
    def pon(name, P, F, E, uv, mat, smooth=True):
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(q) for q in P], [], [tuple(int(i) for i in t) for t in F]); me.update()
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat)
        if uv is not None:
            l = me.uv_layers.new(name='UVMap')
            for q in me.polygons:
                c = np.array([uv[i] for i in q.vertices], float)
                if name.startswith('uniforme') and c[:, 0].max() - c[:, 0].min() > 0.5: c[c[:, 0] < 0.5, 0] += 1.0     # (la costura, detrás)
                for li, t in zip(q.loop_indices, c): l.data[li].uv = t
        for q in me.polygons: q.use_smooth = smooth
        gr = {b: o.vertex_groups.new(name=b) for b in bones}
        for i, w in enumerate(E):
            for k in np.nonzero(w > 1e-3)[0]: gr[bones[k]].add([i], float(w[k]), 'REPLACE')
        _attach(o, rig); return o
    img = lambda f_: bpy.data.images.load(os.path.join(ROOT, 'tools/animador', f_))
    tela = _mat('uniforme_tela', tex=img('uniforme.png')); oro = _mat('uniforme_cinta', color=(0.83, 0.62, 0.17))
    uv = np.stack([0.5 + np.arctan2(P[:, 0], -(P[:, 1] - yc)) / (2 * np.pi), (P[:, 2] - z0) / (z1 - z0)], 1)
    pon('uniforme', P, F, E, uv, tela)
    # vivos dorados en los bordes: un tubo fino que sigue cada borde
    cnt = {}
    for t in F:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): cnt[(a, b)] = 1
    sig = {}
    for a, b in cnt:
        if (b, a) not in cnt: sig[a] = b
    TP, TF, TE = [], [], []; vistos = set()
    for ini in list(sig):
        if ini in vistos: continue
        lz = [ini]; vistos.add(ini)
        while sig.get(lz[-1]) is not None and sig[lz[-1]] not in vistos: lz.append(sig[lz[-1]]); vistos.add(lz[-1])
        if len(lz) < 12: continue
        L = P[lz].copy()
        for _ in range(8): L = 0.5 * L + 0.25 * (np.roll(L, 1, 0) + np.roll(L, -1, 0))
        T = np.roll(L, -1, 0) - np.roll(L, 1, 0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); c = L - np.array([0, yc, 0]); c[:, 2] = 0
        O = c - (c * T).sum(1, keepdims=True) * T; O /= np.maximum(np.linalg.norm(O, axis=1, keepdims=True), 1e-9); S_ = np.cross(T, O); b0 = len(TP); m = 8
        for i in range(len(L)):
            for k in range(m):
                a = 2 * np.pi * k / m; TP.append(L[i] + O[i] * (0.002 + 0.0045 * np.cos(a)) + S_[i] * 0.009 * np.sin(a)); TE.append(E[lz[i]])
        for i in range(len(L)):
            j = (i + 1) % len(L)
            for k in range(m): q = (k + 1) % m; TF.append((b0 + i * m + k, b0 + i * m + q, b0 + j * m + q, b0 + j * m + k))
    pon('uniforme_vivos', TP, TF, TE, None, oro)
    # falda plisada: de la cintura a medio muslo; sigue el contorno del cuerpo y se abre hacia abajo
    zc, largo, np_, sub, fil = pel[2] + 0.075, 0.43, 26, 6, 10; ang = np.linspace(0, 2 * np.pi, np_ * sub, endpoint=False)
    th = np.arctan2(P[:, 0], -(P[:, 1] - yc)); rad = np.hypot(P[:, 0], P[:, 1] - yc)
    def radio(zz):
        r = np.zeros(len(ang))
        for i, a in enumerate(ang):
            d = np.abs((th - a + np.pi) % (2 * np.pi) - np.pi); m = (d < 0.2) & (np.abs(P[:, 2] - zz) < 0.03); r[i] = rad[m].max() if m.any() else np.nan
        r = np.where(np.isnan(r), np.nanmean(r), r)
        for _ in range(12): r = 0.5 * r + 0.25 * (np.roll(r, 1) + np.roll(r, -1))
        return r
    RR = []; prev = None
    for j in range(fil + 1):
        t = j / fil; r = radio(zc - min(largo * t, 0.2)) + 0.010; r = r if prev is None else np.maximum(r, prev + 0.012); prev = r; RR.append(r)
    SP, SE, SU, SF = [], [], [], []
    k_p, k_l, k_r = bi['pelvis'], bi['thigh_l'], bi['thigh_r']
    for j in range(fil + 1):
        t = j / fil
        for i in range(len(ang) + 1):
            a = ang[i % len(ang)]; fr = (i % sub) / sub; hon = (0.0 if fr < 0.68 else -1.0) * (0.004 + 0.02 * t) + 0.006 * t * (fr / 0.68 if fr < 0.68 else 0)
            r = RR[j][i % len(ang)] + hon; SP.append((np.sin(a) * r, yc - np.cos(a) * r, zc - largo * t)); SU.append((i / sub, 1 - t))
            w = np.zeros(len(bones)); mu = 0.85 * t ** 0.6; lado = 0.5 + 0.5 * np.tanh(np.sin(a) * 2.5); w[k_p] = 1 - mu; w[k_l] = mu * lado; w[k_r] = mu * (1 - lado); SE.append(w)
    m = len(ang) + 1
    for j in range(fil):
        for i in range(m - 1): q = (j * m + i, (j + 1) * m + i, (j + 1) * m + i + 1, j * m + i + 1); SF.append(q)
    pon('uniforme_falda', SP, SF, SE, SU, _mat('uniforme_falda', tex=img('falda.png')))
    pon('uniforme_forro', (np.array(SP) - [0, yc, 0]) * [0.985, 0.985, 1] + [0, yc, 0], [q[::-1] for q in SF], SE, None, _mat('uniforme_forro', color=(0.25, 0.05, 0.1)))
    cw = np.array(SP[:m - 1]); BP, BF, BE = [], [], []              # la cinturilla
    for dz, k in ((0.018, 1.006), (0.018, 1.03), (-0.012, 1.035), (-0.012, 1.01)):
        for q in cw: BP.append(((q[0]) * k, yc + (q[1] - yc) * k, q[2] + dz)); BE.append(SE[0])
    for j in range(3):
        for i in range(m - 1): i2 = (i + 1) % (m - 1); BF.append((j * (m - 1) + i, (j + 1) * (m - 1) + i, (j + 1) * (m - 1) + i2, j * (m - 1) + i2))
    pon('uniforme_cinturilla', BP, BF, BE, None, oro)
    # el lazo, en lo alto de la cabeza
    cab = V[Wt[:, bi['head']] > 0.6]; alto = cab[:, 2].max(); cen = np.array([0, cab[cab[:, 2] > alto - 0.03][:, 1].mean() - 0.035, alto + 0.022]); wh = np.zeros(len(bones)); wh[bi['head']] = 1
    LP, LF, LO = [], [], []
    def cinta(pts, anchos, oro_):
        b = len(LP); pts = np.array(pts, float); k = 6
        for i, (p_, an) in enumerate(zip(pts, anchos)):
            for j in range(k + 1): s_ = j / k * 2 - 1; LP.append(cen + p_ + np.array([0, -0.004 * (1 - s_ * s_), s_ * an])); LO.append(0)
        for i in range(len(pts) - 1):
            for j in range(k): LF.append(((b + i * (k + 1) + j, b + (i + 1) * (k + 1) + j, b + (i + 1) * (k + 1) + j + 1, b + i * (k + 1) + j + 1), oro_ or j in (0, k - 1)))
    for s_ in (-1, 1):
        tt = np.linspace(0, 1, 15); lazo = [(s_ * 0.125 * np.sin(np.pi * t) ** 0.8, -0.03 * np.sin(2 * np.pi * t), 0.03 * np.sin(np.pi * t)) for t in tt]
        cinta(lazo, [0.014 + 0.034 * np.sin(np.pi * t) for t in tt], False)
        cinta([(s_ * (0.01 + 0.085 * t), 0.012 + 0.01 * np.sin(4 * t), -0.055 * t * t) for t in np.linspace(0, 1, 7)], [0.012 + 0.012 * t for t in np.linspace(0, 1, 7)], False)
    cinta([(0.02 * np.sin(a), -0.02 * np.cos(a), 0) for a in np.linspace(0, 2 * np.pi, 13)], [0.02] * 13, True)
    for nom, sel, mt in (('lazo_granate', False, _mat('lazo_granate', color=(0.40, 0.08, 0.15), rough=0.5)), ('lazo_oro', True, _mat('lazo_oro', color=(0.83, 0.62, 0.17), rough=0.5))):
        fs = [q for q, o_ in LF if o_ == sel]; fs = fs + [q[::-1] for q in fs]; nl = len(LP)   # (por las dos caras)
        fs = [q if i < len(fs) // 2 else tuple(a + nl for a in q) for i, q in enumerate(fs)]; pon(nom, LP + LP, fs, [wh] * (2 * nl), None, mt)
    # fuera la piel que queda tapada (con margen)
    import bmesh
    tapa = f > 0.012; bm = bmesh.new(); bm.from_mesh(body.data)
    quita = [q for q in bm.faces if all(v.index < n and tapa[v.index] for v in q.verts)]
    print('UNIFORME: %d caras de tela; %d de piel tapadas, fuera' % (len(F), len(quita))); bmesh.ops.delete(bm, geom=quita, context='FACES_ONLY'); bm.to_mesh(body.data); bm.free()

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
    print('COLOR', obj.name, '->', img.name, '%d%% de la textura' % (100 * m.mean()))
    save_pixels(img, arr, 'cloth_' + CUR + '_' + ''.join(ch if ch.isalnum() else '_' for ch in img.name))   # un archivo por imagen

def tint_hair(obj, color, rango=(0.45, 1.9)):
    img = img_of(obj)
    if img is None: return
    if img.size[0] > 1024: img.scale(1024, 1024)
    arr = pixels(img)
    luma = (arr[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
    lo, hi = np.percentile(luma, 5), np.percentile(luma, 95)
    t = np.clip((luma - lo) / max(hi - lo, 1e-3), 0, 1)          # conserva mechones y brillos
    arr[..., :3] = np.clip(np.array(color, np.float32) * (rango[0] + rango[1] * t), 0, 1)   # rango: poco contraste para canas plateadas
    save_pixels(img, arr, 'hair_' + CUR)

def make_fluff(body, rig, spec):
    """Pelo de Pilar como en sus fotos, todo generado (sin el pelo de MakeHuman, que con la cabeza ajustada quedaba como un
    casco suelto): melena corta, canosa y ahuecada, peinada desde la raya (a su izquierda) hacia su derecha, con la frente
    despejada y las orejas tapadas hasta la mitad. Tres capas con la misma textura (_hair_atlas), como el de Germán:
    - mechones: cada uno, dos tarjetas cruzadas que nacen del cuero cabelludo, suben hasta la superficie del peinado
      (volume: metros sobre la piel arriba, a los lados y detrás; menos junto a la línea del pelo) y siguen por ella: a un
      lado y a otro de la raya (part: metros a su izquierda del centro) y, a los lados y detrás, hacia abajo, sin pasar de
      side_end metros bajo los ojos ni de la nuca. Largo (length): arriba, a los lados y detrás. Arriba las canas son
      claras; a los lados y detrás, más oscuras (dark: probabilidad de mechón oscuro arriba y abajo);
    - pelos sueltos: tarjetas finas que se salen del peinado (wisps);
    - relleno: mechones cortos a media altura, para que entre los de arriba no se vea el cuero cabelludo.
    Dónde nace: front (sobre los ojos, por delante), temple y temple_drop (hasta dónde y cuánto baja en la sien), la
    patilla hasta media oreja, por detrás de la oreja y nape (bajo la oreja, en la nuca). Cada tarjeta va por las dos
    caras, con las normales desde el centro del cráneo (la luz de un volumen). Todo va pesado al hueso de la cabeza."""
    from mathutils import Vector
    from mathutils.kdtree import KDTree
    h = _head(body)
    V, C0, eye_z, ear_top = h.V, h.C0, h.eye_z, h.ear_top
    E = V[h.in_ears]; ear_bot = E[:, 2].min(); ear_mid = (ear_top + ear_bot) / 2
    rng = np.random.default_rng(spec.get('seed', 11))
    sst = lambda a, b, x: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
    up = np.array([0, 0, 1.0]); back = np.array([0, 1.0, 0]); down = -up
    unit = lambda v: v / np.linalg.norm(v)
    # superficie de la cabeza (sin orejas): puntos al azar por área
    T = []
    for pl in h.polys:
        for k in range(1, len(pl) - 1): T.append((pl[0], pl[k], pl[k + 1]))
    T = np.array(T)
    cen = V[T].mean(1)
    T = T[(cen[:, 2] > ear_bot - 0.045) & ~h.in_ears[T].any(1) & (np.abs(cen[:, 0]) < 0.12)]
    A = V[T]
    cr = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); area = 0.5 * np.linalg.norm(cr, axis=1)
    nrm = cr / np.maximum(2 * area, 1e-12)[:, None]
    nrm[((A.mean(1) - C0) * nrm).sum(1) < 0] *= -1
    M = 60000
    pick = rng.choice(len(T), M, p=area / area.sum())
    r1 = np.sqrt(rng.random(M)); r2 = rng.random(M)
    Pa = A[pick, 0] * (1 - r1)[:, None] + A[pick, 1] * (r1 * (1 - r2))[:, None] + A[pick, 2] * (r1 * r2)[:, None]
    Na = nrm[pick]
    d = Pa - C0; aph = np.abs(np.arctan2(d[:, 0], -d[:, 1])); z = Pa[:, 2]     # 0 delante, π detrás
    # dónde nace el pelo: por encima de esta línea (frente, sien, patilla, detrás de la oreja, nuca)
    zf = eye_z + spec.get('front', 0.056); nape = ear_bot - spec.get('nape', 0.012)
    Ed = E - C0; ae = np.abs(np.arctan2(Ed[:, 0], -Ed[:, 1])); a_ef, a_eb = ae.min(), ae.max()
    la = [0.0, 0.5, spec.get('temple', 0.95), a_ef - 0.1, a_ef, a_eb, a_eb + 0.25, np.pi]
    lz = [zf, zf - 0.003, zf - spec.get('temple_drop', 0.02), ear_top + 0.004, ear_mid, ear_bot + 0.004, nape + 0.006, nape]
    linea = lambda a: np.interp(a, la, lz)
    zl = linea(aph)
    kd_e = KDTree(len(E))
    for i, q in enumerate(E): kd_e.insert(tuple(q), i)
    kd_e.balance()
    clear = np.array([kd_e.find(tuple(q))[2] > 0.005 for q in Pa])
    w_root = sst(zl, zl + 0.008, z) * clear
    borde = sst(zl, zl + 0.04, z)                                             # 0 en la línea del pelo, 1 a 4 cm de ella

    col = spec.get('color', (0.72, 0.72, 0.73))
    # (de los 8 mechones de la textura, 5 claros y 3 más oscuros: estos, para el relleno y para los lados y la nuca)
    atlas, (su0, sw, snv), (fu0, fw, fnv) = _hair_atlas(col, mezcla=[spec.get('mix', (0.5, 0.35))] * 5 + [spec.get('mix_under', (0.15, 0.45))] * 3,
                                           punta=spec.get('tips', 0.25), base=0.2, corto=(0.25, 0.45))
    cards = _Cards(rng, C0)
    en_oreja = [bool(h.in_ears[list(pl)].any()) for pl in h.polys]

    def sobre(Q, c):                              # a c metros de la piel, en el punto más cercano a Q (en la oreja, hacia el lado: el pelo la tapa por fuera)
        loc, nr_, fi, _ = h.tree.find_nearest(Vector(Q))
        S_ = np.array(loc)
        return S_ + (np.array([np.sign(S_[0]), 0.0, 0.0]) if en_oreja[fi] else np.array(nr_)) * c

    xp = spec.get('part', 0.045)
    def flujo(p_, n_):                            # hacia dónde cae el pelo: a cada lado de la raya (en ella, hacia atrás); a los lados y detrás, hacia abajo
        sx = np.tanh((p_[0] - xp) / 0.012); atras = float(sst(0.2, 0.8, n_ @ back))
        if spec.get('comb_over'): sx = -1 + (sx + 1) * float(sst(0.25, 0.65, n_[0]))       # comb_over: arriba, todo hacia su derecha; solo en su lado izquierdo, hacia abajo
        cu = spec.get('comb_up', 0.0) * float(sst(0.0, 0.25, n_[0])) * (1 - sx) / 2 * (1 - atras)   # comb_up: en su lado izquierdo, antes de la raya, el pelo sube sin que la gravedad lo frene (si no, remolino)
        g = np.array([sx, 0, 0]) * (1 - 0.75 * atras) + down * (0.55 + 0.6 * atras) * (1 - cu) + back * (0.2 + spec.get('part_back', 0.5) * (1 - abs(sx))) * (1 - atras)   # (part_back: en la raya, hacia atrás)
        return unit(g - n_ * (n_ @ g))

    def columna(u0, w, v):
        a, b = u0 + v * w, u0 + (v + 1) * w
        return (a, b) if rng.random() < 0.5 else (b, a)

    Vt, Vs, Vb = spec.get('volume', (0.04, 0.03, 0.026))
    def alto(q):                                  # altura del peinado sobre la piel en ese punto
        dq = q - C0; a = abs(np.arctan2(dq[0], -dq[1]))
        lat = Vs + (Vb - Vs) * sst(1.6, 2.6, a)
        v = lat + (Vt - lat) * sst(eye_z + 0.03, eye_z + 0.085, q[2])
        e = sst(linea(a) - 0.005, linea(a) + 0.03, q[2])                      # junto a la línea del pelo, menos (salvo a los lados: tapa las orejas)
        v = v * (1 - spec.get('part_flat', 0.0) * np.exp(-((q[0] - xp) / spec.get('part_w', 0.03)) ** 2) * sst(eye_z + 0.04, eye_z + 0.07, q[2]))   # part_flat: la raya, hundida
        return float(v * max(0.3 + 0.7 * e, 0.6 * sst(0.9, 1.3, a) * sst(2.4, 2.0, a)))

    Lt, Ls, Lb = spec.get('length', (0.08, 0.06, 0.035)); Wd = spec.get('width', 0.018); mess = spec.get('mess', 0.25); NSg = int(spec.get('segments', 5))
    z_lado = eye_z - spec.get('side_end', 0.03); osc = spec.get('dark', (0.12, 0.55)); k_tip = spec.get('tip', (0.5, 0.95))
    tops = _thin(Pa, w_root, spec.get('spacing', 0.008), 0.6, rng); zmax = -9.0; xmax = 0.0
    for i in tops:                                                    # mechones
        p_, n_ = Pa[i], Na[i]
        arriba = float(sst(eye_z + 0.03, eye_z + 0.085, p_[2]))
        tb = flujo(p_, n_); ang = rng.normal(0, mess * (1 - 0.3 * arriba)); lat = np.cross(n_, tb)
        tb = unit(tb * np.cos(ang) + lat * np.sin(ang)); lat = np.cross(n_, tb)
        Ll = Ls + (Lb - Ls) * sst(1.9, 2.7, aph[i])
        L = (Ll + (Lt - Ll) * arriba) * (0.45 + 0.55 * borde[i]) * rng.uniform(0.8, 1.15)
        z_fin = z_lado + (nape - 0.008 - z_lado) * float(sst(a_eb, a_eb + 0.5, aph[i]))     # a los lados y detrás, las puntas no pasan de aquí
        if aph[i] > 0.9: L = float(np.clip((p_[2] - z_fin) / max(-tb[2], 0.35), 0.018, L))
        elif spec.get('front_clip') and tb[2] < -0.05:                       # front_clip: por delante, las puntas no bajan de la línea del pelo (borde limpio)
            L = float(np.clip((p_[2] - (linea(aph[i]) + spec['front_clip'])) / -tb[2], 0.02, L))
        k1, k2 = rng.uniform(*spec.get('mid', (0.75, 1.15))), rng.uniform(*k_tip)          # (mid y tip: a qué parte del volumen llegan el medio y la punta)
        P0 = p_ - n_ * spec.get('root_in', 0.004)                            # (root_in: cuánto entra la raíz en la piel)
        Q1 = P0 + tb * L * 0.45; Mm = sobre(Q1, alto(Q1) * k1)                 # a media altura ya está en la superficie del peinado
        Q2 = P0 + tb * L; P2 = sobre(Q2, max(alto(Q2) * k2, 0.005))
        P1 = 2 * Mm - 0.5 * (P0 + P2)
        ew = spec.get('edge_w', 1.0)                                          # edge_w: ancho de los mechones en la línea del pelo (el borde, menos dentado)
        wd = Wd * rng.uniform(0.8, 1.25) * (ew + (1 - ew) * borde[i]); tw = rng.normal(0, 0.3)
        v = int(rng.integers(5)) if rng.random() > osc[1] + (osc[0] - osc[1]) * arriba else 5 + int(rng.integers(3))
        cards.tuft(P0, P1, P2, wd, 1, NSg, *columna(su0, sw, v), tw, spec.get('taper', 0.35), e0=lat)
        cards.tuft(P0, P1, P2, wd * spec.get('fin', 0.6), 1, NSg, *columna(su0, sw, v if v >= 5 else int(rng.integers(5))), tw, 0.25, e0=n_)   # (fin: la tarjeta de canto)
        zmax = max(zmax, Mm[2], P2[2]); xmax = max(xmax, abs(Mm[0]), abs(P2[0]))
    n_sueltos = 0
    for i in tops:                                                    # pelos sueltos: finos, se salen del peinado
        if rng.random() > spec.get('wisps', 0.06): continue
        p_, n_ = Pa[i], Na[i]; tb = flujo(p_, n_)
        a = unit(n_ * 0.7 + up * 0.2 + tb * 0.5 + rng.normal(0, 0.25, 3))
        L = alto(p_) + rng.uniform(0.01, 0.022); P0 = p_ - n_ * 0.003
        cards.tuft(P0, P0 + a * L * 0.55, P0 + unit(a + tb * 0.6 + rng.normal(0, 0.2, 3)) * L, rng.uniform(0.004, 0.007), 2, 4, *columna(su0, sw, int(rng.integers(5))), rng.normal(0, 0.4), 0.3)
        n_sueltos += 1
    fills = _thin(Pa, np.clip(w_root * 1.3, 0, 1), spec.get('fill_spacing', 0.0075), 0.8, rng)
    for i in fills:                                                   # relleno, por debajo (a media altura del peinado)
        p_, n_ = Pa[i], Na[i]
        tb = flujo(p_, n_); ang = rng.normal(0, mess * 0.7); lat = np.cross(n_, tb)
        tb = unit(tb * np.cos(ang) + lat * np.sin(ang)); lat = np.cross(n_, tb)
        L = rng.uniform(0.026, 0.038) * (0.5 + 0.5 * borde[i])
        P0 = p_ - n_ * 0.003
        Q1 = P0 + tb * L * 0.5; Mm = sobre(Q1, alto(Q1) * rng.uniform(0.4, 0.6) + 0.002); Q2 = P0 + tb * L; P2 = sobre(Q2, alto(Q2) * rng.uniform(0.3, 0.5) + 0.002)
        claro = rng.random() < 0.5 * float(sst(eye_z + 0.03, eye_z + 0.085, p_[2]))       # (arriba, la mitad del relleno también es claro)
        cards.tuft(P0, 2 * Mm - 0.5 * (P0 + P2), P2, Wd * rng.uniform(1.0, 1.4), 1, 4, *columna(su0, sw, int(rng.integers(5)) if claro else 5 + int(rng.integers(3))), rng.normal(0, 0.2), 0.4, e0=lat)
    if spec.get('edge'):                                              # edge: una tira de pelo corto tumbado a lo largo de la línea del pelo de la frente y las sienes (el borde, sin dientes)
        cerca = ((z >= zl) & (z < zl + 0.006) & (aph < spec.get('edge_a', 1.3)) & clear).astype(float)
        for i in _thin(Pa, cerca, spec.get('edge_spacing', 0.005), 1, rng):
            p_, n_ = Pa[i], Na[i]
            su = unit(up - n_ * (n_ @ up)); tb = unit(su + 0.5 * flujo(p_, n_)); lat = np.cross(n_, tb)
            L = rng.uniform(0.012, 0.02); P0 = p_ - n_ * 0.001 - tb * 0.002
            Mm = sobre(P0 + tb * L * 0.5, 0.003); P2 = sobre(P0 + tb * L, 0.005)
            cards.tuft(P0, 2 * Mm - 0.5 * (P0 + P2), P2, spec['edge'] * rng.uniform(0.9, 1.1), 1, 3, *columna(fu0, fw, int(rng.integers(fnv))), 0.0, 1.0, e0=lat)
    obj = cards.build('pelo_melena', atlas, rig, rough=0.6)
    print('PELO: %d mechones, %d pelos sueltos y %d de relleno; %d caras; nace a %.1f cm sobre los ojos; sube %.1f cm sobre lo alto de la cabeza; ancho %.1f cm (la cabeza, %.1f)'
          % (len(tops), n_sueltos, len(fills), len(obj.data.polygons), (zf - eye_z) * 100, (zmax - V[h.in_body, 2].max()) * 100, xmax * 200,
             np.abs(V[h.in_body & ~h.in_ears & (V[:, 2] > eye_z)][:, 0]).max() * 200))


# ---------------------------------------------------------------- gestos: parpadeo, sonrisa, boca, cejas
# Las «unidades de expresión» de MakeHuman (las mueve cada músculo de la cara: vienen con MPFB, hechas a mano sobre su malla)
# se añaden al .glb ya exportado como formas («morph targets») que el juego mezcla: parpadea, sonríe, abre la boca, sube o
# frunce las cejas. La exportación no cambia (Blender no exporta formas si aplica modificadores, y aquí los aplica): las
# formas se inyectan después, casando cada vértice del .glb con el de Blender por su posición. Lo que va pegado a la cara
# (pestañas, cejas, barba por capas, dientes) lleva las mismas formas, tomadas de la piel que tiene más cerca.
# Para no generarlas: NOGESTOS=1.
EXPR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(sys.modules[HumanService.__module__].__file__))), 'data', 'targets', 'expression', 'units', 'caucasian')
GESTOS = {                                            # forma del juego: unidades de MakeHuman que la componen
    'blink': ('eye-left-closure', 'eye-right-closure'),       # (cada ojo se calibra: en 1, cerrado justo; ver _cierre)
    'slit': ('eye-left-slit', 'eye-right-slit'), 'wide': ('eye-left-opened-up', 'eye-right-opened-up'),
    'smile': ('mouth-corner-puller',), 'open': ('mouth-open',), 'down': ('mouth-depression',),
    'upper': ('mouth-upward-retraction',),                    # (el labio de arriba sube: la sonrisa enseña los dientes de arriba)
    'browUp': ('eyebrows-left-up', 'eyebrows-right-up'), 'browIn': ('eyebrows-left-inner-up', 'eyebrows-right-inner-up'),
    'browDown': ('eyebrows-left-down', 'eyebrows-right-down'),
}
def _unidad(name, n, scale=0.1):                      # el .target: «vértice dx dy dz» en decímetros y con los ejes de MakeHuman
    import gzip
    d = np.zeros((n, 3), np.float32)
    with gzip.open(os.path.join(EXPR, name + '.target.gz'), 'rt') as f:
        for l in f:
            q = l.split()
            if len(q) == 4 and q[0].isdigit() and int(q[0]) < n: d[int(q[0])] = (float(q[1]) * scale, -float(q[3]) * scale, float(q[2]) * scale)
    return d
def _mezcla(obj):                                     # los vértices del objeto con sus formas ya mezcladas, en el mundo: lo que se exporta
    me = obj.data; co = np.empty(len(me.vertices) * 3, np.float32)
    if me.shape_keys:
        sk = obj.shape_key_add(name='_mezcla', from_mix=True); sk.data.foreach_get('co', co); obj.shape_key_remove(sk)
    else: me.vertices.foreach_get('co', co)
    M = np.array(obj.matrix_world, np.float32)
    return co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
def _cierre(P, base, d):
    """Cuánto hay que aplicar el cierre de un ojo para que quede cerrado justo. La forma de MakeHuman cierra el ojo de su
    malla de serie; con los ojos de cada uno (más abiertos o entornados, según sus fotos) se quedaría corta o se pasaría
    (el párpado de arriba atravesando el de abajo). Se mide con los vértices que más bajan: cuánto les falta hasta el
    vértice del párpado de abajo con el que se juntan en la malla de serie."""
    mag = np.linalg.norm(d, axis=1); mv = np.where(mag > 1e-5)[0]; top = mag.max()
    up = mv[d[mv, 2] < -0.35 * top]; lo = mv[d[mv, 2] > -0.05 * top]
    if not len(up) or not len(lo): return 1.0
    cerrado = base + d; w = []
    for i in up[np.argsort(-mag[up])[:max(6, len(up) // 3)]]:
        j = lo[np.argmin(np.linalg.norm(cerrado[lo] - cerrado[i], axis=1))]
        if d[j, 2] - d[i, 2] > 1e-4: w.append((P[i, 2] - P[j, 2]) / (d[j, 2] - d[i, 2]))
    return float(np.clip(np.median(w), 0.2, 1.6)) if w else 1.0
def gestos_de(body):
    """Las formas de GESTOS sobre la malla entera del cuerpo (con sus vértices de ayuda: dientes, pestañas…): {nombre: (n, 3)}."""
    n = len(body.data.vertices); P = _mezcla(body)
    base = np.empty(n * 3, np.float32); body.data.shape_keys.key_blocks[0].data.foreach_get('co', base); base = base.reshape(-1, 3)
    R = np.array(body.matrix_world, np.float32)[:3, :3]
    out = {}
    for name, units in GESTOS.items():
        tot = np.zeros((n, 3), np.float32)
        for u in units:
            du = _unidad(u, n)
            k = _cierre(P, base, du) if name == 'blink' else 1.0
            if name == 'blink': print('GESTOS: %s se cierra con %.2f' % (u, k))
            tot += du * k
        out[name] = tot @ R.T
    return P, out
def gestos_al_glb(path, body, P, G, pegados):
    """Inyecta las formas en el .glb: en el cuerpo y en los objetos pegados a la cara (cada vértice toma el movimiento de
    los 4 vértices del cuerpo que tiene más cerca)."""
    import json, struct
    from mathutils.kdtree import KDTree
    def arbol(Q):
        kd = KDTree(len(Q))
        for i, q in enumerate(Q): kd.insert(q, i)
        kd.balance(); return kd
    # (la malla de MakeHuman: los 13380 primeros vértices son la piel; el resto, ayudas —dientes, pestañas, pelo, ropa—. Los
    # dientes siguen a las ayudas (la mandíbula), no a los labios; la barba y las cejas, a la piel; las pestañas, a lo que toque)
    PIEL = 13380; todos = np.arange(len(P))
    items = [(body.name, P, G)]
    for o in pegados:
        nm = o.name.lower(); sel = todos[PIEL:] if 'teeth' in nm else todos if 'eyelash' in nm else todos[:PIEL]
        kd_body = arbol(P[sel])
        Q = _mezcla(o); idx = np.zeros((len(Q), 4), np.int64); w = np.zeros((len(Q), 4), np.float32)
        for a, q in enumerate(Q):
            for b_, (_, i, dist) in enumerate(kd_body.find_n(q, 4)): idx[a, b_] = sel[i]; w[a, b_] = 1.0 / (dist * dist + 1e-9)
        w /= w.sum(1, keepdims=True)
        items.append((o.name, Q, {k: (v[idx] * w[..., None]).sum(1) for k, v in G.items()}))
    raw = open(path, 'rb').read(); jl = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + jl])
    bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]; binb = bytearray(raw[28 + jl:28 + jl + bl])
    for name, Q, D in items:
        node = next((nd for nd in j['nodes'] if nd.get('name') == name and 'mesh' in nd), None)
        if node is None: print('GESTOS: no está en el .glb:', name); continue
        mesh = j['meshes'][node['mesh']]; kd = arbol(Q)
        usados = [k for k in GESTOS if np.abs(D[k]).max() > 1e-4]      # (solo las formas que mueven algo de este objeto)
        if not usados: continue
        peor = 0.0
        for prim in mesh['primitives']:
            acc = j['accessors'][prim['attributes']['POSITION']]; bv = j['bufferViews'][acc['bufferView']]
            assert bv.get('byteStride', 12) == 12 and acc['componentType'] == 5126
            off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
            pos = np.frombuffer(bytes(binb[off:off + acc['count'] * 12]), '<f4').reshape(-1, 3)
            idx = np.zeros(len(pos), np.int64)
            for a, q in enumerate(pos):                               # glTF (x, y, z) = Blender (x, z, -y)
                _, i, dist = kd.find((q[0], -q[2], q[1])); idx[a] = i; peor = max(peor, dist)
            prim['targets'] = []
            for k in usados:
                dg = D[k][idx]; dg = np.ascontiguousarray(np.stack([dg[:, 0], dg[:, 2], -dg[:, 1]], 1), '<f4')
                while len(binb) % 4: binb.append(0)
                j['bufferViews'].append(dict(buffer=0, byteOffset=len(binb), byteLength=dg.nbytes, target=34962)); binb += dg.tobytes()
                j['accessors'].append(dict(bufferView=len(j['bufferViews']) - 1, componentType=5126, count=len(dg), type='VEC3',
                                           min=[float(x) for x in dg.min(0)], max=[float(x) for x in dg.max(0)]))
                prim['targets'].append(dict(POSITION=len(j['accessors']) - 1))
        mesh['weights'] = [0.0] * len(usados); mesh.setdefault('extras', {})['targetNames'] = usados
        print('GESTOS: %s: %s (los vértices casan a %.4f mm)' % (name, ', '.join('%s %.1f mm' % (k, np.abs(D[k]).max() * 1000) for k in usados), peor * 1000))
        assert peor < 2e-4, 'los vértices del .glb no casan con los de Blender'
    while len(binb) % 4: binb.append(0)
    j['buffers'][0]['byteLength'] = len(binb)
    js = json.dumps(j, separators=(',', ':')).encode('utf-8'); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack('<I', len(js)) + b'JSON' + js); f.write(struct.pack('<I', len(binb)) + b'BIN\0' + bytes(binb))


# ---------------------------------------------------------------- la cara, con más detalle
# En la textura de la piel (2048 px) la cara ocupa un recuadro de 410 × 614: de cerca se veía blanda. El modelo lleva además
# una textura solo de la cara al doble de resolución: el mismo recuadro ampliado (bicúbico), enfocado (el detalle fino y el
# medio, realzados) y con un grano fino de piel. No añade nada que no esté en las fotos, salvo el grano. Va en el .glb como
# textura «emisiva» de la piel (sin emisión: es solo el hueco donde guardarla); el juego la saca de ahí y la usa dentro del
# recuadro (faceDetail en characters.js). Para no generarla: NOCARA=1.
CARA = (0.78, 0.36, 0.2, 0.3)                         # x, y (desde arriba), ancho y alto del recuadro: igual que FACE en characters.js
def _doble(a, axis):                                  # al doble, bicúbico (Catmull-Rom)
    a = np.moveaxis(a, axis, 0); m = a.shape[0]
    q = np.concatenate([a[:1], a[:1], a, a[-1:], a[-1:]], 0); w = (-0.0703125, 0.8671875, 0.2265625, -0.0234375)
    out = np.empty((2 * m,) + a.shape[1:], np.float32)
    out[0::2] = sum(w[3 - j] * q[j:j + m] for j in range(4)); out[1::2] = sum(w[j] * q[j + 1:j + 1 + m] for j in range(4))
    return np.moveaxis(out, 0, axis)
def _gauss(a, sig):
    r = int(sig * 3 + 0.5); k = np.exp(-0.5 * (np.arange(-r, r + 1) / sig) ** 2); k /= k.sum()
    for ax in (0, 1):
        q = np.pad(a, [(r, r) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge'); m = a.shape[ax]
        a = sum(float(w) * np.take(q, np.arange(j, j + m), axis=ax) for j, w in enumerate(k))
    return a.astype(np.float32)
def cara_detalle(body):
    im = img_of(body)
    if im is None: return None
    a = pixels(im)[..., :3]; H, W = a.shape[:2]
    x0 = int(round(CARA[0] * W)); x1 = x0 + int(round(CARA[2] * W)); y0 = int(round(CARA[1] * H)); y1 = y0 + int(round(CARA[3] * H))
    f = _doble(_doble(a[H - y1:H - y0, x0:x1].astype(np.float32), 0), 1)     # (las filas de Blender van de abajo arriba)
    b1 = _gauss(f, 1.4); b2 = _gauss(f, 5.0)
    f = f + 0.85 * (f - b1) + 0.3 * (b1 - b2)
    g = _gauss(np.random.default_rng(11).normal(0, 1, f.shape[:2]).astype(np.float32), 0.8); g /= g.std()
    f = np.clip(f * (1 + 0.022 * g[..., None]), 0, 1)
    out = bpy.data.images.new('cara_' + CUR, f.shape[1], f.shape[0], alpha=False); out.colorspace_settings.name = im.colorspace_settings.name
    out.pixels.foreach_set(np.concatenate([f, np.ones(f.shape[:2] + (1,), np.float32)], -1).ravel())
    path = os.path.join(TMP, 'cara_' + CUR + '.webp'); out.filepath_raw = path; out.file_format = 'WEBP'; out.save(quality=90)
    print('CARA: %d × %d px, %d KB' % (f.shape[1], f.shape[0], os.path.getsize(path) // 1024))
    return open(path, 'rb').read()
def cara_al_glb(path, body, data):
    import json, struct
    raw = open(path, 'rb').read(); jl = struct.unpack('<I', raw[12:16])[0]; j = json.loads(raw[20:20 + jl])
    bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]; binb = bytearray(raw[28 + jl:28 + jl + bl])
    node = next(nd for nd in j['nodes'] if nd.get('name') == body.name and 'mesh' in nd)
    mat = j['materials'][j['meshes'][node['mesh']]['primitives'][0]['material']]
    while len(binb) % 4: binb.append(0)
    j['bufferViews'].append(dict(buffer=0, byteOffset=len(binb), byteLength=len(data))); binb += data
    j['images'].append(dict(bufferView=len(j['bufferViews']) - 1, mimeType='image/webp', name='cara_' + CUR))
    t = json.loads(json.dumps(j['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]))   # (como la de la piel: mismo muestreo)
    if 'EXT_texture_webp' in t.get('extensions', {}): t['extensions']['EXT_texture_webp']['source'] = len(j['images']) - 1
    else: t['source'] = len(j['images']) - 1
    j['textures'].append(t); mat['emissiveTexture'] = dict(index=len(j['textures']) - 1)
    while len(binb) % 4: binb.append(0)
    j['buffers'][0]['byteLength'] = len(binb)
    js = json.dumps(j, separators=(',', ':')).encode('utf-8'); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack('<I', len(js)) + b'JSON' + js); f.write(struct.pack('<I', len(binb)) + b'BIN\0' + bytes(binb))


for CUR in (WHICH or list(C)):
    d = C[CUR]
    clear()
    use_photo = d.get('photo') and os.path.exists(os.path.join(ROOT, d['photo'])) and not os.environ.get('NOPHOTO') and not os.environ.get('JFACE_DUMP')
    info = HumanService._create_default_human_info_dict()
    ph = info['phenotype']; ph.update(d['ph'])
    ph['race'] = dict(african=0.0, asian=0.0, caucasian=0.0); ph['race'][d['race']] = 1.0
    # (con foto, las cejas son las suyas: van en la textura; con gafas, la foto no llega a las cejas y van las de MakeHuman)
    info.update(rig='game_engine', eyes='high-poly/high-poly.mhclo', eyebrows='' if use_photo and not d.get('mh_brows') else d['brows'], eyelashes=d['lashes'],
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
        if im is None:                                            # (img_of no encuentra la textura de los ojos de MakeHuman -va a diffuseIntensity, no a
            # Base Color-: se busca por el nombre del nodo. Hasta el 04-12-2026 no se encontraba y eyes no hacía nada: todos
            # llevaban la textura rojiza de serie)
            im = next((n.image for s in eo.material_slots if s.material and s.material.use_nodes for n in s.material.node_tree.nodes
                       if n.type == 'TEX_IMAGE' and n.name == d.get('eye_node', 'diffuseTexture') and n.image), None)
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
        if h: tint_hair(h, d['hair_tint'], d.get('hair_range', (0.45, 1.9)))
    if d.get('pants'):                                           # pantalón de otro color (los de MakeHuman son vaqueros)
        hip = (rig.matrix_world @ rig.data.bones['pelvis'].head_local)[2]
        o = next(o for o in bpy.data.objects if 'suit' in o.name.lower())
        recolor_obj(o, lambda c: c[2] < hip + 0.12, d['pants']['color'], flat=d['pants'].get('flat', True))
    if d.get('shoes_tint'):
        o = next((o for o in bpy.data.objects if 'shoes' in o.name.lower()), None)
        if o: recolor_obj(o, lambda c: True, d['shoes_tint'])
    if d.get('teeth_dark'):                                       # dientes en sombra: entre labios casi cerrados no se ven blancos
        o = next((o for o in bpy.data.objects if 'teeth' in o.name.lower()), None)
        im = img_of(o) if o else None
        if im is None and o:                # (como en los ojos: img_of tampoco encuentra la de los dientes)
            im = next((n.image for s in o.material_slots if s.material and s.material.use_nodes for n in s.material.node_tree.nodes
                       if n.type == 'TEX_IMAGE' and n.name == d.get('eye_node', 'diffuseTexture') and n.image), None)
        if im is not None:
            arr = pixels(im); arr[..., :3] *= d['teeth_dark']; save_pixels(im, arr, 'teeth_' + CUR)
    if d.get('teeth_back'):                                       # dientes más adentro, en metros (Elio: con la boca cerrada asomaban entre los labios)
        from mathutils import Matrix, Vector
        o = next((o for o in bpy.data.objects if 'teeth' in o.name.lower()), None)
        if o:
            y0 = min((o.matrix_world @ v.co).y for v in o.data.vertices)
            o.data.transform(Matrix.Translation(o.matrix_world.inverted().to_3x3() @ Vector((0.0, d['teeth_back'], 0.0))), shape_keys=True)
            print('DIENTES: %.1f mm más adentro (delante, de y %.4f a %.4f)' % (d['teeth_back'] * 1000, y0, min((o.matrix_world @ v.co).y for v in o.data.vertices)))
    if d.get('bandana'): make_bandana(body, rig, d['bandana'])
    if d.get('cap'): make_cap(body, rig, d['cap'])
    if d.get('cap') and d.get('cap_hair'): make_cap_hair(body, rig, d['cap_hair'], d['cap'])   # pelo que asoma bajo la gorra (Elio)
    if d.get('flatcap'): make_flatcap(body, rig, d['flatcap'])
    if d.get('beard') and use_photo: make_beard(body, rig, d['beard'])
    if d.get('quiff'): make_quiff(body, rig, d['quiff'])
    if d.get('fluff'): make_fluff(body, rig, d['fluff'])       # melena corta generada (Pilar)
    if d.get('glasses'): make_glasses(body, rig, d['glasses'])
    if d.get('uniforme'): make_uniform(body, rig, d['uniforme'])
    elif not os.environ.get('NOHOODIE'): make_hoodie(body, rig, dict(HOODIE, **d.get('hoodie', {})))      # hoodie: ajustes propios del jugador
    path = os.path.join(OUT, CUR + '.glb')
    gestos = None if os.environ.get('NOGESTOS') else gestos_de(body)
    cara = None if os.environ.get('NOCARA') else cara_detalle(body)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_apply=True, export_skins=True,
                              export_animations=False, export_morph=False, export_image_format='WEBP', export_image_quality=82,
                              export_yup=True, export_cameras=False, export_lights=False)
    if gestos:
        pegados = [o for o in bpy.data.objects if o.type == 'MESH' and o is not body and
                   (any(t in o.name.lower() for t in ('eyelash', 'eyebrow', 'teeth')) or o.name.startswith('barba'))]
        gestos_al_glb(path, body, gestos[0], gestos[1], pegados)
    if cara: cara_al_glb(path, body, cara)
    print('EXPORTADO', path, os.path.getsize(path) // 1024, 'KB')
