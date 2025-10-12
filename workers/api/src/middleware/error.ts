/**
 * Error handling middleware
 */

import { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public code?: string,
    public details?: any
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: any) {
    super(400, message, 'VALIDATION_ERROR', details);
  }
}

export class AuthenticationError extends AppError {
  constructor(message: string = 'Authentication failed') {
    super(401, message, 'AUTHENTICATION_ERROR');
  }
}

export class AuthorizationError extends AppError {
  constructor(message: string = 'Access denied') {
    super(403, message, 'AUTHORIZATION_ERROR');
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string = 'Resource') {
    super(404, `${resource} not found`, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: any) {
    super(409, message, 'CONFLICT', details);
  }
}

export class RateLimitError extends AppError {
  constructor(retryAfter?: number) {
    super(429, 'Too many requests', 'RATE_LIMIT_EXCEEDED', { retryAfter });
  }
}

export class PaymentError extends AppError {
  constructor(message: string, details?: any) {
    super(402, message, 'PAYMENT_REQUIRED', details);
  }
}

export async function errorHandler(err: Error, c: Context) {
  console.error('Error:', {
    message: err.message,
    stack: err.stack,
    path: c.req.path,
    method: c.req.method,
    requestId: c.get('requestId')
  });

  // Handle HTTPException from Hono
  if (err instanceof HTTPException) {
    return c.json({
      error: err.message,
      statusCode: err.status,
      requestId: c.get('requestId')
    }, err.status);
  }

  // Handle our custom AppError
  if (err instanceof AppError) {
    const response: any = {
      error: err.message,
      code: err.code,
      requestId: c.get('requestId')
    };

    if (err.details) {
      response.details = err.details;
    }

    // Add retry-after header for rate limit errors
    if (err instanceof RateLimitError && err.details?.retryAfter) {
      c.header('Retry-After', String(err.details.retryAfter));
    }

    return c.json(response, err.statusCode);
  }

  // Handle Zod validation errors
  if (err.name === 'ZodError') {
    const zodError = err as any;
    return c.json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: zodError.errors,
      requestId: c.get('requestId')
    }, 400);
  }

  // Handle Stripe errors
  if (err.name === 'StripeError') {
    const stripeError = err as any;
    return c.json({
      error: 'Payment processing failed',
      code: 'PAYMENT_ERROR',
      message: stripeError.message,
      requestId: c.get('requestId')
    }, 402);
  }

  // Generic error response
  const isDevelopment = c.env.ENVIRONMENT === 'development';

  return c.json({
    error: isDevelopment ? err.message : 'Internal server error',
    code: 'INTERNAL_ERROR',
    requestId: c.get('requestId'),
    ...(isDevelopment && { stack: err.stack })
  }, 500);
}