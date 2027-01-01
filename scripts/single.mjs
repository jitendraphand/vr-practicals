// Folds the build into one HTML file for a quick look on a phone: node scripts/single.mjs
import { build } from 'vite';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
await build({ mode: 'single', logLevel: 'warn', build: { outDir: 'dist-single', emptyOutDir: true, copyPublicDir: false, modulePreload: false } });
const dir = 'dist-single/assets/';
const files = readdirSync(dir);
const js = readFileSync(dir + files.find((f) => /^index-.*\.js$/.test(f)), 'utf8').replaceAll('</script', '<\\/script');
const css = readFileSync(dir + files.find((f) => f.endsWith('.css')), 'utf8');
const html = readFileSync('dist-single/index.html', 'utf8')
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="(stylesheet|manifest|icon)"[^>]*>/g, '')
  .replace('</title>', '</title>\n    <meta name="claude:search" content="A hands-on school physics practical on a 3D bench: find the coefficient of static friction with an inclined plane. The student lays down a block, raises the plane until it slips, reads a scale, fills an observation table and answers questions, marked out of 10. Also called an angle of repose experiment or a virtual lab.">')
  .replace('</head>', () => `<style>${css}</style></head>`)
  .replace('</body>', () => `<script type="module">${js}</script></body>`);
mkdirSync('preview', { recursive: true });
writeFileSync('preview/index.html', html);
console.log(`preview/index.html  ${(html.length / 1024).toFixed(0)} kB`);
