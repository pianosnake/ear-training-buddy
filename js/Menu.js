// The ☰ menu in the upper right: MIDI input and output, feedback and the version.
//   - MIDI input: the notes played on the chosen port go to onNote(value, on), which checks them against the question.
//   - Output: one of the built-in sounds (Playable SOUNDS: piano, electric piano, ...), listed first, or a MIDI port and
//     channel, which then gets the questions and the reference instead.
// The choices are kept in localStorage by port name (ids can change from one visit to the next) and chosen again when
// the port is there. The browser asks for MIDI access the first time the menu opens, or at start when a port was
// chosen on an earlier visit.
import { setMidiOutput, setSound, SOUNDS, DEFAULT_SOUND } from './Playable.js';

// The Output list's value for a built-in sound: 'sound:epiano'. (Saved before there were several: '', the piano.)
const BUILT_IN = 'sound:';
const builtIn = (value) => (!value ? 'piano' : value.startsWith(BUILT_IN) ? value.slice(BUILT_IN.length) : null);

const STORE = 'ear-training-midi';

/* global __APP_VERSION__ */
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : null;

export default class Menu {
  // onNote(value, on): a note on the MIDI input. onToggle(open): the menu opened or closed.
  constructor(els, onNote, onToggle = () => {}) {
    this.els = els;
    this.onNote = onNote;
    this.onToggle = onToggle;
    this.access = null;
    this.input = null;
    try { this.saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { this.saved = {}; }
    this.saved = Object.assign({ input: '', output: BUILT_IN + DEFAULT_SOUND, channel: 0 }, this.saved);
    if (builtIn(this.saved.output) && !SOUNDS[builtIn(this.saved.output)]) this.saved.output = BUILT_IN + DEFAULT_SOUND;   // a sound gone

    els.appVersion.textContent = APP_VERSION ? 'Version ' + APP_VERSION : 'Development copy';
    for (let c = 0; c < 16; c++) els.midiChannelSelect.add(new Option(String(c + 1), String(c)));
    els.midiChannelSelect.value = String(this.saved.channel);
    this.fillOutputs([]);
    this.useSound();
    this.showChannel();

    els.menuBtn.addEventListener('click', () => this.toggle());
    document.addEventListener('click', (e) => {
      if (!els.menu.hidden && !els.menu.contains(e.target) && !els.menuBtn.contains(e.target)) this.toggle(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false); });

    els.midiInSelect.addEventListener('change', () => { this.saved.input = els.midiInSelect.value; this.save(); this.connect(); });
    els.midiOutSelect.addEventListener('change', () => {
      this.saved.output = els.midiOutSelect.value;
      this.save();
      this.useSound();
      this.showChannel();
      this.connect();
    });
    els.midiChannelSelect.addEventListener('change', () => { this.saved.channel = Number(els.midiChannelSelect.value); this.save(); this.connect(); });

    if (this.saved.input || (this.saved.output && !builtIn(this.saved.output))) this.enableMidi();
  }

  toggle(open = this.els.menu.hidden) {
    if (open === this.els.menu.hidden) this.onToggle(open);
    this.els.menu.hidden = !open;
    this.els.menuBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('menu-open', open);   // on a phone the menu fills the screen: the page doesn't scroll
    if (open) this.enableMidi();
  }

  save() {
    try { localStorage.setItem(STORE, JSON.stringify(this.saved)); } catch (e) { /* private mode: not kept */ }
  }

  // The output channel only with a MIDI port chosen as the output: the built-in sounds have none.
  showChannel() {
    this.els.midiChannelRow.hidden = !!builtIn(this.els.midiOutSelect.value);
  }

  // The Output list: the built-in sounds first, then the MIDI output ports' names, and the saved one chosen (a port
  // not there now listed as not connected).
  fillOutputs(names) {
    const select = this.els.midiOutSelect;
    const sounds = Object.entries(SOUNDS).map(([id, { name }]) => new Option(`Built-in ${name.toLowerCase()}`, BUILT_IN + id));
    select.replaceChildren(...sounds, ...names.map((n) => new Option(n, n)));
    const want = builtIn(this.saved.output) ? BUILT_IN + builtIn(this.saved.output) : this.saved.output;
    if (!builtIn(want) && !names.includes(want)) select.add(new Option(want + ' (not connected)', want));
    select.value = want;
  }

  // A built-in sound chosen: the built-in player plays it (a port chosen: it keeps the last one, unheard).
  useSound() {
    const sound = builtIn(this.saved.output);
    if (sound) setSound(sound);
  }

  status(msg) {
    this.els.midiStatus.textContent = msg;
    this.els.midiStatus.hidden = !msg;
  }

  enableMidi() {
    if (this.access || this.asking) return;
    if (!navigator.requestMIDIAccess) {
      this.status('This browser has no Web MIDI. Use Chrome or Edge, or on iPhone / iPad a Web MIDI browser app.');
      this.els.midiInSelect.disabled = this.els.midiChannelSelect.disabled = true;   // the built-in sounds stay
      return;
    }
    this.asking = true;
    navigator.requestMIDIAccess().then((access) => {
      this.access = access;
      this.status('');
      access.onstatechange = () => this.connect();
      this.connect();
    }, () => this.status('MIDI access was not allowed. Allow it in the browser’s site settings.'))
      .finally(() => { this.asking = false; });
  }

  // Fill the lists with the ports there now, and use the chosen ones (when they're there).
  connect() {
    if (!this.access) return;
    const names = (ports) => [...ports.values()].map((p) => p.name);
    const inputs = names(this.access.inputs), want = this.saved.input;
    this.els.midiInSelect.replaceChildren(new Option('None', ''), ...inputs.map((n) => new Option(n, n)));
    if (want && !inputs.includes(want)) this.els.midiInSelect.add(new Option(want + ' (not connected)', want));
    this.els.midiInSelect.value = want;
    this.fillOutputs(names(this.access.outputs));
    this.showChannel();

    const byName = (ports, name) => [...ports.values()].find((p) => p.name === name) || null;
    const input = byName(this.access.inputs, this.saved.input);
    if (input !== this.input) {
      if (this.input) this.input.onmidimessage = null;
      this.input = input;
      if (input) input.onmidimessage = (e) => this.message(e.data);
    }
    const output = byName(this.access.outputs, this.saved.output);
    // Opened now, not by the first note: opening takes a moment, and some Web MIDI apps don't open on send.
    if (output && output.connection !== 'open' && output.open) {
      try { Promise.resolve(output.open()).catch(() => {}); } catch (e) { /* opens on the first note instead */ }
    }
    setMidiOutput(output, this.saved.channel);
  }

  // Note-ons and note-offs on any channel; a note-on with velocity 0 is a note-off.
  message([status, note, velocity]) {
    const type = status & 0xf0;
    if (type === 0x90 && velocity > 0) this.onNote(note, true);
    else if (type === 0x80 || type === 0x90) this.onNote(note, false);
  }
}
