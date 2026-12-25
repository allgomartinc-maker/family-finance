import { test, before, after, beforeEach } from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';

const CODE = 'abcdefghijklmnopqrstuvwx';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-family',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8181 },
  });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'families/f1'), { owner: 'owner', joinCode: CODE });
    await setDoc(doc(db, 'families/f1/joins/owner'), { code: CODE, ts: 1 });
    await setDoc(doc(db, 'families/f1/grocery/g1'), { id: 'g1', qty: 1 });
    await setDoc(doc(db, 'families/f1/log/l1'), { id: 'l1' });
  });
});

const as = (uid) => env.authenticatedContext(uid).firestore();

test('owner can create a family with a long join code', async () => {
  await assertSucceeds(setDoc(doc(as('u9'), 'families/f9'), { owner: 'u9', joinCode: CODE }));
});

test('cannot create a family for someone else or with a short code', async () => {
  await assertFails(setDoc(doc(as('u9'), 'families/f8'), { owner: 'other', joinCode: CODE }));
  await assertFails(setDoc(doc(as('u9'), 'families/f7'), { owner: 'u9', joinCode: 'short' }));
});

test('outsider cannot read family or its data', async () => {
  await assertFails(getDoc(doc(as('stranger'), 'families/f1')));
  await assertFails(getDoc(doc(as('stranger'), 'families/f1/grocery/g1')));
  await assertFails(setDoc(doc(as('stranger'), 'families/f1/grocery/g2'), { id: 'g2' }));
});

test('signed-out user cannot read anything', async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'families/f1/grocery/g1')));
});

test('wrong join code is rejected', async () => {
  await assertFails(setDoc(doc(as('kid'), 'families/f1/joins/kid'), { code: 'wrongwrongwrongwrongwrong', ts: 1 }));
});

test('cannot join on behalf of another phone', async () => {
  await assertFails(setDoc(doc(as('kid'), 'families/f1/joins/other'), { code: CODE, ts: 1 }));
});

test('right join code → phone can read and write family data', async () => {
  const db = as('kid');
  await assertSucceeds(setDoc(doc(db, 'families/f1/joins/kid'), { code: CODE, ts: 1 }));
  await assertSucceeds(getDoc(doc(db, 'families/f1/grocery/g1')));
  await assertSucceeds(updateDoc(doc(db, 'families/f1/grocery/g1'), { qty: 2 }));
  await assertSucceeds(setDoc(doc(db, 'families/f1/txns/t1'), { id: 't1', amount: 5 }));
});

test('history log is append-only', async () => {
  const db = as('owner');
  await assertSucceeds(setDoc(doc(db, 'families/f1/log/l2'), { id: 'l2' }));
  await assertFails(updateDoc(doc(db, 'families/f1/log/l1'), { id: 'x' }));
  await assertFails(deleteDoc(doc(db, 'families/f1/log/l1')));
});

test('unknown collections are blocked', async () => {
  await assertFails(setDoc(doc(as('owner'), 'families/f1/secrets/s1'), { a: 1 }));
});

test('member cannot change owner, set a short join code, or delete the family', async () => {
  const db = as('owner');
  await assertFails(updateDoc(doc(db, 'families/f1'), { joinCode: 'short' }));
  await assertFails(updateDoc(doc(db, 'families/f1'), { owner: 'kid' }));
  await assertFails(deleteDoc(doc(db, 'families/f1')));
});

// ---------- cancelling the invite link and disconnecting removed people ----------
const NEW = 'z'.repeat(24), KEY = 'k'.repeat(24);
const HASH = createHash('sha256').update(KEY).digest('hex');

test('join code can be changed by the family only; the old link then stops working', async () => {
  await assertFails(updateDoc(doc(as('stranger'), 'families/f1'), { joinCode: NEW }));
  await assertSucceeds(updateDoc(doc(as('owner'), 'families/f1'), { joinCode: NEW }));
  await assertFails(setDoc(doc(as('kid'), 'families/f1/joins/kid'), { code: CODE, ts: 1 }));
  await assertSucceeds(setDoc(doc(as('kid'), 'families/f1/joins/kid'), { code: NEW, ts: 1 }));
});

test('a disconnected phone loses access and cannot come back with the old code', async () => {
  const kid = as('kid');
  await assertSucceeds(setDoc(doc(kid, 'families/f1/joins/kid'), { code: CODE, ts: 1 }));
  await assertSucceeds(updateDoc(doc(as('owner'), 'families/f1'), { joinCode: NEW }));
  await assertSucceeds(deleteDoc(doc(as('owner'), 'families/f1/joins/kid')));
  await assertFails(getDoc(doc(kid, 'families/f1/grocery/g1')));
  await assertFails(setDoc(doc(kid, 'families/f1/txns/t1'), { id: 't1' }));
  await assertFails(getDoc(doc(kid, 'families/f1')));
  await assertFails(setDoc(doc(kid, 'families/f1/joins/kid'), { code: CODE, ts: 1 }));
  await assertFails(setDoc(doc(kid, 'families/f1/joins/kid'), { member: 'm1', ts: 1 }));
  await assertSucceeds(getDoc(doc(kid, 'families/f1/joins/kid')));   // may see that it is out
});

test('outsiders cannot disconnect phones; the phone that made the family stays', async () => {
  await assertSucceeds(setDoc(doc(as('kid'), 'families/f1/joins/kid'), { code: CODE, ts: 1 }));
  await assertFails(deleteDoc(doc(as('stranger'), 'families/f1/joins/kid')));
  await assertFails(deleteDoc(doc(as('kid'), 'families/f1/joins/owner')));
});

test('a phone can say who uses it, only for itself, and must drop the code', async () => {
  await assertSucceeds(setDoc(doc(as('kid'), 'families/f1/joins/kid'), { code: CODE, ts: 1 }));
  await assertSucceeds(setDoc(doc(as('kid'), 'families/f1/joins/kid'), { member: 'm1', ts: 2 }));
  await assertFails(setDoc(doc(as('kid'), 'families/f1/joins/kid'), { member: 'm1', code: CODE, ts: 2 }));
  await assertFails(setDoc(doc(as('kid'), 'families/f1/joins/owner'), { member: 'm1', ts: 2 }));
});

test('personal login key lets a phone in, survives a new join code, and dies when deleted', async () => {
  const db = as('owner');
  await assertFails(setDoc(doc(as('stranger'), `families/f1/keys/${HASH}`), { member: 'm1', ts: 1 }));
  await assertSucceeds(setDoc(doc(db, `families/f1/keys/${HASH}`), { member: 'm1', ts: 1 }));
  await assertSucceeds(updateDoc(doc(db, 'families/f1'), { joinCode: NEW }));
  await assertFails(setDoc(doc(as('p1'), 'families/f1/joins/p1'), { code: HASH, ts: 1 }));   // the stored hash is no key
  await assertSucceeds(setDoc(doc(as('p1'), 'families/f1/joins/p1'), { code: KEY, ts: 1 }));
  await assertSucceeds(deleteDoc(doc(db, `families/f1/keys/${HASH}`)));
  await assertFails(setDoc(doc(as('p2'), 'families/f1/joins/p2'), { code: KEY, ts: 1 }));
});

test('family phones can write cash handover records; outsiders cannot', async () => {
  await assertSucceeds(setDoc(doc(as('owner'), 'families/f1/cash/c1'), { id: 'c1', kind: 'give', from: 'a', to: 'b', amount: 5 }));
  await assertFails(setDoc(doc(as('stranger'), 'families/f1/cash/c2'), { id: 'c2', kind: 'give', from: 'a', to: 'b', amount: 5 }));
  await assertFails(getDoc(doc(as('stranger'), 'families/f1/cash/c1')));
});

test('loans, jars and contacts are family-only', async () => {
  for (const c of ['loans', 'jars', 'contacts', 'cats']) {
    await assertSucceeds(setDoc(doc(as('owner'), `families/f1/${c}/x1`), { id: 'x1' }));
    await assertFails(getDoc(doc(as('stranger'), `families/f1/${c}/x1`)));
  }
});

// ---------- username + password logins (login.js) use the normal family rules ----------
const LID = 'a'.repeat(40), LCODE = 'b'.repeat(40);

test('login: admin makes a private login family and stores the sealed record in it', async () => {
  const db = as('owner');
  await assertSucceeds(setDoc(doc(db, `families/${LID}`), { owner: 'owner', joinCode: LCODE, ts: 1 }));
  await assertSucceeds(setDoc(doc(db, `families/${LID}/joins/owner`), { code: LCODE, ts: 1 }));
  await assertSucceeds(setDoc(doc(db, `families/${LID}/members/login`), { id: 'login', iv: 'x', ct: 'y', ts: 1 }));
});

test('login: a new phone with the right code gets in and reads it; wrong code or no family → blocked', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, `families/${LID}`), { owner: 'owner', joinCode: LCODE });
    await setDoc(doc(db, `families/${LID}/members/login`), { id: 'login', iv: 'x', ct: 'y' });
  });
  await assertFails(setDoc(doc(as('guesser'), `families/${LID}/joins/guesser`), { code: 'c'.repeat(40), ts: 1 }));
  await assertFails(getDoc(doc(as('guesser'), `families/${LID}/members/login`)));
  await assertFails(setDoc(doc(as('guesser'), `families/${'d'.repeat(40)}/joins/guesser`), { code: LCODE, ts: 1 }));
  await assertSucceeds(setDoc(doc(as('newphone'), `families/${LID}/joins/newphone`), { code: LCODE, ts: 1 }));
  await assertSucceeds(getDoc(doc(as('newphone'), `families/${LID}/members/login`)));
});
