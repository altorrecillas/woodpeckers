/* ============================================================
   HAMBURGUESAS ILUSTRADAS — Woodpecker's
   Dibuja en un <svg> la hamburguesa de un número con los
   ingredientes que lleva en la carta. Tres formas de usarla:

     WPBurger.build(svg, '11')                      tique: se monta capa a capa, con los nombres al lado
     WPBurger.build(svg, '11', { mode: 'mini' })    ficha de la carta: solo la hamburguesa, se monta sola
     WPBurger.build(svg, '11', { mode: 'feature' }) destacada: grande y cerrada; se «abre» en el aire y
                                                    nombra cada ingrediente (variable CSS --x de 0 a 1)
     WPBurger.scrub(svgs)                           abre las destacadas al pasar por el centro de la pantalla

   Si cambia una hamburguesa en la carta, cambia aquí su receta.
============================================================ */
(function () {
  'use strict';
  const LANG = (document.documentElement.lang || 'es').slice(0, 2) === 'ca' ? 'ca' : 'es';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* nombres de los ingredientes */
  const NAMES = {
    es: { carne: 'Carne o pollo', doble: 'Dos hamburguesas', ternera: 'Ternera 200 g', carneSola: 'Carne', pollo: 'Pollo', queso: 'Queso', cebolla: 'Cebolla', lechuga: 'Lechuga', tomate: 'Tomate',
      beicon: 'Beicon', huevo: 'Huevo', jamon: 'Jamón dulce', lomo: 'Lomo', tortilla: 'Tortilla de patatas', atun: 'Atún', pepinillo: 'Pepinillo', pimiento: 'Pimiento',
      roquefort: 'Roquefort', pina: 'Piña', serrano: 'Jamón serrano', jalapeno: 'Jalapeños', pepper: 'Salsa pepper', picante: 'Picante',
      caramelizada: 'Cebolla caramelizada', cabra: 'Queso de cabra', mayonesa: 'Mayonesa' },
    ca: { carne: 'Carn o pollastre', doble: 'Dues hamburgueses', ternera: 'Vedella 200 g', carneSola: 'Carn', pollo: 'Pollastre', queso: 'Formatge', cebolla: 'Ceba', lechuga: 'Enciam', tomate: 'Tomàquet',
      beicon: 'Bacó', huevo: 'Ou', jamon: 'Pernil dolç', lomo: 'Llom', tortilla: 'Truita de patates', atun: 'Tonyina', pepinillo: 'Cogombret', pimiento: 'Pebrot',
      roquefort: 'Rocafort', pina: 'Pinya', serrano: 'Pernil serrà', jalapeno: 'Jalapenys', pepper: 'Salsa pepper', picante: 'Picant',
      caramelizada: 'Ceba caramel·litzada', cabra: 'Formatge de cabra', mayonesa: 'Maionesa' }
  }[LANG];

  /* recetas, de abajo arriba (el pan y la mayonesa se añaden solos: todas la llevan).
     'carne2' es la primera hamburguesa de las dobles; 'carneSola' y 'pollo', las dos de la mixta. */
  const RECIPES = {
    1: ['carne', 'queso'],
    2: ['carne', 'cebolla'],
    3: ['carne', 'queso', 'cebolla'],
    4: ['carne', 'beicon', 'pepinillo', 'cebolla', 'lechuga'],
    5: ['carne', 'queso', 'cebolla', 'pimiento'],
    6: ['carne', 'queso', 'jamon', 'cebolla', 'tomate', 'lechuga'],
    7: ['carne', 'lomo', 'beicon', 'huevo'],
    8: ['carne', 'queso', 'jamon', 'tortilla', 'lechuga'],
    9: ['carne', 'queso', 'atun', 'cebolla', 'tomate', 'lechuga'],
    10: ['carne2', 'queso', 'doble', 'jamon', 'beicon', 'huevo', 'lechuga'],
    11: ['carne2', 'queso', 'doble', 'lomo', 'jamon', 'beicon', 'tortilla', 'tomate', 'lechuga'],
    15: ['carne', 'roquefort', 'beicon'],
    16: ['ternera', 'beicon', 'huevo'],
    17: ['carne', 'pina', 'pepinillo', 'tomate', 'lechuga'],
    18: ['carne', 'lomo', 'serrano', 'pimiento'],
    19: ['carne', 'queso', 'beicon', 'jalapeno', 'pepper'],
    20: ['carne', 'queso', 'cebolla', 'picante'],
    21: ['carne', 'queso', 'beicon', 'caramelizada'],
    22: ['carne', 'cabra', 'beicon', 'caramelizada'],
    23: ['carneSola', 'pollo', 'beicon', 'huevo']
  };

  /* ---------- dibujo de cada ingrediente ----------
     Cada uno se dibuja con su base en y = 0 y crece hacia arriba (y negativa); x va de -79 a 79.
     h = lo que ocupa en la pila; soft = sombra de contacto más suave (ingredientes finos).
     g('xx') devuelve la referencia a un degradado del propio dibujo; la luz viene de arriba a la izquierda. */
  // línea ondulada de x0 a x1 (en cualquier sentido); con join = true continúa un trazo ya empezado
  const wave = (x0, x1, y, amp, step, join) => {
    const n = Math.max(1, Math.round(Math.abs(x1 - x0) / Math.abs(step))), dx = (x1 - x0) / n;
    let d = join ? '' : 'M' + x0 + ',' + y, up = true;
    for (let k = 0; k < n; k++) { d += ' q' + (dx / 2).toFixed(2) + ',' + (up ? -amp : amp) + ' ' + dx.toFixed(2) + ',0'; up = !up; }
    return d;
  };
  const dots = (pts, r, fill, op) => pts.map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (p[2] || r) + '" fill="' + fill + '"' + (op ? ' opacity="' + op + '"' : '') + '/>').join('');
  const shadeRect = (g, x, y, w, h, rx) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rx + '" fill="' + g('sh') + '"/>';
  const patty = (g, h, grad, rim, speck, gloss) => ({ h,
    svg: '<rect x="-79" y="' + -h + '" width="158" height="' + h + '" rx="9" fill="' + g(grad) + '"/>' +
         '<rect x="-73" y="' + (-h + 1.6) + '" width="146" height="3.4" rx="1.7" fill="' + rim + '" opacity=".9"/>' +
         '<path d="M-64,' + (-h + 7) + ' q10,-2.5 22,0 M-30,' + (-h + 8) + ' q7,-2 15,0" fill="none" stroke="' + gloss + '" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>' +
         dots([[-58, -6], [-41, -11], [-20, -5], [3, -10], [22, -5], [43, -9], [61, -6], [-6, -4], [33, -12 > -h + 5 ? -12 : -7], [-50, -13 > -h + 5 ? -13 : -8]], 1.6, speck, '.75') +
         '<rect x="-74" y="-4.5" width="148" height="4.5" rx="2.2" fill="#000" opacity=".22"/>' + shadeRect(g, -79, -h, 158, h, 9) });
  const ING = {
    bunB: (g) => ({ h: 20, svg: '<path d="M-74,-20 h148 a4,4 0 0 1 4,4 v5 a11,11 0 0 1 -11,11 h-134 a11,11 0 0 1 -11,-11 v-5 a4,4 0 0 1 4,-4z" fill="' + g('bb') + '"/>' +
      '<rect x="-73" y="-19.5" width="146" height="5.5" rx="2.7" fill="#f8d594"/>' + dots([[-52, -17, 0.9], [-30, -16.5, 0.8], [-6, -17.2, 0.9], [20, -16.6, 0.8], [46, -17, 0.9]], 0.9, '#d9a251', '.8') +
      '<path d="M-62,-4.5 h124" stroke="#a96a22" stroke-width="2" stroke-linecap="round" opacity=".45"/>' +
      '<path d="M-74,-20 h148 a4,4 0 0 1 4,4 v5 a11,11 0 0 1 -11,11 h-134 a11,11 0 0 1 -11,-11 v-5 a4,4 0 0 1 4,-4z" fill="' + g('sh') + '"/>' }),
    bunT: (g) => ({ h: 52, svg: '<path d="M-78,0 C-79,-35 -47,-53 0,-53 C47,-53 79,-35 78,0 Z" fill="' + g('bt') + '"/>' +
      '<path d="M-78,0 C-78,-4 -76,-8 -74,-11 H74 C76,-8 78,-4 78,0 Z" fill="#8a4a12" opacity=".2"/>' +
      '<path d="M-78,0 C-79,-35 -47,-53 0,-53 C47,-53 79,-35 78,0 Z" fill="' + g('sh') + '"/>' +
      '<ellipse cx="-27" cy="-36" rx="29" ry="8.5" fill="#fff" opacity=".24" transform="rotate(-13 -27 -36)"/><ellipse cx="-44" cy="-25" rx="9" ry="3.2" fill="#fff" opacity=".2" transform="rotate(-32 -44 -25)"/>' +
      [[-40, -21, -20], [-17, -35, 10], [9, -31, -25], [31, -39, 15], [45, -21, -10], [-55, -9, 20], [-3, -17, 5], [23, -12, -15], [57, -8, 25], [-28, -8, -5], [-2, -44, 0], [40, -31, 30]].map(s =>
        '<ellipse cx="' + (s[0] + 0.8) + '" cy="' + (s[1] + 1.1) + '" rx="3.7" ry="2" fill="#7a3f0c" opacity=".3" transform="rotate(' + s[2] + ' ' + s[0] + ' ' + s[1] + ')"/>' +
        '<ellipse cx="' + s[0] + '" cy="' + s[1] + '" rx="3.6" ry="1.9" fill="#fff6dd" transform="rotate(' + s[2] + ' ' + s[0] + ' ' + s[1] + ')"/>').join('') }),
    carne: (g) => patty(g, 20, 'pt', '#93583a', '#33170b', '#c47f58'),
    carne2: (g) => patty(g, 20, 'pt', '#93583a', '#33170b', '#c47f58'),
    doble: (g) => patty(g, 20, 'pt', '#93583a', '#33170b', '#c47f58'),
    carneSola: (g) => patty(g, 20, 'pt', '#93583a', '#33170b', '#c47f58'),
    ternera: (g) => { const p = patty(g, 28, 'pt', '#93583a', '#33170b', '#c47f58'); p.svg += '<path d="M-52,-21 l14,10 M-18,-21 l14,10 M16,-21 l14,10 M50,-21 l14,10" stroke="#241008" stroke-width="2.6" stroke-linecap="round" opacity=".75"/>'; return p; },
    pollo: (g) => patty(g, 20, 'po', '#f6d9a2', '#a96c22', '#fff0cf'),
    queso: (g) => ({ h: 5, soft: 1, svg: '<path d="M-81,-6 H81 V-1 L74,9 L65,-1 H47 L38,13 L29,-1 H-12 L-20,8 L-29,-1 H-57 L-66,11 L-75,-1 H-81 Z" fill="' + g('ch') + '" stroke="' + g('ch') + '" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M-77,-5.2 H77" stroke="#fff3b0" stroke-width="2" stroke-linecap="round"/><path d="M-67,2 v5 M37,2 v7 M-21,1 v4" stroke="#ffe680" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>' }),
    cebolla: () => ({ h: 7, soft: 1, svg: [-58, -29, 0, 29, 58].map(x => '<ellipse cx="' + x + '" cy="-3.5" rx="15.5" ry="4.6" fill="none" stroke="#f6eaf7" stroke-width="3.6"/><ellipse cx="' + x + '" cy="-3.5" rx="15.5" ry="4.6" fill="none" stroke="#a96fc0" stroke-width="1"/><ellipse cx="' + x + '" cy="-3.5" rx="10" ry="2.4" fill="none" stroke="#d9b8e6" stroke-width=".8"/>').join('') }),
    lechuga: () => ({ h: 9, soft: 1, svg: '<path d="' + wave(-84, 84, -4, 4, 16.8) + ' L84,2' + wave(84, -84, 2, 4, 16.8, true) + ' Z" fill="#5c9426"/>' +
      '<path d="' + wave(-86, 86, -7, 4, 14.4) + ' L86,0' + wave(86, -86, 0, 5, 14.4, true) + ' Z" fill="#96cf44" stroke="#6ba02c" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<path d="M-70,-4 q10,-3 20,0 M-30,-4 q10,-3 20,0 M10,-4 q10,-3 20,0 M48,-4 q10,-3 20,0" fill="none" stroke="#d2ef9c" stroke-width="1.4" stroke-linecap="round"/>' }),
    tomate: () => ({ h: 8, soft: 1, svg: '<rect x="-80" y="-8" width="76" height="8" rx="4" fill="#e3492f"/><rect x="-10" y="-8" width="90" height="8" rx="4" fill="#d43724"/>' +
      '<rect x="-73" y="-6.4" width="60" height="2.2" rx="1.1" fill="#ff9a7c"/><rect x="-1" y="-6.4" width="72" height="2.2" rx="1.1" fill="#f9856a"/>' + dots([[-58, -2.6], [-40, -2.2], [-24, -2.8], [12, -2.4], [32, -2.7], [54, -2.3]], 1, '#f6d58a', '.85') }),
    beicon: () => ({ h: 9, soft: 1, svg: '<path d="' + wave(-84, 84, -4, 4, 16.8) + '" fill="none" stroke="#7d2418" stroke-width="8.6" stroke-linecap="round"/><path d="' + wave(-84, 84, -4.6, 4, 16.8) + '" fill="none" stroke="#b9402e" stroke-width="6.4" stroke-linecap="round"/>' +
      '<path d="' + wave(-84, 84, -5.6, 4, 16.8) + '" fill="none" stroke="#f6c6b6" stroke-width="2" stroke-linecap="round"/><path d="' + wave(-80, 80, -2.6, 4, 16) + '" fill="none" stroke="#e58a72" stroke-width="1" stroke-linecap="round" opacity=".8"/>' }),
    huevo: (g) => ({ h: 11, soft: 1, svg: '<path d="M-82,3 C-74,-8 -34,-8 -2,-8 C32,-8 72,-9 82,2 C76,7 66,1 58,4 C28,6 -40,6 -66,3 C-72,2 -78,6 -82,3 Z" fill="#fffdf6" stroke="#e3d6bd" stroke-width="1"/>' +
      '<path d="M-70,2 C-40,4.6 30,4.6 60,2.6" fill="none" stroke="#d9cbb0" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>' +
      '<ellipse cx="10" cy="-8" rx="18.5" ry="7.8" fill="' + g('yo') + '"/><ellipse cx="4" cy="-11.2" rx="6.5" ry="2.2" fill="#fff3bf" opacity=".95"/><circle cx="18" cy="-6" r="1.2" fill="#fff3bf" opacity=".7"/>' }),
    jamon: () => ({ h: 7, soft: 1, svg: '<path d="' + wave(-82, 82, -2.6, 3, 20.5) + '" fill="none" stroke="#d96d7d" stroke-width="7.6" stroke-linecap="round"/><path d="' + wave(-82, 82, -3.6, 3, 20.5) + '" fill="none" stroke="#f397a4" stroke-width="6" stroke-linecap="round"/><path d="' + wave(-80, 80, -5.2, 3, 20) + '" fill="none" stroke="#fde0e3" stroke-width="1.8" stroke-linecap="round"/>' }),
    serrano: () => ({ h: 7, soft: 1, svg: '<path d="' + wave(-82, 82, -2.6, 3, 20.5) + '" fill="none" stroke="#6e1c24" stroke-width="7.6" stroke-linecap="round"/><path d="' + wave(-82, 82, -3.6, 3, 20.5) + '" fill="none" stroke="#a5323a" stroke-width="6" stroke-linecap="round"/><path d="' + wave(-80, 80, -5, 3, 20) + '" fill="none" stroke="#f3ddd0" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="14 9"/>' }),
    lomo: () => ({ h: 9, soft: 1, svg: '<rect x="-80" y="-9" width="84" height="9" rx="4.5" fill="#dcaa84"/><rect x="-2" y="-9" width="82" height="9" rx="4.5" fill="#cf966c"/><path d="M-74,-7.6 H-2 M4,-7.6 H74" stroke="#f2cfae" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M-60,-6 l8,5 M-34,-6 l8,5 M20,-6 l8,5 M46,-6 l8,5" stroke="#9a5c30" stroke-width="1.8" stroke-linecap="round" opacity=".7"/><rect x="-76" y="-2.6" width="152" height="2.6" rx="1.3" fill="#000" opacity=".14"/>' }),
    tortilla: (g) => ({ h: 18, svg: '<rect x="-76" y="-18" width="152" height="18" rx="7" fill="' + g('to') + '"/><rect x="-76" y="-18" width="152" height="4.2" rx="2.1" fill="#c98f33"/><rect x="-70" y="-17.2" width="140" height="1.4" rx=".7" fill="#e9b85c" opacity=".9"/><rect x="-76" y="-3.2" width="152" height="3.2" rx="1.6" fill="#c08a31"/>' +
      [[-58, -11, 16], [-30, -8.5, 12], [-6, -11.5, 18], [22, -8.5, 13], [46, -11, 17]].map(p => '<rect x="' + p[0] + '" y="' + p[1] + '" width="' + p[2] + '" height="4" rx="2" fill="#fff3c9"/>').join('') + shadeRect(g, -76, -18, 152, 18, 7) }),
    atun: () => ({ h: 9, soft: 1, svg: '<path d="M-76,0 C-78,-8 -62,-11 -50,-8 C-40,-13 -22,-12 -12,-8 C0,-13 20,-12 30,-8 C42,-12 62,-11 76,-6 L76,0 Z" fill="#ebc6aa"/><path d="M-64,-7 q8,-3 14,-1 M-26,-9 q8,-3 14,-1 M14,-9 q8,-3 16,-1 M46,-8 q8,-3 16,-1" fill="none" stroke="#fbe4d2" stroke-width="1.6" stroke-linecap="round"/>' + dots([[-56, -4], [-34, -5], [-10, -3.4], [14, -5], [40, -4], [60, -3.4], [-22, -2], [28, -2]], 1.4, '#bf8e6c') }),
    pepinillo: () => ({ h: 7, soft: 1, svg: [-62, -37, -12, 13, 38, 63].map(x => '<ellipse cx="' + x + '" cy="-3.2" rx="12.2" ry="3.8" fill="#4f7d1c"/><ellipse cx="' + x + '" cy="-3.8" rx="10.8" ry="3" fill="#7fae38"/><ellipse cx="' + x + '" cy="-4" rx="7" ry="1.7" fill="#c3e07f"/>' + dots([[x - 3, -4, 0.6], [x + 3, -4, 0.6]], 0.6, '#6c9a2c')).join('') }),
    pimiento: () => ({ h: 7, soft: 1, svg: '<path d="' + wave(-80, 20, -3.2, 2.5, 20) + '" fill="none" stroke="#35761f" stroke-width="6.4" stroke-linecap="round"/><path d="' + wave(-80, 20, -3.6, 2.5, 20) + '" fill="none" stroke="#56a53d" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="' + wave(-10, 80, -3.2, 2.5, 18) + '" fill="none" stroke="#a82a1a" stroke-width="6.4" stroke-linecap="round"/><path d="' + wave(-10, 80, -3.6, 2.5, 18) + '" fill="none" stroke="#e04a34" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="' + wave(-76, 16, -4.8, 2.5, 20) + '" fill="none" stroke="#b4e09a" stroke-width="1.2" stroke-linecap="round"/><path d="' + wave(-6, 76, -4.8, 2.5, 18) + '" fill="none" stroke="#ffa08e" stroke-width="1.2" stroke-linecap="round"/>' }),
    roquefort: () => ({ h: 8, soft: 1, svg: '<path d="M-78,-8 H78 V-1 L70,6 L62,-1 H-40 L-48,5 L-56,-1 H-78 Z" fill="#f4eeda" stroke="#f4eeda" stroke-width="2" stroke-linejoin="round"/><path d="M-74,-7 H74" stroke="#fffdf2" stroke-width="1.8" stroke-linecap="round"/>' + dots([[-60, -4, 2.4], [-40, -4.6, 1.6], [-22, -3, 2.6], [-2, -4.6, 1.8], [18, -3.6, 2.8], [38, -4.6, 1.6], [56, -3, 2.2], [68, -4.6, 1.4]], 2, '#4f8783') }),
    pina: (g) => ({ h: 9, soft: 1, svg: '<rect x="-72" y="-9" width="144" height="9" rx="4.5" fill="' + g('ch') + '"/><rect x="-66" y="-8" width="132" height="2" rx="1" fill="#fff3b0"/><ellipse cx="0" cy="-4.2" rx="16" ry="2.6" fill="#b98522"/><path d="M-60,-6.5 v6 M-44,-6.5 v6 M-28,-6.5 v6 M28,-6.5 v6 M44,-6.5 v6 M60,-6.5 v6" stroke="#d39d22" stroke-width="1.6" stroke-linecap="round"/>' }),
    jalapeno: () => ({ h: 7, soft: 1, svg: [-60, -36, -12, 12, 36, 60].map(x => '<ellipse cx="' + x + '" cy="-3.5" rx="11" ry="3.6" fill="#f2f6d6" stroke="#3f7d22" stroke-width="2.8"/><ellipse cx="' + x + '" cy="-4.6" rx="9" ry="1.6" fill="none" stroke="#7fbf4e" stroke-width=".9"/><circle cx="' + (x - 3) + '" cy="-3.3" r="1" fill="#d9c98a"/><circle cx="' + (x + 3) + '" cy="-3.3" r="1" fill="#d9c98a"/>').join('') }),
    pepper: () => ({ h: 4, soft: 1, svg: '<path d="M-74,-5 H74 V-1 L68,7 L60,-1 H10 L2,6 L-6,-1 H-48 L-56,8 L-64,-1 H-74 Z" fill="#c9a171" stroke="#c9a171" stroke-width="2" stroke-linejoin="round"/><path d="M-68,-4.2 H68" stroke="#ecd0aa" stroke-width="1.4" stroke-linecap="round"/>' + dots([[-52, -2.6], [-28, -2.8], [-6, -2], [18, -2.8], [40, -2.6], [62, -2]], 1.2, '#2b1c12') }),
    picante: () => ({ h: 4, soft: 1, svg: '<path d="M-74,-5 H74 V-1 L66,9 L58,-1 H14 L6,7 L-2,-1 H-44 L-52,10 L-60,-1 H-74 Z" fill="#cf2222" stroke="#cf2222" stroke-width="2" stroke-linejoin="round"/><path d="M-66,-4.2 H66 M59,2 v4 M-51,2 v5" stroke="#ff8a7a" stroke-width="1.4" stroke-linecap="round"/>' }),
    caramelizada: () => ({ h: 8, soft: 1, svg: '<path d="' + wave(-78, 78, -2.5, 3, 13) + '" fill="none" stroke="#8d5220" stroke-width="3.6" stroke-linecap="round"/><path d="' + wave(-74, 74, -5.5, 3, 18.5) + '" fill="none" stroke="#cd8c40" stroke-width="3" stroke-linecap="round"/><path d="' + wave(-70, 70, -4, 2, 10) + '" fill="none" stroke="#6d3d16" stroke-width="1.6" stroke-linecap="round"/><path d="' + wave(-72, 72, -6.4, 3, 18.5) + '" fill="none" stroke="#f0bf7c" stroke-width="1" stroke-linecap="round" opacity=".8"/>' }),
    cabra: (g) => ({ h: 11, svg: '<rect x="-66" y="-11" width="132" height="11" rx="5.5" fill="#fbf8f0" stroke="#e1d6bf" stroke-width="1.2"/><rect x="-60" y="-9.6" width="120" height="2.4" rx="1.2" fill="#ffffff"/><rect x="-62" y="-3" width="124" height="2.4" rx="1.2" fill="#000" opacity=".08"/>' + shadeRect(g, -66, -11, 132, 11, 5.5) }),
    mayonesa: () => ({ h: 3, soft: 1, svg: '<path d="' + wave(-70, 70, -1.5, 3.5, 14) + '" fill="none" stroke="#f0e2b6" stroke-width="5.6" stroke-linecap="round"/><path d="' + wave(-70, 70, -2, 3.5, 14) + '" fill="none" stroke="#fffaea" stroke-width="4" stroke-linecap="round"/><path d="M-58,0 v5 M12,0 v6 M54,0 v4" stroke="#fffaea" stroke-width="4" stroke-linecap="round"/>' })
  };

  const GAP = 10;   // separación entre capas en la vista abierta (la misma cifra que en css/burger.css)
  const DEFS = (id) => '<defs>' +
    '<linearGradient id="bt' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7c876"/><stop offset=".55" stop-color="#e5a044"/><stop offset="1" stop-color="#c77e28"/></linearGradient>' +
    '<linearGradient id="bb' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ecb35c"/><stop offset="1" stop-color="#c8832c"/></linearGradient>' +
    '<linearGradient id="pt' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b452a"/><stop offset=".5" stop-color="#5c2f1b"/><stop offset="1" stop-color="#3e1d0f"/></linearGradient>' +
    '<linearGradient id="po' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efc887"/><stop offset="1" stop-color="#c2832f"/></linearGradient>' +
    '<linearGradient id="ch' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd95e"/><stop offset="1" stop-color="#f4a61a"/></linearGradient>' +
    '<linearGradient id="to' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe6a2"/><stop offset="1" stop-color="#e6b856"/></linearGradient>' +
    '<radialGradient id="yo' + id + '" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ffd55f"/><stop offset="1" stop-color="#ee920a"/></radialGradient>' +
    '<linearGradient id="sh' + id + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".68" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>' +
    '</defs>';

  const LAYOUT = {
    ticket:  { cx: 92,  base: 258, vw: 330, vh: 280, labelX: 186 },
    mini:    { cx: 92,  base: 258, vw: 192, vh: 208, labelX: 0 },
    feature: { cx: 106, base: 344, vw: 360, vh: 400, labelX: 204 }
  };
  let uid = 0;

  function build(svg, num, opts) {
    const recipe = RECIPES[num]; if (!svg || !recipe) return false;
    opts = opts || {};
    const mode = opts.mode || (opts.mini ? 'mini' : 'ticket'), L = LAYOUT[mode], feature = mode === 'feature', mini = mode === 'mini';
    const animate = opts.animate !== false && !reduceMotion && !feature;
    const layers = ['bunB'].concat(recipe, ['mayonesa', 'bunT']);
    const id = ++uid, g = (n) => 'url(#' + n + id + ')';
    const drawn = layers.map(k => ING[k](g));
    const total = drawn.reduce((a, d) => a + d.h, 0);
    // tique: centrada en vertical (las pequeñas no se quedan pegadas abajo); en las fichas y destacadas, apoyadas en la base
    const base = mode === 'ticket' ? Math.min(L.base, Math.round((L.vh + total + 40) / 2) + 12) : L.base;
    let y = base, body = '';
    const labels = [];
    drawn.forEach((ing, i) => {
      const key = layers[i];
      // sombra de contacto sobre la capa de debajo (se desvanece al abrir la hamburguesa)
      const ao = i ? '<rect class="wpb-ao" x="-75" y="-1.5" width="150" height="' + (ing.soft ? 5 : 6.5) + '" rx="3" fill="#000" opacity="' + (ing.soft ? '.16' : '.24') + '"/>' : '';
      body += '<g transform="translate(' + L.cx + ',' + y + ')"><g class="wpb-ex" style="--k:' + i + '"><g class="wpb-layer" style="--i:' + i + '">' + ao + ing.svg + '</g></g></g>';
      const name = key === 'carne2' ? null : NAMES[key];
      const ly = y - ing.h / 2 - (feature ? i * GAP : 0);
      if (name) labels.push({ y: ly, ly, name, i });
      y -= ing.h;
    });
    const n = layers.length, top = y;
    // banderita con el número (en el tique y en las destacadas)
    const flag = mini ? '' : '<g transform="translate(' + (L.cx + 14) + ',' + (top + 6) + ')"><g class="wpb-ex" style="--k:' + (n - 1) + '"><g class="wpb-flag" style="--i:' + n + '"><path d="M0,10 V-34" stroke="#d9b98a" stroke-width="2.4" stroke-linecap="round"/><path d="M1,-34 H34 L27,-25 L34,-16 H1 Z" fill="#c8201f"/><path d="M1,-34 H34 L31,-30 H1 Z" fill="#fff" opacity=".18"/><text x="15" y="-21" text-anchor="middle" class="wpb-flagnum">' + num + '</text></g></g></g>';
    // etiquetas: de arriba abajo, separadas al menos 15 px
    labels.sort((a, b) => a.y - b.y);
    for (let k = 1; k < labels.length; k++) if (labels[k].ly - labels[k - 1].ly < 15) labels[k].ly = labels[k - 1].ly + 15;
    const over = labels.length ? labels[labels.length - 1].ly - (base - 6) : 0;
    if (over > 0) for (const l of labels) l.ly -= over;
    for (let k = labels.length - 2; k >= 0; k--) if (labels[k + 1].ly - labels[k].ly < 15) labels[k].ly = labels[k + 1].ly - 15;
    let tags = '';
    if (!mini) for (const l of labels) {
      tags += '<g class="wpb-label" style="--i:' + l.i + '"><path d="M' + (L.cx + 85) + ',' + l.y.toFixed(1) + ' L' + (L.labelX - 12) + ',' + l.ly.toFixed(1) + ' H' + (L.labelX - 5) + '" fill="none" stroke="currentColor" stroke-width="1" opacity=".45"/><circle cx="' + (L.cx + 85) + '" cy="' + l.y.toFixed(1) + '" r="1.9" fill="currentColor" opacity=".65"/><text x="' + L.labelX + '" y="' + (l.ly + 4.2).toFixed(1) + '">' + l.name + '</text></g>';
    }
    svg.setAttribute('viewBox', mini ? (L.cx - 96) + ' ' + (L.base - 196) + ' ' + L.vw + ' ' + L.vh : '0 0 ' + L.vw + ' ' + L.vh);
    svg.classList.remove('wpb-mini', 'wpb-ticket', 'wpb-feature');
    svg.classList.add('wpb', 'wpb-' + mode);
    svg.classList.toggle('wpb-static', !animate);
    svg.style.setProperty('--n', n);
    svg.style.setProperty('--ox', L.cx + 'px'); svg.style.setProperty('--oy', base + 'px');
    svg.innerHTML = DEFS(id) +
      '<ellipse class="wpb-shadow" cx="' + L.cx + '" cy="' + (base + 4) + '" rx="86" ry="7.5" fill="#000" opacity="' + (mode === 'ticket' ? '.17' : '.42') + '"/>' +
      '<g class="wpb-stack"><g class="wpb-settle">' + body + flag + '</g></g>' + tags;
    return true;
  }

  /* Abre las destacadas al pasar por el centro de la pantalla: --x va de 0 (cerrada) a 1 (abierta). */
  function scrub(list) {
    const svgs = Array.prototype.slice.call(list || []).filter(Boolean);
    if (!svgs.length || reduceMotion || !('IntersectionObserver' in window)) return;
    const live = new Set(); let ticking = false;
    const update = () => {
      ticking = false;
      const vh = window.innerHeight || 1;
      live.forEach((svg) => {
        const r = svg.getBoundingClientRect(), d = Math.abs((r.top + r.height / 2) - vh * 0.5) / vh;
        let x = Math.max(0, Math.min(1, 1.25 - d / 0.2));          // abierta del todo en la franja central
        x = x * x * (3 - 2 * x);
        svg.style.setProperty('--x', x.toFixed(3));
      });
    };
    const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    const io = new IntersectionObserver((es) => { es.forEach(e => { if (e.isIntersecting) live.add(e.target); else { live.delete(e.target); e.target.style.setProperty('--x', '0'); } }); ask(); }, { rootMargin: '10% 0px' });
    svgs.forEach(s => io.observe(s));
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask, { passive: true });
  }

  window.WPBurger = { build, scrub, has: (n) => !!RECIPES[n] };

  /* Las ilustraciones sueltas se declaran en el HTML:
       <svg data-burger="11"></svg>                    destacada que se abre al pasar por el centro
       <svg data-burger="11" data-mode="mini"></svg>   solo la hamburguesa; se monta al entrar en pantalla */
  const auto = () => {
    const all = Array.prototype.slice.call(document.querySelectorAll('svg[data-burger]'));
    const feat = all.filter(s => s.getAttribute('data-mode') !== 'mini'), minis = all.filter(s => s.getAttribute('data-mode') === 'mini');
    feat.forEach(svg => build(svg, svg.getAttribute('data-burger'), { mode: 'feature' }));
    scrub(feat);
    if (minis.length && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => { let k = 0; es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); setTimeout(() => build(e.target, e.target.getAttribute('data-burger'), { mode: 'mini' }), k++ * 140); }); }, { threshold: 0.3 });
      minis.forEach(s => io.observe(s));
    } else minis.forEach(svg => build(svg, svg.getAttribute('data-burger'), { mode: 'mini', animate: false }));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
