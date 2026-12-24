-- EIFORCES — médiathèque centralisée, versions immuables, historique par emplacement
-- et révisions des contenus.
-- Migration NON DESTRUCTIVE : création de tables/triggers/policies uniquement.
-- À exécuter sur un projet Supabase (test puis production) via `supabase db push`
-- ou l'éditeur SQL. Idempotente autant que possible.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Ressources média (identifiant stable) et versions immuables
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 255),
  original_name text,
  kind text not null default 'photo' check (kind in ('photo', 'video', 'document', 'presse')),
  category text not null default 'editorial' check (char_length(category) between 1 and 80),
  alt_text text check (alt_text is null or char_length(alt_text) <= 500),
  caption text check (caption is null or char_length(caption) <= 1000),
  focal_point text not null default 'center' check (focal_point in ('center', 'top', 'bottom', 'left', 'right')),
  checksum text,
  status text not null default 'active' check (status in ('active', 'archived')),
  current_version_id uuid,
  storage_bucket text not null default 'media',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  archived_at timestamptz
);

create unique index if not exists media_assets_checksum_active_idx
  on public.media_assets (checksum)
  where checksum is not null and status = 'active';

create index if not exists media_assets_status_created_idx
  on public.media_assets (status, created_at desc);

create index if not exists media_assets_kind_idx on public.media_assets (kind);

create table if not exists public.media_versions (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.media_assets(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  storage_path text not null unique,
  public_url text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  checksum text,
  change_note text check (change_note is null or char_length(change_note) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  unique (asset_id, version_number)
);

create index if not exists media_versions_asset_idx
  on public.media_versions (asset_id, version_number desc);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'media_assets_current_version_fk'
  ) then
    alter table public.media_assets
      add constraint media_assets_current_version_fk
      foreign key (current_version_id) references public.media_versions(id)
      on delete set null;
  end if;
end $$;

-- Versions immuables : on n'écrase jamais un fichier publié, on crée une nouvelle version.
create or replace function public.prevent_media_version_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Les versions média sont immuables : créez une nouvelle version.';
end;
$$;

drop trigger if exists media_versions_immutable on public.media_versions;
create trigger media_versions_immutable
  before update or delete on public.media_versions
  for each row execute function public.prevent_media_version_mutation();

create or replace function public.touch_media_asset()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  new.updated_by = coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

drop trigger if exists media_assets_touch on public.media_assets;
create trigger media_assets_touch
  before update on public.media_assets
  for each row execute function public.touch_media_asset();

-- Un média encore utilisé ou référencé dans l'historique ne peut pas être supprimé physiquement.
create or replace function public.prevent_referenced_media_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.media_usages where asset_id = old.id)
     or exists (select 1 from public.media_history where asset_id = old.id)
     or exists (
       select 1 from public.site_content sc
       where sc.data::text like '%' || (old.id::text) || '%'
     ) then
    raise exception 'Ce média est référencé : archivez-le au lieu de le supprimer.';
  end if;
  return old;
end;
$$;

drop trigger if exists media_assets_prevent_delete on public.media_assets;
create trigger media_assets_prevent_delete
  before delete on public.media_assets
  for each row execute function public.prevent_referenced_media_delete();

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Emplacements éditoriaux courants + historique append-only (restauration)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.media_usages (
  slot_id text primary key check (char_length(slot_id) between 1 and 200),
  page_key text check (page_key is null or char_length(page_key) <= 120),
  slot_label text,
  asset_id uuid not null references public.media_assets(id) on delete restrict,
  version_id uuid references public.media_versions(id) on delete set null,
  url text not null,
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users(id) on delete set null
);

create index if not exists media_usages_asset_idx on public.media_usages (asset_id);
create index if not exists media_usages_page_idx on public.media_usages (page_key);

create table if not exists public.media_history (
  id bigint generated by default as identity primary key,
  slot_id text not null check (char_length(slot_id) between 1 and 200),
  page_key text,
  slot_label text,
  action text not null check (action in ('assign', 'replace', 'remove', 'restore', 'import')),
  asset_id uuid references public.media_assets(id) on delete restrict,
  version_id uuid references public.media_versions(id) on delete set null,
  previous_asset_id uuid references public.media_assets(id) on delete restrict,
  previous_version_id uuid references public.media_versions(id) on delete set null,
  url text,
  previous_url text,
  restored_from_id bigint references public.media_history(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists media_history_slot_idx on public.media_history (slot_id, created_at desc);
create index if not exists media_history_asset_idx on public.media_history (asset_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Révisions des contenus (historique + dernier auteur)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.site_content_revisions (
  id bigint generated by default as identity primary key,
  content_key text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists site_content_revisions_key_idx
  on public.site_content_revisions (content_key, created_at desc);

create or replace function public.capture_site_content_revision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.site_content_revisions (content_key, data, created_by)
  values (new.key, new.data, auth.uid());

  delete from public.site_content_revisions
  where content_key = new.key
    and id not in (
      select id from public.site_content_revisions
      where content_key = new.key
      order by created_at desc, id desc
      limit 30
    );
  return new;
end;
$$;

drop trigger if exists site_content_revision_capture on public.site_content;
create trigger site_content_revision_capture
  after insert or update on public.site_content
  for each row execute function public.capture_site_content_revision();

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. RLS et privilèges
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.media_assets enable row level security;
alter table public.media_versions enable row level security;
alter table public.media_usages enable row level security;
alter table public.media_history enable row level security;
alter table public.site_content_revisions enable row level security;

drop policy if exists "media_assets_public_active_read" on public.media_assets;
create policy "media_assets_public_active_read"
  on public.media_assets for select to anon, authenticated
  using (status = 'active');

drop policy if exists "media_assets_staff_read" on public.media_assets;
create policy "media_assets_staff_read"
  on public.media_assets for select to authenticated
  using (public.is_staff());

drop policy if exists "media_assets_staff_insert" on public.media_assets;
create policy "media_assets_staff_insert"
  on public.media_assets for insert to authenticated
  with check (public.is_staff());

drop policy if exists "media_assets_staff_update" on public.media_assets;
create policy "media_assets_staff_update"
  on public.media_assets for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "media_versions_staff_read" on public.media_versions;
create policy "media_versions_staff_read"
  on public.media_versions for select to authenticated
  using (public.is_staff());

drop policy if exists "media_versions_staff_insert" on public.media_versions;
create policy "media_versions_staff_insert"
  on public.media_versions for insert to authenticated
  with check (public.is_staff());

drop policy if exists "media_usages_staff_read" on public.media_usages;
create policy "media_usages_staff_read"
  on public.media_usages for select to authenticated
  using (public.is_staff());

drop policy if exists "media_usages_staff_insert" on public.media_usages;
create policy "media_usages_staff_insert"
  on public.media_usages for insert to authenticated
  with check (public.is_staff());

drop policy if exists "media_usages_staff_update" on public.media_usages;
create policy "media_usages_staff_update"
  on public.media_usages for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "media_usages_staff_delete" on public.media_usages;
create policy "media_usages_staff_delete"
  on public.media_usages for delete to authenticated
  using (public.is_staff());

drop policy if exists "media_history_staff_read" on public.media_history;
create policy "media_history_staff_read"
  on public.media_history for select to authenticated
  using (public.is_staff());

drop policy if exists "media_history_staff_insert" on public.media_history;
create policy "media_history_staff_insert"
  on public.media_history for insert to authenticated
  with check (public.is_staff());

drop policy if exists "site_content_revisions_staff_read" on public.site_content_revisions;
create policy "site_content_revisions_staff_read"
  on public.site_content_revisions for select to authenticated
  using (public.is_staff());

grant select on public.media_assets to anon, authenticated;
grant select, insert, update on public.media_assets to authenticated;

grant select, insert on public.media_versions to authenticated;

grant select, insert, update, delete on public.media_usages to authenticated;

grant select, insert on public.media_history to authenticated;

grant select on public.site_content_revisions to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Bucket Storage « media » (créé/mis à jour de façon idempotente)
-- ─────────────────────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  524288000,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'application/pdf']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media_public_read" on storage.objects;
create policy "media_public_read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'media');

drop policy if exists "media_staff_insert" on storage.objects;
create policy "media_staff_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_staff());

drop policy if exists "media_staff_update" on storage.objects;
create policy "media_staff_update"
  on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_staff())
  with check (bucket_id = 'media' and public.is_staff());

drop policy if exists "media_staff_delete" on storage.objects;
create policy "media_staff_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_staff());
