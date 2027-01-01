// Game rules only: no graphics, so test/rules.test.js can play it at full speed.
(function (root) {
  const LANE = 3, ROOF = 3.7, RAMP = 8, CAR = 18, G = 25, JUMP = 9.8;
  const LEG = 400, CHUNK = 40, SWITCH = 17, SWOOP = 1.7;   // SWOOP: seconds of magpie warning
  // Six stops per line, in real order (some stations are skipped). legs = scenery between stops.
  // under = underground stops. opens = stations you must have reached, all runs added up.
  const LINES = [
    { id: 'harbour', name: 'Harbour run', opens: 0, stops: ['Newtown', 'Redfern', 'Central', 'Town Hall', 'Wynyard', 'Milsons Point'], legs: ['terrace', 'yard', 'tunA', 'tunB', 'bridge'], under: [3, 4], look: 'town' },
    { id: 'bay', name: 'Bay run', opens: 0, stops: ['Central', 'Town Hall', 'Martin Place', 'Kings Cross', 'Edgecliff', 'Bondi Junction'], legs: ['tunA', 'tunB', 'bay', 'bay', 'tunA'], under: [0, 1, 2, 3, 5], look: 'town' },
    { id: 'surf', name: 'Surf run', opens: 6, stops: ['Sydenham', 'Wolli Creek', 'Hurstville', 'Sutherland', 'Caringbah', 'Cronulla'], legs: ['yard', 'terrace', 'river', 'bush', 'beach'], under: [], look: 'coast' },
    { id: 'mountain', name: 'Mountain run', opens: 15, stops: ['Penrith', 'Emu Plains', 'Springwood', 'Wentworth Falls', 'Leura', 'Katoomba'], legs: ['river', 'bush', 'cliffs', 'bush', 'cliffs'], under: [], look: 'bush' },
  ];
  const laneX = l => (l - 1) * LANE;
  // A run is a working week. Each day is one trip along the line, and wins back one lunch item.
  // lead: seconds of clear track before a pattern. gap: seconds between obstacles in it. hard: how full the other lanes are.
  const DAY = LEG * 5, WEEK = DAY * 5, LUNCH = ['Sausage roll', 'Lamington', 'Meat pie', 'Finger bun', 'Dim sim'];
  const BASE = ['corridor', 'corridor', 'ramp', 'hurdles', 'oncoming', 'oncoming', 'magpie'];
  const DAYS = [
    { name: 'Monday', tip: 'Get that lunch back', lead: 1.2, gap: 1.45, hard: .3, pool: BASE },
    { name: 'Tuesday', tip: 'More trains today', lead: 1.15, gap: 1.35, hard: .7, pool: [...BASE, 'corridor', 'hurdles'] },
    { name: 'Wednesday', tip: 'Trains on both sides', lead: 1.05, gap: 1.22, hard: .85, pool: [...BASE, 'twin', 'twin', 'hurdles'] },
    { name: 'Thursday', tip: 'Magpies hunt in pairs', lead: .95, gap: 1.1, hard: 1, pool: [...BASE, 'twin', 'pair', 'pair', 'hurdles'] },
    { name: 'Friday', tip: 'Everything at once', lead: .88, gap: 1, hard: 1, pool: ['corridor', 'corridor', 'ramp', 'hurdles', 'hurdles', 'hurdles', 'twin', 'pair', 'pair'] },
  ];
  const dayAt = s => Math.floor((s + 30) / DAY);
  function tuning(s) {
    const d = dayAt(s); if (d < 5) return DAYS[d];
    const o = Math.min(1, (s - WEEK) / 6000);                  // overtime tightens until almost nobody lasts
    return { ...DAYS[4], lead: .85 - .13 * o, gap: .95 - .11 * o };
  }
  const baseSpeed = d => d > 3810 ? Math.min(38, 29 + (d - 3810) * 0.0007) : Math.min(29, Math.max(16.5 + d * 0.00275, 13 + d * 0.0042));
  // Every line runs to its last stop and back, forever.
  const stop = n => { const m = n % 10; return m > 5 ? 10 - m : m; };
  const stationName = (line, n) => LINES[line].stops[stop(n)];

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function create(seed, line = 0, from = 0) {
    const g = {
      line,
      rand: rng(seed), dist: from, v: baseSpeed(from), won: false, score: 0, coins: 0, snacks: 0, stations: 0,
      lane: 1, x: 0, y: 0, ground: 0, vy: 0, air: false, roll: 0, rollNext: false, jumpBuf: 0,
      wobble: 0, grace: 0, coffee: 0, magnet: 0, shield: false,
      over: null, items: [], plan: [{ s: from, lane: 1 }], events: [],
      cursor: from + 34, safe: 1, busy: [0, 0, 0], nextPower: from + 170, blocks: from ? 3 : 0, id: 0,
    };
    fill(g);
    return g;
  }

  // ---------- Track layout. One lane (g.safe) can always be survived. ----------
  function put(g, kind, lane, s, more) {
    const it = Object.assign({ id: ++g.id, kind, lane, s, x: laneX(lane), len: 0, k: 0, hit: false }, more);
    g.items.push(it);
    return it;
  }
  function coins(g, lane, from, to, y) {
    for (let s = from; s <= to; s += 2.4) put(g, 'coin', lane, s, { y: typeof y === 'function' ? y(s) : y });
  }
  function hurdle(g, lane, s, v, kind) {
    put(g, kind, lane, s);
    if (kind === 'high') g.boom = true;
    if (kind === 'low') {           // coins trace the jump
      const T = 2 * JUMP / G, reach = v * T;
      for (let i = 0; i < 5; i++) {
        const t = T * (i + .5) / 5;
        put(g, 'coin', lane, s - reach / 2 + v * t, { y: .9 + JUMP * t - G * t * t / 2 });
      }
    } else coins(g, lane, s - 2.4, s + 2.4, .45);
  }
  const free = (g, lane, s) => s > g.busy[lane];

  function block(g) {
    const r = g.rand, v = baseSpeed(g.cursor), D = tuning(g.cursor), hard = D.hard;
    // Nothing may hang over the end of a day: finish it with a coin run, then a clear stretch.
    const close = (dayAt(g.cursor) + 1) * DAY - 30;
    if (g.cursor + v * D.lead + Math.max(2 * D.gap * v + 12, 78) > close) {
      coins(g, g.safe, g.cursor + 8, close - 8, .9);
      g.plan.push({ s: g.cursor, lane: g.safe }); g.cursor = close + v * 1.7; return;
    }
    const n = g.blocks++;
    const p0 = g.safe, opts = [p0 - 1, p0, p0 + 1].filter(l => l >= 0 && l < 3);
    const p = g.safe = n === 0 ? 1 : opts[Math.floor(r() * opts.length)];
    const others = [0, 1, 2].filter(l => l !== p);
    g.plan.push({ s: g.cursor, lane: p });
    const b = g.cursor + v * D.lead + 6, step = v * D.gap;
    // Once it is this tight, back-to-back jumps would outrun the landing, so never ask for two in a row.
    let was = ''; const small = () => r() < .5 ? 'low' : 'high', mine = () => was = was === 'low' && D.gap < 1 ? 'high' : small();
    let end = b;

    if (g.cursor > g.nextPower) {
      const kinds = ['coffee', 'magnet', 'shield'];
      put(g, 'power', p, b - 4, { y: 1, type: kinds[Math.floor(r() * 3)] });
      g.nextPower = g.cursor + 210 + r() * 120;
    }

    let pick = n < 1 ? 'hurdles' : n < 2 ? 'corridor' : n < 3 ? 'ramp'
      : D.pool[Math.floor(r() * D.pool.length)];

    // A boom teaches the slide before any magpie asks for it.
    const teach = (pick === 'magpie' || pick === 'pair') && !g.boom; if (teach) pick = 'hurdles';
    if (g.log) g.log.push({ s: g.cursor, pick });

    if (pick === 'hurdles') {
      const rows = n < 1 ? 1 : 2 + Math.floor(r() * 2);
      for (let i = 0; i < rows; i++) {
        const s = b + i * step;
        hurdle(g, p, s, v, n < 1 ? 'low' : teach && !i ? 'high' : mine());
        for (const l of others) if (free(g, l, s) && r() < .55 + hard * .35) put(g, r() < .45 ? 'block' : small(), l, s);
        end = s + 4;
      }
    } else if (pick === 'corridor') {
      const cars = 1 + Math.floor(r() * (n < 3 ? 1 : 3)), L = cars * CAR;
      let some = false;
      for (const l of others) if (free(g, l, b) && (r() < .55 + hard * .4 || !some)) {
        put(g, 'train', l, b, { len: L, paint: Math.floor(r() * 3) }); some = true;
      }
      end = b + L;
      let s = b + 6;
      while (s < end - 4) {
        if (n > 2 && r() < .45 + hard * .3) hurdle(g, p, s, v, mine());
        else coins(g, p, s - 3, s + 6, .9);
        s += step;
      }
    } else if (pick === 'ramp') {
      const cars = 2 + Math.floor(r() * 2), L = cars * CAR, f = b + RAMP;
      put(g, 'train', p, f, { len: L, ramp: true, paint: Math.floor(r() * 3) });
      coins(g, p, f + 6, f + L - 4, ROOF + .9);
      end = f + L;
      for (const l of others) if (free(g, l, b) && r() < .6) {
        put(g, 'train', l, f + CAR * Math.floor(r() * cars), { len: CAR, paint: Math.floor(r() * 3) });
      }
    } else if (pick === 'oncoming') {
      const l = others[Math.floor(r() * others.length)], L = 2 * CAR, k = .5;
      if (free(g, l, b)) {
        // Front is at s when it meets the player, and beyond s before that.
        put(g, 'train', l, b + 4, { len: L, k, paint: Math.floor(r() * 3) });
        g.busy[l] = b + L + 80;
      }
      const o = others.find(q => q !== l);
      if (free(g, o, b) && r() < .35 + hard * .4) put(g, 'train', o, b, { len: CAR, paint: Math.floor(r() * 3) });
      end = b + 4 + L;
      if (r() < .5) hurdle(g, p, b + 12, v, small()); else coins(g, p, b, b + 22, .9);
    } else if (pick === 'twin') {
      for (const l of others) if (free(g, l, b)) { put(g, 'train', l, b + 4, { len: 2 * CAR, k: .5, paint: Math.floor(r() * 3) }); g.busy[l] = b + 2 * CAR + 80; }
      end = b + 4 + 2 * CAR;
      hurdle(g, p, b + 12, v, small());
    } else if (pick === 'pair') {
      const mid = dayAt(g.cursor) > 3 && r() < .6, last = b + 6 + step * (mid ? 2 : 1);
      put(g, 'magpie', p, b + 6, { k: .6 }); put(g, 'magpie', p, last, { k: .6 });
      if (mid) hurdle(g, p, b + 6 + step, v, 'low');
      for (const l of others) for (const s of [b + 6, last]) if (free(g, l, s) && r() < .75) put(g, r() < .6 ? 'block' : small(), l, s);
      end = last + 4;
    } else {
      put(g, 'magpie', p, b + 6, { k: .6 });
      coins(g, p, b - 6, b + 14, .45);
      for (const l of others) if (free(g, l, b) && r() < .5) put(g, 'block', l, b + 6);
      end = b + 14;
    }
    g.cursor = end + 2;
  }
  function fill(g) { while (g.cursor < g.dist + 300) block(g); }

  // Where an item is right now. Moving things close in as the player does.
  const at = (g, it) => it.k ? it.s + (it.s - g.dist) * it.k : it.s;

  // ---------- Player ----------
  function input(g, a) {
    if (g.over) return;
    if (a === 'left' || a === 'right') {
      const l = g.lane + (a === 'left' ? -1 : 1);
      if (l >= 0 && l < 3) { g.lane = l; g.events.push({ t: 'switch' }); }
    } else if (a === 'up') {
      if (g.air) g.jumpBuf = .18; else jump(g);
    } else if (a === 'down') {
      if (g.air) { g.vy = -24; g.rollNext = true; } else startRoll(g);
    }
  }
  function jump(g) {
    g.vy = JUMP; g.air = true; g.roll = 0; g.rollNext = false; g.jumpBuf = 0;
    g.events.push({ t: 'jump' });
  }
  function startRoll(g) { g.roll = .7; g.events.push({ t: 'roll' }); }

  function end(g, why) { g.over = why; g.events.push({ t: 'over', why }); }
  function stumble(g, why) {
    if (g.grace > 0) return;
    g.grace = .7;
    if (g.shield) { g.shield = false; g.events.push({ t: 'shield' }); return; }
    g.events.push({ t: 'stumble', why }); g.trip = why;
    if (g.wobble > 0) end(g, 'escaped'); else g.wobble = 7;
  }

  function step(g, dt) {
    if (g.over) return;
    const rolling = g.roll > 0;
    for (const k of ['roll', 'jumpBuf', 'wobble', 'grace', 'magnet']) g[k] = Math.max(0, g[k] - dt);
    if (g.coffee > 0 && (g.coffee -= dt) <= 0) {
      g.coffee = 0; g.score += 250; g.events.push({ t: 'perk' });
    }
    g.v = baseSpeed(g.dist) * (g.coffee > 0 ? 1.22 : 1);
    const before = g.dist, move = g.v * dt;
    g.dist += move;
    g.score += move * (g.coffee > 0 ? 2 : 1);

    // Slid early for a magpie? Stay down until it has gone over.
    if (rolling && g.roll < .1 && g.items.some(it => it.kind === 'magpie' && !it.hit && it.lane === g.lane && it.s > g.dist - .8 && it.s - g.dist < g.v * SWOOP)) g.roll = .1;

    const tx = laneX(g.lane), dx = tx - g.x;
    g.x = Math.abs(dx) <= SWITCH * dt ? tx : g.x + Math.sign(dx) * SWITCH * dt;

    // What is underfoot, and which trains are in the way?
    let ground = 0;
    for (const it of g.items) {
      if (it.kind !== 'train') continue;
      const off = Math.abs(g.x - it.x);
      if (off > 1.5) continue;
      const f = at(g, it), d = g.dist - f;
      if (d < (it.ramp ? -RAMP : -.3) || d > it.len + .2) continue;
      const h = it.ramp && d < 0 ? ROOF * (d + RAMP) / RAMP : ROOF;
      if (g.y >= h - .65) { ground = Math.max(ground, h); continue; }
      if (off > .75) {                       // clipped the side
        if (g.lane === it.lane) g.lane = Math.max(0, Math.min(2, it.lane + (g.x > it.x ? 1 : -1)));
        stumble(g, 'train');
      } else if (g.shield || g.grace > 0) {  // a shield pops you onto the roof
        if (g.shield) stumble(g, 'train');
        g.y = ground = h; g.vy = 0; g.air = false;
      } else return end(g, 'train');
    }
    g.ground = ground;
    if (g.air || g.y > ground + .02) {
      if (!g.air) { g.air = true; g.vy = 0; }
      g.vy -= G * dt; g.y += g.vy * dt;
    }
    if (g.y <= ground) {
      g.y = ground;
      if (g.air && g.vy <= 0) {
        g.air = false; g.vy = 0; g.events.push({ t: 'land' });
        if (g.jumpBuf > 0) jump(g); else if (g.rollNext) startRoll(g);
        g.rollNext = false;
      }
    }

    const feet = g.y, head = g.y + (g.roll > 0 ? .85 : 1.75);
    for (const it of g.items) {
      if (it.hit || it.kind === 'train') continue;
      const d = at(g, it) - g.dist;
      if (it.kind === 'coin' || it.kind === 'power') {
        if (it.kind === 'coin' && g.magnet > 0 && d < 11 && d > -1) {
          const p = Math.min(1, dt * 14);
          it.x += (g.x - it.x) * p; it.y += (g.y + .9 - it.y) * p;
        }
        if (Math.abs(d) < .8 + move && Math.abs(it.x - g.x) < 1.25 && Math.abs(it.y - g.y - .8) < 1.35) {
          it.hit = true;
          if (it.kind === 'coin') { g.coins++; g.score += 5; g.events.push({ t: 'coin', x: it.x, y: it.y }); }
          else {
            if (it.type === 'coffee') g.coffee = 6;
            if (it.type === 'magnet') g.magnet = 10;
            if (it.type === 'shield') g.shield = true;
            g.events.push({ t: 'power', type: it.type });
          }
        }
        continue;
      }
      if (Math.abs(d) > .45 + move / 2) continue;
      const off = Math.abs(g.x - it.x);
      if (off > 1.2) continue;
      const bump = it.kind === 'low' ? feet < .8
        : it.kind === 'block' ? feet < 2.2
        : head > 1.15 && feet < 2.5;          // high boom or magpie
      if (!bump) continue;
      it.hit = true;
      if (it.kind === 'block' && off < .75 && !g.shield && !(g.grace > 0)) return end(g, 'block');
      stumble(g, it.kind);
      if (g.over) return;
    }

    const n = Math.floor((g.dist + 30) / LEG);
    if (n > Math.floor((before + 30) / LEG)) {
      g.stations++; g.score += 200; g.events.push({ t: 'station', name: stationName(g.line, n) });
      if (n % 5 === 0 && n <= 25) { g.snacks++; g.score += 500; g.events.push({ t: 'day', n: n / 5, item: LUNCH[n / 5 - 1] }); }
      if (n === 25) { g.won = true; g.score += 2500; g.events.push({ t: 'win' }); }
    }
    g.items = g.items.filter(it => at(g, it) + it.len > g.dist - 14 && !(it.hit && (it.kind === 'coin' || it.kind === 'power')));
    while (g.plan.length > 1 && g.plan[1].s <= g.dist) g.plan.shift();
    fill(g);
  }

  // Plays the safe lane. Used by the tests and behind the title screen.
  function bot(g) {
    if (g.over) return;
    const want = g.plan[0].lane;
    if (g.lane !== want && Math.abs(g.x - laneX(g.lane)) < .1) input(g, want < g.lane ? 'left' : 'right');
    for (const it of g.items) {
      if (it.lane !== g.lane || it.hit) continue;
      const t = (it.s - g.dist) / g.v;
      if (t < 0) continue;
      if (it.kind === 'low' && t < .36 && !g.air) input(g, 'up');
      if ((it.kind === 'high' || it.kind === 'magpie') && t < .3 && !(g.roll > .35) && !g.rollNext) input(g, 'down');
    }
  }

  const api = Object.freeze({ DAY, DAYS, LUNCH, dayAt, SWOOP, LANE, ROOF, RAMP, CAR, LEG, CHUNK, LINES, laneX, baseSpeed, stop, stationName, create, input, step, at, bot });
  root.Rules = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
