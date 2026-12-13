import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useUser, useSession } from '@clerk/clerk-react'
import { useKlub } from '../KlubContext'
import { getSupabaseClient, getInitials, calcProfileProgress, type Profile } from '../supabase'
import { sampleOn } from '../sampleFlag'
import { countdown } from './EventTicket'
import { APP_URL } from './HomeParts'

type Message = { id: string; sender_clerk_user_id: string; content: string; created_at: string; read_at: string | null }
type RoomPost = { id: string; event_id: string; clerk_user_id: string; kind: 'question' | 'intro' | 'link' | 'reply'; created_at: string }
type Item = { id: string; to: string; title: string; detail: string; at?: string }

const POST_VERB: Record<RoomPost['kind'], string> = { question: 'asked a question', intro: 'introduced themselves', link: 'shared a link', reply: 'replied' }
const DAY = 86400000
const LIMIT = 4

function ago(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const h = Math.round(mins / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  if (d < 14) return `${d} d ago`
  return new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short' })
}

export function useHomeActivity() {
  const { user } = useUser()
  const { session } = useSession()
  const { events, myRsvps, connections, profile } = useKlub()

  const [messages, setMessages] = useState<Message[] | null>(null)
  const [messageError, setMessageError] = useState(false)
  const [posts, setPosts] = useState<RoomPost[]>([])
  const [people, setPeople] = useState<Map<string, Profile>>(new Map())

  // Event rooms worth hearing from: ones you're registered for that are upcoming or ended in the last week
  const roomIds = events
    .filter(e => (myRsvps[e.id] === 'going' || myRsvps[e.id] === 'waitlist') && new Date(e.end_date || e.date).getTime() > Date.now() - 7 * DAY)
    .map(e => e.id)
  const roomKey = roomIds.join(',')

  useEffect(() => {
    if (!user || !session) return
    let stale = false
    // Local development only: made-up messages and room posts.
    if (import.meta.env.DEV && sampleOn()) {
      import('../sampleData').then(({ sampleData }) => {
        if (stale) return
        const d = sampleData({ id: user.id, name: '' })
        setPeople(new Map(d.people.map(p => [p.clerk_user_id, p])))
        setMessages(d.messages); setPosts(d.posts); setMessageError(false)
      })
      return () => { stale = true }
    }
    async function load() {
      const db = getSupabaseClient(await session!.getToken())
      const [msg, room] = await Promise.all([
        db.from('messages').select('id, sender_clerk_user_id, content, created_at, read_at')
          .eq('receiver_clerk_user_id', user!.id).order('created_at', { ascending: false }).limit(30),
        roomKey
          ? db.from('event_posts').select('id, event_id, clerk_user_id, kind, created_at')
              .in('event_id', roomKey.split(',')).neq('clerk_user_id', user!.id).order('created_at', { ascending: false }).limit(LIMIT)
          : Promise.resolve({ data: [], error: null }),
      ])
      const msgRows = (msg.data || []) as Message[]
      const postRows = (room.data || []) as RoomPost[]
      const ids = [...new Set([...msgRows.map(m => m.sender_clerk_user_id), ...postRows.map(p => p.clerk_user_id)])]
      const { data: profiles } = ids.length ? await db.from('profile_directory').select('*').in('clerk_user_id', ids) : { data: [] }
      if (stale) return
      setPeople(new Map(((profiles || []) as Profile[]).map(p => [p.clerk_user_id, p])))
      setMessageError(!!msg.error)
      setMessages(msgRows)
      setPosts(postRows)
    }
    load()
    return () => { stale = true }
  }, [user?.id, session, roomKey])

  const nameOf = (id: string) => people.get(id)?.full_name || 'A member'

  // ── Alerts: things waiting on you ──
  const alerts: Item[] = []
  const progress = calcProfileProgress(profile)
  if (!progress.isComplete) {
    alerts.push({ id: 'profile', to: '/profile', title: 'Finish your profile', detail: `${progress.fieldsLeft} ${progress.fieldsLeft === 1 ? 'section' : 'sections'} left. It's how members find you.` })
  }
  for (const e of events) {
    const soon = new Date(e.end_date || e.date).getTime() >= Date.now() && new Date(e.date).getTime() - Date.now() < 2 * DAY
    if (soon && myRsvps[e.id] === 'going') alerts.push({ id: `soon-${e.id}`, to: `/events?event=${e.id}`, title: `${countdown(e.date)}: ${e.title}`, detail: e.location || "You're going" })
  }
  const followUps = connections.filter(c => c.remind_followup)
  for (const c of followUps.slice(0, 3)) {
    alerts.push({ id: `follow-${c.id}`, to: '/network', title: `Follow up with ${c.profile?.full_name || 'a member'}`, detail: c.notes?.trim() || (c.event_name ? `Met at ${c.event_name}` : 'No note yet') })
  }
  if (followUps.length > 3) alerts.push({ id: 'follow-more', to: '/network', title: `${followUps.length - 3} more to follow up`, detail: 'See your network' })

  // ── Messages: newest per sender ──
  const threads = (messages || []).filter((m, i, all) => all.findIndex(x => x.sender_clerk_user_id === m.sender_clerk_user_id) === i)
  const unread = (messages || []).filter(m => !m.read_at)

  // ── Notifications: what happened recently ──
  const notes: Item[] = [
    ...posts.map(p => ({
      id: p.id, to: `/events/${p.event_id}/room`, at: p.created_at,
      title: `${nameOf(p.clerk_user_id)} ${POST_VERB[p.kind]}`, detail: events.find(e => e.id === p.event_id)?.title || 'Event room',
    })),
    ...connections.filter(c => Date.now() - new Date(c.created_at).getTime() < 14 * DAY).map(c => ({
      id: c.id, to: '/network', at: c.created_at,
      title: `You're connected with ${c.profile?.full_name || 'a member'}`, detail: c.event_name || 'Network',
    })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, LIMIT)

  return { alerts, threads, unread, notes, messages, messageError, people, nameOf }
}

type Activity = ReturnType<typeof useHomeActivity>

const REQUESTS_SHOWN = 3

// Things that need you: connection requests you can answer here, then reminders.
export function WaitingCard({ activity }: { activity: Activity }) {
  const { incomingRequests, acceptRequest, declineRequest } = useKlub()
  const [busy, setBusy] = useState<string | null>(null)
  const { alerts } = activity
  const count = incomingRequests.length + alerts.length

  async function answer(id: string, action: () => Promise<void>) {
    setBusy(id)
    await action()
    setBusy(null)
  }

  return (
    <section className="hm-card hm-waiting" id="hm-waiting" aria-labelledby="hm-waiting-h">
      <div className="hm-head">
        <h2 id="hm-waiting-h">Waiting for you {count > 0 && <span className="hm-n">{count}</span>}</h2>
      </div>
      {count === 0 && <p className="hm-empty">Nothing needs your attention.</p>}
      {incomingRequests.slice(0, REQUESTS_SHOWN).map(r => {
        const name = r.profile?.full_name || 'A member'
        return (
          <div key={r.id} className="hm-request">
            <p><b>{name} wants to connect</b>{r.event_name && <span>From {r.event_name}</span>}</p>
            <div className="hm-pair">
              <button type="button" className="hm-btn hm-btn--navy" disabled={busy === r.id} aria-label={`Accept ${name}’s request`} onClick={() => answer(r.id, () => acceptRequest(r))}>Accept</button>
              <button type="button" className="hm-btn hm-btn--quiet" disabled={busy === r.id} aria-label={`Decline ${name}’s request`} onClick={() => answer(r.id, () => declineRequest(r))}>Decline</button>
            </div>
          </div>
        )
      })}
      {incomingRequests.length > REQUESTS_SHOWN && <Link className="hm-more" to="/network">See {incomingRequests.length - REQUESTS_SHOWN} more requests</Link>}
      {alerts.length > 0 && (
        <ul className="hm-list">
          {alerts.map(a => (
            <li key={a.id}>
              <Link to={a.to} className="hm-item">
                <span className="hm-dot" aria-hidden="true" />
                <span className="hm-item-main"><b>{a.title}</b><span>{a.detail}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function MessagesCard({ activity }: { activity: Activity }) {
  const { threads, unread, messages, messageError, people, nameOf } = activity
  return (
    <section className="hm-card hm-messages">
      <div className="hm-head">
        <h2>Messages {unread.length > 0 && <span className="hm-n">{unread.length}</span>}</h2>
        <a href={APP_URL} target="_blank" rel="noreferrer">Reply in app</a>
      </div>
      {messages === null ? <p className="hm-empty">Loading…</p>
        : messageError ? <p className="hm-empty">Couldn't load messages. Refresh to try again.</p>
        : threads.length === 0 ? <p className="hm-empty">No messages yet.</p> : (
        <ul className="hm-list">
          {threads.slice(0, LIMIT).map(m => (
            <li key={m.id}>
              <a href={APP_URL} target="_blank" rel="noreferrer" className={`hm-item${unread.some(u => u.sender_clerk_user_id === m.sender_clerk_user_id) ? ' is-unread' : ''}`}>
                <span className="hm-av" style={{ background: people.get(m.sender_clerk_user_id)?.avatar_color || 'var(--mk-yellow)' }} aria-hidden="true">
                  {getInitials(people.get(m.sender_clerk_user_id)?.full_name || '')}
                </span>
                <span className="hm-item-main"><b>{nameOf(m.sender_clerk_user_id)}</b><span>{m.content}</span></span>
                <time dateTime={m.created_at}>{ago(m.created_at)}</time>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function NotificationsCard({ activity }: { activity: Activity }) {
  const { notes } = activity
  return (
    <section className="hm-card hm-rooms">
      <div className="hm-head"><h2>Notifications</h2></div>
      {notes.length === 0 ? <p className="hm-empty">Nothing new right now.</p> : (
        <ul className="hm-list">
          {notes.map(n => (
            <li key={n.id}>
              <Link to={n.to} className="hm-item">
                <span className="hm-item-main"><b>{n.title}</b><span>{n.detail}</span></span>
                <time dateTime={n.at}>{ago(n.at!)}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
