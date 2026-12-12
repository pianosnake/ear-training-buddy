import Playable, { spriteSlot } from './Playable.js';
import { chordTypes, pickRandom } from './definitions.js';

// The sample files are named with flats; the page shows sharps.
const fileNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

// The original recording of a note, which tools/build-sprite.js puts into the sprite (the page plays the sprite):
// 69 => ./sounds/A4-97-127.mp3 (C4 = 60)
export function sampleFile(value) {
  const octave = Math.floor(value / 12) - 1;
  return `./sounds/${fileNames[value % 12]}${octave}-97-127.mp3`;
}

export class Note extends Playable {
  constructor(value, type) {
    super();
    this.value = parseInt(value, 10);
    this.sample = spriteSlot(this.value);   // where in the sprite, and how far to re-pitch it
    this.name = names[this.value % 12];
    if (type) this.name += ' / ' + type;
    this.type = type;
    this.notes = [this];
  }

  // What the question asks, for the stats: the degree (Mi) in diatonic mode, else the note's name.
  get key() {
    return this.type || this.name;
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
