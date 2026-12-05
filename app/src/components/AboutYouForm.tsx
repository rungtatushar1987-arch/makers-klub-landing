import { useEffect, useState, type FormEvent } from 'react'
import { useSession, useUser } from '@clerk/clerk-react'
import { EMPTY_ANSWERS, LINKS, MAX_LOOKING, MAX_TEXT, isAnswered, loadAnswers, problems, saveAnswers, type Answers } from '../about'
import './AboutYou.css'

type Props = {
  /** The profile page also edits name and role. */
  full?: boolean
  /** Called with the answers being typed, for a live preview. */
  onChange?: (answers: Answers) => void
  /** Called with what is stored, once it has loaded. */
  onLoaded?: (answers: Answers) => void
  onSaved?: (answers: Answers) => void
  /** A way onwards if the answers can't be loaded. */
  onGiveUp?: () => void
}

export default function AboutYouForm({ full, onChange, onLoaded, onSaved, onGiveUp }: Props) {
  const { user } = useUser()
  const { session } = useSession()
  const [answers, setAnswers] = useState<Answers>(EMPTY_ANSWERS)
  const [saved, setSaved] = useState<Answers>(EMPTY_ANSWERS)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (!user || !session) return
    let stale = false
    setState('loading')
    session.getToken()
      .then(token => loadAnswers(user.id, token))
      .then(a => {
        if (stale) return
        const named = { ...a, fullName: a.fullName || user.fullName || '' }
        setAnswers(named); setSaved(a); setState('ready'); onChange?.(named); onLoaded?.(a)
      })
      .catch(() => { if (!stale) setState('failed') })
    return () => { stale = true }
  }, [user?.id, session?.id, attempt])

  function change(key: keyof Answers, value: string) {
    const next = { ...answers, [key]: value }
    setAnswers(next); setMessage(null); onChange?.(next)
  }

  const found = problems(answers)
  const shown = tried ? found : {}
  const isDirty = JSON.stringify(answers) !== JSON.stringify(saved)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    const first = (Object.keys(found) as string[])[0]
    if (first) {
      setMessage({ ok: false, text: 'Check the highlighted answers.' })
      document.getElementById(`ay-${first === 'links' ? LINKS[0].key : first}`)?.focus()
      return
    }
    setSaving(true)
    setMessage(null)
    const next = await saveAnswers(answers, await session?.getToken())
    setSaving(false)
    if (!next) { setMessage({ ok: false, text: 'That didn’t save. Check your connection and try again.' }); return }
    setAnswers(next); setSaved(next); setTried(false)
    setMessage({ ok: true, text: 'Saved' })
    onChange?.(next); onSaved?.(next)
  }

  if (state === 'loading') return <p className="ay-note" role="status">Loading your answers…</p>
  if (state === 'failed') {
    return (
      <div className="ay-card">
        <p role="alert">Your answers couldn’t be loaded.</p>
        <div className="ay-actions">
          <button type="button" className="mk-btn mk-btn-ghost" onClick={() => setAttempt(n => n + 1)}>Try again</button>
          {onGiveUp && <button type="button" className="ay-skip" onClick={onGiveUp}>Go to Home</button>}
        </div>
      </div>
    )
  }

  return (
    <form className="ay" onSubmit={submit} noValidate>
      {full && (
        <div className="ay-card">
          <Field id="fullName" label="Full name" value={answers.fullName} max={100} error={shown.fullName} onChange={v => change('fullName', v)} />
          <Field id="role" label="Role (optional)" value={answers.role} max={60} placeholder="e.g. Brand strategist" onChange={v => change('role', v)} />
        </div>
      )}

      <div className="ay-card">
        <Field id="whatYouDo" big label="What do you do?" value={answers.whatYouDo} max={MAX_TEXT} error={shown.whatYouDo}
          note="Everyone can see this." placeholder="e.g. I design brands for early-stage food businesses" onChange={v => change('whatYouDo', v)} />
      </div>

      <div className="ay-card">
        <Field id="lookingFor" big label="What are you looking for?" value={answers.lookingFor} max={MAX_LOOKING} error={shown.lookingFor}
          note="Only you can see this." placeholder="e.g. Two new clients this quarter, and someone to run a workshop with" onChange={v => change('lookingFor', v)} />
      </div>

      <fieldset className="ay-card">
        <legend>Your links</legend>
        <p className={shown.links ? 'ay-error' : 'ay-note'}>{shown.links || 'Add at least one. Signed-in members can see these.'}</p>
        {LINKS.map(l => (
          <Field key={l.key} id={l.key} label={l.label} value={answers[l.key]} max={290} inputMode="url" placeholder={l.placeholder} error={shown[l.key]} onChange={v => change(l.key, v)} />
        ))}
      </fieldset>

      {message && <p className={message.ok ? 'ay-ok' : 'ay-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}

      <div className="ay-actions">
        <button type="submit" className="mk-btn mk-btn-primary ay-save" disabled={saving || (isAnswered(saved) && !isDirty)}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  )
}

function Field({ id, label, value, max, onChange, placeholder, note, error, big, inputMode }: {
  id: keyof Answers; label: string; value: string; max: number; onChange: (v: string) => void
  placeholder?: string; note?: string; error?: string; big?: boolean; inputMode?: 'url'
}) {
  const described = [note && `ay-${id}-note`, error && `ay-${id}-error`].filter(Boolean).join(' ') || undefined
  const shared = { id: `ay-${id}`, value, maxLength: max, placeholder, 'aria-invalid': !!error, 'aria-describedby': described }
  return (
    <div className={big ? 'ay-field ay-field--question' : 'ay-field'}>
      <label htmlFor={`ay-${id}`}>{label}</label>
      {note && <p className="ay-note" id={`ay-${id}-note`}>{note}</p>}
      {big
        ? <textarea {...shared} className="mkw-form-textarea" rows={3} onChange={e => onChange(e.target.value)} />
        : <input {...shared} className="mkw-form-input" inputMode={inputMode} onChange={e => onChange(e.target.value)} />}
      {error && <p className="ay-error" id={`ay-${id}-error`}>{error}</p>}
    </div>
  )
}
