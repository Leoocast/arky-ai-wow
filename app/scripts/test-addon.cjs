// Prueba de punta a punta del addon sin WoW:
// 1) ejecuta addon/ArkyAI/ArkyAI.lua en una máquina Lua (fengari) con la API del juego simulada,
// 2) escribe ArkyDB con el mismo formato que usa WoW para las SavedVariables,
// 3) lo lee con el lector de la app y genera el texto de contexto para la IA,
// 4) prueba la vigilancia del archivo y la instalación del addon en una carpeta temporal.
// Uso: node scripts/test-addon.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { lua, lauxlib, lualib, to_luastring } = require('fengari');
const { parseSavedVariables } = require('../electron/lua-sv.cjs');
const wow = require('../electron/wow-context.cjs');

const ADDON_DIR = path.join(__dirname, '..', '..', 'addon', 'ArkyAI');

// API de WoW simulada (solo lo que usa el addon).
const MOCK_API = String.raw`
local frames = {}
function CreateFrame()
  local f = { scripts = {}, events = {} }
  function f:SetScript(name, fn) self.scripts[name] = fn end
  function f:RegisterEvent(ev)
    if ev == "CHARACTER_POINTS_CHANGED" then error("evento desconocido") end
    self.events[ev] = true
  end
  frames[#frames + 1] = f
  return f
end
function FireEvent(ev)
  for _, f in ipairs(frames) do
    if f.events[ev] and f.scripts.OnEvent then f.scripts.OnEvent(f, ev) end
  end
end
timers = {}
C_Timer = { After = function(_, fn) timers[#timers + 1] = fn end }
function RunTimers() local t = timers; timers = {}; for _, fn in ipairs(t) do fn() end end
chat = {}
DEFAULT_CHAT_FRAME = { AddMessage = function(_, m) chat[#chat + 1] = m end }
reloaded = false
function ReloadUI() reloaded = true end
inCombat = false
function InCombatLockdown() return inCombat end
-- Asignación de teclas: comandos que conoce el juego (los de Bindings.xml incluidos) y tecla -> comando.
bindingCommands = { "MOVEFORWARD", "ARKYAI_SYNC" }
bindings = {}
savedBindings = nil
function GetNumBindings() return #bindingCommands end
function GetBinding(i) return bindingCommands[i] end
function GetBindingKey(cmd) for k, a in pairs(bindings) do if a == cmd then return k end end end
function GetBindingAction(k) return bindings[k] or "" end
function SetBinding(k, a) if inCombat then error("protegida en combate") end bindings[k] = a; return true end
function SaveBindings(set) savedBindings = set end
function GetCurrentBindingSet() return 1 end
function GetBindingText(k) return (k:gsub("CTRL", "Ctrl"):gsub("SHIFT", "Mayús")) end
time = os.time
SlashCmdList = {}

function GetBuildInfo() return "1.60.1", "12345", "Nov 2026", 16001 end
function GetLocale() return "esMX" end
function UnitClass(u) if u == "player" then return "Brujo", "WARLOCK" end return "Guerrero", "WARRIOR" end
function UnitRace() return "Orco", "Orc" end
function UnitSex() return 3 end
function UnitFactionGroup() return "Horde", "Horda" end
function GetGuildInfo() return "MIGOS", "Recluta" end
function UnitName(u) if u == "player" then return "Arky" elseif u == "target" then return "Jabaespín" end return "Compi" end
function GetRealmName() return "Shadowheart" end
function UnitLevel(u) if u == "target" then return 14 end return 19 end
function UnitXP() return 1234 end
function UnitXPMax() return 5600 end
function GetXPExhaustion() return 300 end
function GetMoney() return 32005 end
function UnitIsDeadOrGhost() return false end
function GetRealZoneText() return "Los Baldíos" end
function GetSubZoneText() return "El Cruce" end
function IsInInstance() return false, "none" end
function IsResting() return true end
function GetBindLocation() return "El Cruce" end
C_Map = {
  GetBestMapForUnit = function() return 1413 end,
  GetMapInfo = function(id)
    if id == 1414 then return { name = "Kalimdor", mapType = 2, parentMapID = 947 } end
    if id == 947 then return { name = "Azeroth", mapType = 1, parentMapID = 946 } end
    return { name = "Los Baldíos", mapType = 3, parentMapID = 1414 }
  end,
  GetPlayerMapPosition = function() return { GetXY = function() return 0.5234, 0.3011 end } end,
}

local questLog = {
  { title = "Los Baldíos", isHeader = true },
  { title = "Lomopelos de la llanura", questID = 845, level = 14 },
  { title = "Cartas \"de amor\"\ncon salto", questID = 846, level = 12, suggestedGroup = 0 },
  { title = "Ogros", questID = 900, level = 18, suggestedGroup = 3 },
  { title = "Mazmorras", isHeader = true, isCollapsed = true },
}
C_QuestLog = {
  GetNumQuestLogEntries = function() return #questLog end,
  GetInfo = function(i) return questLog[i] end,
  IsComplete = function(id) return id == 846 end,
  GetQuestObjectives = function(id)
    if id == 845 then
      return { { text = "Lomopelo muerto: 5/8", finished = false }, { text = "Colmillo: 2/2", finished = true } }
    end
    return {}
  end,
}

local skills = {
  { "Profesiones", true }, { "Sastrería", false, 75, 150 }, { "Encantamiento", false, 40, 75 },
  { "Habilidades secundarias", true }, { "Cocina", false, 1, 75 },
}
function GetNumSkillLines() return #skills end
function GetSkillLineInfo(i)
  local s = skills[i]
  return s[1], s[2], nil, s[3], nil, nil, s[4]
end

local SLOT_IDS = { HeadSlot = 1, MainHandSlot = 16 }
function GetInventorySlotInfo(name)
  if name == "TabardSlot" then error("ranura no válida") end
  return SLOT_IDS[name] or 99
end
HEADSLOT = "Cabeza"
MAINHANDSLOT = "Mano derecha"
function GetInventoryItemLink(_, id)
  if id == 1 then return "|cff1eff00|Hitem:123::|h[Capucha de tela]|h|r" end
  if id == 16 then return "|cff0070dd|Hitem:456::|h[Bastón del ocaso]|h|r" end
end
function GetInventoryItemID(_, id) return id * 100 end
function GetInventoryItemQuality(_, id) if id == 16 then return 3 end return 2 end

NUM_BAG_SLOTS = 4
C_Container = {
  GetContainerNumSlots = function(bag) if bag == 0 then return 4 elseif bag == 1 then return 2 end return 0 end,
  GetContainerItemInfo = function(bag, slot)
    if bag == 0 and slot == 1 then return { hyperlink = "|cffffffff|Hitem:1|h[Agua refrescante]|h|r", stackCount = 5, quality = 1, itemID = 1 } end
    if bag == 0 and slot == 2 then return { hyperlink = "|cffffffff|Hitem:1|h[Agua refrescante]|h|r", stackCount = 3, quality = 1, itemID = 1 } end
    if bag == 1 and slot == 1 then return { hyperlink = "|cffffffff|Hitem:2|h[Paño de lino]|h|r", stackCount = 12, quality = 1, itemID = 2 } end
  end,
}

local ITEM_TYPES = {
  [1] = { "Consumible", "Comida y bebida", 0, 5 },
  [2] = { "Objetos comerciables", "Tela", 7, 5 },
}
function GetItemInfoInstant(item)
  if item == 100 then return item, "Armadura", "Tela", "INVTYPE_HEAD", 0, 4, 1 end
  if item == 1600 then return item, "Arma", "Bastón", "INVTYPE_2HWEAPON", 0, 2, 10 end
  local t = ITEM_TYPES[item]
  if not t then return item end
  return item, t[1], t[2], "", 0, t[3], t[4]
end
-- Nivel de objeto y estadísticas del equipo (addon 0.1.5).
function GetItemInfo(link)
  if link:find("item:123") then return "Capucha de tela", link, 2, 18, 13 end
  if link:find("item:456") then return "Bastón del ocaso", link, 3, 24, 19 end
end
ITEM_MOD_STAMINA_SHORT = "Aguante"
ITEM_MOD_INTELLECT_SHORT = "Intelecto"
function GetItemStats(link)
  if link:find("item:123") then return { ITEM_MOD_STAMINA_SHORT = 4, ITEM_MOD_INTELLECT_SHORT = 3 } end
  if link:find("item:456") then return { ITEM_MOD_INTELLECT_SHORT = 9, RESISTANCE0_NAME = 0 } end
  return {}
end
SPELL_STAT1_NAME, SPELL_STAT3_NAME, SPELL_STAT4_NAME = "Fuerza", "Aguante", "Intelecto"
function UnitStat(_, i) return 20 + i, 30 + i end
function UnitArmor() return 300, 320 end
function UnitAttackPower() return 40, 5, 0 end
function GetSpellBonusDamage(school) return school == 6 and 25 or 10 end
function GetCritChance() return 5.123 end

-- QuestieDB simulado: quién recibe cada misión y dónde está (zona AreaID -> puntos x, y).
QuestDB = {
  Get = function(id, key)
    if key ~= "finishedBy" then return nil end
    if id == 845 then return { { 3338 } } end
    if id == 846 then return { nil, { 9001 } } end
    return nil
  end,
}
NpcDB = {
  Get = function(id, key)
    if id ~= 3338 then return nil end
    if key == "name" then return "Sergra Darkthorn" end
    if key == "spawns" then return { [14] = { { 10, 10 } }, [17] = { { 52.23, 31.01 } } } end
    return nil
  end,
}
ObjectDB = {
  Get = function(id, key)
    if id ~= 9001 then return nil end
    if key == "name" then return "Buzón" end
    if key == "spawns" then return { [17] = { { -1, -1 }, { 21160, 81.6 }, { 45.5, 60 } } } end
    return nil
  end,
}
LibQuestieDB = {
  Support = {
    Get = function(name)
      if name ~= "ZoneDB" then return nil end
      return { private = {
        areaIdToUiMapId = "return { [17] = 1413, [14] = 1411 }",
        areaIdToUiMapIdOverride = "return { [0] = 0 }",
      } }
    end,
  },
}

function GetNumTalentTabs() return 3 end
function GetTalentTabInfo(i) return ({ "Aflicción", "Demonología", "Destrucción" })[i], "icon", ({ 5, 0, 0 })[i], "file" end
function UnitCharacterPoints() return 2 end

factionsBroken = false
function GetNumFactions() if factionsBroken then error("API rota") end return 2 end
function GetFactionInfo(i)
  if i == 1 then return "Horda", "", 4, 0, 0, 0, false, false, true, false, false end
  return "Orgrimmar", "", 5, 3000, 9000, 4500, false, false, false, false, false
end
FACTION_STANDING_LABEL5 = "Amistoso"

function GetNumGroupMembers() return 0 end
function UnitExists(u) return u == "target" end
function UnitClassification() return "normal" end
function UnitCreatureType() return "Bestia" end
function UnitCanAttack() return true end
function UnitIsPlayer() return false end
function UnitIsDead() return false end
`;

// Serializa una tabla con el mismo formato que WoW usa en WTF\...\SavedVariables.
const SERIALIZER = String.raw`
local function ser(v, out)
  if type(v) == "table" then
    out[#out + 1] = "{\n"
    local n = #v
    for i = 1, n do
      ser(v[i], out)
      out[#out + 1] = ", -- [" .. i .. "]\n"
    end
    for k, val in pairs(v) do
      if not (math.type(k) == "integer" and k >= 1 and k <= n) then
        if type(k) == "string" then out[#out + 1] = "[" .. string.format("%q", k) .. "] = "
        else out[#out + 1] = "[" .. tostring(k) .. "] = " end
        ser(val, out)
        out[#out + 1] = ",\n"
      end
    end
    out[#out + 1] = "}"
  elseif type(v) == "string" then
    out[#out + 1] = string.format("%q", v)
  else
    out[#out + 1] = tostring(v)
  end
end
function SerializeSavedVariables()
  local out = { "\nArkyDB = " }
  ser(ArkyDB, out)
  out[#out + 1] = "\n"
  return table.concat(out)
end
`;

function runLua(L, code, name) {
  if (lauxlib.luaL_loadbuffer(L, to_luastring(code), null, to_luastring(name)) !== lua.LUA_OK ||
      lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) {
    throw new Error(`Lua (${name}): ${lua.lua_tojsstring(L, -1)}`);
  }
  const result = lua.lua_isstring(L, -1) ? lua.lua_tojsstring(L, -1) : lua.lua_toboolean(L, -1);
  lua.lua_pop(L, 1);
  return result;
}

const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
runLua(L, MOCK_API, 'mock');
runLua(L, SERIALIZER, 'serializer');
runLua(L, fs.readFileSync(path.join(ADDON_DIR, 'ArkyAI.lua'), 'utf8'), 'ArkyAI.lua');

(async () => {
try {
  // ---- El addon en el "juego" ----
  runLua(L, 'FireEvent("PLAYER_LOGIN")', 'login');
  // Al entrar la primera vez pone Ctrl+Mayús+S (libre) para enviar los datos y lo guarda.
  assert.equal(runLua(L, 'return bindings["CTRL-SHIFT-S"]', 'default-key'), 'ARKYAI_SYNC');
  assert.equal(runLua(L, 'return tostring(savedBindings)', 'saved-bindings'), '1');
  assert.match(runLua(L, 'return table.concat(chat, "\\n")', 'chat-key'), /atajo listo: pulsa Ctrl-Mayús-S/);
  runLua(L, 'FireEvent("QUEST_LOG_UPDATE"); FireEvent("BAG_UPDATE_DELAYED"); FireEvent("PLAYER_MONEY")', 'burst');
  assert.equal(runLua(L, 'return tostring(#timers)', 'timers'), '1', 'los eventos en ráfaga deben agruparse en una sola instantánea');
  runLua(L, 'RunTimers()', 'run');
  assert.equal(runLua(L, 'return ArkyDB.last', 'last'), 'Arky-Shadowheart');
  assert.match(
    runLua(L, 'return table.concat(chat, "\\n")', 'chat0b'),
    /Escribe \/arky sync para que la app te vea/,
    'la primera vez con un personaje explica cómo enviar los datos',
  );

  runLua(L, 'SlashCmdList.ARKY("estado")', 'estado');
  const chat = runLua(L, 'return table.concat(chat, "\\n")', 'chat');
  assert.match(chat, /3 misiones, 3 habilidades, 2 objetos equipados, 2 tipos de objeto en bolsas/);
  assert.match(chat, /categorías de misiones plegadas/);

  runLua(L, 'SlashCmdList.ARKY("")', 'help');
  const help = runLua(L, 'return table.concat(chat, "\\n")', 'chat2');
  assert.match(help, /^\|cff7ea6ffArky AI\|r: /m, 'los mensajes llevan el nombre nuevo');
  assert.match(help, /v1.0.1 — comandos:/);
  assert.match(help, /\/arky sync/);
  assert.match(help, /\/arky estado/);
  assert.match(help, /Ctrl-Mayús-S — lo mismo que \/arky sync/, 'la ayuda dice qué tecla tiene asignada');
  assert.equal(runLua(L, 'return SLASH_ARKY1', 'slash'), '/arky');

  // Una API que falla no debe borrar los datos buenos anteriores.
  runLua(L, 'factionsBroken = true', 'break');
  // En combate no se recarga (ni con la tecla ni con el comando), pero sí se toma la instantánea.
  runLua(L, 'chat = {}; inCombat = true; ArkyAI_Sync(); SlashCmdList.ARKY("sync"); inCombat = false', 'sync-combat');
  assert.equal(runLua(L, 'return reloaded', 'reloaded-combat'), false);
  assert.match(runLua(L, 'return table.concat(chat, "\\n")', 'chat-combat'), /en combate no se puede recargar/);
  assert.equal(runLua(L, 'return ArkyDB.chars["Arky-Shadowheart"].reason', 'reason-combat'), 'sync');
  runLua(L, 'ArkyAI_Sync()', 'sync-key');
  assert.equal(runLua(L, 'return reloaded', 'reloaded-key'), true, 'la tecla recarga igual que /arky sync');
  runLua(L, 'reloaded = false; SlashCmdList.ARKY("sync")', 'sync');
  assert.equal(runLua(L, 'return reloaded', 'reloaded'), true);
  runLua(L, 'FireEvent("PLAYER_LOGOUT")', 'logout');

  // ---- WoW escribe el archivo ----
  const svText = runLua(L, 'return SerializeSavedVariables()', 'serialize');
  assert.match(svText, /\["chars"\] = \{/);
  assert.match(svText, /, -- \[1\]/);
  assert.match(svText, /^ArkyDB = \{/m);

  // Al salir del juego, a veces WoW ya ha descargado al personaje cuando llega PLAYER_LOGOUT (mochila con
  // 0 huecos, aguante 0): esa foto vacía no debe pisar la última buena. Basta con cualquiera de las dos señales.
  runLua(L, 'realSlots, realStat = C_Container.GetContainerNumSlots, UnitStat', 'save-apis');
  for (const [label, unload] of [
    ['mochila sin huecos', 'C_Container.GetContainerNumSlots = function() return 0 end'],
    ['estadísticas en 0', 'UnitStat = function() return 0, 0 end'],
  ]) {
    runLua(L, `ArkyDB.chars["Arky-Shadowheart"].reason = "antes"; ${unload}; FireEvent("PLAYER_LOGOUT")`, `unloaded-${label}`);
    assert.equal(runLua(L, 'return ArkyDB.chars["Arky-Shadowheart"].reason', `kept-${label}`), 'antes', label);
    assert.equal(runLua(L, 'return #ArkyDB.chars["Arky-Shadowheart"].equipment', `gear-${label}`), '2', label);
    runLua(L, 'C_Container.GetContainerNumSlots, UnitStat = realSlots, realStat', `restore-${label}`);
  }
  runLua(L, 'FireEvent("PLAYER_LOGOUT")', 'logout-loaded');
  assert.equal(runLua(L, 'return ArkyDB.chars["Arky-Shadowheart"].reason', 'logout-again'), 'logout', 'con los datos cargados sí se guarda');

  // Al volver a entrar con un personaje que ya tiene datos guardados no se repite el saludo.
  runLua(L, 'chat = {}; FireEvent("PLAYER_LOGIN")', 'login-again');
  assert.doesNotMatch(
    runLua(L, 'return table.concat(chat, "\\n")', 'chat3b'),
    /arky sync para que/,
    'con datos ya guardados de ese personaje no se repite el saludo',
  );

  // ---- Tecla por defecto ----
  // Si el jugador quitó la tecla, no se vuelve a poner al entrar otra vez.
  runLua(L, 'bindings = {}; chat = {}; FireEvent("PLAYER_LOGIN")', 'login-unbound');
  assert.equal(runLua(L, 'return next(bindings) == nil', 'stays-unbound'), true);
  assert.doesNotMatch(runLua(L, 'return table.concat(chat, "\\n")', 'chat-unbound'), /atajo listo/);
  runLua(L, 'chat = {}; SlashCmdList.ARKY("")', 'help-nokey');
  assert.match(runLua(L, 'return table.concat(chat, "\\n")', 'chat-nokey'), /Puedes poner una tecla para \/arky sync/);
  // Ocupada por otra cosa: no se quita.
  runLua(L, 'ArkyDB.keyDefaulted = nil; bindings = { ["CTRL-SHIFT-S"] = "TOGGLESHEATH" }; FireEvent("PLAYER_LOGIN")', 'login-taken');
  assert.equal(runLua(L, 'return bindings["CTRL-SHIFT-S"]', 'taken'), 'TOGGLESHEATH');
  assert.equal(runLua(L, 'return ArkyDB.keyDefaulted', 'taken-flag'), true);
  // El juego aún no leyó Bindings.xml (addon actualizado con WoW abierto): se espera al próximo inicio.
  runLua(L, 'ArkyDB.keyDefaulted = nil; bindings = {}; bindingCommands = { "MOVEFORWARD" }; FireEvent("PLAYER_LOGIN")', 'login-unknown');
  assert.equal(runLua(L, 'return next(bindings) == nil and ArkyDB.keyDefaulted == nil', 'unknown'), true);
  // En combate (SetBinding no se puede usar) tampoco: se intenta la próxima vez.
  runLua(L, 'bindingCommands = { "MOVEFORWARD", "ARKYAI_SYNC" }; inCombat = true; FireEvent("PLAYER_LOGIN"); inCombat = false', 'login-combat');
  assert.equal(runLua(L, 'return next(bindings) == nil and ArkyDB.keyDefaulted == nil', 'combat-bind'), true);
  runLua(L, 'FireEvent("PLAYER_LOGIN")', 'login-again');
  assert.equal(runLua(L, 'return bindings["CTRL-SHIFT-S"]', 'bound-later'), 'ARKYAI_SYNC');
  const bindingsXml = fs.readFileSync(path.join(ADDON_DIR, 'Bindings.xml'), 'utf8');
  assert.match(bindingsXml, /<Binding name="ARKYAI_SYNC" header="ARKYAI">\s*ArkyAI_Sync\(\)\s*<\/Binding>/);
  assert.equal(runLua(L, 'return BINDING_HEADER_ARKYAI .. " / " .. BINDING_NAME_ARKYAI_SYNC', 'binding-names'),
    'Arky AI / Enviar datos a la app (recarga la interfaz)');

  // ---- La app lo lee ----
  const { ArkyDB } = parseSavedVariables(svText);
  const snap = ArkyDB.chars['Arky-Shadowheart'];
  assert.equal(ArkyDB.schema, 1);
  assert.equal(snap.reason, 'logout');
  assert.equal(snap.character.class, 'Brujo');
  assert.equal(snap.character.classFile, 'WARLOCK');
  assert.equal(snap.character.level, 19);
  assert.equal(snap.location.subzone, 'El Cruce');
  assert.equal(snap.location.continent, 'Kalimdor');
  assert.equal(snap.location.x, 52.3);
  assert.equal(snap.quests.list.length, 3);
  assert.equal(snap.quests.list[1].title, 'Cartas "de amor"\ncon salto');
  assert.equal(snap.quests.list[1].complete, true);
  assert.equal(snap.quests.list[2].group, 3);
  assert.deepEqual(snap.quests.list[0].objectives, [
    { text: 'Lomopelo muerto: 5/8' },
    { text: 'Colmillo: 2/2', done: true },
  ]);
  assert.deepEqual(snap.quests.collapsedHeaders, ['Mazmorras']);
  assert.deepEqual(snap.skills[0], { name: 'Sastrería', rank: 75, max: 150, group: 'Profesiones' });
  assert.deepEqual(snap.equipment.map((e) => e.slot), ['Cabeza', 'Mano derecha']);
  // 0.1.5: equipo con ranura interna, nivel, nivel requerido y estadísticas (sin las que valen 0).
  assert.deepEqual(snap.equipment[0], {
    slot: 'Cabeza', slotKey: 'HeadSlot', item: 'Capucha de tela', id: 100, quality: 2,
    equipLoc: 'INVTYPE_HEAD', classID: 4, subclassID: 1, ilvl: 18, reqLevel: 13, stats: { STAMINA: 4, INTELLECT: 3 },
  });
  assert.deepEqual(snap.equipment[1].stats, { INTELLECT: 9 });
  assert.equal(snap.bags.items[0].equipLoc, undefined, 'lo que no se equipa no lleva datos de equipo');
  assert.equal(snap.stats.primary[0], 31, 'en JS la lista empieza en 0');
  assert.equal(snap.stats.primaryNames[0], 'Fuerza');
  assert.equal(snap.stats.primaryNames[1], '', 'sin hueco si falta un nombre');
  assert.equal(snap.stats.armor, 320);
  assert.equal(snap.stats.attackPower, 45);
  assert.equal(snap.stats.spellPower, 25);
  assert.equal(snap.stats.crit, 5.12);
  assert.equal(snap.stats.labels.STAMINA, 'Aguante');
  assert.deepEqual(snap.bags.items[0], {
    name: 'Agua refrescante',
    count: 8,
    quality: 1,
    id: 1,
    type: 'Consumible',
    subType: 'Comida y bebida',
    classID: 0,
    subclassID: 5,
  });
  assert.equal(snap.bags.free, 3);
  assert.deepEqual(snap.talents.trees[0], { name: 'Aflicción', points: 5 });
  assert.equal(snap.reputations[0].standing, 'Amistoso', 'se conservan las reputaciones buenas anteriores');
  assert.match(snap.errors[0], /^reputations: /);
  assert.equal(snap.target.name, 'Jabaespín');

  // ---- Texto para la IA ----
  const base = wow.buildContextText(snap, '¿qué misión hago?', { updatedAt: Date.now() - 5 * 60000 });
  assert.match(base, /hace 5 min/);
  assert.match(base, /Personaje: Arky de Shadowheart, Orco Brujo \(Horda\), nivel 19/);
  assert.match(base, /Oro: 3o 20p 5c/);
  assert.match(base, /Ubicación: Kalimdor › Los Baldíos › El Cruce \(coordenadas 52\.3, 30\.1\)/);
  assert.match(base, /\[14\] Lomopelos de la llanura \(Los Baldíos\): Lomopelo muerto: 5\/8; Colmillo: 2\/2 ✓/);
  assert.match(base, /COMPLETA, lista para entregar/);
  assert.match(base, /\[grupo de 3\]/);
  assert.match(base, /Profesiones: Sastrería 75\/150, Encantamiento 40\/75/);
  assert.match(base, /categorías plegadas/);
  // Equipo, bolsas, talentos y objetivo van siempre, pregunte lo que pregunte
  // (antes faltaban en preguntas como "¿qué llevo puesto?" o "dame un resumen").
  for (const q of ['¿qué llevo puesto?', 'dame un resumen de mi personaje', 'y eso?', '']) {
    const t = wow.buildContextText(snap, q);
    assert.match(
      t,
      /Equipo puesto:\n- Cabeza: Capucha de tela \(verde; nivel de objeto 18; [^)]*\)\n- Mano derecha: Bastón del ocaso \(azul; nivel de objeto 24; [^)]*\)/,
      q,
    );
    assert.match(t, /Bolsas \(3\/6 huecos libres\): Agua refrescante x8, Paño de lino x12/, q);
    assert.match(t, /Talentos: Aflicción 5, Demonología 0, Destrucción 0; 2 puntos sin gastar/, q);
    assert.match(t, /Objetivo seleccionado: Jabaespín, nivel 14, Bestia, hostil/, q);
  }
  // Pocas reputaciones: van siempre. Muchas: solo si la pregunta trata de eso.
  assert.match(base, /Reputaciones: Orgrimmar Amistoso \(1500\/6000\)/);
  const manyReps = {
    ...snap,
    reputations: Array.from({ length: 20 }, (_, k) => ({ name: `Facción ${k}`, standing: 'Neutral', value: 0, max: 3000 })),
  };
  assert.match(wow.buildContextText(manyReps, '¿qué misión hago?'), /Hay 20 reputaciones guardadas/);
  assert.match(wow.buildContextText(manyReps, '¿cómo subo reputación?'), /Reputaciones: Facción 0 Neutral/);

  // Foto de un addon antiguo tomada con el personaje ya descargado (mochila con 0 huecos): la IA no debe
  // creerse que va sin equipo, sin bolsas, sin oro y con las estadísticas en 0.
  const unloadedSnap = {
    ...snap,
    character: { ...snap.character, money: 0, xp: 0, xpMax: 0 },
    equipment: [],
    bags: { items: [], slots: 0, free: 0 },
    stats: { primary: [0, 0, 0, 0, 0], primaryNames: ['Fuerza', 'Agilidad', 'Aguante', 'Intelecto', 'Espíritu'], armor: 0 },
  };
  const unloadedText = wow.buildContextText(unloadedSnap, '¿qué llevo puesto?');
  assert.match(unloadedText, /Personaje: Arky de Shadowheart, Orco Brujo \(Horda\), nivel 19\./);
  assert.match(unloadedText, /el juego ya no daba el equipo, las bolsas, el oro/);
  assert.doesNotMatch(unloadedText, /Oro:|Equipo puesto|Bolsas \(|Estadísticas del personaje/);
  assert.match(unloadedText, /Misiones \(3\)/, 'las misiones sí siguen');
  assert.doesNotMatch(wow.buildContextText({ ...snap, equipment: [] }, ''), /ya no daba/, 'sin equipo de verdad no hay aviso');
  assert.match(wow.buildContextText({ ...snap, equipment: [] }, ''), /Equipo puesto: nada\./);

  // ---- Vigilancia e instalación en una carpeta de WoW falsa ----
  const fakeWow = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-wow-'));
  fs.mkdirSync(path.join(fakeWow, 'Interface', 'AddOns'), { recursive: true });
  const svDir = path.join(fakeWow, 'WTF', 'Account', '12345#1', 'SavedVariables');
  fs.mkdirSync(svDir, { recursive: true });

  assert.deepEqual(wow.addonStatus(fakeWow, ADDON_DIR), {
    wowFound: true, installedVersion: '', bundledVersion: '1.0.1',
  });
  const installed = wow.installAddon(fakeWow, ADDON_DIR);
  assert.deepEqual(installed, { version: '1.0.1' });
  assert.equal(installed.version, wow.addonStatus(fakeWow, ADDON_DIR).bundledVersion);
  assert.ok(fs.existsSync(path.join(fakeWow, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.lua')));
  assert.ok(fs.existsSync(path.join(fakeWow, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.toc')));
  assert.ok(fs.existsSync(path.join(fakeWow, 'Interface', 'AddOns', 'ArkyAI', 'Bindings.xml')));
  assert.deepEqual(wow.addonStatus(fakeWow, ADDON_DIR), {
    wowFound: true, installedVersion: '1.0.1', bundledVersion: '1.0.1',
  });
  assert.throws(() => wow.installAddon(path.join(fakeWow, 'no-existe'), ADDON_DIR), /No encuentro la carpeta/);

  // ---- Elegir la carpeta de WoW: vale la de "World of Warcraft", la de _forever_ o algo de dentro ----
  const wowRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-wowroot-'));
  const forever = path.join(wowRoot, '_forever_');
  fs.mkdirSync(path.join(forever, 'WTF'), { recursive: true });
  assert.equal(wow.normalizeWowPath(wowRoot), forever, 'la raíz entra en _forever_');
  assert.equal(wow.normalizeWowPath(`"${wowRoot}\\"`), forever, 'con comillas y barra final');
  assert.equal(wow.normalizeWowPath(forever), forever);
  assert.equal(wow.normalizeWowPath(path.join(forever, 'WTF')), forever, 'desde WTF sube a _forever_');
  assert.equal(wow.normalizeWowPath(path.join(fakeWow, 'Interface', 'AddOns')), fakeWow, 'desde AddOns sube dos');
  assert.equal(wow.normalizeWowPath(os.tmpdir()), '', 'una carpeta cualquiera no vale');
  // Recién instalado (solo el .exe, aún sin Interface ni WTF) también vale, y se puede instalar el addon.
  const bare = path.join(wowRoot, 'bare');
  fs.mkdirSync(bare);
  fs.writeFileSync(path.join(bare, 'Wow.exe'), '');
  assert.equal(wow.isWowFolder(bare), true);
  assert.equal(wow.installAddon(bare, ADDON_DIR).version, '1.0.1');
  assert.ok(fs.existsSync(path.join(bare, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.toc')));
  fs.rmSync(wowRoot, { recursive: true, force: true });

  // ---- Versiones (para actualizar el addon solo cuando la app trae uno más nuevo) ----
  assert.ok(wow.compareVersions('0.2.1', '0.2.0') > 0);
  assert.ok(wow.compareVersions('0.10.0', '0.9.9') > 0);
  assert.equal(wow.compareVersions('0.2.0', '0.2'), 0);
  assert.ok(wow.compareVersions('0.1.5', '0.2.0') < 0);

  const updates = [];
  const watcher = wow.createContextWatcher({ getWowPath: () => fakeWow, onChange: (s) => updates.push(s) });
  watcher.start();
  assert.equal(updates.at(-1).available, false);
  fs.writeFileSync(path.join(svDir, 'ArkyAI.lua'), svText, 'utf8');
  watcher.refresh();
  const summary = updates.at(-1);
  assert.equal(summary.available, true);
  assert.equal(path.basename(summary.file), 'ArkyAI.lua');
  assert.equal(summary.character.name, 'Arky');
  assert.deepEqual(summary.counts, {
    quests: 3,
    questsReady: 1,
    skills: 3,
    equipment: 2,
    equipmentLow: 0,
    bagItems: 2,
    bagFree: 3,
    bagSlots: 6,
  });
  assert.equal(summary.character.x, 52.3);
  // Listas para el panel derecho.
  const { turnIn: _turnIn, ...quest0 } = summary.details.quests[0];
  assert.deepEqual(quest0, {
    id: 845, title: 'Lomopelos de la llanura', level: 14, zone: 'Los Baldíos', group: 0, complete: false, failed: false,
    objectives: [{ text: 'Lomopelo muerto: 5/8', done: false }, { text: 'Colmillo: 2/2', done: true }],
  });
  assert.equal(summary.details.quests[1].complete, true);
  // Puntos de entrega de QuestieDB: se prefiere la zona donde está el jugador (1413) y se salta (-1, -1).
  assert.equal(summary.questieDB, true);
  assert.deepEqual(summary.details.quests[0].turnIn, {
    kind: 'npc', name: 'Sergra Darkthorn', sub: '', zone: 'Los Baldíos', x: 52.2, y: 31, mapID: 1413,
    way: '/way #1413 52.2 31 Sergra Darkthorn',
  });
  assert.equal(summary.details.quests[1].turnIn.kind, 'object');
  assert.equal(summary.details.quests[1].turnIn.way, '/way #1413 45.5 60 Buzón');
  assert.equal(summary.details.quests[2].turnIn, null, 'sin datos de entrega, no se inventa nada');
  const ctxText = wow.buildContextText(snap, '¿dónde entrego?');
  assert.match(ctxText, /COMPLETA, lista para entregar\. Se entrega a Buzón \(objeto\) en Los Baldíos \(45\.5, 60\); waypoint: `\/way #1413 45\.5 60 Buzón`/);
  assert.match(ctxText, /Se entrega a Sergra Darkthorn en Los Baldíos \(52\.2, 31\)/);
  assert.deepEqual(summary.details.items[0], {
    id: 1, name: 'Agua refrescante', count: 8, quality: 1, type: 'Consumible', subType: 'Comida y bebida', classId: 0,
  });
  assert.equal(summary.details.items[1].type, 'Objetos comerciables');
  assert.deepEqual(summary.details.equipment[1], {
    id: 1600, slot: 'Mano derecha', name: 'Bastón del ocaso', quality: 3, slotKey: 'MainHandSlot',
    equipLoc: 'INVTYPE_2HWEAPON', classId: 2, subclassId: 10, ilvl: 24, reqLevel: 19, stats: { INTELLECT: 9 },
  });
  assert.equal(summary.stats.armor, 320);
  assert.equal(summary.stats.labels.INTELLECT, 'Intelecto');
  assert.match(ctxText, /Cabeza: Capucha de tela \(verde; nivel de objeto 18; requiere nivel 13; Aguante \+4, Intelecto \+3\)/);
  assert.match(ctxText, /Estadísticas del personaje: Fuerza 31, .*armadura 320/);
  assert.equal(summary.character.resting, true);
  // Iconos: retrato de raza según sexo, icono de clase y profesiones reconocidas por su nombre.
  assert.equal(summary.character.portrait, 'achievement_character_orc_female');
  assert.equal(summary.character.classIcon, 'classicon_warlock');
  assert.deepEqual(
    summary.professions.map((p) => [p.name, p.icon, p.rank]),
    [['Sastrería', 'trade_tailoring', 75], ['Encantamiento', 'trade_engraving', 40], ['Cocina', 'inv_misc_food_15', 1]],
  );
  assert.match(watcher.contextFor('hola'), /Lomopelos de la llanura/);

  // Archivo a medio escribir: no rompe, avisa y se recupera en la siguiente lectura.
  fs.writeFileSync(path.join(svDir, 'ArkyAI.lua'), svText.slice(0, 200), 'utf8');
  watcher.refresh();
  assert.equal(updates.at(-1).available, false);
  assert.match(updates.at(-1).error, /No se pudo leer/);
  fs.writeFileSync(path.join(svDir, 'ArkyAI.lua'), svText, 'utf8');
  watcher.refresh();
  assert.equal(updates.at(-1).available, true);
  // Si se borra el addon de AddOns, las SavedVariables siguen ahí pero ya no se usan.
  const addonDir = path.join(fakeWow, 'Interface', 'AddOns', 'ArkyAI');
  fs.rmSync(addonDir, { recursive: true, force: true });
  watcher.refresh();
  assert.equal(updates.at(-1).available, false, 'sin el addon instalado no se muestran datos viejos');
  assert.equal(watcher.contextFor('hola'), '', 'ni se mandan a la IA');
  assert.equal(wow.addonStatus(fakeWow, ADDON_DIR).installedVersion, '');
  wow.installAddon(fakeWow, ADDON_DIR);
  watcher.refresh();
  assert.equal(updates.at(-1).available, true, 'al reinstalarlo vuelven los datos');
  watcher.stop();
  fs.rmSync(fakeWow, { recursive: true, force: true });

  // ---- Formato real de WoW con escapes \ddd y comentarios ----
  const real = parseSavedVariables('\nX = {\n["a\\195\\173"] = "l\\195\\173nea\\\nsig",\n["n"] = -1.5e2,\n{\n"x", -- [1]\n}, -- [1]\n}\nY = nil\n');
  assert.deepEqual(real, { X: { 1: ['x'], 'aí': 'línea\nsig', n: -150 }, Y: null });

  // Mapeo de iconos con nombres reales de WoW Forever (esMX) y casos raros.
  const icons = require('../electron/wow-icons.cjs');
  assert.equal(icons.professionIcon('Minería'), 'trade_mining');
  assert.equal(icons.professionIcon('Desuello'), 'inv_misc_pelt_wolf_01');
  assert.equal(icons.professionIcon('Primeros auxilios'), 'spell_holy_sealofsacrifice');
  assert.equal(icons.professionIcon('Pesca'), 'trade_fishing');
  assert.equal(icons.professionIcon('PELETERÍA'), 'trade_leatherworking');
  assert.equal(icons.professionIcon('Bastones'), null);
  assert.equal(icons.racePortrait('Scourge', 2), 'achievement_character_undead_male');
  assert.equal(icons.racePortrait('Goblin', 2), null);
  assert.equal(icons.racePortrait('Orc', undefined), 'achievement_character_orc_male');

  // ---- Iconos de objetos (Wowhead simulado) ----
  const { createItemIconCache } = require('../electron/item-icons.cjs');
  const iconFile = path.join(os.tmpdir(), `arky-icons-${process.pid}.json`);
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    const id = Number(url.split('/').pop());
    if (url.includes('/forever/') && id === 2) return { ok: false, json: async () => ({}) }; // no está en Forever
    if (id === 3) return { ok: true, json: async () => ({ icon: '../../malicioso' }) }; // nombre no válido
    if (id === 4) return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => ({ icon: `INV_Test_${id}` }) };
  };
  const iconCache = createItemIconCache({ file: iconFile, fetchImpl: fakeFetch });
  const got = await iconCache.get([1, 2, 3, 4, 1, 'x', -5]);
  assert.deepEqual(got, { 1: 'inv_test_1', 2: 'inv_test_2', 3: null, 4: null });
  assert.ok(calls.some((u) => u.includes('/classic/tooltip/item/2')), 'si Forever falla, prueba Classic');
  const before = calls.length;
  await iconCache.get([1, 2, 4]);
  assert.equal(calls.length, before, 'lo ya buscado (y lo no encontrado hace poco) sale de la caché');
  await new Promise((r) => setTimeout(r, 700)); // la caché se guarda en disco con un pequeño retraso
  const fromDisk = createItemIconCache({ file: iconFile, fetchImpl: async () => { throw new Error('no debería pedir nada'); } });
  assert.deepEqual(await fromDisk.get([1, 2]), { 1: 'inv_test_1', 2: 'inv_test_2' });
  fs.rmSync(iconFile, { force: true });

  // ---- Almacén de imágenes de iconos (CDN simulados) ----
  const { createIconStore } = require('../electron/icon-store.cjs');
  const iconDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-icon-store-'));
  const QMARK = Buffer.from('imagen-interrogacion');
  const img = (buf) => ({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => buf });
  const imgCalls = [];
  let concurrent = 0;
  let maxConcurrent = 0;
  const imgFetch = async (url) => {
    imgCalls.push(url);
    concurrent++;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    await new Promise((r) => setTimeout(r, 5));
    concurrent--;
    if (url.includes('worldofwarcraft.com')) {
      if (url.includes('inv_misc_questionmark') || url.includes('solo_wowhead')) return img(QMARK); // el "?" de Blizzard
      if (url.includes('no_existe')) return { ok: false };
      return img(Buffer.from(`blizzard:${url.split('/').pop()}`));
    }
    if (url.includes('zamimg.com') && url.includes('solo_wowhead')) return img(Buffer.from('wowhead:solo_wowhead'));
    return { ok: false };
  };
  const store = createIconStore({ dir: iconDir, fetchImpl: imgFetch });
  assert.equal(String(await store.get('inv_sword_04', 36)), 'blizzard:inv_sword_04.jpg');
  assert.equal(String(await store.get('solo_wowhead', 36)), 'wowhead:solo_wowhead', 'si Blizzard da su "?", se usa Wowhead');
  assert.ok(imgCalls.some((u) => u.includes('wow.zamimg.com/images/wow/icons/medium/solo_wowhead.jpg')));
  assert.equal(await store.get('no_existe', 36), null);
  assert.equal(await store.get('../../secreto', 36), null, 'nombres raros no se aceptan');
  assert.equal(await store.get('inv_sword_04', 99), null, 'tamaño no válido');
  assert.ok(fs.existsSync(path.join(iconDir, '36', 'inv_sword_04.jpg')), 'se guarda en disco');
  const callsBefore = imgCalls.length;
  assert.equal(String(await store.get('inv_sword_04', 36)), 'blizzard:inv_sword_04.jpg');
  assert.equal(imgCalls.length, callsBefore, 'la segunda vez sale del disco');
  await Promise.all(Array.from({ length: 20 }, (_, k) => store.get(`icono_${k}`, 18)));
  assert.ok(maxConcurrent <= 6, `como mucho 6 descargas a la vez (hubo ${maxConcurrent})`);
  // El protocolo arky-icon://icon/<tamaño>/<nombre> entrega la imagen (y 404 si no existe).
  const { iconProtocolHandler } = require('../electron/icon-store.cjs');
  const handler = iconProtocolHandler(store);
  const okRes = await handler({ url: 'arky-icon://icon/36/inv_sword_04' });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('content-type'), 'image/jpeg');
  assert.equal(Buffer.from(await okRes.arrayBuffer()).toString(), 'blizzard:inv_sword_04.jpg');
  assert.equal((await handler({ url: 'arky-icon://icon/36/no_existe' })).status, 404);
  fs.rmSync(iconDir, { recursive: true, force: true });

  // Addons de waypoints: se miran en Interface\AddOns y la IA sugiere uno si no hay ninguno.
  const { buildSystemPrompt } = require('../electron/prompt.cjs');
  const wpWow = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-wp-'));
  const wpAddons = path.join(wpWow, 'Interface', 'AddOns');
  fs.mkdirSync(path.join(wpAddons, 'TomTom'), { recursive: true }); // carpeta sin .toc: no cuenta
  assert.deepEqual(wow.waypointAddons(wpWow), []);
  assert.equal(wow.waypointAddons(''), null, 'sin carpeta de WoW no se sabe');
  const noneText = buildSystemPrompt({}, '', '', { waypointAddons: [] });
  assert.match(noneText, /no tiene instalado ni Shortest Path Forever ni TomTom/);
  assert.match(noneText, /sugiriendo instalar Shortest Path Forever/);
  fs.writeFileSync(path.join(wpAddons, 'TomTom', 'TomTom_Vanilla.toc'), '## Title: TomTom\n');
  fs.mkdirSync(path.join(wpAddons, 'ShortestPathForever'));
  fs.writeFileSync(path.join(wpAddons, 'ShortestPathForever', 'ShortestPathForever.toc'), '## Title: SPF\n');
  const found = wow.waypointAddons(wpWow);
  assert.deepEqual(found.map((a) => a.id), ['shortestPath', 'tomtom']);
  const someText = buildSystemPrompt({}, '', '', { waypointAddons: found });
  assert.match(someText, /instalados: Shortest Path Forever y TomTom/);
  assert.doesNotMatch(someText, /sugiriendo instalar/);
  assert.doesNotMatch(buildSystemPrompt({}, '', ''), /Addons de waypoints/, 'sin dato no se dice nada');
  fs.rmSync(wpWow, { recursive: true, force: true });

  console.log('OK: todas las pruebas del addon pasaron');
} catch (err) {
  console.error('FALLO:', err);
  process.exitCode = 1;
}
})();
