-- EIFORCES — transactions atomiques pour la médiathèque centralisée.
-- Migration NON DESTRUCTIVE : création/remplacement de fonctions uniquement.
-- Elle doit être appliquée sur un environnement de test puis sur la production.

create or replace function public.create_media_asset_record(
  p_title text,
  p_original_name text,
  p_kind text,
  p_category text,
  p_alt_text text,
  p_caption text,
  p_checksum text,
  p_storage_path text,
  p_public_url text,
  p_mime_type text,
  p_size_bytes bigint,
  p_width integer,
  p_height integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_asset public.media_assets%rowtype;
  v_version public.media_versions%rowtype;
begin
  if not public.is_staff() then
    raise exception 'Accès réservé au personnel autorisé.';
  end if;

  if p_kind not in ('photo', 'video', 'document', 'presse') then
    raise exception 'Type de média invalide.';
  end if;

  insert into public.media_assets (
    title, original_name, kind, category, alt_text, caption, checksum,
    status, storage_bucket, created_by, updated_by
  )
  values (
    p_title, p_original_name, p_kind, p_category, p_alt_text, p_caption, p_checksum,
    'active', 'media', auth.uid(), auth.uid()
  )
  returning * into v_asset;

  insert into public.media_versions (
    asset_id, version_number, storage_path, public_url, mime_type,
    size_bytes, width, height, checksum, change_note, created_by
  )
  values (
    v_asset.id, 1, p_storage_path, p_public_url, p_mime_type,
    p_size_bytes, p_width, p_height, p_checksum, 'Import initial', auth.uid()
  )
  returning * into v_version;

  update public.media_assets
  set current_version_id = v_version.id, updated_by = auth.uid()
  where id = v_asset.id
  returning * into v_asset;

  return jsonb_build_object(
    'asset', to_jsonb(v_asset),
    'version', to_jsonb(v_version)
  );
end;
$$;

create or replace function public.replace_media_asset_version(
  p_asset_id uuid,
  p_original_name text,
  p_title text,
  p_kind text,
  p_storage_path text,
  p_public_url text,
  p_mime_type text,
  p_size_bytes bigint,
  p_width integer,
  p_height integer,
  p_checksum text,
  p_change_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_asset public.media_assets%rowtype;
  v_version public.media_versions%rowtype;
  v_next_number integer;
begin
  if not public.is_staff() then
    raise exception 'Accès réservé au personnel autorisé.';
  end if;

  select * into v_asset
  from public.media_assets
  where id = p_asset_id
  for update;

  if not found then
    raise exception 'Ce média est introuvable.';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next_number
  from public.media_versions
  where asset_id = p_asset_id;

  insert into public.media_versions (
    asset_id, version_number, storage_path, public_url, mime_type,
    size_bytes, width, height, checksum, change_note, created_by
  )
  values (
    p_asset_id, v_next_number, p_storage_path, p_public_url, p_mime_type,
    p_size_bytes, p_width, p_height, p_checksum, p_change_note, auth.uid()
  )
  returning * into v_version;

  update public.media_assets
  set
    current_version_id = v_version.id,
    checksum = p_checksum,
    kind = p_kind,
    title = p_title,
    original_name = p_original_name,
    status = 'active',
    archived_at = null,
    updated_by = auth.uid()
  where id = p_asset_id
  returning * into v_asset;

  return jsonb_build_object(
    'asset', to_jsonb(v_asset),
    'version', to_jsonb(v_version)
  );
end;
$$;

create or replace function public.restore_media_asset_version(
  p_asset_id uuid,
  p_version_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_asset public.media_assets%rowtype;
  v_version public.media_versions%rowtype;
  v_usage public.media_usages%rowtype;
begin
  if not public.is_staff() then
    raise exception 'Accès réservé au personnel autorisé.';
  end if;

  select * into v_asset
  from public.media_assets
  where id = p_asset_id
  for update;

  if not found then
    raise exception 'Ce média est introuvable.';
  end if;

  select * into v_version
  from public.media_versions
  where id = p_version_id and asset_id = p_asset_id;

  if not found then
    raise exception 'Cette version est introuvable.';
  end if;

  update public.media_assets
  set
    current_version_id = v_version.id,
    checksum = v_version.checksum,
    status = 'active',
    archived_at = null,
    updated_by = auth.uid()
  where id = p_asset_id
  returning * into v_asset;

  for v_usage in
    select * from public.media_usages
    where asset_id = p_asset_id
    for update
  loop
    update public.media_usages
    set
      version_id = v_version.id,
      url = v_version.public_url,
      assigned_at = now(),
      assigned_by = auth.uid()
    where slot_id = v_usage.slot_id;

    insert into public.media_history (
      slot_id, page_key, slot_label, action,
      asset_id, version_id, previous_asset_id, previous_version_id,
      url, previous_url, restored_from_id, created_by
    )
    values (
      v_usage.slot_id, v_usage.page_key, v_usage.slot_label, 'restore',
      p_asset_id, v_version.id, p_asset_id, v_usage.version_id,
      v_version.public_url, v_usage.url, null, auth.uid()
    );
  end loop;

  return jsonb_build_object(
    'asset', to_jsonb(v_asset),
    'version', to_jsonb(v_version)
  );
end;
$$;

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
      and status = 'active';
  end if;

  return jsonb_build_object(
    'url', v_url,
    'asset_id', p_asset_id,
    'version_id', case when p_asset_id is null then null else v_version.id end
  );
end;
$$;

revoke all on function public.create_media_asset_record(text, text, text, text, text, text, text, text, text, text, bigint, integer, integer) from public;
revoke all on function public.replace_media_asset_version(uuid, text, text, text, text, text, text, bigint, integer, integer, text, text) from public;
revoke all on function public.restore_media_asset_version(uuid, uuid) from public;
revoke all on function public.assign_media_slot(text, text, text, uuid, uuid, text, text, bigint) from public;

grant execute on function public.create_media_asset_record(text, text, text, text, text, text, text, text, text, text, bigint, integer, integer) to authenticated;
grant execute on function public.replace_media_asset_version(uuid, text, text, text, text, text, text, bigint, integer, integer, text, text) to authenticated;
grant execute on function public.restore_media_asset_version(uuid, uuid) to authenticated;
grant execute on function public.assign_media_slot(text, text, text, uuid, uuid, text, text, bigint) to authenticated;
