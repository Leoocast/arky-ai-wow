// Traducciones del proceso principal (errores, bandeja, página de inicio de sesión).
// Usa los mismos diccionarios que la interfaz (i18n/*.json). Por defecto, español.

const DICTS = {
  es: require('../i18n/es.json'),
  en: require('../i18n/en.json'),
};

let current = 'es';

/** 'auto' | 'es' | 'en' + idioma del juego (esES, enUS…) + del sistema → 'es' | 'en'. */
function resolveLang(setting, gameLocale, systemLocale) {
  if (setting === 'es' || setting === 'en') return setting;
  const loc = gameLocale || systemLocale || '';
  return /^es/i.test(loc) ? 'es' : 'en';
}

function setLang(lang) {
  current = DICTS[lang] ? lang : 'es';
}

function getLang() {
  return current;
}

function lookup(dict, key) {
  let v = dict;
  for (const part of key.split('.')) {
    if (v == null || typeof v !== 'object') return undefined;
    v = v[part];
  }
  return typeof v === 'string' ? v : undefined;
}

/** Texto traducido; {nombre} se sustituye por vars.nombre. */
function tr(key, vars) {
  const text = lookup(DICTS[current], key) ?? lookup(DICTS.es, key) ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name) => (vars[name] != null ? String(vars[name]) : m));
}

module.exports = { tr, setLang, getLang, resolveLang };
