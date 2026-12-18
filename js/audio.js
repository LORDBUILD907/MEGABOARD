/* MEGABOARD · WebAudio synth sound effects (no audio files).
   Stage 1: dice, hop, coin, boom, whoosh, capture, relic, fanfare. Stage 4 adds tape, cheers, sad trombone. */
(function () {
  const MB = (globalThis.MB = globalThis.MB || {});
  let ac = null, master = null, muted = false;

  function ctx() {
    if (!ac) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.7; master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type, vol, when, slideTo) {
    const a = ctx(); if (!a) return;
    const t = a.currentTime + (when || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, when, hp) {
    const a = ctx(); if (!a) return;
    const t = a.currentTime + (when || 0);
    const buf = a.createBuffer(1, Math.max(1, Math.floor(a.sampleRate * dur)), a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = a.createBufferSource(); s.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 800;
    const g = a.createGain(); g.gain.value = vol || 0.3;
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }

  MB.audio = {
    unlock() { ctx(); },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.7; },
    get muted() { return muted; },
    dice() { for (let i = 0; i < 7; i++) { noise(0.05, 0.25, i * 0.09 + Math.random() * 0.03, 1500 + Math.random() * 1500); tone(220 + Math.random() * 200, 0.04, 'square', 0.05, i * 0.09); } },
    land() { tone(140, 0.12, 'triangle', 0.35, 0, 70); },
    hop() { tone(380 + Math.random() * 60, 0.09, 'square', 0.12, 0, 520); },
    coin() { tone(988, 0.08, 'square', 0.18); tone(1319, 0.22, 'square', 0.18, 0.08); },
    relic() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.25, i * 0.09)); },
    boom() { noise(0.5, 0.6, 0, 100); tone(120, 0.5, 'sawtooth', 0.35, 0, 30); },
    whoosh() { noise(0.35, 0.25, 0, 400); tone(200, 0.3, 'sine', 0.15, 0, 900); },
    capture() { tone(300, 0.1, 'sawtooth', 0.3, 0, 120); noise(0.15, 0.4, 0, 300); tone(90, 0.25, 'square', 0.25, 0.08); },
    slap() { noise(0.18, 0.55, 0, 200); tone(80, 0.22, 'square', 0.4, 0, 40); },
    tape() { noise(0.45, 0.28, 0, 2500); for (let i = 0; i < 5; i++) tone(900 + i * 60, 0.03, 'square', 0.05, i * 0.05); },
    tick() { tone(1200, 0.03, 'square', 0.08); },
    fanfare() { [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'square', 0.2, i * 0.13)); }
  };
})();
