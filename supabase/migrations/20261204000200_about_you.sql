-- "Tell us about yourself". Three tables because three different groups may read them.
--   member_offers    what others can come to you for. Signed-in members, unless you turn listing off.
--   member_needs     what you are looking for. Only you, unless you choose to show it.
--   speaker_details  only you and the organisers.
-- Rules rest on the signed-in user id, because the sign-in token may reach the database as "anon".

create table if not exists public.member_offers (
  clerk_user_id text primary key references public.profiles (clerk_user_id) on delete cascade,
  offers  text[] not null default '{}'
    check (offers <@ array['services','speaking','collaborating','promoting','affiliate','mentoring']),
  topics  text[] not null default '{}'
    check (cardinality(topics) <= 3 and char_length(array_to_string(topics, ',')) <= 150),
  listed  boolean not null default true,   -- "Show me to people from my events"
  updated_at timestamptz not null default now()
);

create table if not exists public.member_needs (
  clerk_user_id text primary key references public.profiles (clerk_user_id) on delete cascade,
  looking_for text[] not null default '{}'
    check (looking_for <@ array['leads','hire','speaker','promotion','collaborators','advice','network']),
  show_to_members boolean not null default false,
  confirmed_at timestamptz not null default now()   -- for asking "still looking for this?" later
);

create table if not exists public.speaker_details (
  clerk_user_id text primary key references public.profiles (clerk_user_id) on delete cascade,
  topics    text not null default '' check (char_length(topics) <= 200),
  city      text not null default '' check (char_length(city) <= 80),
  online    boolean not null default false,
  languages text not null default '' check (char_length(languages) <= 120),
  link      text not null default '' check (char_length(link) <= 300 and (link = '' or link ~* '^https?://')),
  updated_at timestamptz not null default now()
);

alter table public.member_offers   enable row level security;
alter table public.member_needs    enable row level security;
alter table public.speaker_details enable row level security;

revoke all on public.member_offers, public.member_needs, public.speaker_details from public, anon, authenticated;
grant select, insert, update, delete on public.member_offers, public.member_needs, public.speaker_details to anon, authenticated;

drop policy if exists offers_read on public.member_offers;
create policy offers_read on public.member_offers for select using (
  clerk_user_id = (auth.jwt() ->> 'sub')
  or (listed and nullif(auth.jwt() ->> 'sub', '') is not null)
  or (auth.jwt() ->> 'sub') = any (array['user_3E5D484FC0PzCZpEVqBeKCYOnbM', 'user_3HsXKj9IGkxDr41ZuZndhdJYqxi'])
);

drop policy if exists needs_read on public.member_needs;
create policy needs_read on public.member_needs for select using (
  clerk_user_id = (auth.jwt() ->> 'sub')
  or (show_to_members and nullif(auth.jwt() ->> 'sub', '') is not null)
);

drop policy if exists speaker_read on public.speaker_details;
create policy speaker_read on public.speaker_details for select using (
  clerk_user_id = (auth.jwt() ->> 'sub')
  or (auth.jwt() ->> 'sub') = any (array['user_3E5D484FC0PzCZpEVqBeKCYOnbM', 'user_3HsXKj9IGkxDr41ZuZndhdJYqxi'])
);

do $$
declare t text;
begin
  foreach t in array array['member_offers', 'member_needs', 'speaker_details'] loop
    execute format('drop policy if exists own_insert on public.%I', t);
    execute format('drop policy if exists own_update on public.%I', t);
    execute format('drop policy if exists own_delete on public.%I', t);
    execute format('create policy own_insert on public.%I for insert with check (clerk_user_id = (auth.jwt() ->> ''sub''))', t);
    execute format('create policy own_update on public.%I for update using (clerk_user_id = (auth.jwt() ->> ''sub'')) with check (clerk_user_id = (auth.jwt() ->> ''sub''))', t);
    execute format('create policy own_delete on public.%I for delete using (clerk_user_id = (auth.jwt() ->> ''sub''))', t);
  end loop;
end $$;

-- Saves the whole section in one go. Runs with the caller's rights, so the rules above apply.
create or replace function public.save_about_you(
  p_offers text[], p_topics text[], p_listed boolean,
  p_looking_for text[], p_show_looking boolean, p_speaker jsonb default null
) returns void language plpgsql security invoker set search_path = public as $$
declare uid text := auth.jwt() ->> 'sub';
begin
  if nullif(uid, '') is null then
    raise exception 'Sign in to save this' using errcode = '42501';
  end if;

  insert into public.member_offers (clerk_user_id, offers, topics, listed, updated_at)
  values (uid, p_offers, p_topics, p_listed, now())
  on conflict (clerk_user_id) do update
    set offers = excluded.offers, topics = excluded.topics, listed = excluded.listed, updated_at = now();

  insert into public.member_needs (clerk_user_id, looking_for, show_to_members, confirmed_at)
  values (uid, p_looking_for, p_show_looking, now())
  on conflict (clerk_user_id) do update
    set looking_for = excluded.looking_for, show_to_members = excluded.show_to_members, confirmed_at = now();

  if 'speaking' = any (p_offers) then
    if p_speaker is not null then
      insert into public.speaker_details (clerk_user_id, topics, city, online, languages, link, updated_at)
      values (uid, coalesce(p_speaker ->> 'topics', ''), coalesce(p_speaker ->> 'city', ''),
              coalesce((p_speaker ->> 'online')::boolean, false), coalesce(p_speaker ->> 'languages', ''),
              coalesce(p_speaker ->> 'link', ''), now())
      on conflict (clerk_user_id) do update
        set topics = excluded.topics, city = excluded.city, online = excluded.online,
            languages = excluded.languages, link = excluded.link, updated_at = now();
    end if;
  else
    delete from public.speaker_details where clerk_user_id = uid;
  end if;
end $$;

revoke all on function public.save_about_you(text[], text[], boolean, text[], boolean, jsonb) from public;
grant execute on function public.save_about_you(text[], text[], boolean, text[], boolean, jsonb) to anon, authenticated;
