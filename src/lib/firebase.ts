/**
 * @fileoverview Client-side Google Cloud Firestore & Firebase Auth integration for MedSupply AI.
 * Passes firestoreDatabaseId explicitly, runs startup connection validation, enforces structured
 * Firestore error handling, and falls back seamlessly to server in-memory state when unauthenticated.
 */

import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AuditLogEntry,
  DashboardSummary,
  TransferProposal,
} from '../types/supplyChain.ts';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

const isPlaceholderConfig =
  !firebaseConfig.projectId ||
  firebaseConfig.projectId === 'remixed-project-id' ||
  !firebaseConfig.firestoreDatabaseId ||
  firebaseConfig.firestoreDatabaseId === 'remixed-firestore-database-id';

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (!isPlaceholderConfig && typeof window !== 'undefined') {
  try {
    appInstance = initializeApp(firebaseConfig);
    dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
    authInstance = getAuth(appInstance);
  } catch (err: unknown) {
    console.error('Firebase initialization warning:', err);
  }
}

export const db = dbInstance;
export const auth = authInstance;
export const isFirestoreConfigured = Boolean(dbInstance && authInstance);

/**
 * Throws a structured JSON error string containing auth context and Firestore path.
 */
export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Startup connectivity check per Firebase integration specification.
 */
export async function testFirestoreConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error: unknown) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client appears offline).');
      return false;
    }
    // Permission denied on /test/connection still proves live network reachability to Firestore
    return true;
  }
}

if (typeof window !== 'undefined' && isFirestoreConfigured) {
  void testFirestoreConnection();
}

/**
 * Signs in an authorized healthcare operator using Google Auth popup.
 */
export async function signInWithGoogleOperator(): Promise<User | null> {
  if (!auth) return null;
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

/**
 * Signs out the active operator.
 */
export async function signOutOperator(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

/**
 * Persists a one-time deterministic seed snapshot (<= 10 docs) to Firestore guarded by a sentinel doc.
 */
export async function syncSeedSnapshotToFirestore(
  user: User,
  summary: DashboardSummary,
): Promise<boolean> {
  if (!db || !user.emailVerified) return false;

  const sentinelPath = `seedSentinels/${user.uid}`;
  try {
    const sentinelRef = doc(db, 'seedSentinels', user.uid);
    const sentinelSnap = await getDoc(sentinelRef);
    if (sentinelSnap.exists()) {
      return true;
    }

    const batch = writeBatch(db);
    // Persist the top 6 critical/benchmark facility-medicine pairs + sentinel (well within <= 10 docs)
    const priorityForecasts = summary.forecasts.slice(0, 6);
    for (const f of priorityForecasts) {
      const rec = summary.inventory.find((r) => r.id === f.recordId);
      const med = summary.medicines.find((m) => m.id === f.medicineId);
      const earliestExpiry = rec?.batches.length
        ? Math.min(...rec.batches.map((b) => b.daysToExpiry))
        : 90;

      const docId = `${user.uid.slice(0, 12)}_${f.recordId}`;
      batch.set(doc(db, 'facilityInventories', docId), {
        ownerId: user.uid,
        facilityId: f.facilityId,
        facilityName: f.facilityName.slice(0, 120),
        medicineId: f.medicineId,
        medicineName: f.medicineName.slice(0, 120),
        totalUnits: f.currentStock,
        avgDailyBurn: f.projectedDailyBurn,
        leadTimeDays: med?.supplierLeadTimeDays ?? 7,
        batchCount: rec?.batches.length ?? 0,
        earliestExpiryDays: earliestExpiry,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(sentinelRef, {
      ownerId: user.uid,
      version: '1.0.0',
      seededAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.WRITE, sentinelPath);
  }
}

/**
 * Persists a reviewed transfer proposal and immutable audit record to Firestore when signed in.
 */
export async function persistTransferDecisionToFirestore(
  user: User,
  proposal: TransferProposal,
  auditEntry: AuditLogEntry,
): Promise<void> {
  if (!db || !user.emailVerified) return;

  const proposalDocId = `${user.uid.slice(0, 12)}_${proposal.id}`.slice(0, 120);
  const auditDocId = `${user.uid.slice(0, 12)}_${auditEntry.id}`.slice(0, 120);

  try {
    const proposalRef = doc(db, 'transferProposals', proposalDocId);
    const existing = await getDoc(proposalRef);

    if (!existing.exists()) {
      await setDoc(proposalRef, {
        ownerId: user.uid,
        medicineId: proposal.medicineId,
        medicineName: proposal.medicineName.slice(0, 120),
        fromFacilityId: proposal.fromFacilityId,
        toFacilityId: proposal.toFacilityId,
        batchId: proposal.batchId,
        quantity: proposal.quantity,
        transitDays: proposal.transitDays,
        status: 'Pending',
        reviewedBy: '',
        reviewReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (proposal.status === 'Approved' || proposal.status === 'Rejected') {
      await setDoc(
        proposalRef,
        {
          status: proposal.status,
          reviewedBy: (proposal.reviewedBy ?? user.displayName ?? 'Operator').slice(0, 120),
          reviewReason: (proposal.reviewReason ?? '').slice(0, 300),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    await setDoc(doc(db, 'auditLogs', auditDocId), {
      ownerId: user.uid,
      actorRole: auditEntry.actorRole,
      action: auditEntry.action.slice(0, 80),
      entityType: auditEntry.entityType.slice(0, 64),
      entityId: auditEntry.entityId.slice(0, 128),
      summary: auditEntry.summary.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.WRITE, `transferProposals/${proposalDocId}`);
  }
}
