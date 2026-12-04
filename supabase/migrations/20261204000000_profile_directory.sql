-- Step 1 of 2 for protecting profiles. Safe to apply before the apps change.
--
-- profile_directory is what the apps read for OTHER people:
--   anyone              name, role, bio, avatar, profile address and the hire/freelance flag
--   signed in           also links, location, skills and similar
--   accepted connection also email, WhatsApp number and booking link (and your own)
-- The view runs with its owner's rights, so it keeps working once step 2 closes the table.

create or replace view public.profile_directory with (security_barrier = true) as
select
  p.id, p.clerk_user_id, p.full_name, p.role_category, p.bio, p.avatar_color, p.slug,
  p.looking_to, p.created_at,
  case when v.signed_in then p.linkedin_url end       as linkedin_url,
  case when v.signed_in then p.instagram_url end      as instagram_url,
  case when v.signed_in then p.website_url end        as website_url,
  case when v.signed_in then p.city end               as city,
  case when v.signed_in then p.locations end          as locations,
  case when v.signed_in then p.industry end           as industry,
  case when v.signed_in then p.industries end         as industries,
  case when v.signed_in then p.skills end             as skills,
  case when v.signed_in then p.services end           as services,
  case when v.signed_in then p.tech_background end    as tech_background,
  case when v.signed_in then p.current_focus end      as current_focus,
  case when v.signed_in then p.looking_to_details end as looking_to_details,
  case when v.signed_in then p.onboarding_complete end as onboarding_complete,
  case when c.contact then p.email end                as email,
  case when c.contact then p.whatsapp_number end      as whatsapp_number,
  case when c.contact then p.calendly_url end         as calendly_url
from public.profiles p
cross join lateral (
  select nullif(auth.jwt() ->> 'sub', '') as uid, nullif(auth.jwt() ->> 'sub', '') is not null as signed_in
) v
cross join lateral (
  select v.signed_in and (
    p.clerk_user_id = v.uid
    or exists (
      select 1 from public.connections x
       where x.status = 'accepted'
         and ((x.clerk_user_id = v.uid and x.connected_clerk_user_id = p.clerk_user_id)
           or (x.connected_clerk_user_id = v.uid and x.clerk_user_id = p.clerk_user_id))
    )
  ) as contact
) c;

-- Read only. A simple view can otherwise be written through, which would skip the table's rules.
revoke all on public.profile_directory from public, anon, authenticated;
grant select on public.profile_directory to anon, authenticated;

-- Contact details now depend on a connection being accepted, so only the person who was asked
-- may accept it, and the two people in a connection cannot be swapped afterwards.
create or replace function public.connections_guard() returns trigger
language plpgsql set search_path = public as $$
declare uid text := auth.jwt() ->> 'sub';
begin
  if uid is null then
    return new;  -- server jobs and the database dashboard; signed-out requests are stopped by row rules
  end if;

  if tg_op = 'UPDATE' and (new.clerk_user_id is distinct from old.clerk_user_id
      or new.connected_clerk_user_id is distinct from old.connected_clerk_user_id) then
    raise exception 'The people in a connection cannot be changed' using errcode = '42501';
  end if;

  if new.connected_clerk_user_id is not null and new.status = 'accepted'
     and (tg_op = 'INSERT' or old.status is distinct from 'accepted')
     and uid is distinct from new.connected_clerk_user_id then
    raise exception 'Only the person who was asked can accept a connection' using errcode = '42501';
  end if;

  return new;
end $$;

drop trigger if exists connections_guard on public.connections;
create trigger connections_guard before insert or update on public.connections
  for each row execute function public.connections_guard();
