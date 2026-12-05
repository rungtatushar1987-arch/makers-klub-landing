// "Tell us about yourself": three text answers, plus name and role on the profile page.
import { getSupabaseClient } from './supabase'

export const MAX_TEXT = 300
export const MAX_LOOKING = 500

export type Answers = {
  fullName: string
  role: string
  whatYouDo: string
  lookingFor: string
  linkedin: string
  instagram: string
  website: string
}

export const EMPTY_ANSWERS: Answers = { fullName: '', role: '', whatYouDo: '', lookingFor: '', linkedin: '', instagram: '', website: '' }

export const LINKS = [
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'linkedin.com/in/yourname', handleBase: 'https://www.linkedin.com/in/' },
  { key: 'website', label: 'Website', placeholder: 'yourwebsite.com', handleBase: '' },
  { key: 'instagram', label: 'Instagram', placeholder: 'instagram.com/yourhandle', handleBase: 'https://www.instagram.com/' },
] as const

/** Turns what someone typed into a web address. Returns '' for empty, or null when it isn't one. */
export function tidyLink(typed: string, handleBase = ''): string | null {
  let value = typed.trim()
  if (!value) return ''
  if (value.startsWith('@') && handleBase) value = handleBase + value.slice(1)
  else if (!/^https?:\/\//i.test(value)) value = `https://${value}`
  return /^https?:\/\/[^\s/]+\.[^\s/]{2,}(\/\S*)?$/i.test(value) ? value : null
}

/** What still needs doing before the answers can be saved, by field. */
export function problems(a: Answers): Partial<Record<keyof Answers | 'links', string>> {
  const found: Partial<Record<keyof Answers | 'links', string>> = {}
  if (!a.fullName.trim()) found.fullName = 'Add your name.'
  if (!a.whatYouDo.trim()) found.whatYouDo = 'Tell us what you do.'
  if (!a.lookingFor.trim()) found.lookingFor = 'Tell us what you’re looking for.'
  for (const l of LINKS) if (tidyLink(a[l.key], l.handleBase) === null) found[l.key] = 'That doesn’t look like a web address.'
  if (LINKS.every(l => !a[l.key].trim())) found.links = 'Add at least one link.'
  return found
}

/** The signed-in member's own answers. Throws if they can't be read. */
export async function loadAnswers(userId: string, token?: string | null): Promise<Answers> {
  const db = getSupabaseClient(token)
  const [profile, needs] = await Promise.all([
    db.from('profiles').select('full_name, role_category, bio, linkedin_url, instagram_url, website_url').eq('clerk_user_id', userId).maybeSingle(),
    db.from('member_needs').select('looking_for_note').eq('clerk_user_id', userId).maybeSingle(),
  ])
  const failed = profile.error || needs.error
  if (failed) throw failed
  return {
    fullName: profile.data?.full_name ?? '',
    role: profile.data?.role_category ?? '',
    whatYouDo: profile.data?.bio ?? '',
    lookingFor: needs.data?.looking_for_note ?? '',
    linkedin: profile.data?.linkedin_url ?? '',
    instagram: profile.data?.instagram_url ?? '',
    website: profile.data?.website_url ?? '',
  }
}

export function isAnswered(a: Answers): boolean {
  return !!(a.whatYouDo.trim() && a.lookingFor.trim() && LINKS.some(l => a[l.key].trim()))
}

/** Saves everything in one go. Returns the answers as stored, or null if it didn't save. Check `problems` first. */
export async function saveAnswers(a: Answers, token?: string | null): Promise<Answers | null> {
  const next: Answers = {
    fullName: a.fullName.trim(), role: a.role.trim(), whatYouDo: a.whatYouDo.trim(), lookingFor: a.lookingFor.trim(),
    linkedin: a.linkedin, instagram: a.instagram, website: a.website,
  }
  for (const l of LINKS) next[l.key] = tidyLink(a[l.key], l.handleBase) ?? ''
  const { error } = await getSupabaseClient(token).rpc('save_three_questions', {
    p_full_name: next.fullName,
    p_role: next.role,
    p_bio: next.whatYouDo,
    p_looking_for: next.lookingFor,
    p_linkedin: next.linkedin,
    p_instagram: next.instagram,
    p_website: next.website,
  })
  if (error) { console.error('saveAnswers error:', error); return null }
  return next
}
