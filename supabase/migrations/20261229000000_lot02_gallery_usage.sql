-- LOT02. Conserver les médias en galerie lors du retrait du dernier emplacement.
-- Rejouable après le LOT01. Aucune réécriture des données ou des fichiers.
begin;

create or replace function public.guard_gallery_media()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'active' and old.show_in_public_gallery then
      raise exception 'Retirez ce média de la galerie publique avant de le supprimer.';
    end if;
    return old;
  end if;

  if old.status = 'active' and new.status = 'archived' then
    if old.show_in_public_gallery or new.show_in_public_gallery
       or exists (select 1 from public.media_usages where asset_id = old.id) then
      raise exception 'Ce média est en galerie ou sur une page. Retirez ses usages avant de l’archiver.';
    end if;
  elsif old.status = 'archived' and new.status = 'active' then
    -- La restauration d’une ancienne archive ne vaut pas publication.
    new.show_in_public_gallery := false;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_gallery_media() from public;
drop trigger if exists media_assets_guard_gallery on public.media_assets;
create trigger media_assets_guard_gallery
  before update of status or delete on public.media_assets
  for each row execute function public.guard_gallery_media();

-- La suppression transactionnelle efface aussi les versions. Le contrôle
-- s’exécute avant la suppression de la fiche et annule toute la transaction.
-- La fonction métier conserve l’historique et ignore la galerie pour
-- l’archivage automatique dès le retrait d’un emplacement.
create or replace function public.assign_media_slot(
  p_slot_id text,
  p_page_key text,
  p_slot_label text,
  p_asset_id uuid,
  p_version_id uuid,
  p_action text,
  p_previous_url_fallback text,
  p_restored_from_id bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.media_usages%rowtype;
  v_asset public.media_assets%rowtype;
  v_version public.media_versions%rowtype;
  v_action text;
  v_url text := '';
  v_previous_url text;
begin
  if not public.is_staff() then
    raise exception 'Accès réservé au personnel autorisé.';
  end if;

  select * into v_existing
  from public.media_usages
  where slot_id = p_slot_id
  for update;

  v_previous_url := coalesce(v_existing.url, p_previous_url_fallback);

  if p_asset_id is null then
    delete from public.media_usages where slot_id = p_slot_id;
    v_url := coalesce(p_previous_url_fallback, v_existing.url, '');
    v_action := coalesce(p_action, 'remove');
  else
    select * into v_asset
    from public.media_assets
    where id = p_asset_id
    for update;

    if not found then
      raise exception 'Le média sélectionné est introuvable.';
    end if;

    select * into v_version
    from public.media_versions
    where asset_id = p_asset_id
      and id = coalesce(p_version_id, v_asset.current_version_id);

    if not found then
      raise exception 'La version du média sélectionné est introuvable.';
    end if;

    if v_asset.status <> 'active' then
      update public.media_assets
      set status = 'active', archived_at = null, updated_by = auth.uid()
      where id = p_asset_id;
    end if;

    insert into public.media_usages (
      slot_id, page_key, slot_label, asset_id, version_id, url,
      assigned_at, assigned_by
    )
    values (
      p_slot_id, p_page_key, p_slot_label, p_asset_id, v_version.id,
      v_version.public_url, now(), auth.uid()
    )
    on conflict (slot_id) do update
    set
      page_key = excluded.page_key,
      slot_label = excluded.slot_label,
      asset_id = excluded.asset_id,
      version_id = excluded.version_id,
      url = excluded.url,
      assigned_at = excluded.assigned_at,
      assigned_by = excluded.assigned_by;

    v_url := v_version.public_url;
    v_action := coalesce(p_action, case when v_existing.slot_id is null then 'assign' else 'replace' end);
  end if;

  insert into public.media_history (
    slot_id, page_key, slot_label, action,
    asset_id, version_id, previous_asset_id, previous_version_id,
    url, previous_url, restored_from_id, created_by
  )
  values (
    p_slot_id, p_page_key, p_slot_label, v_action,
    p_asset_id, case when p_asset_id is null then null else v_version.id end,
    case when v_existing.slot_id is null then null else v_existing.asset_id end,
    case when v_existing.slot_id is null then null else v_existing.version_id end,
    case when p_asset_id is null then null else v_url end,
    v_previous_url, p_restored_from_id, auth.uid()
  );

  if v_existing.slot_id is not null
     and v_existing.asset_id is distinct from p_asset_id
     and not exists (
       select 1 from public.media_usages
       where asset_id = v_existing.asset_id
         and slot_id <> p_slot_id
     )
  then
    update public.media_assets
    set status = 'archived', archived_at = now(), updated_by = auth.uid()
    where id = v_existing.asset_id
      and status = 'active'
      and show_in_public_gallery is false;
  end if;

  return jsonb_build_object(
    'url', v_url,
    'asset_id', p_asset_id,
    'version_id', case when p_asset_id is null then null else v_version.id end
  );
end;
$$;

revoke all on function public.assign_media_slot(text, text, text, uuid, uuid, text, text, bigint) from public;
grant execute on function public.assign_media_slot(text, text, text, uuid, uuid, text, text, bigint) to authenticated;
commit;
