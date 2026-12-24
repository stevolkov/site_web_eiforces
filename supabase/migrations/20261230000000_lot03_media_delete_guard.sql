-- Requires the existing trusted public.is_admin() predicate. Abort if absent.
begin;
do $$ begin
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'LOT03: public.is_admin() absent; vérifier les migrations antérieures.';
  end if;
end $$;
create or replace function public.lot03_guard_media_delete()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Suppression réservée aux administrateurs.' using errcode = '42501';
  end if;
  return old;
end;
$$;
revoke all on function public.lot03_guard_media_delete() from public;
drop trigger if exists lot03_guard_media_delete on public.media_assets;
create trigger lot03_guard_media_delete before delete on public.media_assets
for each row execute function public.lot03_guard_media_delete();
-- Block direct Storage deletes by editors, including through permissive existing policies.
drop policy if exists lot03_media_delete_admin on storage.objects;
create policy lot03_media_delete_admin on storage.objects as restrictive for delete to public
using (bucket_id <> 'media' or coalesce(public.is_admin(), false));
commit;
