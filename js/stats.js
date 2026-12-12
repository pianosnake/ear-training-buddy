// stats.html: the scale degrees to practise and how chromatic notes before them change things (NoteReport), and the
// recorded answers (AnswerLog), to copy elsewhere (tools/analyze-notes.js) or reset.
import AnswerLog, { ANSWERS, BEST, localStore } from './AnswerLog.js';
import { practice, afterChromatic, FEW } from './NoteReport.js';

const $ = (id) => document.getElementById(id);
const log = new AnswerLog(localStore(ANSWERS));
const bestStore = localStore(BEST);

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const pct = (a, b) => `${Math.round((100 * a) / b)}%`;

const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

// What goes wrong with a degree, in sentences: what was played instead, after which note, how long it takes.
function details({ total, ms, heardAs, after }) {
  const lines = [];
  if (heardAs.length) lines.push(`Instead, you played ${list(heardAs.map(([d, n]) => `${d} (${times(n)})`))}.`);
  if (after) {
    lines.push(after.work === after.total
      ? `Missed every time it came after ${after.degree} (${after.work} of ${after.total}).`
      : `Missed ${after.work} of ${after.total} times when it came after ${after.degree}.`);
  }
  if (ms != null) lines.push(`Usually ${(ms / 1000).toFixed(1)} seconds to answer.`);
  if (total < FEW) lines.push(`Only ${total === 1 ? 'one answer' : `${total} answers`} so far: too few to tell.`);
  return lines;
}

// One row per degree: the degree, a bar of how much needs work, and what goes wrong: heard as, after which note.
function showPractice() {
  const degrees = practice(log.entries);
  $('practiceSection').hidden = !degrees.length;
  $('practiceList').replaceChildren(...degrees.map(({ degree, total, work, ms, heardAs, after }) => {
    const row = el('div', 'degree-row' + (total < FEW ? ' few' : ''));
    const bar = el('div', 'degree-bar');
    const fill = el('div', 'degree-fill');
    fill.style.width = pct(work, total);
    bar.append(fill);
    const head = el('div', 'degree-head');
    head.append(el('span', 'degree-name', degree), bar,
      el('span', 'degree-count', `${work} of ${total} missed`));
    row.append(head, ...details({ total, ms, heardAs, after }).map((line) => el('div', 'degree-details', line)));
    return row;
  }));
}

function showChromatic() {
  const table = afterChromatic(log.entries);
  const rows = [['Diatonic notes', table.diatonic], ['Chromatic notes', table.chromatic]]
    .filter(([, cells]) => cells.some((c) => c.total))
    .map(([name, cells]) => {
      const tr = el('tr');
      tr.append(el('td', null, name), ...cells.map(({ clean, total }) => el('td', null, total ? `${pct(clean, total)} (${total})` : '-')));
      return tr;
    });
  $('chromaticBody').replaceChildren(...rows);
  $('chromaticSection').hidden = !rows.length;
}

function show() {
  const n = log.entries.length;
  const first = n ? new Date(log.entries[0].t).toLocaleDateString() : null;
  $('summary').textContent = n ? `${n} answer${n > 1 ? 's' : ''} recorded since ${first}. Best streak ${Number(bestStore.get()) || 0}.`
    : 'Nothing recorded yet: answers show up here once you commit to them (Got it? Yes / No, or a MIDI keyboard).';
  const rows = log.byMode().map(({ notes, diatonic, answers, right, ms, hints, refs }) => {
    const tr = el('tr');
    tr.append(el('td', null, `${notes}${diatonic ? ' diatonic' : ''}`), el('td', null, String(answers)), el('td', null, pct(right, answers)),
      el('td', null, ms == null ? '-' : `${(ms / 1000).toFixed(1)} s`), el('td', null, hints.toFixed(1)), el('td', null, refs.toFixed(1)));
    return tr;
  });
  $('modesBody').replaceChildren(...rows);
  $('modesSection').hidden = !rows.length;
  $('copyBtn').disabled = $('resetBtn').disabled = !n;
  showPractice();
  showChromatic();
}

// Everything, as JSON, to the clipboard. navigator.clipboard needs https; over http (the page from a computer on the
// local network) the older copy command still works. If neither does, the text is shown to select and copy by hand.
function copy() {
  const text = JSON.stringify({ app: 'ear-training-buddy', copied: new Date().toISOString(),
    best: Number(bestStore.get()) || 0, answers: log.entries });
  const btn = $('copyBtn'), area = $('dataText');
  const done = (ok) => {
    btn.textContent = ok ? 'Copied' : 'Copy data';
    if (ok) setTimeout(() => { btn.textContent = 'Copy data'; }, 2000);
    area.hidden = ok;
  };
  const fallback = () => {
    area.value = text;
    area.hidden = false;
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    done(ok);
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => done(true), fallback);
  else fallback();
}

// Two taps (within 3 s) to reset: one by accident doesn't lose it all. (Not confirm(): some Web MIDI apps don't show it.)
let armed = null;
function reset() {
  const btn = $('resetBtn');
  if (!armed) {
    armed = setTimeout(() => { armed = null; btn.textContent = 'Reset'; }, 3000);
    btn.textContent = 'Tap again to reset';
    return;
  }
  clearTimeout(armed);
  armed = null;
  btn.textContent = 'Reset';
  log.clear();
  bestStore.set('0');
  $('dataText').hidden = true;
  show();
}

$('copyBtn').addEventListener('click', copy);
$('resetBtn').addEventListener('click', reset);
show();
