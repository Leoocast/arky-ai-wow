// Datos de WoW para Ajustes y el avatar.

export const GAME_VERSIONS = [
  'WoW Forever',
  'Classic Era / Anniversary',
  'Hardcore',
  'MoP Classic',
  'Retail (Midnight)',
];

// Colores oficiales de clase, por identificador interno (el que da el juego, sin traducir).
export const CLASS_FILE_COLORS: Record<string, string> = {
  WARLOCK: '#8788EE',
  HUNTER: '#AAD372',
  SHAMAN: '#0070DD',
  DRUID: '#FF7C0A',
  WARRIOR: '#C69B6D',
  MAGE: '#3FC7EB',
  PALADIN: '#F48CBA',
  ROGUE: '#FFF468',
  PRIEST: '#FFFFFF',
  MONK: '#00FF98',
  DEATHKNIGHT: '#C41E3A',
  DEMONHUNTER: '#A330C9',
  EVOKER: '#33937F',
};

// Calidad de objeto: colores oficiales (los nombres están en las traducciones: quality.0…7).
export const QUALITY_COLORS = ['#9d9d9d', '#ffffff', '#1eff00', '#0070dd', '#a335ee', '#ff8000', '#e6cc80', '#00ccff'];

export const qualityColor = (q: number | null | undefined) => (q != null ? QUALITY_COLORS[q] : undefined);

/** Icono oficial de WoW desde el CDN de Blizzard (tamaños 18, 36 o 56). */
export function iconUrl(name: string, size: 18 | 36 | 56 = 56): string {
  // Lo sirve el proceso principal desde su caché en disco (descarga de Blizzard o Wowhead la primera vez).
  return `arky-icon://icon/${size}/${name}`;
}

