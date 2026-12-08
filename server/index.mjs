import { createApp } from './app.mjs'
import { createFormSubmitMailer, createResendMailer, DEFAULT_FROM, DEFAULT_RECIPIENT } from './mailer.mjs'
import { connectStore } from './store.mjs'

const {
  MONGODB_URI,
  MONGODB_DB = 'wedding',
  ADMIN_TOKEN,
  NODE_ENV,
  RESEND_API_KEY,
  RESEND_FROM = DEFAULT_FROM,
  RSVP_NOTIFICATION_TO = DEFAULT_RECIPIENT,
} = process.env

const origins = (process.env.FRONTEND_ORIGINS || 'http://localhost:5173,http://localhost:4173')
  .split(',').map((origin) => origin.trim()).filter(Boolean)

try {
  if (NODE_ENV === 'production' && !process.env.FRONTEND_ORIGINS) {
    throw new Error('Set FRONTEND_ORIGINS for production.')
  }
  if (ADMIN_TOKEN && ADMIN_TOKEN.length < 32) throw new Error('ADMIN_TOKEN must contain at least 32 characters.')
  if (origins.some((origin) => !/^https?:\/\//.test(origin) || new URL(origin).origin !== origin)) {
    throw new Error('FRONTEND_ORIGINS must contain exact origins without trailing slashes.')
  }

  const store = MONGODB_URI ? await connectStore(MONGODB_URI, MONGODB_DB) : undefined
  const mailer = RESEND_API_KEY
    ? createResendMailer({ apiKey: RESEND_API_KEY, from: RESEND_FROM, to: RSVP_NOTIFICATION_TO })
    : createFormSubmitMailer({ to: RSVP_NOTIFICATION_TO, referer: (origins[0] || 'http://localhost:5173') + '/' })

  const app = createApp({
    store,
    mailer,
    origins,
    adminToken: ADMIN_TOKEN,
    trustProxy: Number(process.env.TRUST_PROXY_HOPS || 0),
  })

  const port = Number(process.env.PORT || 3001)
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Wedding RSVP API ready on port ${port} (email: ${mailer?.provider || 'none'} -> ${RSVP_NOTIFICATION_TO})`)
  })
  const close = () => server.close(async () => { await store?.close() })
  process.once('SIGTERM', close)
  process.once('SIGINT', close)
} catch (error) {
  console.error('Wedding RSVP API could not start.', MONGODB_URI ? error.name : error.message)
  process.exitCode = 1
}
