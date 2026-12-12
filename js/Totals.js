// Running totals of the answers committed to (the first verdict on a question: the MIDI keyboard's first try, Got it?
// Yes / No, or moving on without saying), kept across visits through `store`: only what the Stats page shows, so
// they stay the same small size however much is played. No DOM: tested in Node.
//   since     when the totals started (ms)
//   modes     per number of notes and diatonic or not ('3', '3d'): answers, right, timed (answers with a time), ms
//             (their total time to answer), hints, refs (the reference played)
//   degrees   per scale degree of a single note from the reference ('♭3'): total, work (missed: wrong, or right only
//             with the reference), timed, ms, heard (the first wrong note played on a MIDI keyboard: per degree, how
//             often), after (per degree just before it in the run: total, work)
//   runs      clean answers (not missed) after 0, 1 and 2 or more chromatic notes in a row, for diatonic and for
//             chromatic notes: { diatonic: [{ clean, total } x3], chromatic: [...] }. Only notes that follow another.
import { chromaticDegree } from './definitions.js';

export const DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
const DIATONIC = new Set(['1', '2', '3', '4', '5', '6', '7']);
export const isDiatonic = (degree) => DIATONIC.has(degree);
export const FEW = 3;

// Longer than this to answer (ms): probably not playing any more (the next question plays by itself), so the time
// isn't counted; the answer still is.
export const AWAY = 10000;

// The time to answer for the totals, or null: not committed (moved on without answering), or away (over AWAY).
export function answerTime(playedAt, committedAt) {
  const ms = committedAt ? committedAt - playedAt : null;
  return ms != null && ms <= AWAY ? ms : null;
}   // fewer answers than this for a degree: too few to tell

// localStorage: the totals, and the best streak (Streak), shared by the app (index.html) and stats.html.
export const TOTALS = 'ear-training-totals';
export const BEST = 'ear-training-best';
export const OLD_LOG = 'ear-training-answers';   // the log of every answer the totals replace: folded in once, then removed

// A localStorage key as a store for Totals or Streak (nothing kept in private mode).
export const localStore = (key) => ({
  get: () => { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set: (value) => { try { localStorage.setItem(key, value); } catch (e) { /* private mode: not kept */ } },
  remove: () => { try { localStorage.removeItem(key); } catch (e) { /* nothing to remove */ } },
});

const empty = () => ({
  since: Date.now(), modes: {}, degrees: {},
  runs: { diatonic: [0, 1, 2].map(() => ({ clean: 0, total: 0 })), chromatic: [0, 1, 2].map(() => ({ clean: 0, total: 0 })) },
});

export default class Totals {
  // store: { get() -> the saved JSON, or nothing; set(json) }. oldLog: the same for the old log of every answer.
  constructor(store, oldLog = null) {
    this.store = store;
    try { this.data = JSON.parse(store.get()); } catch (e) { this.data = null; }
    if (!this.data || typeof this.data !== 'object' || !this.data.modes) this.data = empty();
    if (oldLog) this.foldOldLog(oldLog);
  }

  // One answer: { notes, diatonic, right, helped, ms (or null), hints, refs; for a single note also degree, prev (the
  // degree just before it in the run, or null), run (chromatic notes in a row just before it), heard (or null) }.
  // save: false to add several and save once.
  add(a, save = true) {
    const missed = !a.right || !!a.helped;
    const id = `${a.notes}${a.diatonic ? 'd' : ''}`;
    const m = this.data.modes[id] || (this.data.modes[id] = { answers: 0, right: 0, timed: 0, ms: 0, hints: 0, refs: 0 });
    m.answers++;
    if (a.right) m.right++;
    if (a.ms) { m.timed++; m.ms += a.ms; }
    m.hints += a.hints || 0;
    m.refs += a.refs || 0;
    if (a.degree) {
      const d = this.data.degrees[a.degree] || (this.data.degrees[a.degree] = { total: 0, work: 0, timed: 0, ms: 0, heard: {}, after: {} });
      d.total++;
      if (missed) d.work++;
      if (a.ms) { d.timed++; d.ms += a.ms; }
      if (a.heard) d.heard[a.heard] = (d.heard[a.heard] || 0) + 1;
      if (a.prev) {
        const p = d.after[a.prev] || (d.after[a.prev] = { total: 0, work: 0 });
        p.total++;
        if (missed) p.work++;
        const cell = this.data.runs[isDiatonic(a.degree) ? 'diatonic' : 'chromatic'][Math.min(a.run || 0, 2)];
        cell.total++;
        if (!missed) cell.clean++;
      }
    }
    if (save) this.save();
  }

  save() {
    this.store.set(JSON.stringify(this.data));
  }

  clear() {
    this.data = empty();
    this.save();
  }

  get answers() {
    return Object.values(this.data.modes).reduce((n, m) => n + m.answers, 0);
  }

  // Per mode, 1 to 4 notes, diatonic after the rest: { notes, diatonic, answers, right, ms (the average time to answer,
  // of the answers that have one, or null), hints and refs (the average per answer) }.
  byMode() {
    return Object.entries(this.data.modes)
      .map(([id, m]) => ({ notes: parseInt(id, 10), diatonic: id.endsWith('d'), m }))
      .sort((a, b) => a.diatonic - b.diatonic || a.notes - b.notes)
      .map(({ notes, diatonic, m }) => ({ notes, diatonic, answers: m.answers, right: m.right,
        ms: m.timed ? m.ms / m.timed : null, hints: m.hints / m.answers, refs: m.refs / m.answers }));
  }

  // Per degree answered, in scale order (1, ♭2, 2 … 7): { degree, total, work, ms (the average time to answer, or
  // null), heardAs: [[degree, times], ...] most first, after: { degree, work, total } the note before it that goes
  // wrong most (at least 2 answers), or null }.
  practice() {
    return DEGREES.filter((degree) => this.data.degrees[degree]).map((degree) => {
      const d = this.data.degrees[degree];
      const after = Object.entries(d.after).map(([prev, p]) => ({ degree: prev, ...p }))
        .filter((p) => p.total >= 2 && p.work > 0)
        .sort((a, b) => b.work / b.total - a.work / a.total || b.work - a.work)[0] || null;
      return { degree, total: d.total, work: d.work, ms: d.timed ? d.ms / d.timed : null,
        heardAs: Object.entries(d.heard).sort((a, b) => b[1] - a[1]), after };
    });
  }

  afterChromatic() {
    return this.data.runs;
  }

  // The old log of every answer (before the totals), added in once and removed: what was played isn't lost.
  foldOldLog(oldLog) {
    let entries;
    try { entries = JSON.parse(oldLog.get()); } catch (e) { entries = null; }
    if (!Array.isArray(entries) || !entries.length) {
      if (entries) oldLog.remove();
      return;
    }
    let last = null;   // the single note before, in its run: { degree, run, session, values }
    entries.forEach((e) => {
      if (e.t && e.t < this.data.since) this.data.since = e.t;
      const single = e.notes === 1 && e.values && e.ref != null;
      const degree = single ? chromaticDegree(e.values[0] - e.ref) : null;
      // A run went on unless it started there (start; an older log: prev null), the reference came between (reset),
      // or another session began.
      const started = e.start || ('prev' in e && e.prev == null);
      const follows = single && last && !started && !e.reset && e.session === last.session;
      const prev = follows ? last.degree : null;
      const run = follows ? (isDiatonic(last.degree) ? 0 : last.run + 1) : 0;
      this.add({ notes: e.notes, diatonic: !!e.diatonic, right: !!e.right, helped: !!e.helped, ms: e.ms && e.ms <= AWAY ? e.ms : null,
        hints: e.hints || 0, refs: e.refs || 0, degree, prev, run, heard: single ? e.heard || null : null }, false);
      last = single ? { degree, run, session: e.session } : null;
    });
    this.save();
    oldLog.remove();
  }
}
