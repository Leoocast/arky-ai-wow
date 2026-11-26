// Imágenes de internet en las respuestas de la IA (Markdown ![descripción](url)).
//
// Solo se cargan solas las de webs de WoW conocidas. Una imagen de cualquier sitio sería una puerta para
// sacar datos del chat: si una página leída al buscar engañara a la IA, podría meterlos en la dirección
// de la imagen y la app los enviaría al cargarla. Las demás se muestran como enlace, que se abre en el
// navegador preguntando antes.
//
// La misma lista va en la política de seguridad de la versión compilada (vite.config.mts), así que una
// imagen de otro sitio tampoco se cargaría aunque se colara.

/** Dominios cuyas imágenes se muestran en el chat (también sus subdominios). */
export const IMAGE_HOSTS = [
  'bindonforever.com',
  'wowhead.com',
  'zamimg.com', // imágenes de Wowhead
  'warcraft.wiki.gg',
  'static.wikia.nocookie.net', // imágenes de Wowpedia (Fandom)
  'wow-petopia.com',
  'worldofwarcraft.com', // Blizzard (render.worldofwarcraft.com…)
  'blizzard.com',
  'bnetcms.akamaized.net', // imágenes de las noticias de Blizzard
];

/** Fuentes de img-src para la política de seguridad: cada dominio y sus subdominios. */
export const imageHostSources = (): string =>
  IMAGE_HOSTS.map((h) => `https://${h} https://*.${h}`).join(' ');

/** La dirección de una imagen si es https y de una web de la lista; si no, null. */
export function trustedImageUrl(src: string | undefined): URL | null {
  const url = httpsUrl(src);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  return IMAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) ? url : null;
}

/** La dirección si es https (las demás no se muestran ni se enlazan). */
export function httpsUrl(src: string | undefined): URL | null {
  try {
    const url = new URL(String(src ?? ''));
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}
