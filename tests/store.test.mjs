import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { MongoClient } from 'mongodb'
import { connectStore } from '../server/store.mjs'

const uri = process.env.MONGODB_TEST_URI

test('MongoDB persists one response across reconnects and concurrent retries', { skip: !uri }, async () => {
  const database = 'wedding_test_' + randomUUID().replaceAll('-', '')
  const admin = new MongoClient(uri)
  let store
  const accepted = {
    requestId: randomUUID(),
    fullName: 'Test Guest',
    guestNames: ['Test Guest', 'Second Guest'],
    status: 'accepted',
    guests: 2,
    message: 'Congratulations!',
  }
  const second = {
    requestId: randomUUID(),
    fullName: 'Another Guest',
    guestNames: ['Another Guest'],
    status: 'accepted',
    guests: 1,
    message: '',
  }
  const createdAt = new Date('2027-01-31T00:00:00.000Z')

  try {
    store = await connectStore(uri, database)
    await store.ping()
    const results = await Promise.all(Array.from({ length: 6 }, () => store.save(accepted, createdAt)))
    assert.equal(results.filter((result) => result === 'created').length, 1)
    assert.equal(results.filter((result) => result === 'duplicate').length, 5)
    assert.equal(await store.save({ ...accepted, guests: 3, guestNames: ['Test Guest', 'Second Guest', 'Third Guest'] }, createdAt), 'conflict')
    assert.equal(await store.save(second, createdAt), 'created')
    await store.close()

    store = await connectStore(uri, database)
    const overview = await store.overview(1)
    assert.deepEqual([overview.accepted, overview.declined, overview.guests], [2, 0, 3])
    assert.equal(overview.replies.length, 2)
    assert.deepEqual(overview.replies[0].createdAt, createdAt)
    assert.deepEqual(overview.replies[0].updatedAt, createdAt)
    assert.equal(overview.replies[0].requestId, undefined)
  } finally {
    await store?.close()
    try {
      await admin.db(database).dropDatabase()
    } finally {
      await admin.close()
    }
  }
})

