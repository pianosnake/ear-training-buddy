// Builds the site GitHub Pages publishes (.github/workflows/pages.yml) in <out> (default _site/): each page's ES
// modules (js/index.js for index.html, js/stats.js for stats.html, and what they import) bundled by esbuild into one
// minified file (js/bundle.js, js/stats-bundle.js), and the files the pages need (index.html, css/styles.css, each sound's sprite in sounds/, images/, manifest.json, sw.js) copied. The recordings in
// sounds/ that the sprite is made from aren't published. Nothing else is published (not js/*.js, tests/ or tools/).
//   npm run build            (node tools/build-site.js [out])
//   npm run preview          the build, served at http://localhost:8001
// Versions (?v=): the bundles, css/styles.css and the sprites get their content's hash, so a changed file is fetched again and nobody
// bumps them by hand. The page shows the version, written into the bundle as __APP_VERSION__: package.json's
// major.minor and the number of commits as the patch (1.2.52), so each push gets a higher one. Without the whole git
// history (a shallow clone, no git): package.json's as it is.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import * as esbuild from 'esbuild';
import { SOUNDS } from '../js/Playable.js';

const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(root, process.argv[2] || '_site');
// Each page, its module (which imports the rest) and the one minified file the site gets instead.
const PAGES = [
  { html: 'index.html', entry: 'js/index.js', bundle: 'js/bundle.js' },
  { html: 'stats.html', entry: 'js/stats.js', bundle: 'js/stats-bundle.js' },
];
const CSS = 'css/styles.css';
// Each sound's sprite (js/Playable.js SOUNDS): its link id in index.html, and its file.
const SPRITES = Object.fromEntries(Object.values(SOUNDS).map(({ link, file }) => [link, file.replace('./', '')]));
const COPY = [CSS, ...Object.values(SPRITES), 'images', 'manifest.json', 'sw.js'];   // the pages are written below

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

const sha = (data) => crypto.createHash('sha1').update(data).digest('hex').slice(0, 10);
const versioned = (file) => `${file}?v=${sha(fs.readFileSync(path.join(root, file)))}`;
const kb = (n) => (n / 1024).toFixed(1) + ' KB';

for (const { html: name, entry, bundle } of PAGES) {
  const result = await esbuild.build({
    entryPoints: [path.join(root, entry)],
    bundle: true, format: 'iife', target: ['safari15'], minify: true, legalComments: 'none',
    define: { __APP_VERSION__: JSON.stringify(version) },
    write: false, metafile: true, logLevel: 'warning',
  });
  const min = result.outputFiles[0].text;
  fs.writeFileSync(path.join(out, bundle), min);

  // The page: its module tag becomes the bundle's, and the files it names get their ?v= (the sprite only on the app).
  const html = fs.readFileSync(path.join(root, name), 'utf8');
  const tag = `<script type="module" src="${entry}"></script>`;
  if (html.split(tag).length !== 2) throw new Error(`${name}: expected one ${tag}`);
  const css = `<link rel="stylesheet" href="${CSS}">`;
  if (html.split(css).length !== 2) throw new Error(`${name}: expected one ${css}`);
  let page = html;
  if (name === 'index.html') {
    Object.entries(SPRITES).forEach(([id, file]) => {
      const link = `<link id="${id}" rel="prefetch" href="${file}">`;
      if (page.split(link).length !== 2) throw new Error(`${name}: expected one ${link}`);
      page = page.replace(link, link.replace(file, versioned(file)));
    });
  }
  page = page
    .replace(tag, `<script src="${bundle}?v=${sha(min)}"></script>`)
    .replace(css, `<link rel="stylesheet" href="${versioned(CSS)}">`);
  fs.writeFileSync(path.join(out, name), page);

  const sources = Object.keys(result.metafile.inputs);
  const size = sources.reduce((n, f) => n + fs.statSync(path.resolve(process.cwd(), f)).size, 0);
  console.log(`${name}: ${sources.length} modules, ${kb(size)} -> ${bundle}, ${kb(min.length)}`);
}
console.log(`version ${version}`);
