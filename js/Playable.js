// Notes, chords and intervals get play() and stop() by extending Playable: anything with a `notes` array of Notes.
//
// The audio graph: note buffer source -> note gain -> master gain -> compressor -> speakers.
//   - Each note's own gain fades it out, which is heard when the notes are played one by one at a slower speed.
//   - The master gain stops whatever is playing (stop()).
//   - The compressor keeps several notes at once from clipping.
// The AudioContext is made on the first play(), which is always from a click or a key: browsers start a context made
// before any gesture suspended, and Node (the tests) has none. Nothing here touches `window` until then.

let audio = null;
const buffers = new Map();   // sample file -> Promise of its decoded AudioBuffer, shared by every Note with that pitch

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

function load(ctx, file) {
  if (!buffers.has(file)) {
    const p = fetch(file)
      .then((res) => {
        if (!res.ok) throw new Error(`${file}: ${res.status}`);
        return res.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data));
    p.catch(() => buffers.delete(file));   // try again next time
    buffers.set(file, p);
  }
  return buffers.get(file);
}

export default class Playable {
  // noteDistance: seconds between the notes, low to high; 0 or none plays them together.
  play(noteDistance = 0) {
    const { ctx, master } = context();
    master.gain.setValueAtTime(1, ctx.currentTime);

    // Load every note first, so a chord's notes start together.
    const notes = [...this.notes].sort((a, b) => a.value - b.value);   // voiced or inverted chords: low to high
    return Promise.all(notes.map((note) => load(ctx, note.file))).then((decoded) => {
      const now = ctx.currentTime;
      decoded.forEach((buffer, index) => {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const at = now + index * noteDistance;
        source.buffer = buffer;
        source.connect(gain);
        gain.connect(master);
        gain.gain.setTargetAtTime(0, at, 0.5);   // fade out
        source.start(at, 0, 2.5);                // ends about when the fade does
      });
    });
  }

  stop() {
    if (audio) audio.master.gain.setValueAtTime(0, audio.ctx.currentTime);
  }
}
