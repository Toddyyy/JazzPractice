let context, wave;
const voices = new Set();

function unavailable() {
  const error = document.querySelector('#audio-error');
  error.textContent = '声音暂时不可用。请检查浏览器的声音权限，仍可继续练习判音。';
  error.hidden = false;
}

// Initialize only on a gesture so mobile browsers can unlock audio.
function ready() {
  try {
    if (!context) {
      context = new (window.AudioContext || window.webkitAudioContext)();
      const harmonics = new Float32Array([0, 1, .58, .26, .13, .08, .045, .018]);
      wave = context.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
    }
    if (context.state !== 'running') context.resume().catch(unavailable);
    document.querySelector('#audio-error').hidden = true;
    return true;
  } catch {
    unavailable();
    return false;
  }
}

export function silence(backingOnly = false) {
  if (!context) return;
  const now = context.currentTime;
  for (const voice of voices) {
    if (backingOnly && !voice.backing) continue;
    const volume = voice.gain.gain;
    if (volume.cancelAndHoldAtTime) volume.cancelAndHoldAtTime(now);
    else volume.cancelScheduledValues(now);
    volume.setTargetAtTime(0, now, .008);
    voice.source.stop(now + .045);
    voices.delete(voice);
  }
}

function pluck(midi, start, duration, level, backing) {
  const source = context.createOscillator();
  source.setPeriodicWave(wave);
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  source.frequency.value = frequency;
  const filter = context.createBiquadFilter();
  filter.Q.value = .25;
  filter.frequency.setValueAtTime(frequency * 7, start);
  filter.frequency.exponentialRampToValueAtTime(frequency * 1.45, start + .38);
  const gain = context.createGain();
  const volume = gain.gain;
  volume.value = 0;
  volume.setValueAtTime(0, start);
  volume.linearRampToValueAtTime(level, start + .007);
  volume.exponentialRampToValueAtTime(level * .52, start + .1);
  volume.exponentialRampToValueAtTime(.0001, start + duration);
  source.connect(filter).connect(gain).connect(context.destination);
  const voice = { source, gain, backing };
  voices.add(voice);
  source.onended = () => voices.delete(voice);
  source.start(start);
  source.stop(start + duration + .02);
}

export function pick(midi) {
  if (ready()) pluck(midi, context.currentTime, 1.7, .28, false);
}

export function strum(chord, duration = 2.9, soft = false) {
  if (!ready()) return;
  silence(true);
  const bass = 40 + (chord.pitch + 8) % 12;
  const [, third, fifth, seventh] = chord.quality.steps;
  const voicing = [bass, bass + fifth, bass + seventh, bass + 12 + third];
  const now = context.currentTime;
  voicing.forEach((note, i) => pluck(note, now + i * .012, duration, soft ? .065 : .115, true));
}
