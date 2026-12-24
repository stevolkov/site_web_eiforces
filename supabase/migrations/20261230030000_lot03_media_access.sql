begin;
drop policy if exists site_content_public_read on public.site_content;
create policy site_content_public_read on public.site_content for select to anon,authenticated
 using(key<>'media_library' or public.is_staff());
create index if not exists lot03_path_idx on public.media_versions(storage_path);
-- Le service construit l'URL canonique, et décide si un chemin est une illustration par défaut.
create or replace function public.lot03_visible(p_path text,p_canonical text,p_default boolean) returns boolean
language sql stable security definer set search_path='' as $$
 with versions as (
   select a.status,a.show_in_public_gallery,v.id=a.current_version_id as current_version
   from public.media_versions v join public.media_assets a on a.id=v.asset_id
   where v.storage_path=p_path and a.storage_bucket='media'
 )
 select not exists(select from versions where status='archived')
 and (
   exists(select from versions where status='active' and current_version and show_in_public_gallery)
   or exists(select from public.published_documents where is_published and
       (p_path in (pdf_storage_path,cover_storage_path) or p_canonical in (pdf_url,cover_image_url)))
   or exists(select from public.site_content where key in (
     'news','publications','formations','concours','stats','vigie','notes','missions','cooperation',
     'infra','texts','partners','documents','timeline','formations_fondamental','formations_thematique',
     'home_gallery','home_videos','home_pillars','org_board')
     and strpos(data::text,to_jsonb(p_canonical)::text)>0)
   or (p_default is true and (not exists(select from versions)
       or exists(select from versions where current_version and status='active')))
 );
$$;
revoke all on function public.lot03_visible(text,text,boolean) from public,anon,authenticated;
grant execute on function public.lot03_visible(text,text,boolean) to service_role;
commit;
