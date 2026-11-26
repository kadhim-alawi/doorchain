// Runs against the Firestore emulator: `npm run test:rules`. Not part of `npm test`, which needs no emulator.
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { addDoc, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const days = (n: number) => Timestamp.fromMillis(Date.now() + n * 86_400_000);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-doorchain',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  // Alice owns circle c1 with Bob. Eve is signed in but is in no circle. Invite "good" is live; "old" has expired.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'circles/c1'), { ownerUid: 'alice', memberUids: ['alice', 'bob'], createdAt: Timestamp.now() });
    await setDoc(doc(db, 'circles/c2'), { ownerUid: 'zed', memberUids: ['zed'], createdAt: Timestamp.now() });
    await setDoc(doc(db, 'invites/good'), { circleId: 'c2', createdBy: 'zed', expiresAt: days(3) });
    await setDoc(doc(db, 'invites/old'), { circleId: 'c2', createdBy: 'zed', expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
    await setDoc(doc(db, 'users/alice'), { displayName: 'Alice' });
    await setDoc(doc(db, 'users/alice/briefs/2026-W48'), { compactText: 'x' });
    await setDoc(doc(db, 'circles/c1/alerts/a1'), { fromUid: 'alice', fromName: 'Alice', verdict: 'likely_scam', tactics: ['urgency'], impersonates: 'Harborline Bank', createdAt: Timestamp.now() });
  });
});

const as = (uid: string | null) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());
const goodAlert = (over: Record<string, unknown> = {}) => ({
  fromUid: 'alice', fromName: 'Alice', verdict: 'likely_scam', tactics: ['urgency', 'suspicious_link'], impersonates: 'Harborline Bank', createdAt: serverTimestamp(), ...over,
});

describe('users and briefs', () => {
  it('owner can read and write their own profile and brief', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'users/alice')));
    await assertSucceeds(setDoc(doc(as('alice'), 'users/alice/briefs/2026-W49'), { compactText: 'y' }));
  });
  it("another user cannot read someone else's brief or profile", async () => {
    await assertFails(getDoc(doc(as('eve'), 'users/alice/briefs/2026-W48')));
    await assertFails(getDoc(doc(as('eve'), 'users/alice')));
    await assertFails(setDoc(doc(as('eve'), 'users/alice/briefs/2026-W48'), { compactText: 'poisoned' }));
  });
  it('signed-out visitors get nothing', async () => {
    await assertFails(getDoc(doc(as(null), 'users/alice')));
  });
});

describe('circles', () => {
  it('a member can read their circle; a non-member cannot', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'circles/c1')));
    await assertFails(getDoc(doc(as('eve'), 'circles/c1')));
  });
  it('you can create a circle with only yourself in it', async () => {
    await assertSucceeds(setDoc(doc(as('eve'), 'circles/c9'), { ownerUid: 'eve', memberUids: ['eve'], createdAt: serverTimestamp() }));
  });
  it('you cannot create a circle owned by someone else or with other members', async () => {
    await assertFails(setDoc(doc(as('eve'), 'circles/c9'), { ownerUid: 'alice', memberUids: ['alice'], createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as('eve'), 'circles/c9'), { ownerUid: 'eve', memberUids: ['eve', 'bob'], createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as('eve'), 'circles/c9'), { ownerUid: 'eve', memberUids: ['eve'], createdAt: serverTimestamp(), extra: 1 }));
  });
  it('joining with a live invite works', async () => {
    await assertSucceeds(updateDoc(doc(as('eve'), 'circles/c2'), { memberUids: arrayUnion('eve'), joinCode: 'good' }));
  });
  it('joining with an expired invite, a wrong circle invite, or no invite fails', async () => {
    await assertFails(updateDoc(doc(as('eve'), 'circles/c2'), { memberUids: arrayUnion('eve'), joinCode: 'old' }));
    await assertFails(updateDoc(doc(as('eve'), 'circles/c1'), { memberUids: arrayUnion('eve'), joinCode: 'good' }));
    await assertFails(updateDoc(doc(as('eve'), 'circles/c2'), { memberUids: arrayUnion('eve'), joinCode: 'nope' }));
    await assertFails(updateDoc(doc(as('eve'), 'circles/c2'), { memberUids: arrayUnion('eve') }));
  });
  it('a join cannot add someone else, change the owner, or add two people', async () => {
    await assertFails(updateDoc(doc(as('eve'), 'circles/c2'), { memberUids: arrayUnion('mallory'), joinCode: 'good' }));
    await assertFails(updateDoc(doc(as('eve'), 'circles/c2'), { memberUids: arrayUnion('eve'), ownerUid: 'eve', joinCode: 'good' }));
    await assertFails(updateDoc(doc(as('eve'), 'circles/c2'), { memberUids: arrayUnion('eve', 'mallory'), joinCode: 'good' }));
  });
});

describe('invites', () => {
  it('the circle owner can create an invite that lasts under 7 days', async () => {
    await assertSucceeds(setDoc(doc(as('alice'), 'invites/new1'), { circleId: 'c1', createdBy: 'alice', expiresAt: days(2) }));
  });
  it('a non-owner cannot invite to someone elses circle, and long or odd invites are refused', async () => {
    await assertFails(setDoc(doc(as('bob'), 'invites/new1'), { circleId: 'c1', createdBy: 'bob', expiresAt: days(2) }));
    await assertFails(setDoc(doc(as('alice'), 'invites/new2'), { circleId: 'c1', createdBy: 'alice', expiresAt: days(30) }));
    await assertFails(setDoc(doc(as('alice'), 'invites/new3'), { circleId: 'c1', createdBy: 'alice', expiresAt: days(2), extra: true }));
  });
  it('you can read an invite only by its code; listing invites is refused', async () => {
    await assertSucceeds(getDoc(doc(as('eve'), 'invites/good')));
    await assertFails(getDocs(collection(as('eve'), 'invites')));
    await assertFails(getDoc(doc(as(null), 'invites/good')));
  });
});

describe('alerts', () => {
  it('a member can send an alert with only the allowed fields', async () => {
    await assertSucceeds(addDoc(collection(as('alice'), 'circles/c1/alerts'), goodAlert()));
  });
  it('an alert with an extra field (such as message text) is refused', async () => {
    await assertFails(addDoc(collection(as('alice'), 'circles/c1/alerts'), goodAlert({ messageText: 'Your account is locked' })));
    await assertFails(addDoc(collection(as('alice'), 'circles/c1/alerts'), goodAlert({ reason: 'secret' })));
  });
  it('an alert cannot be forged as someone else, or carry a long name, a bad verdict or a backdated time', async () => {
    await assertFails(addDoc(collection(as('alice'), 'circles/c1/alerts'), goodAlert({ fromUid: 'bob' })));
    await assertFails(addDoc(collection(as('alice'), 'circles/c1/alerts'), goodAlert({ impersonates: 'x'.repeat(41) })));
    await assertFails(addDoc(collection(as('alice'), 'circles/c1/alerts'), goodAlert({ verdict: 'no_red_flags' })));
    await assertFails(addDoc(collection(as('alice'), 'circles/c1/alerts'), goodAlert({ createdAt: Timestamp.fromMillis(0) })));
  });
  it('a non-member cannot read or send alerts in a circle', async () => {
    await assertFails(getDocs(collection(as('eve'), 'circles/c1/alerts')));
    await assertFails(addDoc(collection(as('eve'), 'circles/c1/alerts'), goodAlert({ fromUid: 'eve' })));
  });
  it('members can read alerts but nobody can edit or delete them', async () => {
    await assertSucceeds(getDocs(collection(as('bob'), 'circles/c1/alerts')));
    await assertFails(updateDoc(doc(as('alice'), 'circles/c1/alerts/a1'), { verdict: 'suspicious' }));
    await assertFails(deleteDoc(doc(as('alice'), 'circles/c1/alerts/a1')));
  });
});
