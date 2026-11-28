import { useState } from 'react'
import { useUser } from '@clerk/clerk-react'
import { useKlub } from '../KlubContext'
import { getInitials, type Event } from '../supabase'

const SHOWN = 5

// Who else is at this event, and where you stand with each of them.
export default function RoomPeople({ event, ended }: { event: Event; ended: boolean }) {
  const { user } = useUser()
  const { allRsvps, connections, incomingRequests, outgoingRequests, sendRequest, acceptRequest } = useKlub()
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  const others = allRsvps.filter(r => r.event_id === event.id && r.status === 'going' && r.clerk_user_id !== user?.id)
  const shown = expanded ? others : others.slice(0, SHOWN)

  const connected = new Set(connections.map(c => c.direction === 'incoming' ? c.clerk_user_id : c.connected_clerk_user_id))
  const sent = new Set(outgoingRequests.map(c => c.connected_clerk_user_id))
  const received = new Map(incomingRequests.map(c => [c.clerk_user_id, c]))

  async function run(id: string, action: () => Promise<unknown>) {
    setBusy(id); setFailed(null)
    if (await action() === false) setFailed(id)
    setBusy(null)
  }

  return (
    <section className="room-card" aria-labelledby="room-people-h">
      <h2 id="room-people-h">{ended ? 'Who went' : 'Who’s going'}{others.length > 0 ? ` · ${others.length}` : ''}</h2>
      {others.length === 0 ? <p>{ended ? 'No other members are listed for this event.' : 'No one else yet. People appear here as they register.'}</p> : (
        <ul className="room-people">
          {shown.map(r => {
            const id = r.clerk_user_id
            const name = r.profile?.full_name || 'Member'
            const request = received.get(id)
            return (
              <li key={id}>
                <div className="room-person">
                  <span className="room-av" style={{ background: r.profile?.avatar_color || 'var(--mk-yellow)' }} aria-hidden="true">{getInitials(r.profile?.full_name)}</span>
                  <span className="room-person-who"><b>{name}</b><span>{r.profile?.role_category || 'Member'}</span></span>
                  {connected.has(id) ? <span className="mkw-chip-tag green">Connected</span>
                    : sent.has(id) ? <span className="mkw-chip-tag">Request sent</span>
                    : request ? (
                      <button type="button" className="mkw-row-action primary" disabled={busy === id} aria-label={`Accept ${name}’s connection request`} onClick={() => run(id, () => acceptRequest(request))}>
                        {busy === id ? 'Accepting…' : 'Accept'}
                      </button>
                    ) : (
                      <button type="button" className="mkw-row-action" disabled={busy === id} aria-label={`Connect with ${name}`} onClick={() => run(id, () => sendRequest(id, event))}>
                        {busy === id ? 'Sending…' : 'Connect'}
                      </button>
                    )}
                </div>
                {failed === id && <p className="room-error" role="alert">Couldn’t send that request. You may have sent one before.</p>}
              </li>
            )
          })}
        </ul>
      )}
      {others.length > SHOWN && (
        <button type="button" className="room-act" aria-expanded={expanded} onClick={() => setExpanded(x => !x)}>
          {expanded ? 'Show fewer' : `Show all ${others.length}`}
        </button>
      )}
    </section>
  )
}
