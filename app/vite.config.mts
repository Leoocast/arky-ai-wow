import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { imageHostSources } from './src/web-images';

// En la versión compilada la interfaz no necesita red: todas las llamadas a OpenAI las hace el proceso principal.
// Solo carga imágenes: las miniaturas de YouTube y las de las webs de WoW de src/web-images.ts.
const csp: Plugin = {
  name: 'arky-csp',
  apply: 'build',
  transformIndexHtml(html) {
    return html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' arkytex:; img-src 'self' data: arky-icon: arkytex: arkymap: https://i.ytimg.com ${imageHostSources()}; frame-src https://www.youtube-nocookie.com; connect-src 'none'; object-src 'none'; base-uri 'none'" />`,
    );
  },
};

export default defineConfig({
  base: './',
  plugins: [react(), csp],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  // Las fuentes van siempre como archivo (la política de seguridad no admite fuentes en data:).
  build: { outDir: 'dist', emptyOutDir: true, assetsInlineLimit: (file) => (/\.(woff2?|ttf)$/.test(file) ? false : undefined) },
});
