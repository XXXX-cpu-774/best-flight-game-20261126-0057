// Synthesised sound only: a WebAudio engine drone that follows the throttle,
// wind noise that follows the speed, and short cues for rings, landings, the
// low-fuel warning and a crash. No audio files, no network. The context is
// created on the first user gesture; every call is guarded, so a headless
// browser without audio still plays silently.
export function createSound() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windGain = null;
  let windSource = null;
  let muted = false;
  let warnedAt = 0;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);

      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 70;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'triangle';
      engineOsc2.frequency.value = 140;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 520;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();

      const noiseLength = context.sampleRate * 2;
      const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
      windSource = context.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;
      const windFilter = context.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      windFilter.Q.value = 0.6;
      windGain = context.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function tone(frequency, duration, type, volume, when = 0) {
    if (!ensure()) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function noiseBurst(duration, volume, frequency) {
    if (!ensure()) return;
    const start = context.currentTime;
    const length = Math.floor(context.sampleRate * duration);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  return {
    /** Call on any gesture so the engine can start. */
    unlock() {
      ensure();
    },
    /** Continuous engine and wind, called every frame while flying. */
    update(throttle, speed, flying) {
      if (!context) return;
      const now = context.currentTime;
      const target = flying ? 0.05 + throttle * 0.1 : 0;
      engineGain.gain.setTargetAtTime(target, now, 0.1);
      engineOsc.frequency.setTargetAtTime(58 + throttle * 95, now, 0.1);
      engineOsc2.frequency.setTargetAtTime(116 + throttle * 190, now, 0.1);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.12, speed * 0.0016) : 0, now, 0.2);
    },
    ring(centred) {
      tone(659, 0.22, 'sine', 0.22);
      tone(988, 0.3, 'sine', 0.2, 0.08);
      if (centred) tone(1319, 0.34, 'sine', 0.18, 0.16);
    },
    land() {
      noiseBurst(0.18, 0.3, 300);
      tone(523, 0.25, 'sine', 0.2, 0.05);
      tone(784, 0.35, 'sine', 0.18, 0.14);
    },
    scrape() {
      noiseBurst(0.25, 0.35, 900);
    },
    storm() {
      noiseBurst(0.4, 0.3, 500);
      tone(110, 0.4, 'sawtooth', 0.12);
    },
    crash() {
      noiseBurst(0.7, 0.5, 400);
      tone(82, 0.8, 'sawtooth', 0.25);
      tone(55, 1.0, 'sine', 0.25, 0.1);
    },
    click() {
      tone(880, 0.07, 'sine', 0.15);
    },
    /** A short beep, at most once every 0.8 s, while fuel is low. */
    fuelWarning(now) {
      if (now - warnedAt < 0.8) return;
      warnedAt = now;
      tone(1046, 0.12, 'square', 0.08);
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
  };
}
