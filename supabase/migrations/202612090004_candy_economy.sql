-- Additive V2 economy. Progress and family customizations are preserved.
create table public.candy_reward_settings (
 child_id uuid primary key references public.children(id) on delete cascade,
 reward_per_room integer not null default 50 check(reward_per_room between 0 and 1000000),
 shop_enabled boolean not null default false, shop_available_from date,
 delivery_occasion text not null default 'Новогодний праздник' check(length(delivery_occasion) between 1 and 120),
 holiday_date date not null default ((date_trunc('year',now())+interval '1 year - 1 day')::date),
 candy_sound boolean not null default true, celebrations boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.mission_candy_rewards (
 child_id uuid not null references public.children(id) on delete cascade,
 day integer not null references public.characters(day), reward_per_room integer not null check(reward_per_room between 0 and 1000000), primary key(child_id,day)
);
create table public.gifts (
 id uuid primary key default gen_random_uuid(), parent_id uuid not null references public.profiles(id),
 child_id uuid not null references public.children(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 120), description text not null default '' check(length(description)<=2000),
 image_path text, candy_price integer not null check(candy_price between 1 and 100000000),
 available_quantity integer check(available_quantity between 0 and 10000), allow_multiple_redemptions boolean not null default false,
 status text not null default 'draft' check(status in ('draft','active','hidden','archived')),
 available_from date, available_until date, delivery_occasion text not null default 'Новогодний праздник' check(length(delivery_occasion) between 1 and 120),
 parent_committed boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz,
 check(available_until is null or available_from is null or available_until>=available_from),
 check(status<>'active' or parent_committed)
);
create index gifts_child_idx on public.gifts(child_id,status);
create index gifts_parent_idx on public.gifts(parent_id);
create table public.gift_redemptions (
 id uuid primary key default gen_random_uuid(), child_id uuid not null references public.children(id) on delete cascade,
 gift_id uuid references public.gifts(id) on delete set null, candy_price_paid integer not null check(candy_price_paid>0),
 gift_name_snapshot text not null, gift_description_snapshot text not null, gift_image_snapshot text,
 delivery_occasion text not null, holiday_date date not null, parent_committed boolean not null,
 public_status text not null default 'selected' check(public_status in ('selected','workshop','received','cancelled')),
 redeemed_at timestamptz not null default now(), redemption_request_id uuid not null,
 cancelled_at timestamptz, unique(child_id,redemption_request_id)
);
create index redemptions_child_idx on public.gift_redemptions(child_id,redeemed_at);
create index redemptions_gift_idx on public.gift_redemptions(gift_id);
create table public.gift_fulfillment (
 redemption_id uuid primary key references public.gift_redemptions(id) on delete cascade,
 parent_id uuid not null references public.profiles(id),
 private_status text not null default 'chosen' check(private_status in ('chosen','purchased','wrapped','ready','delivered','cancelled')),
 private_notes text not null default '' check(length(private_notes)<=4000), purchased_at timestamptz, wrapped_at timestamptz, delivered_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index fulfillment_parent_idx on public.gift_fulfillment(parent_id);
create table public.candy_transactions (
 id uuid primary key default gen_random_uuid(), child_id uuid not null references public.children(id) on delete cascade,
 transaction_type text not null check(transaction_type in ('mission_reward','migration_reward','gift_redemption','gift_refund','reward_reversal')),
 signed_amount integer not null check(signed_amount between -100000000 and 100000000),
 mission_progress_id uuid references public.mission_progress(id) on delete cascade,
 completion_event_id uuid, gift_redemption_id uuid references public.gift_redemptions(id) on delete cascade,
 reward_per_room integer, idempotency_key text not null check(length(idempotency_key)<=160), description text not null,
 created_at timestamptz not null default now(), unique(child_id,idempotency_key),
 check((transaction_type in ('mission_reward','migration_reward','gift_refund') and signed_amount>=0)
 or (transaction_type in ('gift_redemption','reward_reversal') and signed_amount<=0)),
 check(transaction_type not in ('mission_reward','migration_reward','reward_reversal') or completion_event_id is not null),
 check(transaction_type not in ('gift_redemption','gift_refund') or gift_redemption_id is not null)
);
create unique index candy_completion_once_idx on public.candy_transactions(completion_event_id) where transaction_type in ('mission_reward','migration_reward');
create unique index candy_reversal_once_idx on public.candy_transactions(completion_event_id) where transaction_type='reward_reversal';
create unique index candy_refund_once_idx on public.candy_transactions(gift_redemption_id) where transaction_type='gift_refund';
create index candy_child_idx on public.candy_transactions(child_id,created_at);
create table public.favorite_gifts (
 child_id uuid primary key references public.children(id) on delete cascade, gift_id uuid not null references public.gifts(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table public.parent_notifications (
 id uuid primary key default gen_random_uuid(), parent_id uuid not null references public.profiles(id), child_id uuid not null references public.children(id) on delete cascade,
 notification_type text not null check(notification_type in ('gift_selected','budget_warning')), gift_id uuid references public.gifts(id) on delete cascade,
 related_redemption_id uuid references public.gift_redemptions(id) on delete cascade, read_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_parent_idx on public.parent_notifications(parent_id,read_at);
create unique index budget_warning_once_idx on public.parent_notifications(child_id,gift_id) where notification_type='budget_warning' and read_at is null;

create function public.initialize_candy_settings() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.candy_reward_settings(child_id) values(new.id) on conflict do nothing; return new; end $$;
create trigger initialize_candy_settings after insert on public.children for each row execute function public.initialize_candy_settings();
insert into public.candy_reward_settings(child_id) select id from public.children on conflict do nothing;
-- One historical credit for each existing valid approval, stable across repeated backfills.
create function public.backfill_candy_rewards() returns integer language plpgsql security definer set search_path='' as $$
declare n integer; begin
 insert into public.candy_transactions(child_id,transaction_type,signed_amount,mission_progress_id,completion_event_id,reward_per_room,idempotency_key,description)
 select p.child_id,'migration_reward',150,p.id,p.completion_event_id,50,'migration:'||p.completion_event_id,'Награда за доброе дело: '||c.name
 from public.mission_progress p join public.characters c on c.day=p.day
 where p.status='completed' and p.completion_event_id is not null
 and not exists(select 1 from public.candy_transactions t where t.completion_event_id=p.completion_event_id and t.transaction_type in ('mission_reward','migration_reward'))
 on conflict do nothing;
 get diagnostics n=row_count; return n;
end $$;
select public.backfill_candy_rewards();

create function public.candy_balance(p_child uuid) returns bigint language sql stable security definer set search_path='' as $$
 select case when public.can_access_child(p_child) then coalesce((select sum(signed_amount) from public.candy_transactions where child_id=p_child),0) else null end
$$;
create function public.candy_potential(p_child uuid,p_deadline date default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; begin
 if not public.can_access_child(p_child) then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 select jsonb_build_object('balance',public.candy_balance(p_child),
 'earned',coalesce((select sum(signed_amount) from public.candy_transactions where child_id=p_child and transaction_type in ('mission_reward','migration_reward','reward_reversal')),0),
 'spent',-coalesce((select sum(signed_amount) from public.candy_transactions where child_id=p_child and transaction_type in ('gift_redemption','gift_refund')),0),
 'completed',(select count(*) from public.mission_progress where child_id=p_child and status='completed'),
 'reward_per_room',s.reward_per_room,'daily_reward',s.reward_per_room*3,
 'future',coalesce((select jsonb_agg(jsonb_build_object('day',m.day,'amount',coalesce(o.reward_per_room,s.reward_per_room)*3,
 'available_on',case when m.manual_unlock then (now() at time zone c.timezone)::date else greatest((now() at time zone c.timezone)::date,c.adventure_start_date+(m.day-1)) end) order by case when m.manual_unlock then (now() at time zone c.timezone)::date else greatest((now() at time zone c.timezone)::date,c.adventure_start_date+(m.day-1)) end,m.day)
 from public.mission_progress p join public.daily_missions m using(child_id,day) left join public.mission_candy_rewards o on o.child_id=p.child_id and o.day=p.day
 where p.child_id=p_child and p.status<>'completed' and (p_deadline is null or (p_deadline>=(now() at time zone c.timezone)::date and (m.manual_unlock or c.adventure_start_date+(m.day-1)<=p_deadline)))),'[]'::jsonb)) into result
 from public.candy_reward_settings s join public.children c on c.id=s.child_id where s.child_id=p_child;
 return result;
end $$;
create function public.gift_visible(p_gift uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.gifts g join public.children c on c.id=g.child_id join public.candy_reward_settings s on s.child_id=c.id
 where g.id=p_gift and public.can_access_child(c.id) and g.status='active' and g.parent_committed and s.shop_enabled
 and (s.shop_available_from is null or s.shop_available_from<=(now() at time zone c.timezone)::date)
 and (g.available_from is null or g.available_from<=(now() at time zone c.timezone)::date)
 and (g.available_until is null or g.available_until>=(now() at time zone c.timezone)::date))
$$;
create function public.warn_gift_budgets(p_child uuid) returns void language plpgsql security definer set search_path='' as $$
declare g record; p jsonb; maximum bigint; begin
 for g in select * from public.gifts where child_id=p_child and status='active' and coalesce(available_quantity,1)>0 loop
 p:=public.candy_potential(p_child,g.available_until);
 select coalesce(sum((value->>'amount')::bigint),0)+(p->>'balance')::bigint into maximum from jsonb_array_elements(p->'future');
 if g.candy_price>maximum then
 insert into public.parent_notifications(parent_id,child_id,notification_type,gift_id) values(g.parent_id,p_child,'budget_warning',g.id) on conflict do nothing;
 end if;
 end loop;
end $$;

create or replace function public.approve_mission(p_child uuid,p_day integer) returns void language plpgsql security definer set search_path='' as $$
declare p public.mission_progress; reward integer; begin
 perform public.require_owner(p_child);
 perform 1 from public.children where id=p_child for update;
 if not public.day_unlocked(p_child,p_day) then raise exception 'DAY_LOCKED'; end if;
 select * into strict p from public.mission_progress where child_id=p_child and day=p_day for update;
 if p.status='completed' then return; end if;
 select coalesce(o.reward_per_room,s.reward_per_room) into reward from public.candy_reward_settings s left join public.mission_candy_rewards o on o.child_id=s.child_id and o.day=p_day where s.child_id=p_child;
 p.completion_event_id:=gen_random_uuid();
 update public.mission_progress set status='completed',approved_at=now(),approved_by=auth.uid(),completion_event_id=p.completion_event_id where id=p.id;
 insert into public.candy_transactions(child_id,transaction_type,signed_amount,mission_progress_id,completion_event_id,reward_per_room,idempotency_key,description)
 select p_child,'mission_reward',reward*3,p.id,p.completion_event_id,reward,'reward:'||p.completion_event_id,'Награда за доброе дело: '||name from public.characters where day=p_day;
end $$;
create or replace function public.reverse_approval(p_child uuid,p_day integer) returns void language plpgsql security definer set search_path='' as $$
declare p public.mission_progress; reward integer; begin
 perform public.require_owner(p_child); perform 1 from public.children where id=p_child for update;
 select * into strict p from public.mission_progress where child_id=p_child and day=p_day for update;
 if p.status<>'completed' then return; end if;
 select signed_amount into reward from public.candy_transactions where completion_event_id=p.completion_event_id and transaction_type in ('mission_reward','migration_reward');
 if reward is null then raise exception 'REWARD_HISTORY_MISSING'; end if;
 if public.candy_balance(p_child)<reward then raise exception 'REWARD_ALREADY_SPENT_CANCEL_GIFT_FIRST'; end if;
 insert into public.candy_transactions(child_id,transaction_type,signed_amount,mission_progress_id,completion_event_id,idempotency_key,description)
 values(p_child,'reward_reversal',-reward,p.id,p.completion_event_id,'reversal:'||p.completion_event_id,'Подтверждение доброго дела отменено');
 update public.mission_progress set status='not_started',submitted_at=null,approved_at=null,approved_by=null,completion_event_id=null where id=p.id;
 perform public.warn_gift_budgets(p_child);
end $$;
create or replace function public.reset_progress(p_child uuid) returns void language plpgsql security definer set search_path='' as $$
declare d integer; begin
 perform public.require_owner(p_child); perform 1 from public.children where id=p_child for update;
 if exists(select 1 from public.gift_redemptions where child_id=p_child and cancelled_at is null) then raise exception 'RESET_HAS_GIFTS_CANCEL_UNDELIVERED_FIRST'; end if;
 for d in select day from public.mission_progress where child_id=p_child and status='completed' order by day loop perform public.reverse_approval(p_child,d); end loop;
 update public.mission_progress set status='not_started',submitted_at=null where child_id=p_child;
 update public.daily_missions set manual_unlock=false where child_id=p_child;
end $$;

create function public.save_reward_settings(p_child uuid,p_settings jsonb) returns void language plpgsql security definer set search_path='' as $$
declare item jsonb; begin
 perform public.require_owner(p_child); perform 1 from public.children where id=p_child for update;
 update public.candy_reward_settings set reward_per_room=(p_settings->>'reward_per_room')::integer,
 shop_enabled=(p_settings->>'shop_enabled')::boolean,shop_available_from=nullif(p_settings->>'shop_available_from','')::date,
 delivery_occasion=p_settings->>'delivery_occasion',holiday_date=(p_settings->>'holiday_date')::date,
 candy_sound=coalesce((p_settings->>'candy_sound')::boolean,true),celebrations=coalesce((p_settings->>'celebrations')::boolean,true) where child_id=p_child;
 delete from public.mission_candy_rewards where child_id=p_child;
 for item in select value from jsonb_array_elements(coalesce(p_settings->'overrides','[]'::jsonb)) loop
 insert into public.mission_candy_rewards(child_id,day,reward_per_room) values(p_child,(item->>'day')::integer,(item->>'reward_per_room')::integer);
 end loop;
 perform public.warn_gift_budgets(p_child);
end $$;
create function public.save_gift(p_child uuid,p_data jsonb,p_gift uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare g public.gifts; potential jsonb; maximum bigint; begin
 perform public.require_owner(p_child); perform 1 from public.children where id=p_child for update;
 if p_gift is not null then select * into g from public.gifts where id=p_gift and child_id=p_child for update; if not found then raise exception 'FORBIDDEN'; end if; end if;
 g.id:=coalesce(p_gift,gen_random_uuid()); g.parent_id:=auth.uid(); g.child_id:=p_child;
 g.name:=trim(p_data->>'name');g.description:=coalesce(p_data->>'description','');g.image_path:=nullif(p_data->>'image_path','');
 if g.image_path is not null and (g.image_path not like auth.uid()::text||'/'||p_child::text||'/%' or g.image_path !~ '^[0-9a-f-]+/[0-9a-f-]+/[0-9a-f-]+\.(webp|png|jpg|jpeg)$') then raise exception 'INVALID_IMAGE_PATH'; end if;
 g.candy_price:=(p_data->>'candy_price')::integer;g.available_quantity:=nullif(p_data->>'available_quantity','')::integer;
 g.allow_multiple_redemptions:=coalesce((p_data->>'allow_multiple_redemptions')::boolean,false);g.status:=coalesce(p_data->>'status','draft');
 g.available_from:=nullif(p_data->>'available_from','')::date;g.available_until:=nullif(p_data->>'available_until','')::date;
 g.delivery_occasion:=p_data->>'delivery_occasion';g.parent_committed:=coalesce((p_data->>'parent_committed')::boolean,false);
 if g.status='active' then
 if not g.parent_committed then raise exception 'PARENT_COMMITMENT_REQUIRED'; end if;
 potential:=public.candy_potential(p_child,g.available_until);
 select coalesce(sum((value->>'amount')::bigint),0)+(potential->>'balance')::bigint into maximum from jsonb_array_elements(potential->'future');
 if g.candy_price>maximum then raise exception 'GIFT_UNATTAINABLE' using detail=maximum::text; end if;
 end if;
 insert into public.gifts(id,parent_id,child_id,name,description,image_path,candy_price,available_quantity,allow_multiple_redemptions,status,available_from,available_until,delivery_occasion,parent_committed,archived_at)
 values(g.id,g.parent_id,g.child_id,g.name,g.description,g.image_path,g.candy_price,g.available_quantity,g.allow_multiple_redemptions,g.status,g.available_from,g.available_until,g.delivery_occasion,g.parent_committed,case when g.status='archived' then now() end)
 on conflict(id) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path,candy_price=excluded.candy_price,available_quantity=excluded.available_quantity,
 allow_multiple_redemptions=excluded.allow_multiple_redemptions,status=excluded.status,available_from=excluded.available_from,available_until=excluded.available_until,delivery_occasion=excluded.delivery_occasion,parent_committed=excluded.parent_committed,archived_at=excluded.archived_at;
 return g.id;
end $$;
create function public.favorite_gift(p_child uuid,p_gift uuid default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.can_access_child(p_child) or public.owns_child(p_child) then raise exception 'CHILD_SESSION_REQUIRED'; end if;
 if p_gift is null then delete from public.favorite_gifts where child_id=p_child; return; end if;
 if not exists(select 1 from public.gifts where id=p_gift and child_id=p_child) or not public.gift_visible(p_gift) then raise exception 'GIFT_UNAVAILABLE'; end if;
 insert into public.favorite_gifts(child_id,gift_id) values(p_child,p_gift) on conflict(child_id) do update set gift_id=excluded.gift_id,created_at=now();
end $$;
create function public.redeem_gift(p_child uuid,p_gift uuid,p_expected_price integer,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.gifts; r public.gift_redemptions; s public.candy_reward_settings; begin
 if not public.can_access_child(p_child) or public.owns_child(p_child) then raise exception 'CHILD_SESSION_REQUIRED' using errcode='42501'; end if;
 if p_request is null then raise exception 'REQUEST_ID_REQUIRED'; end if;
 perform 1 from public.children where id=p_child for update;
 select * into r from public.gift_redemptions where child_id=p_child and redemption_request_id=p_request;
 if found then if r.gift_id is distinct from p_gift then raise exception 'REQUEST_MISMATCH'; end if; return jsonb_build_object('code','OK','redemption',to_jsonb(r),'balance',public.candy_balance(p_child)); end if;
 select * into g from public.gifts where id=p_gift and child_id=p_child for update;
 if not found or not public.gift_visible(p_gift) then raise exception 'GIFT_UNAVAILABLE'; end if;
 if g.candy_price is distinct from p_expected_price then return jsonb_build_object('code','PRICE_CHANGED','price',g.candy_price); end if;
 if g.available_quantity=0 then raise exception 'OUT_OF_STOCK'; end if;
 if not g.allow_multiple_redemptions and exists(select 1 from public.gift_redemptions where child_id=p_child and gift_id=p_gift and cancelled_at is null) then raise exception 'GIFT_ALREADY_SELECTED'; end if;
 if public.candy_balance(p_child)<g.candy_price then raise exception 'INSUFFICIENT_CANDIES'; end if;
 select * into s from public.candy_reward_settings where child_id=p_child;
 insert into public.gift_redemptions(child_id,gift_id,candy_price_paid,gift_name_snapshot,gift_description_snapshot,gift_image_snapshot,delivery_occasion,holiday_date,parent_committed,redemption_request_id)
 values(p_child,p_gift,g.candy_price,g.name,g.description,g.image_path,g.delivery_occasion,s.holiday_date,g.parent_committed,p_request) returning * into r;
 insert into public.candy_transactions(child_id,transaction_type,signed_amount,gift_redemption_id,idempotency_key,description)
 values(p_child,'gift_redemption',-g.candy_price,r.id,'gift:'||r.id,'Выбран подарок: '||g.name);
 update public.gifts set available_quantity=available_quantity-1 where id=p_gift and available_quantity is not null;
 insert into public.gift_fulfillment(redemption_id,parent_id) values(r.id,g.parent_id);
 insert into public.parent_notifications(parent_id,child_id,notification_type,gift_id,related_redemption_id) values(g.parent_id,p_child,'gift_selected',g.id,r.id);
 perform public.warn_gift_budgets(p_child);
 return jsonb_build_object('code','OK','redemption',to_jsonb(r),'balance',public.candy_balance(p_child));
end $$;
create function public.cancel_gift_redemption(p_redemption uuid) returns void language plpgsql security definer set search_path='' as $$
declare r public.gift_redemptions; begin
 select * into strict r from public.gift_redemptions where id=p_redemption;
 perform public.require_owner(r.child_id);perform 1 from public.children where id=r.child_id for update;
 select * into r from public.gift_redemptions where id=p_redemption for update;
 if r.cancelled_at is not null then return; end if;
 if r.public_status='received' then raise exception 'DELIVERED_GIFT_CANNOT_BE_CANCELLED'; end if;
 insert into public.candy_transactions(child_id,transaction_type,signed_amount,gift_redemption_id,idempotency_key,description)
 values(r.child_id,'gift_refund',r.candy_price_paid,r.id,'refund:'||r.id,'Конфетки за подарок возвращены') on conflict do nothing;
 update public.gift_redemptions set cancelled_at=now(),public_status='cancelled' where id=r.id;
 update public.gift_fulfillment set private_status='cancelled' where redemption_id=r.id;
 update public.gifts set available_quantity=available_quantity+1 where id=r.gift_id and available_quantity is not null;
end $$;
create function public.set_gift_fulfillment(p_redemption uuid,p_status text,p_notes text) returns void language plpgsql security definer set search_path='' as $$
declare r public.gift_redemptions; begin
 select * into strict r from public.gift_redemptions where id=p_redemption;perform public.require_owner(r.child_id);
 perform 1 from public.children where id=r.child_id for update;select * into r from public.gift_redemptions where id=p_redemption for update;
 if r.cancelled_at is not null or (r.public_status='received' and p_status<>'delivered') then raise exception 'ORDER_FINAL'; end if;
 if p_status not in ('chosen','purchased','wrapped','ready','delivered') then raise exception 'INVALID_STATUS'; end if;
 update public.gift_fulfillment set private_status=p_status,private_notes=p_notes,
 purchased_at=case when p_status in ('purchased','wrapped','ready','delivered') then coalesce(purchased_at,now()) else purchased_at end,
 wrapped_at=case when p_status in ('wrapped','ready','delivered') then coalesce(wrapped_at,now()) else wrapped_at end,
 delivered_at=case when p_status='delivered' then coalesce(delivered_at,now()) else delivered_at end where redemption_id=r.id;
 update public.gift_redemptions set public_status=case when p_status='delivered' then 'received' when p_status='chosen' then 'selected' else 'workshop' end where id=r.id;
end $$;
create function public.read_parent_notifications(p_child uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform public.require_owner(p_child);update public.parent_notifications set read_at=now() where child_id=p_child and read_at is null;end $$;
create function public.shop_state(p_child uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.children; result jsonb; begin
 if p_child is null then select child_id into p_child from public.child_sessions where auth_user_id=auth.uid() and revoked_at is null; end if;
 if not coalesce(public.can_access_child(p_child),false) then raise exception 'SESSION_REVOKED' using errcode='42501'; end if;
 select * into strict c from public.children where id=p_child;
 select jsonb_build_object('child',to_jsonb(c),'server_now',now(),'today',(now() at time zone c.timezone)::date,
 'settings',(select to_jsonb(s) from public.candy_reward_settings s where child_id=p_child),'wallet',public.candy_potential(p_child),
 'overrides',coalesce((select jsonb_agg(to_jsonb(o)) from public.mission_candy_rewards o where child_id=p_child),'[]'::jsonb),
 'transactions',coalesce((select jsonb_agg(to_jsonb(t) order by created_at desc) from public.candy_transactions t where child_id=p_child),'[]'::jsonb),
 'gifts',coalesce((select jsonb_agg(to_jsonb(g) order by created_at) from public.gifts g where child_id=p_child and (public.owns_child(p_child) or public.gift_visible(g.id))),'[]'::jsonb),
 'redemptions',coalesce((select jsonb_agg(to_jsonb(r) order by redeemed_at desc) from public.gift_redemptions r where child_id=p_child),'[]'::jsonb),
 'favorite',(select gift_id from public.favorite_gifts where child_id=p_child),
 'fulfillment',case when public.owns_child(p_child) then coalesce((select jsonb_agg(to_jsonb(f)) from public.gift_fulfillment f join public.gift_redemptions r on r.id=f.redemption_id where r.child_id=p_child),'[]'::jsonb) else '[]'::jsonb end,
 'notifications',case when public.owns_child(p_child) then coalesce((select jsonb_agg(to_jsonb(n) order by created_at desc) from public.parent_notifications n where child_id=p_child),'[]'::jsonb) else '[]'::jsonb end) into result;
 return result;
end $$;

do $$ declare t text; begin
 foreach t in array array['candy_reward_settings','mission_candy_rewards','gifts','gift_redemptions','gift_fulfillment','candy_transactions','favorite_gifts','parent_notifications'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon,authenticated',t);execute format('grant select on public.%I to authenticated',t);
 end loop;
 foreach t in array array['candy_reward_settings','gifts','gift_fulfillment'] loop execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()',t);end loop;
end $$;
create policy reward_settings_read on public.candy_reward_settings for select to authenticated using(public.can_access_child(child_id));
create policy mission_rewards_read on public.mission_candy_rewards for select to authenticated using(public.can_access_child(child_id));
create policy gifts_read on public.gifts for select to authenticated using(public.owns_child(child_id) or public.gift_visible(id));
create policy redemptions_read on public.gift_redemptions for select to authenticated using(public.can_access_child(child_id));
create policy fulfillment_parent_only on public.gift_fulfillment for select to authenticated using(parent_id=auth.uid() and public.is_parent());
create policy transactions_read on public.candy_transactions for select to authenticated using(public.can_access_child(child_id));
create policy favorite_read on public.favorite_gifts for select to authenticated using(public.can_access_child(child_id));
create policy notifications_parent_only on public.parent_notifications for select to authenticated using(parent_id=auth.uid() and public.is_parent());
do $$ declare f record; begin
 for f in select p.oid::regprocedure sig,p.proname name from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
 ('initialize_candy_settings','backfill_candy_rewards','candy_balance','candy_potential','gift_visible','warn_gift_budgets','save_reward_settings','save_gift','favorite_gift','redeem_gift','cancel_gift_redemption','set_gift_fulfillment','read_parent_notifications','shop_state') loop
 execute format('revoke all on function %s from public,anon,authenticated',f.sig);
 if f.name not in ('initialize_candy_settings','backfill_candy_rewards','warn_gift_budgets') then execute format('grant execute on function %s to authenticated',f.sig);end if;
 end loop;
end $$;
do $$ begin if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 alter publication supabase_realtime add table public.candy_reward_settings,public.mission_candy_rewards,public.gifts,public.gift_redemptions,public.candy_transactions,public.favorite_gifts,public.parent_notifications,public.gift_fulfillment;
end if;end $$;
