// Optional logins, leaderboard and cloud progress, on Firebase's no-cost plan.
// Nothing here loads until a player opens the leaderboard or has signed in before.
const Cloud = (() => {
  const conf = globalThis.GAME_CONFIG || {}, cfg = conf.firebase, SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
  // Same lists as firebase/firestore.rules.
  const NAMES = [
    ['Cheeky', 'Speedy', 'Sunny', 'Salty', 'Sneaky', 'Mighty', 'Dusty', 'Breezy', 'Lucky', 'Rowdy', 'Zippy', 'Cosmic'],
    ['Galah', 'Wombat', 'Quokka', 'Bilby', 'Possum', 'Magpie', 'Numbat', 'Echidna', 'Dingo', 'Lorikeet', 'Goanna', 'Wallaby'],
  ];
  const LINES = ['harbour', 'bay', 'surf', 'mountain'], TOTALS = ['runs', 'metres', 'stations', 'coins', 'snacks'], MAX = 500000, KEEP = 5 * 60000;
  const any = a => a[Math.floor(Math.random() * a.length)];
  const newName = () => `${any(NAMES[0])} ${any(NAMES[1])} ${1 + Math.floor(Math.random() * 999)}`;

  // Take the higher of each number, so syncing twice never counts a run twice.
  function merge(a, b) {
    const out = { v: 1, best: {}, won: {}, line: (a && a.line) || 0 };
    for (const k of TOTALS) out[k] = Math.max((a && a[k]) | 0, (b && b[k]) | 0);
    for (const l of LINES) { const n = Math.min(MAX, Math.max((a && a.best && a.best[l]) | 0, (b && b.best && b.best[l]) | 0)); if (n > 0) out.best[l] = n; if ((a && a.won && a.won[l]) || (b && b.won && b.won[l])) out.won[l] = 1; }
    return out;
  }
  const same = (a, b) => !!b && TOTALS.every(k => a[k] === b[k]) && LINES.every(l => a.best[l] === b.best[l] && !!a.won[l] === !!(b.won && b.won[l]));

  let A, S, auth, db, loading, name = '', saved = null;
  function load() {
    return loading = loading || (async () => {
      const [app, a, s] = await Promise.all(['app', 'auth', 'firestore-lite'].map(f => import(SDK + f + '.js')));
      A = a; S = s; const it = app.initializeApp(cfg); auth = A.getAuth(it); db = S.getFirestore(it);
      if (conf.emulators) { A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); S.connectFirestoreEmulator(db, '127.0.0.1', 8180); }
      await auth.authStateReady();
    })().catch(e => { loading = null; throw e; });
  }
  const uid = () => auth && auth.currentUser ? auth.currentUser.uid : null;
  const mine = () => S.doc(db, 'players', uid()), row = l => S.doc(db, 'boards', l, 'scores', uid());
  const provider = id => id === 'github.com' ? new A.GithubAuthProvider() : new A.GoogleAuthProvider();
  const forget = lines => lines.forEach(l => { try { localStorage.removeItem('oimylunch.top.' + l); } catch {} });

  function write(progress, lines) {
    const { won, ...plain } = progress, send = p => {
      const b = S.writeBatch(db), at = S.serverTimestamp(); b.set(mine(), { name, progress: p, at });
      for (const l of lines) b.set(row(l), { name, score: progress.best[l], at });
      return b.commit();
    };
    // Win badges need the newer database rules. If they are not in place yet, the score still has to get through.
    const sent = won && Object.keys(won).length ? send(progress).catch(e => { if (e.code !== 'permission-denied') throw e; return send(plain); }) : send(plain);
    return sent.then(() => { saved = progress; forget(lines); });
  }
  // Saves this device's progress and posts any new bests. `replace` means the device held someone else's.
  async function sync(P) {
    const me = uid(); if (!me) return null;
    const got = await S.getDoc(mine()), cloud = got.exists() ? got.data() : null, replace = !!P.uid && P.uid !== me;
    const out = merge(replace ? null : P, cloud && cloud.progress);
    name = cloud ? cloud.name : newName(); saved = cloud && cloud.progress;
    if (!same(out, saved)) await write(out, LINES.filter(l => (out.best[l] || 0) > ((saved && saved.best[l]) || 0)));
    return { progress: { ...out, uid: me }, replace };
  }
  async function top(line) {
    const k = 'oimylunch.top.' + line;
    try { const c = JSON.parse(localStorage.getItem(k)); if (c && Date.now() - c.t < KEEP && c.t <= Date.now()) return c.rows; } catch {}
    const q = S.query(S.collection(db, 'boards', line, 'scores'), S.orderBy('score', 'desc'), S.limit(25));
    const rows = (await S.getDocs(q)).docs.map(d => ({ uid: d.id, name: d.data().name, score: d.data().score }));
    try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), rows })); } catch {}
    return rows;
  }
  async function rename() {
    const before = name; name = newName();
    try { await write(saved, LINES.filter(l => saved.best[l])); } catch (e) { name = before; throw e; }
  }
  async function remove() {
    const u = auth.currentUser;                   // Firebase wants a recent login before deleting an account
    if (Date.now() - Date.parse(u.metadata.lastSignInTime) > 4 * 60000) await A.reauthenticateWithPopup(u, provider(u.providerData[0].providerId));
    const b = S.writeBatch(db); for (const l of LINES) b.delete(row(l)); b.delete(mine());
    await b.commit(); await A.deleteUser(u); name = ''; saved = null; forget(LINES);
  }
  // Firebase keeps one account per email. If someone joined with Google and then tries GitHub (or the reverse), it refuses.
  // Remember the refused login, and connect it as soon as they sign in the first way. After that, either one works.
  const KINDS = { 'google.com': ['Google', () => A.GoogleAuthProvider], 'github.com': ['GitHub', () => A.GithubAuthProvider] };
  let waiting = null;
  async function signIn(id) {
    try { await A.signInWithPopup(auth, provider(id)); } catch (e) {
      if (e.code === 'auth/account-exists-with-different-credential') waiting = { id, email: e.customData && e.customData.email, cred: KINDS[id][1]().credentialFromError(e) };
      throw e;
    }
    const w = waiting; waiting = null;
    if (w && w.cred && w.id !== id && w.email === auth.currentUser.email) await A.linkWithCredential(auth.currentUser, w.cred).catch(() => {});   // still signed in if this fails
  }
  const clash = () => { const other = waiting && waiting.id === 'google.com' ? 'GitHub' : 'Google'; return `You already play with ${other}. Tap Sign in with ${other} once, and both will work from then on.`; };
  const why = e => e && e.code === 'auth/account-exists-with-different-credential' ? clash() : ({
    'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',
    'auth/popup-blocked': 'Your browser blocked the login window. Allow pop-ups and try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'permission-denied': 'That was too quick. Wait a few seconds and try again.',
    'resource-exhausted': 'The leaderboard is full up for today. Your score is safe on this device.',
  }[e && e.code]) ?? (/^auth\//.test(e && e.code) ? `Sign-in didn’t finish (${e.code.slice(5)}). Please try again.` : 'Can’t reach the leaderboard right now. Your score is safe on this device.');

  const api = {
    enabled: !!cfg, NAMES, LINES, merge, newName, load, sync, top, rename, remove, why, uid, get name() { return name; },
    get tapNext() { return waiting && (waiting.id === 'google.com' ? 'github.com' : 'google.com'); },   // the login that will connect both
    signIn, signOut: () => A.signOut(auth).then(() => { name = ''; saved = null; }),
  };
  if (typeof module !== 'undefined') module.exports = api;
  return api;
})();
