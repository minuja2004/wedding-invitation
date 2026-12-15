import { createHash, timingSafeEqual } from 'node:crypto'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { isClosed, validateRsvp, wedding } from './validation.mjs'
import { adminPage, adminStyles } from './admin.mjs'

const hash = (value) => createHash('sha256').update(value).digest()
const limiter = (limit) => rateLimit({
  windowMs: 60_000, limit, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { message: 'Too many requests. Please wait a minute and try again.' },
})

const MAX_TRACKED_NOTIFICATIONS = 5000

function payloadSignature(value) {
  return JSON.stringify({
    guests: value.guests,
    guestNames: value.guestNames,
    poruwaAttendance: value.poruwaAttendance,
    message: value.message,
  })
}

export function createApp({ store, mailer, origins = [], adminToken, trustProxy = 0, clock = Date.now } = {}) {
  const app = express()
  const sentRecords = new Map()
  const inFlightRequests = new Map()

  function rememberNotification(requestId, signature, notified) {
    if (sentRecords.size >= MAX_TRACKED_NOTIFICATIONS && !sentRecords.has(requestId)) {
      const oldestKey = sentRecords.keys().next().value
      if (oldestKey !== undefined) sentRecords.delete(oldestKey)
    }
    sentRecords.set(requestId, { signature, notified })
  }

  app.disable('x-powered-by')
  app.set('trust proxy', trustProxy)
  app.use(helmet())
  app.get('/health', async (_request, response) => {
    await store?.ping?.()
    response.json({
      ready: true,
      storage: store ? 'connected' : 'none',
      email: mailer ? 'configured' : 'unconfigured',
    })
  })
  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store')
    next()
  })

  const publicCors = cors({
    origin: (origin, callback) => callback(null, !origin || origins.includes(origin)),
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
    maxAge: 600,
  })
  app.use('/api/rsvp', (request, response, next) => {
    if (request.headers.origin && !origins.includes(request.headers.origin)) {
      response.status(403).json({ message: 'This origin is not allowed.' })
      return
    }
    next()
  }, publicCors)

  app.get('/api/rsvp/status', limiter(120), (_request, response) => {
    const serverTime = clock()
    response.json({
      configured: Boolean(mailer),
      storage: Boolean(store),
      closed: isClosed(serverTime),
      closesAt: wedding.rsvpClosesAt,
      serverTime,
    })
  })

  app.post('/api/rsvp', limiter(12), express.json({ limit: '8kb' }), async (request, response) => {
    const now = clock()
    if (isClosed(now)) return response.status(410).json({ message: 'RSVPs are now closed.' })
    if (!mailer) {
      return response.status(503).json({
        message: store
          ? 'RSVP email notifications are not configured.'
          : 'Demo mode. Responses cannot be saved.',
      })
    }

    const { value, error } = validateRsvp(request.body)
    if (error) return response.status(400).json({ message: error })

    const { requestId } = value
    const signature = payloadSignature(value)

    // Coalesce concurrent requests with the same requestId so duplicate emails are never sent
    const existingFlight = inFlightRequests.get(requestId)
    if (existingFlight) {
      if (existingFlight.signature !== signature) {
        return response.status(409).json({
          message: 'The earlier RSVP was already submitted. Reload to send a new response.',
        })
      }
      const outcome = await existingFlight.promise
      return response.status(outcome.status).json(outcome.body)
    }

    const processSubmission = async () => {
      const submittedAt = new Date(now)
      let created = true

      if (store) {
        const result = await store.save(value, submittedAt)
        if (result === 'conflict') {
          return {
            status: 409,
            body: { message: 'The earlier RSVP was already saved. Reload to send a new response.' },
          }
        }
        created = result === 'created'
      } else {
        const tracked = sentRecords.get(requestId)
        if (tracked) {
          if (tracked.signature !== signature) {
            return {
              status: 409,
              body: { message: 'The earlier RSVP was already submitted. Reload to send a new response.' },
            }
          }
          created = false
        }
      }

      const alreadyNotified =
        Boolean(sentRecords.get(requestId)?.notified) ||
        Boolean(await store?.isEmailSent?.(requestId))

      if (alreadyNotified) {
        rememberNotification(requestId, signature, true)
        return { status: 200, body: { saved: true, notified: true } }
      }

      try {
        await mailer.sendRsvpNotification(value, submittedAt)
      } catch (mailError) {
        const detail = mailError?.message || mailError?.name || ''
        console.error('RSVP email notification failed:', detail)
        rememberNotification(requestId, signature, false)
        const needsActivation = /activat/i.test(detail)
        return {
          status: 502,
          body: {
            saved: Boolean(store),
            notified: false,
            message: needsActivation
              ? `Please open ${mailer.recipient || 'your email'} and click the one-time "Activate Form" link sent to activate notifications, then click Submit RSVP again.`
              : store
                ? 'Your RSVP was saved, but the email notification could not be delivered. Please click Submit RSVP again to retry.'
                : 'We could not send your RSVP email notification right now. Please try again.',
          },
        }
      }

      try {
        await store?.markEmailSent?.(requestId, new Date(clock()))
      } catch (markError) {
        console.error('Could not record emailSentAt timestamp:', markError?.name)
      }

      rememberNotification(requestId, signature, true)
      return { status: created ? 201 : 200, body: { saved: true, notified: true } }
    }

    const promise = processSubmission()
    inFlightRequests.set(requestId, { signature, promise })
    try {
      const outcome = await promise
      return response.status(outcome.status).json(outcome.body)
    } finally {
      inFlightRequests.delete(requestId)
    }
  })

  const adminLimiter = limiter(20)
  function requireAdmin(request, response, next) {
    if (!adminToken) return response.sendStatus(404)
    const supplied = request.get('Authorization') || ''
    const dashboard = request.path === '/admin'
    const expected = dashboard
      ? 'Basic ' + Buffer.from('admin:' + adminToken, 'utf8').toString('base64')
      : 'Bearer ' + adminToken
    if (!timingSafeEqual(hash(supplied), hash(expected))) {
      if (dashboard) response.set('WWW-Authenticate', 'Basic realm="Wedding RSVP", charset="UTF-8"')
      return response.status(401).json({ message: 'Authentication required.' })
    }
    if (!store) return response.status(503).json({ message: 'Storage is unavailable.' })
    const value = request.query.page
    const page = value === undefined ? 1 : typeof value === 'string' && /^[1-9][0-9]*$/.test(value) ? Number(value) : NaN
    if (!Number.isInteger(page) || page < 1 || page > 1000) {
      return response.status(400).json({ message: 'Invalid page.' })
    }
    response.locals.page = page
    return next()
  }
  app.get('/api/admin/rsvps', adminLimiter, requireAdmin, async (_request, response) => {
    const page = response.locals.page
    response.json({ page, ...(await store.overview(page)) })
  })
  app.get('/admin', (_request, response, next) => {
    response.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' })
    next()
  }, adminLimiter, requireAdmin, async (_request, response) => {
    const page = response.locals.page
    response.type('html').send(adminPage(await store.overview(page), page))
  })
  app.get('/admin.css', (_request, response) => response.type('css').send(adminStyles))

  app.use((_request, response) => response.status(404).json({ message: 'Not found.' }))
  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error)
    const status = error.status === 400 || error.status === 413 ? error.status : 503
    if (status === 503) console.error('RSVP service error:', error.name)
    const message = status === 413 ? 'The response is too large.' : status === 400 ? 'Invalid request.' : 'The RSVP service is temporarily unavailable.'
    return response.status(status).json({ message })
  })
  return app
}
