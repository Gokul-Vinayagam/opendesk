import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
const destination = 'public/ocr-assets';
mkdirSync(destination + '/core', { recursive: true });
mkdirSync(destination + '/lang', { recursive: true });
copyFileSync('node_modules/tesseract.js/dist/worker.min.js', destination + '/worker.min.js');
for (const file of readdirSync('node_modules/tesseract.js-core')) {
  if (/\.wasm(\.js)?$/.test(file))
    copyFileSync('node_modules/tesseract.js-core/' + file, destination + '/core/' + file);
}
for (const code of readdirSync('node_modules/@tesseract.js-data')) {
  const folder = code === 'osd' ? '4.0.0' : '4.0.0_best_int';
  copyFileSync(
    `node_modules/@tesseract.js-data/${code}/${folder}/${code}.traineddata.gz`,
    `${destination}/lang/${code}.traineddata.gz`,
  );
}
copyFileSync('node_modules/tesseract.js/LICENSE.md', destination + '/LICENSE-tesseract.txt');
copyFileSync('node_modules/tesseract.js-core/LICENSE', destination + '/LICENSE-core.txt');
