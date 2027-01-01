// The leaderboard screen. `game` is given by game.js: { P, save, fresh, lines, line(), open(), close() }.
const Board = (() => {
  const $ = id => document.getElementById(id), num = n => Math.floor(n).toLocaleString('en-AU');
  let game, line = 0, turn = 0, busy = false, sure = false;
  const account = v => { try { v == null ? localStorage.removeItem('oimylunch.account') : localStorage.setItem('oimylunch.account', '1'); } catch {} };
  const hasAccount = () => { try { return !!localStorage.getItem('oimylunch.account'); } catch { return false; } };
  // `alert` is for anything the player has to act on: a coloured box, a symbol, and the button to tap next.
  const say = (t, alert) => {
    const e = $('boardSay'); e.textContent = t; e.classList.toggle('alert', !!(t && alert));
    const next = alert && Cloud.tapNext; $('google').classList.toggle('nextTap', next === 'google.com'); $('githubIn').classList.toggle('nextTap', next === 'github.com');
  };

  function who() {
    const on = !!Cloud.uid(); $('joinBox').hidden = on; $('meBox').hidden = !on; $('meName').textContent = Cloud.name;
    sure = false; $('erase').textContent = 'Delete my data';
  }
  async function list(first) {
    let late = ''; const mine = ++turn, l = game.lines[line], ol = $('rows'); $('boardLine').textContent = l.name; ol.replaceChildren(); say('Loading scores…');
    try {
      await Cloud.load(); if (first && Cloud.uid()) await sync().catch(e => { late = Cloud.why(e); });   // retry anything that did not post
      const rows = await Cloud.top(l.id); if (mine !== turn) return;
      ol.replaceChildren(...rows.map((r, i) => {
        const li = document.createElement('li'), cells = [i + 1, r.name, num(r.score)].map(v => { const s = document.createElement('span'); s.textContent = v; return s; });
        li.append(...cells); if (r.uid === Cloud.uid()) { li.className = 'me'; li.setAttribute('aria-current', 'true'); } return li;
      }));
      const me = ol.querySelector('.me'); ol.scrollTop = me ? me.offsetTop - ol.offsetTop - (ol.clientHeight - me.offsetHeight) / 2 : 0; const best = game.P.best[l.id];
      late ? say(late, true) : say(!rows.length ? 'No scores yet. The top spot is yours to take.' : best && Cloud.uid() && !rows.some(r => r.uid === Cloud.uid()) ? `Your best is ${num(best)}. Beat ${num(rows[rows.length - 1].score)} to make the top 25.` : '');
    } catch (e) { if (mine === turn) say(Cloud.why(e), true); }
    who();
  }
  async function sync() {
    const r = await Cloud.sync(game.P); if (!r) return;
    const best = { ...game.P.best }, p = r.replace ? r.progress : { ...Cloud.merge(game.P, r.progress), uid: r.progress.uid };
    Object.assign(game.P, p); game.save(); account(1);
    return Object.keys(best).length;
  }
  // One action at a time; every failure is explained on screen.
  const run = fn => async () => {
    if (busy) return; busy = true;
    try { await fn(); } catch (e) { const t = Cloud.why(e); who(); if (t) say(t, true); } finally { busy = false; }
  };
  const join = id => run(async () => { await Cloud.signIn(id); say('Saving your progress…'); await sync(); await list(); });

  function open() { line = game.line(); game.open(); $('board').hidden = false; who(); list(true); $('shut').focus(); }
  function init(g) {
    game = g; for (const id of ['boardTitle', 'boardOver']) { $(id).hidden = !Cloud.enabled; $(id).onclick = open; }
    if (!Cloud.enabled) return;
    const turnTo = d => { line = (line + d + game.lines.length) % game.lines.length; list(); };
    $('boardPrev').onclick = () => turnTo(-1); $('boardNext').onclick = () => turnTo(1);
    $('shut').onclick = () => { turn++; $('board').hidden = true; game.close(); };
    $('google').onclick = join('google.com'); $('githubIn').onclick = join('github.com');
    $('rename').onclick = run(async () => { await Cloud.rename(); await list(); });
    // Signing out clears this device, so the next person starts with their own progress.
    $('leave').onclick = run(async () => { await sync(); await Cloud.signOut(); account(null); game.fresh(); await list(); });
    $('erase').onclick = () => { if (!sure) { sure = true; $('erase').textContent = 'Tap again to delete'; say('This deletes your login, nickname, scores and cloud progress for good.', true); return; } erase(); };
    const erase = run(async () => { await Cloud.remove(); account(null); delete game.P.uid; game.save(); await list(); say('Your account and scores are deleted.'); });
    if (hasAccount()) setTimeout(() => Cloud.load().then(() => Cloud.uid() ? sync() : account(null)).catch(() => {}), 1200);
  }
  // After a run: post if signed in, and always say what happened.
  let runs = 0;
  async function afterRun(best) {
    const el = $('posted'), me = ++runs, tell = (t, alert) => { if (me === runs) { el.textContent = t; el.hidden = !t; el.classList.toggle('alert', !!alert); } };
    if (!Cloud.enabled) return tell('');
    if (!hasAccount()) return tell('Not on the leaderboard yet. Tap Scores to sign in.');
    tell('Posting your score…');
    try { await Cloud.load(); if (!Cloud.uid()) { account(null); return tell('You’re signed out. Tap Scores to sign in and post.', true); } await sync(); tell(best ? 'Posted to the leaderboard.' : 'Your best is on the leaderboard.'); }
    catch { tell('Your score didn’t post, but it’s saved here. Tap Scores to try again.', true); }
  }
  return { init, afterRun };
})();
