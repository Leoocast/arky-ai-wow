// Compilación del zip portable (npm run dist:zip): la misma configuración que «build» de package.json, pero como zip y
// con la carpeta «datos» junto al .exe, que hace que la app guarde ahí sus datos (ver electron/portable.cjs).
const base = require('./package.json').build;

module.exports = {
  ...base,
  win: { ...base.win, target: 'zip', artifactName: 'Arky-${version}-portable.${ext}' },
  extraFiles: [...(base.extraFiles || []), { from: 'build/portable', to: 'datos' }],
};
