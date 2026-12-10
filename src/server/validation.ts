/**
 * @fileoverview Zod validation schemas for MedSupply AI API routes.
 * Rejects negative stock quantities, malformed IDs, invalid roles, and out-of-range parameters.
 */

import { z } from 'zod';
import {
  MAX_DEMAND_MULTIPLIER,
  MAX_INVENTORY_UNITS,
  MIN_DEMAND_MULTIPLIER,
} from '../config/constants.ts';

const safeIdRegex = /^[a-zA-Z0-9_-]{1,80}$/;

export const InventoryUpdateSchema = z.object({
  recordId: z
    .string()
    .regex(safeIdRegex, 'recordId must contain only alphanumeric, underscore, or hyphen characters'),
  totalUnits: z
    .number({ message: 'totalUnits must be a valid finite number' })
    .finite('totalUnits must be finite')
    .min(0, 'totalUnits cannot be negative')
    .max(
      MAX_INVENTORY_UNITS,
      `totalUnits exceeds maximum storage capacity (${MAX_INVENTORY_UNITS.toLocaleString()})`,
    ),
});

export const TransferReviewSchema = z.object({
  decision: z.enum(['Approved', 'Rejected'], {
    message: 'decision must be either Approved or Rejected',
  }),
  actorName: z
    .string()
    .trim()
    .min(2, 'actorName must be at least 2 characters')
    .max(100, 'actorName must be at most 100 characters')
    .optional(),
  reason: z
    .string()
    .trim()
    .max(300, 'reason must be at most 300 characters')
    .optional(),
});

export const SimulationMultiplierSchema = z.object({
  demandMultiplier: z
    .number({ message: 'demandMultiplier must be a number' })
    .finite()
    .min(MIN_DEMAND_MULTIPLIER, `demandMultiplier must be at least ${MIN_DEMAND_MULTIPLIER}x`)
    .max(MAX_DEMAND_MULTIPLIER, `demandMultiplier cannot exceed ${MAX_DEMAND_MULTIPLIER}x`),
});

export const DecisionIntelligenceRequestSchema = z.object({
  focusQuery: z.string().max(300, 'focusQuery must be 300 characters or fewer').optional(),
  forceRefresh: z.boolean().optional(),
});

export const TransferIdParamSchema = z
  .string()
  .regex(safeIdRegex, 'Invalid transfer proposal ID format');
