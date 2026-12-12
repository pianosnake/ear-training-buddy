// What the single-note answers in the answer log (AnswerLog) say to practise, by scale degree from the reference (the
// key doesn't matter): which degrees need work, what they're heard as, after which note they go wrong, and how runs
// of chromatic notes before them change things. No DOM: tested in Node; shown by stats.html.
import { chromaticDegree } from './definitions.js';

export const DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
const DIATONIC = new Set(['1', '2', '3', '4', '5', '6', '7']);
export const isDiatonic = (degree) => DIATONIC.has(degree);
export const needsWork = (e) => !e.right || !!e.helped;   // wrong, or right only with the reference
export const FEW = 3;   // fewer answers than this for a degree: too few to tell

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// The single notes (entries as AnswerLog keeps them), each with its degree, the degree before it in the same run (null
// at the start of one, or after the reference between questions) and how many chromatic notes came just before it in a row.
export function singleNotes(entries) {
  const out = [];
  let last = null;
  entries.forEach((e) => {
    if (e.notes !== 1 || !e.values) { last = null; return; }
    const degree = chromaticDegree(e.values[0] - e.ref);
    const follows = last && !e.start && !e.reset && e.session === last.session;
    const prevDegree = follows ? last.degree : null;
    const chromaticRun = follows ? (isDiatonic(last.degree) ? 0 : last.chromaticRun + 1) : 0;
    last = { ...e, degree, prevDegree, chromaticRun, follows: !!follows };
    out.push(last);
  });
  return out;
}

// Per degree answered, in scale order (1, ♭2, 2 … 7):
// { degree, total, work, ms (median time to answer), heardAs: [[degree, times], ...] most first,
//   after: { degree, work, total } the note before it that goes wrong most (at least 2 answers), or null }.
export function practice(entries) {
  const notes = singleNotes(entries);
  return DEGREES.map((degree) => {
    const list = notes.filter((n) => n.degree === degree);
    const heard = new Map();
    list.forEach((n) => { if (n.heard) heard.set(n.heard, (heard.get(n.heard) || 0) + 1); });
    const byPrev = new Map();
    list.filter((n) => n.prevDegree).forEach((n) => {
      const p = byPrev.get(n.prevDegree) || { degree: n.prevDegree, work: 0, total: 0 };
      p.total++;
      if (needsWork(n)) p.work++;
      byPrev.set(n.prevDegree, p);
    });
    const after = [...byPrev.values()].filter((p) => p.total >= 2 && p.work > 0)
      .sort((a, b) => b.work / b.total - a.work / a.total || b.work - a.work)[0] || null;
    return {
      degree, total: list.length, work: list.filter(needsWork).length,
      ms: median(list.map((n) => n.ms).filter((ms) => ms != null)),
      heardAs: [...heard.entries()].sort((a, b) => b[1] - a[1]), after,
    };
  }).filter((d) => d.total);
}

// Clean answers after 0, 1 and 2 or more chromatic notes in a row, for diatonic and for chromatic notes:
// { diatonic: [{ clean, total } x3], chromatic: [...] }. Only notes that follow another in their run.
export function afterChromatic(entries) {
  const out = { diatonic: [0, 1, 2].map(() => ({ clean: 0, total: 0 })), chromatic: [0, 1, 2].map(() => ({ clean: 0, total: 0 })) };
  singleNotes(entries).filter((n) => n.follows).forEach((n) => {
    const cell = out[isDiatonic(n.degree) ? 'diatonic' : 'chromatic'][Math.min(n.chromaticRun, 2)];
    cell.total++;
    if (!needsWork(n)) cell.clean++;
  });
  return out;
}
