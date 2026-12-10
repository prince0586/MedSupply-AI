/**
 * @fileoverview Express security middleware: defense-in-depth HTTP headers, bounded API
 * sliding-window rate limiter, role authorization, header sanitization, and JSON error handlers.
 */

import type { NextFunction, Request, Response } from 'express';
import { MAX_RATE_LIMIT_TRACKED_CLIENTS } from '../config/constants.ts';
import type { UserRole } from '../types/supplyChain.ts';

const AUTHORIZED_APPROVAL_ROLES: ReadonlySet<string> = new Set([
  'pharmacist_admin',
  'supply_director',
]);

/**
 * Strips control characters and HTML-significant angle brackets from untrusted header text.
 */
export function sanitizeHeaderText(
  rawHeader: string | string[] | undefined,
  fallback: string,
  maxLength: number = 80,
): string {
  const firstVal = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const cleaned = String(firstVal ?? '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLength);
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Applies defensive HTTP security headers across all routes.
 * Applies strict X-Frame-Options: DENY on all /api/* routes (and globally when ENFORCE_FRAME_DENY=true),
 * ensuring API security compliance while keeping preview iframe rendering functional.
 */
export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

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
  maxTrackedClients?: number;
}

/**
 * Creates a bounded in-memory sliding-window API rate limiter returning 429 Too Many Requests.
 * Automatically evicts stale entries to prevent unbounded memory growth under spoofed IP traffic.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const hits = new Map<string, number[]>();
  const maxClients = options.maxTrackedClients ?? MAX_RATE_LIMIT_TRACKED_CLIENTS;

  return function rateLimiterMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    const forwardedHeader = req.headers['x-forwarded-for'];
    const firstForwarded = Array.isArray(forwardedHeader) ? forwardedHeader[0] : forwardedHeader;
    const clientKey = firstForwarded?.split(',')[0]?.trim() || req.ip || 'unknown';

    const now = Date.now();
    const windowStart = now - options.windowMs;

    if (hits.size >= maxClients && !hits.has(clientKey)) {
      for (const [key, timestamps] of hits.entries()) {
        if (timestamps.every((ts) => ts <= windowStart)) {
          hits.delete(key);
        }
      }
      if (hits.size >= maxClients) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) {
          hits.delete(oldestKey);
        }
      }
    }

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

/**
 * Converts malformed JSON body parse errors into clean JSON 400 Bad Request responses
 * without leaking internal stack traces or Express HTML error pages.
 */
export function jsonSyntaxErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: unknown }).status === 400
  ) {
    res.status(400).json({
      error: 'Bad Request',
      message: 'Malformed JSON payload. Please verify request syntax.',
    });
    return;
  }
  next(err);
}

/**
 * Catch-all Express error middleware that prevents internal stack trace leakage.
 */
export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  console.error('[MedSupply API Error]', message);
  if (res.headersSent) {
    return;
  }
  res.status(500).json({
    error: 'Internal Server Error',
    message: 'An unexpected error occurred while processing the request.',
  });
}
