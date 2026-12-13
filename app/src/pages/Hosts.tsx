import { useMemo } from 'react'
import { useKlub } from '../KlubContext'
import type { Event } from '../supabase'
import { endOf } from '../suggestions'
import { eventsOfHost, hostsOf, useFollowedHosts } from '../hosts'
import { useOpenEvent } from '../components/EventDetails'
import './Hosts.css'

const when = (e: Event) => new Date(e.date).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('')

export default function Hosts() {
  const { events, loading } = useKlub()
  const { followed, isFollowing, toggle } = useFollowedHosts()
  const open = useOpenEvent()
  const now = Date.now()

  const allHosts = useMemo(() => [...new Set(events.flatMap(e => hostsOf(e.host)))].sort((a, b) => a.localeCompare(b)), [events])
  const following = allHosts.filter(h => followed.includes(h))
  const others = allHosts.filter(h => !followed.includes(h))

  if (loading) return <div className="mkw-loading">Loading…</div>

  const upcomingOf = (h: string) => eventsOfHost(events, h).filter(e => endOf(e) >= now).sort((a, b) => a.date.localeCompare(b.date))

  return (
    <div className="mkw-main-body hs">
      <h1>Followed Hosts</h1>
      <p className="hs-sub">Follow the people and groups who run events you like, and see what they have coming up.</p>

      <section className="hs-section" aria-labelledby="hs-following-h">
        <h2 id="hs-following-h">Following{following.length > 0 && <span className="hs-count">{following.length}</span>}</h2>
        {following.length === 0 ? <p className="hs-empty">You aren’t following any hosts yet. Pick some below.</p> : (
          <ul className="hs-list">
            {following.map(h => {
              const upcoming = upcomingOf(h)
              return (
                <li key={h} className="hs-card">
                  <div className="hs-card-top">
                    <span className="hs-av" aria-hidden="true">{initials(h)}</span>
                    <div className="hs-who"><b>{h}</b><span>{upcoming.length > 0 ? `${upcoming.length} upcoming ${upcoming.length === 1 ? 'event' : 'events'}` : 'Nothing coming up right now'}</span></div>
                    <button type="button" className="hs-btn on" aria-pressed="true" onClick={() => toggle(h)}>Following</button>
                  </div>
                  {upcoming.length > 0 && (
                    <ul className="hs-events">
                      {upcoming.slice(0, 4).map(e => (
                        <li key={e.id}><button type="button" onClick={() => open(e.id)}><span>{e.title}</span><small>{when(e)}{e.location ? ` · ${e.location}` : ''}</small></button></li>
                      ))}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {others.length > 0 && (
        <section className="hs-section" aria-labelledby="hs-more-h">
          <h2 id="hs-more-h">Hosts to follow</h2>
          <ul className="hs-list hs-list--compact">
            {others.map(h => (
              <li key={h} className="hs-card hs-card--row">
                <span className="hs-av" aria-hidden="true">{initials(h)}</span>
                <div className="hs-who"><b>{h}</b><span>{eventsOfHost(events, h).length} {eventsOfHost(events, h).length === 1 ? 'event' : 'events'} so far</span></div>
                <button type="button" className={`hs-btn${isFollowing(h) ? ' on' : ''}`} aria-pressed={isFollowing(h)} onClick={() => toggle(h)}>Follow</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
