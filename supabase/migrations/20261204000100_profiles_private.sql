-- Step 2 of 2. Apply only AFTER both apps read other people through profile_directory.
-- The full profile row is then readable by its owner and the organisers only.

drop policy if exists rls_profiles_select_open on public.profiles;
drop policy if exists rls_profiles_select_own_or_organiser on public.profiles;
create policy rls_profiles_select_own_or_organiser on public.profiles for select
  using (
    clerk_user_id = (auth.jwt() ->> 'sub')
    or (auth.jwt() ->> 'sub') = any (array['user_3E5D484FC0PzCZpEVqBeKCYOnbM', 'user_3HsXKj9IGkxDr41ZuZndhdJYqxi'])
  );

-- To undo:
--   drop policy rls_profiles_select_own_or_organiser on public.profiles;
--   create policy rls_profiles_select_open on public.profiles for select using (true);
