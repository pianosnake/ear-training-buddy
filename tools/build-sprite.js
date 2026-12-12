// Makes sounds/piano.mp3, the sprite the page plays (js/Playable.js), from the original recordings in sounds/
// (University of Iowa, one mp3 per key). Run it after changing SPRITE in js/Playable.js; the result goes in git.
//   npm run sprite           (needs ffmpeg with libmp3lame: brew install ffmpeg, or port install ffmpeg)
// Each recording in SPRITE_ROOTS, one after another, each in a slot of SPRITE.slot seconds:
//   SPRITE.lead of silence, the first SPRITE.length seconds of the note (faded out over its last 0.2 s), silence.
// Mono at 80 kbps: one piano note gains little from stereo, and the page plays them all through one mono-ish mix.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { SPRITE, SPRITE_ROOTS } from '../js/Playable.js';
import { sampleFile } from '../js/Note.js';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, SPRITE.file);
const inputs = SPRITE_ROOTS.map((v) => path.join(root, sampleFile(v)));
inputs.forEach((f) => { if (!fs.existsSync(f)) throw new Error('missing recording ' + path.relative(root, f)); });

const fadeAt = SPRITE.length - 0.2;
const parts = inputs.map((f, i) => `[${i}:a]pan=mono|c0=0.5*c0+0.5*c1,atrim=0:${SPRITE.length},asetpts=PTS-STARTPTS,`
  + `afade=t=out:st=${fadeAt}:d=0.2,adelay=${Math.round(SPRITE.lead * 1000)},apad=whole_dur=${SPRITE.slot}[s${i}]`);
const filter = parts.join(';') + ';' + inputs.map((f, i) => `[s${i}]`).join('') + `concat=n=${inputs.length}:v=0:a=1[out]`;

execFileSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y',
  ...inputs.flatMap((f) => ['-i', f]),
  '-filter_complex', filter, '-map', '[out]',
  '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '80k', out], { stdio: 'inherit' });

const kb = (n) => (n / 1024).toFixed(0) + ' KB';
const before = inputs.reduce((n, f) => n + fs.statSync(f).size, 0);
console.log(`${inputs.length} recordings (${kb(before)}) -> ${path.relative(root, out)}, ${kb(fs.statSync(out).size)}`);
