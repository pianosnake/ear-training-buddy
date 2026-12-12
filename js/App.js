// The page's DOM wiring. Note, Chord, DiatonicInterval and definitions have no DOM and are tested in Node.
import { Note, randomNote, randomDiatonicNote } from './Note.js';
import { randomChord, randomPivotChord, randomDiatonicChord, referenceCadence } from './Chord.js';
import { randomDiatonicInterval } from './DiatonicInterval.js';
import { drawDifferent, chromaticDegree } from './definitions.js';
import KeyboardShortcut from './KeyboardShortcut.js';
import AnswerChecker from './AnswerChecker.js';
import Menu from './Menu.js';
import Streak from './Streak.js';
import AnswerLog, { ANSWERS, BEST, localStore } from './AnswerLog.js';

const BOTTOM_NOTE = 57;   // C4 = 60
const SPAN = 12;          // one octave: every note (and chord root) as likely as any other
const OPTIONS = 'ear-training-options';   // localStorage: the options, kept across reloads
const CHECKBOXES = ['diatonicChk', 'pivotChk', 'voicedChk', 'cadenceChk'];
const NEXT_AFTER_VERDICT = 600;   // ms from "Got it? Yes / No" to the next question
const NEXT_AFTER_RIGHT = 1500;   // ms from a right MIDI answer to the next question: time to hear your own notes

export default class App {
  constructor(els) {
    this.els = els;
    this.question = null;
    this.answered = true;
    this.hintSpeed = 0;
    // The options as the page shows them: they're read from the page, never kept apart from it. The ones saved on the
    // last visit are put back first.
    this.restoreOptions();
    this.noteCount = [1, 2, 3, 4].find((n) => els[`note${n}Radio`].checked) || 1;
    this.changeReference();
    this.checker = new AnswerChecker();
    this.streak = new Streak(localStore(BEST));
    this.showStreak();
    this.log = new AnswerLog(localStore(ANSWERS));
    // Earlier versions' stats, replaced by the answer log.
    try { ['ear-training-stats', 'ear-training-notes'].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* none */ }
    // What came before the question (AnswerLog): the last answer in this run, and whether the reference was played
    // since. A new number of notes, diatonic or pivot, or reference note starts a new run.
    this.last = null;
    this.refSinceLast = false;
    this.session = Date.now();
    this.refHeard = false;   // the reference heard yet this session (in this key): the first time is to get your bearings
    this.pausedAt = null;    // when the menu opened, while it's open (pauseTimer)
    els.seeStatsBtn.addEventListener('click', () => { window.location.href = 'stats.html'; });
    els.clearStatsBtn.addEventListener('click', () => this.clearStats());
    this.menu = new Menu(els, (value, on) => this.midiNote(value, on), (open) => this.pauseTimer(open));

    els.playBtn.addEventListener('click', () => this.playQuestion());
    els.hintBtn.addEventListener('click', () => this.hint());
    els.referenceBtn.addEventListener('click', () => this.playReference());
    els.refNoteSelect.addEventListener('change', () => this.changeReference());
    els.refNoteSelect.addEventListener('click', (e) => e.stopPropagation());
    els.answerBtn.addEventListener('click', () => this.showAnswer());
    // The answer's card plays it again (not the wrong-note card), and the next question waits for you.
    els.answerDiv.addEventListener('click', (e) => {
      if (!e.target.closest('.msg.answer, .msg.right')) return;
      this.cancelNext();
      this.repeat();
    });
    // Buttons, not keys: let go of their focus, so SPACE (Answer) works next and doesn't press them again.
    els.yesBtn.addEventListener('click', (e) => { e.currentTarget.blur(); this.verdict(true); });
    els.noBtn.addEventListener('click', (e) => { e.currentTarget.blur(); this.verdict(false); });

    [1, 2, 3, 4].forEach((n) => els[`note${n}Radio`].addEventListener('click', () => this.setNoteCount(n)));

    els.pivotChk.addEventListener('change', () => this.setPivot());
    els.voicedChk.addEventListener('change', () => this.reset());
    els.diatonicChk.addEventListener('change', () => this.setDiatonic());
    els.cadenceChk.addEventListener('change', () => this.saveOptions());

    new KeyboardShortcut('r', () => this.playQuestion());
    new KeyboardShortcut('a', () => this.playReference());
    new KeyboardShortcut('h', () => this.hint());
    new KeyboardShortcut(' ', () => this.showAnswer());
    new KeyboardShortcut('y', () => { if (!els.verdictDiv.hidden) this.verdict(true); });
    new KeyboardShortcut('n', () => { if (!els.verdictDiv.hidden) this.verdict(false); });

    // What to do, until the first question.
    this.showMsg('Tap New Question and name what you hear, then Show Answer to check. Try questions with 1, 2, 3 or 4 notes. Use a MIDI keyboard for faster input.');
  }

  // A message under the buttons. kind: 'answer' (the answer, on a card), 'right' or 'wrong' (a MIDI answer: a green or
  // red card), or nothing (a plain note, such as "Play something first"). degree: a single note's scale degree from
  // the reference, shown smaller after it.
  showMsg(msg, kind = '', degree = null) {
    const div = this.els.answerDiv;
    if (!msg) { div.replaceChildren(); return; }
    const span = document.createElement('span');
    span.className = kind ? `msg ${kind}` : 'msg';
    span.textContent = msg;
    if (degree) {
      const deg = document.createElement('span');
      deg.className = 'msg-degree';
      deg.textContent = `(${degree})`;
      span.append(deg);
    }
    div.replaceChildren(span);
  }

  // The reference note, or with "Reference plays cadence" ticked, I–IV–V–I in its key.
  playReference() {
    this.cancelNext();
    // During a question (before its verdict): it was needed, unless it's the first time this session (in this key):
    // that's getting your bearings. Between questions: it puts the ear back in the key.
    if (this.question && !this.streak.scored) {
      if (this.refHeard) this.helped = true;
      if (!this.committedAt) this.refs++;
    } else {
      this.refSinceLast = true;
    }
    this.refHeard = true;
    this.referenceNote.stop();
    (this.els.cadenceChk.checked ? referenceCadence(this.referenceNote.value) : this.referenceNote).play();
  }

  changeReference() {
    this.last = null;         // another key: what came before doesn't count,
    this.refHeard = false;    // and the first reference in it is to get your bearings
    this.referenceNote = new Note(this.els.refNoteSelect.value);
    this.els.refNoteLabel.textContent = this.referenceNote.name;
    this.saveOptions();
  }

  // The ticks, the number of notes and the reference note, as the page shows them now.
  saveOptions() {
    const options = { notes: this.noteCount, reference: this.els.refNoteSelect.value };
    CHECKBOXES.forEach((id) => { options[id] = this.els[id].checked; });
    try { localStorage.setItem(OPTIONS, JSON.stringify(options)); } catch (e) { /* private mode: not kept */ }
  }

  restoreOptions() {
    let options;
    try { options = JSON.parse(localStorage.getItem(OPTIONS)); } catch (e) { options = null; }
    if (!options) return;
    CHECKBOXES.forEach((id) => { if (typeof options[id] === 'boolean') this.els[id].checked = options[id]; });
    const radio = this.els[`note${options.notes}Radio`];
    if (radio) radio.checked = true;
    if ([...this.els.refNoteSelect.options].some((o) => o.value === options.reference)) {
      this.els.refNoteSelect.value = options.reference;
    }
  }

  newQuestion() {
    const ref = this.referenceNote.value;
    if (this.noteCount === 1) {
      return this.diatonic ? randomDiatonicNote(ref) : randomNote(BOTTOM_NOTE, SPAN);
    }
    if (this.diatonic) {
      return this.noteCount === 2 ? randomDiatonicInterval(ref) : randomDiatonicChord(ref, this.noteCount, this.voiced);
    }
    if (this.pivot) return randomPivotChord(ref, this.noteCount, this.voiced);
    return randomChord(BOTTOM_NOTE, SPAN, this.noteCount, this.voiced);
  }

  playQuestion() {
    this.cancelNext();
    if (!this.answered) {
      if (!this.committedAt) this.repeats++;
      this.repeat();
      return;
    }
    // Moving on without saying whether you got it counts as a no: the streak is for answers you commit to.
    if (!this.els.verdictDiv.hidden) {
      this.els.verdictDiv.hidden = true;
      this.score(false, 'skip');
    }
    this.answered = false;
    this.referenceNote.stop();
    // Never the same answer twice in a row.
    this.question = drawDifferent(() => this.newQuestion(), this.question && this.question.name);
    this.checker.setQuestion(this.question.notes.map((n) => n.value));
    this.streak.newQuestion();
    this.questionRef = this.referenceNote.value;
    this.before = { last: this.last, reset: this.refSinceLast };
    this.refSinceLast = false;
    this.helped = false;
    this.heard = null;
    // How long to answer: from the question to the first key on the MIDI keyboard, or to Answer (the Yes / No after
    // it comes once the answer has been heard: not counted). And how often it was played again before that.
    this.playedAt = Date.now();
    this.askedAt = this.playedAt;   // stays put (playedAt moves on by the menu's time): the menu spans count from here
    this.menuSpans = [];
    if (this.pausedAt != null) {    // asked with the menu open: the clock starts when it closes
      this.pausedAt = this.playedAt;
      this.menuSpans.push([0, null]);
    }
    this.committedAt = null;
    this.repeats = 0;
    this.hints = 0;
    this.refs = 0;
    this.question.play();
    this.showMsg('');
    this.els.playBtnLabel.textContent = 'Repeat Question';
  }

  repeat(noteDistance) {
    if (!this.question) {
      this.showMsg('Play something first');
      return;
    }
    this.question.play(noteDistance);
  }

  // A note played on the MIDI input: right shows the answer (not played again: you just played it, and hearing both
  // doubles it), then plays a new question shortly after (unless a button or key comes first).
  midiNote(value, on) {
    if (!on) {
      this.checker.noteOff(value);
      return;
    }
    if (this.question && !this.streak.scored) this.commit();
    const result = this.checker.noteOn(value);
    if (result === 'wrong') {
      this.showMsg('✗ Not quite, try again', 'wrong');
      if (!this.streak.scored) this.heard = chromaticDegree(value - this.questionRef);   // what it sounded like
      this.score(false, 'midi');   // the first try counts
    }
    if (result === 'right') {
      this.score(true, 'midi');
      this.showAnswer('✓ ');
      this.nextTimer = setTimeout(() => this.playQuestion(), NEXT_AFTER_RIGHT);
    }
  }

  // Each hint plays the notes one by one, slower each time; after the fourth it starts again from the first speed.
  cancelNext() {
    clearTimeout(this.nextTimer);
    this.nextTimer = null;
  }

  hint() {
    this.cancelNext();
    if (this.question && !this.committedAt) this.hints++;
    this.hintSpeed++;
    this.repeat(this.hintSpeed * 0.15);
    if (this.hintSpeed > 3) this.hintSpeed = 0;
  }

  // The answer, shown without playing it again: tap its card for that.
  showAnswer(prefix = '') {
    if (!this.question) {
      this.showMsg('Play something first');
      return;
    }
    this.commit();
    this.checker.setQuestion(null);
    const notes = this.question.notes;
    const degree = notes.length === 1 ? chromaticDegree(notes[0].value - this.questionRef) : null;
    this.showMsg(prefix + this.question.name, prefix ? 'right' : 'answer', degree);
    this.reset();
    // Not answered on the keyboard yet: say whether you got it.
    if (!this.streak.scored) this.els.verdictDiv.hidden = false;
  }

  // The time to answer ends here (the first MIDI key, or Answer), or where it stood when the menu opened.
  commit() {
    if (this.committedAt) return;
    this.committedAt = this.pausedAt ?? Date.now();
    this.closeMenuSpan();   // answered with the menu open: its span ends here
  }

  closeMenuSpan() {
    const last = this.menuSpans && this.menuSpans[this.menuSpans.length - 1];
    if (last && last[1] == null) last[1] = Date.now() - this.askedAt;
  }

  // The menu open: the time to answer stands still (opening it is not thinking about the question). On closing, the
  // question's start moves on by the time it was open.
  pauseTimer(paused) {
    const asking = this.question && !this.committedAt && !this.streak.scored;
    if (paused) {
      if (this.pausedAt != null) return;
      this.pausedAt = Date.now();
      if (asking) this.menuSpans.push([this.pausedAt - this.askedAt, null]);
      return;
    }
    if (this.pausedAt == null) return;
    if (asking) {
      this.playedAt += Date.now() - this.pausedAt;
      this.closeMenuSpan();
    }
    this.pausedAt = null;
  }

  // "Did you get it right?": yes keeps the streak going, no ends it; either way the next question follows.
  verdict(right) {
    this.els.verdictDiv.hidden = true;
    this.score(right, 'self');
    this.nextTimer = setTimeout(() => this.playQuestion(), NEXT_AFTER_VERDICT);
  }

  // The question's first verdict counts, for the streak and the answer log.
  score(right, via) {
    if (!this.streak.score(right)) return;
    const q = this.question, ref = this.questionRef;
    const values = q.notes.map((n) => n.value).sort((a, b) => a - b);
    const single = values.length === 1;
    const key = single && !q.type ? chromaticDegree(values[0] - ref) : q.key;
    const last = this.before.last;
    this.log.add({
      session: this.session, t: Date.now(),
      notes: values.length, diatonic: this.diatonic, pivot: this.pivot, voiced: this.voiced,
      cadence: this.els.cadenceChk.checked,
      ref, values, name: q.name, key, degree: single ? chromaticDegree(values[0] - ref) : null,
      start: !last,
      reset: this.before.reset, helped: !!this.helped, right, via, heard: this.heard,
      ms: this.committedAt ? this.committedAt - this.playedAt : null, repeats: this.repeats, hints: this.hints, refs: this.refs,
      menu: this.menuSpans.length ? this.menuSpans : null,
    });
    this.last = { key, values };
    this.showStreak();
  }

  // Two taps (within 3 s) to clear the answers and the best streak: one by accident doesn't lose them. (Not confirm():
  // some Web MIDI apps don't show it.)
  clearStats() {
    const btn = this.els.clearStatsBtn;
    if (!this.clearArmed) {
      this.clearArmed = setTimeout(() => { this.clearArmed = null; btn.textContent = 'Clear Stats'; }, 3000);
      btn.textContent = 'Tap again to clear';
      return;
    }
    clearTimeout(this.clearArmed);
    this.clearArmed = null;
    this.log.clear();
    this.streak.clear();
    this.showStreak();
    btn.textContent = 'Cleared';
    setTimeout(() => { btn.textContent = 'Clear Stats'; }, 2000);
  }

  showStreak() {
    this.els.streakDiv.textContent = `Streak ${this.streak.count} · Best ${this.streak.best}`;
  }

  setNoteCount(n) {
    this.noteCount = n;
    this.last = null;
    this.reset();
  }

  get diatonic() { return this.els.diatonicChk.checked; }
  get pivot() { return this.els.pivotChk.checked; }
  get voiced() { return this.els.voicedChk.checked; }

  // Diatonic and pivot don't go together: ticking one unticks the other.
  setPivot() {
    this.last = null;
    if (this.pivot) this.els.diatonicChk.checked = false;
    this.reset();
  }

  setDiatonic() {
    this.last = null;
    if (this.diatonic) this.els.pivotChk.checked = false;
    this.reset();
  }

  // After any change of options (and an answer): a new question next, and the options saved.
  reset() {
    this.cancelNext();
    this.els.verdictDiv.hidden = true;
    this.els.playBtnLabel.textContent = 'New Question';
    this.hintSpeed = 0;
    this.answered = true;
    this.saveOptions();
  }
}
