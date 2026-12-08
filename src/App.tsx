import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, CalendarDays, ChevronDown, Clock3, Heart, MapPin, Menu, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import { brideShort, couple, date, groomShort, mapsUrl, timeLabel, title, weddingConfig as wedding, weekday } from './wedding'
import { downloadCalendar } from './calendar'
import { FloralCorner, Ornament, Petals } from './components/Artwork'
import Cinema, { type IntroPhase } from './components/Cinema'
import Countdown from './components/Countdown'
import Rsvp from './components/Rsvp'

const CUSTOM_MUSIC_SRC = import.meta.env.VITE_MUSIC_PATH
const MUSIC_VOLUME = 0.4
const REVEAL_DURATION_MS = 2050

const navigation = [
  { id: 'invitation', label: 'Invitation' },
  { id: 'details', label: 'Wedding Details' },
  { id: 'rsvp', label: 'RSVP' },
]

function Monogram() {
  return (
    <span className="monogram" aria-label={couple}>
      <img src="/media/logo.webp" width={48} height={48} alt="" decoding="async" />
    </span>
  )
}

export default function App() {
  const [introPhase, setIntroPhase] = useState<IntroPhase>('palace')
  const [replayKey, setReplayKey] = useState(0)
  const [menu, setMenu] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [cardVisible, setCardVisible] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  const mutedRef = useRef(false)
  const invite = useRef<HTMLHeadingElement>(null)
  const inviteCard = useRef<HTMLDivElement>(null)
  const progressBar = useRef<HTMLDivElement>(null)
  const revealTimer = useRef<number | null>(null)

  const isIntroVisible = introPhase !== 'revealed'
  const isSiteHidden = introPhase === 'palace' || introPhase === 'petals'

  const goToInvitation = useCallback(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    requestAnimationFrame(() => {
      invite.current?.focus({ preventScroll: true })
      document.getElementById('invitation')?.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth' })
    })
  }, [])

  const startMusic = useCallback(() => {
    const element = audio.current
    if (!element) return
    element.volume = MUSIC_VOLUME
    element.muted = mutedRef.current
    if (!element.paused) return
    void element.play().catch(() => {
      // Browser autoplay restriction; will retry on earliest user interaction.
    })
  }, [])

  const toggleMusicMute = useCallback(() => {
    const nextMuted = !mutedRef.current
    mutedRef.current = nextMuted
    setIsMuted(nextMuted)
    const element = audio.current
    if (!element) return
    element.muted = nextMuted
    if (!nextMuted) {
      element.volume = MUSIC_VOLUME
      if (element.paused) {
        void element.play().catch(() => {
          // Ignore if browser still requires another gesture.
        })
      }
    }
  }, [])

  // Prevent accidental scrolling while the full-screen video intro or floral dissolve is active
  useEffect(() => {
    const locked = introPhase !== 'revealed'
    document.documentElement.classList.toggle('intro-locked', locked)
    document.body.classList.toggle('intro-locked', locked)
    if (locked) {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    return () => {
      document.documentElement.classList.remove('intro-locked')
      document.body.classList.remove('intro-locked')
    }
  }, [introPhase])

  // Lightweight zero-rerender scroll progress bar (active only after intro reveal)
  useEffect(() => {
    if (introPhase !== 'revealed') return
    let rafId = 0
    const updateProgress = () => {
      rafId = 0
      const bar = progressBar.current
      if (!bar) return
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0
      bar.style.transform = `scaleX(${ratio})`
    }
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateProgress)
    }
    updateProgress()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [introPhase])

  // Native IntersectionObserver for gentle invitation card entrance (replaces framer-motion)
  useEffect(() => {
    const card = inviteCard.current
    if (!card || typeof IntersectionObserver === 'undefined') {
      setCardVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setCardVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.18 },
    )
    observer.observe(card)
    return () => observer.disconnect()
  }, [])

  // Single persistent background audio: preload="none" for fast LCP, starts immediately on enter or earliest gesture
  useEffect(() => {
    const element = audio.current
    if (!element) return

    element.volume = MUSIC_VOLUME

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'touchstart', 'click', 'keydown']
    const removeGestureListeners = () => {
      for (const name of events) {
        window.removeEventListener(name, onFirstInteraction, true)
      }
    }

    function onFirstInteraction() {
      if (!element) return
      element.volume = MUSIC_VOLUME
      element.muted = mutedRef.current
      if (!element.paused) {
        removeGestureListeners()
        return
      }
      void element.play().then(removeGestureListeners).catch(() => {
        // Keep listeners active until a permitted interaction succeeds.
      })
    }

    void element.play().catch(() => {
      for (const name of events) {
        window.addEventListener(name, onFirstInteraction, { capture: true, passive: true })
      }
    })

    return () => {
      removeGestureListeners()
      element.pause()
      if (revealTimer.current !== null) window.clearTimeout(revealTimer.current)
    }
  }, [])

  const handleIntroOpen = useCallback(() => {
    startMusic()
    setIntroPhase('petals')
  }, [startMusic])

  const handlePetalsEnded = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    setIntroPhase('revealing')
    if (revealTimer.current !== null) window.clearTimeout(revealTimer.current)
    revealTimer.current = window.setTimeout(() => {
      setIntroPhase('revealed')
    }, REVEAL_DURATION_MS)
  }, [])

  function replayCinema() {
    if (revealTimer.current !== null) window.clearTimeout(revealTimer.current)
    setMenu(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
    setReplayKey((value) => value + 1)
    setIntroPhase('palace')
  }

  return (
    <>
      <div
        className={
          'invitation-site' +
          (isSiteHidden ? ' is-hidden' : '') +
          (introPhase === 'revealing' ? ' is-revealing' : '') +
          (introPhase === 'revealed' ? ' is-revealed' : '')
        }
        aria-hidden={isSiteHidden || undefined}
        inert={isSiteHidden || undefined}
      >
        <a className="skip-link" href="#invitation">Skip to invitation</a>
        <header className="site-header">
          <div ref={progressBar} className="site-progress" aria-hidden="true" />
          <div className="site-header-inner">
            <a href="#top" className="brand" onClick={() => setMenu(false)}><Monogram /><span>{couple}</span></a>
            <button
              type="button"
              className="mobile-menu icon-button"
              aria-label={menu ? 'Close navigation' : 'Open navigation'}
              aria-expanded={menu}
              aria-controls="main-nav"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
            <nav
              id="main-nav"
              className={'site-nav' + (menu ? ' nav-open' : '')}
              aria-label="Invitation navigation"
              onKeyDown={(event) => { if (event.key === 'Escape') setMenu(false) }}
            >
              {navigation.map(({ id, label }) => <a key={id} href={'#' + id} onClick={() => setMenu(false)}>{label}</a>)}
            </nav>
          </div>
        </header>

        <main id="top">
          <section className="cover" aria-labelledby="cover-title">
            <div className="cover-shell">
              <div className="cover-copy">
                <Ornament className="cover-ornament" />
                <p className="eyebrow">A Kandyan Royal Celebration</p>
                <h1 id="cover-title" aria-label={title}>
                  <span className="cover-prefix">The Wedding of</span>
                  <span className="cover-names script">
                    <span>{groomShort}</span>
                    <span className="cover-amp">&</span>
                    <span>{brideShort}</span>
                  </span>
                </h1>
                <p className="cover-date">{date}<span />{wedding.location.split(',')[0]}</p>
                <div className="cover-actions">
                  <button type="button" className="button button-gold cover-button" onClick={goToInvitation}>
                    <ChevronDown size={17} />
                    View Invitation
                  </button>
                </div>
              </div>
              <div className="cover-art" aria-hidden="true">
                <div className="arch-border" />
                <div className="cover-portrait">
                  <img
                    src="/media/couple.webp"
                    srcSet="/media/couple-sm.webp 480w, /media/couple.webp 802w"
                    sizes="(max-width: 740px) 76vw, 414px"
                    width={802}
                    height={1024}
                    alt={couple}
                    decoding="async"
                    fetchPriority="low"
                  />
                </div>
                <span className="art-spark art-spark-top">✦</span>
                <span className="art-spark art-spark-bottom">✧</span>
              </div>
            </div>
            <Petals className="cover-petals" />
          </section>

          <div className="cover-details" aria-label="Wedding date and venue">
            <div><CalendarDays size={19} strokeWidth={1.45} /><span>{weekday}, {date}</span></div>
            <a href="#venue"><MapPin size={19} strokeWidth={1.45} /><span>{wedding.venue}</span></a>
            <a className="cover-scroll" href="#invitation" aria-label="Scroll to the formal invitation"><ArrowDown size={18} strokeWidth={1.45} /></a>
          </div>

          <section id="invitation" className="invitation-section section-space">
            <div ref={inviteCard} className={'invitation-card' + (cardVisible ? ' is-in-view' : '')}>
              <div className="card-border" />
              <FloralCorner className="corner corner-top-left" />
              <FloralCorner className="corner corner-top-right" />
              <FloralCorner className="corner corner-bottom-left" />
              <FloralCorner className="corner corner-bottom-right" />
              <div className="section-heading">
                <span className="eyebrow">The Invitation</span>
                <h2 ref={invite} tabIndex={-1}>Together with our beloved families,</h2>
              </div>
              <div className="formal-names">
                <div><p className="script">{wedding.groomName}</p><span>{wedding.groomParents}</span></div>
                <Ornament />
                <div><p className="script">{wedding.brideName}</p><span>{wedding.brideParents}</span></div>
              </div>
              <p>we joyfully invite you to celebrate<br />the beginning of our forever.</p>
              <p>With love in our hearts, we request the pleasure<br className="wide-break" /> of your company as we celebrate our wedding.</p>
            </div>
          </section>

          <section className="countdown-section section-space" id="details">
            <div className="section-heading">
              <span className="eyebrow">Save the Date</span>
              <h2>{date}</h2>
              <p>{weekday} · {wedding.location}</p>
            </div>
            <Countdown />
            <button type="button" className="button button-outline" onClick={downloadCalendar}><CalendarDays size={17} /> Add to Calendar</button>
          </section>

          <section className="schedule-section section-space" aria-labelledby="schedule-title">
            <div className="section-heading">
              <span className="eyebrow">{weekday}, {date}</span>
              <h2 id="schedule-title">Order of the Day</h2>
              <Ornament />
            </div>
            <ol className="timeline">
              {wedding.schedule.map(({ time, label }) => (
                <li key={label}>
                  <div className="timeline-icon">{label === 'Poruwa Ceremony' ? <Heart size={20} /> : <Clock3 size={20} />}</div>
                  <time dateTime={wedding.date + 'T' + time + wedding.offset}>{timeLabel(time)}</time>
                  <h3>{label}</h3>
                </li>
              ))}
            </ol>
          </section>

          <section className="venue" id="venue">
            <div className="venue-art">
              <img
                src="/media/venue.webp"
                srcSet="/media/venue-sm.webp 640w, /media/venue.webp 1024w"
                sizes="(max-width: 740px) 100vw, 50vw"
                width={1024}
                height={700}
                alt={wedding.venue}
                loading="lazy"
                decoding="async"
              />
            </div>
            <div className="venue-copy">
              <MapPin size={30} strokeWidth={1.35} />
              <span className="eyebrow">The Venue</span>
              <h2>{wedding.venue}</h2>
              <p>{wedding.location}</p>
              <a className="button button-outline" href={mapsUrl} target="_blank" rel="noopener noreferrer">Get Directions <MapPin size={16} /></a>
            </div>
          </section>

          <Rsvp />

          <section className="closing section-space" aria-labelledby="closing-title">
            <Petals />
            <Ornament />
            <h2 id="closing-title">With Love,</h2>
            <p>Your presence will make our special day even more memorable.</p>
            <p className="closing-names script">{couple}</p>
            <div className="closing-actions">
              <button type="button" className="button button-outline" onClick={replayCinema}><RotateCcw size={16} /> Replay Invitation</button>
            </div>
          </section>
        </main>

        <footer className="site-footer">
          <a href="#top"><Monogram /></a>
          <span>{date} · {wedding.location}</span>
        </footer>
      </div>

      <audio ref={audio} loop preload="none" aria-hidden="true">
        {CUSTOM_MUSIC_SRC ? (
          <source src={CUSTOM_MUSIC_SRC} />
        ) : (
          <>
            <source src="/media/wedding-music.m4a" type="audio/mp4" />
            <source src="/media/wedding-music.mp3" type="audio/mpeg" />
          </>
        )}
      </audio>
      {isIntroVisible && (
        <Cinema
          key={replayKey}
          phase={introPhase}
          onOpen={handleIntroOpen}
          onPetalsEnded={handlePetalsEnded}
        />
      )}
      <button
        type="button"
        className={'floating-music-btn' + (isMuted ? ' is-muted' : '')}
        onClick={toggleMusicMute}
        aria-label={isMuted ? 'Unmute music' : 'Mute music'}
        aria-pressed={isMuted}
        title={isMuted ? 'Unmute music' : 'Mute music'}
      >
        {isMuted ? <VolumeX size={19} strokeWidth={1.75} aria-hidden="true" /> : <Volume2 size={19} strokeWidth={1.75} aria-hidden="true" />}
      </button>
    </>
  )
}
