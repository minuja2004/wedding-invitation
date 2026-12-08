import { useEffect, useState } from 'react'
import { startsAt } from '../wedding'

export default function Countdown() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const weddingTime = startsAt.valueOf()
    if (Date.now() >= weddingTime) return
    const timer = window.setInterval(() => {
      const currentTime = Date.now()
      setNow(currentTime)
      if (currentTime >= weddingTime) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((startsAt.valueOf() - now) / 1000))
  if (!seconds) return <p className="countdown-ended script">The celebration has begun</p>
  const parts = [
    ['Days', Math.floor(seconds / 86400)],
    ['Hours', Math.floor(seconds / 3600) % 24],
    ['Minutes', Math.floor(seconds / 60) % 60],
    ['Seconds', seconds % 60],
  ] as const
  return <div className="countdown-grid" role="timer" aria-label="Wedding countdown">
    {parts.map(([label, value]) => <div key={label}><strong>{String(value).padStart(2, '0')}</strong><span>{label}</span></div>)}
  </div>
}

