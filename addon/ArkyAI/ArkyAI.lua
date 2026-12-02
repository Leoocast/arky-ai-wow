-- Arky: recopila el contexto del personaje y lo guarda en ArkyDB (SavedVariables).
-- WoW escribe ArkyDB en disco al hacer /reload, cerrar sesión o salir del juego,
-- y la app de escritorio Arky lee ese archivo para dar contexto a la IA.
--
-- El addon solo LEE información del juego: no automatiza nada ni envía nada a internet.

local VERSION = "1.0.10"
local SCHEMA = 1
local DEBOUNCE_SECONDS = 3

local PREFIX = "|cff7ea6ffArky|r: "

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
    whenSent = "La app Arky recibe estos datos al hacer /reload, cerrar sesión o con /arky sync.",
    commands = "comandos:",
    helpSync = "  /arky sync — envía tus datos actuales a la app (recarga la interfaz)",
    helpStatus = "  /arky estado — muestra qué datos se están guardando",
    firstLogin = "¡hola! Ya estoy listo con este personaje. Escribe /arky sync para que la app te vea ahora mismo (si no, te verá al cerrar sesión).",
    bindingSync = "Enviar datos a la app (recarga la interfaz)",
    helpKey = "  %s — lo mismo que /arky sync (cámbiala en las opciones de teclas del juego, sección Arky)",
    helpNoKey = "  Puedes poner una tecla para /arky sync en las opciones de teclas del juego (sección Arky)",
    keyAssigned = "atajo listo: pulsa %s para enviar tus datos a la app. Puedes cambiarlo en las opciones de teclas del juego (sección Arky).",
    keyMoved = "el atajo para enviar tus datos a la app ahora es %s (antes %s). Puedes cambiarlo en las opciones de teclas del juego (sección Arky).",
    inCombat = "en combate no se puede recargar la interfaz. Prueba cuando salgas del combate.",
    auction = "%d precios de la subasta (Auctionator) listos para la app.",
    auctionEmpty = "Auctionator aún no tiene precios: escanea en la casa de subastas y la app los verá.",
    huellas = "Diario de hoy: %s recorridos (%s a pie), %d sitios, %d saltos.",
    huellasNoPos = "(el juego no da tu posición: la distancia sale de tu velocidad)",
  },
  en = {
    noData = "no data yet. Wait a few seconds or type /arky sync.",
    counts = "%d quests, %d skills, %d equipped items, %d item types in bags.",
    collapsed = "heads up: some quest log categories are collapsed; their quests are not included.",
    errors = "some sections failed: ",
    whenSent = "The Arky app receives this data on /reload, logout or /arky sync.",
    commands = "commands:",
    helpSync = "  /arky sync — sends your current data to the app (reloads the UI)",
    helpStatus = "  /arky status — shows what data is being saved",
    firstLogin = "hi! I'm ready for this character. Type /arky sync so the app can see you right now (otherwise it will when you log out).",
    bindingSync = "Send data to the app (reloads the UI)",
    helpKey = "  %s — same as /arky sync (change it in the game's key bindings, Arky section)",
    helpNoKey = "  You can set a key for /arky sync in the game's key bindings (Arky section)",
    keyAssigned = "shortcut ready: press %s to send your data to the app. You can change it in the game's key bindings (Arky section).",
    keyMoved = "the shortcut to send your data to the app is now %s (it was %s). You can change it in the game's key bindings (Arky section).",
    inCombat = "the UI can't be reloaded in combat. Try again once you're out of combat.",
    auction = "%d auction house prices (Auctionator) ready for the app.",
    auctionEmpty = "Auctionator has no prices yet: scan at the auction house and the app will see them.",
    huellas = "Today's journal: %s travelled (%s on foot), %d places, %d jumps.",
    huellasNoPos = "(the game doesn't give your position: distance comes from your speed)",
  },
}
local L = STRINGS[(GetLocale() or ""):sub(1, 2) == "es" and "es" or "en"]

-- Nombres que muestra la ventana de asignación de teclas del juego (Bindings.xml).
BINDING_HEADER_ARKYAI = "Arky"
BINDING_NAME_ARKYAI_SYNC = L.bindingSync

local function round(n, decimals)
  local m = 10 ^ (decimals or 0)
  return math.floor(n * m + 0.5) / m
end

local function linkName(link)
  return link and link:match("%[(.-)%]") or nil
end

-- Tu nombre y tu apellido. En WoW Forever los nombres llevan apellido y no hay reino: el segundo valor de
-- UnitName es el apellido y GetRealmName() sale vacío, así que dos personajes con el mismo nombre («Arky
-- Shadowheart» y «Arky Nightveil») solo se distinguen por el apellido. Fuera de Forever el apellido es nil.
local function playerName()
  local ok, name, surname = pcall(UnitNameUnmodified or UnitName, "player")
  if not ok or (issecretvalue and (issecretvalue(name) or issecretvalue(surname))) then return nil, nil end
  if type(name) ~= "string" or name == "" then name = nil end
  if type(surname) ~= "string" or surname == "" then surname = nil end
  return name, surname
end

-- ---------------------------------------------------------------------------
-- Secciones de datos. Cada una se ejecuta con pcall: si una API no existe en
-- esta versión del juego, esa sección se omite y el resto sigue funcionando.
-- ---------------------------------------------------------------------------

-- Retrato de la raza con los modelos nuevos (addon 1.0.6): el icono redondo de la pantalla de creación de
-- personaje. Es un trozo de una textura del juego (un «atlas»); la app lo recorta de los archivos del juego con
-- estos datos. { atlas, file (número de archivo), l, r, t, b (coordenadas de 0 a 1), w, h }; nil si no está.
local function racePortraitAtlas(raceFile, sex)
  if not (C_Texture and C_Texture.GetAtlasInfo and type(raceFile) == "string") then return nil end
  local race = raceFile:lower()
  local gender = sex == 3 and "female" or "male"
  local names = { "raceicon128-" .. race .. "-" .. gender, "raceicon-" .. race .. "-" .. gender }
  if race == "scourge" then
    names[#names + 1] = "raceicon128-undead-" .. gender
    names[#names + 1] = "raceicon-undead-" .. gender
  end
  for _, atlas in ipairs(names) do
    local ok, info = pcall(C_Texture.GetAtlasInfo, atlas)
    if ok and type(info) == "table" and info.file then
      return {
        atlas = atlas,
        file = info.file,
        l = info.leftTexCoord, r = info.rightTexCoord, t = info.topTexCoord, b = info.bottomTexCoord,
        w = info.width, h = info.height,
      }
    end
  end
end

-- Qué armaduras y armas sabe usar el personaje (addon 1.0.6), para que el Mercado diga quién puede ponerse cada
-- pieza. En Forever no hay habilidades de armas: se mira si conoce el hechizo pasivo de cada una. Va como texto con
-- "clase:subclase" de objeto separados por comas ("4:1,4:2,2:15"); nil si el juego no lo dice (ni la tela, que la
-- llevan todos).
local PROFICIENCY_SPELLS = {
  ["4:1"] = 9078, ["4:2"] = 9077, ["4:3"] = 8737, ["4:4"] = 750, ["4:6"] = 9116,
  ["2:0"] = 196, ["2:1"] = 197, ["2:2"] = 264, ["2:3"] = 266, ["2:4"] = 198, ["2:5"] = 199, ["2:6"] = 200,
  ["2:7"] = 201, ["2:8"] = 202, ["2:10"] = 227, ["2:13"] = 15590, ["2:15"] = 1180, ["2:16"] = 2567,
  ["2:18"] = 5011, ["2:19"] = 5009,
}

local function proficiencies()
  local known = IsPlayerSpell or IsSpellKnown
  if not known then return nil end
  local out, cloth = {}, false
  for key, spell in pairs(PROFICIENCY_SPELLS) do
    local ok, yes = pcall(known, spell)
    if ok and yes then
      out[#out + 1] = key
      if key == "4:1" then cloth = true end
    end
  end
  if not cloth then return nil end
  table.sort(out)
  return table.concat(out, ",")
end

-- Tiempo jugado (addon 1.0.9): el total de /played, que lleva el servidor desde que se creó el personaje
-- (también lo de antes de instalar el addon). Llega con TIME_PLAYED_MSG al pedirlo al entrar; desde ahí se le
-- suma lo que pasa (GetTime), para que cada instantánea lleve el total al día. nil hasta que llega.
local playedTotal, playedAt

local function playedNow()
  if not (playedTotal and playedAt and GetTime) then return nil end
  return math.floor(playedTotal + math.max(0, GetTime() - playedAt) + 0.5)
end

local function collectCharacter()
  local className, classFile = UnitClass("player")
  local raceName, raceFile = UnitRace("player")
  local factionFile, factionName = UnitFactionGroup("player")
  local guildName, guildRank = GetGuildInfo("player")
  local name, surname = playerName()
  return {
    name = name,
    surname = surname, -- solo en WoW Forever
    realm = GetRealmName(),
    class = className,
    classFile = classFile,
    race = raceName,
    raceFile = raceFile,
    sex = UnitSex("player"), -- 2 = masculino, 3 = femenino (para el retrato de raza)
    portrait = racePortraitAtlas(raceFile, UnitSex("player")),
    profs = proficiencies(),
    faction = factionName,
    factionFile = factionFile,
    level = UnitLevel("player"),
    xp = UnitXP("player"),
    xpMax = UnitXPMax("player"),
    rested = GetXPExhaustion() or 0,
    played = playedNow(), -- segundos jugados en total (/played)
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

-- Las funciones de objetos: la suelta (GetItemInfo…) o, donde ya no está (Retail), la de C_Item.
local function itemAPI(name)
  return _G[name] or (C_Item and C_Item[name])
end

local function itemLevelInfo(link)
  local ilvl, req
  local info = itemAPI("GetItemInfo")
  if info then
    local ok, _, _, _, il, rl = pcall(info, link)
    if ok then ilvl, req = il, rl end
  end
  local detailed = itemAPI("GetDetailedItemLevelInfo")
  if detailed then
    local ok, il = pcall(detailed, link)
    if ok and il then ilvl = il end
  end
  return ilvl, req
end

-- Añade nivel, ranura y estadísticas a un objeto si se puede equipar (a los demás no les hace falta).
local function addGearInfo(entry, link, itemID)
  local instant = itemAPI("GetItemInfoInstant")
  if not instant then return end
  local ok, _, _, _, equipLoc, _, classID, subclassID = pcall(instant, itemID or link)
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

local AUCTIONATOR_CALLER = "Arky"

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
  local info = itemAPI("GetItemInfo")
  if not (info and link) then return nil end
  local ok, price = pcall(function() return select(11, info(link)) end)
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

-- Mercado (addon 1.0.6): los precios ya no se copian. La app los lee enteros, con su historial por días, del
-- archivo de Auctionator (Auctionator.lua, junto a este). Aquí va lo que Auctionator no guarda: de cada objeto que
-- tiene precio, su nombre, calidad, clase, subclase, ranura, nivel de objeto, nivel para usarlo, precio en la
-- tienda e icono (número de archivo), y los nombres de las clases, subclases, ranuras y sufijos en el idioma del
-- juego. Va en ArkyDB.auction[reino] (los personajes del mismo reino y facción comparten la subasta):
--   { updated, addon, version, day0, prices = cuántos precios tiene Auctionator,
--     info = { [id] = "nombre\tcalidad\tclase\tsubclase\tranura\tnivel\tnivel para usarlo\ttienda\ticono" },
--     classes = { [clase] = nombre }, subclasses = { ["clase:subclase"] = nombre },
--     slots = { [ranura] = nombre }, suffixes = { [número] = "del oso" }, missing = sin nombre todavía }
-- Un campo que el juego aún no sabe va vacío. El nombre de lo que el juego no tiene en caché se pide en segundo
-- plano mientras juegas (missingNames) y se guarda en el siguiente /reload; mientras, vale el de la vez anterior.

local function itemInstant(id)
  local fn = (C_Item and C_Item.GetItemInfoInstant) or GetItemInfoInstant
  if not fn then return nil end
  local ok, _, itemType, itemSubType, equipLoc, icon, classID, subclassID = pcall(fn, id)
  if ok then return itemType, itemSubType, equipLoc, icon, classID, subclassID end
end

local function itemFull(id)
  local fn = (C_Item and C_Item.GetItemInfo) or GetItemInfo
  if not fn then return nil end
  local ok, name, _, quality, ilvl, reqLevel, _, _, _, _, _, sellPrice = pcall(fn, id)
  if ok and type(name) == "string" and name ~= "" then return name, quality, ilvl, reqLevel, sellPrice end
end

local function field(v)
  if v == nil then return "" end
  return (tostring(v):gsub("[\t\n]", " "))
end

-- Los ids de objeto con precio en Auctionator (una vez cada uno, aunque tenga variantes).
local function auctionIDs(db)
  local ids, n = {}, 0
  for key, data in pairs(db) do
    if type(key) == "string" and type(data) == "table" and type(data.m) == "number" and data.m > 0 then
      local id = parseAuctionKey(key)
      if id then
        ids[id] = true
        n = n + 1
      end
    end
  end
  return ids, n
end

local function auctionDB()
  local a = auctionator()
  local db = a and type(a.Database) == "table" and a.Database.db
  if type(db) == "table" then return a, db end
end

-- Guarda lo de cada objeto con precio en Auctionator. Devuelve el reino y cuántos precios tiene Auctionator
-- (nil si no hay Auctionator).
local function exportAuction()
  local a, db = auctionDB()
  local realm = auctionRealm()
  if not realm or not db then return nil end

  ArkyDB = ArkyDB or {}
  ArkyDB.auction = ArkyDB.auction or {}
  local previous = ArkyDB.auction[realm]
  -- Lo de la vez anterior, para los objetos que el juego ya no tiene en caché.
  local before = type(previous) == "table" and type(previous.info) == "table" and previous.info or {}

  -- Las claves van como texto ("2589"): con números sueltos, al guardarse podrían salir como lista con huecos.
  local ids, prices = auctionIDs(db)
  local info, classes, subclasses, slots, missing = {}, {}, {}, {}, 0
  for id in pairs(ids) do
    local key = tostring(id)
    local itemType, itemSubType, equipLoc, icon, classID, subclassID = itemInstant(id)
    if classID and itemType then classes[tostring(classID)] = itemType end
    if classID and subclassID and itemSubType then subclasses[classID .. ":" .. subclassID] = itemSubType end
    if type(equipLoc) == "string" and equipLoc ~= "" and type(_G[equipLoc]) == "string" then slots[equipLoc] = _G[equipLoc] end
    local name, quality, ilvl, reqLevel, sellPrice = itemFull(id)
    if name then
      info[key] = table.concat({
        field(name), field(quality), field(classID), field(subclassID), field(equipLoc),
        field(ilvl), field(reqLevel), field(sellPrice), field(icon),
      }, "\t")
    elseif type(before[key]) == "string" and before[key]:sub(1, 1) ~= "\t" then
      info[key] = before[key]
    else
      missing = missing + 1
      info[key] = table.concat({ "", "", field(classID), field(subclassID), field(equipLoc), "", "", "", field(icon) }, "\t")
    end
  end
  -- Sufijos de las variantes en el idioma del juego ("del oso"): Auctionator guarda su número.
  local suffixes = {}
  local toLabel = type(a.Utilities) == "table" and a.Utilities.SuffixesToLabel
  if type(toLabel) == "table" then
    for text, index in pairs(toLabel) do suffixes[tostring(index)] = text end
  end

  ArkyDB.auction[realm] = {
    updated = time(),
    addon = "Auctionator",
    version = type(a.State) == "table" and a.State.CurrentVersion or nil,
    -- Auctionator cuenta los días desde aquí (hora local): día de cada precio = day0 + day * 86400.
    day0 = type(a.Constants) == "table" and a.Constants.SCAN_DAY_0 or nil,
    prices = prices,
    info = info,
    classes = classes,
    subclasses = subclasses,
    slots = slots,
    suffixes = suffixes,
    missing = missing > 0 and missing or nil,
  }
  return realm, prices
end

-- Pide al juego, poco a poco, los objetos con precio que aún no tiene en caché, para que en el siguiente /reload
-- tengan nombre. MISSING_PER_STEP cada MISSING_STEP segundos; se empieza un rato después de entrar.
local MISSING_START, MISSING_STEP, MISSING_PER_STEP = 20, 0.25, 8

local function missingNames()
  if not (C_Timer and C_Timer.After) then return end
  local _, db = auctionDB()
  if not db then return end
  local request = (C_Item and C_Item.RequestLoadItemDataByID) or nil
  local queue = {}
  for id in pairs((auctionIDs(db))) do
    if not itemFull(id) then queue[#queue + 1] = id end
  end
  local function step()
    for _ = 1, MISSING_PER_STEP do
      local id = table.remove(queue)
      if not id then return end
      if request then pcall(request, id) else itemFull(id) end
    end
    C_Timer.After(MISSING_STEP, step)
  end
  step()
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
          local instant = itemAPI("GetItemInfoInstant")
          if instant then
            local _, itemType, itemSubType, _, _, classID, subclassID = instant(itemID or link)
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
  local reps = {}
  -- Retail: las reputaciones están en C_Reputation y cada una llega como tabla.
  if not (GetNumFactions and GetFactionInfo) then
    if not (C_Reputation and C_Reputation.GetNumFactions and C_Reputation.GetFactionDataByIndex) then return nil end
    for i = 1, C_Reputation.GetNumFactions() do
      local f = C_Reputation.GetFactionDataByIndex(i)
      if f and f.name and (not f.isHeader or f.isHeaderWithRep) and f.reaction then
        local low = f.currentReactionThreshold or 0
        reps[#reps + 1] = {
          name = f.name,
          standing = _G["FACTION_STANDING_LABEL" .. f.reaction] or f.reaction,
          value = (f.currentStanding or 0) - low,
          max = (f.nextReactionThreshold or 0) - low,
        }
      end
    end
    return reps
  end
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

-- La clave de cada personaje en ArkyDB.chars y ArkyDB.huellas: «Nombre-Apellido» en WoW Forever (como su
-- carpeta en WTF) y «Nombre-Reino» en el resto. Se guarda la primera completa: si al salir del juego ya no
-- se lee el nombre, lo último del día sigue yendo a su personaje.
local fullKey
local function charKey()
  if fullKey then return fullKey end
  local name, surname = playerName()
  local realm = GetRealmName()
  if type(realm) ~= "string" or realm == "" then realm = nil end
  local key = (name or "?") .. "-" .. (surname or realm or "?")
  if name and (surname or realm) then fullKey = key end
  return key
end

-- Hasta la 1.0.4 la clave era «Nombre-Reino» también en Forever, donde el reino sale vacío: «Arky-» para
-- todos los Arky, que compartían instantánea y Diario. Lo guardado así pasa al personaje con el que se
-- guardó la última vez (misma clase y raza); otro que se llame igual empieza su Diario de cero.
local function adoptOldKey()
  local name, surname = playerName()
  if not (name and surname) or type(ArkyDB) ~= "table" then return end
  local old, key = name .. "-" .. (GetRealmName() or "?"), charKey()
  if old == key then return end
  local chars = type(ArkyDB.chars) == "table" and ArkyDB.chars or {}
  local books = type(ArkyDB.huellas) == "table" and ArkyDB.huellas or {}
  local snap, book = chars[old], books[old]
  if snap == nil and book == nil then return end
  local c = type(snap) == "table" and type(snap.character) == "table" and snap.character or nil
  if c and (c.classFile ~= select(2, UnitClass("player")) or c.raceFile ~= select(2, UnitRace("player"))) then return end
  if book ~= nil and books[key] == nil then books[key], books[old] = book, nil end
  if snap ~= nil and chars[key] == nil then chars[key] = snap end
  chars[old] = nil
  if ArkyDB.last == old then ArkyDB.last = key end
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
-- Huellas (en la app se llama «Diario»): lo que haces cada día. Distancia por forma de moverte, sitios (y los que pisas por primera
-- vez), saltos, caídas, tiempo quieto y AFK, niveles, misiones, mobs, muertes, oro, objetos y peces.
--
-- Va en ArkyDB.huellas[personaje], aparte de la instantánea (que se rehace entera cada vez):
--   { since = cuándo empezó a contar,
--     sitios = { [sitio] = "AAAA-MM-DD" de la primera vez, o "antes" si ya estaba explorado al instalar },
--     dias = { ["AAAA-MM-DD"] = {
--       ses = { { inicio, fin } } (segundos desde las 0:00), t = segundos jugados,
--       m = { pie, montura, vuelo, nado, fantasma } (metros),
--       saltos, caidas, quieto, afk (segundos), nv = { nivel al empezar, nivel ahora }, xp, misiones, mobs,
--       muertes, oro = { ganado, gastado } (cobre), objetos, peces,
--       ruta = { { segundo, sitio, zona, marca, moriste } } (marca: "v" llegaste volando, "m" mazmorra;
--         moriste: 1 si moriste allí),
--       vuelos = { { desde, hasta } }, mz = { [mazmorra] = { segundos, metros } }, durmio = sitio,
--       traza = { línea, ... }, trazaT = texto, lapidas = { { segundo, x, y, verdugo } }, presas = texto,
--       presasN = { nombre, ... }, entregas = { ... }, recogidas = { ... }, oficios = { ... } } } }
--
-- Cada TICK segundos se mira cómo te mueves y cuánto: la diferencia de posición (UnitPosition o, si no,
-- el mapa) o, donde no se puede leer la posición (mazmorras), la velocidad por el tiempo. Todo se lee
-- con cuidado: en Forever algunas funciones pueden no estar o dar valores "secretos".
--
-- La traza (addon 1.0.4) son las rayas de por donde fuiste, para dibujarlas en el mapa del mundo de la app.
-- Cada línea es un texto: una letra de cómo ibas ("s" por tierra o agua, "v" en ruta de vuelo, "f" como
-- fantasma) y luego sus puntos, 6 caracteres cada uno (x y luego y, 3 caracteres de base 64 cada uno, A-Za-z0-9+/,
-- el de más peso primero) en décimas de «unidad del mundo»: píxeles del arte del mapa de Azeroth (uiMap 947),
-- donde OpenMap coloca cada zona con C_Map.GetMapRectOnMap. Un teletransporte, una pantalla de carga o una
-- mazmorra cortan la línea; los tramos rectos se guardan con dos puntos.
--
-- La hora del recorrido (addon 1.0.6), para repasar el día en la app: trazaT, marcas de 11 caracteres en la misma
-- base 64: la línea de la traza (2, desde 1), dónde estabas (x e y, 3 y 3, como sus puntos) y el segundo del día (3).
-- Ver markTime.
--
-- Muertes y mobs en el mapa (addon 1.0.4): lapidas, dónde moriste (x, y en unidades del mundo, como la traza; en
-- una mazmorra no hay posición: 0 y 0) y, desde la 1.0.6, quién te mató (verdugo: ver deathBlow). presas, los
-- mobs que mataste, 11 caracteres cada uno en la misma base 64: x e y (3 y 3, en décimas de unidad; tu posición al
-- matarlo), el segundo del día (3) y su nombre (2: su número en presasN, desde 1; 0 si no se supo). El nombre sale
-- de tu objetivo, el de tu mascota, el ratón o las placas de nombre, o de cuando lo tuviste de objetivo.
--
-- Misiones, recolección y profesiones (addon 1.0.8), para que salgan en el repaso del día: cada una con el segundo
-- del día y dónde estabas (x e y como las lápidas: 0 y 0 si no se sabe, en una mazmorra).
--   entregas = { { segundo, x, y, misión, experiencia, cobre, id de la misión } }
--   recogidas = { { segundo, x, y, tipo, de dónde, { { id, objeto, cantidad }, ... } } } (tipo: "min" minería,
--     "her" herboristería, "des" desuello, "pes" pesca; de dónde: el filón, la hierba o el mob, "" pescando)
--   oficios = { { segundo, x, y, "s", profesión, nivel } } al subir una profesión
--     y { { segundo, x, y, "c", id, objeto, cantidad } } al fabricar algo
-- ---------------------------------------------------------------------------

local TICK = 2             -- segundos entre lecturas
local YARD = 0.9144        -- metros por yarda
local MAX_SPEED = 60       -- yardas por segundo: más rápido es un teletransporte (piedra de hogar, ángel…)
local MAX_DT = 6           -- un hueco más largo (pantalla de carga) no cuenta como tiempo jugado
local STILL_AFTER = 60     -- segundos sin moverse antes de contar como quieto
local FALL_MIN = 1.2       -- segundos en el aire para que pueda ser una caída (un salto dura menos); además, tiene que hacer daño
local KEEP_DAYS = 400      -- días que se guardan
local MAX_STOPS = 80       -- sitios por día como mucho
local SESSION_GAP = 300    -- si vuelves antes de esto (un /reload) sigue la misma sesión
local PET_WINDOW = 4       -- segundos: lo que atacaba la mascota hace tan poco sigue siendo suyo
local SEED_GRID = 12       -- puntos por lado al mirar qué parte de cada mapa ya estaba explorada
local TRAIL = {
  WORLD = 947,     -- el mapa de Azeroth: la traza va en píxeles de su arte
  SCALE = 10,      -- se guarda en décimas de píxel
  STEP = 0.4,      -- lo que hay que moverse para un punto nuevo (unas 25 yardas)
  BEND = 0.15,     -- lo que puede apartarse un tramo de la recta y seguir siendo un solo tramo
  RUN = 60,        -- lecturas como mucho en un mismo tramo recto
  JUMP = 1.5,      -- unidades por segundo: más es un salto (solo sin posición en yardas; unas 60 yardas la unidad)
  MAX_POINTS = 4000, MAX_LINES = 300, -- por día
  KEEP_DAYS = 120, -- días que guardan su traza y sus mobs (lo demás de cada día dura los KEEP_DAYS de arriba)
  MAX_KILLS = 3000, MAX_GRAVES = 100, -- mobs y muertes con sitio, por día
  MAX_QUESTS = 300, MAX_GATHER = 1000, MAX_TRADE = 1500, -- misiones, recogidas y profesiones, por día
  MARK_EVERY = 30, MAX_MARKS = 3000, -- la hora del recorrido: cada cuántos segundos en marcha, y cuántas por día
  B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
}

local function readable(v)
  if v == nil or (issecretvalue and issecretvalue(v)) then return nil end
  return v
end

-- Llama a una función del juego sin romper nada si no existe, falla o da valores secretos.
local function safe(fn, ...)
  if type(fn) ~= "function" then return nil end
  local ok, a, b, c, d = pcall(fn, ...)
  if not ok then return nil end
  return readable(a), readable(b), readable(c), readable(d)
end

local function dayKey() return date("%Y-%m-%d") end
local function secOfDay()
  local t = date("*t")
  return t.hour * 3600 + t.min * 60 + t.sec
end

local H = {
  dayKey = nil,   -- día en curso (cambia a medianoche)
  pos = nil,      -- última posición: { x, y, mundo }
  posSource = nil, -- "unit", "map" o "speed": de dónde salió la última distancia
  clock = nil,    -- GetTime() de la última lectura
  still = 0,      -- segundos seguidos sin moverse
  taxi = false, taxiFrom = nil, nextVia = nil,
  falling = nil,  -- GetTime() en que empezó a caer
  fallHP = nil, fallCombat = nil, -- la vida y si estabas en combate al empezar a caer
  money = nil, xp = nil, xpMax = nil, level = nil,
  counted = {}, petTargets = {}, names = {}, sinceClean = 0,
  seeding = false,
}

local DAY_FIELDS = { "t", "saltos", "caidas", "quieto", "afk", "xp", "misiones", "mobs", "muertes", "objetos", "peces" }
local MODES = { "pie", "montura", "vuelo", "nado", "fantasma" }

local function huellasBook()
  ArkyDB = ArkyDB or {}
  if type(ArkyDB.huellas) ~= "table" then ArkyDB.huellas = {} end
  local key = charKey()
  local book = ArkyDB.huellas[key]
  if type(book) ~= "table" then
    book = { since = time(), sitios = {}, dias = {} }
    ArkyDB.huellas[key] = book
  end
  if type(book.sitios) ~= "table" then book.sitios = {} end
  if type(book.dias) ~= "table" then book.dias = {} end
  return book
end

-- El día pedido (hoy si no se dice), con todos sus campos aunque venga de una versión anterior.
local function dayRecord(book, key)
  key = key or dayKey()
  local d = book.dias[key]
  if type(d) ~= "table" then
    local level = safe(UnitLevel, "player") or 0
    d = { nv = { level, level } }
    book.dias[key] = d
    -- Se guardan los últimos KEEP_DAYS días.
    local keys = {}
    for k in pairs(book.dias) do keys[#keys + 1] = k end
    table.sort(keys)
    if #keys > KEEP_DAYS then
      for i = 1, #keys - KEEP_DAYS do book.dias[keys[i]] = nil end
    end
    -- La traza pesa más: solo la de los últimos TRAIL.KEEP_DAYS días.
    for i = 1, #keys - TRAIL.KEEP_DAYS do
      local old = book.dias[keys[i]]
      if type(old) == "table" then
        old.traza, old.trazaT, old.presas, old.presasN = nil, nil, nil, nil
        old.entregas, old.recogidas, old.oficios = nil, nil, nil
      end
    end
  end
  for _, f in ipairs(DAY_FIELDS) do d[f] = tonumber(d[f]) or 0 end
  if type(d.m) ~= "table" then d.m = {} end
  for _, k in ipairs(MODES) do d.m[k] = tonumber(d.m[k]) or 0 end
  if type(d.oro) ~= "table" then d.oro = { 0, 0 } end
  for _, k in ipairs({ "ses", "ruta", "vuelos", "traza", "lapidas", "presasN", "entregas", "recogidas", "oficios" }) do
    if type(d[k]) ~= "table" then d[k] = {} end
  end
  if type(d.mz) ~= "table" then d.mz = {} end
  if type(d.presas) ~= "string" then d.presas = "" end
  if type(d.trazaT) ~= "string" then d.trazaT = "" end
  if type(d.nv) ~= "table" then
    local level = safe(UnitLevel, "player") or 0
    d.nv = { level, level }
  end
  return d
end

local function today()
  local book = huellasBook()
  return dayRecord(book), book
end

-- Una sesión por día (un /reload no corta la sesión).
local function touchSession(d, now)
  local s = d.ses[#d.ses]
  if type(s) == "table" and now >= (s[1] or 0) and now - (s[2] or 0) <= SESSION_GAP then
    s[2] = now
  else
    d.ses[#d.ses + 1] = { now, now }
  end
end

-- Dónde estás: subzona (o zona si no hay), zona y si es una mazmorra.
local function currentPlace()
  local inInstance, kind = safe(IsInInstance)
  if inInstance and (kind == "party" or kind == "raid") then
    local name = safe(GetInstanceInfo) or safe(GetRealZoneText)
    return name, name, "m"
  end
  local zone = safe(GetRealZoneText) or safe(GetZoneText) or ""
  local sub = safe(GetSubZoneText) or ""
  if sub == "" then sub = zone end
  if sub == "" then return nil end
  return sub, zone, nil
end

local function notePlace()
  if safe(UnitOnTaxi, "player") then return end -- lo que sobrevuelas en una ruta de vuelo no cuenta
  local name, zone, via = currentPlace()
  if not name then return end
  local d, book = today()
  local route = d.ruta
  local last = route[#route]
  if type(last) == "table" and last[2] == name then return end
  local now = secOfDay()
  -- En la raya entre dos sitios: si vuelves al de antes enseguida, el de en medio no cuenta.
  local before = route[#route - 1]
  if type(before) == "table" and before[2] == name and type(last) == "table" and now - (last[1] or 0) < 45 and not last[4] and not last[5] then
    route[#route] = nil
    return
  end
  if #route >= MAX_STOPS then return end
  route[#route + 1] = { now, name, zone, via or H.nextVia }
  H.nextVia = nil
  -- Primera vez (mientras se mira lo explorado de antes, se deja para luego).
  if not H.seeding and book.sitios[name] == nil then book.sitios[name] = dayKey() end
end

-- Lo ya explorado al instalar (las partes descubiertas de cada mapa) no es «primera vez».
local function seedExplored(book)
  if book.seeded or H.seeding then return end
  if not (C_Map and C_Map.GetMapChildrenInfo and C_MapExplorationInfo and C_MapExplorationInfo.GetExploredAreaIDsAtPosition
      and C_Map.GetAreaInfo and CreateVector2D and C_Timer and C_Timer.After) then
    book.seeded = true
    return
  end
  local ZONE = Enum and Enum.UIMapType and Enum.UIMapType.Zone or 3
  local maps = {}
  for _, continent in pairs(TRAIL.CONTINENTS) do -- los de esta versión del juego (Kalimdor y los Reinos del Este en Forever)
    local list = safe(C_Map.GetMapChildrenInfo, continent, ZONE, true)
    if type(list) == "table" then
      for _, info in ipairs(list) do
        if type(info) == "table" and info.mapID then maps[#maps + 1] = info end
      end
    end
  end
  H.seeding = true
  local i = 0
  local function step()
    i = i + 1
    local info = maps[i]
    if not info then
      H.seeding = false
      book.seeded = true
      -- Lo pisado mientras se miraba: si no estaba explorado, es de hoy.
      local d = dayRecord(book)
      for _, stop in ipairs(d.ruta) do
        if type(stop) == "table" and stop[2] and book.sitios[stop[2]] == nil then book.sitios[stop[2]] = dayKey() end
      end
      return
    end
    local found = false
    for gx = 1, SEED_GRID do
      for gy = 1, SEED_GRID do
        local ids = safe(C_MapExplorationInfo.GetExploredAreaIDsAtPosition, info.mapID,
          CreateVector2D((gx - 0.5) / SEED_GRID, (gy - 0.5) / SEED_GRID))
        if type(ids) == "table" then
          for _, areaID in ipairs(ids) do
            local name = safe(C_Map.GetAreaInfo, areaID)
            if type(name) == "string" and name ~= "" then
              found = true
              if book.sitios[name] == nil then book.sitios[name] = "antes" end
            end
          end
        end
      end
    end
    if found and type(info.name) == "string" and book.sitios[info.name] == nil then book.sitios[info.name] = "antes" end
    C_Timer.After(0.05, step)
  end
  step()
end

-- Posición en yardas (x, y y el mundo o continente en que estás), o nil si el juego no la da.
local function readPosition()
  local y, x, _, world = safe(UnitPosition, "player")
  if x and y then return x, y, world or 0, "unit" end
  if C_Map and C_Map.GetBestMapForUnit and C_Map.GetPlayerMapPosition and C_Map.GetWorldPosFromMapPos then
    local mapID = safe(C_Map.GetBestMapForUnit, "player")
    local pos = mapID and safe(C_Map.GetPlayerMapPosition, mapID, "player")
    if pos then
      local continent, wpos = safe(C_Map.GetWorldPosFromMapPos, mapID, pos)
      if wpos and wpos.GetXY then
        local ok, wx, wy = pcall(wpos.GetXY, wpos)
        if ok and readable(wx) and readable(wy) then return wx, wy, continent or 0, "map" end
      end
    end
  end
  return nil
end

-- ---- Traza ----

TRAIL.rects = {} -- uiMapID -> { izquierda, derecha, arriba, abajo } en el mapa 947 (0..1), o false

-- Dónde estás en el mapa de Azeroth, en píxeles de su arte; nil si no se sabe (mazmorras, valores secretos).
local function worldPoint()
  if not (C_Map and C_Map.GetBestMapForUnit and C_Map.GetPlayerMapPosition and C_Map.GetMapRectOnMap) then return nil end
  local inInstance = safe(IsInInstance)
  if inInstance then return nil end
  if TRAIL.size == nil then
    local layers = safe(C_Map.GetMapArtLayers, TRAIL.WORLD)
    local layer = type(layers) == "table" and layers[1]
    local w = type(layer) == "table" and readable(layer.layerWidth)
    local h = type(layer) == "table" and readable(layer.layerHeight)
    TRAIL.size = (tonumber(w) and tonumber(h) and w > 0 and h > 0) and { w, h } or false
  end
  if not TRAIL.size then return nil end
  -- El mapa en que estás o, si no está en el de Azeroth (una cueva), el de encima.
  local mapID = safe(C_Map.GetBestMapForUnit, "player")
  for _ = 1, 4 do
    if not mapID or mapID == TRAIL.WORLD then return nil end
    local r = TRAIL.rects[mapID]
    if r == nil then
      local l, rr, t, b = safe(C_Map.GetMapRectOnMap, mapID, TRAIL.WORLD)
      r = (tonumber(l) and tonumber(rr) and tonumber(t) and tonumber(b) and rr > l and b > t) and { l, rr, t, b } or false
      TRAIL.rects[mapID] = r
    end
    if r then
      local pos = safe(C_Map.GetPlayerMapPosition, mapID, "player")
      if type(pos) ~= "table" or not pos.GetXY then return nil end
      local ok, x, y = pcall(pos.GetXY, pos)
      x, y = ok and readable(x), ok and readable(y)
      if not (tonumber(x) and tonumber(y)) or (x == 0 and y == 0) then return nil end
      return (r[1] + x * (r[2] - r[1])) * TRAIL.size[1], (r[3] + y * (r[4] - r[3])) * TRAIL.size[2]
    end
    local info = safe(C_Map.GetMapInfo, mapID)
    mapID = type(info) == "table" and readable(info.parentMapID) or nil
  end
  return nil
end

-- Un número entero en base 64 con len caracteres, el de más peso primero.
local function b64(n, len)
  n = math.max(0, math.min(64 ^ len - 1, math.floor(n)))
  local out = ""
  for _ = 1, len do
    local k = n % 64 + 1
    out = TRAIL.B64:sub(k, k) .. out
    n = math.floor(n / 64)
  end
  return out
end

local function trailNumber(n) return b64(n * TRAIL.SCALE + 0.5, 3) end
local function trailPoint(x, y) return trailNumber(x) .. trailNumber(y) end

-- Lo que se aparta (px, py) del segmento de (ax, ay) a (bx, by).
local function offSegment(ax, ay, bx, by, px, py)
  local dx, dy = bx - ax, by - ay
  local len2 = dx * dx + dy * dy
  local t = len2 > 0 and ((px - ax) * dx + (py - ay) * dy) / len2 or 0
  t = math.max(0, math.min(1, t))
  local qx, qy = ax + t * dx, ay + t * dy
  return math.sqrt((px - qx) ^ 2 + (py - qy) ^ 2)
end

local function trailMode()
  if safe(UnitOnTaxi, "player") then return "v" end
  if safe(UnitIsGhost, "player") then return "f" end
  return "s"
end

-- La hora del recorrido (addon 1.0.6): una marca en trazaT (línea, x, y, segundo del día) al empezar cada línea
-- (force), cada TRAIL.MARK_EVERY segundos mientras te mueves y, parado, una al pararte y otra al arrancar: así la
-- app sabe por dónde ibas a cada hora sin una marca cada pocos segundos. En T va la última (mt) y si estabas parado.
local function markTime(d, T, x, y, force)
  local now = secOfDay()
  local still = T.px ~= nil and math.abs(x - T.px) + math.abs(y - T.py) < 0.02
  T.px, T.py = x, y
  local due
  if force or not T.mt or now < T.mt then
    due = true -- línea nueva (o pasó la medianoche)
  elseif still then
    due = not T.stopped -- te acabas de parar
  else
    due = T.stopped or now - T.mt >= TRAIL.MARK_EVERY -- arrancas, o ya toca
  end
  if not due or #d.trazaT >= TRAIL.MAX_MARKS * 11 then return end
  d.trazaT = d.trazaT .. b64(T.line, 2) .. trailPoint(x, y) .. b64(now, 3)
  T.mt, T.stopped = now, still
end

-- Apunta dónde estás en la traza del día. jumped: desde la lectura anterior hubo un salto (teletransporte,
-- pantalla de carga) y la línea se corta; nil si no se sabe (se mira lo que te moviste en el mapa en dt
-- segundos). En memoria (T) va lo del tramo en curso: su primer punto (cx, cy),
-- el último guardado (lx, ly), si ese último aún puede moverse (tentative) y las lecturas del tramo (run).
local function noteTrail(d, key, jumped, dt)
  local T = TRAIL.now
  if not T or T.day ~= key then
    T = { day = key, count = 0 }
    for _, line in ipairs(d.traza) do
      if type(line) == "string" then T.count = T.count + math.floor((#line - 1) / 6) end
    end
    TRAIL.now = T
  end
  local x, y = worldPoint()
  if not x then
    T.line = nil
    return
  end
  if T.count >= TRAIL.MAX_POINTS then return end
  if jumped == nil then
    jumped = not (dt and dt > 0 and T.lx and math.sqrt((x - T.lx) ^ 2 + (y - T.ly) ^ 2) <= TRAIL.JUMP * dt)
  end
  local mode = trailMode()
  local going = T.line and type(d.traza[T.line]) == "string" and not jumped
  if going and T.mode ~= mode then
    -- Cambia cómo vas (despegas, aterrizas, mueres): línea nueva desde el último punto, sin hueco.
    if #d.traza >= TRAIL.MAX_LINES then return end
    d.traza[#d.traza + 1] = mode .. trailPoint(T.lx, T.ly)
    T.line, T.mode, T.cx, T.cy, T.run, T.tentative = #d.traza, mode, T.lx, T.ly, {}, false
    T.count = T.count + 1
    markTime(d, T, x, y, true)
  elseif not going then
    if #d.traza >= TRAIL.MAX_LINES then return end
    d.traza[#d.traza + 1] = mode .. trailPoint(x, y)
    T.line, T.mode, T.cx, T.cy, T.lx, T.ly, T.run, T.tentative = #d.traza, mode, x, y, x, y, {}, false
    T.count = T.count + 1
    markTime(d, T, x, y, true)
    return
  else
    markTime(d, T, x, y, false)
  end
  if math.sqrt((x - T.lx) ^ 2 + (y - T.ly) ^ 2) < TRAIL.STEP then return end
  local line = d.traza[T.line]
  -- ¿Sigue siendo un tramo recto? Si todas sus lecturas quedan cerca de la recta hasta aquí, el último punto
  -- se mueve aquí; si no, se queda donde estaba y empieza un tramo nuevo.
  local straight = T.tentative and #T.run < TRAIL.RUN
  if straight then
    for _, p in ipairs(T.run) do
      if offSegment(T.cx, T.cy, x, y, p[1], p[2]) > TRAIL.BEND then
        straight = false
        break
      end
    end
  end
  if straight then
    line = line:sub(1, -7) .. trailPoint(x, y)
  else
    if T.tentative then T.cx, T.cy, T.run = T.lx, T.ly, {} end
    line = line .. trailPoint(x, y)
    T.count = T.count + 1
    T.tentative = true
  end
  T.run[#T.run + 1] = { x, y }
  d.traza[T.line] = line
  T.lx, T.ly = x, y
end

-- ---- El mapa en la app (addon 1.0.4) ----
-- Dónde cae cada continente y cada capital en el mapa de Azeroth, para que la app ponga encima el minimapa del
-- juego (que va en yardas de cada continente) y el mapa propio de cada capital. Se mira al entrar y va en
-- ArkyDB.mapa (igual para todos los personajes):
--   { v = 1, mundo = { ancho, alto } (el arte del mapa 947),
--     continentes = { { continente, mapa, x0, y0, x1, y1, l, r, t, b } } (x0, y0: las yardas de la esquina de
--       arriba a la izquierda de su mapa; x1, y1: las de abajo a la derecha; l, r, t, b: su sitio en el 947, de 0 a 1),
--     ciudades = { { mapa, l, r, t, b, ancho, alto, ancho de tesela, alto de tesela, { archivo, ... } } },
--     zonas = { { mapa, l, r, t, b } } (addon 1.0.4: cada zona, ciudad o cueva de los continentes; con esto la app
--       pone en el mapa lo que otros addons guardan en coordenadas de zona, como las peleas de Spy),
--     arte = { { mapa, arte, ancho, alto, ancho de tesela, alto de tesela, "archivo,archivo,..." } } (addon 1.0.10, solo
--       en Retail: el arte del mapa de Azeroth, de cada continente y de cada zona o ciudad, para que la app arme su
--       mapa con los archivos del juego, como hace OpenMap para Retail; «arte» es su UiMapArtID) }
-- (En listas con su número dentro: una tabla con claves 0 y 1 se lee distinto según cuáles haya.)

-- Los continentes de cada versión del juego. WoW Forever usa los mapas clásicos (1415 los Reinos del Este, 1414
-- Kalimdor, con sus capitales); Retail (addon 1.0.10), los diez continentes de su mapa de Azeroth, los mismos que
-- pone OpenMap para Retail, y sus capitales salen con las zonas.
TRAIL.RETAIL = (tonumber((select(4, GetBuildInfo()))) or 0) >= 100000
TRAIL.CONTINENTS = TRAIL.RETAIL and { 12, 13, 113, 424, 619, 875, 876, 1978, 2274, 2537 } or { [0] = 1415, [1] = 1414 }
TRAIL.CITIES = TRAIL.RETAIL and {} or { 1453, 1454, 1455, 1456, 1457, 1458 } -- Ventormenta, Orgrimmar, Forjaz, Cima del Trueno, Darnassus, Entrañas

local function rectOnWorld(mapID)
  local l, r, t, b = safe(C_Map.GetMapRectOnMap, mapID, TRAIL.WORLD)
  if tonumber(l) and tonumber(r) and tonumber(t) and tonumber(b) and r > l and b > t then return l, r, t, b end
end

local function vectorXY(v)
  if type(v) ~= "table" or not v.GetXY then return nil end
  local ok, x, y = pcall(v.GetXY, v)
  x, y = ok and readable(x), ok and readable(y)
  if tonumber(x) and tonumber(y) then return x, y end
end

local function saveMapFrame()
  if not (C_Map and C_Map.GetMapRectOnMap and C_Map.GetWorldPosFromMapPos and C_Map.GetMapArtLayers and CreateVector2D) then return end
  local layers = safe(C_Map.GetMapArtLayers, TRAIL.WORLD)
  local world = type(layers) == "table" and layers[1]
  if type(world) ~= "table" then return end
  local out = { v = 1, mundo = { readable(world.layerWidth), readable(world.layerHeight) }, continentes = {}, ciudades = {} }
  for cont, mapID in pairs(TRAIL.CONTINENTS) do
    local c0, p0 = safe(C_Map.GetWorldPosFromMapPos, mapID, CreateVector2D(0, 0))
    local _, p1 = safe(C_Map.GetWorldPosFromMapPos, mapID, CreateVector2D(1, 1))
    local x0, y0 = vectorXY(p0)
    local x1, y1 = vectorXY(p1)
    local l, r, t, b = rectOnWorld(mapID)
    if x0 and x1 and l then out.continentes[#out.continentes + 1] = { tonumber(c0) or cont, mapID, x0, y0, x1, y1, l, r, t, b } end
  end
  for _, mapID in ipairs(TRAIL.CITIES) do
    local l, r, t, b = rectOnWorld(mapID)
    local art = safe(C_Map.GetMapArtLayers, mapID)
    local layer = type(art) == "table" and art[1]
    local files = C_Map.GetMapArtLayerTextures and safe(C_Map.GetMapArtLayerTextures, mapID, 1)
    if l and type(layer) == "table" and type(files) == "table" and #files > 0 then
      local list = {}
      for i, f in ipairs(files) do list[i] = tonumber(readable(f)) or 0 end
      out.ciudades[#out.ciudades + 1] = { mapID, l, r, t, b, readable(layer.layerWidth), readable(layer.layerHeight),
        readable(layer.tileWidth), readable(layer.tileHeight), list }
    end
  end
  local seen = {}
  local zoneMaps = {} -- las que son zona (o ciudad), para su arte en Retail
  local ZONE = Enum and Enum.UIMapType and Enum.UIMapType.Zone or 3
  out.zonas = {}
  for _, cont in pairs(TRAIL.CONTINENTS) do
    local list = C_Map.GetMapChildrenInfo and safe(C_Map.GetMapChildrenInfo, cont, nil, true)
    for _, info in ipairs(type(list) == "table" and list or {}) do
      local id = type(info) == "table" and tonumber(readable(info.mapID))
      if id and not seen[id] then
        seen[id] = true
        local l, r, t, b = rectOnWorld(id)
        if l then
          out.zonas[#out.zonas + 1] = { id, l, r, t, b }
          if readable(info.mapType) == ZONE then zoneMaps[#zoneMaps + 1] = id end
        end
      end
    end
  end
  -- Retail (addon 1.0.10): el arte de cada mapa, para que la app arme el mapa de Retail con los archivos del juego.
  if TRAIL.RETAIL and C_Map.GetMapArtLayerTextures then
    out.arte = {}
    local function addArt(mapID)
      local art = safe(C_Map.GetMapArtLayers, mapID)
      local layer = type(art) == "table" and art[1]
      local files = safe(C_Map.GetMapArtLayerTextures, mapID, 1)
      if type(layer) ~= "table" or type(files) ~= "table" or #files == 0 then return end
      local list = {}
      for i, f in ipairs(files) do list[i] = tostring(tonumber(readable(f)) or 0) end
      out.arte[#out.arte + 1] = { mapID, tonumber((C_Map.GetMapArtID and safe(C_Map.GetMapArtID, mapID))) or 0,
        readable(layer.layerWidth), readable(layer.layerHeight), readable(layer.tileWidth), readable(layer.tileHeight),
        table.concat(list, ",") }
    end
    addArt(TRAIL.WORLD)
    for _, mapID in pairs(TRAIL.CONTINENTS) do addArt(mapID) end
    for _, mapID in ipairs(zoneMaps) do addArt(mapID) end
  end
  ArkyDB.mapa = out
end

local function movementMode()
  if safe(UnitOnTaxi, "player") then return "vuelo" end
  if safe(UnitIsGhost, "player") then return "fantasma" end
  if safe(IsSwimming) then return "nado" end
  if safe(IsMounted) then return "montura" end
  return "pie"
end

local function huellasTick()
  local now = safe(GetTime) or time()
  local dt = H.clock and now - H.clock or 0
  H.clock = now
  if dt <= 0 or dt > MAX_DT then dt = 0 end

  -- ¿Ha cambiado el día? (medianoche): el resto de la sesión va al día nuevo.
  local key = dayKey()
  local d, book = today()
  if H.dayKey ~= key then
    H.dayKey = key
    notePlace()
  end
  touchSession(d, secOfDay())
  d.t = d.t + dt

  -- Ruta de vuelo: al aterrizar se apunta de dónde a dónde y el sitio de llegada.
  local onTaxi = safe(UnitOnTaxi, "player") and true or false
  if onTaxi and not H.taxi then
    local last = d.ruta[#d.ruta]
    H.taxiFrom = type(last) == "table" and last[2] or nil
  elseif H.taxi and not onTaxi then
    H.nextVia = "v"
    local to = currentPlace()
    if H.taxiFrom and to and to ~= H.taxiFrom then d.vuelos[#d.vuelos + 1] = { H.taxiFrom, to } end
    H.taxiFrom = nil
    notePlace()
  end
  H.taxi = onTaxi

  -- Distancia: por la posición; si no se puede leer, por la velocidad.
  local meters = 0
  local jumped = true -- (sin una lectura anterior cerca, la traza empieza línea nueva)
  local x, y, world, source = readPosition()
  if not x then jumped = nil end -- (sin posición en yardas: que lo decida la traza con la suya)
  if x then
    local p = H.pos
    if p and p[3] == world and dt > 0 then
      local yards = math.sqrt((x - p[1]) ^ 2 + (y - p[2]) ^ 2)
      if yards <= MAX_SPEED * dt then
        meters = yards * YARD
        jumped = false
      end
    end
    H.pos = { x, y, world }
  else
    H.pos = nil
    local speed = safe(GetUnitSpeed, "player")
    if speed and dt > 0 then
      meters = speed * dt * YARD
      source = "speed"
    end
  end
  H.posSource = source or H.posSource
  if meters > 0 then
    local mode = movementMode()
    d.m[mode] = d.m[mode] + meters
  end
  pcall(noteTrail, d, key, jumped, dt)

  -- En una mazmorra: tiempo y distancia (estimada) de cada una.
  local name, _, via = currentPlace()
  if via == "m" and name then
    local mz = d.mz[name]
    if type(mz) ~= "table" then
      mz = { 0, 0 }
      d.mz[name] = mz
    end
    mz[1] = (tonumber(mz[1]) or 0) + dt
    mz[2] = (tonumber(mz[2]) or 0) + meters
  end

  -- Quieto (sin moverse un rato y fuera de combate) o AFK.
  if safe(UnitIsAFK, "player") then
    d.afk = d.afk + dt
    H.still = 0
  elseif meters < 0.5 and not onTaxi and not safe(UnitAffectingCombat, "player") then
    H.still = H.still + dt
    if H.still >= STILL_AFTER then
      d.quieto = d.quieto + (H.still - dt >= STILL_AFTER and dt or H.still)
    end
  else
    H.still = 0
  end
end

-- Caídas: las que te hacen daño al aterrizar (o te matan), tras más de FALL_MIN segundos en el aire. Solo el
-- tiempo en el aire no sirve: los cielonatas planean (Caminar en el aire) y bajar una ladera a saltos también
-- pasa de un segundo. Al empezar a caer se apunta la vida y, un momento después de tocar el suelo (el daño de
-- la caída llega un instante tarde), se mira si bajó. En combate no cuenta: la vida baja por los golpes.
-- Se mira cada décima de segundo.
local fallFrame = CreateFrame("Frame")
local fallWait = 0
local FALL_CHECK = 0.4 -- segundos después de aterrizar para mirar la vida

local function inCombatNow() return safe(UnitAffectingCombat, "player") and true or false end

local function landed(hpBefore)
  if inCombatNow() then return end
  local hp = readable(safe(UnitHealth, "player"))
  if safe(UnitIsDeadOrGhost, "player") or (tonumber(hp) and hp < hpBefore) then
    local d = today()
    d.caidas = d.caidas + 1
  end
end

local function watchFalls(_, elapsed)
  fallWait = fallWait + (elapsed or 0)
  if fallWait < 0.1 then return end
  fallWait = 0
  local now = safe(GetTime)
  if not now then return end
  if safe(IsFalling) and not safe(IsSwimming) and not safe(UnitOnTaxi, "player") then
    if not H.falling then
      H.falling = now
      H.fallHP = readable(safe(UnitHealth, "player"))
      H.fallCombat = inCombatNow()
    end
  elseif H.falling then
    local long, hp, combat = now - H.falling >= FALL_MIN, tonumber(H.fallHP), H.fallCombat
    H.falling, H.fallHP, H.fallCombat = nil, nil, nil
    if long and hp and not combat and C_Timer and C_Timer.After then
      C_Timer.After(FALL_CHECK, function() pcall(landed, hp) end)
    end
  end
end

local function onJump()
  if safe(IsSwimming) or safe(UnitOnTaxi, "player") or safe(IsFalling) then return end
  local d = today()
  d.saltos = d.saltos + 1
end

-- Mobs matados: como en Forever el registro de combate está cerrado a los addons, cuenta lo que el
-- juego avisa con PARTY_KILL (el golpe final fue tuyo, de tu mascota o de tu grupo) y lo que muere
-- siendo tu objetivo o el de tu mascota hace un momento (UNIT_DIED). Cada mob, una vez.
local function guidOf(unit) return safe(UnitGUID, unit) end

local function isOurs(guid)
  if not guid then return false end
  if guid == guidOf("player") or guid == guidOf("pet") then return true end
  local n = safe(GetNumGroupMembers) or 0
  if n == 0 then return false end
  local raid = safe(IsInRaid)
  local prefix, last = raid and "raid" or "party", raid and n or math.min(n, 4)
  for i = 1, last do
    if guid == guidOf(prefix .. i) or guid == guidOf(prefix .. "pet" .. i) then return true end
  end
  return false
end

-- El nombre de un mob: el que se apuntó al tenerlo de objetivo o el de quien lo tenga ahora (objetivo, mascota,
-- ratón, placas de nombre).
local function rememberName(unit)
  local guid = guidOf(unit)
  if type(guid) ~= "string" or guid:sub(1, 9) ~= "Creature-" then return end
  local name = safe(UnitName, unit)
  if type(name) == "string" and name ~= "" then H.names[guid] = name end
end

local function mobName(guid)
  if H.names[guid] then return H.names[guid] end
  for _, unit in ipairs({ "target", "pettarget", "mouseover", "focus", "targettarget" }) do
    if guidOf(unit) == guid then return safe(UnitName, unit) end
  end
  for i = 1, 40 do
    if guidOf("nameplate" .. i) == guid then return safe(UnitName, "nameplate" .. i) end
  end
  return nil
end

-- Un mob en el mapa del día: dónde estabas, cuándo y quién era.
local function noteKill(d, guid)
  local x, y = worldPoint()
  if not x or #d.presas >= TRAIL.MAX_KILLS * 11 then return end
  local name = mobName(guid)
  local idx = 0
  if type(name) == "string" and name ~= "" then
    for i, n in ipairs(d.presasN) do
      if n == name then
        idx = i
        break
      end
    end
    if idx == 0 and #d.presasN < 4000 then
      d.presasN[#d.presasN + 1] = name
      idx = #d.presasN
    end
  end
  d.presas = d.presas .. trailPoint(x, y) .. b64(secOfDay(), 3) .. b64(idx, 2)
end

local function countKill(guid)
  if type(guid) ~= "string" or guid:sub(1, 9) ~= "Creature-" or H.counted[guid] then return end
  H.counted[guid] = true
  H.sinceClean = H.sinceClean + 1
  if H.sinceClean > 500 then
    H.counted, H.petTargets, H.names, H.sinceClean = { [guid] = true }, {}, {}, 0
  end
  local d = today()
  d.mobs = d.mobs + 1
  pcall(noteKill, d, guid)
end

local function onUnitDied(guid)
  guid = readable(guid)
  if not guid or H.counted[guid] then return end
  local ours = false
  if guid == guidOf("target") then ours = not safe(UnitIsTapDenied, "target") end
  local pet = H.petTargets[guid]
  if pet and (safe(GetTime) or 0) - pet <= PET_WINDOW then ours = true end
  if ours then countKill(guid) end
end

-- Un mensaje del juego hecho patrón ("Recibes botín: %sx%d." -> "^Recibes botín: (.+)x(%d+)%.$").
local function chatPattern(fmt)
  if type(fmt) ~= "string" then return nil end
  local pat = fmt:gsub("([%(%)%.%+%-%*%?%[%]%^%$])", "%%%1"):gsub("%%s", "(.+)"):gsub("%%d", "(%%d+)")
  return "^" .. pat .. "$"
end

-- Lo que recibes en el chat de botín ("Recibes botín: [Objeto]x3.") y lo que fabricas ("Creas: [Objeto]x5."), según
-- el idioma del cliente.
local lootPatterns, createPatterns
local function buildLootPatterns()
  lootPatterns, createPatterns = {}, {}
  for _, name in ipairs({ "LOOT_ITEM_SELF_MULTIPLE", "LOOT_ITEM_PUSHED_SELF_MULTIPLE", "LOOT_ITEM_SELF", "LOOT_ITEM_PUSHED_SELF" }) do
    lootPatterns[#lootPatterns + 1] = chatPattern(_G[name])
  end
  for _, name in ipairs({ "LOOT_ITEM_CREATED_SELF_MULTIPLE", "LOOT_ITEM_CREATED_SELF" }) do
    createPatterns[#createPatterns + 1] = chatPattern(_G[name])
  end
end

-- El id y el nombre de un objeto de un enlace ("|cff...|Hitem:2589::...|h[Tela de lino]|h|r"); sin enlace, el texto.
local function itemOfLink(text)
  if type(text) ~= "string" then return 0, "" end
  local id = tonumber(text:match("item:(%d+)")) or 0
  return id, text:match("%[(.-)%]") or text
end

-- Dónde estás, en unidades del mundo con un decimal (0 y 0 si no se sabe: en una mazmorra).
local function placeXY()
  local x, y = worldPoint()
  return x and round(x, 1) or 0, y and round(y, 1) or 0
end

-- Algo que fabricaste (addon 1.0.8): uno por mensaje, con su cantidad.
local function noteCraft(item, n)
  local d = today()
  if #d.oficios >= TRAIL.MAX_TRADE then return end
  local id, name = itemOfLink(item)
  local x, y = placeXY()
  d.oficios[#d.oficios + 1] = { secOfDay(), x, y, "c", id, name, math.max(1, tonumber(n) or 1) }
end

local function onLoot(msg)
  msg = readable(msg)
  if type(msg) ~= "string" then return end
  if not lootPatterns then buildLootPatterns() end
  for _, pat in ipairs(lootPatterns) do
    local item, n = msg:match(pat)
    if item then
      local d = today()
      d.objetos = d.objetos + (tonumber(n) or 1)
      return
    end
  end
  for _, pat in ipairs(createPatterns) do
    local item, n = msg:match(pat)
    if item then
      pcall(noteCraft, item, n)
      return
    end
  end
end

-- ---- Recolección (addon 1.0.8) ----
-- Al recoger de un filón, una hierba o un mob desollado, el juego lanza el hechizo de la profesión: con
-- UNIT_SPELLCAST_SENT se sabe qué es y de dónde (el nombre del filón, la hierba o el mob) y, si sale bien, el botín
-- que se abre justo después es lo recogido. Pescando, el juego lo dice (IsFishingLoot).
local GATHER_SPELLS = {
  min = { 2575, 2576, 3564, 10248, 29354, 50310 }, -- Minería
  her = { 2366, 2368, 3570, 11993, 28695, 50300 }, -- Herboristería
  des = { 8613, 8617, 8618, 10768, 32678, 50305 }, -- Desollar
}
local GATHER_WAIT = 8 -- segundos como mucho entre lanzar el hechizo y que se abra el botín
local gatherIDs, gatherNames

local function spellName(id)
  if C_Spell and C_Spell.GetSpellName then
    local name = safe(C_Spell.GetSpellName, id)
    if type(name) == "string" and name ~= "" then return name end
  end
  local name = safe(GetSpellInfo, id)
  return type(name) == "string" and name ~= "" and name or nil
end

-- "min", "her", "des" o nil: por su id o, si es otro rango, por su nombre en el idioma del juego.
local function gatherKind(spellID)
  spellID = tonumber(readable(spellID))
  if not spellID then return nil end
  if not gatherIDs then
    gatherIDs, gatherNames = {}, {}
    for kind, ids in pairs(GATHER_SPELLS) do
      for _, id in ipairs(ids) do
        gatherIDs[id] = kind
        local name = spellName(id)
        if name then gatherNames[name] = kind end
      end
    end
  end
  if gatherIDs[spellID] then return gatherIDs[spellID] end
  local name = spellName(spellID)
  return name and gatherNames[name] or nil
end

local function onSpellSent(unit, target, _, spellID)
  if unit ~= "player" then return end
  local kind = gatherKind(spellID)
  if not kind then return end
  target = readable(target)
  H.gather = { kind = kind, node = type(target) == "string" and target or "", spell = tonumber(readable(spellID)), at = safe(GetTime) or 0 }
end

local function onSpellDone(unit, _, spellID)
  local g = H.gather
  if unit ~= "player" or not g or tonumber(readable(spellID)) ~= g.spell then return end
  g.done = safe(GetTime) or 0
end

local function onSpellFailed(unit, _, spellID)
  local g = H.gather
  if unit ~= "player" or not g or g.done or tonumber(readable(spellID)) ~= g.spell then return end
  H.gather = nil
end

-- Lo que hay en el botín abierto: { { id, objeto, cantidad }, ... } (sin el dinero).
local function lootItems()
  local items = {}
  for slot = 1, safe(GetNumLootItems) or 0 do
    local ok, _, name, qty, _, _, _, _, _, _, isCoin = pcall(GetLootSlotInfo, slot)
    name = ok and readable(name)
    if type(name) == "string" and name ~= "" and not readable(isCoin) then
      local id = itemOfLink(safe(GetLootSlotLink, slot))
      items[#items + 1] = { id, name, math.max(1, tonumber(readable(qty)) or 1) }
    end
  end
  return items
end

local function onLootOpened()
  local d = today()
  local kind, node
  if safe(IsFishingLoot) then
    kind, node = "pes", ""
  else
    local g = H.gather
    local now = safe(GetTime) or 0
    if g and now - (g.done or g.at) <= GATHER_WAIT then
      kind, node = g.kind, g.node
      H.gather = nil
    end
  end
  if not kind then return end
  local items = lootItems()
  if kind == "pes" then
    for _, it in ipairs(items) do d.peces = d.peces + it[3] end
  end
  if #items == 0 or #d.recogidas >= TRAIL.MAX_GATHER then return end
  local x, y = placeXY()
  d.recogidas[#d.recogidas + 1] = { secOfDay(), x, y, kind, node, items }
end

-- ---- Misiones entregadas (addon 1.0.8) ----
-- El nombre sale de la ventana de la recompensa (QUEST_COMPLETE, justo antes de entregarla), del registro de
-- misiones de la última instantánea, del juego o de QuestieDB.
local function questName(questID)
  local q = H.quest
  if q and q.title and (q.id == questID or (not q.id and (safe(GetTime) or 0) - q.at < 60)) then return q.title end
  local snap = ArkyDB and ArkyDB.chars and ArkyDB.chars[charKey()]
  local list = type(snap) == "table" and type(snap.quests) == "table" and snap.quests.list
  for _, it in ipairs(type(list) == "table" and list or {}) do
    if type(it) == "table" and it.id == questID and type(it.title) == "string" then return it.title end
  end
  if questID and C_QuestLog then
    for _, fn in ipairs({ "GetTitleForQuestID", "GetQuestInfo" }) do
      local title = safe(C_QuestLog[fn], questID)
      if type(title) == "string" and title ~= "" then return title end
    end
  end
  local QuestDB = _G.QuestDB
  if questID and QuestDB and QuestDB.Get then
    local ok, title = pcall(QuestDB.Get, questID, "name")
    if ok and type(title) == "string" then return title end
  end
  return ""
end

local function onQuestComplete()
  local title = safe(GetTitleText)
  H.quest = { id = tonumber((safe(GetQuestID))), title = type(title) == "string" and title ~= "" and title or nil, at = safe(GetTime) or 0 }
end

local function onQuestTurnedIn(questID, xp, money)
  local d = today()
  d.misiones = d.misiones + 1
  questID = tonumber(readable(questID))
  local name = questName(questID)
  H.quest = nil
  if #d.entregas >= TRAIL.MAX_QUESTS then return end
  local x, y = placeXY()
  d.entregas[#d.entregas + 1] = { secOfDay(), x, y, name, math.max(0, math.floor(tonumber(readable(xp)) or 0)),
    math.max(0, math.floor(tonumber(readable(money)) or 0)), questID or 0 }
end

-- ---- Profesiones (addon 1.0.8): cada vez que sube una ----
-- El mensaje del juego ("Tu habilidad en Minería ha aumentado a 76.") también sale con las armas: solo cuentan las
-- profesiones (las que se pueden abandonar o, por si acaso, por su nombre).
local PROFESSION_NAMES = {}
for _, n in ipairs({ "Alquimia", "Herrería", "Encantamiento", "Ingeniería", "Herboristería", "Peletería", "Marroquinería",
  "Minería", "Desuello", "Sastrería", "Cocina", "Primeros auxilios", "Pesca", "Alchemy", "Blacksmithing", "Enchanting",
  "Engineering", "Herbalism", "Leatherworking", "Mining", "Skinning", "Tailoring", "Cooking", "First Aid", "Fishing" }) do
  PROFESSION_NAMES[n] = true
end

local function isProfession(name)
  if PROFESSION_NAMES[name] then return true end
  if not (GetNumSkillLines and GetSkillLineInfo) then return false end
  for i = 1, safe(GetNumSkillLines) or 0 do
    local ok, skill, header, _, _, _, _, _, abandonable = pcall(GetSkillLineInfo, i)
    if ok and readable(skill) == name and not readable(header) then return readable(abandonable) and true or false end
  end
  return false
end

local skillPattern
local function onSkillMsg(msg)
  msg = readable(msg)
  if type(msg) ~= "string" then return end
  skillPattern = skillPattern or chatPattern(SKILL_RANK_UP) or false
  if not skillPattern then return end
  local a, b = msg:match(skillPattern)
  local name, rank = a, tonumber(b)
  if not rank then name, rank = b, tonumber(a) end -- (en algún idioma el nivel va antes)
  if type(name) ~= "string" or not rank or not isProfession(name) then return end
  local d = today()
  if #d.oficios >= TRAIL.MAX_TRADE then return end
  local x, y = placeXY()
  d.oficios[#d.oficios + 1] = { secOfDay(), x, y, "s", name, rank }
end

local function onMoney()
  local money = safe(GetMoney)
  if not money then return end
  if H.money then
    local d = today()
    local delta = money - H.money
    if delta > 0 then d.oro[1] = (tonumber(d.oro[1]) or 0) + delta end
    if delta < 0 then d.oro[2] = (tonumber(d.oro[2]) or 0) - delta end
  end
  H.money = money
end

local function onXP()
  local xp, max, level = safe(UnitXP, "player"), safe(UnitXPMax, "player"), safe(UnitLevel, "player")
  if not (xp and level) then return end
  if H.xp and H.level then
    local gained = 0
    if level == H.level then gained = xp - H.xp
    elseif level > H.level then gained = math.max(0, (H.xpMax or 0) - H.xp) + xp end
    if gained > 0 then
      local d = today()
      d.xp = d.xp + gained
    end
  end
  H.xp, H.xpMax, H.level = xp, max, level
end

local function onLevelUp(level)
  local d = today()
  level = tonumber(readable(level)) or safe(UnitLevel, "player")
  if level then d.nv[2] = level end
end

-- Quién te mató (addon 1.0.6): el golpe final del resumen de muerte del juego, la ventana con los últimos golpes
-- que sale al morir. En Forever el registro de combate está cerrado a los addons, pero el resumen se puede leer (Spy
-- lo usa para saber qué jugador te mató). El juego lo rellena un momento después de PLAYER_DEAD: se mira a los
-- RECAP_DELAYS segundos. Queda en la lápida como verdugo = { quien, golpe, dano, entorno }: quien, el mob o jugador
-- ("" si no fue nadie); golpe, el ataque o hechizo ("" cuerpo a cuerpo); dano, lo que quitó; entorno, solo si te mató
-- el entorno: FALLING (la caída), DROWNING (ahogado), FATIGUE, FIRE, LAVA o SLIME.
local RECAP_DELAYS = { 0.5, 2 }

local function recapID()
  if not (C_DeathRecap and C_DeathRecap.GetRecapLink) then return nil end
  local link = safe(C_DeathRecap.GetRecapLink)
  return type(link) == "string" and tonumber(link:match("death:(%d+)")) or nil
end

local function secretTable(v) return issecrettable ~= nil and issecrettable(v) == true end

-- El golpe final del último resumen, o nil si aún no está, no se puede leer o es de una muerte anterior (cada
-- resumen se usa una vez: H.recap).
local function deathBlow()
  if not (C_DeathRecap and C_DeathRecap.GetRecapEvents) then return nil end
  local id = recapID()
  if id and H.recap and id == H.recap.id then return nil end
  local ok, events = pcall(C_DeathRecap.GetRecapEvents)
  if not ok or type(events) ~= "table" or secretTable(events) then return nil end
  local e = events[1]
  if type(e) ~= "table" or secretTable(e) then return nil end
  -- La hora de los golpes es la del reloj (segundos desde 1970): uno de hace minutos es de antes de un /reload.
  local stamp = tonumber(readable(e.timestamp))
  if stamp and stamp > 1000000000 and math.abs(time() - stamp) > 60 then return nil end
  if not id and stamp and H.recap and stamp == H.recap.stamp then return nil end
  H.recap = { id = id, stamp = stamp }
  local who = not readable(e.hideCaster) and readable(e.sourceName) or nil
  local spell = readable(e.spellName)
  local env = readable(e.environmentalType)
  local blow = {
    quien = type(who) == "string" and who or "",
    golpe = type(spell) == "string" and spell or "",
    dano = math.max(0, math.floor(tonumber(readable(e.amount)) or 0)),
  }
  if type(env) == "string" and env ~= "" then blow.entorno = string.upper(env) end
  if blow.quien == "" and not blow.entorno then return nil end
  return blow
end

local function onDead()
  local d = today()
  d.muertes = d.muertes + 1
  local x, y = worldPoint()
  local grave
  if #d.lapidas < TRAIL.MAX_GRAVES then
    grave = { secOfDay(), x and round(x, 1) or 0, y and round(y, 1) or 0 }
    d.lapidas[#d.lapidas + 1] = grave
  end
  local last = d.ruta[#d.ruta]
  if type(last) == "table" then last[5] = 1 end
  if grave and C_Timer and C_Timer.After then
    for _, delay in ipairs(RECAP_DELAYS) do
      C_Timer.After(delay, function()
        if grave[4] then return end
        local ok, blow = pcall(deathBlow)
        if ok and blow then grave[4] = blow end
      end)
    end
  end
end

-- Al cerrar sesión (o /reload): dónde te quedaste si es una posada o una capital, y los metros redondos.
local function closeHuellasDay()
  local d = today()
  d.durmio = safe(IsResting) and currentPlace() or nil
  for _, k in ipairs(MODES) do d.m[k] = round(d.m[k]) end
  d.t, d.quieto, d.afk = round(d.t), round(d.quieto), round(d.afk)
  for name, mz in pairs(d.mz) do
    if type(mz) == "table" then d.mz[name] = { round(tonumber(mz[1]) or 0), round(tonumber(mz[2]) or 0) } end
  end
end

local function startHuellas()
  local book = huellasBook()
  H.dayKey = dayKey()
  -- El resumen de muerte que ya hubiera es de antes: no se le echa a la próxima muerte.
  H.recap = { id = recapID() }
  H.money = safe(GetMoney)
  H.xp, H.xpMax, H.level = safe(UnitXP, "player"), safe(UnitXPMax, "player"), safe(UnitLevel, "player")
  local d = dayRecord(book)
  touchSession(d, secOfDay())
  seedExplored(book)
  pcall(saveMapFrame)
  notePlace()
  huellasTick()
  if C_Timer and C_Timer.NewTicker then C_Timer.NewTicker(TICK, function() pcall(huellasTick) end) end
  if hooksecurefunc then pcall(hooksecurefunc, "JumpOrAscendStart", function() pcall(onJump) end) end
  fallFrame:SetScript("OnUpdate", function(...) pcall(watchFalls, ...) end)
end

-- Eventos de Huellas: se atienden y no cambian la instantánea.
local HUELLAS_EVENTS = {
  PARTY_KILL = function(attacker, target)
    if isOurs(readable(attacker)) then countKill(readable(target)) end
  end,
  UNIT_DIED = onUnitDied,
  UNIT_TARGET = function(unit)
    if unit ~= "pet" then return end
    local target = guidOf("pettarget")
    if target then H.petTargets[target] = safe(GetTime) or 0 end
    rememberName("pettarget")
  end,
  PLAYER_TARGET_CHANGED = function() rememberName("target") end,
  CHAT_MSG_LOOT = onLoot,
  LOOT_OPENED = onLootOpened,
  UNIT_SPELLCAST_SENT = onSpellSent,
  UNIT_SPELLCAST_SUCCEEDED = onSpellDone,
  UNIT_SPELLCAST_FAILED = onSpellFailed,
  UNIT_SPELLCAST_INTERRUPTED = onSpellFailed,
  QUEST_COMPLETE = onQuestComplete,
  QUEST_TURNED_IN = onQuestTurnedIn,
  CHAT_MSG_SKILL = onSkillMsg,
  PLAYER_DEAD = onDead,
  PLAYER_MONEY = onMoney,
  PLAYER_XP_UPDATE = onXP,
  PLAYER_LEVEL_UP = onLevelUp,
  ZONE_CHANGED = notePlace,
  ZONE_CHANGED_INDOORS = notePlace,
  ZONE_CHANGED_NEW_AREA = notePlace,
}

-- Lo de hoy para /arky estado.
local function huellasStatus()
  local d = today()
  local total = 0
  for _, k in ipairs(MODES) do total = total + d.m[k] end
  local function km(m) return m >= 1000 and string.format("%.1f km", m / 1000) or string.format("%d m", round(m)) end
  local places = {}
  for _, stop in ipairs(d.ruta) do if type(stop) == "table" and stop[2] then places[stop[2]] = true end end
  local n = 0
  for _ in pairs(places) do n = n + 1 end
  say(string.format(L.huellas, km(total), km(d.m.pie), n, d.saltos))
  if H.posSource == "speed" then say(L.huellasNoPos) end
end

-- ---------------------------------------------------------------------------
-- Enviar los datos ya: /arky sync o la tecla (Bindings.xml, comando ARKYAI_SYNC)
-- ---------------------------------------------------------------------------

-- Tecla que se pone sola una vez si está libre: Alt+Mayús+Q, junto a Alt+Q, que abre el chat de la app. Hasta la
-- 1.0.4 era Ctrl+Mayús+S (OLD_KEY): quien la tenga pasa a la nueva.
local DEFAULT_KEY = "ALT-SHIFT-Q"
local OLD_KEY = "CTRL-SHIFT-S"
local KEY_VERSION = 2 -- lo que se apunta al ponerla (la 1.0.4 apuntaba true, con OLD_KEY)
local CHARACTER_BINDINGS = 2 -- GetCurrentBindingSet(): teclas propias del personaje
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

-- Dónde se apunta que ya se puso: las teclas son de la cuenta (ArkyDB.keyDefaulted) o, si el personaje tiene
-- las suyas propias, de cada uno (ArkyDB.keyDefaultedChars[personaje]): cada juego de teclas tiene la suya.
local function keyMark()
  local set = GetCurrentBindingSet and GetCurrentBindingSet() or 1
  if set ~= CHARACTER_BINDINGS then return ArkyDB, "keyDefaulted", set end
  if type(ArkyDB.keyDefaultedChars) ~= "table" then ArkyDB.keyDefaultedChars = {} end
  return ArkyDB.keyDefaultedChars, charKey(), set
end

-- Una vez por juego de teclas pone DEFAULT_KEY si el jugador no tiene ya una tecla para esto (o tiene la
-- antigua, OLD_KEY) y esa combinación está libre. Si luego la quita o la cambia, no se vuelve a tocar.
local function ensureDefaultKey()
  if inCombat() or not bindingKnown() then return end -- SetBinding no se puede usar en combate
  ArkyDB = ArkyDB or {}
  local mark, field, set = keyMark()
  if mark[field] == KEY_VERSION then return end
  mark[field] = KEY_VERSION
  local current = boundKey()
  if current and current ~= OLD_KEY then return end -- eligió otra: no se toca
  local action = GetBindingAction and GetBindingAction(DEFAULT_KEY)
  if action ~= nil and action ~= "" then return end -- ocupada por otra cosa: no se quita (y la antigua se queda)
  if not (SetBinding and SetBinding(DEFAULT_KEY, BINDING)) then return end
  if current == OLD_KEY then SetBinding(OLD_KEY) end -- la antigua se suelta
  if SaveBindings then pcall(SaveBindings, set) end
  if current == OLD_KEY then
    say(string.format(L.keyMoved, keyText(DEFAULT_KEY), keyText(OLD_KEY)))
  else
    say(string.format(L.keyAssigned, keyText(DEFAULT_KEY)))
  end
end

-- ---------------------------------------------------------------------------
-- Eventos
-- ---------------------------------------------------------------------------

local frame = CreateFrame("Frame")
local loggedIn = false

-- /played al entrar, sin que salga en el chat: mientras llega la respuesta, las ventanas de chat dejan de
-- escuchar TIME_PLAYED_MSG (es lo que lo escribe) y luego vuelven a escucharlo. Si no llega en 10 s, vuelven igual.
-- Si el jugador escribe /played, también se apunta (y sí sale en su chat).
local mutedChats

local function unmuteChats()
  if not mutedChats then return end
  for _, chat in ipairs(mutedChats) do pcall(chat.RegisterEvent, chat, "TIME_PLAYED_MSG") end
  mutedChats = nil
end

local function requestPlayed()
  if not RequestTimePlayed then return end
  pcall(frame.RegisterEvent, frame, "TIME_PLAYED_MSG")
  unmuteChats()
  mutedChats = {}
  for i = 1, NUM_CHAT_WINDOWS or 10 do
    local chat = _G["ChatFrame" .. i]
    local ok, listens = pcall(function() return chat and chat:IsEventRegistered("TIME_PLAYED_MSG") end)
    if ok and listens and pcall(chat.UnregisterEvent, chat, "TIME_PLAYED_MSG") then
      mutedChats[#mutedChats + 1] = chat
    end
  end
  if not pcall(RequestTimePlayed) then return unmuteChats() end
  if C_Timer and C_Timer.After then C_Timer.After(10, unmuteChats) end
end

local function onTimePlayed(total)
  if issecretvalue and issecretvalue(total) then return end
  if type(total) == "number" and total >= 0 and GetTime then playedTotal, playedAt = total, GetTime() end
end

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

-- Eventos de Huellas que no cambian la instantánea (los demás también la rehacen).
local HUELLAS_ONLY = {
  PARTY_KILL = true, UNIT_DIED = true, UNIT_TARGET = true, CHAT_MSG_LOOT = true, LOOT_OPENED = true, PLAYER_DEAD = true,
  UNIT_SPELLCAST_SENT = true, UNIT_SPELLCAST_SUCCEEDED = true, UNIT_SPELLCAST_FAILED = true, UNIT_SPELLCAST_INTERRUPTED = true,
  QUEST_COMPLETE = true, CHAT_MSG_SKILL = true,
}

frame:SetScript("OnEvent", function(_, event, ...)
  local huellas = HUELLAS_EVENTS[event]
  if huellas and loggedIn then
    pcall(huellas, ...)
    if HUELLAS_ONLY[event] then return end
  end
  if event == "PLAYER_LOGIN" then
    loggedIn = true
    pcall(adoptOldKey)
    -- Primera vez con este personaje (la app aún no tiene sus datos): se le dice cómo enviarlos ya.
    local firstTime = not (ArkyDB and ArkyDB.chars and ArkyDB.chars[charKey()])
    for _, ev in ipairs(UPDATE_EVENTS) do
      pcall(frame.RegisterEvent, frame, ev) -- algunos eventos pueden no existir en esta versión
    end
    for ev in pairs(HUELLAS_EVENTS) do
      pcall(frame.RegisterEvent, frame, ev)
    end
    pcall(startHuellas)
    if auctionator() and C_Timer and C_Timer.After then C_Timer.After(MISSING_START, function() pcall(missingNames) end) end
    pcall(requestPlayed)
    scheduleSnapshot("login")
    if firstTime then say(L.firstLogin) end
    pcall(ensureDefaultKey)
  elseif event == "PLAYER_LOGOUT" then
    if loggedIn then pcall(closeHuellasDay) end
    -- Última instantánea justo antes de que WoW escriba el archivo, si el juego aún tiene los datos.
    -- Si ya los descargó, se queda la última buena (la de los eventos, como mucho de hace unos segundos).
    if loggedIn and playerDataLoaded() then pcall(snapshot, "logout") end
    -- Los precios de la subasta no dependen de que el personaje siga cargado: se guardan siempre.
    if loggedIn then pcall(exportAuction) end
  elseif event == "TIME_PLAYED_MSG" then
    pcall(onTimePlayed, ...)
    -- Las ventanas de chat vuelven a escucharlo cuando el juego ya ha repartido este (si no, lo escribirían).
    if C_Timer and C_Timer.After then C_Timer.After(0, unmuteChats) else unmuteChats() end
    scheduleSnapshot(event)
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
  pcall(huellasStatus)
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
