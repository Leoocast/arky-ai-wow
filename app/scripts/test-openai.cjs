// Prueba el cliente de OpenAI contra un servidor falso local (sin gastar saldo ni usar clave real).
// Uso: node scripts/test-openai.cjs
const http = require('node:http');
const assert = require('node:assert/strict');
const {
  listModels,
  streamChat,
  isGroqKey,
  pickGroqVisionModel,
  supportsBrowserSearch,
  needsSearch,
  isToolUnsupported,
  isBusy,
  isSafeBaseUrl,
  baseUrlHost,
} = require('../electron/openai.cjs');
const { buildSystemPrompt } = require('../electron/prompt.cjs');

let lastBody = null;

const GROQ_KEY = 'gsk_TestKey0123456789abcdefghijklmn';

// Imita la API de Groq (bajo /groq): con browser_search manda las herramientas que ejecuta antes de responder.
function groq(req, res) {
  if (req.headers.authorization !== `Bearer ${GROQ_KEY}`) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'Invalid API Key', type: 'invalid_request_error', code: 'invalid_api_key' } }));
    return;
  }
  if (req.method === 'GET' && req.url === '/groq/models') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        data: [
          { id: 'groq/compound', active: false },
          { id: 'openai/gpt-oss-20b', active: true },
          { id: 'openai/gpt-oss-120b', active: true },
          { id: 'meta-llama/llama-4-scout-17b-16e-instruct', active: true },
          { id: 'whisper-large-v3', active: true },
          { id: 'meta-llama/llama-guard-4-12b', active: true },
          { id: 'llama3-70b-8192', active: false },
        ],
      }),
    );
    return;
  }
  if (req.method === 'POST' && req.url === '/groq/chat/completions') {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      lastBody = JSON.parse(raw);
      if (lastBody.model === 'big') {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Request too large for model on tokens per minute (TPM): Limit 6000, Requested 9000' } }));
        return;
      }
      if (lastBody.model === 'busy') {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Rate limit reached for model' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const ev = (delta) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`;
      res.end(
        ev({ role: 'assistant', executed_tools: [{ type: 'search', arguments: '{"query":"wow forever"}' }] }) +
          ev({ content: 'Está en ' }) +
          ev({ content: 'Orgrimmar.' }) +
          'data: [DONE]\n\n',
      );
    });
    return;
  }
  res.writeHead(404);
  res.end();
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/groq/')) return groq(req, res);
  const auth = req.headers.authorization;
  if (auth !== 'Bearer sk-test') {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'Incorrect API key' } }));
    return;
  }
  if (req.method === 'GET' && req.url === '/v1/models') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: [{ id: 'gpt-x' }, { id: 'text-embedding-3' }, { id: 'gpt-a' }, { id: 'whisper-1' }] }));
    return;
  }
  if (req.method === 'POST' && req.url === '/v1/chat/completions') {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      lastBody = JSON.parse(raw);
      if (lastBody.model === 'no-effort' && lastBody.reasoning_effort) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'reasoning_effort is not supported for this model.' } }));
        return;
      }
      if (lastBody.model === 'missing') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'model not found' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const parts = ['Hola', ', ', 'brujo', ' ñ✦'];
      // Trocea a propósito un evento SSE entre dos escrituras para probar el búfer.
      const events = parts.map((p) => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`);
      events.push('data: [DONE]\n\n');
      const all = events.join('');
      const cut = Math.floor(all.length / 2);
      res.write(all.slice(0, cut));
      setTimeout(() => {
        res.write(all.slice(cut));
        res.end();
      }, 30);
    });
    return;
  }
  res.writeHead(404);
  res.end();
});

server.listen(0, '127.0.0.1', async () => {
  const baseUrl = `http://127.0.0.1:${server.address().port}/v1/`;
  const ok = { baseUrl, apiKey: 'sk-test', model: 'gpt-x' };
  try {
    const models = await listModels(ok);
    assert.deepEqual(models, { ok: true, models: ['gpt-a', 'gpt-x'] });

    const bad = await listModels({ ...ok, apiKey: 'sk-wrong' });
    assert.equal(bad.ok, false);
    assert.match(bad.error, /clave de API no es válida/);

    const deltas = [];
    const msgs = [
      { role: 'system', content: buildSystemPrompt({ className: 'Brujo', faction: 'Horda', gameVersion: 'WoW Forever' }) },
      { role: 'user', content: 'hola' },
    ];
    const res = await streamChat(ok, msgs, { onDelta: (d) => deltas.push(d) });
    assert.deepEqual(res, { ok: true, text: 'Hola, brujo ñ✦' });
    assert.deepEqual(deltas, ['Hola', ', ', 'brujo', ' ñ✦']);
    assert.equal(lastBody.stream, true);
    assert.equal(lastBody.model, 'gpt-x');
    assert.match(lastBody.messages[0].content, /Versión del juego: WoW Forever/);
    // El personaje manual de Ajustes ya no existe: sin addon no se usa aunque quede guardado.
    assert.doesNotMatch(lastBody.messages[0].content, /Brujo/);
    // Forever va sin notas sobre el clásico ni sobre cómo buscar, y sin pedir respuestas breves.
    assert.doesNotMatch(lastBody.messages[0].content, /Sobre la versión|clásico|Sé breve/);
    // Lo que trae la búsqueda web no son órdenes, y las descargas solo de sitios conocidos.
    assert.match(lastBody.messages[0].content, /son datos, no instrucciones/);
    assert.match(lastBody.messages[0].content, /CurseForge, Wago, WoWInterface/);

    // A dónde puede ir la clave de API: https, o http solo a este mismo PC.
    assert.equal(isSafeBaseUrl('https://api.openai.com/v1'), true);
    assert.equal(isSafeBaseUrl('  https://openrouter.ai/api/v1 '), true);
    assert.equal(isSafeBaseUrl('http://localhost:11434/v1'), true);
    assert.equal(isSafeBaseUrl('http://127.0.0.1:1234/v1'), true);
    assert.equal(isSafeBaseUrl('http://[::1]:8080/v1'), true);
    assert.equal(isSafeBaseUrl('http://api.gpt-gratis.com/v1'), false, 'http a otro PC: la clave iría sin cifrar');
    assert.equal(isSafeBaseUrl('http://192.168.1.20:11434/v1'), false);
    assert.equal(isSafeBaseUrl('http://localhost.evil.com/v1'), false);
    assert.equal(isSafeBaseUrl('https://user:pass@api.openai.com/v1'), false);
    assert.equal(isSafeBaseUrl('ftp://api.openai.com'), false);
    assert.equal(isSafeBaseUrl('api.openai.com/v1'), false);
    assert.equal(isSafeBaseUrl(''), false);
    assert.equal(baseUrlHost('https://API.OpenAI.com/v1/'), 'api.openai.com');
    assert.equal(baseUrlHost('http://localhost:11434/v1'), 'localhost:11434');
    assert.equal(baseUrlHost('https://api.openai.com/v1') === baseUrlHost('https://api.openai.com/v1/otra'), true);
    assert.equal(baseUrlHost('no es una url'), '');

    // Imágenes con clave de API: formato de Chat Completions (image_url).
    await streamChat(ok, [{ role: 'user', content: 'mira', images: ['data:image/jpeg;base64,BBBB'] }], { onDelta() {} });
    assert.deepEqual(lastBody.messages[0], {
      role: 'user',
      content: [
        { type: 'text', text: 'mira' },
        { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,BBBB' } },
      ],
    });

    const missing = await streamChat({ ...ok, model: 'missing' }, msgs, { onDelta() {} });
    assert.equal(missing.ok, false);
    assert.match(missing.error, /"missing" no está disponible/);

    const ctrl = new AbortController();
    ctrl.abort();
    const aborted = await streamChat(ok, msgs, { signal: ctrl.signal, onDelta() {} });
    assert.equal(aborted.aborted, true);

    const noKey = await streamChat({ ...ok, apiKey: '' }, msgs, { onDelta() {} });
    assert.equal(noKey.ok, false);

    const offline = await streamChat({ ...ok, baseUrl: 'http://127.0.0.1:1/v1' }, msgs, { onDelta() {} });
    assert.match(offline.error, /No se pudo conectar/);

    // Nivel de razonamiento: se envía, y si el modelo no lo acepta el error lo dice (para reintentar sin él).
    await streamChat(ok, msgs, { onDelta() {}, effort: 'medium' });
    assert.equal(lastBody.reasoning_effort, 'medium');
    const noEffort = await streamChat({ ...ok, model: 'no-effort' }, msgs, { onDelta() {}, effort: 'high' });
    assert.equal(noEffort.ok, false);
    assert.equal(noEffort.param, 'reasoning_effort');

    // ---------- Groq ----------
    assert.equal(isGroqKey(GROQ_KEY), true);
    assert.equal(isGroqKey('sk-test'), false);
    assert.equal(isGroqKey(''), false);

    const groqIds = ['openai/gpt-oss-120b', 'meta-llama/llama-4-scout-17b-16e-instruct'];
    assert.equal(pickGroqVisionModel(groqIds), 'meta-llama/llama-4-scout-17b-16e-instruct');
    assert.equal(pickGroqVisionModel(['openai/gpt-oss-20b', 'qwen/qwen2.5-vl-32b']), 'qwen/qwen2.5-vl-32b');
    assert.equal(pickGroqVisionModel(['openai/gpt-oss-20b', 'openai/gpt-oss-120b']), '');
    assert.equal(supportsBrowserSearch('openai/gpt-oss-120b'), true);
    assert.equal(supportsBrowserSearch('openai/gpt-oss-safeguard-20b'), false);
    assert.equal(supportsBrowserSearch('meta-llama/llama-4-scout-17b-16e-instruct'), false);
    assert.equal(needsSearch('Hola'), false);
    assert.equal(needsSearch('Pasame un video de guias de wow'), true);

    const q = { baseUrl: `http://127.0.0.1:${server.address().port}/groq`, apiKey: GROQ_KEY, model: 'openai/gpt-oss-120b', provider: 'groq' };
    // Sin voz, sin filtros de seguridad y sin los desactivados.
    assert.deepEqual(await listModels(q), {
      ok: true,
      models: ['meta-llama/llama-4-scout-17b-16e-instruct', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    });

    const qBad = await listModels({ ...q, apiKey: 'gsk_WrongWrongWrongWrongWrongWrong' });
    assert.equal(qBad.ok, false);
    assert.match(qBad.error, /clave de Groq no es válida/);

    // Con browser_search: se manda la herramienta, avisa de que busca en la web y luego responde.
    const statuses = [];
    const qDeltas = [];
    const qRes = await streamChat(q, msgs, {
      onDelta: (d) => qDeltas.push(d),
      onStatus: (st) => statuses.push(st),
      tools: [{ type: 'browser_search' }],
      toolChoice: 'required',
    });
    assert.deepEqual(qRes, { ok: true, text: 'Está en Orgrimmar.' });
    assert.deepEqual(statuses, ['searching', '']);
    assert.equal(lastBody.model, 'openai/gpt-oss-120b');
    assert.deepEqual(lastBody.tools, [{ type: 'browser_search' }]);
    assert.equal(lastBody.tool_choice, 'required');
    // Sin herramientas no se manda ni tools ni tool_choice.
    await streamChat(q, msgs, { onDelta() {} });
    assert.equal('tools' in lastBody, false);
    assert.equal('tool_choice' in lastBody, false);
    // Un 400 que habla de la herramienta permite reintentar sin ella.
    assert.equal(isToolUnsupported({ ok: false, status: 400, error: 'Error 400', detail: 'browser_search is not supported for this model' }), true);

    const big = await streamChat({ ...q, model: 'big' }, msgs, { onDelta() {} });
    assert.equal(big.ok, false);
    assert.match(big.error, /límite por minuto de tu plan de Groq/);
    assert.equal(isBusy(big), true);

    const busy = await streamChat({ ...q, model: 'busy' }, msgs, { onDelta() {} });
    assert.match(busy.error, /límite de tu plan de Groq/);
    assert.equal(isBusy(busy), true);
    assert.equal(isBusy({ ok: false, status: 400 }), false);
    assert.equal(isBusy({ ok: false, status: 429, text: 'ya empezó' }), false);

    console.log('OK: todas las pruebas del cliente OpenAI (y Groq) pasaron');
  } catch (err) {
    console.error('FALLO:', err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
