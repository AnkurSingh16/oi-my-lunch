// The five-day week: lunch items, the win, and the clear stretch between days.
const test = require('node:test'), assert = require('node:assert');
const R = require('../game/js/rules.js');
const week = (seed, to, from = 0) => {          // plays the safe lane and collects what happened
  const g = R.create(seed, 0, from), got = [], clear = [];
  while (!g.over && g.dist < to) {
    R.bot(g); R.step(g, 1 / 60);
    for (const e of g.events) if (['day', 'win', 'stumble'].includes(e.t)) {
      got.push(e.t === 'day' ? e.n : e.t);
      if (e.t === 'day') clear.push(Math.min(...g.items.filter(i => i.kind !== 'coin' && i.s > g.dist).map(i => (i.s - g.dist) / g.v)));
    }
    g.events.length = 0;
  }
  return { g, got, clear };
};
test('five days, one lunch item each, and Friday wins', () => {
  const { g, got } = week(4, R.DAY * 5 + 200);
  assert.deepEqual(got, [1, 2, 3, 4, 5, 'win']); assert.equal(g.snacks, 5); assert.equal(g.won, true); assert.equal(g.over, null);
  assert.equal(R.DAYS.length, 5); assert.equal(R.LUNCH.length, 5);
});
test('the track is clear at the end of each day, so banners and the win screen are safe', () => {
  for (let seed = 1; seed <= 20; seed++) for (const c of week(seed, R.DAY * 5 + 200).clear) assert.ok(c > 2, `seed ${seed}: ${c.toFixed(2)}s`);
});
