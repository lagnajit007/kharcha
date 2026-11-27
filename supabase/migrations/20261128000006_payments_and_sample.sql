-- M3: edit payments, mark transfers, one spend view for every total, and removable sample data.

alter table public.transactions add column is_sample boolean not null default false;
alter table public.shops add column is_sample boolean not null default false;
alter table public.items add column is_sample boolean not null default false;

-- ---------------------------------------------------------------------------------------------
-- Shared helpers. Security invoker: row-level security applies to every statement inside.
-- ---------------------------------------------------------------------------------------------

/** Find a shop by name or alias (case-insensitive), else create it. */
create function public._resolve_shop(p_user uuid, p_name text, p_sample boolean default false)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_shop uuid;
begin
  if v_name = '' then
    raise exception 'Shop name is required' using errcode = '22023';
  end if;
  select s.id into v_shop from public.shops s
  where s.user_id = p_user
    and (lower(s.display_name) = lower(v_name)
         or exists (select 1 from unnest(s.aliases) a where lower(a) = lower(v_name)))
  order by (lower(s.display_name) = lower(v_name)) desc
  limit 1;
  if v_shop is null then
    insert into public.shops (user_id, display_name, is_sample) values (p_user, v_name, p_sample)
    on conflict (user_id, lower(display_name)) do nothing
    returning id into v_shop;
    if v_shop is null then
      select s.id into v_shop from public.shops s
      where s.user_id = p_user and lower(s.display_name) = lower(v_name);
    end if;
  end if;
  return v_shop;
end;
$$;

/**
 * Item for a line: by id (must be the user's), else by name — a merged item resolves to its target,
 * an archived one comes back — else a new item in p_category (default "Other").
 */
create function public._resolve_item(
  p_user uuid, p_item_id uuid, p_name text, p_category text default 'Other', p_sample boolean default false
)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_item uuid;
  v_cat uuid;
begin
  if p_item_id is not null then
    select i.id into v_item from public.items i where i.id = p_item_id and i.user_id = p_user;
    if v_item is null then
      raise exception 'Unknown item' using errcode = '22023';
    end if;
    return v_item;
  end if;
  if v_name = '' then
    raise exception 'Each item needs a name' using errcode = '22023';
  end if;
  select i.id into v_item from public.items i where i.user_id = p_user and lower(i.name) = lower(v_name);
  if v_item is not null then
    select coalesce(i.merged_into_id, i.id) into v_item from public.items i where i.id = v_item;
    update public.items set archived_at = null
    where id = v_item and archived_at is not null and merged_into_id is null;
    return v_item;
  end if;
  select c.id into v_cat from public.categories c
  where c.user_id = p_user and c.name = coalesce(p_category, 'Other') limit 1;
  insert into public.items (user_id, name, category_id, is_sample) values (p_user, v_name, v_cat, p_sample)
  on conflict (user_id, lower(name)) do nothing
  returning id into v_item;
  if v_item is null then
    select i.id into v_item from public.items i where i.user_id = p_user and lower(i.name) = lower(v_name);
  end if;
  return v_item;
end;
$$;

/** Recount shop memory for the given shops from the payments that remain. */
create function public._rebuild_shop_memory(p_user uuid, p_shops uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.shop_memory m where m.user_id = p_user and m.shop_id = any(p_shops);
  insert into public.shop_memory (user_id, shop_id, item_id, times_seen, last_amount_paise, last_upi_app, updated_at)
  select p_user, x.shop_id, x.item_id, x.n, x.amount_paise, x.upi_app, x.occurred_at
  from (
    select t.shop_id, l.item_id, l.amount_paise, t.upi_app, t.occurred_at,
           count(*) over (partition by t.shop_id, l.item_id) as n,
           row_number() over (partition by t.shop_id, l.item_id order by t.occurred_at desc) as rn
    from public.item_lines l
    join public.transactions t on t.id = l.transaction_id
    where t.user_id = p_user and t.shop_id = any(p_shops) and l.item_id is not null
  ) x
  where x.rn = 1;
end;
$$;

/** Validates lines (amounts > 0, sum = total when any) — raises with a message written for people. */
create function public._check_lines(p_amount_paise bigint, p_lines jsonb)
returns void language plpgsql immutable set search_path = '' as $$
declare
  v_line jsonb;
  v_sum bigint := 0;
  v_amount bigint;
begin
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Amount must be more than zero' using errcode = '22023';
  end if;
  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_amount := (v_line ->> 'amount_paise')::bigint;
    if v_amount is null or v_amount <= 0 then
      raise exception 'Each item needs an amount above zero' using errcode = '22023';
    end if;
    v_sum := v_sum + v_amount;
  end loop;
  if jsonb_array_length(coalesce(p_lines, '[]'::jsonb)) > 0 and v_sum <> p_amount_paise then
    raise exception 'Item amounts must add up to the payment total' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Edit a payment (PRD CA-6 detail: edit) and mark transfers.
-- ---------------------------------------------------------------------------------------------

create function public.update_payment(
  p_id uuid,
  p_amount_paise bigint,
  p_shop_name text,
  p_upi_app public.upi_app,
  p_occurred_at timestamptz,
  p_note text,
  p_lines jsonb
)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_txn uuid;
  v_shop uuid;
  v_line jsonb;
  v_count int := jsonb_array_length(coalesce(p_lines, '[]'::jsonb));
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select t.id into v_txn from public.transactions t where t.id = p_id and t.user_id = v_user for update;
  if v_txn is null then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  perform public._check_lines(p_amount_paise, p_lines);
  v_shop := public._resolve_shop(v_user, p_shop_name);

  delete from public.item_lines where transaction_id = v_txn;
  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    insert into public.item_lines (user_id, transaction_id, item_id, quantity, unit_price_paise, amount_paise)
    values (
      v_user, v_txn,
      public._resolve_item(v_user, nullif(v_line ->> 'item_id', '')::uuid, v_line ->> 'item_name'),
      1, (v_line ->> 'amount_paise')::bigint, (v_line ->> 'amount_paise')::bigint
    );
  end loop;

  update public.transactions set
    amount_paise = p_amount_paise,
    shop_id = v_shop,
    upi_app = p_upi_app,
    occurred_at = coalesce(p_occurred_at, occurred_at),
    note = nullif(trim(coalesce(p_note, '')), ''),
    status = case when v_count > 0 then 'tagged' else 'untagged' end::public.txn_status
  where id = v_txn;
  return v_txn;
end;
$$;

create function public.set_transfer(p_id uuid, p_is_transfer boolean)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.transactions set is_transfer = coalesce(p_is_transfer, false)
  where id = p_id and user_id = auth.uid();
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- The one place spend is defined: debits that aren't transfers, one row per item line
-- (a payment without items gives one row with no item, for its full amount).
-- ---------------------------------------------------------------------------------------------

create view public.spend_lines with (security_invoker = true) as
select
  t.id as transaction_id,
  t.user_id,
  t.occurred_at,
  t.shop_id,
  t.upi_app,
  t.status,
  t.is_sample,
  l.id as line_id,
  l.item_id,
  i.category_id,
  coalesce(l.quantity, 1) as quantity,
  coalesce(l.amount_paise, t.amount_paise) as amount_paise
from public.transactions t
left join public.item_lines l on l.transaction_id = t.id
left join public.items i on i.id = l.item_id
where t.direction = 'debit' and not t.is_transfer;

revoke all on public.spend_lines from anon;
grant select on public.spend_lines to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Sample data (demo). Removed again in a later milestone; nothing else depends on it.
-- ---------------------------------------------------------------------------------------------

/** One sample payment. Lines: [{name, cat, qty, amount}] in paise. */
create function public._sample_payment(
  p_user uuid, p_at timestamptz, p_shop text, p_app public.upi_app, p_lines jsonb,
  p_source public.txn_source default 'manual', p_transfer boolean default false, p_total bigint default null
)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_txn uuid;
  v_line jsonb;
  v_total bigint;
begin
  if p_at > now() then
    return;
  end if;
  select coalesce(p_total, sum((l ->> 'amount')::bigint)) into v_total from jsonb_array_elements(p_lines) l;
  insert into public.transactions
    (user_id, amount_paise, direction, occurred_at, shop_id, upi_app, source, status, is_transfer, is_sample)
  values
    (p_user, v_total, 'debit', p_at, public._resolve_shop(p_user, p_shop, true), p_app, p_source,
     case when jsonb_array_length(p_lines) > 0 then 'tagged' else 'untagged' end::public.txn_status,
     p_transfer, true)
  returning id into v_txn;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    insert into public.item_lines (user_id, transaction_id, item_id, quantity, unit_price_paise, amount_paise)
    values (
      p_user, v_txn,
      public._resolve_item(p_user, null, v_line ->> 'name', v_line ->> 'cat', true),
      coalesce((v_line ->> 'qty')::numeric, 1),
      ((v_line ->> 'amount')::bigint / coalesce((v_line ->> 'qty')::numeric, 1))::bigint,
      (v_line ->> 'amount')::bigint
    );
  end loop;
end;
$$;

create function public.load_sample_data()
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_today timestamp := date_trunc('day', now() at time zone 'Asia/Kolkata');
  d int;
  v_shops uuid[];
  v_count int;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if exists (select 1 from public.transactions where user_id = v_user and is_sample) then
    raise exception 'Sample data is already loaded' using errcode = '22023';
  end if;

  for d in 0..34 loop
    -- Daily milk (skips one day in six), chai, cigarettes, lunch, metro and auto rides.
    if d % 6 <> 5 then
      perform public._sample_payment(v_user, ((v_today - make_interval(days => d)) + time '08:10') at time zone 'Asia/Kolkata',
        'Sharma General Store', 'navi', '[{"name":"Milk","cat":"Groceries","amount":3000}]');
    end if;
    if d % 3 = 1 then
      perform public._sample_payment(v_user, ((v_today - make_interval(days => d)) + time '16:30') at time zone 'Asia/Kolkata',
        'Raju Chai Point', 'navi', '[{"name":"Chai","cat":"Food & drinks","amount":2000}]');
    end if;
    if d % 3 = 0 then
      perform public._sample_payment(v_user, ((v_today - make_interval(days => d)) + time '21:05') at time zone 'Asia/Kolkata',
        'Raju Paan Bhandar', 'bhim', '[{"name":"Cigarettes","cat":"Habits","qty":2,"amount":4000}]');
    end if;
    if d % 4 = 1 then
      perform public._sample_payment(v_user, ((v_today - make_interval(days => d)) + time '13:20') at time zone 'Asia/Kolkata',
        'Annapurna Canteen', 'gpay', '[{"name":"Lunch","cat":"Food & drinks","amount":15000}]');
    end if;
    if d % 7 = 2 then
      perform public._sample_payment(v_user, ((v_today - make_interval(days => d)) + time '09:00') at time zone 'Asia/Kolkata',
        'Delhi Metro', 'phonepe', '[{"name":"Metro","cat":"Transport","amount":50000}]');
    end if;
    if d % 5 = 4 then
      perform public._sample_payment(v_user, ((v_today - make_interval(days => d)) + time '19:40') at time zone 'Asia/Kolkata',
        'Uber Auto', 'gpay', '[{"name":"Auto / cab","cat":"Transport","amount":12000}]');
    end if;
  end loop;

  -- Bills.
  perform public._sample_payment(v_user, ((v_today - interval '8 days') + time '11:00') at time zone 'Asia/Kolkata',
    'Airtel', 'gpay', '[{"name":"Mobile recharge","cat":"Bills & recharge","amount":29900}]');
  perform public._sample_payment(v_user, ((v_today - interval '15 days') + time '10:15') at time zone 'Asia/Kolkata',
    'BSES Rajdhani', 'phonepe', '[{"name":"Electricity","cat":"Bills & recharge","amount":184000}]');

  -- Quick-commerce orders split into items, delivery fee and tip.
  perform public._sample_payment(v_user, ((v_today - interval '3 days') + time '20:45') at time zone 'Asia/Kolkata',
    'Zepto', 'phonepe', '[{"name":"Snacks","cat":"Food & drinks","amount":15000},{"name":"Milk","cat":"Groceries","qty":2,"amount":6200},{"name":"Fruits","cat":"Groceries","amount":8000},{"name":"Delivery fee","cat":"Other","amount":2500},{"name":"Tip","cat":"Other","amount":1000}]');
  perform public._sample_payment(v_user, ((v_today - interval '12 days') + time '18:10') at time zone 'Asia/Kolkata',
    'Blinkit', 'gpay', '[{"name":"Groceries","cat":"Groceries","amount":54000},{"name":"Snacks","cat":"Food & drinks","amount":9000},{"name":"Delivery fee","cat":"Other","amount":1500}]');
  perform public._sample_payment(v_user, ((v_today - interval '24 days') + time '22:05') at time zone 'Asia/Kolkata',
    'Zepto', 'phonepe', '[{"name":"Snacks","cat":"Food & drinks","amount":12000},{"name":"Coffee","cat":"Food & drinks","amount":25000},{"name":"Fruits","cat":"Groceries","amount":6000},{"name":"Delivery fee","cat":"Other","amount":2500}]');

  -- Transfers to friends: not spending.
  perform public._sample_payment(v_user, ((v_today - interval '6 days') + time '22:30') at time zone 'Asia/Kolkata',
    'Rahul Verma', 'gpay', '[]', 'manual', true, 200000);
  perform public._sample_payment(v_user, ((v_today - interval '20 days') + time '09:45') at time zone 'Asia/Kolkata',
    'Priya Sharma', 'phonepe', '[]', 'manual', true, 600000);

  -- Payments still waiting for items (Inbox).
  perform public._sample_payment(v_user, ((v_today - interval '1 day') + time '14:10') at time zone 'Asia/Kolkata',
    'Ganesh Medical', 'phonepe', '[]', 'manual', false, 21200);
  perform public._sample_payment(v_user, ((v_today - interval '2 days') + time '12:40') at time zone 'Asia/Kolkata',
    'PAYTM MERCHANT 8821', 'gpay', '[]', 'manual', false, 34900);
  perform public._sample_payment(v_user, ((v_today - interval '9 days') + time '21:20') at time zone 'Asia/Kolkata',
    'Swiggy', 'navi', '[]', 'manual', false, 42600);

  -- The same canteen lunch again from a bank statement a day later: a possible duplicate.
  perform public._sample_payment(v_user, ((v_today - interval '4 days') + time '00:05') at time zone 'Asia/Kolkata',
    'Annapurna Canteen', 'gpay', '[]', 'statement', false, 15000);

  select array_agg(distinct t.shop_id) into v_shops
  from public.transactions t where t.user_id = v_user and t.is_sample and t.shop_id is not null;
  perform public._rebuild_shop_memory(v_user, v_shops);

  select count(*) into v_count from public.transactions where user_id = v_user and is_sample;
  return v_count;
end;
$$;

create function public.remove_sample_data()
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_shops uuid[];
  v_count int;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select array_agg(distinct t.shop_id) into v_shops
  from public.transactions t where t.user_id = v_user and t.is_sample and t.shop_id is not null;

  delete from public.transactions where user_id = v_user and is_sample;
  get diagnostics v_count = row_count;

  -- A sample shop or item that the user has since used for a real payment becomes theirs.
  update public.shops s set is_sample = false
  where s.user_id = v_user and s.is_sample
    and exists (select 1 from public.transactions t where t.shop_id = s.id);
  delete from public.shops where user_id = v_user and is_sample;

  update public.items i set is_sample = false
  where i.user_id = v_user and i.is_sample
    and (exists (select 1 from public.item_lines l where l.item_id = i.id)
         or exists (select 1 from public.goals g where g.item_id = i.id));
  delete from public.items where user_id = v_user and is_sample;

  -- Real shops that sample payments touched: count only the user's own payments again.
  perform public._rebuild_shop_memory(v_user, coalesce(v_shops, '{}'));
  return v_count;
end;
$$;

-- Callable only by signed-in users (anon never).
revoke execute on function public._resolve_shop(uuid, text, boolean) from public, anon;
revoke execute on function public._resolve_item(uuid, uuid, text, text, boolean) from public, anon;
revoke execute on function public._rebuild_shop_memory(uuid, uuid[]) from public, anon;
revoke execute on function public._check_lines(bigint, jsonb) from public, anon;
revoke execute on function public.update_payment(uuid, bigint, text, public.upi_app, timestamptz, text, jsonb) from public, anon;
revoke execute on function public.set_transfer(uuid, boolean) from public, anon;
revoke execute on function public._sample_payment(uuid, timestamptz, text, public.upi_app, jsonb, public.txn_source, boolean, bigint) from public, anon;
revoke execute on function public.load_sample_data() from public, anon;
revoke execute on function public.remove_sample_data() from public, anon;
grant execute on function public._resolve_shop(uuid, text, boolean) to authenticated;
grant execute on function public._resolve_item(uuid, uuid, text, text, boolean) to authenticated;
grant execute on function public._rebuild_shop_memory(uuid, uuid[]) to authenticated;
grant execute on function public._check_lines(bigint, jsonb) to authenticated;
grant execute on function public.update_payment(uuid, bigint, text, public.upi_app, timestamptz, text, jsonb) to authenticated;
grant execute on function public.set_transfer(uuid, boolean) to authenticated;
grant execute on function public._sample_payment(uuid, timestamptz, text, public.upi_app, jsonb, public.txn_source, boolean, bigint) to authenticated;
grant execute on function public.load_sample_data() to authenticated;
grant execute on function public.remove_sample_data() to authenticated;
