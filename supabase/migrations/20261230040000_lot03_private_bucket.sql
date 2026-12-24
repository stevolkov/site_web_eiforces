-- Dernière étape, après activation du relais média.
begin;
do $$ begin
 if not exists(select from storage.buckets where id='media') then raise exception 'Bucket media absent'; end if;
end $$;
update storage.buckets set public=false,file_size_limit=209715200 where id='media';
drop policy if exists media_public_read on storage.objects;
drop policy if exists media_staff_insert on storage.objects;
drop policy if exists media_staff_update on storage.objects;
drop policy if exists media_staff_delete on storage.objects;
drop policy if exists lot03_staff_preview on storage.objects;
create policy lot03_staff_preview on storage.objects for select to authenticated
 using(bucket_id='media' and public.is_staff());
drop policy if exists lot03_preview_gate on storage.objects;
create policy lot03_preview_gate on storage.objects as restrictive for select to anon,authenticated
 using(bucket_id<>'media' or public.is_staff());
drop policy if exists lot03_scanned_only on storage.objects;
create policy lot03_scanned_only on storage.objects as restrictive for insert to anon,authenticated
 with check(bucket_id<>'media');
drop policy if exists lot03_no_overwrite on storage.objects;
create policy lot03_no_overwrite on storage.objects as restrictive for update to anon,authenticated
 using(bucket_id<>'media') with check(bucket_id<>'media');
create or replace function public.lot03_can_remove(p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_admin() and not exists(select from public.media_versions where storage_path=p_path)
 and not exists(select from public.published_documents where p_path in (pdf_storage_path,cover_storage_path))
 and not exists(select from public.site_content where key<>'media_library' and strpos(data::text,p_path)>0)
 and p_path not like 'migrated/%';
$$;
revoke all on function public.lot03_can_remove(text) from public;
grant execute on function public.lot03_can_remove(text) to authenticated,anon;
drop policy if exists lot03_media_delete_admin on storage.objects;
create policy lot03_media_delete_admin on storage.objects as restrictive for delete to anon,authenticated
 using(bucket_id<>'media' or public.lot03_can_remove(name));
create policy media_staff_delete on storage.objects for delete to authenticated
 using(bucket_id='media' and public.is_admin());
commit;
