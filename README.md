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
| `sw.js` | Caché del juego: guarda en el móvil los modelos 3D y el motor para que la segunda visita cargue al instante. No toca el resto de la web. **Al cambiar un modelo o Three.js, sube `VERSION`** |
| `petanca.html` | Solo redirige a `woodpetankers.html` (la web del equipo): era la antigua petanca 2D y así no se rompen los enlaces que ya circulan |
| `aviso-legal.html`, `politica-privacidad.html`, `politica-cookies.html` | Páginas legales en castellano |
| `ca/` | Las mismas páginas en catalán (legales: `avis-legal.html`, `politica-privacitat.html`, `politica-cookies.html`) |
| `404.html` | Página de error, bilingüe (GitHub Pages la usa automáticamente) |
| `css/` | `base.css` (común; incluye las `@font-face`), un CSS por página (`home`, `carta`, `arcade`, `equipo`, `petanca3d`) y `burger.css` (animación de las hamburguesas) |
| `js/` | `site.js` (común), `analytics.js` (Umami), y un JS por página. Los textos que genera el JS están en un diccionario castellano/catalán al principio de cada archivo |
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

## Analítica (Umami Cloud, sin cookies)

Está integrada pero **desactivada** hasta configurar el identificador:

1. Crea una cuenta en <https://cloud.umami.is> (plan Hobby, gratuito) eligiendo la **región UE**. No se puede cambiar después, y la política de privacidad dice que los datos están en la UE.
2. **Settings → Websites → Add website**, dominio `woodpeckers.es`.
3. Copia el **Website ID** en `WEBSITE_ID`, dentro de `js/analytics.js`. Si el *Tracking code* de Umami muestra otra URL de script, cópiala en `UMAMI_SRC`.
4. Sube `?v=` de `analytics.js` en los HTML y publica.

El script solo se carga en `woodpeckers.es` (nunca en local ni en `*.github.io`), respeta «Do Not Track» y etiqueta las visitas con el idioma (`es`/`ca`).
Además registra estos clics como eventos: `llamar`, `email`, `como-llegar`, `ver-carta`, `abrir-google-maps`, `ver-resenas-google`,
`web-equipo`, `tablero-numero`, `ver-carta-completa`, `carta-favorita` (con la propiedad `num`), `google-maps-perfil`, `instagram`, `facebook`, `jugar-serpiente`, `jugar-almacen`, `jugar-carpintero`, `jugar-rompemuros`, `jugar-woodpetankers`, `cambiar-idioma` (con la propiedad `idioma`) y `404-inicio`.
Para medir un enlace nuevo, añádele `data-umami-event="nombre"`.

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

**Patrocinador** (`#patrocinador`, entre la plantilla y la liga): el estampado de la Peluquería de Caballeros Guillermo sobre
un trozo de «sudadera» granate con pespunte (CSS), una línea de texto y el botón para llamar (`tel:`). La imagen,
`img/patrocinador-guillermo-{600,1200}.webp`, sale de `tools/patrocinador/estampado.png` con la tinta de un solo color y su
transparencia, en WebP sin pérdida (así pesa la mitad). También figura como `sponsor` en los datos estructurados de la página.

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
| `world.js` | La pista y su entorno, modelados a partir de fotos reales (texturas en `img/petanca3d/`) |
| `characters.js` | Carga de los seis jugadores (Juan, Germán, José, Marta, Ramón y Dani), poses, retargeting y retratos |
| `physics.js` | Vuelo, caída en la grava, rodadura, choques, tablas y predicción de tiro |
| `audio.js` | Sonido sintetizado (sin archivos de audio) |
| `i18n.js` | Textos en castellano y catalán, y biografías de los personajes |

**Jugadores.** Son personas 3D realistas generadas con **MakeHuman** (la extensión MPFB de Blender): malla humana completa con piel,
ojos, cejas, pestañas, dientes, pelo y ropa, y el esqueleto *game_engine* de 53 huesos. Están en `models/*.glb` (1-1,5 MB cada uno).
Juan está modelado a partir de sus fotos: cara redonda, cejas pobladas, perilla con bigote y ojos marrones. El 01-12-2026 se le
afinó un poco la cara (menos volumen de cabeza y mejillas, menos papada y algo de pómulo: `targets` y `weight` de su ficha); su
textura y su ajuste a las fotos no cambiaron.

- **Sudadera del equipo:** los seis llevan la sudadera con capucha granate de Woodpetanker's con el escudo pequeño en el lado del
  corazón. En MakeHuman no hay sudaderas, así que la crea `make_hoodie` (`tools/mkchars.py`), con los ajustes en `HOODIE`
  (color, cordones y escudo): cuerpo y mangas salen de la piel de cada uno (recortada por el bajo, el escote y los puños,
  separada como tela, suavizada y siempre por fuera del cuerpo y del pantalón), con los pesos de los huesos del cuerpo, así que
  se dobla con las animaciones; canalé en puños y bajo, bolsillo canguro, cuello, capucha bajada sobre la espalda (con su costura
  central y el borde pespunteado), cordones y el escudo en un parche aparte para que se vea nítido (en `characters.js` va en
  `CUTOUT` para recortar su contorno). La parte de arriba de la ropa que llevaban se quita (se queda el pantalón, la falda o las
  mallas). Para generar un jugador sin sudadera: `NOHOODIE=1 blender -b --python tools/mkchars.py -- models <nombre>`.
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
- **Bandana de Juan:** en vez de pelo lleva una bandana de camuflaje como en su foto más reciente. La crea `make_bandana`
  (`tools/mkchars.py`): recorta la superficie de la cabeza por una línea curva (frente, encima de las orejas, nuca),
  la separa unos milímetros con el borde enrollado, le añade nudo y puntas detrás y hornea el camuflaje con ruido 3D
  (colores medidos en la foto; se cambian en `bandana=dict(palette=…, front=…, back=…)` de su ficha). Debajo, patillas,
  laterales y nuca llevan pelo rapado pintado en la piel.
- **Germán** (capitán de Woodpetanker's Gold, desde el 04-12-2026 en lugar de Rosi, que era inventada; su modelo está en
  `woodpeckers_backup_2026-11-14/retirado_2026-12-04_rosi/`) sale de cuatro fotos con el mismo método, en `tools/germanface/`:
  pelo gris plata de punta, bigote y perilla canosos y ojos castaño claro. `fit.py` combina `german_a.jpg` (primer plano muy
  nítido: ojos, cejas, nariz y piel; lleva un filtro de color, así que su tono se iguala al de B), `german_b.jpg` (la boca y la
  forma de la parte baja de la cara), `german_c.jpg` y `german_d.jpg` (forma y lo que no ven las otras). Además pinta el pelo
  corto canoso de los lados (de la patilla a media oreja delante; detrás, hasta abajo) y de la nuca, con los grises de sus fotos.
  Para rehacerlo, los pasos de Ramón con `german` y sus cuatro fotos; el ajuste es
  `cd tools/germanface && python3 fit.py german_dump.npz . photos/german_a.jpg photos/german_b.jpg photos/german_c.jpg photos/german_d.jpg`.
- **Pelo de Germán:** todo lo crea `make_spikes` (`spikes=dict(…)` de su ficha), sin el pelo de MakeHuman, en tres capas
  con una misma textura dibujada pelo a pelo (`_hair_atlas`, 1024 × 512: ocho mechones de punta hechos de 300 pelos que
  convergen en una a tres puntas y acaban a alturas distintas, con canas de varios tonos, raíz en sombra y un brillo de
  gomina, y cuatro de pelo corto):
  - **puntas** (unas 400): tres tarjetas cruzadas por mechón, de la parte de arriba de la cabeza hacia arriba y un poco
    atrás, con curva y un leve giro; más largas en la coronilla y más cortas hacia los bordes (`front`, `side` y `back` dicen
    hasta dónde baja la zona sobre los ojos, las orejas y la nuca; `length`, `width` y `spacing`, su tamaño y separación);
  - **relleno** (`fill_spacing`): mechones cortos debajo, para que entre las puntas no se vea el cuero cabelludo;
  - **lados y nuca** (`fuzz_spacing`, `nape`): pelo corto pegado a la cabeza, hacia arriba y atrás, desde la patilla (a media
    oreja) y por detrás de las orejas hasta un poco por debajo de ellas, sin tocarlas.
  Las tarjetas van por las dos caras con las normales desde el centro del cráneo (la luz las trata como un volumen). En
  `characters.js` su material va en `CUTOUT`. Como el juego escala a cada jugador por su caja (puntas incluidas), su
  `height` en `CHARS` es 1,81: así la cabeza queda donde estaría con 1,78.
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
  478 puntos en la foto, se resuelve la cámara, la cabeza de MakeHuman se deforma para que esos puntos coincidan (campo RBF) y
  la foto se proyecta sobre la textura de la piel, con igualado de color. Se combinan tres fotos:
  - `juan_b.jpg` (primer plano, la más nítida): textura de casi toda la cara; los cigarrillos se enmascaran y se reconstruyen.
  - `juan_a.jpg` (neutra): los labios.
  - `juan_d_head.jpg` (la más reciente, recortada de `juan_d.jpg`): manda en la forma de la parte baja de la cara, el tono
    de piel, las marcas de la edad y la barba actual (más extensa y canosa en la barbilla, que se dibuja pelo a pelo). El resultado
  (`juan_fit.npz` con la deformación y `juan_skin.jpg` con la textura) lo aplica `mkchars.py` automáticamente.
  Para rehacerlo (por ejemplo con una foto mejor):
  1. En `tools/juanface/`: `npm i @mediapipe/tasks-vision@0.10.21 playwright-core` y descarga el modelo
     `face_landmarker.task` de `storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/`.
  2. Pon las fotos en `tools/juanface/photos/` y detecta los puntos: `node lm.mjs photos.json photos/juan_b.jpg photos/juan_a.jpg photos/juan_d_head.jpg`
     (si una foto es de cuerpo entero, recorta antes la cabeza: MediaPipe no encuentra caras muy pequeñas).
  3. Vuelca la malla de Juan: `JFACE_DUMP=tools/juanface/juan_dump.npz blender -b --python tools/mkchars.py -- models juan`.
  4. Ajusta y hornea: `cd tools/juanface && python3 fit.py juan_dump.npz . photos/juan_b.jpg photos/juan_a.jpg photos/juan_d_head.jpg`
     (Python con numpy, scipy y opencv; en `_debug/` quedan imágenes para revisar el ajuste).
  5. Regenera el modelo: `blender -b --python tools/mkchars.py -- models juan`.
  Ni las fotos ni lo que se deriva directamente de ellas (`juan_skin.jpg`, `juan_fit.npz`, `photos.json`) se publican:
  están en `.gitignore` y solo viven en la carpeta local. El repositorio lleva el modelo ya hecho (`models/juan.glb`).
- **Modelos comprimidos.** Después de regenerar un jugador con Blender, comprímelo con `sh tools/compress-models.sh juan`
  (texturas secundarias más pequeñas y geometría con meshopt: unos 2,5-3 MB → 1-1,5 MB por jugador). El juego lleva el
  descompresor en `js/vendor/addons/libs/meshopt_decoder.module.js`. Los originales sin comprimir del 28-11-2026 están en
  `woodpeckers_backup_2026-11-14/models_sin_comprimir_2026-11-28/`.
- **Móvil.** Se juega en vertical y en horizontal: arrastrar el dedo apunta (lados) y da fuerza (hacia atrás), con una guía en
  pantalla y el porcentaje de fuerza; al soltar, lanza (también con el botón «Lanzar»). La trayectoria se dibuja con puntos y el
  boliche lleva un aro para verlo de lejos. Hay botón de pantalla completa (Android y escritorio; el iPhone no lo permite), la
  pantalla no se apaga durante la partida, el móvil vibra al lanzar y en un carreau, y si el teléfono no llega a ~40 fps el juego
  baja la resolución interna por pasos. Desde el navegador se puede «Añadir a pantalla de inicio» y se abre a pantalla completa.
- **Jugabilidad.** Al soltar el tiro aparece el «toque»: una marca recorre una barra y hay que tocar cuando pasa por el centro;
  el acierto multiplica la dispersión del tiro entre ×0,3 (perfecto) y ×1,8 (`touchStop` en `main.js`). La marca va más rápida
  con poco «temple», en los puntos decisivos y en dificultad alta. Tras cada bola el marcador dice quién tiene el punto y a
  cuántos centímetros, y su bola lleva un aro que late. La CPU decide si arrima o tira según lo cerca que esté tu bola, los
  puntos que llevas, su carácter y las bolas que le quedan (`cpuTurn`). Victorias, racha y mejor arrime se guardan en el
  dispositivo (`localStorage`, clave `wp3d_record`).
- **Animación.** Todos los personajes siguen con la cabeza la bola en movimiento o el boliche (`Rig.look` en `characters.js`),
  el lanzamiento tiene acompañamiento (`follP`/`follS`) y el jugador reacciona al resultado (`fist`, `think`, `sad`).
- **Barba y ojos de Juan.** Después de `fit.py` hay que ejecutar siempre `python3 tools/juanface/retouch_beard.py`: convierte la barba
  que genera el ajuste (un parche gris de borde duro) en una barba entrecana con pelo dibujado y bordes degradados, y quita los
  dientes pintados en los labios. El color de los ojos (castaño oscuro) y el umbral de las pestañas se fijan en `characters.js`.
  `fit.py` admite una foto extra solo para la forma de los párpados (`JF_EYES=photos/…`); se probó con una frontal antigua y no
  mejoraba, así que no se usa. Copias: `juan_skin_antes_2026-11-29.jpg` y `juan_fit_antes_2026-11-29.npz`.
- Las poses se animan sobre un esqueleto guía invisible y se copian cada fotograma a los huesos del modelo (`retarget` en
  `characters.js`). Para crear una pose nueva, añádela a `P` con ángulos por articulación.
- Estadísticas y estampado: `CHARS` en `characters.js`. Biografías: `BIO` en `i18n.js`.
Si el dispositivo no puede mostrar 3D (sin WebGL), el juego lo explica y ofrece volver a la web. La antigua petanca 2D se retiró;
hay una copia en `woodpeckers_backup_2026-11-14/retirado_2026-11-28_petanca-2d/`.
Los módulos importados no llevan `?v=`: tras publicar un cambio, GitHub Pages puede tardar unos minutos en servir la versión nueva.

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
