import { date, startsAt, timeLabel, weddingConfig as config } from './wedding'

const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
const stamp = (value: Date) => value.toISOString().replace(/[-:]|\.\d{3}/g, '')

function fold(line: string) {
  const encoder = new TextEncoder()
  let result = ''
  let bytes = 0
  for (const character of line) {
    const size = encoder.encode(character).length
    if (bytes + size > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += character
    bytes += size
  }
  return result
}

export function downloadCalendar() {
  const details = config.schedule.map(({ time, label }) => label + ' – ' + timeLabel(time))
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wedding Invitation//Calendar//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + config.calendarUid, 'DTSTAMP:' + stamp(new Date()),
    'DTSTART:' + stamp(startsAt),
    'SUMMARY:' + escape('The Wedding of ' + config.groomName + ' & ' + config.brideName),
    'LOCATION:' + escape(config.venue + ', ' + config.location),
    'DESCRIPTION:' + escape([date, ...details].join('\n')),
  ]
  if (config.calendarEnd) lines.push('DTEND:' + stamp(new Date(config.date + 'T' + config.calendarEnd + ':00' + config.offset)))
  lines.push('END:VEVENT', 'END:VCALENDAR')
  const url = URL.createObjectURL(new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'wedding-invitation.ics'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

