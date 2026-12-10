-- Viewing state is independent of progression. Clients cannot write completion.
create table public.child_story_views (
 child_id uuid primary key references public.children(id) on delete cascade,
 intro_seen_at timestamptz,
 finale_seen_signature text
);
alter table public.child_story_views enable row level security;
revoke all on public.child_story_views from anon, authenticated;
grant select on public.child_story_views to authenticated;
create policy story_access on public.child_story_views for select to authenticated
 using (public.can_access_child(child_id));

create function public.story_state(p_child uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare signature text; deeds integer; restored integer; views public.child_story_views;
begin
 if not coalesce(public.can_access_child(p_child),false) then
  raise exception 'FORBIDDEN' using errcode='42501';
 end if;
 select count(*), string_agg(p.completion_event_id::text, ':' order by p.day)
 into deeds, signature from public.mission_progress p
 join public.daily_missions m using(child_id, day)
 where p.child_id=p_child and p.day between 1 and 31 and p.status='completed'
 and p.approved_at is not null and p.approved_by is not null
 and p.completion_event_id is not null;
 if deeds <> 31 then signature := null; end if;
 select count(*) into restored from public.character_rooms r
 join public.mission_progress p on p.day=r.day
 where p.child_id=p_child and p.status='completed' and p.approved_at is not null
 and p.approved_by is not null and p.completion_event_id is not null;
 select * into views from public.child_story_views where child_id=p_child;
 return jsonb_build_object('intro_seen',views.intro_seen_at is not null,
  'finale_seen', signature is not null and views.finale_seen_signature is not distinct from signature,
  'completion_signature',signature,'complete',signature is not null,
  'deeds',deeds,'rooms',restored,'friends',deeds,'stars',deeds);
end $$;

create function public.mark_story_seen(p_child uuid,p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare state jsonb;
begin
 -- Serializes retries and simultaneous devices; no reward functions are called.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_child::text,7));
 state := public.story_state(p_child);
 if p_kind not in ('intro','finale') or p_kind is null then raise exception 'INVALID_STORY'; end if;
 if p_kind='finale' and not (state->>'complete')::boolean then
  raise exception 'ADVENTURE_INCOMPLETE' using errcode='42501';
 end if;
 insert into public.child_story_views(child_id) values(p_child) on conflict do nothing;
 if p_kind='intro' then
  update public.child_story_views set intro_seen_at=coalesce(intro_seen_at,now()) where child_id=p_child;
 else
  update public.child_story_views set finale_seen_signature=state->>'completion_signature' where child_id=p_child;
 end if;
end $$;
revoke all on function public.story_state(uuid),public.mark_story_seen(uuid,text) from public,anon;
grant execute on function public.story_state(uuid),public.mark_story_seen(uuid,text) to authenticated;
