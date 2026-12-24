-- EIFORCES — suppression transactionnelle des médias non référencés.
-- Migration NON DESTRUCTIVE (fonctions, trigger et privilèges uniquement).
--
-- La suppression d'une ressource média doit supprimer ses versions puis la
-- ressource elle-même dans une transaction, uniquement si elle n'est utilisée
-- sur aucune page et référencée dans aucun historique. Le trigger
-- `media_assets_prevent_delete` et les clés étrangères RESTRICT restent garants
-- au niveau base de données.

-- Les versions restent immuables en usage normal ; seule la fonction
-- privilégiée de suppression physique peut les retirer, dans le cadre d'une
-- suppression de média non référencé.
create or replace function public.prevent_media_version_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE'
     and current_setting('app.allow_media_version_delete', true) = 'on' then
    return old;
  end if;
  raise exception 'Les versions média sont immuables : créez une nouvelle version.';
end;
$$;

create or replace function public.delete_media_asset(p_asset_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Accès réservé au personnel autorisé.';
  end if;

  if not exists (select 1 from public.media_assets where id = p_asset_id) then
    raise exception 'Ce média est introuvable.';
  end if;

  if exists (select 1 from public.media_usages where asset_id = p_asset_id)
     or exists (
       select 1 from public.media_history
       where asset_id = p_asset_id or previous_asset_id = p_asset_id
     ) then
    raise exception 'Ce média est utilisé ou référencé dans l''historique : archivez-le au lieu de le supprimer.';
  end if;

  perform set_config('app.allow_media_version_delete', 'on', true);
  delete from public.media_versions where asset_id = p_asset_id;
  delete from public.media_assets where id = p_asset_id;
  perform set_config('app.allow_media_version_delete', 'off', true);
end;
$$;

revoke all on function public.delete_media_asset(uuid) from public;
grant execute on function public.delete_media_asset(uuid) to authenticated;
