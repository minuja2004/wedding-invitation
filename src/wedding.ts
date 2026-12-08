import config from '../shared/wedding.json'

export const weddingConfig = config
export const groomShort = config.groomShortName || config.groomName
export const brideShort = config.brideShortName || config.brideName
export const couple = groomShort + ' & ' + brideShort
export const title = 'The Wedding of ' + couple
export const startsAt = new Date(config.date + 'T' + config.schedule[0].time + ':00' + config.offset)
export const closesAt = Date.parse(config.rsvpClosesAt)

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: config.timeZone,
})
export const date = dateFormat.format(startsAt)
export const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: config.timeZone }).format(startsAt)
export const replyDate = dateFormat.format(new Date(config.rsvpDeadline))
export const mapsUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(config.mapDestination)

export function timeLabel(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return (hours % 12 || 12) + ':' + String(minutes).padStart(2, '0') + (hours >= 12 ? ' PM' : ' AM')
}

