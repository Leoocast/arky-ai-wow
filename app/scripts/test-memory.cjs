// Prueba la memoria entre chats: etiquetas de la IA, guardar, olvidar, editar y persistencia en disco.
// Uso: node scripts/test-memory.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createMemoryStore, parseMemoryMarkers, allowAiMemory } = require('../electron/memory.cjs');
const { buildSystemPrompt } = require('../electron/prompt.cjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-mem-'));
const file = path.join(dir, 'memory.json');

try {
  // Etiquetas: se separan del texto visible.
  const p = parseMemoryMarkers(
    'Hecho, lo recordaré.\n\n[[memoria: Quiere subir Sastrería]]\n[[ MEMORIA :  Juega con su amigo Thrallito ]]\n[[olvidar: Encantamiento]]',
  );
  assert.equal(p.text, 'Hecho, lo recordaré.');
  assert.deepEqual(p.add, ['Quiere subir Sastrería', 'Juega con su amigo Thrallito']);
  assert.deepEqual(p.forget, ['Encantamiento']);
  assert.deepEqual(parseMemoryMarkers('Sin etiquetas [[link]] normal').add, []);
  assert.equal(parseMemoryMarkers('Sin etiquetas [[link]] normal').text, 'Sin etiquetas [[link]] normal');

  // Guardar, sin repetir (da igual mayúsculas y tildes).
  const mem = createMemoryStore({ file });
  assert.equal(mem.promptText(), '');
  mem.add('Quiere subir Encantamiento', 'user');
  mem.add('quiere subir encantamiento', 'user');
  assert.equal(mem.list().length, 1);

  // Respuesta de la IA: guarda, olvida y devuelve el texto limpio.
  const applied = mem.applyFromReply(
    'Perfecto.\n[[olvidar: encantamiento]]\n[[memoria: Quiere subir Sastrería]]\n[[memoria: Prefiere respuestas cortas]]',
  );
  assert.equal(applied.text, 'Perfecto.');

  // Un "Hola" no tiene nada que recordar: se quitan las etiquetas pero no se guarda (lo de la captura).
  assert.equal(allowAiMemory('Hola'), false);
  assert.equal(allowAiMemory('gracias!'), false);
  assert.equal(allowAiMemory('Recuerda: soy tanque'), true);
  // Solo cuando lo pide: contar algo de sí mismo o preguntar no basta.
  assert.equal(allowAiMemory('Quiero llegar a 60 con Sastrería y Encantamiento'), false);
  assert.equal(allowAiMemory('Soy tanque y juego con mi pareja'), false);
  assert.equal(allowAiMemory('Pásame un vídeo de la misión Noticias de Dogran'), false);
  assert.equal(allowAiMemory('¿Dónde entrego la misión del Súcubo?'), false);
  assert.equal(allowAiMemory('Recuerda que mi main es un brujo'), true);
  assert.equal(allowAiMemory('Acuérdate de que prefiero respuestas cortas'), true);
  assert.equal(allowAiMemory('Apúntate que juego con mi pareja'), true);
  assert.equal(allowAiMemory('Olvida lo de Sastrería'), true);
  assert.equal(allowAiMemory('Remember that I play a warlock'), true);
  const hola = mem.applyFromReply('¡Hola! ¿En qué te ayudo?\n[[memoria: Saludo inicial y disposición para ayudar]]', 'Hola');
  assert.equal(hola.text, '¡Hola! ¿En qué te ayudo?');
  assert.deepEqual(hola.saved, []);
  assert.equal(mem.list().some((x) => /Saludo/.test(x.text)), false);

  const video = mem.applyFromReply(
    'Aquí tienes el vídeo.\n[[memoria: Necesita guía de YouTube para la misión Noticias de Dogran (ID 1510)]]',
    'Pasame un video de la mision Noticias de Dogran',
  );
  assert.deepEqual(video.saved, []);
  // Contar algo de sí mismo sin pedir que se recuerde tampoco guarda nada.
  const about = mem.applyFromReply('Entendido.\n[[memoria: Es tanque]]', 'Soy tanque y juego con mi pareja');
  assert.deepEqual(about.saved, []);
  assert.deepEqual(applied.forgotten, ['Quiere subir Encantamiento']);
  assert.deepEqual(applied.saved, ['Quiere subir Sastrería', 'Prefiere respuestas cortas']);
  assert.deepEqual(
    mem.list().map((x) => [x.text, x.source]),
    [
      ['Quiere subir Sastrería', 'ai'],
      ['Prefiere respuestas cortas', 'ai'],
    ],
  );

  // Editar y borrar.
  const [first, second] = mem.list();
  assert.equal(mem.update(first.id, '  Quiere subir   Sastrería a 300 '), true);
  assert.equal(mem.list()[0].text, 'Quiere subir Sastrería a 300');
  assert.equal(mem.update('no-existe', 'x'), false);
  assert.equal(mem.remove(second.id), true);
  assert.equal(mem.list().length, 1);

  // Textos muy largos se recortan; vacíos no se guardan.
  assert.equal(mem.add('   '), null);
  assert.equal(mem.add('x'.repeat(500)).text.length, 300);

  // Persistencia: otra instancia lee el mismo archivo.
  const again = createMemoryStore({ file });
  assert.deepEqual(again.list().map((x) => x.text), mem.list().map((x) => x.text));
  assert.match(again.promptText(), /^- Quiere subir Sastrería a 300\n- x{300}$/);

  // Las instrucciones de la IA incluyen la memoria y cómo usarla.
  const prompt = buildSystemPrompt({ gameVersion: 'WoW Forever' }, '', again.promptText());
  assert.match(prompt, /\[\[memoria: texto breve\]\]/);
  assert.match(prompt, /Lo que recuerdas del jugador[^\n]*:\n- Quiere subir Sastrería a 300/);
  assert.match(buildSystemPrompt({}, '', ''), /Todavía no recuerdas nada del jugador/);

  // Varios personajes: cada recuerdo apunta con cuál se guardó, y la IA lo sabe.
  const sastre = again.applyFromReply('Hecho.\n[[memoria: Quiere subir Alquimia]]', 'Recuerda que quiero subir Alquimia', 'Arky Shadowheart');
  assert.deepEqual(sastre.saved, ['Quiere subir Alquimia']);
  again.add('Juega con su pareja', 'user', 'Arky Nightveil');
  again.add('Sin personaje', 'user', '');
  const byText = Object.fromEntries(again.list().map((x) => [x.text, x.char]));
  assert.equal(byText['Quiere subir Alquimia'], 'Arky Shadowheart');
  assert.equal(byText['Juega con su pareja'], 'Arky Nightveil');
  assert.equal('Sin personaje' in byText && byText['Sin personaje'], undefined, 'sin datos del juego no se apunta');
  assert.equal(byText['Quiere subir Sastrería a 300'], undefined, 'los de antes siguen sin personaje');
  const withChars = createMemoryStore({ file }).promptText();
  assert.match(withChars, /^- Quiere subir Sastrería a 300$/m);
  assert.match(withChars, /^- Quiere subir Alquimia \(guardado jugando con Arky Shadowheart\)$/m);
  assert.match(withChars, /^- Juega con su pareja \(guardado jugando con Arky Nightveil\)$/m);
  assert.match(buildSystemPrompt({}, '', withChars), /varios personajes, y cada recuerdo dice con cuál lo guardó/);

  again.clear();
  assert.equal(createMemoryStore({ file }).list().length, 0);

  // Archivo dañado: se empieza vacío, sin romper.
  fs.writeFileSync(file, '{no es json', 'utf8');
  assert.equal(createMemoryStore({ file }).list().length, 0);

  console.log('OK: todas las pruebas de memoria pasaron');
} catch (err) {
  console.error('FALLO:', err);
  process.exitCode = 1;
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
