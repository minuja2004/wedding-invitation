import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { brideShort, couple, groomShort, weddingConfig } from '../wedding'
import { Ornament } from './Artwork'

export type IntroPhase = 'palace' | 'petals' | 'revealing' | 'revealed'

type Props = {
  phase: Exclude<IntroPhase, 'revealed'>
  onOpen: () => void
  onPetalsEnded: () => void
}

type NetworkConnection = {
  saveData?: boolean
  effectiveType?: string
}

function shouldUseMobileVideo() {
  if (typeof window === 'undefined') return false
  const connection = (navigator as Navigator & { connection?: NetworkConnection }).connection
  const constrainedNetwork =
    Boolean(connection?.saveData) ||
    connection?.effectiveType === 'slow-2g' ||
    connection?.effectiveType === '2g' ||
    connection?.effectiveType === '3g'
  const narrowScreen = window.matchMedia?.('(max-width: 640px)').matches ?? false
  return constrainedNetwork || narrowScreen
}

function releaseVideo(video: HTMLVideoElement | null) {
  if (!video) return
  video.pause()
  video.removeAttribute('src')
  video.load()
}

export default function Cinema({ phase, onOpen, onPetalsEnded }: Props) {
  const palaceRef = useRef<HTMLVideoElement>(null)
  const petalsRef = useRef<HTMLVideoElement>(null)
  const finishedRef = useRef(false)
  const openingRef = useRef(false)
  const petalsPreloadedRef = useRef(false)
  const [buttonVisible, setButtonVisible] = useState(false)
  const [opening, setOpening] = useState(false)
  const [palaceError, setPalaceError] = useState(false)
  const [petalsError, setPetalsError] = useState(false)
  const [petalsPreload, setPetalsPreload] = useState<'none' | 'auto'>('none')

  const { palaceSrc, petalsSrc } = useMemo(() => {
    const mobile = shouldUseMobileVideo()
    const defaultPalace = weddingConfig.clips[0] || '/media/palace.mp4'
    const defaultPetals = weddingConfig.clips[1] || '/media/petals.mp4'
    return {
      palaceSrc: mobile && defaultPalace === '/media/palace.mp4' ? '/media/palace-mobile.mp4' : defaultPalace,
      petalsSrc: mobile && defaultPetals === '/media/petals.mp4' ? '/media/petals-mobile.mp4' : defaultPetals,
    }
  }, [])

  const finishPetals = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    onPetalsEnded()
  }, [onPetalsEnded])

  const preloadPetalsInBackground = useCallback(() => {
    if (petalsPreloadedRef.current) return
    petalsPreloadedRef.current = true
    setPetalsPreload('auto')
    const petals = petalsRef.current
    if (petals && petals.readyState === 0) {
      petals.preload = 'auto'
      petals.load()
    }
  }, [])

  // Smooth delayed fade-in for the centered couple names and "Open Invitation" button
  useEffect(() => {
    const timer = window.setTimeout(() => setButtonVisible(true), 550)
    return () => window.clearTimeout(timer)
  }, [])

  // Priority #1: load & autoplay palace.mp4 immediately; stage petals.mp4 preload ONLY after palace starts playing
  useEffect(() => {
    const palace = palaceRef.current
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

    const onPlaying = () => {
      if (active) preloadPetalsInBackground()
    }

    // Fallback safety timer in case autoplay is blocked (e.g., iOS Low Power Mode)
    const fallbackPreloadTimer = window.setTimeout(() => {
      if (active) preloadPetalsInBackground()
    }, 1000)

    palace.addEventListener('canplay', onCanPlay)
    palace.addEventListener('playing', onPlaying, { once: true })

    return () => {
      active = false
      window.clearTimeout(fallbackPreloadTimer)
      palace.removeEventListener('canplay', onCanPlay)
      palace.removeEventListener('playing', onPlaying)
    }
  }, [preloadPetalsInBackground])

  // Free palace.mp4 decoder buffer right after crossfading into petals.mp4
  useEffect(() => {
    if (phase !== 'petals') return
    const timer = window.setTimeout(() => {
      releaseVideo(palaceRef.current)
    }, 650)
    return () => window.clearTimeout(timer)
  }, [phase])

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

    // Start petals.mp4 synchronously inside the user click gesture for reliable iOS Safari & Android Chrome playback
    petals.preload = 'auto'
    try {
      petals.currentTime = 0
    } catch {
      // Metadata may still be loading on very slow connections
    }
    petals.loop = false
    petals.muted = true

    const playPromise = petals.play()
    if (playPromise) {
      playPromise.catch(() => {
        setPetalsError(true)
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
      {/* Scene 1: Full-screen palace.mp4 (prioritized initial video) */}
      {palaceError ? (
        <img
          className="intro-video intro-video-palace"
          src="/media/palace.webp"
          width={540}
          height={960}
          alt=""
          decoding="async"
        />
      ) : (
        <video
          ref={palaceRef}
          className="intro-video intro-video-palace"
          src={palaceSrc}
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

      {/* Scene 2: Background-preloaded full-screen petals.mp4 playing naturally to its flower-petal ending */}
      {petalsError ? (
        <img
          className={'intro-video intro-video-petals' + (isPetalsActive ? ' is-active' : '')}
          src="/media/petal-texture.webp"
          width={360}
          height={640}
          alt=""
          decoding="async"
        />
      ) : (
        <video
          ref={petalsRef}
          className={'intro-video intro-video-petals' + (isPetalsActive ? ' is-active' : '')}
          src={petalsSrc}
          poster="/media/petals.webp"
          muted
          playsInline
          preload={petalsPreload}
          disablePictureInPicture
          controlsList="nodownload noplaybackrate noremoteplayback"
          onEnded={finishPetals}
          onError={() => {
            if (isPetalsActive) setPetalsError(true)
          }}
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
