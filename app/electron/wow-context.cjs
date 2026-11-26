// Contexto del juego: busca el archivo que escribe el addon Arky AI (SavedVariables),
// lo vigila y convierte los datos en texto para la IA.
const fs = require('node:fs');
const path = require('node:path');
const { parseSavedVariables } = require('./lua-sv.cjs');
const icons = require('./wow-icons.cjs');
const { tr } = require('./i18n.cjs');
const auctionData = require('./auction.cjs');

const { money } = auctionData;

// Dónde suele estar WoW: la carpeta "World of Warcraft" (dentro está _forever_) en cualquier unidad.
const WOW_ROOTS = [
  'Program Files (x86)\\World of Warcraft',
  'Program Files\\World of Warcraft',
  'World of Warcraft',
  'Games\\World of Warcraft',
  'Juegos\\World of Warcraft',
  'Blizzard\\World of Warcraft',
  'Battle.net\\World of Warcraft',
  'Program Files (x86)\\Battle.net\\World of Warcraft',
];
const VERSION_DIR = '_forever_';

// Nombre de la carpeta del addon (WoW exige que coincida con el del .toc) y de su archivo de datos.
const ADDON_NAME = 'ArkyAI';
// Archivo de datos del addon en cada cuenta (WTF\Account\<cuenta>\SavedVariables\ArkyAI.lua).
const SV_FILE = `${ADDON_NAME}.lua`;

/** ¿Es la carpeta del juego (la que tiene Interface, WTF o el ejecutable de WoW)? */
function isWowFolder(dir) {
  if (!dir) return false;
  try {
    if (fs.existsSync(path.join(dir, 'Interface')) || fs.existsSync(path.join(dir, 'WTF'))) return true;
    return fs.readdirSync(dir).some((f) => /^wow.*\.exe$/i.test(f));
  } catch {
    return false;
  }
}

/**
 * Convierte la carpeta que elija el jugador en la de WoW Forever: vale la carpeta "World of Warcraft"
 * (se entra en _forever_), la propia _forever_ o algo de dentro (Interface, AddOns, WTF). '' si no lo es.
 */
function normalizeWowPath(input) {
  let dir = String(input || '').trim().replace(/^"(.*)"$/, '$1').replace(/[\\/]+$/, '');
  if (!dir) return '';
  for (let i = 0; i < 3; i++) {
    const base = path.basename(dir).toLowerCase();
    if (['addons', 'interface', 'wtf', 'account'].includes(base)) dir = path.dirname(dir);
    else break;
  }
  const inner = path.join(dir, VERSION_DIR);
  if (isWowFolder(inner)) return inner;
  return isWowFolder(dir) ? dir : '';
}

/** Carpeta de WoW según el registro de Windows (la guarda el instalador de Battle.net). */
function wowRootsFromRegistry() {
  if (process.platform !== 'win32') return [];
  const { execFileSync } = require('node:child_process');
  const keys = [
    ['HKLM\\SOFTWARE\\WOW6432Node\\Blizzard Entertainment\\World of Warcraft', 'InstallPath'],
    ['HKLM\\SOFTWARE\\Blizzard Entertainment\\World of Warcraft', 'InstallPath'],
    ['HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\World of Warcraft', 'InstallLocation'],
  ];
  const out = [];
  for (const [key, value] of keys) {
    try {
      const text = execFileSync('reg', ['query', key, '/v', value], {
        encoding: 'utf8',
        timeout: 1500,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const m = new RegExp(`${value}\\s+REG_\\w+\\s+(.+)`, 'i').exec(text);
      if (!m) continue;
      const dir = m[1].trim().replace(/[\\/]+$/, '');
      // InstallPath suele apuntar a una versión (…\World of Warcraft\_retail_): la raíz es la de arriba.
      out.push(/^_.+_$/.test(path.basename(dir)) ? path.dirname(dir) : dir);
    } catch {
      // esa clave no existe
    }
  }
  return out;
}

/** Busca WoW Forever: primero donde dice el registro y luego en las rutas habituales de cada unidad. */
function detectWowPath() {
  const candidates = wowRootsFromRegistry();
  if (process.platform === 'win32') {
    for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      const drive = `${letter}:\\`;
      if (!fs.existsSync(drive)) continue;
      for (const root of WOW_ROOTS) candidates.push(path.join(drive, root));
    }
  }
  for (const root of candidates) {
    const dir = path.join(root, VERSION_DIR);
    if (isWowFolder(dir)) return dir;
  }
  return '';
}

/** ¿Está WoW abierto? (Un addon nuevo solo se carga al abrir el juego; uno actualizado, con /reload.) */
function isWowRunning() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  const { execFile } = require('node:child_process');
  return new Promise((resolve) => {
    execFile('tasklist', ['/fo', 'csv', '/nh'], { timeout: 3000, windowsHide: true }, (err, stdout) => {
      resolve(!err && /^"wow[^"]*\.exe"/im.test(String(stdout)));
    });
  });
}

/** Compara versiones "1.2.3": > 0 si a es más nueva que b. */
function compareVersions(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/** Los archivos de datos del addon (ArkyAI.lua) de todas las cuentas, el más reciente primero. */
function findSavedVariables(wowPath) {
  const accountsDir = path.join(wowPath, 'WTF', 'Account');
  let accounts = [];
  try {
    accounts = fs.readdirSync(accountsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return [];
  }
  const files = [];
  for (const acc of accounts) {
    const file = path.join(accountsDir, acc.name, 'SavedVariables', SV_FILE);
    try {
      files.push({ file, mtimeMs: fs.statSync(file).mtimeMs });
    } catch {
      // esta cuenta no tiene ese archivo
    }
  }
  return files.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function readContext(file) {
  const vars = parseSavedVariables(fs.readFileSync(file, 'utf8'));
  const db = vars.ArkyDB;
  if (!db || typeof db !== 'object' || !db.chars) return null;
  const key = db.last && db.chars[db.last] ? db.last : Object.keys(db.chars)[0];
  const snap = key ? db.chars[key] : null;
  if (!snap) return null;
  // Precios de la subasta (addon 1.0.2, con Auctionator): van por reino, no por personaje.
  const realm = snap.auction && typeof snap.auction.realm === 'string' ? snap.auction.realm : '';
  // Si el addon ve Auctionator pero aún no ha guardado sus precios (se guardan al cerrar sesión o con
  // /reload), se trata como Auctionator sin precios.
  const saved = realm && db.auction && typeof db.auction === 'object' ? db.auction[realm] : null;
  const auction = realm ? auctionData.normalizeAuction(saved && typeof saved === 'object' ? saved : { items: [] }, realm) : null;
  return { key, snap, auction };
}

// Las listas de Lua llegan como array; si llegan como objeto (o faltan), se tratan con cuidado.
const asList = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);

// ---------- Resumen para la interfaz ----------

// Datos de equipo de un objeto (desde la v0.1.5 del addon). Solo se ponen los que vienen, para que
// los objetos que no se equipan no lleven campos vacíos.
function gearFields(x) {
  const out = {};
  if (x.equipLoc) out.equipLoc = String(x.equipLoc);
  if (x.equipLoc && x.classID != null) out.classId = Number(x.classID);
  if (x.equipLoc && x.subclassID != null) out.subclassId = Number(x.subclassID);
  if (Number(x.ilvl) > 0) out.ilvl = Number(x.ilvl);
  if (Number(x.reqLevel) > 1) out.reqLevel = Number(x.reqLevel);
  if (x.stats && typeof x.stats === 'object') {
    const stats = {};
    for (const [k, v] of Object.entries(x.stats)) if (typeof v === 'number' && v) stats[k] = v;
    if (Object.keys(stats).length) out.stats = stats;
  }
  return out;
}

// Precio en la subasta (cobre por unidad, y hace cuántos días se vio) y lo que paga un vendedor.
function priceFields(x, auction) {
  const out = {};
  const ah = auctionData.priceOf(x, auction);
  if (ah) {
    out.ah = ah.price;
    if (ah.days != null) out.ahDays = ah.days;
  }
  if (Number(x.vendor) > 0) out.vendor = Number(x.vendor);
  return out;
}

// Lo mismo para la mochila: además, si está ligado y cuánto se gana subastándolo en vez de venderlo.
function bagPriceFields(it, auction) {
  const out = priceFields(it, auction);
  if (it.bound) out.bound = true;
  const gain = auctionData.auctionGain({ ...out, count: it.count, classID: it.classID });
  if (gain) out.auctionGain = gain;
  return out;
}

/** Estadísticas del personaje (sección "stats" del addon 0.1.5), o null si no hay. */
function playerStats(st) {
  if (!st || typeof st !== 'object') return null;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const primary = asList(st.primary).map(num);
  const primaryNames = asList(st.primaryNames).map((n) => (typeof n === 'string' ? n : ''));
  const labels = {};
  for (const [k, v] of Object.entries(st.labels || {})) if (typeof v === 'string') labels[k] = v;
  return {
    primary,
    primaryNames,
    armor: num(st.armor),
    attackPower: num(st.attackPower),
    rangedAttackPower: num(st.rangedAttackPower),
    spellPower: num(st.spellPower),
    healing: num(st.healing),
    crit: num(st.crit),
    spellCrit: num(st.spellCrit),
    dodge: num(st.dodge),
    health: num(st.health),
    mana: num(st.mana),
    labels,
  };
}

function summarize(ctx, file, mtimeMs) {
  if (!ctx) return { available: false };
  const { snap, auction } = ctx;
  const c = snap.character || {};
  const loc = snap.location || {};
  const quests = asList(snap.quests && snap.quests.list);
  return {
    available: true,
    file,
    updatedAt: Math.round(mtimeMs),
    addonVersion: snap.addonVersion || '',
    locale: snap.locale || '',
    character: {
      name: c.name || '',
      realm: c.realm || '',
      className: c.class || '',
      classFile: c.classFile || '',
      race: c.race || '',
      faction: c.faction || '',
      level: c.level ?? '',
      continent: loc.continent || '',
      zone: loc.zone || '',
      subzone: loc.subzone || '',
      x: loc.x ?? null,
      y: loc.y ?? null,
      resting: Boolean(loc.resting),
      instance: loc.instance || '',
      classIcon: icons.classIcon(c.classFile),
      portrait: icons.racePortrait(c.raceFile, c.sex),
      // Experiencia (xpMax 0 = nivel máximo o sin dato).
      xp: Number(c.xp) || 0,
      xpMax: Number(c.xpMax) || 0,
      rested: Number(c.rested) || 0,
    },
    // Listas completas para el panel derecho (misiones, objetos, equipo).
    details: {
      quests: quests.map((q) => ({
        id: q.id,
        title: q.title || '',
        level: q.level ?? null,
        zone: q.zone || '',
        group: q.group || 0,
        complete: Boolean(q.complete),
        failed: Boolean(q.failed),
        objectives: asList(q.objectives).map((o) => ({ text: o.text || '', done: Boolean(o.done) })),
        // Dónde se entrega (de QuestieDB, desde la v0.1.3 del addon).
        turnIn:
          q.turnIn && q.turnIn.name
            ? {
                kind: q.turnIn.kind === 'object' ? 'object' : 'npc',
                name: q.turnIn.name,
                sub: q.turnIn.sub || '',
                zone: q.turnIn.zone || '',
                x: q.turnIn.x ?? null,
                y: q.turnIn.y ?? null,
                mapID: q.turnIn.mapID ?? null,
                way: wayCommand(q.turnIn),
              }
            : null,
      })),
      items: asList(snap.bags && snap.bags.items).map((it) => ({
        id: it.id ?? null,
        name: it.name || '',
        count: it.count || 1,
        quality: it.quality ?? null,
        // Tipo (desde la v0.1.2 del addon): para agrupar la mochila.
        type: it.type || '',
        subType: it.subType || '',
        classId: it.classID ?? null,
        ...gearFields(it),
        ...bagPriceFields(it, auction),
      })),
      equipment: asList(snap.equipment).map((e) => ({
        id: e.id ?? null,
        slot: e.slot || '',
        name: e.item || '',
        quality: e.quality ?? null,
        ...(e.slotKey ? { slotKey: String(e.slotKey) } : {}),
        ...gearFields(e),
        ...priceFields(e, auction),
      })),
    },
    // Estadísticas del personaje y nombres de las estadísticas en el idioma del juego.
    stats: playerStats(snap.stats),
    // Solo las habilidades que son profesiones (con su icono).
    professions: asList(snap.skills)
      .map((s) => ({ name: s.name, rank: s.rank, max: s.max, icon: icons.professionIcon(s.name) }))
      .filter((p) => p.icon),
    counts: {
      quests: quests.length,
      questsReady: quests.filter((q) => q.complete).length,
      skills: asList(snap.skills).length,
      equipment: asList(snap.equipment).length,
      bagItems: asList(snap.bags && snap.bags.items).length,
      // Piezas blancas o grises (sin contar camisa ni tabardo): candidatas a mejorar.
      equipmentLow: asList(snap.equipment).filter(
        (e) => e.quality != null && e.quality <= 1 && !/camisa|tabardo|shirt|tabard/i.test(String(e.slot)),
      ).length,
      bagFree: snap.bags ? Number(snap.bags.free) || 0 : 0,
      bagSlots: snap.bags ? Number(snap.bags.slots) || 0 : 0,
    },
    collapsedHeaders: asList(snap.quests && snap.quests.collapsedHeaders),
    // ¿El addon pudo leer QuestieDB? (para saber si faltan los puntos de entrega)
    questieDB: Boolean(snap.quests && snap.quests.questieDB),
    // Precios de la subasta (Auctionator): cuántos hay y de cuándo es el último escaneo.
    auction: auction ? { addon: auction.addon, realm: auction.realm, count: auction.items.length, newestAt: auction.newestAt } : null,
    errors: asList(snap.errors),
  };
}

// ---------- Texto para la IA ----------

const QUALITY = ['gris', 'blanco', 'verde', 'azul', 'épico', 'legendario', 'artefacto', 'reliquia'];

// Casi todo se manda siempre (ocupa poco y así la IA lo tiene también en preguntas de seguimiento).
// Solo las reputaciones, que son una lista larga, van cuando la pregunta trata de eso o cuando hay pocas.
const REPUTATION_TOPIC = /reputaci[oó]n|facci[oó]n|exaltad|venerad|honorabl|amistos|neutral|hostil|odiad|\brep\b/i;
const FEW_REPUTATIONS = 8;

/** Comando /way listo para pegar en el chat de WoW (formato de TomTom/EllesmereUI). */
function wayCommand(t) {
  if (!t || t.x == null || t.y == null) return '';
  const where = t.mapID ? `#${t.mapID}` : t.zone || '';
  if (!where) return '';
  return `/way ${where} ${t.x} ${t.y} ${t.name}`;
}

function formatTurnIn(t) {
  if (!t || !t.name) return '';
  const who = `${t.name}${t.sub ? ` <${t.sub}>` : ''}${t.kind === 'object' ? ' (objeto)' : ''}`;
  const where = t.zone ? ` en ${t.zone}` : '';
  const coords = t.x != null ? ` (${t.x}, ${t.y})` : '';
  const way = wayCommand(t);
  return ` Se entrega a ${who}${where}${coords}${way ? `; waypoint: \`${way}\`` : ''}.`;
}

function formatQuests(quests) {
  if (!quests.length) return 'Misiones: ninguna en el registro.';
  const lines = quests.map((q) => {
    const lvl = q.level ? `[${q.level}] ` : '';
    const where = q.zone ? ` (${q.zone})` : '';
    const group = q.group ? ` [grupo de ${q.group}]` : '';
    const turnIn = formatTurnIn(q.turnIn);
    if (q.complete) return `- ${lvl}${q.title}${where}${group}: COMPLETA, lista para entregar.${turnIn}`;
    if (q.failed) return `- ${lvl}${q.title}${where}: FALLIDA`;
    const objs = asList(q.objectives).map((o) => `${o.text}${o.done ? ' ✓' : ''}`).join('; ');
    return `- ${lvl}${q.title}${where}${group}${objs ? `: ${objs}` : ''}${turnIn}`;
  });
  return `Misiones (${quests.length}):\n${lines.join('\n')}`;
}

function formatSkills(skills) {
  if (!skills.length) return '';
  const groups = new Map();
  for (const s of skills) {
    const g = s.group || 'Habilidades';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(`${s.name} ${s.rank}/${s.max}`);
  }
  return [...groups].map(([g, list]) => `${g}: ${list.join(', ')}`).join('\n');
}

/**
 * ¿La foto se tomó cuando WoW ya había descargado al personaje? Pasa al salir del juego con un addon
 * anterior a la 1.0.1: la mochila da 0 huecos (dentro del juego siempre tiene), y el equipo, el oro, la
 * experiencia, las estadísticas, las profesiones y los objetivos de las misiones salen vacíos.
 */
function isUnloadedSnapshot(snap) {
  return Boolean(snap && snap.bags && Number(snap.bags.slots) === 0);
}

function buildContextText(snapshot, question = '', { updatedAt, auction = null } = {}) {
  const snap = snapshot || {};
  const c = snap.character || {};
  const loc = snap.location || {};
  const out = [];
  const unloaded = isUnloadedSnapshot(snap);

  const minutes = updatedAt ? Math.max(0, Math.round((Date.now() - updatedAt) / 60000)) : null;
  out.push(
    `Datos del juego leídos por el addon Arky AI${minutes !== null ? ` (última sincronización hace ${minutes} min; pueden haber cambiado desde entonces)` : ''}.`,
  );

  const who = [c.name, c.realm ? `de ${c.realm}` : ''].filter(Boolean).join(' ');
  const identity = [c.race, c.class].filter(Boolean).join(' ');
  const xp = c.xpMax ? `, experiencia ${c.xp}/${c.xpMax}${c.rested ? ` (+${c.rested} descanso)` : ''}` : '';
  const gold = unloaded ? '' : ` Oro: ${money(c.money)}.`;
  out.push(
    `Personaje: ${who || 'desconocido'}${identity ? `, ${identity}` : ''}${c.faction ? ` (${c.faction})` : ''}, nivel ${c.level ?? '?'}${xp}.${gold}${c.guild ? ` Hermandad: ${c.guild}.` : ''}${c.dead ? ' Está muerto/fantasma.' : ''}`,
  );
  if (unloaded) {
    out.push(
      '(En esta sincronización el juego ya no daba el equipo, las bolsas, el oro, la experiencia, las estadísticas, las profesiones ni los objetivos de las misiones. No los supongas: si hacen falta, pide al jugador que entre al juego y use /arky sync.)',
    );
  }

  const place = [
    loc.continent && loc.continent !== loc.zone ? loc.continent : '',
    loc.zone,
    loc.subzone && loc.subzone !== loc.zone ? loc.subzone : '',
  ]
    .filter(Boolean)
    .join(' › ');
  const coords = loc.x != null ? ` (coordenadas ${loc.x}, ${loc.y})` : '';
  out.push(
    `Ubicación: ${place || 'desconocida'}${coords}${loc.instance ? ` [dentro de instancia: ${loc.instance}]` : ''}${loc.resting ? ' [descansando]' : ''}.${loc.hearth ? ` Piedra de hogar: ${loc.hearth}.` : ''}`,
  );

  out.push(formatQuests(asList(snap.quests && snap.quests.list)));
  const collapsed = asList(snap.quests && snap.quests.collapsedHeaders);
  if (collapsed.length) {
    out.push(`(Hay categorías plegadas en el registro cuyas misiones no aparecen: ${collapsed.join(', ')}.)`);
  }

  const skills = formatSkills(asList(snap.skills));
  if (skills) out.push(`Habilidades y profesiones:\n${skills}`);

  // Nivel de objeto y estadísticas (addon 0.1.5), con los nombres del cliente de WoW.
  const labels = (snap.stats && snap.stats.labels) || {};
  const gearText = (x) => {
    const parts = [];
    if (x.quality != null) parts.push(QUALITY[x.quality] || x.quality);
    if (x.ilvl) parts.push(`nivel de objeto ${x.ilvl}`);
    if (x.reqLevel) parts.push(`requiere nivel ${x.reqLevel}`);
    const stats = Object.entries(x.stats || {}).map(([k, v]) => `${labels[k] || k} ${v > 0 ? '+' : ''}${v}`);
    if (stats.length) parts.push(stats.join(', '));
    return parts.length ? ` (${parts.join('; ')})` : '';
  };
  const equipment = asList(snap.equipment);
  if (!unloaded) {
    out.push(
      equipment.length
        ? `Equipo puesto:\n${equipment.map((e) => `- ${e.slot}: ${e.item}${gearText(e)}`).join('\n')}`
        : 'Equipo puesto: nada.',
    );
  }
  if (snap.bags && !unloaded) {
    let ahTotal = 0;
    let ahCount = 0;
    let vendorTotal = 0;
    const toAuction = [];
    let gainTotal = 0;
    const items = asList(snap.bags.items).map((it) => {
      const p = bagPriceFields(it, auction);
      const count = Number(it.count) || 1;
      const prices = [];
      // Lo ligado no se puede subastar: su precio de la subasta no cuenta.
      if (p.bound) prices.push('ligado');
      if (p.ah && !p.bound) {
        prices.push(`subasta ${money(p.ah)}`);
        ahTotal += p.ah * count;
        ahCount++;
      }
      if (p.vendor) {
        prices.push(`tienda ${money(p.vendor)}`);
        vendorTotal += p.vendor * count;
      }
      if (p.auctionGain) {
        const old = p.ahDays != null && p.ahDays > auctionData.STALE_DAYS ? `, precio de hace ${p.ahDays} días` : '';
        prices.push(`mejor en la subasta: +${money(p.auctionGain)}${count > 1 ? ' con la pila' : ''}${old}`);
        toAuction.push(it.name);
        gainTotal += p.auctionGain;
      }
      return `${it.name}${count > 1 ? ` x${count}` : ''}${it.equipLoc ? gearText(it) : ''}${prices.length ? ` [${prices.join(', ')}]` : ''}`;
    });
    const note =
      ahCount || vendorTotal ? '; precios por unidad: «subasta» es el de Auctionator y «tienda» lo que paga un vendedor' : '';
    out.push(`Bolsas (${snap.bags.free}/${snap.bags.slots} huecos libres${note}): ${items.join(', ') || 'vacías'}.`);
    if (ahCount || vendorTotal) {
      const parts = [];
      if (ahCount) parts.push(`en la subasta unos ${money(ahTotal)} (solo cuenta lo que tiene precio en Auctionator)`);
      if (vendorTotal) parts.push(`a un vendedor ${money(vendorTotal)}`);
      out.push(`Lo que vale lo que lleva en las bolsas: ${parts.join('; ')}.`);
    }
    if (toAuction.length) {
      out.push(
        `Conviene venderlo en la subasta y no en la tienda (saca al menos el doble, ya sin el 5% que se queda la subasta): ${toAuction.join(', ')}. En total, unos ${money(gainTotal)} más que vendiéndolo todo en la tienda.`,
      );
    }
  }
  const ps = unloaded ? null : playerStats(snap.stats);
  if (ps && ps.primary.some((v) => v != null)) {
    const prim = ps.primary.map((v, i) => (v != null ? `${ps.primaryNames[i] || `stat${i + 1}`} ${v}` : '')).filter(Boolean);
    const extra = [
      ps.armor != null ? `armadura ${ps.armor}` : '',
      ps.attackPower ? `poder de ataque ${ps.attackPower}` : '',
      ps.spellPower ? `poder con hechizos ${ps.spellPower}` : '',
      ps.crit ? `crítico ${ps.crit}%` : '',
    ].filter(Boolean);
    out.push(`Estadísticas del personaje: ${[...prim, ...extra].join(', ')}.`);
  }
  const trees = asList(snap.talents && snap.talents.trees);
  if (trees.length) {
    const list = trees.map((t) => `${t.name} ${t.points}`).join(', ');
    out.push(`Talentos: ${list}${snap.talents.unspent ? `; ${snap.talents.unspent} puntos sin gastar` : ''}.`);
  }
  const reps = asList(snap.reputations);
  if (reps.length && (reps.length <= FEW_REPUTATIONS || REPUTATION_TOPIC.test(question))) {
    out.push(`Reputaciones: ${reps.map((r) => `${r.name} ${r.standing} (${r.value}/${r.max})`).join('; ')}.`);
  } else if (reps.length) {
    out.push(`(Hay ${reps.length} reputaciones guardadas; se incluyen cuando la pregunta trata de reputación.)`);
  }
  const members = asList(snap.group && snap.group.members);
  if (members.length) {
    out.push(
      `${snap.group.raid ? 'Banda' : 'Grupo'}: ${members.map((m) => `${m.name} (${m.class} ${m.level})`).join(', ')}.`,
    );
  }
  if (snap.target) {
    const t = snap.target;
    out.push(
      `Objetivo seleccionado: ${t.name}, nivel ${t.level === -1 ? '??' : t.level}${t.classification && t.classification !== 'normal' ? ` (${t.classification})` : ''}${t.creatureType ? `, ${t.creatureType}` : ''}${t.hostile ? ', hostil' : ''}${t.dead ? ', muerto' : ''}.`,
    );
  }

  // Subasta: solo los objetos que nombra la pregunta (o lo más caro, si pregunta por precios).
  const auctionText = auction
    ? auctionData.auctionContextText(auction, question)
    : snap.addonVersion && compareVersions(snap.addonVersion, '1.0.2') >= 0
      ? auctionData.noAuctionText(question)
      : '';
  if (auctionText) out.push(auctionText);

  return out.join('\n\n');
}

// ---------- Vigilancia del archivo ----------

/**
 * Vigila el archivo de datos más reciente (ArkyAI.lua) y avisa cuando cambia.
 * onChange(summary) recibe el resumen (o { available:false }).
 */
function createContextWatcher({ getWowPath, onChange, intervalMs = 2500 }) {
  let current = { file: '', mtimeMs: 0, ctx: null, summary: { available: false } };
  let timer = null;

  function check(force = false) {
    const wowPath = getWowPath();
    // WoW no borra las SavedVariables al quitar el addon: si ya no está en AddOns, esos datos no se usan.
    const [latest] = wowPath && addonInstalled(wowPath) ? findSavedVariables(wowPath) : [];
    if (!latest) {
      if (current.summary.available || force) {
        current = { file: '', mtimeMs: 0, ctx: null, summary: { available: false } };
        onChange(current.summary);
      }
      return;
    }
    if (!force && latest.file === current.file && latest.mtimeMs === current.mtimeMs) return;
    try {
      const ctx = readContext(latest.file);
      current = { file: latest.file, mtimeMs: latest.mtimeMs, ctx, summary: summarize(ctx, latest.file, latest.mtimeMs) };
    } catch (err) {
      // WoW puede estar a mitad de escribir: se reintenta en la siguiente vuelta.
      current = { ...current, mtimeMs: 0, summary: { available: false, error: tr('main.readFailed', { file: latest.file, message: err.message }) } };
    }
    onChange(current.summary);
  }

  return {
    start() {
      check(true);
      timer = setInterval(() => check(false), intervalMs);
    },
    stop() {
      clearInterval(timer);
    },
    refresh: () => check(true),
    summary: () => current.summary,
    contextFor: (question) =>
      current.ctx
        ? buildContextText(current.ctx.snap, question, { updatedAt: current.mtimeMs, auction: current.ctx.auction })
        : '',
  };
}

// ---------- Instalar el addon ----------

function readToc(dir, name = ADDON_NAME) {
  try {
    return fs.readFileSync(path.join(dir, `${name}.toc`), 'utf8');
  } catch {
    return '';
  }
}

const tocVersion = (toc) => (/^## Version:\s*(.+)$/m.exec(toc) || [])[1]?.trim() || '';

function readTocVersion(dir, name = ADDON_NAME) {
  return tocVersion(readToc(dir, name));
}

const addonsDir = (wowPath) => path.join(wowPath, 'Interface', 'AddOns');

/** ¿Está el addon en Interface\AddOns? Sin su .toc, WoW no lo carga. */
function addonInstalled(wowPath) {
  return Boolean(readToc(path.join(addonsDir(wowPath), ADDON_NAME)));
}

/** Estado del addon en WoW: si se encuentra el juego, la versión instalada y la que trae la app. */
function addonStatus(wowPath, sourceDir) {
  return {
    wowFound: isWowFolder(wowPath),
    installedVersion: wowPath ? readTocVersion(path.join(addonsDir(wowPath), ADDON_NAME)) : '',
    bundledVersion: readTocVersion(sourceDir),
  };
}

// Addons que ponen la flecha con /way. La carpeta debe tener algún .toc (TomTom trae uno por versión del juego).
const WAYPOINT_ADDONS = [
  { id: 'shortestPath', folder: 'ShortestPathForever', title: 'Shortest Path Forever' },
  { id: 'tomtom', folder: 'TomTom', title: 'TomTom' },
];

/**
 * Qué addons de waypoints hay en la carpeta AddOns: [{ id, title }]. null si no se sabe dónde está WoW.
 * Solo dice si están instalados, no si el jugador los tiene activados en el juego.
 */
function waypointAddons(wowPath) {
  if (!wowPath || !isWowFolder(wowPath)) return null;
  return WAYPOINT_ADDONS.filter((a) => hasAddon(wowPath, a.folder)).map(({ id, title }) => ({ id, title }));
}

/** ¿Hay en AddOns una carpeta con ese nombre y algún .toc dentro? (Sin .toc WoW no lo carga.) */
function hasAddon(wowPath, folder) {
  try {
    return fs.readdirSync(path.join(addonsDir(wowPath), folder)).some((f) => /\.toc$/i.test(f));
  } catch {
    return false;
  }
}

// Addons de otros autores con los que Arky AI responde mejor. Ninguno es obligatorio. En cada uno basta
// con una de sus opciones. QuestieDB no tiene página propia: se instala con Questie.
const RECOMMENDED_ADDONS = [
  {
    id: 'questie',
    options: [{ folder: 'QuestieDB', title: 'QuestieDB', url: 'https://www.curseforge.com/wow/addons/questie' }],
  },
  {
    id: 'auctionator',
    options: [{ folder: 'Auctionator', title: 'Auctionator', url: 'https://www.curseforge.com/wow/addons/auctionator' }],
  },
  {
    id: 'waypoints',
    options: [
      { folder: 'ShortestPathForever', title: 'Shortest Path Forever', url: 'https://www.curseforge.com/wow/addons/shortest-path-forever' },
      { folder: 'TomTom', title: 'TomTom', url: 'https://www.curseforge.com/wow/addons/tomtom' },
    ],
  },
];

/**
 * Qué addons recomendados están en la carpeta AddOns: [{ id, installed, options: [{ title, url, installed }] }].
 * null si no se sabe dónde está WoW. Solo mira los archivos: si están activos en el juego lo dice el addon.
 */
function recommendedAddons(wowPath) {
  if (!wowPath || !isWowFolder(wowPath)) return null;
  return RECOMMENDED_ADDONS.map((r) => {
    const options = r.options.map((o) => ({ title: o.title, url: o.url, installed: hasAddon(wowPath, o.folder) }));
    return { id: r.id, installed: options.some((o) => o.installed), options };
  });
}

/** Copia el addon a Interface\AddOns\ArkyAI. */
function installAddon(wowPath, sourceDir) {
  if (!isWowFolder(wowPath)) {
    throw new Error(tr('main.wowFolderMissing'));
  }
  if (!fs.existsSync(path.join(sourceDir, `${ADDON_NAME}.toc`))) {
    throw new Error(tr('main.addonFilesMissing'));
  }
  const target = path.join(addonsDir(wowPath), ADDON_NAME);
  try {
    fs.mkdirSync(target, { recursive: true });
    for (const name of fs.readdirSync(sourceDir)) {
      fs.copyFileSync(path.join(sourceDir, name), path.join(target, name));
    }
  } catch (err) {
    // Sin permiso para escribir en la carpeta del juego.
    if (err && (err.code === 'EPERM' || err.code === 'EACCES')) throw new Error(tr('main.addonNoPermission', { dir: target }));
    throw err;
  }
  return { version: readTocVersion(target) };
}

module.exports = {
  detectWowPath,
  normalizeWowPath,
  isWowFolder,
  isWowRunning,
  compareVersions,
  findSavedVariables,
  readContext,
  summarize,
  buildContextText,
  createContextWatcher,
  addonStatus,
  installAddon,
  waypointAddons,
  recommendedAddons,
  ADDON_NAME,
};
