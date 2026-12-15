import { useEffect, useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { closesAt, replyDate, weddingConfig } from '../wedding'
import { Ornament } from './Artwork'

const MAX_GUESTS = Math.min(6, Number(weddingConfig.maxGuests) || 6)
const GUEST_OPTIONS = Array.from({ length: MAX_GUESTS }, (_, index) => index + 1)
const WHATSAPP_DISPLAY = weddingConfig.whatsappPhone || '+39 388 853 8930'
const WHATSAPP_DIGITS = WHATSAPP_DISPLAY.replace(/\D/g, '')

const PORUWA_OPTIONS = [
  { value: 'yes', label: 'Yes, I will attend.', messageText: 'Yes, I will attend' },
  { value: 'no', label: 'No, I will not attend.', messageText: 'No, I will not attend' },
] as const

type PoruwaOption = (typeof PORUWA_OPTIONS)[number]['value']
type PoruwaChoice = '' | PoruwaOption

function guestOptionLabel(count: number) {
  return count === 1 ? '1 Person' : `${count} People`
}

export function buildWhatsAppMessage(
  guests: number,
  guestNames: string[],
  poruwaAttendance: PoruwaOption,
  note: string,
) {
  const poruwaText =
    PORUWA_OPTIONS.find((option) => option.value === poruwaAttendance)?.messageText ??
    (poruwaAttendance === 'yes' ? 'Yes, I will attend' : 'No, I will not attend')
  const trimmedNote = note.trim()
  const completedGuests = guestNames.slice(0, guests).map((name) => name.trim()).filter(Boolean)

  return [
    '*NEW WEDDING RSVP* 💍',
    '',
    `*Number of Guests:* ${guests}`,
    '',
    '*Guest Names:*',
    ...completedGuests.map((name, index) => `${index + 1}. ${name}`),
    '',
    `*Poruwa Ceremony Attendance:* ${poruwaText}`,
    '',
    '*A Message for the Couple:*',
    trimmedNote || 'No message provided.',
  ].join('\n')
}

export function buildWhatsAppUrl(
  guests: number,
  guestNames: string[],
  poruwaAttendance: PoruwaOption,
  note: string,
) {
  const messageText = buildWhatsAppMessage(guests, guestNames, poruwaAttendance, note)
  return `https://wa.me/${WHATSAPP_DIGITS}?text=${encodeURIComponent(messageText)}`
}

type FieldErrors = {
  guests?: string
  guestNames: Record<number, string>
  poruwa?: string
}

export default function Rsvp() {
  const [guestCount, setGuestCount] = useState('')
  const [guestNames, setGuestNames] = useState<string[]>([])
  const [poruwaAttendance, setPoruwaAttendance] = useState<PoruwaChoice>('')
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({ guestNames: {} })
  const [closed, setClosed] = useState(Date.now() >= closesAt)
  const [error, setError] = useState('')

  useEffect(() => {
    function checkDeadline() {
      if (Date.now() >= closesAt) setClosed(true)
    }
    const timer = window.setInterval(checkDeadline, 15_000)
    return () => window.clearInterval(timer)
  }, [])

  function handleGuestCountChange(rawValue: string) {
    setGuestCount(rawValue)
    setError('')
    const parsed = Number(rawValue)
    const nextCount = Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_GUESTS ? parsed : 0

    // Dynamically resize guest name inputs; decreasing count hides extra fields and clears their values
    setGuestNames((previous) =>
      Array.from({ length: nextCount }, (_, index) => previous[index] ?? ''),
    )
    setFieldErrors((previous) => {
      const nextNames: Record<number, string> = {}
      for (let index = 0; index < nextCount; index += 1) {
        if (previous.guestNames[index]) nextNames[index] = previous.guestNames[index]
      }
      return { ...previous, guests: undefined, guestNames: nextNames }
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

  function handlePoruwaChange(value: PoruwaOption) {
    setPoruwaAttendance(value)
    setError('')
    setFieldErrors((previous) => (previous.poruwa ? { ...previous, poruwa: undefined } : previous))
  }

  function validateForm(): { guests: number; guestNames: string[]; poruwaAttendance: PoruwaOption } | null {
    const parsed = Number(guestCount)
    const nextErrors: FieldErrors = { guestNames: {} }
    const validCount = Boolean(guestCount) && Number.isInteger(parsed) && parsed >= 1 && parsed <= MAX_GUESTS

    if (!validCount) {
      nextErrors.guests = `Please select how many people will be attending (1 to ${MAX_GUESTS}).`
    }

    const cleanedNames: string[] = []
    if (validCount) {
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
    }

    if (poruwaAttendance !== 'yes' && poruwaAttendance !== 'no') {
      nextErrors.poruwa = 'Please select whether you will be attending the Poruwa Ceremony.'
    }

    const hasGuestNameErrors = Object.keys(nextErrors.guestNames).length > 0
    const countMatchesNames = validCount && guestNames.length === parsed && cleanedNames.length === parsed

    if (!validCount || hasGuestNameErrors || !countMatchesNames || (poruwaAttendance !== 'yes' && poruwaAttendance !== 'no')) {
      setFieldErrors(nextErrors)
      return null
    }

    setFieldErrors({ guestNames: {} })
    return {
      guests: parsed,
      guestNames: cleanedNames,
      poruwaAttendance,
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (closed || website !== '') return

    const validated = validateForm()
    if (!validated) {
      setError('Please complete all required fields before submitting your RSVP.')
      return
    }

    setError('')
    const url = buildWhatsAppUrl(
      validated.guests,
      validated.guestNames,
      validated.poruwaAttendance,
      message,
    )
    window.location.href = url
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
        {closed ? (
          <div className="rsvp-result">
            <h3>RSVPs are now closed</h3>
            <p>Thank you for thinking of us.</p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <fieldset className="form-fields">
              {/* 1. Number of Guests Attending (1 to 6) */}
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
                      {guestOptionLabel(count)}
                    </option>
                  ))}
                </select>
                {fieldErrors.guests && (
                  <span id="rsvp-guest-count-error" className="field-error" role="alert">
                    {fieldErrors.guests}
                  </span>
                )}
              </label>

              {/* Dynamic Guest Name Fields */}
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

              {/* 2. Poruwa Ceremony Attendance */}
              <fieldset
                className="poruwa-fieldset"
                aria-invalid={Boolean(fieldErrors.poruwa)}
                aria-describedby={fieldErrors.poruwa ? 'rsvp-poruwa-error' : undefined}
              >
                <legend className="field-legend">Will you be attending the Poruwa Ceremony?</legend>
                <div className="attendance-options">
                  {PORUWA_OPTIONS.map((option) => {
                    const checked = poruwaAttendance === option.value
                    return (
                      <label
                        key={option.value}
                        className={`attendance-option${checked ? ' is-selected' : ''}${fieldErrors.poruwa ? ' is-invalid' : ''}`}
                        htmlFor={`rsvp-poruwa-${option.value}`}
                      >
                        <input
                          id={`rsvp-poruwa-${option.value}`}
                          type="radio"
                          name="poruwaAttendance"
                          value={option.value}
                          checked={checked}
                          onChange={() => handlePoruwaChange(option.value)}
                          required
                        />
                        <span className="attendance-radio" aria-hidden="true" />
                        <span className="attendance-label">{option.label}</span>
                      </label>
                    )
                  })}
                </div>
                {fieldErrors.poruwa && (
                  <span id="rsvp-poruwa-error" className="field-error" role="alert">
                    {fieldErrors.poruwa}
                  </span>
                )}
              </fieldset>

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

            <button className="button button-dark rsvp-submit" type="submit">
              Submit RSVP <Send size={15} />
            </button>
          </form>
        )}
      </div>
    </section>
  )
}
