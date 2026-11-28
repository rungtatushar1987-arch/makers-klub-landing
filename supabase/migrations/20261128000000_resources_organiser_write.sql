-- Shared resources: only organisers may add, edit or delete them.
-- Before this, any signed-in user could do all three through the API.
-- Reading is unchanged: the "Anyone can read resources" policy is left in place.
-- The organiser ids match the events policies and MK_ADMIN_USER_IDS in app/src/supabase.ts.
-- This changes access rules only. No rows are touched.

drop policy if exists "Authenticated users can insert resources" on public.resources;
drop policy if exists "Authenticated users can update resources" on public.resources;
drop policy if exists "Authenticated users can delete resources" on public.resources;

drop policy if exists rls_resources_admin_insert on public.resources;
create policy rls_resources_admin_insert on public.resources
  for insert with check (
    (auth.jwt() ->> 'sub') = any (array['user_3E5D484FC0PzCZpEVqBeKCYOnbM', 'user_3HsXKj9IGkxDr41ZuZndhdJYqxi'])
  );

drop policy if exists rls_resources_admin_update on public.resources;
create policy rls_resources_admin_update on public.resources
  for update using (
    (auth.jwt() ->> 'sub') = any (array['user_3E5D484FC0PzCZpEVqBeKCYOnbM', 'user_3HsXKj9IGkxDr41ZuZndhdJYqxi'])
  ) with check (
    (auth.jwt() ->> 'sub') = any (array['user_3E5D484FC0PzCZpEVqBeKCYOnbM', 'user_3HsXKj9IGkxDr41ZuZndhdJYqxi'])
  );

drop policy if exists rls_resources_admin_delete on public.resources;
create policy rls_resources_admin_delete on public.resources
  for delete using (
    (auth.jwt() ->> 'sub') = any (array['user_3E5D484FC0PzCZpEVqBeKCYOnbM', 'user_3HsXKj9IGkxDr41ZuZndhdJYqxi'])
  );
