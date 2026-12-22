import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../server/app.mjs'
import { buildRsvpEmail, createFormSubmitMailer, createResendMailer, createSmtpMailer, DEFAULT_RECIPIENT } from '../server/mailer.mjs'
import { closesAt, isClosed, MAX_GUESTS, validateRsvp, wedding } from '../server/validation.mjs'

const valid = {
  requestId: randomUUID(),
  guests: 2,
  guestNames: ['  Amaya Perera  ', '  Kasun Silva  '],
  poruwaAttendance: 'yes',
}
const origin = 'https://wedding.example'
const adminToken = 'an-admin-test-token-that-is-at-least-32-characters'

test('Sri Lanka’s RSVP cutoff is midnight following 1 February, independent of server timezone', () => {
  assert.equal(new Date(closesAt).toISOString(), '2027-02-01T18:30:00.000Z')
  assert.equal(isClosed(closesAt - 1), false)
  assert.equal(isClosed(closesAt), true)
  const ceremony = new Date(wedding.date + 'T' + wedding.schedule[0].time + ':00' + wedding.offset)
  assert.equal(ceremony.toISOString(), '2027-02-18T04:30:00.000Z')
})

test('validation enforces 1 to 6 guests, matching guest names, and Poruwa attendance', () => {
  assert.equal(MAX_GUESTS, 6)
  const parsed = validateRsvp(valid)
  assert.deepEqual(parsed.value.guestNames, ['Amaya Perera', 'Kasun Silva'])
  assert.equal(parsed.value.fullName, 'Amaya Perera')
  assert.equal(parsed.value.guests, 2)
  assert.equal(parsed.value.poruwaAttendance, 'yes')
  assert.equal(parsed.value.status, 'accepted')

  const sinhala = validateRsvp({
    requestId: randomUUID(),
    guests: 1,
    guestNames: ['  කමල්  '],
    poruwaAttendance: 'no',
  })
  assert.deepEqual(sinhala.value.guestNames, ['කමල්'])
  assert.equal(sinhala.value.poruwaAttendance, 'no')

  const sixGuests = validateRsvp({
    requestId: randomUUID(),
    guests: 6,
    guestNames: ['Guest One', 'Guest Two', 'Guest Three', 'Guest Four', 'Guest Five', 'Guest Six'],
    poruwaAttendance: 'yes',
  })
  assert.equal(sixGuests.value.guests, 6)
  assert.equal(sixGuests.value.guestNames.length, 6)

  for (const changes of [
    { guests: 0, guestNames: [] },
    { guests: 7, guestNames: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] },
    { guests: '2', guestNames: ['Amaya', 'Kasun'] },
    { guests: 2, guestNames: ['Only One'] },
    { guests: 2, guestNames: ['Amaya', '   '] },
    { guests: 2, guestNames: ['Amaya', '<>'] },
    { guests: 2, guestNames: 'Amaya' },
    { poruwaAttendance: '' },
    { poruwaAttendance: 'maybe' },
    { poruwaAttendance: undefined },
    { message: 'a'.repeat(1001) },
    { website: 'spam' },
    { requestId: undefined },
  ]) {
    assert.equal(typeof validateRsvp({ ...valid, ...changes }).error, 'string')
  }
})

test('email builder formats subject, completed guest rows only, and escapes HTML', async () => {
  assert.equal(DEFAULT_RECIPIENT, 'chanithalakwan@gmail.com')
  const submittedAt = new Date('2026-12-08T09:30:00.000Z')
  const email = buildRsvpEmail(
    {
      requestId: randomUUID(),
      fullName: 'Amaya Perera',
      guestNames: ['Amaya Perera', 'Kasun Silva'],
      guests: 2,
      message: '<b>Congratulations!</b>',
    },
    submittedAt,
  )

  assert.equal(email.subject, 'New Wedding RSVP Confirmation – Amaya Perera')
  assert.match(email.text, /New Wedding RSVP Received!/)
  assert.match(email.text, /You have received a new wedding invitation response\./)
  assert.match(email.text, /Number of Guests Attending: 2/)
  assert.match(email.text, /Guest 1 Name: Amaya Perera/)
  assert.match(email.text, /Guest 2 Name: Kasun Silva/)
  assert.doesNotMatch(email.text, /Guest 3 Name/)
  assert.doesNotMatch(email.text, /Guest 4 Name/)
  assert.match(email.text, /Message for the Couple: <b>Congratulations!<\/b>/)
  assert.match(email.text, /Submission Date and Time:/)
  assert.match(email.html, /&lt;b&gt;Congratulations!&lt;\/b&gt;/)
  assert.doesNotMatch(email.html, /Guest 3 Name/)

  const sentRequests = []
  const resend = createResendMailer({
    apiKey: 're_test_key',
    fetchImpl: async (url, options) => {
      sentRequests.push({ url, headers: options.headers, body: JSON.parse(options.body) })
      return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 })
    },
  })
  const delivery = await resend.sendRsvpNotification(
    {
      requestId: '11111111-1111-4111-8111-111111111111',
      fullName: 'Amaya Perera',
      guestNames: ['Amaya Perera'],
      guests: 1,
      message: 'Best wishes!',
    },
    submittedAt,
  )
  assert.equal(delivery.id, 'email_123')
  assert.equal(sentRequests.length, 1)
  assert.equal(sentRequests[0].url, 'https://api.resend.com/emails')
  assert.deepEqual(sentRequests[0].body.to, ['chanithalakwan@gmail.com'])
  assert.equal(sentRequests[0].headers['Idempotency-Key'], 'rsvp-11111111-1111-4111-8111-111111111111')

  const formSubmitCalls = []
  const formSubmit = createFormSubmitMailer({
    to: DEFAULT_RECIPIENT,
    referer: 'http://localhost:5173/',
    fetchImpl: async (url, options) => {
      formSubmitCalls.push({ url, headers: options.headers, body: JSON.parse(options.body) })
      return new Response(JSON.stringify({ success: 'true', message: 'The form was submitted successfully.' }), { status: 200 })
    },
  })
  await formSubmit.sendRsvpNotification(
    {
      requestId: '22222222-2222-4222-8222-222222222222',
      fullName: 'Amaya Perera',
      guestNames: ['Amaya Perera', 'Kasun Silva'],
      guests: 2,
      message: 'Best wishes!',
    },
    submittedAt,
  )
  assert.equal(formSubmitCalls.length, 1)
  assert.equal(formSubmitCalls[0].url, 'https://formsubmit.co/ajax/chanithalakwan%40gmail.com')
  assert.equal(formSubmitCalls[0].body._subject, 'New Wedding RSVP Confirmation – Amaya Perera')
  assert.equal(formSubmitCalls[0].body['Guest 1 Name'], 'Amaya Perera')
  assert.equal(formSubmitCalls[0].body['Guest 2 Name'], 'Kasun Silva')
  assert.equal(formSubmitCalls[0].body['Guest 3 Name'], undefined)

  const smtpSent = []
  const smtp = createSmtpMailer({
    user: DEFAULT_RECIPIENT,
    to: DEFAULT_RECIPIENT,
    transport: {
      async sendMail(mail) {
        smtpSent.push(mail)
        return { messageId: '<smtp-1@gmail.com>' }
      },
    },
  })
  const smtpResult = await smtp.sendRsvpNotification(
    {
      requestId: '33333333-3333-4333-8333-333333333333',
      fullName: 'Amaya Perera',
      guestNames: ['Amaya Perera'],
      guests: 1,
      message: 'Warmest wishes!',
    },
    submittedAt,
  )
  assert.equal(smtpResult.id, '<smtp-1@gmail.com>')
  assert.equal(smtpSent.length, 1)
  assert.equal(smtpSent[0].to, 'chanithalakwan@gmail.com')
  assert.equal(smtpSent[0].subject, 'New Wedding RSVP Confirmation – Amaya Perera')
  assert.match(smtpSent[0].text, /Guest 1 Name: Amaya Perera/)
  assert.doesNotMatch(smtpSent[0].text, /Guest 2 Name/)
})

test('RSVP HTTP flow saves to database, sends one email notification, and deduplicates retries', async (context) => {
  let now = closesAt - 1
  const saved = new Map()
  const sentEmails = []
  const store = {
    async save(response, date) {
      const existing = saved.get(response.requestId)
      if (existing) {
        const sameNames = JSON.stringify(existing.guestNames) === JSON.stringify(response.guestNames)
        return sameNames && existing.guests === response.guests && existing.message === response.message
          ? 'duplicate'
          : 'conflict'
      }
      saved.set(response.requestId, { ...response, createdAt: date, updatedAt: date, emailSentAt: null })
      return 'created'
    },
    async isEmailSent(requestId) {
      return Boolean(saved.get(requestId)?.emailSentAt)
    },
    async markEmailSent(requestId, sentAt) {
      const existing = saved.get(requestId)
      if (existing) existing.emailSentAt = sentAt
    },
    async overview() { return { accepted: saved.size, declined: 0, guests: 2, replies: Array.from(saved.values()) } },
  }
  const mailer = {
    recipient: DEFAULT_RECIPIENT,
    async sendRsvpNotification(rsvp, submittedAt) {
      sentEmails.push({ rsvp, submittedAt })
      return { id: 'msg_' + sentEmails.length }
    },
  }

  const server = createApp({ store, mailer, adminToken, origins: [origin], clock: () => now }).listen(0, '127.0.0.1')
  context.after(() => server.close())
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const post = (data, from = origin) => fetch(url + '/api/rsvp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: from }, body: JSON.stringify(data),
  })

  const status = await fetch(url + '/api/rsvp/status', { headers: { Origin: origin } })
  assert.equal(status.headers.get('access-control-allow-origin'), origin)
  const availability = await status.json()
  assert.equal(availability.configured, true)
  assert.equal(availability.closed, false)
  assert.equal(availability.serverTime, now)
  assert.equal((await post(valid, 'https://untrusted.example')).status, 403)
  assert.equal((await post({ ...valid, guests: 7, guestNames: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] })).status, 400)
  assert.equal((await post({ ...valid, guests: 3, guestNames: ['Amaya', 'Kasun'] })).status, 400)

  const body = { ...valid, message: '<em>Congratulations!</em>' }
  const first = await post(body)
  assert.equal(first.status, 201)
  assert.deepEqual(await first.json(), { saved: true, notified: true })
  assert.equal(sentEmails.length, 1)

  // Sequential and concurrent retries with the same requestId never send duplicate emails
  const [retry1, retry2] = await Promise.all([post(body), post(body)])
  assert.equal(retry1.status, 200)
  assert.equal(retry2.status, 200)
  assert.equal(saved.size, 1)
  assert.equal(sentEmails.length, 1)

  assert.equal((await post({ ...body, guestNames: ['Different Guest', 'Kasun Silva'] })).status, 409)
  assert.equal(sentEmails.length, 1)

  const privateApi = url + '/api/admin/rsvps'
  assert.equal((await fetch(privateApi)).status, 401)
  const admin = await fetch(privateApi, { headers: { Authorization: 'Bearer ' + adminToken } })
  assert.equal(admin.headers.get('cache-control'), 'no-store')
  const adminData = await admin.json()
  assert.deepEqual(adminData.replies[0].guestNames, ['Amaya Perera', 'Kasun Silva'])

  assert.equal((await fetch(url + '/admin')).status, 401)
  const dashboard = await fetch(url + '/admin', { headers: { Authorization: 'Basic ' + Buffer.from('admin:' + adminToken).toString('base64') } })
  assert.equal(dashboard.status, 200)
  const html = await dashboard.text()
  assert.match(html, /Amaya Perera, Kasun Silva/)
  assert.match(html, /&lt;em&gt;Congratulations!&lt;\/em&gt;/)

  now = closesAt
  assert.equal((await post(body)).status, 410)
})

test('email delivery failure is reported honestly and can succeed on retry without duplicate emails', async (context) => {
  let shouldFail = true
  let sendAttempts = 0
  const saved = new Map()
  const store = {
    async save(response, date) {
      const existing = saved.get(response.requestId)
      if (existing) return 'duplicate'
      saved.set(response.requestId, { ...response, createdAt: date, emailSentAt: null })
      return 'created'
    },
    async isEmailSent(requestId) { return Boolean(saved.get(requestId)?.emailSentAt) },
    async markEmailSent(requestId, sentAt) {
      const existing = saved.get(requestId)
      if (existing) existing.emailSentAt = sentAt
    },
  }
  const mailer = {
    async sendRsvpNotification() {
      sendAttempts += 1
      if (shouldFail) throw new Error('SMTP/API outage')
      return { id: 'recovered_1' }
    },
  }

  const server = createApp({ store, mailer, origins: [origin], clock: () => closesAt - 1 }).listen(0, '127.0.0.1')
  context.after(() => server.close())
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const payload = { requestId: randomUUID(), guests: 1, guestNames: ['Nimali Fernando'], poruwaAttendance: 'yes', message: 'See you there!' }

  const failed = await fetch(url + '/api/rsvp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload),
  })
  assert.equal(failed.status, 502)
  const failedBody = await failed.json()
  assert.equal(failedBody.notified, false)
  assert.equal(sendAttempts, 1)

  // Retry after provider recovers -> delivers notification without creating a second DB record
  shouldFail = false
  const recovered = await fetch(url + '/api/rsvp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload),
  })
  assert.equal(recovered.status, 200)
  assert.deepEqual(await recovered.json(), { saved: true, notified: true })
  assert.equal(saved.size, 1)
  assert.equal(sendAttempts, 2)

  // Another retry after success does not re-send the email
  const duplicate = await fetch(url + '/api/rsvp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload),
  })
  assert.equal(duplicate.status, 200)
  assert.equal(sendAttempts, 2)
})

test('email-only mode (without MongoDB) delivers one email and prevents duplicate sends', async (context) => {
  let sentCount = 0
  const mailer = {
    async sendRsvpNotification() {
      await new Promise((resolve) => setTimeout(resolve, 25))
      sentCount += 1
      return { id: 'mail_' + sentCount }
    },
  }
  const server = createApp({ mailer, origins: [origin], clock: () => closesAt - 1 }).listen(0, '127.0.0.1')
  context.after(() => server.close())
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const payload = { requestId: randomUUID(), guests: 3, guestNames: ['Guest A', 'Guest B', 'Guest C'], poruwaAttendance: 'no' }

  const status = await (await fetch(url + '/api/rsvp/status')).json()
  assert.equal(status.configured, true)
  assert.equal(status.storage, false)

  const [first, concurrent] = await Promise.all([
    fetch(url + '/api/rsvp', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload) }),
    fetch(url + '/api/rsvp', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload) }),
  ])
  assert.equal(first.status, 201)
  assert.ok(concurrent.status === 200 || concurrent.status === 201)
  assert.equal(sentCount, 1)

  const sequentialRetry = await fetch(url + '/api/rsvp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload),
  })
  assert.equal(sequentialRetry.status, 200)
  assert.deepEqual(await sequentialRetry.json(), { saved: true, notified: true })
  assert.equal(sentCount, 1)
})

test('demo mode never reports an RSVP as saved', async (context) => {
  const server = createApp({ clock: () => closesAt - 1 }).listen(0, '127.0.0.1')
  context.after(() => server.close())
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const status = await fetch(url + '/api/rsvp/status')
  assert.equal((await status.json()).configured, false)
  const response = await fetch(url + '/api/rsvp', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(valid),
  })
  assert.equal(response.status, 503)
  assert.equal((await response.json()).saved, undefined)
  assert.equal((await fetch(url + '/admin')).status, 404)
})
