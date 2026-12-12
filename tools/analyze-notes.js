// Looks into the single-note answers copied from the app (☰ › Stats › Copy data), saved to a file:
//   node tools/analyze-notes.js stats.json
// The log has every answer (js/AnswerLog.js says what each holds); this looks at the single notes, in both modes.
// "Clean" is right with no help from the reference; "needs work" is wrong, or right only with the reference.
// "time" is the median time to answer (question to the first MIDI key, or to Answer); "repeats" the mean Repeats.
// The right answers are also split by time: a note you get right but slowly is still being worked out.
// Runs of chromatic notes are counted within a session (the page opened once), back to the first question, a change of
// mode or key, or a reference played between questions (which puts the ear back in the key).
import fs from 'fs';
import { compact } from '../js/AnswerLog.js';

const DIATONIC = new Set(['1', '2', '3', '4', '5', '6', '7']);
const isDiatonic = (degree) => DIATONIC.has(degree);
const needsWork = (e) => !e.right || e.helped;   // wrong, or right only with the reference

const file = process.argv[2];
if (!file) { console.error('usage: node tools/analyze-notes.js stats.json'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
// Single notes, with `value` their note. (Copies from before the answer log had `notes`: single notes already.)
const notes = (data.answers ? data.answers.map(compact).filter((e) => e.notes === 1) : data.notes || [])
  .map((e) => ({ ...e, key: e.key ?? e.degree, value: e.values ? e.values[0] : e.value }));
if (!notes.length) { console.log('No single-note answers in', file); process.exit(0); }

const ORDER = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
const pct = (a, b) => (b ? `${String(Math.round((100 * a) / b)).padStart(3)}%` : '   -');
const pad = (s, n) => String(s).padEnd(n);
// The median time to answer, in seconds ("time"), of the answers that have one.
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const seconds = (list) => (list.length ? `${(median(list.map((e) => e.ms)) / 1000).toFixed(1).padStart(4)}s` : '    -');

// Each answer's previous answers in the same run: the ones it follows directly. An entry follows the one before it
// when it's in the same session (or, for answers logged before sessions were kept, when its `prev` is that one's
// key) and the run wasn't broken (prev null, or the reference in between).
const before = notes.map(() => []);
for (let i = 1; i < notes.length; i++) {
  const e = notes[i], p = notes[i - 1];
  // Copies from before the answer log (`notes`) have prev, the previous degree; the log has start.
  const sameRun = (data.answers ? !e.start : e.prev != null && e.prev === p.key) && !e.reset
    && (e.session == null || e.session === p.session);
  if (sameRun) before[i] = [p, ...before[i - 1]];
}
const chromaticRun = (i) => { let n = 0; for (const p of before[i]) { if (isDiatonic(p.degree)) break; n++; } return n; };

function table(title, groups, keys) {
  console.log(`\n${title}`);
  console.log(`  ${pad('', 22)}   n   clean  wrong  helped   time  repeats`);
  keys.forEach((k) => {
    const g = groups.get(k);
    if (!g || !g.length) return;
    const wrong = g.filter((e) => !e.right).length, helped = g.filter((e) => e.right && e.helped).length;
    const clean = g.length - wrong - helped;
    const timed = g.filter((e) => e.ms != null);
    const rep = timed.length ? (timed.reduce((n, e) => n + (e.repeats || 0), 0) / timed.length).toFixed(1).padStart(5) : '    -';
    console.log(`  ${pad(k, 22)} ${String(g.length).padStart(3)}   ${pct(clean, g.length)}  ${pct(wrong, g.length)}   ${pct(helped, g.length)}  ${seconds(timed)}   ${rep}`);
  });
}
const groupBy = (list, key) => {
  const m = new Map();
  list.forEach((e, i) => { const k = key(e, i); if (k == null) return; if (!m.has(k)) m.set(k, []); m.get(k).push(e); });
  return m;
};

const sessions = new Set(notes.map((e) => e.session).filter(Boolean)).size;
console.log(`${notes.length} single-note answers${sessions ? `, ${sessions} sessions` : ''}; best streak ${data.best ?? '-'}`);
const work = notes.filter(needsWork).length;
console.log(`Clean ${pct(notes.length - work, notes.length)} · needs work ${pct(work, notes.length)}`);

table('By degree', groupBy(notes, (e) => e.degree), ORDER);

const idx = notes.map((e, i) => i);
const runLabel = (n) => (n === 0 ? 'after 0 chromatic' : n === 1 ? 'after 1 chromatic' : 'after 2+ chromatic');
const startLabel = (i) => (before[i].length ? null : notes[i].reset ? 'after the reference' : 'first of a run');
table('Diatonic notes, by chromatic notes just before',
  groupBy(idx.filter((i) => isDiatonic(notes[i].degree)).map((i) => ({ ...notes[i], i })),
    (e) => startLabel(e.i) || runLabel(chromaticRun(e.i))),
  ['after the reference', 'first of a run', 'after 0 chromatic', 'after 1 chromatic', 'after 2+ chromatic']);
table('Chromatic notes, by chromatic notes just before',
  groupBy(idx.filter((i) => !isDiatonic(notes[i].degree)).map((i) => ({ ...notes[i], i })),
    (e) => startLabel(e.i) || runLabel(chromaticRun(e.i))),
  ['after the reference', 'first of a run', 'after 0 chromatic', 'after 1 chromatic', 'after 2+ chromatic']);

// Right answers by speed: quick (under 3 s) or slow, per degree.
const rightTimed = notes.filter((e) => e.right && !e.helped && e.ms != null);
if (rightTimed.length) {
  console.log('\nClean right answers: median time, and how many took over 3 s');
  ORDER.forEach((d) => {
    const g = rightTimed.filter((e) => e.degree === d);
    if (!g.length) return;
    const slow = g.filter((e) => e.ms > 3000).length;
    console.log(`  ${pad(d, 22)} ${String(g.length).padStart(3)}  ${seconds(g)}   slow ${pct(slow, g.length)}`);
  });
}

// The leap from the note before, when both pitches were kept.
const leap = (e, i) => (before[i][0] && e.value != null && before[i][0].value != null ? Math.abs(e.value - before[i][0].value) : null);
const leapLabel = (n) => (n === 0 ? 'same note' : n <= 2 ? 'step (1-2)' : n <= 5 ? 'skip (3-5)' : n === 6 ? 'tritone (6)' : n <= 12 ? 'leap (7-12)' : 'over an octave');
table('By the leap from the note before', groupBy(notes, (e, i) => { const l = leap(e, i); return l == null ? null : leapLabel(l); }),
  ['same note', 'step (1-2)', 'skip (3-5)', 'tritone (6)', 'leap (7-12)', 'over an octave']);

// The pairs that go wrong most: previous degree -> this one, with at least 2 answers.
const pairs = groupBy(notes, (e, i) => (before[i][0] ? `${before[i][0].degree} -> ${e.degree}` : null));
const worst = [...pairs.entries()].filter(([, g]) => g.length >= 2)
  .map(([k, g]) => [k, g.filter(needsWork).length, g.length]).filter(([, w]) => w > 0)
  .sort((a, b) => b[1] / b[2] - a[1] / a[2] || b[1] - a[1]).slice(0, 12);
if (worst.length) {
  console.log('\nPairs that need work most (at least 2 answers)');
  worst.forEach(([k, w, n]) => console.log(`  ${pad(k, 22)} ${w} of ${n}`));
}

// What the MIDI keyboard says a note sounded like.
const heard = notes.filter((e) => e.heard);
if (heard.length) {
  console.log('\nHeard as (the first wrong note on the MIDI keyboard), the 15 most common');
  [...groupBy(heard, (e) => `${e.degree} heard as ${e.heard}`).entries()].sort((a, b) => b[1].length - a[1].length)
    .slice(0, 15).forEach(([k, g]) => console.log(`  ${pad(k, 22)} ${g.length}`));
}
