-- Review fixes for M3 (replaces two functions; signatures and grants unchanged):
-- * update_payment keeps each item's quantity when a payment is edited
-- * _resolve_item no longer un-archives the user's items while loading sample data

create or replace function public._resolve_item(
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
    -- Typing an archived item's name brings it back, but loading sample data never does.
    if not p_sample then
      update public.items set archived_at = null
      where id = v_item and archived_at is not null and merged_into_id is null;
    end if;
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

create or replace function public.update_payment(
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
  v_item uuid;
  v_qty numeric;
  v_amount bigint;
  v_old jsonb;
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

  -- Remember quantities, so editing other details never turns "Cigarettes x 2" into x 1.
  select coalesce(jsonb_object_agg(l.item_id::text, l.quantity), '{}'::jsonb) into v_old
  from public.item_lines l where l.transaction_id = v_txn and l.item_id is not null;

  delete from public.item_lines where transaction_id = v_txn;
  for v_line in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    v_item := public._resolve_item(v_user, nullif(v_line ->> 'item_id', '')::uuid, v_line ->> 'item_name');
    v_amount := (v_line ->> 'amount_paise')::bigint;
    v_qty := coalesce((v_old ->> v_item::text)::numeric, 1);
    insert into public.item_lines (user_id, transaction_id, item_id, quantity, unit_price_paise, amount_paise)
    values (v_user, v_txn, v_item, v_qty, round(v_amount / v_qty)::bigint, v_amount);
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
