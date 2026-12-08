import { useCallback, useEffect, useRef, useState } from 'react'
import { brideShort, couple, groomShort, weddingConfig } from '../wedding'
import { Ornament } from './Artwork'

export type IntroPhase = 'palace' | 'petals' | 'revealing' | 'revealed'

type Props = {
  phase: Exclude<IntroPhase, 'revealed'>
  onOpen: () => void
  onPetalsEnded: () => void
}

const PALACE_SRC = weddingConfig.clips[0] || '/media/palace.mp4'
const PETALS_SRC = weddingConfig.clips[1] || '/media/petals.mp4'

export default function Cinema({ phase, onOpen, onPetalsEnded }: Props) {
  const palaceRef = useRef<HTMLVideoElement>(null)
  const petalsRef = useRef<HTMLVideoElement>(null)
  const finishedRef = useRef(false)
  const openingRef = useRef(false)
  const [buttonVisible, setButtonVisible] = useState(false)
  const [opening, setOpening] = useState(false)
  const [palaceError, setPalaceError] = useState(false)
  const [petalsError, setPetalsError] = useState(false)

  const finishPetals = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    onPetalsEnded()
  }, [onPetalsEnded])

  // Smooth delayed fade-in for the centered "Open Invitation" button
  useEffect(() => {
    const timer = window.setTimeout(() => setButtonVisible(true), 550)
    return () => window.clearTimeout(timer)
  }, [])

  // Immediately autoplay palace.mp4 muted + inline, and preload petals.mp4
  useEffect(() => {
    const palace = palaceRef.current
    const petals = petalsRef.current

    if (petals && petals.readyState === 0) {
      petals.load()
    }

    if (!palace) return

    let active = true
    palace.muted = true
    palace.defaultMuted = true

    const attemptPlay = () => {
      if (!active || openingRef.current || !palace) return
      const promise = palace.play()
      if (promise) {
        promise.catch(() => {
          // If autoplay is blocked by OS power-saving mode, poster="/media/palace.webp" stays visible cleanly.
        })
      }
    }

    attemptPlay()

    const onCanPlay = () => {
      if (active && !openingRef.current && palace.paused) {
        attemptPlay()
      }
    }

    palace.addEventListener('canplay', onCanPlay)
    return () => {
      active = false
      palace.removeEventListener('canplay', onCanPlay)
    }
  }, [])

  // Graceful fallback only if petals.mp4 genuinely fails to load/play
  useEffect(() => {
    if (!petalsError || phase !== 'petals') return
    const timer = window.setTimeout(finishPetals, 1800)
    return () => window.clearTimeout(timer)
  }, [petalsError, phase, finishPetals])

  function handleOpenClick() {
    if (openingRef.current || phase !== 'palace') return
    openingRef.current = true
    setOpening(true)

    const palace = palaceRef.current
    const petals = petalsRef.current

    // Stop palace.mp4 immediately; its last rendered frame stays painted during crossfade
    if (palace) {
      palace.pause()
    }

    onOpen()

    if (!petals || petals.error || petalsError) {
      setPetalsError(true)
      return
    }

    // Start petals.mp4 synchronously inside the user click gesture for mobile Safari/Chrome
    try {
      petals.currentTime = 0
    } catch {
      // Metadata may still be loading on very slow connections
    }
    petals.loop = false
    petals.muted = false

    const playPromise = petals.play()
    if (playPromise) {
      playPromise.catch(() => {
        // Fallback to muted playback if the browser blocks unmuted video playback
        petals.muted = true
        petals.play().catch(() => {
          setPetalsError(true)
        })
      })
    }
  }

  const isPetalsActive = phase === 'petals' || phase === 'revealing'
  const isRevealing = phase === 'revealing'

  return (
    <div
      className={
        'intro-stage' +
        (isPetalsActive ? ' is-petals' : '') +
        (isRevealing ? ' is-revealing' : '')
      }
      role="region"
      aria-label={'Wedding invitation introduction for ' + couple}
    >
      {/* Scene 1: Full-screen palace.mp4 */}
      {palaceError ? (
        <img
          className="intro-video intro-video-palace"
          src="/media/palace.webp"
          alt=""
          decoding="async"
        />
      ) : (
        <video
          ref={palaceRef}
          className="intro-video intro-video-palace"
          src={PALACE_SRC}
          poster="/media/palace.webp"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          controlsList="nodownload noplaybackrate noremoteplayback"
          onError={() => setPalaceError(true)}
        />
      )}

      {/* Scene 2: Preloaded full-screen petals.mp4 playing naturally to its flower-petal ending */}
      {petalsError ? (
        <img
          className={'intro-video intro-video-petals' + (isPetalsActive ? ' is-active' : '')}
          src="/media/petal-texture.webp"
          alt=""
          decoding="async"
        />
      ) : (
        <video
          ref={petalsRef}
          className={'intro-video intro-video-petals' + (isPetalsActive ? ' is-active' : '')}
          src={PETALS_SRC}
          poster="/media/petals.webp"
          playsInline
          preload="auto"
          disablePictureInPicture
          controlsList="nodownload noplaybackrate noremoteplayback"
          onEnded={finishPetals}
          onError={() => setPetalsError(true)}
        />
      )}

      {/* Soft radial vignette for button contrast during palace.mp4 (fades out cleanly for petals.mp4) */}
      <div
        className={'intro-vignette' + (isPetalsActive ? ' is-hidden' : '')}
        aria-hidden="true"
      />

      {/* Groom & Bride names above the "Open Invitation" button */}
      <div
        className={
          'intro-cta-layer' +
          (buttonVisible ? ' is-visible' : '') +
          (opening || isPetalsActive ? ' is-leaving' : '')
        }
      >
        <div className="intro-couple">
          <Ornament className="intro-ornament" />
          <p className="intro-kicker">The Wedding of</p>
          <p className="intro-names script" aria-label={couple}>
            <span>{groomShort}</span>
            <span className="intro-amp">&amp;</span>
            <span>{brideShort}</span>
          </p>
        </div>
        <button
          type="button"
          className="open-invitation-btn"
          onClick={handleOpenClick}
          disabled={opening || isPetalsActive}
        >
          <span className="open-invitation-accent" aria-hidden="true">✦</span>
          <span className="open-invitation-label">Open Invitation</span>
          <span className="open-invitation-accent" aria-hidden="true">✦</span>
        </button>
      </div>
    </div>
  )
}
