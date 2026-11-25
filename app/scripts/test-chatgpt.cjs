// Prueba el inicio de sesión con ChatGPT y la API Responses contra un servidor falso local.
// Uso: node scripts/test-chatgpt.cjs
const http = require('node:http');
const assert = require('node:assert/strict');
const { createChatGPTAuth } = require('../electron/chatgpt-auth.cjs');
const { listPlanModels, streamPlanResponse, isToolUnsupported, isEffortUnsupported } = require('../electron/openai.cjs');

const ISSUED = 'oaiapp_test123';
const fakeJwt = (claims) =>
  `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;

let base = '';
const seen = { authorize: [], token: [], revoke: [], responses: [] };
let pendingNonce = null;
let grantPlanScope = true;
let refreshCount = 0;
let failNextRefresh = null;
let expiresIn = 3600;
let responsesMode = 'ok';

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => resolve(raw));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, base);
  const json = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  if (url.pathname === '/authorize') {
    const q = url.searchParams;
    seen.authorize.push(Object.fromEntries(q));
    pendingNonce = q.get('nonce');
    const back = new URL(q.get('redirect_uri'));
    back.searchParams.set('code', 'code-1');
    back.searchParams.set('state', q.get('state'));
    if (q.get('client_id') === 'dynamic_agent_client') back.searchParams.set('client_id', ISSUED);
    res.writeHead(302, { Location: back.toString() });
    res.end();
    return;
  }

  if (url.pathname === '/token') {
    const form = Object.fromEntries(new URLSearchParams(await readBody(req)));
    seen.token.push(form);
    if (form.grant_type === 'refresh_token') {
      if (failNextRefresh) {
        const code = failNextRefresh;
        failNextRefresh = null;
        return json(400, { error: code });
      }
      refreshCount++;
      return json(200, {
        access_token: `at-refreshed-${refreshCount}`,
        refresh_token: `rt-${refreshCount + 1}`,
        token_type: 'Bearer',
        expires_in: 3600,
      });
    }
    const scope = grantPlanScope
      ? 'chatgpt.tokens.use.direct email offline_access openid profile resource.invoke'
      : 'email offline_access openid profile';
    return json(200, {
      access_token: 'at-1',
      refresh_token: 'rt-1',
      id_token: fakeJwt({ iss: base, aud: form.client_id, nonce: pendingNonce, sub: 'user-1', email: 'jugador@example.com', name: 'Jugador' }),
      token_type: 'Bearer',
      expires_in: expiresIn,
      scope,
    });
  }

  if (url.pathname === '/.well-known/openid-configuration') {
    return json(200, { revocation_endpoint: `${base}/revoke` });
  }

  if (url.pathname === '/revoke') {
    seen.revoke.push(Object.fromEntries(new URLSearchParams(await readBody(req))));
    res.writeHead(200);
    res.end();
    return;
  }

  if (url.pathname === '/v1/models') {
    if (req.headers.authorization !== 'Bearer at-1' && !String(req.headers.authorization).startsWith('Bearer at-refreshed')) {
      return json(401, { detail: 'bad token' });
    }
    return json(200, {
      models: [
        { slug: 'gpt-plan-mini', display_name: 'GPT Plan Mini', visibility: 'list' },
        { slug: 'hidden-model', display_name: 'Oculto', visibility: 'hide' },
        { slug: 'gpt-plan-pro', display_name: 'GPT Plan Pro', visibility: 'list', supported_reasoning_levels: [{ effort: 'low' }, { effort: 'High' }], default_reasoning_level: 'low' },
      ],
    });
  }

  if (url.pathname === '/v1/responses') {
    const body = JSON.parse(await readBody(req));
    seen.responses.push({ body, auth: req.headers.authorization });
    if (responsesMode === 'noeffort' && body.reasoning) {
      return json(400, { error: { code: 'unsupported_parameter', param: 'reasoning.effort', message: "Unsupported parameter: 'reasoning.effort'" } });
    }
    if (responsesMode === 'notools' && body.tools) {
      return json(400, { error: { code: 'subscription_sharing_unsupported_capability', param: 'tools', message: 'no tools' } });
    }
    if (responsesMode === 'limit') {
      return json(429, { error: { code: 'subscription_sharing_usage_limit_exceeded', message: 'limit' } });
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const ev = (o) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
    const parts = ['Mine', 'ría y ', 'Desuello'];
    let out = ev({ type: 'response.created', response: { id: 'r1' } });
    if (body.tools) {
      out += ev({ type: 'response.web_search_call.searching', item_id: 'ws1' });
      out += ev({ type: 'response.web_search_call.completed', item_id: 'ws1' });
    }
    for (const p of parts) out += ev({ type: 'response.output_text.delta', delta: p });
    if (responsesMode === 'cut') {
      res.end(out); // sin response.completed
      return;
    }
    if (responsesMode === 'failed') {
      out += ev({ type: 'response.failed', response: { error: { code: 'server_error', message: 'boom' } } });
    } else {
      out += ev({ type: 'response.completed', response: { id: 'r1' } });
    }
    const cut = Math.floor(out.length / 2);
    res.write(out.slice(0, cut));
    setTimeout(() => res.end(out.slice(cut)), 20);
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(0, '127.0.0.1', async () => {
  base = `http://127.0.0.1:${server.address().port}`;
  let stored = {};
  // Simula el navegador: sigue la redirección hasta el servidor local de Arky AI.
  const browser = (u) => setTimeout(() => fetch(u).catch(() => {}), 10);
  const make = (openBrowser = browser) =>
    createChatGPTAuth({
      load: () => JSON.parse(JSON.stringify(stored)),
      save: (s) => (stored = JSON.parse(JSON.stringify(s))),
      openBrowser,
      endpoints: {
        issuer: base,
        authorizeUrl: `${base}/authorize`,
        tokenUrl: `${base}/token`,
        discoveryUrl: `${base}/.well-known/openid-configuration`,
        resource: 'https://api.openai.com/v1',
      },
    });

  try {
    // 1. Primer inicio de sesión: registro dinámico.
    let auth = make();
    assert.equal(auth.status().signedIn, false);
    const st = await auth.signIn();
    assert.deepEqual(
      { signedIn: st.signedIn, planUsage: st.planUsage, email: st.email },
      { signedIn: true, planUsage: true, email: 'jugador@example.com' },
    );
    const a1 = seen.authorize[0];
    assert.equal(a1.client_id, 'dynamic_agent_client');
    assert.equal(a1.agent_name_hint, 'Arky AI');
    assert.match(a1.ext_agent_host_id, /^urn:uuid:[0-9a-f-]{36}$/);
    assert.match(a1.redirect_uri, /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
    assert.equal(a1.code_challenge_method, 'S256');
    assert.equal(a1.resource, 'https://api.openai.com/v1');
    assert.equal(a1.scope.split(' ').sort().join(' '), 'chatgpt.tokens.use.direct email offline_access openid profile resource.invoke');
    const t1 = seen.token[0];
    assert.equal(t1.grant_type, 'authorization_code');
    assert.equal(t1.client_id, ISSUED);
    assert.equal(t1.redirect_uri, a1.redirect_uri);
    assert.ok(t1.code_verifier.length >= 43);
    assert.equal(stored.clientId, ISSUED);
    assert.equal(await auth.getAccessToken(), 'at-1');

    // 2. Modelos y respuesta en streaming.
    const plan = { baseUrl: `${base}/v1`, accessToken: 'at-1', model: 'gpt-plan-mini' };
    const models = await listPlanModels(plan);
    assert.deepEqual(models, {
      ok: true,
      models: [
        { id: 'gpt-plan-mini', label: 'GPT Plan Mini', efforts: undefined, defaultEffort: undefined },
        { id: 'gpt-plan-pro', label: 'GPT Plan Pro', efforts: ['low', 'high'], defaultEffort: 'low' },
      ],
    });
    const deltas = [];
    const msgs = [
      { role: 'user', content: '¿profesión?' },
      { role: 'assistant', content: 'Depende' },
      { role: 'user', content: 'para oro' },
    ];
    const r = await streamPlanResponse(plan, 'Eres Arky AI', msgs, { onDelta: (d) => deltas.push(d) });
    assert.deepEqual(r, { ok: true, text: 'Minería y Desuello' });
    assert.deepEqual(deltas, ['Mine', 'ría y ', 'Desuello']);
    const sent = seen.responses[0];
    assert.equal(sent.auth, 'Bearer at-1');
    assert.equal(sent.body.store, false);
    assert.equal(sent.body.stream, true);
    assert.equal(sent.body.instructions, 'Eres Arky AI');
    assert.equal(sent.body.input.length, 3);
    assert.deepEqual(sent.body.input[1], { type: 'message', role: 'assistant', content: 'Depende' });
    assert.ok(!('temperature' in sent.body) && !('max_output_tokens' in sent.body));

    responsesMode = 'cut';
    const cut = await streamPlanResponse(plan, 'x', msgs, { onDelta() {} });
    assert.equal(cut.ok, false);
    assert.equal(cut.text, 'Minería y Desuello');
    responsesMode = 'failed';
    const failed = await streamPlanResponse(plan, 'x', msgs, { onDelta() {} });
    assert.equal(failed.ok, false);
    assert.equal(failed.error, 'boom');
    responsesMode = 'limit';
    const limit = await streamPlanResponse(plan, 'x', msgs, { onDelta() {} });
    assert.equal(limit.ok, false);
    assert.match(limit.error, /límite de uso de tu plan/);
    responsesMode = 'ok';

    // 2-img. Imágenes: van como input_image junto al texto del mensaje del usuario.
    const IMG = 'data:image/jpeg;base64,AAAA';
    await streamPlanResponse(plan, 'x', [{ role: 'user', content: '¿qué es esto?', images: [IMG] }], { onDelta() {} });
    assert.deepEqual(seen.responses.at(-1).body.input[0], {
      type: 'message',
      role: 'user',
      content: [
        { type: 'input_text', text: '¿qué es esto?' },
        { type: 'input_image', image_url: IMG },
      ],
    });

    // 2a. Nivel de razonamiento: se envía como reasoning.effort; si el modelo no lo admite, se detecta.
    const withEffort = await streamPlanResponse(plan, 'x', msgs, { onDelta() {}, effort: 'high' });
    assert.equal(withEffort.ok, true);
    assert.deepEqual(seen.responses.at(-1).body.reasoning, { effort: 'high' });
    await streamPlanResponse(plan, 'x', msgs, { onDelta() {} });
    assert.equal(seen.responses.at(-1).body.reasoning, undefined, 'sin nivel elegido no se envía');
    responsesMode = 'noeffort';
    const noEffort = await streamPlanResponse(plan, 'x', msgs, { onDelta() {}, effort: 'medium', webSearch: true });
    assert.equal(isEffortUnsupported(noEffort), true);
    assert.equal(isToolUnsupported(noEffort), false, 'no se confunde con la búsqueda web');
    responsesMode = 'ok';

    // 2b. Búsqueda web: se pide la herramienta, se avisa mientras busca y, si el plan no la deja, se detecta.
    const statuses = [];
    const withSearch = await streamPlanResponse(plan, 'x', msgs, { onDelta() {}, onStatus: (st) => statuses.push(st), webSearch: true });
    assert.equal(withSearch.ok, true);
    assert.deepEqual(seen.responses.at(-1).body.tools, [{ type: 'web_search' }]);
    assert.deepEqual(statuses, ['searching', '']);
    const plain = await streamPlanResponse(plan, 'x', msgs, { onDelta() {} });
    assert.equal(plain.ok, true);
    assert.equal(seen.responses.at(-1).body.tools, undefined);
    responsesMode = 'notools';
    const rejected = await streamPlanResponse(plan, 'x', msgs, { onDelta() {}, webSearch: true });
    assert.equal(isToolUnsupported(rejected), true);
    const retried = await streamPlanResponse(plan, 'x', msgs, { onDelta() {}, webSearch: false });
    assert.equal(retried.ok, true);
    assert.equal(isToolUnsupported({ ok: false, status: 429, error: 'límite' }), false);
    responsesMode = 'ok';

    // 3. Renovación del token cuando caduca (y rotación del refresh token).
    stored.expiresAt = Date.now() - 1000;
    auth = make();
    const [x, y] = await Promise.all([auth.getAccessToken(), auth.getAccessToken()]);
    assert.equal(x, 'at-refreshed-1');
    assert.equal(y, 'at-refreshed-1', 'dos peticiones a la vez deben compartir un solo refresh');
    assert.equal(refreshCount, 1);
    const rf = seen.token.at(-1);
    assert.deepEqual(rf, {
      grant_type: 'refresh_token',
      client_id: ISSUED,
      refresh_token: 'rt-1',
      resource: 'https://api.openai.com/v1',
    });
    assert.equal(stored.refreshToken, 'rt-2');

    // 4. Reautorización: usa el client_id guardado, sin agent_name_hint.
    await auth.signIn({ forceConsent: true });
    const a2 = seen.authorize.at(-1);
    assert.equal(a2.client_id, ISSUED);
    assert.equal(a2.agent_name_hint, undefined);
    assert.equal(a2.prompt, 'consent');
    assert.equal(a2.login_hint, 'jugador@example.com');
    assert.equal(a2.ext_agent_host_id, a1.ext_agent_host_id);

    // 5. Refresh rechazado de forma definitiva → sesión cerrada, se conserva el registro.
    stored.expiresAt = Date.now() - 1000;
    auth = make();
    failNextRefresh = 'refresh_token_expired';
    await assert.rejects(auth.getAccessToken(), /sesión de ChatGPT ha caducado/);
    assert.equal(auth.status().signedIn, false);
    assert.equal(stored.clientId, ISSUED);
    assert.equal(stored.hostId, a1.ext_agent_host_id);

    // 6. Sin permiso de plan.
    grantPlanScope = false;
    const noPlan = await auth.signIn();
    assert.equal(noPlan.signedIn, true);
    assert.equal(noPlan.planUsage, false);
    grantPlanScope = true;

    // 6b. Otra web llama a la dirección de vuelta con otro "state" (o sin él): se ignora y el inicio de
    // sesión sigue esperando la vuelta buena, en vez de cortarse.
    const bogus = [];
    auth = make((u) => {
      const redirect = new URL(u).searchParams.get('redirect_uri');
      setTimeout(async () => {
        for (const q of ['?state=otro&error=access_denied', '?error=access_denied', '?code=robado']) {
          bogus.push(await fetch(redirect + q).then((r) => r.status, () => 'error'));
        }
        fetch(u).catch(() => {});
      }, 10);
    });
    const afterBogus = await auth.signIn();
    assert.deepEqual(bogus, [400, 400, 400]);
    assert.equal(afterBogus.signedIn, true);
    assert.equal(afterBogus.planUsage, true);

    // 7. Cerrar sesión revoca el refresh token.
    const out = await auth.signOut();
    assert.equal(out.revoked, true);
    assert.equal(seen.revoke.at(-1).token_type_hint, 'refresh_token');
    assert.equal(seen.revoke.at(-1).client_id, ISSUED);
    assert.equal(auth.status().signedIn, false);
    assert.equal(stored.accessToken, undefined);

    console.log('OK: todas las pruebas de ChatGPT pasaron');
  } catch (err) {
    console.error('FALLO:', err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
