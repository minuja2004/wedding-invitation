import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Send } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { closesAt, couple, replyDate, weddingConfig } from '../wedding'
import { Ornament, Petals } from './Artwork'

const endpoint = import.meta.env.VITE_RSVP_API_URL?.replace(/\/+$/, '')
type Availability = 'loading' | 'ready' | 'demo' | 'unavailable'

export default function Rsvp() {
  const [attendance, setAttendance] = useState('')
  const [availability, setAvailability] = useState<Availability>(endpoint ? 'loading' : 'demo')
  const [attempt, setAttempt] = useState(0)
  const [closed, setClosed] = useState(Date.now() >= closesAt)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<{ id: string; data: string } | null>(null)
  const inFlight = useRef(false)
  const clockOffset = useRef(0)
  const result = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    function checkDeadline() {
      if (Date.now() + clockOffset.current >= closesAt) setClosed(true)
    }
    const timer = window.setInterval(checkDeadline, 15_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!endpoint) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setAvailability('unavailable')
      controller.abort()
    }, 12_000)
    fetch(endpoint + '/api/rsvp/status', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Status unavailable')
        const data = await response.json()
        if (controller.signal.aborted) return
        setAvailability(data.configured ? 'ready' : 'demo')
        if (typeof data.serverTime === 'number') clockOffset.current = data.serverTime - Date.now()
        if (typeof data.closed === 'boolean') setClosed(data.closed)
      })
      .catch(() => { if (!controller.signal.aborted) setAvailability('unavailable') })
      .finally(() => window.clearTimeout(timer))
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [attempt])

  useEffect(() => { if (saved) result.current?.focus() }, [saved])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || closed || availability !== 'ready') return
    const form = new FormData(event.currentTarget)
    const values = {
      fullName: String(form.get('fullName') || ''),
      attendance,
      guests: attendance === 'accepted' ? Number(form.get('guests')) : 0,
      message: String(form.get('message') || ''),
      website: String(form.get('website') || ''),
    }
    const data = JSON.stringify(values)
    if (request.current?.data !== data) request.current = { id: crypto.randomUUID(), data }
    inFlight.current = true
    setSaving(true)
    setError('')
    try {
      const response = await fetch(endpoint + '/api/rsvp', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, requestId: request.current.id }),
        signal: AbortSignal.timeout(15_000),
      })
      if (response.status === 410) {
        setClosed(true)
        return
      }
      const body = await response.json()
      if (!response.ok || body.saved !== true) {
        setError(body.message || 'The RSVP could not be saved. Please try again.')
        return
      }
      setSaved(true)
    } catch {
      setError('We could not confirm your RSVP. Please try again.')
    } finally {
      setSaving(false)
      inFlight.current = false
    }
  }

  return <section id="rsvp" className="rsvp-section section-space">
    <div className="section-heading">
      <span className="eyebrow">Kindly respond</span>
      <h2>Will You Join Us?</h2>
      <Ornament />
      <p>Kindly reply by <strong>{replyDate}.</strong></p>
    </div>
    <div className="rsvp-card">
      {saved ? <motion.div className="rsvp-result" ref={result} tabIndex={-1} initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }} animate={{ opacity: 1, y: 0 }}>
        <Petals /><Check size={36} /><h3>Thank you for your reply</h3><p>Your RSVP has been saved.</p><p className="script">{couple}</p>
      </motion.div> : closed ? <div className="rsvp-result"><h3>RSVPs are now closed</h3><p>Thank you for thinking of us.</p></div> : <>
        {availability === 'demo' && <p role="status" className="form-notice">Demo mode. RSVP submissions are disabled.</p>}
        {availability === 'loading' && <p role="status" className="form-notice skeleton">Checking RSVP availability…</p>}
        {availability === 'unavailable' && <div className="form-notice" role="status">The RSVP service is temporarily unavailable. <button className="text-button" onClick={() => { setAvailability('loading'); setAttempt(attempt + 1) }}>Retry connection</button></div>}
        <form onSubmit={submit}>
          <fieldset className="form-fields" disabled={saving}>
            <label className="field">Guest full name<input name="fullName" autoComplete="name" maxLength={120} required placeholder="Your full name" /></label>
            <fieldset className="attendance">
              <legend>Will you be attending?</legend>
              <div className="attendance-options">
                <label><input type="radio" name="attendance" value="accepted" checked={attendance === 'accepted'} onChange={(event) => setAttendance(event.target.value)} required />Joyfully Accept</label>
                <label><input type="radio" name="attendance" value="declined" checked={attendance === 'declined'} onChange={(event) => setAttendance(event.target.value)} required />Regretfully Decline</label>
              </div>
            </fieldset>
            {attendance === 'accepted' && <label className="field">Number of attending guests<select name="guests" defaultValue="1">
              {Array.from({ length: weddingConfig.maxGuests }, (_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}
            </select></label>}
            <label className="field">A message for the couple <span className="optional">(optional)</span><textarea name="message" maxLength={1000} rows={3} placeholder="Leave a wish…" /></label>
            <div className="honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark w-full" type="submit" disabled={saving || availability !== 'ready'}>{saving ? 'Saving your RSVP…' : 'Submit RSVP'} <Send size={15} /></button>
        </form>
      </>}
    </div>
  </section>
}

