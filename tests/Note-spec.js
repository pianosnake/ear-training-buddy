// Note, Chord and DiatonicInterval: what they hold and name. (Playing needs a browser.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { Note, randomNote, randomDiatonicNote, sampleFile } from '../js/Note.js';
import { Chord, randomChord, randomPivotChord, randomDiatonicChord } from '../js/Chord.js';
import { randomDiatonicInterval } from '../js/DiatonicInterval.js';
import { chordTypes } from '../js/definitions.js';

const ROOT = path.join(import.meta.dirname, '..');
const REPS = 50;
const values = (p) => p.notes.map((n) => n.value);

test('note: value, name and sample file', () => {
  const c = new Note(60);
  assert.equal(c.value, 60);
  assert.equal(c.name, 'C');
  assert.equal(c.file, './sounds/C4-97-127.mp3');
  assert.deepEqual(c.notes, [c]);

  const cs = new Note('61');   // from the <select>'s value
  assert.equal(cs.value, 61);
  assert.equal(cs.name, 'C♯');
  assert.equal(cs.file, './sounds/Db4-97-127.mp3');

  assert.equal(new Note(64, 'Mi').name, 'E / Mi');
});

// The lowest a question can ask for: a voiced diatonic chord an octave down, root and 7th another octave down. The
// highest: the top of the reference notes plus the highest diatonic chord tone.
const LOWEST = 60 - 12 - 12, HIGHEST = 71 + 21;

test('note: every note a question can ask for has its sample file', () => {
  for (let v = LOWEST; v <= HIGHEST; v++) {
    assert.ok(fs.existsSync(path.join(ROOT, sampleFile(v))), sampleFile(v));
  }
});

test('sw.js keeps the same samples at install', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const m = /for \(let v = (\d+); v <= (\d+); v\+\+\)/.exec(sw);
  assert.ok(m, 'the samples loop in sw.js');
  assert.deepEqual([Number(m[1]), Number(m[2])], [LOWEST, HIGHEST]);
});

test('random notes stay in range', () => {
  for (let i = 0; i < REPS; i++) {
    const n = randomNote(57, 15).value;
    assert.ok(n >= 57 && n < 57 + 15, String(n));
    const d = randomDiatonicNote(60);
    assert.ok([0, 2, 4, 5, 7, 9, 11].includes(((d.value - 60) % 12 + 12) % 12), d.name);
  }
});

test('chord: notes and names', () => {
  const cMajor = new Chord(60, 'Major', [0, 4, 7]);
  assert.deepEqual(cMajor.notes.map((n) => n.name), ['C', 'E', 'G']);
  assert.equal(cMajor.name, 'C Major');

  const aSharpMinor = new Chord(58, 'minor', [0, 3, 7]);
  assert.deepEqual(aSharpMinor.notes.map((n) => n.name), ['A♯', 'C♯', 'F']);
  assert.equal(aSharpMinor.name, 'A♯ minor');

  assert.equal(new Chord(60, 'Fifth', [0, 7]).name, 'Fifth (C - G)');
});

test('chord: open voicing puts the root and 7th an octave down, not for intervals', () => {
  assert.deepEqual(values(new Chord(60, 'minor 7', [0, 3, 7, 10], true)), [48, 63, 67, 58]);
  assert.deepEqual(values(new Chord(60, 'Fifth', [0, 7], true)), [60, 67]);
});

test('random chord: named from its root', () => {
  assert.equal(randomChord(59, 0, 3, false).name.indexOf('B'), 0);
});

test('random pivot chords contain the pivot note', () => {
  for (const count of [2, 3, 4]) {
    for (let i = 0; i < REPS; i++) {
      assert.ok(values(randomPivotChord(54 + count, count)).includes(54 + count));
    }
  }
});

test('random diatonic chords are in the reference key', () => {
  for (const count of [3, 4]) {
    for (let i = 0; i < REPS; i++) {
      const chord = randomDiatonicChord(62, count, true);
      chord.notes.forEach((n) => assert.ok([0, 2, 4, 5, 7, 9, 11].includes(((n.value - 62) % 12 + 12) % 12), chord.name));
    }
  }
});

test('random diatonic interval: two different notes within an octave, named', () => {
  const names = chordTypes.chromatic[2].map((c) => c.type);
  for (let i = 0; i < REPS; i++) {
    const iv = randomDiatonicInterval(60);
    const [a, b] = values(iv);
    assert.ok(a !== b && Math.abs(a - b) <= 12);
    assert.ok(names.includes(iv.type), iv.name);
  }
});
