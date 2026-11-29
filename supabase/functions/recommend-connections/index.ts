import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY')!;
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
};

type Match = { clerkUserId: string; reason: string };

// Sign-in tokens come from Clerk, not Supabase, so this function is deployed with
// verify_jwt off and checks each token itself against Clerk's public keys.
// This is the live Clerk instance used by both the phone app and the website.
const CLERK_ISSUER = 'https://clerk.thesoloprenuers.club';
const CLERK_KEYS = createRemoteJWKSet(new URL(`${CLERK_ISSUER}/.well-known/jwks.json`));

// The signed-in user's id, or null if the token is missing, forged or expired.
async function signedInUserId(req: Request): Promise<string | null> {
  const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, CLERK_KEYS, {
      issuer: CLERK_ISSUER,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'exp'],
      clockTolerance: 5,
    });
    return payload.sub || null;
  } catch (err) {
    console.warn('sign-in check failed:', (err as Error).message);
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  // Who is asking comes only from the verified token, never from the request body.
  const clerkUserId = await signedInUserId(req);
  if (!clerkUserId) return new Response('Please sign in', { status: 401, headers: CORS });

  const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: viewer, error: viewerErr } = await db
    .from('profiles')
    .select('id, clerk_user_id, full_name, role_category, bio, city, current_focus')
    .eq('clerk_user_id', clerkUserId)
    .single();
  if (viewerErr || !viewer) {
    console.error('viewer fetch error:', viewerErr);
    return new Response('Profile not found', { status: 404 });
  }

  // Exclude anyone the viewer already has a connection with (any status, either
  // direction) — no point recommending someone already in progress or declined.
  const { data: existingConns } = await db
    .from('connections')
    .select('clerk_user_id, connected_clerk_user_id')
    .or(`clerk_user_id.eq.${clerkUserId},connected_clerk_user_id.eq.${clerkUserId}`);

  const excluded = new Set<string>([clerkUserId]);
  (existingConns || []).forEach((c: any) => {
    if (c.clerk_user_id) excluded.add(c.clerk_user_id);
    if (c.connected_clerk_user_id) excluded.add(c.connected_clerk_user_id);
  });

  const { data: allProfiles, error: candErr } = await db
    .from('profiles')
    .select('id, clerk_user_id, full_name, role_category, bio, city, current_focus')
    .not('clerk_user_id', 'is', null);
  if (candErr) {
    console.error('candidates fetch error:', candErr);
    return new Response('Failed to load candidates', { status: 500 });
  }

  const candidates = (allProfiles || []).filter((p: any) => !excluded.has(p.clerk_user_id));
  if (candidates.length === 0) {
    // Distinguish "nobody left to recommend" (everyone is already connected/
    // pending) from "AI found no good match among available candidates" so the
    // client can show a message that doesn't read as broken.
    return new Response(JSON.stringify({ matches: [], noCandidates: true }), {
      headers: { 'Content-Type': 'application/json', ...CORS },
    });
  }

  const profileIds = [viewer.id, ...candidates.map((c: any) => c.id)];
  const { data: goalRows } = await db
    .from('profile_goals')
    .select('profile_id, goal')
    .in('profile_id', profileIds);

  const goalsByProfile: Record<string, string[]> = {};
  (goalRows || []).forEach((g: any) => {
    (goalsByProfile[g.profile_id] ||= []).push(g.goal);
  });

  const viewerGoals = goalsByProfile[viewer.id] || [];

  const candidateBlock = candidates.map((c: any) => {
    const goals = goalsByProfile[c.id] || [];
    return `- clerkUserId: ${c.clerk_user_id}
  Name: ${c.full_name || 'Unknown'}
  Discipline: ${c.role_category || 'Not specified'}
  Bio: ${c.bio || 'Not provided'}
  City: ${c.city || 'Unknown'}
  Current focus: ${c.current_focus || 'Not provided'}
  Goals: ${goals.length > 0 ? goals.join('; ') : 'None specified'}`;
  }).join('\n');

  const prompt = `You are matching members for The Solopreneurs Club, a Berlin-based creative community, based on shared or complementary goals.

THE VIEWER (find the best matches for this person):
- Name: ${viewer.full_name || 'Unknown'}
- Discipline: ${viewer.role_category || 'Not specified'}
- Bio: ${viewer.bio || 'Not provided'}
- City: ${viewer.city || 'Unknown'}
- Current focus: ${viewer.current_focus || 'Not provided'}
- Goals: ${viewerGoals.length > 0 ? viewerGoals.join('; ') : 'None specified'}

CANDIDATES:
${candidateBlock}

Pick up to 9 candidates who are the best matches for the viewer, ordered best first. Match on complementary or shared goals, disciplines, or current focus — e.g. someone looking for a co-founder matched with someone open to co-founding, or two people with overlapping current focus areas.

Return a JSON object with exactly one field:
- matches: an array of up to 9 objects, each with:
  - clerkUserId: must be exactly one of the clerkUserId values listed above, never invented
  - reason: a short predicate (max 12 words) completing the sentence "{Name} ___", starting with "is" and stating what the candidate is looking for, offering, or working on that matches the viewer — e.g. "is looking for a co-founder in fintech.", "is offering brand design services to early-stage startups.", "is also exploring generative audio tools.". Do not include the candidate's name.

If no candidates are a reasonable match, return an empty array. JSON only, no markdown, no explanation.`;

  const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!aiRes.ok) {
    const err = await aiRes.text();
    console.error('Anthropic error:', err);
    return new Response('AI service error', { status: 502 });
  }

  const aiData = await aiRes.json();
  const rawText = aiData.content?.find((b: { type: string }) => b.type === 'text')?.text?.trim();
  if (!rawText) return new Response('No result from AI', { status: 502 });

  let parsed: { matches: Match[] };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    console.error('AI returned invalid JSON:', rawText);
    return new Response('AI returned invalid JSON', { status: 502 });
  }

  const validIds = new Set(candidates.map((c: any) => c.clerk_user_id));
  const matches = (parsed.matches || [])
    .filter(m => m && validIds.has(m.clerkUserId) && typeof m.reason === 'string')
    .slice(0, 9);

  return new Response(JSON.stringify({ matches, noCandidates: false }), {
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
});
