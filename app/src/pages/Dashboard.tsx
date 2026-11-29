import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useUser } from '@clerk/clerk-react'
import { useKlub } from '../KlubContext'
import type { Event } from '../supabase'
import EventTicket from '../components/EventTicket'
import { MessagesCard, NotificationsCard, WaitingCard, useHomeActivity } from '../components/HomeSidebar'
import { EventRow, FollowUp, InterestPicker, KeepInTouch, MorePeople, NextEvent, otherId } from '../components/HomeParts'
import { endOf, eventReason, justAttended, morePeople, notYetConnected, peopleForEvent, type Data } from '../suggestions'
import './Dashboard.css'

// An event is marked "New" for two weeks, or until you register for it.
const NEW_FOR_DAYS = 14
const EVENTS_LIMIT = 4
const PAST_LIMIT = 3
const KEEP_LIMIT = 2
const FOLLOW_UP_LIMIT = 3
const SKIP_KEY = 'mk_home_skip_interests'

function skippedBefore() {
  try { return sessionStorage.getItem(SKIP_KEY) === '1' } catch { return false }
}

export default function Dashboard() {
  const { user } = useUser()
  const { events, myRsvps, allRsvps, connections, profile, loading } = useKlub()
  const activity = useHomeActivity()
  const [skipped, setSkipped] = useState(skippedBefore)

  if (loading) return <div className="mkw-loading">Loading…</div>

  const userId = user?.id || ''
  const now = Date.now()
  const data: Data = {
    userId, now, events, rsvps: allRsvps,
    myInterests: profile?.industries || [],
    connectedIds: new Set(connections.map(otherId)),
  }
  const registered = (e: Event) => myRsvps[e.id] === 'going' || myRsvps[e.id] === 'waitlist'
  const goingTo = (e: Event) => allRsvps.filter(r => r.event_id === e.id && r.status === 'going')

  const future = events.filter(e => endOf(e) >= now).sort((a, b) => a.date.localeCompare(b.date))
  // Lead with the next event you're registered for; otherwise the next one coming up.
  const next = future.find(registered) || future[0]
  const rest = future.filter(e => e.id !== next?.id).slice(0, EVENTS_LIMIT)
  const isNew = (e: Event) => !myRsvps[e.id] && !!e.created_at && now - new Date(e.created_at).getTime() < NEW_FOR_DAYS * 86400000

  const recent = justAttended(data)
  const suggested = next ? peopleForEvent(data, next) : []
  // After an event, the follow-up panel leads. Nobody it shows is repeated further down.
  const metThere = recent ? connections.filter(c => c.event_name === recent.title).slice(0, FOLLOW_UP_LIMIT) : []
  const alsoThere = recent ? notYetConnected(data, recent, FOLLOW_UP_LIMIT) : []
  const more = morePeople(data, new Set([...suggested.map(s => s.id), ...alsoThere.map(r => r.clerk_user_id)]))
  const attended = events
    .filter(e => endOf(e) < now && myRsvps[e.id] === 'going')
    .sort((a, b) => b.date.localeCompare(a.date))
  const keep = connections.filter(c => !metThere.some(m => m.id === c.id))
    .sort((a, b) => Number(!!b.notes?.trim()) - Number(!!a.notes?.trim()) || b.created_at.localeCompare(a.created_at))
    .slice(0, KEEP_LIMIT)

  const showPicker = !!profile && !profile.industries?.length && !skipped
  function skip() {
    try { sessionStorage.setItem(SKIP_KEY, '1') } catch { /* skipping still works for this visit */ }
    setSkipped(true)
  }

  return (
    <div className="mkw-main-body hm">
      <h1 className="sr-only">Home</h1>
      <WaitingStrip unread={activity.unread.length} />

      <div className="hm-feed">
        {showPicker && <InterestPicker onDone={skip} />}
        {recent && <FollowUp event={recent} connected={metThere} others={alsoThere} />}

        {next ? (
          <NextEvent event={next} status={myRsvps[next.id]} going={goingTo(next)} people={suggested} userId={userId} />
        ) : (
          <p className="hm-blank">No upcoming events yet. New dates appear here as soon as they’re announced.</p>
        )}

        {rest.length > 0 && (
          <section className="hm-section hm-more-events" aria-labelledby="hm-events-h">
            <div className="hm-head"><h2 id="hm-events-h">More events</h2><Link to="/events">All events</Link></div>
            {rest.map(e => <EventRow key={e.id} event={e} status={myRsvps[e.id]} reason={eventReason(data, e)} isNew={isNew(e)} />)}
          </section>
        )}

        {more.length > 0 && (
          <section className="hm-section hm-people-more" aria-labelledby="hm-people-h">
            <div className="hm-head"><h2 id="hm-people-h">More people you could meet</h2></div>
            <MorePeople people={more} title="Suggested members" />
          </section>
        )}

        {keep.length > 0 && (
          <section className="hm-section hm-keep-section" aria-labelledby="hm-keep-h">
            <div className="hm-head"><h2 id="hm-keep-h">Keep in touch</h2><Link to="/network">Your network</Link></div>
            <KeepInTouch people={keep} />
          </section>
        )}

        {attended.length > 0 && (
          <section className="hm-section hm-past-section" aria-labelledby="hm-past-h">
            <div className="hm-head">
              <h2 id="hm-past-h">Past events you attended</h2>
              {attended.length > PAST_LIMIT && <Link to="/events">See all past events</Link>}
            </div>
            {attended.slice(0, PAST_LIMIT).map(e => (
              <EventTicket key={e.id} event={e} kind="past" status={myRsvps[e.id]} userId={userId} going={goingTo(e)} />
            ))}
          </section>
        )}
      </div>

      <aside className="hm-side" aria-label="Waiting for you, messages and notifications">
        <WaitingCard activity={activity} />
        <MessagesCard activity={activity} />
        <NotificationsCard activity={activity} />
      </aside>
    </div>
  )
}

// On narrow screens the "Waiting for you" card sits further down, so this points to it from the top.
function WaitingStrip({ unread }: { unread: number }) {
  const { incomingRequests } = useKlub()
  const parts = [
    incomingRequests.length > 0 && `${incomingRequests.length} ${incomingRequests.length === 1 ? 'request' : 'requests'}`,
    unread > 0 && `${unread} ${unread === 1 ? 'message' : 'messages'}`,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return (
    <a className="hm-strip" href="#hm-waiting">
      <span><b>Waiting:</b> {parts.join(', ')}</span><span className="hm-strip-go">View</span>
    </a>
  )
}
