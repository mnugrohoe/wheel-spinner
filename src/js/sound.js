/* Every sound is synthesized with Web Audio, so the app ships no audio files. */

const Sound = (() => {
  let ctx = null;
  let noise = null;
  let lastTick = 0;
  let enabled = true;
  let volSpin = 0.6;
  let volWin = 0.8;

  function audio() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function noiseBuffer(c) {
    if (!noise) {
      noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noise;
  }

  function env(gain, start, peak, attack, release) {
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + release);
  }

  function tone(c, out, { freq, type = "sine", at, peak, attack = 0.01, release = 0.3, filter }) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    env(g, at, peak, attack, release);
    if (filter) {
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = filter;
      osc.connect(lp).connect(g);
    } else osc.connect(g);
    g.connect(out);
    osc.start(at);
    osc.stop(at + attack + release + 0.05);
  }

  return {
    configure({ sound, volSpin: vs, volWin: vw }) {
      enabled = sound;
      volSpin = vs / 100;
      volWin = vw / 100;
    },

    /** Browsers start audio only after a user gesture: call from the draw click. */
    unlock() {
      audio();
    },

    /** One name passing the marker. Throttled so a fast spin rattles instead of buzzing. */
    tick() {
      const c = audio();
      if (!c || volSpin === 0) return;
      const now = c.currentTime;
      if (now - lastTick < 0.035) return;
      lastTick = now;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(2000, now);
      osc.frequency.exponentialRampToValueAtTime(650, now + 0.03);
      env(g, now, 0.3 * volSpin, 0.002, 0.045);
      osc.connect(g).connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    },

    countdown(n) {
      const c = audio();
      if (!c || volSpin === 0) return;
      tone(c, c.destination, { freq: n > 1 ? 660 : 990, type: "square", at: c.currentTime, peak: 0.12 * volSpin, release: n > 1 ? 0.18 : 0.4, filter: 1800 });
    },

    /** Two-note chime when a group lands in group-first mode. */
    chime() {
      const c = audio();
      if (!c || volWin === 0) return;
      const now = c.currentTime;
      tone(c, c.destination, { freq: 880, at: now, peak: 0.22 * volWin, release: 0.5 });
      tone(c, c.destination, { freq: 1318.5, at: now + 0.11, peak: 0.22 * volWin, release: 0.6 });
    },

    /** Rising "ta-da" for the winner reveal. */
    fanfare() {
      const c = audio();
      if (!c || volWin === 0) return;
      const now = c.currentTime;
      const out = c.createGain();
      out.gain.value = 0.18 * volWin;
      out.connect(c.destination);
      const notes = [[523.25, 0, 0.14], [659.25, 0.12, 0.14], [783.99, 0.24, 0.14], [1046.5, 0.36, 1.6], [659.25, 0.36, 1.6], [783.99, 0.36, 1.6]];
      for (const [freq, offset, len] of notes) {
        tone(c, out, { freq, type: "sawtooth", at: now + offset, peak: 1, attack: 0.02, release: len, filter: 2600 });
      }
    },

    /** A crowd clapping: many short band-passed noise bursts over a soft bed, denser at the start. */
    applause(duration = 3.4) {
      const c = audio();
      if (!c || volWin === 0) return;
      const now = c.currentTime;
      const buf = noiseBuffer(c);
      const out = c.createGain();
      out.gain.value = 0.6 * volWin;
      out.connect(c.destination);
      const claps = Math.round(duration * 50);
      for (let i = 0; i < claps; i++) {
        const t = now + 0.1 + Math.pow(Math.random(), 1.5) * duration;
        const fade = Math.max(0.12, 1 - (t - now) / (duration + 0.4));
        const src = c.createBufferSource();
        const bp = c.createBiquadFilter();
        const g = c.createGain();
        src.buffer = buf;
        bp.type = "bandpass";
        bp.frequency.value = 900 + Math.random() * 1700;
        bp.Q.value = 0.8 + Math.random();
        env(g, t, (0.3 + Math.random() * 0.5) * fade, 0.003, 0.05 + Math.random() * 0.06);
        let chain = src.connect(bp).connect(g);
        if (c.createStereoPanner) {
          const pan = c.createStereoPanner();
          pan.pan.value = Math.random() * 1.6 - 0.8;
          chain = chain.connect(pan);
        }
        chain.connect(out);
        src.start(t, Math.random() * 0.8, 0.15);
      }
      const bed = c.createBufferSource();
      const bf = c.createBiquadFilter();
      const bg = c.createGain();
      bed.buffer = buf;
      bed.loop = true;
      bf.type = "bandpass";
      bf.frequency.value = 1400;
      bf.Q.value = 0.5;
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.exponentialRampToValueAtTime(0.1, now + 0.4);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.4);
      bed.connect(bf).connect(bg).connect(out);
      bed.start(now);
      bed.stop(now + duration + 0.5);
    },
  };
})();
