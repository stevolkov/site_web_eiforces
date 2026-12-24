-- Base de test avec profil éditeur authentifié uniquement. Tout est annulé à la fin.
begin;
do $$
declare
  gallery_id uuid := gen_random_uuid();
  page_id uuid := gen_random_uuid();
  legacy_id uuid := gen_random_uuid();
  version_id uuid := gen_random_uuid();
  other_version uuid := gen_random_uuid();
  slot text := 'test-lot02-' || gallery_id;
  rejected boolean;
begin
  if not public.is_staff() then raise exception 'Utiliser un profil éditeur de test.'; end if;
  insert into public.media_assets (id, title, kind, category, status, show_in_public_gallery) values
    (gallery_id, 'En galerie', 'photo', 'test', 'active', true),
    (page_id, 'En page', 'photo', 'test', 'active', false),
    (legacy_id, 'Ancienne archive', 'photo', 'test', 'archived', true);
  insert into public.media_versions(id,asset_id,version_number,storage_path,public_url)
  values (version_id,gallery_id,1,slot||'a.jpg','https://example.test/a.jpg'),
         (other_version,page_id,1,slot||'b.jpg','https://example.test/b.jpg');
  update public.media_assets set current_version_id=version_id where id=gallery_id;
  update public.media_assets set current_version_id=other_version where id=page_id;
  rejected := false;
  begin
    perform public.delete_media_asset(gallery_id);
  exception when others then
    if sqlerrm not like 'Retirez ce média de la galerie%' then raise; end if;
    rejected := true;
  end;
  if not rejected or not exists (select 1 from public.media_versions where id=version_id)
    then raise exception 'La suppression en galerie doit être entièrement annulée.'; end if;
  rejected := false;
  begin
    update public.media_assets set status='archived',show_in_public_gallery=false where id=gallery_id;
  exception when others then
    if sqlerrm not like 'Ce média est en galerie%' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Archivage direct en galerie autorisé.'; end if;
  perform public.assign_media_slot(slot, 'accueil', 'Photo', gallery_id,version_id,'assign',null,null);
  perform public.assign_media_slot(slot, 'accueil', 'Photo', page_id,other_version,'replace',null,null);
  if not exists (select 1 from public.media_assets where id=gallery_id and status='active' and show_in_public_gallery)
    then raise exception 'Le remplacement de la dernière utilisation a dépublié la photo.'; end if;
  if not exists (select 1 from public.media_usages where asset_id=page_id and slot_id=slot)
    then raise exception 'Nouvel emplacement absent.'; end if;
  rejected := false;
  begin
    update public.media_assets set status='archived' where id=page_id;
  exception when others then
    if sqlerrm not like 'Ce média est en galerie%' then raise; end if;
    rejected := true;
  end;
  if not rejected then raise exception 'Archivage avec emplacement autorisé.'; end if;
  perform public.assign_media_slot(slot, 'accueil', 'Photo', null,null,'remove',null,null);
  if not exists (select 1 from public.media_assets where id=page_id and status='archived')
    then raise exception 'Archivage habituel d’une photo retirée perdu.'; end if;
  update public.media_assets set show_in_public_gallery=false where id=gallery_id;
  update public.media_assets set status='archived' where id=gallery_id;
  update public.media_assets set status='active' where id=legacy_id;
  if exists(select 1 from public.media_assets where id=legacy_id and show_in_public_gallery)
    then raise exception 'La restauration a republié la photo.'; end if;
  if (select count(*) from public.media_history where slot_id=slot) <> 3
    then raise exception 'Historique incomplet.'; end if;
end;
$$;
rollback;
