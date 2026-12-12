// Note, Chord and DiatonicInterval: what they hold and name; the sprite; checking MIDI answers; MIDI output.
// (Playing the built-in piano needs a browser.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { Note, randomNote, randomDiatonicNote, sampleFile } from '../js/Note.js';
import { SPRITE, SPRITE_ROOTS, spriteSlot, setMidiOutput, SOUNDS } from '../js/Playable.js';
import AnswerChecker from '../js/AnswerChecker.js';
import Streak from '../js/Streak.js';
import AnswerLog, { compact } from '../js/AnswerLog.js';
import { singleNotes, practice, afterChromatic } from '../js/NoteReport.js';
import { Chord, randomChord, randomPivotChord, randomDiatonicChord, referenceCadence } from '../js/Chord.js';
import { randomDiatonicInterval } from '../js/DiatonicInterval.js';
import { chordTypes, drawDifferent, chromaticDegree } from '../js/definitions.js';

const ROOT = path.join(import.meta.dirname, '..');
const REPS = 50;
const values = (p) => p.notes.map((n) => n.value);

test('note: value and name', () => {
  const c = new Note(60);
  assert.equal(c.value, 60);
  assert.equal(c.name, 'C');
  assert.deepEqual(c.notes, [c]);

  const cs = new Note('61');   // from the <select>'s value
  assert.equal(cs.value, 61);
  assert.equal(cs.name, 'C♯');

  assert.equal(new Note(64, 'Mi').name, 'E / Mi');
  assert.equal(sampleFile(61), './sounds/Db4-97-127.mp3');
});

// The lowest a question can ask for: a voiced diatonic chord an octave down, root and 7th another octave down. The
// highest: the top of the reference notes plus the highest diatonic chord tone.
const LOWEST = 60 - 12 - 12, HIGHEST = 71 + 21;

test('sprite: covers every note a question can ask for, each re-pitched at most a semitone', () => {
  assert.ok(SPRITE.lowest <= LOWEST && SPRITE.highest >= HIGHEST);
  for (let v = LOWEST; v <= HIGHEST; v++) {
    const { offset, semitones } = spriteSlot(v);
    assert.ok(Math.abs(semitones) <= 1, `${v}: ${semitones}`);
    const k = Math.round((offset - SPRITE.lead + 0.02) / SPRITE.slot);
    assert.equal(SPRITE_ROOTS[k] + semitones, v);
  }
});

test('sprite: a note re-pitched up still ends before the next recording', () => {
  const used = 0.02 + SPRITE.length * Math.pow(2, 1 / 12) + 0.03;   // from the start, + an mp3 decoder's delay
  assert.ok(used < SPRITE.slot, String(used));
});

test('sprites: each sound has its file, as long as its slots; the piano made from recordings that exist', () => {
  Object.values(SOUNDS).forEach(({ file }) => {
    assert.ok(fs.existsSync(path.join(ROOT, file)), file);
    // 80 kbps: about 10 KB a second.
    const seconds = fs.statSync(path.join(ROOT, file)).size / 10000;
    assert.ok(Math.abs(seconds - SPRITE_ROOTS.length * SPRITE.slot) < 2, `${file}: ${seconds} s`);
  });
  SPRITE_ROOTS.forEach((v) => assert.ok(fs.existsSync(path.join(ROOT, sampleFile(v))), sampleFile(v)));
});

test('index.html names each sprite, so offline saves (MIDIWeb) and sw.js keep them', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  Object.values(SOUNDS).forEach(({ link, file }) => {
    assert.ok(html.includes(`<link id="${link}" rel="prefetch" href="${file.replace('./', '')}">`), link);
  });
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

test('random pivot chords with open voicing still sound the reference note at its own pitch', () => {
  for (let ref = 60; ref <= 71; ref++) {
    for (const count of [3, 4]) {
      for (let i = 0; i < REPS; i++) {
        const chord = randomPivotChord(ref, count, true);
        assert.ok(values(chord).includes(ref), `${ref}: ${chord.name} ${values(chord)}`);
        values(chord).forEach((v) => assert.ok(v >= SPRITE.lowest && v <= SPRITE.highest, `${chord.name} ${v}`));
      }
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

test('random diatonic interval: two different notes within an octave, named low to high', () => {
  const names = chordTypes.chromatic[2].map((c) => c.type);
  for (let i = 0; i < REPS; i++) {
    const iv = randomDiatonicInterval(60);
    const [a, b] = values(iv);
    assert.ok(a < b && b - a <= 12, `${a} ${b}: low to high, within an octave`);
    assert.ok(names.includes(iv.type), iv.name);
    assert.equal(iv.name, `${iv.type} (${iv.notes[0].name} - ${iv.notes[1].name})`);
    assert.equal(chordTypes.chromatic[2].find((c) => c.type === iv.type).def[1], b - a, iv.name);
  }
});

test('answer checker: right in any octave and order, together or one at a time', () => {
  const c = new AnswerChecker();
  assert.equal(c.noteOn(60), null, 'no question: nothing to say');

  c.setQuestion([60, 64, 67]);   // C major
  assert.equal(c.noteOn(52), null);   // E, an octave down
  assert.equal(c.noteOn(72), null);   // C, an octave up
  c.noteOff(52); c.noteOff(72);       // one at a time is fine
  assert.equal(c.noteOn(55), 'right');
  assert.equal(c.noteOn(60), null, 'checking stops once right');

  c.setQuestion([69]);
  assert.equal(c.noteOn(57), 'right', 'one note, another octave');
});

test('answer checker: a wrong note says so once; the next try starts with every key up', () => {
  const c = new AnswerChecker();
  c.setQuestion([60, 63]);
  assert.equal(c.noteOn(60), null);
  assert.equal(c.noteOn(64), 'wrong');
  assert.equal(c.noteOn(63), null, 'still in the wrong try');
  c.noteOff(64); c.noteOff(63);
  assert.equal(c.noteOn(63), null, 'C is still down: the same try');
  c.noteOff(63); c.noteOff(60);
  assert.equal(c.noteOn(63), null, 'a new try');
  assert.equal(c.noteOn(48), 'right');
});

test('answer checker: an octave question is one pitch class; no question after setQuestion(null)', () => {
  const c = new AnswerChecker();
  c.setQuestion([60, 72]);
  assert.equal(c.noteOn(48), 'right');
  c.setQuestion([60]);
  c.setQuestion(null);
  assert.equal(c.noteOn(61), null);
});

test('MIDI output: note-ons spaced by the hint, note-offs after the note length, stop ends them', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent = [];
  setMidiOutput({ send: (bytes) => sent.push(bytes) }, 2);   // channel 3
  try {
    new Chord(60, 'Major', [0, 4, 7]).play(0.5);
    t.mock.timers.tick(0);
    assert.deepEqual(sent, [[0x92, 60, 85]]);
    t.mock.timers.tick(1000);
    assert.deepEqual(sent.slice(1), [[0x92, 64, 85], [0x92, 67, 85]]);
    t.mock.timers.tick(SPRITE.length * 1000 - 1000);
    assert.deepEqual(sent.slice(3), [[0x82, 60, 0]], 'C ends first');

    sent.length = 0;
    new Note(64).play();   // E again while it sounds: ended, then played
    t.mock.timers.tick(0);
    assert.deepEqual(sent, [[0x82, 64, 0], [0x92, 64, 100]]);

    sent.length = 0;
    new Note(64).stop();
    assert.deepEqual(sent.map((m) => m[1]).sort(), [64, 67]);
    t.mock.timers.tick(10000);
    assert.equal(sent.length, 2, 'nothing more after stop');
  } finally {
    setMidiOutput(null);
  }
});

test('MIDI output: choosing the same port again leaves sounding notes alone', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent = [];
  const port = { send: (bytes) => sent.push(bytes) };
  setMidiOutput(port, 0);
  try {
    new Note(60).play();
    t.mock.timers.tick(0);
    setMidiOutput(port, 0);   // what a port opening does (the menu sets the output again on every port change)
    assert.deepEqual(sent, [[0x90, 60, 100]], 'no note-off yet');
    t.mock.timers.tick(SPRITE.length * 1000);
    assert.deepEqual(sent[1], [0x80, 60, 0]);

    new Note(62).play();
    t.mock.timers.tick(0);
    setMidiOutput(port, 5);   // another channel: the notes on the old one end
    assert.deepEqual(sent.slice(-1), [[0x80, 62, 0]]);
  } finally {
    setMidiOutput(null);
  }
});

test('drawDifferent: never the same answer twice in a row; gives up when there is only one', () => {
  let last = null;
  for (let i = 0; i < REPS * 4; i++) {
    const q = drawDifferent(() => randomDiatonicChord(60, 3), last);
    assert.notEqual(q.name, last);
    last = q.name;
  }
  assert.equal(drawDifferent(() => ({ name: 'only' }), 'only').name, 'only');
});

test('random notes over one octave: every note as likely', () => {
  const counts = {};
  for (let i = 0; i < 12000; i++) {
    const name = randomNote(57, 12).name;
    counts[name] = (counts[name] || 0) + 1;
  }
  assert.equal(Object.keys(counts).length, 12);
  Object.entries(counts).forEach(([name, n]) => assert.ok(n > 800 && n < 1200, `${name}: ${n} of 12000`));
});

test('random diatonic interval: every interval as likely, each from the scale', () => {
  const counts = {};
  const scale = [0, 2, 4, 5, 7, 9, 11];
  for (let i = 0; i < 12000; i++) {
    const iv = randomDiatonicInterval(62);   // D major
    counts[iv.type] = (counts[iv.type] || 0) + 1;
    iv.notes.forEach((n) => assert.ok(scale.includes(((n.value - 62) % 12 + 12) % 12), iv.name));
    assert.ok(iv.notes[0].value >= 62 - 12 && iv.notes[1].value <= 62 + 11, iv.name);
  }
  assert.deepEqual(Object.keys(counts).sort(), chordTypes.chromatic[2].map((c) => c.type).sort(), 'all 12 intervals');
  Object.entries(counts).forEach(([type, n]) => assert.ok(n > 800 && n < 1200, `${type}: ${n} of 12000`));
});

test('reference cadence: I IV V I in the reference key, legato, the last ringing out', () => {
  const cadence = referenceCadence(62);   // D major
  const names = (chord) => chord.notes.map((n) => n.name);
  assert.deepEqual(cadence.chords.map(names), [
    ['D', 'D', 'F♯', 'A'], ['G', 'D', 'G', 'B'], ['A', 'C♯', 'E', 'A'], ['D', 'D', 'F♯', 'A']]);
  assert.deepEqual(cadence.chords.map((c) => c.notes[0].value), [50, 55, 57, 50], 'each over its root in the bass');

  const plan = cadence.timing();
  assert.equal(plan.length, 16);
  const gap = cadence.gap, end = 3 * gap;
  assert.deepEqual([...new Set(plan.map((p) => p.at))], [0, gap, 2 * gap, end]);
  plan.filter((p) => p.at < end).forEach((p) => assert.ok(p.length > gap && p.length < 1.5 * gap, 'held into the next chord'));
  plan.filter((p) => p.at === end).forEach((p) => assert.equal(p.length, SPRITE.length));
  cadence.notes.forEach((n) => assert.ok(n.value >= SPRITE.lowest && n.value <= SPRITE.highest));
});

test('MIDI output: a progression ends each chord just after the next starts, and stop cancels the rest', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent = [];
  setMidiOutput({ send: (bytes) => sent.push(bytes) }, 0);
  try {
    referenceCadence(60).play();
    t.mock.timers.tick(0);
    assert.deepEqual(sent.filter((m) => m[0] === 0x90).map((m) => m[2]), [70, 70, 70, 70], 'the first chord, softly');
    const gap = referenceCadence(60).gap * 1000;
    t.mock.timers.tick(gap);
    assert.equal(sent.length, 4 + 2 + 3, 'C4, in both chords, ended and played again; the other notes of the second');
    const second = sent.slice(4, 9).map((m) => m.join(' '));
    assert.ok(second.indexOf('128 60 0') >= 0 && second.indexOf('128 60 0') < second.indexOf('144 60 70'), second.join(', '));
    t.mock.timers.tick(gap * 0.15);
    assert.ok(sent.slice(9).filter((m) => m[0] === 0x80).length === 3, 'the rest of the first chord let go just after');
    t.mock.timers.tick(gap * 0.85);
    new Note(60).stop();
    const count = sent.length;
    t.mock.timers.tick(10000);
    assert.equal(sent.length, count, 'nothing more after stop');
    assert.ok(sent.slice(-4).every((m) => m[0] === 0x80));
  } finally {
    setMidiOutput(null);
  }
});

test('streak: counts right answers in a row, each question once; the best is kept', () => {
  let kept = '4';
  const store = { get: () => kept, set: (b) => { kept = String(b); } };
  const s = new Streak(store);
  assert.deepEqual([s.count, s.best], [0, 4], 'the best from an earlier visit');
  assert.equal(s.score(true), false, 'no question yet');

  for (let i = 0; i < 5; i++) { s.newQuestion(); assert.equal(s.score(true), true); }
  assert.deepEqual([s.count, s.best, kept], [5, 5, '5']);

  s.newQuestion();
  assert.equal(s.score(false), true, 'a wrong note on the keyboard');
  assert.equal(s.score(true), false, 'then right: the first verdict counted');
  assert.deepEqual([s.count, s.best], [0, 5]);

  assert.equal(new Streak({ get: () => null, set: () => {} }).best, 0, 'nothing kept yet');
  s.clear();
  assert.deepEqual([s.count, s.best, kept], [0, 0, '0'], 'cleared');
});

test('stats keys: what was asked, not the root', () => {
  assert.equal(new Note(61).key, 'C♯');
  assert.equal(new Note(64, 'Mi').key, 'Mi');
  assert.equal(new Chord(65, 'Major', [0, 4, 7]).key, 'Major');
  const chord = randomDiatonicChord(60, 3);
  assert.equal(chord.key, chord.type);
  assert.ok(!/^[A-G]/.test(chord.key), `${chord.key}: no root`);
  const iv = randomDiatonicInterval(60);
  assert.equal(iv.key, iv.type);
});

test('chromatic degree from the reference note, in any octave', () => {
  assert.deepEqual([0, 1, 3, 6, 7, 11, 12, -5, -9, 18].map(chromaticDegree), ['1', '♭2', '♭3', '♯4', '5', '7', '1', '5', '♭3', '♯4']);
  assert.equal(chromaticDegree(60 - 69), '♭3', 'C against an A reference');
});

test('answer log: entries kept across visits, the last `max`; per mode; cleared; a broken save starts over', () => {
  let kept = null;
  const store = { get: () => kept, set: (json) => { kept = json; } };
  const log = new AnswerLog(store);
  const add = (notes, diatonic, right) => log.add({ notes, diatonic, right, t: 1 });
  add(1, false, true); add(1, false, false); add(3, true, true); add(1, false, true);
  assert.deepEqual(new AnswerLog(store).byMode(), [
    { notes: 1, diatonic: false, answers: 3, right: 2, ms: null, hints: 0, refs: 0 },
    { notes: 3, diatonic: true, answers: 1, right: 1, ms: null, hints: 0, refs: 0 }]);
  const timed = new AnswerLog({ get: () => null, set: () => {} });
  timed.add({ notes: 2, right: true, ms: 1000, hints: 1, refs: 2 });
  timed.add({ notes: 2, ms: 3000 });
  timed.add({ notes: 2, right: true });   // no time: not in the average time
  timed.add({ notes: 1, right: true, ms: 500 });
  assert.deepEqual(timed.byMode(), [
    { notes: 1, diatonic: false, answers: 1, right: 1, ms: 500, hints: 0, refs: 0 },
    { notes: 2, diatonic: false, answers: 3, right: 2, ms: 2000, hints: 1 / 3, refs: 2 / 3 }]);

  const small = new AnswerLog(store, 10);
  for (let i = 0; i < 20; i++) small.add({ notes: 2, diatonic: false, right: true, t: i });
  assert.equal(new AnswerLog(store).entries.length, 10);
  assert.equal(new AnswerLog(store).entries[0].t, 10, 'the oldest dropped');

  log.clear();
  assert.deepEqual(new AnswerLog(store).entries, []);
  assert.deepEqual(new AnswerLog({ get: () => '{"not":"a list"}', set: () => {} }).entries, []);
  assert.deepEqual(new AnswerLog({ get: () => '{broken', set: () => {} }).entries, []);
});

test('note report: by degree from the reference, what to practise and after which notes', () => {
  // Reference A (69). A run: 1, ♭7, ♭2, 6 (wrong, heard as ♭7), then the reference, then 6 again (wrong), then 6
  // with the reference during it (right but helped); a chord breaks the run; then a new session.
  let t = 0;
  const note = (value, extra = {}) => ({ notes: 1, ref: 69, values: [value], session: 1, t: t++, right: true, helped: false,
    reset: false, heard: null, ms: 1000, ...extra });
  const entries = [note(57), note(67), note(70), note(66, { right: false, heard: '♭7', ms: 3000 }),
    note(66, { right: false, reset: true }), note(66, { helped: true }),
    { notes: 3, values: [60, 64, 67], ref: 69, session: 1, right: true },
    note(67), note(66, { session: 2 })];
  // start as the app logs it: no single note just before in this session (the reference between doesn't start a run).
  entries.forEach((e, i) => {
    const p = entries[i - 1];
    if (e.notes === 1 && !(p && p.notes === 1 && p.session === e.session)) e.start = true;
  });
  const notes = singleNotes(entries);
  assert.deepEqual(notes.map((n) => n.degree), ['1', '♭7', '♭2', '6', '6', '6', '♭7', '6']);
  assert.deepEqual(notes.map((n) => n.prevDegree), [null, '1', '♭7', '♭2', null, '6', null, null]);
  assert.deepEqual(notes.map((n) => n.chromaticRun), [0, 0, 1, 2, 0, 0, 0, 0]);

  const six = practice(entries).find((d) => d.degree === '6');
  assert.equal(six.total, 4);
  assert.equal(six.work, 3, 'two wrong, one helped');
  assert.deepEqual(six.heardAs, [['♭7', 1]]);
  assert.equal(six.after, null, 'no note before it twice');
  assert.deepEqual(practice(entries).map((d) => d.degree), ['1', '♭2', '6', '♭7'], 'in scale order, the ones answered');

  const table = afterChromatic(entries);
  assert.deepEqual(table.diatonic, [{ clean: 0, total: 1 }, { clean: 0, total: 0 }, { clean: 0, total: 1 }]);
  assert.deepEqual(table.chromatic, [{ clean: 1, total: 1 }, { clean: 1, total: 1 }, { clean: 0, total: 0 }]);
});

test('answer log: null, false and 0 fields left out, also from entries saved before; prev becomes start', () => {
  const full = { notes: 1, values: [64], right: false, helped: false, heard: '♭3', repeats: 0, ms: 1200, name: '' };
  assert.deepEqual(compact(full), { notes: 1, values: [64], heard: '♭3', ms: 1200, name: '' });
  assert.deepEqual(compact({ notes: 1, prev: null, prevValues: null }), { notes: 1, start: true });
  assert.deepEqual(compact({ notes: 1, prev: '5', prevValues: [64] }), { notes: 1 });
  let kept = JSON.stringify([full]);
  const log = new AnswerLog({ get: () => kept, set: (json) => { kept = json; } });
  log.add({ notes: 2, right: true, reset: false });
  assert.deepEqual(JSON.parse(kept), [compact(full), { notes: 2, right: true }]);
});

test('chord names: dim and half-dim, with ° and ø in the Roman numeral', () => {
  assert.equal(new Chord(71, 'dim', [0, 3, 6]).name, 'B dim');
  assert.equal(new Chord(71, 'dim (vii°)', [0, 3, 6]).name, 'B dim (vii°)');
  assert.equal(new Chord(71, 'half-dim 7 (viiø7)', [0, 3, 6, 10]).name, 'B half-dim 7 (viiø7)');
  assert.equal(new Chord(60, 'minor', [0, 3, 7]).name, 'C minor');
});
