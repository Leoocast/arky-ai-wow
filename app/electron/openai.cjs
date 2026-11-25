// Cliente mínimo de la API de OpenAI (Chat Completions con streaming).
// Funciona también con cualquier proveedor compatible cambiando la URL base.

const { tr } = require('./i18n.cjs');

const CHAT_MODEL_EXCLUDE =
  /(embedding|whisper|tts|dall-e|image|audio|realtime|moderation|transcribe|search|davinci|babbage|codex|computer-use)/i;
// Modelos de Groq que no sirven para chatear (voz, transcripción, filtros de seguridad).
const GROQ_MODEL_EXCLUDE = /(whisper|tts|orpheus|playai|speech|audio|guard|safeguard|embed)/i;

/** ¿Es una clave de Groq? (empiezan por "gsk_") */
const isGroqKey = (key) => /^gsk_[A-Za-z0-9]{20,}$/.test(String(key || '').trim());

/** Modelo de Groq que ve imágenes (los GPT-OSS no): Llama 4 o cualquiera marcado como de visión. '' si no hay. */
function pickGroqVisionModel(ids) {
  const order = [/maverick/i, /scout/i, /llama-4/i, /vision|[-/]vl\b/i];
  for (const re of order) {
    const hit = ids.find((id) => re.test(id) && !GROQ_MODEL_EXCLUDE.test(id));
    if (hit) return hit;
  }
  return '';
}

/** ¿El modelo de Groq tiene la herramienta "browser_search"? (los GPT-OSS; no el de seguridad) */
const supportsBrowserSearch = (model) => /gpt-oss/i.test(model || '') && !/safeguard/i.test(model || '');

/**
 * ¿Merece la pena obligar a buscar en internet para esta pregunta? Sí, salvo en mensajes muy cortos como
 * "hola" o "gracias" (ahí el modelo decide).
 */
function needsSearch(question) {
  return String(question || '').trim().split(/\s+/).filter(Boolean).length > 3;
}

/** ¿No respondió por cuota, saturación o porque el modelo ya no está? (para probar con el siguiente) */
function isBusy(res) {
  if (!res || res.ok || res.text || res.aborted) return false;
  return [404, 413, 429, 498, 500, 502, 503, 504].includes(res.status);
}

// Mensajes con imágenes (data URL): cada API las quiere en un formato distinto.
function toResponsesInput(m) {
  if (m.role === 'user' && Array.isArray(m.images) && m.images.length) {
    return {
      type: 'message',
      role: 'user',
      content: [
        { type: 'input_text', text: m.content },
        ...m.images.map((url) => ({ type: 'input_image', image_url: url })),
      ],
    };
  }
  return { type: 'message', role: m.role, content: m.content };
}

function toChatMessage(m) {
  if (m.role === 'user' && Array.isArray(m.images) && m.images.length) {
    return {
      role: 'user',
      content: [
        { type: 'text', text: m.content },
        ...m.images.map((url) => ({ type: 'image_url', image_url: { url } })),
      ],
    };
  }
  return { role: m.role, content: m.content };
}

function apiUrl(baseUrl, p) {
  return baseUrl.replace(/\/+$/, '') + p;
}

// Servidores en este mismo PC (Ollama, LM Studio…): los únicos a los que la clave puede ir por http.
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** ¿Se le puede mandar la clave de API a esta Base URL? Solo por https, o por http a este mismo PC. */
function isSafeBaseUrl(raw) {
  try {
    const url = new URL(String(raw || '').trim());
    if (url.username || url.password) return false;
    return url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK.has(url.hostname));
  } catch {
    return false;
  }
}

/** Sitio (host y puerto) de una Base URL, para saber a dónde va la clave; '' si no es una URL. */
function baseUrlHost(raw) {
  try {
    return new URL(String(raw || '').trim()).host.toLowerCase();
  } catch {
    return '';
  }
}

/** Lee el error de la API: { message (traducido, para el jugador), detail (texto original del servidor) }. */
async function readApiError(res, model, provider = '') {
  let detail = '';
  try {
    const body = await res.json();
    detail = body?.error?.message || '';
  } catch {
    // sin cuerpo JSON
  }
  const extra = detail ? ` (${detail})` : '';
  const out = (message) => ({ message, detail });
  if (provider === 'groq') {
    if (res.status === 401) return out(tr('main.groqInvalidKey'));
    // El plan gratis limita los tokens por minuto: el contexto del juego puede no caber.
    if (res.status === 413 || /tokens per minute|request too large|reduce your message/i.test(detail)) {
      return out(tr('main.groqTooLarge'));
    }
    if (res.status === 429) return out(tr('main.groqRateLimited'));
  }
  if (res.status === 401) return out(tr('main.invalidApiKey'));
  if (res.status === 429) return out(tr('main.rateLimited', { detail: extra }));
  if (res.status === 404) return out(tr('main.modelMissing', { model, detail: extra }));
  return out(tr('main.httpError', { status: res.status, detail: detail ? `: ${detail}` : '' }));
}

async function listModels({ baseUrl, apiKey, provider = '' }) {
  if (!apiKey) return { ok: false, error: tr('main.missingApiKey') };
  try {
    const res = await fetch(apiUrl(baseUrl, '/models'), {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return { ok: false, error: (await readApiError(res, '', provider)).message };
    const body = await res.json();
    const exclude = provider === 'groq' ? GROQ_MODEL_EXCLUDE : CHAT_MODEL_EXCLUDE;
    const ids = (body.data || [])
      // Groq marca con active:false los que ya no se pueden usar.
      .filter((m) => m && m.active !== false)
      .map((m) => m.id)
      .filter((id) => typeof id === 'string' && !exclude.test(id))
      .sort();
    return { ok: true, models: [...new Set(ids)] };
  } catch (err) {
    return { ok: false, error: `No se pudo conectar: ${err.message}` };
  }
}

/**
 * Envía la conversación y va llamando a onDelta con cada trozo de texto.
 * Devuelve { ok, text, error?, aborted? }.
 */
async function streamChat(
  { baseUrl, apiKey, model, provider = '' },
  messages,
  { signal, onDelta, onStatus = () => {}, effort = '', tools = null, toolChoice = '' },
) {
  if (!apiKey) return { ok: false, error: tr('main.missingApiKeyChat') };
  let full = '';
  try {
    const res = await fetch(apiUrl(baseUrl, '/chat/completions'), {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        messages: messages.map(toChatMessage),
        ...(effort ? { reasoning_effort: effort } : {}),
        // Herramientas del propio proveedor (p. ej. la búsqueda web de Groq: [{ type: 'browser_search' }]).
        ...(tools ? { tools, ...(toolChoice ? { tool_choice: toolChoice } : {}) } : {}),
      }),
    });

    if (!res.ok) {
      const { message: error, detail } = await readApiError(res, model, provider);
      return {
        ok: false,
        error,
        detail,
        status: res.status,
        param: /reasoning/i.test(`${error} ${detail}`) ? 'reasoning_effort' : undefined,
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let searching = false;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') return { ok: true, text: full };
        let json;
        try {
          json = JSON.parse(data);
        } catch {
          continue;
        }
        if (json.error) return { ok: false, error: json.error.message || tr('main.serverError'), text: full };
        const d = json.choices?.[0]?.delta;
        // Groq: mientras usa la búsqueda web puede mandar las herramientas que ejecuta ("Buscando en la web…").
        if (Array.isArray(d?.executed_tools) && d.executed_tools.length && !searching) {
          searching = true;
          onStatus('searching');
        }
        const delta = d?.content;
        if (delta) {
          if (searching) {
            searching = false;
            onStatus('');
          }
          full += delta;
          onDelta(delta);
        }
      }
    }
    return { ok: true, text: full };
  } catch (err) {
    if (err.name === 'AbortError') return { ok: true, aborted: true, text: full };
    return { ok: false, error: `No se pudo conectar: ${err.message}`, text: full };
  }
}

// ---------- Plan de ChatGPT (Sign in with ChatGPT → API Responses) ----------
// https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference

// Código de error del plan → clave de traducción (se traduce al usarse, en el idioma actual).
const PLAN_ERROR_KEYS = {
  subscription_sharing_user_not_eligible: 'main.planNotEligible',
  subscription_sharing_usage_limit_exceeded: 'main.planLimit',
  subscription_sharing_usage_unavailable: 'main.planUnavailable',
  subscription_sharing_user_unavailable: 'main.planUnavailable',
  subscription_sharing_invalid_user: 'main.planInvalidUser',
  chatpass_v2_scope_not_authorized: 'main.planScope',
};
const planError = (code) => (code && PLAN_ERROR_KEYS[code] ? tr(PLAN_ERROR_KEYS[code]) : '');

async function readPlanError(res) {
  let body = {};
  try {
    body = await res.json();
  } catch {
    // sin JSON
  }
  const code = body?.error?.code;
  const param = body?.error?.param;
  if (planError(code)) return { message: planError(code), code, param };
  const detail = body?.error?.message || body?.detail || '';
  if (res.status === 401) return { message: tr('main.planRejected'), code: 'unauthorized' };
  if (res.status === 403)
    return { message: tr('main.planForbidden', { detail: detail ? `: ${detail}` : tr('main.planForbiddenDefault') }), code };
  if (res.status === 503) return { message: tr('main.serviceUnavailable'), code };
  return { message: tr('main.httpError', { status: res.status, detail: detail ? `: ${detail}` : '' }), code, param };
}

/** ¿El error dice que la herramienta de búsqueda web no está permitida? (para reintentar sin ella) */
function isToolUnsupported(res) {
  if (!res || res.ok) return false;
  const where = `${res.param || ''} ${res.error || ''}`;
  if (/reasoning/i.test(res.param || '')) return false;
  if (res.code === 'subscription_sharing_unsupported_capability') return !res.param || /tool|web_search/i.test(where);
  return res.status === 400 && /tool|web_search|browser_search/i.test(`${where} ${res.detail || ''}`);
}

/** ¿El error dice que el modelo no acepta el nivel de razonamiento? (para reintentar sin él) */
function isEffortUnsupported(res) {
  if (!res || res.ok) return false;
  return (res.status === 400 || res.code === 'subscription_sharing_unsupported_capability') &&
    /reasoning/i.test(`${res.param || ''} ${res.error || ''}`);
}

// Niveles de razonamiento que declara un modelo (lista de textos u objetos { effort }). undefined = no lo dice.
function parseEfforts(list) {
  if (!Array.isArray(list)) return undefined;
  const out = list
    .map((x) => (typeof x === 'string' ? x : x && (x.effort || x.level || x.id)))
    .filter((x) => typeof x === 'string')
    .map((x) => x.toLowerCase());
  return out.length ? out : undefined;
}

/** Modelos disponibles para la cuenta de ChatGPT: [{ id, label, efforts?, defaultEffort? }]. */
async function listPlanModels({ baseUrl, accessToken }) {
  try {
    const res = await fetch(apiUrl(baseUrl, '/models'), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const err = await readPlanError(res);
      return { ok: false, error: err.message, status: res.status };
    }
    const body = await res.json();
    let models;
    if (Array.isArray(body.models)) {
      models = body.models
        .filter((m) => m && m.slug && (m.visibility === undefined || m.visibility === 'list'))
        .map((m) => ({
          id: m.slug,
          label: m.display_name || m.slug,
          efforts: parseEfforts(m.supported_reasoning_levels || m.supported_reasoning_efforts),
          defaultEffort: typeof m.default_reasoning_level === 'string' ? m.default_reasoning_level : undefined,
        }));
    } else {
      models = (body.data || []).map((m) => ({ id: m.id, label: m.id }));
    }
    return { ok: true, models };
  } catch (err) {
    return { ok: false, error: `No se pudo conectar: ${err.message}` };
  }
}

/** Recorre los eventos SSE de una respuesta: llama a onEvent(type, json). */
async function readSse(res, onEvent) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      let json;
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }
      if (onEvent(json.type, json) === false) return;
    }
  }
}

/**
 * Envía la conversación al plan de ChatGPT con la API Responses (store:false, stream:true).
 * Devuelve { ok, text, error?, aborted?, status? }.
 */
async function streamPlanResponse(
  { baseUrl, accessToken, model },
  instructions,
  messages,
  { signal, onDelta, onStatus = () => {}, webSearch = false, effort = '' },
) {
  let full = '';
  try {
    const body = {
      model,
      instructions,
      input: messages.map(toResponsesInput),
      store: false,
      stream: true,
    };
    // Búsqueda web: para lo que el modelo no sabe (p. ej. contenido nuevo de WoW Forever).
    if (webSearch) body.tools = [{ type: 'web_search' }];
    // Cuánto piensa el modelo antes de responder: 'low' | 'medium' | 'high'.
    if (effort) body.reasoning = { effort };

    const res = await fetch(apiUrl(baseUrl, '/responses'), {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await readPlanError(res);
      return { ok: false, error: err.message, status: res.status, code: err.code, param: err.param };
    }

    let outcome = null;
    await readSse(res, (type, ev) => {
      if (type === 'response.output_text.delta' && ev.delta) {
        full += ev.delta;
        onDelta(ev.delta);
      } else if (type && type.startsWith('response.web_search_call.')) {
        onStatus(type.endsWith('.completed') ? '' : 'searching');
      } else if (type === 'response.completed') {
        outcome = { ok: true, text: full };
        return false;
      } else if (type === 'response.incomplete') {
        outcome = { ok: true, text: full + (full ? '\n\n' : '') + '_(Respuesta cortada antes de terminar.)_' };
        return false;
      } else if (type === 'response.failed' || type === 'error') {
        const e = ev.response?.error || ev.error || ev;
        outcome = { ok: false, text: full, error: planError(e.code) || e.message || tr('main.replyFailed'), code: e.code };
        return false;
      }
      return undefined;
    });

    // Sin response.completed la respuesta no se considera completa.
    return outcome || { ok: false, text: full, error: tr('main.connectionCut') };
  } catch (err) {
    if (err.name === 'AbortError') return { ok: true, aborted: true, text: full };
    return { ok: false, error: `No se pudo conectar: ${err.message}`, text: full };
  }
}

module.exports = {
  isSafeBaseUrl,
  baseUrlHost,
  isGroqKey,
  pickGroqVisionModel,
  supportsBrowserSearch,
  needsSearch,
  isBusy,
  listModels,
  streamChat,
  listPlanModels,
  streamPlanResponse,
  isToolUnsupported,
  isEffortUnsupported,
};
