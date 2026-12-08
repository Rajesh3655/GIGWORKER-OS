create domain public.inr_paise as bigint check (value between 0 and 100000000);

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 100),
  city text not null check (char_length(trim(city)) between 1 and 100),
  locale text not null default 'en' check (locale in ('en', 'kn', 'hi')),
  vehicle text not null check (vehicle in ('Bicycle', 'Motorcycle', 'Scooter', 'Electric two-wheeler', 'Car', 'Other')),
  daily_target public.inr_paise,
  savings_target public.inr_paise,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platforms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  provider text not null check (provider in ('swiggy','zomato','rapido','zepto','blinkit','amazon-flex','flipkart','independent','other')),
  name text not null check (char_length(trim(name)) between 1 and 60),
  enabled boolean not null default true,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  check (enabled or not is_primary)
);
create unique index platforms_unique_name on public.platforms (user_id, lower(trim(name)));

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform_id uuid not null,
  filename text not null check (char_length(filename) between 1 and 255),
  imported integer not null default 0 check (imported >= 0),
  duplicates integer not null default 0 check (duplicates >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, platform_id) references public.platforms(user_id, id) deferrable initially deferred
);

create table public.earnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform_id uuid not null,
  work_date date not null check (work_date >= date '1900-01-01' and work_date <= (now() at time zone 'Asia/Kolkata')::date),
  base public.inr_paise not null default 0,
  incentives public.inr_paise not null default 0,
  bonuses public.inr_paise not null default 0,
  tips public.inr_paise not null default 0,
  other public.inr_paise not null default 0,
  deductions public.inr_paise not null default 0,
  minutes integer not null default 0 check (minutes between 0 and 1440),
  deliveries integer not null default 0 check (deliveries between 0 and 9999),
  notes text not null default '' check (char_length(notes) <= 500),
  source text not null default 'manual' check (source in ('manual','imported','confirmed','estimated')),
  import_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, platform_id) references public.platforms(user_id, id) deferrable initially deferred,
  foreign key (user_id, import_id) references public.imports(user_id, id) deferrable initially deferred,
  constraint earnings_no_duplicates unique (user_id, platform_id, work_date, base, incentives, bonuses, tips, other, deductions, minutes, deliveries, notes)
);
create index earnings_date on public.earnings (user_id, work_date, id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform_id uuid,
  work_date date not null check (work_date >= date '1900-01-01' and work_date <= (now() at time zone 'Asia/Kolkata')::date),
  amount public.inr_paise not null check (amount > 0),
  category text not null check (category in ('Petrol','Diesel','EV charging','Vehicle servicing','Vehicle repairs','Tyres','Mobile recharge','Internet','Food','Parking','Insurance','Other')),
  payment text not null check (payment in ('Cash','UPI','Card','Bank transfer','Other')),
  notes text not null default '' check (char_length(notes) <= 500),
  receipt_path text check (receipt_path is null or receipt_path ~ ('^' || user_id::text || '/[a-f0-9-]+\.(jpg|png|webp)$')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, platform_id) references public.platforms(user_id, id) deferrable initially deferred
);
create index expenses_date on public.expenses (user_id, work_date, id);

create table public.day_reviews (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  work_date date not null check (work_date >= date '1900-01-01' and work_date <= (now() at time zone 'Asia/Kolkata')::date),
  created_at timestamptz not null default now(),
  primary key (user_id, work_date)
);

do $$
declare table_name text;
begin
  foreach table_name in array array['profiles','platforms','earnings','expenses','day_reviews','imports'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
    execute format('create policy ownership on public.%I to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', table_name);
  end loop;
end;
$$;

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
do $$
declare table_name text;
begin
  foreach table_name in array array['profiles','platforms','earnings','expenses'] loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', table_name);
  end loop;
end;
$$;

create function public.invalidate_review() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    delete from public.day_reviews where user_id = old.user_id and work_date = old.work_date;
  end if;
  if tg_op <> 'DELETE' then
    delete from public.day_reviews where user_id = new.user_id and work_date = new.work_date;
  end if;
  return null;
end;
$$;
create trigger expenses_changed after insert or update or delete on public.expenses
for each row execute function public.invalidate_review();
create trigger earnings_changed after insert or update or delete on public.earnings
for each row execute function public.invalidate_review();

create unique index platforms_one_primary on public.platforms(user_id) where is_primary;

create function public.set_primary(p_platform uuid) returns void language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 0));
  update public.platforms set is_primary = false where user_id = auth.uid() and is_primary;
  update public.platforms set is_primary = true where user_id = auth.uid() and id = p_platform and enabled;
  if not found then raise exception 'Select an active platform'; end if;
end;
$$;

create function public.import_earnings(p_platform uuid, p_filename text, p_rows jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  batch uuid;
  inserted integer;
  total integer := jsonb_array_length(p_rows);
begin
  if total is null or total < 1 or total > 500 then raise exception 'Import 1 to 500 rows'; end if;
  if not exists (select 1 from public.platforms where user_id = auth.uid() and id = p_platform and enabled) then
    raise exception 'Select an active platform';
  end if;
  insert into public.imports (platform_id, filename) values (p_platform, p_filename) returning id into batch;
  insert into public.earnings (platform_id, import_id, source, work_date, base, incentives, bonuses, tips, other, deductions, minutes, deliveries, notes)
  select p_platform, batch, 'imported', r.work_date, r.base, r.incentives, r.bonuses, r.tips, r.other, r.deductions, r.minutes, r.deliveries, r.notes
  from jsonb_to_recordset(p_rows) as r(work_date date, base bigint, incentives bigint, bonuses bigint, tips bigint, other bigint, deductions bigint, minutes integer, deliveries integer, notes text)
  on conflict on constraint earnings_no_duplicates do nothing;
  get diagnostics inserted = row_count;
  update public.imports set imported = inserted, duplicates = total - inserted where id = batch;
  return jsonb_build_object('imported', inserted, 'duplicates', total - inserted);
end;
$$;

revoke execute on function public.set_primary(uuid), public.import_earnings(uuid,text,jsonb) from public, anon;
grant execute on function public.set_primary(uuid), public.import_earnings(uuid,text,jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts','receipts',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy receipt_read on storage.objects for select to authenticated
using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy receipt_insert on storage.objects for insert to authenticated
with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy receipt_delete on storage.objects for delete to authenticated
using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create function public.complete_onboarding(p_profile jsonb, p_platforms jsonb, p_primary text)
returns void language plpgsql set search_path = '' as $$
begin
  if jsonb_array_length(p_platforms) not between 1 and 9 then raise exception 'Select at least one platform'; end if;
  insert into public.profiles (full_name, city, locale, vehicle, daily_target, savings_target)
  select p.full_name, p.city, p.locale, p.vehicle, p.daily_target, p.savings_target
  from jsonb_to_record(p_profile) as p(full_name text, city text, locale text, vehicle text, daily_target bigint, savings_target bigint);
  insert into public.platforms (provider, name, is_primary)
  select p.provider, p.name, p.provider = p_primary
  from jsonb_to_recordset(p_platforms) as p(provider text, name text);
  if not exists (select 1 from public.platforms where user_id = auth.uid() and is_primary) then
    raise exception 'Select a primary platform';
  end if;
end;
$$;
revoke execute on function public.complete_onboarding(jsonb,jsonb,text) from public, anon;
grant execute on function public.complete_onboarding(jsonb,jsonb,text) to authenticated;

create table public.assistant_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null
);
alter table public.assistant_limits enable row level security;
revoke all on public.assistant_limits from public, anon, authenticated;

create function public.reserve_assistant_request() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  insert into public.assistant_limits (user_id, requested_at) values (auth.uid(), now())
  on conflict (user_id) do update set requested_at = excluded.requested_at
    where public.assistant_limits.requested_at < now() - interval '1 minute';
  if not found then raise exception 'Try again in a minute'; end if;
end;
$$;
revoke execute on function public.reserve_assistant_request() from public, anon;
grant execute on function public.reserve_assistant_request() to authenticated;
