// Lector del formato SavedVariables de WoW (tablas Lua escritas por el juego).
// Solo entiende datos (tablas, cadenas, números, booleanos, nil); nunca ejecuta código.

class LuaParseError extends Error {}

function parseSavedVariables(text) {
  let i = 0;
  let byteEscapes = false;
  const n = text.length;

  const fail = (msg) => {
    throw new LuaParseError(`${msg} (posición ${i})`);
  };

  function skip() {
    while (i < n) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '﻿') {
        i++;
      } else if (c === '-' && text[i + 1] === '-') {
        // comentario: -- [1]  o  --[[ ... ]]
        if (text[i + 2] === '[' && text[i + 3] === '[') {
          const end = text.indexOf(']]', i + 4);
          i = end < 0 ? n : end + 2;
        } else {
          while (i < n && text[i] !== '\n') i++;
        }
      } else {
        break;
      }
    }
  }

  function parseString() {
    const quote = text[i++];
    let out = '';
    while (i < n) {
      const c = text[i++];
      if (c === quote) return out;
      if (c === '\\') {
        const e = text[i++];
        switch (e) {
          case 'n': out += '\n'; break;
          case 't': out += '\t'; break;
          case 'r': out += '\r'; break;
          case 'a': out += '\x07'; break;
          case 'b': out += '\b'; break;
          case 'f': out += '\f'; break;
          case 'v': out += '\v'; break;
          case '\\': out += '\\'; break;
          case '"': out += '"'; break;
          case "'": out += "'"; break;
          case '\n': out += '\n'; break;
          default:
            if (e >= '0' && e <= '9') {
              // \ddd: byte decimal. Se juntan los bytes y se decodifica como UTF-8 al final.
              let digits = e;
              while (digits.length < 3 && text[i] >= '0' && text[i] <= '9') digits += text[i++];
              if (Number(digits) >= 0x80) byteEscapes = true;
              out += String.fromCharCode(Number(digits));
            } else {
              out += e;
            }
        }
      } else {
        out += c;
      }
    }
    return fail('cadena sin cerrar');
  }

  // Las secuencias \ddd representan bytes: si forman UTF-8 válido se recomponen.
  function fixBytes(s) {
    if (!/[\x80-\xff]/.test(s)) return s;
    const bytes = [];
    for (const ch of s) {
      const code = ch.codePointAt(0);
      if (code <= 0xff) bytes.push(code);
      else bytes.push(...Buffer.from(ch, 'utf8'));
    }
    const decoded = Buffer.from(bytes).toString('utf8');
    return decoded.includes('�') ? s : decoded;
  }

  function parseNumber() {
    const m = /^-?(0[xX][0-9a-fA-F]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?|inf|nan)/.exec(text.slice(i, i + 64));
    if (!m) fail('número no válido');
    i += m[0].length;
    const v = m[0];
    if (/inf/.test(v)) return v.startsWith('-') ? -Infinity : Infinity;
    if (/nan/.test(v)) return NaN;
    return Number(v);
  }

  function parseIdent() {
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i, i + 256));
    if (!m) fail('se esperaba un nombre');
    i += m[0].length;
    return m[0];
  }

  function parseValue() {
    skip();
    const c = text[i];
    if (c === '{') return parseTable();
    if (c === '"' || c === "'") {
      byteEscapes = false;
      const s = parseString();
      return byteEscapes ? fixBytes(s) : s;
    }
    if (c === '-' || c === '.' || (c >= '0' && c <= '9')) return parseNumber();
    const word = parseIdent();
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'nil') return null;
    return fail(`valor inesperado "${word}"`);
  }

  function parseTable() {
    i++; // {
    const map = new Map();
    let nextIndex = 1;
    for (;;) {
      skip();
      if (text[i] === '}') {
        i++;
        break;
      }
      let key;
      if (text[i] === '[') {
        i++;
        key = parseValue();
        skip();
        if (text[i] !== ']') fail('se esperaba ]');
        i++;
        skip();
        if (text[i] !== '=') fail('se esperaba =');
        i++;
        map.set(key, parseValue());
      } else {
        // clave con nombre (a = 1) o valor de lista implícito
        const save = i;
        if (/[A-Za-z_]/.test(text[i] || '')) {
          const ident = parseIdent();
          skip();
          if (text[i] === '=') {
            i++;
            map.set(ident, parseValue());
          } else {
            i = save;
            map.set(nextIndex++, parseValue());
          }
        } else {
          map.set(nextIndex++, parseValue());
        }
      }
      skip();
      if (text[i] === ',' || text[i] === ';') i++;
    }
    return toJs(map);
  }

  // Tabla con claves 1..n consecutivas → array; si no, objeto. Una tabla vacía → array vacío
  // (en Lua no se distingue; así las listas vacías se pueden recorrer sin comprobaciones).
  function toJs(map) {
    const keys = [...map.keys()];
    if (keys.length === 0) return [];
    const isArray =
      keys.length > 0 && keys.every((k) => typeof k === 'number') && keys.every((k, idx) => map.has(idx + 1) && k >= 1);
    if (isArray) {
      const arr = [];
      for (let k = 1; k <= keys.length; k++) arr.push(map.get(k));
      return arr;
    }
    const obj = {};
    for (const [k, v] of map) obj[String(k)] = v;
    return obj;
  }

  const globals = {};
  for (;;) {
    skip();
    if (i >= n) break;
    const name = parseIdent();
    skip();
    if (text[i] !== '=') fail('se esperaba = tras el nombre de la variable');
    i++;
    globals[name] = parseValue();
  }
  return globals;
}

module.exports = { parseSavedVariables, LuaParseError };
