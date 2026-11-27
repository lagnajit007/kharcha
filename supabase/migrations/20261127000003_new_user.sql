-- On sign-up (first Google sign-in): create the profile and seed the default categories.

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.email
  )
  on conflict (id) do nothing;

  insert into public.categories (user_id, name, is_default)
  select new.id, c.name, true
  from (values
    ('Food & drinks'), ('Groceries'), ('Transport'), ('Habits'), ('Bills & recharge'),
    ('Health'), ('Shopping'), ('Entertainment'), ('Housing'), ('Other')
  ) as c (name)
  on conflict do nothing;

  return new;
end;
$$;

-- Only the trigger calls this; no API role may execute it directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
