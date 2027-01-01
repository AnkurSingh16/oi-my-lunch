// Tries to break the leaderboard's rules against a local copy of the database.
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment as init, assertFails as no, assertSucceeds as yes } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, getDocs, collection, query, orderBy, limit, serverTimestamp, Timestamp, collectionGroup } from 'firebase/firestore';

let env, ann, bob, anon;
before(async () => { env = await init({ projectId: 'demo-lunch', firestore: { host: '127.0.0.1', port: 8180, rules: readFileSync(process.env.RULES || '../../firebase/firestore.rules', 'utf8') } }); });
after(() => env.cleanup());
beforeEach(async () => { await env.clearFirestore(); [ann, bob] = ['ann', 'bob'].map(u => env.authenticatedContext(u).firestore()); anon = env.unauthenticatedContext().firestore(); });

const row = more => ({ name: 'Cheeky Galah 42', score: 1200, at: serverTimestamp(), ...more });
const at = (db, uid, line = 'harbour') => doc(db, 'boards', line, 'scores', uid);
const old = (uid, score) => env.withSecurityRulesDisabled(c => setDoc(at(c.firestore(), uid), row({ score, at: Timestamp.fromMillis(Date.now() - 60000) })));
const prog = more => ({ name: 'Cheeky Galah 42', at: serverTimestamp(), progress: { v: 1, best: { harbour: 1200 }, runs: 3, metres: 900, stations: 2, coins: 40, snacks: 1, line: 0 }, ...more });

test('a player can post, improve and delete their own score', async () => {
  await yes(setDoc(at(ann, 'ann'), row())); await old('ann', 1200);
  await yes(setDoc(at(ann, 'ann'), row({ score: 1500 }))); await yes(getDoc(at(ann, 'ann'))); await yes(deleteDoc(at(ann, 'ann')));
});
test('nobody can post as, change or delete another player', async () => {
  await old('ann', 1200);
  for (const db of [bob, anon]) { await no(setDoc(at(db, 'ann'), row({ score: 9000 }))); await no(deleteDoc(at(db, 'ann'))); }
  await no(setDoc(at(anon, 'new'), row()));
});
test('scores cannot go down, but the nickname can change', async () => {
  await old('ann', 1200); await no(setDoc(at(ann, 'ann'), row({ score: 1100 }))); await yes(setDoc(at(ann, 'ann'), row({ name: 'Sunny Quokka 7' })));
});
test('scores cannot be posted in quick bursts', async () => { await yes(setDoc(at(ann, 'ann'), row())); await no(setDoc(at(ann, 'ann'), row({ score: 1300 }))); });
test('impossible scores are refused', async () => { for (const score of [0, -5, 1.5, '900', 500001, null]) await no(setDoc(at(ann, 'ann'), row({ score }))); });
test('made-up nicknames are refused', async () => { for (const name of ['Real Name', '', 'Cheeky Galah', 'Cheeky Galah 0', 'Cheeky Galah 1234', 'x Cheeky Galah 42', '<b>hi</b>', 7]) await no(setDoc(at(ann, 'ann'), row({ name }))); });
test('extra fields, missing fields, fake dates and unknown lines are refused', async () => {
  await no(setDoc(at(ann, 'ann'), row({ email: 'a@example.com' }))); await no(setDoc(at(ann, 'ann'), { name: 'Cheeky Galah 42', score: 5 }));
  await no(setDoc(at(ann, 'ann'), row({ at: Timestamp.fromMillis(0) }))); await no(setDoc(at(ann, 'ann', 'nowhere'), row()));
});
test('anyone can read a top 25, but not the whole board', async () => {
  const c = collection(anon, 'boards', 'harbour', 'scores');
  await yes(getDocs(query(c, orderBy('score', 'desc'), limit(25)))); await no(getDocs(query(c, limit(26)))); await no(getDocs(c)); await no(getDocs(query(collectionGroup(anon, 'scores'), limit(5))));
});
test('saved progress is private to its owner', async () => {
  await yes(setDoc(doc(ann, 'players/ann'), prog())); await yes(getDoc(doc(ann, 'players/ann')));
  for (const db of [bob, anon]) { await no(getDoc(doc(db, 'players/ann'))); await no(setDoc(doc(db, 'players/ann'), prog())); await no(deleteDoc(doc(db, 'players/ann'))); }
  await no(getDocs(query(collection(ann, 'players'), limit(1)))); await yes(deleteDoc(doc(ann, 'players/ann')));
});
test('win badges can be saved, for real lines only', async () => {
  const p = prog().progress; await yes(setDoc(doc(ann, 'players/ann'), prog({ progress: { ...p, won: { harbour: 1 } } })));
  for (const won of [{ nowhere: 1 }, 'yes', { harbour: 1, note: 'x' }]) await no(setDoc(doc(ann, 'players/ann'), prog({ progress: { ...p, won } })));
});
test('progress cannot carry other data, and nothing else is writable', async () => {
  await no(setDoc(doc(ann, 'players/ann'), prog({ email: 'a@example.com' }))); await no(setDoc(doc(ann, 'players/ann'), prog({ progress: { best: {}, note: 'x' } })));
  await no(setDoc(doc(ann, 'other/ann'), { a: 1 }));
});
