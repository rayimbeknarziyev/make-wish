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
