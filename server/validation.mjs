import { readFileSync } from 'node:fs'

export const wedding = JSON.parse(readFileSync(new URL('../shared/wedding.json', import.meta.url), 'utf8'))
export const MAX_GUESTS = Math.min(6, Number(wedding.maxGuests) || 6)
export const closesAt = Date.parse(wedding.rsvpClosesAt)
export const isClosed = (now = Date.now()) => now >= closesAt
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const clean = (text) => text.normalize('NFC').replace(/\p{Cc}/gu, ' ').trim()
const PORUWA_VALUES = new Set(['yes', 'no'])

export function validateRsvp(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Enter your RSVP details.' }
  const { requestId, guests, guestNames, poruwaAttendance, message = '', website = '' } = input
  if (website !== '') return { error: 'The RSVP could not be accepted.' }
  if (typeof requestId !== 'string' || !idPattern.test(requestId)) return { error: 'Please retry your RSVP.' }
  if (!Number.isInteger(guests) || guests < 1 || guests > MAX_GUESTS) {
    return { error: 'Choose between 1 and ' + MAX_GUESTS + ' attending guests.' }
  }
  if (!Array.isArray(guestNames) || guestNames.length !== guests) {
    return { error: 'Enter names for all ' + guests + ' attending guest' + (guests === 1 ? '' : 's') + '.' }
  }

  const cleanedNames = []
  for (let index = 0; index < guests; index += 1) {
    const raw = guestNames[index]
    const name = typeof raw === 'string' ? clean(raw) : ''
    if (!/\p{L}/u.test(name) || name.length > 120) {
      return { error: 'Enter a valid name for Guest ' + (index + 1) + ' (up to 120 characters).' }
    }
    cleanedNames.push(name)
  }

  if (typeof poruwaAttendance !== 'string' || !PORUWA_VALUES.has(poruwaAttendance)) {
    return { error: 'Please select whether you will be attending the Poruwa Ceremony.' }
  }

  if (typeof message !== 'string' || message.length > 1000) return { error: 'Keep your message within 1,000 characters.' }

  return {
    value: {
      requestId: requestId.toLowerCase(),
      fullName: cleanedNames[0],
      guestNames: cleanedNames,
      poruwaAttendance,
      status: 'accepted',
      guests,
      message: clean(message),
    },
  }
}
