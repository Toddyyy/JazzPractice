export const tuning = [64, 59, 55, 50, 45, 40]; // MIDI, high E to low E
export const qualities = [
  { suffix: 'maj7', name: '大七', steps: [0, 4, 7, 11] },
  { suffix: '7', name: '属七', steps: [0, 4, 7, 10] },
  { suffix: 'm7', name: '小七', steps: [0, 3, 7, 10] },
  { suffix: 'm7♭5', name: '半减七', steps: [0, 3, 6, 10] },
  { suffix: 'dim7', name: '减七', steps: [0, 3, 6, 9] }
];

export const keys = {
  major: ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'],
  minor: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B']
};
export const roots = ['C', 'C♯', 'D♭', 'D', 'D♯', 'E♭', 'E', 'F', 'F♯', 'G♭', 'G', 'G♯', 'A♭', 'A', 'A♯', 'B♭', 'B'];
const letters = 'CDEFGAB';
const natural = [0, 2, 4, 5, 7, 9, 11];
const degrees = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];

// A degree counts letters, a step counts semitones. Keep thirds spelled as thirds.
function pitch(note) {
  return (natural[letters.indexOf(note[0])] + (note.includes('♭') ? -1 : 1) * (note.length - 1) + 12) % 12;
}

function spell(root, degree, step) {
  const index = (letters.indexOf(root[0]) + degree - 1) % 7;
  const shift = (pitch(root) + step - natural[index] + 18) % 12 - 6;
  return letters[index] + (shift < 0 ? '♭' : '♯').repeat(Math.abs(shift));
}

export function chord(root, suffix) {
  const quality = qualities.find(q => q.suffix === suffix);
  const tones = quality.steps.map((step, i) => ({
    step,
    note: spell(root, 1 + i * 2, step),
    degree: step === 9 ? '♭♭7' : degrees[step]
  }));
  return { root, suffix, symbol: root + suffix, pitch: pitch(root), quality, tones };
}

export function judge(current, midi) {
  const step = (midi - current.pitch + 12) % 12;
  const tone = current.tones.find(t => t.step === step);
  if (tone) return { ...tone, hit: true };
  const degree = degrees[step];
  const note = spell(current.root, Number(degree.slice(-1)), step);
  return { step, note, degree, hit: false };
}

export function presets(tonic, mode) {
  const minor = mode === 'minor';
  const scale = minor ? [0, 2, 3, 5, 7, 8, 10] : natural;
  function at(degree, suffix, alteration = 0) {
    return chord(spell(tonic, degree, scale[degree - 1] + alteration), suffix);
  }
  const one = at(1, minor ? 'm7' : 'maj7');
  const two = at(2, minor ? 'm7♭5' : 'm7');
  const four = at(4, minor ? 'm7' : 'maj7');
  const five = at(5, '7');
  const six = at(6, minor ? 'maj7' : 'm7');
  if (minor) {
    return [
      ['Ⅱø–Ⅴ–Ⅰ', [two, five, one]],
      ['Ⅰ–Ⅵ–Ⅱø–Ⅴ', [one, six, two, five]],
      ['Ⅰ–Ⅳ–Ⅶ–Ⅲ', [one, four, at(7, '7'), at(3, 'maj7')]],
      ['Ⅰ–Ⅳ–Ⅱø–Ⅴ', [one, four, two, five]],
      ['Ⅰ–Ⅳ–♯Ⅶ°–Ⅰ', [one, four, at(7, 'dim7', 1), one]]
    ];
  }
  return [
    ['Ⅱ–Ⅴ–Ⅰ', [two, five, one]],
    ['Ⅰ–Ⅵ–Ⅱ–Ⅴ', [one, six, two, five]],
    ['Ⅰ–Ⅵ–Ⅳ–Ⅴ', [one, six, four, five]],
    ['Ⅱ–Ⅴ–Ⅰ–Ⅵ7', [two, five, one, at(6, '7')]],
    ['Ⅰ–♯Ⅰ°–Ⅱ–Ⅴ', [one, at(1, 'dim7', 1), two, five]]
  ];
}
