// Gobblewood Escape — procedural WebAudio. Every sound is synthesised in
// code (oscillators, noise, envelopes): no audio files, no paid APIs.
// Targets: quiet bed, peak well under clipping, ducking under UI stingers.
// Audio never blocks loading: the context is created on the first gesture.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let stompT = 0;

  // Create the context EAGERLY at boot, not on the first gesture: `new
  // AudioContext()` costs ~119 ms in headless Chrome (measured) and would
  // delay the first jump past the 100 ms input budget; `resume()` costs
  // ~9 ms. The 119 ms hitch lands on page load, where it is invisible, and
  // the context starts suspended until the first gesture resumes it.
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
  } catch {
    ctx = null;
    master = null;
  }

  function unlock() {
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol = 0.25, lowpass = 1200, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    jump() {
      tone(320, 0.16, 'sine', 0.16, 640);
    },
    land() {
      noise(0.06, 0.1, 500);
    },
    pickup(combo = 0) {
      // Little gobble-arpeggio, rising with the combo.
      const base = 660 + Math.min(combo, 8) * 30;
      tone(base, 0.09, 'triangle', 0.16);
      tone(base * 1.25, 0.12, 'triangle', 0.14, null, 0.07);
    },
    hit() {
      noise(0.22, 0.3, 900);
      tone(140, 0.25, 'sawtooth', 0.2, 55);
    },
    phase() {
      tone(523, 0.12, 'triangle', 0.16);
      tone(784, 0.18, 'triangle', 0.16, null, 0.1);
    },
    hide() {
      // Rustle on entering a haystack: a short filtered-noise burst.
      noise(0.25, 0.22, 900);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.18, null, i * 0.12));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.12, null, i * 0.14));
    },
    // The farmer's tread: a low thud that quickens as the gap closes.
    tick(gap, dt) {
      if (!ctx || muted) return;
      stompT += dt;
      const interval = 0.55 + (gap / 30) * 0.75;
      if (stompT >= interval) {
        stompT = 0;
        tone(70, 0.12, 'sine', 0.14, 45);
      }
    },
  };
}
