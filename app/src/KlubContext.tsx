import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { useUser, useSession } from '@clerk/clerk-react'
import { sampleOn } from './sampleFlag'
import { getSupabaseClient, acceptConnection, declineConnection, type Event, type Profile, type Connection, AVATAR_COLORS, MK_ADMIN_USER_IDS } from './supabase'

type KlubContextType = {
  connections: Connection[]           // accepted only (both directions)
  incomingRequests: Connection[]      // pending incoming — shown as Accept/Deny
  outgoingRequests: Connection[]      // sent by this user, not yet answered
  events: Event[]
  rsvpd: Set<string>                  // events the user is going to (confirmed spot)
  myRsvps: Record<string, RsvpStatus> // event_id -> going | waitlist | interested
  allRsvps: Rsvp[]
  allProfiles: Profile[]              // everyone with a registration, plus organisers and this user
  profile: Profile | null
  loading: boolean
  registerForEvent: (event: Event) => Promise<RsvpStatus | null>
  cancelRegistration: (event: Event) => Promise<boolean>
  updateConnection: (id: string, patch: Partial<Connection>) => void
  saveConnection: (conn: Connection) => Promise<void>
  clearTag: (conn: Connection, tag: string) => Promise<void>
  addConnection: (conn: Connection) => void
  sendRequest: (toUserId: string, event: Event) => Promise<boolean>
  acceptRequest: (conn: Connection) => Promise<void>
  declineRequest: (conn: Connection) => Promise<void>
  refresh: () => Promise<void>
}

export type RsvpStatus = 'going' | 'waitlist' | 'interested'
export type Rsvp = { clerk_user_id: string; event_id: string; status: RsvpStatus; created_at: string; profile?: Profile }

// Names and faces for attendee lists and room posts. Public-facing columns only.
const PUBLIC_PROFILE_COLUMNS = 'id, clerk_user_id, full_name, bio, role_category, avatar_color, slug, linkedin_url, instagram_url, website_url, industries'
const ID_BATCH = 100

async function fetchProfiles(db: ReturnType<typeof getSupabaseClient>, ids: string[]): Promise<Profile[]> {
  const unique = [...new Set(ids)]
  const batches = []
  for (let i = 0; i < unique.length; i += ID_BATCH) {
    batches.push(db.from('profile_directory').select(PUBLIC_PROFILE_COLUMNS).in('clerk_user_id', unique.slice(i, i + ID_BATCH)))
  }
  const results = await Promise.all(batches)
  return results.flatMap(r => (r.data || []) as unknown as Profile[])
}

const KlubContext = createContext<KlubContextType | null>(null)

export function KlubProvider({ children }: { children: React.ReactNode }) {
  const { user } = useUser()
  const { session } = useSession()
  const [connections, setConnections] = useState<Connection[]>([])
  const [incomingRequests, setIncomingRequests] = useState<Connection[]>([])
  const [outgoingRequests, setOutgoingRequests] = useState<Connection[]>([])
  const [events, setEvents] = useState<Event[]>([])
  const [allRsvps, setAllRsvps] = useState<Rsvp[]>([])
  const [allProfiles, setAllProfiles] = useState<Profile[]>([])
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!user || !session) { setLoading(false); return }

    // Local development only: made-up data, nothing read from or written to the database.
    if (import.meta.env.DEV && sampleOn()) {
      const { sampleData } = await import('./sampleData')
      const d = sampleData({ id: user.id, name: [user.firstName, user.lastName].filter(Boolean).join(' ') })
      setProfile(d.profile); setEvents(d.events); setAllRsvps(d.allRsvps); setAllProfiles(d.allProfiles)
      setConnections(d.connections); setIncomingRequests(d.incoming); setOutgoingRequests([])
      setLoading(false)
      return
    }

    const token = await session.getToken()
    const db = getSupabaseClient(token)

    // Ensure a profile row exists for this user
    const { data: existingProfile } = await db
      .from('profiles')
      .select('*')
      .eq('clerk_user_id', user.id)
      .maybeSingle()

    let ownProfile = existingProfile as Profile | null

    if (!ownProfile) {
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.emailAddresses[0]?.emailAddress || ''
      const slug = fullName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + user.id.slice(-6)
      const { data: inserted } = await db.from('profiles').insert({
        clerk_user_id: user.id,
        full_name: fullName,
        bio: '',
        role_category: '',
        avatar_color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
        slug,
        linkedin_url: '',
        instagram_url: '',
        website_url: '',
        notify_email: true,
      }).select().single()
      ownProfile = inserted as Profile | null
    }

    setProfile(ownProfile)

    // Link this member's past Luma attendance to their account (matched server-side on the
    // verified email in the session token). Returns null until that claim is configured.
    try {
      const claimKey = `mk_luma_claim_${user.id}`
      if (!sessionStorage.getItem(claimKey)) {
        const { data: claimed } = await db.rpc('claim_luma_attendance')
        if (claimed !== null && claimed !== undefined) sessionStorage.setItem(claimKey, '1')
      }
    } catch { /* attendance linking is best-effort */ }

    const [
      { data: outgoingData },
      { data: incomingData },
      { data: eventsData },
      { data: allRsvpData },
    ] = await Promise.all([
      // Outgoing: rows where this user is the scanner, not declined
      db.from('connections').select('*').eq('clerk_user_id', user.id).neq('status', 'declined').order('created_at', { ascending: false }),
      // Incoming: rows where this user is the target, not declined
      db.from('connections').select('*').eq('connected_clerk_user_id', user.id).neq('status', 'declined').order('created_at', { ascending: false }),
      db.from('events').select('*').order('date'),
      db.from('event_rsvps').select('clerk_user_id, event_id, status, created_at').order('created_at', { ascending: true }),
    ])

    if (eventsData) setEvents(eventsData)
    if (allRsvpData) {
      const people = await fetchProfiles(db, [...allRsvpData.map((r: any) => r.clerk_user_id), ...MK_ADMIN_USER_IDS, user.id])
      const byId = new Map(people.map(p => [p.clerk_user_id, p]))
      setAllProfiles(people)
      setAllRsvps(allRsvpData.map((r: any) => ({ ...r, profile: byId.get(r.clerk_user_id) })))
    }

    // Build a combined profile map for both directions
    const allConnRows = [...(outgoingData || []), ...(incomingData || [])]
    const otherIds = allConnRows.map((c: any) =>
      outgoingData?.includes(c) ? c.connected_clerk_user_id : c.clerk_user_id
    )
    const uniqueIds = [...new Set(otherIds)]
    let profileMap = new Map<string, Profile>()
    if (uniqueIds.length > 0) {
      const { data: profilesData } = await db.from('profile_directory').select('*').in('clerk_user_id', uniqueIds)
      profileMap = new Map((profilesData || []).map((p: Profile) => [p.clerk_user_id, p]))
    }

    const outgoingRows: Connection[] = (outgoingData || []).map((c: any) => ({
      ...c,
      action_tags: c.action_tags || [],
      remind_followup: c.remind_followup || false,
      status: c.status || 'accepted',
      direction: 'outgoing' as const,
      profile: profileMap.get(c.connected_clerk_user_id),
    }))

    const incomingRows: Connection[] = (incomingData || []).map((c: any) => ({
      ...c,
      action_tags: c.action_tags || [],
      remind_followup: c.remind_followup || false,
      status: c.status || 'accepted',
      direction: 'incoming' as const,
      profile: profileMap.get(c.clerk_user_id),
    }))

    // Accepted connections from both directions
    const accepted = [
      ...outgoingRows.filter(c => c.status === 'accepted'),
      ...incomingRows.filter(c => c.status === 'accepted'),
    ]
    // Incoming pending only — these need Accept/Deny
    const pendingIncoming = incomingRows.filter(c => c.status === 'pending')

    setConnections(accepted)
    setIncomingRequests(pendingIncoming)
    setOutgoingRequests(outgoingRows.filter(c => c.status === 'pending'))
    setLoading(false)
  }, [user, session])

  // Lightweight connections-only refresh — used for polling and visibility events
  const refreshConnections = useCallback(async () => {
    if (!user || !session || (import.meta.env.DEV && sampleOn())) return
    const token = await session.getToken()
    const db = getSupabaseClient(token)
    const [{ data: outgoingData }, { data: incomingData }] = await Promise.all([
      db.from('connections').select('*').eq('clerk_user_id', user.id).neq('status', 'declined').order('created_at', { ascending: false }),
      db.from('connections').select('*').eq('connected_clerk_user_id', user.id).neq('status', 'declined').order('created_at', { ascending: false }),
    ])
    const allRows = [...(outgoingData || []), ...(incomingData || [])]
    const uniqueIds = [...new Set(allRows.map((c: any) =>
      outgoingData?.find((o: any) => o.id === c.id) ? c.connected_clerk_user_id : c.clerk_user_id
    ))]
    let profileMap = new Map<string, Profile>()
    if (uniqueIds.length > 0) {
      const { data: profilesData } = await db.from('profile_directory').select('*').in('clerk_user_id', uniqueIds)
      profileMap = new Map((profilesData || []).map((p: Profile) => [p.clerk_user_id, p]))
    }
    const outgoingRows: Connection[] = (outgoingData || []).map((c: any) => ({
      ...c, action_tags: c.action_tags || [], remind_followup: c.remind_followup || false,
      status: c.status || 'accepted', direction: 'outgoing' as const,
      profile: profileMap.get(c.connected_clerk_user_id),
    }))
    const incomingRows: Connection[] = (incomingData || []).map((c: any) => ({
      ...c, action_tags: c.action_tags || [], remind_followup: c.remind_followup || false,
      status: c.status || 'accepted', direction: 'incoming' as const,
      profile: profileMap.get(c.clerk_user_id),
    }))
    setConnections([
      ...outgoingRows.filter(c => c.status === 'accepted'),
      ...incomingRows.filter(c => c.status === 'accepted'),
    ])
    setIncomingRequests(incomingRows.filter(c => c.status === 'pending'))
    setOutgoingRequests(outgoingRows.filter(c => c.status === 'pending'))
  }, [user, session])

  useEffect(() => {
    if (user && session) load()
  }, [user, session, load])

  // Re-fetch connections when tab becomes visible
  useEffect(() => {
    if (!user || !session) return
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshConnections()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [user?.id, session, refreshConnections])

  // Poll connections every 30 s so accepted requests reflect without needing a tab switch
  useEffect(() => {
    if (!user || !session) return
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') refreshConnections()
    }, 30_000)
    return () => clearInterval(interval)
  }, [user?.id, session, refreshConnections])

  // Capacity and waitlist are decided by a database trigger, so the status is read back from the insert.
  async function registerForEvent(event: Event): Promise<RsvpStatus | null> {
    if (!user) return null
    if (import.meta.env.DEV && sampleOn()) {
      const row: Rsvp = { clerk_user_id: user.id, event_id: event.id, status: 'going', created_at: new Date().toISOString(), profile: profile ?? undefined }
      setAllRsvps(prev => [...prev.filter(r => !(r.clerk_user_id === user.id && r.event_id === event.id)), row])
      return 'going'
    }
    const token = await session?.getToken()
    const db = getSupabaseClient(token)
    const { data, error } = await db
      .from('event_rsvps')
      .insert({ clerk_user_id: user.id, event_id: event.id, status: 'going' })
      .select('clerk_user_id, event_id, status, created_at')
      .single()
    if (error || !data) { console.error('registerForEvent error:', error); return null }
    setAllRsvps(prev => [...prev.filter(r => !(r.clerk_user_id === user.id && r.event_id === event.id)), { ...(data as Rsvp), profile: profile ?? undefined }])
    return (data as Rsvp).status
  }

  async function cancelRegistration(event: Event): Promise<boolean> {
    if (!user) return false
    const token = await session?.getToken()
    const db = getSupabaseClient(token)
    const { error } = await db.from('event_rsvps').delete().eq('clerk_user_id', user.id).eq('event_id', event.id)
    if (error) { console.error('cancelRegistration error:', error); return false }
    await refreshRsvps()
    return true
  }

  // Someone leaving can promote people off the waitlist, so re-read everyone's status.
  const refreshRsvps = useCallback(async () => {
    if (!user || !session) return
    const token = await session.getToken()
    const db = getSupabaseClient(token)
    const { data } = await db.from('event_rsvps').select('clerk_user_id, event_id, status, created_at').order('created_at', { ascending: true })
    if (data) {
      setAllRsvps(prev => {
        const known = new Map(prev.map(r => [r.clerk_user_id, r.profile]))
        return (data as Rsvp[]).map(r => ({ ...r, profile: known.get(r.clerk_user_id) }))
      })
    }
  }, [user, session])

  function updateConnection(id: string, patch: Partial<Connection>) {
    setConnections(prev => prev.map(c => c.id === id ? { ...c, ...patch } : c))
  }

  async function saveConnection(conn: Connection) {
    const token = await session?.getToken()
    const db = getSupabaseClient(token)
    await db.from('connections').update({
      notes: conn.notes,
      action_tags: conn.action_tags,
      remind_followup: conn.remind_followup
    }).eq('id', conn.id)
  }

  async function clearTag(conn: Connection, tag: string) {
    const tags = conn.action_tags.filter(t => t !== tag)
    updateConnection(conn.id, { action_tags: tags })
    const token = await session?.getToken()
    const db = getSupabaseClient(token)
    await db.from('connections').update({ action_tags: tags }).eq('id', conn.id)
  }

  // A request that hasn't been answered is not a connection yet.
  function addConnection(conn: Connection) {
    const add = conn.status === 'pending' ? setOutgoingRequests : setConnections
    add(prev => [conn, ...prev])
  }

  // The database allows one row per sender and recipient, so a request that was declined can't be sent again.
  async function sendRequest(toUserId: string, event: Event): Promise<boolean> {
    if (!user) return false
    if (import.meta.env.DEV && sampleOn()) {
      const other = allProfiles.find(p => p.clerk_user_id === toUserId)
      addConnection({ id: `sample-out-${toUserId}`, clerk_user_id: user.id, connected_clerk_user_id: toUserId, event_name: event.title, notes: '', action_tags: [], remind_followup: false, status: 'pending', created_at: new Date().toISOString(), direction: 'outgoing', profile: other })
      return true
    }
    const token = await session?.getToken()
    const db = getSupabaseClient(token)
    const { data, error } = await db.from('connections').insert({
      clerk_user_id: user.id, connected_clerk_user_id: toUserId, event_name: event.title, event_date: event.date,
      action_tags: [], notes: '', remind_followup: false, status: 'pending',
    }).select().single()
    if (error || !data) { console.error('sendRequest error:', error); return false }
    addConnection({ ...(data as Connection), direction: 'outgoing', profile: allProfiles.find(p => p.clerk_user_id === toUserId) })
    return true
  }

  async function acceptRequest(conn: Connection) {
    const token = await session?.getToken()
    const ok = (import.meta.env.DEV && sampleOn()) || await acceptConnection(conn.id, token)
    if (!ok) return
    // Move from incomingRequests → connections
    setIncomingRequests(prev => prev.filter(c => c.id !== conn.id))
    setConnections(prev => [{ ...conn, status: 'accepted' }, ...prev])
  }

  async function declineRequest(conn: Connection) {
    const token = await session?.getToken()
    const ok = (import.meta.env.DEV && sampleOn()) || await declineConnection(conn.id, token)
    if (!ok) return
    setIncomingRequests(prev => prev.filter(c => c.id !== conn.id))
  }

  const myRsvps: Record<string, RsvpStatus> = {}
  const rsvpd = new Set<string>()
  for (const r of allRsvps) {
    if (r.clerk_user_id !== user?.id) continue
    myRsvps[r.event_id] = r.status
    if (r.status === 'going') rsvpd.add(r.event_id)
  }

  return (
    <KlubContext.Provider value={{
      connections, incomingRequests, outgoingRequests, events, rsvpd, myRsvps, allRsvps, allProfiles, profile, loading,
      registerForEvent, cancelRegistration, updateConnection, saveConnection, clearTag, addConnection, sendRequest,
      acceptRequest, declineRequest,
      refresh: load,
    }}>
      {children}
    </KlubContext.Provider>
  )
}

export function useKlub() {
  const ctx = useContext(KlubContext)
  if (!ctx) throw new Error('useKlub must be used within KlubProvider')
  return ctx
}
