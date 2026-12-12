// Builds the site GitHub Pages publishes (.github/workflows/pages.yml) in <out> (default _site/): the page's ES
// modules (js/index.js and what it imports) bundled by esbuild into one minified js/bundle.js, and the files the page
// needs (index.html, css/styles.css, sounds/piano.mp3, images/, manifest.json, sw.js) copied. The recordings in
// sounds/ that the sprite is made from aren't published. Nothing else is published (not js/*.js, tests/ or tools/).
//   npm run build            (node tools/build-site.js [out])
//   npm run preview          the build, served at http://localhost:8001
// Versions (?v=): js/bundle.js, css/styles.css and sounds/piano.mp3 get their content's hash, so a changed file is fetched again and nobody
// bumps them by hand. The page shows the version, written into the bundle as __APP_VERSION__: package.json's
// major.minor and the number of commits as the patch (1.2.52), so each push gets a higher one. Without the whole git
// history (a shallow clone, no git): package.json's as it is.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import * as esbuild from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(root, process.argv[2] || '_site');
const ENTRY = 'js/index.js';
const BUNDLE = 'js/bundle.js';
const CSS = 'css/styles.css';
const COPY = [CSS, 'sounds/piano.mp3', 'images', 'manifest.json', 'sw.js'];   // index.html is written below

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'js'), { recursive: true });
fs.mkdirSync(path.join(out, 'sounds'), { recursive: true });
for (const f of COPY) {
  fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true, filter: (src) => path.basename(src) !== '.DS_Store' });
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
function appVersion() {
  try {
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (git('rev-parse', '--is-shallow-repository') !== 'false') return pkg.version;
    const [major, minor] = pkg.version.split('.');
    return `${major}.${minor}.${git('rev-list', '--count', 'HEAD')}`;
  } catch (e) { return pkg.version; }
}
const version = appVersion();

const result = await esbuild.build({
  entryPoints: [path.join(root, ENTRY)],
  bundle: true, format: 'iife', target: ['safari15'], minify: true, legalComments: 'none',
  define: { __APP_VERSION__: JSON.stringify(version) },
  write: false, metafile: true, logLevel: 'warning',
});
const min = result.outputFiles[0].text;
fs.writeFileSync(path.join(out, BUNDLE), min);

const sha = (data) => crypto.createHash('sha1').update(data).digest('hex').slice(0, 10);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tag = `<script type="module" src="${ENTRY}"></script>`;
if (html.split(tag).length !== 2) throw new Error(`index.html: expected one ${tag}`);
const css = `<link rel="stylesheet" href="${CSS}">`;
if (html.split(css).length !== 2) throw new Error(`index.html: expected one ${css}`);
const sprite = '<link id="pianoSprite" rel="prefetch" href="sounds/piano.mp3">';
if (html.split(sprite).length !== 2) throw new Error(`index.html: expected one ${sprite}`);
const page = html
  .replace(tag, `<script src="${BUNDLE}?v=${sha(min)}"></script>`)
  .replace(sprite, sprite.replace('piano.mp3', `piano.mp3?v=${sha(fs.readFileSync(path.join(root, 'sounds/piano.mp3')))}`))
  .replace(css, `<link rel="stylesheet" href="${CSS}?v=${sha(fs.readFileSync(path.join(root, CSS)))}">`);
fs.writeFileSync(path.join(out, 'index.html'), page);

const sources = Object.keys(result.metafile.inputs);
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
const size = sources.reduce((n, f) => n + fs.statSync(path.resolve(process.cwd(), f)).size, 0);
console.log(`${sources.length} modules, ${kb(size)} -> ${BUNDLE}, ${kb(min.length)}; version ${version}`);
