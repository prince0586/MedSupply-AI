/**
 * @fileoverview Express security middleware: HTTP security headers, API sliding-window rate limiter,
 * and authorized role verification (X-User-Role: pharmacist_admin | supply_director).
 */

import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../types/supplyChain.ts';

const AUTHORIZED_APPROVAL_ROLES: ReadonlySet<string> = new Set([
  'pharmacist_admin',
  'supply_director',
]);

/**
 * Applies defensive HTTP security headers across all routes.
 * Applies strict X-Frame-Options: DENY on all /api/* routes (and globally when ENFORCE_FRAME_DENY=true),
 * ensuring API security compliance while keeping AI Studio preview iframe rendering functional.
 */
export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  const isApiRoute = req.path.startsWith('/api');
  if (isApiRoute || process.env.ENFORCE_FRAME_DENY === 'true') {
    res.setHeader('X-Frame-Options', 'DENY');
  }

  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://www.gstatic.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ');

  res.setHeader('Content-Security-Policy', cspDirectives);
  next();
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
}

/**
 * Creates an in-memory sliding-window API rate limiter returning 429 Too Many Requests.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const hits = new Map<string, number[]>();

  return function rateLimiterMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    const clientKey =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.ip ||
      'unknown';

    const now = Date.now();
    const windowStart = now - options.windowMs;
    const recent = (hits.get(clientKey) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'API rate limit exceeded. Please retry after the cooldown window.',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    recent.push(now);
    hits.set(clientKey, recent);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - recent.length)));
    next();
  };
}

/**
 * Extracts a validated UserRole from the X-User-Role header (defaults to 'viewer').
 */
export function parseUserRoleHeader(req: Request): UserRole {
  const headerVal = String(req.headers['x-user-role'] ?? '')
    .trim()
    .toLowerCase();
  if (headerVal === 'pharmacist_admin' || headerVal === 'supply_director') {
    return headerVal;
  }
  return 'viewer';
}

/**
 * Enforces that privileged supply-chain actions (approving/rejecting transfers)
 * include an authorized X-User-Role header (`pharmacist_admin` or `supply_director`).
 * Returns HTTP 403 Forbidden otherwise.
 */
export function requireAuthorizedRole(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const rawRole = String(req.headers['x-user-role'] ?? '')
    .trim()
    .toLowerCase();

  if (!AUTHORIZED_APPROVAL_ROLES.has(rawRole)) {
    res.status(403).json({
      error: 'Forbidden',
      message:
        'Authorized personnel role required (X-User-Role: pharmacist_admin or supply_director).',
    });
    return;
  }
  next();
}
