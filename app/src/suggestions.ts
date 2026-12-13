// Home's suggestions: plain rules over data we already have (interests, event attendance, connections).
// A person is only suggested when there is a real reason to show for it.

import type { Event, Profile } from './supabase'
import type { Rsvp } from './KlubContext'

const DAY = 86400000
// How long after an event Home leads with following up.
export const FOLLOW_UP_DAYS = 3

export const endOf = (e: Event) => new Date(e.end_date || e.date).getTime()

export type Data = {
  userId: string
  myInterests: string[]
  events: Event[]
  rsvps: Rsvp[]
  connectedIds: Set<string>
  now: number
}

export type Suggestion = {
  id: string
  profile: Profile
  reason: string
  /** The event a connection request is sent from. */
  event: Event
  score: number
}

const goingTo = (d: Data, eventId: string) => d.rsvps.filter(r => r.event_id === eventId && r.status === 'going')

// Past events both of us were registered for, newest first.
function sharedPast(d: Data, personId: string): Event[] {
  return d.events
    .filter(e => {
      if (endOf(e) >= d.now) return false
      const there = goingTo(d, e.id)
      return there.some(r => r.clerk_user_id === d.userId) && there.some(r => r.clerk_user_id === personId)
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

const sharedInterests = (d: Data, p: Profile) => (p.industries || []).filter(i => i !== 'Other' && d.myInterests.includes(i))

function reasonFor(interests: string[], past: Event[]): string {
  const interestPart = interests.length === 1 ? `Shares your interest in ${interests[0]}`
    : interests.length > 1 ? `Shares ${interests.length} of your interests, including ${interests[0]}` : ''
  if (interestPart && past.length) return `${interestPart}, and was at ${past[0].title}`
  if (interestPart) return interestPart
  return past.length ? `Was at ${past[0].title} too` : ''
}

function score(interests: string[], past: Event[]) {
  return interests.length * 2 + Math.min(past.length, 3)
}

/** People registered for this event who are worth meeting. Already-connected members are left out. */
export function peopleForEvent(d: Data, event: Event, limit = 3): Suggestion[] {
  const out: Suggestion[] = []
  for (const r of goingTo(d, event.id)) {
    const id = r.clerk_user_id
    if (id === d.userId || d.connectedIds.has(id) || !r.profile?.full_name) continue
    const interests = sharedInterests(d, r.profile)
    const past = sharedPast(d, id)
    const reason = reasonFor(interests, past)
    if (reason) out.push({ id, profile: r.profile, reason, event, score: score(interests, past) })
  }
  return out.sort((a, b) => b.score - a.score || a.profile.full_name.localeCompare(b.profile.full_name)).slice(0, limit)
}

/** Who the follow-up panel offers to connect with: registered for that event, not yet in your network. */
export function notYetConnected(d: Data, event: Event, limit = 3): Rsvp[] {
  return goingTo(d, event.id)
    .filter(r => r.clerk_user_id !== d.userId && !d.connectedIds.has(r.clerk_user_id) && r.profile?.full_name)
    .slice(0, limit)
}

/** Others worth meeting, from every event we know about. `skip` holds people already shown above. */
export function morePeople(d: Data, skip: Set<string>, limit = 3): Suggestion[] {
  const best = new Map<string, Suggestion>()
  // Soonest upcoming events first, then the most recent past ones.
  const upcoming = d.events.filter(e => endOf(e) >= d.now).sort((a, b) => a.date.localeCompare(b.date))
  const past = d.events.filter(e => endOf(e) < d.now).sort((a, b) => b.date.localeCompare(a.date))
  for (const event of [...upcoming, ...past]) {
    for (const s of peopleForEvent(d, event, Infinity)) {
      if (skip.has(s.id) || best.has(s.id)) continue
      const isUpcoming = endOf(event) >= d.now
      best.set(s.id, { ...s, reason: isUpcoming ? `${s.reason}. Going to ${event.title}` : s.reason, score: s.score + (isUpcoming ? 1 : 0) })
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.profile.full_name.localeCompare(b.profile.full_name)).slice(0, limit)
}

/** Why an event might be worth it: people you know first, then people like you, then plain attendance. */
export function eventReason(d: Data, event: Event): { text: string; strong: boolean } | null {
  const others = goingTo(d, event.id).filter(r => r.clerk_user_id !== d.userId)
  if (others.length === 0) return null
  const known = others.filter(r => d.connectedIds.has(r.clerk_user_id))
  if (known.length === 1) return { text: `${known[0].profile?.full_name || 'One of your connections'}, one of your connections, is going`, strong: true }
  if (known.length > 1) return { text: `${known.length} of your connections are going`, strong: true }
  const alike = others.filter(r => r.profile && sharedInterests(d, r.profile).length > 0).length
  if (alike === 1) return { text: '1 person who shares your interests is going', strong: true }
  if (alike > 1) return { text: `${alike} people who share your interests are going`, strong: true }
  return { text: others.length === 1 ? '1 member is going' : `${others.length} members are going`, strong: false }
}

/** The most recent event you were registered for that ended within the follow-up window. */
export function justAttended(d: Data): Event | null {
  return d.events
    .filter(e => endOf(e) < d.now && d.now - endOf(e) < FOLLOW_UP_DAYS * DAY
      && goingTo(d, e.id).some(r => r.clerk_user_id === d.userId))
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null
}

/** Everyone worth meeting, best first. Upcoming events count first so "also attending" is accurate. */
export function allPeople(d: Data): Suggestion[] {
  const best = new Map<string, Suggestion>()
  const upcoming = d.events.filter(e => endOf(e) >= d.now).sort((a, b) => a.date.localeCompare(b.date))
  const past = d.events.filter(e => endOf(e) < d.now).sort((a, b) => b.date.localeCompare(a.date))
  for (const event of [...upcoming, ...past]) {
    for (const s of peopleForEvent(d, event, Infinity)) {
      if (!best.has(s.id)) best.set(s.id, s)
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.profile.full_name.localeCompare(b.profile.full_name))
}
