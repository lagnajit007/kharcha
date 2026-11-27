-- Kharcha data model (PRD §8). Money is always integer paise (bigint), never floats.

create type public.upi_app as enum ('gpay', 'phonepe', 'navi', 'bhim', 'paytm', 'other');
create type public.txn_direction as enum ('debit', 'credit');
create type public.txn_source as enum ('manual', 'screenshot', 'statement', 'gmail', 'notification', 'aa');
create type public.txn_status as enum ('tagged', 'untagged');
create type public.goal_period as enum ('weekly', 'monthly');

-- One row per signed-in user, created by the trigger in the new-user migration.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  email text,
  locale text not null default 'en-IN',
  upi_apps public.upi_app[] not null default '{}',
  onboarded_at timestamptz,
  created_at timestamptz not null default now()
);

-- Every user-owned table below carries user_id and a unique (id, user_id), so children can
-- reference parents by (id, user_id): a row can never point at another user's data.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  parent_id uuid,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (parent_id, user_id) references public.categories (id, user_id) on delete cascade
);
create unique index categories_user_name_key on public.categories (user_id, lower(name));

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  category_id uuid,
  unit text,
  is_usual boolean not null default false,
  merged_into_id uuid,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (merged_into_id, user_id) references public.items (id, user_id) on delete set null (merged_into_id)
);
create unique index items_user_name_key on public.items (user_id, lower(name));

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  upi_handle text,
  aliases text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index shops_user_idx on public.shops (user_id);

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  bank text not null,
  file_name text not null,
  row_count integer not null default 0 check (row_count >= 0),
  matched_count integer not null default 0 check (matched_count >= 0),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index import_batches_user_idx on public.import_batches (user_id, created_at desc);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  direction public.txn_direction not null default 'debit',
  occurred_at timestamptz not null,
  shop_id uuid,
  upi_app public.upi_app,
  source public.txn_source not null default 'manual',
  source_ref text,
  status public.txn_status not null default 'untagged',
  is_transfer boolean not null default false,
  note text check (note is null or length(note) <= 500),
  import_batch_id uuid,
  screenshot_path text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (shop_id, user_id) references public.shops (id, user_id) on delete set null (shop_id),
  foreign key (import_batch_id, user_id) references public.import_batches (id, user_id) on delete set null (import_batch_id)
);
create index transactions_user_time_idx on public.transactions (user_id, occurred_at desc);
create index transactions_shop_idx on public.transactions (shop_id);

create table public.item_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  item_id uuid,
  quantity numeric(10, 3) not null default 1 check (quantity > 0),
  unit_price_paise bigint check (unit_price_paise is null or unit_price_paise >= 0),
  amount_paise bigint not null check (amount_paise >= 0),
  label text,
  created_at timestamptz not null default now(),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade,
  foreign key (item_id, user_id) references public.items (id, user_id) on delete set null (item_id)
);
create index item_lines_transaction_idx on public.item_lines (transaction_id);
create index item_lines_item_idx on public.item_lines (item_id);

create table public.shop_memory (
  user_id uuid not null references auth.users (id) on delete cascade,
  shop_id uuid not null,
  item_id uuid not null,
  times_seen integer not null default 0 check (times_seen >= 0),
  last_amount_paise bigint check (last_amount_paise is null or last_amount_paise >= 0),
  last_upi_app public.upi_app,
  updated_at timestamptz not null default now(),
  primary key (shop_id, item_id),
  foreign key (shop_id, user_id) references public.shops (id, user_id) on delete cascade,
  foreign key (item_id, user_id) references public.items (id, user_id) on delete cascade
);
create index shop_memory_user_idx on public.shop_memory (user_id);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id uuid,
  category_id uuid,
  period public.goal_period not null default 'monthly',
  limit_paise bigint not null check (limit_paise > 0),
  created_at timestamptz not null default now(),
  check (num_nonnulls(item_id, category_id) = 1),
  foreign key (item_id, user_id) references public.items (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);
create index goals_user_idx on public.goals (user_id);
