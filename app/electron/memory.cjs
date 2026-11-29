// Memoria entre chats: cosas que el jugador quiere que Arky AI recuerde (objetivos, preferencias, con quién juega…).
// Se guarda en un archivo JSON en la carpeta de datos de la app.
//
// La IA guarda u olvida escribiendo etiquetas en su respuesta, que la app quita antes de mostrarla:
//   [[memoria: texto]]   → guarda un recuerdo
//   [[olvidar: texto]]   → borra los recuerdos que contengan ese texto
//
// La memoria es una para todos los personajes, pero cada recuerdo apunta con cuál se guardó (char: «Arky
// Shadowheart»): la IA usa lo del jugador con todos y lo de un personaje (profesiones, misiones…) solo con ese.
const fs = require('node:fs');
const crypto = require('node:crypto');

const MAX_ITEMS = 100;
const MAX_LEN = 300;
// Recuerdos que se mandan a la IA en cada pregunta (los más recientes).
const MAX_IN_PROMPT = 40;

const MARKER = /\[\[\s*(memoria|recordar|olvidar)\s*:\s*([^\]]*?)\s*\]\]/gi;

const fold = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);

// El jugador pide recordar u olvidar algo de forma explícita.
const EXPLICIT_REQUEST =
  /\b(recuerda|recuerdes|recordar|acuerdate|guarda|guardes|apunta|apuntate|anota|memoriza|no (te )?olvides|olvida|borra|remember|save|note|memori[sz]e|don'?t forget|forget)\b/;

/**
 * ¿Se aceptan los recuerdos que la IA quiera guardar u olvidar con este mensaje del jugador? Solo si él lo pidió
 * ("recuerda que…", "olvida lo de…"): algunos modelos guardan casi cualquier pregunta ("Necesita guía de YouTube
 * para la misión X", un "Hola" como "Saludo inicial").
 */
const allowAiMemory = (userText) => EXPLICIT_REQUEST.test(fold(userText));

/** Separa las etiquetas de memoria del texto visible. */
function parseMemoryMarkers(text) {
  const add = [];
  const forget = [];
  const visible = String(text || '')
    .replace(MARKER, (_m, kind, value) => {
      const v = clean(value);
      if (v) (kind.toLowerCase() === 'olvidar' ? forget : add).push(v);
      return '';
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { text: visible, add, forget };
}

function createMemoryStore({ file }) {
  let items = [];
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(raw)) {
      items = raw.filter((x) => x && x.id && typeof x.text === 'string');
      for (const x of items) if (typeof x.char !== 'string' || !x.char) delete x.char;
    }
  } catch {
    items = [];
  }

  const persist = () => {
    try {
      fs.writeFileSync(file, JSON.stringify(items, null, 2), 'utf8');
    } catch {
      // sin disco: la memoria dura hasta cerrar Arky AI
    }
  };

  const list = () => items.map((x) => ({ ...x }));

  /**
   * Añade un recuerdo; si ya hay uno igual, no lo repite. Devuelve el recuerdo o null.
   * char: el personaje con el que se juega al guardarlo («Arky Shadowheart»; '' si no se sabe).
   */
  function add(text, source = 'user', char = '') {
    const t = clean(text);
    if (!t) return null;
    const existing = items.find((x) => fold(x.text) === fold(t));
    if (existing) return existing;
    const item = { id: crypto.randomBytes(6).toString('hex'), text: t, source, createdAt: Date.now() };
    const who = clean(char).slice(0, 80);
    if (who) item.char = who;
    items.push(item);
    if (items.length > MAX_ITEMS) items = items.slice(-MAX_ITEMS);
    persist();
    return item;
  }

  function update(id, text) {
    const t = clean(text);
    const item = items.find((x) => x.id === id);
    if (!item || !t) return false;
    item.text = t;
    item.updatedAt = Date.now();
    persist();
    return true;
  }

  function remove(id) {
    const before = items.length;
    items = items.filter((x) => x.id !== id);
    if (items.length !== before) persist();
    return items.length !== before;
  }

  /** Borra los recuerdos que contienen ese texto (sin distinguir mayúsculas ni tildes). Devuelve los borrados. */
  function forget(text) {
    const q = fold(text);
    if (!q) return [];
    const gone = items.filter((x) => fold(x.text).includes(q) || q.includes(fold(x.text)));
    if (gone.length) {
      items = items.filter((x) => !gone.includes(x));
      persist();
    }
    return gone;
  }

  function clear() {
    items = [];
    persist();
  }

  /** Texto para las instrucciones de la IA ('' si no hay recuerdos). */
  function promptText() {
    if (!items.length) return '';
    return items
      .slice(-MAX_IN_PROMPT)
      .map((x) => `- ${x.text}${x.char ? ` (guardado jugando con ${x.char})` : ''}`)
      .join('\n');
  }

  /**
   * Aplica las etiquetas de una respuesta: guarda y olvida. Devuelve { text, saved, forgotten }.
   * userText: la pregunta del jugador; si no hay nada que recordar en ella, las etiquetas solo se quitan.
   * char: el personaje con el que se juega ahora (lo que se guarde lo lleva apuntado).
   */
  function applyFromReply(reply, userText, char = '') {
    const { text, add: toAdd, forget: toForget } = parseMemoryMarkers(reply);
    if (userText !== undefined && !allowAiMemory(userText)) return { text, saved: [], forgotten: [] };
    const forgotten = toForget.flatMap((t) => forget(t).map((x) => x.text));
    const saved = toAdd.map((t) => add(t, 'ai', char)).filter(Boolean).map((x) => x.text);
    return { text, saved, forgotten };
  }

  return { list, add, update, remove, forget, clear, promptText, applyFromReply };
}

module.exports = { createMemoryStore, parseMemoryMarkers, allowAiMemory };
