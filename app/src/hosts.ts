// Hosts come from the "host" text on each event, e.g. "The Solopreneurs Club & Denizen Eiswerk".
// Which ones a member follows is kept in this browser only for now.

import { useCallback, useEffect, useState } from 'react'
import { useUser } from '@clerk/clerk-react'
import type { Event } from './supabase'

export const hostsOf = (host?: string | null): string[] =>
  [...new Set((host || '').split(/\s+&\s+|\s+\/\s+/).map(h => h.trim()).filter(Boolean))]

export const eventsOfHost = (events: Event[], host: string) => events.filter(e => hostsOf(e.host).includes(host))

const key = (userId: string) => `mk_followed_hosts_${userId}`
const CHANGED = 'mk-followed-hosts-changed'

function read(userId: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(key(userId)) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [] } catch { return [] }
}

export function useFollowedHosts() {
  const { user } = useUser()
  const userId = user?.id || ''
  const [followed, setFollowed] = useState<string[]>(() => (userId ? read(userId) : []))

  useEffect(() => {
    setFollowed(userId ? read(userId) : [])
    const sync = () => setFollowed(userId ? read(userId) : [])
    window.addEventListener(CHANGED, sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener(CHANGED, sync); window.removeEventListener('storage', sync) }
  }, [userId])

  const toggle = useCallback((host: string) => {
    if (!userId) return
    const now = read(userId)
    const next = now.includes(host) ? now.filter(h => h !== host) : [...now, host]
    try { localStorage.setItem(key(userId), JSON.stringify(next)) } catch { /* not saved, still updates on screen */ }
    setFollowed(next)
    window.dispatchEvent(new Event(CHANGED))
  }, [userId])

  return { followed, isFollowing: (h: string) => followed.includes(h), toggle }
}
