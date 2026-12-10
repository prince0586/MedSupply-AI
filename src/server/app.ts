/**
 * @fileoverview Express API application factory for MedSupply AI (/api/v1/*).
 * Decoupled from HTTP listener so automated Supertest suites can invoke routes directly.
 */

import express, { type Express, type Request, type Response } from 'express';
import { generateDecisionIntelligence } from '../services/decisionIntelligenceService.ts';
import {
  createRateLimiter,
  parseUserRoleHeader,
  requireAuthorizedRole,
  securityHeadersMiddleware,
} from './middleware.ts';
import { SupplyChainStore } from './store.ts';
import {
  DecisionIntelligenceRequestSchema,
  InventoryUpdateSchema,
  SimulationMultiplierSchema,
  TransferIdParamSchema,
  TransferReviewSchema,
} from './validation.ts';

export interface CreateAppOptions {
  store?: SupplyChainStore;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
}

/**
 * Creates a configured Express application with all MedSupply AI /api/v1/* endpoints.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const store = options.store ?? new SupplyChainStore();

  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '64kb' }));

  const apiLimiter = createRateLimiter({
    windowMs: options.rateLimitWindowMs ?? 60_000,
    maxRequests: options.rateLimitMax ?? 120,
  });

  app.use('/api/v1', apiLimiter);

  /** Health check endpoint for Google Cloud Run probes. */
  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'medsupply-ai',
      timestamp: new Date().toISOString(),
    });
  });

  /** Returns full computed dashboard summary (KPIs, forecasts, expiry, transfers, procurement, audit logs). */
  app.get('/api/v1/dashboard', (_req: Request, res: Response) => {
    const summary = store.getDashboardSummary();
    res.status(200).json(summary);
  });

  /** Returns predictive stockout forecasts sorted by urgency. */
  app.get('/api/v1/predictions', (_req: Request, res: Response) => {
    const summary = store.getDashboardSummary();
    res.status(200).json({
      referenceDate: summary.referenceDate,
      demandMultiplier: summary.demandMultiplier,
      computeTimeMs: summary.computeTimeMs,
      forecasts: summary.forecasts,
    });
  });

  /** Returns FEFO batch expiry audit items expiring within 30 days. */
  app.get('/api/v1/expiry', (_req: Request, res: Response) => {
    const summary = store.getDashboardSummary();
    res.status(200).json({
      referenceDate: summary.referenceDate,
      expiryAudits: summary.expiryAudits,
      projectedWastageUnits: summary.kpis.projectedWastageUnits,
    });
  });

  /** Returns constrained redistribution transfer proposals. */
  app.get('/api/v1/transfers', (_req: Request, res: Response) => {
    const summary = store.getDashboardSummary();
    res.status(200).json({
      transferProposals: summary.transferProposals,
    });
  });

  /** Returns intelligent procurement plan with ROP and urgency alerts. */
  app.get('/api/v1/procurement', (_req: Request, res: Response) => {
    const summary = store.getDashboardSummary();
    res.status(200).json({
      procurementPlan: summary.procurementPlan,
    });
  });

  /** Updates on-hand stock for a facility-medicine pair (validates >= 0 via Zod -> 422 on invalid). */
  app.patch('/api/v1/inventory', (req: Request, res: Response) => {
    const parsed = InventoryUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: 'Unprocessable Entity',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    const role = parseUserRoleHeader(req);
    const actorName = String(req.headers['x-user-name'] ?? 'Clinical Operator').slice(0, 80);
    const updated = store.updateInventoryStock(
      parsed.data.recordId,
      parsed.data.totalUnits,
      role,
      actorName,
    );

    if (!updated) {
      res.status(422).json({
        error: 'Unprocessable Entity',
        details: [{ path: 'recordId', message: `Unknown inventory record ID: ${parsed.data.recordId}` }],
      });
      return;
    }

    res.status(200).json(updated);
  });

  /** Updates What-If demand surge multiplier (0.25x to 4.0x). */
  app.post('/api/v1/simulate/demand', (req: Request, res: Response) => {
    const parsed = SimulationMultiplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: 'Unprocessable Entity',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    const role = parseUserRoleHeader(req);
    const actorName = String(req.headers['x-user-name'] ?? 'Clinical Operator').slice(0, 80);
    const summary = store.setDemandMultiplier(parsed.data.demandMultiplier, role, actorName);
    res.status(200).json(summary);
  });

  /** One-click Reset Simulation restoring exact benchmark seed values. */
  app.post('/api/v1/simulate/reset', (req: Request, res: Response) => {
    const role = parseUserRoleHeader(req);
    const actorName = String(req.headers['x-user-name'] ?? 'Clinical Operator').slice(0, 80);
    const summary = store.reset(role, actorName);
    res.status(200).json(summary);
  });

  /**
   * Approves or rejects a Transfer Proposal.
   * Requires X-User-Role: pharmacist_admin | supply_director (403 otherwise).
   * Validates ID and payload with Zod (422 otherwise).
   */
  app.post(
    '/api/v1/transfers/:proposalId/review',
    requireAuthorizedRole,
    (req: Request, res: Response) => {
      const idCheck = TransferIdParamSchema.safeParse(req.params.proposalId);
      if (!idCheck.success) {
        res.status(422).json({
          error: 'Unprocessable Entity',
          details: idCheck.error.issues.map((issue) => ({
            path: 'proposalId',
            message: issue.message,
          })),
        });
        return;
      }

      const bodyCheck = TransferReviewSchema.safeParse(req.body);
      if (!bodyCheck.success) {
        res.status(422).json({
          error: 'Unprocessable Entity',
          details: bodyCheck.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        });
        return;
      }

      const role = parseUserRoleHeader(req);
      const actorName =
        bodyCheck.data.actorName ||
        String(req.headers['x-user-name'] ?? (role === 'supply_director' ? 'Supply Director' : 'Pharmacist Admin')).slice(0, 80);

      const result = store.reviewTransferProposal(
        idCheck.data,
        bodyCheck.data.decision,
        role,
        actorName,
        bodyCheck.data.reason,
      );

      if (!result) {
        res.status(404).json({
          error: 'Not Found',
          message: `Transfer proposal ${idCheck.data} not found.`,
        });
        return;
      }

      res.status(200).json(result);
    },
  );

  /**
   * Server-side AI Decision Intelligence endpoint calling gemini-4-hydrogen
   * with inventory-hash TTL cache and deterministic fallback.
   */
  app.post('/api/v1/ai/decision-briefing', async (req: Request, res: Response) => {
    const parsed = DecisionIntelligenceRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(422).json({
        error: 'Unprocessable Entity',
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    const summary = store.getDashboardSummary();
    const briefing = await generateDecisionIntelligence(
      summary,
      parsed.data.focusQuery,
      Boolean(parsed.data.forceRefresh),
    );
    res.status(200).json(briefing);
  });

  return app;
}
