-- EIFORCES — sélection éditoriale de la médiathèque publique
--
-- La médiathèque publique ne doit afficher que les médias explicitement
-- sélectionnés par le community manager. Cette migration :
--   1. ajoute le drapeau show_in_public_gallery (false par défaut) ;
--   2. laisse donc tous les médias existants exclus de la galerie publique ;
--   3. restreint les lectures publiques au niveau RLS, en plus des requêtes
--      filtrées côté application ;
--   4. autorise la lecture publique des versions uniquement pour les médias
--      actifs et sélectionnés (nécessaire pour afficher les fichiers).
--
-- Migration NON DESTRUCTIVE : aucune suppression de fichier, aucun changement
-- de catégorie, aucune modification des usages des médias.

alter table public.media_assets
  add column if not exists show_in_public_gallery boolean not null default false;

comment on column public.media_assets.show_in_public_gallery is
  'Sélection éditoriale explicite : true = afficher ce média dans /mediatheque. Les médias existants et les nouveaux imports sont exclus par défaut.';

create index if not exists media_assets_public_gallery_idx
  on public.media_assets (show_in_public_gallery, status, updated_at desc);

-- La lecture publique des fiches média est limitée aux médias actifs et
-- explicitement sélectionnés. Le personnel authentifié conserve son accès
-- complet via la politique staff existante.
drop policy if exists "media_assets_public_active_read" on public.media_assets;
create policy "media_assets_public_active_read"
  on public.media_assets for select to anon, authenticated
  using (status = 'active' and show_in_public_gallery);

-- Nécessaire pour que la page publique puisse résoudre l'URL de la version
-- courante des seuls médias sélectionnés. Les politiques staff existantes
-- continuent de couvrir l'administration.
grant select on public.media_versions to anon;

drop policy if exists "media_versions_public_gallery_read" on public.media_versions;
create policy "media_versions_public_gallery_read"
  on public.media_versions for select to anon, authenticated
  using (
    exists (
      select 1
      from public.media_assets ma
      where ma.id = media_versions.asset_id
        and ma.status = 'active'
        and ma.show_in_public_gallery
    )
  );
