// Genera el icono de la app a partir del compañero real (electron/companion.css), para que el icono
// de la ventana, la bandeja y el .exe sea siempre igual que el compañero.
//   npm run icon    (se ejecuta con Electron: dibuja el compañero y lo captura con fondo transparente)
// Escribe assets/icon.png (512×512) y assets/icon-tray.png (32×32, un poco más grande para que se lea).
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, nativeImage } = require('electron');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets');
const SIZE = 512;

// Página mínima con el compañero mirando al frente, sin animaciones (clase rm) y sin brillo exterior.
function page(fill) {
  const star = 'M12 1.8c.7 5.2 2.9 8.3 8.2 9.2-5.3.9-7.5 4-8.2 9.2-.7-5.2-2.9-8.3-8.2-9.2C9.1 10.1 11.3 7 12 1.8Z';
  // El dibujo mide 44 px más los cuernitos (sobresalen ~6 px arriba): se escala para llenar el lienzo.
  const zoom = (SIZE * fill) / 52;
  return `<!doctype html><html class="rm"><head><meta charset="utf-8">
<link rel="stylesheet" href="${path.join(ROOT, 'electron', 'companion.css').replace(/\\/g, '/')}">
<style>
  html, body { margin: 0; width: ${SIZE}px; height: ${SIZE}px; background: transparent; overflow: hidden; }
  body { display: grid; place-items: center; }
  .pal { zoom: ${zoom}; margin-top: ${(6 / 52) * 44 * 0.5}px; }
  .pal-body { box-shadow: none !important; }
  .pal-horn { filter: none; }
</style></head><body>
<div class="pal"><div class="pal-bob"><div class="pal-hop">
  <svg class="pal-horn l" viewBox="0 0 24 24"><path d="${star}"/></svg>
  <svg class="pal-horn r" viewBox="0 0 24 24"><path d="${star}"/></svg>
  <div class="pal-body"></div>
  <div class="pal-face">
    <span class="pal-eye l"><span class="pal-pupil"></span></span>
    <span class="pal-eye r"><span class="pal-pupil"></span></span>
  </div>
</div></div></div>
</body></html>`;
}

async function render(win, fill) {
  const file = path.join(app.getPath('temp'), `arky-icon-${process.pid}.html`);
  fs.writeFileSync(file, page(fill));
  await win.loadFile(file);
  await new Promise((r) => setTimeout(r, 400));
  const img = await win.webContents.capturePage();
  fs.rmSync(file, { force: true });
  return img.resize({ width: SIZE, height: SIZE, quality: 'best' });
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: { offscreen: true },
  });
  win.webContents.setZoomFactor(1);
  fs.mkdirSync(OUT, { recursive: true });

  const icon = await render(win, 0.9);
  fs.writeFileSync(path.join(OUT, 'icon.png'), icon.toPNG());
  // Bandeja: se dibuja casi a todo el lienzo y se reduce a 32 px (Windows la muestra a 16–24 px).
  const tray = (await render(win, 0.98)).resize({ width: 32, height: 32, quality: 'best' });
  fs.writeFileSync(path.join(OUT, 'icon-tray.png'), tray.toPNG());
  console.log('Iconos escritos en', OUT, '(icon.png 512×512, icon-tray.png 32×32)');
  app.exit(0);
});
