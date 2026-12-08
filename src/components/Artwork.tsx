import type { CSSProperties } from 'react'

export function Ornament({ className = '' }: { className?: string }) {
  return (
    <div className={'ornament ' + className} aria-hidden="true">
      <span className="ornament-line" />
      <svg className="ornament-lotus" width="34" height="20" viewBox="0 0 34 20" fill="none">
        <path
          d="M17 2.2C18.9 5.5 20 8.5 17 13.5C14 8.5 15.1 5.5 17 2.2Z"
          stroke="currentColor"
          strokeWidth="1.2"
          fill="currentColor"
          fillOpacity="0.16"
        />
        <path
          d="M17 13.5C13.8 12.2 10.6 9.8 8.7 6.3C12.3 6.8 15.1 9.2 17 13.5Z"
          stroke="currentColor"
          strokeWidth="1.1"
          fill="currentColor"
          fillOpacity="0.1"
        />
        <path
          d="M17 13.5C20.2 12.2 23.4 9.8 25.3 6.3C21.7 6.8 18.9 9.2 17 13.5Z"
          stroke="currentColor"
          strokeWidth="1.1"
          fill="currentColor"
          fillOpacity="0.1"
        />
        <path
          d="M17 13.5C13.2 14.3 8.8 13.8 5.2 11.4C8.4 10.6 12.7 11.2 17 13.5Z"
          stroke="currentColor"
          strokeWidth="1"
          strokeOpacity="0.85"
        />
        <path
          d="M17 13.5C20.8 14.3 25.2 13.8 28.8 11.4C25.6 10.6 21.3 11.2 17 13.5Z"
          stroke="currentColor"
          strokeWidth="1"
          strokeOpacity="0.85"
        />
        <circle cx="17" cy="16.4" r="1.35" fill="currentColor" />
      </svg>
      <span className="ornament-line" />
    </div>
  )
}

export function FloralCorner({ className = '' }: { className?: string }) {
  return (
    <svg className={'floral-corner ' + className} width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <path d="M2 2H26C16 2 10 8 10 18V26" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
      <path d="M2 2V26" stroke="currentColor" strokeWidth="1" strokeOpacity="0.55" />
      <path d="M8 8C12 8 15 11 15 15C11 15 8 12 8 8Z" stroke="currentColor" strokeWidth="1" fill="currentColor" fillOpacity="0.15" />
      <circle cx="19" cy="7" r="1.2" fill="currentColor" fillOpacity="0.65" />
      <circle cx="7" cy="19" r="1.2" fill="currentColor" fillOpacity="0.65" />
    </svg>
  )
}

const petals = Array.from({ length: 14 }, (_, index) => ({
  x: (index * 37 + 9) % 100,
  delay: -(index * 17 % 83) / 10,
  duration: 8.5 + (index * 31 % 67) / 10,
  size: 6 + (index * 7) % 10,
  drift: (index % 2 === 0 ? 1 : -1) * (28 + index * 4),
  tone: index % 3,
}))

export function Petals({ className = '' }: { className?: string }) {
  return (
    <div className={'petals ' + className} aria-hidden="true">
      {petals.map(({ x, delay, duration, size, drift, tone }) => (
        <span
          key={x}
          data-tone={tone}
          style={{
            '--x': x + '%',
            '--delay': delay + 's',
            '--duration': duration + 's',
            '--size': size + 'px',
            '--drift': drift + 'px',
          } as CSSProperties}
        />
      ))}
    </div>
  )
}
