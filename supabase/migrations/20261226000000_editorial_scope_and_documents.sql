-- EIFORCES — Périmètre éditorial strict côté serveur & gestion des publications PDF
-- Migration NON DESTRUCTIVE.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Table des documents et publications PDF (public.published_documents)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.published_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 255),
  description text not null default '' check (char_length(description) <= 5000),
  category text not null check (
    category in ('revue', 'scientifique', 'rapport', 'bulletin', 'officiel', 'formation', 'autre')
  ),
  published_at date not null default current_date,
  cover_image_url text,
  cover_storage_path text,
  pdf_url text not null check (char_length(pdf_url) > 0),
  pdf_storage_path text not null check (char_length(pdf_storage_path) > 0),
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_by uuid references auth.users(id) on delete set null default auth.uid()
);

create index if not exists published_documents_pub_idx
  on public.published_documents (is_published, category, published_at desc);

create or replace function public.touch_published_document()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  new.updated_by = auth.uid();
  return new;
end;
$$;

drop trigger if exists published_documents_touch on public.published_documents;
create trigger published_documents_touch
  before update on public.published_documents
  for each row execute function public.touch_published_document();

create or replace function public.log_published_document_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.activity_log (action, target, user_id)
    values ('Document ajouté', new.title, auth.uid());
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.activity_log (action, target, user_id)
    values (
      case when new.is_published and not old.is_published then 'Document publié'
           when not new.is_published and old.is_published then 'Document dépublié'
           else 'Document mis à jour' end,
      new.title,
      auth.uid()
    );
    return new;
  else
    insert into public.activity_log (action, target, user_id)
    values ('Document supprimé', old.title, auth.uid());
    return old;
  end if;
end;
$$;

drop trigger if exists published_documents_activity on public.published_documents;
create trigger published_documents_activity
  after insert or update or delete on public.published_documents
  for each row execute function public.log_published_document_change();

alter table public.published_documents enable row level security;

-- Lecture publique : uniquement les documents publiés ; le staff voit tout (brouillons inclus).
drop policy if exists "published_documents_select" on public.published_documents;
create policy "published_documents_select"
  on public.published_documents for select to anon, authenticated
  using (is_published = true or public.is_staff());

drop policy if exists "published_documents_staff_insert" on public.published_documents;
create policy "published_documents_staff_insert"
  on public.published_documents for insert to authenticated
  with check (public.is_staff());

drop policy if exists "published_documents_staff_update" on public.published_documents;
create policy "published_documents_staff_update"
  on public.published_documents for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "published_documents_staff_delete" on public.published_documents;
create policy "published_documents_staff_delete"
  on public.published_documents for delete to authenticated
  using (public.is_staff());

grant select on public.published_documents to anon, authenticated;
grant insert, update, delete on public.published_documents to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Restriction serveur du périmètre éditorial (public.site_content)
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.validate_site_content_editorial_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed_content_keys constant text[] := array[
    'news', 'publications', 'formations', 'concours', 'stats', 'vigie', 'notes',
    'missions', 'cooperation', 'infra', 'texts', 'partners', 'documents',
    'timeline', 'formations_fondamental', 'formations_thematique',
    'home_gallery', 'home_videos', 'home_pillars', 'org_board'
  ];
  allowed_text_keys constant text[] := array[
    'hero_title', 'hero_subtitle', 'hero_image', 'hero_image_kicker', 'hero_image_caption', 'hero_image_alt',
    'dg_photo', 'dg_grade', 'dg_name', 'dg_title',
    'home_pillars_title', 'home_pillars_intro',
    'home_intro_title', 'site_description', 'home_intro_paragraph', 'home_intro_image', 'home_intro_image_alt',
    'missions_section_title', 'missions_section_desc',
    'home_reach_title', 'home_reach_subtitle', 'home_reach_dg_quote', 'home_reach_crd_title',
    'home_news_title',
    'crd_section_title', 'crd_section_desc',
    'home_videos_title',
    'dg_word', 'home_testimonial_text', 'home_testimonial_badge', 'home_testimonial_badge_sub',
    'home_partners_title', 'home_partners_intro',
    'home_cta_title', 'home_cta_title_accent', 'home_cta_text',
    'org_title', 'org_subtitle', 'org_status_title', 'org_intro',
    'dga_name', 'dga_role', 'studies_name', 'studies_role', 'org_quick_title', 'org_quick_raw', 'org_missions_strip_title',
    'genese_page_title', 'genese_page_subtitle', 'genese_timeline_title', 'genese_timeline_description',
    'genese_cta_title', 'genese_page_intro',
    'missions_page_title', 'missions_page_subtitle', 'missions_tasks_title', 'missions_pillars_title',
    'missions_formations_title', 'missions_formations_raw',
    'org_chart_page_title', 'org_chart_page_subtitle',
    'infra_page_title', 'infra_page_subtitle', 'infra_campus_title', 'infra_campus_text', 'infra_image', 'infra_image_alt',
    'formations_page_title', 'formations_page_subtitle', 'formations_superieur_title', 'formations_superieur_intro',
    'formations_fondamental_title', 'formations_fondamental_intro',
    'formations_fondamental_pole_ordre_public_title', 'formations_fondamental_pole_ordre_public_subtitle', 'formations_fondamental_pole_ordre_public_desc',
    'formations_fondamental_pole_judiciaire_title', 'formations_fondamental_pole_judiciaire_subtitle', 'formations_fondamental_pole_judiciaire_desc',
    'formations_thematique_title',
    'formations_thematique_intro', 'formations_documents_title',
    'recherche_page_title', 'recherche_page_subtitle', 'crd_name', 'crd_short', 'crd_desc',
    'recherche_crd_axes_title', 'crd_axes_raw', 'recherche_themes_title', 'recherche_themes_raw',
    'recherche_vigie_title', 'recherche_vigie_description', 'recherche_notes_title', 'recherche_notes_heading',
    'recherche_notes_description', 'recherche_cta_title', 'recherche_cta_text',
    'publications_page_title', 'publications_page_subtitle', 'publications_officiels_title',
    'publications_abonnement_title', 'publications_abonnement_text',
    'cooperation_page_title', 'cooperation_page_subtitle', 'cooperation_bilaterale_title',
    'cooperation_multilaterale_title', 'cooperation_autres_title',
    'actualites_page_title', 'actualites_page_subtitle', 'actualites_ops_title', 'actualites_ops_text',
    'actualites_ops_tags_raw', 'actualites_ops_image', 'actualites_ops_image_alt',
    'concours_page_title', 'concours_page_subtitle', 'concours_steps_title', 'concours_steps_raw',
    'concours_apply_title', 'concours_apply_text', 'concours_email_1', 'concours_email_2',
    'concours_calendar_title', 'concours_calendar_raw',
    'mediatheque_page_title', 'mediatheque_page_subtitle', 'mediatheque_gallery_title',
    'contact_page_title', 'contact_page_subtitle', 'contact_form_title', 'contact_form_intro',
    'contact_address', 'contact_campus', 'contact_phone', 'contact_phone_alt', 'contact_email',
    'contact_email2', 'contact_po_box', 'contact_signal_title', 'contact_report_description',
    'contact_map_title', 'contact_map_caption',
    'forum_page_title', 'forum_page_subtitle', 'forum_page_heading', 'forum_page_body',
    'legal_mentions_title', 'legal_mentions_subtitle', 'legal_mentions_card_title', 'legal_mentions_body',
    'legal_privacy_title', 'legal_privacy_subtitle', 'legal_privacy_card_title', 'legal_privacy_body',
    'social_facebook', 'social_youtube', 'social_linkedin'
  ];
  k text;
  social_val text;
begin
  if not (new.key = any(allowed_content_keys)) then
    raise exception 'Clé de contenu non autorisée : %', new.key;
  end if;

  if new.key = 'texts' then
    if jsonb_typeof(new.data) <> 'object' then
      raise exception 'Le contenu texts doit être un objet JSON.';
    end if;

    for k in select jsonb_object_keys(new.data) loop
      if not (k = any(allowed_text_keys)) then
        raise exception 'Champ éditorial non autorisé (élément fixe) : %', k;
      end if;
    end loop;

    for k in select unnest(array['social_facebook', 'social_youtube', 'social_linkedin']) loop
      if new.data ? k then
        social_val := btrim(coalesce(new.data ->> k, ''));
        if social_val <> '' and social_val !~* '^https?://[^\s/$.?#].[^\s]*$' then
          raise exception 'URL sociale invalide pour %', k;
        end if;
      end if;
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists site_content_validate_editorial_scope on public.site_content;
create trigger site_content_validate_editorial_scope
  before insert or update on public.site_content
  for each row execute function public.validate_site_content_editorial_scope();
