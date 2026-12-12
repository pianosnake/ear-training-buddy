// Runs callback when the key is released anywhere on the page (not with Ctrl, Cmd or Alt held, so browser shortcuts
// don't trigger it).
export default class KeyboardShortcut {
  constructor(key, callback) {
    window.addEventListener('keyup', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === key) callback();
    });
  }
}
