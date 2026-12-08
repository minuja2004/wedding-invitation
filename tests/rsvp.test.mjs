import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createApp } from '../server/app.mjs'
import { closesAt, isClosed, validateRsvp, wedding } from '../server/validation.mjs'

const valid = { requestId: randomUUID(), fullName: '  Amaya Perera  ', attendance: 'accepted', guests: 2 }
const origin = 'https://wedding.example'
const adminToken = 'an-admin-test-token-that-is-at-least-32-characters'

test('Sri Lanka’s RSVP cutoff is midnight following 1 February, independent of server timezone', () => {
  assert.equal(new Date(closesAt).toISOString(), '2027-02-01T18:30:00.000Z')
  assert.equal(isClosed(closesAt - 1), false)
  assert.equal(isClosed(closesAt), true)
  const ceremony = new Date(wedding.date + 'T' + wedding.schedule[0].time + ':00' + wedding.offset)
  assert.equal(ceremony.toISOString(), '2027-02-18T04:42:00.000Z')
})

test('validation rejects invalid values and excludes guest counts from declines', () => {
  assert.equal(validateRsvp(valid).value.fullName, 'Amaya Perera')
  assert.equal(validateRsvp({ ...valid, attendance: 'declined', guests: 99 }).value.guests, 0)
  assert.equal(validateRsvp({ ...valid, fullName: '  කමල්  ' }).value.fullName, 'කමල්')
  for (const changes of [{ guests: 0 }, { guests: wedding.maxGuests + 1 }, { guests: '2' }, { fullName: '<>' }, { message: 'a'.repeat(1001) }, { website: 'spam' }, { attendance: 'maybe' }, { requestId: undefined }]) {
    assert.equal(typeof validateRsvp({ ...valid, ...changes }).error, 'string')
  }
})

test('RSVP HTTP flow protects guest data, validates replies, and confirms only persisted requests', async (context) => {
  let now = closesAt - 1
  const saved = new Map()
  const store = {
    async save(response, date) {
      const existing = saved.get(response.requestId)
      if (existing) return existing.fullName === response.fullName ? 'duplicate' : 'conflict'
      saved.set(response.requestId, { ...response, createdAt: date, updatedAt: date })
      return 'created'
    },
    async overview() { return { accepted: saved.size, declined: 0, guests: 2, replies: Array.from(saved.values()) } },
  }
  const server = createApp({ store, adminToken, origins: [origin], clock: () => now }).listen(0, '127.0.0.1')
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
  assert.equal((await post({ ...valid, guests: 100 })).status, 400)
  const body = { ...valid, message: '<em>Congratulations!</em>' }
  const first = await post(body)
  assert.equal(first.status, 201)
  assert.deepEqual(await first.json(), { saved: true })
  assert.equal((await post(body)).status, 200)
  assert.equal(saved.size, 1)
  assert.equal((await post({ ...body, fullName: 'Different Guest' })).status, 409)
  const privateApi = url + '/api/admin/rsvps'
  assert.equal((await fetch(privateApi)).status, 401)
  const admin = await fetch(privateApi, { headers: { Authorization: 'Bearer ' + adminToken } })
  assert.equal(admin.headers.get('cache-control'), 'no-store')
  assert.equal((await admin.json()).replies[0].fullName, 'Amaya Perera')

  assert.equal((await fetch(url + '/admin')).status, 401)
  const dashboard = await fetch(url + '/admin', { headers: { Authorization: 'Basic ' + Buffer.from('admin:' + adminToken).toString('base64') } })
  assert.equal(dashboard.status, 200)
  assert.match(await dashboard.text(), /&lt;em&gt;Congratulations!&lt;\/em&gt;/)
  now = closesAt
  assert.equal((await post(body)).status, 410)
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

