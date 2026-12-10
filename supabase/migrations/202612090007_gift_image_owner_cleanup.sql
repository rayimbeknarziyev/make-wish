-- Owners may inspect their immutable image versions even after a child's profile is removed.
-- This permits safe cleanup of unreferenced uploads without exposing another family's files.
create or replace function public.can_read_gift_image(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select (public.is_parent() and split_part(p_path,'/',1)=auth.uid()::text)
 or exists(select 1 from public.gifts g where g.image_path=p_path and public.gift_visible(g.id))
 or exists(select 1 from public.gift_redemptions r where r.gift_image_snapshot=p_path and public.can_access_child(r.child_id))
$$;
