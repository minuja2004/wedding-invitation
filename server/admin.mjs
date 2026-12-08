const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char])

const time = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
})

export function adminPage({ accepted, declined, guests, replies }, page) {
  const rows = replies.map((reply) => {
    const names = Array.isArray(reply.guestNames) && reply.guestNames.length
      ? reply.guestNames.join(', ')
      : reply.fullName
    return '<tr><td>' + escape(names) + '</td><td>' + escape(reply.status) +
      '</td><td>' + escape(reply.guests) + '</td><td>' + escape(reply.message) +
      '</td><td>' + escape(time.format(reply.createdAt)) + '</td></tr>'
  }).join('')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Wedding RSVP dashboard</title>
<link rel="stylesheet" href="/admin.css"></head><body><main>
<h1>Wedding RSVP dashboard</h1>
<dl><div><dt>Accepted</dt><dd>${accepted}</dd></div><div><dt>Declined</dt><dd>${declined}</dd></div>
<div><dt>Attending guests</dt><dd>${guests}</dd></div></dl>
<div class="table-wrap"><table><caption>Guest replies · page ${page}</caption>
<thead><tr><th>Name</th><th>Attendance</th><th>Guests</th><th>Message</th><th>Received (Sri Lanka)</th></tr></thead>
<tbody>${rows || '<tr><td colspan="5">No replies on this page.</td></tr>'}</tbody></table></div>
<nav aria-label="Replies pages">${page > 1 ? '<a href="?page=' + (page - 1) + '">Previous page</a>' : ''}
${replies.length === 50 && page < 1000 ? '<a href="?page=' + (page + 1) + '">Next page</a>' : ''}</nav>
</main></body></html>`
}

export const adminStyles = `
body{font:1rem system-ui,sans-serif;background:#f6eee2;color:#372620;margin:0}
main{max-width:70rem;margin:auto;padding:1.5rem}
dl,nav{display:flex;flex-wrap:wrap;gap:1rem}dl div{padding:1rem;background:#fff9ef}
dd{margin:.3rem 0 0;font-size:1.7rem;font-weight:700}
.table-wrap{overflow:auto;margin:1.5rem 0}
table{width:100%;background:#fff9ef;border-collapse:collapse;text-align:left}
caption{font-size:1.2rem;text-align:left;padding:0 0 .75rem;font-weight:700}
th,td{padding:.75rem;border-bottom:1px solid #c5a374;min-width:5rem;overflow-wrap:anywhere}
a{color:#653818}
`

