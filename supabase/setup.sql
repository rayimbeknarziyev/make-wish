begin;
-- Non-destructive initial schema. Inspect remote history before applying.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create type public.mission_status as enum ('not_started', 'pending', 'completed');

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.children (
 id uuid primary key default gen_random_uuid(), parent_id uuid not null references public.profiles(id),
 name text not null check(length(trim(name)) between 1 and 60), adventure_start_date date not null,
 timezone text not null default 'Asia/Tashkent', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index children_parent_idx on public.children(parent_id);
create table public.characters (
 day integer primary key check(day between 1 and 31), slug text not null unique, name text not null,
 description text not null, image_path text not null, primary_color text not null, secondary_color text not null, particle_type text not null
);
-- Kept separate so locked content cannot leak through the public catalog.
create table public.character_templates (
 day integer primary key references public.characters(day), introduction text not null, default_mission text not null, default_thank_you text not null
);
create table public.character_rooms (
 id uuid primary key default gen_random_uuid(), day integer not null references public.characters(day),
 room_number integer not null check(room_number between 1 and 3), image_path text not null, title text not null,
 unique(day,room_number)
);
create table public.daily_missions (
 id uuid primary key default gen_random_uuid(), child_id uuid not null references public.children(id) on delete cascade,
 day integer not null references public.characters(day), mission_text text not null check(length(mission_text) between 1 and 2000),
 dialogue_text text not null check(length(dialogue_text) between 1 and 4000), thank_you_text text not null check(length(thank_you_text) between 1 and 4000),
 manual_unlock boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(child_id,day)
);
create table public.mission_progress (
 id uuid primary key default gen_random_uuid(), child_id uuid not null references public.children(id) on delete cascade,
 day integer not null references public.characters(day), status public.mission_status not null default 'not_started',
 submitted_at timestamptz, approved_at timestamptz, approved_by uuid references public.profiles(id), completion_event_id uuid,
 updated_at timestamptz not null default now(), unique(child_id,day),
 check((status = 'completed' and approved_at is not null and approved_by is not null and completion_event_id is not null)
 or (status <> 'completed' and approved_at is null and approved_by is null and completion_event_id is null))
);
create table public.child_sessions (
 id uuid primary key default gen_random_uuid(), child_id uuid not null references public.children(id) on delete cascade,
 auth_user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(), revoked_at timestamptz
);
create unique index active_child_session_idx on public.child_sessions(auth_user_id) where revoked_at is null;
create index child_sessions_child_idx on public.child_sessions(child_id);
create table public.pairing_codes (
 id uuid primary key default gen_random_uuid(), child_id uuid not null references public.children(id) on delete cascade,
 code_hash text not null unique, expires_at timestamptz not null, consumed_at timestamptz, created_at timestamptz not null default now()
);
create index pairing_codes_child_idx on public.pairing_codes(child_id);
create table public.pairing_attempts (
 id bigint generated always as identity primary key, auth_user_id uuid not null references auth.users(id) on delete cascade,
 attempted_at timestamptz not null default now()
);
create index pairing_attempts_user_time_idx on public.pairing_attempts(auth_user_id,attempted_at);
create index pairing_attempts_time_idx on public.pairing_attempts(attempted_at);
create table public.child_settings (
 child_id uuid primary key references public.children(id) on delete cascade,
 music_enabled boolean not null default false, sound_effects_enabled boolean not null default true,
 animations_enabled boolean not null default true, voice_enabled boolean not null default false, updated_at timestamptz not null default now()
);
create table public.room_customizations (
 child_id uuid not null references public.children(id) on delete cascade, day integer not null references public.characters(day),
 room_number integer not null check(room_number between 1 and 3), title text not null check(length(title) between 1 and 100),
 restoration_message text not null default '' check(length(restoration_message) <= 500), primary key(child_id,day,room_number)
);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
 foreach t in array array['profiles','children','daily_missions','mission_progress','child_settings'] loop
 execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()',t);
 end loop;
end $$;
create function public.validate_timezone() returns trigger language plpgsql set search_path = '' as $$
begin
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then raise exception 'INVALID_TIMEZONE'; end if;
 return new;
end $$;
create trigger validate_timezone before insert or update on public.children for each row execute function public.validate_timezone();

-- Registry membership is assigned only when a permanent identity is CREATED by Auth.
-- Upgrading an anonymous child identity never creates a parent profile.
create function public.register_parent() returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if coalesce(new.is_anonymous,false)=false then insert into public.profiles(id) values(new.id) on conflict do nothing; end if;
 return new;
end $$;
create trigger register_parent after insert on auth.users for each row execute function public.register_parent();
insert into public.profiles(id) select id from auth.users where coalesce(is_anonymous,false)=false on conflict do nothing;

create function public.is_parent() returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.profiles p join auth.users u on u.id=p.id where p.id=auth.uid() and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null)
$$;
create function public.owns_child(p_child uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select public.is_parent() and exists(select 1 from public.children where id=p_child and parent_id=auth.uid())
$$;
create function public.can_access_child(p_child uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select public.owns_child(p_child) or exists(select 1 from public.child_sessions where child_id=p_child and auth_user_id=auth.uid() and revoked_at is null)
$$;
create function public.day_unlocked(p_child uuid,p_day integer) returns boolean language sql stable security definer set search_path = '' as $$
 select public.can_access_child(p_child) and exists(
 select 1 from public.children c join public.daily_missions m on m.child_id=c.id and m.day=p_day where c.id=p_child
 and (m.manual_unlock or (now() at time zone c.timezone)::date >= c.adventure_start_date + (p_day-1)))
$$;
create function public.require_owner(p_child uuid) returns void language plpgsql security definer set search_path = '' as $$
begin if not public.owns_child(p_child) then raise exception 'FORBIDDEN' using errcode='42501'; end if; end $$;

-- All client writes go through validated transactional RPCs. No direct INSERT/UPDATE/DELETE grants.
do $$ declare t text; begin
 foreach t in array array['profiles','children','characters','character_templates','character_rooms','daily_missions','mission_progress','child_sessions','pairing_codes','pairing_attempts','child_settings','room_customizations'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 end loop;
end $$;
grant select on public.characters,public.character_rooms to anon,authenticated;
grant select on public.profiles,public.children,public.daily_missions,public.mission_progress,public.child_sessions,public.child_settings,public.room_customizations to authenticated;
create policy public_catalog on public.characters for select using(true);
create policy public_rooms on public.character_rooms for select using(true);
create policy own_profile on public.profiles for select to authenticated using(id=auth.uid() and public.is_parent());
create policy child_access on public.children for select to authenticated using(public.can_access_child(id));
create policy unlocked_missions on public.daily_missions for select to authenticated using(public.owns_child(child_id) or public.day_unlocked(child_id,day));
create policy progress_access on public.mission_progress for select to authenticated using(public.can_access_child(child_id));
create policy devices_owner on public.child_sessions for select to authenticated using(public.owns_child(child_id) or auth_user_id=auth.uid());
create policy settings_access on public.child_settings for select to authenticated using(public.can_access_child(child_id));
create policy room_labels_access on public.room_customizations for select to authenticated using(public.owns_child(child_id) or public.day_unlocked(child_id,day));

create function public.list_children() returns setof public.children language sql stable security definer set search_path = '' as $$
 select * from public.children where public.owns_child(id) order by created_at
$$;
create function public.create_child(p_name text,p_start date,p_timezone text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; begin
 if not public.is_parent() then raise exception 'FORBIDDEN'; end if;
 if (select count(*) from public.children where parent_id=auth.uid()) >= 10 then raise exception 'CHILD_LIMIT'; end if;
 if (select count(*) from public.character_templates) <> 31 then raise exception 'SEED_REQUIRED'; end if;
 insert into public.children(parent_id,name,adventure_start_date,timezone) values(auth.uid(),trim(p_name),p_start,p_timezone) returning id into v_id;
 insert into public.daily_missions(child_id,day,mission_text,dialogue_text,thank_you_text)
 select v_id,day,default_mission,introduction,default_thank_you from public.character_templates;
 insert into public.mission_progress(child_id,day) select v_id,day from public.characters;
 insert into public.child_settings(child_id) values(v_id);
 return v_id;
end $$;
create function public.update_child(p_child uuid,p_name text,p_start date,p_timezone text) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.require_owner(p_child); update public.children set name=trim(p_name),adventure_start_date=p_start,timezone=p_timezone where id=p_child; end $$;

create function public.adventure_state(p_child uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.children; today date; result jsonb; begin
 if p_child is null then select child_id into p_child from public.child_sessions where auth_user_id=auth.uid() and revoked_at is null; end if;
 if not coalesce(public.can_access_child(p_child),false) then raise exception 'SESSION_REVOKED' using errcode='42501'; end if;
 select * into strict c from public.children where id=p_child;
 today := (now() at time zone c.timezone)::date;
 select jsonb_build_object(
 'child',to_jsonb(c),'server_now',now(),'current_day',greatest(0,least(31,today-c.adventure_start_date+1)),
 'next_unlock_at',(select min((c.adventure_start_date+(day-1))::timestamp at time zone c.timezone) from public.daily_missions where child_id=c.id and not manual_unlock and c.adventure_start_date+(day-1)>today),
 'completed',(select count(*) from public.mission_progress where child_id=c.id and status='completed'),
 'settings',(select to_jsonb(s) from public.child_settings s where child_id=c.id),
 'unlocked_days',coalesce((select jsonb_agg(day order by day) from public.daily_missions where child_id=c.id and public.day_unlocked(c.id,day)),'[]'::jsonb),
 'missions',coalesce((select jsonb_agg(jsonb_build_object('day',m.day,'mission_text',m.mission_text,'dialogue_text',m.dialogue_text,'thank_you_text',m.thank_you_text,'manual_unlock',m.manual_unlock,'status',p.status,'completion_event_id',p.completion_event_id,'approved_at',p.approved_at,
 'room_titles',array(select coalesce(r.title,cr.title) from public.character_rooms cr left join public.room_customizations r on r.child_id=c.id and r.day=cr.day and r.room_number=cr.room_number where cr.day=m.day order by cr.room_number),
 'room_messages',array(select coalesce(r.restoration_message,'') from public.character_rooms cr left join public.room_customizations r on r.child_id=c.id and r.day=cr.day and r.room_number=cr.room_number where cr.day=m.day order by cr.room_number)) order by m.day)
 from public.daily_missions m join public.mission_progress p using(child_id,day) where m.child_id=c.id and (public.owns_child(c.id) or public.day_unlocked(c.id,m.day))),'[]'::jsonb)
 ) into result;
 return result;
end $$;

create function public.generate_pairing_code(p_child uuid) returns text language plpgsql security definer set search_path = '' as $$
declare code text; begin
 perform public.require_owner(p_child);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_child::text,1));
 if (select count(*) from public.pairing_codes where child_id=p_child and created_at>now()-interval '1 hour')>=20 then raise exception 'RATE_LIMIT'; end if;
 update public.pairing_codes set expires_at=now() where child_id=p_child and consumed_at is null;
 code := upper(encode(extensions.gen_random_bytes(10),'hex'));
 insert into public.pairing_codes(child_id,code_hash,expires_at) values(p_child,encode(extensions.digest(code,'sha256'),'hex'),now()+interval '10 minutes');
 return code;
end $$;
create function public.redeem_pairing_code(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_code public.pairing_codes; begin
 if auth.uid() is null or exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'CHILD_SESSION_REQUIRED'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,2));
 if (select count(*) from public.pairing_attempts where auth_user_id=auth.uid() and attempted_at>now()-interval '10 minutes')>=6 then return null; end if;
 if (select count(*) from public.pairing_attempts where attempted_at>now()-interval '1 minute')>=1000 then return null; end if;
 -- Return NULL on failure: raising would roll back the attempt and defeat the limiter.
 insert into public.pairing_attempts(auth_user_id) values(auth.uid());
 if length(regexp_replace(p_code,'[[:space:]-]','','g'))<>20 then return null; end if;
 select * into v_code from public.pairing_codes where code_hash=encode(extensions.digest(upper(regexp_replace(p_code,'[[:space:]-]','','g')),'sha256'),'hex') for update;
 if not found or v_code.consumed_at is not null or v_code.expires_at<=now() then return null; end if;
 update public.pairing_codes set consumed_at=now() where id=v_code.id;
 update public.child_sessions set revoked_at=now() where auth_user_id=auth.uid() and revoked_at is null;
 insert into public.child_sessions(child_id,auth_user_id) values(v_code.child_id,auth.uid());
 return v_code.child_id;
end $$;
create function public.list_devices(p_child uuid) returns setof public.child_sessions language plpgsql stable security definer set search_path = '' as $$
begin perform public.require_owner(p_child); return query select * from public.child_sessions where child_id=p_child order by created_at desc; end $$;
create function public.revoke_device(p_device uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_child uuid; begin select child_id into v_child from public.child_sessions where id=p_device; perform public.require_owner(v_child); update public.child_sessions set revoked_at=now() where id=p_device; end $$;

create function public.submit_mission(p_child uuid,p_day integer) returns void language plpgsql security definer set search_path = '' as $$
begin
 if public.owns_child(p_child) or not public.day_unlocked(p_child,p_day) then raise exception 'FORBIDDEN'; end if;
 update public.mission_progress set status='pending',submitted_at=now() where child_id=p_child and day=p_day and status='not_started';
end $$;
create function public.approve_mission(p_child uuid,p_day integer) returns void language plpgsql security definer set search_path = '' as $$
begin
 perform public.require_owner(p_child);
 if not public.day_unlocked(p_child,p_day) then raise exception 'DAY_LOCKED'; end if;
 update public.mission_progress set status='completed',approved_at=now(),approved_by=auth.uid(),completion_event_id=gen_random_uuid()
 where child_id=p_child and day=p_day and status<>'completed';
end $$;
create function public.reverse_approval(p_child uuid,p_day integer) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.require_owner(p_child);
 update public.mission_progress set status='not_started',submitted_at=null,approved_at=null,approved_by=null,completion_event_id=null where child_id=p_child and day=p_day;
end $$;
create function public.unlock_day(p_child uuid,p_day integer) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.require_owner(p_child); update public.daily_missions set manual_unlock=true where child_id=p_child and day=p_day; if not found then raise exception 'INVALID_DAY'; end if; end $$;
create function public.reset_progress(p_child uuid) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.require_owner(p_child);
 update public.mission_progress set status='not_started',submitted_at=null,approved_at=null,approved_by=null,completion_event_id=null where child_id=p_child;
 update public.daily_missions set manual_unlock=false where child_id=p_child;
end $$;
create function public.edit_mission(p_child uuid,p_day integer,p_mission text,p_dialogue text,p_thanks text,p_titles text[],p_messages text[]) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.require_owner(p_child);
 if cardinality(p_titles)<>3 or cardinality(p_messages)<>3 then raise exception 'THREE_ROOMS_REQUIRED'; end if;
 update public.daily_missions set mission_text=trim(p_mission),dialogue_text=trim(p_dialogue),thank_you_text=trim(p_thanks) where child_id=p_child and day=p_day;
 if not found then raise exception 'INVALID_DAY'; end if;
 for i in 1..3 loop
 insert into public.room_customizations(child_id,day,room_number,title,restoration_message) values(p_child,p_day,i,trim(p_titles[i]),p_messages[i])
 on conflict(child_id,day,room_number) do update set title=excluded.title,restoration_message=excluded.restoration_message;
 end loop;
end $$;
create function public.save_settings(p_child uuid,p_music boolean,p_sound boolean,p_animations boolean,p_voice boolean) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.require_owner(p_child); update public.child_settings set music_enabled=p_music,sound_effects_enabled=p_sound,animations_enabled=p_animations,voice_enabled=p_voice where child_id=p_child; end $$;

-- Default EXECUTE is PUBLIC, so revoke it explicitly from every application function.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as sig from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
 ('touch_updated_at','validate_timezone','register_parent','is_parent','owns_child','can_access_child','day_unlocked','require_owner','list_children','create_child','update_child','adventure_state','generate_pairing_code','redeem_pairing_code','list_devices','revoke_device','submit_mission','approve_mission','reverse_approval','unlock_day','reset_progress','edit_mission','save_settings') loop
 execute format('revoke all on function %s from public, anon, authenticated',f.sig);
 if f.sig::text !~ '^(touch_updated_at|validate_timezone|register_parent|require_owner)\(' then execute format('grant execute on function %s to authenticated',f.sig); end if;
 end loop;
end $$;
do $$ begin
 if exists(select 1 from pg_catalog.pg_publication where pubname='supabase_realtime') then
 alter publication supabase_realtime add table public.mission_progress,public.child_sessions,public.daily_missions,public.children,public.child_settings;
 end if;
end $$;

-- Idempotent catalog seed. Never overwrites parent customizations.
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(1,'tilli','Тилли','Хранительница золотых звёзд','/assets/characters/01-tilli.webp','#f4c96b','#183b4d','stars') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(1,'Я Тилли. Мои звёздочки спрятались среди разбросанных вещей. Найдём для каждой уютное место?','Собери игрушки и расставь их по местам.','Каждая игрушка дома — и мои звёзды снова на небе!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(1,1,'/assets/rooms/01/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(1,2,'/assets/rooms/01/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(1,3,'/assets/rooms/01/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(2,'oblachun','Облачун','Мечтатель на мягком облаке','/assets/characters/02-oblachun.webp','#adc6ef','#183b4d','clouds') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(2,'Я Облачун. Даже облакам нужно отдыхать. Поможешь сделать уголок для отдыха?','Поправь подушку и аккуратно сложи плед вместе со взрослым.','Как мягко стало! На таком облаке снятся самые добрые сны.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(2,1,'/assets/rooms/02/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(2,2,'/assets/rooms/02/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(2,3,'/assets/rooms/02/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(3,'zvenka','Звенька','Собирательница колокольчиков','/assets/characters/03-zvenka.webp','#ebacb8','#183b4d','bells') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(3,'Я Звенька. Динь-дон! Моя мелодия спряталась в добрых словах. Поищем?','Скажи каждому дома что-нибудь доброе.','Твои слова превратились в самую звонкую песенку!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(3,1,'/assets/rooms/03/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(3,2,'/assets/rooms/03/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(3,3,'/assets/rooms/03/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(4,'mohosha','Мохоша','Лесной садовник','/assets/characters/04-mohosha.webp','#8cbd9a','#183b4d','leaves') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(4,'Я Мохоша. Мой лес сегодня грустит. Маленькие ростки ждут заботливые руки.','Вместе со взрослым проверь, нужно ли полить домашний цветок.','Листочки расправились! Спасибо за заботу о зелёном доме.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(4,1,'/assets/rooms/04/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(4,2,'/assets/rooms/04/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(4,3,'/assets/rooms/04/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(5,'nori','Нори','Подруга водяных капель','/assets/characters/05-nori.webp','#83cad6','#183b4d','water') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(5,'Я Нори. Буль-буль! Мои капельки очень хотят научиться мыть ладошки.','Покажи взрослому, как ты моешь руки с мылом.','Какие чистые ладошки! Теперь каждая капелька сверкает.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(5,1,'/assets/rooms/05/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(5,2,'/assets/rooms/05/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(5,3,'/assets/rooms/05/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(6,'luchiks','Лучикс','Изобретатель солнечных фонариков','/assets/characters/06-luchiks.webp','#ffd17c','#183b4d','light') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(6,'Я Лучикс. Мой фонарик загорается от ярких рисунков. Какие краски ты подаришь ему?','Нарисуй солнышко и подари рисунок кому-нибудь дома.','Твоё солнце осветило все фонарики. Как тепло!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(6,1,'/assets/rooms/06/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(6,2,'/assets/rooms/06/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(6,3,'/assets/rooms/06/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(7,'perinka','Перинка','Хранительница перьев и снов','/assets/characters/07-perinka.webp','#d0b1e6','#183b4d','feathers') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(7,'Я Перинка. Ветер растрепал крылышки сказки. Поможешь собрать её по страничкам?','Выбери книгу и почитай её вместе со взрослым.','Сказка снова взлетела! Спасибо за тихое путешествие.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(7,1,'/assets/rooms/07/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(7,2,'/assets/rooms/07/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(7,3,'/assets/rooms/07/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(8,'rosinka','Росинка','Подруга утренней росы','/assets/characters/08-rosinka.webp','#f4c96b','#183b4d','water') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(8,'Я Росинка. Доброе утро! Моему саду нужна маленькая разминка.','Сделай со взрослым несколько мягких потягиваний и весёлую зарядку.','Мой сад проснулся вместе с тобой. Какая бодрая роса!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(8,1,'/assets/rooms/08/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(8,2,'/assets/rooms/08/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(8,3,'/assets/rooms/08/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(9,'shelkovey','Шелковей','Мастер шёлкового ветра','/assets/characters/09-shelkovey.webp','#adc6ef','#183b4d','wind') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(9,'Я Шелковей. Мои ленты запутались, как рукава на полке. Распутаем их спокойно?','Сложи чистую одежду на полку, попросив помощи при необходимости.','Теперь ветер скользит между лентами легко и свободно!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(9,1,'/assets/rooms/09/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(9,2,'/assets/rooms/09/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(9,3,'/assets/rooms/09/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(10,'kamushka','Камушка','Строительница земных чудес','/assets/characters/10-kamushka.webp','#ebacb8','#183b4d','earth') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(10,'Я Камушка. Тук-тук! Хочу построить дом, в котором каждому хватит места.','Построй домик из кубиков и расскажи, кто в нём живёт.','Какой крепкий дом! В нём точно поселится дружба.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(10,1,'/assets/rooms/10/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(10,2,'/assets/rooms/10/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(10,3,'/assets/rooms/10/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(11,'snezhik','Снежик','Ловец снежинок','/assets/characters/11-snezhik.webp','#8cbd9a','#183b4d','snow') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(11,'Я Снежик. Привет из сугроба! У моей зимы пока нет узоров.','Нарисуй снежинку или сделай её из бумаги со взрослым.','Ни у кого нет такой снежинки! Зима любуется работой.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(11,1,'/assets/rooms/11/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(11,2,'/assets/rooms/11/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(11,3,'/assets/rooms/11/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(12,'ehosha','Эхоша','Хранитель кристального эха','/assets/characters/12-ehosha.webp','#83cad6','#183b4d','crystals') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(12,'Я Эхоша. Э-э-эй! Мои кристаллы повторяют всё услышанное. Научим их вежливости?','Вспомни со взрослым три вежливых слова и используй их сегодня.','Спасибо… пожалуйста… Эхо стало таким воспитанным!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(12,1,'/assets/rooms/12/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(12,2,'/assets/rooms/12/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(12,3,'/assets/rooms/12/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(13,'mertsana','Мерцана','Зажигательница ночных огоньков','/assets/characters/13-mertsana.webp','#ffd17c','#183b4d','stars') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(13,'Я Мерцана. Мои ночные огоньки любят спокойные истории перед сном.','Вместе со взрослым придумай короткую сказку о звезде.','Эту историю огоньки будут шептать всю ночь. Спасибо, сказочник!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(13,1,'/assets/rooms/13/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(13,2,'/assets/rooms/13/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(13,3,'/assets/rooms/13/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(14,'shepotik','Шёпотик','Собиратель тихих сказок','/assets/characters/14-shepotik.webp','#d0b1e6','#183b4d','wind') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(14,'Я Шёпотик. Пс-с… Мне хочется услышать историю, которую знает кто-то из близких.','Попроси близкого рассказать о его любимой детской игре.','В моей библиотеке живёт ещё одна семейная история!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(14,1,'/assets/rooms/14/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(14,2,'/assets/rooms/14/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(14,3,'/assets/rooms/14/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(15,'peschinka','Песчинка','Хранительница времени','/assets/characters/15-peschinka.webp','#f4c96b','#183b4d','sand') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(15,'Я Песчинка. Мои часы торопятся и забывают замечать прекрасное. Побудем внимательными?','Найди дома пять вещей одного цвета и покажи взрослому.','Ты заметил столько интересного! Часы научились не спешить.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(15,1,'/assets/rooms/15/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(15,2,'/assets/rooms/15/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(15,3,'/assets/rooms/15/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(16,'tsvetulya','Цветуля','Волшебница цветочного сада','/assets/characters/16-tsvetulya.webp','#adc6ef','#183b4d','flowers') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(16,'Я Цветуля. Моим цветам не хватает красок. Давай вырастим бумажный сад?','Нарисуй необычный цветок и придумай ему название.','Такого цветка ещё не было! Он станет гордостью сада.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(16,1,'/assets/rooms/16/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(16,2,'/assets/rooms/16/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(16,3,'/assets/rooms/16/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(17,'uyutka','Уютка','Хозяйка тёплых вечеров','/assets/characters/17-uyutka.webp','#ebacb8','#183b4d','light') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(17,'Я Уютка. Заходи! У стола ждут гости, а салфетки никак не найдут свои места.','Помоги взрослому разложить салфетки или ложки к семейному столу.','Теперь всем уютно за столом. Твоя помощь согрела дом!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(17,1,'/assets/rooms/17/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(17,2,'/assets/rooms/17/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(17,3,'/assets/rooms/17/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(18,'iskrenok','Искрёнок','Мастер добрых искр','/assets/characters/18-iskrenok.webp','#8cbd9a','#183b4d','sparks') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(18,'Я Искрёнок. Пых! Мои искры безопасные и загораются от хороших поступков.','Предложи близкому помощь с небольшим домашним делом.','От твоей помощи зажглось созвездие добрых искр!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(18,1,'/assets/rooms/18/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(18,2,'/assets/rooms/18/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(18,3,'/assets/rooms/18/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(19,'rucheek','Ручеёк','Путешественник речных тропинок','/assets/characters/19-rucheek.webp','#83cad6','#183b4d','water') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(19,'Я Ручеёк. Жур-жур! Дорожки стали путаться. Нарисуем одну вместе?','Нарисуй путь от домика к реке и расскажи о путешествии.','Теперь я знаю дорогу! Поплывём навстречу чудесам.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(19,1,'/assets/rooms/19/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(19,2,'/assets/rooms/19/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(19,3,'/assets/rooms/19/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(20,'vkusinka','Вкусинка','Создательница добрых угощений','/assets/characters/20-vkusinka.webp','#ffd17c','#183b4d','sparks') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(20,'Я Вкусинка. Лучший рецепт моего дома — поделиться радостью. Попробуем?','Вместе со взрослым приготовь простое угощение или разложи фрукты.','Угощение пахнет заботой! Ты добавил важный ингредиент.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(20,1,'/assets/rooms/20/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(20,2,'/assets/rooms/20/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(20,3,'/assets/rooms/20/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(21,'tumanchik','Туманчик','Застенчивый проводник облаков','/assets/characters/21-tumanchik.webp','#d0b1e6','#183b4d','clouds') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(21,'Я Туманчик. Ой, ты меня заметил? Иногда мне трудно говорить о чувствах.','Поговори со взрослым о том, что сегодня тебя порадовало.','Туман рассеялся от твоего рассказа. Мне тоже радостно!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(21,1,'/assets/rooms/21/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(21,2,'/assets/rooms/21/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(21,3,'/assets/rooms/21/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(22,'klubochka','Клубочка','Мастерица нитей и творчества','/assets/characters/22-klubochka.webp','#f4c96b','#183b4d','wind') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(22,'Я Клубочка. У меня столько идей, что ниточки закружились в танце!','Смастери бумажную гирлянду со взрослым.','Петелька к петельке — и дом нарядился. Вот это мастерство!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(22,1,'/assets/rooms/22/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(22,2,'/assets/rooms/22/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(22,3,'/assets/rooms/22/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(23,'listella','Листелла','Подруга деревьев','/assets/characters/23-listella.webp','#adc6ef','#183b4d','leaves') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(23,'Я Листелла. Шур-шур! Деревья рассказывают истории, если присмотреться.','Посмотри в окно со взрослым и расскажи, что изменилось в природе.','Ты услышал рассказ природы! Листочки шуршат тебе спасибо.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(23,1,'/assets/rooms/23/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(23,2,'/assets/rooms/23/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(23,3,'/assets/rooms/23/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(24,'hrustalik','Хрусталик','Мастер ледяных узоров','/assets/characters/24-hrustalik.webp','#ebacb8','#183b4d','crystals') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(24,'Я Хрусталик. Дзынь! Чтобы дворец сиял, даже маленьким вещам нужен порядок.','Аккуратно расставь книжки на полке.','Книга к книге, кристалл к кристаллу — дворец сияет!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(24,1,'/assets/rooms/24/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(24,2,'/assets/rooms/24/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(24,3,'/assets/rooms/24/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(25,'raduzhka','Радужка','Художница семи цветов','/assets/characters/25-raduzhka.webp','#8cbd9a','#183b4d','rainbow') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(25,'Я Радужка. Краски спорят, какой цвет лучше. Покажем, как они дружат?','Нарисуй радугу любыми любимыми цветами.','Твои цвета подружились! Такой радуги никто не видел.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(25,1,'/assets/rooms/25/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(25,2,'/assets/rooms/25/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(25,3,'/assets/rooms/25/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(26,'ladushka','Ладушка','Хранительница гармонии','/assets/characters/26-ladushka.webp','#83cad6','#183b4d','bells') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(26,'Я Ладушка. Ладушки-ладушки! Моему дому нужна весёлая песенка.','Спой знакомую песню или потанцуй вместе с близким.','Как дружно получилось! Мой дом звучит счастьем.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(26,1,'/assets/rooms/26/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(26,2,'/assets/rooms/26/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(26,3,'/assets/rooms/26/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(27,'zigzulya','Зигзуля','Искательница открытий','/assets/characters/27-zigzulya.webp','#ffd17c','#183b4d','sparks') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(27,'Я Зигзуля. Зиг-заг! Для открытия совсем не обязательно уходить далеко.','Найди дома необычный предмет и спроси взрослого, для чего он нужен.','Ура, открытие! Ты внимательный исследователь.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(27,1,'/assets/rooms/27/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(27,2,'/assets/rooms/27/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(27,3,'/assets/rooms/27/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(28,'snovidka','Сновидка','Ткачиха снов','/assets/characters/28-snovidka.webp','#d0b1e6','#183b4d','stars') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(28,'Я Сновидка. Мне приснилось существо, которого никто не встречал. Каким оно будет?','Нарисуй доброго выдуманного зверька и дай ему имя.','Твой друг поселился в моём сне. У него чудесное имя!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(28,1,'/assets/rooms/28/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(28,2,'/assets/rooms/28/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(28,3,'/assets/rooms/28/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(29,'berezhinka','Бережинка','Хранительница заботливых подарков','/assets/characters/29-berezhinka.webp','#f4c96b','#183b4d','flowers') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(29,'Я Бережинка. Маленький подарок может вместить большую заботу.','Сделай открытку для близкого человека.','В открытке столько тепла! Получатель это почувствует.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(29,1,'/assets/rooms/29/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(29,2,'/assets/rooms/29/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(29,3,'/assets/rooms/29/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(30,'zarinka','Заринка','Художница рассвета','/assets/characters/30-zarinka.webp','#adc6ef','#183b4d','light') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(30,'Я Заринка. Перед рассветом я вспоминаю хорошее. Наполним утро светом?','Вспомни со взрослым три добрых дела за время приключения.','Твои дела осветили горизонт. Звезда совсем близко!') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(30,1,'/assets/rooms/30/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(30,2,'/assets/rooms/30/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(30,3,'/assets/rooms/30/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;
insert into public.characters(day,slug,name,description,image_path,primary_color,secondary_color,particle_type) values(31,'ded-moroz','Дед Мороз','Хранитель новогоднего чуда','/assets/characters/31-ded-moroz.webp','#ebacb8','#183b4d','snow') on conflict(day) do update set name=excluded.name,description=excluded.description,image_path=excluded.image_path;
insert into public.character_templates(day,introduction,default_mission,default_thank_you) values(31,'Здравствуй, маленький волшебник! Все друзья чувствуют твою заботу. Осталось семейное чудо.','Обними близких, если им это приятно, и пожелай каждому чего-нибудь доброго.','Тридцать одна искра доброты! Ты вернул звезду желаний и подарил миру настоящее чудо.') on conflict(day) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(31,1,'/assets/rooms/31/room-1.webp','Гостиная чудес') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(31,2,'/assets/rooms/31/room-2.webp','Мастерская волшебства') on conflict(day,room_number) do nothing;
insert into public.character_rooms(day,room_number,image_path,title) values(31,3,'/assets/rooms/31/room-3.webp','Комната добрых снов') on conflict(day,room_number) do nothing;

-- Verified against all 24 native-resolution printed source footers. Adds provenance; preserves family customizations.
alter table public.character_rooms add column source_filename text, add column crop_position text, add column crop_box jsonb, add column original_label text, add column assignment_verified boolean not null default false;
update public.character_rooms set image_path='/assets/rooms/01/room-1.webp', source_filename='01.jpg',crop_position='top-left',crop_box='[60,60,1144,1144]'::jsonb,original_label='Тилли 1',assignment_verified=true where day=1 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/02/room-1.webp', source_filename='01.jpg',crop_position='top-right',crop_box='[1280,60,2420,1200]'::jsonb,original_label='Облачун 1',assignment_verified=true where day=2 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/01/room-2.webp', source_filename='01.jpg',crop_position='bottom-left',crop_box='[60,1160,1144,2244]'::jsonb,original_label='Тилли 2',assignment_verified=true where day=1 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/01/room-3.webp', source_filename='01.jpg',crop_position='bottom-right',crop_box='[1336,1216,2420,2300]'::jsonb,original_label='Тилли 3',assignment_verified=true where day=1 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/02/room-2.webp', source_filename='02.jpg',crop_position='top-left',crop_box='[56,60,1200,1200]'::jsonb,original_label='Облачун 2',assignment_verified=true where day=2 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/02/room-3.webp', source_filename='02.jpg',crop_position='top-right',crop_box='[1280,56,2420,1200]'::jsonb,original_label='Облачун 3',assignment_verified=true where day=2 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/03/room-1.webp', source_filename='02.jpg',crop_position='bottom-left',crop_box='[60,1216,1200,2360]'::jsonb,original_label='Звенька 1',assignment_verified=true where day=3 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/03/room-2.webp', source_filename='02.jpg',crop_position='bottom-right',crop_box='[1280,1216,2424,2360]'::jsonb,original_label='Звенька 2',assignment_verified=true where day=3 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/04/room-1.webp', source_filename='03.jpg',crop_position='top-left',crop_box='[60,60,1088,1088]'::jsonb,original_label='Мохоша 1',assignment_verified=true where day=4 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/04/room-2.webp', source_filename='03.jpg',crop_position='top-right',crop_box='[1392,56,2420,1088]'::jsonb,original_label='Мохоша 2',assignment_verified=true where day=4 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/03/room-3.webp', source_filename='03.jpg',crop_position='bottom-left',crop_box='[60,1100,1200,2244]'::jsonb,original_label='Звенька 3',assignment_verified=true where day=3 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/04/room-3.webp', source_filename='03.jpg',crop_position='bottom-right',crop_box='[1392,1104,2420,2132]'::jsonb,original_label='Мохоша 3',assignment_verified=true where day=4 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/05/room-1.webp', source_filename='04.jpg',crop_position='top-left',crop_box='[56,56,1088,1088]'::jsonb,original_label='Нори 1',assignment_verified=true where day=5 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/05/room-2.webp', source_filename='04.jpg',crop_position='top-right',crop_box='[1392,56,2424,1088]'::jsonb,original_label='Нори 2',assignment_verified=true where day=5 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/05/room-3.webp', source_filename='04.jpg',crop_position='bottom-left',crop_box='[60,1104,1088,2132]'::jsonb,original_label='Нори 3',assignment_verified=true where day=5 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/06/room-1.webp', source_filename='04.jpg',crop_position='bottom-right',crop_box='[1392,1104,2420,2132]'::jsonb,original_label='Лучикс 1',assignment_verified=true where day=6 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/06/room-2.webp', source_filename='05.jpg',crop_position='top-left',crop_box='[60,60,1088,1088]'::jsonb,original_label='Лучикс 2',assignment_verified=true where day=6 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/06/room-3.webp', source_filename='05.jpg',crop_position='top-right',crop_box='[1392,60,2420,1088]'::jsonb,original_label='Лучикс 3',assignment_verified=true where day=6 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/07/room-1.webp', source_filename='05.jpg',crop_position='bottom-left',crop_box='[56,1104,1088,2132]'::jsonb,original_label='Перинка 1',assignment_verified=true where day=7 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/07/room-2.webp', source_filename='05.jpg',crop_position='bottom-right',crop_box='[1392,1104,2420,2132]'::jsonb,original_label='Перинка 2',assignment_verified=true where day=7 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/08/room-1.webp', source_filename='06.jpg',crop_position='top-left',crop_box='[60,60,1028,1028]'::jsonb,original_label='Росинка 1',assignment_verified=true where day=8 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/08/room-2.webp', source_filename='06.jpg',crop_position='top-right',crop_box='[1452,56,2420,1028]'::jsonb,original_label='Росинка 2',assignment_verified=true where day=8 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/07/room-3.webp', source_filename='06.jpg',crop_position='bottom-left',crop_box='[60,1044,1088,2072]'::jsonb,original_label='Перинка 3',assignment_verified=true where day=7 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/08/room-3.webp', source_filename='06.jpg',crop_position='bottom-right',crop_box='[1452,1044,2420,2016]'::jsonb,original_label='Росинка 3',assignment_verified=true where day=8 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/09/room-1.webp', source_filename='07.jpg',crop_position='top-left',crop_box='[60,60,1028,1032]'::jsonb,original_label='Шелковей 1',assignment_verified=true where day=9 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/09/room-2.webp', source_filename='07.jpg',crop_position='top-right',crop_box='[1452,60,2424,1028]'::jsonb,original_label='Шелковей 2',assignment_verified=true where day=9 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/09/room-3.webp', source_filename='07.jpg',crop_position='bottom-left',crop_box='[60,1044,1028,2016]'::jsonb,original_label='Шелковей 3',assignment_verified=true where day=9 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/10/room-1.webp', source_filename='07.jpg',crop_position='bottom-right',crop_box='[1452,1044,2420,2016]'::jsonb,original_label='Камушка 1',assignment_verified=true where day=10 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/10/room-2.webp', source_filename='08.jpg',crop_position='top-left',crop_box='[60,60,1028,1028]'::jsonb,original_label='Камушка 2',assignment_verified=true where day=10 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/10/room-3.webp', source_filename='08.jpg',crop_position='top-right',crop_box='[1452,60,2420,1028]'::jsonb,original_label='Камушка 3',assignment_verified=true where day=10 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/11/room-1.webp', source_filename='08.jpg',crop_position='bottom-left',crop_box='[60,1044,1028,2016]'::jsonb,original_label='Снежик 1',assignment_verified=true where day=11 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/11/room-2.webp', source_filename='08.jpg',crop_position='bottom-right',crop_box='[1452,1044,2420,2016]'::jsonb,original_label='Снежик 2',assignment_verified=true where day=11 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/11/room-3.webp', source_filename='09.jpg',crop_position='top-left',crop_box='[56,60,1032,1032]'::jsonb,original_label='Снежик 3',assignment_verified=true where day=11 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/12/room-1.webp', source_filename='09.jpg',crop_position='top-right',crop_box='[1452,60,2420,1028]'::jsonb,original_label='Эхоша 1',assignment_verified=true where day=12 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/12/room-2.webp', source_filename='09.jpg',crop_position='bottom-left',crop_box='[56,1044,1032,2016]'::jsonb,original_label='Эхоша 2',assignment_verified=true where day=12 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/12/room-3.webp', source_filename='09.jpg',crop_position='bottom-right',crop_box='[1448,1044,2424,2016]'::jsonb,original_label='Эхоша 3',assignment_verified=true where day=12 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/13/room-1.webp', source_filename='10.jpg',crop_position='top-left',crop_box='[60,60,1028,1028]'::jsonb,original_label='Мерцана 1',assignment_verified=true where day=13 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/13/room-2.webp', source_filename='10.jpg',crop_position='top-right',crop_box='[1452,60,2420,1028]'::jsonb,original_label='Мерцана 2',assignment_verified=true where day=13 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/14/room-1.webp', source_filename='10.jpg',crop_position='bottom-left',crop_box='[60,1044,972,1960]'::jsonb,original_label='Шёпотик 1',assignment_verified=true where day=14 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/13/room-3.webp', source_filename='10.jpg',crop_position='bottom-right',crop_box='[1452,1044,2420,2016]'::jsonb,original_label='Мерцана 3',assignment_verified=true where day=13 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/14/room-2.webp', source_filename='11.jpg',crop_position='top-left',crop_box='[60,60,972,972]'::jsonb,original_label='Шёпотик 2',assignment_verified=true where day=14 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/14/room-3.webp', source_filename='11.jpg',crop_position='top-right',crop_box='[1508,60,2420,972]'::jsonb,original_label='Шёпотик 3',assignment_verified=true where day=14 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/15/room-1.webp', source_filename='11.jpg',crop_position='bottom-left',crop_box='[60,988,972,1904]'::jsonb,original_label='Песчинка 1',assignment_verified=true where day=15 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/15/room-2.webp', source_filename='11.jpg',crop_position='bottom-right',crop_box='[1508,988,2420,1904]'::jsonb,original_label='Песчинка 2',assignment_verified=true where day=15 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/15/room-3.webp', source_filename='12.jpg',crop_position='top-left',crop_box='[60,60,972,972]'::jsonb,original_label='Песчинка 3',assignment_verified=true where day=15 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/16/room-1.webp', source_filename='12.jpg',crop_position='top-right',crop_box='[1508,60,2420,972]'::jsonb,original_label='Цветуля 1',assignment_verified=true where day=16 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/16/room-2.webp', source_filename='12.jpg',crop_position='bottom-left',crop_box='[60,988,972,1904]'::jsonb,original_label='Цветуля 2',assignment_verified=true where day=16 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/16/room-3.webp', source_filename='12.jpg',crop_position='bottom-right',crop_box='[1508,988,2420,1904]'::jsonb,original_label='Цветуля 3',assignment_verified=true where day=16 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/17/room-1.webp', source_filename='13.jpg',crop_position='top-left',crop_box='[60,60,972,972]'::jsonb,original_label='Уютка 1',assignment_verified=true where day=17 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/17/room-2.webp', source_filename='13.jpg',crop_position='top-right',crop_box='[1508,60,2420,972]'::jsonb,original_label='Уютка 2',assignment_verified=true where day=17 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/17/room-3.webp', source_filename='13.jpg',crop_position='bottom-left',crop_box='[60,988,972,1904]'::jsonb,original_label='Уютка 3',assignment_verified=true where day=17 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/18/room-1.webp', source_filename='13.jpg',crop_position='bottom-right',crop_box='[1508,988,2420,1904]'::jsonb,original_label='Искрёнок 1',assignment_verified=true where day=18 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/18/room-2.webp', source_filename='14.jpg',crop_position='top-left',crop_box='[60,60,972,972]'::jsonb,original_label='Искрёнок 2',assignment_verified=true where day=18 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/18/room-3.webp', source_filename='14.jpg',crop_position='top-right',crop_box='[1508,60,2420,972]'::jsonb,original_label='Искрёнок 3',assignment_verified=true where day=18 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/19/room-1.webp', source_filename='14.jpg',crop_position='bottom-left',crop_box='[60,988,972,1904]'::jsonb,original_label='Ручеёк 1',assignment_verified=true where day=19 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/19/room-2.webp', source_filename='14.jpg',crop_position='bottom-right',crop_box='[1508,988,2420,1904]'::jsonb,original_label='Ручеёк 2',assignment_verified=true where day=19 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/19/room-3.webp', source_filename='15.jpg',crop_position='top-left',crop_box='[60,60,972,972]'::jsonb,original_label='Ручеёк 3',assignment_verified=true where day=19 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/20/room-1.webp', source_filename='15.jpg',crop_position='top-right',crop_box='[1508,60,2420,972]'::jsonb,original_label='Вкусинка 1',assignment_verified=true where day=20 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/20/room-2.webp', source_filename='15.jpg',crop_position='bottom-left',crop_box='[60,988,972,1904]'::jsonb,original_label='Вкусинка 2',assignment_verified=true where day=20 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/20/room-3.webp', source_filename='15.jpg',crop_position='bottom-right',crop_box='[1508,988,2420,1904]'::jsonb,original_label='Вкусинка 3',assignment_verified=true where day=20 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/22/room-1.webp', source_filename='16.jpg',crop_position='top-left',crop_box='[60,60,860,860]'::jsonb,original_label='Клубочка 1',assignment_verified=true where day=22 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/21/room-1.webp', source_filename='16.jpg',crop_position='top-right',crop_box='[1508,60,2420,972]'::jsonb,original_label='Туманчик 1',assignment_verified=true where day=21 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/21/room-2.webp', source_filename='16.jpg',crop_position='bottom-left',crop_box='[56,872,972,1788]'::jsonb,original_label='Туманчик 2',assignment_verified=true where day=21 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/21/room-3.webp', source_filename='16.jpg',crop_position='bottom-right',crop_box='[1508,988,2420,1904]'::jsonb,original_label='Туманчик 3',assignment_verified=true where day=21 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/22/room-2.webp', source_filename='17.jpg',crop_position='top-left',crop_box='[60,60,860,860]'::jsonb,original_label='Клубочка 2',assignment_verified=true where day=22 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/22/room-3.webp', source_filename='17.jpg',crop_position='top-right',crop_box='[1620,60,2420,860]'::jsonb,original_label='Клубочка 3',assignment_verified=true where day=22 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/23/room-1.webp', source_filename='17.jpg',crop_position='bottom-left',crop_box='[60,876,860,1676]'::jsonb,original_label='Листелла 1',assignment_verified=true where day=23 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/23/room-2.webp', source_filename='17.jpg',crop_position='bottom-right',crop_box='[1620,876,2420,1676]'::jsonb,original_label='Листелла 2',assignment_verified=true where day=23 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/23/room-3.webp', source_filename='18.jpg',crop_position='top-left',crop_box='[60,60,860,860]'::jsonb,original_label='Листелла 3',assignment_verified=true where day=23 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/24/room-1.webp', source_filename='18.jpg',crop_position='top-right',crop_box='[1620,56,2420,860]'::jsonb,original_label='Хрусталик 1',assignment_verified=true where day=24 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/24/room-2.webp', source_filename='18.jpg',crop_position='bottom-left',crop_box='[60,876,860,1676]'::jsonb,original_label='Хрусталик 2',assignment_verified=true where day=24 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/24/room-3.webp', source_filename='18.jpg',crop_position='bottom-right',crop_box='[1620,872,2424,1676]'::jsonb,original_label='Хрусталик 3',assignment_verified=true where day=24 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/25/room-1.webp', source_filename='19.jpg',crop_position='top-left',crop_box='[60,60,860,860]'::jsonb,original_label='Радужка 1',assignment_verified=true where day=25 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/25/room-2.webp', source_filename='19.jpg',crop_position='top-right',crop_box='[1620,60,2420,860]'::jsonb,original_label='Радужка 2',assignment_verified=true where day=25 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/25/room-3.webp', source_filename='19.jpg',crop_position='bottom-left',crop_box='[60,876,860,1676]'::jsonb,original_label='Радужка 3',assignment_verified=true where day=25 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/26/room-1.webp', source_filename='19.jpg',crop_position='bottom-right',crop_box='[1620,876,2420,1676]'::jsonb,original_label='Ладушка 1',assignment_verified=true where day=26 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/26/room-2.webp', source_filename='20.jpg',crop_position='top-left',crop_box='[60,60,860,860]'::jsonb,original_label='Ладушка 2',assignment_verified=true where day=26 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/26/room-3.webp', source_filename='20.jpg',crop_position='top-right',crop_box='[1620,60,2420,860]'::jsonb,original_label='Ладушка 3',assignment_verified=true where day=26 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/27/room-1.webp', source_filename='20.jpg',crop_position='bottom-left',crop_box='[60,876,860,1676]'::jsonb,original_label='Зигзуля 1',assignment_verified=true where day=27 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/27/room-2.webp', source_filename='20.jpg',crop_position='bottom-right',crop_box='[1620,876,2420,1676]'::jsonb,original_label='Зигзуля 2',assignment_verified=true where day=27 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/27/room-3.webp', source_filename='21.jpg',crop_position='top-left',crop_box='[60,60,860,860]'::jsonb,original_label='Зигзуля 3',assignment_verified=true where day=27 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/28/room-1.webp', source_filename='21.jpg',crop_position='top-right',crop_box='[1620,56,2424,860]'::jsonb,original_label='Сновидка 1',assignment_verified=true where day=28 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/28/room-2.webp', source_filename='21.jpg',crop_position='bottom-left',crop_box='[56,876,860,1676]'::jsonb,original_label='Сновидка 2',assignment_verified=true where day=28 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/28/room-3.webp', source_filename='21.jpg',crop_position='bottom-right',crop_box='[1620,876,2420,1676]'::jsonb,original_label='Сновидка 3',assignment_verified=true where day=28 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/29/room-1.webp', source_filename='22.jpg',crop_position='top-left',crop_box='[60,60,860,860]'::jsonb,original_label='Бережинка 1',assignment_verified=true where day=29 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/29/room-2.webp', source_filename='22.jpg',crop_position='top-right',crop_box='[1620,60,2424,860]'::jsonb,original_label='Бережинка 2',assignment_verified=true where day=29 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/29/room-3.webp', source_filename='22.jpg',crop_position='bottom-left',crop_box='[60,876,860,1676]'::jsonb,original_label='Бережинка 3',assignment_verified=true where day=29 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/30/room-1.webp', source_filename='22.jpg',crop_position='bottom-right',crop_box='[1620,872,2420,1676]'::jsonb,original_label='Заринка 1',assignment_verified=true where day=30 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/30/room-2.webp', source_filename='23.jpg',crop_position='top-left',crop_box='[60,56,860,860]'::jsonb,original_label='Заринка 2',assignment_verified=true where day=30 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/30/room-3.webp', source_filename='23.jpg',crop_position='top-right',crop_box='[1620,60,2420,860]'::jsonb,original_label='Заринка 3',assignment_verified=true where day=30 and room_number=3;
update public.character_rooms set image_path='/assets/rooms/31/room-1.webp', source_filename='23.jpg',crop_position='bottom-left',crop_box='[60,876,860,1676]'::jsonb,original_label='Дед Мороз 1',assignment_verified=true where day=31 and room_number=1;
update public.character_rooms set image_path='/assets/rooms/31/room-2.webp', source_filename='23.jpg',crop_position='bottom-right',crop_box='[1620,876,2420,1676]'::jsonb,original_label='Дед Мороз 2',assignment_verified=true where day=31 and room_number=2;
update public.character_rooms set image_path='/assets/rooms/31/room-3.webp', source_filename='24.jpg',crop_position='top-left',crop_box='[60,60,860,860]'::jsonb,original_label='Дед Мороз 3',assignment_verified=true where day=31 and room_number=3;
create unique index character_rooms_source_position_idx on public.character_rooms(source_filename,crop_position);

-- Ownership validation only reads trusted database state.
alter function public.require_owner(uuid) stable;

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

-- Audited room display names. Parent-specific room_customizations are deliberately untouched.
update public.character_rooms set title='Гостиная чудес' where day=1 and room_number=1;
update public.character_rooms set title='Комната звёздных снов' where day=1 and room_number=2;
update public.character_rooms set title='Звёздная обсерватория' where day=1 and room_number=3;
update public.character_rooms set title='Облачная гостиная' where day=2 and room_number=1;
update public.character_rooms set title='Уголок мягких объятий' where day=2 and room_number=2;
update public.character_rooms set title='Кухня пушистых облаков' where day=2 and room_number=3;
update public.character_rooms set title='Гостиная звонких мелодий' where day=3 and room_number=1;
update public.character_rooms set title='Зал волшебных колокольчиков' where day=3 and room_number=2;
update public.character_rooms set title='Мастерская серебряного звона' where day=3 and room_number=3;
update public.character_rooms set title='Мшистая лесная гостиная' where day=4 and room_number=1;
update public.character_rooms set title='Зал цветочного фонаря' where day=4 and room_number=2;
update public.character_rooms set title='Грибная оранжерея' where day=4 and room_number=3;
update public.character_rooms set title='Гостиная водяных бликов' where day=5 and room_number=1;
update public.character_rooms set title='Жемчужный фонтан' where day=5 and room_number=2;
update public.character_rooms set title='Зал водяного органа' where day=5 and room_number=3;
update public.character_rooms set title='Солнечная гостиная' where day=6 and room_number=1;
update public.character_rooms set title='Мастерская световых призм' where day=6 and room_number=2;
update public.character_rooms set title='Лаборатория солнечного луча' where day=6 and room_number=3;
update public.character_rooms set title='Гостиная лёгких перьев' where day=7 and room_number=1;
update public.character_rooms set title='Ателье звёздных одеял' where day=7 and room_number=2;
update public.character_rooms set title='Ткацкая мастерская крыльев' where day=7 and room_number=3;
update public.character_rooms set title='Гостиная утренней росы' where day=8 and room_number=1;
update public.character_rooms set title='Купель в зелёном листочке' where day=8 and room_number=2;
update public.character_rooms set title='Лаборатория капелек' where day=8 and room_number=3;
update public.character_rooms set title='Шёлковая гостиная' where day=9 and room_number=1;
update public.character_rooms set title='Зал танцующих лент' where day=9 and room_number=2;
update public.character_rooms set title='Мастерская нежного шёлка' where day=9 and room_number=3;
update public.character_rooms set title='Каменная гостиная' where day=10 and room_number=1;
update public.character_rooms set title='Уголок цветущих кристаллов' where day=10 and room_number=2;
update public.character_rooms set title='Мастерская драгоценных камней' where day=10 and room_number=3;
update public.character_rooms set title='Снежная гостиная' where day=11 and room_number=1;
update public.character_rooms set title='Мастерская зимних пейзажей' where day=11 and room_number=2;
update public.character_rooms set title='Студия снежных скульптур' where day=11 and room_number=3;
update public.character_rooms set title='Гостиная кристального эха' where day=12 and room_number=1;
update public.character_rooms set title='Зал волшебного граммофона' where day=12 and room_number=2;
update public.character_rooms set title='Кристальный музыкальный зал' where day=12 and room_number=3;
update public.character_rooms set title='Гостиная ночных огоньков' where day=13 and room_number=1;
update public.character_rooms set title='Зал звёздных фонарей' where day=13 and room_number=2;
update public.character_rooms set title='Кабинет небесных карт' where day=13 and room_number=3;
update public.character_rooms set title='Гостиная тихих историй' where day=14 and room_number=1;
update public.character_rooms set title='Кресло добрых сказок' where day=14 and room_number=2;
update public.character_rooms set title='Переплётная мастерская' where day=14 and room_number=3;
update public.character_rooms set title='Гостиная песочных часов' where day=15 and room_number=1;
update public.character_rooms set title='Зал золотого времени' where day=15 and room_number=2;
update public.character_rooms set title='Лаборатория волшебного песка' where day=15 and room_number=3;
update public.character_rooms set title='Цветущая гостиная' where day=16 and room_number=1;
update public.character_rooms set title='Мастерская цветочных венков' where day=16 and room_number=2;
update public.character_rooms set title='Ателье душистых букетов' where day=16 and room_number=3;
update public.character_rooms set title='Лавандовая гостиная' where day=17 and room_number=1;
update public.character_rooms set title='Уголок тёплого пледа' where day=17 and room_number=2;
update public.character_rooms set title='Кухня уютных вечеров' where day=17 and room_number=3;
update public.character_rooms set title='Гостиная добрых искр' where day=18 and room_number=1;
update public.character_rooms set title='Кузница тёплых фонарей' where day=18 and room_number=2;
update public.character_rooms set title='Янтарная мастерская' where day=18 and room_number=3;
update public.character_rooms set title='Гостиная у ручья' where day=19 and room_number=1;
update public.character_rooms set title='Мастерская парусников' where day=19 and room_number=2;
update public.character_rooms set title='Лодочная мастерская' where day=19 and room_number=3;
update public.character_rooms set title='Ягодная гостиная' where day=20 and room_number=1;
update public.character_rooms set title='Стол сладких угощений' where day=20 and room_number=2;
update public.character_rooms set title='Клубничная кондитерская' where day=20 and room_number=3;
update public.character_rooms set title='Гостиная туманного водопада' where day=21 and room_number=1;
update public.character_rooms set title='Спальня за облачной вуалью' where day=21 and room_number=2;
update public.character_rooms set title='Купальня облачных струй' where day=21 and room_number=3;
update public.character_rooms set title='Гостиная мягких клубочков' where day=22 and room_number=1;
update public.character_rooms set title='Комната волшебной прялки' where day=22 and room_number=2;
update public.character_rooms set title='Мастерская разноцветной пряжи' where day=22 and room_number=3;
update public.character_rooms set title='Осенняя гостиная' where day=23 and room_number=1;
update public.character_rooms set title='Зал бумажных самолётиков' where day=23 and room_number=2;
update public.character_rooms set title='Мастерская крылатых листьев' where day=23 and room_number=3;
update public.character_rooms set title='Гостиная ледяного дворца' where day=24 and room_number=1;
update public.character_rooms set title='Зал хрустального ключа' where day=24 and room_number=2;
update public.character_rooms set title='Мастерская морозных замков' where day=24 and room_number=3;
update public.character_rooms set title='Радужная гостиная' where day=25 and room_number=1;
update public.character_rooms set title='Зал волшебной палитры' where day=25 and room_number=2;
update public.character_rooms set title='Лаборатория семи цветов' where day=25 and room_number=3;
update public.character_rooms set title='Гостиная нежной музыки' where day=26 and room_number=1;
update public.character_rooms set title='Комната колыбельных' where day=26 and room_number=2;
update public.character_rooms set title='Мастерская музыкальных шкатулок' where day=26 and room_number=3;
update public.character_rooms set title='Гостиная путешественников' where day=27 and room_number=1;
update public.character_rooms set title='Зал волшебного компаса' where day=27 and room_number=2;
update public.character_rooms set title='Кабинет открытий и карт' where day=27 and room_number=3;
update public.character_rooms set title='Гостиная оживших снов' where day=28 and room_number=1;
update public.character_rooms set title='Комната волшебного проектора' where day=28 and room_number=2;
update public.character_rooms set title='Кинотеатр добрых грёз' where day=28 and room_number=3;
update public.character_rooms set title='Гостиная заботы' where day=29 and room_number=1;
update public.character_rooms set title='Комната бережных подарков' where day=29 and room_number=2;
update public.character_rooms set title='Мастерская семейных сюрпризов' where day=29 and room_number=3;
update public.character_rooms set title='Гостиная розового рассвета' where day=30 and room_number=1;
update public.character_rooms set title='Балкон золотого фонаря' where day=30 and room_number=2;
update public.character_rooms set title='Мастерская рассветных витражей' where day=30 and room_number=3;
update public.character_rooms set title='Новогодняя гостиная' where day=31 and room_number=1;
update public.character_rooms set title='Зал волшебного мешка' where day=31 and room_number=2;
update public.character_rooms set title='Мастерская праздничных игрушек' where day=31 and room_number=3;

-- Private immutable gift image versions; no public URLs or cross-family reads.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('gift-images','gift-images',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create function public.can_read_gift_image(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.children c where p_path like c.parent_id::text||'/'||c.id::text||'/%' and public.owns_child(c.id))
 or exists(select 1 from public.gifts g where g.image_path=p_path and public.gift_visible(g.id))
 or exists(select 1 from public.gift_redemptions r where r.gift_image_snapshot=p_path and public.can_access_child(r.child_id))
$$;
revoke all on function public.can_read_gift_image(text) from public,anon,authenticated;
grant execute on function public.can_read_gift_image(text) to authenticated;
create policy gift_images_read on storage.objects for select to authenticated using(bucket_id='gift-images' and public.can_read_gift_image(name));
create policy gift_images_upload on storage.objects for insert to authenticated with check(
 bucket_id='gift-images' and public.is_parent() and name ~ '^[0-9a-f-]+/[0-9a-f-]+/[0-9a-f-]+\.(webp|png|jpg|jpeg)$'
 and exists(select 1 from public.children c where storage.objects.name like auth.uid()::text||'/'||c.id::text||'/%' and public.owns_child(c.id))
);
-- Updating bytes at an existing path is disallowed. Each edit uploads a new UUID version.
create policy gift_images_delete_unreferenced on storage.objects for delete to authenticated using(
 bucket_id='gift-images' and public.is_parent() and split_part(name,'/',1)=auth.uid()::text
 and not exists(select 1 from public.gifts g where g.image_path=storage.objects.name)
 and not exists(select 1 from public.gift_redemptions r where r.gift_image_snapshot=storage.objects.name)
);

-- Owners may inspect their immutable image versions even after a child's profile is removed.
-- This permits safe cleanup of unreferenced uploads without exposing another family's files.
create or replace function public.can_read_gift_image(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select (public.is_parent() and split_part(p_path,'/',1)=auth.uid()::text)
 or exists(select 1 from public.gifts g where g.image_path=p_path and public.gift_visible(g.id))
 or exists(select 1 from public.gift_redemptions r where r.gift_image_snapshot=p_path and public.can_access_child(r.child_id))
$$;

-- Validate actual uploaded image versions and reject already expired publication windows.
create or replace function public.save_gift(p_child uuid,p_data jsonb,p_gift uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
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
 if g.image_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='gift-images' and o.name=g.image_path) then raise exception 'GIFT_IMAGE_NOT_UPLOADED'; end if;
 if g.status='active' then
 if g.available_until is not null and g.available_until<(select (now() at time zone timezone)::date from public.children where id=p_child) then raise exception 'GIFT_AVAILABILITY_ENDED'; end if;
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

commit;

-- Reuse the existing per-child/per-day override: all availability, RLS,
-- candy potential and reset logic already reads daily_missions.manual_unlock.
-- Keep repeated requests idempotent, including their Realtime notifications.
create or replace function public.unlock_day(p_child uuid, p_day integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_owner(p_child);
  if p_day is null or p_day not between 1 and 31 then
    raise exception 'INVALID_DAY';
  end if;
  update public.daily_missions set manual_unlock = true
    where child_id = p_child and day = p_day and not manual_unlock;
  if not found and not exists (
    select 1 from public.daily_missions where child_id = p_child and day = p_day
  ) then
    raise exception 'INVALID_DAY';
  end if;
end $$;
revoke all on function public.unlock_day(uuid, integer) from public, anon;
grant execute on function public.unlock_day(uuid, integer) to authenticated;

-- Existing installations normally publish this table from the initial migration.
-- Repair a missing publication entry so paired child devices refresh immediately.
do $$ begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    and not exists (select 1 from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'daily_missions') then
    alter publication supabase_realtime add table public.daily_missions;
  end if;
end $$;
