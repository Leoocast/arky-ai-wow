// Prueba la comprobación de vídeos de YouTube (sin red: YouTube se simula).
// Uso: node scripts/test-video-check.cjs
const assert = require('node:assert/strict');
const { checkYoutubeLinks, cleanQuery } = require('../electron/video-check.cjs');

const REAL = 'dQw4w9WgXcQ';
const FAKE = 'Vh3J9fZ2kXU';
const asked = [];
// Respuesta de oEmbed: 200 si existe, 400 si el id no existe; 'offline' simula que no hay conexión.
const fakeFetch = async (url) => {
  const id = /v%3D([\w-]{11})/.exec(url)[1];
  asked.push(id);
  if (id === 'offlineXXXX') throw new Error('sin red');
  return { ok: id === REAL, status: id === REAL ? 200 : 400 };
};
const opts = { label: () => 'Buscar el vídeo en YouTube', fallbackQuery: 'guía de wow' };
const search = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

(async () => {
  // Sin enlaces de YouTube no se pregunta nada.
  assert.equal(await checkYoutubeLinks('Hola, ¿qué tal?', opts, fakeFetch), 'Hola, ¿qué tal?');
  assert.equal(asked.length, 0);

  // Un vídeo real se queda tal cual.
  const ok = `Mira: https://www.youtube.com/watch?v=${REAL}`;
  assert.equal(await checkYoutubeLinks(ok, opts, fakeFetch), ok);

  // Lo de la captura: título en negrita y el enlace inventado detrás → búsqueda con ese título.
  const fake = `**[Guía de nivel 1-60 para brujos en WoW Forever – Wowhead]** https://www.youtube.com/watch?v=${FAKE}`;
  assert.equal(
    await checkYoutubeLinks(fake, opts, fakeFetch),
    `**[Guía de nivel 1-60 para brujos en WoW Forever – Wowhead]** [Buscar el vídeo en YouTube](${search('Guía de nivel 1-60 para brujos en WoW Forever')})`,
  );

  // Enlace con título de Markdown: se queda el título y apunta a la búsqueda.
  const md = `Te dejo [Ruta de Durotar](https://youtu.be/${FAKE}) para empezar.`;
  assert.equal(await checkYoutubeLinks(md, opts, fakeFetch), `Te dejo [Ruta de Durotar](${search('Ruta de Durotar')}) para empezar.`);

  // Enlace solo en su línea: se busca lo que preguntó el jugador.
  assert.equal(
    await checkYoutubeLinks(`https://www.youtube.com/watch?v=${FAKE}`, opts, fakeFetch),
    `[Buscar el vídeo en YouTube](${search('guía de wow')})`,
  );

  // Sin conexión no se toca nada.
  const off = 'https://www.youtube.com/watch?v=offlineXXXX';
  assert.equal(await checkYoutubeLinks(off, opts, fakeFetch), off);

  assert.equal(cleanQuery('**Guía de Ragnaros** – YouTube:'), 'Guía de Ragnaros');
  console.log('OK: todas las pruebas de vídeos de YouTube pasaron');
})().catch((err) => {
  console.error('FALLO:', err);
  process.exitCode = 1;
});
