-- Arky AI: recopila el contexto del personaje y lo guarda en ArkyDB (SavedVariables).
-- WoW escribe ArkyDB en disco al hacer /reload, cerrar sesión o salir del juego,
-- y la app de escritorio Arky AI lee ese archivo para dar contexto a la IA.
--
-- El addon solo LEE información del juego: no automatiza nada ni envía nada a internet.

local VERSION = "1.0.3"
local SCHEMA = 1
local DEBOUNCE_SECONDS = 3

local PREFIX = "|cff7ea6ffArky AI|r: "

local function say(msg)
  DEFAULT_CHAT_FRAME:AddMessage(PREFIX .. msg)
end

-- Mensajes del chat en el idioma del cliente de WoW (español en esES/esMX, inglés en el resto).
local STRINGS = {
  es = {
    noData = "todavía no hay datos. Espera unos segundos o escribe /arky sync.",
    counts = "%d misiones, %d habilidades, %d objetos equipados, %d tipos de objeto en bolsas.",
    collapsed = "ojo: hay categorías de misiones plegadas en tu registro; sus misiones no se incluyen.",
    errors = "algunas secciones fallaron: ",
    whenSent = "La app Arky AI recibe estos datos al hacer /reload, cerrar sesión o con /arky sync.",
    commands = "comandos:",
    helpSync = "  /arky sync — envía tus datos actuales a la app (recarga la interfaz)",
    helpStatus = "  /arky estado — muestra qué datos se están guardando",
    firstLogin = "¡hola! Ya estoy listo con este personaje. Escribe /arky sync para que la app te vea ahora mismo (si no, te verá al cerrar sesión).",
    bindingSync = "Enviar datos a la app (recarga la interfaz)",
    helpKey = "  %s — lo mismo que /arky sync (cámbiala en las opciones de teclas del juego, sección Arky AI)",
    helpNoKey = "  Puedes poner una tecla para /arky sync en las opciones de teclas del juego (sección Arky AI)",
    keyAssigned = "atajo listo: pulsa %s para enviar tus datos a la app. Puedes cambiarlo en las opciones de teclas del juego (sección Arky AI).",
    inCombat = "en combate no se puede recargar la interfaz. Prueba cuando salgas del combate.",
    auction = "%d precios de la subasta (Auctionator) listos para la app.",
    auctionEmpty = "Auctionator aún no tiene precios: escanea en la casa de subastas y la app los verá.",
  },
  en = {
    noData = "no data yet. Wait a few seconds or type /arky sync.",
    counts = "%d quests, %d skills, %d equipped items, %d item types in bags.",
    collapsed = "heads up: some quest log categories are collapsed; their quests are not included.",
    errors = "some sections failed: ",
    whenSent = "The Arky AI app receives this data on /reload, logout or /arky sync.",
    commands = "commands:",
    helpSync = "  /arky sync — sends your current data to the app (reloads the UI)",
    helpStatus = "  /arky status — shows what data is being saved",
    firstLogin = "hi! I'm ready for this character. Type /arky sync so the app can see you right now (otherwise it will when you log out).",
    bindingSync = "Send data to the app (reloads the UI)",
    helpKey = "  %s — same as /arky sync (change it in the game's key bindings, Arky AI section)",
    helpNoKey = "  You can set a key for /arky sync in the game's key bindings (Arky AI section)",
    keyAssigned = "shortcut ready: press %s to send your data to the app. You can change it in the game's key bindings (Arky AI section).",
    inCombat = "the UI can't be reloaded in combat. Try again once you're out of combat.",
    auction = "%d auction house prices (Auctionator) ready for the app.",
    auctionEmpty = "Auctionator has no prices yet: scan at the auction house and the app will see them.",
  },
}
local L = STRINGS[(GetLocale() or ""):sub(1, 2) == "es" and "es" or "en"]

-- Nombres que muestra la ventana de asignación de teclas del juego (Bindings.xml).
BINDING_HEADER_ARKYAI = "Arky AI"
BINDING_NAME_ARKYAI_SYNC = L.bindingSync

local function round(n, decimals)
  local m = 10 ^ (decimals or 0)
  return math.floor(n * m + 0.5) / m
end

local function linkName(link)
  return link and link:match("%[(.-)%]") or nil
end

-- ---------------------------------------------------------------------------
-- Secciones de datos. Cada una se ejecuta con pcall: si una API no existe en
-- esta versión del juego, esa sección se omite y el resto sigue funcionando.
-- ---------------------------------------------------------------------------

local function collectCharacter()
  local className, classFile = UnitClass("player")
  local raceName, raceFile = UnitRace("player")
  local factionFile, factionName = UnitFactionGroup("player")
  local guildName, guildRank = GetGuildInfo("player")
  return {
    name = UnitName("player"),
    realm = GetRealmName(),
    class = className,
    classFile = classFile,
    race = raceName,
    raceFile = raceFile,
    sex = UnitSex("player"), -- 2 = masculino, 3 = femenino (para el retrato de raza)
    faction = factionName,
    factionFile = factionFile,
    level = UnitLevel("player"),
    xp = UnitXP("player"),
    xpMax = UnitXPMax("player"),
    rested = GetXPExhaustion() or 0,
    money = GetMoney(),
    guild = guildName,
    guildRank = guildRank,
    dead = UnitIsDeadOrGhost("player") and true or nil,
  }
end

local function collectLocation()
  local loc = {
    zone = GetRealZoneText(),
    subzone = GetSubZoneText(),
  }
  local inInstance, instanceType = IsInInstance()
  if inInstance then loc.instance = instanceType end
  if IsResting() then loc.resting = true end
  if GetBindLocation then loc.hearth = GetBindLocation() end

  if C_Map and C_Map.GetBestMapForUnit then
    local mapID = C_Map.GetBestMapForUnit("player")
    if mapID then
      loc.mapID = mapID
      local info = C_Map.GetMapInfo(mapID)
      if info then loc.map = info.name end
      -- Subir por los mapas padre hasta el continente (Kalimdor, Reinos del Este…).
      local CONTINENT = Enum and Enum.UIMapType and Enum.UIMapType.Continent or 2
      local cur, depth = info, 0
      while cur and depth < 10 do
        if cur.mapType == CONTINENT then
          loc.continent = cur.name
          break
        end
        if not cur.parentMapID or cur.parentMapID == 0 then break end
        cur = C_Map.GetMapInfo(cur.parentMapID)
        depth = depth + 1
      end
      local pos = C_Map.GetPlayerMapPosition(mapID, "player")
      if pos then
        local x, y = pos:GetXY()
        if x and x > 0 then
          loc.x = round(x * 100, 1)
          loc.y = round(y * 100, 1)
        end
      end
    end
  end
  return loc
end

local function objectivesModern(questID)
  local list = {}
  local objs = C_QuestLog.GetQuestObjectives and C_QuestLog.GetQuestObjectives(questID)
  if objs then
    for _, o in ipairs(objs) do
      if o.text and o.text ~= "" then
        list[#list + 1] = { text = o.text, done = o.finished and true or nil }
      end
    end
  end
  return list
end

local function objectivesLegacy(index)
  local list = {}
  if GetNumQuestLeaderBoards then
    for j = 1, GetNumQuestLeaderBoards(index) or 0 do
      local text, _, finished = GetQuestLogLeaderBoard(j, index)
      if text and text ~= "" then
        list[#list + 1] = { text = text, done = finished and true or nil }
      end
    end
  end
  return list
end

-- ---------------------------------------------------------------------------
-- Dónde se entrega cada misión, usando QuestieDB (si está instalado).
-- QuestieDB guarda quién recibe la misión (PNJ u objeto) y dónde está: zona (AreaID) y x, y en 0..100.
-- ---------------------------------------------------------------------------

local areaToUiMap -- AreaID -> uiMapID (para /way #mapID); false si no se pudo cargar

local function loadAreaMap()
  if areaToUiMap ~= nil then return areaToUiMap end
  areaToUiMap = false
  local lib = _G.LibQuestieDB
  local zoneDB = lib and lib.Support and lib.Support.Get and lib.Support.Get("ZoneDB")
  local private = zoneDB and zoneDB.private
  if not private then return areaToUiMap end
  local loader = loadstring or load
  local function readTable(src)
    if type(src) == "table" then return src end
    if type(src) ~= "string" or not loader then return nil end
    local fn = loader(src)
    if not fn then return nil end
    local ok, t = pcall(fn)
    return ok and type(t) == "table" and t or nil
  end
  local map = readTable(private.areaIdToUiMapId)
  if map then
    for area, uiMap in pairs(readTable(private.areaIdToUiMapIdOverride) or {}) do map[area] = uiMap end
    areaToUiMap = map
  end
  return areaToUiMap
end

local function zoneName(areaID, uiMapID)
  if uiMapID and uiMapID > 0 and C_Map and C_Map.GetMapInfo then
    local info = C_Map.GetMapInfo(uiMapID)
    if info and info.name then return info.name end
  end
  if C_Map and C_Map.GetAreaInfo then
    local name = C_Map.GetAreaInfo(areaID)
    if name and name ~= "" then return name end
  end
  return nil
end

-- Mejor punto de un PNJ/objeto: preferentemente en el mapa donde está el jugador.
local function bestSpawn(spawns, playerMapID)
  if type(spawns) ~= "table" then return nil end
  local areaMap = loadAreaMap() or {}
  local best
  for areaID, points in pairs(spawns) do
    if type(points) == "table" then
      for _, p in ipairs(points) do
        local x, y = p[1], p[2]
        -- Coordenadas de mapa válidas: 0..100 (QuestieDB tiene algún punto raro fuera de rango).
        if type(x) == "number" and type(y) == "number" and x > 0 and y > 0 and x <= 100 and y <= 100 then
          local uiMap = areaMap[areaID]
          local here = playerMapID and uiMap == playerMapID
          if not best or (here and not best.here) then
            best = { areaID = areaID, mapID = uiMap, x = round(x, 1), y = round(y, 1), here = here or nil }
          end
          break -- un punto por zona basta
        end
      end
    end
  end
  return best
end

local function questTurnIn(questID, playerMapID)
  local QuestDB, NpcDB, ObjectDB = _G.QuestDB, _G.NpcDB, _G.ObjectDB
  if not (QuestDB and QuestDB.Get) then return nil end
  local finishers = QuestDB.Get(questID, "finishedBy")
  if type(finishers) ~= "table" then return nil end

  local candidates = {}
  for _, id in ipairs(finishers[1] or {}) do candidates[#candidates + 1] = { kind = "npc", id = id, db = NpcDB } end
  for _, id in ipairs(finishers[2] or {}) do candidates[#candidates + 1] = { kind = "object", id = id, db = ObjectDB } end

  for _, c in ipairs(candidates) do
    if c.db and c.db.Get then
      local spot = bestSpawn(c.db.Get(c.id, "spawns"), playerMapID)
      local name = c.db.Get(c.id, "name")
      if name then
        local t = { kind = c.kind, id = c.id, name = name }
        if c.kind == "npc" then t.sub = NpcDB.Get(c.id, "subName") end
        if spot then
          t.x, t.y, t.mapID, t.areaID = spot.x, spot.y, spot.mapID, spot.areaID
          t.zone = zoneName(spot.areaID, spot.mapID)
        end
        return t
      end
    end
  end
  return nil
end

local function addTurnIns(quests)
  if not (_G.QuestDB and _G.QuestDB.Get) then return false end
  local playerMapID = C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player")
  for _, q in ipairs(quests) do
    if q.id then
      local ok, t = pcall(questTurnIn, q.id, playerMapID)
      if ok and t then q.turnIn = t end
    end
  end
  return true
end

local function collectQuests()
  local quests, collapsed = {}, {}
  local header

  if C_QuestLog and C_QuestLog.GetInfo and C_QuestLog.GetNumQuestLogEntries then
    for i = 1, C_QuestLog.GetNumQuestLogEntries() do
      local info = C_QuestLog.GetInfo(i)
      if info then
        if info.isHeader then
          header = info.title
          if info.isCollapsed then collapsed[#collapsed + 1] = info.title end
        elseif info.questID and info.questID > 0 then
          local q = {
            id = info.questID,
            title = info.title,
            level = info.level,
            zone = header,
            objectives = objectivesModern(info.questID),
          }
          if info.suggestedGroup and info.suggestedGroup > 0 then q.group = info.suggestedGroup end
          if C_QuestLog.IsComplete and C_QuestLog.IsComplete(info.questID) then q.complete = true end
          quests[#quests + 1] = q
        end
      end
    end
  elseif GetNumQuestLogEntries and GetQuestLogTitle then
    for i = 1, (GetNumQuestLogEntries()) do
      local title, level, suggestedGroup, isHeader, isCollapsed, isComplete, _, questID = GetQuestLogTitle(i)
      if isHeader then
        header = title
        if isCollapsed then collapsed[#collapsed + 1] = title end
      elseif title then
        local q = { id = questID, title = title, level = level, zone = header, objectives = objectivesLegacy(i) }
        if suggestedGroup and suggestedGroup > 0 then q.group = suggestedGroup end
        if isComplete == 1 or isComplete == true then q.complete = true end
        if isComplete == -1 then q.failed = true end
        quests[#quests + 1] = q
      end
    end
  end

  local questie = addTurnIns(quests)
  return {
    list = quests,
    collapsedHeaders = (#collapsed > 0) and collapsed or nil,
    questieDB = questie or nil,
  }
end

local function collectSkills()
  local skills = {}
  if GetNumSkillLines and GetSkillLineInfo then
    local group
    for i = 1, GetNumSkillLines() do
      local name, isHeader, _, rank, _, _, maxRank = GetSkillLineInfo(i)
      if isHeader then
        group = name
      elseif name then
        skills[#skills + 1] = { name = name, rank = rank, max = maxRank, group = group }
      end
    end
  elseif GetProfessions and GetProfessionInfo then
    local indices = { GetProfessions() }
    for k = 1, 6 do
      local idx = indices[k]
      if idx then
        local name, _, rank, maxRank = GetProfessionInfo(idx)
        if name then skills[#skills + 1] = { name = name, rank = rank, max = maxRank } end
      end
    end
  end
  return skills
end

local EQUIP_SLOTS = {
  "HeadSlot", "NeckSlot", "ShoulderSlot", "BackSlot", "ChestSlot", "ShirtSlot", "TabardSlot", "WristSlot",
  "HandsSlot", "WaistSlot", "LegsSlot", "FeetSlot", "Finger0Slot", "Finger1Slot", "Trinket0Slot",
  "Trinket1Slot", "MainHandSlot", "SecondaryHandSlot", "RangedSlot",
}

-- ---------------------------------------------------------------------------
-- Equipo: nivel de objeto, ranura y estadísticas (para comparar en la app).
-- Las estadísticas van con su clave sin prefijo (ITEM_MOD_STAMINA_SHORT -> STAMINA) y
-- statLabels guarda cómo las llama el cliente de WoW (en su idioma).
-- ---------------------------------------------------------------------------

local statLabels = {}

local function itemStats(link)
  local fn = (C_Item and C_Item.GetItemStats) or GetItemStats
  if not fn or not link then return nil end
  local ok, raw = pcall(fn, link)
  if not ok or type(raw) ~= "table" then return nil end
  local out, n = {}, 0
  for k, v in pairs(raw) do
    if type(k) == "string" and type(v) == "number" and v ~= 0 then
      local key = k:gsub("^ITEM_MOD_", ""):gsub("_SHORT$", "")
      out[key] = round(v, 1)
      if not statLabels[key] then statLabels[key] = _G[k] or key end
      n = n + 1
    end
  end
  if n > 0 then return out end
end

local function itemLevelInfo(link)
  local ilvl, req
  if GetItemInfo then
    local ok, _, _, _, il, rl = pcall(GetItemInfo, link)
    if ok then ilvl, req = il, rl end
  end
  if GetDetailedItemLevelInfo then
    local ok, il = pcall(GetDetailedItemLevelInfo, link)
    if ok and il then ilvl = il end
  end
  return ilvl, req
end

-- Añade nivel, ranura y estadísticas a un objeto si se puede equipar (a los demás no les hace falta).
local function addGearInfo(entry, link, itemID)
  if not GetItemInfoInstant then return end
  local ok, _, _, _, equipLoc, _, classID, subclassID = pcall(GetItemInfoInstant, itemID or link)
  if not ok or not equipLoc or equipLoc == "" or equipLoc == "INVTYPE_NON_EQUIP_IGNORE" then return end
  entry.equipLoc = equipLoc
  -- Tipo de arma o armadura (tela, malla, bastón…): para saber si tu clase puede usarlo.
  if entry.classID == nil then entry.classID = classID end
  if entry.subclassID == nil then entry.subclassID = subclassID end
  local ilvl, req = itemLevelInfo(link)
  entry.ilvl = ilvl
  if req and req > 1 then entry.reqLevel = req end
  entry.stats = itemStats(link)
end

-- ---------------------------------------------------------------------------
-- Precios de la subasta, de Auctionator (si está instalado). Auctionator los apunta cada vez que el
-- jugador escanea en la casa de subastas; aquí solo se leen. Todo va con pcall: si Auctionator cambia
-- por dentro, se queda sin precios y lo demás sigue igual.
-- ---------------------------------------------------------------------------

local AUCTIONATOR_CALLER = "Arky AI"
-- Tope de precios que se guardan (los más recientes), para que el archivo no crezca sin límite.
local MAX_AUCTION_ITEMS = 20000

local function auctionator()
  local a = _G.Auctionator
  if type(a) == "table" and type(a.API) == "table" and type(a.API.v1) == "table" then return a end
end

-- Precio por unidad en la subasta (cobre) y días desde que se vio, de un objeto por su enlace.
-- Con el enlace, Auctionator distingue las variantes ("… del oso") y cae al precio base si no la tiene.
local function auctionPrice(link)
  local a = auctionator()
  if not (a and link) then return nil end
  local okPrice, price = pcall(a.API.v1.GetAuctionPriceByItemLink, AUCTIONATOR_CALLER, link)
  if not okPrice or type(price) ~= "number" or price <= 0 then return nil end
  local okAge, age = pcall(a.API.v1.GetAuctionAgeByItemLink, AUCTIONATOR_CALLER, link)
  return price, (okAge and type(age) == "number") and age or nil
end

-- Lo que paga un vendedor por unidad (cobre), o nil si no lo compra.
local function vendorPrice(link)
  if not (GetItemInfo and link) then return nil end
  local ok, price = pcall(function() return select(11, GetItemInfo(link)) end)
  if ok and type(price) == "number" and price > 0 then return price end
end

local function addPrices(entry, link)
  local price, age = auctionPrice(link)
  if price then
    entry.ah = price
    entry.ahDays = age
  end
  entry.vendor = vendorPrice(link)
end

-- Nombre de un objeto por su ID (si el juego no lo tiene en caché, se pide para la próxima vez).
local function itemNameByID(id)
  if C_Item and C_Item.GetItemNameByID then
    local ok, name = pcall(C_Item.GetItemNameByID, id)
    if ok and type(name) == "string" and name ~= "" then return name end
  end
  if GetItemInfo then
    local ok, name = pcall(GetItemInfo, id)
    if ok and type(name) == "string" and name ~= "" then return name end
  end
  if C_Item and C_Item.RequestLoadItemDataByID then pcall(C_Item.RequestLoadItemDataByID, id) end
end

local function latestDay(days)
  local best
  if type(days) == "table" then
    for day in pairs(days) do
      local d = tonumber(day)
      if d and (not best or d > best) then best = d end
    end
  end
  return best
end

-- Qué guarda Auctionator de cada objeto: "123" (normal), "gr:123:7" (variante con sufijo, WoW Forever)
-- o "g:123:250" (por nivel de objeto, otras versiones). Las mascotas ("p:…") no se exportan.
local function parseAuctionKey(key)
  local id = key:match("^(%d+)$")
  if id then return tonumber(id) end
  local gid, suffix = key:match("^gr:(%d+):(%d+)$")
  if gid then return tonumber(gid), tonumber(suffix) end
  local lid, ilvl = key:match("^g:(%d+):(%d+)$")
  if lid then return tonumber(lid), nil, tonumber(ilvl) end
end

-- Reino de la subasta que usa Auctionator ahora (los personajes del mismo reino y facción la comparten).
local function auctionRealm()
  local a = auctionator()
  local realm = a and type(a.State) == "table" and a.State.CurrentRealm
  if type(realm) == "string" and realm ~= "" then return realm end
end

local function collectAuction()
  local realm = auctionRealm()
  if realm then return { addon = "Auctionator", realm = realm } end
end

-- Todos los precios que tiene Auctionator del reino actual, con su nombre, para que la app pueda
-- responder "¿cuánto vale…?" aunque no lo lleves encima. Va en ArkyDB.auction[reino], no en cada
-- personaje. Devuelve el reino y cuántos precios guardó (nil si no hay Auctionator).
local function exportAuction()
  local a = auctionator()
  local realm = auctionRealm()
  -- Auctionator.Database.db es su tabla de precios del reino actual (al cerrar sesión, Auctionator
  -- comprime AUCTIONATOR_PRICE_DATABASE, pero esta tabla sigue igual).
  local db = a and type(a.Database) == "table" and a.Database.db
  if not realm or type(db) ~= "table" then return nil end

  ArkyDB = ArkyDB or {}
  ArkyDB.auction = ArkyDB.auction or {}
  local previous = ArkyDB.auction[realm]
  -- Nombres de la vez anterior, por si alguno ya no está en la caché del juego.
  local known = {}
  if type(previous) == "table" and type(previous.items) == "table" then
    for _, it in ipairs(previous.items) do
      if type(it) == "table" and it.name then known[it.key or tostring(it.id)] = it.name end
    end
  end
  -- Sufijos de las variantes en el idioma del juego ("del oso"): Auctionator guarda su número.
  local suffixes = {}
  local toLabel = type(a.Utilities) == "table" and a.Utilities.SuffixesToLabel
  if type(toLabel) == "table" then
    for text, index in pairs(toLabel) do suffixes[index] = text end
  end

  local items, unnamed = {}, 0
  for key, data in pairs(db) do
    if type(key) == "string" and type(data) == "table" and type(data.m) == "number" and data.m > 0 then
      local id, suffix, ilvl = parseAuctionKey(key)
      if id then
        local name = itemNameByID(id)
        if name and suffix then
          name = suffixes[suffix] and (name .. " " .. suffixes[suffix]) or nil
        end
        name = name or known[key]
        if name then
          local day = latestDay(data.h)
          local qty = day and type(data.a) == "table" and (data.a[tostring(day)] or data.a[day]) or nil
          items[#items + 1] = {
            key = (suffix or ilvl) and key or nil,
            id = id,
            name = name,
            ilvl = ilvl,
            price = data.m,
            qty = type(qty) == "number" and qty or nil,
            day = day,
          }
        else
          unnamed = unnamed + 1
        end
      end
    end
  end
  if #items > MAX_AUCTION_ITEMS then
    table.sort(items, function(x, y) return (x.day or 0) > (y.day or 0) end)
    for i = #items, MAX_AUCTION_ITEMS + 1, -1 do items[i] = nil end
  end

  ArkyDB.auction[realm] = {
    updated = time(),
    addon = "Auctionator",
    version = type(a.State) == "table" and a.State.CurrentVersion or nil,
    -- Auctionator cuenta los días desde aquí (hora local): día de cada precio = day0 + day * 86400.
    day0 = type(a.Constants) == "table" and a.Constants.SCAN_DAY_0 or nil,
    items = items,
    unnamed = unnamed > 0 and unnamed or nil,
  }
  return realm, #items
end

local function collectEquipment()
  local items = {}
  for _, slotName in ipairs(EQUIP_SLOTS) do
    local ok, slotID = pcall(GetInventorySlotInfo, slotName)
    if ok and slotID then
      local link = GetInventoryItemLink("player", slotID)
      if link then
        local entry = {
          slot = _G[slotName:upper()] or slotName,
          slotKey = slotName, -- nombre interno (HeadSlot…), igual en todos los idiomas
          item = linkName(link),
          id = GetInventoryItemID("player", slotID),
          quality = GetInventoryItemQuality("player", slotID),
        }
        addGearInfo(entry, link, entry.id)
        pcall(addPrices, entry, link)
        items[#items + 1] = entry
      end
    end
  end
  return items
end

-- Enlace, cantidad, calidad, ID y si está ligado (nil si esta versión del juego no lo dice).
local function bagItem(bag, slot)
  if C_Container and C_Container.GetContainerItemInfo then
    local info = C_Container.GetContainerItemInfo(bag, slot)
    if info then return info.hyperlink, info.stackCount, info.quality, info.itemID, info.isBound end
  elseif GetContainerItemInfo then
    local _, count, _, quality, _, _, link, _, _, itemID = GetContainerItemInfo(bag, slot)
    return link, count, quality, itemID
  end
end

local function collectBags()
  local numSlotsFn = (C_Container and C_Container.GetContainerNumSlots) or GetContainerNumSlots
  local items, byName = {}, {}
  local total, free = 0, 0
  for bag = 0, (NUM_BAG_SLOTS or 4) do
    local slots = numSlotsFn(bag) or 0
    total = total + slots
    for slot = 1, slots do
      local link, count, quality, itemID, isBound = bagItem(bag, slot)
      if link then
        local name = linkName(link) or ("item:" .. tostring(itemID))
        local entry = byName[name]
        if not entry then
          entry = { name = name, count = 0, quality = quality, id = itemID }
          -- Tipo del objeto (para agrupar la mochila): no necesita que el objeto esté en caché.
          if GetItemInfoInstant then
            local _, itemType, itemSubType, _, _, classID, subclassID = GetItemInfoInstant(itemID or link)
            entry.type = itemType
            entry.subType = itemSubType
            entry.classID = classID
            entry.subclassID = subclassID
          end
          pcall(addGearInfo, entry, link, itemID)
          pcall(addPrices, entry, link)
          byName[name] = entry
          items[#items + 1] = entry
        end
        entry.count = entry.count + (count or 1)
        -- Ligado (no se puede subastar) solo si lo están todos los montones con ese nombre.
        if isBound == true then
          if entry.bound == nil then entry.bound = true end
        elseif isBound == false then
          entry.bound = false
        end
      else
        free = free + 1
      end
    end
  end
  -- Solo se guarda "bound = true" (lo normal es que no lo esté).
  for _, it in ipairs(items) do
    if it.bound ~= true then it.bound = nil end
  end
  return { items = items, slots = total, free = free }
end

local function collectTalents()
  if not (GetNumTalentTabs and GetTalentTabInfo) then return nil end
  local trees = {}
  for i = 1, GetNumTalentTabs() do
    local a, b, c, d, e = GetTalentTabInfo(i)
    local name, points
    if type(a) == "string" then
      name, points = a, c -- firma clásica: name, icon, pointsSpent
    else
      name, points = b, e -- firma moderna: id, name, description, icon, pointsSpent
    end
    if name and type(points) == "number" then trees[#trees + 1] = { name = name, points = points } end
  end
  local unspent = UnitCharacterPoints and UnitCharacterPoints("player") or nil
  return { trees = trees, unspent = unspent }
end

local function collectReputations()
  if not (GetNumFactions and GetFactionInfo) then return nil end
  local reps = {}
  for i = 1, GetNumFactions() do
    local name, _, standingID, barMin, barMax, barValue, _, _, isHeader, _, hasRep = GetFactionInfo(i)
    if name and (not isHeader or hasRep) and standingID then
      reps[#reps + 1] = {
        name = name,
        standing = _G["FACTION_STANDING_LABEL" .. standingID] or standingID,
        value = (barValue or 0) - (barMin or 0),
        max = (barMax or 0) - (barMin or 0),
      }
    end
  end
  return reps
end

local function collectGroup()
  local n = GetNumGroupMembers and GetNumGroupMembers() or 0
  if n == 0 then return nil end
  local raid = IsInRaid and IsInRaid()
  local members = {}
  for i = 1, n do
    local unit
    if raid then
      unit = "raid" .. i
    else
      unit = (i == 1) and "player" or ("party" .. (i - 1))
    end
    if UnitExists(unit) then
      members[#members + 1] = { name = UnitName(unit), class = UnitClass(unit), level = UnitLevel(unit) }
    end
  end
  return { raid = raid and true or nil, members = members }
end

local function collectTarget()
  if not UnitExists("target") then return nil end
  return {
    name = UnitName("target"),
    level = UnitLevel("target"),
    classification = UnitClassification("target"),
    creatureType = UnitCreatureType("target"),
    hostile = UnitCanAttack("player", "target") and true or nil,
    player = UnitIsPlayer("target") and true or nil,
    dead = UnitIsDead("target") and true or nil,
  }
end

-- Estadísticas del personaje (las que muestra la hoja de personaje del juego).
local function collectStats()
  local function try(fn, ...)
    if not fn then return nil end
    local ok, a, b, c = pcall(fn, ...)
    if ok then return a, b, c end
  end
  local out = { labels = statLabels, primary = {}, primaryNames = {} }
  for i = 1, 5 do
    local base, eff = try(UnitStat, "player", i)
    if base then
      out.primary[i] = eff or base
      out.primaryNames[i] = _G["SPELL_STAT" .. i .. "_NAME"] or ""
    end
  end
  local armorBase, armorEff = try(UnitArmor, "player")
  out.armor = armorEff or armorBase
  local apBase, apPos, apNeg = try(UnitAttackPower, "player")
  if apBase then out.attackPower = apBase + (apPos or 0) + (apNeg or 0) end
  local rapBase, rapPos, rapNeg = try(UnitRangedAttackPower, "player")
  if rapBase then out.rangedAttackPower = rapBase + (rapPos or 0) + (rapNeg or 0) end
  if GetSpellBonusDamage then
    local best = 0
    for school = 2, 7 do
      local v = try(GetSpellBonusDamage, school)
      if v and v > best then best = v end
    end
    out.spellPower = best
  end
  out.healing = try(GetSpellBonusHealing)
  local crit = try(GetCritChance)
  if crit then out.crit = round(crit, 2) end
  if GetSpellCritChance then
    local best = 0
    for school = 2, 7 do
      local v = try(GetSpellCritChance, school)
      if v and v > best then best = v end
    end
    out.spellCrit = round(best, 2)
  end
  local dodge = try(GetDodgeChance)
  if dodge then out.dodge = round(dodge, 2) end
  out.health = try(UnitHealthMax, "player")
  out.mana = try(UnitPowerMax, "player", 0)
  return out
end

local SECTIONS = {
  { "character", collectCharacter },
  { "location", collectLocation },
  { "quests", collectQuests },
  { "skills", collectSkills },
  { "equipment", collectEquipment },
  { "bags", collectBags },
  { "stats", collectStats }, -- después de equipo y bolsas: usa sus nombres de estadísticas
  { "talents", collectTalents },
  { "reputations", collectReputations },
  { "group", collectGroup },
  { "target", collectTarget },
  { "auction", collectAuction },
}

-- ---------------------------------------------------------------------------
-- Instantánea
-- ---------------------------------------------------------------------------

local function charKey()
  return (UnitName("player") or "?") .. "-" .. (GetRealmName() or "?")
end

-- ¿Sigue el juego dando los datos del personaje? Al salir del juego, a veces WoW ya los ha descargado
-- cuando llega PLAYER_LOGOUT: la mochila da 0 huecos, el equipo sale vacío, el oro y las estadísticas
-- en 0 y las misiones sin objetivos. Una foto así no debe pisar la última buena. En el mundo, la
-- mochila (bolsa 0) siempre tiene huecos y el aguante nunca es 0.
local function playerDataLoaded()
  local numSlotsFn = (C_Container and C_Container.GetContainerNumSlots) or GetContainerNumSlots
  if numSlotsFn then
    local ok, slots = pcall(numSlotsFn, 0)
    if ok and (slots or 0) == 0 then return false end
  end
  if UnitStat then
    local ok, base, effective = pcall(UnitStat, "player", 3)
    if ok and (effective or base or 0) == 0 then return false end
  end
  return true
end

local function snapshot(reason)
  ArkyDB = ArkyDB or {}
  ArkyDB.schema = SCHEMA
  ArkyDB.chars = ArkyDB.chars or {}

  local key = charKey()
  local previous = ArkyDB.chars[key] or {}
  local snap = {
    updated = time(),
    reason = reason,
    addonVersion = VERSION,
    build = select(4, GetBuildInfo()),
    locale = GetLocale(),
  }
  local errors = {}

  for _, section in ipairs(SECTIONS) do
    local name, fn = section[1], section[2]
    local ok, result = pcall(fn)
    if ok then
      snap[name] = result
    else
      errors[#errors + 1] = name .. ": " .. tostring(result)
      snap[name] = previous[name] -- conserva el último dato bueno
    end
  end

  if #errors > 0 then snap.errors = errors end
  ArkyDB.chars[key] = snap
  ArkyDB.last = key
  return snap
end

-- Muchos eventos llegan en ráfaga (bolsas, misiones): se agrupan en una sola instantánea.
local scheduled = false
local function scheduleSnapshot(reason)
  if scheduled then return end
  if not (C_Timer and C_Timer.After) then
    snapshot(reason)
    return
  end
  scheduled = true
  C_Timer.After(DEBOUNCE_SECONDS, function()
    scheduled = false
    snapshot(reason)
  end)
end

-- ---------------------------------------------------------------------------
-- Enviar los datos ya: /arky sync o la tecla (Bindings.xml, comando ARKYAI_SYNC)
-- ---------------------------------------------------------------------------

-- Tecla que se pone sola una vez si está libre. Ctrl+Mayús+S no la usa el juego por defecto.
local DEFAULT_KEY = "CTRL-SHIFT-S"
local BINDING = "ARKYAI_SYNC"

local function inCombat()
  return InCombatLockdown and InCombatLockdown() or false
end

local function sync()
  snapshot("sync")
  -- Recargar en mitad de un combate deja al jugador sin interfaz unos segundos.
  if inCombat() then
    say(L.inCombat)
    return
  end
  ReloadUI()
end

-- Global: la llama la tecla asignada en Bindings.xml.
function ArkyAI_Sync()
  sync()
end

local function keyText(key)
  if GetBindingText then
    local ok, text = pcall(GetBindingText, key, "KEY_")
    if ok and text and text ~= "" then return text end
  end
  return key
end

-- Tecla asignada al comando (o nil).
local function boundKey()
  if not GetBindingKey then return nil end
  local ok, key = pcall(GetBindingKey, BINDING)
  return ok and key or nil
end

-- ¿El juego ya conoce el comando? Un Bindings.xml nuevo solo se lee al abrir el juego: si el addon se
-- actualizó con el juego abierto, tras /reload el comando aún no existe y hay que esperar al próximo inicio.
local function bindingKnown()
  if not (GetNumBindings and GetBinding) then return false end
  for i = 1, GetNumBindings() do
    if GetBinding(i) == BINDING then return true end
  end
  return false
end

-- La primera vez (una sola por cuenta) pone DEFAULT_KEY si el jugador no tiene ya una tecla para esto
-- y esa combinación está libre. Si luego la quita o la cambia, no se vuelve a tocar.
local function ensureDefaultKey()
  if ArkyDB and ArkyDB.keyDefaulted then return end
  if inCombat() or not bindingKnown() then return end -- SetBinding no se puede usar en combate
  ArkyDB = ArkyDB or {}
  ArkyDB.keyDefaulted = true
  if boundKey() then return end
  local action = GetBindingAction and GetBindingAction(DEFAULT_KEY)
  if action ~= nil and action ~= "" then return end -- ocupada por otra cosa: no se quita
  if not (SetBinding and SetBinding(DEFAULT_KEY, BINDING)) then return end
  if SaveBindings then pcall(SaveBindings, GetCurrentBindingSet and GetCurrentBindingSet() or 1) end
  say(string.format(L.keyAssigned, keyText(DEFAULT_KEY)))
end

-- ---------------------------------------------------------------------------
-- Eventos
-- ---------------------------------------------------------------------------

local frame = CreateFrame("Frame")
local loggedIn = false

local UPDATE_EVENTS = {
  "QUEST_LOG_UPDATE",
  "ZONE_CHANGED",
  "ZONE_CHANGED_INDOORS",
  "ZONE_CHANGED_NEW_AREA",
  "PLAYER_LEVEL_UP",
  "PLAYER_XP_UPDATE",
  "PLAYER_MONEY",
  "BAG_UPDATE_DELAYED",
  "PLAYER_EQUIPMENT_CHANGED",
  "SKILL_LINES_CHANGED",
  "CHARACTER_POINTS_CHANGED",
  "UPDATE_FACTION",
  "GROUP_ROSTER_UPDATE",
  "PLAYER_TARGET_CHANGED",
}

frame:SetScript("OnEvent", function(_, event)
  if event == "PLAYER_LOGIN" then
    loggedIn = true
    -- Primera vez con este personaje (la app aún no tiene sus datos): se le dice cómo enviarlos ya.
    local firstTime = not (ArkyDB and ArkyDB.chars and ArkyDB.chars[charKey()])
    for _, ev in ipairs(UPDATE_EVENTS) do
      pcall(frame.RegisterEvent, frame, ev) -- algunos eventos pueden no existir en esta versión
    end
    scheduleSnapshot("login")
    if firstTime then say(L.firstLogin) end
    pcall(ensureDefaultKey)
  elseif event == "PLAYER_LOGOUT" then
    -- Última instantánea justo antes de que WoW escriba el archivo, si el juego aún tiene los datos.
    -- Si ya los descargó, se queda la última buena (la de los eventos, como mucho de hace unos segundos).
    if loggedIn and playerDataLoaded() then pcall(snapshot, "logout") end
    -- Los precios de la subasta no dependen de que el personaje siga cargado: se guardan siempre.
    if loggedIn then pcall(exportAuction) end
  else
    scheduleSnapshot(event)
  end
end)
frame:RegisterEvent("PLAYER_LOGIN")
frame:RegisterEvent("PLAYER_LOGOUT")

-- ---------------------------------------------------------------------------
-- Comandos: /arky
-- ---------------------------------------------------------------------------

local function count(t)
  return t and #t or 0
end

local function printStatus()
  local snap = ArkyDB and ArkyDB.chars and ArkyDB.chars[charKey()]
  if not snap then
    say(L.noData)
    return
  end
  local quests = snap.quests and snap.quests.list
  local bags = snap.bags
  say(string.format(
    L.counts,
    count(quests), count(snap.skills), count(snap.equipment), bags and count(bags.items) or 0
  ))
  if snap.quests and snap.quests.collapsedHeaders then
    say(L.collapsed)
  end
  if snap.errors then
    say(L.errors .. table.concat(snap.errors, "; "))
  end
  local ok, realm, prices = pcall(exportAuction)
  if ok and realm then
    say(prices > 0 and string.format(L.auction, prices) or L.auctionEmpty)
  end
  say(L.whenSent)
end

SLASH_ARKY1 = "/arky"
SlashCmdList["ARKY"] = function(msg)
  local cmd = (msg or ""):lower():match("^%s*(%S*)")
  if cmd == "sync" then
    sync()
  elseif cmd == "estado" or cmd == "status" then
    snapshot("status")
    printStatus()
  else
    say("v" .. VERSION .. " — " .. L.commands)
    say(L.helpSync)
    say(L.helpStatus)
    local key = boundKey()
    say(key and string.format(L.helpKey, keyText(key)) or L.helpNoKey)
  end
end
