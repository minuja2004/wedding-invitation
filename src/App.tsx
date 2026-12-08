import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, CalendarDays, ChevronDown, Clock3, Heart, MapPin, Menu, RotateCcw, Share2, Volume2, VolumeX, X } from 'lucide-react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { brideShort, couple, date, groomShort, mapsUrl, timeLabel, title, weddingConfig as wedding, weekday } from './wedding'
import { downloadCalendar } from './calendar'
import { FloralCorner, Ornament, Petals } from './components/Artwork'
import Cinema, { type IntroPhase } from './components/Cinema'
import Countdown from './components/Countdown'
import Rsvp from './components/Rsvp'

const musicPath = import.meta.env.VITE_MUSIC_PATH
const REVEAL_DURATION_MS = 1380

const navigation = [
  { id: 'invitation', label: 'Invitation' },
  { id: 'details', label: 'Wedding Details' },
  { id: 'rsvp', label: 'RSVP' },
]

function Monogram() {
  return (
    <span className="monogram" aria-label={couple}>
      <span aria-hidden="true">{[...groomShort][0]}<i>&</i>{[...brideShort][0]}</span>
    </span>
  )
}

function getMuted() {
  try { return sessionStorage.getItem('wedding-muted') !== 'false' } catch { return true }
}

export default function App() {
  const [introPhase, setIntroPhase] = useState<IntroPhase>('palace')
  const [replayKey, setReplayKey] = useState(0)
  const [muted, setMuted] = useState(getMuted)
  const [musicError, setMusicError] = useState(false)
  const [menu, setMenu] = useState(false)
  const [shareStatus, setShareStatus] = useState('')
  const [manualShare, setManualShare] = useState('')
  const reduceMotion = useReducedMotion()
  const audio = useRef<HTMLAudioElement>(null)
  const invite = useRef<HTMLHeadingElement>(null)
  const cover = useRef<HTMLElement>(null)
  const revealTimer = useRef<number | null>(null)
  const { scrollYProgress } = useScroll()
  const { scrollYProgress: coverProgress } = useScroll({ target: cover, offset: ['start start', 'end start'] })
  const portraitOffset = useTransform(coverProgress, [0, 1], [0, -9])

  const isIntroVisible = introPhase !== 'revealed'
  const isSiteHidden = introPhase === 'palace' || introPhase === 'petals'

  const goToInvitation = useCallback(() => {
    requestAnimationFrame(() => {
      invite.current?.focus({ preventScroll: true })
      document.getElementById('invitation')?.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth' })
    })
  }, [reduceMotion])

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

  useEffect(() => {
    const element = audio.current
    return () => {
      element?.pause()
      if (revealTimer.current !== null) window.clearTimeout(revealTimer.current)
    }
  }, [])

  const playMusic = useCallback(() => {
    if (audio.current) {
      void audio.current.play().then(() => setMusicError(false)).catch(() => setMusicError(true))
    }
  }, [])

  const handleIntroOpen = useCallback(() => {
    setIntroPhase('petals')
  }, [])

  const handlePetalsEnded = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    setIntroPhase('revealing')
    if (revealTimer.current !== null) window.clearTimeout(revealTimer.current)
    revealTimer.current = window.setTimeout(() => {
      setIntroPhase('revealed')
      if (!muted) playMusic()
    }, REVEAL_DURATION_MS)
  }, [muted, playMusic])

  function replayCinema() {
    if (revealTimer.current !== null) window.clearTimeout(revealTimer.current)
    setMenu(false)
    audio.current?.pause()
    window.scrollTo({ top: 0, behavior: 'instant' })
    setReplayKey((value) => value + 1)
    setIntroPhase('palace')
  }

  function toggleSound() {
    const next = !muted
    setMuted(next)
    try { sessionStorage.setItem('wedding-muted', String(next)) } catch { /* Sound still works without storage. */ }
    if (next) audio.current?.pause()
    else if (!isIntroVisible) playMusic()
  }

  async function share() {
    const url = import.meta.env.VITE_SITE_URL || location.origin + location.pathname
    setManualShare('')
    setShareStatus('')
    if (navigator.share) {
      try {
        await navigator.share({ title, text: 'You’re invited to celebrate with ' + couple + '.', url })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setShareStatus('Invitation link copied.')
    } catch {
      setManualShare(url)
    }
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
          <motion.div className="site-progress" aria-hidden="true" style={{ scaleX: scrollYProgress }} />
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
            {musicPath && (
              <button
                type="button"
                className="icon-button desktop-audio"
                aria-label={muted ? 'Unmute music' : 'Mute music'}
                onClick={toggleSound}
              >
                {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
            )}
          </div>
        </header>

        <main id="top">
          <section ref={cover} className="cover" aria-labelledby="cover-title">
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
                  <motion.img
                    src="/media/couple.jpg"
                    alt={couple}
                    fetchPriority="high"
                    style={{ y: reduceMotion ? 0 : portraitOffset }}
                    initial={{ scale: reduceMotion ? 1 : 1.06 }}
                    animate={{ scale: reduceMotion ? 1 : 1.01 }}
                    transition={{ duration: reduceMotion ? 0 : 2.2 }}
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
            <motion.div
              className="invitation-card"
              initial={false}
              whileInView={reduceMotion ? undefined : { opacity: [0.82, 1], y: [14, 0] }}
              viewport={{ once: true, amount: 0.22 }}
              transition={{ duration: 0.75 }}
            >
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
            </motion.div>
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
            <div className="venue-art" aria-hidden="true"><img src="/media/petals.webp" alt="" loading="lazy" /></div>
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
              <button type="button" className="button button-outline" onClick={share}><Share2 size={16} /> Share Invitation</button>
            </div>
            {manualShare && (
              <label className="manual-share">
                Copy the invitation link
                <input value={manualShare} readOnly onFocus={(event) => event.currentTarget.select()} />
              </label>
            )}
            <span className="share-status" role="status">{shareStatus}</span>
          </section>
        </main>

        <footer className="site-footer">
          <a href="#top"><Monogram /></a>
          <span>{date} · {wedding.location}</span>
        </footer>
      </div>

      {musicPath && <audio ref={audio} src={musicPath} loop preload="none" />}
      {musicError && !isIntroVisible && !muted && (
        <button type="button" className="audio-retry button button-gold" onClick={playMusic}>
          Resume music <Volume2 size={16} />
        </button>
      )}
      {isIntroVisible && (
        <Cinema
          key={replayKey}
          phase={introPhase}
          onOpen={handleIntroOpen}
          onPetalsEnded={handlePetalsEnded}
        />
      )}
    </>
  )
}
