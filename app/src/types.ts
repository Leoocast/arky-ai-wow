import type { LangSetting } from './i18n';

export interface Profile {
  name: string;
  gameVersion: string;
  className: string;
  race: string;
  faction: string;
  level: string;
  zone: string;
}

/** 'chatgpt' = plan de ChatGPT; 'groq' = clave gratis de Groq; 'apikey' = clave de API (avanzado). */
export type AuthMode = 'chatgpt' | 'groq' | 'apikey';

/** Cuánto piensa el modelo antes de responder. */
export type Effort = 'low' | 'medium' | 'high';

/** Tema de la interfaz: 'default' = el de siempre; 'moderno' y 'clasico' = menús de WoW (metal oscuro con filo dorado, o piedra gris). */
export type Skin = 'default' | 'moderno' | 'clasico' | 'juego';
export const SKINS: Skin[] = ['default', 'moderno', 'clasico', 'juego'];

/** Cómo se ve la mascota, aparte del tema: la de siempre, vestida con el tema, un botón sin cara u oculta en el chat. */
export type Mascot = 'original' | 'tema' | 'boton' | 'oculta';
export const MASCOTS: Mascot[] = ['original', 'tema', 'boton', 'oculta'];
/** Estilo de la mascota vestida o del botón, aparte del tema de la interfaz: 'auto' = el del tema. */
export type MascotStyle = 'auto' | Skin;

export interface Account {
  signedIn: boolean;
  email: string;
  name: string;
  planUsage: boolean;
  signingIn: boolean;
}

export interface PublicSettings {
  authMode: AuthMode;
  planModel: string;
  baseUrl: string;
  model: string;
  /** Modelo de Groq: 'openai/gpt-oss-120b' o 'openai/gpt-oss-20b' (los dos pueden buscar en internet). */
  groqModel: string;
  hotkey: string;
  hideOnBlur: boolean;
  sidebarOpen: boolean;
  rightPanel: RightPanel;
  webSearch: boolean;
  /** Idioma de la interfaz: 'auto' = el del cliente de WoW (o el del sistema). */
  language: LangSetting;
  /** Opacidad de la ventana con el foco (60–100). */
  opacity: number;
  /** Botón flotante sobre el juego para abrir Arky con un clic. */
  bubble: boolean;
  /** El botón flotante se ve siempre (con Arky oculto), aunque el juego no esté abierto. */
  bubbleAlways: boolean;
  /** Sin animaciones ni transiciones. */
  reduceMotion: boolean;
  /** Tema de la interfaz (solo cambia el aspecto, no dónde está cada cosa). */
  skin: Skin;
  /** Cómo se ve la mascota (en el chat y en el botón flotante). */
  mascot: Mascot;
  /** Con qué estilo se viste (o de qué tema es el botón), aparte del tema de la interfaz. */
  mascotStyle: MascotStyle;
  /** Hay texturas del juego en este PC (el tema «juego» solo se ofrece entonces). */
  gameTextures?: boolean;
  /** Sitios cuyos enlaces se abren sin preguntar (sin "www."). */
  trustedSites: string[];
  reasoningEffort: Effort;
  /** Niveles que admite el modelo actual; [] = ninguno; null = no se sabe (se intenta y, si falla, se quita). */
  effortSupport: string[] | null;
  /** Ya pasó por la bienvenida del primer arranque. */
  onboarded: boolean;
  /**
   * Con la IA (el chat). Sin ella, la app va sin cuenta: Diario y Misiones en pestañas y el Mercado, sin chat
   * ni barra derecha. Sin valor (un proceso principal anterior al ajuste) cuenta como con IA.
   */
  useAi?: boolean;
  /** Se puede abrir con Windows (solo en la app instalada, no en desarrollo). */
  canOpenAtLogin: boolean;
  /** Se abre sola al iniciar Windows (en segundo plano). */
  openAtLogin: boolean;
  profile: Profile;
  hasKey: boolean;
  keyHint: string;
  hasGroqKey: boolean;
  groqKeyHint: string;
  account: Account;
  /** Hay forma de hablar con la IA (sesión con plan o clave de API en modo avanzado). */
  ready: boolean;
  hotkeyActive: boolean;
}

export interface SettingsPatch {
  authMode?: AuthMode;
  planModel?: string;
  apiKey?: string;
  clearKey?: boolean;
  groqKey?: string;
  clearGroqKey?: boolean;
  groqModel?: string;
  baseUrl?: string;
  model?: string;
  hotkey?: string;
  hideOnBlur?: boolean;
  wowPath?: string;
  useGameContext?: boolean;
  webSearch?: boolean;
  language?: LangSetting;
  opacity?: number;
  bubble?: boolean;
  bubbleAlways?: boolean;
  reduceMotion?: boolean;
  skin?: Skin;
  mascot?: Mascot;
  mascotStyle?: MascotStyle;
  /** Olvida los sitios de confianza: sus enlaces vuelven a preguntar antes de abrirse. */
  clearTrustedSites?: boolean;
  reasoningEffort?: Effort;
  onboarded?: boolean;
  useAi?: boolean;
  openAtLogin?: boolean;
  profile?: Partial<Profile>;
}

export interface AddonInstallResult {
  ok: boolean;
  version?: string;
  /** Las versiones del juego donde quedó instalado («WoW Forever», «Retail»…). */
  games?: string[];
  /** No estaba instalado: el juego no lo carga hasta que se vuelva a abrir. */
  fresh?: boolean;
  /** WoW estaba abierto al instalar. */
  wowRunning?: boolean;
  error?: string;
  state: ContextState;
}

export interface ModelOption {
  id: string;
  label: string;
}

/** Lo que la IA guardó u olvidó en la memoria con esta respuesta. */
export interface MemoryChange {
  saved: string[];
  forgotten: string[];
}

export interface MemoryItem {
  id: string;
  text: string;
  /** 'user' = escrito a mano en Ajustes; 'ai' = guardado desde el chat. */
  source: 'user' | 'ai';
  /** El personaje con el que se guardó («Arky Shadowheart»); no está en los anteriores a esto o sin datos del juego. */
  char?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface ChatResult {
  ok: boolean;
  text?: string;
  error?: string;
  aborted?: boolean;
  memory?: MemoryChange;
}

export interface ApiMessage {
  role: 'user' | 'assistant';
  content: string;
  /** Ids de imágenes adjuntas (el proceso principal las convierte en la imagen real). */
  images?: string[];
}

export interface ImageInfo {
  id: string;
  thumb: string;
  width: number;
  height: number;
}

export type ImageResult = { ok: true; image: ImageInfo } | { ok: false; error?: string; canceled?: boolean };

/** Misión u objeto del juego adjuntado a una pregunta. */
export interface Attachment {
  kind: 'quest' | 'item' | 'equipment' | 'profession' | 'image';
  key: string;
  label: string;
  quality?: number | null;
  /** Icono de WoW para mostrarlo en la etiqueta. */
  icon?: string | null;
  /** Solo imágenes: id en disco (proceso principal) y miniatura para el chat. */
  imageId?: string;
  thumb?: string;
  /** Texto que se manda a la IA. */
  detail: string;
}

export interface ChatMessage extends ApiMessage {
  id: string;
  pending?: boolean;
  error?: string;
  /** 'searching' mientras el modelo busca en la web. */
  status?: string;
  attachments?: Attachment[];
  /** Solo respuestas de Arky: recuerdos guardados u olvidados. */
  memory?: MemoryChange;
}

export type RightPanel = '' | 'quests' | 'items' | 'equipment' | 'professions' | 'huellas';

/** Huellas (addon 1.0.4): cómo te moviste un día, en metros. */
export interface HuellasMeters {
  pie: number;
  montura: number;
  vuelo: number;
  nado: number;
  fantasma: number;
}

/** Un sitio del día, en el orden en que lo pisaste. */
export interface HuellasStop {
  /** Segundos desde las 0:00. */
  t: number;
  place: string;
  zone: string;
  /** 'v' llegaste volando, 'm' mazmorra. */
  via: '' | 'v' | 'm';
  died: boolean;
  /** Primera vez que lo pisas (desde que tienes el addon y sin contar lo explorado antes). */
  first: boolean;
  /** Quién o qué te mató aquí (addon 1.0.6), si se supo. */
  causes?: DeathCause[];
}

/** Quién o qué te mató (addon 1.0.6): el golpe final del resumen de muerte del juego. */
export interface DeathCause {
  /** El mob o el jugador ('' si fue el entorno: una caída, ahogarte...). */
  name: string;
  /** El ataque o hechizo ('' si fue cuerpo a cuerpo). */
  spell: string;
  /** Lo que quitó el golpe final. */
  amount: number;
  /** Si te mató el entorno: FALLING, DROWNING, FATIGUE, FIRE, LAVA o SLIME; si no, ''. */
  env: string;
}

/** Dónde moriste (addon 1.0.4): el segundo del día, el sitio en unidades del mundo y quién te mató (1.0.6). */
export interface HuellasGrave {
  t: number;
  x: number;
  y: number;
  by?: DeathCause;
}

export interface HuellasDay {
  /** AAAA-MM-DD (fecha del PC). */
  date: string;
  /** Sesiones: [inicio, fin] en segundos desde las 0:00. */
  sessions: [number, number][];
  /** Segundos jugados. */
  played: number;
  m: HuellasMeters;
  total: number;
  jumps: number;
  falls: number;
  /** Segundos quieto y AFK. */
  still: number;
  afk: number;
  levels: [number, number];
  xp: number;
  quests: number;
  mobs: number;
  deaths: number;
  /** Cobre. */
  goldIn: number;
  goldOut: number;
  items: number;
  fish: number;
  route: HuellasStop[];
  firsts: string[];
  flights: [string, string][];
  /** Mazmorras: segundos dentro y metros (estimados). */
  dungeons: { name: string; secs: number; meters: number }[];
  /** Dónde cerraste sesión descansando (posada o capital). */
  slept: string | null;
  /** La traza (addon 1.0.4): por donde fuiste, tal como la guarda el addon (src/trail.ts la lee). Vacía antes. */
  trail?: string[];
  /**
   * La hora del recorrido (addon 1.0.6), tal como la guarda el addon (src/replay.ts la lee): marcas de 11 caracteres
   * (la línea de la traza, dónde estabas y el segundo del día). Vacía antes: el repaso estima las horas.
   */
  trailTimes?: string;
  /** Dónde moriste (addon 1.0.4): el segundo del día y el sitio en unidades del mundo (en mazmorras no hay). */
  deathsAt?: HuellasGrave[];
  /** Los mobs que mataste (addon 1.0.4), tal como los guarda el addon (src/trail.ts, decodeKills), y sus nombres. */
  kills?: string;
  killNames?: string[];
  /** Las peleas contra jugadores de ese día, de Spy si está instalado (x, y: null si no se sabe dónde cae su zona). */
  pvp?: PvpFight[];
  /** Las misiones entregadas (addon 1.0.8). */
  turnIns?: HuellasTurnIn[];
  /** Lo recogido de filones, hierbas, mobs desollados y pescando (addon 1.0.8). */
  gathers?: HuellasGather[];
  /** Las subidas de las profesiones y lo fabricado (addon 1.0.8). */
  trade?: HuellasTrade[];
}

/** El segundo del día y dónde estabas (unidades del mundo; 0 y 0 si no se sabe, en una mazmorra). Addon 1.0.8. */
interface HuellasAt {
  t: number;
  x: number;
  y: number;
}

/** Una misión entregada: su nombre ('' si no se supo), la experiencia y el cobre que dio, y su id (0 si no se supo). */
export interface HuellasTurnIn extends HuellasAt {
  name: string;
  xp: number;
  money: number;
  id: number;
}

export type GatherKind = 'mine' | 'herb' | 'skin' | 'fish';

/** Lo recogido de una vez: de dónde (el filón, la hierba o el mob; '' pescando) y los objetos (id 0 si no se supo). */
export interface HuellasGather extends HuellasAt {
  kind: GatherKind;
  from: string;
  items: { id: number; name: string; n: number }[];
}

/** Una profesión que sube (con su icono, si se conoce) o algo fabricado. */
export type HuellasTrade = HuellasAt &
  ({ kind: 'skill'; name: string; rank: number; icon: string | null } | { kind: 'craft'; id: number; name: string; n: number });

/** Una pelea contra un jugador (de Spy): W ganaste, L perdiste, P probablemente ganaste. */
export interface PvpFight {
  t: number;
  name: string;
  result: 'W' | 'L' | 'P';
  how: string;
  cls: string;
  level: number;
  guild: string;
  x: number | null;
  y: number | null;
}

/** Cómo está cortado el mapa de OpenMap (electron/openmap.cjs). Coordenadas en píxeles del mapa de Azeroth. */
export interface OpenMapInfo {
  version: string;
  /** Píxeles de tesela por unidad del mundo, lado de la tesela y lo que avanza cada una (en px de tesela). */
  px: number;
  size: number;
  step: number;
  /** Las teselas que hay (columna, fila). */
  tiles: [number, number][];
  /** El mapa de Azeroth de debajo: 4 x 3 teselas de 256 unidades (1002 x 668 de mapa). */
  world: { cols: number; rows: number; tile: number; width: number; height: number } | null;
  /** ¿Se pueden leer los archivos del juego? (para el minimapa y las capitales) */
  game?: boolean;
  /** Los cuadros del minimapa que hay en cada continente (x * 64 + y). */
  minimap?: Record<string, number[]> | null;
  /** Dónde caen continentes y capitales (addon 1.0.4); null si aún no se ha hecho /reload con él. */
  frame?: MapFrame | null;
  /** Las capitales que OpenMap recorta a su forma (las demás, en redondo). */
  cityMasks?: number[];
  /**
   * Retail (OpenMap para Retail, addon 1.0.10): el mapa se arma con los archivos del juego (electron/openmap-retail.cjs).
   * worldSize: el tamaño del mapa de Azeroth en unidades del mundo (3840 x 2560; en WoW Forever, 1002 x 668).
   * maps: los continentes, zonas y ciudades que van encima, en el orden en que se pintan; vacío si el addon aún no
   * guardó su arte (hace falta /reload con la 1.0.10).
   */
  client?: 'retail';
  worldSize?: [number, number] | null;
  maps?: RetailMap[];
}

/** Un mapa de Retail para el Diario: su sitio en unidades del mundo y el tamaño de su arte. */
export interface RetailMap {
  id: number;
  /** 'c' un continente, 'z' una zona, 'city' una ciudad. */
  kind: 'c' | 'z' | 'city';
  rect: [number, number, number, number];
  art: [number, number];
  /** El nivel más fino al que se pide (el arte muy grande no se arma a su tamaño entero). */
  minLevel: number;
}

/** Un continente: sus esquinas en yardas (arriba a la izquierda y abajo a la derecha) y su sitio en el mapa (0..1). */
export interface MapContinent {
  cont: number;
  mapID: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  rect: [number, number, number, number];
}

/** Una capital: su sitio en el mapa (0..1), el tamaño de su arte y de sus piezas, y los archivos de las piezas. */
export interface MapCity {
  mapID: number;
  rect: [number, number, number, number];
  art: [number, number];
  tile: [number, number];
  files: number[];
}

export interface MapFrame {
  world: [number, number];
  continents: MapContinent[];
  cities: MapCity[];
  /** Dónde cae cada zona (addon 1.0.4): [l, r, t, b] de 0 a 1. */
  zones?: Record<string, [number, number, number, number]>;
}

export interface HuellasSummary {
  /** Desde cuándo cuenta (segundos). */
  since: number | null;
  /** Del más antiguo al más reciente. */
  days: HuellasDay[];
  knownBefore: number;
  discovered: number;
}

export interface QuestDetail {
  id: number | null;
  title: string;
  level: number | null;
  zone: string;
  group: number;
  complete: boolean;
  failed: boolean;
  objectives: { text: string; done: boolean }[];
  /** Dónde se entrega (QuestieDB); null si no se sabe. */
  turnIn: TurnIn | null;
}

export interface TurnIn {
  kind: 'npc' | 'object';
  name: string;
  sub: string;
  zone: string;
  x: number | null;
  y: number | null;
  mapID: number | null;
  /** Comando listo para pegar en el chat de WoW, o '' si no hay coordenadas. */
  way: string;
}

/** Precios por unidad en cobre (addon 1.0.2): subasta según Auctionator y lo que paga un vendedor. */
export interface PriceFields {
  ah?: number;
  /** Días desde que Auctionator vio ese precio (0 = hoy). */
  ahDays?: number;
  vendor?: number;
  /** Ligado (addon 1.0.3): no se puede subastar. Solo en la mochila. */
  bound?: boolean;
  /** Cuánto más se saca con la pila en la subasta que en la tienda (cobre, ya sin el 5%); solo si compensa. */
  auctionGain?: number;
}

export interface ItemDetail extends GearFields, PriceFields {
  id: number | null;
  name: string;
  count: number;
  quality: number | null;
  /** Tipo traducido por el juego ("Consumible", "Arma"…); vacío con addons anteriores a la v0.1.2. */
  type: string;
  subType: string;
  classId: number | null;
}

/** Datos de equipo (addon 0.1.5): solo en objetos que se pueden equipar. */
export interface GearFields {
  /** Ranura del juego: INVTYPE_HEAD, INVTYPE_2HWEAPON… */
  equipLoc?: string;
  classId?: number | null;
  subclassId?: number;
  ilvl?: number;
  reqLevel?: number;
  /** Estadísticas por clave (STAMINA, INTELLECT…); los nombres están en PlayerStats.labels. */
  stats?: Record<string, number>;
}

export interface EquipmentDetail extends GearFields, PriceFields {
  id: number | null;
  slot: string;
  /** Ranura interna (HeadSlot, MainHandSlot…), igual en todos los idiomas. */
  slotKey?: string;
  name: string;
  quality: number | null;
}

/** Estadísticas del personaje (addon 0.1.5). primary: Fuerza, Agilidad, Aguante, Intelecto, Espíritu. */
export interface PlayerStats {
  primary: (number | null)[];
  primaryNames: string[];
  armor: number | null;
  attackPower: number | null;
  rangedAttackPower: number | null;
  spellPower: number | null;
  healing: number | null;
  crit: number | null;
  spellCrit: number | null;
  dodge: number | null;
  health: number | null;
  mana: number | null;
  labels: Record<string, string>;
}

export interface GameCharacter {
  name: string;
  /** Apellido (WoW Forever, addon 1.0.5); vacío fuera de Forever o con addons antiguos. */
  surname?: string;
  realm: string;
  className: string;
  classFile: string;
  race: string;
  faction: string;
  level: number | string;
  /** Continente (Kalimdor, Reinos del Este…); vacío con addons antiguos. */
  continent?: string;
  zone: string;
  subzone: string;
  x: number | null;
  y: number | null;
  resting: boolean;
  instance: string;
  classIcon: string | null;
  portrait: string | null;
  /** Retrato nuevo (addon 1.0.6), recortado de los archivos del juego: ruta para arkymap://t/…, o null. */
  portraitArt?: string | null;
  /** Experiencia actual, la que falta para subir (0 = sin dato o nivel máximo) y la de descanso. */
  xp?: number;
  xpMax?: number;
  rested?: number;
  /** Segundos jugados en total, de /played (addon 1.0.9; 0 = sin dato), hasta la hora de los datos. */
  played?: number;
  /** Dónde está en el mapa del mundo del Diario (unidades del mundo); null si no se sabe (mazmorra, isla aparte...). */
  world?: [number, number] | null;
}

export interface Profession {
  name: string;
  rank: number;
  max: number;
  icon: string;
}

/** Un personaje del desplegable de la cabecera (electron/characters.cjs). */
export interface CharacterOption {
  key: string;
  name: string;
  surname: string;
  className: string;
  classFile: string;
  race: string;
  level: number;
  zone: string;
  portrait: string | null;
  portraitArt: string | null;
  classIcon: string | null;
  /** Cuándo se guardaron sus datos por última vez (ms). */
  updatedAt: number | null;
  /** El último con el que se jugó, en cualquier versión del juego (el que sigue la app). */
  last: boolean;
  /** Su versión del juego («WoW Forever», «Retail»…; '' si la carpeta no es la de una versión). */
  game?: string;
}

export interface ContextSummary {
  available: boolean;
  error?: string;
  file?: string;
  updatedAt?: number;
  addonVersion?: string;
  /** Idioma del cliente de WoW (GetLocale(): esES, esMX, enUS…). */
  locale?: string;
  /**
   * La clave del personaje en la app: la de ArkyDB («Nombre-Apellido» en Forever, «Nombre-Reino» en el resto) y,
   * fuera de WoW Forever, con su carpeta delante («_retail_:Arky-Stormrage»).
   */
  charKey?: string;
  /** Su versión del juego («WoW Forever», «Retail»…; '' si la carpeta no es la de una versión). */
  game?: string;
  /** ¿Es el último con el que se jugó? false: elegido en la cabecera, con los datos de cuando se guardaron. */
  latest?: boolean;
  /** Los personajes de todas las versiones del juego, por versión (WoW Forever primero). */
  characters?: CharacterOption[];
  character?: GameCharacter;
  stats?: PlayerStats | null;
  professions?: Profession[];
  details?: { quests: QuestDetail[]; items: ItemDetail[]; equipment: EquipmentDetail[] };
  counts?: {
    quests: number;
    questsReady: number;
    skills: number;
    equipment: number;
    equipmentLow: number;
    bagItems: number;
    bagFree: number;
    bagSlots: number;
  };
  collapsedHeaders?: string[];
  questieDB?: boolean;
  /** Precios de la subasta que exportó el addon desde Auctionator (null si no hay). */
  auction?: { addon: string; realm: string; count: number; newestAt: number | null } | null;
  /** Mercado: los precios del archivo de Auctionator (null si no se puede leer). */
  market?: { total: number; lastAt: number | null; scanAt: number | null } | null;
  /** Huellas (addon 1.0.4): lo que hace cada día; null si el addon es anterior. */
  huellas?: HuellasSummary | null;
  errors?: string[];
}

// ---------- Mercado (electron/market.cjs) ----------

/** Una fila del Mercado: un objeto (o una variante «… del oso») con su precio y los últimos 21 días. */
export interface MarketRow {
  key: string;
  id: number;
  /** '' si el juego aún no ha dado su nombre. */
  name: string;
  q: number | null;
  c: number | null;
  s: number | null;
  slot: string;
  slotName: string;
  className: string;
  subName: string;
  ilvl: number | null;
  req: number | null;
  vendor: number | null;
  /** Lo más barato del último escaneo (cobre por unidad). */
  price: number;
  /** Cuántos había a la venta ese día. */
  qty: number;
  day: number | null;
  dayAt: number | null;
  /** Cambio desde el escaneo anterior de ese objeto (0,12 = +12 %). */
  chg: number;
  prevDay: number | null;
  prevPrice: number | null;
  /** [día, lo más barato] de los últimos 21 días con escaneo. */
  spark: [number, number][];
}

export interface MarketCategory {
  /** La clase de objeto del juego ('-1': sin datos todavía). */
  id: string;
  name: string;
  n: number;
  subs: { id: string; name: string; n: number }[];
  slots: { id: string; name: string; n: number }[];
}

export interface MarketOverview {
  available: boolean;
  realm?: string;
  total?: number;
  named?: number;
  missing?: number;
  /** ¿El addon ya guarda la clase y el nombre de cada objeto (1.0.6)? */
  hasInfo?: boolean;
  lastDay?: number | null;
  lastAt?: number | null;
  prevAt?: number | null;
  scanAt?: number | null;
  histDays?: number;
  cats?: MarketCategory[];
  movers?: MarketRow[];
}

export interface MarketQuery {
  cat?: string;
  sub?: string;
  slot?: string;
  q?: string;
  sort?: 'name' | 'price' | 'qty' | 'chg' | 'ilvl' | 'req';
  dir?: 'asc' | 'desc';
  page?: number;
  minReq?: number;
  maxReq?: number;
  minQ?: number;
  /** Clave de un objeto: devuelve la página donde está. */
  find?: string;
}

export interface MarketPage<R> {
  total: number;
  page: number;
  pages: number;
  pageSize?: number;
  rows: R[];
}

export interface MarketChar {
  key: string;
  name: string;
  className: string;
  classFile: string;
  race: string;
  level: number;
  money: number;
  /** Retrato de la raza (icono de Blizzard) y, con el addon 1.0.6, el nuevo sacado del juego (arkymap://t/…). */
  portrait: string | null;
  portraitArt: string | null;
  classIcon: string | null;
  /** Lo que el juego dice que sabe usar (addon 1.0.6): "clase:subclase" de objeto; null si no se sabe. */
  profs: string[] | null;
  updatedAt: number | null;
  /** Lo que valdría en la subasta lo que lleva. */
  value?: number;
}

export interface MarketItem extends MarketRow {
  /** [día, fecha (ms), lo más barato, lo más caro, a la venta]. */
  hist: [number, number, number, number, number][];
  owned: { char: MarketChar; n: number }[];
  /** Todos tus personajes de esta subasta. */
  chars: MarketChar[];
}

export interface MarketMineRow {
  char: string;
  id: number;
  key: string | null;
  name: string;
  q: number | null;
  count: number;
  price: number;
  vendor: number;
  v: { k: 'ah' | 'shop' | 'no'; gain?: number; why?: 'quest' | 'bound' | 'little' | 'noPrice' };
}

/** Columnas por las que se ordena «Lo que llevas» ('what': lo que conviene subastar primero). */
export type MineSort = 'name' | 'char' | 'count' | 'ah' | 'shop' | 'what';

export interface MarketMine extends MarketPage<MarketMineRow> {
  chars: MarketChar[];
  totals: { ah: number; shop: number; gain: number; money: number };
  counts: { all: number; ah: number; shop: number; no: number };
  cut: number;
}

export interface ContextState {
  summary: ContextSummary;
  /**
   * installedVersion: la más vieja de las versiones del juego donde está. games: cada versión del juego instalada
   * (WoW Forever, Retail…) con la versión del addon que tiene ('' si no lo tiene).
   */
  addon: {
    wowFound: boolean;
    installedVersion: string;
    bundledVersion: string;
    games?: { name: string; version: string }[];
  };
  wowPath: string;
  /**
   * La «Versión del juego» de esa carpeta (la de Ajustes si es la suya; '' en una carpeta suelta). Si no coincide con
   * la de Ajustes, esa versión no está en este PC (o está en otra carpeta).
   */
  wowVersion?: string;
  useGameContext: boolean;
}

export interface AuthResult {
  ok: boolean;
  error?: string;
  revoked?: boolean;
  settings: PublicSettings;
}

/** Addon de otro autor con el que Arky responde mejor (basta con una de sus opciones). */
export interface RecommendedAddon {
  id: 'questie' | 'auctionator' | 'waypoints' | 'openmap' | 'spy';
  installed: boolean;
  /** version: la de su .toc ('' si no la dice). */
  options: { title: string; url: string; installed: boolean; version?: string }[];
}

/** Versión nueva de Arky en GitHub (electron/updates.cjs). percent: lo descargado, mientras se descarga. */
export interface UpdateState {
  status: 'none' | 'available' | 'downloading' | 'installing';
  version?: string;
  portable?: boolean;
  percent?: number;
}

export interface ArkyBridge {
  getSettings(): Promise<PublicSettings>;
  saveSettings(patch: SettingsPatch): Promise<{ settings: PublicSettings; warnings: string[] }>;
  onSettings(cb: (s: PublicSettings) => void): () => void;
  listModels(): Promise<{ ok: boolean; models?: ModelOption[]; error?: string }>;
  getContext(): Promise<ContextState>;
  refreshContext(): Promise<ContextState>;
  /** Ver otro personaje ('' = el último con el que se jugó). */
  selectCharacter(key: string): Promise<ContextState>;
  /** De qué personaje es cada chat antiguo: { id: clave, o '' si no se sabe }; null sin datos del juego. */
  assignChats(items: { id: string; at: number }[]): Promise<Record<string, string> | null>;
  installAddon(): Promise<AddonInstallResult>;
  /** Elegir la carpeta de WoW con el explorador. */
  pickWowFolder(): Promise<{ ok: boolean; canceled?: boolean; error?: string; state: ContextState }>;
  /** Volver a buscar WoW (si aún no hay carpeta o ya no existe). */
  detectWow(): Promise<ContextState>;
  isWowRunning(): Promise<boolean>;
  /** Qué addons recomendados (QuestieDB, Auctionator, waypoints) hay en AddOns; null si no se encuentra WoW. */
  checkAddons(): Promise<RecommendedAddon[] | null>;
  /** El mapa del mundo de OpenMap, si está instalado (sus teselas se piden a arkymap://t/...). */
  openMapInfo(): Promise<OpenMapInfo | null>;
  onContext(cb: (s: ContextState) => void): () => void;
  signIn(opts?: { forceConsent?: boolean }): Promise<AuthResult>;
  signOut(): Promise<AuthResult>;
  /** charKey: el personaje del chat ('' = el que se ve). */
  sendChat(requestId: string, messages: ApiMessage[], charKey?: string): Promise<ChatResult>;
  abortChat(requestId: string): void;
  onChunk(cb: (p: { requestId: string; delta: string }) => void): () => void;
  onShown(cb: () => void): () => void;
  /** Se pulsó el atajo global (justo antes de mostrar u ocultar Arky). */
  onHotkey(cb: () => void): () => void;
  hide(): void;
  isMaximized(): Promise<boolean>;
  /** Maximiza la ventana o la devuelve a su tamaño de antes. Devuelve si quedó maximizada. */
  toggleMaximize(): Promise<boolean>;
  /** Abre el enlace en el navegador y, si la ventana está maximizada, la achica para que se vea al lado. */
  openLinkBeside(url: string): Promise<boolean>;
  onMaximized(cb: (maximized: boolean) => void): () => void;
  /** Cambió el tamaño de la letra (Ctrl + y Ctrl −): en %, y si ya estaba en el mínimo o el máximo. */
  onZoom(cb: (z: { percent: number; limit: 'min' | 'max' | null }) => void): () => void;
  setSidebar(open: boolean): Promise<PublicSettings>;
  setRightPanel(panel: RightPanel): Promise<PublicSettings>;
  /** Nombre del icono de cada objeto (por id); null si no se encontró. */
  getItemIcons(ids: number[]): Promise<Record<string, string | null>>;
  /** Mercado (electron/market.cjs): portada, una página de la lista, filas sueltas, la ficha y lo que llevas. */
  marketOverview(): Promise<MarketOverview>;
  marketQuery(opts: MarketQuery): Promise<MarketPage<MarketRow>>;
  marketRows(keys: string[]): Promise<MarketRow[]>;
  marketItem(key: string): Promise<MarketItem | null>;
  marketMine(opts: {
    who?: string;
    filter?: 'all' | 'ah' | 'shop' | 'no';
    page?: number;
    sort?: MineSort;
    dir?: 'asc' | 'desc';
  }): Promise<MarketMine | null>;
  /** Tooltip del objeto (HTML de Wowhead, sin limpiar) en el idioma pedido. */
  getItemTooltip(id: number, lang: 'es' | 'en'): Promise<string | null>;
  memoryList(): Promise<MemoryItem[]>;
  memoryAdd(text: string): Promise<MemoryItem[]>;
  memoryUpdate(id: string, text: string): Promise<MemoryItem[]>;
  memoryRemove(id: string): Promise<MemoryItem[]>;
  memoryClear(): Promise<MemoryItem[]>;
  onMemory(cb: (items: MemoryItem[]) => void): () => void;
  /** Copia un comando /way al portapapeles. */
  copyWay(text: string): Promise<boolean>;
  captureWow(): Promise<ImageResult>;
  pickImage(): Promise<ImageResult>;
  /** Guarda el GIF del repaso con «Guardar como» (ReplayGif.tsx); path: dónde quedó. (Opcional: no está en la demo.) */
  saveGif?(bytes: Uint8Array, name: string): Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>;
  /** Enseña en el Explorador un GIF que se acaba de guardar. */
  showInFolder?(path: string): Promise<void>;
  /** Versión nueva de Arky (electron/updates.cjs). current: la que está abierta; updated: se abrió al actualizar;
   *  canCheck: se puede buscar una nueva (no en desarrollo). (Opcionales: no están en la demo.) */
  getUpdate?(): Promise<{ state: UpdateState; current: string; updated: boolean; canCheck?: boolean }>;
  /** Busca una versión nueva ahora (al pulsar la versión de la barra de arriba). error: qué pasó, en una línea. */
  checkUpdate?(): Promise<{ status: 'available' | 'none' | 'error' | 'downloading' | 'installing'; error?: string }>;
  /** Instalada: descarga e instala (Arky se cierra y vuelve a abrirse). Portable: abre la página del release. */
  installUpdate?(): Promise<{ ok: boolean; opened?: boolean; error?: string }>;
  onUpdate?(cb: (s: UpdateState) => void): () => void;
  imageFromData(dataUrl: string): Promise<ImageResult>;
  /** Imagen a tamaño completo (data URL) o null si ya no existe. */
  getImage(id: string): Promise<string | null>;
  onStatus(cb: (p: { requestId: string; status: string }) => void): () => void;
  /** Sigue el vídeo en el mini reproductor junto al compañero flotante (slot: qué vídeo del chat es). */
  videoMinimize(v: { slot: string; id: string; t: number }): Promise<boolean>;
  videoCloseMini(): Promise<void>;
  /** Devuelve al chat el vídeo minimizado (llega por onVideoRestore, en el segundo por el que iba). */
  videoRestoreMini(): Promise<void>;
  videoMiniSlot(): Promise<string | null>;
  onVideoMini(cb: (slot: string | null) => void): () => void;
  onVideoRestore(cb: (v: { slot: string; t: number }) => void): () => void;
}

declare global {
  interface Window {
    arky: ArkyBridge;
  }
}
