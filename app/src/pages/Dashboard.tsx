import { useUser } from '@clerk/clerk-react'
import { useKlub } from '../KlubContext'
import type { Event } from '../supabase'
import EventTicket from '../components/EventTicket'
import { useHomeActivity } from '../components/HomeSidebar'
import { FollowUp, otherId } from '../components/HomeParts'
import { EventDiscovery, Hello, InboxCard, ProfileCard, Stats, TopPeople, UpcomingCard } from '../components/HomeTop'
import { allPeople, endOf, justAttended, notYetConnected, type Data } from '../suggestions'
import { calcProfileProgress } from '../supabase'
import AboutYouPrompt from '../components/AboutYouPrompt'
import './Dashboard.css'

const TOP_LIMIT = 3
const FOLLOW_UP_LIMIT = 3

export default function Dashboard() {
  const { user } = useUser()
  const { events, myRsvps, allRsvps, connections, incomingRequests, profile, loading } = useKlub()
  const activity = useHomeActivity()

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
  const recommended = future.filter(e => !registered(e))
  const booked = future.filter(registered)
  const attended = events
    .filter(e => endOf(e) < now && myRsvps[e.id] === 'going')
    .sort((a, b) => b.date.localeCompare(a.date))

  const recent = justAttended(data)
  // After an event, the follow-up panel leads.
  const metThere = recent ? connections.filter(c => c.event_name === recent.title).slice(0, FOLLOW_UP_LIMIT) : []
  const alsoThere = recent ? notYetConnected(data, recent, FOLLOW_UP_LIMIT) : []
  const everyone = allPeople(data)
  const progress = calcProfileProgress(profile)
  const firstName = user?.firstName || profile?.full_name?.split(' ')[0] || ''

  // How many people going to an event share your interests.
  const fitOf = (e: Event) => {
    const others = goingTo(e).filter(r => r.clerk_user_id !== userId)
    return { total: others.length, match: others.filter(r => r.profile && (r.profile.industries || []).some(i => i !== 'Other' && data.myInterests.includes(i))).length }
  }

  return (
    <div className="mkw-main-body hm">
      <h1 className="sr-only">Home</h1>
      <div className="hm-main">
        <AboutYouPrompt />
        {recent && <FollowUp event={recent} connected={metThere} others={alsoThere} />}

        <Hello name={firstName} people={everyone.length} interests={(profile?.industries || []).filter(i => i !== 'Other')} />
        <Stats matches={everyone.length} requests={incomingRequests.length} connections={connections.length} strength={progress.pct} />
        <TopPeople people={everyone.slice(0, TOP_LIMIT)} now={now} />
        <EventDiscovery
          recommended={recommended} registered={booked} past={attended}
          statusOf={e => myRsvps[e.id]} fitOf={fitOf}
          renderPast={e => <EventTicket event={e} kind="past" status={myRsvps[e.id]} userId={userId} going={goingTo(e)} />}
        />
      </div>

      <aside className="hm-aside" aria-label="Your profile, inbox and upcoming events">
        <ProfileCard pct={progress.pct} fieldsLeft={progress.fieldsLeft} />
        <InboxCard activity={activity} />
        <UpcomingCard upcoming={booked} />
      </aside>
    </div>
  )
}
