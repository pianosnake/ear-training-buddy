// Notes, chords and intervals get play() and stop() by extending Playable: anything with a `notes` array of Notes.
//
// The piano is one sprite file (sounds/piano.mp3, made by tools/build-sprite.js), like an SF2's sample data: one
// recording every SPRITE.step semitones, each in a slot of SPRITE.slot seconds. A note plays the slot of its nearest
// recording, re-pitched by at most a semitone (playbackRate), as an SF2 maps a key range onto a sample's root key.
//
// The audio graph: sprite source -> note gain -> master gain -> compressor -> speakers.
//   - Each note's own gain fades it out, which is heard when the notes are played one by one at a slower speed.
//   - The master gain stops whatever is playing (stop()).
//   - The compressor keeps several notes at once from clipping.
// The AudioContext is made on the first play(), which is always from a click or a key: browsers start a context made
// before any gesture suspended, and Node (the tests) has none. Nothing here touches `window` until then.

export const SPRITE = {
  file: './sounds/piano.mp3',
  lowest: 36,     // C2 .. G♯6: every note a question can ask for
  highest: 92,
  step: 3,        // a recording every 3 semitones, each played up to a semitone up or down
  slot: 2.8,      // seconds per recording in the file
  lead: 0.03,     // silence before each recording's attack
  length: 2.5,    // seconds a note plays (the file fades each one out by then)
};
const FIRST_ROOT = SPRITE.lowest + 1;   // the lowest recording; it also plays the semitone below it

// The recordings in the sprite, low to high: 37, 40, .. 91.
export const SPRITE_ROOTS = [];
for (let v = FIRST_ROOT; v - 1 <= SPRITE.highest; v += SPRITE.step) SPRITE_ROOTS.push(v);

// Where a note is in the sprite: its recording's start (seconds) and the re-pitch (semitones, -1..1).
export function spriteSlot(value) {
  const k = Math.max(0, Math.min(SPRITE_ROOTS.length - 1, Math.round((value - FIRST_ROOT) / SPRITE.step)));
  // Start a little before the attack: some browsers keep the mp3 encoder's first ~25 ms, which only adds silence.
  return { offset: k * SPRITE.slot + SPRITE.lead - 0.02, semitones: value - SPRITE_ROOTS[k] };
}

let audio = null;
let bytes = null;    // Promise of the sprite file, fetched before the first play when preload() is called
let decoded = null;  // Promise of the decoded sprite

// Fetch the sprite early (the page calls this at start), so the first question doesn't wait for the download.
// Decoding needs the AudioContext, so it waits for the first play.
export function preload() {
  if (!bytes) {
    bytes = fetch(SPRITE.file).then((res) => {
      if (!res.ok) throw new Error(`${SPRITE.file}: ${res.status}`);
      return res.arrayBuffer();
    });
    bytes.catch(() => { bytes = null; });   // try again on the first play
  }
  return bytes;
}

function context() {
  if (!audio) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const compressor = ctx.createDynamicsCompressor();
    compressor.attack.setValueAtTime(0.03, ctx.currentTime);
    compressor.connect(ctx.destination);
    const master = ctx.createGain();
    master.connect(compressor);
    audio = { ctx, master };
  }
  // iOS suspends the context until a gesture, and after the page was in the background.
  if (audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio;
}

function sprite(ctx) {
  if (!decoded) {
    decoded = preload().then((data) => ctx.decodeAudioData(data));
    decoded.catch(() => { decoded = null; });   // try again next time
  }
  return decoded;
}

export default class Playable {
  // noteDistance: seconds between the notes, low to high; 0 or none plays them together.
  play(noteDistance = 0) {
    const { ctx, master } = context();
    master.gain.setValueAtTime(1, ctx.currentTime);

    const notes = [...this.notes].sort((a, b) => a.value - b.value);   // voiced or inverted chords: low to high
    return sprite(ctx).then((buffer) => {
      const now = ctx.currentTime;
      notes.forEach((note, index) => {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const at = now + index * noteDistance;
        source.buffer = buffer;
        source.playbackRate.value = Math.pow(2, note.sample.semitones / 12);
        source.connect(gain);
        gain.connect(master);
        gain.gain.setTargetAtTime(0, at, 0.5);   // fade out
        source.start(at, note.sample.offset);
        source.stop(at + SPRITE.length);         // before the next recording in the sprite
      });
    });
  }

  stop() {
    if (audio) audio.master.gain.setValueAtTime(0, audio.ctx.currentTime);
  }
}
