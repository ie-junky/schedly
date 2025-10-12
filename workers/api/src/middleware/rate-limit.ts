/**
 * Rate limiting middleware using Workers KV
 */

import { Context, Next } from 'hono';
import { createMiddleware } from 'hono/factory';
import { Env, Variables } from '../types';
import { RateLimitError } from './error';

interface RateLimitOptions {
  limit?: number;
  windowMs?: number;
  keyGenerator?: (c: Context) => string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

/**
 * Rate limiting middleware
 */
export function rateLimiter(options: RateLimitOptions = {}) {
  const {
    limit = 100, // requests
    windowMs = 60 * 1000, // 1 minute
    keyGenerator = defaultKeyGenerator,
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
  } = options;

  return createMiddleware<{ Bindings: Env; Variables: Variables }>(
    async (c: Context<{ Bindings: Env; Variables: Variables }>, next: Next) => {
      const key = `ratelimit:${keyGenerator(c)}`;
      const now = Date.now();

      try {
        // Get current rate limit data
        const data = await c.env.RATE_LIMIT.get(key, 'json') as RateLimitEntry | null;

        let entry: RateLimitEntry;

        if (!data || data.resetAt <= now) {
          // Create new window
          entry = {
            count: 1,
            resetAt: now + windowMs
          };
        } else {
          // Increment existing window
          entry = {
            count: data.count + 1,
            resetAt: data.resetAt
          };
        }

        // Check if limit exceeded
        if (entry.count > limit) {
          const retryAfter = Math.ceil((entry.resetAt - now) / 1000);

          // Set rate limit headers
          c.header('X-RateLimit-Limit', String(limit));
          c.header('X-RateLimit-Remaining', '0');
          c.header('X-RateLimit-Reset', new Date(entry.resetAt).toISOString());
          c.header('Retry-After', String(retryAfter));

          throw new RateLimitError(retryAfter);
        }

        // Update rate limit data
        await c.env.RATE_LIMIT.put(key, JSON.stringify(entry), {
          expirationTtl: Math.ceil((entry.resetAt - now) / 1000)
        });

        // Set rate limit headers
        c.header('X-RateLimit-Limit', String(limit));
        c.header('X-RateLimit-Remaining', String(Math.max(0, limit - entry.count)));
        c.header('X-RateLimit-Reset', new Date(entry.resetAt).toISOString());

        // Execute the request
        await next();

        // Optionally skip counting successful requests
        if (skipSuccessfulRequests && c.res.status < 400) {
          // Decrement the count
          if (data && data.resetAt > now) {
            await c.env.RATE_LIMIT.put(key, JSON.stringify({
              count: Math.max(1, entry.count - 1),
              resetAt: entry.resetAt
            }), {
              expirationTtl: Math.ceil((entry.resetAt - now) / 1000)
            });
          }
        }

      } catch (error) {
        // Re-throw rate limit errors
        if (error instanceof RateLimitError) {
          throw error;
        }

        // Log other errors but don't block the request
        console.error('Rate limiting error:', error);
        await next();
      }
    }
  );
}

/**
 * Default key generator using IP address and user ID
 */
function defaultKeyGenerator(c: Context<{ Bindings: Env; Variables: Variables }>): string {
  const user = c.get('user');

  if (user) {
    // Use user ID for authenticated requests
    return `user:${user.id}`;
  }

  // Use IP address for anonymous requests
  const ip = c.req.header('CF-Connecting-IP') ||
             c.req.header('X-Forwarded-For')?.split(',')[0] ||
             c.req.header('X-Real-IP') ||
             'unknown';

  return `ip:${ip}`;
}

/**
 * Strict rate limiter for sensitive endpoints
 */
export function strictRateLimiter(options: RateLimitOptions = {}) {
  return rateLimiter({
    limit: 5,
    windowMs: 15 * 60 * 1000, // 15 minutes
    ...options
  });
}

/**
 * API key rate limiter
 */
export function apiKeyRateLimiter(options: RateLimitOptions = {}) {
  return rateLimiter({
    limit: 1000,
    windowMs: 60 * 1000, // 1 minute
    keyGenerator: (c) => {
      const apiKey = c.req.header('X-API-Key');
      if (apiKey) {
        return `api:${apiKey}`;
      }
      return defaultKeyGenerator(c);
    },
    ...options
  });
}

/**
 * Per-endpoint rate limiter with different limits
 */
export function endpointRateLimiter(limits: Record<string, RateLimitOptions>) {
  return createMiddleware<{ Bindings: Env; Variables: Variables }>(
    async (c: Context<{ Bindings: Env; Variables: Variables }>, next: Next) => {
      const path = c.req.path;

      // Find matching limit configuration
      for (const [pattern, options] of Object.entries(limits)) {
        if (path.startsWith(pattern) || path.match(pattern)) {
          const limiter = rateLimiter(options);
          return limiter(c, next);
        }
      }

      // Default rate limit
      const defaultLimiter = rateLimiter();
      return defaultLimiter(c, next);
    }
  );
}

/**
 * Distributed rate limiter using Durable Objects
 * For more accurate rate limiting across multiple regions
 */
export class RateLimiterDO implements DurableObject {
  private state: DurableObjectState;
  private env: any;
  private windows: Map<string, RateLimitEntry> = new Map();

  constructor(state: DurableObjectState, env: any) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/check') {
      const { key, limit, windowMs } = await request.json() as any;
      const now = Date.now();

      let entry = this.windows.get(key);

      if (!entry || entry.resetAt <= now) {
        entry = {
          count: 1,
          resetAt: now + windowMs
        };
      } else {
        entry.count++;
      }

      this.windows.set(key, entry);

      // Clean up old entries periodically
      if (Math.random() < 0.1) {
        for (const [k, v] of this.windows.entries()) {
          if (v.resetAt <= now) {
            this.windows.delete(k);
          }
        }
      }

      const allowed = entry.count <= limit;
      const remaining = Math.max(0, limit - entry.count);

      return new Response(JSON.stringify({
        allowed,
        count: entry.count,
        remaining,
        resetAt: entry.resetAt
      }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response('Not Found', { status: 404 });
  }
}