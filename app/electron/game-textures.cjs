// Texturas y fuentes del cliente de WoW para el tema «Juego» (src/skins/juego.css).
//
// Son arte de Blizzard: no van en el repositorio ni en el instalador. Se leen de una carpeta de este PC
// y se sirven a la interfaz con el protocolo arkytex://t/<archivo>. Las saca del juego
// dev/mocks/tools/extract-wow-assets.mjs (con AddonSim); el tema solo se ofrece en Ajustes si están.
const fs = require('node:fs');
const path = require('node:path');

// Solo nombres simples (sin carpetas): nada fuera de la carpeta de texturas.
const NAME = /^[a-z0-9-]+\.(png|ttf)$/;
const TYPES = { png: 'image/png', ttf: 'font/ttf' };
// Si falta alguna de estas, la carpeta no sirve (el tema no se ofrece).
const REQUIRED = ['dialog-border.png', 'dialog-bg.png', 'btn-up.png', 'tooltip-border.png', 'friz.ttf'];

/** dirs(): carpetas donde buscar, por orden; se usa la primera que tenga todo lo imprescindible. */
function createGameTextures({ dirs }) {
  const dir = () => dirs().find((d) => REQUIRED.every((f) => fs.existsSync(path.join(d, f)))) ?? null;

  /** Atiende arkytex://t/<archivo>. */
  const handler = async (request) => {
    const d = dir();
    const name = decodeURIComponent(new URL(request.url).pathname.replace(/^\/+/, ''));
    if (!d || !NAME.test(name)) return new Response('', { status: 404 });
    try {
      const buf = await fs.promises.readFile(path.join(d, name));
      return new Response(buf, {
        headers: {
          'Content-Type': TYPES[name.split('.').pop()],
          'Cache-Control': 'max-age=86400',
          // Las fuentes se piden con CORS (la interfaz en desarrollo va por http://127.0.0.1:5173)
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch {
      return new Response('', { status: 404 });
    }
  };

  return { available: () => dir() !== null, handler };
}

module.exports = { createGameTextures };
