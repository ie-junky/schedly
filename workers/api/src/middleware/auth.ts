/**
 * Authentication middleware for JWT token verification
 */

import { Context, Next } from 'hono';
import { createMiddleware } from 'hono/factory';
import { sign, verify } from '@tsndr/cloudflare-worker-jwt';
import { Env, Variables, User, JWTPayload, UserRole } from '../types';

/**
 * Generate JWT access token
 */
export async function generateAccessToken(
  user: User,
  secret: string,
  sessionId: string
): Promise<string> {
  const payload: JWTPayload = {
    sub: user.id,
    email: user.email,
    role: user.role as UserRole,
    jti: sessionId,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60), // 24 hours
  };

  return await sign(payload, secret);
}

/**
 * Generate refresh token
 */
export function generateRefreshToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Verify and decode JWT token
 */
export async function verifyToken(
  token: string,
  secret: string
): Promise<JWTPayload | null> {
  try {
    const isValid = await verify(token, secret);
    if (!isValid) return null;

    // Decode the token to get payload
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const payload = JSON.parse(atob(parts[1]));

    // Check expiration
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return payload as JWTPayload;
  } catch (error) {
    console.error('Token verification error:', error);
    return null;
  }
}

/**
 * JWT authentication middleware
 */
export const authMiddleware = () => {
  return createMiddleware<{ Bindings: Env; Variables: Variables }>(
    async (c: Context<{ Bindings: Env; Variables: Variables }>, next: Next) => {
      const authHeader = c.req.header('Authorization');

      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return c.json({ error: 'Unauthorized', message: 'Missing or invalid token' }, 401);
      }

      const token = authHeader.substring(7);

      try {
        // Verify token
        const payload = await verifyToken(token, c.env.JWT_SECRET);

        if (!payload) {
          return c.json({ error: 'Unauthorized', message: 'Invalid token' }, 401);
        }

        // Check if session exists and is valid
        const session = await c.env.SESSIONS.get(`session:${payload.jti}`);
        if (!session) {
          return c.json({ error: 'Unauthorized', message: 'Session expired' }, 401);
        }

        const sessionData = JSON.parse(session);

        // Check if session has expired
        if (new Date(sessionData.expires_at) < new Date()) {
          await c.env.SESSIONS.delete(`session:${payload.jti}`);
          return c.json({ error: 'Unauthorized', message: 'Session expired' }, 401);
        }

        // Get user from database to ensure they still exist and haven't been deactivated
        const user = await c.env.DB.prepare(`
          SELECT id, email, role, email_verified
          FROM users
          WHERE id = ?
        `).bind(payload.sub).first<User>();

        if (!user) {
          return c.json({ error: 'Unauthorized', message: 'User not found' }, 401);
        }

        // Set user context
        c.set('user', {
          id: user.id,
          email: user.email,
          role: user.role as string,
        });

        await next();
      } catch (error) {
        console.error('Auth middleware error:', error);
        return c.json({ error: 'Unauthorized', message: 'Authentication failed' }, 401);
      }
    }
  );
};

/**
 * Role-based access control middleware
 */
export const requireRole = (allowedRoles: UserRole[]) => {
  return createMiddleware<{ Bindings: Env; Variables: Variables }>(
    async (c: Context<{ Bindings: Env; Variables: Variables }>, next: Next) => {
      const user = c.get('user');

      if (!user) {
        return c.json({ error: 'Unauthorized', message: 'User not authenticated' }, 401);
      }

      if (!allowedRoles.includes(user.role as UserRole)) {
        return c.json({ error: 'Forbidden', message: 'Insufficient permissions' }, 403);
      }

      await next();
    }
  );
};

/**
 * Optional authentication middleware
 * Sets user context if valid token is provided, but doesn't require it
 */
export const optionalAuth = () => {
  return createMiddleware<{ Bindings: Env; Variables: Variables }>(
    async (c: Context<{ Bindings: Env; Variables: Variables }>, next: Next) => {
      const authHeader = c.req.header('Authorization');

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7);

        try {
          const payload = await verifyToken(token, c.env.JWT_SECRET);

          if (payload) {
            // Check if session exists
            const session = await c.env.SESSIONS.get(`session:${payload.jti}`);

            if (session) {
              const sessionData = JSON.parse(session);

              // Check if session hasn't expired
              if (new Date(sessionData.expires_at) >= new Date()) {
                // Get user from database
                const user = await c.env.DB.prepare(`
                  SELECT id, email, role
                  FROM users
                  WHERE id = ?
                `).bind(payload.sub).first<User>();

                if (user) {
                  c.set('user', {
                    id: user.id,
                    email: user.email,
                    role: user.role as string,
                  });
                }
              }
            }
          }
        } catch (error) {
          // Silently ignore invalid tokens for optional auth
          console.log('Optional auth token invalid:', error);
        }
      }

      await next();
    }
  );
};

/**
 * Provider access middleware
 * Ensures the user is a provider and optionally owns the resource
 */
export const requireProvider = (checkOwnership: boolean = false) => {
  return createMiddleware<{ Bindings: Env; Variables: Variables }>(
    async (c: Context<{ Bindings: Env; Variables: Variables }>, next: Next) => {
      const user = c.get('user');

      if (!user) {
        return c.json({ error: 'Unauthorized', message: 'User not authenticated' }, 401);
      }

      // Super admins bypass all checks
      if (user.role === UserRole.SUPER_ADMIN) {
        return next();
      }

      if (user.role !== UserRole.PROVIDER) {
        return c.json({ error: 'Forbidden', message: 'Provider access required' }, 403);
      }

      if (checkOwnership) {
        const providerId = c.req.param('providerId') || c.req.param('id');

        if (providerId) {
          // Get provider record
          const provider = await c.env.DB.prepare(`
            SELECT id, user_id
            FROM providers
            WHERE id = ? AND user_id = ?
          `).bind(providerId, user.id).first();

          if (!provider) {
            return c.json({ error: 'Forbidden', message: 'Access denied' }, 403);
          }
        }
      }

      await next();
    }
  );
};

/**
 * Client access middleware
 * Ensures the user owns the resource or is authorized to access it
 */
export const requireOwnership = () => {
  return createMiddleware<{ Bindings: Env; Variables: Variables }>(
    async (c: Context<{ Bindings: Env; Variables: Variables }>, next: Next) => {
      const user = c.get('user');

      if (!user) {
        return c.json({ error: 'Unauthorized', message: 'User not authenticated' }, 401);
      }

      // Super admins bypass all checks
      if (user.role === UserRole.SUPER_ADMIN) {
        return next();
      }

      // Check resource ownership based on the endpoint
      const path = c.req.path;

      if (path.includes('/appointments/') || path.includes('/bookings/')) {
        const appointmentId = c.req.param('id');

        if (appointmentId) {
          const appointment = await c.env.DB.prepare(`
            SELECT id, client_id, provider_id
            FROM appointments
            WHERE id = ?
          `).bind(appointmentId).first<any>();

          if (!appointment) {
            return c.json({ error: 'Not found', message: 'Appointment not found' }, 404);
          }

          // Check if user is the client or the provider
          if (user.role === UserRole.PROVIDER) {
            const provider = await c.env.DB.prepare(`
              SELECT id FROM providers
              WHERE id = ? AND user_id = ?
            `).bind(appointment.provider_id, user.id).first();

            if (!provider) {
              return c.json({ error: 'Forbidden', message: 'Access denied' }, 403);
            }
          } else if (appointment.client_id !== user.id) {
            return c.json({ error: 'Forbidden', message: 'Access denied' }, 403);
          }
        }
      }

      await next();
    }
  );
};

/**
 * Hash password using Web Crypto API
 */
export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hash = await crypto.subtle.digest('SHA-256', data);

  // Add salt for better security
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltedData = new Uint8Array(salt.length + hash.byteLength);
  saltedData.set(salt);
  saltedData.set(new Uint8Array(hash), salt.length);

  const saltedHash = await crypto.subtle.digest('SHA-256', saltedData);

  // Convert to base64
  const hashArray = Array.from(new Uint8Array(saltedHash));
  const saltArray = Array.from(salt);

  return btoa(String.fromCharCode(...saltArray)) + ':' + btoa(String.fromCharCode(...hashArray));
}

/**
 * Verify password against hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    const [saltStr, hashStr] = hash.split(':');
    const salt = Uint8Array.from(atob(saltStr), c => c.charCodeAt(0));

    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const passwordHash = await crypto.subtle.digest('SHA-256', data);

    const saltedData = new Uint8Array(salt.length + passwordHash.byteLength);
    saltedData.set(salt);
    saltedData.set(new Uint8Array(passwordHash), salt.length);

    const saltedHash = await crypto.subtle.digest('SHA-256', saltedData);
    const hashArray = Array.from(new Uint8Array(saltedHash));
    const computedHash = btoa(String.fromCharCode(...hashArray));

    return computedHash === hashStr;
  } catch (error) {
    console.error('Password verification error:', error);
    return false;
  }
}