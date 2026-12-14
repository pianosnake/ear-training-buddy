// Notes, chords and intervals get play() and stop() by extending Playable: anything with a `notes` array of Notes.
//
// The piano is one sprite file (sounds/piano.mp3, made by tools/build-sprite.js), like an SF2's sample data: one
// recording every SPRITE.step semitones, each in a slot of SPRITE.slot seconds. A note plays the slot of its nearest
// recording, re-pitched by at most a semitone (playbackRate), as an SF2 maps a key range onto a sample's root key.
//
// The audio graph: sprite source -> note gain -> master gain -> compressor -> speakers. stop() fades each note out.
//   - Each note's own gain fades it out, which is heard when the notes are played one by one at a slower speed.
//   - The compressor keeps several notes at once from clipping.
// With a MIDI output chosen (setMidiOutput), notes go to it instead, as note-ons and note-offs SPRITE.length apart.
//
// The AudioContext is made on the first play(), which is always from a click or a key: browsers start a context made
// before any gesture suspended, and Node (the tests) has none. Nothing here touches `window` until then.

export const SPRITE = {
  lowest: 36,     // C2 .. G♯6: every note a question can ask for
  highest: 92,
  step: 3,        // a recording every 3 semitones, each played up to a semitone up or down
  slot: 2.8,      // seconds per recording in the file
  lead: 0.03,     // silence before each recording's attack
  length: 2.5,    // seconds a note plays (the file fades each one out by then)
};
// The sounds, each a sprite laid out as SPRITE says (tools/build-sprite.js makes them), with its link in index.html.
// The file names are written in two parts: MIDIWeb, saving the page for offline use, rewrites anything in a script
// that looks like a file name. The page fetches each through its link anyway (spriteUrl).
export const SOUNDS = {
  piano: { name: 'Piano', link: 'pianoSprite', file: ['./sounds/piano', 'mp3'].join('.') },
  epiano: { name: 'Electric Piano', link: 'epianoSprite', file: ['./sounds/epiano', 'mp3'].join('.') },
};
export const DEFAULT_SOUND = 'epiano';   // for a first visit (the menu's Output)
let sound = DEFAULT_SOUND;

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
const bytes = {};    // per sound, Promise of its sprite file, fetched before its first play when preload() is called
const decoded = {};  // per sound, Promise of its decoded sprite

// A sound's address: its link in index.html (#pianoSprite), which is where a saved copy (MIDIWeb) put it.
function spriteUrl(name) {
  const link = typeof document !== 'undefined' && document.getElementById(SOUNDS[name].link);
  return link ? link.href : SOUNDS[name].file;
}

// The sound the built-in player plays from now on ('piano', 'epiano'), fetched now if it isn't yet.
export function setSound(name) {
  if (!SOUNDS[name]) return;
  sound = name;
  preload();
}

// Fetch the sound's sprite early (the page calls this at start), so the first question doesn't wait for the download.
// Decoding needs the AudioContext, so it waits for the first play.
export function preload(name = sound) {
  if (!bytes[name]) {
    const url = spriteUrl(name);
    bytes[name] = fetch(url).then((res) => {
      // Status 0 with a body is the file all the same: an app's own scheme (MIDIWeb's saved pages) can answer so.
      if (!res.ok && res.status !== 0) throw new Error(`${url}: ${res.status}`);
      return res.arrayBuffer();
    }).then((data) => {
      if (!data.byteLength) throw new Error(`${url}: empty`);
      return data;
    });
    bytes[name].catch(() => { bytes[name] = null; });   // try again on the first play
  }
  return bytes[name];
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

// The sound back after the screen was off or the app was in the background (iOS): call it on every tap and key,
// since iOS only starts sound in a gesture. After the page was hidden the context is rebuilt, whatever state it
// reports: iOS can leave it 'running' with no sound coming out, or 'interrupted'. Otherwise a suspended one is resumed
// (once; still not running on the next tap, it's rebuilt too). A new context is started here with a moment of silence,
// and decodes the sound again (from the bytes already fetched) rather than trusting buffers from the old one.
export function wake() {
  if (!audio) return;
  const { ctx } = audio;
  if (!audio.stale) {
    if (ctx.state === 'running') return;
    if (ctx.state === 'suspended' && !audio.resumed) {
      audio.resumed = true;
      ctx.resume().catch(() => {});
      return;
    }
  }
  if (ctx.state !== 'closed') ctx.close().catch(() => {});
  sounding.clear();
  Object.keys(decoded).forEach((name) => { decoded[name] = null; });
  audio = null;
  const fresh = context().ctx;
  const silence = fresh.createBufferSource();
  silence.buffer = fresh.createBuffer(1, 1, fresh.sampleRate);
  silence.connect(fresh.destination);
  silence.start();
}

// The page hidden (the screen off, another app): its sound can't be trusted when it comes back (wake).
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden && audio) audio.stale = true; });
}

function sprite(ctx) {
  const name = sound;
  if (!decoded[name]) {
    // decodeAudioData detaches its buffer: a copy, so the fetched bytes stay usable
    decoded[name] = preload(name).then((data) => ctx.decodeAudioData(data.slice(0)));
    decoded[name].catch(() => { decoded[name] = null; });   // try again next time
  }
  return decoded[name];
}

// MIDI output: a port's send() and a channel (0-15), or null for the built-in piano.
let midiOut = null;
const midiOns = new Set();      // timers of note-ons not sent yet
const midiOffs = new Map();     // note value -> timer of its note-off, for each note sounding

// The same port and channel again changes nothing: the menu calls this on every port change (a port opening is one),
// and ending the notes then would cut each first note off just as it starts.
export function setMidiOutput(port, channel = 0) {
  if (port ? midiOut && midiOut.port === port && midiOut.channel === channel : !midiOut) return;
  stopMidi();
  midiOut = port ? { port, channel } : null;
}

function midiNoteOff(value) {
  clearTimeout(midiOffs.get(value));
  midiOffs.delete(value);
  midiOut.port.send([0x80 | midiOut.channel, value, 0]);
}

function playMidi(plan) {
  plan.forEach(({ note, at, length, velocity }) => {
    const on = setTimeout(() => {
      midiOns.delete(on);
      if (midiOffs.has(note.value)) midiNoteOff(note.value);   // played again: end the last one first
      midiOut.port.send([0x90 | midiOut.channel, note.value, velocity]);
      midiOffs.set(note.value, setTimeout(() => midiNoteOff(note.value), length * 1000));
    }, at * 1000);
    midiOns.add(on);
  });
}

function stopMidi() {
  midiOns.forEach(clearTimeout);
  midiOns.clear();
  if (midiOut) [...midiOffs.keys()].forEach(midiNoteOff);
}

// MIDI velocity (1-127) by how many notes sound together: chords a little softer than single notes, so that their notes
// add up to about the same loudness (a synth has no compressor; several notes at full strength can clip and buzz).
export function velocityFor(noteCount) {
  return noteCount >= 3 ? 85 : 100;
}

// How fast a let-go note dies away (seconds, the time constant of its fade): like a piano's damper, not a cut.
const RELEASE = 0.2;

// The built-in piano's notes started and not over yet (some not heard yet: a progression's later chords).
const sounding = new Set();

function playAudio(ctx, master, buffer, plan) {
  const now = ctx.currentTime;
  plan.forEach(({ note, at, length, velocity }) => {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    const start = now + at;
    source.buffer = buffer;
    source.playbackRate.value = Math.pow(2, note.sample.semitones / 12);
    source.connect(gain);
    gain.connect(master);
    gain.gain.setValueAtTime(velocity / 100, start);   // the recordings are loud (ff): velocity 100 plays them as they are
    gain.gain.setTargetAtTime(0, start, 0.5);   // the piano's own fade
    if (length < SPRITE.length) gain.gain.setTargetAtTime(0, start + length, RELEASE);   // let go of the key
    source.start(start, note.sample.offset);
    source.stop(start + Math.min(SPRITE.length, length + 5 * RELEASE));   // silent by then; before the next recording
    const entry = { source, gain };
    sounding.add(entry);
    source.onended = () => sounding.delete(entry);
  });
}

export default class Playable {
  // When each note starts and how long it's held, in seconds, and how hard: { note, at, length, velocity }. Here all
  // the notes, low to high, noteDistance apart (0: together), each held SPRITE.length. A Progression has its own.
  timing(noteDistance = 0) {
    const velocity = velocityFor(this.notes.length);
    return [...this.notes]
      .sort((a, b) => a.value - b.value)   // voiced or inverted chords: low to high
      .map((note, index) => ({ note, at: index * noteDistance, length: SPRITE.length, velocity }));
  }

  // noteDistance: seconds between the notes, low to high; 0 or none plays them together.
  play(noteDistance = 0) {
    const plan = this.timing(noteDistance);
    if (midiOut) {
      playMidi(plan);
      return Promise.resolve();
    }
    const { ctx, master } = context();
    return sprite(ctx).then((buffer) => playAudio(ctx, master, buffer, plan));
  }

  // Ends everything playing, and what was still to come (a progression's later chords), with a quick fade.
  stop() {
    stopMidi();
    if (!audio) return;
    const now = audio.ctx.currentTime;
    sounding.forEach(({ source, gain }) => {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.015);
      try { source.stop(now + 0.1); } catch (e) { /* not started yet: stops anyway */ }
    });
    sounding.clear();
  }
}
