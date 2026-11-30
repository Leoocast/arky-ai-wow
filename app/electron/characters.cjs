// Los personajes del archivo del addon (ArkyDB.chars): la lista para cambiar de uno a otro en la cabecera y de
// quién es cada chat de antes de que los chats fueran por personaje.
const fs = require('node:fs');
const path = require('node:path');
const icons = require('./wow-icons.cjs');
const { portraitArt } = require('./market.cjs');

const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const asList = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
const finite = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v) => (typeof v === 'string' ? v : '');

/** La clave del último personaje con el que se jugó (ArkyDB.last, el del último /reload), o la primera que haya. */
function lastKeyOf(db) {
  const chars = db && isObj(db.chars) ? db.chars : {};
  if (db && typeof db.last === 'string' && isObj(chars[db.last])) return db.last;
  return Object.keys(chars).find((k) => isObj(chars[k])) || '';
}

/** «Arky Shadowheart»: nombre y apellido de un personaje ('' si no está). */
function charName(db, key) {
  const s = db && isObj(db.chars) ? db.chars[key] : null;
  const c = isObj(s) && isObj(s.character) ? s.character : {};
  return [str(c.name), str(c.surname)].filter(Boolean).join(' ');
}

/**
 * Todos los personajes del archivo: el último con el que se jugó primero y luego del más reciente al más
 * antiguo. updatedAt: cuándo se guardaron sus datos por última vez (ms).
 */
function characterList(db) {
  const chars = db && isObj(db.chars) ? db.chars : {};
  const last = lastKeyOf(db);
  return Object.entries(chars)
    .filter(([, s]) => isObj(s) && isObj(s.character))
    .map(([key, s]) => {
      const c = s.character;
      const loc = isObj(s.location) ? s.location : {};
      return {
        key,
        name: str(c.name),
        surname: str(c.surname),
        className: str(c.class),
        classFile: str(c.classFile),
        race: str(c.race),
        level: Number(c.level) || 0,
        zone: str(loc.zone),
        portrait: icons.racePortrait(c.raceFile, c.sex),
        portraitArt: portraitArt(c.portrait),
        classIcon: icons.classIcon(c.classFile),
        updatedAt: Number(s.updated) ? Number(s.updated) * 1000 : null,
        last: key === last,
      };
    })
    .sort((a, b) => Number(b.last) - Number(a.last) || (b.updatedAt || 0) - (a.updatedAt || 0));
}

// ---------- Chats de antes de que fueran por personaje ----------

// Margen alrededor de una sesión de juego: un chat empezado poco antes de entrar o poco después de salir es de
// ese personaje.
const SESSION_MARGIN = 30 * 60;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha local («AAAA-MM-DD», como las del Diario) y segundos desde las 0:00 de un momento (ms). */
function localDay(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    sec: d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(),
  };
}

/** Cuándo se crearon las carpetas de personaje de la cuenta (WTF\Account\<cuenta>\<reino>\<personaje>): { nombre: [ms] }. */
function folderBirths(svFile) {
  const out = {};
  if (!svFile) return out;
  const account = path.dirname(path.dirname(svFile));
  let realms = [];
  try {
    realms = fs.readdirSync(account, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'SavedVariables');
  } catch {
    return out;
  }
  for (const realm of realms) {
    try {
      for (const c of fs.readdirSync(path.join(account, realm.name), { withFileTypes: true })) {
        if (!c.isDirectory()) continue;
        const ms = fs.statSync(path.join(account, realm.name, c.name)).birthtimeMs;
        if (ms > 0) (out[c.name] ??= []).push(ms);
      }
    } catch {
      /* reino ilegible */
    }
  }
  return out;
}

/** De cada personaje: desde cuándo existe (lo más antiguo que se sepa) y su Diario. */
function charHistory(db, svFile) {
  const chars = db && isObj(db.chars) ? db.chars : {};
  const births = folderBirths(svFile);
  return Object.keys(chars)
    .filter((key) => isObj(chars[key]))
    .map((key) => {
      const c = isObj(chars[key].character) ? chars[key].character : {};
      // Su carpeta en WTF («Nombre-Apellido» en Forever): el juego la crea la primera vez que entras con él.
      const who = str(c.name) && str(c.surname) ? `${c.name}-${c.surname}` : str(c.name);
      const book = db.huellas && isObj(db.huellas[key]) ? db.huellas[key] : null;
      const since = book && finite(book.since) > 0 ? finite(book.since) * 1000 : null;
      const dias = book && isObj(book.dias) ? book.dias : {};
      const firstDay = Object.keys(dias).filter((k) => DAY_KEY.test(k)).sort()[0];
      const seen = [...((who && births[who]) || []), since, firstDay ? new Date(`${firstDay}T00:00:00`).getTime() : null].filter(
        (n) => n > 0,
      );
      return { key, firstSeen: seen.length ? Math.min(...seen) : null, since, dias };
    });
}

/** El dueño de un chat empezado en `at` (ms), o '' si no se sabe (ver assignChats). */
function ownerAt(history, at) {
  let alive = history.filter((x) => x.firstSeen == null || x.firstSeen <= at);
  // Más antiguo que todo lo que se sabe (p. ej. con WoW reinstalado): del más antiguo, si solo hay uno.
  if (!alive.length && history.length) {
    const first = Math.min(...history.map((x) => x.firstSeen));
    alive = history.filter((x) => x.firstSeen - first < 60000);
  }
  if (alive.length === 1) return alive[0].key;
  const { date, sec } = localDay(at);
  const playing = []; // [clave, segundos hasta su sesión más cercana (0 si se estaba jugando)]
  const played = [];
  let unknown = false;
  for (const x of alive) {
    const day = isObj(x.dias[date]) ? x.dias[date] : null;
    const gaps = (day ? asList(day.ses).map(asList) : []).map(([a, b]) => {
      const start = finite(a);
      const end = Math.max(start, finite(b ?? a));
      return sec < start ? start - sec : sec > end ? sec - end : 0;
    });
    const gap = gaps.length ? Math.min(...gaps) : Infinity;
    if (gap <= SESSION_MARGIN) {
      playing.push([x.key, gap]);
    } else if (x.since == null || x.since > at) {
      // Su Diario aún no contaba: no se sabe si se jugó con él ese día.
      unknown = true;
    } else if (day && finite(day.t) > 0) {
      played.push(x.key);
    }
  }
  // Con varios cerca de esa hora, el de la sesión más cercana.
  if (playing.length) {
    playing.sort((a, b) => a[1] - b[1]);
    return playing.length === 1 || playing[0][1] < playing[1][1] ? playing[0][0] : '';
  }
  if (unknown) return '';
  return played.length === 1 ? played[0] : '';
}

/**
 * De qué personaje es cada chat de antes de que los chats fueran por personaje, por cuándo se empezó.
 * items: [{ id, at }] (at: cuándo se creó, ms) → { [id]: clave del personaje, o '' si no se sabe }.
 *  1. Solo cuentan los personajes que ya existían (por su carpeta en WTF y su Diario): si solo había uno, es suyo.
 *  2. Si se estaba jugando con uno (una sesión de su Diario, con media hora de margen), es suyo.
 *  3. Si de todos se sabe qué días se jugaron y ese día solo se jugó con uno, es suyo.
 */
function assignChats(db, svFile, items) {
  const history = charHistory(db, svFile);
  const out = {};
  for (const it of Array.isArray(items) ? items : []) {
    const at = Number(it && it.at);
    if (!it || typeof it.id !== 'string' || !Number.isFinite(at)) continue;
    out[it.id] = ownerAt(history, at);
  }
  return out;
}

module.exports = { lastKeyOf, charName, characterList, assignChats };
