import { Link } from 'react-router-dom'
import { getInitials, type Event } from '../supabase'
import type { Rsvp, RsvpStatus } from '../KlubContext'
import './EventTicket.css'

export type TicketKind = 'upcoming' | 'new' | 'past'

// "Today", "Tomorrow", "In 5 days" — calendar days, not 24h blocks.
export function countdown(date: string) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const day = new Date(date); day.setHours(0, 0, 0, 0)
  const days = Math.round((day.getTime() - today.getTime()) / 86400000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days < 14) return `In ${days} days`
  return `In ${Math.round(days / 7)} weeks`
}

type Props = { event: Event; kind: TicketKind; status?: RsvpStatus; going: Rsvp[]; userId?: string }

const AVATARS = 4

export default function EventTicket({ event, kind, status, going, userId }: Props) {
  const d = new Date(event.date)
  const isPast = kind === 'past'
  const registered = status === 'going' || status === 'waitlist'
  const live = !isPast && d.getTime() <= Date.now() && !!event.end_date && new Date(event.end_date).getTime() >= Date.now()
  const time = d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })
  const others = going.filter(r => r.clerk_user_id !== userId)
  const faces = others.slice(0, AVATARS)
  const more = going.length - faces.length

  return (
    <div className="tk-wrap">
      <article className="tk">
        <div className="tk-stub" aria-hidden="true">
          <b>{d.getDate()}</b>
          <span>{d.toLocaleString('en', { month: 'short' }).toUpperCase()}</span>
          <i>{isPast ? d.getFullYear() : d.toLocaleString('en', { weekday: 'short' })}</i>
        </div>

        <div className="tk-main">
          <p className="tk-when">
            {live && <span className="tk-live">Live</span>}
            <span className="sr-only">{d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, </span>
            {time}{!isPast && !live ? ` · ${countdown(event.date)}` : ''}
          </p>
          <h3><Link to={`/events?event=${event.id}`}>{event.title}</Link></h3>
          {event.location && <p className="tk-place">{event.location}</p>}

          <div className="tk-foot">
            {isPast ? <span className="tk-pill">Attended</span>
              : status === 'going' ? <span className="tk-pill tk-pill--ok">Going</span>
              : status === 'waitlist' ? <span className="tk-pill">Waitlist</span>
              : <span className="tk-pill tk-pill--action" aria-hidden="true">Register</span>}
            {going.length > 0 && (
              <span className="tk-stack">
                {faces.map(r => (
                  <span key={r.clerk_user_id} className="tk-av" aria-hidden="true" style={{ background: r.profile?.avatar_color || 'var(--mk-yellow)' }}>
                    {getInitials(r.profile?.full_name || '')}
                  </span>
                ))}
                {more > 0 && <span className="tk-more" aria-hidden="true">{faces.length ? `+${more}` : more}</span>}
                <span className="sr-only">{going.length} {isPast ? 'went' : 'going'}</span>
              </span>
            )}
            {(registered || isPast) && <Link to={`/events/${event.id}/room`} className="tk-room">Event room</Link>}
          </div>
        </div>

        {event.image_url && <img className="tk-photo" src={event.image_url} alt="" loading="lazy" />}
      </article>
    </div>
  )
}
