import { MongoClient } from 'mongodb'

export async function connectStore(uri, database) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 })
  try {
    await client.connect()
    const db = client.db(database)
    const collection = db.collection('rsvps')
    await collection.createIndex({ requestId: 1 }, { unique: true })
    await collection.createIndex({ createdAt: -1 })

    return {
      close: () => client.close(),
      ping: () => db.command({ ping: 1 }),
      async save(response, now) {
        const { requestId } = response
        try {
          const result = await collection.updateOne(
            { requestId },
            { $setOnInsert: { ...response, createdAt: now, updatedAt: now } },
            { upsert: true },
          )
          if (result.upsertedCount) return 'created'
        } catch (error) {
          if (error?.code !== 11000) throw error
        }

        const previous = await collection.findOne({ requestId })
        const matches = previous && Object.keys(response).every((key) => previous[key] === response[key])
        return matches ? 'duplicate' : 'conflict'
      },
      async overview(page) {
        const [counts, replies] = await Promise.all([
          collection.aggregate([{ $group: { _id: '$status', responses: { $sum: 1 }, guests: { $sum: '$guests' } } }]).toArray(),
          collection.find({}, { projection: { _id: 0, requestId: 0 } })
            .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 50).limit(50).toArray(),
        ])
        const accepted = counts.find((row) => row._id === 'accepted')
        const declined = counts.find((row) => row._id === 'declined')
        return {
          accepted: accepted?.responses ?? 0,
          declined: declined?.responses ?? 0,
          guests: accepted?.guests ?? 0,
          replies,
        }
      },
    }
  } catch (error) {
    await client.close()
    throw error
  }
}

