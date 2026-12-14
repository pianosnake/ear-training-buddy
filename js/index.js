import App from './App.js';
import { preload, wake } from './Playable.js';

// Every element with an id, by its id: els.playBtn, els.refNoteSelect, ...
const els = {};
document.querySelectorAll('[id]').forEach((el) => { els[el.id] = el; });

new App(els);

// iOS Safari: a touch listener makes :active (the buttons' pressed look) show on tap, and pinch zoom is only stopped
// here (it ignores user-scalable=no).
document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('gesturestart', (e) => e.preventDefault());
preload();   // the chosen sound's sprite, so the first question doesn't wait for it
// The sound back after the phone's screen was off (Playable's wake): on any tap or key, first. The events iOS counts as
// a gesture: a touch's end and a click, not its start.
['touchend', 'click', 'keydown'].forEach((type) => document.addEventListener(type, wake, true));

// Offline as an installed app (sw.js keeps the page's files and samples on the device). Only on the published site, or
// with ?sw for a test: during development (localhost) the files always come fresh.
const swHere = /(^|\.)pianosnake\.com$|\.github\.io$/.test(location.hostname) || /[?&]sw\b/.test(location.search);
if (swHere && window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* runs as before, online */ });
}
