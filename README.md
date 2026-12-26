# Woodpecker's Gavà — web

Web estática (HTML, CSS y JavaScript sin compilación) de Woodpecker's, hamburguesería y bar de tapas en Gavà.
Se publica con **GitHub Pages** en el dominio **woodpeckers.es**, en castellano (`/`) y catalán (`/ca/`).

## Estructura

| Ruta | Contenido |
|---|---|
| `index.html` | Portada (solo muestra algunos platos destacados) |
| `carta.html` | **Carta completa**: 163 platos con precios, buscador, categorías, hamburguesas en fichas numeradas y «favoritas» con foto |
| `arcade.html` | Recreativos: cuatro juegos propios (La Serpiente, El Almacén, El Carpintero y Rompemuros); ver más abajo |
| `woodpetankers.html` | **Web del equipo de petanca Woodpetanker's** (escudo, club, juego, foto del grupo, plantilla con los cuatro equipos, patrocinador y liga); estilos en `css/equipo.css` |
| `woodpetankers-juego.html` | El **juego 3D** del equipo (ver más abajo); `woodpetankers.webmanifest` permite instalarlo como app |
| `sw.js` | El juego guardado en el móvil: la segunda visita carga al instante y se juega sin conexión (también instalado como app). No toca el resto de la web. **Al cambiar un modelo o Three.js, sube `VERSION`** |
| `petanca.html` | Solo redirige a `woodpetankers.html` (la web del equipo): era la antigua petanca 2D y así no se rompen los enlaces que ya circulan |
| `aviso-legal.html`, `politica-privacidad.html`, `politica-cookies.html` | Páginas legales en castellano |
| `ca/` | Las mismas páginas en catalán (legales: `avis-legal.html`, `politica-privacitat.html`, `politica-cookies.html`) |
| `404.html` | Página de error, bilingüe (GitHub Pages la usa automáticamente) |
| `css/` | `base.css` (común; incluye las `@font-face`), un CSS por página (`home`, `carta`, `arcade`, `equipo`, `petanca3d`) y `burger.css` (animación de las hamburguesas) |
| `js/` | `site.js` (común), `analytics.js` (Cloudflare Web Analytics), y un JS por página. Los textos que genera el JS están en un diccionario castellano/catalán al principio de cada archivo |
| `fonts/` | Bricolage Grotesque (variable) y VT323, autoalojadas |
| `img/` | Fotos, mascota (`mascota.webp`, `mascota-busto.webp`), iconos de píxeles (`img/pixel/`) e imágenes para redes (`og-es.jpg`, `og-ca.jpg`) |
| `CNAME` | Dominio propio para GitHub Pages |
| `.nojekyll` | Publica los archivos tal cual, sin procesarlos con Jekyll |

`img/_unused/` e `img/old/` están en `.gitignore`: son imágenes de trabajo que no se publican.

## Prueba de diseño «Pizarra» (temporal)

`pizarra.html` es la portada con otro aspecto encima —la web como pizarra de bar, a tiza— para decidir si se cambia el
diseño. No está enlazada desde ninguna página ni se indexa: se ve entrando a mano en `woodpeckers.es/pizarra.html`.

- El aspecto está entero en `css/pizarra.css`, que solo actúa sobre páginas con `<html class="tema-pizarra">`.
- `pizarra.html` se genera a partir de `index.html` con `python3 tools/mk-pizarra.py`; si cambia la portada, se vuelve a ejecutar.
- Usa dos tipografías alojadas aquí: `fonts/caveat-brush-latin.woff2` y `fonts/patrick-hand-latin.woff2` (licencia OFL).
- Para retirar la prueba basta con quitar esos cuatro archivos y `tools/mk-pizarra.py`.

## Carpeta `disenos/`: selector de diseños (temporal)

Para decidir si se cambia el aspecto de la web. No está enlazada desde ninguna página ni se indexa; se entra a mano en
`woodpeckers.es/disenos/`.

- `disenos/diseños.html` — la lista de las 56 muestras con miniatura. El botón «Profesionales» deja solo las de local serio (51–56). Al tocar una se abre a tamaño real; la estrella marca
  favoritas (se guardan en ese navegador) y «Solo favoritas» deja la lista en las elegidas. `disenos/index.html` solo redirige ahí.
- `disenos/muestras/NN-nombre.html` — cada muestra (01–56), una página suelta de 390 px de ancho con textos y precios reales.
  Son HTML normal: se pueden retocar a mano. **Cargan sus tipografías de Google Fonts** (el resto de la web no lo hace);
  la que se elija se alojará aquí como las demás.
- Todas las muestras llevan las fotos de la web (la fachada del héroe y, en muchas, fotos de la galería), cada una tratada con el estilo de su
  diseño. Las cogen de `img/`, así que esa carpeta tiene que subirse también; `disenos/muestras/fotos/` guarda cuatro versiones especiales de la
  fachada (pixelada, de tique, de terminal y de 16 colores). El alto de cada muestra varía y el selector lo conoce.
- `disenos/miniaturas/` — las imágenes de la lista. `disenos/tipografias.html` — la comparativa de cinco tipografías.
- Enlaza también con el diseño actual y con la prueba real `pizarra.html`.

Cuando se decida, se puede borrar la carpeta entera.

## Publicar en GitHub Pages

1. Esta carpeta es un repositorio git enlazado con `altorrecillas/woodpeckers` (rama `main`). Para publicar cambios:
   `bash subir_a_github.sh` (pregunta el mensaje del commit, lo hace con tu identidad y lo sube), o a mano
   `git add -A`, `git commit -m "…"` y `git push`. GitHub Pages publica lo que haya en `main` en uno o dos minutos.
   Antes de subir, `git status` debe mostrar solo lo que quieres publicar: las fotos de Juan y las copias de trabajo están en `.gitignore`.
2. En el repositorio: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. En **Settings → Pages → Custom domain** debe aparecer `woodpeckers.es` (lo lee del archivo `CNAME`).
4. En el proveedor del dominio, crea estos registros DNS para `woodpeckers.es` (y borra los A/AAAA antiguos del servidor anterior):

   | Tipo | Nombre | Valor |
   |---|---|---|
   | A | @ | 185.199.108.153 |
   | A | @ | 185.199.109.153 |
   | A | @ | 185.199.110.153 |
   | A | @ | 185.199.111.153 |
   | AAAA | @ | 2606:50c0:8000::153 |
   | AAAA | @ | 2606:50c0:8001::153 |
   | AAAA | @ | 2606:50c0:8002::153 |
   | AAAA | @ | 2606:50c0:8003::153 |
   | CNAME | www | `<tu-usuario>.github.io` |

   ⚠ El correo `juan@woodpeckers.es` depende de los registros **MX**: no los toques.
5. Cuando GitHub emita el certificado, marca **Enforce HTTPS**.

Documentación: <https://docs.github.com/es/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site>

### Diferencias con el hosting anterior (Apache)

GitHub Pages no lee `.htaccess` (se retiró; hay copia en la carpeta de backup). La página 404, la compresión y HTTPS los gestiona GitHub;
las cabeceras de seguridad y la caché no se pueden configurar. Por eso los HTML enlazan CSS y JS con `?v=N`:
**al modificar un CSS o JS, sube ese número en todos los HTML** (castellano y catalán) para que los navegadores descarguen la versión nueva.

## Analítica (Cloudflare Web Analytics, sin cookies)

Se carga desde `js/analytics.js` y está **desactivada** mientras `TOKEN` esté vacío:

1. En Cloudflare: **Web Analytics → Add a site**, dominio `woodpeckers.es` (no hace falta pasar el dominio a Cloudflare).
2. En **Manage site** copia el valor de `"token"` del código que enseña (`data-cf-beacon='{"token": "…"}'`) en `TOKEN`, dentro de `js/analytics.js`.
3. Sube `?v=` de `analytics.js` en los HTML y publica.

El script solo se carga en `woodpeckers.es` (nunca en local ni en `*.github.io`) y respeta «Do Not Track».
Cuenta visitas, páginas, procedencia, país, dispositivo y tiempos de carga; **no registra clics**.
Hasta el 12-12-2026 se iba a usar Umami Cloud: los atributos `data-umami-event` de los enlaces (`llamar`, `como-llegar`, `abrir-google-maps`, `cambiar-idioma`…)
se han dejado sin uso por si algún día se vuelve a una herramienta con eventos. Si se cambia de herramienta, actualiza también el apartado 6
de la política de privacidad y el 2 de la de cookies (castellano y catalán).

## Nieve de Navidad (`js/nieve.js`)

Copos cayendo por encima de todas las páginas (ES y CA, también la 404) **menos la del juego Woodpetanker's**
(`woodpetankers-juego.html`, donde taparían la pista; ahí no se carga). Solo del 1 de diciembre al 6 de enero de cada año:
fuera de esas fechas el script no hace nada, así que no hay que quitarlo. `?nieve=1` la fuerza y `?nieve=0` la quita.
Tres capas con profundidad (al hacer scroll los copos de cerca se quedan más atrás), algunas estrellitas de seis brazos
que giran, viento que cambia, y el ratón los aparta al pasar. Un botón abajo a la izquierda la quita y la pone
(`wpk_nieve`, en la política de cookies). No nieva con «reducir movimiento» ni al imprimir. En el arcade se desvanece
mientras se juega (`html.is-jugando`, que pone `js/arcade.js`) y vuelve al pausar o acabar.
La foto de Navidad del equipo (`#navidad` en `woodpetankers.html`) se quita sola el 7 de enero de 2027 (`data-hasta`).

## Recreativos (`arcade.html`, `ca/arcade.html`)

Cuatro juegos propios en `js/arcade.js`, sobre un motor común (paso fijo de simulación, teclado, gestos y botones táctiles):

| Juego (castellano / catalán) | Enlace directo | De qué va |
|---|---|---|
| La Serpiente / La Serp | `arcade.html#serpiente` | Come hamburguesas; cada cinco aparece la Nº 11 dorada (vale 5, dura 6,5 s) |
| El Almacén / El Magatzem | `arcade.html#almacen` | Cajas que caen: completar filas las despacha; reserva de pieza, combos y «pleno» con cuatro filas |
| El Carpintero / El Picot | `arcade.html#carpintero` | Un toque = un aleteo, entre troncos; medallas a los 5, 15 y 30 puntos |
| Rompemuros / Trencamurs | `arcade.html#rompemuros` | Bola y barra por niveles, golpes encadenados y ayudas que caen (caña, olivas, hielo, hamburguesa) |

- Los efectos comunes están en el objeto `FX` (partículas, textos flotantes, destello, temblor y micro-pausas) y el sonido en `Sound`
  (sintetizado, sin archivos). Con «reducir movimiento» activado en el sistema, los efectos se atenúan.
- Los identificadores internos (`snake`, `tetris`, `flappy`, `arkanoid`) solo se usan en el código y para guardar los récords
  (`localStorage`, claves `wp_arc_best_*`); no se muestran. Los enlaces antiguos con esos nombres siguen funcionando.
- Textos en castellano y catalán: diccionario `T` al principio del archivo.

## Portada: móvil y rendimiento

- En el móvil (≤ 640 px) las hamburguesas favoritas van en un carrusel deslizable (asoma la siguiente, con puntos que
  marcan cuál se ve), y los juegos del arcade y las ventajas de la pista, de dos en dos (sin la descripción de cada juego,
  que está en `arcade.html`). En el ordenador, como siempre.
- Las secciones de más abajo llevan `content-visibility: auto` (final de `css/home.css`): no se maquetan hasta que se
  acercan, y la primera maquetación cuesta la mitad. Para que los saltos caigan justos, `js/home.js` las maqueta todas
  (`html.cv-all`) antes de un enlace interno (#visita…), si la página se abre con # o al volver atrás / recargar.
- El logo de la barra y del pie usa `img/mascota-busto-96.webp` y `-144.webp` (5 y 9 KB en vez de 15).
- Al arrancar, `js/home.js` no mide nada antes de la primera maquetación (medir fuerza a maquetar antes de tiempo).

## Portada: tablero de números

Bajo el héroe hay un tablero con los números de las 20 hamburguesas, colgado de un toldo de rayas como el de la fachada. Al
tocar un número (o pasar el ratón), el «tique» de papel muestra qué lleva, el precio y el enlace a su ficha de la carta. Los
datos van en cada botón (`data-n`, `data-name`, `data-price`) dentro de `.numwall-grid`, en `index.html` y `ca/index.html`:
**si cambia una hamburguesa o un precio en la carta, hay que cambiarlo también aquí**. Estilos al final de `css/home.css`.

### Hamburguesas ilustradas (`js/burger.js`, `css/burger.css`)

Todas las hamburguesas del sitio son ilustraciones propias generadas en el navegador (SVG, sin imágenes ni fotos de banco),
con luces, sombras y los ingredientes reales de cada número. Se usan de tres formas:

| Dónde | Cómo se comporta | En el HTML o el código |
|---|---|---|
| Tique del tablero (portada) | Se monta capa a capa y cada ingrediente lleva su nombre | `WPBurger.build(svg, n)` desde `home.js` |
| Destacadas (portada) | Cerrada y grande; al pasar por el centro de la pantalla (o con el ratón encima) se abre en el aire y nombra cada ingrediente | `<svg data-burger="11">` |
| Favoritas y fichas (carta) | Solo la hamburguesa; se monta al entrar en pantalla | `<svg data-burger="11" data-mode="mini">` y `carta.js` |

- **Recetas:** el objeto `RECIPES` de `js/burger.js` dice qué lleva cada número, de abajo arriba (el pan y la mayonesa se añaden
  solos). Salen de los nombres de la carta: **si cambia una hamburguesa, cambia aquí su receta**. El orden de las capas es una
  elección de dibujo; la carta no lo indica.
- **Ingredientes:** cada uno tiene su dibujo en `ING` y su nombre en castellano y catalán en `NAMES`. Para uno nuevo, añade las tres cosas.
- La separación de la vista abierta (`GAP` en el JS) y el `-10px` de `css/burger.css` deben coincidir.
- Con «reducir movimiento» activado en el sistema, aparecen ya montadas y no se abren solas.

Las **12 categorías de la carta** llevan también su ilustración (dentro de cada `.cat-icon.cat-art` de `carta.html` y `ca/carta.html`).
Las antiguas fotos de banco ya no se usan (están en la carpeta de backup, fuera del repositorio).

En el móvil y la tableta (≤ 900 px) el tablero cambia: los números son una tira que se desliza de lado (con el aviso
«Desliza para ver los 20 números», que se va al usarla) y se queda pegada arriba, bajo la barra de la web, mientras se ve
el tique. Al tocar un número, la página baja hasta el tique si no se ve entero y el número se centra en la tira. El tique
también se desliza de lado, o con sus flechas ‹ ›, a la hamburguesa anterior o la siguiente. En el ordenador sigue el
tablero de 5 × 4. Todo en `css/home.css` y `js/home.js` (textos ES/CA en el propio script).

## Carta (`carta.html`, `ca/carta.html`)

Los platos siguen la carta impresa (revisada el 28-11-2026). Cada uno es una línea `<li class="dish">` con su nombre (`dish-name`)
y su precio (`dish-price`), agrupados por categorías (`<section class="menu-cat" id="…">`). Las hamburguesas son fichas
`<li class="dish dish--burger" id="n6" data-q="Nº 6 Hamburguesa con…">`: el número va en `burger-num` y `data-q` es el nombre
completo que usa el buscador. Edita **las dos páginas** (castellano y catalán) y, si añades o quitas platos, actualiza también:
- las cifras del héroe (`carta-stats`: hamburguesas y total de platos) y el recuento de su categoría (`cat-count`);
- la portada si cambian precios que también salen allí (Nº 11, Nº 1, Nº 6, alitas, carne en salsa) o el número de hamburguesas.

Las tres «favoritas» (Nº 11, Nº 6, Nº 1), ilustradas, enlazan con su ficha y la resaltan. El buscador (`js/carta.js`) no distingue tildes
ni mayúsculas; en el móvil, la lupa de la barra de categorías sube al buscador. Estilos en `css/carta.css`.

## Woodpetanker's: el equipo (`woodpetankers.html`) y su juego 3D (`woodpetankers-juego.html`)

El escudo del equipo está en `img/woodpetankers-escudo-{128,320,640}.webp` (fondo transparente) e `img/woodpetankers-icon-{192,512}.png` (icono de app).
La mascota (un murciélago con boina y una bola, apoyado en el escudo) preside la portada de la página del equipo:
`img/woodpetankers-mascota-{600,1100}.webp`, recortada de la imagen original con fondo transparente (modelo ISNet con onnxruntime,
quitando el tono de la arena de los bordes). `img/woodpetankers-og.jpg` (1200 × 630) es la imagen que se ve al compartir
la página. En pantallas de más de 1000 px va a la izquierda del título; en tablet y móvil, encima y centrada.
La web del equipo es deliberadamente básica. La sección `#plantilla` lista los cuatro equipos (Black, Red, Gold y Blue, de la AV Can Tintorer)
con sus jugadores por nombre e inicial del apellido; quien capitanea va primero con la etiqueta «Capitán/Capitana». Para cambiar un jugador,
edita la lista del equipo en `woodpetankers.html` y en `ca/woodpetankers.html`. Resultados y calendario siguen como «Próximamente»: cuando
haya datos, sustituye esas dos tarjetas (en castellano y en catalán). Todo lo que sigue se refiere al juego.

**Foto del grupo** (`#portada`, entre el juego y la plantilla): el montaje de humor del grupo como portada de videojuego,
sola, sin textos, en un marco dorado con paspartú negro (todo con CSS: `.wp-humor-frame` y `.wp-humor-mat` en
`css/equipo.css`). Las imágenes son `img/woodpetankers-humor-{600,900,1170}.webp`: el original es de 1170 × 1280 y se pasó a
WebP con sharp (calidad 88 la grande, 84-86 las otras) y submuestreo de color «inteligente», para que el rótulo en neón no se
emborrone. Al pulsarla se abre en grande en un `<dialog>`, entera en la pantalla: `js/equipo.js` hace que cualquier enlace con
`data-dialogo="id"` abra ese diálogo, que se cierra con Esc, con la × o tocando fuera; sin JavaScript, el enlace abre la imagen
sin más. El diálogo reutiliza los estilos del cartel de la liga (`lg-dialog` en `css/liga.css`) y ajusta su tamaño en
`css/equipo.css` (`.wp-humor-dialog`).

**Próximos torneos** (`#torneos`, arriba en la página del equipo, tras la portada, el Instagram y la foto de Navidad; solo ahí: el usuario no quiere
avisos de torneos en la portada de la web del bar): cada torneo es una «entrada» con el día en grande, los datos
del cartel, cómo apuntarse (el número de Bizum con un botón para copiarlo, y WhatsApp con el mensaje ya escrito) y su
cartel, que se abre en grande (`#torneoCarteles`). Desde el 05-12-2026 está la Melé de Petanca solidaria del domingo 13 de
diciembre de 2026 (8:30 h, Passeig Maragall; todo lo recaudado, para La Marató): sus carteles son
`img/torneo-marato-2026-{cartel,como}-853.webp` (y `-cartel-360` en miniatura). Cada torneo lleva `data-hasta` (fecha y
hora ISO): cuando pasa, `js/equipo.js` lo mueve solo a «Torneos celebrados» (en gris, con el día tachado, el sello
«Celebrado» y sin la inscripción), y si no queda ninguno próximo sale el aviso de que pronto habrá otro (`.wp-torneos-nada`,
con el enlace al Instagram). Sin JavaScript eso no pasa: después del torneo conviene pasar su `<li>` a mano a la lista de
celebrados (`.wp-torneos-lista--pasados`, con la clase `wp-torneo--pasado` y una línea `.wp-torneo-cuando`), en las dos
páginas, y quitar su `SportsEvent` de los datos estructurados. En celebrados están, de más reciente a más antiguo, el II Torneo
Melé Interbarrio (sábado 13-06-2026, pistas Les Colomeres; cartel `img/torneo-interbarrio-2026-cartel-{360,895}.webp`) y
el I (sábado 02-05-2026, mismo sitio; `img/torneo-interbarrio-2026-i-cartel-{360,900}.webp`), que el usuario pidió poner
como torneos pasados (el año sale del día de la semana de los carteles: en 2026, el 2-5 y el 13-6 caen en sábado). Para añadir otro: otro `<li class="wp-torneo">` en la lista, en castellano y en catalán, con sus datos
tal como vienen en el cartel (sin inventar nada).

**Patrocinadores de un torneo** (13-12-2026): la ficha de la Melé de Petanca solidaria lleva la lámina con los logotipos de
sus patrocinadores (`.wp-torneo-patros`, dentro del cuerpo de la ficha, antes de «Organiza…»), que el usuario mandó el día
del torneo: `img/torneo-marato-2026-patrocinadores-{640,1280}.webp`. Se abre en grande (`#torneoPatros`, `.wp-patros-dialog`);
en un móvil la lámina en grande no cabe a un tamaño que se lea, así que se enseña a 760 px de ancho y se desliza de lado
(`.wp-patros-vista`). Sigue en color cuando la ficha pasa a «Torneos celebrados». El texto alternativo nombra los
patrocinadores que se leen con seguridad en la lámina (los logotipos sin nombre legible quedan en «entre otros»): si falta
o sobra alguno, se corrige en el `alt` de las dos imágenes, en las dos páginas.

**Patrocinadores** (`#patrocinador`, entre la plantilla y la liga): desde el 04-12-2026 son dos, la Peluquería de
Caballeros Guillermo y Transportes Osete, S.L., con el título «Nuestros patrocinadores» y una tarjeta cada uno, lado a lado
(uno debajo del otro en menos de 900 px). Guillermo: su estampado sobre un trozo de «sudadera» granate con pespunte (CSS),
su nombre y el botón para llamar (`tel:`); la imagen, `img/patrocinador-guillermo-{600,1200}.webp`, sale de
`tools/patrocinador/estampado.png` con la tinta de un solo color y su transparencia, en WebP sin pérdida. Osete: su logo a
color en un parche claro con pespunte verde (`.wp-sponsor-box--osete`); `img/patrocinador-osete-{400,800}.webp` sale de
`python3 tools/patrocinador/osete.py`, que recorta la captura del logo (`tools/patrocinador/fuente/osete.jpg`, no se publica)
y le quita el fondo blanco (solo el conectado con el borde, para que el blanco de dentro del logo se quede). De Osete no
tenemos teléfono ni web: si llegan, se añaden en su tarjeta (en `woodpetankers.html` y `ca/woodpetankers.html`). Los dos
figuran como `sponsor` en los datos estructurados de la página. En las sudaderas del juego solo va el estampado de Guillermo,
como en la sudadera de verdad.

**Instagram del equipo** (`#instagram`, justo debajo del héroe; el 13-12-2026 el usuario pidió subirlo: había quedado por debajo de la foto de Navidad y de los torneos): un banner que enlaza a <https://www.instagram.com/woodpetankers/>
(el perfil del equipo; el del bar, `@barwoodpeckers`, sigue en el pie de todas las páginas). Lleva el degradado de Instagram, el
escudo dentro de un «círculo de historias» que late (`wp-insta-late`; parado con `prefers-reduced-motion`), el título, el usuario
y una píldora «Abrir Instagram». Todo el banner es un solo enlace: el del título, estirado con `::after`; la píldora es un adorno
(`aria-hidden`). El amarillo y el naranja del degradado quedan detrás del escudo para que el texto blanco caiga sobre el magenta,
el morado y el azul (contraste medido: 4,3 o más en todos los anchos; son textos grandes). En menos de 760 px, el escudo y el
texto van arriba y la píldora debajo, a todo el ancho. Estilos en `css/equipo.css` (`.wp-insta-*`); el clic se mide con el
evento `instagram-woodpetankers`, y el perfil figura como `sameAs` en los datos estructurados del equipo. Para cambiar el
enlace o el usuario, edita el bloque en `woodpetankers.html` y en `ca/woodpetankers.html`.

### La liga (`#liga` en la página del equipo)

La **II Liga Interbarrios de Petanca en Gavà** (temporada 2026-2027, Ajuntament de Gavà) está en la sección `#liga` de
`woodpetankers.html` y `ca/woodpetankers.html`: los próximos partidos de nuestros cuatro equipos (con su puesto), la clasificación, las 15 jornadas (se abre
la próxima según la fecha de hoy, con quién descansa y los aplazados) y la temporada completa de cualquiera de los 15 equipos
(casa o fuera, rival y pista con el color de la leyenda del cartel). La portada del equipo enlaza a la próxima jornada y cada
equipo de la plantilla muestra su próximo partido. Sin JavaScript queda el enlace al cartel oficial.

- **Datos:** `js/liga-datos.js`, un partido por línea, transcrito del cartel (`img/liga-interbarrios-2026-27.jpg`). Se
  comprobó que forman una liga completa: 105 partidos, cada equipo contra los otros 14 una vez y un descanso por jornada.
- **Clasificación:** `CLASIFICACION` al final de `js/liga-datos.js`. Tras cada jornada, cambia `jornada` y copia de la
  tabla oficial los números de cada equipo, una fila por equipo: `[equipo, PJ, PG, PP, puntos, partidas ganadas, partidas
  perdidas, puntos a favor, puntos en contra]`. El orden de las filas da igual: la página ordena por puntos, después por
  average de partidas y después por average de puntos (como la tabla oficial), calcula los average y marca a los nuestros.
  Si una fila no cuadra (ganados + perdidos > jugados), avisa en la consola del navegador.
- **Nuestra pista:** «Can Tintorer» es la pista de Woodpetanker's; en la página lleva el escudo del equipo en lugar del pin
  (`nuestra: true` en `PISTAS`).
- **Nombres en catalán:** la página en catalán usa los nombres de la clasificación oficial (Bruguers, Masia Ca n'Espinós)
  y la de castellano los del cartel del calendario (Brugués, Masia Can Espinós): campo `ca` en `EQUIPOS` y `PISTAS`.
- **Resultados:** añade `r: '3-1'` (local-visitante) al partido; la página lo enseña en la jornada y en la temporada de cada
  equipo (ganado, perdido o empate) y deja de contarlo como próximo.
- **Aplazados:** `aplazado: true` mientras no tenga fecha; con fecha, `aplazado: { j: 6, d: '2026-11-29' }` y una línea con
  `de: 1` en la jornada donde se juega (así está el Blue-Brugués B de la jornada 1).
- **Por confirmar:** la imagen del cartel es pequeña y unas pocas celdas de fecha y hora no se leen: esos partidos salen con
  «Hora por confirmar» y llevan un comentario en `liga-datos.js`. Cuando se sepan, basta con poner `h: '09:00'`.
- **Código:** `js/liga.js` (textos en castellano y catalán) y `css/liga.css`; al cambiarlos, sube su `?v=` en las dos
  páginas. `liga-datos.js` no lleva versión: tras publicar un cambio, puede tardar unos minutos en verse.
- **Probar otra fecha:** `woodpetankers.html?hoy=2027-01-20#liga`. Enlaces directos: `#liga-black`, `#liga-red`,
  `#liga-gold`, `#liga-blue` (temporada de un equipo) y `#liga-j7` (una jornada). Cada navegador recuerda la última vista
  (`localStorage`, clave `wp_liga_vista`).

Juego en 3D con [Three.js](https://threejs.org) r170, alojado en `js/vendor/` (licencia MIT en `js/vendor/three-LICENSE.txt`).
El código está en `js/petanca3d/`:

| Archivo | Qué hace |
|---|---|
| `main.js` | Pantallas (portada, selección, VS, marcador, resultados), turnos, cámara, puntería y CPU |
| `world.js` | La pista y su entorno (texturas de foto en `img/petanca3d/`; el resto, dibujado por código) |
| `retos.js` | Los siete retos del día: calendario, escenas, puntos, medallas, racha y textos (sin nada de 3D) |
| `characters.js` | Carga de los nueve jugadores (Juan, Germán, José, Pilar, Ramón, Elio, Rafa, Juanma y Miguel), poses, retargeting y retratos |
| `physics.js` | Vuelo, caída en la grava, rodadura, choques, tablas y predicción de tiro |
| `audio.js` | Sonido sintetizado (sin archivos de audio) |
| `i18n.js` | Textos en castellano y catalán, y biografías de los personajes |

**Jugadora invitada.** Pilar no es de Woodpetanker's: en `characters.js` lleva `guest: true` y el juego lo dice en su
retrato («Invitada»), en su ficha («Jugadora invitada»), en «Prepara la partida» y en la presentación VS. Para otro invitado,
basta con `guest: true` (los textos `guest` y `guestTag` de `i18n.js` están en femenino).

**Final de la partida.** Acaba justo en los puntos elegidos (13 o 7): la última melé suma solo hasta ahí (de 12, con dos
bolas mejor colocadas, se queda en 13 y no 14), y el aviso de la melé dice lo que sube el marcador.

**Elegir jugador y preparar la partida (dos pasos).** Desde el 05-12-2026, primero «Elige jugador» (`screenSelect`: la
ficha con el apodo, el nombre y las habilidades, los seis retratos y el botón «Jugar con Juan»; con teclado, flechas para
cambiar de jugador e Intro para seguir) y después «Prepara la partida» (`screenSetup`: el elegido, con su retrato y
«Cambiar jugador»; a cuántos puntos, el rival y «¡A la pista!»; Escape vuelve al paso 1). Antes estaba todo en una pantalla
y en el móvil el recuadro de opciones dejaba poco sitio para ver al jugador.

En los dos pasos, el jugador elegido se ve siempre entero (de los pies a la mano del saludo) y sin ningún panel
encima: `frameSel` (en `main.js`) busca el hueco libre más grande que dejan la barra de arriba, el título, la ficha de
habilidades, los retratos, los botones y el recuadro de la partida, y encuadra al jugador en ese hueco. La cámara está siempre a 4,2 m, de frente y
a la altura de su cintura; para llevarlo al hueco se desplaza el centro de la imagen (proyección descentrada,
`camera.setViewOffset`, con `cam.shift`) y se ajusta el ángulo. Se recalcula al girar el móvil o cambiar el tamaño de la
ventana. En el móvil en vertical, la ficha va en una columna estrecha a la derecha, encima de los retratos, con el jugador
a su izquierda, y el recuadro de la partida, abajo; en horizontal, la ficha a la derecha y el recuadro de la partida en la
columna de la izquierda. Comprobado (05-12-2026) de 320 × 568 a 1400 × 900, incluida la ventana de Safari en un iPhone SE
(375 × 553): el elegido ocupa del 32 al 73 % del alto de la pantalla, según el tamaño y el paso. El `import` de `i18n.js`
en `main.js` lleva `?v=` (como `main.js` en la página), para que el navegador no use una copia vieja sin los textos nuevos.

**Jugadores.** Son personas 3D realistas generadas con **MakeHuman** (la extensión MPFB de Blender): malla humana completa con piel,
ojos, cejas, pestañas, dientes, pelo y ropa, y el esqueleto *game_engine* de 53 huesos. Están en `models/*.glb` (1,3-2 MB cada uno).
Juan y Germán se rehicieron el 04-12-2026 con sus fotos actuales (los modelos de antes, con la bandana y el pelo de punta,
están en `woodpeckers_backup_2026-11-14/modelos_2026-12-04_antes_fotos_nuevas/`). Juan se volvió a hacer el 05-12-2026 con
tres fotos de ese día (de frente, de cuerpo entero y de perfil; el modelo de antes, en
`woodpeckers_backup_2026-11-14/modelos_2026-12-05_antes_cara_juan/`): lleva gorra plana de cuadros en crema y barba crespa
(bigote castaño oscuro, mejillas entrecanas y barbilla blanca agrisada), con cejas pobladas y ojos castaños oscuros.
- **Sudadera del equipo:** los seis llevan la sudadera con capucha de Woodpetanker's (granate; la de Pilar, invitada, roja) con el
  escudo pequeño en el lado del corazón; Pilar, que no es del equipo, lleva en su lugar el pájaro carpintero de Woodpecker's
  (el logo de la web, `img/mascota-busto.webp`) en un parche redondo crema con borde rojo, de 7 cm (`tools/parches/pajaro.py`
  hace `tools/parches/woodpeckers-pajaro.png`; en su ficha, `hoodie=dict(logo=…, logo_size=0.07)`), y en la manga
  izquierda, junto al hombro (`logo_at='manga'`), porque en el pecho se lo tapa la bufanda. En MakeHuman no hay sudaderas, así que la crea `make_hoodie` (`tools/mkchars.py`), con los ajustes en `HOODIE`
  (color, cordones y escudo): cuerpo y mangas salen de la piel de cada uno (recortada por el bajo, el escote y los puños,
  separada como tela, suavizada y siempre por fuera del cuerpo y del pantalón), con los pesos de los huesos del cuerpo, así que
  se dobla con las animaciones; canalé en puños y bajo, bolsillo canguro, cuello, capucha bajada sobre la espalda (con su costura
  central y el borde pespunteado), cordones y el escudo en un parche aparte para que se vea nítido (en `characters.js` va en
  `CUTOUT` para recortar su contorno). La parte de arriba de la ropa que llevaban se quita (se queda el pantalón, la falda o las
  mallas). Para generar un jugador sin sudadera: `NOHOODIE=1 blender -b --python tools/mkchars.py -- models <nombre>`.
  Cada jugador puede llevar ajustes propios en `hoodie=dict(…)` de su ficha: Germán tiene `neck_up=0.012` (el escote 1,2 cm
  más arriba), porque con su cuello ancho quedaba demasiado abierto y deformaba el cuello de la prenda. Al generar, la línea
  `SUDADERA: escote…` del registro dice cuánto mide el escote.
  Los estampados de camiseta que dibujaba el juego («EL PUTO AMO» de Juan, «RAMÓN») ya no se usan; `paintPrint` sigue en
  `characters.js` por si se quiere poner un nombre en la espalda.

- **Ramón** (capitán de Woodpetanker's Black, desde el 01-12-2026 en lugar de Pep, que era inventado; su modelo está en
  `woodpeckers_backup_2026-11-14/retirado_2026-12-01_pep/`) también sale de sus fotos, con el mismo método que Juan, en
  `tools/ramonface/`: cara ancha, barba entera oscura con canas en la barbilla, calvo con los lados rapados y su gorra. `fit.py` combina tres fotos: `ramon_a.jpg` (neutra, manda en la
  textura, la boca y los ojos; se descarta la barra del visor del móvil), `ramon_b.jpg` (de frente, sonriendo: forma y el lado
  que la neutra no ve) y `ramon_c.jpg` (de tres cuartos: profundidad; tiene sol en una mejilla, así que apenas pinta). Además
  completa la barba por debajo de la mandíbula pelo a pelo con los colores de su barba y pinta el pelo rapado de lados y nuca
  sin tocar las orejas (grupos `ears` y `scalp` de la malla, que ahora guarda el volcado). Para rehacerlo:
  1. En `tools/ramonface/` deben existir los enlaces a las herramientas de Juan: `for f in node_modules face_landmarker.task lm.html lm.mjs raster.py; do ln -sfn ../juanface/$f $f; done`.
  2. Fotos en `tools/ramonface/photos/` y puntos: `node lm.mjs photos.json photos/ramon_a.jpg photos/ramon_b.jpg photos/ramon_c.jpg`.
  3. Volcado: `JFACE_DUMP=tools/ramonface/ramon_dump.npz blender -b --python tools/mkchars.py -- models ramon`.
  4. Ajuste: `cd tools/ramonface && python3 fit.py ramon_dump.npz . photos/ramon_a.jpg photos/ramon_b.jpg photos/ramon_c.jpg` (revisa `_debug/`).
  5. Modelo y compresión: `blender -b --python tools/mkchars.py -- models ramon` y `sh tools/compress-models.sh ramon`.
  Igual que con Juan, ni sus fotos ni lo que sale de ellas (`ramon_skin.jpg`, `ramon_fit.npz`, `photos.json`) se publican.
- **Gorra de Ramón:** en la biblioteca de MakeHuman no hay gorras, así que la crea `make_cap` (`tools/mkchars.py`): la copa
  sigue la forma de su cabeza (rayos desde el centro del cráneo, suavizados, con holgura arriba y frontal armado) y se corta por
  una línea que va de la frente (`front`, sobre los ojos) por encima de las orejas hasta la nuca (`back`); seis paneles con
  costuras pespunteadas, ojales, botón, abertura trasera en arco con su tira, visera curvada (bajo en `under`) y el escudo de
  Woodpetanker's bordado delante (`crest`). Es negra por su equipo; se cambia en `cap=dict(…)` de su ficha. Va pesada al hueso
  de la cabeza, así que sigue todas las animaciones.
- **Gorra plana de Juan:** la lleva en sus fotos actuales, en lugar de la bandana de camuflaje de antes. Es la de sus
  fotos del 05-12-2026: de cuadro fino en crema dorado (`fabric='cuadros'`: hilos crema con una raya fina gris pardo cada
  4 mm a lo ancho y a lo largo, marcadas y suaves por tramos de 1,6 cm, y entre tramo y tramo un hilo ocre o uno azul
  pálido; `light`, `dark`, `ochre`, `blue` y `period`), con las medidas que `fit2.py` saca de la foto de perfil y de la de frente (las escribe al
  ajustar: alto, largo y ancho de la gorra y altura del borde en la frente y en la nuca): el borde va casi a nivel todo
  alrededor, es 2 cm más ancha que la cabeza con orejas y la visera, corta, queda algo levantada (`tilt` negativo). La
  cara de abajo de la visera lleva un color liso más oscuro (`under`, material `gorra_plana_bajo`): en el juego la visera
  no da sombra y, vista desde abajo (la pantalla de elegir jugador), salía tan clara como la de arriba. La crea
  `make_flatcap` (`tools/mkchars.py`, `flatcap=dict(…)` de su ficha): la copa sigue su cabeza (rayos desde el centro del
  cráneo, como `make_cap`) con más aire a los lados y detrás (`wide`, `deep`), por delante se adelanta hasta apoyarse en la
  visera y arriba queda aplanada (`top`, `flat`). La visera es corta (`brim`), va inclinada (`tilt`, en grados) y la copa
  la tapa casi entera (`cover`). Sin `fabric`, la tela es de espiga gris claro (la que llevaba hasta el 05-12-2026). Va en tres piezas, como las de verdad: el paño de
  arriba con dos costuras a lo largo, la banda de los lados y la nuca, y la visera forrada. `front`, `side` y `back` son la
  altura del borde sobre los ojos, sobre las orejas y en la nuca. Debajo, los lados y la nuca llevan pelo corto entrecano
  pintado en la piel (una cana de cada cuatro pelos, como en la foto de perfil). `make_bandana` sigue en el código y la ficha de la bandana, en un comentario junto a la de Juan.
- **Barba en volumen** (`make_beard`, `beard=dict(fit=…)` en la ficha): la barba larga de Juan y el bigote y la perilla de
  Germán no son solo pintura. Las caras de la piel con barba se copian en una capa pegada a la piel y, sobre ella, varias
  más (`layers`), cada una un poco más fuera (`step`; `step_chin` en la barbilla, donde el pelo es más largo y cuelga).
  Todas comparten una textura dibujada pelo a pelo cuyo canal alfa es la altura de cada mechón: el juego recorta cada capa
  con un umbral más alto (materiales `barba`, `barba_c1`, `barba_c2`… en `characters.js`), así que el contorno queda deshilachado y
  con volumen desde cualquier lado. Dónde hay barba, cuánto sobresale y cuelga y cuánta cana lleva lo dicen los mapas por
  vértice que deja el ajuste de la cara en su `npz` (`beard_cov`, `beard_disp`, `beard_tone`, `beard_chin` y `beard_ok`,
  que impide que la barba se meta en la boca). Para una barba recortada como la de Germán: `sparse=True` (solo los pelos
  dibujados, sin fondo, encima de la que ya trae la textura de la piel) y `fan` (los pelos se abren hacia los lados).
  `lift` es la separación de la capa de abajo; `len`, `len_chin`, `strands`, `mech`, `tint`, `tint_light` y `tint_at`, el
  largo de los pelos, cuántos son, el tamaño de los mechones en la textura, el tinte de los oscuros y el de las canas y
  entre qué claridades se pasa de uno a otro (en Juan, bigote y bajo el labio castaños y canas crema: blancas del todo,
  junto a la piel de las fotos y con la luz del cielo del juego, salían azuladas).
  Ni la barba ni la visera de la gorra plana dan sombra en el juego (`castShadow = false` en `loadCharacter`, `characters.js`):
  el mapa de sombras es grueso y difuminado, y sobre la cara dejaban un cerco gris violáceo en mejillas y ojos que parecía
  un fallo de la textura. La copa de la gorra sí da sombra.
- **Barba de Juan** (`mapas_barba` en `tools/juanface/fit2.py`): la línea de arriba, las zonas (bigote, barbilla, mejillas),
  cuánto abulta y cuelga y su tono salen de sus fotos del 05-12-2026. La comprobación es visual: al ajustar, `fit2.py`
  dibuja la silueta de la cabeza (verde) y la de la barba (amarillo) sobre las tres fotos, vistas por la cámara de cada una
  (`_debug/barba_N.jpg`, `barba_M.jpg` y `barba_O.jpg`); `SOLO_BARBA=1 python3 fit2.py juan_dump.npz .` hace solo eso, sin
  hornear la textura, para retocarla deprisa. Cosas que conviene saber:
  - `BARBA_MENOS` (0): 0 es la barba de esas fotos (la punta, a 2,6 distancias entre ojos por debajo de la línea de los
    ojos, unos 4 cm bajo la barbilla, redonda y ancha). Si se la recorta, súbelo (0,35 = un tercio menos de largo y menos
    grosor) en vez de tocar las medidas.
  - La línea de arriba deja un entrante de piel de 1 cm junto al bigote, cruza la mejilla en diagonal y solo junto a la
    oreja sube, ya como patilla estrecha.
  - Es crespa y con cuerpo: de perfil, el bigote sale casi 1 cm y la barbilla llega tan adelante como la punta de la
    nariz; de frente, de la oreja para abajo ensancha la cara casi 1 cm por lado.
  - A los lados, el borde de la barba sale del contorno de la mandíbula visto de perfil: por detrás, de la patilla (delante
    de la oreja) al ángulo de la mandíbula; por abajo, del ángulo a la barbilla, dos centímetros más abajo. (Calculado solo de
    frente, junto a la oreja quedaban un entrante en el ángulo de la mandíbula y un mechón suelto bajo el lóbulo.)
  - Junto a la boca la barba va fina (el bigote, 7 mm; bajo el labio arranca pegada a la piel y gana cuerpo en 2,5 cm): con
    más grosor, las capas de fuera se despegan del labio y de perfil salen picos delante de la boca. Y la piel del borde de
    abajo del labio cuenta como piel, no como interior de la boca (`a_flor`): tomada por interior, quedaba un hueco
    rectangular sin barba bajo el labio.
  - El tono: el bigote es castaño oscuro y ese oscuro sigue por las comisuras y bajo el labio, como un marco de la boca;
    la barbilla, blanca agrisada (medida en la foto, algo más oscura que la piel: con la luz del juego, un tono más claro
    la deja blanca del todo); las mejillas y la mandíbula, entrecanas.
  Si la cabeza de partida de su ficha es más ancha (`head-fat`, mejillas, cuello), la cara con barba sale más ancha que la
  suya: en su foto de frente mide dos distancias entre ojos a la altura de la boca.
- **Germán** (capitán de Woodpetanker's Gold, desde el 04-12-2026 en lugar de Rosi, que era inventada; su modelo está en
  `woodpeckers_backup_2026-11-14/retirado_2026-12-04_rosi/`) sale de sus fotos, en `tools/germanface/`: corpulento, de cara
  llena y cuadrada, piel morena, cejas pobladas, pelo gris plata echado hacia atrás, y bigote y perilla canosos. Ese mismo
  día se rehízo con dos fotos nuevas. `fit.py` resuelve la forma con seis fotos a la vez y pinta la textura con cuatro y
  un reflejo:
  - `german_f_head.jpg` (F, la más reciente y nítida: lanzando, al sol): manda en la forma de media cara para arriba y en
    la textura (piel, color, cejas, bigote y perilla). Su reflejo (G, lo crea `fit.py`) pinta el lado que la F ve de refilón.
  - `german_a.jpg` (A, primer plano de frente con luz pareja): forma, relleno y la luz de referencia para quitarle a la F las
    sombras del sol.
  - `german_b.jpg` (B, de frente con la boca cerrada): la forma de la boca y la mandíbula.
  - `german_c.jpg` (C, de noche con flash) y `german_d.jpg` (D, en la pista): forma; la C rellena lo poco que no ven las otras.
  - `german_e_head.jpg` (E, con gorra y a la sombra): solo forma, de cejas para abajo.
  Además alisa la piel, suaviza el ceño, pinta pelo gris en el cuero cabelludo, los lados y la nuca (para que entre los
  mechones no asome piel) y deja los mapas del bigote y la perilla para `make_beard`. La línea del
  pelo pintado (`PELO` en `fit.py`, en decímetros) tiene que coincidir con `front`, `side` y `recede` de `quiff` en su ficha
  (en metros). Las fotos `_head` son recortes de la cabeza de fotos de cuerpo entero.
  Para rehacerlo, los pasos de Ramón con `german` (enlaces, volcado, ajuste, modelo y compresión); el ajuste es
  `cd tools/germanface && python3 fit.py german_dump.npz .`, que detecta él mismo los puntos de las fotos que falten en
  `photos2.json`. Si cambian `ph` o `targets` de su ficha (la complexión o los rasgos), hay que repetir el volcado antes
  del ajuste.
- **Pelo de Germán:** todo lo crea `make_quiff` (`quiff=dict(…)` de su ficha), sin el pelo de MakeHuman: largo arriba y
  echado hacia atrás en mechones sueltos, con tupé sobre la frente y entradas en las sienes, y corto y más oscuro en los
  lados y la nuca. Son cuatro capas con una misma textura dibujada pelo a pelo (`_hair_atlas`, con canas de varios tonos):
  - **mechones** (unos 500): cada uno, dos tarjetas cruzadas (una tumbada y otra de canto, más estrecha) que nacen arriba
    de la cabeza, suben hasta la superficie del peinado y siguen por ella hacia atrás. Esa superficie queda a `volume`
    metros del cuero cabelludo sobre la frente (el tupé) y baja hacia la coronilla y los lados. `front`, `side` y `back`
    dicen hasta dónde baja la zona de pelo largo sobre los ojos, las orejas y la nuca, y `recede`, cuánto suben las
    entradas; `length`, `width` y `spacing` son el tamaño y la separación de los mechones; `mess`, cuánto se desvía cada
    uno al azar, y `rebels`, cuántos se salen por arriba;
  - **pelos sueltos** (`wisps`): tarjetas finas que se salen del peinado;
  - **relleno** (`fill_spacing`): mechones cortos y tumbados debajo, para que entre los de arriba no se vea el cuero cabelludo;
  - **lados y nuca** (`fuzz_spacing`, `nape`, `temple`): pelo corto pegado a la cabeza, peinado hacia atrás y abajo, desde
    la patilla (a media oreja) y por detrás de las orejas hasta un poco por debajo de ellas, sin tocarlas (`mix_short` es
    su mezcla de canas).
  Las tarjetas van por las dos caras con las normales desde el centro del cráneo (la luz las trata como un volumen). En
  `characters.js` su material (`pelo_mechones`) va en `CUTOUT`. Como el juego escala a cada jugador por su caja (pelo o
  gorra incluidos), su `height` en `CHARS` es 1,797: así la cabeza queda a la misma altura que con el peinado de antes.
  Si cambia el volumen del pelo hay que recalcularla (altura nueva = altura de ahora × altura del hueso de la cabeza
  antes / después). El peinado anterior (`make_spikes`, de punta) está en el historial de git.
- **José** (José Antonio M., de Woodpetanker's Black, desde el 04-12-2026 en lugar de Toni, que era inventado; su modelo está en
  `woodpeckers_backup_2026-11-14/retirado_2026-12-04_toni/`) sale de dos fotos, en `tools/joseface/`: `jose_a.jpg` (de pie,
  recortada de la de cuerpo entero; manda en la textura) y `jose_b.jpg` (sentado, de frente: forma y el otro lado de la cara).
  Lo propio de su `fit.py`:
  - Las gafas se borran de las fotos antes de hornear (se proyectan los aros, el puente y las varillas con la cámara de cada
    foto y se rellenan los píxeles oscuros de esa franja) y la zona de los cristales no se hornea; la gorra, tampoco.
  - En las dos fotos está hablando, así que para la forma se cierra la boca; en el modelo, los dientes se oscurecen
    (`teeth_dark`) para que no asome una línea blanca entre los labios.
  - Barba entera oscura con canas en la barbilla: se completa por debajo de la mandíbula, se oscurece, se le dibujan pelos y la
    piel de debajo se empuja hacia fuera (7 mm en la barbilla) para darle volumen. Lados y nuca, con pelo corto canoso.
  - Las cejas son las de MakeHuman (`mh_brows`): en las fotos quedan detrás de la montura.
  Para rehacerlo, los pasos de Ramón con `jose` y sus dos fotos; el ajuste es
  `cd tools/joseface && python3 fit.py jose_dump.npz . photos/jose_a.jpg photos/jose_b.jpg`.
- **Gafas de José:** las crea `make_glasses` (`glasses=dict(…)` de su ficha): montura fina de pasta marrón muy oscura, como
  en sus fotos, con aros rectangulares redondeados (superelipse), algo más gruesos arriba (`top`), puente, bisagras y varillas
  que pasan por encima de la oreja sin tocar la cabeza, y cristales casi invisibles (en `characters.js`, el material
  `gafas_lente` es transparente y `gafas_montura` brilla un poco). Grosores: `rim` (aro, 1,9 mm), `depth` (fondo), `bridge`
  (puente) y `temple` (varillas). Van pesadas al hueso de la cabeza.
- **Cojera de José:** cojea un poco de la pierna derecha (en su foto sentado la lleva estirada). En el juego los jugadores no
  caminan, así que se nota en cómo apoya las piernas (`LIMP` en `characters.js`, activado con `limp: 'R'` en `CHARS`; con
  `'L'` se refleja a la otra pierna): de pie carga el peso en la buena y deja la otra recta, un poco adelantada y con la
  punta hacia fuera; agachado para arrimar la estira hacia delante y a un lado, con el talón en el suelo; sentado en el
  banco la estira; en el resto de posturas esa rodilla no se dobla más de `KNEE_MAX`.
- **Gorra del revés:** `make_cap` admite `reverse=True` (José): visera y escudo detrás y la abertura con su tira sobre la
  frente; entonces `front` es la altura del borde en la nuca y `back`, la de la frente. Su pantalón es negro (`pants`:
  recolorea la parte del traje que queda por debajo de la cadera) y los zapatos, marrones (`shoes_tint`).
- **Pilar** (jugadora **invitada**: no es de Woodpetanker's; desde el 04-12-2026 en lugar de Marta, que era inventada; su modelo está en
  `woodpeckers_backup_2026-11-14/retirado_2026-12-04_marta/`) sale de sus fotos, en `tools/pilarface/`: mujer mayor, baja
  y robusta, con sus arrugas (no se alisan: son parte de su cara), pelo canoso corto y pantalón camel. Es la única con la
  sudadera **roja** (petición expresa del 05-12-2026; hasta entonces, azul): `hoodie=dict(color=…, cord=…, drape=200)` en
  su ficha; `drape` hace que la tela caiga recta desde el pecho. Encima lleva su bufanda de Woodpetanker's, como en sus
  fotos: de punto azul marino, de 140 × 11,5 cm, con WOODPETANKER'S en letras blancas a lo largo de cada mitad, el escudo
  del equipo junto a cada punta y flecos blancos de 5 cm. La tela la dibuja `tools/parches/bufanda.py`
  (`tools/parches/woodpetankers-bufanda.png`: el ancho de la imagen es el largo de la bufanda, de la punta de su izquierda
  a la de su derecha) y la pone `_bufanda` (`tools/mkchars.py`, desde `make_hoodie`; `hoodie=dict(scarf=dict(…))`): rodea
  el cuello de la sudadera por detrás, recogida (`neck_width`), y las dos puntas caen sobre el pecho, algo abiertas
  (`spread`), hasta donde da su largo (`length`, `fringe`); se empuja fuera de la sudadera, la capucha y la piel, y pesa
  como la sudadera sin las mangas. Las letras van en el mismo sentido en toda la bufanda: en la punta de su izquierda se
  leen hacia arriba y en la de su derecha hacia abajo, como en sus fotos. En el juego, `bufanda` está en `CUTOUT`
  (`characters.js`) para recortar los flecos. `fit.py` usa `pilar_a.jpg` y `pilar_b.jpg` (la misma foto,
  promediadas: manda en todo, con su reflejo para el otro lado) y `pilar_c.jpg` (de tres cuartos: relieve). El pelo lo crea
  `make_fluff` (`fluff=dict(…)`), porque el de MakeHuman, con la cabeza ajustada, quedaba como un casco suelto: mechones en
  tarjetas que salen de la raya (`part`, a su izquierda) y van hacia su derecha, ahuecados (`volume`), con la frente
  despejada y las orejas tapadas salvo el lóbulo, relleno debajo y una tira de pelo corto en la línea de la frente. Su gris
  (`color`) está medido en la captura del juego, no en la textura: con este sol, un gris neutro sale azulado. Su `height` en
  `CHARS` es 1,531 (la cabeza, a 1,34 m: mide 1,50 m).
  Para rehacerla, los pasos de Ramón con `pilar`; el ajuste es `cd tools/pilarface && python3 fit.py pilar_dump.npz .`
- **Elio** (de Woodpetanker's, desde el 04-12-2026 en lugar de Dani, que era inventado; su modelo está en
  `woodpeckers_backup_2026-11-14/retirado_2026-12-04_dani/`) sale de sus fotos, en `tools/elioface/`: unos 56 años,
  delgado, moreno y curtido, cara enjuta, sombra de barba y gorra negra. Sus fotos son capturas pequeñas, casi todas
  riendo; la textura sale de la más nítida y seria (la cara grande del cartel de la temporada, en una sola tinta azul): su
  gris se convierte en el claroscuro de una piel morena y encima se pinta el color medido en las demás (labios, sombra de
  barba, rubor). La boca y la mandíbula las deciden las fotos en las que está serio. La gorra es `make_cap` con el escudo
  bordado en hilo de plata (`crest_mono`; en sus fotos lleva gorras con logotipos comerciales, que no se reproducen) y
  visera algo más curvada (`brim_arc`); bajo ella asoma pelo corto oscuro (`make_cap_hair`, `cap_hair=dict(…)`).
  `teeth_back` mete los dientes hacia dentro para que no asomen entre los labios. Su `height` es 1,752 (1,74 m).
  Para rehacerlo, los pasos de Ramón con `elio`; el ajuste es `cd tools/elioface && python3 fit.py elio_dump.npz .`
  Ni las fotos de Pilar y Elio ni lo que sale de ellas se publican: de sus dos carpetas solo se sube `fit.py`
  (`.gitignore`).
- **Barriga de Juan y José** (05-12-2026; el usuario dijo que no son tan delgados): solo con formas del tronco
  (`stomach-pregnant-incr`, `measure-waist-circ-incr`, `torso-scale-depth-incr` y, en José, `hip-scale-horiz-incr`), nunca
  subiendo `weight` en `ph`, que cambiaría también la cabeza y la separaría de su ajuste a las fotos. Con más barriga la
  sudadera marcaba el ombligo: `hoodie=dict(drape=10)` (pocas pasadas de `drape`) rellena ese hueco sin que la tela caiga
  recta, como sí hace en Pilar con 200.
- **Cuerpo de Juan** (05-12-2026, con su foto de cuerpo entero): corpulento, ancho de hombros y de pecho, con barriga
  redonda y brazos y piernas gruesos, y vaquero azul oscuro (`pants=dict(color=…, flat=False)`: se oscurece el de serie,
  gastado y claro, sin perder sus pliegues). También solo con formas que no tocan ni un vértice de la cabeza (comprobado
  con los `.target` de MPFB): tronco (`torso-scale-horiz/depth-incr`, `measure-bust/waist-circ-incr`,
  `measure-shoulder-dist-incr`, `stomach-pregnant-incr`), cadera y glúteos, y `upperarm/lowerarm/upperleg/lowerleg-fat-incr`
  de los dos lados. La sudadera, con `drape=40`: con 10, tanta barriga salía como un bulto bajo y redondo. Para comparar
  el cuerpo con la foto, `CUERPO=1 SOLO_BARBA=1 python3 fit2.py juan_dump.npz .` dibuja la silueta del modelo con la cámara
  de la foto de cuerpo entero (`_debug/cuerpo_M.jpg`); sirve de orientación, porque esa cámara sale de la cara y él tiene
  el tronco algo más girado que la cabeza.
- **Color de ojos** (`eyes=(textura, k)` en cada ficha): hasta el 04-12-2026 no se aplicaba a nadie, porque `img_of` no
  encuentra la textura de los ojos de MakeHuman (va a `diffuseIntensity`, no a Base Color); ahora se busca por el nombre del
  nodo (`diffuseTexture`, o `eye_node` de la ficha), y lo mismo para `teeth_dark`. `k` es cuánto se oscurece el iris: con
  0,9 queda castaño; más bajo, casi negro, y con el reflejo del cielo parece gris azulado. El juego aún tiñe los ojos
  (`high-poly` en `characters.js`).
- **Patrocinador en la espalda:** los seis llevan en la espalda de la sudadera el estampado de la Peluquería de Caballeros
  Guillermo (letras, teléfono, sillón y poste de barbero), como la sudadera de verdad. `tools/patrocinador/estampado.png`
  (1763 × 1017, el color de la tinta con transparencia) sale de `python3 tools/patrocinador/extraer.py`, que parte de una foto
  de la espalda (`tools/patrocinador/fuente/espalda.jpg`; sale una persona, así que no se publica): la tinta amarilla se separa
  de la tela con G − 0,3·R y el umbral de Otsu, se corrige la inclinación de la foto (`SHEAR`) y se amplía ×4 con un umbral
  suave. `make_hoodie` lo coloca (`HOODIE['back']`) a 27,5 cm del escote y de unos 31 cm de ancho (según los hombros de cada
  uno), como una pieza aparte 2,4 mm por encima de la tela que sigue sus pliegues y sus huesos (material `patrocinador`, en
  `CUTOUT`). `compress-models.sh` deja su textura en 1024 px.
  Ni las fotos de Germán y José ni lo que sale de ellas (`*_skin.jpg`, `*_fit.npz`, `*_dump.npz`, `photos.json`) se publican.
- Para cambiar el aspecto de un jugador (complexión, rasgos, ropa, pelo…), edita su ficha en `tools/mkchars.py` y regenéralo:
  `blender -b --python tools/mkchars.py -- models juan` (requiere Blender 4.5 con MPFB; tarda unos segundos por jugador).
- **La cara de Juan sale de sus fotos** (`tools/juanface/`), con el mismo método que *Puños de Barrio*: MediaPipe detecta
  478 puntos en cada foto, se resuelve la cámara, la cabeza de MakeHuman se deforma para que esos puntos coincidan (campo RBF)
  y las fotos se proyectan sobre la textura de la piel, con igualado de color. Lo hace `fit2.py` con varias fotos a la
  vez; desde el 05-12-2026 mandan las tres de ese día, hechas en el bar, de cerca y con buena luz:
  - `juan_n.jpg` (N, de frente y de cerca): manda en la forma de frente, la piel, las cejas, los ojos y la barba. La luz le
    da de lado: su lado izquierdo está en sombra, con el azul de un neón detrás, así que la textura de ese lado sale del
    reflejo de la foto (E), o sea, de su lado derecho.
  - `juan_m.jpg` (M, de cuerpo entero, la cara a tres cuartos y vista algo desde arriba): el relieve.
  - `juan_o_perfil.jpg` (O, perfil derecho): MediaPipe no encuentra caras de perfil, así que sus puntos están marcados a
    mano (`PERFIL` en `fit2.py`: nariz, entrecejo, ojo, ceja y oreja). Con ellos se saca la cámara de esa foto
    (`camara_perfil`), que sirve para comprobar el perfil de la nariz y de la barba (`_debug/barba_O.jpg`) y para medir
    la gorra y el cráneo: el de MakeHuman es más alto y más largo por detrás que el suyo, y `CRANEO` lo encoge.
  - `juan_j_head.jpg`, `juan_l_head.jpg` (J y L, de tres cuartos, con la gorra de antes) y `juan_i.jpg` (I, sin gorra; con
    su reflejo, F): las de antes, con poco peso. La I da la frente, que hoy tapa la gorra.
  `fit2.py` recorta la cabeza de las fotos enteras (`RECORTES`) y usa la focal de la cámara que traen (`FOCAL`, del EXIF) y
  el centro de la foto entera como punto principal: en la de cuerpo entero la cabeza queda lejos del centro y la
  perspectiva la estira; con la cámara de verdad eso no acaba en la forma de la cara. En esas fotos la luz viene de
  arriba y la gorra le deja en sombra de las cejas a los párpados de abajo: `sin_sombra_visera` (`multivista.py`) aclara
  esa sombra en la textura, porque en el juego la da su propia gorra.
  En las fotos con gorra no se cree a MediaPipe en lo que no se ve (la frente bajo la gorra, la boca bajo el bigote y la
  mandíbula bajo la barba). Lo que no ve ninguna foto se pinta: pelo corto castaño oscuro entrecano en los lados y la nuca, y barba bajo la
  mandíbula. El resultado (`juan_fit.npz`, con la deformación y los mapas de la barba, y `juan_skin.jpg`, con la textura)
  lo aplica `mkchars.py` automáticamente.
  Para rehacerlo (por ejemplo con una foto mejor):
  1. En `tools/juanface/`: `npm i @mediapipe/tasks-vision@0.10.21 playwright-core` y descarga el modelo
     `face_landmarker.task` de `storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/`.
  2. Pon las fotos en `tools/juanface/photos/` (si una es de cuerpo entero, recorta antes la cabeza: MediaPipe no encuentra
     caras muy pequeñas). Los puntos los detecta el propio `fit2.py` y los deja en `photos2.json`.
  3. Vuelca la malla de Juan: `JFACE_DUMP=tools/juanface/juan_dump.npz blender -b --python tools/mkchars.py -- models juan`
     (solo hace falta repetirlo si cambian `ph` o `targets` de su ficha).
  4. Ajusta y hornea: `cd tools/juanface && python3 fit2.py juan_dump.npz .` (Python con numpy, scipy y opencv; en `_debug/`
     quedan imágenes para revisar el ajuste).
  5. Regenera el modelo y comprímelo: `blender -b --python tools/mkchars.py -- models juan` y `sh tools/compress-models.sh juan`.
  `fit.py` era el ajuste anterior (fotos antiguas `juan_b`, `juan_a` y `juan_d_head`) y sigue haciendo falta: de él salen
  el render, las correspondencias, las cámaras, el campo RBF y el horneado que usan `fit2.py`, `multivista.py` y los ajustes
  de Ramón, Germán y José.
  Ni las fotos ni lo que se deriva directamente de ellas (`juan_skin.jpg`, `juan_fit.npz`, `photos*.json`) se publican:
  están en `.gitignore` y solo viven en la carpeta local. El repositorio lleva el modelo ya hecho (`models/juan.glb`).
- **Ajuste con varias fotos a la vez** (`tools/juanface/multivista.py`; lo usan `fit2.py` y `tools/germanface/fit.py`):
  - `forma`: cada punto de MediaPipe se mueve en 3D lo que mejor explica dónde cae en todas las fotos, así que una de
    frente fija el ancho y el alto y las de tres cuartos, el relieve. Cada foto pesa según lo de frente que ve cada punto,
    y se dice qué zonas se le creen a cada una (por ejemplo, la boca solo a la foto en la que está cerrada).
  - `a_la_piel`: los puntos de los párpados que en el render de frente caen dentro del ojo se llevan al borde del párpado.
    Sin eso se correspondían con el fondo de la cuenca: los ojos salían demasiado abiertos y no había forma de entornarlos.
  - `entornar` deja los párpados con la abertura que se le pida (`OJOS` en cada ajuste: alto / ancho del ojo). El campo que
    mueve la malla es suave, así que una pasada se queda a un tercio del camino: con `pasadas=4` (Juan) llega casi al
    objetivo.
  - `interior_sigue` hace que lo de dentro de la cabeza (cuencas, ojos, dientes y lengua) se mueva con la piel que tiene delante.
  - `sin_luz` e `igualar_luz` quitan de cada foto horneada la luz que traía (sol de lado, sombra de la visera), para que en
    el juego la cara solo tenga la luz del juego.
  - `piel_lisa` y `suavizar_arrugas` quitan manchas y surcos demasiado marcados sin tocar ojos, cejas ni boca, y
    `tono_final` da el tono final de la piel (`TONO` en cada ajuste: saturación, brillo y giro hacia el moreno). La luz del
    juego aclara la piel, así que la textura va algo más morena que en las fotos.
- **Modelos comprimidos.** Después de regenerar un jugador con Blender, comprímelo con `sh tools/compress-models.sh juan`
  (texturas secundarias más pequeñas y geometría con meshopt: unos 2,5-6 MB → 1,3-2 MB por jugador). El juego lleva el
  descompresor en `js/vendor/addons/libs/meshopt_decoder.module.js`. Los originales sin comprimir del 28-11-2026 están en
  `woodpeckers_backup_2026-11-14/models_sin_comprimir_2026-11-28/`.
- **Móvil.** Se juega en vertical y en horizontal: arrastrar el dedo apunta (lados) y da fuerza (hacia atrás), con una guía en
  pantalla y el porcentaje de fuerza; al soltar, lanza (también con el botón «Lanzar»). La trayectoria se dibuja con puntos y el
  boliche lleva un aro para verlo de lejos. Hay botón de pantalla completa (Android y escritorio; el iPhone no lo permite), la
  pantalla no se apaga durante la partida, el móvil vibra al lanzar y en un carreau, y si el teléfono no llega a ~40 fps el juego
  baja la resolución interna por pasos. Se puede instalar como app (ver «Dos jugadores, en red e instalable»).
- **Jugabilidad.** Al soltar el tiro aparece el «toque»: una marca recorre una barra y hay que tocar cuando pasa por el centro;
  el acierto multiplica la dispersión del tiro entre ×0,3 (perfecto) y ×1,8 (`touchStop` en `main.js`). La marca va más rápida
  con poco «temple», en los puntos decisivos y en dificultad alta. Tras cada bola el marcador dice quién tiene el punto y a
  cuántos centímetros, y su bola lleva un aro que late. La CPU decide si arrima o tira según lo cerca que esté tu bola, los
  puntos que llevas, su carácter y las bolas que le quedan (`cpuTurn`). Victorias, racha y mejor arrime se guardan en el
  dispositivo (`localStorage`, clave `wp3d_record`).
- **Animación.** Todos los personajes siguen con la cabeza la bola en movimiento o el boliche (`Rig.look` en `characters.js`),
  el lanzamiento tiene acompañamiento (`follP`/`follS`) y el jugador reacciona al resultado (`fist`, `think`, `sad`).
- **Ojos de Juan.** El color de los ojos (castaño oscuro) y el umbral de las pestañas se fijan en `characters.js`.
  `retouch_beard.py` (retocaba la barba pintada del ajuste antiguo) y la opción `JF_EYES` de `fit.py` no se usan con
  `fit2.py`. Copias de los ajustes anteriores, solo en local: `juan_skin_antes_2026-11-29.jpg`,
  `juan_fit_antes_2026-11-29.npz`, `juan_skin_antes_2026-12-04.jpg`, `juan_fit_antes_2026-12-04.npz`,
  `juan_skin_antes_2026-12-05.jpg` y `juan_fit_antes_2026-12-05.npz`.
- Las poses se animan sobre un esqueleto guía invisible y se copian cada fotograma a los huesos del modelo (`retarget` en
  `characters.js`). Para crear una pose nueva, añádela a `P` con ángulos por articulación.
- Estadísticas y estampado: `CHARS` en `characters.js`. Biografías: `BIO` en `i18n.js`.
Si el dispositivo no puede mostrar 3D (sin WebGL), el juego lo explica y ofrece volver a la web. La antigua petanca 2D se retiró;
hay una copia en `woodpeckers_backup_2026-11-14/retirado_2026-11-28_petanca-2d/`.
Los módulos importados no llevan `?v=`: tras publicar un cambio, GitHub Pages puede tardar unos minutos en servir la versión nueva.

### Dos jugadores, en red e instalable (06-12-2026)

En la portada del juego, **«Dos jugadores»** abre dos modos (`screenTwo` en `main.js`):

- **En este móvil** (`G.mode = 'local'`): el jugador 1 elige, luego el 2 (no puede coger el mismo), y se van pasando el
  móvil; antes de cada tirada sale a quién le toca. Sin dificultad: no hay máquina.
- **Juntos** y **Por internet** (`G.mode = 'online'`, `js/petanca3d/online.js`, como en Puños de Barrio desde el
  08-12-2026). *Juntos*: uno crea la partida y le sale un QR grande que es un enlace al juego
  (`woodpetankers-juego.html?unirse=1234`); el otro lo lee con «Unirse» o con la cámara de fotos del móvil y entra solo
  (`main.js` lo recoge al cargar y lo quita de la dirección). Sin internet se pasa solo a los dos QR que se leen uno al
  otro (la conexión va directa por la WiFi o el punto de acceso de uno de los móviles). *Por internet*: «Partidas
  abiertas» junta las de esta WiFi (marcadas) y las de la lista del servidor, con el nombre opcional de quien la crea
  («Tu nombre», `wpk_p3d_name`); al crearla se elige si es visible para todos o solo con código (`wpk_p3d_public`); el
  otro también puede escribir el código. El que crea la partida lleva las bolas doradas, decide a cuántos puntos se juega
  y sortea quién empieza; cada uno elige su jugador (no el mismo) y ve a quién está mirando el otro.

Cómo va la partida en red (todo en `main.js`, apartado «PARTIDA EN RED»): cada móvil lanza en su turno y manda la tirada
(ángulo, fuerza, efecto y una semilla para el azar); los dos la simulan igual, con la física a pasos fijos de 1/240 s
(`STEP` y `seeded` en `physics.js`), así que la bola se ve rodar sin esperas. El que creó la partida manda las reglas:
cuando las bolas se paran envía dónde han quedado (`settled`, redondeado a 0,01 mm), los puntos de cada melé y el marcador, y
el otro móvil se ajusta a eso (en las pruebas, las dos copias salen iguales hasta 0,01 mm, también entre Chrome y Safari).
Si se corta la conexión con código, el que se unió vuelve solo a la misma partida y le llega tal como estaba (`sync`); con
QR no se puede volver (no hay servidor por el que encontrarse) y el que creó la partida puede seguir contra la máquina.
«Siguiente melé» y «Revancha» esperan a que pulsen los dos. Arriba se ve el estado de la conexión (`#p3dNet`). Para que
el otro móvil no se quede atrás, el gesto «atrás» hay que hacerlo dos veces para salir, y la pantalla no se apaga.

Los módulos de red (`js/petanca3d/net/`: `netplay.js`, `link.js`, `signal.js`, `lan.js`, `relay.js`, `sdp.js`, `qr.js`)
son los de Puños de Barrio v0.95 (`JuegosHTML/tekken/js/net/`), con su servidor en Cloudflare; los ajustes del juego, en
`net/config.js` (`SERVER`, `APP_ID`, `VERSION`, `QR_TAG`). Se importan entre sí con `?v=2`: si se cambia uno, súbelo en
todos (y en `online.js`), para que ningún móvil mezcle ficheros nuevos con otros guardados de antes.

**El servidor de partidas** es el de Puños de Barrio (`multijugador.servidor-multijugador.workers.dev`, un Worker de
Cloudflare cuyo código no está en este repositorio): `wss://…/peerjs` presenta a los móviles con el protocolo de PeerJS
(y guarda la lista de partidas abiertas con `LISTAR`/`NO-LISTAR`, que se lee en `/peerjs/salas?prefijo=woodpetankers-`),
`/turn` da credenciales del TURN de Cloudflare y `/rele/<id>` hace de relé si la conexión directa no se abre en 5 s (el
estado de arriba dice entonces «por el servidor»). **Solo atiende a las webs que tiene permitidas: `https://woodpeckers.es`
tiene que estar en su lista de orígenes**: en el panel de Cloudflare, Workers y Pages → servidor-multijugador →
Configuración → Variables, la variable con la lista separada por comas (desde el 11-12-2026 lleva
`https://woodpeckers.es,https://*.woodpeckers.es`, que cubre también www y un futuro subdominio). Se cambió en el panel,
no con Wrangler: si algún día se despliega el worker con Wrangler, hay que poner la misma lista en su configuración o se
perdería. Si la web no está permitida, `net/servidor.js` lo nota (mira `/turn` una vez) y el juego vuelve al servidor público de PeerJS (`0.peerjs.com`):
código y WiFi funcionan, sin lista de internet, sin relé y sin TURN.
**Si cambias la física, las reglas o los mensajes de la red, sube `VERSION` en `net/config.js`:** dos móviles con versiones
distintas no se conectan (se avisa de que hay que abrirlo con internet para que se actualice) y en la lista de la WiFi la partida sale como «otra versión».
Servicios externos (solo en este modo; ver la política de privacidad): el servidor de partidas en Cloudflare (o, si no
atiende, el de PeerJS), STUN de Google y Cloudflare, y el TURN de Cloudflare o el relé del servidor si la conexión directa
no es posible. El lector de QR usa `BarcodeDetector` si el navegador lo tiene y, si no, jsQR; los QR se dibujan con
qrcode-generator (`js/vendor/qr/`: jsQR, Apache 2.0, licencia en `LICENSE-jsQR`; qrcode-generator, MIT, de Kazuhiko Arase).
La cámara necesita https (en la web publicada, sí).

**Instalable y sin conexión.** `woodpetankers.webmanifest` (y el de `ca/`) con iconos normales y «maskable»
(`img/woodpetankers-icon-maskable-{192,512}.png`: el escudo al 66 % sobre el fondo oscuro, para que Android lo recorte en
círculo sin cortarlo) e `img/woodpetankers-icon-180.png` para el iPhone. En la portada del juego siempre está el botón «Instalar
el juego» (salvo si ya se ha abierto desde su icono), y la página del equipo tiene «Instalar como app», que abre el juego
con `?instalar=1`. Los dos abren un panel (`js/petanca3d/install.js`): «Instalar ahora» si el navegador deja instalar
desde la página (Chrome, Edge, Samsung…) —encima, lo que trae la app: juego en red por internet o con QR, sin conexión y desde su icono—; si no, los pasos para ese aparato (iPhone/iPad, Android con Chrome, Samsung
Internet, ordenador con Chrome o Edge, Mac con Safari, Firefox), y los de los demás plegados. **Solo se instala el juego:**
desde el 11-12-2026 las páginas del bar ya no enlazan `site.webmanifest`, así que la web del bar no se ofrece como app. `sw.js` guarda el juego (solo el juego) la primera vez: lo pesado (jugadores 3D, Three.js, texturas,
fuentes) se sirve desde el móvil; las páginas, el código y los estilos se piden primero al servidor (5 s como mucho) para
que un cambio publicado se vea en seguida. Sin conexión se juega contra la máquina y con dos en el mismo móvil; en red, con
los QR. El service worker solo se registra en https; para probarlo en local, `?sw=1`.

**Pruebas** (en `tools/red/`, con Playwright; `mocksignal.mjs` hace de servidor de partidas sin internet, con su lista,
`/turn` y el relé):

```bash
GAME_ROOT=$PWD node tools/red/prueba_red.mjs /tmp/capturas wifi chromium es   # wifi | inet | code | rele | link | enlace | qr; el 2.º móvil chromium | webkit; es | ca
GAME_ROOT=$PWD node tools/red/prueba_local.mjs /tmp/capturas es               # contra la máquina, dos en el mismo móvil, instalar y sin conexión
```

(Playwright tiene que estar al lado de los scripts o en un `node_modules` superior.) `prueba_red.mjs` juega una partida
entera con dos navegadores y comprueba que las bolas quedan en el mismo sitio en los dos, corta la WiFi a media partida,
pide la revancha y sale; tarda unos 4 minutos. `inet` comprueba la lista de internet y «Solo con código»; `prueba_app.mjs` juega en red desde el juego servido por su service worker, como la app instalada. `rele` impide
la conexión directa y la partida entera va por el relé; `link` lee el QR-enlace de «Juntos» y `enlace` lo abre como la
cámara de fotos. Para las pruebas, el juego admite `?norender=1` (no dibuja), `?rapido=N`
(el tiempo N veces más deprisa), `?sig=ws://…` (otro servidor de partidas), `?lankey=…` (la «WiFi» de la prueba) y
`?netdebug=1` (mensajes `[net]` en la consola). Falta probarlo con móviles de verdad: misma WiFi, código, QR sin datos, y
Android con iPhone.

### Clasificación, liga online, reto del día y logros (12-12-2026)

Todo en `js/petanca3d/liga.js` (textos en castellano y catalán al principio, en `L`) y su servidor en `tools/liga/`:
un **Cloudflare Worker con base de datos D1** (`woodpetankers-liga`), aparte del servidor de partidas. Si el servidor no
está o no contesta, el juego sigue igual: solo lo dicen las pantallas de la clasificación.

- **Entrar es opcional**: «Perfil y logros» → guardar un apodo (2 a 16 caracteres, único, con filtro de
  insultos). El móvil crea un id y una clave al azar (`wpk_p3d_liga`); el servidor guarda solo un SHA-256 de la clave.
  Sin apodo guardado no se envía nada (tener un nombre para «Por internet» no basta). Desde ese panel: el código para
  llevarse el perfil a otro móvil y «Borrar mi perfil» (se borra todo; los rivales ven «Jugador retirado»).
- **Clasificación** (portada → «Clasificación»): liga (general y del mes), reto del día (hoy y ayer), rachas contra la
  máquina por dificultad (mes y siempre) y bola más cerca (mes y siempre). Tu fila marcada y, si no estás entre los 50
  primeros, al final; tocando una fila se abre la ficha del jugador (división, puntos, últimas partidas, rivales).
- **Liga online**: cuenta toda partida terminada de «Juntos» o «Por internet» entre dos jugadores con apodo. Al
  conectar, cada móvil manda al otro su id, apodo, puntos y división (mensaje `liga`); el anfitrión pone el id de la
  partida en `start` (`G.ligaMatch`). Al acabar, **los dos móviles mandan el resultado** y solo cuenta si coinciden
  (si no llega el del otro en 40 s, no cuenta). Elo: se empieza con 1000; K = 40 las 10 primeras partidas y 24 después;
  se multiplica por 1 + 0,5 × diferencia / puntos de la partida; ±1 como mínimo. Divisiones: Aprendiz (< 900), Barrio,
  Pista (1050), Club (1200) y Leyenda (1350). La pantalla final enseña los puntos subiendo o bajando, el cambio de
  división, el puesto y el cara a cara. Si se sigue contra la máquina porque el rival se ha ido, no cuenta nada.
- **Reto del día** (portada): el mismo escenario para todos, sacado de la fecha de Madrid (`semillaReto`): el boliche
  ya en la pista y dos bolas de un «rival del día»; tres bolas para dejar una lo más cerca posible. Tres intentos
  oficiales al día (cuenta el mejor); un intento cuenta desde la primera bola aunque se deje a medias (se cierra el
  juego → sin marca); después, a practicar sin que cuente.
- **Contra la máquina**: al acabar se envían el marcador, la racha de esa dificultad y la mejor bola; el final dice en
  qué puesto entras. Sin conexión se guarda en `wpk_p3d_cola` y se envía después.
- **Logros** (en el móvil, `wpk_p3d_logros`, sin servidor): primera victoria, carreau, fanny, remontada, 5 seguidas,
  ganar en Difícil, a 1 cm, reto, podio del reto, debut en la liga, 10 victorias de liga, Club, Leyenda y ganar con los
  seis jugadores. Salen con un aviso arriba, de uno en uno.
- **Compartir** (pantallas finales): una imagen de 1080 × 1350 con el escudo y el resultado, a `navigator.share`
  (WhatsApp, Instagram…); si el navegador no puede, se descarga.

**Publicar el servidor** (una vez; hace falta la cuenta de Cloudflare del servidor de partidas):

1. Panel de Cloudflare → *Storage & Databases* → **D1** → *Create* → nombre `woodpetankers-liga`. En la base, pestaña
   *Console*, pega el contenido de `tools/liga/schema.sql` y ejecútalo.
2. *Workers & Pages* → *Create* → *Worker* → nombre `woodpetankers-liga` → *Deploy*; luego *Edit code*, pega
   `tools/liga/worker.js` y *Deploy*.
3. En el worker, *Settings* → *Bindings* → *Add* → *D1 database*: nombre de la variable `DB`, base `woodpetankers-liga`.
4. *Settings* → *Variables and Secrets*: `ORIGENES` (texto) con
   `https://woodpeckers.es,https://*.woodpeckers.es,https://altorrecillas.github.io`, y `ADMIN_TOKEN` (*Secret*) con una
   contraseña larga (sirve para ocultar, renombrar o borrar apodos y como sal secreta del límite de envíos).
5. Comprueba `https://weathered-wildflower-df4b.servidor-multijugador.workers.dev/salud` (el Worker se quedó con el nombre que puso Cloudflare, `weathered-wildflower-df4b`) → `{"ok":true,…}`. Esa es la dirección
   que usa el juego (`LIGA_URL` en `liga.js`); si el worker queda en otra, cámbiala ahí.

Con wrangler es lo mismo: `npx wrangler d1 create woodpetankers-liga` (pega el id en `tools/liga/wrangler.toml`),
`npx wrangler d1 execute woodpetankers-liga --remote --file tools/liga/schema.sql`,
`npx wrangler secret put ADMIN_TOKEN` y `npx wrangler deploy` dentro de `tools/liga/`. Para quitar un apodo ofensivo:
`curl -X POST …/admin/ocultar -H "Authorization: Bearer <ADMIN_TOKEN>" -d '{"apodo":"…"}'` (también `mostrar`,
`renombrar` con `{apodo, nuevo}` y `borrar`).

**Pruebas** (en local, sin tocar Cloudflare; wrangler 4 pide Node 22):

```
WRANGLER=…/node_modules/wrangler/bin/wrangler.js WRANGLER_NODE=…/node22 node tools/liga/prueba_liga.mjs   # el servidor (139 comprobaciones)
LIGA=http://127.0.0.1:8787 SITE=http://127.0.0.1:8765 node tools/liga/prueba_juego.mjs /tmp/capturas        # el juego con el servidor
```

`prueba_juego.mjs` necesita el worker en marcha con una base nueva (`wrangler dev --local --port 8787`, tras crear las
tablas con `d1 execute --local --file schema.sql`) y la web servida en otro puerto; el juego admite `?liga=<dirección>`
para usar otro servidor.

### Movimiento de espera, cámara de la tirada, banco y sudadera (12-12-2026)

Todo en `js/petanca3d/characters.js` (el animador, `Rig`, y los arreglos de malla al cargar) y `main.js` (cámara y banco).

- **El «balanceo raro» de los jugadores parados era un fallo**: lo que se sumaba a la pose en cada fotograma (respiración,
  mirada) se arrastraba al siguiente, y la respiración, pensada para 1°, mecía el pecho 10° a 60 Hz y 20° a 120 Hz. Ahora
  la pose (`Rig.base`) va aparte de lo que se le suma, y sale igual a 30, 60 y 120 Hz.
- **Movimiento de espera**, cada jugador a su ritmo: respiración (inspira más deprisa de lo que espira), el peso que pasa
  de una pierna a otra cada 10–15 s con la cadera y los hombros compensando y **los pies clavados** (se mueven menos de
  1,5 mm), un vistazo a los lados de vez en cuando, brazos que cuelgan. José carga siempre en la pierna buena.
- **Manos**: los dedos venían rectos, de maniquí; `relaxHands` los recoge hacia la palma al cargar y `Rig.hands` los
  abre al saludar o celebrar, los cierra en el puño de «¡buena!» y los curva alrededor de la bola (`rig.hold`).
- **Al elegir jugador**, el elegido saluda con la mano (`rig.wave()`) y mira a la cámara.
- **La tirada, en tercera persona** (`TCAM`, `throwCam`): al lanzar, la cámara se acerca por detrás del que lanza, por
  encima del hombro de la bola (un encuadre para móvil en vertical y otro para pantalla ancha, y distintos para arrimar
  —agachado— y tirar —de pie—). Al salir la bola se queda un instante a su espalda y luego va tras ella; mientras la
  sigue, gira más deprisa de lo que se mueve (`cam.kLook`) para que la bola no se salga por arriba. Con «reducir
  movimiento» activado en el sistema, la cámara no se acerca.
- **El banco reacciona** (`shotGrade`, `benchReact`): con un carreau o una bola pegada al boliche levantan los brazos y
  aplauden; si se saca una bola rival o se arrima bien llevándose el punto, aplauden; si la bola se va fuera o la melé es
  nula, manos a la cabeza o niegan con ella; con un tiro que no da a nada, alguno niega. Cada uno a su aire y con su
  retraso (`rig.react(pose, segundos, [otra, segundos])`, `rig.no()`); poses nuevas `sitClap` y `sitSad`.
- **La sudadera por detrás** (`fixSeat`, al cargar cada modelo): el modelo la ceñía al cuerpo y se marcaba la raja del
  culo, sobre todo al agacharse (cada lado del bajo seguía a su muslo). Ahora se rellena el hueco entre las nalgas, del
  punto más salido hacia abajo la tela cae casi a plomo, la parte baja de la espalda va con la cadera de una pieza, y se
  rehacen las normales. La tela tiene grosor y varias capas (dos mitades, elástico): para no montarlas, se mira la
  espalda desde atrás como una foto de profundidad y todo lo que hay bajo cada milímetro se mueve lo mismo. El parche del
  patrocinador se mueve con la tela que tiene debajo. No se tocan los `.glb`.

Para las pruebas automáticas: `window.__p3d.pausa(fn)` para el juego, ya dibujado, en el fotograma en que `fn()` se
cumple (`pausa(null)` lo reanuda), y `__p3d.benchReact('great' | 'good' | 'bad' | 'awful')`.

### Retoques de los jugadores tras compararlos con las fotos, y más calidad de imagen (12-12-2026)

**Jugadores** (`characters.js`; las fotos no salen del ordenador y los `.glb` no se tocan: son retoques al cargar, sobre
una copia de la textura, y se configuran en `CHARS`):

- **Ojos** (`darkEyes`, los seis): la textura los trae ámbar y al sol salían claros, casi verdes; se oscurece el iris a
  castaño oscuro, como en las fotos, y se apaga un punto el blanco del ojo.
- **José**: la barba salía gris clara y desvaída; ahora es oscura y cerrada en mejillas y bigote y gris en el mentón
  (`toneBeard`, `beard` en `CHARS`). Las cejas (malla aparte) salían a trozos por encima de las gafas: ahora van fundidas
  con la piel y con más cuerpo.
- **Juan**: la barba (pelo por capas) era casi toda clara; se oscurece de la boca hacia arriba —patillas, mejillas,
  bigote— y el mentón sigue blanco (`shadeBeard`, color por vértice; `beardTop`).
- **Pilar**: la piel salía anaranjada y dura; ahora menos saturada y más clara (`toneSkin`, `skin`). El pelo, gris acero
  en vez de gris beis (`hair`).
- **Germán**: el pelo salía casi blanco; ahora gris plata (`hair`).
- Sin tocar, a propósito: Ramón lleva gorra en el juego (en sus fotos va sin ella) y Pilar la sudadera roja (en las fotos,
  rebeca morada). El peinado de Pilar es más voluminoso que en las fotos: cambiarlo es rehacer la malla del pelo.

**Calidad de imagen** (`world.js`, `main.js`):

- **Sombras el doble de nítidas**: el mapa de sombras del sol estaba en diagonal respecto a la pista y cubría 26 × 30 m.
  Ahora va alineado con la pista y cubre solo el recinto (`SHADE` en `world.js`: de la pared a la valla, unos 12 × 27 m)
  en un mapa el doble de alto que de ancho: 1024 × 2048 en móviles modestos y 2048 × 4096 en el resto. Cada punto de
  sombra mide 1,3 cm en el móvil (antes 2,7) y 0,65 cm en ordenador (antes 0,7, con la mitad de memoria que antes). Lo
  de fuera del recinto no recibe sombra arrojada (la pared de ladrillo del fondo ya no lleva la sombra del pino).
- **Sombras de contacto** (`makeBlob`, `setBlob`, `feetBlobs` en `main.js`): una mancha oscura y difusa bajo cada bola,
  bajo el boliche y bajo cada pie, para que «pisen» el suelo; se abre y se apaga al levantarse del suelo.
- **Móviles potentes** (`strong`: 8 GB de memoria según el navegador o, si no lo dice, 6 núcleos; pantalla de densidad 2
  o más): dibujan a 2 píxeles por punto en vez de 1,5 y con el mapa de sombras grande. Si no van sueltos,
  `adaptQuality` baja la resolución (el doble de deprisa si va muy lento) y, con la resolución ya baja, las sombras a la
  mitad.
- Texturas de la ropa y del estampado con filtro anisótropo 8: el patrocinador de la espalda se lee de refilón.

### Gestos y parpadeo, cara con más detalle, peinado de Pilar y grava de cerca (12-12-2026)

Los seis modelos (`models/*.glb`) se han regenerado con `tools/mkchars.py` (Blender 4.5 + MPFB; el generador reproduce
byte a byte los modelos anteriores, así que solo cambia lo que sigue). Pesan entre 1,6 y 2,4 MB (antes, 1,3–2,1).
El service worker pasa a `wp-juego-v12` para que los juegos instalados se bajen los modelos nuevos.

- **Gestos y parpadeo.** `mkchars.py` añade al `.glb` diez formas («morph targets») hechas con las unidades de expresión
  de MakeHuman (vienen con MPFB): `blink`, `slit`, `wide`, `smile`, `open`, `down`, `upper`, `browUp`, `browIn` y
  `browDown` (diccionario `GESTOS`). Blender no exporta formas si aplica modificadores, así que se inyectan después de
  exportar (`gestos_al_glb`), casando cada vértice del `.glb` con el de Blender por su posición. Las llevan la piel y lo
  que va pegado a la cara: pestañas, cejas de José, barba por capas de Juan y Germán (siguen a la piel) y dientes (siguen
  a la mandíbula). El cierre de cada ojo se calibra por jugador (`_cierre`): con los ojos de cada uno, la forma de serie
  se quedaba corta o se pasaba (Pilar, con los ojos entornados, cierra con 0,4; Ramón, con 0,75). `NOGESTOS=1` las omite.
  En el juego (`Face` y `GESTO` en `characters.js`): parpadean cada 2–7 s, cada uno a su ritmo; sonríen al ser elegidos,
  al aplaudir y al celebrar (con dientes: `joy`), ponen cara de pena con una bola mala y fruncen el ceño al apuntar. A
  José, Pilar y Elio se les oscurecieron los dientes al generarlos (`teeth_dark`); al sonreír se aclaran (`teeth` en
  `CHARS`). Un modelo sin formas sigue funcionando (sin gestos).
- **Cara con más detalle.** En la textura de la piel (2048 px) la cara ocupa 410 × 614 px. El modelo lleva además la cara
  sola a 820 × 1228 (`cara_detalle`): el mismo recuadro ampliado, enfocado y con grano fino de piel; va en el hueco de la
  textura emisiva de la piel y el juego la usa dentro del recuadro (`faceDetail`, fundida en el borde). No añade detalle
  que no esté en las fotos, salvo el grano: sacar más detalle real exigiría rehacer el ajuste de cada jugador con sus
  fotos al doble de resolución (las pieles base de MakeHuman son de 2048 px). `NOCARA=1` la omite.
- **Peinado de Pilar**: más corto, pegado y algo revuelto (`fluff` en `mkchars.py`: `volume`, `length`, `mess`); sube 2,4 cm
  sobre la cabeza (antes 3,5) y mide 18,5 cm de ancho (antes 20,3).
- **Grava de cerca** (`gravelGrains`, `addGrains` en `world.js`): sobre la foto de la grava (2 mm por punto) va una capa de
  piedrecitas dibujadas, a 0,45 mm por punto, que cambia el color y añade relieve; su media es gris neutro, así que de
  lejos no cambia nada. En la pista, la franja de grava y el suelo de alrededor.

Para regenerar un jugador: `blender -b --python tools/mkchars.py -- models <nombre>` y `sh tools/compress-models.sh <nombre>`
(el Blender 4.5 de este ordenador está en `~/.local/opt/blender-4.5.14-linux-x64/blender`). Para las pruebas,
`CH[id].face.fixed = { smile: 1, … }` fija la cara de un jugador (`null` la suelta).

### El banco, en primer plano en el móvil en vertical (13-12-2026)

Con el móvil en vertical la imagen solo abarca unos 28° de ancho y el banco, a un lado de la pista, queda fuera: no se
veía a los sentados aplaudir ni lamentarse. Ahora, cuando reaccionan, la cámara corta un momento al banco, como en una
retransmisión, y vuelve a donde estaba (`benchCut`, `frameSeated`, `BS` y `BCAM` en `main.js`):

- **Tras una tirada**: 1,65 s (2 s si es muy buena). Con una tirada muy buena o muy mala sale siempre; con una buena o una
  mala, no siempre (8 de cada 10 si la tirada es de quien juega en ese móvil, algo menos de la mitad si no) ni dos veces
  seguidas; con la última bola de la melé no sale, porque sale enseguida al medir.
- **Al acabar la melé**, cuando el banco celebra: 1,3 s, y vuelve a la medición (las medidas se esconden mientras).
- **Tres planos**: cada banco de cerca (dos personas: se les ve la cara) o los dos a la vez; se elige el banco donde más
  se mueven. El encuadre se calcula con los que están sentados y el ancho de la pantalla.
- El juego espera a que acabe el plano antes del turno siguiente (`BS.hold`). En red, cada móvil decide por su cuenta si
  lo enseña: el anfitrión retrasa el turno y el que se une aguanta mientras lo que le llega (`BS.until`, en `netPump`).
- En horizontal no cambia nada: ahí el banco ya se ve al fondo al apuntar.

Probado con un móvil de 412 × 860 en una partida de verdad (corta, espera y vuelve; los mandos, ocultos; la medición,
intacta) y con una partida entera en red con los dos móviles en vertical.

### Sentarse a la medida (13-12-2026)

Con el banco en primer plano se vio que Pilar no estaba bien sentada: la postura de sentado bajaba la cadera lo mismo a
todos, en proporción a la estatura, y ella tiene las piernas proporcionalmente más cortas. La cadera le quedaba a 38 cm
del suelo (el asiento está a 47): los listones le pasaban por encima de los muslos y tenía los pies hundidos en el suelo.
A Germán se le hundían los pies 4 cm y a José, el talón de la pierna estirada, 14.

Ahora cada uno se sienta a su medida (`seatFit` y `seatUnder` en `characters.js`). La primera vez que alguien se sienta
se mide, con el modelo ya sentado, cuánto hay de la articulación de la cadera a la parte de abajo del muslo (1–6 ms), y
con eso y el largo de sus piernas (`ch.leg`, medido al cargar) se calcula la altura de la cadera, la inclinación del
muslo para que la planta llegue justo al suelo y, para la pierna que José no dobla, la inclinación con la que apoya el
talón. Pilar queda con la cadera a 55 cm, los muslos cayendo 15° hacia la rodilla y las puntas de los pies apoyadas,
como se sienta en un banco quien no llega bien al suelo. A los otros cinco apenas les cambia: las suelas, a ras de suelo.
No hay números por jugador: si se regenera un modelo, se vuelve a medir solo.

### Rafa, Juanma «El Titi» y Miguel; escenario más realista (25-12-2026)

**Tres jugadores más** (nueve en total), con la sudadera granate del equipo:

- Entradas `rafa`, `juanma` y `miguel` en `C` (`tools/mkchars.py`), en `CHARS` (`characters.js`) y en `BIO` (`i18n.js`).
  **Inventado, a falta de que lo diga el equipo:** estaturas, edades, valores de juego, los apodos «Mano Fina» (Rafa) y
  «Buen Ojo» (Miguel) y los tres textos de presentación. «El Titi» sí es el apodo de Juanma.
- La cara sale de dos fotos de cada uno (frente y perfil) con `tools/rafaface/fit.py`, que es el ajuste común a los tres:
  `tools/juanmaface/fit.py` y `tools/miguelface/fit.py` lo cargan y le pasan su configuración (`CFG`). Las fotos y todo lo
  que sale de ellas (recortes, `*_dump.npz`, `*_fit.npz`, `*_skin.jpg`, `_debug/`) **no se publican**: `.gitignore` deja pasar
  solo `fit.py` de cada carpeta.
- Para rehacer uno (de uno en uno): `JFACE_DUMP=tools/<n>face/<n>_dump.npz blender -b --python tools/mkchars.py -- <dir> <n>`
  (volcado de la cabeza), `cd tools/<n>face && python3 fit.py <n>_dump.npz .` (ajuste), otra vez Blender sin `JFACE_DUMP`
  y `sh tools/compress-models.sh <n>`.
- Miguel: en sus fotos enseña los dientes o se ríe, y con esa boca salía con cara de enfado. Su boca es la de MakeHuman
  (`sin_boca` en su `CFG`), con las comisuras algo hacia arriba y las cejas un poco levantadas (`targets`); bigote y barba
  sí son los de la foto. Lleva gafas de pasta en 3D y pelo corto arriba con entradas (`quiff`).
- Con nueve, siete miran: cuatro se sientan (al azar en cada partida) y los demás están de pie junto a los bancos
  (`STAND_SPOTS` y `setupSpectators` en `main.js`).
- Pantalla de elegir: nueve fichas en una fila en ordenador y en dos filas (5 + 4) en el móvil; los retratos de las fichas
  encuadran igual con la pantalla en vertical (`makePortraits`).
- Caché del juego instalado: `wp-juego-v14`. El logro «todos» pide ganar con los nueve.

**Escenario** (`world.js`), todo dibujado por código, sin archivos nuevos:

- Pinos piñoneros de copa redondeada (con sombra propia por debajo, textura de acículas, corteza y ramas) y arbolito con
  hojas sueltas de otoño, en vez de bolas de pocas caras.
- Fachadas con ventanas de verdad (hueco en sombra, marco, cristal que refleja el cielo, persianas a distinta altura,
  alféizar, balcones con barandilla) y revoco con manchas suaves; edificio del fondo de ladrillo visto.
- Muro y pilares de mampostería dibujada (la foto de piedra repetida en espejo hacía dibujos simétricos).
- Hiedra con hojas de tres lóbulos, césped de briznas finas de varios verdes, paseo de losas con junta, valla de alambre
  más fino y cielo con nubes.

### Movimientos más naturales y jugadores en negro en el iPhone (25-12-2026)

- **Cambiar de postura** (`Rig.update`, `LAG` en `characters.js`): dos filtros seguidos, así que arranca desde parado,
  acelera y frena; y cada parte a su ritmo (cadera y tronco delante; hombros, codos, muñecas y cabeza detrás). La idea
  viene de las transiciones con inercia de Puños de Barrio.
- **Aplaudir:** las manos se separan, chocan y rebotan; una manda más que la otra, cada jugador a su ritmo, y el pecho y
  la cabeza acompañan. **Brazos arriba:** empujones que se van apagando, en vez de un temblor.
- Los que miran de pie (`afoot`) también reaccionan: `clap`, `cheer` y `sad`.
- **Memoria en el móvil:** los nueve jugadores y el escenario ocupaban 577 MB de texturas. `shrinkTextures` carga a la
  mitad las de más de 512 puntos (249 MB). La textura de detalle de la cara no se toca. Solo en móvil.
- **Contexto gráfico perdido** (`webglcontextrestored` en `main.js`): se recarga el juego. La partida en curso se pierde.
- **Blender:** los modelos publicados están hechos con 4.5.14 LTS. Con 5.3.1 el generador también funciona (necesita MPFB
  en `~/.config/blender/5.3`), pero el archivo que sale no es idéntico.

### Mover Woodpetankers a `woodpetankers.woodpeckers.es`

GitHub Pages admite **un dominio por repositorio**, así que el subdominio necesita un repositorio propio (por ejemplo `woodpetankers`):

1. Copia al repositorio nuevo, con la misma estructura de carpetas:
   `woodpetankers.html` → `index.html` (web del equipo), `woodpetankers-juego.html` tal cual, lo mismo en `ca/`, `css/equipo.css`, `js/site.js`,
   `js/equipo.js`, `css/liga.css`, `js/liga.js`, `js/liga-datos.js`,
   `sw.js`, las imágenes `img/woodpetankers-*`, `img/patrocinador-guillermo-*` y `img/liga-interbarrios-2026-27*`, los dos `woodpetankers.webmanifest`
   (cambia en ellos `start_url`/`id` a `./` y quita `scope`), y además `js/petanca3d/`, `js/vendor/`,
   `js/analytics.js`, `models/`, `img/petanca3d/`, `img/mascota-busto.webp`, `css/fonts.css`, `css/base.css`, `css/petanca3d.css`,
   `fonts/`, `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `site.webmanifest` y `.nojekyll`.
2. Crea en ese repositorio un archivo `CNAME` con `woodpetankers.woodpeckers.es` y activa Pages como en la web principal.
3. En el DNS de `woodpeckers.es` añade un registro **CNAME**: nombre `woodpetankers`, valor `<tu-usuario>.github.io`.
4. En las dos páginas del juego, cambia los enlaces de vuelta a la web por direcciones completas (`https://woodpeckers.es/`,
   `https://woodpeckers.es/ca/`) y actualiza `canonical`, `og:url` y `hreflang`. Haz lo mismo con los dos enlaces `index.html`
   de `js/petanca3d/main.js` (pantalla de «sin 3D»).
5. En la web principal, cambia `woodpetankers.html` por `https://woodpetankers.woodpeckers.es/` (portada, arcade, carta y `petanca.html`),
   quita los archivos del juego y saca sus dos entradas de `sitemap.xml`.
6. Analítica: añade `woodpetankers.woodpeckers.es` a `DOMAINS` en `js/analytics.js` (si no, no se registran visitas).

## Mantenimiento

- **Dos idiomas:** cada página en castellano tiene su gemela en `ca/`. Cualquier cambio de contenido hay que hacerlo en las dos.
- **Pendiente:** completar titular y NIF en los avisos legales (castellano y catalán) y sustituir las fotos de stock de la carta por fotos propias.

## Retos del día variados y cara nueva de Miguel (25-12-2026)

- **Siete retos** (`js/petanca3d/retos.js`): Al boliche, Bolos, La diana, Limpia la pista, La escalera, Carreau y Sin fallo.
  Cada semana salen los siete barajados, sin repetir dos días seguidos, y el mismo para todos (sale de la fecha). La ficha del
  reto y la del final anuncian el de mañana con cuenta atrás. Hay medallas de bronce, plata y oro (`MEDALLAS`, calibradas
  simulando tres niveles de jugador) y racha de días, guardadas en el móvil (`wpk_p3d_retos`).
- **`DESDE`** es el primer día con retos variados; antes sale siempre «Al boliche». Tiene que ser posterior al día en que se
  publique, para no mezclar en la clasificación marcas de dos retos distintos.
- **Servidor**: no cambia. Los puntos viajan como `2900 − puntos` en el mismo campo de los centímetros (menos es mejor).
- **Probar uno**: `woodpetankers-juego.html?reto=bolos` (o `diana`, `limpia`, `escalera`, `carreau`, `sinfallo`, `arrimar`);
  solo de práctica, no cuenta.
- **Miguel**: cara rehecha con una foto nueva de frente y seria (`focal_a`, porque no es un recorte de una foto entera), la
  montura de las gafas marcada a mano para borrarla de la piel (`gafas.trazos`) y, como la foto es borrosa de cerca, poros y
  pelos de barba nítidos encima (`detalle`). Pelo en arco, castaño con los lados canos, y gafas más finas (`forma`, en
  `make_glasses`). La boca sigue siendo la de MakeHuman, con las comisuras hacia arriba.

## Versión del juego y escudo al inicio (25-12-2026)

- La versión se ve abajo a la derecha (`VERSION`, en `js/petanca3d/main.js`). Empieza en la 0.32 y **se sube con cada mejora
  del juego que se publica** (0.33, 0.34…), junto con el `?v=` de `main.js` en los dos HTML.
- Es la única versión: el modo en red usa la misma (`ponVersion`, en `js/petanca3d/net/config.js`). Dos móviles con versiones
  distintas no pueden jugar entre sí; se les pide que actualicen (cerrar y volver a abrir el juego).
- El escudo de arriba vuelve a la pantalla principal del juego. Con una partida a medias pregunta antes («¿Dejar la partida?»).
  En la pantalla principal lleva a la página del equipo (en el móvil no hay otro enlace a la web).

## La pista, como la de verdad (0.34, 25-12-2026)

Rehecha con dos fotos de la pista del 13-11-2026 (sin personas; solo se publican las texturas sacadas de ellas):

- `tablon.webp`: la viga burdeos de los bordes, enderezada. `manchas.webp`: las manchas de tierra de la grava, en su sitio, vistas
  desde arriba (se multiplican sobre `grava.webp`; `macro` en `addGrains`). El tono dorado de la grava es `DORADA`.
- `muro.webp` y `muro_n.webp` (relieve), `corten.webp` y `tejas.webp`: materiales fotografiados de Poly Haven, de licencia CC0
  (`rock_wall_15`, `rust_coarse_01`, `clay_roof_tiles_02`); el muro lleva los colores medidos en el de verdad.
- El tope del fondo es de tablones (no de acero), detrás del muro hay un edificio de acero oscuro (no de ladrillo), el cielo está
  limpio, los bloques quedan más lejos, y la hiedra, los pinos, los bancos y la jardinera se han rehecho.
- `photoTex` descarga cada imagen una sola vez, aunque la usen varios materiales.

## El entorno, con fotos de verdad (0.35, 26-12-2026)

Hecho con once fotos y un vídeo del sitio (los originales no se publican; solo lo que sale de ellos, sin personas):

- `panorama.webp` (4096 × 810, con el cielo transparente): cuatro fotos cosidas, de la casa amarilla al bloque de la derecha. Va en
  un cilindro centrado donde se hicieron, así que desde ahí todo cuadra con lo que está en 3D. Se han quitado la persona que
  pasaba, las farolas y el arbolito (van en 3D), y lo que tapan los muros.
- `muro_blanco.webp`: el muro con su hiedra y su humedad, enderezado; el último tramo, del vídeo. `piedra_real.webp` (con su
  relieve, `piedra_real_n.webp`) y `pilar.webp`: el muro de piedra, del vídeo. `seto.webp`, `bloque_blanco.webp`, `escalon.webp`.
- En 3D, con medidas calculadas de las fotos: el muro de piedra con su puerta, las farolas, el arbolito sin hojas con sus tutores
  y su jardinera, la valla, los juegos del parque de perros y la escalera con la franja granate.
- Ya no se usan `muro.webp`, `muro_n.webp` ni `tejas.webp`.

## En partida, la pista despejada (0.36, 26-12-2026)

Mientras se juega (`body.p3d-playing`) no salen ni «Volver a la web» ni el idioma: se sale por el escudo, que lleva a la portada del juego. El cartel
del turno se apaga a los 2,4 s (`setTurn`) y queda encendida la ficha de quien tira (`.p3d-hud[data-turno]`). En el móvil, además, con
el marcador en fichas pequeñas a los lados y la fuerza en una línea; la ayuda de cómo se lanza se va
después de la primera bola (`p3d-ya-lanzo`).

## El animador del balcón (0.37, 26-12-2026)

En los buenos puntos y los buenos tiros (`shotGrade` «good» o «great») la cámara ya no va al banco: gira al bloque de la derecha de la pista y se
acerca a un balcón donde un animador baila con pompones (`balconCut` en `main.js`; 2,9 s o 4 s). Desde la 0.38 se turnan: un buen punto el
animador y el siguiente los del banco (`BS.balcon`). Los del banco salen también en las tiradas malas, al medir y si el animador aún no se ha descargado. Con «reducir movimiento» no hay corte.

- El personaje es **inventado**, no representa a nadie: `tools/mkchars.py`, entrada `animador` (sin fotos), con el uniforme que hace `make_uniform`
  (telas en `tools/animador/`). Se genera con Blender y se comprime con `tools/compress-models.sh animador`.
- `js/petanca3d/animador.js`: el balcón en 3D, colocado sobre el de la panorámica (solo encaja visto desde `OJO`), los pompones y el baile.
- Se carga 1,5 s después de la portada y entra en la lista para jugar sin conexión.
