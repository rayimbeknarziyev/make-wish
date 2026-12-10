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
