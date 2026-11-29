// Resumen: la crónica de cada día del Diario, que la IA va escribiendo por trozos.
//
// Con cada /reload (cada vez que cambian los datos del juego) se mira qué hay de nuevo en el día desde el
// último trozo y, si hay algo, se le pide a la IA un párrafo que siga el relato. Lo ya escrito no se vuelve a
// generar: a la IA se le pasa como definitivo y su respuesta se añade al final. Así el texto no cambia de un
// /reload a otro: solo crece. El título se escribe con el primer trozo y ya no cambia.
//
// Se guarda en resumen.json (carpeta de datos de la app), por personaje y día:
//   { v: 1, chars: { [personaje]: { [AAAA-MM-DD]: { title, frags: [{ from, to, at, text, counts }] } } } }
// from y to: segundos del día que cuenta el trozo; at: cuándo se escribió (ms); counts: cómo iba el día
// entonces (para saber qué es nuevo la próxima vez).

const fs = require('node:fs');
const { tr } = require('./i18n.cjs');

// Los últimos días con datos que se escriben solos con cada /reload (hoy y, pasada la medianoche, ayer).
const AUTO_DAYS = 2;
// Sitios que se le pasan a la IA en un trozo, como mucho.
const MAX_STOPS = 40;

// ---------- Los datos del día ----------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const int = (s, at, len) => {
  let n = 0;
  for (let i = 0; i < len; i++) {
    const v = B64.indexOf(s[at + i]);
    if (v < 0) return NaN;
    n = n * 64 + v;
  }
  return n;
};

/** Los mobs del día (addon 0.2.14): el segundo en que cayó cada uno y su nombre ('' si no se supo). */
function decodeKills(raw, names) {
  const out = [];
  for (let i = 0; typeof raw === 'string' && i + 11 <= raw.length; i += 11) {
    const t = int(raw, i + 6, 3);
    if (Number.isFinite(t)) out.push({ t, name: (names && names[int(raw, i + 9, 2) - 1]) || '' });
  }
  return out;
}

const MODES = ['pie', 'montura', 'vuelo', 'nado', 'fantasma'];
const COUNTERS = ['total', 'mobs', 'quests', 'deaths', 'xp', 'goldIn', 'goldOut', 'items', 'fish', 'jumps', 'falls'];

/** Cómo va el día (todo acumulado): se guarda con cada trozo para saber qué es nuevo en el siguiente. */
function countsOf(day) {
  const out = { m: {}, level: day.levels[1], firsts: [...day.firsts] };
  for (const k of MODES) out.m[k] = day.m[k] || 0;
  for (const k of COUNTERS) out[k] = day[k] || 0;
  return out;
}

const firstSecond = (day) => (day.sessions[0] ? day.sessions[0][0] : day.route[0] ? day.route[0].t : 0);
const lastSecond = (day) =>
  Math.max(day.sessions.length ? day.sessions[day.sessions.length - 1][1] : 0, day.route.length ? day.route[day.route.length - 1].t : 0);

/**
 * Lo nuevo del día desde el último trozo (todo el día si aún no hay ninguno), o null si no hay nada que
 * contar: ni sitios nuevos, ni muertes, ni niveles, ni misiones, ni mobs, ni peces, ni sitios por primera
 * vez, ni medio kilómetro más.
 */
function whatsNew(day, entry) {
  const frags = (entry && entry.frags) || [];
  const last = frags[frags.length - 1] || null;
  const prev = last ? last.counts : null;
  const after = last ? last.to : -1;
  const stops = day.route.filter((r) => r.t > after);
  const kills = decodeKills(day.kills, day.killNames).filter((k) => k.t > after);
  const delta = {};
  for (const k of COUNTERS) delta[k] = (day[k] || 0) - (prev ? prev[k] || 0 : 0);
  const meters = {};
  for (const k of MODES) meters[k] = (day.m[k] || 0) - (prev ? prev.m[k] || 0 : 0);
  const fromLevel = prev ? prev.level : day.levels[0];
  const toLevel = day.levels[1];
  const firsts = day.firsts.filter((f) => !(prev && prev.firsts.includes(f)));
  const something =
    stops.length > 0 ||
    delta.deaths > 0 ||
    toLevel > fromLevel ||
    delta.quests > 0 ||
    delta.mobs >= 3 ||
    delta.fish > 0 ||
    firsts.length > 0 ||
    delta.total >= 500;
  if (!something) return null;
  return { first: !last, from: last ? last.to : firstSecond(day), to: lastSecond(day), stops, kills, delta, meters, fromLevel, toLevel, firsts };
}

// ---------- Lo que se le pide a la IA ----------

const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
const dist = (m, lang) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(/\.0$/, '').replace('.', lang === 'es' ? ',' : '.')} km` : `${Math.round(m)} m`);
const MODE_NAME = {
  es: { pie: 'a pie', montura: 'en montura', vuelo: 'en vuelo', nado: 'nadando', fantasma: 'como fantasma' },
  en: { pie: 'on foot', montura: 'mounted', vuelo: 'flying', nado: 'swimming', fantasma: 'as a ghost' },
};

function money(copper, lang) {
  const g = Math.floor(copper / 10000);
  const s = Math.floor((copper % 10000) / 100);
  const c = copper % 100;
  const names = lang === 'es' ? ['oro', 'plata', 'cobre'] : ['gold', 'silver', 'copper'];
  return [g ? `${g} ${names[0]}` : '', s ? `${s} ${names[1]}` : '', c || (!g && !s) ? `${c} ${names[2]}` : ''].filter(Boolean).join(' ');
}

function longDate(date, lang) {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, d),
  );
}

const TEXT = {
  es: {
    who: (c) => `${c.name}, ${[c.race, c.className].filter(Boolean).join(' ').toLowerCase()}${c.level ? ` de nivel ${c.level}` : ''}`,
    instructions: (who) =>
      [
        `Eres el cronista de las aventuras de ${who} en World of Warcraft. Escribes su crónica del día como un relato aventurero, en tercera persona, con humor ligero y frases cortas. Escribe en español.`,
        'Te paso lo que ya está escrito del día: es definitivo. No lo repitas, no lo resumas y no lo cuentes de otra manera. Escribe solo la continuación: un párrafo de 2 a 4 frases (unas 90 palabras como mucho) que siga justo donde acaba, con lo nuevo.',
        'Usa solo los hechos de los datos: sitios, horas, muertes, mobs, niveles y cifras. No inventes misiones, jefes, personajes, objetos ni sitios que no aparezcan. El tono es tuyo; los hechos, no.',
        'Las horas, tal cual vienen (por ejemplo 23:43). Si das totales del día, di «en lo que va de día». No uses listas, títulos, markdown ni el punto medio (·).',
        'Si aún no hay nada escrito, pon también un título corto para el día (6 palabras como mucho, sin comillas).',
        'Contesta solo con JSON: {"title": "…", "text": "…"} (title vacío si el día ya tiene título).',
      ].join('\n'),
    day: (d) => `Día: ${d}.`,
    title: (t) => (t ? `Título del día: ${t}` : 'El día aún no tiene título.'),
    written: 'Lo ya escrito (definitivo, no lo toques):',
    nothing: '(Aún no hay nada escrito: es el principio del día.)',
    news: (a, b) => `Lo nuevo, de ${a} a ${b}:`,
    stops: 'Sitios en orden',
    marks: { first: 'primera vez', flight: 'llegó volando', dungeon: 'mazmorra', died: 'murió aquí' },
    deaths: (n) => `Muertes: ${n}`,
    kills: 'Mobs que mató',
    level: (a, b) => `Subió del nivel ${a} al ${b}`,
    quests: (n) => `Misiones entregadas: ${n}`,
    mobs: (n) => `Mobs matados: ${n}`,
    walked: 'Recorrió',
    jumps: (j, f) => `Saltos: ${j}${f ? `, caídas: ${f}` : ''}`,
    gold: (a, b) => `Oro: ganó ${a}${b ? ` y gastó ${b}` : ''}`,
    items: (n) => `Objetos conseguidos: ${n}`,
    fish: (n) => `Peces: ${n}`,
    firsts: 'Sitios pisados por primera vez',
    totals: 'En lo que va de día',
    totalsLine: (d, lang) =>
      `${dist(d.total, lang)} recorridos, ${d.mobs} mobs, ${d.quests} misiones, ${d.deaths} muertes, nivel ${d.levels[1]}, ${d.jumps} saltos`,
  },
  en: {
    who: (c) => `${c.name}, a level ${c.level || '?'} ${[c.race, c.className].filter(Boolean).join(' ')}`,
    instructions: (who) =>
      [
        `You are the chronicler of the adventures of ${who} in World of Warcraft. You write the day's chronicle as an adventure story, in the third person, with light humour and short sentences. Write in English.`,
        'You get what has already been written for the day: it is final. Do not repeat it, summarise it or retell it differently. Write only the continuation: one paragraph of 2 to 4 sentences (about 90 words at most) that picks up right where it ends, with what is new.',
        'Use only the facts in the data: places, times, deaths, mobs, levels and numbers. Do not invent quests, bosses, characters, items or places that are not there. The tone is yours; the facts are not.',
        'Times exactly as given (for example 23:43). If you give totals for the day, say "so far today". No lists, headings, markdown or middle dots (·).',
        'If nothing has been written yet, also give the day a short title (6 words at most, no quotes).',
        'Reply with JSON only: {"title": "…", "text": "…"} (empty title if the day already has one).',
      ].join('\n'),
    day: (d) => `Day: ${d}.`,
    title: (t) => (t ? `Title of the day: ${t}` : 'The day has no title yet.'),
    written: 'Already written (final, do not touch it):',
    nothing: '(Nothing written yet: this is the start of the day.)',
    news: (a, b) => `What is new, from ${a} to ${b}:`,
    stops: 'Places in order',
    marks: { first: 'first time', flight: 'arrived by flight', dungeon: 'dungeon', died: 'died here' },
    deaths: (n) => `Deaths: ${n}`,
    kills: 'Mobs killed',
    level: (a, b) => `Went from level ${a} to ${b}`,
    quests: (n) => `Quests turned in: ${n}`,
    mobs: (n) => `Mobs killed: ${n}`,
    walked: 'Travelled',
    jumps: (j, f) => `Jumps: ${j}${f ? `, falls: ${f}` : ''}`,
    gold: (a, b) => `Gold: earned ${a}${b ? ` and spent ${b}` : ''}`,
    items: (n) => `Items looted: ${n}`,
    fish: (n) => `Fish: ${n}`,
    firsts: 'Places visited for the first time',
    totals: 'So far today',
    totalsLine: (d, lang) =>
      `${dist(d.total, lang)} travelled, ${d.mobs} mobs, ${d.quests} quests, ${d.deaths} deaths, level ${d.levels[1]}, ${d.jumps} jumps`,
  },
};

/** Las instrucciones y los datos para pedir el siguiente trozo del día. */
function buildPrompt({ lang, character, day, entry, news }) {
  const L = TEXT[lang] || TEXT.es;
  const c = character || {};
  const who = L.who({
    name: [c.name, c.surname].filter(Boolean).join(' ') || '?',
    race: c.race || '',
    className: c.className || '',
    level: c.level || day.levels[1],
  });
  const frags = (entry && entry.frags) || [];
  const lines = [L.day(longDate(day.date, lang)), L.title(entry && entry.title), '', L.written];
  lines.push(frags.length ? frags.map((f) => f.text).join('\n\n') : L.nothing, '', L.news(clock(news.from), clock(news.to)));
  if (news.stops.length) {
    const stops = news.stops.slice(0, MAX_STOPS).map((r) => {
      const marks = [r.first ? L.marks.first : '', r.via === 'v' ? L.marks.flight : '', r.via === 'm' ? L.marks.dungeon : '', r.died ? L.marks.died : ''].filter(Boolean);
      return `${clock(r.t)} ${r.place}${r.zone && r.zone !== r.place ? ` (${r.zone})` : ''}${marks.length ? ` [${marks.join(', ')}]` : ''}`;
    });
    lines.push(`- ${L.stops}: ${stops.join('; ')}${news.stops.length > MAX_STOPS ? '; …' : ''}`);
  }
  const d = news.delta;
  if (d.deaths > 0) lines.push(`- ${L.deaths(d.deaths)}`);
  const named = new Map();
  for (const k of news.kills) if (k.name) named.set(k.name, (named.get(k.name) || 0) + 1);
  if (named.size) {
    const list = [...named].sort((a, b) => b[1] - a[1]).slice(0, 10);
    lines.push(`- ${L.kills}: ${list.map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(', ')}`);
  } else if (d.mobs > 0) {
    lines.push(`- ${L.mobs(d.mobs)}`);
  }
  if (news.toLevel > news.fromLevel) lines.push(`- ${L.level(news.fromLevel, news.toLevel)}`);
  if (d.quests > 0) lines.push(`- ${L.quests(d.quests)}`);
  const modes = MODES.filter((k) => news.meters[k] >= 20).map((k) => `${dist(news.meters[k], lang)} ${MODE_NAME[lang === 'es' ? 'es' : 'en'][k]}`);
  if (d.total >= 20) lines.push(`- ${L.walked}: ${dist(d.total, lang)}${modes.length ? ` (${modes.join(', ')})` : ''}`);
  if (d.jumps > 0) lines.push(`- ${L.jumps(d.jumps, Math.max(0, d.falls))}`);
  if (d.goldIn > 0 || d.goldOut > 0) lines.push(`- ${L.gold(money(Math.max(0, d.goldIn), lang), d.goldOut > 0 ? money(d.goldOut, lang) : '')}`);
  if (d.items > 0) lines.push(`- ${L.items(d.items)}`);
  if (d.fish > 0) lines.push(`- ${L.fish(d.fish)}`);
  if (news.firsts.length) lines.push(`- ${L.firsts}: ${news.firsts.join(', ')}`);
  lines.push('', `${L.totals}: ${L.totalsLine(day, lang)}.`);
  return { instructions: L.instructions(who), input: lines.join('\n') };
}

/** El título y el texto de la respuesta de la IA (JSON; si no lo es, el texto tal cual). null si no hay texto. */
function parseReply(raw) {
  const s = String(raw || '').trim();
  const clean = (t) =>
    String(t || '')
      .replace(/\*\*|__/g, '')
      .replace(/\s+·\s+/g, ', ')
      .trim();
  const m = s.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      const j = JSON.parse(m[0]);
      const text = clean(j.text);
      if (text) return { title: clean(j.title).replace(/^["«»“”']+|["«»“”'.]+$/g, ''), text };
    } catch {
      // no era JSON: se usa el texto
    }
  }
  const text = clean(s.replace(/^```\w*\s*|\s*```$/g, ''));
  return text ? { title: '', text } : null;
}

// ---------- El almacén ----------

/** La clave del personaje: la de ArkyDB si la da el resumen del juego, o «Nombre-Apellido» (o «Nombre-Reino»). */
function charKeyOf(summary) {
  if (!summary || !summary.available) return '';
  if (summary.charKey) return summary.charKey;
  const c = summary.character || {};
  return c.name ? `${c.name}-${c.surname || c.realm || ''}` : '';
}

/**
 * ask(instructions, input) → { ok, text, error } pide un texto a la IA; canRun() dice si se puede (el jugador
 * deja usar los datos del juego); onChange() avisa de que cambió algo (un trozo nuevo, escribiendo o un error).
 */
function createResumen({ file, ask, getLang, canRun = () => true, onChange = () => {} }) {
  let data = { v: 1, chars: {} };
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw && typeof raw.chars === 'object' && raw.chars) data = { v: 1, chars: raw.chars };
  } catch {
    // aún no hay resumen.json (o está roto): se empieza de cero
  }
  let busy = null; // { key, date } mientras la IA escribe
  const errors = new Map(); // `${key}|${date}` → mensaje
  let running = null;
  let pending = null; // el último resumen del juego que llegó mientras se escribía

  function save() {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
  }

  async function writeDay(key, day, summary) {
    const days = (data.chars[key] = data.chars[key] || {});
    const news = whatsNew(day, days[day.date]);
    if (!news) return false;
    busy = { key, date: day.date };
    errors.delete(`${key}|${day.date}`);
    onChange();
    try {
      const prompt = buildPrompt({ lang: getLang() === 'en' ? 'en' : 'es', character: summary.character, day, entry: days[day.date], news });
      const res = await ask(prompt.instructions, prompt.input);
      const reply = res && (res.ok || res.text) ? parseReply(res.text) : null;
      if (!reply) throw new Error((res && res.error) || tr('main.resumenNoText'));
      const entry = (days[day.date] = days[day.date] || { title: '', frags: [] });
      if (!entry.title && reply.title) entry.title = reply.title;
      entry.frags.push({ from: news.from, to: news.to, at: Date.now(), text: reply.text, counts: countsOf(day) });
      save();
      return true;
    } catch (err) {
      errors.set(`${key}|${day.date}`, err.message || String(err));
      return false;
    } finally {
      busy = null;
      onChange();
    }
  }

  async function run(summary) {
    const key = charKeyOf(summary);
    const days = summary && summary.huellas ? summary.huellas.days : [];
    if (key && days.length && canRun()) {
      for (const day of days.slice(-AUTO_DAYS)) await writeDay(key, day, summary);
    }
  }

  return {
    /** Con cada cambio de los datos del juego: escribe lo nuevo de los últimos días (de uno en uno). */
    update(summary) {
      if (running) {
        pending = summary;
        return running;
      }
      running = (async () => {
        let next = summary;
        while (next) {
          pending = null;
          await run(next);
          next = pending;
        }
        running = null;
      })();
      return running;
    },
    /** Escribe ya lo que falte de un día (al reintentar tras un error, o un día antiguo sin resumen). */
    async write(summary, date) {
      const key = charKeyOf(summary);
      const day = summary && summary.huellas ? summary.huellas.days.find((d) => d.date === date) : null;
      if (!key || !day || busy) return false;
      return writeDay(key, day, summary);
    },
    /** Lo que ve la interfaz: los días del personaje (sin lo interno), qué día se está escribiendo y los errores. */
    view(summary) {
      const key = charKeyOf(summary);
      const days = {};
      for (const [date, e] of Object.entries((key && data.chars[key]) || {})) {
        days[date] = { title: e.title || '', frags: e.frags.map(({ from, to, at, text }) => ({ from, to, at, text })) };
      }
      const errs = {};
      for (const [k, msg] of errors) if (k.startsWith(`${key}|`)) errs[k.slice(key.length + 1)] = msg;
      return { key, days, busy: busy && busy.key === key ? busy.date : null, errors: errs, off: !canRun() };
    },
  };
}

module.exports = { createResumen, whatsNew, countsOf, buildPrompt, parseReply, decodeKills, charKeyOf, AUTO_DAYS };
