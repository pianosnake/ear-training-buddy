// The streak: questions answered right in a row, and the best one (kept across visits through `store`).
// Each question counts once, by the first verdict on it: "Did you get it right?" after Answer, or the MIDI keyboard
// (right, or a wrong note). No DOM: tested in Node.
export default class Streak {
  // store: { get() -> the best so far, or nothing; set(best) }.
  constructor(store) {
    this.store = store;
    this.count = 0;
    this.best = Number(store.get()) || 0;
    this.scored = true;   // nothing to count until a question is played
  }

  // Back to nothing: the streak and the best.
  clear() {
    this.count = 0;
    this.best = 0;
    this.store.set(0);
  }

  newQuestion() {
    this.scored = false;
  }

  // True when this counted (the question's first verdict).
  score(right) {
    if (this.scored) return false;
    this.scored = true;
    if (!right) {
      this.count = 0;
      return true;
    }
    this.count++;
    if (this.count > this.best) {
      this.best = this.count;
      this.store.set(this.best);
    }
    return true;
  }
}
