// Compilación del zip portable (npm run dist:zip): la misma configuración que «build» de package.json, pero como zip y
// con la carpeta «datos» junto al .exe, que hace que la app guarde ahí sus datos (ver electron/portable.cjs).
const base = require('./package.json').build;

module.exports = {
  ...base,
  // El .exe se llama como el producto: en el zip, Arky.exe. La instalada sigue con su nombre de siempre, que decide sus
  // accesos directos y su carpeta de datos; la portable guarda los datos en «datos» y no depende de él.
  productName: 'Arky',
  win: { ...base.win, target: 'zip', artifactName: 'Arky-${version}-portable.${ext}' },
  extraFiles: [...(base.extraFiles || []), { from: 'build/portable', to: 'datos' }],
};
