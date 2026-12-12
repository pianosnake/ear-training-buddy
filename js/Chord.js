import Playable, { SPRITE } from './Playable.js';
import { Note } from './Note.js';
import { chordTypes, pickRandom } from './definitions.js';

const voicings = [-12, 0, 0, -12];  //play the root and 7th an octave below to get a fuller piano sound

export class Chord extends Playable {
  constructor(referenceNoteValue, type, notes, voiced) {
    super();

    this.notes = notes.map((distanceFromRoot, index) => {
      const voicedOffset = (voiced && notes.length > 2) ? voicings[index] : 0; //don't voice intervals
      return new Note(referenceNoteValue + distanceFromRoot + voicedOffset);
    });
    this.type = type;
  }

  // What the question asks, for the stats: the interval or chord type, not the root.
  get key() {
    return this.type;
  }

  get name() {
    if (this.notes.length === 2) {
      return `${this.type} (${this.notes[0].name} - ${this.notes[1].name})`;
    } else {
      return this.notes[0].name + ' ' + this.type;
    }
  }
}

export function randomChord(bottomNote, chordSpan, noteCount, voiced) {
  const root = bottomNote + Math.floor(Math.random() * chordSpan);
  const chord = pickRandom(chordTypes['chromatic'][noteCount]);

  return new Chord(root, chord.type, chord.def, voiced);
}

export function randomPivotChord(pivotNoteValue, noteCount, voiced) {
  const chord = pickRandom(chordTypes['chromatic'][noteCount]);
  const pivotOffset = pickRandom(chord.def);
  const root = pivotNoteValue + chord.def[0] - pivotOffset;
  const result = new Chord(root, chord.type, chord.def, voiced);

  // Open voicing drops the root and 7th an octave: when that's the pivot (the reference note), the whole chord goes up
  // an octave, so the reference note sounds at its own pitch and the voicing keeps its shape.
  if (result.notes.some((n) => n.value === pivotNoteValue)) return result;
  return new Chord(root + 12, chord.type, chord.def, voiced);
}

export function randomDiatonicChord(referenceNoteValue, noteCount, voiced) {
  const octaveOffset = Math.round(Math.random()) * 12; //randomly lower by 1 octave
  const chord = pickRandom(chordTypes['diatonic'][noteCount]);

  return new Chord(referenceNoteValue - octaveOffset, chord.type, chord.def, voiced);
}

// Chords one after another, `gap` seconds apart, legato: each held a little into the next; the last one rings out.
// Played softly (velocity 70): it's there to set the key, and with the overlap up to 8 notes sound at once.
export class Progression extends Playable {
  constructor(name, chords, gap = 0.45) {
    super();
    this.name = name;
    this.chords = chords;
    this.gap = gap;
    this.notes = chords.flatMap((chord) => chord.notes);
  }

  timing() {
    const last = this.chords.length - 1;
    return this.chords.flatMap((chord, k) => chord.notes.map((note) => (
      { note, at: k * this.gap, length: k === last ? SPRITE.length : this.gap * 1.15, velocity: 70 })));
  }
}

// I - IV - V - I in the major key of the reference note, to hear the key before a question. Close voicings around the
// reference note, as a pianist would play them (IV in second inversion, V in first), each over its root in the bass.
const CADENCE = [
  { type: 'I', def: [-12, 0, 4, 7] },
  { type: 'IV', def: [-7, 0, 5, 9] },
  { type: 'V', def: [-5, -1, 2, 7] },
  { type: 'I', def: [-12, 0, 4, 7] },
];

export function referenceCadence(referenceNoteValue) {
  const chords = CADENCE.map((c) => new Chord(referenceNoteValue, c.type, c.def));
  return new Progression('I – IV – V – I', chords);
}
