-- Review fixes for quick add (replaces save_manual_payment; signature and grants unchanged):
-- * typing the name of a merged item uses the item it was merged into; an archived item is restored
-- * a shop or item created by a concurrent save is reused instead of failing on the unique name

create or replace function public.save_manual_payment(
  p_amount_paise bigint,
  p_shop_name text,
  p_upi_app public.upi_app,
  p_note text,
  p_lines jsonb,
  p_occurred_at timestamptz default now()
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_shop_name text := regexp_replace(trim(coalesce(p_shop_name, '')), '\s+', ' ', 'g');
  v_shop uuid;
  v_txn uuid;
  v_other uuid;
  v_line jsonb;
  v_item uuid;
  v_line_amount bigint;
  v_sum bigint := 0;
  v_count int := jsonb_array_length(coalesce(p_lines, '[]'::jsonb));
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Amount must be more than zero' using errcode = '22023';
  end if;
  if v_shop_name = '' then
    raise exception 'Shop name is required' using errcode = '22023';
  end if;

  -- Validate the split before writing anything.
  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_line_amount := (v_line ->> 'amount_paise')::bigint;
    if v_line_amount is null or v_line_amount <= 0 then
      raise exception 'Each item needs an amount above zero' using errcode = '22023';
    end if;
    v_sum := v_sum + v_line_amount;
  end loop;
  if v_count > 0 and v_sum <> p_amount_paise then
    raise exception 'Item amounts must add up to the payment total' using errcode = '22023';
  end if;

  -- Find the shop by name or alias (case-insensitive), else create it.
  select s.id into v_shop
  from public.shops s
  where s.user_id = v_user
    and (lower(s.display_name) = lower(v_shop_name)
         or exists (select 1 from unnest(s.aliases) a where lower(a) = lower(v_shop_name)))
  order by (lower(s.display_name) = lower(v_shop_name)) desc
  limit 1;
  if v_shop is null then
    -- A concurrent save may create the same shop first: don't fail, reuse it.
    insert into public.shops (user_id, display_name) values (v_user, v_shop_name)
    on conflict (user_id, lower(display_name)) do nothing
    returning id into v_shop;
    if v_shop is null then
      select s.id into v_shop from public.shops s
      where s.user_id = v_user and lower(s.display_name) = lower(v_shop_name);
    end if;
  end if;

  insert into public.transactions
    (user_id, amount_paise, direction, occurred_at, shop_id, upi_app, source, status, note)
  values
    (v_user, p_amount_paise, 'debit', coalesce(p_occurred_at, now()), v_shop, p_upi_app, 'manual',
     case when v_count > 0 then 'tagged' else 'untagged' end::public.txn_status,
     nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_txn;

  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_line_amount := (v_line ->> 'amount_paise')::bigint;
    v_item := null;

    if v_line ? 'item_id' and nullif(v_line ->> 'item_id', '') is not null then
      select i.id into v_item from public.items i
      where i.id = (v_line ->> 'item_id')::uuid and i.user_id = v_user;
      if v_item is null then
        raise exception 'Unknown item' using errcode = '22023';
      end if;
    else
      -- New name: reuse an existing item with the same name (any case), else create it under "Other".
      select i.id into v_item from public.items i
      where i.user_id = v_user
        and lower(i.name) = lower(regexp_replace(trim(v_line ->> 'item_name'), '\s+', ' ', 'g'));
      if v_item is not null then
        -- A merged item counts as the item it was merged into; an archived one comes back.
        select coalesce(i.merged_into_id, i.id) into v_item from public.items i where i.id = v_item;
        update public.items set archived_at = null
        where id = v_item and archived_at is not null and merged_into_id is null;
      end if;
      if v_item is null then
        if coalesce(trim(v_line ->> 'item_name'), '') = '' then
          raise exception 'Each item needs a name' using errcode = '22023';
        end if;
        if v_other is null then
          select c.id into v_other from public.categories c
          where c.user_id = v_user and c.name = 'Other' limit 1;
        end if;
        insert into public.items (user_id, name, category_id)
        values (v_user, regexp_replace(trim(v_line ->> 'item_name'), '\s+', ' ', 'g'), v_other)
        on conflict (user_id, lower(name)) do nothing
        returning id into v_item;
        if v_item is null then
          select i.id into v_item from public.items i
          where i.user_id = v_user
            and lower(i.name) = lower(regexp_replace(trim(v_line ->> 'item_name'), '\s+', ' ', 'g'));
        end if;
      end if;
    end if;

    insert into public.item_lines (user_id, transaction_id, item_id, quantity, unit_price_paise, amount_paise)
    values (v_user, v_txn, v_item, 1, v_line_amount, v_line_amount);

    insert into public.shop_memory (user_id, shop_id, item_id, times_seen, last_amount_paise, last_upi_app, updated_at)
    values (v_user, v_shop, v_item, 1, v_line_amount, p_upi_app, now())
    on conflict (shop_id, item_id) do update
      set times_seen = public.shop_memory.times_seen + 1,
          last_amount_paise = excluded.last_amount_paise,
          last_upi_app = excluded.last_upi_app,
          updated_at = now();
  end loop;

  return v_txn;
end;
$$;
