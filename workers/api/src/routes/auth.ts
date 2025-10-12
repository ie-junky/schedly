/**
 * Authentication routes
 */

import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import {
  Env,
  Variables,
  RegisterRequestSchema,
  LoginRequestSchema,
  RefreshTokenRequestSchema,
  ForgotPasswordRequestSchema,
  ResetPasswordRequestSchema,
  ChangePasswordRequestSchema,
  UserRole
} from '../types';
import {
  generateAccessToken,
  generateRefreshToken,
  hashPassword,
  verifyPassword,
  authMiddleware
} from '../middleware/auth';
import { strictRateLimiter } from '../middleware/rate-limit';
import { ValidationError, AuthenticationError } from '../middleware/error';

const app = new Hono<{ Bindings: Env; Variables: Variables }>();

// Apply strict rate limiting to auth endpoints
app.use('*', strictRateLimiter());

// Register new user
app.post('/register', zValidator('json', RegisterRequestSchema), async (c) => {
  const data = c.req.valid('json');

  // Check if user already exists
  const existingUser = await c.env.DB.prepare(`
    SELECT id FROM users WHERE email = ?
  `).bind(data.email.toLowerCase()).first();

  if (existingUser) {
    throw new ValidationError('Email already registered');
  }

  // Hash password
  const passwordHash = await hashPassword(data.password);

  // Create user
  const userId = crypto.randomUUID();
  await c.env.DB.prepare(`
    INSERT INTO users (
      id, email, password_hash, first_name, last_name,
      phone, timezone, locale, role, email_verified,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, datetime('now'), datetime('now'))
  `).bind(
    userId,
    data.email.toLowerCase(),
    passwordHash,
    data.firstName || null,
    data.lastName || null,
    data.phone || null,
    data.timezone || 'UTC',
    'en-US',
    data.role || UserRole.CLIENT
  ).run();

  // If registering as provider, create provider profile
  if (data.role === UserRole.PROVIDER) {
    const providerId = crypto.randomUUID();
    await c.env.DB.prepare(`
      INSERT INTO providers (
        id, user_id, display_name, is_active, settings,
        created_at, updated_at
      ) VALUES (?, ?, ?, 1, '{}', datetime('now'), datetime('now'))
    `).bind(
      providerId,
      userId,
      `${data.firstName || ''} ${data.lastName || ''}`.trim() || data.email
    ).run();
  }

  // Generate tokens
  const sessionId = crypto.randomUUID();
  const accessToken = await generateAccessToken(
    {
      id: userId,
      email: data.email,
      role: data.role || UserRole.CLIENT
    } as any,
    c.env.JWT_SECRET,
    sessionId
  );
  const refreshToken = generateRefreshToken();

  // Store session
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30); // 30 days for refresh token

  await c.env.SESSIONS.put(
    `session:${sessionId}`,
    JSON.stringify({
      user_id: userId,
      refresh_token: refreshToken,
      expires_at: expiresAt.toISOString(),
      ip_address: c.req.header('CF-Connecting-IP'),
      user_agent: c.req.header('User-Agent')
    }),
    {
      expirationTtl: 30 * 24 * 60 * 60 // 30 days
    }
  );

  // Store refresh token in database for persistence
  await c.env.DB.prepare(`
    INSERT INTO sessions (
      id, user_id, refresh_token, expires_at,
      ip_address, user_agent, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
  `).bind(
    sessionId,
    userId,
    refreshToken,
    expiresAt.toISOString(),
    c.req.header('CF-Connecting-IP') || null,
    c.req.header('User-Agent') || null
  ).run();

  // Queue welcome email
  await c.env.NOTIFICATION_QUEUE.send({
    type: 'welcome_email',
    userId,
    email: data.email
  });

  // Get user data
  const user = await c.env.DB.prepare(`
    SELECT id, email, first_name, last_name, phone,
           timezone, locale, role, email_verified, created_at
    FROM users WHERE id = ?
  `).bind(userId).first();

  return c.json({
    success: true,
    data: {
      user,
      accessToken,
      refreshToken,
      expiresIn: 86400 // 24 hours
    }
  }, 201);
});

// Login
app.post('/login', zValidator('json', LoginRequestSchema), async (c) => {
  const { email, password } = c.req.valid('json');

  // Get user by email
  const user = await c.env.DB.prepare(`
    SELECT id, email, password_hash, first_name, last_name,
           phone, timezone, locale, role, email_verified
    FROM users WHERE email = ?
  `).bind(email.toLowerCase()).first<any>();

  if (!user) {
    throw new AuthenticationError('Invalid email or password');
  }

  // Verify password
  const isValid = await verifyPassword(password, user.password_hash);
  if (!isValid) {
    throw new AuthenticationError('Invalid email or password');
  }

  // Generate tokens
  const sessionId = crypto.randomUUID();
  const accessToken = await generateAccessToken(
    {
      id: user.id,
      email: user.email,
      role: user.role
    } as any,
    c.env.JWT_SECRET,
    sessionId
  );
  const refreshToken = generateRefreshToken();

  // Store session
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  await c.env.SESSIONS.put(
    `session:${sessionId}`,
    JSON.stringify({
      user_id: user.id,
      refresh_token: refreshToken,
      expires_at: expiresAt.toISOString(),
      ip_address: c.req.header('CF-Connecting-IP'),
      user_agent: c.req.header('User-Agent')
    }),
    {
      expirationTtl: 30 * 24 * 60 * 60
    }
  );

  // Store in database
  await c.env.DB.prepare(`
    INSERT INTO sessions (
      id, user_id, refresh_token, expires_at,
      ip_address, user_agent, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
  `).bind(
    sessionId,
    user.id,
    refreshToken,
    expiresAt.toISOString(),
    c.req.header('CF-Connecting-IP') || null,
    c.req.header('User-Agent') || null
  ).run();

  // Remove password hash from response
  delete user.password_hash;

  return c.json({
    success: true,
    data: {
      user,
      accessToken,
      refreshToken,
      expiresIn: 86400
    }
  });
});

// Refresh token
app.post('/refresh', zValidator('json', RefreshTokenRequestSchema), async (c) => {
  const { refreshToken } = c.req.valid('json');

  // Find session by refresh token
  const session = await c.env.DB.prepare(`
    SELECT * FROM sessions
    WHERE refresh_token = ? AND expires_at > datetime('now')
  `).bind(refreshToken).first<any>();

  if (!session) {
    throw new AuthenticationError('Invalid or expired refresh token');
  }

  // Get user
  const user = await c.env.DB.prepare(`
    SELECT id, email, role FROM users WHERE id = ?
  `).bind(session.user_id).first<any>();

  if (!user) {
    throw new AuthenticationError('User not found');
  }

  // Generate new access token
  const newSessionId = crypto.randomUUID();
  const accessToken = await generateAccessToken(user, c.env.JWT_SECRET, newSessionId);
  const newRefreshToken = generateRefreshToken();

  // Update session
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  await c.env.SESSIONS.put(
    `session:${newSessionId}`,
    JSON.stringify({
      user_id: user.id,
      refresh_token: newRefreshToken,
      expires_at: expiresAt.toISOString(),
      ip_address: c.req.header('CF-Connecting-IP'),
      user_agent: c.req.header('User-Agent')
    }),
    {
      expirationTtl: 30 * 24 * 60 * 60
    }
  );

  // Update database
  await c.env.DB.prepare(`
    UPDATE sessions
    SET refresh_token = ?, expires_at = ?
    WHERE id = ?
  `).bind(newRefreshToken, expiresAt.toISOString(), session.id).run();

  return c.json({
    success: true,
    data: {
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn: 86400
    }
  });
});

// Logout
app.post('/logout', authMiddleware(), async (c) => {
  const user = c.get('user');

  // Get session ID from JWT (jti claim)
  const authHeader = c.req.header('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const parts = token.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1]));
      if (payload.jti) {
        // Delete session from KV
        await c.env.SESSIONS.delete(`session:${payload.jti}`);

        // Delete from database
        await c.env.DB.prepare(`
          DELETE FROM sessions WHERE id = ?
        `).bind(payload.jti).run();
      }
    }
  }

  return c.json({
    success: true,
    message: 'Logged out successfully'
  });
});

// Change password
app.post('/change-password', authMiddleware(), zValidator('json', ChangePasswordRequestSchema), async (c) => {
  const user = c.get('user');
  const { currentPassword, newPassword } = c.req.valid('json');

  // Get user with password hash
  const dbUser = await c.env.DB.prepare(`
    SELECT password_hash FROM users WHERE id = ?
  `).bind(user!.id).first<any>();

  if (!dbUser) {
    throw new AuthenticationError('User not found');
  }

  // Verify current password
  const isValid = await verifyPassword(currentPassword, dbUser.password_hash);
  if (!isValid) {
    throw new ValidationError('Current password is incorrect');
  }

  // Hash new password
  const newPasswordHash = await hashPassword(newPassword);

  // Update password
  await c.env.DB.prepare(`
    UPDATE users
    SET password_hash = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(newPasswordHash, user!.id).run();

  // Invalidate all sessions except current
  const authHeader = c.req.header('Authorization');
  let currentSessionId: string | null = null;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const parts = token.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1]));
      currentSessionId = payload.jti;
    }
  }

  // Delete all other sessions
  const sessions = await c.env.DB.prepare(`
    SELECT id FROM sessions
    WHERE user_id = ? AND id != ?
  `).bind(user!.id, currentSessionId || '').all();

  for (const session of sessions.results || []) {
    await c.env.SESSIONS.delete(`session:${session.id}`);
  }

  await c.env.DB.prepare(`
    DELETE FROM sessions
    WHERE user_id = ? AND id != ?
  `).bind(user!.id, currentSessionId || '').run();

  return c.json({
    success: true,
    message: 'Password changed successfully'
  });
});

// Forgot password (request reset)
app.post('/forgot-password', zValidator('json', ForgotPasswordRequestSchema), async (c) => {
  const { email } = c.req.valid('json');

  // Check if user exists
  const user = await c.env.DB.prepare(`
    SELECT id, email, first_name FROM users WHERE email = ?
  `).bind(email.toLowerCase()).first<any>();

  if (user) {
    // Generate reset token
    const resetToken = generateRefreshToken();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour expiry

    // Store reset token in KV
    await c.env.SESSIONS.put(
      `reset:${resetToken}`,
      JSON.stringify({
        user_id: user.id,
        expires_at: expiresAt.toISOString()
      }),
      {
        expirationTtl: 3600 // 1 hour
      }
    );

    // Queue password reset email
    await c.env.NOTIFICATION_QUEUE.send({
      type: 'password_reset',
      userId: user.id,
      email: user.email,
      resetToken,
      firstName: user.first_name
    });
  }

  // Always return success to prevent email enumeration
  return c.json({
    success: true,
    message: 'If an account exists, a password reset email has been sent'
  });
});

// Reset password
app.post('/reset-password', zValidator('json', ResetPasswordRequestSchema), async (c) => {
  const { token, password } = c.req.valid('json');

  // Get reset token data
  const resetData = await c.env.SESSIONS.get(`reset:${token}`, 'json') as any;

  if (!resetData || new Date(resetData.expires_at) < new Date()) {
    throw new ValidationError('Invalid or expired reset token');
  }

  // Hash new password
  const passwordHash = await hashPassword(password);

  // Update password
  await c.env.DB.prepare(`
    UPDATE users
    SET password_hash = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(passwordHash, resetData.user_id).run();

  // Delete reset token
  await c.env.SESSIONS.delete(`reset:${token}`);

  // Invalidate all existing sessions
  const sessions = await c.env.DB.prepare(`
    SELECT id FROM sessions WHERE user_id = ?
  `).bind(resetData.user_id).all();

  for (const session of sessions.results || []) {
    await c.env.SESSIONS.delete(`session:${session.id}`);
  }

  await c.env.DB.prepare(`
    DELETE FROM sessions WHERE user_id = ?
  `).bind(resetData.user_id).run();

  return c.json({
    success: true,
    message: 'Password reset successfully'
  });
});

export const authRoutes = app;