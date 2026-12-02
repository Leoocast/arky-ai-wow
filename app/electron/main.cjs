// Proceso principal de Arky: ventana overlay, atajo global, ajustes y llamadas a OpenAI.
const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Tray,
  Menu,
  nativeImage,
  safeStorage,
  shell,
  screen,
  protocol,
  session,
  desktopCapturer,
  dialog,
  clipboard,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { usePortableData } = require('./portable.cjs');
const { moveOldUserData } = require('./rename-userdata.cjs');

// Lo primero de todo, dónde van los datos (antes de cualquier app.getPath('userData') y de requestSingleInstanceLock(),
// que crean la carpeta): en la versión portable (el zip), en la carpeta «datos» junto al .exe; en la instalada, en
// %APPDATA%\Arky. Si siguen en %APPDATA%\Arky AI (el nombre de la app hasta la Beta 11), se mueven ahí
// (rename-userdata.cjs).
const portableDir = usePortableData(app);
if (!portableDir) moveOldUserData(app);

const { buildSystemPrompt, gameVersionFor } = require('./prompt.cjs');
const openai = require('./openai.cjs');
const { checkYoutubeLinks } = require('./video-check.cjs');
const { createChatGPTAuth } = require('./chatgpt-auth.cjs');
const wow = require('./wow-context.cjs');
const { createFocusKeeper, wowWindowRect } = require('./win-focus.cjs');
const { createBubble } = require('./bubble.cjs');
const { createVideoMini } = require('./video-mini.cjs');
const { createItemIconCache } = require('./item-icons.cjs');
const market = require('./market.cjs');
const wowIcons = require('./wow-icons.cjs');
const { createIconStore, iconProtocolHandler } = require('./icon-store.cjs');
const { createGameTextures } = require('./game-textures.cjs');
const { createOpenMap } = require('./openmap.cjs');
const { createImageStore } = require('./images.cjs');
const { createMemoryStore } = require('./memory.cjs');
const { createLinkOpener, createDialogHost, cleanSites } = require('./external-links.cjs');
const { createUpdates, fakeUpdater } = require('./updates.cjs');
const i18n = require('./i18n.cjs');
const { tr } = i18n;

// Protocolo propio para los iconos de WoW (se guardan en disco; ver icon-store.cjs).
protocol.registerSchemesAsPrivileged([
  // (con CORS: el repaso del Diario dibuja iconos en el lienzo del mapa y hace de él un GIF; ver replayToasts.ts)
  { scheme: 'arky-icon', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
  // Texturas y fuentes del juego para el tema «Juego» (ver game-textures.cjs); las fuentes van con CORS.
  { scheme: 'arkytex', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
  // El mapa del mundo de OpenMap para el Diario, si el jugador lo tiene instalado (ver openmap.cjs).
  { scheme: 'arkymap', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

const focusKeeper = createFocusKeeper();

// Solo al ejecutar desde el código: en la app instalada, --dev cargaría la interfaz de lo que hubiera
// escuchando en 127.0.0.1:5173, con acceso al puente de la app (ajustes, capturas…).
const isDev = !app.isPackaged && process.argv.includes('--dev');
const startHidden = process.argv.includes('--hidden');
// El instalador abre la app con --updated al terminar de actualizarla (la interfaz lo dice una vez).
const startUpdated = process.argv.includes('--updated');

// Texturas del juego: las saca la app de los archivos de WoW de este PC a %APPDATA%\Arky\wow-textures (ver
// refreshGameTextures). Son arte de Blizzard: no se suben al repositorio.
const gameTextures = createGameTextures({
  dirs: () => [
    path.join(app.getPath('userData'), 'wow-textures'),
  ],
  outDir: path.join(app.getPath('userData'), 'wow-textures'),
  // Las de WoW Forever (las del tema Juego), aunque la carpeta elegida sea la de Retail.
  getWowPath: () => wow.dirForVersion(settings.wowPath, 'WoW Forever') || settings.wowPath,
});

// El mapa de OpenMap: se lee de su carpeta en AddOns (no va en el instalador), en la versión del juego del personaje
// que se ve (el de WoW Forever o el de Retail).
const openMap = createOpenMap({
  getWowPath: () => contextWatcher?.gameOf()?.dir || settings.wowPath,
  // Dónde caen continentes y capitales (addon 1.0.4), para el minimapa del juego y los mapas de las capitales, y en
  // Retail el arte de cada mapa (addon 1.0.10).
  getMapFrame: () => (contextWatcher ? contextWatcher.mapFrame() : null),
  cacheDir: path.join(app.getPath('userData'), 'game-files'),
});

const PLAN_BASE_URL = 'https://api.openai.com/v1';
// Groq (compatible con OpenAI): https://console.groq.com/docs/openai
const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
// Modelos de Groq que pueden buscar en internet con su herramienta "browser_search"
// (https://console.groq.com/docs/browser-search). Los "Compound" (groq/compound…) se retiraron el 21/09/2026.
// Si el elegido no responde (cuota o saturación) se prueba el otro. No ven imágenes: con capturas se usa
// un modelo de visión de Groq (openai.pickGroqVisionModel).
const GROQ_MODELS = [
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
  { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
];
const GROQ_IDS = GROQ_MODELS.map((m) => m.id);

// Tamaños de la ventana. El panel de misiones/objetos/equipo (RIGHT_PANEL_WIDTH) se abre dentro de la
// ventana empujando el chat; PUSH_MIN_WIDTH es el ancho con el que el chat sigue cómodo a su lado
// (barra 68 + panel 344 + chat ~450). La lista de chats es un cajón encima del chat.
const MIN_WIDTH = 400;
const RIGHT_PANEL_WIDTH = 344;
const PUSH_MIN_WIDTH = 860;
const RIGHT_PANELS = ['huellas', 'quests', 'items', 'equipment', 'professions'];
const MIN_HEIGHT = 420;
// Tamaño de la letra (Ctrl + y Ctrl −): el zoom de la ventana, como en un navegador. Crece todo en proporción
// (letra, iconos y márgenes), así que la interfaz se ve como en una ventana más pequeña, que ya está pensada
// para eso. Nunca baja del tamaño normal (1); los tamaños de arriba crecen con él (ver zoomed).
const ZOOM_STEPS = [1, 1.1, 1.2, 1.3, 1.4, 1.5];
// Ancho que añadía la antigua barra lateral de chats (para corregir ventanas guardadas con ella abierta).
const OLD_SIDEBAR_WIDTH = 230;

const DEFAULT_SETTINGS = {
  // 'chatgpt' = usar el plan de ChatGPT del jugador (principal).
  // 'apikey' = clave de API de OpenAI o de otro proveedor compatible (avanzado).
  authMode: 'chatgpt',
  planModel: '',
  apiKey: '',
  // Sitio (host de baseUrl) para el que se guardó la clave: solo se manda ahí. Si cambia la Base URL,
  // la clave se borra y hay que escribirla otra vez (así no acaba en otro servidor sin darse cuenta).
  apiKeyHost: '',
  // Clave de Groq (gsk_…), aparte de la de OpenAI para poder cambiar sin perderlas, y su modelo (uno de GROQ_IDS).
  groqKey: '',
  groqModel: GROQ_IDS[0],
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-5.4-mini',
  hotkey: 'Alt+Q',
  hideOnBlur: false,
  sidebarOpen: false,
  // Panel derecho abierto: '' (cerrado), 'huellas' (el Diario: el que sale abierto la primera vez), 'quests',
  // 'items', 'equipment' o 'professions'.
  rightPanel: 'huellas',
  rightShift: 0,
  // Dejar que el modelo busque en internet lo que no sabe (contenido nuevo de WoW Forever).
  webSearch: true,
  // Idioma de la interfaz: 'auto' (el del cliente de WoW), 'es' o 'en'. La IA responde en el idioma en que se le escriba.
  language: 'auto',
  // Vista de inventario expandida (se recuerda: al abrir Objetos o Equipo vuelve así).
  // Botón flotante sobre el juego para abrir Arky con un clic (y su posición, si se movió).
  bubble: true,
  // Con el botón activado: verlo siempre (true) o solo con WoW delante (false).
  bubbleAlways: false,
  bubblePos: null,
  // Mini reproductor de vídeos: dónde se dejó (null: junto al compañero) y ancho del vídeo en px.
  videoMiniPos: null,
  videoMiniWidth: 320,
  // Sin animaciones ni transiciones (interfaz y botón flotante).
  reduceMotion: false,
  // Tema de la interfaz: 'default' (el azul de antes), 'moderno' o 'clasico' (menús de WoW) o 'juego'. Solo cambia
  // el aspecto. Por defecto, Moderno.
  skin: 'moderno',
  // Cómo se ve la mascota, aparte del tema: 'original', 'tema' (vestida con el tema), 'boton' (sin cara) u 'oculta' (sin mascota: ni en el chat
  // ni el botón flotante).
  // Por defecto, solo el botón (con el estilo del tema).
  mascot: 'boton',
  // Estilo de la mascota vestida o del botón: 'auto' (el del tema) o uno de los temas, aunque la interfaz lleve otro.
  mascotStyle: 'auto',
  // Sitios cuyos enlaces se abren sin preguntar ("No volver a preguntar para este sitio").
  trustedSites: [],
  // Opacidad de la ventana con el foco (60–100); sin foco se ve un poco más transparente.
  opacity: 100,
  // Tamaño de la letra: el zoom de la ventana, uno de ZOOM_STEPS (1 = normal). Se cambia con Ctrl + y Ctrl −.
  zoom: 1,
  // Ancho del panel derecho con el que se guardó la ventana (para ajustarla si cambia).
  panelWidth: 290,
  // Cuánto piensa el modelo: 'low' (poco), 'medium' (medio), 'high' (mucho).
  reasoningEffort: 'medium',
  // Carpeta de WoW Forever (la que contiene Interface y WTF). Se detecta sola la primera vez.
  wowPath: '',
  useGameContext: true,
  // Ya pasó por la bienvenida (los 3 pasos del primer arranque).
  onboarded: false,
  // Con la IA (el chat). Sin ella la app funciona sin cuenta: el personaje, el Diario y las misiones en pestañas
  // y el Mercado, sin chat ni barra derecha. Se elige en la bienvenida («Seguir sin IA») o en Ajustes, en la IA.
  useAi: true,
  profile: {
    name: '',
    gameVersion: 'WoW Forever',
    className: '',
    race: '',
    faction: '',
    level: '',
    zone: '',
  },
  bounds: null,
};

let win = null;
let tray = null;
let settings = structuredClone(DEFAULT_SETTINGS);
let registeredHotkey = null;
let auth = null;
let contextWatcher = null;
let itemIcons = null;
let bubble = null;
let videoMini = null;
// Se pone a true si el plan rechaza la búsqueda web (se deja de pedir hasta reiniciar o cambiar de modelo).
let webSearchUnsupported = false;
// Modelos que han rechazado el nivel de razonamiento (en esta sesión).
const effortUnsupported = new Set();
// Última lista de modelos del plan (para saber qué niveles de razonamiento admite cada uno).
let lastPlanModels = [];
const EFFORTS = ['low', 'medium', 'high'];
// Temas de la interfaz (src/skins/*.css; 'default' es styles.css sin más)
const SKINS = ['default', 'moderno', 'clasico', 'juego'];
const MASCOTS = ['original', 'tema', 'boton', 'oculta'];
// El tema que se ve: «Juego» sin texturas en este PC se ve como el Moderno (igual que en la interfaz, App.tsx).
const shownSkin = () => (settings.skin === 'juego' && !gameTextures.available() ? 'moderno' : settings.skin);

const currentModelId = () =>
  settings.authMode === 'apikey' ? settings.model : settings.authMode === 'groq' ? settings.groqModel : settings.planModel;

/** Lo que admite el modelo: lista de niveles, [] si no admite ninguno, null si no se sabe. */
function effortSupport(modelId) {
  if (effortUnsupported.has(modelId)) return [];
  const m = lastPlanModels.find((x) => x.id === modelId);
  return m && m.efforts ? m.efforts.filter((e) => EFFORTS.includes(e)) : null;
}

/** Nivel de razonamiento a enviar para este modelo ('' = no enviar). */
function effortFor(modelId) {
  const wanted = settings.reasoningEffort;
  if (!wanted) return '';
  const support = effortSupport(modelId);
  if (support && !support.includes(wanted)) return '';
  return wanted;
}

// Archivos del addon que la app copia a WoW (en desarrollo, la carpeta addon/ del repositorio).
const addonSourceDir = () =>
  app.isPackaged
    ? path.join(process.resourcesPath, 'addon', wow.ADDON_NAME)
    : path.join(__dirname, '..', '..', 'addon', wow.ADDON_NAME);

function contextState() {
  return {
    summary: contextWatcher ? contextWatcher.summary() : { available: false },
    addon: wow.addonStatus(settings.wowPath, addonSourceDir()),
    wowPath: settings.wowPath,
    // La «Versión del juego» de esa carpeta: si no es la de Ajustes, es que esa versión no está en este PC.
    wowVersion: wow.versionForDir(settings.wowPath, settings.profile.gameVersion),
    useGameContext: settings.useGameContext,
  };
}

function pushContext() {
  applyLang();
  if (win && !win.isDestroyed()) win.webContents.send('context:update', contextState());
}

/**
 * El vigilante de datos solo avisa cuando cambian los datos del juego: si el jugador borra (o instala a
 * mano) el addon sin que cambien, la interfaz no se enteraría. Se mira la carpeta AddOns cada pocos segundos.
 * Si algo cambia (instala otra versión del juego, WoW se actualiza a un parche nuevo), el addon se pone al día
 * en todas (autoUpdateAddon) antes de avisar a la interfaz.
 */
function watchAddonStatus(intervalMs = 3000) {
  const key = () => JSON.stringify(wow.addonStatus(settings.wowPath, addonSourceDir()));
  let last = key();
  setInterval(() => {
    let next = key();
    if (next === last) return;
    if (autoUpdateAddon().updated) next = key();
    last = next;
    pushContext();
  }, intervalMs);
}

// Idioma de los mensajes del proceso principal: el de Ajustes o, en automático, el del cliente de WoW
// (si aún no hay datos del addon, el del sistema). Si cambia, se rehace el menú de la bandeja.
function applyLang() {
  const locale = contextWatcher ? contextWatcher.summary().locale : '';
  const next = i18n.resolveLang(settings.language, locale, app.getLocale());
  if (next === i18n.getLang()) return;
  i18n.setLang(next);
  if (tray) buildTrayMenu();
  bubble?.refresh();
  videoMini?.refresh();
}
const activeRequests = new Map(); // requestId -> AbortController

// Enlaces externos: se pregunta antes de abrirlos, enseñando el sitio real (ver external-links.cjs).
const links = createLinkOpener({
  dialog,
  shell,
  tr,
  getTrusted: () => settings.trustedSites,
  setTrusted: (sites) => {
    settings.trustedSites = sites;
    persistSettings();
    if (win && !win.isDestroyed()) win.webContents.send('settings:changed', publicSettings());
  },
  // Sobre la ventana de Arky si está a la vista (así sale encima del juego).
  parent: () => (win && !win.isDestroyed() && win.isVisible() ? win : null),
  // Con Arky oculto (enlace del mini reproductor): una ventana de apoyo, para que no salga detrás.
  createHost: () => createDialogHost({ BrowserWindow, screen }),
});

// ---------- Sesión de ChatGPT (tokens cifrados con DPAPI de Windows) ----------

const authPath = () => path.join(app.getPath('userData'), 'chatgpt-auth.json');

function loadAuthState() {
  try {
    const raw = JSON.parse(fs.readFileSync(authPath(), 'utf8'));
    if (raw.enc && safeStorage.isEncryptionAvailable()) {
      return JSON.parse(safeStorage.decryptString(Buffer.from(raw.enc, 'base64')));
    }
    return raw.plain || {};
  } catch {
    return {};
  }
}

function saveAuthState(state) {
  const json = JSON.stringify(state);
  const out = safeStorage.isEncryptionAvailable()
    ? { enc: safeStorage.encryptString(json).toString('base64') }
    : { plain: state };
  fs.mkdirSync(path.dirname(authPath()), { recursive: true });
  fs.writeFileSync(authPath(), JSON.stringify(out), { encoding: 'utf8', mode: 0o600 });
}

// ---------- Ajustes (con la clave cifrada por Windows mediante safeStorage) ----------

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');

// Claves guardadas en settings.json: <nombre>Enc (cifrada) o <nombre>Plain si Windows no puede cifrar.
const SECRET_FIELDS = ['apiKey', 'groqKey'];
// 'chatgpt' = plan de ChatGPT; 'groq' = clave de Groq (plan gratuito o de pago); 'apikey' = clave de OpenAI u otro compatible.
const AUTH_MODES = ['chatgpt', 'groq', 'apikey'];
// Lo que quedaba del modo Gemini (ya no existe): se borra al cargar los ajustes.
const LEGACY_FIELDS = ['geminiKey', 'geminiKeyEnc', 'geminiKeyPlain', 'geminiModel', 'geminiChecked'];

function readSecret(raw, name) {
  if (raw[`${name}Enc`] && safeStorage.isEncryptionAvailable()) {
    try {
      return safeStorage.decryptString(Buffer.from(raw[`${name}Enc`], 'base64'));
    } catch {
      return '';
    }
  }
  return typeof raw[`${name}Plain`] === 'string' ? raw[`${name}Plain`] : '';
}

function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    const secrets = Object.fromEntries(SECRET_FIELDS.map((name) => [name, readSecret(raw, name)]));
    settings = {
      ...DEFAULT_SETTINGS,
      ...raw,
      ...secrets,
      profile: { ...DEFAULT_SETTINGS.profile, ...(raw.profile || {}) },
      // Quien ya usaba la app antes de que existiera la bienvenida no la ve.
      onboarded: typeof raw.onboarded === 'boolean' ? raw.onboarded : true,
    };
    for (const name of SECRET_FIELDS) {
      delete settings[`${name}Enc`];
      delete settings[`${name}Plain`];
    }
    for (const name of LEGACY_FIELDS) delete settings[name];
    // Quien usaba Gemini vuelve al plan de ChatGPT.
    if (!AUTH_MODES.includes(settings.authMode)) settings.authMode = 'chatgpt';
    if (!GROQ_IDS.includes(settings.groqModel)) settings.groqModel = GROQ_IDS[0];
    if (!ZOOM_STEPS.includes(settings.zoom)) settings.zoom = 1;
    if (typeof settings.useAi !== 'boolean') settings.useAi = true;
    // Un panel que ya no existe (el Resumen se quitó): se abre el Diario.
    if (settings.rightPanel && !RIGHT_PANELS.includes(settings.rightPanel)) settings.rightPanel = 'huellas';
    settings.trustedSites = cleanSites(settings.trustedSites);
    // Claves guardadas antes de que existiera apiKeyHost: se dan por buenas para la Base URL que ya tenían.
    if (settings.apiKey && !settings.apiKeyHost) settings.apiKeyHost = openai.baseUrlHost(settings.baseUrl);
    migrateBounds();
  } catch {
    settings = structuredClone(DEFAULT_SETTINGS);
    settings.panelWidth = RIGHT_PANEL_WIDTH;
  }
}

// Ventanas guardadas con el diseño anterior: la barra de chats ensanchaba la ventana (ahora es un cajón)
// y el panel derecho era más estrecho.
function migrateBounds() {
  const b = settings.bounds;
  if (settings.sidebarOpen) {
    if (b) {
      b.width = Math.max(MIN_WIDTH, b.width - OLD_SIDEBAR_WIDTH);
      b.x += OLD_SIDEBAR_WIDTH;
    }
    settings.sidebarOpen = false;
  }
  if (settings.panelWidth !== RIGHT_PANEL_WIDTH) {
    if (b && settings.rightPanel) b.width += RIGHT_PANEL_WIDTH - (settings.panelWidth || 290);
    settings.panelWidth = RIGHT_PANEL_WIDTH;
  }
}

const focusedOpacity = () => Math.min(1, Math.max(0.6, (Number(settings.opacity) || 100) / 100));

function persistSettings() {
  const out = { ...settings };
  for (const name of SECRET_FIELDS) {
    const value = out[name];
    delete out[name];
    if (!value) continue;
    if (safeStorage.isEncryptionAvailable()) out[`${name}Enc`] = safeStorage.encryptString(value).toString('base64');
    else out[`${name}Plain`] = value;
  }
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(out, null, 2), 'utf8');
}

function publicSettings() {
  const { apiKey, groqKey, bounds, ...rest } = settings;
  const account = auth ? auth.status() : { signedIn: false, email: '', name: '', planUsage: false, signingIn: false };
  const ready =
    settings.authMode === 'apikey'
      ? Boolean(apiKey)
      : settings.authMode === 'groq'
        ? Boolean(groqKey)
        : account.signedIn && account.planUsage;
  return {
    ...rest,
    hasKey: Boolean(apiKey),
    keyHint: apiKey ? apiKey.slice(-4) : '',
    hasGroqKey: Boolean(groqKey),
    groqKeyHint: groqKey ? groqKey.slice(-4) : '',
    account,
    ready,
    hotkeyActive: registeredHotkey === settings.hotkey,
    effortSupport: effortSupport(currentModelId()),
    canOpenAtLogin: app.isPackaged,
    openAtLogin: getOpenAtLogin(),
    gameTextures: gameTextures.available(),
  };
}

// ---------- Abrir con Windows (en segundo plano, solo en la bandeja) ----------

// En la versión portable process.execPath es una copia temporal: hay que apuntar al .exe de verdad.
const loginItemOptions = () => ({
  path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath,
  args: ['--hidden'],
});

function getOpenAtLogin() {
  if (!app.isPackaged) return false;
  try {
    return app.getLoginItemSettings(loginItemOptions()).openAtLogin;
  } catch {
    return false;
  }
}

function setOpenAtLogin(on) {
  // En desarrollo se registraría electron.exe: no se toca.
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: Boolean(on), ...loginItemOptions() });
}

// Hasta la Beta 11 el programa era «Arky AI.exe», en ...\Programs\Arky AI; ahora es Arky.exe, en ...\Programs\Arky (ver
// build/installer.nsh). Si «Abrir con Windows» estaba puesto, sigue apuntando al .exe de antes, que el instalador ya
// quitó: se vuelve a poner con este (si estaba desactivado en el Administrador de tareas, sigue desactivado).
function moveOldLoginItem() {
  if (!app.isPackaged || portableDir || getOpenAtLogin()) return;
  const dir = path.dirname(process.execPath);
  for (const exe of [path.join(dir, 'Arky AI.exe'), path.join(path.dirname(dir), 'Arky AI', 'Arky AI.exe')]) {
    try {
      const old = app.getLoginItemSettings({ path: exe, args: ['--hidden'] });
      if (!old.openAtLogin) continue;
      app.setLoginItemSettings({ openAtLogin: true, enabled: old.executableWillLaunchAtLogin !== false, ...loginItemOptions() });
      return;
    } catch {
      // Si no se puede leer el registro, no hay nada que arreglar.
    }
  }
}

// ---------- Carpeta de WoW y addon ----------

let gameTexturesTimer = null;
/**
 * Saca de los archivos del juego las texturas que falten (las monedas, el tema Juego). Es medio segundo que
 * bloquea, una vez por PC (y otra si cambia la carpeta de WoW): va un poco después, con la ventana ya a la vista.
 * Si con eso ya las hay, la interfaz se entera.
 */
function refreshGameTextures(delay = 500) {
  clearTimeout(gameTexturesTimer);
  gameTexturesTimer = setTimeout(() => {
    if (gameTextures.fromGame() && win && !win.isDestroyed()) win.webContents.send('settings:changed', publicSettings());
  }, delay);
}

/**
 * Si no hay carpeta de WoW guardada (o ya no existe), la busca (la de la versión de Ajustes, si está). Devuelve true
 * si cambió.
 */
function ensureWowPath() {
  if (wow.isWowFolder(settings.wowPath)) return false;
  const found = wow.detectWowPath(settings.profile.gameVersion);
  if (!found || found === settings.wowPath) return false;
  setWowPath(found);
  persistSettings();
  return true;
}

/**
 * Cambia la carpeta de WoW (la de una versión del juego: _forever_, _retail_…) y pone a juego la «Versión del juego»
 * de Ajustes. No guarda los ajustes ni avisa a la interfaz.
 */
function setWowPath(dir) {
  settings.wowPath = dir;
  const version = wow.versionForDir(dir, settings.profile.gameVersion);
  if (version) settings.profile.gameVersion = version;
}

/** Tras cambiar la carpeta de WoW: el addon al día en ella, los datos del juego y las texturas. */
function wowPathChanged() {
  autoUpdateAddon();
  contextWatcher?.refresh();
  refreshGameTextures();
}

/**
 * Si el jugador ya tenía el addon, lo pone al día solo (ya dio permiso al instalarlo): lo actualiza si la app trae
 * uno más nuevo, lo instala también en las versiones del juego donde falta (si juega a WoW Forever y a Retail, en
 * las dos) y, tras un parche de WoW, pone en su .toc el número nuevo del juego. Para una actualización basta con
 * /reload; donde se instala por primera vez, hay que volver a abrir el juego.
 */
function autoUpdateAddon() {
  try {
    return { updated: wow.syncAddon(settings.wowPath, addonSourceDir()).length > 0 };
  } catch {
    // sin permiso o carpeta rara: ya lo verá en Ajustes
    return { updated: false };
  }
}

// ---------- Ventana overlay ----------

// Sin posición guardada (primera vez): centrada en la pantalla principal.
function defaultBounds() {
  const { workArea } = screen.getPrimaryDisplay();
  const width = Math.min(pushMinWidth(), workArea.width);
  const height = Math.min(zoomed(620), workArea.height);
  return {
    width,
    height,
    x: workArea.x + Math.round((workArea.width - width) / 2),
    y: workArea.y + Math.round((workArea.height - height) / 2),
  };
}

function boundsAreVisible(b) {
  if (!b) return false;
  return screen.getAllDisplays().some(({ workArea: w }) =>
    b.x + 80 > w.x && b.x < w.x + w.width - 80 && b.y >= w.y - 10 && b.y < w.y + w.height - 80,
  );
}

// ¿Ocupa toda la pantalla? Antes se guardaba el tamaño maximizado: así "Hacer más pequeña" no cambiaba
// nada. Esas posiciones se descartan y la ventana vuelve a su tamaño normal centrado.
function boundsFillScreen(b) {
  if (!b) return false;
  const { workArea: w } = screen.getDisplayMatching(b);
  return b.width >= w.width - 16 && b.height >= w.height - 16;
}

// ¿Está Arky encima de WoW a pantalla completa (en esta misma pantalla)? Entonces el juego tapa la barra
// de tareas, y maximizar normal (que la respeta) dejaría abajo una franja del juego sin cubrir.
function overFullscreenGame() {
  if (!win) return false;
  const phys = wowWindowRect();
  if (!phys) return false;
  const r = screen.screenToDipRect(null, phys);
  const { bounds: d } = screen.getDisplayMatching(win.getBounds());
  const slack = 2;
  return (
    r.x <= d.x + slack &&
    r.y <= d.y + slack &&
    r.x + r.width >= d.x + d.width - slack &&
    r.y + r.height >= d.y + d.height - slack
  );
}

// Maximizada: normal (hasta la barra de tareas) o a pantalla entera (encima del juego).
const isFilled = () => Boolean(win && !win.isDestroyed() && (win.isMaximized() || win.isFullScreen()));

function toggleMaximize() {
  if (!win) return false;
  if (win.isFullScreen()) win.setFullScreen(false);
  else if (win.isMaximized()) win.unmaximize();
  else if (overFullscreenGame()) win.setFullScreen(true);
  else win.maximize();
  return isFilled();
}

// Volver al tamaño de antes de maximizar, sea cual sea la forma de maximizar.
function restoreSize() {
  if (!win || win.isDestroyed()) return;
  if (win.isFullScreen()) win.setFullScreen(false);
  else if (win.isMaximized()) win.unmaximize();
}

function createWindow() {
  const saved = settings.bounds;
  const bounds = boundsAreVisible(saved) && !boundsFillScreen(saved) ? saved : defaultBounds();
  // (con la letra grande, los mínimos nunca más grandes que la pantalla)
  const { workArea } = screen.getDisplayMatching(bounds);

  win = new BrowserWindow({
    ...bounds,
    minWidth: Math.min(minWindowWidth(), workArea.width),
    minHeight: Math.min(minWindowHeight(), workArea.height),
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#14171d',
    title: 'Arky',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      // El tamaño de la letra que se dejó (Ctrl + y Ctrl −), desde el primer momento.
      zoomFactor: zoomFactor(),
    },
  });

  // Nivel "screen-saver" para quedar por encima de WoW en pantalla completa en ventana.
  win.setAlwaysOnTop(true, 'screen-saver');

  // Los enlaces de las respuestas se abren en el navegador, nunca dentro de la app (y preguntando antes).
  win.webContents.setWindowOpenHandler(({ url }) => {
    void links.open(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    const allowed = isDev ? url.startsWith('http://127.0.0.1:5173') : url.startsWith('file://');
    if (!allowed) {
      e.preventDefault();
      void links.open(url);
    }
  });
  win.webContents.on('before-input-event', onZoomKeys);

  let saveTimer = null;
  const rememberBounds = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      // A pantalla entera no se guarda nada: ya está guardado el tamaño de antes, al que vuelve.
      if (win.isFullScreen()) return;
      // Maximizada se guarda el tamaño de antes de maximizar: es al que vuelve con "Hacer más pequeña".
      settings.bounds = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
      persistSettings();
    }, 400);
  };
  win.on('move', rememberBounds);
  win.on('resize', rememberBounds);
  // El botón de maximizar/hacer más pequeña sigue el estado real (también al arrastrar la barra o al
  // hacer doble clic en ella).
  const sendMaximized = () => win.webContents.send('overlay:maximized', isFilled());
  // Doble clic en la barra o arrastrarla arriba maximiza a lo Windows; encima del juego, a pantalla entera
  // (se deshace antes el maximizado para que "Hacer más pequeña" vuelva directa al tamaño de antes).
  win.on('maximize', () => {
    if (!win.isFullScreen() && overFullscreenGame()) {
      win.unmaximize();
      win.setFullScreen(true);
    }
    sendMaximized();
  });
  win.on('unmaximize', sendMaximized);
  win.on('enter-full-screen', sendMaximized);
  win.on('leave-full-screen', sendMaximized);

  win.on('focus', () => win.setOpacity(focusedOpacity()));
  win.on('blur', () => {
    if (!win.isVisible()) return;
    if (settings.hideOnBlur) win.hide();
    else win.setOpacity(Math.min(0.9, focusedOpacity()));
  });

  // Cerrar la ventana solo la oculta; para salir se usa el icono de la bandeja.
  win.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      hideOverlay();
    }
  });

  if (isDev) win.loadURL('http://127.0.0.1:5173');
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));

  win.once('ready-to-show', () => {
    // Al arrancar con Windows se queda en la bandeja, salvo que aún falte la bienvenida.
    if (!startHidden || !settings.onboarded) showOverlay();
  });
}

// Los tamaños de la ventana van en píxeles de la pantalla. Con la letra más grande cabe menos en ellos, así
// que crecen con el zoom: la interfaz sigue teniendo el mismo sitio que con la letra normal.
const zoomFactor = () => (ZOOM_STEPS.includes(settings.zoom) ? settings.zoom : 1);
const zoomed = (px) => Math.round(px * zoomFactor());
const minWindowWidth = () => zoomed(MIN_WIDTH);
const minWindowHeight = () => zoomed(MIN_HEIGHT);
const pushMinWidth = () => zoomed(PUSH_MIN_WIDTH);

// ---------- Tamaño de la letra (Ctrl + y Ctrl −) ----------

// Ctrl y + (o =, o el + del teclado numérico) sube la letra un paso, Ctrl y − la baja (nunca de su tamaño
// normal) y Ctrl y 0 la deja como al principio. Con AltGr (Ctrl+Alt) no, que es para escribir.
function onZoomKeys(e, input) {
  if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
  const step =
    input.key === '+' || input.key === '=' || input.code === 'NumpadAdd'
      ? 1
      : input.key === '-' || input.code === 'NumpadSubtract'
        ? -1
        : input.key === '0' || input.code === 'Numpad0'
          ? 0
          : null;
  if (step === null) return;
  e.preventDefault();
  stepZoom(step);
}

// Sube o baja un paso (o vuelve al normal con 0) y se lo dice a la interfaz, que lo enseña en un aviso.
function stepZoom(step) {
  if (!win || win.isDestroyed()) return;
  const i = ZOOM_STEPS.indexOf(zoomFactor());
  const next = step === 0 ? 0 : Math.max(0, Math.min(ZOOM_STEPS.length - 1, i + step));
  if (next !== i) {
    settings.zoom = ZOOM_STEPS[next];
    win.webContents.setZoomFactor(settings.zoom);
    fitWindowToZoom();
    persistSettings();
  }
  const limit = step !== 0 && next === i ? (step > 0 ? 'max' : 'min') : null;
  win.webContents.send('overlay:zoom', { percent: Math.round(zoomFactor() * 100), limit });
}

// Con la letra más grande, la ventana necesita más sitio para que nada se descoloque: sus mínimos crecen con
// el zoom y, si se queda pequeña (o, con un panel abierto, más estrecha de lo que el chat necesita a su lado),
// se agranda sin salirse de la pantalla. Al bajar la letra no se encoge: se queda como estaba.
function fitWindowToZoom() {
  const { workArea } = screen.getDisplayMatching(win.getBounds());
  const minW = Math.min(minWindowWidth(), workArea.width);
  const minH = Math.min(minWindowHeight(), workArea.height);
  win.setMinimumSize(minW, minH);
  if (isFilled()) return;
  const b = win.getBounds();
  const width = Math.max(b.width, settings.rightPanel ? Math.min(pushMinWidth(), workArea.width) : minW);
  const height = Math.max(b.height, minH);
  if (width === b.width && height === b.height) return;
  const x = Math.max(workArea.x, Math.min(b.x, workArea.x + workArea.width - width));
  const y = Math.max(workArea.y, Math.min(b.y, workArea.y + workArea.height - height));
  win.setBounds({ x, y, width, height });
  settings.bounds = win.getBounds();
}

// Panel derecho (misiones, objetos, equipo): se abre dentro de la ventana empujando el chat, sin
// cambiar su tamaño. Solo si la ventana es tan estrecha que el chat no cabría al lado, se ensancha una
// vez (hacia la izquierda si no cabe en la pantalla) y ya se queda así.
function setRightPanel(panel) {
  const next = RIGHT_PANELS.includes(panel) ? panel : '';
  settings.rightPanel = next;
  if (win && next) {
    const b = win.getBounds();
    if (b.width < pushMinWidth()) {
      const { workArea } = screen.getDisplayMatching(b);
      const width = Math.min(pushMinWidth(), workArea.width);
      const x = Math.max(workArea.x, Math.min(b.x, workArea.x + workArea.width - width));
      win.setBounds({ x, y: b.y, width, height: b.height });
      settings.bounds = win.getBounds();
    }
  }
  persistSettings();
  return publicSettings();
}

// La lista de chats es ahora un cajón dentro de la ventana: no cambia el tamaño (se mantiene por compatibilidad).
function setSidebar() {
  return publicSettings();
}

function showOverlay() {
  if (!win) return;
  // Recuerda qué ventana estaba delante (normalmente WoW) para devolverle el foco al ocultar.
  focusKeeper.remember(win);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.show();
  win.moveTop();
  win.focus();
  win.webContents.focus();
  win.setOpacity(focusedOpacity());
  win.webContents.send('overlay:shown');
  bubble?.setUnread(false);
  bubble?.update();
}

function hideOverlay() {
  if (!win || !win.isVisible()) return;
  const hadFocus = win.isFocused();
  // Con el foco aún en Arky, Windows nos deja pasárselo al juego. Se repite justo después de ocultar
  // porque al ocultarse la ventana, Windows activa "la siguiente" (a veces la barra de tareas).
  if (hadFocus) focusKeeper.restore();
  win.hide();
  if (hadFocus) setTimeout(() => focusKeeper.restore(), 30);
  setTimeout(() => bubble?.update(), 80);
}

function toggleOverlay() {
  if (!win) return;
  // Si está visible pero el foco está en el juego, el atajo la trae al frente en vez de cerrarla.
  if (win.isVisible() && win.isFocused()) hideOverlay();
  else showOverlay();
}

// El atajo global: avisa a la interfaz (la bienvenida enseña a usarlo y celebra cuando funciona) y
// muestra u oculta Arky. Va antes de mostrarla para que la interfaz sepa que vino del atajo.
function onHotkey() {
  win?.webContents.send('overlay:hotkey');
  toggleOverlay();
}

function registerHotkey(accel) {
  if (registeredHotkey) {
    globalShortcut.unregister(registeredHotkey);
    registeredHotkey = null;
  }
  try {
    if (globalShortcut.register(accel, onHotkey)) {
      registeredHotkey = accel;
      return true;
    }
  } catch {
    // acelerador inválido
  }
  return false;
}

function createTray() {
  // Icono de bandeja: el compañero en 32 px (Windows lo reduce según la escala de la pantalla);
  // si faltara, el grande reducido.
  const assets = path.join(__dirname, '..', 'assets');
  const trayImg = nativeImage.createFromPath(path.join(assets, 'icon-tray.png'));
  const img = trayImg.isEmpty() ? nativeImage.createFromPath(path.join(assets, 'icon.png')).resize({ width: 32, height: 32 }) : trayImg;
  tray = new Tray(img);
  tray.setToolTip('Arky — WoW Companion');
  buildTrayMenu();
  tray.on('click', toggleOverlay);
}

function buildTrayMenu() {
  const menu = Menu.buildFromTemplate([
    { label: tr('main.trayToggle'), click: toggleOverlay },
    { type: 'separator' },
    {
      label: tr('main.trayQuit'),
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

// ---------- OpenAI ----------

const planSettings = (accessToken) => ({ baseUrl: PLAN_BASE_URL, accessToken, model: settings.planModel });
const groqSettings = (model = settings.groqModel) => ({
  baseUrl: GROQ_BASE_URL,
  apiKey: settings.groqKey,
  model,
  provider: 'groq',
});
// Modelos de la cuenta de Groq (para elegir uno de visión o de reserva).
let lastGroqIds = [];

/** Chat con clave (OpenAI-compatible); si el modelo rechaza el nivel de razonamiento, reintenta sin él. */
async function chatWithKey(conn, chat, stream) {
  const effort = effortFor(conn.model);
  let res = await openai.streamChat(conn, chat, { ...stream, effort });
  if (effort && openai.isEffortUnsupported(res) && !res.text) {
    effortUnsupported.add(conn.model);
    res = await openai.streamChat(conn, chat, { ...stream, effort: '' });
  }
  return res;
}

/**
 * La clave de API solo sale hacia una Base URL segura (https, o http a este mismo PC) y hacia el sitio
 * para el que se guardó. Devuelve el error a mostrar, o '' si se puede usar.
 */
function apiKeyBlocked() {
  if (!openai.isSafeBaseUrl(settings.baseUrl)) return tr('main.baseUrlInsecure');
  if (settings.apiKey && settings.apiKeyHost !== openai.baseUrlHost(settings.baseUrl)) {
    return tr('main.keyOtherHost', { host: openai.baseUrlHost(settings.baseUrl) });
  }
  return '';
}

async function listModels() {
  if (settings.authMode === 'apikey') {
    const blocked = apiKeyBlocked();
    if (blocked) return { ok: false, error: blocked };
    const res = await openai.listModels(settings);
    return res.ok ? { ok: true, models: res.models.map((id) => ({ id, label: id })) } : res;
  }
  if (settings.authMode === 'groq') {
    // La lista sirve para comprobar la clave y saber qué modelos de visión/reserva tiene la cuenta;
    // en el selector se ofrecen siempre los dos GPT-OSS (los que pueden buscar en internet).
    const res = await openai.listModels(groqSettings());
    if (!res.ok) return res;
    lastGroqIds = res.models;
    return { ok: true, models: GROQ_MODELS };
  }
  const account = auth.status();
  if (!account.signedIn) return { ok: false, error: tr('main.signInFirst') };
  if (!account.planUsage) return { ok: false, error: tr('main.planPermissionMissing') };
  try {
    let res = await openai.listPlanModels(planSettings(await auth.getAccessToken()));
    if (!res.ok && res.status === 401) {
      res = await openai.listPlanModels(planSettings(await auth.getAccessToken({ forceRefresh: true })));
    }
    if (res.ok) lastPlanModels = res.models;
    // Si no hay modelo elegido (o ya no existe), usa el primero de la lista.
    if (res.ok && res.models.length && !res.models.some((m) => m.id === settings.planModel)) {
      settings.planModel = res.models[0].id;
      persistSettings();
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function sendChat(sender, payload) {
  const res = await sendChatRaw(sender, payload);
  const lastUser = [...(payload.messages || [])].reverse().find((m) => m.role === 'user');
  const question = lastUser ? String(lastUser.content || '') : '';
  // Vídeos de YouTube inventados (no existen): se cambian por una búsqueda en YouTube para no incrustarlos rotos.
  if (res && typeof res.text === 'string' && res.text && !res.aborted) {
    res.text = await checkYoutubeLinks(res.text, { label: () => tr('main.videoSearch'), fallbackQuery: question });
  }
  // Guarda u olvida lo que la IA haya marcado con [[memoria: …]] / [[olvidar: …]] y quita las etiquetas
  // (solo si la pregunta del jugador tenía algo que recordar: un "Hola" no).
  if (memory && res && typeof res.text === 'string' && res.text) {
    const applied = memory.applyFromReply(res.text, question, memoryChar(payload.charKey));
    res.text = applied.text;
    if (applied.saved.length || applied.forgotten.length) {
      res.memory = { saved: applied.saved, forgotten: applied.forgotten };
      pushMemory();
    }
  }
  return res;
}

// charKey: el personaje del chat (los chats van por personaje): la IA lee sus datos aunque se vea otro.
async function sendChatRaw(sender, { requestId, messages, charKey = '' }) {
  const controller = new AbortController();
  activeRequests.set(requestId, controller);
  bubble?.setThinking(true);
  const stream = {
    signal: controller.signal,
    onDelta: (delta) => {
      if (!sender.isDestroyed()) sender.send('chat:chunk', { requestId, delta });
    },
    // "Buscando en la web…" mientras el modelo usa la búsqueda.
    onStatus: (status) => {
      if (!sender.isDestroyed()) sender.send('chat:status', { requestId, status });
    },
    webSearch: settings.webSearch && !webSearchUnsupported,
    effort: effortFor(currentModelId()),
  };
  // Las últimas preguntas del jugador (para seguimientos como "¿y cuánto me falta?").
  const lastQuestion = messages
    .filter((m) => m.role === 'user')
    .slice(-3)
    .map((m) => m.content)
    .join('\n');
  const gameContext =
    settings.useGameContext && contextWatcher ? contextWatcher.contextFor(lastQuestion, String(charKey || '')) : '';
  // Con datos del addon, la versión del juego y sus addons de waypoints son los del personaje del chat (si juega a
  // WoW Forever y a Retail, los de uno o los del otro); la versión de Ajustes solo vale sin datos.
  const charGame = gameContext ? contextWatcher.gameOf(String(charKey || '')) : null;
  const dataVersion = charGame ? gameVersionFor(charGame.name) : '';
  const profile = dataVersion ? { ...settings.profile, gameVersion: dataVersion } : settings.profile;
  // En qué idioma contestar (el de la app) y en cuál dar los nombres del juego (el del cliente del personaje). El
  // idioma del cliente se usa aunque no se compartan los datos de la partida: es lo que el jugador ve en pantalla.
  const gameLocale = (charGame || contextWatcher?.gameOf(String(charKey || '')))?.locale || '';
  const instructions = buildSystemPrompt(profile, gameContext, memory ? memory.promptText() : '', {
    waypointAddons: wow.waypointAddons(charGame?.dir || settings.wowPath),
    forever: wow.isForeverDir(charGame?.dir || settings.wowPath),
    lang: i18n.getLang(),
    gameLocale,
  });
  messages = resolveImages(messages);
  try {
    if (settings.authMode === 'groq') {
      const chat = [{ role: 'system', content: instructions }, ...messages];
      if (!lastGroqIds.length) {
        const listed = await listModels();
        if (!listed.ok) return { ok: false, error: listed.error };
      }
      let order;
      if (messages.some((m) => Array.isArray(m.images) && m.images.length)) {
        // Los GPT-OSS no ven imágenes: con una captura en la conversación se usa un modelo de visión.
        const vision = openai.pickGroqVisionModel(lastGroqIds);
        if (!vision) return { ok: false, error: tr('main.groqNoVision') };
        order = [vision];
      } else {
        order = [...new Set([settings.groqModel, ...GROQ_IDS])];
      }
      // Búsqueda web de Groq: se obliga a buscar (tool_choice "required") salvo en mensajes muy cortos como
      // "hola", donde se deja que el modelo decida. Si el modelo no acepta la herramienta, se pregunta sin ella.
      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
      const search = settings.webSearch
        ? { tools: [{ type: 'browser_search' }], toolChoice: openai.needsSearch(lastUser?.content) ? 'required' : 'auto' }
        : {};
      let res = null;
      for (const model of order) {
        const withTools = openai.supportsBrowserSearch(model) ? search : {};
        res = await chatWithKey(groqSettings(model), chat, { ...stream, ...withTools });
        if (withTools.tools && openai.isToolUnsupported(res) && !res.text) {
          res = await chatWithKey(groqSettings(model), chat, stream);
        }
        if (!openai.isBusy(res)) return res;
      }
      return res;
    }
    if (settings.authMode === 'apikey') {
      const blocked = apiKeyBlocked();
      if (blocked) return { ok: false, error: blocked };
      const chat = [{ role: 'system', content: instructions }, ...messages];
      let res = await openai.streamChat(settings, chat, stream);
      if (stream.effort && openai.isEffortUnsupported(res) && !res.text) {
        effortUnsupported.add(settings.model);
        res = await openai.streamChat(settings, chat, { ...stream, effort: '' });
      }
      return res;
    }
    if (!settings.planModel) {
      const listed = await listModels();
      if (!listed.ok) return { ok: false, error: listed.error };
    }
    const opts = { ...stream, effort: effortFor(settings.planModel) };
    let res = await openai.streamPlanResponse(planSettings(await auth.getAccessToken()), instructions, messages, opts);
    // Si el plan o el modelo no permiten la búsqueda web o el nivel de razonamiento, se reintenta sin ello
    // y no se vuelve a pedir (como mucho dos reintentos: uno por cada cosa).
    for (let attempt = 0; attempt < 2 && !res.ok && !res.text; attempt++) {
      if (opts.effort && openai.isEffortUnsupported(res)) {
        effortUnsupported.add(settings.planModel);
        opts.effort = '';
      } else if (opts.webSearch && openai.isToolUnsupported(res)) {
        webSearchUnsupported = true;
        opts.webSearch = false;
      } else {
        break;
      }
      res = await openai.streamPlanResponse(planSettings(await auth.getAccessToken()), instructions, messages, opts);
    }
    // Un 401 antes de empezar suele ser un token caducado: renueva una vez y reintenta.
    if (!res.ok && res.status === 401 && !res.text) {
      res = await openai.streamPlanResponse(
        planSettings(await auth.getAccessToken({ forceRefresh: true })),
        instructions,
        messages,
        opts,
      );
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    activeRequests.delete(requestId);
    bubble?.setThinking(activeRequests.size > 0);
  }
}

// ---------- Capturas e imágenes ----------

let images = null;
let memory = null;

function pushMemory() {
  if (win && !win.isDestroyed()) win.webContents.send('memory:changed', memory.list());
}

/**
 * El personaje del chat (`key`) o, sin él, el que se ve en la cabecera («Arky Shadowheart»; '' sin datos del
 * juego): va con cada recuerdo.
 */
function memoryChar(key = '') {
  return settings.useGameContext && contextWatcher ? contextWatcher.nameOf(String(key || '')) : '';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Foto de la ventana de WoW (sin Arky encima). Si no la encuentra, de la pantalla con Arky oculto. */
async function captureWow() {
  const sources = await desktopCapturer.getSources({
    types: ['window'],
    thumbnailSize: { width: 2560, height: 1600 },
    fetchWindowIcons: false,
  });
  const wowSrc =
    sources.find((s) => /^World of Warcraft$/i.test(s.name)) || sources.find((s) => /World of Warcraft/i.test(s.name));
  if (wowSrc && !wowSrc.thumbnail.isEmpty()) return images.save(wowSrc.thumbnail);

  // Plan B: la pantalla donde está Arky, ocultándolo un momento para que no salga en la foto.
  const display = screen.getDisplayMatching(win.getBounds());
  const wasVisible = win.isVisible();
  if (wasVisible) win.hide();
  await sleep(250);
  try {
    const screens = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: Math.round(display.size.width * display.scaleFactor),
        height: Math.round(display.size.height * display.scaleFactor),
      },
    });
    const src = screens.find((s) => s.display_id === String(display.id)) || screens[0];
    if (!src || src.thumbnail.isEmpty()) throw new Error(tr('main.captureFailed'));
    return images.save(src.thumbnail);
  } finally {
    if (wasVisible) showOverlay();
  }
}

/**
 * Cambia los ids de imagen de los mensajes por la imagen en sí (data URL), solo en los últimos
 * MAX_IMAGE_MESSAGES mensajes con imágenes (las anteriores no se reenvían para gastar menos).
 */
const MAX_IMAGE_MESSAGES = 3;
function resolveImages(messages) {
  let budget = MAX_IMAGE_MESSAGES;
  const out = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const ids = Array.isArray(m.images) ? m.images.slice(0, 4) : [];
    if (m.role !== 'user' || !ids.length) {
      out.unshift({ role: m.role, content: m.content });
      continue;
    }
    if (budget <= 0) {
      out.unshift({ role: m.role, content: `${m.content}\n\n(Aquí había una captura de pantalla que ya no se reenvía.)` });
      continue;
    }
    budget--;
    const urls = ids.map((id) => images.dataUrl(id)).filter(Boolean);
    const note = urls.length < ids.length ? '\n\n(Alguna captura ya no está disponible.)' : '';
    out.unshift({ role: m.role, content: m.content + note, ...(urls.length ? { images: urls } : {}) });
  }
  return out;
}

// ---------- IPC ----------

function registerIpc() {
  ipcMain.handle('settings:get', () => publicSettings());

  ipcMain.handle('settings:save', (_e, patch) => {
    const warnings = [];
    if (AUTH_MODES.includes(patch.authMode)) settings.authMode = patch.authMode;
    if (typeof patch.planModel === 'string' && patch.planModel.trim()) settings.planModel = patch.planModel.trim();
    // Base URL antes que la clave: la clave se guarda para el sitio de la Base URL con la que se escribe.
    if (typeof patch.baseUrl === 'string' && patch.baseUrl.trim() && patch.baseUrl.trim() !== settings.baseUrl) {
      const next = patch.baseUrl.trim();
      if (openai.isSafeBaseUrl(next)) settings.baseUrl = next;
      else warnings.push(tr('main.baseUrlInsecure'));
    }
    let keySaved = false;
    if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
      const key = patch.apiKey.trim();
      // Una clave de Groq (gsk_…) pegada en el campo de OpenAI: se guarda como clave de Groq.
      if (openai.isGroqKey(key) && !/groq\.com/i.test(settings.baseUrl)) {
        patch.groqKey = key;
        settings.authMode = 'groq';
      } else {
        settings.apiKey = key;
        keySaved = true;
      }
    }
    if (patch.clearKey) settings.apiKey = '';
    const keyHost = openai.baseUrlHost(settings.baseUrl);
    if (keySaved) {
      settings.apiKeyHost = keyHost;
    } else if (settings.apiKey && settings.apiKeyHost !== keyHost) {
      // Otra Base URL con la clave de antes: no se le manda a un servidor para el que no se escribió.
      settings.apiKey = '';
      warnings.push(tr('main.keyClearedNewHost', { host: keyHost }));
    }
    if (!settings.apiKey) settings.apiKeyHost = '';
    if (typeof patch.groqKey === 'string' && patch.groqKey.trim()) settings.groqKey = patch.groqKey.trim();
    if (patch.clearGroqKey) settings.groqKey = '';
    if (GROQ_IDS.includes(patch.groqModel)) settings.groqModel = patch.groqModel;
    if (typeof patch.model === 'string' && patch.model.trim()) settings.model = patch.model.trim();
    if (patch.clearTrustedSites) settings.trustedSites = [];
    if (typeof patch.hideOnBlur === 'boolean') settings.hideOnBlur = patch.hideOnBlur;
    if (typeof patch.useGameContext === 'boolean') settings.useGameContext = patch.useGameContext;
    if (typeof patch.onboarded === 'boolean') settings.onboarded = patch.onboarded;
    if (typeof patch.useAi === 'boolean') settings.useAi = patch.useAi;
    if (typeof patch.openAtLogin === 'boolean') setOpenAtLogin(patch.openAtLogin);
    if (typeof patch.reasoningEffort === 'string' && ['', ...EFFORTS].includes(patch.reasoningEffort)) {
      settings.reasoningEffort = patch.reasoningEffort;
    }
    if (typeof patch.webSearch === 'boolean') {
      settings.webSearch = patch.webSearch;
      webSearchUnsupported = false;
    }
    if (typeof patch.bubble === 'boolean') settings.bubble = patch.bubble;
    if (typeof patch.bubbleAlways === 'boolean') settings.bubbleAlways = patch.bubbleAlways;
    if (typeof patch.reduceMotion === 'boolean') settings.reduceMotion = patch.reduceMotion;
    if (SKINS.includes(patch.skin)) settings.skin = patch.skin;
    if (MASCOTS.includes(patch.mascot)) settings.mascot = patch.mascot;
    if (patch.mascotStyle === 'auto' || SKINS.includes(patch.mascotStyle)) settings.mascotStyle = patch.mascotStyle;
    if (typeof patch.opacity === 'number' && Number.isFinite(patch.opacity)) {
      settings.opacity = Math.round(Math.min(100, Math.max(60, patch.opacity)));
      if (win && win.isFocused()) win.setOpacity(focusedOpacity());
    }
    if (['auto', 'es', 'en'].includes(patch.language) && patch.language !== settings.language) {
      settings.language = patch.language;
      applyLang();
    }
    if (typeof patch.planModel === 'string' && patch.planModel.trim() !== settings.planModel) {
      webSearchUnsupported = false; // otro modelo puede permitirla
    }
    const prevVersion = settings.profile.gameVersion;
    if (patch.profile && typeof patch.profile === 'object') {
      for (const k of Object.keys(DEFAULT_SETTINGS.profile)) {
        if (typeof patch.profile[k] === 'string') settings.profile[k] = patch.profile[k].slice(0, 80);
      }
    }
    // La carpeta de WoW y la versión del juego van juntas: una carpeta nueva pone a juego la versión y, al elegir otra
    // versión, se pasa a su carpeta (_retail_…) si está en este PC. Vacía no cuenta: se queda la que había.
    const wantPath = typeof patch.wowPath === 'string' ? patch.wowPath.trim() : '';
    const version = settings.profile.gameVersion;
    if (wantPath && wantPath !== settings.wowPath) {
      // Si escribe la carpeta "World of Warcraft" o la de AddOns, se corrige a la de la versión (_forever_…).
      setWowPath(wow.normalizeWowPath(wantPath, version) || wantPath);
      wowPathChanged();
    } else if (version !== prevVersion) {
      const dir = wow.dirForVersion(settings.wowPath, version) || wow.dirForVersion(wow.detectWowPath(version), version);
      if (dir && dir !== settings.wowPath) {
        setWowPath(dir);
        wowPathChanged();
      }
    }
    if (typeof patch.hotkey === 'string' && patch.hotkey.trim() && patch.hotkey.trim() !== settings.hotkey) {
      const next = patch.hotkey.trim();
      const prev = settings.hotkey;
      if (registerHotkey(next)) {
        settings.hotkey = next;
      } else {
        registerHotkey(prev);
        warnings.push(tr('main.hotkeyBusy', { next, prev }));
      }
    }
    persistSettings();
    bubble?.update();
    bubble?.refresh();
    videoMini?.refresh();
    return { settings: publicSettings(), warnings };
  });

  ipcMain.handle('auth:signin', async (_e, opts) => {
    try {
      await auth.signIn({ forceConsent: Boolean(opts && opts.forceConsent) });
      showOverlay(); // vuelve a Arky después del navegador
      return { ok: true, settings: publicSettings() };
    } catch (err) {
      showOverlay();
      return { ok: false, error: err.message, settings: publicSettings() };
    }
  });

  ipcMain.handle('auth:signout', async () => {
    const { revoked } = await auth.signOut();
    return { ok: true, revoked, settings: publicSettings() };
  });

  ipcMain.handle('context:get', () => contextState());
  ipcMain.handle('context:refresh', () => {
    contextWatcher?.refresh();
    return contextState();
  });
  // Cambiar de personaje en la cabecera ('' = volver al último con el que se jugó).
  ipcMain.handle('context:select', (_e, key) => {
    contextWatcher?.select(String(key || ''));
    return contextState();
  });
  // De qué personaje es cada chat de antes de que los chats fueran por personaje (ver characters.cjs).
  ipcMain.handle('chats:assign', (_e, items) => (contextWatcher ? contextWatcher.assignChats(items) : null));
  ipcMain.handle('addon:install', async () => {
    try {
      // Si es la primera vez, el juego no lo ve hasta que se vuelva a abrir (con /reload no basta).
      const fresh = !wow.addonStatus(settings.wowPath, addonSourceDir()).installedVersion;
      // En todas las versiones del juego que haya (WoW Forever, Retail…).
      const { version, games } = wow.installAddonInGames(settings.wowPath, addonSourceDir());
      const wowRunning = await wow.isWowRunning();
      return { ok: true, version, games, fresh, wowRunning, state: contextState() };
    } catch (err) {
      return { ok: false, error: err.message, state: contextState() };
    }
  });
  // Elegir la carpeta de WoW con el explorador (vale la de "World of Warcraft" o cualquiera de dentro).
  ipcMain.handle('wow:pickFolder', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: tr('main.pickWowTitle'),
      defaultPath: settings.wowPath || undefined,
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true, state: contextState() };
    // La raíz entra en la carpeta de la versión de Ajustes (con Retail elegido, en _retail_).
    const dir = wow.normalizeWowPath(res.filePaths[0], settings.profile.gameVersion);
    if (!dir) return { ok: false, error: tr('main.notWowFolder'), state: contextState() };
    setWowPath(dir);
    persistSettings();
    wowPathChanged();
    // La versión del juego puede haber cambiado con la carpeta: la interfaz se entera.
    if (win && !win.isDestroyed()) win.webContents.send('settings:changed', publicSettings());
    return { ok: true, state: contextState() };
  });
  ipcMain.handle('wow:detect', () => {
    if (ensureWowPath()) wowPathChanged();
    return contextState();
  });
  ipcMain.handle('wow:running', () => wow.isWowRunning());
  // Los addons recomendados de la versión del juego del personaje que se ve (los de Forever no son los de Retail).
  ipcMain.handle('addons:check', () => wow.recommendedAddons(contextWatcher?.gameOf()?.dir || settings.wowPath));
  ipcMain.handle('openmap:info', () => openMap.info());

  const imageResult = async (fn) => {
    try {
      return { ok: true, image: await fn() };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  };
  ipcMain.handle('image:captureWow', () => imageResult(captureWow));
  ipcMain.handle('image:fromData', (_e, dataUrl) => imageResult(() => images.saveDataUrl(dataUrl)));
  // Copiar un comando /way al portapapeles para pegarlo en el chat de WoW (solo comandos /way cortos).
  ipcMain.handle('clipboard:way', (_e, text) => {
    const t = String(text || '').trim();
    if (!/^\/way\s/i.test(t) || t.length > 300 || /[\r\n]/.test(t)) return false;
    clipboard.writeText(t);
    return true;
  });
  ipcMain.handle('image:get', (_e, id) => (images ? images.dataUrl(id) : null));
  ipcMain.handle('image:pick', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: tr('main.pickImageTitle'),
      properties: ['openFile'],
      filters: [{ name: tr('main.imagesFilter'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }],
    });
    if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
    return imageResult(() => images.saveFile(res.filePaths[0]));
  });

  // El GIF del repaso del día (src/ReplayGif.tsx): «Guardar como» (en Imágenes, o donde se guardó el último) y, después,
  // enseñarlo en su carpeta (solo los que se acaban de guardar).
  const savedGifs = new Set();
  let gifDir = '';
  ipcMain.handle('gif:save', async (_e, bytes, name) => {
    if (!(bytes instanceof Uint8Array) || bytes.length < 16 || bytes.length > 512 * 1024 * 1024) return { ok: false, error: 'bad gif' };
    if (Buffer.from(bytes.subarray(0, 6)).toString('latin1') !== 'GIF89a') return { ok: false, error: 'bad gif' };
    let file = path.basename(String(name || '')).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 120) || 'Arky.gif';
    if (!/\.gif$/i.test(file)) file += '.gif';
    const res = await dialog.showSaveDialog(win, {
      title: tr('main.saveGifTitle'),
      defaultPath: path.join(gifDir || app.getPath('pictures'), file),
      filters: [{ name: tr('main.gifFilter'), extensions: ['gif'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    try {
      await fs.promises.writeFile(res.filePath, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    } catch (err) {
      return { ok: false, error: err.message };
    }
    gifDir = path.dirname(res.filePath);
    savedGifs.add(res.filePath);
    return { ok: true, path: res.filePath };
  });
  ipcMain.handle('gif:show', (_e, p) => {
    if (typeof p === 'string' && savedGifs.has(p)) shell.showItemInFolder(p);
  });

  // Memoria entre chats (sección Memoria de Ajustes).
  const memoryChanged = () => {
    pushMemory();
    return memory.list();
  };
  ipcMain.handle('memory:list', () => memory.list());
  ipcMain.handle('memory:add', (_e, text) => {
    memory.add(String(text || ''), 'user', memoryChar());
    return memoryChanged();
  });
  ipcMain.handle('memory:update', (_e, id, text) => {
    memory.update(String(id), String(text || ''));
    return memoryChanged();
  });
  ipcMain.handle('memory:remove', (_e, id) => {
    memory.remove(String(id));
    return memoryChanged();
  });
  ipcMain.handle('memory:clear', () => {
    memory.clear();
    return memoryChanged();
  });

  ipcMain.handle('models:list', () => listModels());
  ipcMain.handle('chat:send', async (e, payload) => {
    const res = await sendChat(e.sender, payload);
    // Respuesta lista con Arky oculto: aviso ("¡Hey!" y punto) en el botón flotante. Solo si salió
    // bien: un error o una respuesta cancelada no son motivo para llamar al jugador.
    const answered = res && res.ok && !res.aborted && typeof res.text === 'string' && res.text.trim();
    if (answered && win && !win.isVisible()) bubble?.setUnread(true);
    return res;
  });
  ipcMain.on('chat:abort', (_e, requestId) => activeRequests.get(requestId)?.abort());
  ipcMain.on('overlay:hide', hideOverlay);
  // Botón de la barra: maximizar o volver al tamaño de antes (como al arrastrar la ventana maximizada).
  ipcMain.handle('overlay:isMaximized', () => isFilled());
  ipcMain.handle('overlay:toggleMaximize', () => toggleMaximize());
  // Enlace que hay que usar con Arky a la vista (p. ej. "Conseguir clave": copiar la clave y pegarla
  // aquí). Arky sigue encima, así que si está maximizado se achica para que se vea el navegador.
  // Solo si el enlace llegó a abrirse (no si el jugador canceló la pregunta).
  ipcMain.handle('link:openBeside', async (_e, url) => {
    const opened = await links.open(String(url || ''));
    if (opened) restoreSize();
    return opened;
  });
  ipcMain.handle('overlay:sidebar', (_e, open) => setSidebar(Boolean(open)));
  ipcMain.handle('icons:items', (_e, ids) => (itemIcons && Array.isArray(ids) ? itemIcons.get(ids) : {}));
  // Mercado: la subasta entera de Auctionator (ver market.cjs). Se busca y se pagina aquí.
  const mk = () => (contextWatcher ? contextWatcher.market() : { m: null, db: null });
  ipcMain.handle('market:overview', () => market.overview(mk().m));
  ipcMain.handle('market:query', (_e, opts) => market.query(mk().m, opts && typeof opts === 'object' ? opts : {}));
  ipcMain.handle('market:rows', (_e, keys) => market.rows(mk().m, keys));
  ipcMain.handle('market:item', (_e, key) => {
    const { m, db } = mk();
    return market.item(m, db, wowIcons, String(key || ''));
  });
  ipcMain.handle('market:mine', (_e, opts) => {
    const { m, db } = mk();
    return m || db ? market.mine(m, db, wowIcons, opts && typeof opts === 'object' ? opts : {}) : null;
  });
  ipcMain.handle('items:tooltip', (_e, id, lang) => (itemIcons ? itemIcons.tooltip(id, lang) : null));
  ipcMain.handle('overlay:rightPanel', (_e, panel) => setRightPanel(String(panel || '')));
  // Vídeos minimizados junto al compañero (ver video-mini.cjs).
  ipcMain.handle('video:minimize', (_e, v) => Boolean(videoMini?.open(v)));
  ipcMain.handle('video:closeMini', () => videoMini?.close());
  ipcMain.handle('video:restoreMini', () => videoMini?.pull());
  ipcMain.handle('video:miniSlot', () => videoMini?.current() ?? null);

  // Versión nueva de Arky (updates.cjs): la versión y el aviso de la barra de arriba. canCheck: se puede buscar
  // (en desarrollo, sin empaquetar, no).
  ipcMain.handle('update:get', () => ({
    state: updates?.getState() ?? { status: 'none' },
    current: app.getVersion(),
    updated: startUpdated,
    canCheck: Boolean(updates),
  }));
  ipcMain.handle('update:check', () => updates?.check() ?? { status: 'none' });
  ipcMain.handle('update:install', () => updates?.install() ?? { ok: false });
}

// ---------- Versiones nuevas ----------

let updates = null;

/** Mira en GitHub si hay una versión nueva (ver updates.cjs). Solo la app empaquetada; en desarrollo, con
 *  ARKY_FAKE_UPDATE=<versión> finge que la hay, para ver el aviso sin publicar nada. */
function startUpdates() {
  const fake = isDev ? process.env.ARKY_FAKE_UPDATE : '';
  if (!app.isPackaged && !fake) return;
  updates = createUpdates({
    updater: fake ? fakeUpdater(fake) : require('electron-updater').autoUpdater,
    portable: Boolean(portableDir),
    onState: (state) => {
      if (win && !win.isDestroyed()) win.webContents.send('update:state', state);
    },
    openUrl: (url) => shell.openExternal(url),
  });
  if (fake) void updates.check();
  else updates.start();
}

// ---------- Arranque ----------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showOverlay);

  // El mismo id que el instalador pone en los accesos directos (appId de package.json): así Windows
  // agrupa bien la app, y el registro de "abrir con Windows" usa este nombre (el desinstalador lo borra).
  if (process.platform === 'win32') app.setAppUserModelId('com.arky.ai');

  app.whenReady().then(() => {
    loadSettings();
    moveOldLoginItem();
    auth = createChatGPTAuth({
      load: loadAuthState,
      save: saveAuthState,
      openBrowser: (url) => shell.openExternal(url),
    });
    ensureWowPath();
    autoUpdateAddon();
    // YouTube rechaza los vídeos incrustados sin cabecera Referer ("Error 153"), y la interfaz se carga
    // desde un archivo local, que no la envía. Se añade solo para el reproductor de YouTube, con un
    // dominio reservado (.invalid) que no pertenece a nadie.
    session.defaultSession.webRequest.onBeforeSendHeaders(
      { urls: ['https://www.youtube-nocookie.com/*'] },
      (details, callback) => {
        const headers = { ...details.requestHeaders };
        if (!headers.Referer && !headers.referer) headers.Referer = 'https://arky-ai.invalid/';
        callback({ requestHeaders: headers });
      },
    );
    protocol.handle(
      'arky-icon',
      iconProtocolHandler(createIconStore({ dir: path.join(app.getPath('userData'), 'icons') })),
    );
    protocol.handle('arkytex', gameTextures.handler);
    protocol.handle('arkymap', openMap.handler);
    memory = createMemoryStore({ file: path.join(app.getPath('userData'), 'memory.json') });
    images = createImageStore({ dir: path.join(app.getPath('userData'), 'images') });
    images.prune(30);
    itemIcons = createItemIconCache({ file: path.join(app.getPath('userData'), 'item-icons.json') });
    contextWatcher = wow.createContextWatcher({
      getWowPath: () => settings.wowPath,
      onChange: pushContext,
    });
    registerIpc();
    createWindow();
    startUpdates();
    refreshGameTextures(2500);
    contextWatcher.start();
    watchAddonStatus();
    applyLang();
    createTray();
    bubble = createBubble({
      getSettings: () => settings,
      save: (patch) => {
        Object.assign(settings, patch);
        persistSettings();
      },
      isOverlayVisible: () => Boolean(win && !win.isDestroyed() && win.isVisible()),
      onClick: toggleOverlay,
      tr,
      hotkey: () => settings.hotkey,
      // El compañero del botón se viste con la opción y el estilo de mascota de Ajustes (o el del tema).
      getLook: () => ({ style: settings.mascotStyle === 'auto' || !settings.mascotStyle ? shownSkin() : settings.mascotStyle, mascot: settings.mascot }),
      onMove: () => videoMini?.place(),
    });
    videoMini = createVideoMini({
      anchor: () => bubble.anchor(),
      onChange: (slot) => {
        if (win && !win.isDestroyed()) win.webContents.send('video:mini', slot);
      },
      // De vuelta al chat: se abre Arky y el vídeo sigue ahí donde iba.
      onRestore: (v) => {
        if (win && !win.isDestroyed()) win.webContents.send('video:restore', v);
        showOverlay();
      },
      tr,
      getSettings: () => settings,
      // El marco y los botones del mini reproductor, con el tema que se ve en la interfaz.
      getSkin: shownSkin,
      save: (patch) => {
        Object.assign(settings, patch);
        persistSettings();
      },
      openLink: (url) => void links.open(url),
    });
    bubble.start();
    if (!registerHotkey(settings.hotkey) && settings.hotkey !== DEFAULT_SETTINGS.hotkey) {
      // Si el atajo guardado ya no funciona, intenta con el de por defecto.
      if (registerHotkey(DEFAULT_SETTINGS.hotkey)) settings.hotkey = DEFAULT_SETTINGS.hotkey;
    }
  });

  app.on('before-quit', () => {
    app.isQuitting = true;
  });
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    contextWatcher?.stop();
    bubble?.stop();
    videoMini?.close();
  });
  // Es una app de bandeja: no salir al cerrar la ventana.
  app.on('window-all-closed', () => {});
}
