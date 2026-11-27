-- Demo only: spread the sample over two full months so "vs last month" compares like with like
-- (replaces load_sample_data; remove_sample_data is unchanged).

create or replace function public.load_sample_data()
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

  for d in 0..64 loop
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

  -- Bills, this month and last.
  perform public._sample_payment(v_user, ((v_today - interval '38 days') + time '11:00') at time zone 'Asia/Kolkata',
    'Airtel', 'gpay', '[{"name":"Mobile recharge","cat":"Bills & recharge","amount":29900}]');
  perform public._sample_payment(v_user, ((v_today - interval '45 days') + time '10:15') at time zone 'Asia/Kolkata',
    'BSES Rajdhani', 'phonepe', '[{"name":"Electricity","cat":"Bills & recharge","amount":213000}]');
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

  perform public._sample_payment(v_user, ((v_today - interval '41 days') + time '19:30') at time zone 'Asia/Kolkata',
    'Zepto', 'phonepe', '[{"name":"Snacks","cat":"Food & drinks","amount":18000},{"name":"Coffee","cat":"Food & drinks","amount":25000},{"name":"Delivery fee","cat":"Other","amount":2500}]');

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
