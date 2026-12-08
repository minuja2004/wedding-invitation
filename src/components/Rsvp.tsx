import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, MessageCircle, Send } from 'lucide-react'
import { closesAt, couple, date as weddingDate, replyDate, weddingConfig } from '../wedding'
import { Ornament, Petals } from './Artwork'

const endpoint = import.meta.env.VITE_RSVP_API_URL?.replace(/\/+$/, '')
const MAX_GUESTS = Math.min(4, Number(weddingConfig.maxGuests) || 4)
const GUEST_OPTIONS = Array.from({ length: MAX_GUESTS }, (_, index) => index + 1)
const WHATSAPP_DISPLAY = weddingConfig.whatsappPhone || '+39 388 853 8930'
const WHATSAPP_DIGITS = WHATSAPP_DISPLAY.replace(/\D/g, '')

function buildWhatsAppUrl(guests: number, guestNames: string[], note: string) {
  const lines = [
    `*Wedding RSVP — ${couple}*`,
    `Date: ${weddingDate} at ${weddingConfig.venue}`,
    `Guests Attending: ${guests}`,
    '',
    '*Guest Names:*',
    ...guestNames.map((name, index) => `${index + 1}. ${name}`),
  ]
  if (note) {
    lines.push('', '*Message for the Couple:*', note)
  }
  return `https://wa.me/${WHATSAPP_DIGITS}?text=${encodeURIComponent(lines.join('\n'))}`
}

type Availability = 'loading' | 'ready' | 'demo' | 'unavailable'

type FieldErrors = {
  guests?: string
  guestNames: Record<number, string>
}

export default function Rsvp() {
  const [guestCount, setGuestCount] = useState('1')
  const [guestNames, setGuestNames] = useState<string[]>([''])
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({ guestNames: {} })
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

  function handleGuestCountChange(rawValue: string) {
    setGuestCount(rawValue)
    setError('')
    const parsed = Number(rawValue)
    const nextCount = Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_GUESTS ? parsed : 0

    // Dynamically resize guest name inputs; decreasing count removes and clears hidden values
    setGuestNames((previous) =>
      Array.from({ length: nextCount }, (_, index) => previous[index] ?? ''),
    )
    setFieldErrors((previous) => {
      const nextNames: Record<number, string> = {}
      for (let index = 0; index < nextCount; index += 1) {
        if (previous.guestNames[index]) nextNames[index] = previous.guestNames[index]
      }
      return { guests: undefined, guestNames: nextNames }
    })
  }

  function handleGuestNameChange(index: number, value: string) {
    setGuestNames((previous) => previous.map((item, i) => (i === index ? value : item)))
    setError('')
    setFieldErrors((previous) => {
      if (!previous.guestNames[index]) return previous
      const nextNames = { ...previous.guestNames }
      delete nextNames[index]
      return { ...previous, guestNames: nextNames }
    })
  }

  function validateForm(): { guests: number; guestNames: string[] } | null {
    const parsed = Number(guestCount)
    const nextErrors: FieldErrors = { guestNames: {} }

    if (!guestCount || !Number.isInteger(parsed) || parsed < 1 || parsed > MAX_GUESTS) {
      nextErrors.guests = 'Please select how many people will be attending (1 to 4).'
      setFieldErrors(nextErrors)
      return null
    }

    const cleanedNames: string[] = []
    for (let index = 0; index < parsed; index += 1) {
      const trimmed = (guestNames[index] ?? '').trim()
      if (!trimmed) {
        nextErrors.guestNames[index] = `Please enter Guest ${index + 1} Name.`
      } else if (!/\p{L}/u.test(trimmed)) {
        nextErrors.guestNames[index] = `Please enter a valid name for Guest ${index + 1}.`
      } else if (trimmed.length > 120) {
        nextErrors.guestNames[index] = `Keep Guest ${index + 1} Name within 120 characters.`
      } else {
        cleanedNames.push(trimmed)
      }
    }

    if (Object.keys(nextErrors.guestNames).length > 0 || cleanedNames.length !== parsed) {
      setFieldErrors(nextErrors)
      return null
    }

    setFieldErrors({ guestNames: {} })
    return { guests: parsed, guestNames: cleanedNames }
  }

  function sendViaWhatsApp() {
    if (closed) return
    const validated = validateForm()
    if (!validated) {
      setError('Please complete all required guest details before sending via WhatsApp.')
      return
    }
    setError('')
    const url = buildWhatsAppUrl(validated.guests, validated.guestNames, message.trim())
    window.location.href = url
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || closed) return

    if (availability !== 'ready') {
      sendViaWhatsApp()
      return
    }

    const validated = validateForm()
    if (!validated) {
      setError('Please complete all required guest details before submitting.')
      return
    }

    const values = {
      guests: validated.guests,
      guestNames: validated.guestNames,
      message: message.trim(),
      website,
    }

    const data = JSON.stringify(values)
    if (request.current?.data !== data) request.current = { id: crypto.randomUUID(), data }

    inFlight.current = true
    setSaving(true)
    setError('')
    try {
      const response = await fetch(endpoint + '/api/rsvp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, requestId: request.current.id }),
        signal: AbortSignal.timeout(15_000),
      })
      if (response.status === 410) {
        setClosed(true)
        return
      }
      const body = await response.json()
      if (!response.ok || body.saved !== true || body.notified !== true) {
        setError(body.message || 'Your RSVP could not be confirmed because the email notification failed. Please try again.')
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

  return (
    <section id="rsvp" className="rsvp-section section-space">
      <div className="section-heading">
        <span className="eyebrow">Kindly respond</span>
        <h2>Will You Join Us?</h2>
        <Ornament />
        <p>Kindly reply by <strong>{replyDate}.</strong></p>
      </div>
      <div className="rsvp-card">
        {saved ? (
          <div className="rsvp-result rsvp-fade-in" ref={result} tabIndex={-1}>
            <Petals />
            <Check size={36} />
            <h3>Thank You</h3>
            <p className="rsvp-success-message">
              Thank you for your response! Your RSVP has been successfully submitted.
            </p>
            <p className="script">{couple}</p>
          </div>
        ) : closed ? (
          <div className="rsvp-result">
            <h3>RSVPs are now closed</h3>
            <p>Thank you for thinking of us.</p>
          </div>
        ) : (
          <>
            {availability === 'demo' && (
              <button
                type="button"
                className="form-notice form-notice-whatsapp"
                onClick={sendViaWhatsApp}
              >
                <MessageCircle size={18} aria-hidden="true" />
                <span>
                  Fill in the details below and click here to send your RSVP via WhatsApp to{' '}
                  <strong>{WHATSAPP_DISPLAY}</strong>
                </span>
              </button>
            )}
            {availability === 'loading' && (
              <p role="status" className="form-notice skeleton">Checking RSVP availability…</p>
            )}
            {availability === 'unavailable' && (
              <div className="form-notice" role="status">
                The online RSVP service is temporarily unavailable.{' '}
                <button
                  type="button"
                  className="text-button"
                  onClick={sendViaWhatsApp}
                >
                  Send RSVP via WhatsApp ({WHATSAPP_DISPLAY})
                </button>{' '}
                or{' '}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => { setAvailability('loading'); setAttempt(attempt + 1) }}
                >
                  retry connection
                </button>
                .
              </div>
            )}

            <form onSubmit={submit} noValidate>
              <fieldset className="form-fields" disabled={saving}>
                {/* 1. Number of Guests Attending */}
                <label className="field" htmlFor="rsvp-guest-count">
                  <span>How many people will be attending?</span>
                  <select
                    id="rsvp-guest-count"
                    name="guests"
                    value={guestCount}
                    onChange={(event) => handleGuestCountChange(event.target.value)}
                    required
                    aria-invalid={Boolean(fieldErrors.guests)}
                    aria-describedby={fieldErrors.guests ? 'rsvp-guest-count-error' : undefined}
                  >
                    <option value="">Select number of guests</option>
                    {GUEST_OPTIONS.map((count) => (
                      <option key={count} value={String(count)}>
                        {count}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.guests && (
                    <span id="rsvp-guest-count-error" className="field-error" role="alert">
                      {fieldErrors.guests}
                    </span>
                  )}
                </label>

                {/* 2. Dynamic Guest Name Fields */}
                <div className="guest-names-group" aria-live="polite">
                  {guestNames.map((nameValue, index) => {
                    const inputId = `rsvp-guest-name-${index + 1}`
                    const errorId = `${inputId}-error`
                    const fieldError = fieldErrors.guestNames[index]
                    return (
                      <div key={inputId} className="guest-name-item">
                        <label className="field" htmlFor={inputId}>
                          <span>{`Guest ${index + 1} Name`}</span>
                          <input
                            id={inputId}
                            name={`guestName${index + 1}`}
                            type="text"
                            autoComplete={index === 0 ? 'name' : 'off'}
                            maxLength={120}
                            required
                            value={nameValue}
                            onChange={(event) => handleGuestNameChange(index, event.target.value)}
                            placeholder={`Enter Guest ${index + 1} full name`}
                            aria-invalid={Boolean(fieldError)}
                            aria-describedby={fieldError ? errorId : undefined}
                          />
                          {fieldError && (
                            <span id={errorId} className="field-error" role="alert">
                              {fieldError}
                            </span>
                          )}
                        </label>
                      </div>
                    )
                  })}
                </div>

                {/* 3. A Message for the Couple (Optional) */}
                <label className="field" htmlFor="rsvp-message">
                  <span>
                    A Message for the Couple <span className="optional">(optional)</span>
                  </span>
                  <textarea
                    id="rsvp-message"
                    name="message"
                    maxLength={1000}
                    rows={4}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Write your wishes for the happy couple..."
                  />
                </label>

                <div className="honeypot" aria-hidden="true">
                  <label>
                    Website
                    <input
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={website}
                      onChange={(event) => setWebsite(event.target.value)}
                    />
                  </label>
                </div>
              </fieldset>

              {error && <p className="form-error" role="alert">{error}</p>}

              <button
                className="button button-dark rsvp-submit"
                type="submit"
                disabled={saving || availability === 'loading'}
              >
                {saving ? 'Saving your RSVP…' : 'Submit RSVP'} <Send size={15} />
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  )
}
