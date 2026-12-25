// Firebase sync: every phone signs in anonymously, joins the family with a secret link,
// and mirrors each collection. Firestore keeps its own offline copy and uploads when online.
import { planWrites, snapshotOf } from './syncplan.js';

export const FB_VERSION = '13.1.0';
const BASE = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
export const FB_FILES = ['app', 'auth', 'firestore'].map((m) => `${BASE}/firebase-${m}.js`);
const COLLS = ['members', 'catalog', 'grocery', 'txns', 'bills', 'log', 'cash', 'loans', 'jars', 'contacts', 'cats'];
const FAM_KEY = 'ff-family';

const rand = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

const sha256 = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
  (b) => b.toString(16).padStart(2, '0')).join('');

// Firebase is loaded and signed in once per page; the login screen and the sync share it.
let fbReady = null;
function fb(config, emulator) {
  fbReady ||= (async () => {
    const [{ initializeApp }, A, F] = await Promise.all(FB_FILES.map((u) => import(u)));
    const app = initializeApp(config);
    const auth = A.getAuth(app);
    if (emulator) A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    const db = F.initializeFirestore(app, {
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
    });
    if (emulator) F.connectFirestoreEmulator(db, '127.0.0.1', 8181);
    await auth.authStateReady();
    if (!auth.currentUser) await A.signInAnonymously(auth);
    return { A, F, auth, db, uid: auth.currentUser.uid };
  })();
  return fbReady;
}

// Username + password login (login.js): join the private login family {id} with its code and read
// the sealed record. Wrong username/password → that family doesn't exist → null.
const LOGIN_DOC = (id) => `families/${id}/members/login`;
export async function getLogin({ config, emulator, id, code }) {
  const { F, db, uid } = await fb(config, emulator);
  const denied = (e) => e?.code === 'permission-denied' || e?.code === 'not-found';
  try {
    await F.setDoc(F.doc(db, `families/${id}/joins/${uid}`), { code, ts: Date.now() });
  } catch (e) { if (!denied(e)) throw e; }   // already joined earlier, or no such login
  try {
    const d = await F.getDocFromServer(F.doc(db, LOGIN_DOC(id)));
    return d.exists() ? d.data() : null;
  } catch (e) { if (denied(e)) return null; throw e; }
}

export async function startSync({ config, emulator, getState, onRemote, onStatus, invite = null }) {
  // What this phone had when sync started. Anything the family changes on this phone before the
  // first cloud snapshot arrives is the difference from this, and gets uploaded then.
  const startBase = (S) => Object.fromEntries(COLLS.map((c) => [c, snapshotOf(S[c] || [], c)]));
  let base = startBase(getState());
  const { F, db, uid } = await fb(config, emulator);

  let fam = JSON.parse(localStorage.getItem(FAM_KEY) || 'null');
  // Join from an invite link in the address (#join=…) or one pasted into the app (invite).
  const hashJoin = location.hash.match(/^#join=([a-z0-9]+)\.([a-z0-9]+)$/);
  const inv = invite || (hashJoin && { fid: hashJoin[1], code: hashJoin[2] });
  let joined = false;
  // Also for our own family: a phone that was disconnected comes back with a new invite.
  const joinAs = async (fid, code) => {
    const ref = F.doc(db, `families/${fid}/joins/${uid}`);
    const mine = await F.getDocFromServer(ref).catch(() => null);
    if (!mine?.exists()) await F.setDoc(ref, { code, ts: Date.now() });
  };
  if (inv) {
    await joinAs(inv.fid, inv.code);
    fam = { fid: inv.fid, code: inv.code };
    joined = true;
  }
  if (hashJoin) history.replaceState(null, '', location.pathname + location.search);

  const prev = {};
  const ready = new Set();
  const path = (c) => `families/${fam.fid}/${c}`;

  if (!fam) {
    // First phone: create the family and upload whatever is already on this phone.
    fam = { fid: rand(20), code: rand(24) };
    await F.setDoc(F.doc(db, `families/${fam.fid}`), { owner: uid, joinCode: fam.code, ts: Date.now() });
    await F.setDoc(F.doc(db, `families/${fam.fid}/joins/${uid}`), { code: fam.code, ts: Date.now() });
    const S = getState();
    base = startBase(S);
    const ops = COLLS.flatMap((c) => planWrites({}, c, S[c] || []));
    for (let i = 0; i < ops.length; i += 20) await applyOps(ops.slice(i, i + 20));
  }
  localStorage.setItem(FAM_KEY, JSON.stringify(fam));

  // Once the family has disconnected this phone, keep saying so (other listeners fail right after).
  let out = false;
  const status = (st) => { if (!out) onStatus(st); };
  const failed = (e) => {
    if (e?.code === 'permission-denied') { status('out'); out = true; } else status('error');
  };
  // Another phone may cancel the old invite link: always hand out the current code.
  F.onSnapshot(F.doc(db, `families/${fam.fid}`), (d) => {
    const code = d.data()?.joinCode;
    if (!code || code === fam.code) return;
    fam.code = code;
    localStorage.setItem(FAM_KEY, JSON.stringify(fam));
  }, failed);

  function toWrite(op) {
    const ref = F.doc(db, `${path(op.coll)}/${op.id}`);
    if (op.op === 'delete') return (b) => b.delete(ref);
    if (op.op === 'set') return (b) => b.set(ref, op.data);
    const data = { ...op.data };
    for (const [k, n] of Object.entries(op.inc)) data[k] = F.increment(n);
    for (const [k, xs] of Object.entries(op.union)) data[k] = F.arrayUnion(...xs);
    return (b) => b.set(ref, data, { merge: true });
  }
  function applyOps(ops) {
    if (!ops.length) return Promise.resolve();
    const b = F.writeBatch(db);
    ops.forEach((op) => toWrite(op)(b));
    return b.commit();
  }

  // Push local changes. Not awaited: offline writes wait in Firestore's queue.
  function push() {
    const S = getState();
    const ops = [];
    for (const c of COLLS) {
      if (!ready.has(c)) continue;
      ops.push(...planWrites(prev[c], c, S[c] || []));
      prev[c] = snapshotOf(S[c] || [], c);
    }
    for (let i = 0; i < ops.length; i += 20) {
      applyOps(ops.slice(i, i + 20)).catch((e) => { console.error(e); status('error'); });
    }
  }

  for (const c of COLLS) {
    const q = c === 'log'
      ? F.query(F.collection(db, path(c)), F.orderBy('ts', 'desc'), F.limit(300))
      : F.collection(db, path(c));
    F.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      const m = snap.metadata;
      status(m.hasPendingWrites ? 'pending' : m.fromCache ? 'offline' : 'ok');
      if (!snap.docChanges().length && ready.has(c)) return;
      const recs = snap.docs.map((d) => d.data());
      prev[c] = snapshotOf(recs, c);
      if (!ready.has(c)) {
        ready.add(c);
        // Changes made on this phone while sync was starting → upload now.
        // Firestore then sends a new snapshot that includes them.
        const early = planWrites(base[c], c, getState()[c] || []);
        delete base[c];
        for (let i = 0; i < early.length; i += 20) {
          applyOps(early.slice(i, i + 20)).catch((e) => { console.error(e); status('error'); });
        }
        if (early.length) return;
      }
      onRemote(c, recs);
    }, (e) => { console.error(c, e); failed(e); });
  }

  const media = new Map();
  async function getMedia(id) {
    if (!media.has(id)) {
      media.set(id, F.getDoc(F.doc(db, `${path('media')}/${id}`)).then((d) => d.data()?.data || null));
    }
    return media.get(id);
  }

  const inviteLink = () => `${location.origin}${location.pathname}#join=${fam.fid}.${fam.code}`;
  const net = (on) => (on ? F.enableNetwork(db) : F.disableNetwork(db)); // used by emulator tests
  // Logins for this family (admin makes them; the record holds only the family id in plain text).
  async function saveLogin(id, code, doc) {
    const ts = Date.now();
    await F.setDoc(F.doc(db, `families/${id}`), { owner: uid, joinCode: code, ts });
    await joinAs(id, code);
    await F.setDoc(F.doc(db, LOGIN_DOC(id)), { id: 'login', ...doc, ts });
  }
  const deleteLogin = (id) => F.deleteDoc(F.doc(db, LOGIN_DOC(id)));   // old password stops working
  // Every login carries its own key, so one person can be locked out without touching the others.
  async function makeKey(memberId) {
    const code = rand(24), hash = await sha256(code);
    await F.setDoc(F.doc(db, `${path('keys')}/${hash}`), { member: memberId, ts: Date.now() });
    return { code, hash };
  }
  const dropKey = (hash) => F.deleteDoc(F.doc(db, `${path('keys')}/${hash}`));
  // Which person uses this phone; also drops the join code from the phone's record.
  const setMember = (memberId) => F.setDoc(F.doc(db, `${path('joins')}/${uid}`), { member: memberId || null, ts: Date.now() })
    .catch((e) => console.warn('setMember', e?.code));
  // Cancel the invite link and disconnect everyone who was removed: `removed` (being removed now) and
  // anyone removed before. unknown: true also disconnects phones that never said who uses them.
  // Reads from the server, so it fails (and changes nothing) without internet.
  async function lockOut({ removed = null, unknown = false } = {}) {
    const all = (c) => F.getDocsFromServer(F.collection(db, path(c)));
    const [famDoc, members, joins, keys] = await Promise.all(
      [F.getDocFromServer(F.doc(db, `families/${fam.fid}`)), all('members'), all('joins'), all('keys')]);
    const owner = famDoc.data().owner;
    const people = members.docs.map((d) => d.data());
    const gone = new Set(people.filter((m) => m.deleted).map((m) => m.id));
    if (removed) gone.add(removed);
    const keep = new Set(people.filter((m) => !gone.has(m.id) && m.loginKey).map((m) => m.loginKey));
    const others = joins.docs.filter((d) => d.id !== uid);
    const isGone = (d) => gone.has(d.data().member), isUnknown = (d) => !d.data().member;
    const cut = others.filter((d) => d.id !== owner && (isGone(d) || (unknown && isUnknown(d))));
    const refs = [...cut, ...keys.docs.filter((d) => !keep.has(d.id))].map((d) => d.ref);
    const code = rand(24);
    // First batch changes the code, so nobody can come back while the rest is being cleaned.
    for (let i = 0; i === 0 || i < refs.length; i += 400) {
      const b = F.writeBatch(db);
      if (i === 0) b.update(famDoc.ref, { joinCode: code });
      refs.slice(i, i + 400).forEach((r) => b.delete(r));
      await b.commit();
    }
    fam.code = code;
    localStorage.setItem(FAM_KEY, JSON.stringify(fam));
    return {
      phones: cut.length,
      unknown: unknown ? 0 : others.filter((d) => d.id !== owner && isUnknown(d)).length,
      ownerLeft: others.some((d) => d.id === owner && isGone(d)),   // the phone that made the family stays
    };
  }
  const readLogin = (id, code) => getLogin({ config, emulator, id, code });
  return { push, getMedia, inviteLink, joined, uid, net, saveLogin, deleteLogin, readLogin, makeKey, dropKey, setMember, lockOut, familyId: fam.fid };
}
