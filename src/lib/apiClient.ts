/**
 * @fileoverview Typed client API module communicating exclusively with /api/v1/* server routes.
 * Never imports @google/genai or exposes server secrets to the browser.
 */

import type {
  DashboardSummary,
  DecisionIntelligenceResponse,
  TransferProposal,
  UserRole,
} from '../types/supplyChain.ts';

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly details?: Array<{ path: string; message: string }>;

  constructor(
    message: string,
    status: number,
    details?: Array<{ path: string; message: string }>,
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.details = details;
  }
}

interface ErrorPayload {
  error?: string;
  message?: string;
  details?: Array<{ path: string; message: string }>;
}

async function handleJsonResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errBody = (parsed ?? {}) as ErrorPayload;
    const detailMsg = errBody.details?.map((d) => d.message).join('; ');
    const msg = detailMsg || errBody.message || errBody.error || `Request failed (${response.status})`;
    throw new ApiRequestError(msg, response.status, errBody.details);
  }

  return parsed as T;
}

function buildRoleHeaders(role: UserRole, actorName: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'X-User-Role': role,
    'X-User-Name': actorName,
  };
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const res = await fetch('/api/v1/dashboard', { method: 'GET' });
  return handleJsonResponse<DashboardSummary>(res);
}

export async function updateInventoryUnits(
  recordId: string,
  totalUnits: number,
  role: UserRole,
  actorName: string,
): Promise<DashboardSummary> {
  const res = await fetch('/api/v1/inventory', {
    method: 'PATCH',
    headers: buildRoleHeaders(role, actorName),
    body: JSON.stringify({ recordId, totalUnits }),
  });
  return handleJsonResponse<DashboardSummary>(res);
}

export async function updateDemandMultiplier(
  demandMultiplier: number,
  role: UserRole,
  actorName: string,
): Promise<DashboardSummary> {
  const res = await fetch('/api/v1/simulate/demand', {
    method: 'POST',
    headers: buildRoleHeaders(role, actorName),
    body: JSON.stringify({ demandMultiplier }),
  });
  return handleJsonResponse<DashboardSummary>(res);
}

export async function resetSimulation(
  role: UserRole,
  actorName: string,
): Promise<DashboardSummary> {
  const res = await fetch('/api/v1/simulate/reset', {
    method: 'POST',
    headers: buildRoleHeaders(role, actorName),
  });
  return handleJsonResponse<DashboardSummary>(res);
}

export async function reviewTransferProposal(
  proposalId: string,
  decision: 'Approved' | 'Rejected',
  role: UserRole,
  actorName: string,
  reason?: string,
): Promise<{ proposal: TransferProposal; summary: DashboardSummary }> {
  const res = await fetch(`/api/v1/transfers/${encodeURIComponent(proposalId)}/review`, {
    method: 'POST',
    headers: buildRoleHeaders(role, actorName),
    body: JSON.stringify({ decision, actorName, reason }),
  });
  return handleJsonResponse<{ proposal: TransferProposal; summary: DashboardSummary }>(res);
}

export async function fetchDecisionBriefing(
  focusQuery?: string,
  forceRefresh: boolean = false,
): Promise<DecisionIntelligenceResponse> {
  const res = await fetch('/api/v1/ai/decision-briefing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      focusQuery: focusQuery?.trim() || undefined,
      forceRefresh,
    }),
  });
  return handleJsonResponse<DecisionIntelligenceResponse>(res);
}
