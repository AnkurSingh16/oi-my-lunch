// All sound is synthesised here; there are no recordings.
const Sound = (() => {
  let ac, out, music, muted = false, beat = 0, next = 0, timer;
  function on() {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : .5; out.connect(ac.destination);
      music = ac.createGain(); music.gain.value = .32; music.connect(out);
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }
  function note(f, t, len, type = 'triangle', vol = .3, to, dest = out) {
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(dest); o.start(t); o.stop(t + len + .02);
  }
  function noise(t, len, freq, vol, dest = out) {
    if (!ac) return;
    const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(dest); s.start(t);
  }
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  const BASS = [43, 43, 50, 43, 48, 48, 55, 48, 40, 40, 47, 40, 45, 45, 50, 54];
  const TUNE = [67, 0, 71, 74, 0, 72, 0, 71, 64, 0, 67, 71, 0, 69, 0, 66, 67, 0, 71, 76, 0, 74, 0, 79, 76, 0, 74, 71, 0, 69, 66, 0];
  function schedule() {
    while (ac && next < ac.currentTime + .25) {
      const e = 60 / 138 / 2;
      if (beat % 2 === 0) note(hz(BASS[(beat / 2) % 16]), next, .22, 'square', .16, 0, music);
      else noise(next, .05, 7000, .25, music);
      if (beat % 4 === 0) note(120, next, .12, 'sine', .6, 45, music);
      const m = TUNE[beat % 32]; if (m) note(hz(m), next, .2, 'triangle', .3, 0, music);
      beat++; next += e;
    }
  }
  function play() { if (!ac) return; stop(); next = ac.currentTime + .06; beat = 0; timer = setInterval(schedule, 80); }
  function stop() { clearInterval(timer); timer = 0; }
  let run = 0, last = 0;
  const fx = {
    coin(t) { run = t - last < .35 ? Math.min(run + 1, 9) : 0; last = t; note(hz(79 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][run]), t, .13, 'triangle', .3); },
    jump(t) { note(280, t, .18, 'sine', .3, 620); }, roll(t) { noise(t, .22, 900, .5); }, switch(t) { noise(t, .08, 2200, .3); }, land(t) { note(120, t, .08, 'sine', .35, 60); },
    stumble(t) { note(180, t, .25, 'sawtooth', .25, 70); noise(t, .2, 500, .6); }, shield(t) { note(500, t, .35, 'triangle', .3, 160); },
    power(t) { [67, 71, 74, 79].forEach((n, i) => note(hz(n), t + i * .06, .18, 'square', .13)); },
    day(t) { fx.snack(t); }, perk(t) { fx.snack(t); }, win(t) { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => note(hz(n), t + .35 + i * .1, .4, 'triangle', .3)); },
    snack(t) { [72, 76, 79, 84].forEach((n, i) => note(hz(n), t + i * .08, .25, 'triangle', .3)); },
    station(t) { [76, 72, 79].forEach((n, i) => note(hz(n), t + i * .16, .5, 'sine', .28)); },
    horn(t) { [311, 370, 466].forEach(f => note(f, t, .55, 'sawtooth', .07)); }, squawk(t) { for (let i = 0; i < 3; i++) note(1500 - i * 200, t + i * .09, .08, 'square', .14, 900); },
    over(t) { [67, 63, 60, 55].forEach((n, i) => note(hz(n), t + i * .14, .3, 'triangle', .3)); noise(t, .3, 300, .9); },
  };
  return {
    on, play, stop, sfx: n => ac && ac.state === 'running' && fx[n] && fx[n](ac.currentTime),
    get muted() { return muted; }, set muted(m) { muted = m; if (out) out.gain.value = m ? 0 : .5; },
  };
})();
