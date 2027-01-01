// Difficulty has to keep rising.
const test = require('node:test'), assert = require('node:assert');
const R = require('../game/js/rules.js');
test('every day is busier than the last, and overtime is busiest', () => {
  const rate = R.DAYS.map(() => [0, 0]).concat([[0, 0]]);
  for (let seed = 1; seed <= 40; seed++) {
    const g = R.create(seed), seen = new Set();
    while (!g.over && g.dist < R.DAY * 8) {
      const d = Math.min(5, R.dayAt(g.dist)); R.bot(g); R.step(g, 1 / 60); g.events.length = 0; rate[d][1] += 1 / 60;
      for (const i of g.items) if (i.kind !== 'coin' && i.kind !== 'power' && i.s < g.dist && !seen.has(i.id)) { seen.add(i.id); rate[d][0]++; }
    }
  }
  const r = rate.map(([n, t]) => n / t); for (let i = 1; i < 6; i++) assert.ok(r[i] > r[i - 1] * 1.03, r.map(x => x.toFixed(2)).join(' '));
});
