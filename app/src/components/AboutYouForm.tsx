import { useEffect, useState } from 'react'
import { useSession, useUser } from '@clerk/clerk-react'
import { EMPTY_ABOUT, LOOKING_FOR, MAX_TOPICS, OFFERS, TOPICS, loadAbout, saveAbout, tidyLink, type About, type Speaker } from '../about'
import './AboutYou.css'

type Props = { onSaved?: () => void; onSkip?: () => void }

export default function AboutYouForm({ onSaved, onSkip }: Props) {
  const { user } = useUser()
  const { session } = useSession()
  const [about, setAbout] = useState<About>(EMPTY_ABOUT)
  const [saved, setSaved] = useState<About>(EMPTY_ABOUT)
  const [answered, setAnswered] = useState(false)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (!user || !session) return
    let stale = false
    setState('loading')
    session.getToken()
      .then(token => loadAbout(user.id, token))
      .then(r => { if (!stale) { setAbout(r.about); setSaved(r.about); setAnswered(r.answered); setState('ready') } })
      .catch(() => { if (!stale) setState('failed') })
    return () => { stale = true }
  }, [user?.id, session?.id, attempt])

  const change = (next: Partial<About>) => { setAbout(a => ({ ...a, ...next })); setMessage(null) }
  const speak = (next: Partial<Speaker>) => change({ speaker: { ...about.speaker, ...next } })
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])

  const isDirty = JSON.stringify(about) !== JSON.stringify(saved)

  async function save() {
    setSaving(true)
    setMessage(null)
    const next = { ...about, speaker: { ...about.speaker, link: tidyLink(about.speaker.link) } }
    const ok = await saveAbout(next, await session?.getToken())
    setSaving(false)
    if (!ok) { setMessage({ ok: false, text: 'That didn’t save. Check your connection and try again.' }); return }
    setAbout(next); setSaved(next); setAnswered(true)
    setMessage({ ok: true, text: 'Saved' })
    onSaved?.()
  }

  if (state === 'loading') return <p className="ay-note" role="status">Loading your answers…</p>
  if (state === 'failed') {
    return (
      <div className="ay-card">
        <p role="alert">Your answers couldn’t be loaded.</p>
        <div className="ay-actions">
          <button type="button" className="mk-btn mk-btn-ghost" onClick={() => setAttempt(n => n + 1)}>Try again</button>
          {onSkip && <button type="button" className="ay-skip" onClick={onSkip}>Skip for now</button>}
        </div>
      </div>
    )
  }

  const speaking = about.offers.includes('speaking')
  const topicsFull = about.topics.length >= MAX_TOPICS

  return (
    <div className="ay">
      <fieldset className="ay-card">
        <legend>What are you looking for?</legend>
        <p className="ay-note">Pick any. Only you see this{about.showLookingFor ? ', unless you share it as below' : ''}.</p>
        <Chips options={LOOKING_FOR} picked={about.lookingFor} onToggle={v => change({ lookingFor: toggle(about.lookingFor, v) })} />
        <label className="ay-check">
          <input type="checkbox" checked={about.showLookingFor} onChange={e => change({ showLookingFor: e.target.checked })} />
          Show this to other members
        </label>
      </fieldset>

      <fieldset className="ay-card">
        <legend>What can others come to you for?</legend>
        <p className="ay-note">Other signed-in members can see these.</p>
        <Chips options={OFFERS} picked={about.offers} onToggle={v => change({ offers: toggle(about.offers, v) })} />
      </fieldset>

      <fieldset className="ay-card">
        <legend>Which topics?</legend>
        <p className="ay-note" aria-live="polite">{topicsFull ? 'That’s three. Tap one to swap it.' : `Up to ${MAX_TOPICS}.`}</p>
        <Chips
          options={TOPICS.map(t => [t, t] as const)}
          picked={about.topics}
          disabled={topicsFull}
          onToggle={v => change({ topics: toggle(about.topics, v) })}
        />
      </fieldset>

      {speaking && (
        <fieldset className="ay-card">
          <legend>About your speaking</legend>
          <p className="ay-note">Only you and the club organisers can see these details.</p>
          <Field id="ay-sp-topics" label="Topics you can speak on" value={about.speaker.topics} max={200} onChange={v => speak({ topics: v })} placeholder="e.g. Pricing, brand strategy" />
          <Field id="ay-sp-city" label="City" value={about.speaker.city} max={80} onChange={v => speak({ city: v })} />
          <label className="ay-check">
            <input type="checkbox" checked={about.speaker.online} onChange={e => speak({ online: e.target.checked })} />
            I also speak online
          </label>
          <Field id="ay-sp-lang" label="Languages" value={about.speaker.languages} max={120} onChange={v => speak({ languages: v })} placeholder="e.g. English, German" />
          <Field id="ay-sp-link" label="Link to a talk or your work (optional)" value={about.speaker.link} max={290} onChange={v => speak({ link: v })} placeholder="Video, slides or article" inputMode="url" />
        </fieldset>
      )}

      <label className="ay-check ay-listed">
        <input type="checkbox" checked={about.listed} onChange={e => change({ listed: e.target.checked })} />
        <span>Show me to people from my events<small>Turn off to keep what you offer and your topics out of other members’ lists.</small></span>
      </label>

      {message && <p className={message.ok ? 'ay-ok' : 'ay-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}

      <div className="ay-actions">
        <button type="button" className="mk-btn mk-btn-primary ay-save" onClick={save} disabled={saving || (answered && !isDirty)}>
          {saving ? 'Saving…' : 'Save answers'}
        </button>
        {onSkip && <button type="button" className="ay-skip" onClick={onSkip}>Skip for now</button>}
      </div>
    </div>
  )
}

function Chips({ options, picked, onToggle, disabled }: {
  options: readonly (readonly [string, string])[]; picked: string[]; onToggle: (value: string) => void; disabled?: boolean
}) {
  return (
    <div className="ay-chips">
      {options.map(([value, label]) => {
        const on = picked.includes(value)
        return (
          <button key={value} type="button" className="ay-chip" aria-pressed={on} disabled={disabled && !on} onClick={() => onToggle(value)}>{label}</button>
        )
      })}
    </div>
  )
}

function Field({ id, label, value, max, onChange, placeholder, inputMode }: {
  id: string; label: string; value: string; max: number; onChange: (v: string) => void; placeholder?: string; inputMode?: 'url'
}) {
  return (
    <div className="ay-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="mkw-form-input" value={value} maxLength={max} placeholder={placeholder} inputMode={inputMode} onChange={e => onChange(e.target.value)} />
    </div>
  )
}
