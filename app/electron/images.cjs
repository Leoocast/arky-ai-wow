// Capturas e imágenes adjuntas al chat: se guardan en disco (no en el historial, que tiene poco espacio)
// y se mandan a la IA cuando hace falta.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { nativeImage } = require('electron');
const { tr } = require('./i18n.cjs');

const MAX_SIDE = 1600; // tamaño máximo que se manda a la IA (suficiente para leer tooltips y gasta menos)
const THUMB_SIDE = 360; // miniatura para el chat
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const ID = /^[a-f0-9]{24}$/;

function fit(img, maxSide) {
  const { width, height } = img.getSize();
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return scale < 1
    ? img.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: 'best' })
    : img;
}

function createImageStore({ dir }) {
  fs.mkdirSync(dir, { recursive: true });

  /** Guarda una imagen (NativeImage) y devuelve { id, thumb, width, height }. */
  function save(img) {
    if (!img || img.isEmpty()) throw new Error(tr('main.imageEmpty'));
    const big = fit(img, MAX_SIDE);
    const id = crypto.randomBytes(12).toString('hex');
    fs.writeFileSync(path.join(dir, `${id}.jpg`), big.toJPEG(85));
    const thumb = fit(img, THUMB_SIDE);
    const { width, height } = big.getSize();
    return { id, thumb: `data:image/jpeg;base64,${thumb.toJPEG(75).toString('base64')}`, width, height };
  }

  function saveBuffer(buf) {
    if (!buf || buf.length > MAX_INPUT_BYTES) throw new Error(tr('main.imageTooBig'));
    return save(nativeImage.createFromBuffer(buf));
  }

  function saveDataUrl(dataUrl) {
    const m = /^data:image\/(png|jpe?g|webp|gif|bmp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) throw new Error(tr('main.imageFormat'));
    return saveBuffer(Buffer.from(m[2], 'base64'));
  }

  function saveFile(file) {
    if (!/\.(png|jpe?g|webp|gif|bmp)$/i.test(file)) throw new Error(tr('main.imageFormat'));
    return saveBuffer(fs.readFileSync(file));
  }

  /** La imagen como data URL JPEG para la IA, o null si ya no existe. */
  function dataUrl(id) {
    if (!ID.test(String(id))) return null;
    try {
      return `data:image/jpeg;base64,${fs.readFileSync(path.join(dir, `${id}.jpg`)).toString('base64')}`;
    } catch {
      return null;
    }
  }

  /** Borra las imágenes de hace más de `days` días (las miniaturas del chat siguen visibles). */
  function prune(days = 30) {
    const limit = Date.now() - days * 86400000;
    for (const name of fs.readdirSync(dir)) {
      const file = path.join(dir, name);
      try {
        if (fs.statSync(file).mtimeMs < limit) fs.rmSync(file);
      } catch {
        // ignorar
      }
    }
  }

  return { save, saveFile, saveDataUrl, dataUrl, prune };
}

module.exports = { createImageStore };
