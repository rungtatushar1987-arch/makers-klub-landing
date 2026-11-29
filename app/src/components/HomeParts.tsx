// The pieces of Home's main column: your next event and who to meet there, other events, people,
// following up, and the interest picker for members who haven't chosen any yet.

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useUser, useSession } from '@clerk/clerk-react'
import { useKlub, type Rsvp, type RsvpStatus } from '../KlubContext'
import { getSupabaseClient, getInitials, type Connection, type Event, type Profile } from '../supabase'
import { INTERESTS } from '../profileOptions'
import { endOf, type Suggestion } from '../suggestions'
import { countdown } from './EventTicket'

export const APP_URL = 'https://app.thesoloprenuers.club'

const time = (d: string) => new Date(d).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })
const month = (d: Date) => d.toLocaleString('en', { month: 'short' })
const longDate = (d: Date) => d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const otherId = (c: Connection) => c.direction === 'incoming' ? c.clerk_user_id : c.connected_clerk_user_id

export function Avatar({ profile }: { profile?: Profile }) {
  return (
    <span className="hm-face" style={{ background: profile?.avatar_color || 'var(--mk-yellow)' }} aria-hidden="true">
      {getInitials(profile?.full_name || '')}
    </span>
  )
}

// Where you stand with someone, and the one thing you can do about it.
export function ConnectButton({ personId, name, event }: { personId: string; name: string; event: Event }) {
  const { connections, incomingRequests, outgoingRequests, sendRequest, acceptRequest } = useKlub()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const request = incomingRequests.find(c => c.clerk_user_id === personId)

  if (connections.some(c => otherId(c) === personId)) return <span className="hm-state hm-state--ok" role="status">Connected</span>
  if (outgoingRequests.some(c => c.connected_clerk_user_id === personId)) return <span className="hm-state" role="status">Request sent</span>

  async function run() {
    setBusy(true); setFailed(false)
    if (request) await acceptRequest(request)
    else if (!await sendRequest(personId, event)) setFailed(true)
    setBusy(false)
  }

  return (
    <span className="hm-connect">
      <button type="button" className="hm-btn hm-btn--line" disabled={busy} onClick={run}
        aria-label={request ? `Accept ${name}’s connection request` : `Connect with ${name}`}>
        {request ? (busy ? 'Accepting…' : 'Accept') : (busy ? 'Sending…' : 'Connect')}
      </button>
      {failed && <span className="hm-error" role="alert">Couldn’t send that request. You may have sent one before.</span>}
    </span>
  )
}

function PersonRow({ s }: { s: Suggestion }) {
  return (
    <li className="hm-person">
      <Avatar profile={s.profile} />
      <div className="hm-person-who">
        <p><b>{s.profile.full_name}</b> {s.profile.role_category && <span>{s.profile.role_category}</span>}</p>
        <p className="hm-why">{s.reason}</p>
      </div>
      <ConnectButton personId={s.id} name={s.profile.full_name} event={s.event} />
    </li>
  )
}

// Registers in the app and drops you into the room, or sends you to Luma for events that use it.
function RegisterButton({ event, className, onError }: { event: Event; className: string; onError: (message: string) => void }) {
  const { allRsvps, registerForEvent } = useKlub()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  if (event.registration_mode === 'external') {
    return event.luma_url
      ? <a className={className} href={event.luma_url} target="_blank" rel="noreferrer">Register on Luma<span className="sr-only"> for {event.title} (opens in a new tab)</span></a>
      : <Link className={className} to={`/events?event=${event.id}`}>See details</Link>
  }

  const full = !!event.capacity && allRsvps.filter(r => r.event_id === event.id && r.status === 'going').length >= event.capacity
  async function register() {
    setBusy(true); onError('')
    const result = await registerForEvent(event)
    setBusy(false)
    if (result === 'going' || result === 'waitlist') navigate(`/events/${event.id}/room`, { state: { joined: result } })
    else onError('Registration didn’t go through. Please try again.')
  }
  return (
    <button type="button" className={className} disabled={busy} onClick={register}>
      {busy ? 'Registering…' : full ? 'Join waitlist' : 'Register'}<span className="sr-only"> for {event.title}</span>
    </button>
  )
}

type NextProps = { event: Event; status?: RsvpStatus; going: Rsvp[]; people: Suggestion[]; userId: string }

export function NextEvent({ event, status, going, people, userId }: NextProps) {
  const [error, setError] = useState('')
  const start = new Date(event.date)
  const registered = status === 'going' || status === 'waitlist'
  const external = event.registration_mode === 'external'
  const others = going.filter(r => r.clerk_user_id !== userId)
  const everyone = registered ? `/events/${event.id}/room` : `/events?event=${event.id}`
  const kicker = status === 'going' ? `${countdown(event.date)}, you’re going`
    : status === 'waitlist' ? `${countdown(event.date)}, you’re on the waitlist`
    : external ? 'Next club event' : 'You have nothing booked'
  const hours = event.end_date ? `${time(event.date)} to ${time(event.end_date)}` : time(event.date)

  return (
    <section className="hm-next" aria-labelledby="hm-next-h">
      <article className="hm-hero">
        <div className="hm-hero-stub" aria-hidden="true">
          <b>{start.getDate()}</b>
          <strong>{month(start)}</strong>
          <span>{start.toLocaleString('en', { weekday: 'long' })}</span>
        </div>
        <div className="hm-hero-main">
          <p className="hm-kicker">{kicker}</p>
          <h2 id="hm-next-h"><Link to={`/events?event=${event.id}`}>{event.title}</Link></h2>
          <p className="hm-hero-meta"><span className="sr-only">{longDate(start)}, </span>{hours}{event.location ? `, ${event.location}` : ''}</p>
          <div className="hm-hero-act">
            {registered
              ? <Link className="hm-btn hm-btn--gold" to={`/events/${event.id}/room`}>Open event room</Link>
              : <RegisterButton event={event} className="hm-btn hm-btn--gold" onError={setError} />}
          </div>
          {error && <p className="hm-hero-error" role="alert">{error}</p>}
        </div>
        {event.image_url && <img className="hm-hero-photo" src={event.image_url} alt="" />}
      </article>

      <div className="hm-tear">
        {people.length > 0 ? (
          <>
            <div className="hm-head">
              <h3>{people.length === 1 ? '1 person' : `${people.length} people`} to meet there</h3>
              <Link to={everyone}>See all {others.length} going</Link>
            </div>
            <ul className="hm-people">{people.map(s => <PersonRow key={s.id} s={s} />)}</ul>
            <p className="hm-basis">Suggestions use your interests and past events. <Link to="/profile">Change your interests</Link></p>
          </>
        ) : others.length > 0 ? (
          <>
            <h3>{others.length === 1 ? '1 person is going' : `${others.length} people are going`}</h3>
            <p className="hm-note">We don’t have anyone in particular to recommend yet.</p>
            <Link className="hm-more" to={everyone}>See who’s going</Link>
          </>
        ) : (
          <>
            <h3>Who’s going</h3>
            <p className="hm-note">
              {external ? 'This event uses Luma, so Home may not be able to show who’s going.' : 'No one else is listed yet. People appear here as they register.'}
            </p>
          </>
        )}
      </div>
    </section>
  )
}

type RowProps = { event: Event; status?: RsvpStatus; reason: { text: string; strong: boolean } | null; isNew: boolean }

export function EventRow({ event, status, reason, isNew }: RowProps) {
  const [error, setError] = useState('')
  const start = new Date(event.date)
  const registered = status === 'going' || status === 'waitlist'
  return (
    <article className="hm-event">
      <div className="hm-event-stub" aria-hidden="true"><b>{start.getDate()}</b><span>{month(start)}</span></div>
      <div className="hm-event-main">
        <h3><Link to={`/events?event=${event.id}`}>{event.title}</Link>{isNew && <span className="hm-new">New</span>}</h3>
        <p className="hm-event-meta"><span className="sr-only">{longDate(start)}, </span>{start.toLocaleString('en', { weekday: 'short' })} {time(event.date)}{event.location ? `, ${event.location}` : ''}</p>
        {reason && <p className={reason.strong ? 'hm-why' : 'hm-event-meta'}>{reason.text}</p>}
        {error && <p className="hm-error" role="alert">{error}</p>}
      </div>
      {event.image_url && <img className="hm-event-photo" src={event.image_url} alt="" loading="lazy" />}
      <div className="hm-event-act">
        {registered ? (
          <>
            <span className="hm-state hm-state--ok">{status === 'going' ? 'Going' : 'Waitlist'}</span>
            <Link className="hm-btn hm-btn--line" to={`/events/${event.id}/room`}>Event room</Link>
          </>
        ) : <RegisterButton event={event} className="hm-btn hm-btn--gold" onError={setError} />}
      </div>
    </article>
  )
}

export function MorePeople({ people, title }: { people: Suggestion[]; title: string }) {
  return (
    <ul className="hm-cards" aria-label={title}>
      {people.map(s => (
        <li key={s.id} className="hm-pcard">
          <div className="hm-pcard-top">
            <Avatar profile={s.profile} />
            <div><h3>{s.profile.full_name}</h3>{s.profile.role_category && <p>{s.profile.role_category}</p>}</div>
          </div>
          <p className="hm-why">{s.reason}</p>
          <ConnectButton personId={s.id} name={s.profile.full_name} event={s.event} />
        </li>
      ))}
    </ul>
  )
}

// Leads Home for a few days after an event you registered for.
export function FollowUp({ event, connected, others }: { event: Event; connected: Connection[]; others: Rsvp[] }) {
  const days = Math.max(1, Math.round((Date.now() - endOf(event)) / 86400000))

  return (
    <section className="hm-follow" aria-labelledby="hm-follow-h">
      <div className="hm-follow-top">
        <p className="hm-kicker">{days === 1 ? 'Just ended' : `${days} days ago`}</p>
        <h2 id="hm-follow-h">Follow up from {event.title}</h2>
        <p>{connected.length ? 'Add a note while you still remember the conversation.' : 'Connect with the people you met while it’s still fresh.'}</p>
      </div>
      <div className="hm-tear">
        {connected.length > 0 && (
          <>
            <h3>Your new connections</h3>
            <ul className="hm-people">
              {connected.map(c => (
                <li key={c.id} className="hm-person">
                  <Avatar profile={c.profile} />
                  <div className="hm-person-who">
                    <p><b>{c.profile?.full_name || 'A member'}</b></p>
                    <p>{c.notes?.trim() ? `Your note: ${c.notes.trim()}` : c.profile?.role_category || 'No note yet'}</p>
                  </div>
                  <span className="hm-pair">
                    <Link className="hm-btn hm-btn--line" to="/network">{c.notes?.trim() ? 'Edit note' : 'Add a note'}</Link>
                    <a className="hm-btn hm-btn--line" href={APP_URL} target="_blank" rel="noreferrer">Message<span className="sr-only"> in the app (opens in a new tab)</span></a>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        {others.length > 0 && (
          <>
            <h3>{connected.length ? 'Did you meet anyone else?' : 'Did you meet any of these people?'}</h3>
            <p className="hm-note">They were registered too.</p>
            <ul className="hm-people">
              {others.map(r => (
                <li key={r.clerk_user_id} className="hm-person">
                  <Avatar profile={r.profile} />
                  <div className="hm-person-who"><p><b>{r.profile!.full_name}</b></p><p>{r.profile!.role_category || 'Member'}</p></div>
                  <ConnectButton personId={r.clerk_user_id} name={r.profile!.full_name} event={event} />
                </li>
              ))}
            </ul>
          </>
        )}
        {connected.length === 0 && others.length === 0 && <p className="hm-note">No one else is listed for this event.</p>}
        <Link className="hm-more" to={`/events/${event.id}/room`}>Open the event room</Link>
      </div>
    </section>
  )
}

export function KeepInTouch({ people }: { people: Connection[] }) {
  return (
    <ul className="hm-keep">
      {people.map(c => (
        <li key={c.id} className="hm-person">
          <Avatar profile={c.profile} />
          <div className="hm-person-who">
            <p><b>{c.profile?.full_name || 'A member'}</b></p>
            <p>{c.notes?.trim() ? `Your note: ${c.notes.trim()}` : c.event_name ? `You met at ${c.event_name}` : 'In your network'}</p>
          </div>
          <a className="hm-btn hm-btn--line" href={APP_URL} target="_blank" rel="noreferrer">Message<span className="sr-only"> {c.profile?.full_name} in the app (opens in a new tab)</span></a>
        </li>
      ))}
    </ul>
  )
}

const FIRST_INTERESTS = 4

export function InterestPicker({ onDone }: { onDone: () => void }) {
  const { user } = useUser()
  const { session } = useSession()
  const { refresh } = useKlub()
  const [picked, setPicked] = useState<string[]>([])
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)

  async function save() {
    if (!user) return
    setBusy(true); setError(false)
    const db = getSupabaseClient(await session?.getToken())
    // Reading the row back catches a save the database quietly refused.
    const { data, error: failure } = await db.from('profiles').update({ industries: picked }).eq('clerk_user_id', user.id).select('clerk_user_id')
    if (failure || !data?.length) { setBusy(false); setError(true); return }
    await refresh()
  }

  return (
    <section className="hm-picker" aria-labelledby="hm-picker-h">
      <div>
        <h2 id="hm-picker-h">Who would you like to meet?</h2>
        <p>Pick a few areas. We’ll save them as interests on your profile and use them for suggestions.</p>
      </div>
      <div className="hm-chips" role="group" aria-label="Interests">
        {(all ? INTERESTS : INTERESTS.slice(0, FIRST_INTERESTS)).map(i => (
          <button key={i} type="button" className="hm-chip" aria-pressed={picked.includes(i)}
            onClick={() => setPicked(p => p.includes(i) ? p.filter(x => x !== i) : [...p, i])}>{i}</button>
        ))}
        {!all && <button type="button" className="hm-chip hm-chip--plain" onClick={() => setAll(true)}>Show all</button>}
      </div>
      <div className="hm-picker-foot">
        <button type="button" className="hm-btn hm-btn--white" disabled={busy || picked.length === 0} onClick={save}>{busy ? 'Saving…' : 'Show my suggestions'}</button>
        <button type="button" className="hm-chip hm-chip--plain" onClick={onDone}>Skip for now</button>
      </div>
      {error && <p className="hm-hero-error" role="alert">Your interests weren’t saved. Please try again.</p>}
    </section>
  )
}
