// "Tell us about yourself": the choices, and reading and saving a member's own answers.
import { getSupabaseClient } from './supabase'

export const LOOKING_FOR = [
  ['leads', 'Leads for my services'],
  ['hire', 'Someone to hire'],
  ['speaker', 'A speaker'],
  ['promotion', 'Brand promotion'],
  ['collaborators', 'Collaborators'],
  ['advice', 'Advice'],
  ['network', 'A bigger network'],
] as const

export const OFFERS = [
  ['services', 'My services'],
  ['speaking', 'Speaking'],
  ['collaborating', 'Collaborating'],
  ['promoting', 'Promoting brands'],
  ['affiliate', 'Affiliate partnerships'],
  ['mentoring', 'Mentoring or advice'],
] as const

export const TOPICS = [
  'Brand strategy', 'Design', 'Marketing', 'Content and social media', 'Sales',
  'Pricing', 'AI tools', 'Web and apps', 'Finance', 'Operations',
]
export const MAX_TOPICS = 3

export type Speaker = { topics: string; city: string; online: boolean; languages: string; link: string }
export type About = {
  offers: string[]
  topics: string[]
  listed: boolean
  lookingFor: string[]
  showLookingFor: boolean
  speaker: Speaker
}

const NO_SPEAKER: Speaker = { topics: '', city: '', online: false, languages: '', link: '' }
export const EMPTY_ABOUT: About = { offers: [], topics: [], listed: true, lookingFor: [], showLookingFor: false, speaker: NO_SPEAKER }

/** The signed-in member's own answers. `answered` is false when nothing has been saved yet. Throws if it can't be read. */
export async function loadAbout(userId: string, token?: string | null): Promise<{ about: About; answered: boolean }> {
  const db = getSupabaseClient(token)
  const [offers, needs, speaker] = await Promise.all([
    db.from('member_offers').select('offers, topics, listed').eq('clerk_user_id', userId).maybeSingle(),
    db.from('member_needs').select('looking_for, show_to_members').eq('clerk_user_id', userId).maybeSingle(),
    db.from('speaker_details').select('topics, city, online, languages, link').eq('clerk_user_id', userId).maybeSingle(),
  ])
  const failed = offers.error || needs.error || speaker.error
  if (failed) throw failed
  return {
    answered: !!(offers.data || needs.data),
    about: {
      offers: offers.data?.offers ?? [],
      topics: offers.data?.topics ?? [],
      listed: offers.data?.listed ?? true,
      lookingFor: needs.data?.looking_for ?? [],
      showLookingFor: needs.data?.show_to_members ?? false,
      speaker: speaker.data ?? NO_SPEAKER,
    },
  }
}

/** A link typed without "https://" still counts as a link. */
export function tidyLink(link: string): string {
  const value = link.trim()
  if (!value || /^https?:\/\//i.test(value)) return value
  return `https://${value}`
}

export async function saveAbout(about: About, token?: string | null): Promise<boolean> {
  const speaker = about.offers.includes('speaking')
    ? { ...about.speaker, link: tidyLink(about.speaker.link) }
    : null
  const { error } = await getSupabaseClient(token).rpc('save_about_you', {
    p_offers: about.offers,
    p_topics: about.topics,
    p_listed: about.listed,
    p_looking_for: about.lookingFor,
    p_show_looking: about.showLookingFor,
    p_speaker: speaker,
  })
  if (error) console.error('saveAbout error:', error)
  return !error
}
