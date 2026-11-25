// Inicio de sesión con ChatGPT para usar el plan del jugador (Plus, Pro, Go, Business) en vez de una clave de API.
// Flujo OAuth 2.0 + PKCE con registro dinámico para apps locales:
// https://developers.openai.com/siwc/token-sharing-open-source/sign-in
const http = require('node:http');
const crypto = require('node:crypto');
const { tr, getLang } = require('./i18n.cjs');

const DEFAULTS = {
  issuer: 'https://auth.openai.com',
  authorizeUrl: 'https://auth.openai.com/api/accounts/authorize',
  tokenUrl: 'https://auth.openai.com/api/accounts/oauth/token',
  discoveryUrl: 'https://auth.openai.com/.well-known/openid-configuration',
  resource: 'https://api.openai.com/v1',
};

const DYNAMIC_CLIENT = 'dynamic_agent_client';
const PLAN_SCOPE = 'chatgpt.tokens.use.direct';
const SCOPES = ['openid', 'profile', 'email', 'offline_access', 'resource.invoke', PLAN_SCOPE].join(' ');
const CALLBACK_PATH = '/auth/callback';
const PORTS = [1455, 1456, 1457, 1458, 1459];
const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000;
const REFRESH_MARGIN_MS = 60 * 1000;

const TERMINAL_REFRESH_ERRORS = new Set([
  'invalid_grant',
  'invalid_refresh_token',
  'token_expired',
  'refresh_token_expired',
  'refresh_token_invalidated',
  'refresh_token_reused',
]);

const b64url = (buf) => Buffer.from(buf).toString('base64url');

function decodeJwt(token) {
  try {
    return JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

class AuthError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

const CALLBACK_PAGE = (title, body) => `<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><title>Arky AI</title>
<style>body{background:#14171d;color:#e7e9ee;font:16px 'Segoe UI',system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0}
main{max-width:420px;text-align:center}h1{font-size:20px}p{color:#98a1b0}</style></head>
<body><main><h1>${title}</h1><p>${body}</p></main></body></html>`;

/**
 * @param {object} opts
 * @param {(s: object) => void} opts.save   guarda el estado (tokens cifrados por quien llama)
 * @param {() => object} opts.load          devuelve el estado guardado o {}
 * @param {(url: string) => void} opts.openBrowser
 * @param {object} [opts.endpoints]         para pruebas
 */
function createChatGPTAuth({ save, load, openBrowser, endpoints = {} }) {
  const ep = { ...DEFAULTS, ...endpoints };
  let state = load() || {};
  let refreshing = null; // serializa los refresh: el refresh token rota
  let pendingSignIn = null;

  const persist = () => save(state);

  function hostId() {
    if (!state.hostId) {
      state.hostId = `urn:uuid:${crypto.randomUUID()}`;
      persist();
    }
    return state.hostId;
  }

  function status() {
    const scopes = (state.scope || '').split(/\s+/).filter(Boolean);
    return {
      signedIn: Boolean(state.refreshToken),
      email: state.email || '',
      name: state.name || '',
      planUsage: scopes.includes(PLAN_SCOPE),
      signingIn: Boolean(pendingSignIn),
    };
  }

  function listenOnLoopback(handler) {
    return new Promise((resolve, reject) => {
      const tryPort = (i) => {
        if (i >= PORTS.length) {
          reject(new AuthError(tr('auth.noPort'), 'no_port'));
          return;
        }
        const server = http.createServer(handler);
        server.once('error', (err) => (err.code === 'EADDRINUSE' ? tryPort(i + 1) : reject(err)));
        server.listen(PORTS[i], '127.0.0.1', () => resolve({ server, port: PORTS[i] }));
      };
      tryPort(0);
    });
  }

  async function tokenRequest(fields) {
    const res = await fetch(ep.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams(fields).toString(),
    });
    let body = {};
    try {
      body = await res.json();
    } catch {
      // sin JSON
    }
    if (!res.ok) {
      const code = body.error || `http_${res.status}`;
      throw new AuthError(body.error_description || body.detail || tr('auth.tokenError', { status: res.status }), code);
    }
    return body;
  }

  function storeTokens(tok) {
    state.accessToken = tok.access_token;
    if (tok.refresh_token) state.refreshToken = tok.refresh_token;
    if (tok.id_token) state.idToken = tok.id_token;
    if (tok.scope) state.scope = tok.scope;
    state.expiresAt = Date.now() + (Number(tok.expires_in) || 3600) * 1000;
    state.savedAt = Date.now();
    persist();
  }

  /**
   * Abre el navegador para iniciar sesión. Si forceConsent es true, vuelve a pedir permiso
   * (para activar el uso del plan si la primera vez no se concedió).
   */
  async function signIn({ forceConsent = false } = {}) {
    if (pendingSignIn) return pendingSignIn;

    const verifier = b64url(crypto.randomBytes(32));
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const oauthState = b64url(crypto.randomBytes(16));
    const nonce = b64url(crypto.randomBytes(16));
    const registered = state.clientId && state.clientId !== DYNAMIC_CLIENT;

    pendingSignIn = (async () => {
      let finish;
      const callback = new Promise((resolve) => (finish = resolve));

      const { server, port } = await listenOnLoopback((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1');
        if (url.pathname !== CALLBACK_PATH) {
          res.writeHead(404).end();
          return;
        }
        // Solo cuenta la vuelta que trae nuestro "state": cualquier web abierta en el navegador puede pedir
        // esta dirección, y si contara, cortaría el inicio de sesión. Las demás se ignoran y se sigue esperando.
        if (url.searchParams.get('state') !== oauthState) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(CALLBACK_PAGE(tr('auth.pageFailTitle'), tr('auth.pageFailBody')));
          return;
        }
        const ok = !url.searchParams.get('error');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          ok
            ? CALLBACK_PAGE(tr('auth.pageOkTitle'), tr('auth.pageOkBody'))
            : CALLBACK_PAGE(tr('auth.pageFailTitle'), tr('auth.pageFailBody')),
        );
        finish(url.searchParams);
      });

      const redirectUri = `http://127.0.0.1:${port}${CALLBACK_PATH}`;
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: registered ? state.clientId : DYNAMIC_CLIENT,
        redirect_uri: redirectUri,
        scope: SCOPES,
        resource: ep.resource,
        state: oauthState,
        nonce,
        code_challenge: challenge,
        code_challenge_method: 'S256',
        ext_agent_host_id: hostId(),
      });
      if (!registered) params.set('agent_name_hint', 'Arky AI');
      if (registered && state.idToken) params.set('id_token_hint', state.idToken);
      if (registered && state.email) params.set('login_hint', state.email);
      if (forceConsent) params.set('prompt', 'consent');

      let timer;
      try {
        openBrowser(`${ep.authorizeUrl}?${params.toString()}`);
        const q = await Promise.race([
          callback,
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new AuthError(tr('auth.timeout'), 'timeout')),
              SIGN_IN_TIMEOUT_MS,
            );
          }),
        ]);

        if (q.get('error')) {
          const err = q.get('error');
          throw new AuthError(
            err === 'access_denied' ? tr('auth.canceled') : tr('auth.providerError', { error: err }),
            err,
          );
        }
        if (q.get('state') !== oauthState) throw new AuthError(tr('auth.badState'), 'bad_state');

        const issuedClient = q.get('client_id');
        let clientId = state.clientId;
        if (!registered) {
          if (!issuedClient || issuedClient === DYNAMIC_CLIENT) {
            throw new AuthError(tr('auth.registrationIncomplete'), 'registration_incomplete');
          }
          clientId = issuedClient;
        } else if (issuedClient && issuedClient !== state.clientId) {
          throw new AuthError(tr('auth.clientMismatch'), 'client_mismatch');
        }

        const tok = await tokenRequest({
          grant_type: 'authorization_code',
          client_id: clientId,
          code: q.get('code') || '',
          code_verifier: verifier,
          redirect_uri: redirectUri,
          resource: ep.resource,
        });

        // El id_token llega directo del endpoint de tokens por TLS; comprobamos sus datos.
        const claims = decodeJwt(tok.id_token);
        if (!claims) throw new AuthError(tr('auth.badIdToken'), 'bad_id_token');
        const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
        if (claims.iss !== ep.issuer || !aud.includes(clientId) || claims.nonce !== nonce) {
          throw new AuthError(tr('auth.idTokenMismatch'), 'bad_id_token');
        }

        state.clientId = clientId;
        state.subject = claims.sub;
        state.email = claims.email || '';
        state.name = claims.name || '';
        storeTokens(tok);
        return status();
      } finally {
        clearTimeout(timer);
        server.close();
      }
    })();

    try {
      return await pendingSignIn;
    } finally {
      pendingSignIn = null;
    }
  }

  async function refresh() {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        const tok = await tokenRequest({
          grant_type: 'refresh_token',
          client_id: state.clientId,
          refresh_token: state.refreshToken,
          resource: ep.resource,
        });
        storeTokens(tok);
      } catch (err) {
        if (TERMINAL_REFRESH_ERRORS.has(err.code)) {
          clearTokens();
          throw new AuthError(tr('auth.sessionExpired'), 'signed_out');
        }
        throw err;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  /** Devuelve un access token válido, renovándolo si está a punto de caducar. */
  async function getAccessToken({ forceRefresh = false } = {}) {
    if (!state.refreshToken) throw new AuthError(tr('main.signInFirst'), 'signed_out');
    if (forceRefresh || !state.accessToken || Date.now() > (state.expiresAt || 0) - REFRESH_MARGIN_MS) {
      await refresh();
    }
    return state.accessToken;
  }

  function clearTokens() {
    // Se conservan clientId y hostId para el próximo inicio de sesión.
    delete state.accessToken;
    delete state.refreshToken;
    delete state.idToken;
    delete state.scope;
    delete state.expiresAt;
    persist();
  }

  async function signOut() {
    const token = state.refreshToken;
    const clientId = state.clientId;
    clearTokens();
    if (!token) return { revoked: true };
    try {
      const disc = await fetch(ep.discoveryUrl).then((r) => r.json());
      if (!disc.revocation_endpoint) return { revoked: false };
      const res = await fetch(disc.revocation_endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token, token_type_hint: 'refresh_token', client_id: clientId }).toString(),
      });
      return { revoked: res.ok };
    } catch {
      return { revoked: false };
    }
  }

  return { signIn, signOut, status, getAccessToken };
}

module.exports = { createChatGPTAuth, AuthError, PLAN_SCOPE };
