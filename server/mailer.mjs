import nodemailer from 'nodemailer'
import { wedding } from './validation.mjs'

export const DEFAULT_RECIPIENT = 'chanithalakwan@gmail.com'
export const DEFAULT_FROM = 'Wedding Invitation <onboarding@resend.dev>'

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  '\'': '&#39;',
})[char])

const timestampFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: wedding.timeZone || 'Asia/Colombo',
})

export function formatTimestamp(date) {
  return timestampFormat.format(date) + ' (Sri Lanka Time)'
}

export function buildRsvpEmail(rsvp, submittedAt) {
  const completedGuests = (Array.isArray(rsvp.guestNames) ? rsvp.guestNames : [rsvp.fullName])
    .map((name) => (typeof name === 'string' ? name.trim() : ''))
    .filter(Boolean)

  const primaryGuest = completedGuests[0] || rsvp.fullName || 'Guest'
  const subject = `New Wedding RSVP Confirmation – ${primaryGuest}`
  const timestamp = formatTimestamp(submittedAt)
  const messageText = rsvp.message ? rsvp.message : 'No message provided.'

  const textLines = [
    'New Wedding RSVP Received!',
    '',
    'You have received a new wedding invitation response.',
    '',
    `Number of Guests Attending: ${rsvp.guests}`,
    ...completedGuests.map((name, index) => `Guest ${index + 1} Name: ${name}`),
    `Message for the Couple: ${messageText}`,
    `Submission Date and Time: ${timestamp}`,
  ]

  const guestRowsHtml = completedGuests
    .map(
      (name, index) =>
        `<tr>` +
        `<td style="padding:10px 14px;border-bottom:1px solid #eadcc9;color:#7a5638;font-weight:700;width:44%;vertical-align:top;">Guest ${index + 1} Name</td>` +
        `<td style="padding:10px 14px;border-bottom:1px solid #eadcc9;color:#2e1d17;">${escapeHtml(name)}</td>` +
        `</tr>`,
    )
    .join('')

  const coupleTitle = `${wedding.groomName} & ${wedding.brideName}`

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px 12px;background:#f7efe2;font-family:Georgia,'Times New Roman',serif;color:#2e1d17;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#fffaf1;border:1px solid #d4b68c;border-radius:10px;overflow:hidden;">
      <tr>
        <td style="background:#241613;padding:28px 24px;text-align:center;border-bottom:2px solid #e4bc82;">
          <p style="margin:0 0 6px;font-family:Arial,sans-serif;font-size:11px;letter-spacing:2.4px;text-transform:uppercase;color:#ecc28a;">${escapeHtml(coupleTitle)}</p>
          <h1 style="margin:0;font-size:26px;font-weight:600;color:#fff6e8;">New Wedding RSVP Received!</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:24px 22px 10px;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#4a332a;">
          <p style="margin:0 0 18px;">You have received a new wedding invitation response.</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#fffdf9;border:1px solid #eadcc9;border-radius:6px;font-size:14px;">
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #eadcc9;color:#7a5638;font-weight:700;width:44%;vertical-align:top;">Number of Guests Attending</td>
              <td style="padding:10px 14px;border-bottom:1px solid #eadcc9;color:#2e1d17;">${escapeHtml(rsvp.guests)}</td>
            </tr>
            ${guestRowsHtml}
            <tr>
              <td style="padding:10px 14px;border-bottom:1px solid #eadcc9;color:#7a5638;font-weight:700;vertical-align:top;">Message for the Couple</td>
              <td style="padding:10px 14px;border-bottom:1px solid #eadcc9;color:#2e1d17;white-space:pre-wrap;">${escapeHtml(messageText)}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;color:#7a5638;font-weight:700;vertical-align:top;">Submission Date and Time</td>
              <td style="padding:10px 14px;color:#2e1d17;">${escapeHtml(timestamp)}</td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 22px 24px;text-align:center;font-family:Arial,sans-serif;font-size:12px;color:#8a6b54;">
          Automatic notification from your wedding invitation website
        </td>
      </tr>
    </table>
  </body>
</html>`

  const fields = {
    Notification: 'New Wedding RSVP Received! You have received a new wedding invitation response.',
    'Number of Guests Attending': String(rsvp.guests),
  }
  completedGuests.forEach((name, index) => {
    fields[`Guest ${index + 1} Name`] = name
  })
  fields['Message for the Couple'] = messageText
  fields['Submission Date and Time'] = timestamp

  return {
    subject,
    text: textLines.join('\n'),
    html,
    fields,
  }
}

export function createResendMailer({
  apiKey,
  from = DEFAULT_FROM,
  to = DEFAULT_RECIPIENT,
  fetchImpl = fetch,
} = {}) {
  if (!apiKey) return undefined

  return {
    provider: 'resend',
    recipient: to,
    async sendRsvpNotification(rsvp, submittedAt) {
      const { subject, text, html } = buildRsvpEmail(rsvp, submittedAt)
      const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `rsvp-${rsvp.requestId}`,
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          text,
          html,
        }),
        signal: AbortSignal.timeout(12_000),
      })

      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        throw new Error(`Email provider rejected request (${response.status})${detail ? ': ' + detail.slice(0, 160) : ''}`)
      }

      const data = await response.json().catch(() => ({}))
      return { id: data.id || null, to, subject }
    },
  }
}

export function createFormSubmitMailer({
  to = DEFAULT_RECIPIENT,
  referer = 'http://localhost:5173/',
  fetchImpl = fetch,
} = {}) {
  if (!to) return undefined
  const origin = new URL(referer).origin

  return {
    provider: 'formsubmit',
    recipient: to,
    async sendRsvpNotification(rsvp, submittedAt) {
      const { subject, fields } = buildRsvpEmail(rsvp, submittedAt)
      const response = await fetchImpl(`https://formsubmit.co/ajax/${encodeURIComponent(to)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Origin: origin,
          Referer: referer,
        },
        body: JSON.stringify({
          _subject: subject,
          _template: 'table',
          _captcha: 'false',
          _url: referer,
          ...fields,
        }),
        signal: AbortSignal.timeout(15_000),
      })

      const data = await response.json().catch(() => null)
      const ok = response.ok && data && (data.success === 'true' || data.success === true)
      if (!ok) {
        const reason = data?.message || `HTTP ${response.status}`
        throw new Error(`Email delivery failed: ${reason}`)
      }

      return { id: null, to, subject }
    },
  }
}

export function createSmtpMailer({
  user = DEFAULT_RECIPIENT,
  pass,
  to = DEFAULT_RECIPIENT,
  host = 'smtp.gmail.com',
  port = 465,
  secure = port === 465,
  transport,
} = {}) {
  const normalizedPass = typeof pass === 'string' ? pass.replace(/\s+/g, '') : ''
  if (!transport && (!user || !normalizedPass)) return undefined

  const transporter = transport || nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass: normalizedPass },
    connectionTimeout: 12_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  })

  return {
    provider: 'smtp',
    recipient: to,
    async sendRsvpNotification(rsvp, submittedAt) {
      const { subject, text, html } = buildRsvpEmail(rsvp, submittedAt)
      const info = await transporter.sendMail({
        from: `Wedding Invitation <${user}>`,
        to,
        subject,
        text,
        html,
        headers: {
          'X-Entity-Ref-ID': `rsvp-${rsvp.requestId}`,
        },
      })
      return { id: info?.messageId || null, to, subject }
    },
  }
}
