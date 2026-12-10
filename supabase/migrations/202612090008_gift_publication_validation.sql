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
