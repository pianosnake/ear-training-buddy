// The page's DOM wiring. Note, Chord, DiatonicInterval and definitions have no DOM and are tested in Node.
import { Note, randomNote, randomDiatonicNote } from './Note.js';
import { randomChord, randomPivotChord, randomDiatonicChord } from './Chord.js';
import { randomDiatonicInterval } from './DiatonicInterval.js';
import KeyboardShortcut from './KeyboardShortcut.js';

const BOTTOM_NOTE = 57;   // C4 = 60
const SPAN = 15;          // one octave = 12

// The version at the bottom of the page: on the site the build writes it in (__APP_VERSION__); the unbuilt page has none.
/* global __APP_VERSION__ */
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : null;

export default class App {
  constructor(els) {
    this.els = els;
    this.question = null;
    this.answered = true;
    this.noteCount = 1;
    this.hintSpeed = 0;
    this.pivot = false;
    this.voiced = false;
    this.diatonic = false;
    this.referenceNote = new Note(els.refNoteSelect.value);

    els.playBtn.addEventListener('click', () => this.playQuestion());
    els.hintBtn.addEventListener('click', () => this.hint());
    els.referenceBtn.addEventListener('click', () => this.playReference());
    els.refNoteSelect.addEventListener('change', () => this.changeReference());
    els.refNoteSelect.addEventListener('click', (e) => e.stopPropagation());
    els.answerBtn.addEventListener('click', () => this.showAnswer());

    [1, 2, 3, 4].forEach((n) => els[`note${n}Radio`].addEventListener('click', () => this.setNoteCount(n)));

    els.pivotChk.addEventListener('click', () => this.setPivot());
    els.voicedChk.addEventListener('click', () => this.setVoiced());
    els.diatonicChk.addEventListener('click', () => this.setDiatonic());

    new KeyboardShortcut('r', () => this.playQuestion());
    new KeyboardShortcut('a', () => this.playReference());
    new KeyboardShortcut('h', () => this.hint());
    new KeyboardShortcut(' ', () => this.showAnswer());

    if (APP_VERSION) {
      els.appVersion.textContent = 'v' + APP_VERSION;
      els.appVersion.hidden = false;
    }
  }

  showMsg(msg) {
    this.els.answerDiv.textContent = msg;
  }

  playReference() {
    this.referenceNote.play();
  }

  changeReference() {
    this.referenceNote = new Note(this.els.refNoteSelect.value);
    this.els.refNoteLabel.textContent = this.referenceNote.name;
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
    if (!this.answered) {
      this.repeat();
      return;
    }
    this.answered = false;
    this.referenceNote.stop();
    this.question = this.newQuestion();
    this.question.play();
    this.showMsg('');
    this.els.playBtnLabel.textContent = 'Repeat';
  }

  repeat(noteDistance) {
    if (!this.question) {
      this.showMsg('Play something first');
      return;
    }
    this.question.play(noteDistance);
  }

  // Each hint plays the notes one by one, slower each time; after the fourth it starts again from the first speed.
  hint() {
    this.hintSpeed++;
    this.repeat(this.hintSpeed * 0.15);
    if (this.hintSpeed > 3) this.hintSpeed = 0;
  }

  showAnswer() {
    if (!this.question) {
      this.showMsg('Play something first');
      return;
    }
    this.repeat();
    this.showMsg(this.question.name);
    this.reset();
  }

  setNoteCount(n) {
    this.noteCount = n;
    this.reset();
  }

  setPivot() {
    this.pivot = !this.pivot;
    this.diatonic = false;
    this.els.diatonicChk.checked = false;
    this.reset();
  }

  setVoiced() {
    this.voiced = !this.voiced;
    this.reset();
  }

  setDiatonic() {
    this.diatonic = !this.diatonic;
    this.pivot = false;
    this.els.pivotChk.checked = false;
    this.reset();
  }

  reset() {
    this.els.playBtnLabel.textContent = 'New Question';
    this.hintSpeed = 0;
    this.answered = true;
  }
}
