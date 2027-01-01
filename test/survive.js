// Plays seeds from..to on the safe lane. Split over files so node runs them side by side.
const test = require('node:test'), assert = require('node:assert');
const R = require('../game/js/rules.js');
module.exports = (from, to) => test(`tracks ${from}-${to} can be survived without a stumble`, () => {
  const bad = [];
  for (let seed = from; seed <= to; seed++) {
    const from = seed % 2 ? 0 : 9500, g = R.create(seed, seed % 4, from); let trips = 0;   // half play the week, half play Friday into deep overtime
    while (!g.over && g.dist < from + 10500) {
      R.bot(g); R.step(g, 1 / 60);
      for (const e of g.events) if (e.t === 'stumble' || e.t === 'shield') trips++;
      g.events.length = 0;
    }
    if (g.over || trips) bad.push([seed, g.over, trips, Math.round(g.dist)]);
  }
  assert.deepEqual(bad, []);
});
