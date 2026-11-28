import { Link } from 'react-router-dom'
import type { Event } from '../supabase'
import type { RsvpStatus } from '../KlubContext'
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

export default function EventTicket({ event, kind, status, going }: { event: Event; kind: TicketKind; status?: RsvpStatus; going: number }) {
  const d = new Date(event.date)
  const isPast = kind === 'past'
  const registered = status === 'going' || status === 'waitlist'
  const time = d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })
  const duration = eventDuration(event.date, event.end_date)
  const meta = [time, isPast ? '' : duration, event.location].filter(Boolean).join(' · ')

  return (
    <article className={`tk tk--${kind}`}>
      <div className="tk-stub" aria-hidden="true">
        <b>{d.getDate()}</b>
        <span>{d.toLocaleString('en', { month: 'short' }).toUpperCase()}</span>
        <i>{isPast ? d.getFullYear() : d.toLocaleString('en', { weekday: 'short' })}</i>
      </div>

      <div className="tk-body">
        <div className="tk-info">
          <div className="tk-tags">
            {kind === 'new' && <span className="tk-badge tk-badge--new">New</span>}
            {!isPast && <span className="tk-badge">{countdown(event.date)}</span>}
            {!isPast && status === 'going' && <span className="tk-badge tk-badge--ok">You're going</span>}
            {!isPast && status === 'waitlist' && <span className="tk-badge tk-badge--wait">On the waitlist</span>}
            {isPast && <span className="tk-badge">Attended</span>}
          </div>
          <h3>{event.title}</h3>
          <p className="tk-meta">
            <span className="sr-only">{d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, </span>
            {meta}
          </p>
          {going > 0 && <p className="tk-going">{going} {isPast ? `${going === 1 ? 'member' : 'members'} went` : 'going'}</p>}
        </div>

        <div className="tk-actions">
          <Link to={`/events?event=${event.id}`} className={`mk-btn mk-btn-sm ${!isPast && !registered ? 'mk-btn-primary' : 'mk-btn-ghost'}`}>
            {isPast || registered ? 'View event' : 'Register'}
          </Link>
          {(registered || isPast) && <Link to={`/events/${event.id}/room`} className="tk-room">Event room</Link>}
        </div>
      </div>
    </article>
  )
}
