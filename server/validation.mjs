import { readFileSync } from 'node:fs'

export const wedding = JSON.parse(readFileSync(new URL('../shared/wedding.json', import.meta.url), 'utf8'))
export const closesAt = Date.parse(wedding.rsvpClosesAt)
export const isClosed = (now = Date.now()) => now >= closesAt
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const clean = (text) => text.normalize('NFC').replace(/\p{Cc}/gu, ' ').trim()

export function validateRsvp(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Enter your RSVP details.' }
  const { requestId, fullName, attendance, guests, message = '', website = '' } = input
  if (website !== '') return { error: 'The RSVP could not be accepted.' }
  if (typeof requestId !== 'string' || !idPattern.test(requestId)) return { error: 'Please retry your RSVP.' }
  const name = typeof fullName === 'string' ? clean(fullName) : ''
  if (!/\p{L}/u.test(name) || name.length > 120) return { error: 'Enter your name (up to 120 characters).' }
  if (attendance !== 'accepted' && attendance !== 'declined') return { error: 'Choose an attendance option.' }
  if (attendance === 'accepted' && (!Number.isInteger(guests) || guests < 1 || guests > wedding.maxGuests)) {
    return { error: 'Choose between 1 and ' + wedding.maxGuests + ' guests.' }
  }
  if (typeof message !== 'string' || message.length > 1000) return { error: 'Keep your message within 1,000 characters.' }
  return {
    value: {
      requestId: requestId.toLowerCase(),
      fullName: name,
      status: attendance,
      guests: attendance === 'accepted' ? guests : 0,
      message: clean(message),
    },
  }
}

