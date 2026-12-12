// Runs callback when the key is released anywhere on the page. Not with Ctrl, Cmd or Alt held (browser shortcuts), not
// in a dropdown (its keys choose an option), and not SPACE on a button or checkbox (SPACE presses it).
export default class KeyboardShortcut {
  constructor(key, callback) {
    window.addEventListener('keyup', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target.tagName;
      if (tag === 'SELECT' || (key === ' ' && (tag === 'BUTTON' || tag === 'INPUT'))) return;
      if (e.key.toLowerCase() === key) callback();
    });
  }
}
