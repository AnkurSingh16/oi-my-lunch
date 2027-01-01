// The public game must not carry test switches: nothing that plays a run, moves the runner or exposes the run's state.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '../game/js');

test('no test switches in the shipped game', () => {
  for (const f of fs.readdirSync(dir)) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /\b__\w+/, f);
});

test('the bot only ever drives the title screen', () => {
  const calls = fs.readFileSync(path.join(dir, 'game.js'), 'utf8').split('\n').filter(l => l.includes('R.bot('));
  assert.equal(calls.length, 1); assert.match(calls[0], /mode === 'title'/);
});

test('the rules cannot be swapped from the page', () => {
  const R = require('../game/js/rules.js'), step = R.step;
  try { R.step = () => {}; } catch { /* strict mode throws, which is fine */ }
  assert.equal(R.step, step);
});
