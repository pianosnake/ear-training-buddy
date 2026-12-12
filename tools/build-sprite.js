// Makes a sound's sprite the page plays (js/Playable.js SOUNDS): one note every SPRITE.step semitones (SPRITE_ROOTS),
// each in a slot of SPRITE.slot seconds. Run it after changing SPRITE in js/Playable.js; the results go in git.
//   npm run sprite -- <sound> [sf2]    e.g. piano, epiano: SOURCES below says where its notes come from
//   npm run sprite -- all              every sound
// A new instrument: an entry in SOUNDS (js/Playable.js), one in SOURCES here, and its <link> in index.html.
// Needs ffmpeg with libmp3lame (brew install ffmpeg, or port install ffmpeg), and fluidsynth for SoundFont sounds.
// Each note, one after another, in its slot: SPRITE.lead of silence, the first SPRITE.length seconds of the note
// (faded out over its last 0.2 s), silence. Mono at 80 kbps: one note gains little from stereo, and the page plays
// them all through one mono-ish mix.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { SPRITE, SPRITE_ROOTS, SOUNDS } from '../js/Playable.js';
import { sampleFile } from '../js/Note.js';

const root = path.resolve(import.meta.dirname, '..');
const SF2_DIR = path.join(os.homedir(), 'Documents/musics/arranger/gm sf2');   // where the SoundFonts are, here

// Where each sound's notes come from: recordings in sounds/ (University of Iowa, one mp3 per key), or a SoundFont preset
// rendered by FluidSynth, dry (no reverb or chorus, as the recordings). velocity: as the page's single notes
// (velocityFor). gainDb: to sound as loud as the piano, set from the levels this prints.
const SOURCES = {
  piano: { recordings: true },
  epiano: { sf2: 'MuseScore_General.sf2', bank: 0, program: 4, velocity: 100, gainDb: 6.5 },   // "Tine Electric Piano"
};

// One note as a MIDI file: the bank and program, a note-on at 0 and its note-off at SPRITE.length (480 ticks a beat,
// 120 bpm).
function noteMidi({ bank = 0, program, velocity }, value) {
  const off = Math.round(SPRITE.length * 960);
  const vlq = (n) => { const b = [n & 0x7f]; for (n >>= 7; n; n >>= 7) b.unshift((n & 0x7f) | 0x80); return b; };
  const track = [0, 0xb0, 0, bank, 0, 0xc0, program, 0, 0x90, value, velocity, ...vlq(off), 0x80, value, 0, 0, 0xff, 0x2f, 0];
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
  const len = track.length;
  return Buffer.from([...head, 0x4d, 0x54, 0x72, 0x6b, len >>> 24, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff, ...track]);
}

// The note files to put in a sound's sprite, low to high.
function inputs(source, sf2Arg) {
  if (source.recordings) {
    const files = SPRITE_ROOTS.map((v) => path.join(root, sampleFile(v)));
    files.forEach((f) => { if (!fs.existsSync(f)) throw new Error('missing recording ' + path.relative(root, f)); });
    return files;
  }
  const sf2 = sf2Arg || path.join(SF2_DIR, source.sf2);
  if (!fs.existsSync(sf2)) throw new Error('missing SoundFont ' + sf2);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sprite-'));
  return SPRITE_ROOTS.map((v) => {
    const mid = path.join(dir, `${v}.mid`), wav = path.join(dir, `${v}.wav`);
    fs.writeFileSync(mid, noteMidi(source, v));
    execFileSync('fluidsynth', ['-ni', '-q', '-R', '0', '-C', '0', '-g', '0.5', '-r', '44100', '-F', wav, sf2, mid], { stdio: 'ignore' });
    return wav;
  });
}

function build(sound, sf2Arg) {
  const source = SOURCES[sound];
  if (!SOUNDS[sound] || !source) throw new Error(`no sound ${sound}: ${Object.keys(SOURCES).join(', ')}`);
  const out = path.join(root, SOUNDS[sound].file);
  const files = inputs(source, sf2Arg);
  const gain = source.gainDb ? `volume=${source.gainDb}dB,` : '';
  const fadeAt = SPRITE.length - 0.2;
  const parts = files.map((f, i) => `[${i}:a]pan=mono|c0=0.5*c0+0.5*c1,${gain}atrim=0:${SPRITE.length},asetpts=PTS-STARTPTS,`
    + `afade=t=out:st=${fadeAt}:d=0.2,adelay=${Math.round(SPRITE.lead * 1000)},apad=whole_dur=${SPRITE.slot}[s${i}]`);
  const filter = parts.join(';') + ';' + files.map((f, i) => `[s${i}]`).join('') + `concat=n=${files.length}:v=0:a=1[out]`;

  execFileSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y',
    ...files.flatMap((f) => ['-i', f]),
    '-filter_complex', filter, '-map', '[out]',
    '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '80k', out], { stdio: 'inherit' });

  // The level, to match one sound to another (gainDb).
  const detect = spawnSync('ffmpeg', ['-hide_banner', '-i', out, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const db = (name) => (detect.match(new RegExp(`${name}: (-?[\\d.]+) dB`)) || [])[1];
  const kb = (n) => (n / 1024).toFixed(0) + ' KB';
  console.log(`${sound}: ${files.length} notes -> ${path.relative(root, out)}, ${kb(fs.statSync(out).size)}; `
    + `mean ${db('mean_volume')} dB, peak ${db('max_volume')} dB`);
}

const which = process.argv[2] || 'piano';
(which === 'all' ? Object.keys(SOURCES) : [which]).forEach((sound) => build(sound, process.argv[3]));
