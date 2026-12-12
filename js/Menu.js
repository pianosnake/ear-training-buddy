// The ☰ menu in the upper right: MIDI input and output, feedback and the version.
//   - MIDI input: the notes played on the chosen port go to onNote(value, on), which checks them against the question.
//   - MIDI output: questions and the reference note go to the chosen port and channel instead of the built-in piano.
// The choices are kept in localStorage by port name (ids can change from one visit to the next) and chosen again when
// the port is there. The browser asks for MIDI access the first time the menu opens, or at start when a port was
// chosen on an earlier visit.
import { setMidiOutput } from './Playable.js';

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
    this.saved = Object.assign({ input: '', output: '', channel: 0 }, this.saved);

    els.appVersion.textContent = APP_VERSION ? 'Version ' + APP_VERSION : 'Development copy';
    for (let c = 0; c < 16; c++) els.midiChannelSelect.add(new Option(String(c + 1), String(c)));
    els.midiChannelSelect.value = String(this.saved.channel);
    this.showChannel();

    els.menuBtn.addEventListener('click', () => this.toggle());
    document.addEventListener('click', (e) => {
      if (!els.menu.hidden && !els.menu.contains(e.target) && !els.menuBtn.contains(e.target)) this.toggle(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false); });

    els.midiInSelect.addEventListener('change', () => { this.saved.input = els.midiInSelect.value; this.save(); this.connect(); });
    els.midiOutSelect.addEventListener('change', () => { this.saved.output = els.midiOutSelect.value; this.save(); this.showChannel(); this.connect(); });
    els.midiChannelSelect.addEventListener('change', () => { this.saved.channel = Number(els.midiChannelSelect.value); this.save(); this.connect(); });

    if (this.saved.input || this.saved.output) this.enableMidi();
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

  // The output channel only with a MIDI port chosen as the output: the built-in piano has none.
  showChannel() {
    this.els.midiChannelRow.hidden = !this.els.midiOutSelect.value;
  }

  status(msg) {
    this.els.midiStatus.textContent = msg;
    this.els.midiStatus.hidden = !msg;
  }

  enableMidi() {
    if (this.access || this.asking) return;
    if (!navigator.requestMIDIAccess) {
      this.status('This browser has no Web MIDI. Use Chrome or Edge, or on iPhone / iPad a Web MIDI browser app.');
      this.els.midiInSelect.disabled = this.els.midiOutSelect.disabled = this.els.midiChannelSelect.disabled = true;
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
    const fill = (select, ports, none) => {
      const names = [...ports.values()].map((p) => p.name);
      select.replaceChildren(new Option(none, ''), ...names.map((n) => new Option(n, n)));
      const want = select === this.els.midiInSelect ? this.saved.input : this.saved.output;
      if (want && !names.includes(want)) select.add(new Option(want + ' (not connected)', want));
      select.value = want;
    };
    fill(this.els.midiInSelect, this.access.inputs, 'None');
    fill(this.els.midiOutSelect, this.access.outputs, 'Built-in piano');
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
