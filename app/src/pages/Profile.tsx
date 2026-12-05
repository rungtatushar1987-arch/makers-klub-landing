import { useState } from 'react'
import { calcProfileProgress, getInitials, type Profile as ProfileRow } from '../supabase'
import { useKlub } from '../KlubContext'
import AboutYouForm from '../components/AboutYouForm'
import { LINKS, type Answers } from '../about'
import './Profile.css'

function progressOf(a: Answers) {
  return calcProfileProgress({
    full_name: a.fullName, bio: a.whatYouDo, linkedin_url: a.linkedin, instagram_url: a.instagram, website_url: a.website,
  } as Partial<ProfileRow>)
}

export default function Profile() {
  const { refresh } = useKlub()
  const [typed, setTyped] = useState<Answers | null>(null)
  const [stored, setStored] = useState<Answers | null>(null)
  const [toast, setToast] = useState(false)

  async function onSaved(answers: Answers) {
    setStored(answers)
    setToast(true)
    setTimeout(() => setToast(false), 2500)
    await refresh()
  }

  // "What are you looking for?" is stored separately, so it is counted here as well as the profile fields.
  const progress = stored && progressOf(stored)
  const fieldsLeft = progress ? progress.fieldsLeft + (stored!.lookingFor.trim() ? 0 : 1) : 0
  const pct = Math.round(((4 - fieldsLeft) / 4) * 100)
  const links = typed ? LINKS.filter(l => typed[l.key].trim()) : []

  return (
    <>
      <div className="mkw-pagehead">
        <div>
          <div className="eyebrow">Account</div>
          <h1>My Profile</h1>
        </div>
      </div>

      <div className="mkw-main-body">
        {toast && <div className="prof-saved-toast" role="status">Profile saved</div>}

        <div className="prof-layout">
          <div className="prof-left">
            {stored && fieldsLeft > 0 && (
              <div className="prof-progress-card">
                <div className="prof-progress-label">Your profile</div>
                <div className="prof-progress-row">
                  <span className="prof-progress-sub">{fieldsLeft} {fieldsLeft === 1 ? 'answer' : 'answers'} left</span>
                  <span className="prof-progress-pct">{pct}%</span>
                </div>
                <div className="prof-progress-bar-bg">
                  <div className="prof-progress-bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            )}

            <AboutYouForm full onChange={setTyped} onLoaded={setStored} onSaved={onSaved} />
          </div>

          <div className="prof-right">
            <div className="prof-preview" aria-label="How other members see you">
              <div className="prof-preview-label">How members see you</div>
              <div className="prof-preview-head">
                <span className="prof-preview-av">{getInitials(typed?.fullName) || '?'}</span>
                <div>
                  <b>{typed?.fullName.trim() || 'Your name'}</b>
                  <span>{typed?.role.trim() || 'Member'}</span>
                </div>
              </div>
              <p className={typed?.whatYouDo.trim() ? '' : 'prof-preview-empty'}>{typed?.whatYouDo.trim() || 'What you do shows here.'}</p>
              {links.length > 0 && (
                <div className="prof-preview-links">
                  {links.map(l => <span key={l.key}>{l.label}</span>)}
                </div>
              )}
            </div>

            {stored && fieldsLeft === 0 && (
              <div className="prof-complete-banner">
                <div className="prof-complete-banner-pct">100%</div>
                <div className="prof-complete-banner-text">Profile complete</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
