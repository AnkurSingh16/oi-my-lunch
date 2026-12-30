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
    run(g, 1.2); R.input(g, act); run(g, 1.5); assert.equal(g.wobble, 0, kind);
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
test('finishing a flat white wins back a snack', () => { const g = empty({ kind: 'power', type: 'coffee', lane: 1, s: 10, y: 1 }); run(g, 9); assert.equal(g.snacks, 1); });
