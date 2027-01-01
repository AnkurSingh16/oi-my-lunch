const test = require('node:test'), assert = require('node:assert');
const R = require('../game/js/rules.js');
const run = (g, secs, each) => { for (let t = 0; t < secs && !g.over; t += 1 / 60) { each && each(g); R.step(g, 1 / 60); } return g; };
// A game with an empty track, for testing one obstacle at a time.
const empty = (...items) => {
  const g = R.create(1); g.items = []; g.cursor = 1e9; g.plan = [{ s: 0, lane: 1 }];
  items.forEach((i, n) => g.items.push({ id: n, len: 0, k: 0, hit: false, x: R.laneX(i.lane), ...i })); return g;
};

test('doing nothing ends the run', () => { const g = run(R.create(3), 60); assert.ok(g.over); });
test('hitting a train head-on ends the run', () => assert.equal(run(empty({ kind: 'train', lane: 1, s: 30, len: 18 }), 5).over, 'train'));
test('a shield survives a train and lands you on the roof', () => {
  const g = empty({ kind: 'train', lane: 1, s: 30, len: 36 }); g.shield = true; run(g, 2.7);
  assert.equal(g.over, null); assert.equal(g.shield, false); assert.equal(g.y, R.ROOF);
});
test('a ramp leads onto the roof, and you drop off the end', () => {
  const g = empty({ kind: 'train', lane: 1, s: 30, len: 36, ramp: true }); run(g, 3);
  assert.equal(g.y, R.ROOF); run(g, 4); assert.equal(g.y, 0); assert.equal(g.over, null);
});
test('swiping into the side of a train bounces you back', () => {
  const g = empty({ kind: 'train', lane: 2, s: 5, len: 54 }); run(g, 1); R.input(g, 'right'); run(g, 1);
  assert.equal(g.lane, 1); assert.ok(g.wobble > 0); assert.equal(g.over, null);
});
test('two stumbles close together let the ibis escape', () =>
  assert.equal(run(empty({ kind: 'low', lane: 1, s: 20 }, { kind: 'low', lane: 1, s: 50 }), 6).over, 'escaped'));
test('jump clears a low barrier, slide clears a boom and a magpie', () => {
  for (const [kind, act] of [['low', 'up'], ['high', 'down'], ['magpie', 'down']]) {
    const g = empty({ kind, lane: 1, s: 20, k: kind === 'magpie' ? .6 : 0 });
    while (20 - g.dist > g.v * .35) R.step(g, 1 / 60);
    R.input(g, act); run(g, 1.5); assert.equal(g.wobble, 0, kind);
  }
});
test('every line calls at its stations in order, there and back', () => {
  R.LINES.forEach((line, i) => {
    assert.equal(line.stops.length, 6); assert.equal(line.legs.length, 5);
    const names = [], g = R.create(5, i);
    while (g.dist < 4300 && !g.over) { R.bot(g); R.step(g, 1 / 60); g.events.forEach(e => e.t === 'station' && names.push(e.name)); g.events.length = 0; }
    assert.deepEqual(names, [...line.stops.slice(1), ...line.stops.slice(0, 5).reverse()], line.id);
  });
});
test('finishing a flat white pays a bonus, but only finished days win lunch back', () => {
  const g = empty({ kind: 'power', type: 'coffee', lane: 1, s: 10, y: 1 }); run(g, 9);
  assert.equal(g.snacks, 0); assert.ok(g.events.some(e => e.t === 'perk'));
});
test('runs start brisk and keep building, never slower than before', () => {
  assert.ok(R.baseSpeed(0) >= 16); assert.equal(R.baseSpeed(1e6), 38);
  for (let d = 0; d < 20000; d += 50) { assert.ok(R.baseSpeed(d + 50) >= R.baseSpeed(d)); assert.ok(R.baseSpeed(d) >= Math.min(29, 13 + d * .0042) - 1e-9); }
});
test('sliding at any moment of the magpie warning gets you under it', () => {
  for (const dist of [0, 1500, 5000]) for (let early = R.SWOOP; early > .08; early -= .05) {
    const g = empty(); g.dist = dist; g.v = R.baseSpeed(dist);
    g.items.push({ id: 1, kind: 'magpie', lane: 1, x: 0, s: dist + g.v * 2, len: 0, k: .6, hit: false });
    while (g.items[0].s - g.dist > g.v * early) R.step(g, 1 / 60);
    R.input(g, 'down'); run(g, early + .3); assert.equal(g.wobble, 0, `${early.toFixed(2)}s early at ${dist} m`);
    run(g, .7); assert.equal(g.roll, 0, 'stands up again');
  }
});
test('doing nothing under a magpie still costs a stumble', () => assert.ok(run(empty({ kind: 'magpie', lane: 1, s: 20, k: .6 }), 2).wobble > 0));
test('a boom teaches the slide before the first magpie, and magpies still turn up', () => {
  let met = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const g = R.create(seed); let boom = false, bird = false;
    while (!g.over && g.dist < 2500 && !bird) {
      R.bot(g); R.step(g, 1 / 60); g.events.length = 0;
      for (const it of g.items) if (it.lane === g.lane && Math.abs(it.s - g.dist) < .5) { if (it.kind === 'high') boom = true; if (it.kind === 'magpie') { bird = true; assert.ok(boom, 'seed ' + seed); } }
    }
    if (bird) met++;
  }
  assert.ok(met > 100, 'only ' + met);
});
