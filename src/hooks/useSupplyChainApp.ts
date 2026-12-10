/**
 * @fileoverview Root supply-chain state and API orchestration hook for MedSupply AI.
 * Encapsulates dashboard fetching, What-If mutations, RBAC transfer approvals,
 * Firebase Auth / guarded Firestore sync, and polite screen-reader announcements.
 */

import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiRequestError,
  fetchDashboardSummary,
  fetchDecisionBriefing,
  resetSimulation,
  reviewTransferProposal,
  updateDemandMultiplier,
  updateInventoryUnits,
} from '../lib/apiClient.ts';
import {
  auth,
  isFirestoreConfigured,
  persistTransferDecisionToFirestore,
  signInWithGoogleOperator,
  signOutOperator,
  syncSeedSnapshotToFirestore,
} from '../lib/firebase.ts';
import type {
  DashboardSummary,
  DecisionIntelligenceResponse,
  UserRole,
} from '../types/supplyChain.ts';

export interface AlertBannerState {
  type: 'success' | 'error';
  text: string;
}

export interface UseSupplyChainAppOptions {
  initialSummary?: DashboardSummary;
  initialBriefing?: DecisionIntelligenceResponse;
}

export function useSupplyChainApp({
  initialSummary,
  initialBriefing,
}: UseSupplyChainAppOptions) {
  const [summary, setSummary] = useState<DashboardSummary | null>(initialSummary ?? null);
  const [briefing, setBriefing] = useState<DecisionIntelligenceResponse | null>(
    initialBriefing ?? null,
  );
  const [loading, setLoading] = useState<boolean>(!initialSummary);
  const [briefingLoading, setBriefingLoading] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [userRole, setUserRole] = useState<UserRole>('pharmacist_admin');
  const [actorName, setActorName] = useState<string>('Dr. Priya Nair');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firestoreSynced, setFirestoreSynced] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<AlertBannerState | null>(null);
  const [politeStatus, setPoliteStatus] = useState<string>('');

  const announce = useCallback((message: string) => {
    setPoliteStatus(message);
  }, []);

  const loadBriefing = useCallback(
    async (focusQuery?: string, forceRefresh: boolean = false) => {
      setBriefingLoading(true);
      try {
        const res = await fetchDecisionBriefing(focusQuery, forceRefresh);
        setBriefing(res);
        announce('Decision intelligence briefing updated.');
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Unable to fetch decision briefing.';
        setAlertMessage({ type: 'error', text: msg });
      } finally {
        setBriefingLoading(false);
      }
    },
    [announce],
  );

  useEffect(() => {
    if (initialSummary) return;
    let mounted = true;
    void fetchDashboardSummary()
      .then((data) => {
        if (!mounted) return;
        setSummary(data);
        setLoading(false);
        announce(
          `Loaded ${data.kpis.totalMedicinesTracked} tracked medicines across ${data.facilities.length} facilities.`,
        );
        void loadBriefing();
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        setLoading(false);
        setAlertMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Failed to load supply-chain data from server.',
        });
      });

    return () => {
      mounted = false;
    };
  }, [initialSummary, announce, loadBriefing]);

  useEffect(() => {
    if (!auth || !isFirestoreConfigured) return;
    return onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user?.displayName) {
        setActorName(user.displayName);
      }
    });
  }, []);

  useEffect(() => {
    if (!firebaseUser || !summary || firestoreSynced) return;
    void syncSeedSnapshotToFirestore(firebaseUser, summary)
      .then((synced) => {
        if (synced) {
          setFirestoreSynced(true);
          announce('Synced baseline supply inventory to Google Cloud Firestore.');
        }
      })
      .catch(() => {
        // Fallback smoothly to in-memory server state without disrupting UX
      });
  }, [firebaseUser, summary, firestoreSynced, announce]);

  const handleSignIn = useCallback(async (): Promise<void> => {
    try {
      const user = await signInWithGoogleOperator();
      if (user) {
        setAlertMessage({
          type: 'success',
          text: `Signed in as ${user.displayName ?? user.email ?? 'Operator'} — Firestore persistence active.`,
        });
      }
    } catch (err: unknown) {
      setAlertMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Google sign-in was cancelled.',
      });
    }
  }, []);

  const handleSignOut = useCallback(async (): Promise<void> => {
    await signOutOperator();
    setFirestoreSynced(false);
    setAlertMessage({
      type: 'success',
      text: 'Signed out. Server in-memory fallback remains active.',
    });
  }, []);

  const handleUpdateStock = useCallback(
    async (recordId: string, newTotalUnits: number): Promise<void> => {
      setBusy(true);
      setAlertMessage(null);
      try {
        const updated = await updateInventoryUnits(
          recordId,
          newTotalUnits,
          userRole,
          actorName,
        );
        setSummary(updated);
        setAlertMessage({
          type: 'success',
          text: `Updated inventory for ${recordId} to ${newTotalUnits} units.`,
        });
        void loadBriefing(undefined, false);
      } catch (err: unknown) {
        const msg =
          err instanceof ApiRequestError
            ? `Validation error (${err.status}): ${err.message}`
            : err instanceof Error
              ? err.message
              : 'Unable to update stock.';
        setAlertMessage({ type: 'error', text: msg });
      } finally {
        setBusy(false);
      }
    },
    [userRole, actorName, loadBriefing],
  );

  const handleApplyDemandMultiplier = useCallback(
    async (multiplier: number): Promise<void> => {
      setBusy(true);
      setAlertMessage(null);
      try {
        const updated = await updateDemandMultiplier(multiplier, userRole, actorName);
        setSummary(updated);
        setAlertMessage({
          type: 'success',
          text: `Applied ${multiplier.toFixed(2)}x demand surge multiplier across all facilities.`,
        });
        void loadBriefing(undefined, false);
      } catch (err: unknown) {
        setAlertMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to apply demand surge.',
        });
      } finally {
        setBusy(false);
      }
    },
    [userRole, actorName, loadBriefing],
  );

  const handleResetSimulation = useCallback(async (): Promise<void> => {
    setBusy(true);
    setAlertMessage(null);
    try {
      const resetData = await resetSimulation(userRole, actorName);
      setSummary(resetData);
      setAlertMessage({
        type: 'success',
        text: 'Simulation reset to exact regional baseline (Facility A Epinephrine: 5 units, 4d cover).',
      });
      void loadBriefing(undefined, true);
    } catch (err: unknown) {
      setAlertMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reset simulation.',
      });
    } finally {
      setBusy(false);
    }
  }, [userRole, actorName, loadBriefing]);

  const handleReviewTransfer = useCallback(
    async (proposalId: string, decision: 'Approved' | 'Rejected'): Promise<void> => {
      setBusy(true);
      setAlertMessage(null);
      try {
        const result = await reviewTransferProposal(
          proposalId,
          decision,
          userRole,
          actorName,
        );
        setSummary(result.summary);
        setAlertMessage({
          type: 'success',
          text: `Transfer ${proposalId} marked ${decision} by ${actorName}. Facility inventory and audit trail updated.`,
        });

        const latestAudit = result.summary.auditLogs[0];
        if (firebaseUser && latestAudit) {
          void persistTransferDecisionToFirestore(
            firebaseUser,
            result.proposal,
            latestAudit,
          ).catch(() => {
            // Non-blocking cloud sync fallback
          });
        }
        void loadBriefing(undefined, true);
      } catch (err: unknown) {
        const msg =
          err instanceof ApiRequestError
            ? `Authorization / validation error (${err.status}): ${err.message}`
            : err instanceof Error
              ? err.message
              : 'Unable to process transfer decision.';
        setAlertMessage({ type: 'error', text: msg });
      } finally {
        setBusy(false);
      }
    },
    [userRole, actorName, firebaseUser, loadBriefing],
  );

  return {
    summary,
    briefing,
    loading,
    briefingLoading,
    busy,
    userRole,
    actorName,
    firebaseUser,
    alertMessage,
    politeStatus,
    setUserRole,
    setActorName,
    setAlertMessage,
    announce,
    loadBriefing,
    handleSignIn,
    handleSignOut,
    handleUpdateStock,
    handleApplyDemandMultiplier,
    handleResetSimulation,
    handleReviewTransfer,
  };
}
