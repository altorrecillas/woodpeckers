-- ============================================================
-- Woodpetanker's · clasificación y liga online (Cloudflare D1)
-- Se puede ejecutar las veces que haga falta: solo crea lo que falte.
--   Panel de Cloudflare: D1 → woodpetankers-liga → Console → pegar y ejecutar.
--   Wrangler: npx wrangler d1 execute woodpetankers-liga --remote --file schema.sql
-- ============================================================

-- Jugadores: un apodo por móvil. La clave nunca se guarda: solo su SHA-256.
CREATE TABLE IF NOT EXISTS jugadores (
  id          TEXT PRIMARY KEY,                -- 32 hex, lo genera el móvil
  clave_hash  TEXT NOT NULL,                   -- SHA-256 (hex) de la clave del móvil
  apodo       TEXT NOT NULL,
  apodo_norm  TEXT NOT NULL UNIQUE,            -- sin mayúsculas ni acentos: «Ramón» = «ramon»
  elo         INTEGER NOT NULL DEFAULT 1000,
  mejor_elo   INTEGER NOT NULL DEFAULT 1000,
  partidas    INTEGER NOT NULL DEFAULT 0,      -- partidas de liga confirmadas
  ganadas     INTEGER NOT NULL DEFAULT 0,
  racha       INTEGER NOT NULL DEFAULT 0,      -- >0 ganando seguidas, <0 perdiendo seguidas
  oculto      INTEGER NOT NULL DEFAULT 0,      -- 1 = fuera de todas las tablas (lo decide el administrador)
  creado      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS jugadores_elo ON jugadores (oculto, partidas, elo);

-- Partidas contra la máquina (rachas y «bola más cerca»)
CREATE TABLE IF NOT EXISTS cpu (
  n         INTEGER PRIMARY KEY AUTOINCREMENT,
  jugador   TEXT NOT NULL,
  dif       TEXT NOT NULL,                     -- easy | normal | hard
  gano      INTEGER NOT NULL,
  yo        INTEGER NOT NULL,
  maquina   INTEGER NOT NULL,
  mejor_cm  REAL,                              -- su bola más cerca del boliche en esa partida (cm)
  carreaux  INTEGER NOT NULL DEFAULT 0,
  racha     INTEGER NOT NULL DEFAULT 0,        -- su racha de victorias en esa dificultad al acabar
  mes       TEXT NOT NULL,                     -- AAAA-MM (hora de Madrid)
  fecha     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cpu_racha ON cpu (dif, mes, jugador, racha);
CREATE INDEX IF NOT EXISTS cpu_cerca ON cpu (mes, jugador, mejor_cm);
CREATE INDEX IF NOT EXISTS cpu_jugador ON cpu (jugador);

-- Reto del día: tres intentos por jugador y día
CREATE TABLE IF NOT EXISTS reto (
  jugador  TEXT NOT NULL,
  dia      TEXT NOT NULL,                      -- AAAA-MM-DD (hora de Madrid)
  intento  INTEGER NOT NULL,                   -- 1, 2 o 3
  cm       REAL NOT NULL,
  tiradas  TEXT,                               -- JSON con las tiradas del intento
  fecha    TEXT NOT NULL,
  PRIMARY KEY (jugador, dia, intento)
);
CREATE INDEX IF NOT EXISTS reto_dia ON reto (dia, jugador, cm);

-- Liga online: lo que cuenta cada móvil de una partida
CREATE TABLE IF NOT EXISTS liga_informes (
  partida   TEXT NOT NULL,
  jugador   TEXT NOT NULL,
  rival     TEXT NOT NULL,
  yo        INTEGER NOT NULL,
  el        INTEGER NOT NULL,
  objetivo  INTEGER NOT NULL,
  carreaux  INTEGER NOT NULL DEFAULT 0,
  mejor_cm  REAL,
  fecha     TEXT NOT NULL,
  PRIMARY KEY (partida, jugador)
);

-- Liga online: la partida ya cerrada (confirmada por los dos, o con discrepancia)
CREATE TABLE IF NOT EXISTS liga_partidas (
  partida   TEXT PRIMARY KEY,
  estado    TEXT NOT NULL,                     -- procesando | confirmada | discrepancia
  a         TEXT,                              -- quien envió primero (NULL si luego borró su cuenta)
  b         TEXT,                              -- el otro (NULL si luego borró su cuenta)
  a_tantos  INTEGER,
  b_tantos  INTEGER,
  objetivo  INTEGER,
  ganador   TEXT,
  a_delta   INTEGER,
  b_delta   INTEGER,
  a_res     TEXT,                              -- JSON: el resultado tal como lo ve «a»
  b_res     TEXT,                              -- JSON: el resultado tal como lo ve «b»
  mes       TEXT NOT NULL,
  fecha     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS liga_a ON liga_partidas (a, estado, fecha);
CREATE INDEX IF NOT EXISTS liga_b ON liga_partidas (b, estado, fecha);
CREATE INDEX IF NOT EXISTS liga_mes ON liga_partidas (estado, mes);

-- Límite de envíos por minuto. No se guarda la IP: solo un resumen (SHA-256 de la IP, el día y una sal),
-- que cambia cada día y no permite volver a la IP. Las filas de más de 10 minutos se borran solas.
CREATE TABLE IF NOT EXISTS limites (
  ip      TEXT NOT NULL,                       -- resumen de la IP, no la IP
  minuto  INTEGER NOT NULL,
  n       INTEGER NOT NULL,
  PRIMARY KEY (ip, minuto)
);
