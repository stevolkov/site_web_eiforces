-- Test d'intégration SQL à exécuter sur une base SUPABASE DE TEST,
-- après les migrations. Aucune opération Storage. ROLLBACK à la fin.
begin;
insert into public.media_assets (id,title,kind,category,status)
values ('fe110ce5-0000-4000-8000-000000000001','TEST privé','photo','test','active');
insert into public.media_assets (id,title,kind,category,status,show_in_public_gallery)
values
 ('fe110ce5-0000-4000-8000-000000000002','TEST public','photo','test','active',true),
 ('fe110ce5-0000-4000-8000-000000000003','TEST archivé','photo','test','archived',true);
insert into public.media_versions (id,asset_id,version_number,storage_path,public_url)
values
 ('fe110ce5-0000-4000-9000-000000000001','fe110ce5-0000-4000-8000-000000000002',1,'test-gallery/old.jpg','https://example.test/old.jpg'),
 ('fe110ce5-0000-4000-9000-000000000002','fe110ce5-0000-4000-8000-000000000002',2,'test-gallery/current.jpg','https://example.test/current.jpg');
update public.media_assets
set current_version_id = 'fe110ce5-0000-4000-9000-000000000002'
where id = 'fe110ce5-0000-4000-8000-000000000002';

-- Vérification du défaut : aucune sélection automatique.
do $$
begin
  if (select show_in_public_gallery from public.media_assets where id = 'fe110ce5-0000-4000-8000-000000000001') is distinct from false then
    raise exception 'Nouveau média publié sans consentement éditorial';
  end if;
end $$;

set local role anon;
do $$
begin
  if (select count(*) from public.media_assets
      where id in ('fe110ce5-0000-4000-8000-000000000001','fe110ce5-0000-4000-8000-000000000002','fe110ce5-0000-4000-8000-000000000003')) <> 1 then
    raise exception 'RLS incorrecte : médias privés ou archivés visibles';
  end if;
  if not exists (select 1 from public.media_assets where id = 'fe110ce5-0000-4000-8000-000000000002') then
    raise exception 'Média sélectionné non visible';
  end if;
  if exists (select 1 from public.media_versions where id = 'fe110ce5-0000-4000-9000-000000000001')
      or not exists (select 1 from public.media_versions where id = 'fe110ce5-0000-4000-9000-000000000002') then
    raise exception 'RLS des versions incorrecte';
  end if;
end $$;
reset role;
update public.media_assets
set show_in_public_gallery = false
where id = 'fe110ce5-0000-4000-8000-000000000002';
set local role anon;
do $$
begin
  if exists (select 1 from public.media_assets where id = 'fe110ce5-0000-4000-8000-000000000002')
     or exists (select 1 from public.media_versions where id = 'fe110ce5-0000-4000-9000-000000000002') then
    raise exception 'Retrait non effectif';
  end if;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.media_assets where id = 'fe110ce5-0000-4000-8000-000000000002' and category = 'test')
     or not exists (select 1 from public.media_versions where id = 'fe110ce5-0000-4000-9000-000000000002') then
    raise exception 'Retrait destructif';
  end if;
end $$;
rollback;
