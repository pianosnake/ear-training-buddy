import Playable from './Playable.js';
import { Note } from './Note.js';
import { chordTypes, pickRandom } from './definitions.js';

export class DiatonicInterval extends Playable {
  constructor(type, notes) {
    super();

    this.type = type;
    this.notes = notes;
  }
  // What the question asks, for the stats: the interval.
  get key() {
    return this.type;
  }

  get name() {
    return `${this.type} (${this.notes[0].name} - ${this.notes[1].name})`;
  }
}

// Every interval (minor 2nd .. octave) as likely as any other: the interval first, then one of the ways to play it
// with two notes of the reference note's major scale, from an octave below the reference note to just under an
// octave above. (Picking two scale notes at random made some intervals nearly 3 times as likely as others.)
export function randomDiatonicInterval(referenceNote) {
  const ref = parseInt(referenceNote, 10);
  const scale = [];
  for (const octave of [-12, 0]) chordTypes.diatonic[1].forEach((d) => scale.push(ref + octave + d.def[0]));

  const byType = new Map();   // interval type -> [low, high] pairs
  scale.forEach((low) => scale.forEach((high) => {
    const def = chordTypes.chromatic[2].find((c) => c.def[1] === high - low);
    if (!def) return;
    if (!byType.has(def.type)) byType.set(def.type, []);
    byType.get(def.type).push([low, high]);
  }));

  const type = pickRandom([...byType.keys()]);
  const [low, high] = pickRandom(byType.get(type));
  const name = (v) => new Note(v, degreeName(v - ref));
  return new DiatonicInterval(type, [name(low), name(high)]);
}

// Do .. Ti for a distance from the reference note (in any octave): the same names randomDiatonicNote gives.
function degreeName(distance) {
  const d = chordTypes.diatonic[1].find((x) => x.def[0] === ((distance % 12) + 12) % 12);
  return d ? d.type : undefined;
}
