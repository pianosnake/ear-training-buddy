import Playable from './Playable.js';
import { chordTypes, pickRandom } from './definitions.js';

// The sample files are named with flats; the page shows sharps.
const fileNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

// 69 => ./sounds/A4-97-127.mp3 (C4 = 60)
export function sampleFile(value) {
  const octave = Math.floor(value / 12) - 1;
  return `./sounds/${fileNames[value % 12]}${octave}-97-127.mp3`;
}

export class Note extends Playable {
  constructor(value, type) {
    super();
    this.value = parseInt(value, 10);
    this.file = sampleFile(this.value);
    this.name = names[this.value % 12];
    if (type) this.name += ' / ' + type;
    this.notes = [this];
  }
}

export function randomNote(bottomNote, span) {
  return new Note(bottomNote + Math.floor(Math.random() * span));
}

export function randomDiatonicNote(referenceValue) {
  const octaveOffset = Math.round(Math.random()) * 12;   // an octave lower half the time
  const degree = pickRandom(chordTypes.diatonic[1]);
  return new Note(referenceValue + degree.def[0] - octaveOffset, degree.type);
}
