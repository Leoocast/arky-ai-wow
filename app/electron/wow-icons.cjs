// Iconos oficiales de WoW servidos por el CDN de Blizzard (el mismo que usa la Armería):
// https://render.worldofwarcraft.com/us/icons/56/<nombre>.jpg
// Aquí solo se decide QUÉ icono corresponde; la interfaz construye la URL.

const ICON_SIZES = [18, 36, 56];

function iconUrl(name, size = 56) {
  const s = ICON_SIZES.includes(size) ? size : 56;
  return `https://render.worldofwarcraft.com/us/icons/${s}/${name}.jpg`;
}

const normalize = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

function classIcon(classFile) {
  return classFile ? `classicon_${String(classFile).toLowerCase()}` : null;
}

// raceFile del juego → nombre usado en los iconos "achievement_character_<raza>_<sexo>".
const RACE_PORTRAITS = {
  Human: 'human',
  Dwarf: 'dwarf',
  Gnome: 'gnome',
  NightElf: 'nightelf',
  Orc: 'orc',
  Troll: 'troll',
  Tauren: 'tauren',
  Scourge: 'undead',
  Undead: 'undead',
  BloodElf: 'bloodelf',
  Draenei: 'draenei',
};

/** sex: 2 = masculino, 3 = femenino (UnitSex). */
function racePortrait(raceFile, sex) {
  const race = RACE_PORTRAITS[raceFile];
  if (!race) return null;
  return `achievement_character_${race}_${sex === 3 ? 'female' : 'male'}`;
}

// Nombre de la profesión (español de España/México e inglés) → icono.
const PROFESSIONS = [
  { icon: 'trade_alchemy', names: ['alquimia', 'alchemy'] },
  { icon: 'trade_blacksmithing', names: ['herreria', 'blacksmithing'] },
  { icon: 'trade_engraving', names: ['encantamiento', 'enchanting'] },
  { icon: 'trade_engineering', names: ['ingenieria', 'engineering'] },
  { icon: 'trade_herbalism', names: ['herboristeria', 'herbalism', 'botanica'] },
  { icon: 'trade_leatherworking', names: ['peleteria', 'marroquineria', 'leatherworking'] },
  { icon: 'trade_mining', names: ['mineria', 'mining'] },
  { icon: 'inv_misc_pelt_wolf_01', names: ['desuello', 'desollar', 'skinning'] },
  { icon: 'trade_tailoring', names: ['sastreria', 'tailoring'] },
  { icon: 'inv_misc_gem_01', names: ['joyeria', 'jewelcrafting'] },
  { icon: 'inv_inscription_tradeskill01', names: ['inscripcion', 'inscription'] },
  { icon: 'inv_misc_food_15', names: ['cocina', 'cooking'] },
  { icon: 'spell_holy_sealofsacrifice', names: ['primeros auxilios', 'first aid'] },
  { icon: 'trade_fishing', names: ['pesca', 'fishing'] },
  { icon: 'trade_archaeology', names: ['arqueologia', 'archaeology'] },
];

const PROFESSION_BY_NAME = new Map(PROFESSIONS.flatMap((p) => p.names.map((n) => [n, p.icon])));

function professionIcon(name) {
  return PROFESSION_BY_NAME.get(normalize(name)) || null;
}

module.exports = { iconUrl, classIcon, racePortrait, professionIcon };
