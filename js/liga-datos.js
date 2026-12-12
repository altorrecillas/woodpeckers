/* II Liga Interbarrios de Petanca en Gavà · Temporada 2026-2027 (Ajuntament de Gavà).
   Transcrito del cartel oficial (img/liga-interbarrios-2026-27.jpg): 15 equipos, 15 jornadas y 105 partidos.
   La página del equipo (woodpetankers.html y ca/woodpetankers.html) lo dibuja con js/liga.js.

   Cada partido es una línea. Campos:
     l, v       equipo local y visitante (claves de EQUIPOS)
     p          pista (claves de PISTAS)
     h          hora 'HH:MM', si el cartel la da
     d          día concreto 'AAAA-MM-DD', si el cartel lo indica (si no, el partido es en los días de la jornada)
     r          resultado 'local-visitante' (por ejemplo '3-1') cuando se sepa: la página lo muestra sola
     aplazado   true si está aplazado sin fecha; { j, d } si ya tiene fecha nueva (jornada y día en que se juega);
                'jugado' si se jugó más tarde sin que sepamos el día (con su resultado en r)
     de         en el partido aplazado que se juega en otra jornada: la jornada a la que pertenece

   OJO (04-12-2026): la imagen del cartel es pequeña y unas pocas celdas de fecha y hora no se leen bien. Las marcadas
   «por confirmar» no tienen hora; las marcadas «deducida» tienen el día deducido (en las celdas legibles, una fecha
   sola es siempre el domingo de la jornada). Cuando se confirmen, basta con poner aquí la hora o la fecha. */

// n: nombre (el del cartel del calendario); ca: nombre en la página en catalán, si cambia (el de la clasificación oficial)
export const EQUIPOS = {
  ama: { n: 'Ausiàs March A', club: 'Ausiàs March' },
  amb: { n: 'Ausiàs March B', club: 'Ausiàs March' },
  bra: { n: 'Brugués A', ca: 'Bruguers A', club: 'Brugués' },
  brb: { n: 'Brugués B', ca: 'Bruguers B', club: 'Brugués' },
  gva: { n: 'Gavanova A', club: 'Gavanova' },
  gvb: { n: 'Gavanova B', club: 'Gavanova' },
  gvc: { n: 'Gavanova C', club: 'Gavanova' },
  gga: { n: 'Gent Gran A', club: 'Gent Gran' },
  ggb: { n: 'Gent Gran B', club: 'Gent Gran' },
  lf: { n: 'Les Farreres', club: 'Les Farreres' },
  mce: { n: 'Masia Can Espinós', ca: "Masia Ca n'Espinós", club: 'Masia Can Espinós' },
  wblack: { n: "Woodpetanker's Black", club: "Woodpetanker's", nuestro: 'black' },
  wred: { n: "Woodpetanker's Red", club: "Woodpetanker's", nuestro: 'red' },
  wgold: { n: "Woodpetanker's Gold", club: "Woodpetanker's", nuestro: 'gold' },
  wblue: { n: "Woodpetanker's Blue", club: "Woodpetanker's", nuestro: 'blue' },
};

// colores de la leyenda del cartel
export const PISTAS = {
  am: { n: 'Ausiàs March', c: '#22a052' },
  br: { n: 'Brugués', ca: 'Bruguers', c: '#d22b3c' },
  co: { n: 'Les Colomeres', c: '#2f73d9' },
  gg: { n: 'Asociación GG', c: '#8c52d6' },
  fe: { n: 'Les Ferreras', c: '#e38b2c' },
  ma: { n: 'La Masia', c: '#f1cb2d' },
  ct: { n: 'Can Tintorer', c: '#a8a8a8', nuestra: true },   // la pista de Woodpetanker's: en la página lleva nuestro escudo
};

export const JORNADAS = [
  { n: 1, ini: '2026-10-17', fin: '2026-10-17', partidos: [
    { h: '09:00', l: 'ama', v: 'ggb', p: 'am' },
    { h: '09:00', l: 'gvc', v: 'wred', p: 'co' },
    { h: '09:00', l: 'gga', v: 'amb', p: 'gg' },
    { h: '09:00', l: 'lf', v: 'mce', p: 'fe' },
    { h: '09:30', l: 'wblack', v: 'bra', p: 'ct' },
    { h: '11:00', l: 'gvb', v: 'wgold', p: 'co' },
    { l: 'wblue', v: 'brb', p: 'ct', aplazado: { j: 6, d: '2026-11-29' } },   // aplazado: se juega el 29/11 (jornada 6)
  ] },
  { n: 2, ini: '2026-10-24', fin: '2026-10-25', partidos: [
    { h: '09:30', l: 'ama', v: 'brb', p: 'am' },
    { h: '09:30', l: 'bra', v: 'amb', p: 'br' },
    { h: '10:00', l: 'gva', v: 'wgold', p: 'co' },
    { h: '09:00', l: 'gga', v: 'lf', p: 'gg' },
    { h: '09:00', l: 'mce', v: 'ggb', p: 'co' },
    { d: '2026-10-25', l: 'wblue', v: 'gvc', p: 'ct' },   // hora ilegible en el cartel: por confirmar; día deducido (la imagen está borrosa)
    { d: '2026-10-25', l: 'wblack', v: 'gvb', p: 'ct' },   // hora ilegible en el cartel: por confirmar
  ] },
  { n: 3, ini: '2026-11-07', fin: '2026-11-08', partidos: [
    { h: '09:30', l: 'brb', v: 'gga', p: 'br' },
    { h: '09:00', l: 'gvb', v: 'lf', p: 'co' },
    { h: '09:30', l: 'ggb', v: 'bra', p: 'gg' },
    { h: '10:00', l: 'mce', v: 'gvc', p: 'co' },
    { h: '09:00', l: 'wblack', v: 'gva', p: 'ct' },
    { h: '16:00', l: 'wgold', v: 'amb', p: 'ct' },
    { h: '09:00', d: '2026-11-08', l: 'wred', v: 'wblue', p: 'ct' },
  ] },
  { n: 4, ini: '2026-11-14', fin: '2026-11-15', partidos: [
    { h: '15:00', l: 'amb', v: 'gva', p: 'am' },
    { h: '10:00', l: 'bra', v: 'brb', p: 'br' },
    { h: '09:00', l: 'gvc', v: 'gga', p: 'co' },
    { h: '11:00', l: 'ggb', v: 'gvb', p: 'gg' },
    { h: '09:00', l: 'lf', v: 'wgold', p: 'fe' },
    { h: '09:00', l: 'wred', v: 'ama', p: 'ct' },
    { l: 'wblack', v: 'wblue', aplazado: 'jugado', r: '2-1' },   // aplazado; jugado antes del 11-12-2026: ganó Black 2-1 en partidas (31-20 en puntos), según la clasificación de la jornada 6
  ] },
  { n: 5, ini: '2026-11-21', fin: '2026-11-24', partidos: [
    { h: '09:30', l: 'gvc', v: 'gva', p: 'co' },
    { h: '10:00', l: 'wred', v: 'ggb', p: 'ct' },
    { h: '11:00', l: 'gvb', v: 'bra', p: 'co' },
    { h: '15:00', l: 'amb', v: 'ama', p: 'am' },
    { h: '09:00', d: '2026-11-22', l: 'gga', v: 'wgold', p: 'gg' },
    { d: '2026-11-22', l: 'mce', v: 'wblack', p: 'ct' },   // día deducido (la imagen está borrosa)
    { h: '16:00', d: '2026-11-24', l: 'wblue', v: 'lf', p: 'ct' },
  ] },
  { n: 6, ini: '2026-11-28', fin: '2026-11-29', partidos: [
    { h: '09:00', l: 'ama', v: 'gvc', p: 'am' },
    { h: '09:00', l: 'bra', v: 'lf', p: 'br' },
    { h: '09:00', l: 'gvb', v: 'amb', p: 'co' },
    { h: '09:00', l: 'ggb', v: 'gga', p: 'gg' },
    { h: '09:00', l: 'mce', v: 'brb', p: 'co' },
    { h: '11:00', d: '2026-11-28', l: 'wgold', v: 'wblack', p: 'ct' },
    { d: '2026-11-29', l: 'gva', v: 'wred', p: 'co' },   // día deducido (la imagen está borrosa)
    { d: '2026-11-29', l: 'wblue', v: 'brb', p: 'ct', de: 1 },   // el aplazado de la jornada 1 (en el cartel, «J1 - 29/11»)
  ] },
  { n: 7, ini: '2027-01-16', fin: '2027-01-17', partidos: [
    { h: '09:00', l: 'amb', v: 'wblack', p: 'am' },
    { h: '09:00', l: 'bra', v: 'gvc', p: 'br' },
    { h: '09:00', l: 'gvb', v: 'brb', p: 'co' },
    { h: '09:00', l: 'ggb', v: 'wgold', p: 'gg' },
    { h: '09:00', l: 'lf', v: 'gva', p: 'fe' },
    { h: '12:00', d: '2027-01-17', l: 'wblue', v: 'ama', p: 'ct' },   // hora leída con dudas (parece 12:00)
    { d: '2027-01-17', l: 'wred', v: 'mce', p: 'ct' },   // día deducido (la imagen está borrosa)
  ] },
  { n: 8, ini: '2027-01-23', fin: '2027-01-24', partidos: [
    { h: '09:00', l: 'gva', v: 'ama', p: 'co' },
    { h: '09:00', l: 'gvc', v: 'gvb', p: 'co' },
    { h: '09:00', l: 'wred', v: 'gga', p: 'ct' },
    { h: '09:00', l: 'lf', v: 'amb', p: 'fe' },
    { h: '09:00', d: '2027-01-24', l: 'brb', v: 'wgold', p: 'br' },
    { h: '09:00', d: '2027-01-24', l: 'wblue', v: 'mce', p: 'ct' },
    { d: '2027-01-24', l: 'wblack', v: 'ggb', p: 'ct' },   // día deducido (la imagen está borrosa)
  ] },
  { n: 9, ini: '2027-01-30', fin: '2027-01-31', partidos: [
    { h: '09:00', l: 'ama', v: 'mce', p: 'am' },
    { h: '09:00', l: 'brb', v: 'gva', p: 'br' },
    { h: '09:00', l: 'ggb', v: 'amb', p: 'gg' },
    { d: '2027-01-31', l: 'gvc', v: 'wgold', p: 'co' },   // hora ilegible en el cartel: por confirmar
    { d: '2027-01-31', l: 'wblue', v: 'gga', p: 'ct' },   // día deducido (la imagen está borrosa)
    { d: '2027-01-31', l: 'bra', v: 'wred', p: 'br' },   // hora ilegible en el cartel: por confirmar; día deducido (la imagen está borrosa)
    { h: '11:00', l: 'wblack', v: 'lf', p: 'ct' },
  ] },
  { n: 10, ini: '2027-02-13', fin: '2027-02-14', partidos: [
    { h: '09:00', l: 'amb', v: 'brb', p: 'am' },
    { h: '09:00', l: 'gva', v: 'mce', p: 'co' },
    { h: '09:00', l: 'gvc', v: 'wblack', p: 'co' },
    { h: '09:00', l: 'gga', v: 'ama', p: 'gg' },
    { h: '09:00', l: 'lf', v: 'ggb', p: 'fe' },
    { h: '09:00', l: 'wred', v: 'gvb', p: 'ct' },
    { d: '2027-02-14', l: 'wblue', v: 'bra', p: 'ct' },
  ] },
  { n: 11, ini: '2027-02-20', fin: '2027-02-21', partidos: [
    { h: '09:00', l: 'amb', v: 'gvc', p: 'am' },
    { h: '09:00', l: 'bra', v: 'ama', p: 'br' },
    { h: '09:00', l: 'brb', v: 'lf', p: 'br' },
    { h: '09:00', l: 'ggb', v: 'gva', p: 'gg' },
    { h: '09:00', l: 'mce', v: 'gga', p: 'ma' },
    { d: '2027-02-21', l: 'gvb', v: 'wblue', p: 'co' },   // hora ilegible en el cartel: por confirmar
    { d: '2027-02-21', l: 'wgold', v: 'wred', p: 'ct' },
  ] },
  { n: 12, ini: '2027-02-27', fin: '2027-02-28', partidos: [
    { h: '09:00', l: 'ama', v: 'gvb', p: 'am' },
    { h: '09:00', l: 'bra', v: 'mce', p: 'br' },
    { h: '09:00', l: 'gva', v: 'gga', p: 'co' },
    { h: '09:00', l: 'ggb', v: 'brb', p: 'gg' },
    { h: '09:00', l: 'lf', v: 'gvc', p: 'fe' },
    { d: '2027-02-28', l: 'wgold', v: 'wblue', p: 'ct' },   // hora ilegible en el cartel: por confirmar
    { h: '11:00', l: 'wred', v: 'wblack', p: 'ct' },
  ] },
  { n: 13, ini: '2027-03-06', fin: '2027-03-07', partidos: [
    { h: '09:00', l: 'amb', v: 'wred', p: 'am' },
    { h: '09:00', l: 'gvc', v: 'ggb', p: 'co' },
    { h: '09:00', l: 'gga', v: 'bra', p: 'gg' },
    { h: '09:00', l: 'mce', v: 'gvb', p: 'ma' },
    { h: '09:00', l: 'wgold', v: 'ama', p: 'ct' },
    { d: '2027-03-07', l: 'gva', v: 'wblue', p: 'co' },   // hora ilegible en el cartel: por confirmar
    { d: '2027-03-07', l: 'brb', v: 'wblack', p: 'br' },
  ] },
  { n: 14, ini: '2027-03-13', fin: '2027-03-14', partidos: [
    { h: '09:00', l: 'ama', v: 'wblack', p: 'am' },
    { h: '09:00', l: 'brb', v: 'gvc', p: 'br' },
    { h: '09:00', l: 'gva', v: 'bra', p: 'co' },
    { h: '09:00', l: 'gga', v: 'gvb', p: 'gg' },
    { h: '09:00', l: 'lf', v: 'wred', p: 'fe' },
    { h: '09:00', l: 'wgold', v: 'mce', p: 'ct' },
    { d: '2027-03-14', l: 'amb', v: 'wblue', p: 'am' },
  ] },
  { n: 15, ini: '2027-03-20', fin: '2027-03-21', partidos: [
    { h: '09:00', l: 'ama', v: 'lf', p: 'am' },
    { h: '09:00', l: 'gvb', v: 'gva', p: 'co' },
    { h: '09:00', l: 'gga', v: 'wblack', p: 'gg' },
    { h: '09:00', l: 'mce', v: 'amb', p: 'ma' },
    { h: '09:00', l: 'wgold', v: 'bra', p: 'ct' },
    { d: '2027-03-21', l: 'wblue', v: 'ggb', p: 'ct' },   // hora ilegible en el cartel: por confirmar
    { d: '2027-03-21', l: 'brb', v: 'wred', p: 'br' },
  ] },
];

export const LIGA = { nombre: 'II Liga Interbarrios de Petanca en Gavà', temporada: '2026-2027', cartel: 'img/liga-interbarrios-2026-27.jpg' };

/* CLASIFICACIÓN: la tabla oficial de la liga (la que publica el Ajuntament tras cada jornada).
   Para ponerla al día: cambia `jornada` y copia los números de cada equipo de la tabla nueva. Una fila por equipo:
     [equipo, PJ, PG, PP, puntos, partidas ganadas, partidas perdidas, puntos a favor, puntos en contra]
   El orden de las filas da igual: la página ordena por puntos, después por average de partidas (ganadas − perdidas)
   y después por average de puntos (a favor − en contra), como la tabla oficial, y calcula esos average sola. */
export const CLASIFICACION = {
  jornada: 6,   // tabla del 11-12-2026, ya con el aplazado Black-Blue de la jornada 4
  equipos: [
    ['gvb', 6, 5, 1, 5, 10, 3, 143, 83],
    ['amb', 6, 5, 1, 5, 10, 4, 140, 107],
    ['gva', 5, 4, 1, 4, 9, 3, 148, 89],
    ['ama', 5, 4, 1, 4, 8, 4, 127, 99],
    ['gvc', 6, 4, 2, 4, 9, 7, 147, 120],
    ['wblack', 6, 4, 2, 4, 9, 6, 144, 128],
    ['mce', 5, 3, 2, 3, 6, 5, 110, 103],
    ['ggb', 6, 3, 3, 3, 6, 8, 98, 140],
    ['bra', 6, 3, 3, 3, 6, 9, 132, 143],
    ['wgold', 6, 2, 4, 2, 8, 8, 141, 152],
    ['lf', 6, 2, 4, 2, 6, 9, 138, 156],
    ['brb', 5, 1, 4, 1, 5, 8, 98, 129],
    ['wblue', 5, 1, 4, 1, 5, 9, 112, 156],
    ['gga', 6, 1, 5, 1, 3, 11, 114, 133],
    ['wred', 5, 0, 5, 0, 2, 10, 88, 142],
  ],
};
