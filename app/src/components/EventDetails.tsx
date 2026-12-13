import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useUser, useSession } from '@clerk/clerk-react'
import { useKlub, type RsvpStatus } from '../KlubContext'
import { getSupabaseClient, type Event, type Profile, ACTION_TAGS, MK_ADMIN_USER_IDS, getInitials } from '../supabase'
import { sampleOn } from '../sampleFlag'
import { hostsOf, useFollowedHosts } from '../hosts'
import './EventDetails.css'

const AV_COLORS = [
  { bg: '#c5a059', fg: '#0a1340' },
  { bg: '#3b6dd9', fg: '#ffffff' },
  { bg: '#0a1340', fg: '#ffffff' },
  { bg: '#7ba0e8', fg: '#0a1340' },
]
const av = (i: number) => AV_COLORS[i % AV_COLORS.length]
const cap = (s?: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Maker')
const fmtTime = (d: Date) => d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })
const endOf = (e: Event) => new Date(e.end_date || e.date)

type Attendee = { clerk_user_id: string; profile?: Profile; connected: boolean }
type LumaGuest = { name: string; role?: string | null; link?: string | null }
type LumaAttendance = { total: number; registered: number; checked_in: number; names: LumaGuest[] | null; names_visible: boolean }
type PendingConn = { action_tags: string[]; notes: string; remind_followup: boolean }

/** Opens an event's details on top of whatever page you're on (the URL carries ?event=…, so links and Back work). */
export function useOpenEvent() {
  const [params, setParams] = useSearchParams()
  return (id: string) => { const next = new URLSearchParams(params); next.set('event', id); setParams(next) }
}

/** The details pop-up. Lives in the app shell and shows whenever the URL has ?event=… */
export function EventModal() {
  const [params, setParams] = useSearchParams()
  const { events, loading } = useKlub()
  const id = params.get('event')
  const event = id ? events.find(e => e.id === id) : undefined
  const closeRef = useRef<HTMLButtonElement>(null)

  const close = () => { const next = new URLSearchParams(params); next.delete('event'); setParams(next, { replace: true }) }

  useEffect(() => {
    if (!event) return
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; previous?.focus?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id])

  if (!id || loading) return null
  return (
    <div className="ev-overlay" onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
      <div className="ev-modal" role="dialog" aria-modal="true" aria-label={event ? `${event.title}, details` : 'Event details'}>
        <button ref={closeRef} type="button" className="ev-close" onClick={close} aria-label="Close details">×</button>
        {event
          ? <EventDetail key={event.id} event={event} />
          : <div className="ev-body"><h2 className="ev-detail-title">We couldn’t find that event</h2><p className="ev-muted">It may have been removed.</p></div>}
      </div>
    </div>
  )
}

function EventDetail({ event }: { event: Event }) {
  const { user } = useUser()
  const { myRsvps, allRsvps, allProfiles, registerForEvent, cancelRegistration } = useKlub()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const status = myRsvps[event.id] as RsvpStatus | undefined
  const rows = allRsvps.filter(r => r.event_id === event.id)
  const going = rows.filter(r => r.status === 'going')
  const waitlist = rows.filter(r => r.status === 'waitlist')
  const full = !!event.capacity && going.length >= event.capacity
  const isPast = endOf(event) < new Date()
  const external = event.registration_mode === 'external'
  const waitPos = status === 'waitlist' ? waitlist.findIndex(r => r.clerk_user_id === user?.id) + 1 : 0
  const inRoom = status === 'going' || status === 'waitlist' || (!!user?.id && MK_ADMIN_USER_IDS.includes(user.id))
  const profileOf = useMemo(() => new Map(allProfiles.map(p => [p.clerk_user_id, p])), [allProfiles])
  const others = going.filter(r => r.clerk_user_id !== user?.id)

  const start = new Date(event.date)
  const dateStr = start.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const endTime = event.end_date ? fmtTime(new Date(event.end_date)) : null

  async function handleRegister() {
    setBusy(true); setNotice(null)
    const result = await registerForEvent(event)
    // Registering takes you straight into the event room.
    if (result === 'going' || result === 'waitlist') { navigate(`/events/${event.id}/room`, { state: { joined: result } }); return }
    setNotice('Something went wrong. Please try again.')
    setBusy(false)
  }
  async function handleCancel() {
    setBusy(true); setNotice(null)
    const ok = await cancelRegistration(event)
    setNotice(ok ? (status === 'waitlist' ? 'You left the waitlist.' : 'Your registration is cancelled.') : 'Something went wrong. Please try again.')
    setBusy(false)
  }

  return (
    <article>
      {event.image_url && <img className="ev-banner" src={event.image_url} alt="" />}
      <div className="ev-body">
      <div className="ev-detail-chips">
        {event.type && <span className="ev-type-badge">{event.type}</span>}
        {isPast && <span className="ev-type-badge ev-type-badge--grey">Ended</span>}
        {status === 'going' && <span className="mkw-chip-tag green">Going</span>}
        {status === 'waitlist' && <span className="mkw-chip-tag">Waitlist{waitPos ? ` #${waitPos}` : ''}</span>}
        {event.is_free === false && event.ticket_price != null && <span className="ev-type-badge">€{Number(event.ticket_price).toFixed(2)}</span>}
      </div>
      <h2 className="ev-detail-title">{event.title}</h2>
      <HostLine host={event.host} />

      <dl className="ev-facts">
        <div><dt>When</dt><dd>{dateStr}<span>{fmtTime(start)}{endTime ? ` – ${endTime}` : ''}</span></dd></div>
        {event.location && <div><dt>Where</dt><dd>{event.location}{event.address && <span>{event.address}</span>}</dd></div>}
        {!external && !isPast && (
          <div><dt>Spots</dt><dd>{going.length} going{event.capacity ? ` · ${Math.max(event.capacity - going.length, 0)} of ${event.capacity} left` : ''}{waitlist.length > 0 && <span>{waitlist.length} on the waitlist</span>}</dd></div>
        )}
      </dl>

      {event.description && (
        <section className="ev-block">
          <h3>About this event</h3>
          <p className="ev-about">{event.description}</p>
        </section>
      )}

      {notice && <div className="ev-notice" role="status">{notice}</div>}

      {/* Actions */}
      <div className="ev-actions">
        {inRoom && (
          <Link to={`/events/${event.id}/room`} className="mk-btn mk-btn-navy">Open event room</Link>
        )}
        {!isPast && (external ? (
          <a href={event.luma_url || 'https://luma.com/calendar/cal-GBRc6zCvxA5bqnz'} target="_blank" rel="noreferrer" className="mk-btn mk-btn-primary">Register on Luma →</a>
        ) : status === 'going' || status === 'waitlist' ? (
          <button type="button" className="mk-btn mk-btn-ghost" onClick={handleCancel} disabled={busy}>
            {busy ? 'Working…' : status === 'going' ? 'Cancel registration' : 'Leave waitlist'}
          </button>
        ) : (
          <button type="button" className="mk-btn mk-btn-primary" onClick={handleRegister} disabled={busy}>
            {busy ? 'Working…' : full ? 'Join waitlist' : 'Register'}
          </button>
        ))}
      </div>

      {/* Who's going (upcoming) */}
      {!external && !isPast && others.length > 0 && (
        <section className="ev-block">
          <h3>Who’s going</h3>
          <ul className="ev-people">
            {others.slice(0, 8).map((r, i) => {
              const p = profileOf.get(r.clerk_user_id)
              const c = av(i)
              return (
                <li key={r.clerk_user_id} className="ev-person-row">
                  <span className="ev-av" style={{ background: c.bg, color: c.fg }}>{getInitials(p?.full_name)}</span>
                  <span className="ev-person"><b>{p?.full_name || 'Member'}</b><span>{cap(p?.role_category)}</span></span>
                </li>
              )
            })}
          </ul>
          {others.length > 8 && <p className="ev-muted">and {others.length - 8} more</p>}
        </section>
      )}

      {/* Who came (past) */}
      {isPast && <PastAttendees event={event} />}
      </div>
    </article>
  )
}

function PastAttendees({ event }: { event: Event }) {
  const { user } = useUser()
  const { session } = useSession()
  const { connections, outgoingRequests, addConnection } = useKlub()
  const [attendees, setAttendees] = useState<Attendee[] | null>(null)
  const [luma, setLuma] = useState<LumaAttendance | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [connecting, setConnecting] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingConn>({ action_tags: [], notes: '', remind_followup: false })

  useEffect(() => {
    let cancelled = false
    if (import.meta.env.DEV && sampleOn()) { setAttendees([]); return }
    ;(async () => {
      const db = getSupabaseClient(await session?.getToken())
      const { data: lumaData } = await db.rpc('luma_event_attendance', { p_event_id: event.id })
      const { data: rsvpData } = await db.from('event_rsvps').select('clerk_user_id').eq('event_id', event.id).eq('status', 'going')
      const ids = ((rsvpData as { clerk_user_id: string }[]) || []).map(r => r.clerk_user_id).filter(id => id !== user?.id)
      const { data: profiles } = ids.length ? await db.from('profile_directory').select('*').in('clerk_user_id', ids) : { data: [] }
      if (cancelled) return
      const byId = new Map((profiles || []).map((p: Profile) => [p.clerk_user_id, p]))
      const mineIds = new Set(connections.map(c => c.direction === 'incoming' ? c.clerk_user_id : c.connected_clerk_user_id))
      if (lumaData) setLuma(lumaData as LumaAttendance)
      setAttendees(ids.map(id => ({ clerk_user_id: id, profile: byId.get(id), connected: mineIds.has(id) })))
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id])

  async function connect(a: Attendee) {
    setConnecting(a.clerk_user_id)
    const db = getSupabaseClient(await session?.getToken())
    const { data } = await db.from('connections').insert({
      clerk_user_id: user?.id, connected_clerk_user_id: a.clerk_user_id, event_name: event.title, event_date: event.date,
      action_tags: pending.action_tags, notes: pending.notes, remind_followup: pending.remind_followup, status: 'pending',
    }).select().single()
    if (data) {
      addConnection({ ...data, profile: a.profile })
    }
    setConnecting(null); setEditing(null)
    setPending({ action_tags: [], notes: '', remind_followup: false })
  }
  const toggleTag = (tag: string) => setPending(p => ({ ...p, action_tags: p.action_tags.includes(tag) ? p.action_tags.filter(t => t !== tag) : [...p.action_tags, tag] }))

  if (!attendees) return <section className="ev-block"><h3>Who came</h3><p className="ev-muted">Loading…</p></section>

  const names = luma?.names ?? []
  return (
    <section className="ev-block">
      <h3>Who came</h3>
      {luma && (
        <p className="ev-stats">
          {luma.registered} registered{luma.checked_in > 0 ? ` · ${luma.checked_in} checked in` : ''}{attendees.length > 0 ? ` · ${attendees.length} on The Solopreneurs Club` : ''}
        </p>
      )}
      {attendees.length === 0 ? (
        <p className="ev-muted">{luma?.registered ? "None of them have joined The Solopreneurs Club yet. They'll show up here once they do." : 'No other attendees found.'}</p>
      ) : (
        <ul className="ev-people ev-people--connect">
          {attendees.map((a, j) => {
            const c = av(j)
            const isEditing = editing === a.clerk_user_id
            return (
              <li key={a.clerk_user_id}>
                <div className="ev-person-row">
                  <span className="ev-av" style={{ background: c.bg, color: c.fg }}>{getInitials(a.profile?.full_name)}</span>
                  <span className="ev-person"><b>{a.profile?.full_name || 'Member'}</b><span>{cap(a.profile?.role_category)}</span></span>
                  {a.connected ? <span className="mkw-chip-tag green">Connected</span>
                    : outgoingRequests.some(c => c.connected_clerk_user_id === a.clerk_user_id) ? <span className="mkw-chip-tag">Request sent</span>
                    : <button type="button" className={`mkw-row-action${isEditing ? '' : ' primary'}`} aria-expanded={isEditing} onClick={() => setEditing(isEditing ? null : a.clerk_user_id)}>{isEditing ? 'Cancel' : 'Say hi'}</button>}
                </div>
                {isEditing && (
                  <div className="ev-connect-form">
                    <label className="sr-only" htmlFor={`cn-${a.clerk_user_id}`}>Note</label>
                    <textarea id={`cn-${a.clerk_user_id}`} className="mkw-form-textarea" rows={2} placeholder="How did you meet? What did you talk about?" value={pending.notes} onChange={e => setPending(p => ({ ...p, notes: e.target.value }))} />
                    <div className="ev-tag-row">
                      {ACTION_TAGS.map(tag => (
                        <button key={tag} type="button" aria-pressed={pending.action_tags.includes(tag)} onClick={() => toggleTag(tag)} className={`ev-tag-btn${pending.action_tags.includes(tag) ? ' selected' : ''}`}>{tag}</button>
                      ))}
                    </div>
                    <div className="ev-connect-footer">
                      <label className="ev-remind-label">
                        <input type="checkbox" checked={pending.remind_followup} onChange={e => setPending(p => ({ ...p, remind_followup: e.target.checked }))} style={{ accentColor: 'var(--mk-yellow)' }} />
                        Remind me to follow up
                      </label>
                      <button type="button" className="mk-btn mk-btn-primary mk-btn-sm" disabled={connecting === a.clerk_user_id} onClick={() => connect(a)}>
                        {connecting === a.clerk_user_id ? 'Connecting…' : 'Connect'}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {names.length > 0 && (
        <>
          <h4 className="ev-sub">Also on Luma</h4>
          <ul className="ev-people">
            {names.map((g, k) => {
              const c = av(k + 2)
              return (
                <li key={`${g.name}-${k}`} className="ev-person-row">
                  <span className="ev-av ev-av--sm" style={{ background: c.bg, color: c.fg }}>{getInitials(g.name)}</span>
                  <span className="ev-person"><b>{g.name}</b>{g.role && <span>{g.role}</span>}</span>
                  {g.link && /^https?:\/\//i.test(g.link) && (
                    <a className="ev-ext" href={g.link} target="_blank" rel="noopener noreferrer">{/linkedin\.com/i.test(g.link) ? 'LinkedIn' : 'Website'} ↗</a>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}


function HostLine({ host }: { host?: string | null }) {
  const { isFollowing, toggle } = useFollowedHosts()
  const hosts = hostsOf(host)
  if (hosts.length === 0) return null
  return (
    <div className="ev-hosts">
      <span>Hosted by</span>
      {hosts.map(h => (
        <span key={h} className="ev-host">
          <b>{h}</b>
          <button type="button" className={`ev-follow${isFollowing(h) ? ' on' : ''}`} aria-pressed={isFollowing(h)} onClick={() => toggle(h)}>
            {isFollowing(h) ? 'Following' : 'Follow'}
          </button>
        </span>
      ))}
    </div>
  )
}
