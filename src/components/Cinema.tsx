import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { FastForward, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { couple, weddingConfig } from '../wedding'
import { Ornament, Petals } from './Artwork'

type Props = { muted: boolean; onMute: () => void; onFinish: () => void }

export default function Cinema({ muted, onMute, onFinish }: Props) {
  const [scene, setScene] = useState(0)
  const [fallback, setFallback] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const skip = useRef<HTMLButtonElement>(null)
  const reduceMotion = useReducedMotion()
  const sceneDescription = scene ? 'The couple tosses flower petals into the air.' : 'The couple walks through a palace garden.'
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const element = dialog.current
    const previousOverflow = document.body.style.overflow
    if (element && !element.open) element.showModal()
    document.body.style.overflow = 'hidden'
    skip.current?.focus()
    return () => {
      element?.close()
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    if (reduceMotion || fallback) return
    let active = true
    const timer = window.setTimeout(() => setFallback(true), 8500)
    video.current?.play().then(() => {
      if (!active) return
      window.clearTimeout(timer)
      setPlaying(true)
    }).catch(() => {
      if (active) setFallback(true)
    })
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [scene, reduceMotion, fallback])

  function advance() {
    if (scene + 1 === weddingConfig.clips.length) {
      onFinish()
    } else {
      setPlaying(false)
      setFallback(false)
      setScene(scene + 1)
    }
  }

  return <dialog ref={dialog} className="cinema" onCancel={(event) => { event.preventDefault(); onFinish() }} aria-labelledby="cinema-title" aria-describedby="cinema-description">
    <div className="cinema-stage">
      <motion.div className="cinema-media" initial={false} animate={{ opacity: reduceMotion || fallback || playing ? 1 : 0.4 }} transition={{ duration: reduceMotion ? 0 : 0.45 }}>
        {reduceMotion || fallback
          ? <img src={scene ? '/media/petals.webp' : '/media/palace.webp'} alt="" />
          : <video ref={video} src={weddingConfig.clips[scene]} poster={scene ? '/media/petals.webp' : '/media/palace.webp'}
              playsInline muted={muted} autoPlay preload="metadata" onEnded={advance} onError={() => setFallback(true)} />}
      </motion.div>
      <div className="cinema-wash" />
      <Petals />
      <div className="cinema-brand"><Ornament /><p id="cinema-title" className="script">{couple}</p></div>
      <p id="cinema-description" className="sr-only" aria-live="polite">{sceneDescription}</p>
      <div className="cinema-bottom">
        <div className="cinema-controls">
          {!reduceMotion && !fallback && <button className="icon-button" onClick={() => {
            if (video.current) video.current.muted = !muted
            onMute()
          }} aria-label={muted ? 'Unmute intro audio' : 'Mute intro audio'}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>}
          <button className="icon-button" aria-label="Replay cinematic sequence" onClick={() => {
            if (scene === 0 && video.current) {
              video.current.currentTime = 0
              void video.current.play().catch(() => setFallback(true))
            } else {
              setPlaying(false)
              setScene(0)
              setFallback(false)
            }
          }}><RotateCcw size={18} /></button>
        </div>
        <div className="scene-progress" aria-label={'Scene ' + (scene + 1) + ' of ' + weddingConfig.clips.length}>
          {weddingConfig.clips.map((clip, index) => <span key={clip} className={index <= scene ? 'current' : ''} />)}
        </div>
        <div className="cinema-controls cinema-actions">
          {(reduceMotion || fallback) && scene + 1 < weddingConfig.clips.length &&
            <button className="button button-outline cinema-skip" onClick={advance}>Next Scene</button>}
          <button ref={skip} className="button button-outline cinema-skip" onClick={onFinish}>Skip Intro <FastForward size={15} /></button>
        </div>
      </div>
    </div>
  </dialog>
}

