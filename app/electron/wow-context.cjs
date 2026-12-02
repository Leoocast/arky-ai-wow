// Contexto del juego: busca el archivo que escribe el addon de Arky (SavedVariables),
// lo vigila y convierte los datos en texto para la IA.
const fs = require('node:fs');
const path = require('node:path');
const { parseSavedVariables } = require('./lua-sv.cjs');
const icons = require('./wow-icons.cjs');
const { tr } = require('./i18n.cjs');
const auctionData = require('./auction.cjs');
const marketData = require('./market.cjs');
const characters = require('./characters.cjs');

// El mercado se lee del archivo de Auctionator solo cuando cambia (ver market.cjs).
const readMarket = marketData.createMarketReader();

const { money } = auctionData;

// Dónde suele estar WoW: la carpeta "World of Warcraft" en cualquier unidad. Dentro hay una carpeta por cada versión
// del juego instalada (_forever_, _retail_, _classic_era_…).
const WOW_ROOTS = [
  'Program Files (x86)\\World of Warcraft',
  'Program Files\\World of Warcraft',
  'World of Warcraft',
  'Games\\World of Warcraft',
  'Juegos\\World of Warcraft',
  'Blizzard\\World of Warcraft',
  'Battle.net\\World of Warcraft',
  'Program Files (x86)\\Battle.net\\World of Warcraft',
];
// Las versiones del juego, en el orden en que se buscan: WoW Forever primero (es para la que está hecho Arky).
const GAME_DIRS = ['_forever_', '_retail_', '_classic_era_', '_anniversary_', '_classic_'];
// Cómo se llama cada una en la interfaz y para la IA.
const GAME_NAMES = {
  _forever_: 'WoW Forever',
  _retail_: 'Retail',
  _classic_era_: 'Classic Era',
  _anniversary_: 'Classic Anniversary',
  _classic_: 'Classic',
};
// La carpeta de cada «Versión del juego» de Ajustes (las de prompt.cjs), por orden de preferencia. Hardcore y Classic
// Era van en el mismo cliente.
const VERSION_DIRS = {
  'WoW Forever': ['_forever_'],
  'Retail (Midnight)': ['_retail_'],
  'Classic Era / Anniversary': ['_classic_era_', '_anniversary_'],
  Hardcore: ['_classic_era_', '_anniversary_'],
  'MoP Classic': ['_classic_'],
};
// GAME_DIRS con las carpetas de la versión `version` delante (la que dice el jugador gana a WoW Forever).
const dirsFor = (version) => [...new Set([...(VERSION_DIRS[version] || []), ...GAME_DIRS])];
// ¿Es el nombre de la carpeta de una versión del juego? (_forever_, _retail_, _ptr_…)
const isGameDirName = (name) => /^_\w+_$/.test(name);

// Nombre de la carpeta del addon (WoW exige que coincida con el del .toc) y de su archivo de datos.
const ADDON_NAME = 'ArkyAI';
// Archivo de datos del addon en cada cuenta (WTF\Account\<cuenta>\SavedVariables\ArkyAI.lua).
const SV_FILE = `${ADDON_NAME}.lua`;

/** ¿Es la carpeta del juego (la que tiene Interface, WTF o el ejecutable de WoW)? */
function isWowFolder(dir) {
  if (!dir) return false;
  try {
    if (fs.existsSync(path.join(dir, 'Interface')) || fs.existsSync(path.join(dir, 'WTF'))) return true;
    return fs.readdirSync(dir).some((f) => /^wow.*\.exe$/i.test(f));
  } catch {
    return false;
  }
}

/**
 * Convierte la carpeta que elija el jugador en la de una versión del juego: vale la carpeta "World of Warcraft"
 * (se entra en la de `version`, la «Versión del juego» de Ajustes, o si no está, en la primera de GAME_DIRS que
 * haya), la de una versión (_forever_, _retail_…) o algo de dentro (Interface, AddOns, WTF). '' si no lo es.
 */
function normalizeWowPath(input, version = '') {
  let dir = String(input || '').trim().replace(/^"(.*)"$/, '$1').replace(/[\\/]+$/, '');
  if (!dir) return '';
  for (let i = 0; i < 3; i++) {
    const base = path.basename(dir).toLowerCase();
    if (['addons', 'interface', 'wtf', 'account'].includes(base)) dir = path.dirname(dir);
    else break;
  }
  for (const name of dirsFor(version)) {
    const inner = path.join(dir, name);
    if (isWowFolder(inner)) return inner;
  }
  return isWowFolder(dir) ? dir : '';
}

/** La carpeta de la versión `version` («Retail (Midnight)»…) instalada junto a `wowPath`; '' si no está. */
function dirForVersion(wowPath, version) {
  const dirs = gameDirs(wowPath);
  for (const name of VERSION_DIRS[version] || []) {
    const dir = dirs.find((d) => path.basename(d).toLowerCase() === name);
    if (dir) return dir;
  }
  return '';
}

/**
 * La «Versión del juego» de Ajustes que va con la carpeta `dir`: `current` si ya es la suya (Hardcore y Classic Era
 * comparten _classic_era_) y, si no, la primera que la use. '' si no es la de una versión conocida.
 */
function versionForDir(dir, current = '') {
  const base = path.basename(dir || '').toLowerCase();
  if ((VERSION_DIRS[current] || []).includes(base)) return current;
  return Object.keys(VERSION_DIRS).find((v) => VERSION_DIRS[v].includes(base)) || '';
}

/**
 * Todas las versiones del juego instaladas junto a `wowPath` (las carpetas _forever_, _retail_… de la misma
 * «World of Warcraft»), `wowPath` la primera y luego en el orden de GAME_DIRS. Si `wowPath` no es la carpeta de
 * una versión, solo ella. [] si no es de WoW.
 */
function gameDirs(wowPath) {
  if (!wowPath || !isWowFolder(wowPath)) return [];
  const out = [wowPath];
  if (!isGameDirName(path.basename(wowPath))) return out;
  const root = path.dirname(wowPath);
  let names = [];
  try {
    names = fs
      .readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory() && isGameDirName(d.name))
      .map((d) => d.name);
  } catch {
    return out;
  }
  const rank = (name) => {
    const i = GAME_DIRS.indexOf(name.toLowerCase());
    return i < 0 ? GAME_DIRS.length : i;
  };
  names.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  for (const name of names) {
    const dir = path.join(root, name);
    // Una carpeta vacía (lo que deja Battle.net al desinstalar) no es una versión instalada.
    if (!same(dir, wowPath) && isWowFolder(dir)) out.push(dir);
  }
  return out;
}

/** «WoW Forever», «Retail»… de la carpeta de una versión del juego (las demás, su nombre sin guiones bajos); '' si no lo es. */
function gameName(dir) {
  const base = path.basename(dir || '');
  if (!isGameDirName(base)) return '';
  return GAME_NAMES[base.toLowerCase()] || base.replace(/^_+|_+$/g, '').replace(/_+/g, ' ');
}

/** La carpeta de la versión del juego de un archivo de datos (…\_retail_\WTF\Account\<cuenta>\SavedVariables\ArkyAI.lua). */
const gameDirOf = (svFile) => path.dirname(path.dirname(path.dirname(path.dirname(path.dirname(svFile)))));

function readLines(file) {
  try {
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim());
  } catch {
    return [];
  }
}

/**
 * El número que pide esa versión del juego en el «## Interface» de los addons, sacado de su versión: 1.60.1 da
 * 16001 (WoW Forever) y 12.0.5 da 120005. La versión está en el .build.info de la carpeta «World of Warcraft», en la
 * fila de su producto (el que dice el .flavor.info de la carpeta de la versión: «wowf», «wow»…). 0 si no se sabe.
 */
function gameInterface(dir) {
  const flavor = (readLines(path.join(dir, '.flavor.info'))[1] || '').trim();
  const rows = readLines(path.join(path.dirname(dir), '.build.info'));
  if (!flavor || rows.length < 2) return 0;
  const head = rows[0].split('|').map((h) => h.split('!')[0].trim());
  const product = head.indexOf('Product');
  const version = head.indexOf('Version');
  if (product < 0 || version < 0) return 0;
  for (const row of rows.slice(1)) {
    const cells = row.split('|');
    if ((cells[product] || '').trim() !== flavor) continue;
    const m = /^(\d+)\.(\d+)\.(\d+)/.exec((cells[version] || '').trim());
    if (m) return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
  }
  return 0;
}

/** Carpeta de WoW según el registro de Windows (la guarda el instalador de Battle.net). */
function wowRootsFromRegistry() {
  if (process.platform !== 'win32') return [];
  const { execFileSync } = require('node:child_process');
  const keys = [
    ['HKLM\\SOFTWARE\\WOW6432Node\\Blizzard Entertainment\\World of Warcraft', 'InstallPath'],
    ['HKLM\\SOFTWARE\\Blizzard Entertainment\\World of Warcraft', 'InstallPath'],
    ['HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\World of Warcraft', 'InstallLocation'],
  ];
  const out = [];
  for (const [key, value] of keys) {
    try {
      const text = execFileSync('reg', ['query', key, '/v', value], {
        encoding: 'utf8',
        timeout: 1500,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const m = new RegExp(`${value}\\s+REG_\\w+\\s+(.+)`, 'i').exec(text);
      if (!m) continue;
      const dir = m[1].trim().replace(/[\\/]+$/, '');
      // InstallPath suele apuntar a una versión (…\World of Warcraft\_retail_): la raíz es la de arriba.
      out.push(/^_.+_$/.test(path.basename(dir)) ? path.dirname(dir) : dir);
    } catch {
      // esa clave no existe
    }
  }
  return out;
}

/**
 * Busca WoW: primero donde dice el registro y luego en las rutas habituales de cada unidad. Devuelve la carpeta de
 * la versión `version` («Retail (Midnight)»…; sin ella, WoW Forever) si la hay y, si no, la de otra versión, en el
 * orden de GAME_DIRS. Las demás versiones que haya junto a ella las da gameDirs.
 */
function detectWowPath(version = '') {
  const candidates = wowRootsFromRegistry();
  if (process.platform === 'win32') {
    for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      const drive = `${letter}:\\`;
      if (!fs.existsSync(drive)) continue;
      for (const root of WOW_ROOTS) candidates.push(path.join(drive, root));
    }
  }
  const roots = candidates.filter((root) => fs.existsSync(root));
  for (const name of dirsFor(version)) {
    for (const root of roots) {
      const dir = path.join(root, name);
      if (isWowFolder(dir)) return dir;
    }
  }
  return '';
}

/** ¿Está WoW abierto? (Un addon nuevo solo se carga al abrir el juego; uno actualizado, con /reload.) */
function isWowRunning() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const { execFile } = require('node:child_process');
  return new Promise((resolve) => {
    execFile('tasklist', ['/fo', 'csv', '/nh'], { timeout: 3000, windowsHide: true }, (err, stdout) => {
      resolve(!err && /^"wow[^"]*\.exe"/im.test(String(stdout)));
    });
  });
}

/** Compara versiones "1.2.3": > 0 si a es más nueva que b. */
function compareVersions(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Los archivos de datos del addon (ArkyAI.lua) de todas las cuentas, el más reciente primero. */
function findSavedVariables(wowPath) {
  const accountsDir = path.join(wowPath, 'WTF', 'Account');
  let accounts = [];
  try {
    accounts = fs.readdirSync(accountsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return [];
  }
  const files = [];
  for (const acc of accounts) {
    const file = path.join(accountsDir, acc.name, 'SavedVariables', SV_FILE);
    try {
      files.push({ file, mtimeMs: fs.statSync(file).mtimeMs });
    } catch {
      // esta cuenta no tiene ese archivo
    }
  }
  return files.sort(newestFirst);
}

// El más reciente primero.
const newestFirst = (a, b) => b.mtimeMs - a.mtimeMs;

/**
 * Los archivos de datos de todas las versiones del juego que tienen el addon (ver gameDirs), el más reciente primero:
 * si juegas a varias, manda la última en la que hiciste /reload o saliste. WoW no borra las SavedVariables al quitar
 * el addon: los de una versión que ya no lo tiene no se usan.
 */
function savedVariablesInGames(wowPath) {
  return gameDirs(wowPath).filter(addonInstalled).flatMap(findSavedVariables).sort(newestFirst);
}

/**
 * Los datos de un personaje del archivo: `wanted` (su clave en ArkyDB.chars) o, si no se pide ninguno o ya no
 * está, el último con el que se jugó (el del último /reload).
 */
function readContext(file, wanted = '') {
  const vars = parseSavedVariables(fs.readFileSync(file, 'utf8'));
  return contextOf(vars.ArkyDB, file, wanted);
}

/** Como readContext, con los datos ya leídos (al cambiar de personaje no se vuelve a leer el archivo). */
function contextOf(db, file, wanted = '') {
  if (!db || typeof db !== 'object' || !db.chars || typeof db.chars !== 'object') return null;
  const last = characters.lastKeyOf(db);
  const key = wanted && db.chars[wanted] && typeof db.chars[wanted] === 'object' ? wanted : last;
  const snap = key ? db.chars[key] : null;
  if (!snap) return null;
  // Precios de la subasta (addon 1.0.2, con Auctionator): van por reino, no por personaje.
  const realm = snap.auction && typeof snap.auction.realm === 'string' ? snap.auction.realm : '';
  // Si el addon ve Auctionator pero aún no ha guardado sus precios (se guardan al cerrar sesión o con
  // /reload), se trata como Auctionator sin precios.
  const saved = realm && db.auction && typeof db.auction === 'object' ? db.auction[realm] : null;
  // Mercado (addon 1.0.6): los precios, enteros y con su historial, del archivo de Auctionator. Si no se puede
  // leer, la lista que guardaba el addon hasta la 1.0.5.
  let market = null;
  try {
    market = realm ? readMarket(file, db, realm) : null;
  } catch {
    market = null;
  }
  const auction = realm
    ? market
      ? marketData.toAuction(market, saved)
      : auctionData.normalizeAuction(saved && typeof saved === 'object' ? saved : { items: [] }, realm)
    : null;
  // Huellas (addon 1.0.4): lo que hace cada día, por personaje.
  const huellas = db.huellas && typeof db.huellas === 'object' ? db.huellas[key] || null : null;
  // Dónde caen continentes y capitales en el mapa del mundo (addon 1.0.4): igual para todos los personajes.
  const mapa = db.mapa && typeof db.mapa === 'object' ? db.mapa : null;
  // Las peleas de Spy de este personaje, si lo tiene. En Forever su carpeta es «Nombre-Apellido»: con el
  // apellido (addon 1.0.5) se encuentra la suya aunque otro personaje se llame igual.
  const c = snap.character || {};
  const name = typeof c.name === 'string' ? c.name : '';
  const who = name && typeof c.surname === 'string' && c.surname ? `${name}-${c.surname}` : name;
  const spy = readSpyEncounters(spyFileFor(file, who));
  return { key, last, snap, auction, huellas, mapa, spy, db, market };
}

/**
 * ArkyDB.mapa (addon 1.0.4) listo para el mapa del Diario (electron/openmap.cjs y src/TrailMap.tsx):
 * { world: [ancho, alto], continents: [{ cont, mapID, x0, y0, x1, y1, rect: [l, r, t, b] }],
 *   cities: [{ mapID, rect, art: [ancho, alto], tile: [ancho, alto], files }],
 *   zones: { [mapID]: [l, r, t, b] } (addon 1.0.4) } o null.
 */
function parseMapFrame(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const nums = (v, n) => {
    const a = asList(v).slice(0, n).map(Number);
    return a.length === n && a.every(Number.isFinite) ? a : null;
  };
  const world = nums(raw.mundo, 2);
  if (!world || world[0] <= 0 || world[1] <= 0) return null;
  const continents = [];
  for (const v of asList(raw.continentes)) {
    const a = nums(v, 10);
    if (a && a[7] > a[6] && a[9] > a[8] && a[4] !== a[2] && a[5] !== a[3]) {
      continents.push({ cont: a[0], mapID: a[1], x0: a[2], y0: a[3], x1: a[4], y1: a[5], rect: a.slice(6, 10) });
    }
  }
  const cities = [];
  for (const v of asList(raw.ciudades)) {
    const list = asList(v);
    const a = nums(list.slice(0, 9), 9);
    const files = asList(list[9]).map(Number).filter((n) => Number.isInteger(n) && n >= 0);
    if (a && a[2] > a[1] && a[4] > a[3] && a[5] > 0 && a[6] > 0 && a[7] > 0 && a[8] > 0 && files.length) {
      cities.push({ mapID: a[0], rect: a.slice(1, 5), art: [a[5], a[6]], tile: [a[7], a[8]], files });
    }
  }
  const zones = {};
  for (const v of asList(raw.zonas)) {
    const a = nums(v, 5);
    if (a && a[2] > a[1] && a[4] > a[3]) zones[a[0]] = a.slice(1, 5);
  }
  // El arte de cada mapa en Retail (addon 1.0.10): de qué archivos del juego está hecho (ver openmap.cjs).
  const arts = [];
  for (const v of asList(raw.arte)) {
    const list = asList(v);
    const a = nums(list.slice(0, 6), 6);
    const files = String(list[6] ?? '')
      .split(',')
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 0);
    if (a && a[2] > 0 && a[3] > 0 && a[4] > 0 && a[5] > 0 && files.length) {
      arts.push({ mapID: a[0], artID: a[1], art: [a[2], a[3]], tile: [a[4], a[5]], files });
    }
  }
  return { world, continents, cities, zones, arts };
}

/**
 * Dónde cae en el mapa del mundo (unidades del mundo, como la traza) el punto (x, y), de 0 a 100, del mapa `mapID`
 * (una zona, una ciudad o un continente): [x, y] o null si no se sabe dónde cae ese mapa.
 */
function worldPointOf(frame, mapID, x, y) {
  if (!frame || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const rect =
    frame.zones?.[mapID] ?? frame.continents.find((c) => c.mapID === mapID)?.rect ?? frame.cities.find((c) => c.mapID === mapID)?.rect;
  if (!rect) return null;
  const [l, r, t, b] = rect;
  const [W, H] = frame.world;
  return [(l + (x / 100) * (r - l)) * W, (t + (y / 100) * (b - t)) * H];
}

/** El marco del mapa sin el arte de Retail (para la interfaz: no lo usa y es largo). */
function liteFrame(frame) {
  if (!frame) return frame;
  const { arts: _arts, ...rest } = frame;
  return rest;
}

// El marco entero (con el arte de Retail) de los datos de un personaje, leído una vez por cada ArkyDB.mapa.
const fullFrames = new WeakMap();
function mapFrameOf(mapa) {
  if (!mapa || typeof mapa !== 'object') return null;
  if (!fullFrames.has(mapa)) fullFrames.set(mapa, parseMapFrame(mapa));
  return fullFrames.get(mapa);
}

// ---------- Peleas de Spy (si está instalado): el PvP de cada día con su sitio ----------
// Spy (la versión para Forever) guarda cada pelea contra un jugador en SpyPerCharDB.Encounters, en el archivo del
// personaje (WTF\Account\<cuenta>\<reino>\<personaje>\SavedVariables\Spy.lua): { t (hora, segundos), n (nombre),
// r ("W" ganó, "L" perdió, "P" probablemente ganó), k (cómo), c (clase), l (nivel), g (hermandad), m (mapa), x, y
// (de 0 a 1 en ese mapa) }. Aquí se lee y, con dónde cae cada zona (ArkyDB.mapa), se pone en el mapa del mundo.
const spyCache = new Map(); // archivo -> { mtimeMs, list }

/** El Spy.lua del personaje (el más reciente si hay varios con ese nombre), o ''. */
function spyFileFor(svFile, name) {
  if (!svFile || !name) return '';
  const account = path.dirname(path.dirname(svFile));
  let best = '';
  let bestTime = 0;
  let realms = [];
  try {
    realms = fs.readdirSync(account, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'SavedVariables');
  } catch {
    return '';
  }
  for (const realm of realms) {
    let chars = [];
    try {
      chars = fs.readdirSync(path.join(account, realm.name), { withFileTypes: true }).filter((d) => d.isDirectory());
    } catch {
      continue;
    }
    for (const c of chars) {
      if (c.name !== name && !c.name.startsWith(`${name}-`)) continue;
      const file = path.join(account, realm.name, c.name, 'SavedVariables', 'Spy.lua');
      try {
        const m = fs.statSync(file).mtimeMs;
        if (m > bestTime) {
          best = file;
          bestTime = m;
        }
      } catch {
        /* este personaje no tiene Spy */
      }
    }
  }
  return best;
}

const SPY_RESULTS = new Set(['W', 'L', 'P']);

function readSpyEncounters(file) {
  if (!file) return [];
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    return [];
  }
  const hit = spyCache.get(file);
  if (hit && hit.mtimeMs === st.mtimeMs) return hit.list;
  let list = [];
  try {
    const db = parseSavedVariables(fs.readFileSync(file, 'utf8')).SpyPerCharDB;
    list = asList(db && db.Encounters)
      .filter((e) => e && typeof e === 'object')
      .map((e) => ({
        t: finite(e.t),
        name: typeof e.n === 'string' ? e.n : '',
        result: SPY_RESULTS.has(e.r) ? e.r : '',
        how: typeof e.k === 'string' ? e.k : '',
        cls: typeof e.c === 'string' ? e.c : '',
        level: finite(e.l),
        guild: typeof e.g === 'string' ? e.g : '',
        mapID: finite(e.m),
        x: Number(e.x),
        y: Number(e.y),
      }))
      .filter((e) => e.t > 0 && e.name && e.result);
    list = withoutRepeats(list);
  } catch {
    list = [];
  }
  spyCache.set(file, { mtimeMs: st.mtimeMs, list });
  return list;
}

const SPY_SAME_FIGHT = 10; // segundos: lo que Spy apunta dos veces de una misma pelea

/**
 * Sin las peleas repetidas: cuando te matan, Spy apunta la misma muerte dos veces (por el resumen de muerte, «recap»,
 * y por quién te tenía de objetivo, «targeting»), en el mismo segundo o casi. Mismo jugador y mismo resultado en
 * SPY_SAME_FIGHT segundos es una sola pelea (la primera).
 */
function withoutRepeats(list) {
  const out = [];
  for (const e of [...list].sort((a, b) => a.t - b.t)) {
    let repeated = false;
    for (let i = out.length - 1; i >= 0 && e.t - out[i].t <= SPY_SAME_FIGHT; i--) {
      if (out[i].name === e.name && out[i].result === e.result) repeated = true;
    }
    if (!repeated) out.push(e);
  }
  return out;
}

/**
 * Las peleas de cada día (fecha del PC): { 'AAAA-MM-DD': [{ t (segundo del día), name, result, how, cls, level,
 * guild, x, y (unidades del mundo; null si no se sabe dónde cae su zona) }] }.
 */
function pvpByDay(encounters, frame) {
  const out = {};
  for (const e of encounters) {
    const when = new Date(e.t * 1000);
    const key = isoOf(when);
    const rect = frame && frame.zones ? frame.zones[e.mapID] : null;
    const placed = rect && Number.isFinite(e.x) && Number.isFinite(e.y);
    (out[key] ||= []).push({
      t: when.getHours() * 3600 + when.getMinutes() * 60 + when.getSeconds(),
      name: e.name,
      result: e.result,
      how: e.how,
      cls: e.cls,
      level: e.level,
      guild: e.guild,
      x: placed ? (rect[0] + e.x * (rect[1] - rect[0])) * frame.world[0] : null,
      y: placed ? (rect[2] + e.y * (rect[3] - rect[2])) * frame.world[1] : null,
    });
  }
  return out;
}

// Las listas de Lua llegan como array; si llegan como objeto (o faltan), se tratan con cuidado.
const asList = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);

// ---------- Resumen para la interfaz ----------

// Datos de equipo de un objeto (desde la v0.1.5 del addon). Solo se ponen los que vienen, para que
// los objetos que no se equipan no lleven campos vacíos.
function gearFields(x) {
  const out = {};
  if (x.equipLoc) out.equipLoc = String(x.equipLoc);
  if (x.equipLoc && x.classID != null) out.classId = Number(x.classID);
  if (x.equipLoc && x.subclassID != null) out.subclassId = Number(x.subclassID);
  if (Number(x.ilvl) > 0) out.ilvl = Number(x.ilvl);
  if (Number(x.reqLevel) > 1) out.reqLevel = Number(x.reqLevel);
  if (x.stats && typeof x.stats === 'object') {
    const stats = {};
    for (const [k, v] of Object.entries(x.stats)) if (typeof v === 'number' && v) stats[k] = v;
    if (Object.keys(stats).length) out.stats = stats;
  }
  return out;
}

// Precio en la subasta (cobre por unidad, y hace cuántos días se vio) y lo que paga un vendedor.
function priceFields(x, auction) {
  const out = {};
  const ah = auctionData.priceOf(x, auction);
  if (ah) {
    out.ah = ah.price;
    if (ah.days != null) out.ahDays = ah.days;
  }
  if (Number(x.vendor) > 0) out.vendor = Number(x.vendor);
  return out;
}

// Lo mismo para la mochila: además, si está ligado y cuánto se gana subastándolo en vez de venderlo.
function bagPriceFields(it, auction) {
  const out = priceFields(it, auction);
  if (it.bound) out.bound = true;
  const gain = auctionData.auctionGain({ ...out, count: it.count, classID: it.classID });
  if (gain) out.auctionGain = gain;
  return out;
}

/** Estadísticas del personaje (sección "stats" del addon 0.1.5), o null si no hay. */
function playerStats(st) {
  if (!st || typeof st !== 'object') return null;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const primary = asList(st.primary).map(num);
  const primaryNames = asList(st.primaryNames).map((n) => (typeof n === 'string' ? n : ''));
  const labels = {};
  for (const [k, v] of Object.entries(st.labels || {})) if (typeof v === 'string') labels[k] = v;
  return {
    primary,
    primaryNames,
    armor: num(st.armor),
    attackPower: num(st.attackPower),
    rangedAttackPower: num(st.rangedAttackPower),
    spellPower: num(st.spellPower),
    healing: num(st.healing),
    crit: num(st.crit),
    spellCrit: num(st.spellCrit),
    dodge: num(st.dodge),
    health: num(st.health),
    mana: num(st.mana),
    labels,
  };
}

// ---------- Huellas (addon 1.0.4): lo que hace cada día ----------

const MODES = ['pie', 'montura', 'vuelo', 'nado', 'fantasma'];
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const VIAS = new Set(['v', 'm']);
// Una línea de la traza: cómo ibas (s, v, f) y puntos de 6 caracteres de base 64.
const TRAIL_LINE = /^[svf](?:[A-Za-z0-9+/]{6})+$/;
// Los mobs matados: 11 caracteres de base 64 cada uno (sitio, segundo y nombre).
const KILLS = /^(?:[A-Za-z0-9+/]{11})*$/;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
// Lo que mata sin que sea nadie (el resumen de muerte del juego lo llama así).
const DEATH_ENVS = new Set(['FALLING', 'DROWNING', 'FATIGUE', 'FIRE', 'LAVA', 'SLIME']);
// Cómo recogiste algo (addon 1.0.8): minería, herboristería, desuello y pesca.
const GATHER_KINDS = { min: 'mine', her: 'herb', des: 'skin', pes: 'fish' };
const text = (v) => (typeof v === 'string' ? v : '');

/**
 * Misiones, recolección y profesiones de un día (addon 1.0.8), para el repaso: cada cosa con su segundo y dónde
 * estabas (0 y 0 si no se sabe). Las listas del addon: entregas, recogidas y oficios (ver ArkyAI.lua).
 */
function dayDoings(d) {
  const at = (e) => ({ t: Math.round(finite(e[0])), x: finite(e[1]), y: finite(e[2]) });
  const turnIns = asList(d.entregas)
    .map(asList)
    .filter((e) => typeof e[3] === 'string')
    .map((e) => ({ ...at(e), name: e[3], xp: finite(e[4]), money: finite(e[5]), id: finite(e[6]) }));
  const gathers = asList(d.recogidas)
    .map(asList)
    .filter((e) => GATHER_KINDS[e[3]])
    .map((e) => ({
      ...at(e),
      kind: GATHER_KINDS[e[3]],
      from: text(e[4]),
      items: asList(e[5])
        .map(asList)
        .filter((i) => text(i[1]))
        .map((i) => ({ id: finite(i[0]), name: i[1], n: Math.max(1, finite(i[2])) })),
    }))
    .filter((g) => g.items.length);
  const trade = [];
  for (const e of asList(d.oficios).map(asList)) {
    if (e[3] === 's' && text(e[4]) && finite(e[5]) > 0) {
      trade.push({ ...at(e), kind: 'skill', name: e[4], rank: finite(e[5]), icon: icons.professionIcon(e[4]) });
    } else if (e[3] === 'c' && text(e[5])) {
      trade.push({ ...at(e), kind: 'craft', id: finite(e[4]), name: e[5], n: Math.max(1, finite(e[6])) });
    }
  }
  return { turnIns, gathers, trade };
}

/**
 * Quién o qué te mató (addon 1.0.6, el verdugo de cada lápida): { name, spell, amount, env } o null si no se
 * supo. name: el mob o jugador ('' si fue el entorno); spell: el ataque ('' cuerpo a cuerpo); env: DEATH_ENVS o ''.
 */
function deathCause(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const name = typeof v.quien === 'string' ? v.quien : '';
  const env = typeof v.entorno === 'string' && DEATH_ENVS.has(v.entorno) ? v.entorno : '';
  if (!name && !env) return null;
  return { name, spell: typeof v.golpe === 'string' ? v.golpe : '', amount: Math.max(0, Math.round(finite(v.dano))), env };
}

const ENV_TEXT = { FALLING: 'la caída', FATIGUE: 'la fatiga', FIRE: 'el fuego', LAVA: 'la lava', SLIME: 'el limo' };
/** Cómo murió, para la IA: «lo mató X con Y» o qué del entorno. */
const causeText = (c) =>
  c.name
    ? `lo mató ${c.name}${c.spell ? ` con ${c.spell}` : ''}${c.amount ? `, ${c.amount} de daño` : ''}`
    : c.env === 'DROWNING'
      ? 'se ahogó'
      : `lo mató ${ENV_TEXT[c.env]}`;

/** Cuántos de cada mob (los que tienen nombre), de más a menos: [[nombre, cuántos], ...]. */
function killCounts(kills, names) {
  const out = new Map();
  for (let i = 0; i + 11 <= (kills || '').length; i += 11) {
    const name = names?.[B64.indexOf(kills[i + 9]) * 64 + B64.indexOf(kills[i + 10]) - 1];
    if (name) out.set(name, (out.get(name) || 0) + 1);
  }
  return [...out].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/**
 * Los días de Huellas en orden (del más antiguo al de hoy), listos para la interfaz y para la IA.
 * Un sitio es «primera vez» el día que el addon lo apuntó por primera vez (lo explorado antes de
 * instalarlo sale como "antes" y nunca es primera vez). null si el addon es anterior a Huellas.
 */
function summarizeHuellas(book) {
  if (!book || typeof book !== 'object') return null;
  const sitios = book.sitios && typeof book.sitios === 'object' && !Array.isArray(book.sitios) ? book.sitios : {};
  const dias = book.dias && typeof book.dias === 'object' && !Array.isArray(book.dias) ? book.dias : {};
  const days = Object.keys(dias)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort()
    .map((date) => {
      const d = dias[date] && typeof dias[date] === 'object' ? dias[date] : {};
      const m = Object.fromEntries(MODES.map((k) => [k, Math.round(finite(d.m && d.m[k]))]));
      const seen = new Set();
      const route = [];
      for (const r of asList(d.ruta)) {
        const s = asList(r);
        const place = typeof s[1] === 'string' ? s[1] : '';
        if (!place) continue;
        route.push({
          t: Math.round(finite(s[0])),
          place,
          zone: typeof s[2] === 'string' ? s[2] : '',
          via: VIAS.has(s[3]) ? s[3] : '',
          died: s[4] === 1 || s[4] === true,
          first: sitios[place] === date && !seen.has(place),
        });
        seen.add(place);
      }
      // Las muertes (addon 1.0.4), con quién te mató (1.0.6): las que tienen sitio van al mapa; las de una
      // mazmorra (sin sitio, 0 y 0) solo dicen quién. Cada una se apunta también en el sitio de la ruta donde fue.
      const graves = asList(d.lapidas)
        .map(asList)
        .map(([t, x, y, by]) => {
          const g = { t: finite(t), x: finite(x), y: finite(y) };
          const cause = deathCause(by);
          return cause ? { ...g, by: cause } : g;
        });
      for (const g of graves) {
        if (!g.by) continue;
        let stop = null;
        for (const r of route) if (r.t <= g.t) stop = r;
        if (stop) (stop.causes ??= []).push(g.by);
      }
      const gold = asList(d.oro);
      const lv = asList(d.nv);
      const mz = d.mz && typeof d.mz === 'object' && !Array.isArray(d.mz) ? d.mz : {};
      return {
        date,
        sessions: asList(d.ses)
          .map(asList)
          .filter((s) => s.length >= 2)
          .map((s) => [Math.round(finite(s[0])), Math.round(finite(s[1]))]),
        played: Math.round(finite(d.t)),
        m,
        total: MODES.reduce((a, k) => a + m[k], 0),
        jumps: finite(d.saltos),
        falls: finite(d.caidas),
        still: Math.round(finite(d.quieto)),
        afk: Math.round(finite(d.afk)),
        levels: [finite(lv[0]), finite(lv[1] ?? lv[0])],
        xp: finite(d.xp),
        quests: finite(d.misiones),
        mobs: finite(d.mobs),
        deaths: finite(d.muertes),
        goldIn: finite(gold[0]),
        goldOut: finite(gold[1]),
        items: finite(d.objetos),
        fish: finite(d.peces),
        route,
        firsts: route.filter((r) => r.first).map((r) => r.place),
        flights: asList(d.vuelos)
          .map(asList)
          .filter((v) => typeof v[0] === 'string' && typeof v[1] === 'string')
          .map((v) => [v[0], v[1]]),
        dungeons: Object.entries(mz).map(([name, v]) => {
          const x = asList(v);
          return { name, secs: Math.round(finite(x[0])), meters: Math.round(finite(x[1])) };
        }),
        slept: typeof d.durmio === 'string' && d.durmio ? d.durmio : null,
        // La traza (addon 1.0.4): las líneas tal cual, para dibujarlas en el mapa (src/trail.ts las lee).
        trail: asList(d.traza).filter((s) => typeof s === 'string' && TRAIL_LINE.test(s)),
        // La hora del recorrido (addon 1.0.6): sus marcas tal cual, 11 caracteres cada una (src/replay.ts las lee).
        trailTimes: typeof d.trazaT === 'string' && KILLS.test(d.trazaT) ? d.trazaT : '',
        // Dónde moriste y qué mataste (addon 1.0.4): las muertes con su sitio, y los mobs tal cual (src/trail.ts).
        deathsAt: graves.filter((g) => g.x > 0 && g.y > 0),
        kills: typeof d.presas === 'string' && KILLS.test(d.presas) ? d.presas : '',
        killNames: asList(d.presasN).map((n) => (typeof n === 'string' ? n : '')),
        // Las misiones entregadas, lo recogido y las profesiones (addon 1.0.8), para el repaso.
        ...dayDoings(d),
      };
    })
    // Días sin nada (solo se abrió el juego un momento) no cuentan.
    .filter((d) => d.played > 0 || d.total > 0 || d.route.length > 0);
  const values = Object.values(sitios);
  return {
    since: finite(book.since) || null,
    days,
    // Sitios ya explorados al instalar y sitios pisados por primera vez desde entonces.
    knownBefore: values.filter((v) => v === 'antes').length,
    discovered: values.filter((v) => typeof v === 'string' && v !== 'antes').length,
  };
}

/** Cada día del Diario con sus peleas de Spy (pvp: lista; vacía si no hubo o no hay Spy). */
function withPvp(h, encounters, frame) {
  if (!h) return h;
  const byDay = pvpByDay(encounters || [], frame);
  return { ...h, days: h.days.map((d) => ({ ...d, pvp: byDay[d.date] || [] })) };
}

const DOW_ES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MON_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const dayDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const longDate = (date) => `${DOW_ES[date.getDay()]} ${date.getDate()} de ${MON_ES[date.getMonth()]}`;
const isoOf = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const clock = (s) => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',').replace(/,0$/, '')} km` : `${Math.round(m)} m`);
const duration = (s) => {
  const min = Math.round(s / 60);
  const h = Math.floor(min / 60);
  return h ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${Math.max(1, min)} min`;
};
const MODE_TEXT = { pie: 'a pie', montura: 'en montura', vuelo: 'en ruta de vuelo', nado: 'nadando', fantasma: 'como fantasma' };
// Preguntas sobre lo que ha hecho: entonces van hasta 31 días en vez de 7.
const HUELLAS_TOPIC =
  /huella|ayer|anteayer|semana|mes\b|d[ií]as?\b|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|and(uv|ad)|camin|recorr|\bkm\b|kil[oó]metr|salt|nad[eéa]|vol[eéa]|dorm|posada|visit|sitio|lugar|muer|racha|r[eé]cord|jug(u[eé]|ado)|afk|hice|hicimos/i;

/** Lo que ha hecho cada día, para la IA (solo si el addon tiene Huellas). */
function huellasText(h, question = '', now = new Date()) {
  if (!h || !h.days.length) return '';
  const recent = h.days.slice(HUELLAS_TOPIC.test(question) ? -31 : -7);
  const lines = recent.map((d) => {
    const date = dayDate(d.date);
    const parts = [];
    const ses = d.sessions.map(([a, b]) => `${clock(a)}-${clock(b)}`).join(', ');
    parts.push(`${duration(d.played)} jugados${ses ? ` (${ses})` : ''}`);
    const modes = MODES.filter((k) => d.m[k] > 0).map((k) => `${km(d.m[k])} ${MODE_TEXT[k]}`);
    parts.push(`recorrió ${km(d.total)}${modes.length ? ` (${modes.join(', ')})` : ''}`);
    if (d.route.length) {
      const stops = d.route.slice(0, 30).map((r) => {
        const marks = [r.first ? 'primera vez' : '', r.via === 'v' ? 'llegó volando' : '', r.via === 'm' ? 'mazmorra' : '', r.died ? `murió aquí${r.causes ? ` (${r.causes.map(causeText).join('; ')})` : ''}` : ''].filter(Boolean);
        return `${clock(r.t)} ${r.place}${r.zone && r.zone !== r.place ? ` (${r.zone})` : ''}${marks.length ? ` [${marks.join(', ')}]` : ''}`;
      });
      parts.push(`sitios: ${stops.join('; ')}${d.route.length > 30 ? '; …' : ''}`);
    }
    if (d.flights.length) parts.push(`vuelos: ${d.flights.map(([a, b]) => `${a} → ${b}`).join(', ')}`);
    if (d.dungeons.length) parts.push(`mazmorras: ${d.dungeons.map((z) => `${z.name} (${duration(z.secs)}, unos ${km(z.meters)} estimados)`).join(', ')}`);
    const counts = [
      `${d.jumps} saltos`,
      d.falls ? `${d.falls} ${d.falls === 1 ? 'caída' : 'caídas'}` : '',
      d.still >= 60 ? `${duration(d.still)} quieto` : '',
      d.afk >= 60 ? `${duration(d.afk)} AFK` : '',
      `${d.quests} ${d.quests === 1 ? 'misión entregada' : 'misiones entregadas'}`,
      `${d.mobs} ${d.mobs === 1 ? 'mob matado' : 'mobs matados'}`,
      `${d.deaths} ${d.deaths === 1 ? 'muerte' : 'muertes'}`,
      d.goldIn || d.goldOut ? `oro: ganó ${money(d.goldIn)} y gastó ${money(d.goldOut)}` : '',
      d.items ? `${d.items} objetos conseguidos` : '',
      d.fish ? `${d.fish} peces` : '',
      d.levels[1] > d.levels[0] ? `subió del nivel ${d.levels[0]} al ${d.levels[1]}` : `nivel ${d.levels[1]}`,
      d.xp ? `${d.xp} de experiencia` : '',
    ].filter(Boolean);
    parts.push(counts.join(', '));
    const kills = killCounts(d.kills, d.killNames);
    if (kills.length) parts.push(`mobs que mató: ${kills.slice(0, 8).map(([n, k]) => `${n} ×${k}`).join(', ')}${kills.length > 8 ? ', …' : ''}`);
    const pvpNames = (won) => {
      const c = new Map();
      for (const p of d.pvp || []) if ((p.result !== 'L') === won) c.set(p.name, (c.get(p.name) || 0) + 1);
      return [...c].map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(', ');
    };
    if (d.pvp && d.pvp.length) {
      const won = pvpNames(true);
      const lost = pvpNames(false);
      parts.push(`PvP (de Spy): ${[won ? `ganó a ${won}` : '', lost ? `perdió contra ${lost}` : ''].filter(Boolean).join('; ')}`);
    }
    if (d.slept) parts.push(`cerró sesión descansando en ${d.slept}`);
    return `- ${longDate(date)} (${d.date}): ${parts.join('; ')}.`;
  });
  const all = h.days;
  const total = all.reduce((a, d) => a + d.total, 0);
  const best = all.reduce((b, d) => (d.total > b.total ? d : b));
  const longest = all.reduce((b, d) => (d.played > b.played ? d : b));
  const firsts = all.reduce((a, d) => a + d.firsts.length, 0);
  const since = h.since ? new Date(h.since * 1000) : dayDate(all[0].date);
  return [
    `Diario: lo que ha hecho el jugador cada día, apuntado por el addon. Hoy es ${longDate(now)} (${isoOf(now)}, fecha del PC). Las fechas y horas son las del PC. En mazmorras la posición no se puede leer y la distancia es una estimación. Si le preguntan qué hizo un día, contesta con estos datos (sitios en orden, con la hora; distancias; lo que consiguió) de forma breve y con gracia.`,
    `Desde el ${longDate(since)} (cuando empezó a contar): ${all.length} días jugados, ${km(total)} recorridos y ${firsts} sitios pisados por primera vez. Día que más recorrió: ${longDate(dayDate(best.date))}, ${km(best.total)}. Día que más jugó: ${longDate(dayDate(longest.date))}, ${duration(longest.played)}.`,
    `${recent.length < all.length ? `Últimos ${recent.length} días:` : 'Días:'}\n${lines.join('\n')}`,
  ].join('\n');
}

/**
 * El resumen para la interfaz. view (lo pone el vigilante cuando hay varias versiones del juego): { key (la clave
 * en la app, ver keyPrefix), latest (¿es el último con el que se jugó, en cualquier versión?), characters (los de
 * todas) }. Sin view, solo cuenta este archivo.
 */
function summarize(ctx, file, mtimeMs, view = null) {
  if (!ctx) return { available: false };
  const { snap, auction } = ctx;
  const c = snap.character || {};
  const loc = snap.location || {};
  const quests = asList(snap.quests && snap.quests.list);
  const frame = parseMapFrame(ctx.mapa);
  // ¿Es el último personaje con el que se jugó? Si no (elegido en la cabecera), sus datos son de cuando se guardaron.
  const latest = view ? view.latest : !ctx.last || ctx.key === ctx.last;
  return {
    available: true,
    file,
    // La versión del juego de estos datos («WoW Forever», «Retail»…; '' si la carpeta no es la de una versión).
    game: gameName(gameDirOf(file)),
    updatedAt: latest || !Number(snap.updated) ? Math.round(mtimeMs) : Number(snap.updated) * 1000,
    addonVersion: snap.addonVersion || '',
    locale: snap.locale || '',
    charKey: view ? view.key : ctx.key || '',
    latest,
    // Todos los personajes, para cambiar de uno a otro en la cabecera.
    characters: view ? view.characters : characters.characterList(ctx.db),
    character: {
      name: c.name || '',
      surname: c.surname || '',
      realm: c.realm || '',
      className: c.class || '',
      classFile: c.classFile || '',
      race: c.race || '',
      faction: c.faction || '',
      level: c.level ?? '',
      continent: loc.continent || '',
      zone: loc.zone || '',
      subzone: loc.subzone || '',
      x: loc.x ?? null,
      y: loc.y ?? null,
      resting: Boolean(loc.resting),
      // Dónde está en el mapa del mundo del Diario (unidades del mundo), para el botón de centrar; null si no se sabe.
      world: worldPointOf(frame, loc.mapID, loc.x, loc.y),
      instance: loc.instance || '',
      classIcon: icons.classIcon(c.classFile),
      portrait: icons.racePortrait(c.raceFile, c.sex),
      // El retrato nuevo (addon 1.0.6), recortado de los archivos del juego: ruta para arkymap://t/…, o null.
      portraitArt: marketData.portraitArt(c.portrait),
      // Experiencia (xpMax 0 = nivel máximo o sin dato).
      xp: Number(c.xp) || 0,
      xpMax: Number(c.xpMax) || 0,
      rested: Number(c.rested) || 0,
      // Segundos jugados en total, de /played (addon 1.0.9; 0 = sin dato), hasta la hora de estos datos.
      played: Number(c.played) || 0,
    },
    // Listas completas para el panel derecho (misiones, objetos, equipo).
    details: {
      quests: quests.map((q) => ({
        id: q.id,
        title: q.title || '',
        level: q.level ?? null,
        zone: q.zone || '',
        group: q.group || 0,
        complete: Boolean(q.complete),
        failed: Boolean(q.failed),
        objectives: asList(q.objectives).map((o) => ({ text: o.text || '', done: Boolean(o.done) })),
        // Dónde se entrega (de QuestieDB, desde la v0.1.3 del addon).
        turnIn:
          q.turnIn && q.turnIn.name
            ? {
                kind: q.turnIn.kind === 'object' ? 'object' : 'npc',
                name: q.turnIn.name,
                sub: q.turnIn.sub || '',
                zone: q.turnIn.zone || '',
                x: q.turnIn.x ?? null,
                y: q.turnIn.y ?? null,
                mapID: q.turnIn.mapID ?? null,
                way: wayCommand(q.turnIn),
              }
            : null,
      })),
      items: asList(snap.bags && snap.bags.items).map((it) => ({
        id: it.id ?? null,
        name: it.name || '',
        count: it.count || 1,
        quality: it.quality ?? null,
        // Tipo (desde la v0.1.2 del addon): para agrupar la mochila.
        type: it.type || '',
        subType: it.subType || '',
        classId: it.classID ?? null,
        ...gearFields(it),
        ...bagPriceFields(it, auction),
      })),
      equipment: asList(snap.equipment).map((e) => ({
        id: e.id ?? null,
        slot: e.slot || '',
        name: e.item || '',
        quality: e.quality ?? null,
        ...(e.slotKey ? { slotKey: String(e.slotKey) } : {}),
        ...gearFields(e),
        ...priceFields(e, auction),
      })),
    },
    // Estadísticas del personaje y nombres de las estadísticas en el idioma del juego.
    stats: playerStats(snap.stats),
    // Solo las habilidades que son profesiones (con su icono).
    professions: asList(snap.skills)
      .map((s) => ({ name: s.name, rank: s.rank, max: s.max, icon: icons.professionIcon(s.name) }))
      .filter((p) => p.icon),
    counts: {
      quests: quests.length,
      questsReady: quests.filter((q) => q.complete).length,
      skills: asList(snap.skills).length,
      equipment: asList(snap.equipment).length,
      bagItems: asList(snap.bags && snap.bags.items).length,
      // Piezas blancas o grises (sin contar camisa ni tabardo): candidatas a mejorar.
      equipmentLow: asList(snap.equipment).filter(
        (e) => e.quality != null && e.quality <= 1 && !/camisa|tabardo|shirt|tabard/i.test(String(e.slot)),
      ).length,
      bagFree: snap.bags ? Number(snap.bags.free) || 0 : 0,
      bagSlots: snap.bags ? Number(snap.bags.slots) || 0 : 0,
    },
    collapsedHeaders: asList(snap.quests && snap.quests.collapsedHeaders),
    // ¿El addon pudo leer QuestieDB? (para saber si faltan los puntos de entrega)
    questieDB: Boolean(snap.quests && snap.quests.questieDB),
    // Precios de la subasta (Auctionator): cuántos hay y de cuándo es el último escaneo.
    auction: auction ? { addon: auction.addon, realm: auction.realm, count: auction.items.length, newestAt: auction.newestAt } : null,
    // Mercado (addon 1.0.6): cuántos precios hay en el archivo de Auctionator y de cuándo es el último escaneo.
    market: ctx.market
      ? {
          total: ctx.market.items.length,
          lastAt: ctx.market.lastDay != null ? (ctx.market.day0 + ctx.market.lastDay * 86400) * 1000 : null,
          scanAt: ctx.market.scanAt,
        }
      : null,
    huellas: withPvp(summarizeHuellas(ctx.huellas), ctx.spy, frame),
    // (sin el arte de Retail, que es largo y solo lo usa openmap.cjs: ver mapFrameOf)
    mapFrame: liteFrame(frame),
    errors: asList(snap.errors),
  };
}

// ---------- Texto para la IA ----------

const QUALITY = ['gris', 'blanco', 'verde', 'azul', 'épico', 'legendario', 'artefacto', 'reliquia'];

// Casi todo se manda siempre (ocupa poco y así la IA lo tiene también en preguntas de seguimiento).
// Solo las reputaciones, que son una lista larga, van cuando la pregunta trata de eso o cuando hay pocas.
const REPUTATION_TOPIC = /reputaci[oó]n|facci[oó]n|exaltad|venerad|honorabl|amistos|neutral|hostil|odiad|\brep\b/i;
const FEW_REPUTATIONS = 8;

/** Comando /way listo para pegar en el chat de WoW (formato de TomTom/EllesmereUI). */
function wayCommand(t) {
  if (!t || t.x == null || t.y == null) return '';
  const where = t.mapID ? `#${t.mapID}` : t.zone || '';
  if (!where) return '';
  return `/way ${where} ${t.x} ${t.y} ${t.name}`;
}

function formatTurnIn(t) {
  if (!t || !t.name) return '';
  const who = `${t.name}${t.sub ? ` <${t.sub}>` : ''}${t.kind === 'object' ? ' (objeto)' : ''}`;
  const where = t.zone ? ` en ${t.zone}` : '';
  const coords = t.x != null ? ` (${t.x}, ${t.y})` : '';
  const way = wayCommand(t);
  return ` Se entrega a ${who}${where}${coords}${way ? `; waypoint: \`${way}\`` : ''}.`;
}

function formatQuests(quests) {
  if (!quests.length) return 'Misiones: ninguna en el registro.';
  const lines = quests.map((q) => {
    const lvl = q.level ? `[${q.level}] ` : '';
    const where = q.zone ? ` (${q.zone})` : '';
    const group = q.group ? ` [grupo de ${q.group}]` : '';
    const turnIn = formatTurnIn(q.turnIn);
    if (q.complete) return `- ${lvl}${q.title}${where}${group}: COMPLETA, lista para entregar.${turnIn}`;
    if (q.failed) return `- ${lvl}${q.title}${where}: FALLIDA`;
    const objs = asList(q.objectives).map((o) => `${o.text}${o.done ? ' ✓' : ''}`).join('; ');
    return `- ${lvl}${q.title}${where}${group}${objs ? `: ${objs}` : ''}${turnIn}`;
  });
  return `Misiones (${quests.length}):\n${lines.join('\n')}`;
}

function formatSkills(skills) {
  if (!skills.length) return '';
  const groups = new Map();
  for (const s of skills) {
    const g = s.group || 'Habilidades';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(`${s.name} ${s.rank}/${s.max}`);
  }
  return [...groups].map(([g, list]) => `${g}: ${list.join(', ')}`).join('\n');
}

/**
 * ¿La foto se tomó cuando WoW ya había descargado al personaje? Pasa al salir del juego con un addon
 * anterior a la 1.0.1: la mochila da 0 huecos (dentro del juego siempre tiene), y el equipo, el oro, la
 * experiencia, las estadísticas, las profesiones y los objetivos de las misiones salen vacíos.
 */
function isUnloadedSnapshot(snap) {
  return Boolean(snap && snap.bags && Number(snap.bags.slots) === 0);
}

/** «hace 12 min», «hace 3 h», «hace 2 días» (para la IA). */
function agoText(ms) {
  const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (min < 120) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
}

/**
 * away: el personaje no es el último con el que se jugó (el jugador lo eligió en la cabecera para mirarlo):
 * { last: nombre del último con el que se jugó, lastGame: su versión del juego si es otra ('' si es la misma) }.
 * game: la versión del juego de los datos («Retail»…; ver gameName).
 */
function buildContextText(snapshot, question = '', { updatedAt, auction = null, huellas = null, away = null, game = '' } = {}) {
  const snap = snapshot || {};
  const c = snap.character || {};
  const loc = snap.location || {};
  const out = [];
  const unloaded = isUnloadedSnapshot(snap);

  if (away) {
    out.push(
      `Datos del juego leídos por el addon de Arky. Ojo: el jugador ha elegido en la app este personaje, pero no es con el que está jugando ahora${away.last ? ` (el último con el que jugó es ${away.last}${away.lastGame ? `, en ${away.lastGame}` : ''})` : ''}. Estos datos son de la última vez que jugó con él${updatedAt ? ` (${agoText(updatedAt)})` : ''}: háblale de él tal como lo dejó, sin dar por hecho que está conectado ni dónde está ahora.`,
    );
  } else {
    out.push(
      `Datos del juego leídos por el addon de Arky${updatedAt ? ` (última sincronización ${agoText(updatedAt)}; pueden haber cambiado desde entonces)` : ''}.`,
    );
  }
  // La versión del juego de este personaje (la «Versión del juego» de arriba ya es la suya: ver main.cjs).
  if (game) out.push(`Estos datos son de su partida en ${game}.`);

  const who = [c.name, c.surname, c.realm ? `de ${c.realm}` : ''].filter(Boolean).join(' ');
  const identity = [c.race, c.class].filter(Boolean).join(' ');
  const xp = c.xpMax ? `, experiencia ${c.xp}/${c.xpMax}${c.rested ? ` (+${c.rested} descanso)` : ''}` : '';
  const gold = unloaded ? '' : ` Oro: ${money(c.money)}.`;
  // El total de /played (addon 1.0.9), desde que se creó el personaje.
  const played = Number(c.played) > 0 ? ` Tiempo jugado en total: ${duration(c.played)}.` : '';
  out.push(
    `Personaje: ${who || 'desconocido'}${identity ? `, ${identity}` : ''}${c.faction ? ` (${c.faction})` : ''}, nivel ${c.level ?? '?'}${xp}.${gold}${played}${c.guild ? ` Hermandad: ${c.guild}.` : ''}${c.dead ? ' Está muerto/fantasma.' : ''}`,
  );
  if (unloaded) {
    out.push(
      '(En esta sincronización el juego ya no daba el equipo, las bolsas, el oro, la experiencia, las estadísticas, las profesiones ni los objetivos de las misiones. No los supongas: si hacen falta, pide al jugador que entre al juego y use /arky sync.)',
    );
  }

  const place = [
    loc.continent && loc.continent !== loc.zone ? loc.continent : '',
    loc.zone,
    loc.subzone && loc.subzone !== loc.zone ? loc.subzone : '',
  ]
    .filter(Boolean)
    .join(' › ');
  const coords = loc.x != null ? ` (coordenadas ${loc.x}, ${loc.y})` : '';
  out.push(
    `Ubicación: ${place || 'desconocida'}${coords}${loc.instance ? ` [dentro de instancia: ${loc.instance}]` : ''}${loc.resting ? ' [descansando]' : ''}.${loc.hearth ? ` Piedra de hogar: ${loc.hearth}.` : ''}`,
  );

  out.push(formatQuests(asList(snap.quests && snap.quests.list)));
  const collapsed = asList(snap.quests && snap.quests.collapsedHeaders);
  if (collapsed.length) {
    out.push(`(Hay categorías plegadas en el registro cuyas misiones no aparecen: ${collapsed.join(', ')}.)`);
  }

  const skills = formatSkills(asList(snap.skills));
  if (skills) out.push(`Habilidades y profesiones:\n${skills}`);

  // Nivel de objeto y estadísticas (addon 0.1.5), con los nombres del cliente de WoW.
  const labels = (snap.stats && snap.stats.labels) || {};
  const gearText = (x) => {
    const parts = [];
    if (x.quality != null) parts.push(QUALITY[x.quality] || x.quality);
    if (x.ilvl) parts.push(`nivel de objeto ${x.ilvl}`);
    if (x.reqLevel) parts.push(`requiere nivel ${x.reqLevel}`);
    const stats = Object.entries(x.stats || {}).map(([k, v]) => `${labels[k] || k} ${v > 0 ? '+' : ''}${v}`);
    if (stats.length) parts.push(stats.join(', '));
    return parts.length ? ` (${parts.join('; ')})` : '';
  };
  const equipment = asList(snap.equipment);
  if (!unloaded) {
    out.push(
      equipment.length
        ? `Equipo puesto:\n${equipment.map((e) => `- ${e.slot}: ${e.item}${gearText(e)}`).join('\n')}`
        : 'Equipo puesto: nada.',
    );
  }
  if (snap.bags && !unloaded) {
    let ahTotal = 0;
    let ahCount = 0;
    let vendorTotal = 0;
    const toAuction = [];
    let gainTotal = 0;
    const items = asList(snap.bags.items).map((it) => {
      const p = bagPriceFields(it, auction);
      const count = Number(it.count) || 1;
      const prices = [];
      // Lo ligado no se puede subastar: su precio de la subasta no cuenta.
      if (p.bound) prices.push('ligado');
      if (p.ah && !p.bound) {
        prices.push(`subasta ${money(p.ah)}`);
        ahTotal += p.ah * count;
        ahCount++;
      }
      if (p.vendor) {
        prices.push(`tienda ${money(p.vendor)}`);
        vendorTotal += p.vendor * count;
      }
      if (p.auctionGain) {
        const old = p.ahDays != null && p.ahDays > auctionData.STALE_DAYS ? `, precio de hace ${p.ahDays} días` : '';
        prices.push(`mejor en la subasta: +${money(p.auctionGain)}${count > 1 ? ' con la pila' : ''}${old}`);
        toAuction.push(it.name);
        gainTotal += p.auctionGain;
      }
      return `${it.name}${count > 1 ? ` x${count}` : ''}${it.equipLoc ? gearText(it) : ''}${prices.length ? ` [${prices.join(', ')}]` : ''}`;
    });
    const note =
      ahCount || vendorTotal ? '; precios por unidad: «subasta» es el de Auctionator y «tienda» lo que paga un vendedor' : '';
    out.push(`Bolsas (${snap.bags.free}/${snap.bags.slots} huecos libres${note}): ${items.join(', ') || 'vacías'}.`);
    if (ahCount || vendorTotal) {
      const parts = [];
      if (ahCount) parts.push(`en la subasta unos ${money(ahTotal)} (solo cuenta lo que tiene precio en Auctionator)`);
      if (vendorTotal) parts.push(`a un vendedor ${money(vendorTotal)}`);
      out.push(`Lo que vale lo que lleva en las bolsas: ${parts.join('; ')}.`);
    }
    if (toAuction.length) {
      out.push(
        `Conviene venderlo en la subasta y no en la tienda (saca al menos el doble, ya sin el 5% que se queda la subasta): ${toAuction.join(', ')}. En total, unos ${money(gainTotal)} más que vendiéndolo todo en la tienda.`,
      );
    }
  }
  const ps = unloaded ? null : playerStats(snap.stats);
  if (ps && ps.primary.some((v) => v != null)) {
    const prim = ps.primary.map((v, i) => (v != null ? `${ps.primaryNames[i] || `stat${i + 1}`} ${v}` : '')).filter(Boolean);
    const extra = [
      ps.armor != null ? `armadura ${ps.armor}` : '',
      ps.attackPower ? `poder de ataque ${ps.attackPower}` : '',
      ps.spellPower ? `poder con hechizos ${ps.spellPower}` : '',
      ps.crit ? `crítico ${ps.crit}%` : '',
    ].filter(Boolean);
    out.push(`Estadísticas del personaje: ${[...prim, ...extra].join(', ')}.`);
  }
  const trees = asList(snap.talents && snap.talents.trees);
  if (trees.length) {
    const list = trees.map((t) => `${t.name} ${t.points}`).join(', ');
    out.push(`Talentos: ${list}${snap.talents.unspent ? `; ${snap.talents.unspent} puntos sin gastar` : ''}.`);
  }
  const reps = asList(snap.reputations);
  if (reps.length && (reps.length <= FEW_REPUTATIONS || REPUTATION_TOPIC.test(question))) {
    out.push(`Reputaciones: ${reps.map((r) => `${r.name} ${r.standing} (${r.value}/${r.max})`).join('; ')}.`);
  } else if (reps.length) {
    out.push(`(Hay ${reps.length} reputaciones guardadas; se incluyen cuando la pregunta trata de reputación.)`);
  }
  const members = asList(snap.group && snap.group.members);
  if (members.length) {
    out.push(
      `${snap.group.raid ? 'Banda' : 'Grupo'}: ${members.map((m) => `${m.name} (${m.class} ${m.level})`).join(', ')}.`,
    );
  }
  if (snap.target) {
    const t = snap.target;
    out.push(
      `Objetivo seleccionado: ${t.name}, nivel ${t.level === -1 ? '??' : t.level}${t.classification && t.classification !== 'normal' ? ` (${t.classification})` : ''}${t.creatureType ? `, ${t.creatureType}` : ''}${t.hostile ? ', hostil' : ''}${t.dead ? ', muerto' : ''}.`,
    );
  }

  // Subasta: solo los objetos que nombra la pregunta (o lo más caro, si pregunta por precios).
  const auctionText = auction
    ? auctionData.auctionContextText(auction, question)
    : snap.addonVersion && compareVersions(snap.addonVersion, '1.0.2') >= 0
      ? auctionData.noAuctionText(question)
      : '';
  if (auctionText) out.push(auctionText);

  // Diario (Huellas en el addon): lo que ha hecho cada día (para «¿qué hice ayer?»).
  const huellasPart = huellasText(huellas, question);
  if (huellasPart) out.push(huellasPart);

  return out.join('\n\n');
}

// ---------- Vigilancia del archivo ----------

/**
 * Lo que va delante de la clave de un personaje (la de ArkyDB.chars) en la app: nada en WoW Forever (y en una
 * carpeta que no es la de una versión); en las demás, su carpeta («_retail_:Arky-Stormrage»). Así dos personajes
 * que se llamen igual en dos versiones del juego no comparten chats ni Diario, y las claves de Forever (las de
 * siempre) no cambian.
 */
function keyPrefix(gameDir) {
  const base = path.basename(gameDir || '').toLowerCase();
  return isGameDirName(base) && base !== '_forever_' ? `${base}:` : '';
}

/**
 * Vigila los datos del addon de cada versión del juego que lo tiene (de cada una, su archivo más reciente,
 * ArkyAI.lua) y avisa cuando cambian. Junta los personajes de todas; por defecto se ve el último con el que se
 * jugó, en cualquiera de ellas. onChange(summary) recibe el resumen (o { available:false }).
 */
function createContextWatcher({ getWowPath, onChange, intervalMs = 2500 }) {
  // games: una por versión del juego con datos, en el orden de gameDirs: { dir, file, mtimeMs, db, game, prefix }.
  let games = [];
  let seen = ''; // los archivos y sus fechas de la última lectura
  let current = { key: '', game: null, ctx: null, summary: { available: false } };
  let timer = null;
  // El personaje elegido en la cabecera ('' = el último con el que se jugó). Si en el juego se entra con otro
  // (cambia el del último /reload, en cualquier versión del juego), se vuelve a seguir al juego.
  let picked = '';
  let gameLast = '';

  const isChar = (g, raw) => Boolean(raw && g.db.chars[raw] && typeof g.db.chars[raw] === 'object');
  /** La versión del juego y la clave en su ArkyDB de una clave de la app, o null si no está. */
  function resolve(key) {
    if (typeof key !== 'string' || !key) return null;
    const g = games.find((x) => x.prefix && key.startsWith(x.prefix)) || games.find((x) => !x.prefix);
    const raw = g ? key.slice(g.prefix.length) : '';
    return g && isChar(g, raw) ? { g, raw } : null;
  }
  /** El último con el que se jugó: el último de la versión del juego que guardó más tarde. */
  function lastOfAll() {
    const g = games.reduce((a, x) => (!a || x.mtimeMs > a.mtimeMs ? x : a), null);
    const raw = g ? characters.lastKeyOf(g.db) : '';
    return raw ? g.prefix + raw : '';
  }
  /** Los personajes de todas las versiones del juego, cada una con los suyos (ver characters.characterList). */
  function allCharacters() {
    return games.flatMap((g) =>
      characters.characterList(g.db).map((c) => ({ ...c, key: g.prefix + c.key, game: g.game, last: g.prefix + c.key === gameLast })),
    );
  }
  /** Los datos y el resumen de un personaje (su clave en la app). */
  function view(key) {
    const found = resolve(key) || resolve(gameLast);
    if (!found) return null;
    const { g, raw } = found;
    const ctx = contextOf(g.db, g.file, raw);
    if (!ctx) return null;
    const appKey = g.prefix + ctx.key;
    const summary = summarize(ctx, g.file, g.mtimeMs, { key: appKey, latest: appKey === gameLast, characters: allCharacters() });
    return { key: appKey, game: g, ctx, summary };
  }
  function show() {
    current = view(picked || gameLast) || { key: '', game: null, ctx: null, summary: { available: false } };
  }

  function check(force = false) {
    const wowPath = getWowPath();
    // De cada versión del juego con el addon, su archivo de datos más reciente.
    const found = wowPath
      ? gameDirs(wowPath)
          .filter(addonInstalled)
          .map((dir) => ({ dir, sv: findSavedVariables(dir)[0] }))
          .filter((x) => x.sv)
      : [];
    const sig = found.map((x) => `${x.sv.file}|${x.sv.mtimeMs}`).join('\n');
    if (!found.length) {
      seen = '';
      if (current.summary.available || force) {
        games = [];
        current = { key: '', game: null, ctx: null, summary: { available: false } };
        onChange(current.summary);
      }
      return;
    }
    if (!force && sig === seen) return;
    const next = [];
    for (const { dir, sv } of found) {
      const old = games.find((g) => g.file === sv.file && g.mtimeMs === sv.mtimeMs);
      if (old) {
        next.push(old);
        continue;
      }
      try {
        const vars = parseSavedVariables(fs.readFileSync(sv.file, 'utf8'));
        const db = vars.ArkyDB;
        if (db && typeof db === 'object' && db.chars && typeof db.chars === 'object') {
          next.push({ dir, file: sv.file, mtimeMs: sv.mtimeMs, db, game: gameName(dir), prefix: keyPrefix(dir) });
        }
      } catch (err) {
        // WoW puede estar a mitad de escribir: se reintenta en la siguiente vuelta.
        seen = '';
        current = { ...current, summary: { available: false, error: tr('main.readFailed', { file: sv.file, message: err.message }) } };
        onChange(current.summary);
        return;
      }
    }
    games = next;
    seen = sig;
    const last = lastOfAll();
    if (picked && gameLast && last !== gameLast) picked = '';
    gameLast = last;
    if (picked === gameLast || !resolve(picked)) picked = '';
    show();
    onChange(current.summary);
  }

  /** Los datos y el resumen del personaje `key` (su clave en la app) o, sin él, del que se ve. */
  const viewOf = (key) => (key && key !== current.key && resolve(key) ? view(key) : current.ctx ? current : null);

  return {
    start() {
      check(true);
      timer = setInterval(() => check(false), intervalMs);
    },
    stop() {
      clearInterval(timer);
    },
    refresh: () => check(true),
    summary: () => current.summary,
    /** El mercado (market.cjs) y los datos del addon, para las consultas del Mercado. */
    market: () => (current.ctx ? { m: current.ctx.market, db: current.ctx.db } : { m: null, db: null }),
    /** Dónde cae cada mapa del personaje que se ve, con el arte de Retail (para openmap.cjs), o null. */
    mapFrame: () => (current.ctx ? mapFrameOf(current.ctx.mapa) : null),
    /** Cambia al personaje `key` (su clave en la app; '' o el último con el que se jugó = seguir al juego). */
    select(key) {
      if (!games.length) return current.summary;
      const wanted = resolve(key) ? key : '';
      picked = wanted === gameLast ? '' : wanted;
      show();
      onChange(current.summary);
      return current.summary;
    },
    /** «Arky Shadowheart» del personaje `key` (o del que se ve), '' sin datos. */
    nameOf(key = '') {
      const found = resolve(key || current.key);
      return found ? characters.charName(found.g.db, found.raw) : '';
    },
    /**
     * La versión del juego del personaje `key` (o del que se ve): { name («Retail»…; '' en una carpeta suelta), dir,
     * locale (el idioma de su cliente: enUS, esES…; '' si el addon no lo dice) } o null sin datos.
     */
    gameOf(key = '') {
      const v = viewOf(key);
      return v ? { name: v.game.game, dir: v.game.dir, locale: v.summary.locale || '' } : null;
    },
    /**
     * De qué personaje es cada chat antiguo (ver characters.cjs), o null sin datos del juego. Son de antes de que
     * los chats fueran por personaje, cuando Arky solo leía WoW Forever: se reparten entre los de Forever (o, si
     * no hay, los de la primera versión del juego).
     */
    assignChats(items) {
      const g = games.find((x) => !x.prefix) || games[0];
      if (!g) return null;
      const owners = characters.assignChats(g.db, g.file, items);
      for (const id of Object.keys(owners)) if (owners[id]) owners[id] = g.prefix + owners[id];
      return owners;
    },
    /** El texto para la IA del personaje `key` (el del chat) o, sin él, del que se ve en la cabecera. */
    contextFor(question, key = '') {
      const v = viewOf(key);
      if (!v) return '';
      const { ctx, summary } = v;
      const last = resolve(gameLast);
      const away = summary.latest === false && last
        ? {
            last: characters.charName(last.g.db, last.raw),
            // Si el último con el que jugó es de otra versión del juego, cuál.
            lastGame: last.g !== v.game ? last.g.game : '',
          }
        : null;
      return buildContextText(ctx.snap, question, {
        updatedAt: summary.updatedAt || v.game.mtimeMs,
        auction: ctx.auction,
        huellas: summary.huellas || null,
        away,
        game: summary.game || '',
      });
    },
  };
}

// ---------- Instalar el addon ----------

function readToc(dir, name = ADDON_NAME) {
  try {
    return fs.readFileSync(path.join(dir, `${name}.toc`), 'utf8');
  } catch {
    return '';
  }
}

const tocVersion = (toc) => (/^## Version:\s*(.+)$/m.exec(toc) || [])[1]?.trim() || '';

const TOC_INTERFACE = /^## Interface:[ \t]*([^\r\n]*)/m;
const splitList = (text) => String(text || '').split(',').map((s) => s.trim()).filter(Boolean);
/** Los números del «## Interface» de un .toc: «16001, 120005» da ['16001', '120005']. */
const tocInterfaces = (toc) => splitList((TOC_INTERFACE.exec(toc) || [])[1]);

/**
 * El .toc con el número `n` de una versión del juego añadido a su «## Interface» (si no lo tenía). Cada versión
 * carga el addon solo si su número está en la lista; si no, lo marca como desfasado y no lo carga.
 */
function tocForGame(toc, n) {
  if (!n || tocInterfaces(toc).includes(String(n))) return toc;
  if (!TOC_INTERFACE.test(toc)) return `## Interface: ${n}\n${toc}`;
  return toc.replace(TOC_INTERFACE, (_, list) => `## Interface: ${[...splitList(list), String(n)].join(', ')}`);
}

function readTocVersion(dir, name = ADDON_NAME) {
  return tocVersion(readToc(dir, name));
}

const addonsDir = (wowPath) => path.join(wowPath, 'Interface', 'AddOns');

/** ¿Está el addon en Interface\AddOns? Sin su .toc, WoW no lo carga. */
function addonInstalled(wowPath) {
  return Boolean(readToc(path.join(addonsDir(wowPath), ADDON_NAME)));
}

/**
 * El addon en cada versión del juego (ver gameDirs): [{ dir, name, version, interfaceOk }]. version: la instalada
 * ('' si no está). interfaceOk: su .toc lleva el número de esa versión del juego (o no se sabe cuál es); si no, el
 * juego no lo carga.
 */
function addonGames(wowPath) {
  return gameDirs(wowPath).map((dir) => {
    const toc = readToc(path.join(addonsDir(dir), ADDON_NAME));
    const n = toc ? gameInterface(dir) : 0;
    return {
      dir,
      name: gameName(dir),
      version: tocVersion(toc),
      interfaceOk: !n || tocInterfaces(toc).includes(String(n)),
    };
  });
}

/**
 * Estado del addon en WoW: si se encuentra el juego, la versión instalada y la que trae la app. installedVersion: la
 * más vieja de las versiones del juego donde está ('' si no está en ninguna). games: cómo está en cada versión del
 * juego que hay instalada.
 */
function addonStatus(wowPath, sourceDir) {
  const games = addonGames(wowPath);
  let installedVersion = '';
  for (const g of games) {
    if (g.version && (!installedVersion || compareVersions(g.version, installedVersion) < 0)) installedVersion = g.version;
  }
  return {
    wowFound: isWowFolder(wowPath),
    installedVersion,
    bundledVersion: readTocVersion(sourceDir),
    games: games.map(({ name, version, interfaceOk }) => ({ name, version, interfaceOk })),
  };
}

// Addons que ponen la flecha con /way. La carpeta debe tener algún .toc (TomTom trae uno por versión del juego).
const WAYPOINT_ADDONS = [
  { id: 'shortestPath', folder: 'ShortestPathForever', title: 'Shortest Path Forever' },
  { id: 'tomtom', folder: 'TomTom', title: 'TomTom' },
];

/**
 * Qué addons de waypoints hay en la carpeta AddOns: [{ id, title }]. null si no se sabe dónde está WoW.
 * Solo dice si están instalados, no si el jugador los tiene activados en el juego.
 */
function waypointAddons(wowPath) {
  if (!wowPath || !isWowFolder(wowPath)) return null;
  return WAYPOINT_ADDONS.filter((a) => hasAddon(wowPath, a.folder)).map(({ id, title }) => ({ id, title }));
}

/** ¿Hay en AddOns una carpeta con ese nombre y algún .toc dentro? (Sin .toc WoW no lo carga.) */
function hasAddon(wowPath, folder) {
  try {
    return fs.readdirSync(path.join(addonsDir(wowPath), folder)).some((f) => /\.toc$/i.test(f));
  } catch {
    return false;
  }
}

// Addons de otros autores con los que Arky responde mejor. Ninguno es obligatorio. En cada uno basta
// con una de sus opciones. QuestieDB no tiene página propia: se instala con Questie. Los «forever» son solo de
// WoW Forever: en otra versión del juego no se recomiendan (ver recommendedAddons).
const RECOMMENDED_ADDONS = [
  {
    id: 'questie',
    forever: true,
    options: [{ folder: 'QuestieDB', title: 'QuestieDB', url: 'https://www.curseforge.com/wow/addons/questie' }],
  },
  {
    id: 'auctionator',
    options: [{ folder: 'Auctionator', title: 'Auctionator', url: 'https://www.curseforge.com/wow/addons/auctionator' }],
  },
  {
    id: 'waypoints',
    options: [
      { folder: 'ShortestPathForever', title: 'Shortest Path Forever', url: 'https://www.curseforge.com/wow/addons/shortest-path-forever', forever: true },
      { folder: 'TomTom', title: 'TomTom', url: 'https://www.curseforge.com/wow/addons/tomtom' },
    ],
  },
  // El mapa del Diario es el de OpenMap (electron/openmap.cjs); su página es la de GitHub.
  {
    id: 'openmap',
    forever: true,
    options: [{ folder: 'OpenMap', title: 'OpenMap', url: 'https://github.com/openmap-world/openmap' }],
  },
  // Las peleas contra otros jugadores del Diario salen de Spy (readSpyEncounters).
  {
    id: 'spy',
    options: [{ folder: 'Spy', title: 'Spy', url: 'https://www.curseforge.com/wow/addons/spy' }],
  },
];

/**
 * La versión de un addon de otro autor, la de su .toc ('' si no la dice o es un marcador sin rellenar,
 * como @project-version@). Algunos solo traen el .toc de su versión del juego (QuestieDB_Forever.toc).
 */
function addonFolderVersion(wowPath, folder) {
  try {
    const dir = path.join(addonsDir(wowPath), folder);
    const tocs = fs.readdirSync(dir).filter((f) => /\.toc$/i.test(f));
    const toc = tocs.find((f) => f.toLowerCase() === `${folder.toLowerCase()}.toc`) || tocs[0];
    if (!toc) return '';
    const version = tocVersion(fs.readFileSync(path.join(dir, toc), 'utf8')).replace(/^v(?=\d)/i, '');
    return /^\d[\w.-]*$/.test(version) ? version : '';
  } catch {
    return '';
  }
}

/** ¿Es la carpeta de WoW Forever? (Una carpeta suelta, que no es la de una versión, se trata como Forever.) */
const isForeverDir = (dir) => !keyPrefix(dir);

/**
 * Qué addons recomendados están en la carpeta AddOns de esa versión del juego: [{ id, installed, options:
 * [{ title, url, installed, version }] }]; fuera de WoW Forever, sin los que son solo de Forever. null si no se
 * sabe dónde está WoW. Solo mira los archivos: si están activos en el juego lo dice el addon.
 */
function recommendedAddons(wowPath) {
  if (!wowPath || !isWowFolder(wowPath)) return null;
  const forever = isForeverDir(wowPath);
  const fits = (x) => forever || !x.forever;
  return RECOMMENDED_ADDONS.filter(fits).map((r) => {
    const options = r.options.filter(fits).map((o) => {
      const installed = hasAddon(wowPath, o.folder);
      return { title: o.title, url: o.url, installed, version: installed ? addonFolderVersion(wowPath, o.folder) : '' };
    });
    return { id: r.id, installed: options.some((o) => o.installed), options };
  });
}

const TOC_FILE = `${ADDON_NAME}.toc`;

/**
 * Copia el addon a Interface\AddOns\ArkyAI de una versión del juego. Su .toc lleva además el número de esa versión
 * del juego (ver tocForGame).
 */
function installAddon(wowPath, sourceDir) {
  if (!isWowFolder(wowPath)) {
    throw new Error(tr('main.wowFolderMissing'));
  }
  if (!fs.existsSync(path.join(sourceDir, TOC_FILE))) {
    throw new Error(tr('main.addonFilesMissing'));
  }
  const target = path.join(addonsDir(wowPath), ADDON_NAME);
  try {
    fs.mkdirSync(target, { recursive: true });
    for (const name of fs.readdirSync(sourceDir)) {
      if (name === TOC_FILE) continue;
      fs.copyFileSync(path.join(sourceDir, name), path.join(target, name));
    }
    // El .toc va el último: sin él, WoW no ve el addon a medio copiar.
    const toc = fs.readFileSync(path.join(sourceDir, TOC_FILE), 'utf8');
    fs.writeFileSync(path.join(target, TOC_FILE), tocForGame(toc, gameInterface(wowPath)));
  } catch (err) {
    // Sin permiso para escribir en la carpeta del juego.
    if (err && (err.code === 'EPERM' || err.code === 'EACCES')) throw new Error(tr('main.addonNoPermission', { dir: target }));
    throw err;
  }
  return { version: readTocVersion(target) };
}

/**
 * Instala el addon en todas las versiones del juego que haya (ver gameDirs): si juegas a WoW Forever y a Retail, en
 * las dos. Si falla en la de `wowPath`, error; en las demás se sigue. games: dónde quedó instalado («WoW Forever»…).
 */
function installAddonInGames(wowPath, sourceDir) {
  const res = installAddon(wowPath, sourceDir);
  const games = [gameName(wowPath)];
  for (const dir of gameDirs(wowPath).slice(1)) {
    try {
      installAddon(dir, sourceDir);
      games.push(gameName(dir));
    } catch {
      // sin permiso en esa carpeta: Ajustes dice que ahí falta
    }
  }
  return { ...res, games: games.filter(Boolean) };
}

/**
 * Si el jugador ya tiene el addon en alguna versión del juego, lo pone al día en todas: lo copia donde falta (una
 * versión que instaló después) y donde es más viejo que el de la app. Donde ya está al día, solo añade a su .toc el
 * número de esa versión del juego si le falta (pasa cuando WoW se actualiza a un parche nuevo). Uno más nuevo que
 * el de la app no se toca. Devuelve las carpetas que cambió.
 */
function syncAddon(wowPath, sourceDir) {
  const games = addonGames(wowPath);
  if (!games.some((g) => g.version)) return [];
  const bundled = readTocVersion(sourceDir);
  const changed = [];
  for (const g of games) {
    try {
      if (!g.version || compareVersions(bundled, g.version) > 0) {
        installAddon(g.dir, sourceDir);
      } else if (!g.interfaceOk) {
        const file = path.join(addonsDir(g.dir), ADDON_NAME, TOC_FILE);
        fs.writeFileSync(file, tocForGame(fs.readFileSync(file, 'utf8'), gameInterface(g.dir)));
      } else {
        continue;
      }
      changed.push(g.dir);
    } catch {
      // sin permiso o carpeta rara: ya lo verá en Ajustes
    }
  }
  return changed;
}

module.exports = {
  detectWowPath,
  normalizeWowPath,
  dirForVersion,
  versionForDir,
  parseMapFrame,
  gameDirs,
  gameName,
  gameInterface,
  isForeverDir,
  tocForGame,
  isWowFolder,
  isWowRunning,
  compareVersions,
  findSavedVariables,
  savedVariablesInGames,
  readContext,
  summarize,
  summarizeHuellas,
  huellasText,
  buildContextText,
  createContextWatcher,
  addonStatus,
  installAddon,
  installAddonInGames,
  syncAddon,
  waypointAddons,
  recommendedAddons,
  ADDON_NAME,
};
