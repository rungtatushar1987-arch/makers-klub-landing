import { Link } from 'react-router-dom'
import { useUser } from '@clerk/clerk-react'
import { useKlub } from '../KlubContext'
import type { Event } from '../supabase'
import EventTicket, { type TicketKind } from '../components/EventTicket'
import HomeSidebar from '../components/HomeSidebar'
import Onboarding from './Onboarding'
import './Dashboard.css'

// An event stays "newly announced" for two weeks, or until you register for it.
const NEW_FOR_DAYS = 14
const UPCOMING_LIMIT = 5
const PAST_LIMIT = 5

export default function Dashboard() {
  const { user } = useUser()
  const { events, myRsvps, allRsvps, loading, isOnboarding } = useKlub()

  if (loading) return <div className="mkw-loading">Loading…</div>

  if (isOnboarding) return (
    <div className="mkw-main-body mkw-main-body--onboarding" style={{ padding: '28px 36px 64px 40px' }}>
      <Onboarding />
    </div>
  )

  const now = new Date()
  const ended = (e: Event) => new Date(e.end_date || e.date) < now
  const future = events.filter(e => !ended(e)).sort((a, b) => a.date.localeCompare(b.date))
  const isNew = (e: Event) => !myRsvps[e.id] && !!e.created_at && now.getTime() - new Date(e.created_at).getTime() < NEW_FOR_DAYS * 86400000
  const announced = future.filter(isNew)
  const upcoming = future.filter(e => !isNew(e))
  const attended = events.filter(e => ended(e) && myRsvps[e.id] === 'going').sort((a, b) => b.date.localeCompare(a.date))

  const eyebrowFor = (e: Event, kind: TicketKind, i: number) => {
    if (kind === 'new') return 'Newly announced'
    if (kind === 'past') return 'Past event'
    const mine = myRsvps[e.id] === 'going' || myRsvps[e.id] === 'waitlist'
    if (i === 0) return mine ? 'Your next event' : 'Next event'
    return mine ? 'Your event' : 'Upcoming event'
  }

  const section = (id: string, title: string, list: Event[], kind: TicketKind, limit: number, link: string, empty: string) => (
    <section className="hm-section" aria-labelledby={id}>
      <div className="hm-head">
        <h2 id={id}>{title} {list.length > 0 && <span className="hm-n">{list.length}</span>}</h2>
        {list.length > limit && <Link to="/events">{link}</Link>}
      </div>
      {list.length === 0 ? <p className="hm-blank">{empty}</p> : list.slice(0, limit).map((e, i) => (
        <EventTicket key={e.id} event={e} kind={kind} eyebrow={eyebrowFor(e, kind, i)} status={myRsvps[e.id]} userId={user?.id}
          going={allRsvps.filter(r => r.event_id === e.id && r.status === 'going')} />
      ))}
    </section>
  )

  return (
    <div className="mkw-main-body hm">
      <h1 className="sr-only">Home</h1>
      <div className="hm-feed">
        {section('hm-upcoming', 'Upcoming', upcoming, 'upcoming', UPCOMING_LIMIT, 'See all upcoming',
          announced.length ? 'Nothing else coming up. See the newly announced events below.' : 'No upcoming events yet. New dates appear here as soon as they’re announced.')}
        {announced.length > 0 && section('hm-new', 'Newly announced', announced, 'new', UPCOMING_LIMIT, 'See all new events', '')}
        {section('hm-past', 'Past events you attended', attended, 'past', PAST_LIMIT, 'See all past events', 'Events you attend will be kept here.')}
      </div>
      <HomeSidebar />
    </div>
  )
}
