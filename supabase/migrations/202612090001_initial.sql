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
