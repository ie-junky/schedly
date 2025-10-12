export default () => ({
  // Application
  port: parseInt(process.env.PORT || '3001', 10),
  environment: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',

  // Database
  database: {
    url: process.env.DATABASE_URL,
  },

  // Redis (optional for MVP)
  redis: {
    url: process.env.REDIS_URL,
  },

  // Supabase Auth
  supabase: {
    url: process.env.SUPABASE_URL,
    anonKey: process.env.SUPABASE_ANON_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_KEY,
    jwtSecret: process.env.SUPABASE_JWT_SECRET,
  },

  // JWT (for additional auth if needed)
  jwt: {
    secret: process.env.JWT_SECRET || 'change-this-secret',
    expiresIn: '7d',
  },

  // Stripe
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  },

  // Email
  email: {
    sendgrid: {
      apiKey: process.env.SENDGRID_API_KEY,
      fromEmail: process.env.SENDGRID_FROM_EMAIL || 'noreply@schedly.com',
      fromName: process.env.SENDGRID_FROM_NAME || 'Schedly',
    },
    // Development email settings (Mailhog)
    smtp: {
      host: process.env.MAIL_HOST || 'localhost',
      port: parseInt(process.env.MAIL_PORT || '1025', 10),
      secure: process.env.MAIL_SECURE === 'true',
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  },

  // Application Settings
  app: {
    defaultTimezone: process.env.DEFAULT_TIMEZONE || 'America/New_York',
    maxBookingAdvanceDays: parseInt(process.env.MAX_BOOKING_ADVANCE_DAYS || '60', 10),
    minBookingAdvanceHours: parseInt(process.env.MIN_BOOKING_ADVANCE_HOURS || '24', 10),
    defaultAppointmentDuration: parseInt(process.env.DEFAULT_APPOINTMENT_DURATION || '30', 10),
    defaultCurrency: process.env.DEFAULT_CURRENCY || 'USD',
  },

  // Feature flags
  features: {
    payments: process.env.ENABLE_PAYMENTS === 'true',
    sms: process.env.ENABLE_SMS === 'true',
    calendarSync: process.env.ENABLE_CALENDAR_SYNC === 'true',
    waitlist: process.env.ENABLE_WAITLIST === 'true',
  },

  // Security
  security: {
    cookieSecret: process.env.COOKIE_SECRET || 'change-this-cookie-secret',
    encryptionKey: process.env.ENCRYPTION_KEY,
  },
});