// Made-up members, events and messages so Home can be seen populated. Loaded only in sample mode (see sampleFlag.ts).

import type { Connection, Event, Profile } from './supabase'
import type { Rsvp } from './KlubContext'

const DAY = 86400000
const iso = (offsetDays: number, hour = 18) => {
  const d = new Date(Date.now() + offsetDays * DAY); d.setHours(hour, 0, 0, 0); return d.toISOString()
}

const COLORS = ['#f4a833', '#cdbcf5', '#e89a1f', '#b8a2eb', '#5dcaa5', '#f0997b']

function person(i: number, full_name: string, role_category: string, industries: string[]): Profile {
  return {
    id: `sample-p${i}`, clerk_user_id: `sample_user_${i}`, full_name, bio: '', role_category,
    avatar_color: COLORS[i % COLORS.length], slug: `sample-${i}`, linkedin_url: null, instagram_url: null, website_url: null,
    notify_email: false, email: null, city: null, industry: null, tech_background: null, looking_to: null,
    industries, locations: null, services: null, service_pricing: null, social_links: null, income_goal: null,
    client_capacity: null, lead_availability: null, current_focus: null, skills: null, onboarding_complete: true,
    created_at: iso(-90), updated_at: iso(-1),
  }
}

// A plain banner of any shape, so cropping problems show up (real banners are 16:9, square, wide...).
function banner(w: number, h: number, a: string, b: string, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><rect x="8" y="8" width="${w - 16}" height="${h - 16}" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="24 12"/><text x="50%" y="50%" fill="#fff" font-family="sans-serif" font-size="${Math.round(h / 8)}" font-weight="700" text-anchor="middle" dominant-baseline="middle">${label} · ${w}×${h}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function event(id: string, title: string, days: number, location: string, over: Partial<Event> = {}): Event {
  return {
    id, title, date: iso(days), end_date: iso(days, 21), location, address: '', type: 'In person', description: '', luma_url: '',
    cover_color: '#0a1340', is_free: true, ticket_price: null, luma_event_id: null, capacity: null, registration_mode: 'in_app',
    image_url: null, created_at: iso(-20), ...over,
  }
}

export function sampleData(me: { id: string; name: string }) {
  const MINE = ['Advertising & Marketing', 'Design & Creative', 'Consulting & Strategy']
  const profile: Profile = { ...person(0, me.name || 'You', 'Brand strategist', MINE), clerk_user_id: me.id, bio: 'Helping small studios find their voice.' }

  const people = [
    person(1, 'Sarah Jenkins', 'Brand designer', ['Design & Creative', 'Advertising & Marketing']),
    person(2, 'David Chen', 'Growth consultant', ['Consulting & Strategy', 'Advertising & Marketing', 'Technology & Engineering']),
    person(3, 'Amara Okafor', 'Partnerships lead', ['Consulting & Strategy', 'Finance & Fintech']),
    person(4, 'Lena Hoffmann', 'Copywriter', ['Advertising & Marketing', 'Media & Publishing']),
    person(5, 'Marco Rossi', 'Photographer', ['Photography & Film', 'Design & Creative']),
    person(6, 'Priya Nair', 'Product designer', ['Design & Creative', 'Technology & Engineering']),
    person(7, 'Tom Becker', 'Bookkeeper', ['Finance & Fintech']),
    person(8, 'Julia Weber', 'Strategy coach', ['Consulting & Strategy', 'Education & Training']),
    person(9, 'Felix Braun', 'Video editor', ['Photography & Film', 'Media & Publishing']),
  ]
  const [sarah, david, amara, lena, marco, priya, tom, julia, felix] = people

  const events: Event[] = [
    event('sample-e1', 'SaaS Growth Summit', 5, 'Berlin', { host: 'The Solopreneurs Club', image_url: banner(1280, 720, '#0a1340', '#3b6dd9', '16:9'), description: 'A day of talks and tables for people building software businesses on their own.\n\nBring a question; leave with three people to follow up with.', address: 'Torstraße 1, 10119 Berlin', capacity: 40 }),
    event('sample-e2', 'B2B Sales Leaders Meetup', 9, 'Amsterdam', { host: 'The Solopreneurs Club & Denizen Eiswerk', image_url: banner(800, 800, '#c5a059', '#8a6d2f', 'Square'), type: 'Workshop', description: 'Hands-on session on outbound sales for small teams.' }),
    event('sample-e3', 'Founders Breakfast', 20, 'Hamburg', { host: 'The Solopreneurs Club', image_url: banner(1500, 500, '#5dcaa5', '#0a1340', 'Wide 3:1'), registration_mode: 'external', luma_url: 'https://lu.ma/', description: 'Coffee, pastries and honest talk about the month behind you.' }),
    event('sample-e4', 'Pricing Workshop for Creatives', 33, 'Munich', { host: 'The Solopreneurs Club & Hande Güneykaya Akpinar', image_url: banner(1200, 900, '#b8a2eb', '#0a1340', '4:3'), type: 'Workshop', is_free: false, ticket_price: 25 }),
    event('sample-e5', 'Freelancer Finance Night', -30, 'Berlin', { host: 'The Solopreneurs Club' }),
    event('sample-e6', 'Brand Strategy Roundtable', -60, 'Hamburg', { host: 'The Solopreneurs Club & Magda SokoLOVEič' }),
  ]

  const rsvp = (user: string, event_id: string, who?: Profile): Rsvp =>
    ({ clerk_user_id: user, event_id, status: 'going', created_at: iso(-10), profile: who })
  const allRsvps: Rsvp[] = [
    rsvp(me.id, 'sample-e1', profile), rsvp(me.id, 'sample-e5', profile), rsvp(me.id, 'sample-e6', profile),
    ...[sarah, david, amara, lena, priya, julia].map(p => rsvp(p.clerk_user_id, 'sample-e1', p)),
    ...[david, lena, marco, felix, tom, priya, julia].map(p => rsvp(p.clerk_user_id, 'sample-e2', p)),
    ...[sarah, amara, marco].map(p => rsvp(p.clerk_user_id, 'sample-e3', p)),
    ...[sarah, lena, felix].map(p => rsvp(p.clerk_user_id, 'sample-e4', p)),
    ...[sarah, tom].map(p => rsvp(p.clerk_user_id, 'sample-e5', p)),
    ...[sarah, julia, priya].map(p => rsvp(p.clerk_user_id, 'sample-e6', p)),
  ]

  const conn = (id: string, other: Profile, event_name: string, status: 'accepted' | 'pending', direction: 'outgoing' | 'incoming', notes = ''): Connection => ({
    id, status, direction, notes, event_name, action_tags: [], remind_followup: false, created_at: iso(-8), profile: other,
    clerk_user_id: direction === 'incoming' ? other.clerk_user_id : me.id,
    connected_clerk_user_id: direction === 'incoming' ? me.id : other.clerk_user_id,
  })
  const connections: Connection[] = [
    conn('sample-c1', sarah, 'Brand Strategy Roundtable', 'accepted', 'outgoing', 'Wants an intro to her print studio.'),
    conn('sample-c2', tom, 'Freelancer Finance Night', 'accepted', 'incoming'),
  ]
  const incoming: Connection[] = [
    conn('sample-c3', david, 'SaaS Growth Summit', 'pending', 'incoming'),
    conn('sample-c4', julia, 'Brand Strategy Roundtable', 'pending', 'incoming'),
  ]

  const messages = [
    { id: 'sample-m1', sender_clerk_user_id: sarah.clerk_user_id, content: 'Great to meet you! Shall we grab coffee before the summit?', created_at: iso(0, 9), read_at: null },
    { id: 'sample-m2', sender_clerk_user_id: tom.clerk_user_id, content: 'Sent you the invoice template I mentioned.', created_at: iso(-2, 12), read_at: iso(-2, 13) },
  ]
  const more = [
    [lena, 'Loved your take on pricing. Can I borrow your proposal template?', -1, 10],
    [marco, 'Are you at the Amsterdam meetup too? Would be good to catch up.', -1, 15],
    [priya, 'Thanks for the intro to Sarah!', -3, 11],
    [felix, 'I can cut a 30-second promo for your workshop if useful.', -4, 9],
    [julia, 'Booked! See you at the roundtable follow-up.', -5, 17],
  ] as const
  messages.push(...more.map(([p, content, d, h], i) => ({ id: `sample-m${i + 3}`, sender_clerk_user_id: p.clerk_user_id, content, created_at: iso(d, h), read_at: i < 2 ? null : iso(d, h + 1) })))
  const posts = [
    { id: 'sample-r1', event_id: 'sample-e1', clerk_user_id: lena.clerk_user_id, kind: 'intro' as const, created_at: iso(0, 8) },
    { id: 'sample-r2', event_id: 'sample-e1', clerk_user_id: priya.clerk_user_id, kind: 'question' as const, created_at: iso(-1, 16) },
  ]

  return { profile, events, allRsvps, allProfiles: [profile, ...people], connections, incoming, messages, posts, people }
}
