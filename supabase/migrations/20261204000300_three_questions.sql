-- "Tell us about yourself" becomes three text questions: what you do (the profile bio),
-- what you are looking for (private, new) and your links (the profile link fields).
-- The choice-based tables from the previous version are left in place, unused.

alter table public.member_needs
  add column if not exists looking_for_note text not null default ''
  check (char_length(looking_for_note) <= 500);

-- Saves the whole form in one go. Runs with the caller's rights, so the row rules apply.
create or replace function public.save_three_questions(
  p_full_name text, p_role text, p_bio text, p_looking_for text,
  p_linkedin text, p_instagram text, p_website text
) returns void language plpgsql security invoker set search_path = public as $$
declare
  uid   text := auth.jwt() ->> 'sub';
  links text[] := array[trim(coalesce(p_linkedin, '')), trim(coalesce(p_instagram, '')), trim(coalesce(p_website, ''))];
begin
  if nullif(uid, '') is null then
    raise exception 'Sign in to save this' using errcode = '42501';
  end if;
  if trim(coalesce(p_full_name, '')) = '' or trim(coalesce(p_bio, '')) = '' or trim(coalesce(p_looking_for, '')) = '' then
    raise exception 'Answer every question' using errcode = '23514';
  end if;
  if array_to_string(links, '') = '' or exists (select 1 from unnest(links) l where l <> '' and l !~* '^https?://') then
    raise exception 'Add at least one web link' using errcode = '23514';
  end if;

  update public.profiles
     set full_name = trim(p_full_name), role_category = trim(coalesce(p_role, '')), bio = trim(p_bio),
         linkedin_url = links[1], instagram_url = links[2], website_url = links[3], updated_at = now()
   where clerk_user_id = uid;
  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  insert into public.member_needs (clerk_user_id, looking_for_note, show_to_members, confirmed_at)
  values (uid, trim(p_looking_for), false, now())
  on conflict (clerk_user_id) do update
    set looking_for_note = excluded.looking_for_note, show_to_members = false, confirmed_at = now();
end $$;

revoke all on function public.save_three_questions(text, text, text, text, text, text, text) from public;
grant execute on function public.save_three_questions(text, text, text, text, text, text, text) to anon, authenticated;
