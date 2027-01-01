const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs');
const R = require('../game/js/rules.js'), C = require('../game/js/cloud.js');
const rules = fs.readFileSync(__dirname + '/../firebase/firestore.rules', 'utf8');
const lines = R.LINES.map(l => l.id);

test('the database rules know every line and nickname word', () => {
  assert.deepEqual(C.LINES, lines);
  for (const m of [/line in \[([^\]]+)\]/, /best\.keys\(\)\.hasOnly\(\[([^\]]+)\]/, /'won', \{\}\)\.keys\(\)\.hasOnly\(\[([^\]]+)\]/]) assert.deepEqual(rules.match(m)[1].match(/\w+/g), lines);
  const [, a, b] = rules.match(/matches\('\((.+?)\) \((.+?)\)/); assert.deepEqual([a.split('|'), b.split('|')], C.NAMES);
});
test('new nicknames always fit the rules', () => { const re = new RegExp('^' + rules.match(/matches\('(.+?)'\)/)[1] + '$'); for (let i = 0; i < 2000; i++) assert.match(C.newName(), re); });
test('merging keeps the best of both and never counts a run twice', () => {
  const a = { best: { harbour: 900, bay: 50 }, runs: 5, stations: 9, line: 2 }, b = { best: { harbour: 700, surf: 80 }, runs: 3, stations: 12 }, m = C.merge(a, b);
  assert.deepEqual(m.best, { harbour: 900, bay: 50, surf: 80 }); assert.equal(m.runs, 5); assert.equal(m.stations, 12); assert.equal(m.line, 2);
  assert.deepEqual(C.merge({ won: { bay: 1 } }, { won: { surf: 1 } }).won, { bay: 1, surf: 1 });
  assert.deepEqual(C.merge(m, m), m); assert.deepEqual(C.merge(null, null).best, {});
});
test('the leaderboard is off until it is set up', () => assert.equal(C.enabled, false));
