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
const auction = require('../electron/auction.cjs');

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
function FireEvent(ev, ...)
  for _, f in ipairs(frames) do
    if f.events[ev] and f.scripts.OnEvent then f.scripts.OnEvent(f, ev, ...) end
  end
end
function RunOnUpdate(elapsed)
  for _, f in ipairs(frames) do
    if f.scripts.OnUpdate then f.scripts.OnUpdate(f, elapsed) end
  end
end
timers = {}
C_Timer = { After = function(_, fn) timers[#timers + 1] = fn end }
function RunTimers() local t = timers; timers = {}; for _, fn in ipairs(t) do fn() end end
-- El resumen de muerte del juego: recap = { id, events } (el primero, el golpe final); nil si no hay.
recap = nil
C_DeathRecap = {
  GetRecapLink = function() return recap and ("|cffff0000|Hdeath:" .. recap.id .. "|h[Has muerto]|h|r") end,
  GetRecapEvents = function() return recap and recap.events end,
}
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
bindingSet = 1
function GetCurrentBindingSet() return bindingSet end
function GetBindingText(k) return (k:gsub("CTRL", "Ctrl"):gsub("ALT", "Alt"):gsub("SHIFT", "Mayús")) end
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

// Auctionator simulado: su API pública y su tabla de precios (Auctionator.Database.db).
const AUCTIONATOR_MOCK = String.raw`
SCAN_DAY_0 = os.time({ year = 2020, month = 1, day = 1, hour = 0 })
TODAY = math.floor((os.time() - SCAN_DAY_0) / 86400)
local today, yesterday = tostring(TODAY), tostring(TODAY - 1)
apiCalls = {}
Auctionator = {
  API = { v1 = {
    GetAuctionPriceByItemLink = function(caller, link)
      apiCalls[#apiCalls + 1] = caller
      if link:find("item:2|", 1, true) then return 120 end
      return nil
    end,
    GetAuctionAgeByItemLink = function(_, link)
      if link:find("item:2|", 1, true) then return 1 end
    end,
  } },
  State = { CurrentRealm = "Shadowheart Horde", CurrentVersion = "354" },
  Constants = { SCAN_DAY_0 = SCAN_DAY_0 },
  Utilities = { SuffixesToLabel = { ["del oso"] = 7 } },
  Database = { db = {
    ["2"] = { m = 120, h = { [today] = 130, [yesterday] = 150 }, l = {}, a = { [today] = 340 } },
    ["2589"] = { m = 95, h = { [today] = 95 }, l = {}, a = { [today] = 12 } },
    ["gr:15000:7"] = { m = 55000, h = { [yesterday] = 55000 }, l = {}, a = {} },
    ["gr:15000:99"] = { m = 1, h = { [today] = 1 } },   -- sufijo desconocido: sin nombre
    ["p:123"] = { m = 5, h = { [today] = 5 } },         -- mascota: no se exporta
    ["999"] = { m = 0, h = {} },                        -- sin precio
    ["777"] = { m = 500, h = { [today] = 500 } },       -- el juego aún no tiene su nombre
    suffixes = true,
    version = 2,
  } },
}
local NAMES = { [2] = "Paño de lino", [2589] = "Tela de lino", [15000] = "Capa de bandido" }
requested = {}
C_Item = {
  GetItemNameByID = function(id) return NAMES[id] end,
  RequestLoadItemDataByID = function(id) requested[#requested + 1] = id end,
}
-- Precio de venta a un vendedor (11.º valor de GetItemInfo) para el agua.
local realGetItemInfo = GetItemInfo
function GetItemInfo(item)
  if type(item) == "string" and item:find("item:1|", 1, true) then
    return "Agua refrescante", item, 1, 5, 1, "Consumible", "Comida y bebida", 20, "", 0, 25
  end
  return realGetItemInfo(item)
end
function ForgetName(id) NAMES[id] = nil end
-- Mercado (addon 1.0.6): de cada objeto, GetItemInfo (si el juego lo tiene) y GetItemInfoInstant (siempre).
C_Item.GetItemInfo = function(id)
  local n = type(id) == "number" and NAMES[id]
  if not n then return nil end
  local cloak = id == 15000
  return n, "|Hitem:" .. id .. "|h", cloak and 2 or 1, cloak and 22 or 5, cloak and 17 or 1, nil, nil, 20, "", 0, cloak and 1800 or 10
end
local realInstant = GetItemInfoInstant
function GetItemInfoInstant(item)
  if item == 2589 then return item, "Objetos comerciables", "Tela", "", 132889, 7, 5 end
  if item == 15000 then return item, "Armadura", "Tela", "INVTYPE_CLOAK", 133762, 4, 1 end
  return realInstant(item)
end
INVTYPE_CLOAK = "Espalda"
-- Lo que sabe usar (addon 1.0.6): tela, cuero y dagas; y el retrato nuevo de su raza (un trozo de una textura).
local KNOWN_SPELLS = { [9078] = true, [9077] = true, [1180] = true }
function IsPlayerSpell(id) return KNOWN_SPELLS[id] == true end
C_Texture = { GetAtlasInfo = function(name)
  if name == "raceicon128-orc-female" then
    return { file = 1662186, leftTexCoord = 0.25, rightTexCoord = 0.375, topTexCoord = 0.5, bottomTexCoord = 0.625, width = 128, height = 128 }
  end
end }
-- El archivo de Auctionator (Auctionator.lua) con su tabla de precios sin comprimir (como las versiones antiguas).
local function luaser(v, out)
  if type(v) == "table" then
    out[#out + 1] = "{\n"
    for k, val in pairs(v) do
      out[#out + 1] = type(k) == "string" and ("[" .. string.format("%q", k) .. "] = ") or ("[" .. tostring(k) .. "] = ")
      luaser(val, out)
      out[#out + 1] = ",\n"
    end
    out[#out + 1] = "}"
  elseif type(v) == "string" then
    out[#out + 1] = string.format("%q", v)
  else
    out[#out + 1] = tostring(v)
  end
end
function AuctionatorSV()
  local out = { "AUCTIONATOR_SAVEDVARS = {\n[\"TimeOfLastBrowseScan\"] = " .. os.time() .. ",\n}\nAUCTIONATOR_PRICE_DATABASE = {\n[\"__dbversion\"] = 8,\n[\"Shadowheart Horde\"] = " }
  luaser(Auctionator.Database.db, out)
  out[#out + 1] = ",\n}\n"
  return table.concat(out)
end
local realBagInfo = C_Container.GetContainerItemInfo
C_Container.GetContainerItemInfo = function(bag, slot)
  local info = realBagInfo(bag, slot)
  if info then info.isBound = info.itemID == 1 end
  return info
end
`;

// Huellas simulado: reloj, posición, formas de moverse, saltos, exploración del mapa y botín.
const HUELLAS_MOCK = String.raw`
NOW = os.time({ year = 2026, month = 11, day = 27, hour = 20, min = 0, sec = 0 })
function time() return NOW end
function date(fmt, t) return os.date(fmt, t or NOW) end
gameTime = 1000
function GetTime() return gameTime end
tickers = {}
C_Timer.NewTicker = function(_, fn) tickers[#tickers + 1] = fn; return {} end
function Tick(sec, n)
  for _ = 1, n or 1 do
    gameTime = gameTime + sec; NOW = NOW + sec
    for _, fn in ipairs(tickers) do fn() end
  end
end
function RunAllTimers() local guard = 0; while #timers > 0 and guard < 500 do RunTimers(); guard = guard + 1 end end
posX, posY, world = 100, 100, 1
function UnitPosition() if posX then return posY, posX, 0, world end end
mounted, swimming, taxi, ghost, afk, falling = false, false, false, false, false, false
function IsMounted() return mounted end
function IsSwimming() return swimming end
function UnitOnTaxi() return taxi end
function UnitIsGhost() return ghost end
function UnitIsAFK() return afk end
function IsFalling() return falling end
fighting = false
function UnitAffectingCombat() return fighting end
hp = 100
function UnitHealth() return hp end
function GetUnitSpeed() return 7 end
hooks = {}
function hooksecurefunc(name, fn) hooks[name] = fn end
sub, zone = "El Cruce", "Los Baldíos"
function GetSubZoneText() return sub end
function GetRealZoneText() return zone end
inInstance = false
function IsInInstance() if inInstance then return true, "party" end return false, "none" end
function GetInstanceInfo() return "Cuevas de los Lamentos", "party" end
resting = false
function IsResting() return resting end
money = 1000
function GetMoney() return money end
xpNow = 1234
function UnitXP() return xpNow end
LOOT_ITEM_SELF = "Recibes botín: %s."
LOOT_ITEM_SELF_MULTIPLE = "Recibes botín: %sx%d."
targetGUID = nil
function UnitGUID(u) if u == "player" then return "Player-1-ABC" elseif u == "target" then return targetGUID end end
function UnitIsTapDenied() return false end
fishing = false
function IsFishingLoot() return fishing end
-- El botín abierto: { nombre, cantidad, id } (y monedas, sin id).
loot = { { "Pargo de lodo", 1, 6291 } }
function GetNumLootItems() return #loot end
function GetLootSlotInfo(slot)
  local it = loot[slot]
  return "icon", it[1], it[2], nil, 1, false, false, nil, true, it[3] == nil
end
function GetLootSlotLink(slot)
  local it = loot[slot]
  if it[3] then return "|cffffffff|Hitem:" .. it[3] .. "::::::::|h[" .. it[1] .. "]|h|r" end
end
-- Recolección, misiones y profesiones (1.0.8).
spellNames = { [2575] = "Minería", [2576] = "Minería", [2366] = "Herboristería", [8613] = "Desollar", [77777] = "Herboristería" }
function GetSpellInfo(id) return spellNames[id] end
questTitle, questNow = nil, nil
function GetTitleText() return questTitle end
function GetQuestID() return questNow end
SKILL_RANK_UP = "Tu habilidad en %s ha aumentado a %d."
LOOT_ITEM_CREATED_SELF = "Creas: %s."
LOOT_ITEM_CREATED_SELF_MULTIPLE = "Creas: %sx%d."
-- Explorado antes de instalar: Cerrotajo, en Durotar. El Cruce no.
C_Map.GetMapChildrenInfo = function(cont) if cont == 1414 then return { { mapID = 1411, name = "Durotar" } } end return {} end
C_MapExplorationInfo = { GetExploredAreaIDsAtPosition = function(mapID) if mapID == 1411 then return { 362 } end end }
C_Map.GetAreaInfo = function(id) if id == 362 then return "Cerrotajo" end end
function CreateVector2D(x, y) return { x = x, y = y } end
-- Traza: Los Baldíos (1413) ocupa de 0,1 a 0,3 a lo ancho y de 0,4 a 0,7 a lo alto del mapa de Azeroth
-- (1002 x 668); en el suyo estás en (posX, posY) / 1000.
C_Map.GetMapArtLayers = function(id)
  if id == 947 or id == 1454 then return { { layerWidth = 1002, layerHeight = 668, tileWidth = 256, tileHeight = 256 } } end
end
local rects = { [1411] = { 0.28, 0.32, 0.4, 0.5 }, [1413] = { 0.1, 0.3, 0.4, 0.7 }, [1414] = { 0.05, 0.45, 0.1, 0.9 }, [1454] = { 0.28, 0.3, 0.42, 0.45 } }
C_Map.GetMapRectOnMap = function(id, top) local r = top == 947 and rects[id]; if r then return r[1], r[2], r[3], r[4] end end
-- Mapa en la app: las esquinas de Kalimdor en yardas (el de los Reinos del Este no lo da) y las piezas de Orgrimmar.
C_Map.GetWorldPosFromMapPos = function(id, v)
  if id == 1414 then return 1, { GetXY = function() return 12800 - v.y * 24533, 17066 - v.x * 36800 end } end
end
C_Map.GetMapArtLayerTextures = function(id) if id == 1454 then return { 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112 } end end
C_Map.GetPlayerMapPosition = function()
  if posX then return { GetXY = function() return posX / 1000, posY / 1000 end } end
end
ArkyDB = {}
`;

function testHuellas() {
  const H = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(H);
  runLua(H, MOCK_API, 'mock');
  runLua(H, SERIALIZER, 'serializer');
  runLua(H, HUELLAS_MOCK, 'huellas-mock');
  runLua(H, fs.readFileSync(path.join(ADDON_DIR, 'ArkyAI.lua'), 'utf8'), 'ArkyAI.lua');
  const get = (expr) => runLua(H, `return tostring(${expr})`, 'h-get');
  const day = 'ArkyDB.huellas["Arky-Shadowheart"].dias["2026-11-27"]';

  runLua(H, 'FireEvent("PLAYER_LOGIN"); RunAllTimers()', 'h-login');
  const sitios = 'ArkyDB.huellas["Arky-Shadowheart"].sitios';
  assert.equal(get(`${sitios}["Cerrotajo"]`), 'antes', 'lo explorado al instalar no es primera vez');
  assert.equal(get(`${sitios}["Durotar"]`), 'antes', 'y su zona tampoco');
  assert.equal(get(`${sitios}["El Cruce"]`), '2026-11-27', 'lo pisado mientras se miraba el mapa es de hoy');
  assert.equal(get(`${day}.ruta[1][2]`), 'El Cruce');
  // El mapa en la app: Kalimdor (continente 1) con sus esquinas y su sitio, y Orgrimmar con sus 12 piezas.
  assert.equal(get('#ArkyDB.mapa.continentes'), '1', 'solo los continentes que el juego da');
  assert.equal(['1', '2', '3', '4', '5', '6', '7'].map((i) => get(`ArkyDB.mapa.continentes[1][${i}]`)).join(' '), '1 1414 12800 17066 -11733 -19734 0.05');
  assert.equal(get('ArkyDB.mapa.ciudades[1][1]') + ' ' + get('#ArkyDB.mapa.ciudades[1][10]'), '1454 12');
  assert.equal(get('ArkyDB.mapa.zonas[1][1]') + ' ' + get('#ArkyDB.mapa.zonas'), '1411 1', 'las zonas con su sitio (Durotar)');

  // A pie: 7 yardas por segundo durante 20 s (10 lecturas de 2 s).
  runLua(H, 'for _ = 1, 10 do posX = posX + 14; Tick(2) end', 'h-walk');
  assert.equal(Math.round(Number(get(`${day}.m.pie`))), 128, '140 yardas son 128 m');
  const traza = `${day}.traza`;
  assert.equal(get(`#${traza}`), '1', 'la traza: una línea mientras caminas');
  assert.equal(get(`#${traza}[1]`), '13', 'y recta: su letra y dos puntos');
  // Montura y un teletransporte (piedra de hogar), que no cuenta.
  runLua(H, 'mounted = true; for _ = 1, 5 do posX = posX + 28; Tick(2) end; posX = posX + 5000; Tick(2); mounted = false', 'h-mount');
  assert.equal(Math.round(Number(get(`${day}.m.montura`))), 128);
  assert.equal(get(`#${traza}[1]`), '13', 'a caballo por la misma recta sigue con dos puntos');
  assert.equal(get(`#${traza}`), '2', 'la piedra de hogar corta la línea');
  // Nadando.
  runLua(H, 'swimming = true; for _ = 1, 3 do posY = posY + 6; Tick(2) end; swimming = false', 'h-swim');
  assert.equal(Math.round(Number(get(`${day}.m.nado`))), 16);
  // Ruta de vuelo: lo sobrevolado no cuenta y se apunta de dónde a dónde.
  runLua(H, 'taxi = true; Tick(2); sub = "Durotar"; FireEvent("ZONE_CHANGED"); for _ = 1, 4 do posX = posX + 50; Tick(2) end', 'h-taxi');
  runLua(H, 'taxi = false; sub, zone = "Orgrimmar", "Orgrimmar"; Tick(2)', 'h-land');
  assert.equal(Math.round(Number(get(`${day}.m.vuelo`))), 183, '200 yardas en vuelo');
  assert.equal(get(`${day}.vuelos[1][1]`) + ' > ' + get(`${day}.vuelos[1][2]`), 'El Cruce > Orgrimmar');
  assert.equal(get(`${day}.ruta[2][2]`), 'Orgrimmar', 'Durotar se sobrevoló y no está en la ruta');
  assert.equal(get(`${day}.ruta[2][4]`), 'v', 'llegó volando');
  assert.equal(get(`${sitios}["Orgrimmar"]`), '2026-11-27');
  assert.equal(get(`#${traza}`), '4', 'despegar y aterrizar empiezan línea');
  assert.equal(get(`string.sub(${traza}[3], 1, 1)`) + get(`string.sub(${traza}[4], 1, 1)`), 'vs', 'en vuelo y otra vez por tierra');
  assert.equal(get(`string.sub(${traza}[3], 2, 7)`), get(`string.sub(${traza}[2], -6)`), 'sin hueco entre una y otra');
  // La hora del recorrido (1.0.6): una marca al empezar cada línea y, en marcha, cada 30 s.
  const B64M = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const n64 = (s) => [...s].reduce((a, ch) => a * 64 + B64M.indexOf(ch), 0);
  const marks = () => {
    const raw = get(`${day}.trazaT`);
    assert.equal(raw.length % 11, 0, 'marcas de 11 caracteres');
    return (raw.match(/.{11}/g) || []).map((m) => ({ line: n64(m.slice(0, 2)), x: n64(m.slice(2, 5)) / 10, y: n64(m.slice(5, 8)) / 10, t: n64(m.slice(8)) }));
  };
  const m1 = marks();
  assert.deepEqual([...new Set(m1.map((m) => m.line))], [1, 2, 3, 4], 'cada línea empieza con su marca');
  assert.ok(m1[0].t >= 72000 && m1[0].t < 72010, 'la primera, a las 20:00');
  assert.ok(m1.every((m, i) => i === 0 || m.t >= m1[i - 1].t), 'en orden');
  assert.ok(m1.filter((m) => m.line === 1).length >= 2, '30 s por la primera línea: otra marca por el camino');
  assert.ok(m1.filter((m) => m.line === 3).length <= 2, '8 s de vuelo: la del principio (parado ante el maestro de vuelo) y la de arrancar');
  assert.ok(m1.every((m) => m.x > 0 && m.y > 0), 'con su sitio, como los puntos de la traza');
  // Saltos: en el aire no cuentan.
  runLua(H, 'hooks.JumpOrAscendStart(); hooks.JumpOrAscendStart(); falling = true; hooks.JumpOrAscendStart(); falling = false', 'h-jump');
  assert.equal(get(`${day}.saltos`), '2');
  // Caídas: más de 1,2 s en el aire y que el golpe quite vida (se mira un momento después de aterrizar).
  // (cada una acaba con un Tick, para que el reloj del Diario no vea un hueco de más de 6 s: sería una pantalla de carga)
  const fall = (secs, after) =>
    `falling = true; RunOnUpdate(0.2); gameTime = gameTime + ${secs}; RunOnUpdate(0.2); falling = false; ${after}; RunOnUpdate(0.2); RunTimers(); Tick(2)`;
  runLua(H, fall(2, 'hp = 80'), 'h-fall');
  assert.equal(get(`${day}.caidas`), '1', 'una caída que hace daño cuenta');
  runLua(H, `hp = 100; ${fall(0.5, 'hp = 90')}`, 'h-hop');
  assert.equal(get(`${day}.caidas`), '1', 'un salto corto no es una caída');
  runLua(H, `hp = 100; ${fall(3, 'hp = 100')}`, 'h-glide');
  assert.equal(get(`${day}.caidas`), '1', 'planear (Caminar en el aire) o caer sin daño no es una caída');
  runLua(H, `hp = 100; fighting = true; ${fall(2, 'hp = 60')}; fighting = false`, 'h-fight');
  assert.equal(get(`${day}.caidas`), '1', 'en combate no cuenta: la vida baja por los golpes');
  runLua(H, 'hp = 100', 'h-hp');
  // Mazmorra: sin posición, la distancia sale de la velocidad; y una muerte dentro.
  runLua(H, 'inInstance = true; posX = nil; FireEvent("ZONE_CHANGED_NEW_AREA"); Tick(2, 5); FireEvent("PLAYER_DEAD"); RunTimers()', 'h-dungeon');
  assert.equal(get(`${day}.ruta[3][2]`), 'Cuevas de los Lamentos');
  assert.equal(get(`${day}.ruta[3][4]`), 'm', 'mazmorra');
  assert.equal(get(`${day}.ruta[3][5]`), '1', 'y murió dentro');
  assert.equal(get(`${day}.muertes`), '1');
  assert.equal(Math.round(Number(get(`${day}.mz["Cuevas de los Lamentos"][2]`))), 64, '7 yd/s durante 10 s');
  assert.equal(get(`#${traza}`), '4', 'en la mazmorra no hay traza');
  runLua(H, 'inInstance = false; posX = 200; sub, zone = "El Cruce", "Los Baldíos"; FireEvent("ZONE_CHANGED_NEW_AREA")', 'h-out');
  // Mobs: PARTY_KILL nuestro (una vez aunque llegue dos veces), UNIT_DIED del objetivo y uno ajeno.
  runLua(H, [
    'FireEvent("PARTY_KILL", "Player-1-ABC", "Creature-0-1-2-3-3415-0001")',
    'FireEvent("PARTY_KILL", "Player-1-ABC", "Creature-0-1-2-3-3415-0001")',
    'targetGUID = "Creature-0-1-2-3-3416-0002"; FireEvent("UNIT_DIED", targetGUID)',
    'FireEvent("PARTY_KILL", "Player-9-XYZ", "Creature-0-1-2-3-3417-0003")',
  ].join('\n'), 'h-kills');
  assert.equal(get(`${day}.mobs`), '2');
  // Cada mob con su sitio, su segundo y su nombre (el primero no era el objetivo: sin nombre).
  assert.equal(get(`#${day}.presas`), '22', 'dos mobs con sitio');
  assert.equal(get(`${day}.presasN[1]`), 'Jabaespín');
  assert.equal(get(`string.sub(${day}.presas, 10, 11)`) + ' ' + get(`string.sub(${day}.presas, 21, 22)`), 'AA AB');
  assert.equal(get(`#${day}.lapidas`), '1', 'la muerte en la mazmorra tiene lápida...');
  assert.equal(get(`${day}.lapidas[1][2]`) + ' ' + get(`${day}.lapidas[1][3]`), '0 0', '...pero sin sitio');
  assert.equal(get(`${day}.lapidas[1][4]`), 'nil', 'sin resumen de muerte, no se sabe quién');
  // Oro, botín, peces, misiones y experiencia.
  runLua(H, [
    'money = 1500; FireEvent("PLAYER_MONEY"); money = 1200; FireEvent("PLAYER_MONEY")',
    'FireEvent("CHAT_MSG_LOOT", "Recibes botín: |cffffffff|Hitem:2589::::::::|h[Tela de lino]|h|rx3.")',
    'FireEvent("CHAT_MSG_LOOT", "Compi recibe botín: [Tela de lino].")',
    'fishing = true; FireEvent("LOOT_OPENED"); fishing = false; FireEvent("LOOT_OPENED")',
    'FireEvent("QUEST_TURNED_IN", 845, 500, 120)',
    'xpNow = 1534; FireEvent("PLAYER_XP_UPDATE", "player")',
  ].join('\n'), 'h-misc');
  assert.equal(get(`${day}.oro[1]`) + '/' + get(`${day}.oro[2]`), '500/300');
  assert.equal(get(`${day}.objetos`), '3', 'solo lo que recibes tú');
  assert.equal(get(`${day}.peces`), '1');
  assert.equal(get(`${day}.misiones`), '1');
  assert.equal(get(`${day}.xp`), '300');
  // Misiones, recolección y profesiones (1.0.8): cada una con su segundo y su sitio.
  const entregas = `${day}.entregas`;
  assert.equal(get(`#${entregas}`), '1');
  assert.equal(get(`${entregas}[1][4]`), 'Lomopelos de la llanura', 'el nombre, del registro de la última instantánea');
  assert.equal([5, 6, 7].map((i) => get(`${entregas}[1][${i}]`)).join(' '), '500 120 845', 'experiencia, cobre e id');
  assert.ok(Number(get(`${entregas}[1][2]`)) > 0 && Number(get(`${entregas}[1][3]`)) > 0, 'con su sitio');
  const rec = `${day}.recogidas`;
  assert.equal(get(`${rec}[1][4]`) + ' ' + get(`${rec}[1][6][1][2]`), 'pes Pargo de lodo', 'pescando');
  runLua(H, [
    // Con la ventana de la recompensa abierta: el nombre, de ahí. Y una que no se sabe.
    'questTitle, questNow = "El cuerno de la bestia", 901; FireEvent("QUEST_COMPLETE"); FireEvent("QUEST_TURNED_IN", 901, 0, 35)',
    'questTitle, questNow = nil, nil; FireEvent("QUEST_TURNED_IN", 999, 10, 0)',
    // Minería (otro rango, por su id): el filón y lo que dio (sin las monedas).
    'FireEvent("UNIT_SPELLCAST_SENT", "player", "Filón de cobre", "Cast-1", 2576); gameTime = gameTime + 3',
    'FireEvent("UNIT_SPELLCAST_SUCCEEDED", "player", "Cast-1", 2576)',
    'loot = { { "Mineral de cobre", 2, 2770 }, { "Malaquita", 1, 774 }, { "4 de cobre", 1 } }; FireEvent("LOOT_OPENED")',
    // Herboristería con un id que no está en la lista: por el nombre del hechizo.
    'FireEvent("UNIT_SPELLCAST_SENT", "player", "Hojaplata", "Cast-2", 77777); gameTime = gameTime + 2',
    'FireEvent("UNIT_SPELLCAST_SUCCEEDED", "player", "Cast-2", 77777); loot = { { "Hojaplata", 3, 765 } }; FireEvent("LOOT_OPENED")',
    // Uno que falla, otro de otro jugador y uno de hace mucho: lo que se abra después no es recolección.
    'FireEvent("UNIT_SPELLCAST_SENT", "player", "Filón de estaño", "Cast-3", 2575); FireEvent("UNIT_SPELLCAST_FAILED", "player", "Cast-3", 2575); FireEvent("LOOT_OPENED")',
    'FireEvent("UNIT_SPELLCAST_SENT", "party1", "Filón de cobre", "Cast-4", 2575); FireEvent("UNIT_SPELLCAST_SUCCEEDED", "party1", "Cast-4", 2575); FireEvent("LOOT_OPENED")',
    'FireEvent("UNIT_SPELLCAST_SENT", "player", "Jabalí", "Cast-5", 8613); FireEvent("UNIT_SPELLCAST_SUCCEEDED", "player", "Cast-5", 8613); gameTime = gameTime + 30; FireEvent("LOOT_OPENED")',
    // Profesiones: sube Minería (las armas no cuentan) y lo que fabricas.
    'FireEvent("CHAT_MSG_SKILL", "Tu habilidad en Minería ha aumentado a 76.")',
    'FireEvent("CHAT_MSG_SKILL", "Tu habilidad en Espadas ha aumentado a 45.")',
    'FireEvent("CHAT_MSG_LOOT", "Creas: |cffffffff|Hitem:1251::::::::|h[Venda de lino]|h|rx2.")',
    'loot = { { "Pargo de lodo", 1, 6291 } }',
  ].join('\n'), 'h-doings');
  assert.equal(get(`#${entregas}`), '3');
  assert.equal(get(`${entregas}[2][4]`) + ' ' + get(`${entregas}[2][6]`), 'El cuerno de la bestia 35');
  assert.equal(get(`${entregas}[3][4]`), '', 'sin nombre');
  assert.equal(get(`${day}.misiones`), '3');
  assert.equal(get(`#${rec}`), '3', 'pescando, el filón y la hierba; lo demás no');
  assert.equal([4, 5].map((i) => get(`${rec}[2][${i}]`)).join(' '), 'min Filón de cobre');
  assert.equal(get(`#${rec}[2][6]`), '2', 'el mineral y la gema, sin las monedas');
  assert.equal([1, 2, 3].map((i) => get(`${rec}[2][6][1][${i}]`)).join(' '), '2770 Mineral de cobre 2');
  assert.equal([4, 5].map((i) => get(`${rec}[3][${i}]`)).join(' ') + ' ' + get(`${rec}[3][6][1][3]`), 'her Hojaplata 3');
  const ofi = `${day}.oficios`;
  assert.equal(get(`#${ofi}`), '2', 'la subida de Minería y la venda; las espadas no');
  assert.equal([4, 5, 6].map((i) => get(`${ofi}[1][${i}]`)).join(' '), 's Minería 76');
  assert.equal([4, 5, 6, 7].map((i) => get(`${ofi}[2][${i}]`)).join(' '), 'c 1251 Venda de lino 2');
  assert.equal(get(`${day}.objetos`), '3', 'lo fabricado no es botín');
  // AFK y quieto (más de un minuto sin moverse).
  // (la primera lectura fuera de la mazmorra empieza línea, con su marca)
  runLua(H, 'Tick(2)', 'h-back');
  const beforeStill = marks().length;
  runLua(H, 'afk = true; Tick(2, 10); afk = false; Tick(2, 40)', 'h-still');
  assert.equal(Math.round(Number(get(`${day}.afk`))), 20);
  assert.ok(Number(get(`${day}.quieto`)) >= 60, 'quieto más de un minuto');
  assert.ok(marks().length - beforeStill <= 1, '100 s parado: una marca como mucho (al pararte), no una cada 30 s');
  // Al arrancar, marca enseguida: así se sabe cuándo te fuiste.
  runLua(H, 'posX = posX + 14; Tick(2)', 'h-go');
  const go = marks().at(-1);
  assert.equal(go.t, Number(runLua(H, 'local t = date("*t"); return tostring(t.hour * 3600 + t.min * 60 + t.sec)', 'h-now')), 'la marca de arrancar es de ahora');
  runLua(H, 'chat = {}; SlashCmdList.ARKY("estado")', 'h-status');
  assert.match(runLua(H, 'return table.concat(chat, "\\n")', 'h-chat'), /Diario de hoy: [\d.]+ m recorridos \([\d.]+ m a pie\), 3 sitios, 2 saltos\./);

  // Medianoche: lo que sigue va al día nuevo, con su sesión.
  runLua(H, 'NOW = os.time({ year = 2026, month = 11, day = 28, hour = 0, min = 0, sec = 10 }) - 2; Tick(2); posX = posX + 14; Tick(2)', 'h-midnight');
  const next = 'ArkyDB.huellas["Arky-Shadowheart"].dias["2026-11-28"]';
  assert.equal(get(`${next}.ses[1][1]`), '10');
  assert.ok(Number(get(`${next}.m.pie`)) > 10);
  assert.equal(get(`${next}.ruta[1][2]`), 'El Cruce');
  // Quién te mató (1.0.6): el golpe final del resumen de muerte, que el juego rellena un momento después.
  runLua(H, [
    'FireEvent("PLAYER_DEAD")',
    'recap = { id = 7, events = { { timestamp = time(), sourceName = "Bastardo Putrepellejo", spellName = "Mordisco", amount = 23 }, { timestamp = time(), sourceName = "Otro", amount = 5 } } }',
    'RunTimers()',
  ].join('\n'), 'h-dead-outside');
  assert.equal(get(`#${next}.lapidas`), '1', 'fuera de la mazmorra, la muerte con su sitio');
  const v1 = `${next}.lapidas[1][4]`;
  assert.equal([get(`${v1}.quien`), get(`${v1}.golpe`), get(`${v1}.dano`), get(`${v1}.entorno`)].join(' | '), 'Bastardo Putrepellejo | Mordisco | 23 | nil');
  // Otra muerte con el mismo resumen (el juego aún no tiene el nuevo): no se le echa al de antes.
  runLua(H, 'FireEvent("PLAYER_DEAD"); RunTimers()', 'h-dead-stale');
  assert.equal(get(`${next}.lapidas[2][4]`), 'nil', 'un resumen ya usado no vale para otra muerte');
  // Una caída: no fue nadie.
  runLua(H, 'recap = { id = 8, events = { { timestamp = time(), environmentalType = "Falling", amount = 340 } } }; FireEvent("PLAYER_DEAD"); RunTimers()', 'h-dead-fall');
  assert.equal(get(`${next}.lapidas[3][4].entorno`) + ' ' + get(`${next}.lapidas[3][4].quien`) + ' ' + get(`${next}.lapidas[3][4].dano`), 'FALLING  340');
  // Uno de hace minutos (de antes de un /reload) no es de esta muerte.
  runLua(H, 'recap = { id = 9, events = { { timestamp = time() - 600, sourceName = "Viejo", amount = 1 } } }; FireEvent("PLAYER_DEAD"); RunTimers(); recap = nil', 'h-dead-old');
  assert.equal(get(`${next}.lapidas[4][4]`), 'nil', 'un resumen viejo no cuenta');
  assert.equal(get(`#${traza}`), '5', 'al salir de la mazmorra, línea nueva');
  assert.equal(get(`#${next}.traza`), '1', 'el día nuevo tiene su propia traza');
  // Al cerrar sesión descansando: dónde dormiste, y los metros sin decimales.
  runLua(H, 'resting = true; FireEvent("PLAYER_LOGOUT")', 'h-logout');
  assert.equal(get(`${next}.durmio`), 'El Cruce');
  assert.equal(Number(get(`${next}.m.pie`)) % 1, 0, 'los metros se guardan sin decimales');

  // ---- La app lo lee ----
  const sv = runLua(H, 'return SerializeSavedVariables()', 'h-serialize');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-huellas-'));
  fs.mkdirSync(path.join(dir, 'SavedVariables'));
  const file = path.join(dir, 'SavedVariables', 'ArkyAI.lua');
  fs.writeFileSync(file, sv);
  // Spy, del personaje (Arky): dos peleas en Durotar el 27 (una ganada, una perdida) y una en una zona sin sitio.
  const spyDir = path.join(dir, '91', 'Arky-Shadowheart', 'SavedVariables');
  fs.mkdirSync(spyDir, { recursive: true });
  const at = (h, m) => Math.round(new Date(2026, 10, 27, h, m).getTime() / 1000);
  fs.writeFileSync(
    path.join(spyDir, 'Spy.lua'),
    [
      'SpyPerCharDB = {',
      '["Encounters"] = {',
      // (Spy apunta cada muerte dos veces: por el resumen de muerte y por quién te tenía de objetivo)
      `{ ["t"] = ${at(20, 30)}, ["n"] = "Morrigan-Noir", ["r"] = "L", ["k"] = "recap", ["c"] = "DRUID", ["l"] = 21, ["m"] = 1411, ["x"] = 0.5, ["y"] = 0.5 },`,
      `{ ["t"] = ${at(20, 30) + 1}, ["n"] = "Morrigan-Noir", ["r"] = "L", ["k"] = "targeting", ["c"] = "DRUID", ["l"] = 21, ["m"] = 1411, ["x"] = 0.5, ["y"] = 0.5 },`,
      `{ ["t"] = ${at(20, 40)}, ["n"] = "Seal-Bow", ["r"] = "W", ["k"] = "kill", ["c"] = "HUNTER", ["l"] = 26, ["m"] = 1411, ["x"] = 0.25, ["y"] = 0.5 },`,
      `{ ["t"] = ${at(21, 0)}, ["n"] = "Karacha-Gb", ["r"] = "W", ["k"] = "pet", ["m"] = 9999, ["x"] = 0.1, ["y"] = 0.1 },`,
      '},',
      '}',
    ].join('\n'),
  );
  const ctx = wow.readContext(file);
  const summary = wow.summarize(ctx, file, Date.now());
  const h = summary.huellas;
  assert.equal(h.days.length, 2);
  const d27 = h.days[0];
  assert.equal(d27.date, '2026-11-27');
  assert.deepEqual(d27.route.map((r) => r.place), ['El Cruce', 'Orgrimmar', 'Cuevas de los Lamentos', 'El Cruce']);
  assert.deepEqual(d27.firsts, ['El Cruce', 'Orgrimmar', 'Cuevas de los Lamentos'], 'El Cruce solo cuenta la primera vez del día');
  assert.equal(d27.route[1].via, 'v');
  assert.equal(d27.route[2].via, 'm');
  assert.equal(d27.route[2].died, true);
  assert.deepEqual(d27.flights, [['El Cruce', 'Orgrimmar']]);
  assert.equal(d27.m.pie, 128 + 64 + 13, 'a pie, también lo estimado en la mazmorra (y las 14 yardas al arrancar)');
  assert.equal(d27.dungeons[0].name, 'Cuevas de los Lamentos');
  assert.equal(d27.mobs, 2);
  assert.equal(d27.goldIn, 500);
  assert.equal(d27.goldOut, 300);
  // Misiones, recolección y profesiones (1.0.8), para el repaso.
  assert.deepEqual(
    d27.turnIns.map((q) => [q.name, q.xp, q.money, q.id]),
    [['Lomopelos de la llanura', 500, 120, 845], ['El cuerno de la bestia', 0, 35, 901], ['', 10, 0, 999]],
  );
  assert.ok(d27.turnIns[0].t >= 72000 && d27.turnIns[0].x > 0 && d27.turnIns[0].y > 0, 'con su segundo y su sitio');
  assert.deepEqual(
    d27.gathers.map((g) => [g.kind, g.from, g.items.map((i) => `${i.id} ${i.name} ${i.n}`).join(', ')]),
    [['fish', '', '6291 Pargo de lodo 1'], ['mine', 'Filón de cobre', '2770 Mineral de cobre 2, 774 Malaquita 1'], ['herb', 'Hojaplata', '765 Hojaplata 3']],
  );
  assert.deepEqual(
    d27.trade.map((o) => (o.kind === 'skill' ? ['skill', o.name, o.rank, o.icon] : ['craft', o.id, o.name, o.n])),
    [['skill', 'Minería', 76, 'trade_mining'], ['craft', 1251, 'Venda de lino', 2]],
  );
  // La traza llega tal cual; el primer punto: Los Baldíos en (0,1, 0,1) de su mapa, en píxeles del de Azeroth.
  assert.equal(d27.trail.length, 5);
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const n18 = (s) => [...s].reduce((a, ch) => a * 64 + B64.indexOf(ch), 0) / 10;
  assert.deepEqual([d27.trail[0][0], n18(d27.trail[0].slice(1, 4)), n18(d27.trail[0].slice(4, 7))], ['s', 120.2, 287.2]);
  assert.equal(d27.trail[2][0], 'v');
  // Mobs y muertes, tal cual para el mapa.
  assert.equal(d27.kills.length, 22);
  assert.deepEqual(d27.killNames, ['Jabaespín']);
  assert.deepEqual(d27.deathsAt, []);
  // Las peleas de Spy de ese día: con su sitio en el mapa si se sabe dónde cae su zona.
  assert.deepEqual(
    d27.pvp.map((p) => [p.name, p.result, p.x === null ? null : Math.round(p.x * 10) / 10, p.y === null ? null : Math.round(p.y * 10) / 10]),
    [
      ['Morrigan-Noir', 'L', 300.6, 300.6],
      ['Seal-Bow', 'W', 290.6, 300.6],
      ['Karacha-Gb', 'W', null, null],
    ],
  );
  assert.deepEqual(h.days[1].pvp, []);
  const grave = h.days[1].deathsAt[0];
  assert.ok(grave && grave.t > 0 && grave.x > 100 && grave.y > 100, 'la muerte del día siguiente, con su sitio');
  // Quién te mató: en cada muerte del mapa y en el sitio de la ruta donde fue (la de la mazmorra no va al mapa).
  assert.deepEqual(grave.by, { name: 'Bastardo Putrepellejo', spell: 'Mordisco', amount: 23, env: '' });
  assert.deepEqual(h.days[1].deathsAt.map((g) => (g.by ? g.by.name || g.by.env : null)), ['Bastardo Putrepellejo', null, 'FALLING', null]);
  assert.deepEqual(h.days[1].route[0].causes.map((c) => c.name || c.env), ['Bastardo Putrepellejo', 'FALLING']);
  assert.equal(d27.route[2].causes, undefined, 'en la mazmorra murió sin que se sepa quién');
  // Y dónde caen continentes y capitales.
  assert.deepEqual(summary.mapFrame.world, [1002, 668]);
  assert.deepEqual(summary.mapFrame.continents, [{ cont: 1, mapID: 1414, x0: 12800, y0: 17066, x1: -11733, y1: -19734, rect: [0.05, 0.45, 0.1, 0.9] }]);
  assert.deepEqual(summary.mapFrame.cities.map((c) => [c.mapID, c.art, c.tile, c.files.length]), [[1454, [1002, 668], [256, 256], 12]]);
  assert.equal(h.days[1].slept, 'El Cruce');
  assert.equal(h.knownBefore, 2);
  assert.equal(h.discovered, 3);

  const text = wow.buildContextText(ctx.snap, '¿qué hice ayer?', { huellas: h });
  assert.match(text, /Diario: lo que ha hecho el jugador cada día/);
  assert.match(text, /- viernes 27 de noviembre \(2026-11-27\): /);
  assert.match(text, /20:00 El Cruce \(Los Baldíos\) \[primera vez\]; \d\d:\d\d Orgrimmar \[primera vez, llegó volando\]; \d\d:\d\d Cuevas de los Lamentos \[primera vez, mazmorra, murió aquí\]/);
  assert.match(text, /vuelos: El Cruce → Orgrimmar/);
  assert.match(text, /El Cruce \(Los Baldíos\) \[murió aquí \(lo mató Bastardo Putrepellejo con Mordisco, 23 de daño; lo mató la caída\)\]/, 'la IA sabe quién lo mató');
  assert.match(text, /mobs que mató: Jabaespín ×1;/, 'la IA sabe qué mobs mató');
  assert.match(text, /PvP \(de Spy\): ganó a Seal-Bow, Karacha-Gb; perdió contra Morrigan-Noir/, 'y sus peleas');
  assert.match(text, /mazmorras: Cuevas de los Lamentos \(\d+ min, unos 64 m estimados\)/);
  assert.match(text, /3 misiones entregadas, 2 mobs matados, 1 muerte, oro: ganó 5p y gastó 3p/);
  assert.match(text, /cerró sesión descansando en El Cruce/);
  // Sin Huellas (addon anterior) no se manda nada.
  assert.doesNotMatch(wow.buildContextText(ctx.snap, '¿qué hice ayer?'), /Diario:/);
  fs.rmSync(dir, { recursive: true, force: true });
}

// WoW Forever: los nombres llevan apellido (segundo valor de UnitName) y no hay reino. Dos personajes con el
// mismo nombre no comparten instantánea ni Diario, y lo que la 1.0.4 guardó como «Arky-» pasa al personaje
// con el que se guardó la última vez.
function testSurnames() {
  const FOREVER = 'function GetRealmName() return "" end\n';
  const OLD = String.raw`
ArkyDB = {
  last = "Arky-",
  chars = { ["Arky-"] = { updated = 1, character = { name = "Arky", realm = "", classFile = "WARLOCK", raceFile = "Orc" } } },
  huellas = { ["Arky-"] = { since = 123, sitios = { ["El Cruce"] = "antes" }, dias = { ["2026-11-27"] = { t = 600 } } } },
}`;
  const NIGHTVEIL = String.raw`
function UnitName(u) if u == "player" then return "Arky", "Nightveil" end return "Compi" end
function UnitClass(u) if u == "player" then return "Pícara", "ROGUE" end return "Guerrero", "WARRIOR" end
function UnitRace() return "Cielonata", "Skyborn" end`;
  const SHADOWHEART = String.raw`
function UnitName(u) if u == "player" then return "Arky", "Shadowheart" end return "Compi" end`;
  const login = (setup) => {
    const S = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(S);
    runLua(S, MOCK_API, 'mock');
    runLua(S, SERIALIZER, 'serializer');
    runLua(S, FOREVER + setup, 's-setup');
    runLua(S, fs.readFileSync(path.join(ADDON_DIR, 'ArkyAI.lua'), 'utf8'), 'ArkyAI.lua');
    runLua(S, 'FireEvent("PLAYER_LOGIN"); RunTimers(); FireEvent("PLAYER_LOGOUT")', 's-login');
    return {
      get: (expr) => runLua(S, `return tostring(${expr})`, 's-get'),
      sv: () => runLua(S, 'return SerializeSavedVariables()', 's-serialize'),
    };
  };

  // Primero entra Nightveil: lo de «Arky-» se guardó con una bruja orca, así que no es suyo.
  const night = login(OLD + NIGHTVEIL);
  assert.equal(night.get('ArkyDB.last'), 'Arky-Nightveil', 'la clave lleva el apellido');
  assert.equal(night.get('ArkyDB.chars["Arky-Nightveil"].character.surname'), 'Nightveil');
  assert.notEqual(night.get('ArkyDB.huellas["Arky-Nightveil"].since'), '123', 'su Diario empieza de cero');
  assert.equal(night.get('ArkyDB.huellas["Arky-Nightveil"].dias["2026-11-27"]'), 'nil');
  assert.equal(night.get('ArkyDB.huellas["Arky-"].since'), '123', 'el Diario antiguo se queda para su dueño');

  // Luego Shadowheart (la bruja orca): se queda con lo de «Arky-», y lo de Nightveil no se toca.
  const shadow = login(night.sv() + SHADOWHEART);
  assert.equal(shadow.get('ArkyDB.last'), 'Arky-Shadowheart');
  assert.equal(shadow.get('ArkyDB.huellas["Arky-Shadowheart"].since'), '123', 'el Diario antiguo pasa a su personaje');
  assert.equal(shadow.get('ArkyDB.huellas["Arky-Shadowheart"].dias["2026-11-27"].t'), '600');
  assert.equal(shadow.get('ArkyDB.huellas["Arky-"]'), 'nil');
  assert.equal(shadow.get('ArkyDB.chars["Arky-"]'), 'nil');
  assert.equal(shadow.get('ArkyDB.chars["Arky-Nightveil"].character.surname'), 'Nightveil');
  assert.equal(shadow.get('ArkyDB.huellas["Arky-Nightveil"].dias["2026-11-27"]'), 'nil');

  // La app: el Diario y el Spy del personaje de la última sincronización, aunque el otro Arky tenga un Spy más nuevo.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-surnames-'));
  fs.mkdirSync(path.join(dir, 'SavedVariables'));
  const file = path.join(dir, 'SavedVariables', 'ArkyAI.lua');
  fs.writeFileSync(file, shadow.sv());
  const spy = (who, rival, mtime) => {
    const spyDir = path.join(dir, '91', who, 'SavedVariables');
    fs.mkdirSync(spyDir, { recursive: true });
    const spyFile = path.join(spyDir, 'Spy.lua');
    fs.writeFileSync(spyFile, `SpyPerCharDB = { ["Encounters"] = { { ["t"] = 1, ["n"] = "${rival}", ["r"] = "W", ["k"] = "kill" } } }`);
    fs.utimesSync(spyFile, mtime, mtime);
  };
  spy('Arky-Shadowheart', 'Rival-De-Shadowheart', new Date(2026, 10, 27));
  spy('Arky-Nightveil', 'Rival-De-Nightveil', new Date(2026, 10, 28));
  const ctx = wow.readContext(file);
  assert.equal(ctx.key, 'Arky-Shadowheart');
  assert.equal(ctx.huellas.since, 123);
  assert.deepEqual(ctx.spy.map((e) => e.name), ['Rival-De-Shadowheart'], 'el Spy de su carpeta, no el más nuevo de los Arky');
  const summary = wow.summarize(ctx, file, Date.now());
  assert.equal(summary.charKey, 'Arky-Shadowheart', 'lo nuevo del Diario se recuerda por personaje');
  assert.equal(summary.character.surname, 'Shadowheart');
  assert.match(wow.buildContextText(ctx.snap, ''), /Arky Shadowheart/);
  fs.rmSync(dir, { recursive: true, force: true });
}

// Tiempo jugado: al entrar se pide /played sin que salga en el chat, y cada instantánea lleva el total al día.
function testPlayed() {
  const P = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(P);
  runLua(P, MOCK_API, 'mock');
  runLua(P, SERIALIZER, 'serializer');
  runLua(
    P,
    String.raw`
gameTime = 500
function GetTime() return gameTime end
asked = 0
function RequestTimePlayed() asked = asked + 1 end
NUM_CHAT_WINDOWS = 2
printed = nil
ChatFrame1 = CreateFrame()
function ChatFrame1:IsEventRegistered(ev) return self.events[ev] == true end
function ChatFrame1:UnregisterEvent(ev) self.events[ev] = nil end
ChatFrame1:SetScript("OnEvent", function(_, ev, total) if ev == "TIME_PLAYED_MSG" then printed = total end end)
ChatFrame1:RegisterEvent("TIME_PLAYED_MSG")`,
    'p-setup',
  );
  runLua(P, fs.readFileSync(path.join(ADDON_DIR, 'ArkyAI.lua'), 'utf8'), 'ArkyAI.lua');
  const get = (expr) => runLua(P, `return tostring(${expr})`, 'p-get');

  runLua(P, 'FireEvent("PLAYER_LOGIN")', 'p-login');
  assert.equal(get('asked'), '1', 'al entrar se pide /played');
  assert.equal(get('ChatFrame1.events.TIME_PLAYED_MSG'), 'nil', 'mientras llega, el chat no lo escucha');
  // 1 día, 2 h y 3 min.
  runLua(P, 'FireEvent("TIME_PLAYED_MSG", 93780, 600)', 'p-msg');
  assert.equal(get('printed'), 'nil', 'la respuesta no sale en el chat');
  runLua(P, 'RunTimers()', 'p-timers');
  assert.equal(get('ChatFrame1.events.TIME_PLAYED_MSG'), 'true', 'luego el chat vuelve a escucharlo');
  assert.equal(get('ArkyDB.chars["Arky-Shadowheart"].character.played'), '93780');

  // Lo que se juega después se suma: la instantánea de salida lleva el total al día.
  runLua(P, 'gameTime = gameTime + 600; FireEvent("PLAYER_LOGOUT")', 'p-logout');
  assert.equal(get('ArkyDB.chars["Arky-Shadowheart"].character.played'), '94380');

  // Si el jugador escribe /played, sale en su chat y también se apunta.
  runLua(P, 'FireEvent("TIME_PLAYED_MSG", 100000, 10); RunTimers()', 'p-typed');
  assert.equal(get('printed'), '100000');
  assert.equal(get('ArkyDB.chars["Arky-Shadowheart"].character.played'), '100000');

  // La app: el total en la cabecera y en el texto para la IA.
  const { ArkyDB: db } = parseSavedVariables(runLua(P, 'return SerializeSavedVariables()', 'p-serialize'));
  const snap = db.chars['Arky-Shadowheart'];
  const summary = wow.summarize({ db, snap, key: 'Arky-Shadowheart', last: 'Arky-Shadowheart' }, 'ArkyAI.lua', Date.now());
  assert.equal(summary.character.played, 100000);
  assert.match(wow.buildContextText(snap, ''), /Tiempo jugado en total: 27 h 47 min\./);
}

// Retail (addon 1.0.10): sus continentes son otros (12 Kalimdor, 13 los Reinos del Este...) y el addon guarda el arte
// de cada mapa para que la app arme su mapa (electron/openmap-retail.cjs).
function testRetailMap() {
  const R = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(R);
  runLua(R, MOCK_API, 'mock');
  runLua(R, SERIALIZER, 'serializer');
  runLua(R, HUELLAS_MOCK, 'huellas-mock');
  runLua(R, String.raw`
    function GetBuildInfo() return "12.1.7", "71238", "Nov 2026", 120107 end
    Enum = { UIMapType = { Continent = 2, Zone = 3, Dungeon = 4 } }
    local rects = { [12] = { 0.1, 0.3, 0.3, 0.7 }, [13] = { 0.6, 0.8, 0.2, 0.7 }, [1] = { 0.2, 0.22, 0.5, 0.53 }, [213] = { 0.21, 0.211, 0.51, 0.512 } }
    C_Map.GetMapRectOnMap = function(id, top) local r = top == 947 and rects[id]; if r then return r[1], r[2], r[3], r[4] end end
    C_Map.GetWorldPosFromMapPos = function(id, v)
      if id == 12 then return 1, { GetXY = function() return 12000 - v.y * 20000, 15000 - v.x * 30000 end } end
      if id == 13 then return 0, { GetXY = function() return 9000 - v.y * 18000, 7000 - v.x * 20000 end } end
    end
    -- (bajo Kalimdor: Durotar, una zona, y una cueva suya, que no lleva arte)
    C_Map.GetMapChildrenInfo = function(cont)
      if cont == 12 then return { { mapID = 1, name = "Durotar", mapType = 3 }, { mapID = 213, name = "Fuego Infernal", mapType = 4 } } end
      return {}
    end
    C_Map.GetMapArtLayers = function(id)
      if id == 947 then return { { layerWidth = 3840, layerHeight = 2560, tileWidth = 256, tileHeight = 256 } } end
      if id == 12 or id == 13 or id == 1 or id == 213 then return { { layerWidth = 1002, layerHeight = 668, tileWidth = 256, tileHeight = 256 } } end
    end
    C_Map.GetMapArtLayerTextures = function(id)
      if id == 947 then local t = {}; for i = 1, 150 do t[i] = 9000 + i end; return t end
      if id == 12 then return { 1201, 1202 } end
      if id == 1 then return { 101, 102, 103 } end
      if id == 213 then return { 2131 } end
    end
    C_Map.GetMapArtID = function(id) return ({ [947] = 1, [12] = 3, [13] = 4, [1] = 7 })[id] end
  `, 'retail-map');
  runLua(R, fs.readFileSync(path.join(ADDON_DIR, 'ArkyAI.lua'), 'utf8'), 'ArkyAI.lua (retail)');
  runLua(R, 'FireEvent("PLAYER_LOGIN"); RunAllTimers()', 'r-login');
  const db = parseSavedVariables(runLua(R, 'return SerializeSavedVariables()', 'r-serialize')).ArkyDB;
  const mapa = db.mapa;
  assert.deepEqual(mapa.mundo, [3840, 2560]);
  assert.deepEqual(
    asList(mapa.continentes).map((c) => [c[0], c[1]]).sort((a, b) => a[1] - b[1]),
    [[1, 12], [0, 13]],
    'los continentes de Retail, con su número del juego',
  );
  assert.deepEqual(asList(mapa.ciudades), [], 'las capitales de Forever no se buscan en Retail');
  // El arte: Azeroth, los continentes que lo tienen y las zonas (no la cueva).
  const arts = asList(mapa.arte);
  assert.deepEqual(arts.map((a) => a[0]), [947, 12, 1]);
  assert.deepEqual(arts[2], [1, 7, 1002, 668, 256, 256, '101,102,103']);
  assert.equal(arts[0][6].split(',').length, 150);
  // La app lo lee entero para armar el mapa, y a la interfaz le llega sin él.
  const frame = wow.parseMapFrame(mapa);
  assert.deepEqual(frame.arts[2], { mapID: 1, artID: 7, art: [1002, 668], tile: [256, 256], files: [101, 102, 103] });
  assert.deepEqual(frame.continents.map((c) => c.mapID).sort((a, b) => a - b), [12, 13]);
  assert.deepEqual(frame.zones[1], [0.2, 0.22, 0.5, 0.53]);
  // Dónde está el personaje en el mapa del Diario (su marca y el botón de centrarlo): su zona, en el 947 de Retail.
  const worldAt = (mapID, x, y) =>
    wow.summarize(
      {
        key: 'A-B', last: 'A-B', snap: { character: { name: 'A' }, location: { mapID, x, y } }, auction: null, huellas: null,
        mapa, spy: [], db: { chars: { 'A-B': { character: { name: 'A' } } } }, market: null,
      },
      'ArkyAI.lua',
      Date.now(),
    ).character.world;
  assert.deepEqual(worldAt(1, 50, 50).map((v) => Math.round(v * 10) / 10), [806.4, 1318.4]);
  assert.equal(worldAt(1409, 50, 50), null, 'una isla que no está en el mapa (la del Exilio): sin marca');
  assert.equal(worldAt(1, undefined, undefined), null, 'sin posición (en una mazmorra): sin marca');
  // En WoW Forever no se guarda el arte (su mapa es el de OpenMap, ya pintado).
  const F = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(F);
  runLua(F, MOCK_API, 'mock');
  runLua(F, SERIALIZER, 'serializer');
  runLua(F, HUELLAS_MOCK, 'huellas-mock');
  runLua(F, fs.readFileSync(path.join(ADDON_DIR, 'ArkyAI.lua'), 'utf8'), 'ArkyAI.lua (forever)');
  runLua(F, 'FireEvent("PLAYER_LOGIN"); RunAllTimers()', 'f-login');
  assert.equal(runLua(F, 'return tostring(ArkyDB.mapa.arte)', 'f-arte'), 'nil');
}
const asList = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);

async function testAuction() {
  const A = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(A);
  runLua(A, MOCK_API, 'mock');
  runLua(A, SERIALIZER, 'serializer');
  runLua(A, AUCTIONATOR_MOCK, 'auctionator');
  runLua(A, fs.readFileSync(path.join(ADDON_DIR, 'ArkyAI.lua'), 'utf8'), 'ArkyAI.lua');
  runLua(A, 'FireEvent("PLAYER_LOGIN"); RunTimers()', 'a-login');
  assert.equal(runLua(A, 'return apiCalls[1]', 'a-caller'), 'Arky', 'el addon se identifica ante la API de Auctionator');
  // Antes del primer cierre de sesión solo se sabe el reino: la lista de precios se guarda al salir.
  assert.equal(runLua(A, 'return ArkyDB.chars["Arky-Shadowheart"].auction.realm', 'a-realm'), 'Shadowheart Horde');
  assert.equal(runLua(A, 'return ArkyDB.auction == nil', 'a-not-yet'), true);

  // Al entrar, lo que el juego aún no tiene en caché se le pide poco a poco (para el siguiente /reload).
  assert.equal(runLua(A, 'return table.concat(requested, ",")', 'a-requested'), '777', 'el nombre que falta se pide al juego');

  runLua(A, 'chat = {}; SlashCmdList.ARKY("estado")', 'a-status');
  // 5 precios: los de objetos y variantes (no la mascota ni lo que no tiene precio).
  assert.match(runLua(A, 'return table.concat(chat, "\\n")', 'a-chat'), /5 precios de la subasta \(Auctionator\) listos para la app/);
  assert.equal(runLua(A, 'return tostring(ArkyDB.auction["Shadowheart Horde"].missing)', 'a-missing'), '1');
  // Si el juego ya no tiene un nombre en caché, se usa lo de la vez anterior.
  runLua(A, 'ForgetName(2589); FireEvent("PLAYER_LOGOUT")', 'a-logout');
  const sv = runLua(A, 'return SerializeSavedVariables()', 'a-serialize');

  const { ArkyDB: db } = parseSavedVariables(sv);
  const exported = db.auction['Shadowheart Horde'];
  assert.equal(exported.addon, 'Auctionator');
  assert.equal(exported.version, '354');
  assert.equal(exported.items, undefined, 'los precios ya no se copian: la app los lee de Auctionator');
  assert.equal(exported.prices, 5);
  // Nombre, calidad, clase, subclase, ranura, nivel, nivel para usarlo, tienda e icono de cada objeto con precio.
  assert.deepEqual(exported.info, {
    2: 'Paño de lino\t1\t7\t5\t\t5\t1\t10\t0',
    2589: 'Tela de lino\t1\t7\t5\t\t5\t1\t10\t132889',
    15000: 'Capa de bandido\t2\t4\t1\tINVTYPE_CLOAK\t22\t17\t1800\t133762',
    777: '\t\t\t\t\t\t\t\t',
  });
  assert.deepEqual(exported.classes, { 4: 'Armadura', 7: 'Objetos comerciables' });
  assert.deepEqual(exported.subclasses, { '4:1': 'Tela', '7:5': 'Tela' });
  assert.deepEqual(exported.slots, { INVTYPE_CLOAK: 'Espalda' });
  assert.deepEqual(exported.suffixes, { 7: 'del oso' });
  assert.equal(exported.missing, 1);
  const me = db.chars['Arky-Shadowheart'].character;
  assert.equal(me.profs, '2:15,4:1,4:2', 'tela, cuero y dagas: lo que el juego dice que sabe usar');
  assert.deepEqual(me.portrait, { atlas: 'raceicon128-orc-female', file: 1662186, l: 0.25, r: 0.375, t: 0.5, b: 0.625, w: 128, h: 128 });
  const today = runLua(A, 'return tostring(TODAY)', 'a-today');
  const bag = db.chars['Arky-Shadowheart'].bags.items;
  assert.equal(bag.find((it) => it.name === 'Paño de lino').ah, 120);
  assert.equal(bag.find((it) => it.name === 'Paño de lino').ahDays, 1);
  assert.equal(bag.find((it) => it.name === 'Agua refrescante').vendor, 25);
  assert.equal(bag.find((it) => it.name === 'Agua refrescante').ah, undefined);
  assert.equal(bag.find((it) => it.name === 'Agua refrescante').bound, true, 'ligados los dos montones');
  assert.equal(bag.find((it) => it.name === 'Paño de lino').bound, undefined, 'lo que no está ligado no lleva el campo');

  // ---- La app lee los precios ----
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-ah-'));
  const file = path.join(dir, 'ArkyAI.lua');
  fs.writeFileSync(file, sv);
  // Los precios salen del archivo de Auctionator, al lado del del addon.
  fs.writeFileSync(path.join(dir, 'Auctionator.lua'), runLua(A, 'return AuctionatorSV()', 'a-auctionator-sv'));
  const ctx = wow.readContext(file);
  assert.equal(ctx.market.items.length, 5, 'el mercado tiene todos los precios, con nombre o sin él');
  assert.equal(ctx.market.byKey.get('gr:15000:7').name, 'Capa de bandido del oso', 'las variantes con su sufijo');
  assert.equal(ctx.market.byKey.get('gr:15000:7').day, Number(today) - 1);
  assert.deepEqual(ctx.market.byKey.get('2').hist, [
    [Number(today) - 1, 150, 150, 0],
    [Number(today), 130, 130, 340],
  ]);
  assert.equal(ctx.auction.items.length, 3, 'para la IA y la mochila, lo que tiene nombre');
  const summary = wow.summarize(ctx, file, Date.now());
  assert.deepEqual(
    { ...summary.auction, newestAt: typeof summary.auction.newestAt },
    { addon: 'Auctionator', realm: 'Shadowheart Horde', count: 3, newestAt: 'number' },
  );
  const linen = summary.details.items.find((it) => it.name === 'Paño de lino');
  assert.equal(linen.ah, 120);
  assert.equal(linen.ahDays, 1);
  assert.equal(summary.details.items.find((it) => it.name === 'Agua refrescante').vendor, 25);
  assert.equal(summary.details.items.find((it) => it.name === 'Agua refrescante').bound, true);
  // Tela: 1p 20c en la subasta, sin precio de tienda: 114c por unidad ya sin el 5%, por 12.
  assert.equal(linen.auctionGain, 1368);
  assert.equal(summary.details.items.find((it) => it.name === 'Agua refrescante').auctionGain, undefined);

  const ask = (q) => wow.buildContextText(ctx.snap, q, { auction: ctx.auction });
  const lino = ask('¿cuánto vale la tela de lino?');
  assert.match(lino, /Agua refrescante x8 \[ligado, tienda 25c\], Paño de lino x12 \[subasta 1p 20c, mejor en la subasta: \+13p 68c con la pila\]/);
  assert.match(lino, /Conviene venderlo en la subasta y no en la tienda \(saca al menos el doble, ya sin el 5% que se queda la subasta\): Paño de lino\. En total, unos 13p 68c más/);
  assert.match(lino, /precios por unidad: «subasta» es el de Auctionator/);
  assert.match(lino, /Lo que vale lo que lleva en las bolsas: en la subasta unos 14p 40c \(solo cuenta lo que tiene precio en Auctionator\); a un vendedor 2p\./);
  assert.match(lino, /Subasta: precios de Auctionator \(reino «Shadowheart Horde»\), 3 objetos con precio; el último escaneo fue hoy/);
  assert.match(lino, /Objetos de la pregunta:\n- Tela de lino: 95c \(visto hoy, 12 a la venta\)\n- Paño de lino: 1p 20c/);
  assert.match(ask('y la capa de bandido del oso?'), /- Capa de bandido del oso: 5o 50p \(visto ayer\)/);
  assert.doesNotMatch(ask('¿qué misión hago?'), /Subasta:/, 'si no pregunta por precios ni nombra nada, no va la subasta');
  const sell = ask('¿qué me conviene vender?');
  assert.match(sell, /Lo más caro del último escaneo:\n- Paño de lino: 1p 20c/);
  assert.doesNotMatch(sell, /Capa de bandido/, 'lo más caro es solo del último día con escaneo');

  // Auctionator activo pero sin precios guardados todavía (antes del primer cierre de sesión).
  fs.writeFileSync(file, runLua(A, 'ArkyDB.auction = nil; return SerializeSavedVariables()', 'a-pending'));
  const pending = wow.readContext(file);
  assert.equal(pending.auction.items.length, 0);
  assert.equal(wow.summarize(pending, file, Date.now()).auction.count, 0);
  assert.match(
    wow.buildContextText(pending.snap, '¿a cuánto vendo el lino?', { auction: pending.auction }),
    /Auctionator todavía no tiene ningún precio/,
  );
  assert.doesNotMatch(wow.buildContextText(pending.snap, 'hola', { auction: pending.auction }), /Subasta:/);
  // Sin Auctionator (addon 1.0.2): si pregunta por precios, la IA sabe por qué no los tiene.
  const noAh = { ...ctx.snap, auction: undefined, addonVersion: '1.0.2' };
  assert.match(wow.buildContextText(noAh, '¿cuánto vale el lino?'), /no tiene activo el addon Auctionator/);
  assert.doesNotMatch(wow.buildContextText(noAh, '¿qué misión hago?'), /Subasta:/);
  assert.doesNotMatch(
    wow.buildContextText({ ...noAh, addonVersion: '1.0.1' }, '¿cuánto vale el lino?'),
    /Subasta:/,
    'con un addon anterior no se sabe si lo tiene',
  );
  fs.rmSync(dir, { recursive: true, force: true });

  // ---- Búsqueda por nombre ----
  const day0 = Math.floor(new Date(2020, 0, 1).getTime() / 1000);
  const d = Math.round((new Date().setHours(0, 0, 0, 0) / 1000 - day0) / 86400);
  const big = auction.normalizeAuction(
    {
      day0,
      items: [
        { id: 2770, name: 'Mena de cobre', price: 1500, day: d },
        { id: 2840, name: 'Barra de cobre', price: 2100, day: d },
        { id: 929, name: 'Poción de curación', price: 3000, day: d },
        { id: 858, name: 'Poción de curación inferior', price: 900, day: d },
        { id: 1710, name: 'Poción de curación sublime', price: 9000, day: d },
        { id: 0, name: 'Sin precio', price: 0 },
      ],
    },
    'X',
  );
  const names = (q) => auction.findItems(big, q).map((it) => it.name);
  assert.equal(big.items.length, 5, 'sin precio no cuenta');
  assert.deepEqual(names('cuánto dan por el cobre'), ['Barra de cobre', 'Mena de cobre']);
  assert.deepEqual(names('precio de pociones de curación'), ['Poción de curación', 'Poción de curación inferior', 'Poción de curación sublime']);
  assert.deepEqual(
    names('POCION DE CURACION SUBLIME'),
    ['Poción de curación sublime', 'Poción de curación', 'Poción de curación inferior'],
    'el nombre entero va primero, sin tildes ni mayúsculas',
  );
  assert.deepEqual(names('¿qué es mejor vender?'), [], 'una palabra suelta de un nombre largo no basta');
  // Mejor en la subasta: al menos el doble que en la tienda (ya sin el 5%) y 1 de plata más con la pila.
  assert.equal(auction.auctionGain({ ah: 120, vendor: 13, count: 12 }), 1212);
  assert.equal(auction.auctionGain({ ah: 120, count: 12 }), 1368, 'sin precio de tienda vale cualquier precio');
  assert.equal(auction.auctionGain({ ah: 20, vendor: 15 }), 0, 'menos del doble no');
  assert.equal(auction.auctionGain({ ah: 50 }), 0, 'menos de 1 de plata no compensa');
  assert.equal(auction.auctionGain({ ah: 5000, bound: true }), 0, 'lo ligado no se subasta');
  assert.equal(auction.auctionGain({ ah: 5000, classID: 12 }), 0, 'lo de misión tampoco');
  assert.equal(auction.money(30000), '3o');
  assert.equal(auction.money(12345), '1o 23p 45c');
  assert.equal(auction.money(0), '0c');
}

(async () => {
try {
  // ---- El addon en el "juego" ----
  runLua(L, 'FireEvent("PLAYER_LOGIN")', 'login');
  // Al entrar la primera vez pone Alt+Mayús+Q (libre) para enviar los datos y lo guarda.
  assert.equal(runLua(L, 'return bindings["ALT-SHIFT-Q"]', 'default-key'), 'ARKYAI_SYNC');
  assert.equal(runLua(L, 'return tostring(savedBindings)', 'saved-bindings'), '1');
  assert.match(runLua(L, 'return table.concat(chat, "\\n")', 'chat-key'), /atajo listo: pulsa Alt-Mayús-Q/);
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
  assert.match(help, /^\|cff7ea6ffArky\|r: /m, 'los mensajes llevan el nombre nuevo');
  assert.match(help, /v1.0.10 — comandos:/);
  assert.match(help, /\/arky sync/);
  assert.match(help, /\/arky estado/);
  assert.match(help, /Alt-Mayús-Q — lo mismo que \/arky sync/, 'la ayuda dice qué tecla tiene asignada');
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

  // ---- Retail: las funciones de objetos solo en C_Item y las reputaciones en C_Reputation ----
  {
    const R = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(R);
    runLua(R, MOCK_API, 'mock-retail');
    runLua(R, String.raw`
      C_Item = C_Item or {}
      C_Item.GetItemInfoInstant, GetItemInfoInstant = GetItemInfoInstant, nil
      C_Item.GetItemInfo, GetItemInfo = GetItemInfo, nil
      local numFactions, factionInfo = GetNumFactions, GetFactionInfo
      GetNumFactions, GetFactionInfo = nil, nil
      C_Reputation = {
        GetNumFactions = numFactions,
        GetFactionDataByIndex = function(i)
          local name, _, reaction, low, high, value, _, _, isHeader, _, hasRep = factionInfo(i)
          return { name = name, reaction = reaction, currentReactionThreshold = low, nextReactionThreshold = high,
            currentStanding = value, isHeader = isHeader, isHeaderWithRep = hasRep }
        end,
      }
    `, 'retail-api');
    runLua(R, SERIALIZER, 'serializer-retail');
    runLua(R, fs.readFileSync(path.join(ADDON_DIR, 'ArkyAI.lua'), 'utf8'), 'ArkyAI.lua (retail)');
    runLua(R, 'FireEvent("PLAYER_LOGIN"); RunTimers()', 'login-retail');
    const r = parseSavedVariables(runLua(R, 'return SerializeSavedVariables()', 'serialize-retail')).ArkyDB.chars['Arky-Shadowheart'];
    assert.equal(r.errors, undefined, 'ninguna sección falla');
    assert.deepEqual(r.reputations, [{ name: 'Orgrimmar', standing: 'Amistoso', value: 1500, max: 6000 }]);
    const water = r.bags.items.find((it) => it.name === 'Agua refrescante');
    assert.equal(water.type, 'Consumible', 'el tipo sale de C_Item.GetItemInfoInstant');
    const hood = r.equipment.find((e) => e.item === 'Capucha de tela');
    assert.deepEqual([hood.equipLoc, hood.ilvl, hood.reqLevel], ['INVTYPE_HEAD', 18, 13], 'nivel de objeto con C_Item.GetItemInfo');
  }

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
  runLua(L, 'ArkyDB.keyDefaulted = nil; bindings = { ["ALT-SHIFT-Q"] = "TOGGLESHEATH" }; FireEvent("PLAYER_LOGIN")', 'login-taken');
  assert.equal(runLua(L, 'return bindings["ALT-SHIFT-Q"]', 'taken'), 'TOGGLESHEATH');
  assert.equal(runLua(L, 'return tostring(ArkyDB.keyDefaulted)', 'taken-flag'), '2');
  // Hasta la 1.0.4 la tecla era Ctrl+Mayús+S (y se apuntaba true): quien la tiene pasa a Alt+Mayús+Q.
  runLua(L, 'ArkyDB.keyDefaulted = true; bindings = { ["CTRL-SHIFT-S"] = "ARKYAI_SYNC" }; chat = {}; FireEvent("PLAYER_LOGIN")', 'login-old-key');
  assert.equal(runLua(L, 'return tostring(bindings["ALT-SHIFT-Q"]) .. " " .. tostring(bindings["CTRL-SHIFT-S"])', 'moved'), 'ARKYAI_SYNC nil');
  assert.match(runLua(L, 'return table.concat(chat, "\\n")', 'chat-moved'), /ahora es Alt-Mayús-Q \(antes Ctrl-Mayús-S\)/);
  // Si la nueva está ocupada, se queda con la antigua.
  runLua(L, 'ArkyDB.keyDefaulted = true; bindings = { ["CTRL-SHIFT-S"] = "ARKYAI_SYNC", ["ALT-SHIFT-Q"] = "TOGGLESHEATH" }; FireEvent("PLAYER_LOGIN")', 'login-old-taken');
  assert.equal(runLua(L, 'return bindings["CTRL-SHIFT-S"] .. " " .. bindings["ALT-SHIFT-Q"]', 'old-kept'), 'ARKYAI_SYNC TOGGLESHEATH');
  // Con otra tecla elegida por el jugador no se toca nada.
  runLua(L, 'ArkyDB.keyDefaulted = true; bindings = { ["F9"] = "ARKYAI_SYNC" }; FireEvent("PLAYER_LOGIN")', 'login-own-key');
  assert.equal(runLua(L, 'return tostring(bindings["ALT-SHIFT-Q"]) .. " " .. bindings["F9"]', 'own-kept'), 'nil ARKYAI_SYNC');
  // Con la 1.0.4 apuntada pero sin tecla (la quitó o estaba ocupada), la nueva se pone una vez.
  runLua(L, 'ArkyDB.keyDefaulted = true; bindings = {}; FireEvent("PLAYER_LOGIN")', 'login-old-none');
  assert.equal(runLua(L, 'return bindings["ALT-SHIFT-Q"]', 'old-none'), 'ARKYAI_SYNC');
  // Teclas propias del personaje: cada personaje con las suyas recibe la tecla, aunque la cuenta ya la tenga.
  runLua(L, 'bindingSet = 2; bindings = {}; savedBindings = nil; FireEvent("PLAYER_LOGIN")', 'login-char-set');
  assert.equal(runLua(L, 'return bindings["ALT-SHIFT-Q"] .. " " .. tostring(savedBindings)', 'char-set'), 'ARKYAI_SYNC 2', 'y se guarda en las del personaje');
  assert.equal(runLua(L, 'return tostring(ArkyDB.keyDefaultedChars["Arky-Shadowheart"])', 'char-flag'), '2');
  runLua(L, 'bindings = {}; FireEvent("PLAYER_LOGIN"); bindingSet = 1', 'login-char-set-again');
  assert.equal(runLua(L, 'return next(bindings) == nil', 'char-set-once'), true, 'una vez por personaje');
  // El juego aún no leyó Bindings.xml (addon actualizado con WoW abierto): se espera al próximo inicio.
  runLua(L, 'ArkyDB.keyDefaulted = nil; bindings = {}; bindingCommands = { "MOVEFORWARD" }; FireEvent("PLAYER_LOGIN")', 'login-unknown');
  assert.equal(runLua(L, 'return next(bindings) == nil and ArkyDB.keyDefaulted == nil', 'unknown'), true);
  // En combate (SetBinding no se puede usar) tampoco: se intenta la próxima vez.
  runLua(L, 'bindingCommands = { "MOVEFORWARD", "ARKYAI_SYNC" }; inCombat = true; FireEvent("PLAYER_LOGIN"); inCombat = false', 'login-combat');
  assert.equal(runLua(L, 'return next(bindings) == nil and ArkyDB.keyDefaulted == nil', 'combat-bind'), true);
  runLua(L, 'FireEvent("PLAYER_LOGIN")', 'login-again');
  assert.equal(runLua(L, 'return bindings["ALT-SHIFT-Q"]', 'bound-later'), 'ARKYAI_SYNC');
  const bindingsXml = fs.readFileSync(path.join(ADDON_DIR, 'Bindings.xml'), 'utf8');
  assert.match(bindingsXml, /<Binding name="ARKYAI_SYNC" header="ARKYAI">\s*ArkyAI_Sync\(\)\s*<\/Binding>/);
  assert.equal(runLua(L, 'return BINDING_HEADER_ARKYAI .. " / " .. BINDING_NAME_ARKYAI_SYNC', 'binding-names'),
    'Arky / Enviar datos a la app (recarga la interfaz)');

  // ---- La app lo lee ----
  const { ArkyDB } = parseSavedVariables(svText);
  const snap = ArkyDB.chars['Arky-Shadowheart'];
  assert.equal(ArkyDB.schema, 1);
  assert.equal(ArkyDB.auction, undefined, 'sin Auctionator no se guardan precios');
  assert.equal(snap.auction, undefined);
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
    wowFound: true, installedVersion: '', bundledVersion: '1.0.10',
    games: [{ name: '', version: '', interfaceOk: true }],
  });
  const installed = wow.installAddon(fakeWow, ADDON_DIR);
  assert.deepEqual(installed, { version: '1.0.10' });
  assert.equal(installed.version, wow.addonStatus(fakeWow, ADDON_DIR).bundledVersion);
  assert.ok(fs.existsSync(path.join(fakeWow, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.lua')));
  assert.ok(fs.existsSync(path.join(fakeWow, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.toc')));
  assert.ok(fs.existsSync(path.join(fakeWow, 'Interface', 'AddOns', 'ArkyAI', 'Bindings.xml')));
  assert.deepEqual(wow.addonStatus(fakeWow, ADDON_DIR), {
    wowFound: true, installedVersion: '1.0.10', bundledVersion: '1.0.10',
    games: [{ name: '', version: '1.0.10', interfaceOk: true }],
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
  assert.equal(wow.installAddon(bare, ADDON_DIR).version, '1.0.10');
  assert.ok(fs.existsSync(path.join(bare, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.toc')));
  fs.rmSync(wowRoot, { recursive: true, force: true });

  // ---- Varias versiones del juego: WoW Forever y Retail en la misma carpeta «World of Warcraft» ----
  const bothRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'arky-wowboth-'));
  const BUILD_HEAD = 'Branch!STRING:0|Active!DEC:1|Build Key!HEX:16|Version!STRING:0|Product!STRING:0';
  const buildInfo = (retail) => `${BUILD_HEAD}\nus|1|aaa|1.60.1.71139|wowf\nus|1|bbb|${retail}|wow\n`;
  fs.writeFileSync(path.join(bothRoot, '.build.info'), buildInfo('12.0.5.66102'));
  const gameDir = (name, flavor) => {
    const dir = path.join(bothRoot, name);
    fs.mkdirSync(path.join(dir, 'Interface', 'AddOns'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.flavor.info'), `Product Flavor!STRING:0\n${flavor}\n`);
    return dir;
  };
  // Solo Retail: elegir la raíz entra en _retail_.
  const retail = gameDir('_retail_', 'wow');
  assert.equal(wow.normalizeWowPath(bothRoot), retail, 'sin Forever, la raíz entra en la que haya');
  const foreverDir = gameDir('_forever_', 'wowf');
  fs.mkdirSync(path.join(bothRoot, '_classic_')); // carpeta vacía (lo que deja Battle.net al desinstalar): no cuenta
  assert.equal(wow.normalizeWowPath(bothRoot), foreverDir, 'con las dos, Forever primero');
  assert.deepEqual(wow.gameDirs(foreverDir), [foreverDir, retail]);
  assert.deepEqual(wow.gameDirs(retail), [retail, foreverDir], 'la elegida va primero');
  assert.deepEqual(wow.gameDirs(fakeWow), [fakeWow], 'una carpeta suelta: solo ella');
  assert.deepEqual([wow.gameName(foreverDir), wow.gameName(retail), wow.gameName(fakeWow)], ['WoW Forever', 'Retail', '']);
  // La «Versión del juego» de Ajustes y la carpeta van juntas.
  assert.equal(wow.normalizeWowPath(bothRoot, 'Retail (Midnight)'), retail, 'con Retail elegido, la raíz entra en _retail_');
  assert.equal(wow.normalizeWowPath(bothRoot, 'MoP Classic'), foreverDir, 'si la elegida no está, Forever primero');
  assert.equal(wow.normalizeWowPath(foreverDir, 'Retail (Midnight)'), foreverDir, 'la carpeta de una versión se respeta');
  assert.equal(wow.dirForVersion(foreverDir, 'Retail (Midnight)'), retail);
  assert.equal(wow.dirForVersion(retail, 'WoW Forever'), foreverDir);
  assert.equal(wow.dirForVersion(foreverDir, 'MoP Classic'), '', 'la _classic_ vacía no cuenta');
  assert.equal(wow.dirForVersion(fakeWow, 'Retail (Midnight)'), '', 'una carpeta suelta no tiene más versiones');
  assert.equal(wow.dirForVersion('', 'Retail (Midnight)'), '');
  assert.deepEqual(
    [wow.versionForDir(retail), wow.versionForDir(foreverDir, 'Retail (Midnight)'), wow.versionForDir(fakeWow, 'Retail (Midnight)')],
    ['Retail (Midnight)', 'WoW Forever', ''],
  );
  const eraDir = path.join(bothRoot, '_classic_era_');
  assert.equal(wow.versionForDir(eraDir, 'Hardcore'), 'Hardcore', 'Hardcore y Classic Era comparten carpeta');
  assert.equal(wow.versionForDir(eraDir, 'WoW Forever'), 'Classic Era / Anniversary');
  // El número de cada versión del juego para el .toc: 1.60.1 → 16001 y 12.0.5 → 120005.
  assert.equal(wow.gameInterface(foreverDir), 16001);
  assert.equal(wow.gameInterface(retail), 120005);
  assert.equal(wow.gameInterface(fakeWow), 0, 'sin .build.info no se sabe');
  assert.equal(wow.tocForGame('## Interface: 16001\r\n## Title: Arky\r\n', 120005), '## Interface: 16001, 120005\r\n## Title: Arky\r\n');
  assert.equal(wow.tocForGame('## Interface: 16001, 120005\n', 120005), '## Interface: 16001, 120005\n', 'si ya está, igual');
  assert.equal(wow.tocForGame('## Title: Arky\n', 16001), '## Interface: 16001\n## Title: Arky\n');
  assert.equal(wow.tocForGame('## Interface: 16001\n', 0), '## Interface: 16001\n', 'sin número, igual');

  // Nunca instalado: al arrancar la app no se instala solo.
  assert.deepEqual(wow.syncAddon(foreverDir, ADDON_DIR), []);
  assert.equal(fs.existsSync(path.join(retail, 'Interface', 'AddOns', 'ArkyAI')), false);
  // «Instalar addon» lo pone en las dos, cada una con su número en el .toc.
  const both = wow.installAddonInGames(foreverDir, ADDON_DIR);
  assert.deepEqual(both, { version: '1.0.10', games: ['WoW Forever', 'Retail'] });
  const tocOf = (dir) => fs.readFileSync(path.join(dir, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.toc'), 'utf8');
  assert.match(tocOf(foreverDir), /^## Interface: 16001$/m);
  assert.match(tocOf(retail), /^## Interface: 16001, 120005$/m);
  assert.ok(fs.existsSync(path.join(retail, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.lua')));
  assert.deepEqual(wow.addonStatus(foreverDir, ADDON_DIR).games, [
    { name: 'WoW Forever', version: '1.0.10', interfaceOk: true },
    { name: 'Retail', version: '1.0.10', interfaceOk: true },
  ]);
  assert.deepEqual(wow.syncAddon(foreverDir, ADDON_DIR), [], 'al día: no se toca nada');
  // Retail se actualiza a un parche nuevo: el .toc se queda atrás y se le añade el número nuevo.
  fs.writeFileSync(path.join(bothRoot, '.build.info'), buildInfo('12.0.7.67000'));
  assert.deepEqual(wow.addonStatus(foreverDir, ADDON_DIR).games.map((g) => g.interfaceOk), [true, false]);
  assert.deepEqual(wow.syncAddon(foreverDir, ADDON_DIR), [retail]);
  assert.match(tocOf(retail), /^## Interface: 16001, 120005, 120007$/m);
  // Si en Retail falta (la instaló después), se pone también ahí; en la que tiene uno más nuevo no se toca.
  fs.rmSync(path.join(retail, 'Interface', 'AddOns', 'ArkyAI'), { recursive: true, force: true });
  assert.equal(wow.addonStatus(foreverDir, ADDON_DIR).installedVersion, '1.0.10', 'la que está sigue contando');
  assert.deepEqual(wow.addonStatus(foreverDir, ADDON_DIR).games[1], { name: 'Retail', version: '', interfaceOk: true });
  const foreverToc = path.join(foreverDir, 'Interface', 'AddOns', 'ArkyAI', 'ArkyAI.toc');
  fs.writeFileSync(foreverToc, tocOf(foreverDir).replace('1.0.10', '9.9.9'));
  assert.deepEqual(wow.syncAddon(foreverDir, ADDON_DIR), [retail]);
  assert.ok(tocOf(retail).includes('## Version: 1.0.10'));
  assert.ok(tocOf(foreverDir).includes('## Version: 9.9.9'), 'uno más nuevo no se pisa');
  assert.equal(wow.addonStatus(foreverDir, ADDON_DIR).installedVersion, '1.0.10', 'la más vieja de las dos');

  // Los datos: los de la última versión del juego en la que jugaste.
  const svIn = (dir) => {
    const d = path.join(dir, 'WTF', 'Account', '1#1', 'SavedVariables');
    fs.mkdirSync(d, { recursive: true });
    return path.join(d, 'ArkyAI.lua');
  };
  const t0 = Math.floor(Date.now() / 1000);
  fs.writeFileSync(svIn(foreverDir), svText, 'utf8');
  fs.writeFileSync(svIn(retail), svText, 'utf8');
  fs.utimesSync(svIn(foreverDir), t0 - 60, t0 - 60);
  fs.utimesSync(svIn(retail), t0, t0);
  assert.deepEqual(wow.savedVariablesInGames(foreverDir).map((f) => f.file), [svIn(retail), svIn(foreverDir)]);
  const bothUpdates = [];
  const bothWatcher = wow.createContextWatcher({ getWowPath: () => foreverDir, onChange: (s) => bothUpdates.push(s), intervalMs: 1e9 });
  bothWatcher.start();
  try {
    // Se ve el último con el que se jugó: el de Retail. Su clave lleva la carpeta delante (el mismo nombre en
    // Forever es otro personaje, con sus chats).
    const R_KEY = '_retail_:Arky-Shadowheart';
    let s = bothUpdates.at(-1);
    assert.deepEqual([s.file, s.game, s.charKey, s.latest], [svIn(retail), 'Retail', R_KEY, true]);
    // La lista junta los de las dos, Forever primero; «Último» solo en el de Retail.
    assert.ok(s.characters.length >= 2);
    assert.equal(s.characters[0].game, 'WoW Forever');
    assert.ok(s.characters.filter((c) => c.game === 'WoW Forever').every((c) => !c.key.includes(':')), 'las claves de Forever no cambian');
    assert.ok(s.characters.filter((c) => c.game === 'Retail').every((c) => c.key.startsWith('_retail_:')));
    assert.deepEqual(s.characters.filter((c) => c.last).map((c) => c.key), [R_KEY]);
    assert.match(bothWatcher.contextFor('hola'), /Estos datos son de su partida en Retail\./);
    // Con el idioma de su cliente, para que la IA dé los nombres del juego en ese idioma.
    assert.deepEqual(bothWatcher.gameOf(), { name: 'Retail', dir: retail, locale: 'esMX' });
    assert.equal(bothWatcher.gameOf('Arky-Shadowheart').name, 'WoW Forever');
    assert.equal(bothWatcher.nameOf(R_KEY), bothWatcher.nameOf('Arky-Shadowheart'));
    // Elegir el de Forever: sus datos, y la IA sabe que con el que juega ahora es otro, en Retail.
    bothWatcher.select('Arky-Shadowheart');
    s = bothUpdates.at(-1);
    assert.deepEqual([s.file, s.game, s.charKey, s.latest], [svIn(foreverDir), 'WoW Forever', 'Arky-Shadowheart', false]);
    const awayText = bothWatcher.contextFor('hola');
    assert.match(awayText, /el último con el que jugó es [^)]*, en Retail\)/);
    assert.match(awayText, /Estos datos son de su partida en WoW Forever\./);
    // El chat de un personaje usa sus datos aunque se vea otro.
    assert.match(bothWatcher.contextFor('hola', R_KEY), /partida en Retail\./);
    assert.doesNotMatch(bothWatcher.contextFor('hola', R_KEY), /no es con el que está jugando/);
    // Sigue jugando en Retail con el mismo: se queda el elegido. Vuelve a Forever: la app le sigue.
    fs.utimesSync(svIn(retail), t0 + 5, t0 + 5);
    bothWatcher.refresh();
    assert.equal(bothUpdates.at(-1).charKey, 'Arky-Shadowheart');
    fs.utimesSync(svIn(foreverDir), t0 + 10, t0 + 10);
    bothWatcher.refresh();
    s = bothUpdates.at(-1);
    assert.deepEqual([s.game, s.charKey, s.latest], ['WoW Forever', 'Arky-Shadowheart', true]);
    // Elige el de Retail y entra en Retail con él: lo sigue (ya no está «elegido», es el último).
    bothWatcher.select(R_KEY);
    assert.equal(bothUpdates.at(-1).latest, false);
    fs.utimesSync(svIn(retail), t0 + 15, t0 + 15);
    bothWatcher.refresh();
    assert.deepEqual([bothUpdates.at(-1).charKey, bothUpdates.at(-1).latest], [R_KEY, true]);
    // Los chats de antes de que fueran por personaje (cuando solo había Forever) van a los de Forever.
    const owners = bothWatcher.assignChats([{ id: 'viejo', at: Date.now() }]);
    assert.ok(Object.values(owners).every((k) => !k.startsWith('_retail_:')));
  } finally {
    bothWatcher.stop();
  }
  // Addons recomendados: en Retail, sin los que son solo de Forever (Questie, OpenMap, Shortest Path Forever).
  assert.deepEqual(wow.recommendedAddons(retail).map((a) => a.id), ['auctionator', 'waypoints', 'spy']);
  assert.deepEqual(wow.recommendedAddons(retail)[1].options.map((o) => o.title), ['TomTom']);
  assert.deepEqual(wow.recommendedAddons(foreverDir).map((a) => a.id), ['questie', 'auctionator', 'waypoints', 'openmap', 'spy']);
  assert.deepEqual([wow.isForeverDir(foreverDir), wow.isForeverDir(retail), wow.isForeverDir(fakeWow)], [true, false, true]);
  // La versión del juego para la IA sale del personaje; sin TomTom en Retail se sugiere TomTom, no Shortest Path Forever.
  const prompt = require('../electron/prompt.cjs');
  assert.deepEqual(['WoW Forever', 'Retail', 'Classic Era', 'Otra'].map(prompt.gameVersionFor), ['WoW Forever', 'Retail (Midnight)', 'Classic Era / Anniversary', '']);
  const retailPrompt = prompt.buildSystemPrompt({ gameVersion: 'Retail (Midnight)' }, 'datos', '', { waypointAddons: [], forever: false });
  assert.match(retailPrompt, /Versión del juego: Retail \(Midnight\)\./);
  assert.match(retailPrompt, /sugiriendo instalar TomTom/);
  assert.doesNotMatch(retailPrompt, /Shortest Path Forever/);
  assert.match(prompt.buildSystemPrompt({}, 'datos', '', { waypointAddons: [] }), /Shortest Path Forever/);
  // Sin el addon en Retail, sus datos ya no cuentan.
  fs.utimesSync(svIn(retail), t0 + 20, t0 + 20);
  fs.rmSync(path.join(retail, 'Interface', 'AddOns', 'ArkyAI'), { recursive: true, force: true });
  assert.deepEqual(wow.savedVariablesInGames(foreverDir).map((f) => f.file), [svIn(foreverDir)]);
  fs.rmSync(bothRoot, { recursive: true, force: true });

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
  // Ajustes → addons recomendados: QuestieDB, Auctionator, uno de waypoints (aquí ya están los dos), OpenMap y Spy.
  assert.equal(wow.recommendedAddons(''), null, 'sin carpeta de WoW no se sabe');
  let rec = wow.recommendedAddons(wpWow);
  assert.deepEqual(rec.map((a) => [a.id, a.installed]), [
    ['questie', false],
    ['auctionator', false],
    ['waypoints', true],
    ['openmap', false],
    ['spy', false],
  ]);
  assert.deepEqual(rec[2].options.map((o) => o.installed), [true, true]);
  assert.deepEqual(rec[2].options.map((o) => o.version), ['', ''], 'sin «## Version» no hay versión');
  for (const a of rec) {
    for (const o of a.options) {
      // OpenMap no está en CurseForge: su página es la de GitHub.
      assert.match(o.url, a.id === 'openmap' ? /^https:\/\/github\.com\/openmap-world\/openmap$/ : /^https:\/\/www\.curseforge\.com\/wow\/addons\/[a-z-]+$/);
    }
  }
  fs.mkdirSync(path.join(wpAddons, 'Auctionator'));
  fs.writeFileSync(path.join(wpAddons, 'Auctionator', 'Auctionator.toc'), '## Title: Auctionator\n## Version: 357\n');
  // Solo el .toc de su versión del juego, como QuestieDB; la «v» de delante no se repite; un marcador sin rellenar no es versión.
  fs.mkdirSync(path.join(wpAddons, 'QuestieDB'));
  fs.writeFileSync(path.join(wpAddons, 'QuestieDB', 'QuestieDB_Forever.toc'), '## Title: QuestieDB\n## Version: 1.1.7\n');
  fs.mkdirSync(path.join(wpAddons, 'OpenMap'));
  fs.writeFileSync(path.join(wpAddons, 'OpenMap', 'OpenMap.toc'), '## Title: OpenMap\n## Version: v0.8.14\n');
  fs.mkdirSync(path.join(wpAddons, 'Spy'));
  fs.writeFileSync(path.join(wpAddons, 'Spy', 'Spy.toc'), '## Title: Spy\n## Version: @project-version@\n');
  rec = wow.recommendedAddons(wpWow);
  const versionOf = (id) => rec.find((a) => a.id === id).options[0].version;
  assert.equal(rec.find((a) => a.id === 'auctionator').installed, true);
  assert.equal(versionOf('auctionator'), '357');
  assert.equal(versionOf('questie'), '1.1.7');
  assert.equal(versionOf('openmap'), '0.8.14');
  assert.equal(versionOf('spy'), '');
  assert.equal(rec.find((a) => a.id === 'spy').installed, true);
  fs.rmSync(wpWow, { recursive: true, force: true });

  // ---- Precios de la subasta con Auctionator ----
  await testAuction();

  // ---- Huellas: lo que haces cada día ----
  testHuellas();

  // ---- WoW Forever: nombre y apellido ----
  testSurnames();

  // ---- Tiempo jugado (/played) ----
  testPlayed();

  // ---- Retail: el mapa del Diario con los archivos del juego ----
  testRetailMap();

  console.log('OK: todas las pruebas del addon pasaron');
} catch (err) {
  console.error('FALLO:', err);
  process.exitCode = 1;
}
})();
