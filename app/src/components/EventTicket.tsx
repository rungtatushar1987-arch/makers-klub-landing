import { Link } from 'react-router-dom'
import { getInitials, type Event } from '../supabase'
import type { Rsvp, RsvpStatus } from '../KlubContext'
import './EventTicket.css'

export type TicketKind = 'upcoming' | 'new' | 'past'

function eventDuration(start: string, end?: string | null) {
  if (!end) return ''
  const mins = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000)
  if (mins <= 0) return ''
  if (mins < 120) return `${mins} min`
  const h = mins / 60
  return `${Number.isInteger(h) ? h : h.toFixed(1)} hrs`
}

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

type Props = { event: Event; kind: TicketKind; eyebrow: string; status?: RsvpStatus; going: Rsvp[]; userId?: string }

export default function EventTicket({ event, kind, eyebrow, status, going, userId }: Props) {
  const d = new Date(event.date)
  const isPast = kind === 'past'
  const registered = status === 'going' || status === 'waitlist'
  const time = d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })
  const duration = eventDuration(event.date, event.end_date)
  const others = going.filter(r => r.clerk_user_id !== userId)

  const goingText = isPast
    ? (others.length === 0 ? 'You went' : `You and ${others.length} ${others.length === 1 ? 'other' : 'others'} went`)
    : others.length === 0
      ? 'Just you so far'
      : status === 'going'
        ? `You and ${others.length} ${others.length === 1 ? 'other' : 'others'} are going`
        : `${going.length} going`

  return (
    <div className="tk-wrap">
      <article className="tk">
        <div className="tk-stub" aria-hidden="true">
          <b>{d.getDate()}</b>
          <span>{d.toLocaleString('en', { month: 'short' }).toUpperCase()}</span>
          <i>{isPast ? d.getFullYear() : d.toLocaleString('en', { weekday: 'short' })}</i>
        </div>

        <div className="tk-main">
          <div className="tk-top">
            <span className="tk-eyebrow">{eyebrow}</span>
            {!isPast && <span className="tk-count">{countdown(event.date)}</span>}
            {!isPast && status === 'going' && <span className="tk-badge tk-badge--ok">You're going</span>}
            {!isPast && status === 'waitlist' && <span className="tk-badge">On the waitlist</span>}
            {isPast && <span className="tk-count">Attended</span>}
          </div>
          <h3>{event.title}</h3>
          <p className="tk-meta">
            <span className="sr-only">{d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, </span>
            {[time, duration, event.location].filter(Boolean).join(' · ')}
          </p>

          {going.length > 0 && (
            <div className="tk-going">
              {others.length > 0 && (
                <div className="tk-stack" aria-hidden="true">
                  {others.slice(0, 5).map(r => (
                    <span key={r.clerk_user_id} className="tk-av" style={{ background: r.profile?.avatar_color || 'var(--mk-yellow)' }}>
                      {getInitials(r.profile?.full_name || '')}
                    </span>
                  ))}
                </div>
              )}
              <span>{goingText}</span>
            </div>
          )}

          <div className="tk-actions">
            <Link to={`/events?event=${event.id}`} className="mk-btn mk-btn-primary">
              {isPast || registered ? 'View event' : 'See details and register'}
            </Link>
            {(registered || isPast) && <Link to={`/events/${event.id}/room`} className="mk-btn tk-room-link">Open event room</Link>}
          </div>
        </div>

        {event.image_url && <div className="tk-photo"><img src={event.image_url} alt="" loading="lazy" /></div>}
      </article>
    </div>
  )
}
