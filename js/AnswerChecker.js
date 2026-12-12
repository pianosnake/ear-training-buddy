// Checks the notes played on a MIDI keyboard against the question: right when every note of the question has been
// played, in any octave and in any order (together, or one at a time), with no wrong note between. A wrong note says
// so once; the next try starts when every key is up. No DOM: tested in Node.
const pc = (v) => ((v % 12) + 12) % 12;

export default class AnswerChecker {
  constructor() {
    this.target = null;      // the question's pitch classes, or null when there's nothing to check
    this.held = new Set();   // keys down now
    this.tried = new Set();  // pitch classes played in this try
    this.wrong = false;      // a wrong note was played: waiting for every key to be up
  }

  // The question's note values, or null to stop checking (no question, or its answer was shown).
  setQuestion(values) {
    this.target = values ? new Set(values.map(pc)) : null;
    this.tried.clear();
    this.wrong = false;
  }

  // 'right' (and checking stops), 'wrong', or null: nothing to say yet.
  noteOn(value) {
    this.held.add(value);
    if (!this.target || this.wrong) return null;
    const p = pc(value);
    if (!this.target.has(p)) {
      this.wrong = true;
      return 'wrong';
    }
    this.tried.add(p);
    if (this.tried.size < this.target.size) return null;
    this.setQuestion(null);
    return 'right';
  }

  noteOff(value) {
    this.held.delete(value);
    if (this.held.size === 0 && this.wrong) {
      this.tried.clear();
      this.wrong = false;
    }
  }
}
