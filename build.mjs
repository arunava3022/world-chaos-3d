import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  outfile: 'game.js',
  target: 'es2020',
  minify: true,
  legalComments: 'inline',
});

const types = { dat: 'application/octet-stream', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2' };
const assets = {};
for (const file of readdirSync('assets')) {
  const type = types[file.split('.').at(-1)];
  if (type) assets[file] = 'data:' + type + ';base64,' + readFileSync('assets/' + file).toString('base64');
}
const read = (file) => readFileSync(file, 'utf8');
const css = read('style.css').replace(
  /url\(["']?assets\/([^"')]+)["']?\)/g,
  (_, name) => 'url("' + assets[name] + '")',
);
const game = read('game.js').replaceAll('</script', '<\\/script');
const notice = read('NOTICE.txt').replaceAll('-->', '-- >');
const resources = Object.fromEntries(Object.entries(assets).filter(([name]) => !name.endsWith('woff2')));
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="style.css"\s*\/?>/, () => '<style>' + css + '</style>')
  .replace(
    '<script src="game.js"></script>',
    () =>
      '<script>window.localAssets=' +
      JSON.stringify(resources) +
      ';</script>\n<script>' +
      game +
      '</script>\n<!--\n' +
      notice +
      '\n-->',
  );
writeFileSync('../WORLD-CHAOS-3D.html', html);
