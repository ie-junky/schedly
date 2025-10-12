/**
 * Notification Queue Worker
 * Processes notification messages from the queue
 */

export interface Env {
  DB: D1Database;
  NOTIFICATION_QUEUE: Queue;
  SENDGRID_API_KEY: string;
  TWILIO_ACCOUNT_SID: string;
  TWILIO_AUTH_TOKEN: string;
  TWILIO_FROM_NUMBER: string;
  APP_URL: string;
  FROM_EMAIL: string;
  FROM_NAME: string;
}

interface NotificationMessage {
  type: string;
  appointmentId?: string;
  userId?: string;
  providerId?: string;
  email?: string;
  phone?: string;
  data?: any;
}

export default {
  async queue(batch: MessageBatch<NotificationMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      try {
        await processNotification(message.body, env);
        message.ack();
      } catch (error) {
        console.error('Failed to process notification:', error, message.body);

        // Retry logic
        if (message.attempts < 3) {
          message.retry({
            delaySeconds: Math.pow(2, message.attempts) * 60 // Exponential backoff
          });
        } else {
          // Log failed notification to database
          await logFailedNotification(message.body, error, env);
          message.ack(); // Acknowledge to prevent infinite retries
        }
      }
    }
  }
};

async function processNotification(notification: NotificationMessage, env: Env) {
  switch (notification.type) {
    case 'welcome_email':
      await sendWelcomeEmail(notification, env);
      break;

    case 'booking_confirmation':
      await sendBookingConfirmation(notification, env);
      break;

    case 'appointment_reminder':
      await sendAppointmentReminder(notification, env);
      break;

    case 'appointment_cancelled':
      await sendCancellationNotification(notification, env);
      break;

    case 'appointment_rescheduled':
      await sendRescheduleNotification(notification, env);
      break;

    case 'payment_confirmation':
      await sendPaymentConfirmation(notification, env);
      break;

    case 'payment_failed':
      await sendPaymentFailedNotification(notification, env);
      break;

    case 'refund_processed':
      await sendRefundNotification(notification, env);
      break;

    case 'password_reset':
      await sendPasswordResetEmail(notification, env);
      break;

    case 'no_show':
      await sendNoShowNotification(notification, env);
      break;

    default:
      console.warn('Unknown notification type:', notification.type);
  }
}

async function sendWelcomeEmail(notification: NotificationMessage, env: Env) {
  const subject = `Welcome to Schedly!`;
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #4F46E5; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .button { display: inline-block; padding: 12px 24px; background-color: #4F46E5; color: white; text-decoration: none; border-radius: 4px; margin-top: 20px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Welcome to Schedly!</h1>
          </div>
          <div class="content">
            <p>Hi there,</p>
            <p>Thank you for joining Schedly! We're excited to help you manage your appointments efficiently.</p>
            <p>Get started by:</p>
            <ul>
              <li>Setting up your profile</li>
              <li>Browsing available services</li>
              <li>Booking your first appointment</li>
            </ul>
            <a href="${env.APP_URL}/dashboard" class="button">Go to Dashboard</a>
            <p>If you have any questions, feel free to reach out to our support team.</p>
            <p>Best regards,<br>The Schedly Team</p>
          </div>
        </div>
      </body>
    </html>
  `;

  await sendEmail(notification.email!, subject, html, env);
}

async function sendBookingConfirmation(notification: NotificationMessage, env: Env) {
  const appointment = await getAppointmentDetails(notification.appointmentId!, env);
  if (!appointment) return;

  const subject = `Booking Confirmation - ${appointment.service_name}`;
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #4F46E5; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .appointment-details { background-color: white; padding: 15px; margin: 20px 0; border-radius: 4px; border-left: 4px solid #4F46E5; }
          .button { display: inline-block; padding: 12px 24px; background-color: #4F46E5; color: white; text-decoration: none; border-radius: 4px; margin-top: 20px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Booking Confirmed!</h1>
          </div>
          <div class="content">
            <p>Hi ${appointment.client_first_name || 'there'},</p>
            <p>Your appointment has been successfully booked.</p>

            <div class="appointment-details">
              <h3>Appointment Details</h3>
              <p><strong>Service:</strong> ${appointment.service_name}</p>
              <p><strong>Provider:</strong> ${appointment.provider_name}</p>
              <p><strong>Date:</strong> ${formatDate(appointment.start_time)}</p>
              <p><strong>Time:</strong> ${formatTime(appointment.start_time)} - ${formatTime(appointment.end_time)}</p>
              <p><strong>Duration:</strong> ${appointment.duration_minutes} minutes</p>
              ${appointment.notes ? `<p><strong>Notes:</strong> ${appointment.notes}</p>` : ''}
            </div>

            <a href="${env.APP_URL}/appointments/${appointment.id}" class="button">View Appointment</a>

            <p>Need to make changes? You can reschedule or cancel your appointment from your dashboard.</p>

            <p>Best regards,<br>The Schedly Team</p>
          </div>
        </div>
      </body>
    </html>
  `;

  // Send email to client
  await sendEmail(appointment.client_email, subject, html, env);

  // Also send notification to provider
  const providerHtml = html.replace(
    `Hi ${appointment.client_first_name || 'there'}`,
    `Hi ${appointment.provider_name}`
  ).replace(
    'Your appointment has been successfully booked.',
    `You have a new appointment booking from ${appointment.client_first_name} ${appointment.client_last_name}.`
  );

  await sendEmail(appointment.provider_email, `New Booking - ${appointment.service_name}`, providerHtml, env);

  // Send SMS if phone numbers are available
  if (appointment.client_phone) {
    const smsMessage = `Your appointment for ${appointment.service_name} with ${appointment.provider_name} is confirmed for ${formatDate(appointment.start_time)} at ${formatTime(appointment.start_time)}.`;
    await sendSMS(appointment.client_phone, smsMessage, env);
  }
}

async function sendAppointmentReminder(notification: NotificationMessage, env: Env) {
  const appointment = await getAppointmentDetails(notification.appointmentId!, env);
  if (!appointment) return;

  const subject = `Reminder: Upcoming Appointment - ${appointment.service_name}`;
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #F59E0B; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .appointment-details { background-color: white; padding: 15px; margin: 20px 0; border-radius: 4px; border-left: 4px solid #F59E0B; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Appointment Reminder</h1>
          </div>
          <div class="content">
            <p>Hi ${appointment.client_first_name || 'there'},</p>
            <p>This is a reminder about your upcoming appointment tomorrow.</p>

            <div class="appointment-details">
              <h3>Appointment Details</h3>
              <p><strong>Service:</strong> ${appointment.service_name}</p>
              <p><strong>Provider:</strong> ${appointment.provider_name}</p>
              <p><strong>Date:</strong> ${formatDate(appointment.start_time)}</p>
              <p><strong>Time:</strong> ${formatTime(appointment.start_time)} - ${formatTime(appointment.end_time)}</p>
            </div>

            <p>Please arrive 5 minutes early to ensure we can start on time.</p>

            <p>Best regards,<br>The Schedly Team</p>
          </div>
        </div>
      </body>
    </html>
  `;

  await sendEmail(appointment.client_email, subject, html, env);

  // Send SMS reminder
  if (appointment.client_phone) {
    const smsMessage = `Reminder: Your appointment for ${appointment.service_name} with ${appointment.provider_name} is tomorrow at ${formatTime(appointment.start_time)}.`;
    await sendSMS(appointment.client_phone, smsMessage, env);
  }
}

async function sendCancellationNotification(notification: NotificationMessage, env: Env) {
  const appointment = await getAppointmentDetails(notification.appointmentId!, env);
  if (!appointment) return;

  const cancelledBy = notification.data?.cancelledBy || 'user';
  const reason = notification.data?.reason || 'No reason provided';

  const subject = `Appointment Cancelled - ${appointment.service_name}`;
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #EF4444; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Appointment Cancelled</h1>
          </div>
          <div class="content">
            <p>Hi ${appointment.client_first_name || 'there'},</p>
            <p>Your appointment has been cancelled.</p>
            <p><strong>Service:</strong> ${appointment.service_name}</p>
            <p><strong>Original Date:</strong> ${formatDate(appointment.start_time)} at ${formatTime(appointment.start_time)}</p>
            <p><strong>Reason:</strong> ${reason}</p>
            ${appointment.payment_status === 'REFUNDED' ? '<p>Your payment has been refunded and should appear in your account within 5-10 business days.</p>' : ''}
            <p>To book another appointment, please visit your dashboard.</p>
            <p>Best regards,<br>The Schedly Team</p>
          </div>
        </div>
      </body>
    </html>
  `;

  // Send to both client and provider
  await sendEmail(appointment.client_email, subject, html, env);

  if (cancelledBy === 'client') {
    await sendEmail(
      appointment.provider_email,
      subject,
      html.replace(`Hi ${appointment.client_first_name || 'there'}`, `Hi ${appointment.provider_name}`)
        .replace('Your appointment has been cancelled.', `An appointment has been cancelled by ${appointment.client_first_name} ${appointment.client_last_name}.`),
      env
    );
  }
}

async function sendPasswordResetEmail(notification: NotificationMessage, env: Env) {
  const resetLink = `${env.APP_URL}/auth/reset-password?token=${notification.data?.resetToken}`;
  const subject = 'Reset Your Password';
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #4F46E5; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .button { display: inline-block; padding: 12px 24px; background-color: #4F46E5; color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Password Reset Request</h1>
          </div>
          <div class="content">
            <p>Hi ${notification.data?.firstName || 'there'},</p>
            <p>We received a request to reset your password. Click the button below to create a new password:</p>
            <a href="${resetLink}" class="button">Reset Password</a>
            <p>This link will expire in 1 hour for security reasons.</p>
            <p>If you didn't request this password reset, please ignore this email.</p>
            <p>Best regards,<br>The Schedly Team</p>
          </div>
        </div>
      </body>
    </html>
  `;

  await sendEmail(notification.email!, subject, html, env);
}

// Helper functions

async function getAppointmentDetails(appointmentId: string, env: Env) {
  return await env.DB.prepare(`
    SELECT
      a.*,
      p.display_name as provider_name,
      pe.email as provider_email,
      pe.phone as provider_phone,
      u.first_name as client_first_name,
      u.last_name as client_last_name,
      u.email as client_email,
      u.phone as client_phone,
      s.name as service_name,
      s.duration_minutes,
      pay.status as payment_status
    FROM appointments a
    JOIN providers p ON a.provider_id = p.id
    JOIN users pe ON p.user_id = pe.id
    JOIN users u ON a.client_id = u.id
    JOIN services s ON a.service_id = s.id
    LEFT JOIN payments pay ON pay.appointment_id = a.id
    WHERE a.id = ?
  `).bind(appointmentId).first();
}

async function sendEmail(to: string, subject: string, html: string, env: Env) {
  const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.SENDGRID_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{
        to: [{ email: to }]
      }],
      from: {
        email: env.FROM_EMAIL || 'noreply@schedly.com',
        name: env.FROM_NAME || 'Schedly'
      },
      subject,
      content: [{
        type: 'text/html',
        value: html
      }]
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to send email: ${error}`);
  }

  // Log notification
  await env.DB.prepare(`
    INSERT INTO notifications (
      id, user_id, type, subject, content, status,
      sent_at, created_at
    ) VALUES (?, ?, 'email', ?, ?, 'sent', datetime('now'), datetime('now'))
  `).bind(
    crypto.randomUUID(),
    to,
    subject,
    html.substring(0, 1000) // Store first 1000 chars
  ).run();
}

async function sendSMS(to: string, message: string, env: Env) {
  const accountSid = env.TWILIO_ACCOUNT_SID;
  const authToken = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_FROM_NUMBER;

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + btoa(`${accountSid}:${authToken}`),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        To: to,
        From: from,
        Body: message
      })
    }
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to send SMS: ${error}`);
  }
}

async function sendRescheduleNotification(notification: NotificationMessage, env: Env) {
  const oldAppointmentId = notification.data?.oldAppointmentId;
  const newAppointmentId = notification.data?.newAppointmentId;

  const newAppointment = await getAppointmentDetails(newAppointmentId, env);
  if (!newAppointment) return;

  const subject = `Appointment Rescheduled - ${newAppointment.service_name}`;
  const html = `
    <!DOCTYPE html>
    <html>
      <body>
        <h2>Appointment Rescheduled</h2>
        <p>Your appointment has been rescheduled to:</p>
        <p><strong>New Date:</strong> ${formatDate(newAppointment.start_time)}</p>
        <p><strong>New Time:</strong> ${formatTime(newAppointment.start_time)}</p>
      </body>
    </html>
  `;

  await sendEmail(newAppointment.client_email, subject, html, env);
}

async function sendPaymentConfirmation(notification: NotificationMessage, env: Env) {
  const appointment = await getAppointmentDetails(notification.appointmentId!, env);
  if (!appointment) return;

  const subject = 'Payment Confirmed';
  await sendEmail(
    appointment.client_email,
    subject,
    `<h2>Payment Confirmed</h2><p>Your payment for ${appointment.service_name} has been processed successfully.</p>`,
    env
  );
}

async function sendPaymentFailedNotification(notification: NotificationMessage, env: Env) {
  const appointment = await getAppointmentDetails(notification.appointmentId!, env);
  if (!appointment) return;

  await sendEmail(
    appointment.client_email,
    'Payment Failed',
    `<h2>Payment Failed</h2><p>We were unable to process your payment. Please update your payment method.</p>`,
    env
  );
}

async function sendRefundNotification(notification: NotificationMessage, env: Env) {
  const appointment = await getAppointmentDetails(notification.appointmentId!, env);
  if (!appointment) return;

  await sendEmail(
    appointment.client_email,
    'Refund Processed',
    `<h2>Refund Processed</h2><p>Your refund has been processed and should appear in your account within 5-10 business days.</p>`,
    env
  );
}

async function sendNoShowNotification(notification: NotificationMessage, env: Env) {
  const appointment = await getAppointmentDetails(notification.appointmentId!, env);
  if (!appointment) return;

  await sendEmail(
    appointment.client_email,
    'Missed Appointment',
    `<h2>Missed Appointment</h2><p>You missed your appointment for ${appointment.service_name}. Please contact us to reschedule.</p>`,
    env
  );
}

async function logFailedNotification(notification: NotificationMessage, error: any, env: Env) {
  await env.DB.prepare(`
    INSERT INTO notifications (
      id, user_id, appointment_id, type, content, status,
      error_message, retry_count, created_at
    ) VALUES (?, ?, ?, ?, ?, 'failed', ?, 3, datetime('now'))
  `).bind(
    crypto.randomUUID(),
    notification.userId || null,
    notification.appointmentId || null,
    notification.type,
    JSON.stringify(notification),
    error?.message || 'Unknown error'
  ).run();
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function formatTime(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}