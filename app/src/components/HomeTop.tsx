// Home, laid out as a single centred column: a greeting panel, four numbers, the best people to meet,
// event discovery, and a short inbox / upcoming row.

import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useKlub, type RsvpStatus } from '../KlubContext'
import type { Event } from '../supabase'
import { endOf, type Suggestion } from '../suggestions'
import { Avatar, ConnectButton } from './HomeParts'
import { useOpenEvent } from './EventDetails'
import { APP_URL } from './HomeParts'
import { type useHomeActivity } from './HomeSidebar'
import './HomeTop.css'

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}
const when = (e: Event) => new Date(e.date).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })

export function Hello({ name, people, interests }: { name: string; people: number; interests: string[] }) {
  return (
    <section className="hp-hello" aria-labelledby="hp-hello-h">
      <p className="hp-hello-hi">{greeting()}{name ? `, ${name}` : ''}</p>
      <h2 id="hp-hello-h">
        {people > 0 ? `You have ${people} ${people === 1 ? 'person' : 'people'} worth meeting` : 'Your matches will show up here'}
      </h2>
      <p className="hp-hello-sub">
        {interests.length > 0 ? `Based on your interests: ${interests.slice(0, 3).join(', ')}` : 'Add your interests to get better matches.'}
      </p>
      <div className="hp-hello-act">
        {people > 0 && <a className="hp-btn hp-btn--light" href="#hp-top-h">Review matches</a>}
        <Link className="hp-btn hp-btn--outline-on" to="/profile">Improve profile</Link>
      </div>
    </section>
  )
}

const icon = (d: ReactNode) => (
  <svg className="hp-stat-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)
const ICONS = {
  spark: icon(<><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16v4M17 18h4" /></>),
  chat: icon(<path d="M20 15a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z" />),
  people: icon(<><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.3c1.7.8 3 2.7 3 5.7" /></>),
  target: icon(<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>),
}

export function Stats({ matches, requests, connections, strength }: { matches: number; requests: number; connections: number; strength: number }) {
  const tiles = [
    { icon: ICONS.spark, value: String(matches), label: 'People worth meeting' },
    { icon: ICONS.chat, value: String(requests), label: 'Connection requests' },
    { icon: ICONS.people, value: String(connections), label: 'Connections' },
    { icon: ICONS.target, value: `${strength}%`, label: 'Profile strength' },
  ]
  return (
    <ul className="hp-stats" aria-label="Your numbers">
      {tiles.map(t => (
        <li key={t.label} className="hp-stat">
          {t.icon}
          <b>{t.value}</b>
          <span>{t.label}</span>
        </li>
      ))}
    </ul>
  )
}

export function TopPeople({ people, now }: { people: Suggestion[]; now: number }) {
  if (people.length === 0) return null
  return (
    <section className="hp-section" aria-labelledby="hp-top-h">
      <div className="hp-head"><h3 id="hp-top-h">Top people for you</h3><Link to="/network">See all</Link></div>
      <ul className="hp-people">
        {people.map(s => (
          <li key={s.id} className="hp-pcard">
            <div className="hp-pcard-who">
              <Avatar profile={s.profile} />
              <div><p className="hp-name">{s.profile.full_name}</p>{s.profile.role_category && <p className="hp-muted">{s.profile.role_category}</p>}</div>
            </div>
            <span className="hp-badge">Recommended</span>
            <p className="hp-muted">{s.reason}</p>
            <p className="hp-small">{endOf(s.event) >= now ? 'Also attending' : 'Met at'}: {s.event.title}</p>
            <ConnectButton personId={s.id} name={s.profile.full_name} event={s.event} />
          </li>
        ))}
      </ul>
    </section>
  )
}

type Tab = 'recommended' | 'registered' | 'past'
type Fit = { match: number; total: number }

export function EventDiscovery({ recommended, registered, past, statusOf, fitOf, renderPast }: {
  recommended: Event[]; registered: Event[]; past: Event[]
  statusOf: (e: Event) => RsvpStatus | undefined
  fitOf: (e: Event) => Fit
  renderPast: (e: Event) => ReactNode
}) {
  const [tab, setTab] = useState<Tab>('recommended')
  const tabs: { id: Tab; label: string; list: Event[] }[] = [
    { id: 'recommended', label: 'Recommended for you', list: recommended },
    { id: 'registered', label: `Registered (${registered.length})`, list: registered },
    { id: 'past', label: `Attended (${past.length})`, list: past },
  ]
  const current = tabs.find(t => t.id === tab)!
  const empty = tab === 'recommended' ? 'No new events right now. New dates appear here as soon as they’re announced.'
    : tab === 'registered' ? 'You aren’t registered for anything yet.' : 'Events you’ve attended will be listed here.'

  return (
    <section className="hp-section" aria-labelledby="hp-discover-h">
      <div className="hp-head"><h3 id="hp-discover-h">Event discovery</h3><a href="https://luma.com/calendar/cal-GBRc6zCvxA5bqnz" target="_blank" rel="noreferrer">Full calendar <span aria-hidden="true">→</span></a></div>
      <div className="hp-tabs" role="group" aria-label="Event lists">
        {tabs.map(t => (
          <button key={t.id} type="button" className={`hp-tab${t.id === tab ? ' is-on' : ''}`} aria-pressed={t.id === tab} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      {current.list.length === 0 ? <p className="hp-empty">{empty}</p> : (
        <ul className="hp-events">
          {current.list.map(e => tab === 'past' ? <li key={e.id} className="hp-past">{renderPast(e)}</li> : <EventCard key={e.id} event={e} status={statusOf(e)} fit={fitOf(e)} />)}
        </ul>
      )}
    </section>
  )
}

function EventCard({ event, status, fit }: { event: Event; status?: RsvpStatus; fit: Fit }) {
  const open = useOpenEvent()
  const pct = fit.total > 0 ? Math.round((fit.match / fit.total) * 100) : 0
  return (
    <li className="hp-event">
      <button type="button" className="hp-event-open" onClick={() => open(event.id)} aria-label={`${event.title}, show details`}>
        <span className="hp-event-body">
          <span className="hp-event-title">
            <span className="hp-event-name">{event.title}</span>
            {event.type && <span className="hp-badge hp-badge--line">{event.type}</span>}
            {status === 'going' && <span className="hp-badge hp-badge--ok">Going</span>}
            {status === 'waitlist' && <span className="hp-badge hp-badge--line">Waitlist</span>}
          </span>
          <span className="hp-muted hp-mt">{when(event)}{event.location ? ` · ${event.location}` : ''}</span>
          {fit.total > 0 && (
            <>
              <span className="hp-accent hp-mt">{fit.match} of {fit.total} {fit.total === 1 ? 'attendee shares' : 'attendees share'} your interests</span>
              <span className="hp-bar" role="img" aria-label={`${pct}% of attendees share your interests`}><span style={{ width: `${pct}%` }} /></span>
              <span className="hp-tiny">{pct}% interest fit</span>
            </>
          )}
        </span>
        {event.image_url && <img className="hp-event-banner" src={event.image_url} alt="" loading="lazy" />}
      </button>
    </li>
  )
}

type Activity = ReturnType<typeof useHomeActivity>

export function ProfileCard({ pct, fieldsLeft }: { pct: number; fieldsLeft: number }) {
  if (fieldsLeft === 0) return null
  return (
    <section className="hp-card" aria-labelledby="hp-profile-h">
      <h3 id="hp-profile-h">Finish your profile</h3>
      <p className="hp-line">{fieldsLeft} {fieldsLeft === 1 ? 'section' : 'sections'} left. It’s how members find you.</p>
      <div className="hp-bar hp-bar--wide" role="img" aria-label={`Profile ${pct}% complete`}><span style={{ width: `${pct}%` }} /></div>
      <p className="hp-tiny">{pct}% complete</p>
      <Link className="hp-btn hp-btn--navy hp-block" to="/profile">Improve profile</Link>
    </section>
  )
}

export function InboxCard({ activity }: { activity: Activity }) {
  const { incomingRequests, acceptRequest, declineRequest } = useKlub()
  const [busy, setBusy] = useState<string | null>(null)
  const { threads, unread, messages, messageError, nameOf, alerts } = activity
  const rows: ReactNode[] = []

  for (const r of incomingRequests) {
    const name = r.profile?.full_name || 'A member'
    rows.push(
      <li key={r.id} className="hp-row">
        <p><b>{name}</b> wants to connect{r.event_name ? ` (from ${r.event_name})` : ''}</p>
        <span className="hp-row-act">
          <button type="button" className="hp-btn hp-btn--sm hp-btn--navy" disabled={busy === r.id} aria-label={`Accept ${name}’s request`}
            onClick={async () => { setBusy(r.id); await acceptRequest(r); setBusy(null) }}>Accept</button>
          <button type="button" className="hp-btn hp-btn--sm hp-btn--line" disabled={busy === r.id} aria-label={`Decline ${name}’s request`}
            onClick={async () => { setBusy(r.id); await declineRequest(r); setBusy(null) }}>Decline</button>
        </span>
      </li>,
    )
  }
  for (const m of threads) {
    const isUnread = unread.some(u => u.sender_clerk_user_id === m.sender_clerk_user_id)
    rows.push(<li key={m.id} className="hp-row"><a href={APP_URL} target="_blank" rel="noreferrer"><b>{nameOf(m.sender_clerk_user_id)}</b>{isUnread ? ' sent you a message: ' : ': '}{m.content}</a></li>)
  }
  // "Finish your profile" has its own card.
  for (const a of alerts.filter(x => x.id !== 'profile')) rows.push(<li key={a.id} className="hp-row"><Link to={a.to}><b>{a.title}</b> · {a.detail}</Link></li>)

  return (
    <section className="hp-card" aria-labelledby="hp-inbox-h">
      <h3 id="hp-inbox-h">Inbox{incomingRequests.length + unread.length > 0 && <span className="hp-count">{incomingRequests.length + unread.length}</span>}</h3>
      {rows.length > 0 ? <ul className="hp-lines hp-lines--scroll" tabIndex={0} aria-label="Inbox items">{rows}</ul>
        : messages === null ? <p className="hp-line">Loading…</p>
        : <p className="hp-line">{messageError ? 'Couldn’t load messages. Refresh to try again.' : 'Nothing needs your attention.'}</p>}
    </section>
  )
}

export function UpcomingCard({ upcoming }: { upcoming: Event[] }) {
  const open = useOpenEvent()
  return (
    <section className="hp-card" aria-labelledby="hp-upcoming-h">
      <h3 id="hp-upcoming-h">Upcoming events</h3>
      {upcoming.length === 0 ? <p className="hp-line">You aren’t registered for anything yet.</p> : (
        <ul className="hp-lines">
          {upcoming.slice(0, 3).map(e => (
            <li key={e.id} className="hp-row"><button type="button" className="hp-link" onClick={() => open(e.id)}>{when(e)} · {e.title}</button></li>
          ))}
        </ul>
      )}
    </section>
  )
}
