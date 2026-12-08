import type { CSSProperties } from 'react'
import { Sparkles } from 'lucide-react'

export function Ornament({ className = '' }: { className?: string }) {
  return <div className={'ornament ' + className} aria-hidden="true"><span /><Sparkles size={17} strokeWidth={1.2} /><span /></div>
}

const petals = Array.from({ length: 13 }, (_, index) => ({
  x: (index * 37 + 11) % 100,
  delay: -(index * 17 % 83) / 10,
  duration: 8 + (index * 31 % 67) / 10,
  size: 5 + (index * 7) % 10,
  drift: (index % 2 === 0 ? 1 : -1) * (30 + index * 5),
}))

export function Petals({ className = '' }: { className?: string }) {
  return <div className={'petals ' + className} aria-hidden="true">
    {petals.map(({ x, delay, duration, size, drift }) => <span key={x} style={{
      '--x': x + '%', '--delay': delay + 's', '--duration': duration + 's', '--size': size + 'px', '--drift': drift + 'px',
    } as CSSProperties} />)}
  </div>
}

