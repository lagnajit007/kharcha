-- Row-level security: a signed-in user sees and changes only their own rows.
-- Signed-out (anon) requests get no table access at all.

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.shops enable row level security;
alter table public.import_batches enable row level security;
alter table public.transactions enable row level security;
alter table public.item_lines enable row level security;
alter table public.shop_memory enable row level security;
alter table public.goals enable row level security;

create policy "own profile" on public.profiles
  for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "own rows" on public.categories
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.items
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.shops
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.import_batches
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.transactions
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.item_lines
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.shop_memory
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.goals
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Supabase grants anon full table privileges by default; take them away.
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- Profiles are created by the new-user trigger; users may not insert or delete them directly.
revoke insert, delete on public.profiles from authenticated;
