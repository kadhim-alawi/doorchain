// Circle: sign-in and Firestore, loaded lazily so the first check never waits for them (blueprint section 14).
// Message content never reaches Firestore: an alert is a verdict, tactics and who the message pretended to be,
// and firestore.rules refuses anything more.
import type { Unsubscribe } from 'firebase/firestore';
import { firebase } from '../config/firebase';
import type { Verdict } from '../inference/schemas';

export interface CircleInfo { id: string; ownerUid: string; memberUids: string[] }
export interface AlertRow { id: string; fromName: string; fromUid: string; verdict: string; tactics: string[]; impersonates: string; at?: Date }
export interface Account { uid: string; isAnonymous: boolean; displayName: string }

const authMod = () => import('firebase/auth');
const fsMod = () => import('firebase/firestore');

async function services() {
  const [{ getAuth }, { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore }] = await Promise.all([authMod(), fsMod()]);
  const { app } = firebase();
  let db;
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = getFirestore(app); // already initialised
  }
  return { auth: getAuth(app), db };
}

const toAccount = (u: { uid: string; isAnonymous: boolean; displayName: string | null }): Account => ({
  uid: u.uid, isAnonymous: u.isAnonymous, displayName: u.displayName ?? '',
});

/** Anonymous by default; Google sign-in upgrades the same account (link), so nothing is lost. */
export async function ensureSignedIn(): Promise<Account> {
  const { auth } = await services();
  const { signInAnonymously } = await authMod();
  await auth.authStateReady();
  return toAccount(auth.currentUser ?? (await signInAnonymously(auth)).user);
}

export async function signInWithGoogle(): Promise<Account> {
  const { auth } = await services();
  const { GoogleAuthProvider, linkWithPopup, signInWithPopup } = await authMod();
  await auth.authStateReady();
  const provider = new GoogleAuthProvider();
  const user = auth.currentUser;
  try {
    return toAccount(user?.isAnonymous ? (await linkWithPopup(user, provider)).user : (await signInWithPopup(auth, provider)).user);
  } catch (e) {
    // That Google account already exists: just sign in to it.
    if ((e as { code?: string }).code === 'auth/credential-already-in-use') return toAccount((await signInWithPopup(auth, provider)).user);
    throw e;
  }
}

export async function signOutUser(): Promise<void> {
  const { auth } = await services();
  const { signOut } = await authMod();
  await signOut(auth);
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function makeCode(len = 8): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/** The circle you are in, if any. A person is in one circle at a time. */
export async function myCircle(uid: string): Promise<CircleInfo | undefined> {
  const { db } = await services();
  const { doc, getDoc } = await fsMod();
  const profile = await getDoc(doc(db, 'users', uid));
  const id = profile.data()?.circleId as string | undefined;
  if (!id) return undefined;
  const c = await getDoc(doc(db, 'circles', id));
  const d = c.data();
  return d ? { id, ownerUid: d.ownerUid as string, memberUids: d.memberUids as string[] } : undefined;
}

/** The name the person chose on the Circle screen, saved in their profile. */
export async function savedName(uid: string): Promise<string> {
  const { db } = await services();
  const { doc, getDoc } = await fsMod();
  return String((await getDoc(doc(db, 'users', uid))).data()?.displayName ?? '');
}

/** Saves the chosen name, so alerts sent from other screens use it. */
export async function saveName(uid: string, displayName: string): Promise<void> {
  const { db } = await services();
  const { doc, setDoc } = await fsMod();
  await setDoc(doc(db, 'users', uid), { displayName: displayName.slice(0, 40) }, { merge: true });
}

export async function createCircle(uid: string, displayName: string): Promise<CircleInfo> {
  const { db } = await services();
  const { collection, doc, setDoc, addDoc, serverTimestamp } = await fsMod();
  const ref = await addDoc(collection(db, 'circles'), { ownerUid: uid, memberUids: [uid], createdAt: serverTimestamp() });
  await setDoc(doc(db, 'users', uid), { displayName, circleId: ref.id, createdAt: serverTimestamp() }, { merge: true });
  return { id: ref.id, ownerUid: uid, memberUids: [uid] };
}

/** Makes a short-lived invite code (3 days) for the circle you own. */
export async function createInvite(uid: string, circleId: string): Promise<string> {
  const { db } = await services();
  const { doc, setDoc, Timestamp } = await fsMod();
  const code = makeCode();
  await setDoc(doc(db, 'invites', code), { circleId, createdBy: uid, expiresAt: Timestamp.fromMillis(Date.now() + 3 * 86_400_000) });
  return code;
}

export async function joinCircle(uid: string, displayName: string, rawCode: string): Promise<CircleInfo> {
  const { db } = await services();
  const { doc, getDoc, updateDoc, arrayUnion, setDoc, serverTimestamp } = await fsMod();
  const code = rawCode.trim().toUpperCase();
  const invite = await getDoc(doc(db, 'invites', code));
  const circleId = invite.data()?.circleId as string | undefined;
  if (!circleId) throw new Error('That code was not found. Check it and try again.');
  await updateDoc(doc(db, 'circles', circleId), { memberUids: arrayUnion(uid), joinCode: code });
  await setDoc(doc(db, 'users', uid), { displayName, circleId, createdAt: serverTimestamp() }, { merge: true });
  const c = await getDoc(doc(db, 'circles', circleId));
  const d = c.data();
  return { id: circleId, ownerUid: (d?.ownerUid as string) ?? '', memberUids: (d?.memberUids as string[]) ?? [uid] };
}

/** Sends a trusted person the verdict and tactics only, never the message. */
export async function sendAlert(account: Account, circleId: string, v: Pick<Verdict, 'verdict' | 'tactics' | 'impersonates'>, fromName: string): Promise<void> {
  if (v.verdict !== 'likely_scam' && v.verdict !== 'suspicious') throw new Error('Only a likely scam or suspicious message can be shared.');
  const { db } = await services();
  const { addDoc, collection, serverTimestamp } = await fsMod();
  await addDoc(collection(db, 'circles', circleId, 'alerts'), {
    fromUid: account.uid, fromName: fromName.slice(0, 40) || 'Someone you know', verdict: v.verdict,
    tactics: v.tactics.slice(0, 10), impersonates: v.impersonates.slice(0, 40), createdAt: serverTimestamp(),
  });
}

export async function watchAlerts(circleId: string, onRows: (rows: AlertRow[]) => void, onError: (e: Error) => void): Promise<Unsubscribe> {
  const { db } = await services();
  const { collection, limit, onSnapshot, orderBy, query } = await fsMod();
  return onSnapshot(
    query(collection(db, 'circles', circleId, 'alerts'), orderBy('createdAt', 'desc'), limit(20)),
    (snap) => onRows(snap.docs.map((d) => {
      const x = d.data({ serverTimestamps: 'estimate' });
      return {
        id: d.id, fromName: String(x.fromName ?? ''), fromUid: String(x.fromUid ?? ''), verdict: String(x.verdict ?? ''),
        tactics: Array.isArray(x.tactics) ? (x.tactics as string[]) : [], impersonates: String(x.impersonates ?? ''),
        at: typeof x.createdAt?.toDate === 'function' ? (x.createdAt.toDate() as Date) : undefined,
      };
    })),
    (e) => onError(e),
  );
}
