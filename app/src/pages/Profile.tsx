import { useEffect, useState, useMemo } from 'react'
import { useUser, useSession } from '@clerk/clerk-react'
import { getSupabaseClient, calcProfileProgress, getInitials, type Profile } from '../supabase'
import { useKlub } from '../KlubContext'
import { INTERESTS, LOOKING_FOR_OPTIONS } from '../profileOptions'
import MultiSelectDropdown from '../components/MultiSelectDropdown'
import './Profile.css'

export default function Profile() {
  const { user } = useUser()
  const { session } = useSession()
  const { events, refresh } = useKlub()
  const [profile, setProfile] = useState<Partial<Profile>>({})
  const [savedProfile, setSavedProfile] = useState<Partial<Profile>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [socialError, setSocialError] = useState(false)

  const upcomingCount = useMemo(() => {
    const now = new Date()
    return events.filter(e => new Date(e.date) >= now).length
  }, [events])

  useEffect(() => {
    async function load() {
      const token = await session?.getToken()
      const db = getSupabaseClient(token)
      const { data } = await db.from('profiles').select('*').eq('clerk_user_id', user?.id).single()
      if (data) { setProfile(data); setSavedProfile(data) }
      setLoading(false)
    }
    if (user && session) load()
  }, [user, session])

  function update(field: keyof Profile, value: string) {
    setProfile(prev => ({ ...prev, [field]: value }))
    if (['linkedin_url', 'instagram_url', 'website_url'].includes(field)) setSocialError(false)
  }

  function toggleInterest(interest: string) {
    setProfile(prev => {
      const cur = prev.industries || []
      return {
        ...prev,
        industries: cur.includes(interest) ? cur.filter(i => i !== interest) : [...cur, interest],
      }
    })
  }

  const { pct, fieldsLeft, isComplete } = calcProfileProgress(savedProfile)
  const isDirty = JSON.stringify(profile) !== JSON.stringify(savedProfile)

  const savedHasSocial =
    !!savedProfile.linkedin_url?.trim() ||
    !!savedProfile.instagram_url?.trim() ||
    !!savedProfile.website_url?.trim()
  const isProfileUnlocked =
    !!savedProfile.full_name?.trim() &&
    !!savedProfile.bio?.trim() &&
    savedHasSocial

  const hasSocial =
    !!profile.linkedin_url?.trim() ||
    !!profile.instagram_url?.trim() ||
    !!profile.website_url?.trim()

  const canSave = !!profile.full_name?.trim() && !!profile.bio?.trim() && hasSocial

  async function save() {
    if (!canSave) { if (!hasSocial) setSocialError(true); return }
    setSaving(true)
    const slug = profile.slug || (profile.full_name
      ? profile.full_name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + user?.id.slice(-6)
      : undefined)
    const token = await session?.getToken()
    const db = getSupabaseClient(token)
    await db.from('profiles').upsert({ ...profile, clerk_user_id: user?.id, slug })
    const updated = { ...profile, slug }
    setSavedProfile(updated)
    await refresh()
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  if (loading) return <div className="mkw-loading">Loading…</div>

  return (
    <>
      <div className="mkw-pagehead">
        <div>
          <div className="eyebrow">Account</div>
          <h1>My Profile</h1>
        </div>
      </div>

      <div className="mkw-main-body">
        {saved && <div className="prof-saved-toast" role="status">Profile saved</div>}

        <div className="prof-layout">
          <div className="prof-left">
            {!isComplete && (
              <div className="prof-progress-card">
                <div className="prof-progress-label">Your profile</div>
                <div className="prof-progress-row">
                  <span className="prof-progress-sub">{pct}% complete{fieldsLeft > 0 ? ` · ${fieldsLeft} field${fieldsLeft !== 1 ? 's' : ''} left` : ' · all done!'}</span>
                  <span className="prof-progress-pct">{pct}%</span>
                </div>
                <div className="prof-progress-bar-bg">
                  <div className="prof-progress-bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            )}

            <div className="prof-section">
              <div className="prof-section-label">Personal</div>
              <div className="mkw-form-group">
                <label className="mkw-form-label" htmlFor="pf-name">Full name *</label>
                <input id="pf-name" className="mkw-form-input" value={profile.full_name || ''} onChange={e => update('full_name', e.target.value)} placeholder="Your name" />
              </div>
              <div className="mkw-form-group">
                <label className="mkw-form-label" htmlFor="pf-bio">One-line bio *</label>
                <textarea id="pf-bio" className="mkw-form-textarea" value={profile.bio || ''} onChange={e => update('bio', e.target.value)} placeholder="What you do + what you're working on right now" />
              </div>
            </div>

            <div className="prof-section">
              <div className="prof-section-label">About you</div>
              <div className="mkw-form-group">
                <label className="mkw-form-label" htmlFor="pf-role">Role *</label>
                <input
                  id="pf-role"
                  className="mkw-form-input"
                  value={profile.role_category || ''}
                  onChange={e => update('role_category', e.target.value)}
                  placeholder="e.g. Brand strategist, UX designer, Motion designer…"
                  maxLength={60}
                />
              </div>
              <div className="mkw-form-group">
                <label className="mkw-form-label">Interests *</label>
                <MultiSelectDropdown
                  options={INTERESTS}
                  selected={profile.industries || []}
                  onToggle={toggleInterest}
                  placeholder="Select your interests…"
                />
              </div>
              <div className="mkw-form-group">
                <label className="mkw-form-label">What are you looking for? *</label>
                <div className="ow-option-list">
                  {LOOKING_FOR_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`ow-option-card ${profile.looking_to === opt.value ? 'ow-option-card-selected' : ''}`}
                      onClick={() => update('looking_to', opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="prof-section">
              <div className="prof-section-label">Social links</div>
              {!isProfileUnlocked && (
                <div className={socialError ? 'prof-social-error' : 'prof-social-req'}>
                  {socialError ? 'Add at least one link to unlock your QR code.' : 'Add at least one link to unlock your QR code.'}
                </div>
              )}
              <div className="mkw-form-group">
                <label className="mkw-form-label" htmlFor="pf-li">LinkedIn</label>
                <input id="pf-li" className="mkw-form-input" value={profile.linkedin_url || ''} onChange={e => update('linkedin_url', e.target.value)} placeholder="https://linkedin.com/in/yourname" />
              </div>
              <div className="mkw-form-group">
                <label className="mkw-form-label" htmlFor="pf-ig">Instagram</label>
                <input id="pf-ig" className="mkw-form-input" value={profile.instagram_url || ''} onChange={e => update('instagram_url', e.target.value)} placeholder="https://instagram.com/yourhandle" />
              </div>
              <div className="mkw-form-group">
                <label className="mkw-form-label" htmlFor="pf-web">Website</label>
                <input id="pf-web" className="mkw-form-input" value={profile.website_url || ''} onChange={e => update('website_url', e.target.value)} placeholder="https://yourwebsite.com" />
              </div>
            </div>

            <button
              className={`mk-btn ${isProfileUnlocked || canSave ? 'mk-btn-primary' : 'mk-btn-ghost'} prof-save-btn`}
              onClick={save}
              disabled={saving || !canSave || (isComplete && !isDirty)}
            >
              {saving ? 'Saving…' : isProfileUnlocked ? 'Save profile' : 'Save & unlock →'}
            </button>
          </div>

          <div className="prof-right">
            <div className="prof-preview" aria-label="How other members see you">
              <div className="prof-preview-label">How members see you</div>
              <div className="prof-preview-head">
                <span className="prof-preview-av">{getInitials(profile.full_name) || '?'}</span>
                <div>
                  <b>{profile.full_name?.trim() || 'Your name'}</b>
                  <span>{profile.role_category?.trim() || 'Your role'}</span>
                </div>
              </div>
              <p className={profile.bio?.trim() ? '' : 'prof-preview-empty'}>{profile.bio?.trim() || 'Your one-line bio shows here.'}</p>
              {(profile.industries?.length ?? 0) > 0 && (
                <div className="prof-preview-tags">
                  {profile.industries!.slice(0, 4).map(i => <span key={i}>{i}</span>)}
                  {profile.industries!.length > 4 && <span>+{profile.industries!.length - 4}</span>}
                </div>
              )}
              {hasSocial && (
                <div className="prof-preview-links">
                  {profile.linkedin_url?.trim() && <span>LinkedIn</span>}
                  {profile.instagram_url?.trim() && <span>Instagram</span>}
                  {profile.website_url?.trim() && <span>Website</span>}
                </div>
              )}
            </div>

            <div className="prof-qr-card">
              <div className="prof-qr-pwa-icon">
                <svg width="44" height="44" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="10" y="2" width="24" height="40" rx="4" fill="var(--mk-navy)" />
                  <rect x="13" y="6" width="18" height="28" rx="2" fill="white" opacity="0.08" />
                  <rect x="18" y="36" width="8" height="2" rx="1" fill="white" opacity="0.4" />
                  <rect x="15" y="10" width="6" height="6" rx="1" fill="var(--mk-yellow)" />
                  <rect x="23" y="10" width="6" height="6" rx="1" fill="var(--mk-yellow)" opacity="0.6" />
                  <rect x="15" y="18" width="6" height="6" rx="1" fill="var(--mk-yellow)" opacity="0.6" />
                  <rect x="23" y="18" width="6" height="6" rx="1" fill="var(--mk-yellow)" />
                  <rect x="15" y="26" width="6" height="2" rx="1" fill="var(--mk-yellow)" opacity="0.4" />
                  <rect x="23" y="26" width="6" height="2" rx="1" fill="var(--mk-yellow)" opacity="0.4" />
                </svg>
              </div>
              <div className="prof-qr-title">Use the app to access your QR</div>
              <div className="prof-qr-sub">Your personal QR code lives in the Solopreneurs Club app. Open it on your phone to show your QR at events — or scan someone else's to connect instantly.</div>
              <a href="https://app.makersklub.com" target="_blank" rel="noopener noreferrer" className="prof-qr-app-link">Open app →</a>
            </div>

            {isComplete ? (
              <div className="prof-complete-banner">
                <div className="prof-complete-banner-pct">{pct}%</div>
                <div className="prof-complete-banner-text">Profile complete</div>
              </div>
            ) : (() => {
              const FIELD_LABEL: Record<string, string> = {
                linkedin_url: 'a LinkedIn', instagram_url: 'an Instagram', website_url: 'a website',
              }
              const socialFields = ['linkedin_url', 'instagram_url', 'website_url'] as const
              const nudges = socialFields
                .filter(f => !savedProfile[f]?.trim())
                .map(f => `Members with ${FIELD_LABEL[f]} get more collabs at our events`)
              if (nudges.length === 0) return null
              return (
                <div className="prof-tip-card">
                  <div className="prof-tip-label">Complete your profile</div>
                  {nudges.map((msg, i) => (
                    <div key={i} className="prof-tip-nudge">{msg}</div>
                  ))}
                </div>
              )
            })()}
          </div>
        </div>
      </div>
    </>
  )
}
