import { keys, roots, qualities, chord, judge, presets, tuning } from './music.js';
import { pick, strum, silence } from './audio.js?v=2';

const $ = selector => document.querySelector(selector);
const key = $('#key');
const preset = $('#preset');
const progression = $('#progression');
const board = $('#fretboard');
const narrow = matchMedia('(max-width: 760px)');
const result = $('#result');
const play = $('#play');
const tempo = $('#bpm');
const length = $('#length');
const beats = $('#beats');
const editor = $('#editor');
const list = $('#chord-list');
let automatic = false;
let sound = true;
let sequence = [];
let current;
let position = 0;
let beat = 0;
let timer = null;
let nextBeat;
let bpm = 80;
let custom = [];
let latestOnly = false;
let latestCell;
let gesture;

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}

function drawBoard() {
  finishSlide();
  const marked = [...board.querySelectorAll('.hit, .miss')];
  board.replaceChildren();
  for (const [first, last] of narrow.matches ? [[0, 7], [8, 15]] : [[0, 15]]) {
    const numbers = element('div', 'fret-numbers');
    const strings = element('div', 'strings');
    numbers.append(element('span', '', '品'));
    const columns = [];
    for (let fret = first; fret <= last; fret++) {
      numbers.append(element('span', '', fret));
      // Fret spacing halves over an octave. Keep the highest frets tappable.
      const width = (2 ** (-(fret - first) / 12)).toFixed(4);
      columns.push(fret === 0 ? 'var(--open-width)' : 'minmax(min(9vw, 35px),' + width + 'fr)');
    }
    for (const el of [numbers, strings]) {
      el.style.setProperty('--open-width', first === 0 ? 'clamp(35px, 4.3vw, 72px)' : '0px');
      el.style.setProperty('--columns', columns.join(' '));
    }
    tuning.forEach((midi, i) => {
      const row = element('div', 'string');
      row.style.setProperty('--thickness', [1, 1.4, 1.8, 2.7, 3.5, 4.5][i] + 'px');
      row.append(element('span', 'string-label', i + 1 + '弦'));
      for (let fret = first; fret <= last; fret++) {
        const cell = element('button', 'fret');
        cell.dataset.string = i + 1;
        cell.dataset.fret = fret;
        cell.setAttribute('aria-label', locationName(cell));
        if ((i === 2 && [3, 5, 7, 9, 15].includes(fret)) ||
            (fret === 12 && (i === 1 || i === 3))) cell.classList.add('inlay');
        cell.append(element('span'));
        const previous = marked.find(mark => mark.dataset.string === cell.dataset.string &&
          mark.dataset.fret === cell.dataset.fret);
        if (previous) {
          markCell(cell, midi + fret);
          if (previous === latestCell) latestCell = cell;
        }
        row.append(cell);
      }
      strings.append(row);
    });
    board.append(numbers, strings);
  }
}

function locationName(cell) {
  return cell.dataset.string + ' 弦 ' + cell.dataset.fret + ' 品';
}

function markCell(cell, midi) {
  const answer = judge(current, midi);
  const color = answer.hit ? 'hit' : 'miss';
  const label = locationName(cell) + ' · ' + answer.note + ' · ' + answer.degree +
    ' 级 · ' + (answer.hit ? '琶音内' : '琶音外');
  cell.classList.add(color);
  cell.classList.toggle('root', answer.step === 0);
  cell.firstChild.textContent = answer.degree;
  cell.setAttribute('aria-label', label);
  return { label, color };
}

function playCell(cell) {
  if (latestOnly && latestCell !== cell) removeMarks();
  latestCell = cell;
  const midi = tuning[cell.dataset.string - 1] + Number(cell.dataset.fret);
  const { label, color } = markCell(cell, midi);
  result.textContent = label;
  result.className = color;
  $('#clear').disabled = false;
  return midi;
}

board.addEventListener('pointerdown', event => {
  const cell = event.target.closest('.fret');
  if (!cell || gesture || event.button !== 0 || !event.isPrimary) return;
  cell.setPointerCapture(event.pointerId);
  cell.classList.add('held');
  const midi = playCell(cell);
  gesture = { id: event.pointerId, cell, note: sound ? pick(midi, true) : null };
});

board.addEventListener('pointermove', event => {
  if (gesture?.id !== event.pointerId) return;
  // Captured events still target the starting fret, even after crossing a wire.
  const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest('.fret');
  if (!cell || cell === gesture.cell || !board.contains(cell)) return;
  gesture.cell.classList.remove('held');
  gesture.cell = cell;
  cell.classList.add('held');
  const midi = playCell(cell);
  gesture.note?.slide(midi);
});

function finishSlide() {
  if (!gesture) return;
  gesture.cell.classList.remove('held');
  gesture.note?.release();
  gesture = null;
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  board.addEventListener(type, event => {
    if (gesture?.id === event.pointerId) finishSlide();
  });
}
window.addEventListener('blur', finishSlide);
board.addEventListener('contextmenu', event => {
  if (event.target.closest('.fret')) event.preventDefault();
});
board.addEventListener('click', event => {
  // Keyboard and assistive clicks have no pointerdown.
  const cell = event.target.closest('.fret');
  if (!cell || event.detail !== 0) return;
  const midi = playCell(cell);
  if (sound) pick(midi);
});
narrow.addEventListener('change', drawBoard);

function removeMarks(keep) {
  for (const cell of board.querySelectorAll('.hit, .miss')) {
    if (cell === keep) continue;
    cell.classList.remove('root', 'hit', 'miss');
    cell.firstChild.textContent = '';
    cell.setAttribute('aria-label', locationName(cell));
  }
}

function setMarkMode(single) {
  latestOnly = single;
  $('#latest-only').setAttribute('aria-pressed', single);
  $('#keep-all').setAttribute('aria-pressed', !single);
  if (single) removeMarks(latestCell);
}
$('#latest-only').onclick = () => { setMarkMode(true); save(); };
$('#keep-all').onclick = () => { setMarkMode(false); save(); };

function clearMarks() {
  removeMarks();
  latestCell = null;
  $('#clear').disabled = true;
  result.textContent = '按住琴弦左右滑动，音级以 ' + current.root + ' 为准';
  result.className = '';
}
$('#clear').onclick = clearMarks;

function selectChord(index) {
  const changed = current?.symbol !== sequence[index].symbol;
  current = sequence[index];
  position = index;
  $('#current').textContent = current.symbol;
  if (changed) clearMarks();
  const card = progression.children[index];
  for (const button of progression.children) button.setAttribute('aria-pressed', button === card);
  const bounds = progression.getBoundingClientRect();
  const { left, right } = card.getBoundingClientRect();
  if (right > bounds.right || left < bounds.left) progression.scrollLeft += left - bounds.left - 4;
}

function renderCards() {
  progression.replaceChildren();
  sequence.forEach((item, index) => {
    const card = element('button', 'chord');
    card.setAttribute('aria-label', item.symbol + ' ' + item.quality.name + '琶音，' +
      item.tones.map(t => t.note + ' ' + t.degree + ' 级').join('，'));
    const title = element('span', 'chord-title');
    title.append(element('strong', '', item.symbol), element('small', '', item.quality.name + '琶音'));
    const tones = element('span', 'tones');
    for (const tone of item.tones) {
      const slot = element('span', 'tone', tone.note);
      slot.append(element('small', '', tone.degree));
      tones.append(slot);
    }
    card.append(title, tones);
    card.onclick = () => {
      selectChord(index);
      if (timer !== null) start();
      else if (sound) strum(current);
    };
    progression.append(card);
  });
  selectChord(0);
}

function updatePlayer() {
  const playing = timer !== null;
  play.classList.toggle('playing', playing);
  play.querySelector('span').textContent = !automatic ? '试听和弦' : playing ? '停止循环' : '开始循环';
  play.disabled = !automatic && !sound;
  beats.hidden = !automatic;
  beats.replaceChildren();
  for (let i = 0; i < Number(length.value); i++) beats.append(element('i'));
  $('#tempo').hidden = !automatic;
  $('.toolbar').classList.toggle('automatic', automatic);
  $('#manual').setAttribute('aria-pressed', !automatic);
  $('#auto').setAttribute('aria-pressed', automatic);
}

function tick() {
  const interval = 60000 / bpm;
  if (beat >= Number(length.value)) {
    beat = 0;
    selectChord((position + 1) % sequence.length);
  }
  for (const dot of beats.children) dot.classList.toggle('active', dot === beats.children[beat]);
  if (sound && beat % 2 === 0) strum(current, interval * .0036, beat > 0);
  beat++;
  // Anchor beats to a monotonic clock rather than accumulating callback delays.
  nextBeat += interval;
  if (nextBeat <= performance.now()) nextBeat = performance.now() + interval;
  timer = setTimeout(tick, nextBeat - performance.now());
}

function start() {
  clearTimeout(timer);
  beat = 0;
  nextBeat = performance.now();
  tick();
  play.classList.add('playing');
  play.querySelector('span').textContent = '停止循环';
}

function stop() {
  clearTimeout(timer);
  timer = null;
  finishSlide();
  silence();
  updatePlayer();
}

$('#manual').onclick = () => { automatic = false; stop(); };
$('#auto').onclick = () => { automatic = true; stop(); };
play.onclick = () => {
  if (!automatic) strum(current);
  else if (timer === null) start();
  else stop();
};
$('#sound').onclick = () => {
  sound = !sound;
  $('#sound').setAttribute('aria-pressed', sound);
  $('#sound span').textContent = sound ? '声音开' : '声音关';
  play.disabled = !automatic && !sound;
  if (!sound) silence();
  else if (timer !== null) strum(current);
};
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
window.addEventListener('pagehide', stop);

const storageKey = 'JazzPractice.progression';
let chosenKey = 'major:C';

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      key: chosenKey, preset: preset.value, bpm, length: length.value, latestOnly,
      custom: custom.map(item => [item.root, item.suffix])
    }));
  } catch { /* The session still works when browser storage is disabled. */ }
}

function loadSequence(value) {
  stop();
  const [mode, tonic] = chosenKey.split(':');
  const choices = presets(tonic, mode);
  preset.replaceChildren();
  choices.forEach(([label], i) => preset.add(new Option(label, i)));
  if (custom.length) preset.add(new Option('自定义进行', 'custom'));
  preset.value = value;
  if (!preset.value) preset.selectedIndex = 0;
  const isCustom = preset.value === 'custom';
  key.value = isCustom ? 'custom' : chosenKey;
  sequence = isCustom ? custom : choices[preset.selectedIndex][1];
  renderCards();
  save();
}

function init() {
  for (const [mode, tonics] of Object.entries(keys)) {
    const group = document.createElement('optgroup');
    group.label = mode === 'major' ? '大调' : '小调';
    for (const tonic of tonics) group.append(new Option(tonic + ' ' + group.label, mode + ':' + tonic));
    key.append(group);
  }
  const free = new Option('自选', 'custom');
  free.disabled = true;
  key.add(free);
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(storageKey)) || {};
    custom = saved.custom?.map(([root, suffix]) => {
      if (!/^[A-G](♭|♯|♯♯)?$/.test(root)) throw new Error('Invalid root');
      return chord(root, suffix);
    }) || [];
  } catch { /* Use the defaults for missing or invalid data. */ }
  if (Array.from(key.options).some(o => !o.disabled && o.value === saved.key)) chosenKey = saved.key;
  if ([2, 4, 8].includes(Number(saved.length))) length.value = saved.length;
  if (Number.isInteger(saved.bpm) && saved.bpm >= 30 && saved.bpm <= 240) bpm = saved.bpm;
  tempo.value = bpm;
  setMarkMode(saved.latestOnly === true);
  drawBoard();
  loadSequence(saved.preset || '0');
}

key.onchange = () => {
  chosenKey = key.value;
  loadSequence(preset.value === 'custom' ? '0' : preset.value);
};
preset.onchange = () => loadSequence(preset.value);
tempo.onchange = () => {
  if (tempo.value) bpm = Math.min(240, Math.max(30, Math.round(tempo.valueAsNumber)));
  tempo.value = bpm;
  save();
};
length.onchange = () => {
  updatePlayer();
  if (timer !== null) start();
  save();
};

function numberRows() {
  Array.from(list.children).forEach((row, i) => {
    row.firstChild.textContent = i + 1;
    row.children[1].setAttribute('aria-label', '根音 ' + (i + 1));
    row.children[2].setAttribute('aria-label', '和弦类型 ' + (i + 1));
    row.lastChild.setAttribute('aria-label', '删除和弦 ' + (i + 1));
    row.lastChild.disabled = list.children.length === 1;
  });
}

function addRow(root, suffix) {
  const row = element('div', 'edit-row');
  const note = element('select');
  for (const name of new Set([...roots, root])) note.add(new Option(name, name));
  note.value = root;
  const type = element('select');
  for (const q of qualities) type.add(new Option(q.suffix + ' · ' + q.name, q.suffix));
  type.value = suffix;
  const remove = element('button', 'remove', '×');
  remove.type = 'button';
  remove.onclick = () => { row.remove(); numberRows(); };
  row.append(element('span'), note, type, remove);
  list.append(row);
}

$('#edit').onclick = () => {
  stop();
  list.replaceChildren();
  sequence.forEach(item => addRow(item.root, item.suffix));
  numberRows();
  editor.showModal();
  list.scrollTop = 0;
};
$('#add').onclick = () => {
  addRow('C', 'maj7');
  numberRows();
  list.scrollTop = list.scrollHeight;
  list.lastChild.children[1].focus();
};
$('#cancel').onclick = () => editor.close();
$('#custom-form').onsubmit = event => {
  event.preventDefault();
  custom = Array.from(list.children, row => chord(row.children[1].value, row.children[2].value));
  editor.close();
  loadSequence('custom');
};

init();
