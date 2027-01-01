// What each day adds.
const test = require('node:test'), assert = require('node:assert');
const R = require('../game/js/rules.js');
test('each day brings its new thing, and not before', () => {
  const first = { twin: 99, pair: 99 };
  for (let seed = 1; seed <= 60; seed++) {
    const g = R.create(seed, 0); g.log = [];
    while (!g.over && g.dist < R.DAY * 5) { R.bot(g); R.step(g, 1 / 60); g.events.length = 0; }
    for (const b of g.log) if (b.pick in first) first[b.pick] = Math.min(first[b.pick], R.dayAt(b.s));
  }
  assert.deepEqual(first, { twin: 2, pair: 3 });
});
