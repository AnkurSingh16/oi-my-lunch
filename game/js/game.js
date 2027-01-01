// Draws the rules' state, reads swipes, runs the screens.
(async () => {
  const $ = id => document.getElementById(id), R = Rules, M = Models, T = THREE, C = M.C;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = { get(k) { try { return JSON.parse(localStorage.getItem('oimylunch.' + k) ?? localStorage.getItem('lunchline.' + k)); }  /* second key: the first prototype */ catch { return null; } }, set(k, v) { try { localStorage.setItem('oimylunch.' + k, JSON.stringify(v)); } catch {} } };
  await Promise.race([document.fonts.load('800 40px "Sofia Sans Condensed"').catch(() => {}), new Promise(r => setTimeout(r, 1500))]);

  // ---------- Stage ----------
  let gl;
  try { gl = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
  catch { $('load').textContent = 'This browser can’t show 3D graphics. Try Safari or Chrome.'; return; }
  let ratio = Math.min(devicePixelRatio || 1, 2);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(70, 1, .1, 600);
  scene.fog = new T.Fog(0xffffff, 70, 185);
  const hemi = new T.HemisphereLight(0xffffff, 0xc9a7d8, 2), sun = new T.DirectionalLight(0xfff0d8, 2);
  sun.position.set(-5, 9, 6); scene.add(hemi, sun);
  const sky = new T.Mesh(new T.SphereGeometry(400, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 a,b; varying float h; void main(){ gl_FragColor = vec4(mix(b,a,smoothstep(-.02,.42,h)),1.); \n#include <colorspace_fragment>\n }' }));
  sky.renderOrder = -2; scene.add(sky);
  const city = M.skyline(); city.position.set(0, -34, -330); city.renderOrder = -1; scene.add(city);
  const hills = M.ridge(); hills.position.set(0, -30, -300); hills.renderOrder = -1; scene.add(hills);
  const water = new T.Mesh(new T.PlaneGeometry(700, 500, 1, 60), M.curved(new T.MeshLambertMaterial({ color: 0x17a7ad })));
  water.rotation.x = -Math.PI / 2; water.position.set(0, M.WATER, -180); water.frustumCulled = false; scene.add(water);
  let base = 70;
  function size() {
    const w = innerWidth, h = innerHeight; gl.setPixelRatio(ratio); gl.setSize(w, h, false);
    cam.aspect = w / h;                         // keep all three tracks in view on a narrow phone
    base = Math.max(58, Math.min(80, 2 * Math.atan(Math.tan(22 * Math.PI / 180) / cam.aspect) * 180 / Math.PI));
  }
  addEventListener('resize', size); size();

  const MOOD = {
    day:    { top: 0x4aa8ee, low: 0xffe3c4, hemi: 2.1, sun: 2.3 },
    yard:   { top: 0x5b9fe6, low: 0xffd2a8, hemi: 2.0, sun: 2.4 },
    under:  { top: 0x2b2148, low: 0x3a2d5e, hemi: 2.3, sun: .7 },
    bridge: { top: 0x6f86e8, low: 0xffc3a0, hemi: 2.1, sun: 2.4, near: 95, far: 330 },
    bay:    { top: 0x3c9fee, low: 0xffe6cd, hemi: 2.1, sun: 2.4, near: 95, far: 330 },
    bush:   { top: 0x4c9fe4, low: 0xf6e6c6, hemi: 2.0, sun: 2.4, back: 'hills' },
    beach:  { top: 0x2494ee, low: 0xd9f1f4, hemi: 2.2, sun: 2.5, near: 90, far: 280, back: 'sea' },
    cliffs: { top: 0x5a92de, low: 0xd3dcf6, hemi: 2.0, sun: 2.3, near: 80, far: 260, back: 'hills' },
  };
  for (const m of Object.values(MOOD)) { m.near = m.near || 70; m.far = m.far || 185; m.top = new T.Color(m.top); m.low = new T.Color(m.low); }
  const now = { top: MOOD.day.top.clone(), low: MOOD.day.low.clone(), hemi: 2.1, sun: 2.3, near: 70, far: 185 };

  // ---------- What scenery goes where ----------
  // m 0 and 9 are the two halves of a station; 1 to 8 are the track between.
  function chunkAt(i) {
    const line = R.LINES[g.line], m = ((i % 10) + 10) % 10, n = Math.floor(i / 10), a = R.stop(n), b = R.stop(n + 1), leg = line.legs[Math.min(a, b)], back = b < a;
    if (i < 0 || m === 0 || m === 9) {
      const at = i < 0 ? 0 : m === 9 ? b : a, name = line.stops[at], under = line.under.includes(at), look = name === 'Milsons Point' ? 'harbour' : line.look;
      return { key: 'st' + name + under, make: () => M.station(name, under, look), mood: under ? 'under' : { harbour: 'bridge', coast: at === 5 ? 'beach' : 'day', bush: 'bush', town: name === 'Central' ? 'yard' : 'day' }[look] };
    }
    const v = m % 3;
    switch (leg) {
      case 'terrace': return { key: 'ter' + v, make: () => M.terraces(11 + v * 7), mood: 'day' };
      case 'yard': return { key: 'yard' + v, make: () => M.yards(3 + v), mood: 'yard' };
      case 'bay': return { key: 'bay' + v, make: () => M.viaduct(20 + v), mood: 'bay', wet: true };
      case 'river': return { key: 'river' + v, make: () => M.viaduct(40 + v, true), mood: 'bush', wet: true };
      case 'bush': return { key: 'bush' + v, make: () => M.bush(60 + v), mood: 'bush' };
      case 'beach': return { key: 'beach' + v, make: () => M.beach(80 + v), mood: 'beach' };
      case 'cliffs': return { key: 'cliffs' + v, make: () => M.cliffs(3 + v), mood: 'cliffs' };
    }
    const q = back ? 9 - m : m;
    if (leg === 'bridge' && q > 2) return { key: 'bridge', make: M.bridge, mood: 'bridge', wet: true, first: back ? n * 10 + 1 : n * 10 + 3 };
    return { key: leg === 'tunA' ? 'tunA' : 'tunB', make: () => M.tunnel(leg !== 'tunA'), mood: 'under' };
  }

  // ---------- Pools ----------
  const protos = {}, idle = {};
  function take(key, make) {
    const p = idle[key] || (idle[key] = []);
    let o = p.pop();
    if (!o) { const q = protos[key]; o = q ? q.clone() : (protos[key] = make()); o.userData.key = key; scene.add(o); }
    o.visible = true; return o;
  }
  function drop(o) { o.visible = false; idle[o.userData.key].push(o); }
  const chunks = new Map(), things = new Map();
  const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,246,200,.95)'); g.addColorStop(.25, 'rgba(255,236,160,.4)'); g.addColorStop(1, 'rgba(255,230,150,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return M.curved(new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); })();
  const cars = {}; const carOf = (p, f) => (cars[p + '' + f] || (cars[p + '' + f] = M.car(p, f))).clone();
  function trainModel(it) {
    const g = new T.Group(), n = Math.round(it.len / R.CAR);
    for (let i = 0; i < n; i++) { const c = carOf(it.paint, i === 0); c.position.z = -i * R.CAR; g.add(c); }
    if (it.ramp) { const r = M.rampModel(); r.position.z = R.RAMP; g.add(r); }
    if (it.k) for (const s of [-1, 1]) { const h = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), halo); h.position.set(s * .82, 1.2, .6); g.add(h); }
    return g;
  }
  function modelFor(it) {
    if (it.kind === 'train') return take(`train${it.paint}-${it.len}-${it.ramp ? 1 : 0}-${it.k ? 1 : 0}`, () => trainModel(it));
    if (it.kind === 'power') return take('pw' + it.type, () => { const g = new T.Group(); g.add(M.power(it.type)); return g; });
    if (it.kind === 'magpie') { const p = idle.magpie || (idle.magpie = []); let o = p.pop(); if (!o) { const m = M.magpie(); o = m.root; o.userData = { key: 'magpie', wl: m.wl, wr: m.wr }; scene.add(o); } o.visible = true; return o; }
    return take(it.kind, { low: M.low, high: M.high, block: M.blockModel }[it.kind]);
  }
  const coinMat = M.curved(new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x7a4a00 }));
  const coinMesh = new T.InstancedMesh(M.coinGeo(), coinMat, 220); coinMesh.frustumCulled = false; scene.add(coinMesh);
  const rings = [0, 1, 2].map(() => {
    const q = new T.Group(), flat = (geo, color, opacity) => { const m = new T.Mesh(geo, M.curved(new T.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false }))); m.rotation.x = -Math.PI / 2; q.add(m); };
    flat(new T.CircleGeometry(1.05, 28), C.coral, .7); flat(new T.RingGeometry(1.05, 1.35, 28), C.white, .95); q.visible = false; scene.add(q); return q;
  });
  const bits = [], bitMesh = new T.InstancedMesh(new T.BoxGeometry(.13, .13, .13), M.curved(new T.MeshBasicMaterial()), 90); bitMesh.frustumCulled = false; scene.add(bitMesh);
  for (let i = 0; i < 90; i++) bitMesh.setColorAt(i, new T.Color(1, 1, 1));
  function burst(x, y, z, cols, n, pow = 4) {
    for (let i = 0; i < n && bits.length < 90; i++) bits.push({ x, y, z, vx: (Math.random() - .5) * pow * 1.6, vy: Math.random() * pow, vz: (Math.random() - .6) * pow, t: .5 + Math.random() * .4, c: new T.Color(cols[i % cols.length]) });
  }

  const me = M.runner(); scene.add(me.root);
  const bird = M.ibis(); scene.add(bird.root); bird.root.scale.setScalar(1.15);
  const blob = new T.Mesh(new T.CircleGeometry(.5, 20), M.curved(new T.MeshBasicMaterial({ color: 0x1d1b33, transparent: true, opacity: .38, depthWrite: false }))); blob.rotation.x = -Math.PI / 2; scene.add(blob);
  const bubble = new T.Mesh(new T.SphereGeometry(1.15, 20, 14), M.curved(new T.MeshBasicMaterial({ color: 0x52f0e4, transparent: true, opacity: .22, depthWrite: false }))); scene.add(bubble);

  // ---------- Game flow ----------
  let g = R.create(7, 0), mode = 'title', clock = 0, phase = 0, deadFor = 0, shake = 0, gap = 15, birdX = 0, birdY = 4, honked = new Set();
  // ---------- Saved progress (this device only) ----------
  const old = store.get('best') || 0;             // from the first prototype
  const blank = () => ({ v: 1, best: {}, runs: 0, metres: 0, stations: 0, coins: 0, snacks: 0, line: 0, won: {} });
  const P = Object.assign(blank(), old ? { best: { harbour: old } } : {}, store.get('progress'));
  const save = () => store.set('progress', P), num = n => Math.floor(n).toLocaleString('en-AU');
  const isOpen = i => P.stations >= R.LINES[i].opens;
  let pickNow = Math.max(0, Math.min(R.LINES.length - 1, P.line | 0));
  function build() {                              // make this line's scenery now, so nothing hitches mid-run
    for (let i = 0; i < 100; i++) { const c = chunkAt(i); if (!protos[c.key]) drop(take(c.key, c.make)); }
  }
  function pick(i) {
    pickNow = (i + R.LINES.length) % R.LINES.length; clear(); g = R.create(7, pickNow); build();
    const l = R.LINES[pickNow], ok = isOpen(pickNow), best = P.best[l.id], left = l.opens - P.stations;
    text('lineName', l.name); text('lineEnds', l.stops[0] + ' to ' + l.stops[5]);
    text('lineBest', ok ? best ? (P.won[l.id] ? '★ Week won. Best: ' : 'Your best: ') + num(best) : 'No runs yet' : `Reach ${left} more station${left === 1 ? '' : 's'} to open`);
    $('go').disabled = !ok; text('go', ok ? 'Chase that ibis' : 'Not open yet');
    if (ok) { P.line = pickNow; save(); }
  }
  $('prev').onclick = () => pick(pickNow - 1); $('nextLine').onclick = () => pick(pickNow + 1);
  function home() { mode = 'title'; me.root.rotation.set(0, 0, 0); deadFor = 0; pick(pickNow); show('title'); }

  const lessons = store.get('lessons') || { up: 0, down: 0, side: 0 };
  const show = (...ids) => ['hud', 'title', 'paused', 'over', 'board', 'won'].forEach(i => { $(i).hidden = !ids.includes(i); });
  const text = (id, v) => { v = String(v); if ($(id).textContent !== v) $(id).textContent = v; };
  function clear() { for (const o of things.values()) drop(o); things.clear(); for (const o of chunks.values()) drop(o); chunks.clear(); honked.clear(); }
  function start() {
    Sound.on(); Sound.play(); clear(); g = R.create((Math.random() * 1e9) | 0, pickNow); mode = 'play'; deadFor = 0; shake = 0; gap = 9; hintNow = null; $('hint').hidden = true;
    me.root.rotation.set(0, 0, 0); show('hud'); toast('Oi! My lunch!'); wasBest = P.best[R.LINES[pickNow].id] || 0; winFor = caught = 0; soon = { at: clock + 1.7, t: dayLine(0) };
  }
  // The day's name, then what is new about it.
  let soon = null, winFor = 0, caught = 0, wasBest = 0;
  const dayLine = d => d < 5 ? R.DAYS[d].name + ': ' + R.DAYS[d].tip : 'Overtime: how far can you go?';
  // Bank the score as it stands, so closing the page mid-run never loses it.
  function bank() { const l = R.LINES[g.line], s = Math.floor(g.score); if (s > (P.best[l.id] || 0)) { P.best[l.id] = s; save(); } }
  addEventListener('pagehide', () => { if (mode === 'play' || mode === 'paused' || mode === 'won') bank(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (mode === 'play' || mode === 'paused')) bank(); });
  function win() {
    const l = R.LINES[g.line]; mode = 'won'; Sound.stop(); P.won[l.id] = 1; save(); bank();
    text('wonText', `Five days, one whole lunch. The ${l.name} is yours, with ${num(g.score)} points so far.`);
    $('lunch').replaceChildren(...R.LUNCH.map(n => { const i = document.createElement('li'); i.textContent = n; return i; })); show('won');
  }
  $('overtime').onclick = () => { mode = 'play'; Sound.on(); Sound.play(); show('hud'); toast(dayLine(5)); };
  const stopRun = why => { g.over = why; finish(); };
  $('wonEnd').onclick = () => stopRun('won'); $('endRun').onclick = () => stopRun('stopped');
  function toast(t) { const e = $('toast'); e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  function pause() { if (mode !== 'play') return; mode = 'paused'; Sound.stop(); show('hud', 'paused'); }
  function resume() { if (mode !== 'paused') return; mode = 'play'; Sound.on(); Sound.play(); show('hud'); }
  function finish() {
    mode = 'over';
    const l = R.LINES[g.line], s = Math.floor(g.score), was = wasBest, rec = s > was, shut = R.LINES.filter((_, i) => !isOpen(i));
    if (s > (P.best[l.id] || 0)) P.best[l.id] = s;
    P.runs++; P.metres += Math.floor(g.dist); P.stations += g.stations; P.coins += g.coins; P.snacks += g.snacks; save(); Board.afterRun(rec);
    const opened = shut.filter(x => P.stations >= x.opens).map(x => x.name);
    shareUp(l, s);
    const why = { train: ['Train wins', 'Trains can’t swerve. You can.'], block: ['Track work', 'That sandstone has been there since Tuesday.'], escaped: ['Lunch is gone', g.trip === 'magpie' ? 'A magpie swooped you. Swipe down to slide under it.' : 'Two stumbles in a row and the ibis got away.'],
      won: ['Week won', 'Full lunch, no regrets. Same time Monday?'], stopped: ['Home early', 'The ibis says thanks.'] }[g.over];
    const d = R.dayAt(g.dist), far = g.over === 'won' ? '' : g.won ? ' You won the week and ran overtime.' : d ? ` You made it to ${R.DAYS[d].name}.` : '';
    text('why', why[0]); text('whyText', why[1] + far); text('final', num(s)); text('record', opened.length ? opened.join(' and ') + ' is now open!' : l.name + (rec ? ': new best!' : ': your best is ' + num(was)));
    text('fCoins', g.coins); text('fStations', g.stations); text('fSnacks', g.snacks + ' of 5'); show('over');
  }
  // ---------- Sharing: the player's own device or GitHub account does the posting ----------
  let shareText = '';
  function shareUp(l, s) {
    const cfg = window.GAME_CONFIG || {};
    shareText = `I scored ${num(s)} on the ${l.name} in Oi! My Lunch, ${g.won ? 'won the whole week and got all my lunch back!' : `made it to ${R.DAYS[R.dayAt(g.dist)].name}, and the ibis still has ${g.snacks ? 'some of ' : ''}my lunch.`}` + (cfg.url ? ' ' + cfg.url : '');
    text('share', 'Share'); $('github').hidden = !cfg.repo;
    if (cfg.repo) $('github').href = `https://github.com/${cfg.repo}/discussions/new?category=show-and-tell&title=${encodeURIComponent(`${num(s)} on the ${l.name}`)}&body=${encodeURIComponent(shareText + '\n\n**How was it?** Tell us what you liked and what felt off.\n')}`;
  }
  $('share').onclick = async () => {
    if (navigator.share) try { return await navigator.share({ text: shareText }); } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(shareText); text('share', 'Copied'); } catch { text('whyText', shareText); text('share', 'Copy above'); }
  };
  $('home').onclick = home;
  const tips = (window.GAME_CONFIG || {}).tips; for (const a of document.querySelectorAll('.tip')) { a.hidden = !tips; if (tips) a.href = tips; }
  $('go').onclick = $('again').onclick = start; $('pause').onclick = pause; $('resume').onclick = resume;
  const setMute = m => { Sound.muted = m; $('waves').setAttribute('d', m ? 'M17 9l5 6M22 9l-5 6' : 'M17 9a4 4 0 0 1 0 6'); };
  setMute(!!store.get('mute')); $('mute').onclick = () => { setMute(!Sound.muted); store.set('mute', Sound.muted); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // ---------- Swipes and keys ----------
  let touch = null;
  const act = a => { if (mode === 'play') R.input(g, a); else if (mode === 'title' && (a === 'left' || a === 'right')) pick(pickNow + (a === 'left' ? 1 : -1)); };
  addEventListener('pointerdown', e => { if (e.target.closest('button,a')) return; touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => {
    if (!touch || e.pointerId !== touch.id) return;
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    if (!touch.done) act(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
    touch.done = true;
  });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { touch = null; });
  document.addEventListener('touchmove', e => { if (!e.target.closest('#rows')) e.preventDefault(); }, { passive: false });
  addEventListener('keydown', e => {
    const a = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ' ': 'up', ArrowDown: 'down', s: 'down' }[e.key];
    if (e.key === 'Escape' || e.key === 'p') return mode === 'paused' ? resume() : pause();
    if (mode === 'title' && e.key.startsWith('Arrow') && (a === 'left' || a === 'right')) return pick(pickNow + (a === 'left' ? -1 : 1));
    if (a && mode === 'play') { e.preventDefault(); if (!e.repeat) act(a); }
  });

  // First-run lessons appear just before the move is needed.
  let hintNow = null;
  function hints() {
    let need = null;
    for (const it of g.items) {
      if (it.hit || it.lane !== g.lane || it.ramp) continue;
      // Up and down show only once it is time to move: any sooner and a quick reaction lands too early.
      const t = (it.s - g.dist) / g.v; if (t < .12 || t > (it.kind === 'magpie' ? R.SWOOP : it.kind === 'low' || it.kind === 'high' ? 1 : 1.5)) continue;
      need = it.kind === 'low' ? 'up' : it.kind === 'high' ? 'down' : it.kind === 'magpie' ? (g.roll > 0 ? null : 'bird') : (it.kind === 'train' || it.kind === 'block') && g.y < 2 ? 'side' : null;
      if (need) break;
    }
    if (need === hintNow) return;
    if (hintNow && hintNow !== 'bird' && !(g.grace > 0)) { lessons[hintNow]++; store.set('lessons', lessons); }   // a stumble is not a lesson learned
    hintNow = need === 'bird' || need && lessons[need] < 3 ? need : null;
    $('hint').hidden = !hintNow;
    if (hintNow) $('hint').firstElementChild.textContent = { up: 'Swipe up to jump', down: 'Swipe down to slide', bird: 'Magpie! Swipe down to slide', side: 'Swipe across to switch track' }[hintNow];
  }

  function hear() {
    for (const e of g.events) {
      if (mode !== 'play') continue;
      Sound.sfx(e.t);
      if (e.t === 'coin') burst(e.x, e.y, 0, [C.gold, 0xfff3b0], 5, 3.5);
      if (e.t === 'stumble') { shake = .35; burst(g.x, g.y + .8, -.4, [C.white, C.coral, C.gold], 14, 6); toast('Careful! The ibis is pulling away'); }
      if (e.t === 'shield') { shake = .25; burst(g.x, g.y + 1, 0, [0x52f0e4, C.white], 20, 7); toast('Umbrella saved you'); }
      if (e.t === 'power') toast({ coffee: 'Flat white! Double points', magnet: 'Coin magnet', shield: 'Umbrella up' }[e.type]);
      if (e.t === 'perk') toast('Flat white finished! +250');
      if (e.t === 'station') toast(e.name + ' +200');
      if (e.t === 'day') { caught = 1.6; burst(g.x, g.y + 2, -2, [C.gold, C.coral, C.white, C.violet], 40, 9); toast(`${e.item} back! ${e.n} of 5`); if (e.n < 5) soon = { at: clock + 1.7, t: dayLine(e.n) }; }
      if (e.t === 'win') winFor = 1.3;
      if (e.t === 'over') { shake = .6; Sound.stop(); burst(g.x, g.y + .9, -.3, [C.gold, C.coral, C.white, C.violet], 30, 8); $('hint').hidden = true; }
    }
    g.events.length = 0;
  }

  // ---------- Drawing ----------
  const O = new T.Object3D(), ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  function draw(dt) {
    const i0 = Math.floor(g.dist / R.CHUNK), here = chunkAt(i0 + (g.dist % R.CHUNK > 15 ? 1 : 0)), mood = MOOD[here.mood];
    const want = new Map();
    for (let i = i0 - 1; i <= i0 + 5; i++) {
      const c = chunkAt(i);
      if (c.first != null) want.set('b' + c.first, [c, c.first]); else want.set('c' + i, [c, i]);
      const under = q => chunkAt(q).mood === 'under'; if (under(i) && !under(i - 1)) want.set('p' + i, [{ key: 'portal', make: M.portal }, i]);
    }
    for (const [k, o] of chunks) if (!want.has(k)) { drop(o); chunks.delete(k); }
    for (const [k, [c, i]] of want) {
      let o = chunks.get(k); if (!o) chunks.set(k, o = take(c.key, c.make));
      o.position.z = g.dist - i * R.CHUNK;
    }
    const k = mode === 'title' ? 60 : 3.5;
    now.top.lerp(mood.top, 1 - Math.exp(-k * dt)); now.low.lerp(mood.low, 1 - Math.exp(-k * dt));
    now.hemi = ease(now.hemi, mood.hemi, k, dt); now.sun = ease(now.sun, mood.sun, k, dt);
    sky.material.uniforms.a.value.copy(now.top); sky.material.uniforms.b.value.copy(now.low); scene.fog.color.copy(now.low); scene.fog.near = now.near = ease(now.near, mood.near, 1.5, dt); scene.fog.far = now.far = ease(now.far, mood.far, 1.5, dt); hemi.intensity = now.hemi; sun.intensity = now.sun;
    water.visible = [...want.values()].some(([c]) => c.wet);
    const far = here.mood === 'under' ? '' : mood.back || 'city'; city.visible = far === 'city'; hills.visible = far === 'hills'; hills.position.x = camX * .5;
    M.bend.value.x = Math.sin(g.dist / 190) * .00045;

    // items
    const seen = new Set(); let nc = 0, nr = 0, veer = 0;
    for (const it of g.items) {
      const z = g.dist - R.at(g, it);
      if (it.kind === 'coin') {
        if (z < -170 || nc >= 220 || it.hit) continue;
        O.position.set(it.x, it.y + Math.sin(clock * 4 + it.s) * .06, z); O.rotation.set(0, clock * 3.4 + it.s * .35, 0); O.scale.setScalar(1); O.updateMatrix(); coinMesh.setMatrixAt(nc++, O.matrix); continue;
      }
      if (z < -190) continue;
      if (it.hit && it.kind === 'power') continue;
      seen.add(it.id);
      let o = things.get(it.id); if (!o) { things.set(it.id, o = modelFor(it)); o.rotation.set(0, 0, 0); }
      o.position.set(it.x, 0, z);
      if (it.kind === 'power') { o.position.y = 1.15 + Math.sin(clock * 3) * .12; o.rotation.y = clock * 2.2; o.scale.setScalar(1.15); }
      if (it.kind === 'magpie') {
        // Circles while far away, then lines up with its track well before it arrives. The ring marks where it will pass.
        const far = Math.max(0, -z - 6), f = Math.sin(clock * 16) * .6; o.position.y = 1.65 + Math.min(4, Math.max(0, far - 8) * .06); o.position.x = it.x + Math.sin(far * .12) * 1.6 * Math.min(1, Math.max(0, far - 50) / 20);
        o.userData.wl.rotation.z = -f; o.userData.wr.rotation.z = f; o.rotation.x = Math.min(.45, far * .012); o.scale.setScalar(1.5);
        const to = it.s - g.dist; if (nr < rings.length && !it.hit && to > -1 && to < g.v * 3) { if (to > 0 && to < g.v * (R.SWOOP + .7)) veer = it.x > 1 ? -2.8 : 2.8; const q = rings[nr++]; q.visible = true; q.position.set(it.x, .27, -to); q.scale.setScalar(calm ? 1 : 1 + Math.sin(clock * 10) * .1); }
      }
      if (it.hit && it.kind !== 'magpie') { it.fall = Math.min(1.5, (it.fall || 0) + dt * 6); o.rotation.x = -it.fall; }
      if (it.k && mode === 'play' && !honked.has(it.id) && z > -75) { honked.add(it.id); Sound.sfx(it.kind === 'train' ? 'horn' : 'squawk'); }
    }
    for (const [id, o] of things) if (!seen.has(id)) { drop(o); things.delete(id); }
    for (; nr < rings.length; nr++) rings[nr].visible = false;
    coinMesh.count = nc; coinMesh.instanceMatrix.needsUpdate = true;
    let nb = 0;
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t -= dt; if (b.t <= 0) { bits.splice(i, 1); continue; } b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; }
    for (const b of bits) { O.position.set(b.x, b.y, b.z); O.rotation.set(b.t * 9, b.t * 7, 0); O.scale.setScalar(Math.min(1, b.t * 3)); O.updateMatrix(); bitMesh.setMatrixAt(nb, O.matrix); bitMesh.setColorAt(nb++, b.c); }
    bitMesh.count = nb; bitMesh.instanceMatrix.needsUpdate = true; bitMesh.instanceColor.needsUpdate = true;

    // runner
    const dx = R.laneX(g.lane) - g.x, { root, hips, torso, head, tie, arms, legs } = me;
    root.position.set(g.x, g.y, 0); hips.position.y = .82; hips.rotation.set(0, 0, 0); torso.rotation.set(-.16, 0, 0); head.rotation.set(.1, -dx * .12, 0);
    if (!g.over) {
      phase += dt * (8.5 + g.v * .28); root.rotation.set(0, -dx * .13, -dx * .07);
      const s = Math.sin(phase);
      if (g.roll > 0) {
        hips.position.y = .42; hips.rotation.x = -(1 - g.roll / .7) * Math.PI * 2; torso.rotation.x = -1.1; head.rotation.x = -.6;
        legs.forEach(([a, b]) => { a.rotation.x = 1.9; b.rotation.x = -2.2; }); arms.forEach(([a, b]) => { a.rotation.x = 1.4; b.rotation.x = 1.2; });
      } else if (g.air) {
        legs[0][0].rotation.x = 1.25; legs[0][1].rotation.x = -1.5; legs[1][0].rotation.x = -.35; legs[1][1].rotation.x = -.9;
        arms.forEach(([a, b], i) => { a.rotation.x = i ? -.7 : 2.2; b.rotation.x = .7; a.rotation.z = (i ? 1 : -1) * .5; });
      } else {
        hips.position.y = .8 + Math.abs(Math.cos(phase)) * .07; torso.rotation.y = s * .16;
        legs.forEach(([a, b], i) => { const p = i ? -s : s, q = Math.cos(phase + (i ? Math.PI : 0)); a.rotation.x = p * .95 + .15; b.rotation.x = -.25 - Math.max(0, q) * 1.35; });
        arms.forEach(([a, b], i) => { a.rotation.x = (i ? s : -s) * .95; b.rotation.x = 1.45; a.rotation.z = (i ? 1 : -1) * .16; });
      }
      tie.rotation.x = -.1 - Math.sin(clock * 13) * .18; tie.rotation.y = Math.sin(clock * 9) * .3;
      if (g.wobble > 6.3) root.rotation.z += Math.sin(clock * 30) * .12;
    } else {                                    // sat down hard
      const q = Math.min(1, deadFor * 4); root.position.z = q * 1.1; root.position.y = g.y + Math.sin(q * Math.PI) * .5; hips.position.y = .82 - q * .55; torso.rotation.x = q * .35; hips.rotation.x = 0;
      legs.forEach(([a, b], i) => { a.rotation.x = q * 1.45; b.rotation.x = -q * .1; a.rotation.z = (i ? 1 : -1) * q * .25; }); arms.forEach(([a, b], i) => { a.rotation.x = -q * .7; b.rotation.x = .2; a.rotation.z = (i ? 1 : -1) * .4; }); head.rotation.x = q * .25;
    }
    blob.position.set(g.x, g.ground + .22, root.position.z); blob.scale.setScalar(Math.max(.45, 1 - (g.y - g.ground) * .22));
    bubble.visible = g.shield; bubble.position.set(g.x, g.y + .95, 0); bubble.scale.setScalar(1 + Math.sin(clock * 5) * .03);

    // ibis: closer on a flat white, further after a stumble
    gap = ease(gap, g.over ? 60 : caught > 0 ? 3.5 : g.coffee > 0 ? 6.5 : g.wobble > 0 ? 22 : 13, g.over ? 1.2 : 1.8, dt);
    birdX = ease(birdX, g.x * .8 + (veer || Math.sin(clock * 1.1) * 1.1), veer ? 5 : 2.2, dt);   // the ibis gets out of a magpie's way, so you can see it
    birdY = ease(birdY, g.ground * .75 + 3.5 + Math.sin(clock * 2.3) * .35 + (g.over ? 6 : 0), 2.5, dt);
    bird.root.position.set(birdX, birdY, -gap); const fl = Math.sin(clock * 11); bird.wl.rotation.z = -.15 - fl * .75; bird.wr.rotation.z = .15 + fl * .75;
    bird.root.rotation.set(.05, Math.sin(clock * 1.1 + 1.6) * -.25, Math.cos(clock * 1.1) * .16); bird.root.position.y -= fl * .12; bird.bag.rotation.x = Math.sin(clock * 5) * .25;

    // camera
    camY = ease(camY, g.y > g.ground + .1 && g.ground < 1 ? g.y * .35 : g.y, 6, dt); camX = ease(camX, g.x * .74, 11, dt);
    shake = Math.max(0, shake - dt); const j = calm ? 0 : shake * .5;
    cam.position.set(camX + (Math.random() - .5) * j, camY + 4.35 + (Math.random() - .5) * j, 6.6); cam.lookAt(camX * 1.04, camY + 1.5, -7);
    // on the title screen, lift the scene clear of the panel
    lift = mode === 'title' ? (innerHeight < 720 ? .2 : .1) : ease(lift, 0, 4, dt);
    if (lift > .002) cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * lift, innerWidth, innerHeight); else cam.clearViewOffset();
    const fov = base + (g.coffee > 0 && !calm ? 9 : 0); cam.fov = ease(cam.fov, fov, 5, dt); cam.updateProjectionMatrix();
    sky.position.copy(cam.position); city.position.x = camX * .5;
    gl.render(scene, cam);
  }
  let camY = 0, camX = 0, lift = .1;

  function hud() {
    text('score', Math.floor(g.score).toLocaleString('en-AU')); text('coins', g.coins);
    const n = Math.floor((g.dist + 30) / R.LEG), d = R.dayAt(g.dist); text('day', (d < 5 ? R.DAYS[d].name : 'Overtime') + ', next stop'); text('next', R.stationName(g.line, n + 1)); $('prog').style.transform = `scaleX(${((g.dist + 30) % R.LEG) / R.LEG})`;
    const p = []; if (g.wobble > 0) p.push('<span class="warn">Don’t trip again</span>'); if (g.coffee > 0) p.push(`<span>Flat white ${Math.ceil(g.coffee)}</span>`); if (g.magnet > 0) p.push(`<span>Magnet ${Math.ceil(g.magnet)}</span>`); if (g.shield) p.push('<span>Umbrella</span>');
    const h = p.join(''); if (h !== hud.last) $('powers').innerHTML = hud.last = h;
  }

  let last = performance.now(), slow = 0, frames = 0, tried = 0, tune = 0; const full = ratio;
  function frame(t) {
    requestAnimationFrame(frame);
    const raw = (t - last) / 1000; last = t; if (mode === 'paused' || mode === 'board' || mode === 'won') return;
    const dt = Math.min(.05, Math.max(0, raw)); clock += dt;
    if (mode === 'title') { R.bot(g); if (g.over) { clear(); g = R.create(7, pickNow); } }
    for (let left = dt; left > 1e-5; left -= 1 / 60) R.step(g, Math.min(left, 1 / 60));
    if (window.__auto && mode === 'play') R.bot(g);
    caught = Math.max(0, caught - dt); if (soon && clock >= soon.at) { if (mode === 'play' && !g.over) toast(soon.t); soon = null; }
    if (mode === 'play' && winFor > 0 && !g.over && (winFor -= dt) <= 0) { winFor = 0; hear(); draw(dt); hud(); return win(); }
    if (mode === 'play') { hints(); hud(); if (g.over && (deadFor += dt) > 1.1) finish(); }
    hear(); draw(dt);
    // drop resolution if the phone can't keep up; undo it if that didn't help (a 30 fps cap)
    if (raw < .2 && tune < 3) {
      slow += raw;
      if (++frames === 90) {
        const avg = slow / 90; slow = frames = 0;
        if (tried && avg > tried * .88) { ratio = full; tune = 3; size(); }
        else if (avg > .021 && ratio > 1) { tried = avg; ratio = Math.max(1, ratio - .5); tune++; size(); } else tried = 0;
      }
    }
  }

  let from = 'title';
  Board.init({
    P, save, lines: R.LINES, line: () => mode === 'title' ? pickNow : g.line,
    fresh() { delete P.uid; Object.assign(P, blank()); save(); },
    open() { from = mode; mode = 'board'; show('board'); },
    close() { if (from === 'title') home(); else { mode = from; show('over'); } },
  });
  drop(take('portal', M.portal)); for (const k of ['coffee', 'magnet', 'shield']) drop(modelFor({ kind: 'power', type: k }));
  const debug = window.__game = { get g() { return g; }, set dist(d) { g.dist = d; g.stations = Math.floor((d + 30) / R.LEG); g.snacks = Math.min(5, Math.floor(g.stations / 5)); g.items = []; g.cursor = d + 40; g.busy = [0, 0, 0]; g.plan = [{ s: d, lane: g.lane }]; g.safe = g.lane; }, info: gl.info, pick, P, get ratio() { return ratio; } };
  $('load').hidden = true; home(); requestAnimationFrame(frame);
})();
