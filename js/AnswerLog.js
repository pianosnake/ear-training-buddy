// Every answer committed to (the first verdict on a question: Got it? Yes / No, the MIDI keyboard's first try, or
// moving on without saying), with what was asked and what came around it, to look into later (stats.html,
// tools/analyze-notes.js). Kept across visits through `store`, the last MAX (5,000). Each entry:
//   session   when the page was opened (ms); t when the verdict came (ms)
//   notes     how many notes (1-4); diatonic, pivot, voiced, cadence: the options then
//   ref       the reference note (MIDI number); values the question's notes, low to high (MIDI numbers)
//   name      the answer as shown ("C Major", "Fifth (C - G)", "E / Mi")
//   key       what was asked, without the root: the interval or chord type ("Major (I)", "Tritone"), the solfège in
//             diatonic mode ("Mi"), else a single note's degree from the reference ("♭3")
//   degree    a single note's degree from the reference ("♭3"), in either mode; null for more notes
//   start     the first answer of a run: the answers one after another in one session, with the same number of
//             notes, diatonic and pivot options and reference note. The answer before any other is the entry before it
//   reset     the reference was played between the previous question and this one (the ear put back in the key)
//   helped    the reference was played during this question (not the first time this session in this key)
//   right     the verdict; via how: 'midi' (the keyboard), 'self' (Got it? Yes / No), 'skip' (moved on: a no)
//   heard     on the MIDI keyboard, the first wrong note played, as a degree from the reference; else null
//   ms        how long to answer: from the question to the first MIDI key, or to Answer; null when neither came
//             (the time the menu was open left out)
//   repeats   how often Repeat Question played it again before that; hints how often Hint did; refs how often the
//             reference was played (every time, the first of the session too)
//   menu      each time the menu was open before that, [opened, closed] in ms from when the question was first
//             played (closed: when it closed, or the answer came with it open); null when it wasn't opened
// Fields that are null, false or 0 are left out (most are, most of the time): a missing field means one of those.
// No DOM: tested in Node.
const MAX = 5000;   // about 1.5 MB as JSON: well inside localStorage's 5 MB or so, written whole on each answer

// localStorage: the log, and the best streak (Streak), shared by the app (index.html) and stats.html.
export const ANSWERS = 'ear-training-answers';
export const BEST = 'ear-training-best';

// A localStorage key as a store for AnswerLog or Streak (nothing kept in private mode).
export const localStore = (key) => ({
  get: () => { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set: (value) => { try { localStorage.setItem(key, value); } catch (e) { /* private mode: not kept */ } },
});

// The entry without its null, false and 0 fields. Saved before `start`, an entry had what came before it (prev,
// prevValues): no prev was the start of a run.
export function compact(entry) {
  const e = { ...entry };
  if ('prev' in e || 'prevValues' in e) {
    if (e.prev == null) e.start = true;
    delete e.prev;
    delete e.prevValues;
  }
  return Object.fromEntries(Object.entries(e).filter(([, v]) => v !== null && v !== undefined && v !== false && v !== 0));
}

export default class AnswerLog {
  // store: { get() -> the saved JSON, or nothing; set(json) }. max: the most entries kept (the oldest go).
  constructor(store, max = MAX) {
    this.store = store;
    this.max = max;
    try { this.entries = JSON.parse(store.get()) || []; } catch (e) { this.entries = []; }
    if (!Array.isArray(this.entries)) this.entries = [];
    this.entries = this.entries.map(compact);   // saved before fields were left out: smaller from the next answer
  }

  add(entry) {
    this.entries.push(compact(entry));
    if (this.entries.length > this.max) this.entries.splice(0, this.entries.length - this.max);
    this.store.set(JSON.stringify(this.entries));
  }

  clear() {
    this.entries = [];
    this.store.set('[]');
  }

  // Per mode, 1 to 4 notes, diatonic after the rest: { notes, diatonic, answers, right, ms (the average time to answer,
  // of the answers that have one, or null), hints and refs (the average per answer) }.
  byMode() {
    const modes = new Map();
    this.entries.forEach((e) => {
      const id = `${e.notes}${e.diatonic ? 'd' : ''}`;
      const m = modes.get(id) || { notes: e.notes, diatonic: !!e.diatonic, answers: 0, right: 0, timed: 0, ms: 0, hints: 0, refs: 0 };
      m.answers++;
      if (e.right) m.right++;
      if (e.ms) { m.timed++; m.ms += e.ms; }
      m.hints += e.hints || 0;
      m.refs += e.refs || 0;
      modes.set(id, m);
    });
    return [...modes.values()]
      .sort((a, b) => a.diatonic - b.diatonic || a.notes - b.notes)
      .map(({ timed, ms, hints, refs, ...m }) => ({ ...m, ms: timed ? ms / timed : null, hints: hints / m.answers, refs: refs / m.answers }));
  }
}
