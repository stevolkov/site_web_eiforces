-- Sélection publique : migration non destructive, idempotente.
-- Les sélections explicites existantes sont préservées ; les lignes historiques
-- sans sélection sont exclues. Aucun fichier, usage, catégorie ou média supprimé.
begin;
alter table public.media_assets
  add column if not exists show_in_public_gallery boolean;
alter table public.media_assets
  alter column show_in_public_gallery set default false;
update public.media_assets
  set show_in_public_gallery = false
  where show_in_public_gallery is null;
alter table public.media_assets
  alter column show_in_public_gallery set not null;

create index if not exists media_assets_public_gallery_idx
  on public.media_assets (show_in_public_gallery, status, updated_at desc);

drop policy if exists "media_assets_public_active_read" on public.media_assets;
create policy "media_assets_public_active_read"
  on public.media_assets for select to anon, authenticated
  using (status = 'active' and show_in_public_gallery is true);

-- Seule la version courante est publique dans le catalogue. Les historiques
-- restent accessibles au staff par la politique existante.
drop policy if exists "media_versions_public_gallery_read" on public.media_versions;
create policy "media_versions_public_gallery_read"
  on public.media_versions for select to anon, authenticated
  using (
    exists (
      select 1 from public.media_assets ma
      where ma.id = media_versions.asset_id
        and ma.current_version_id = media_versions.id
        and ma.status = 'active'
        and ma.show_in_public_gallery is true
    )
  );
grant select on public.media_versions to anon;
commit;
