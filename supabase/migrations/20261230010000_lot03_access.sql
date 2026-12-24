begin;
create schema if not exists eiforces_private;
revoke all on schema eiforces_private from public,anon,authenticated;
create table if not exists eiforces_private.sessions(
 sid uuid primary key, account uuid not null, last_seen timestamptz not null default now(), revoked_at timestamptz
);
create index if not exists sessions_account_idx on eiforces_private.sessions(account);
create table if not exists eiforces_private.cutoffs(account uuid primary key, cutoff timestamptz not null);

create or replace function eiforces_private.has_access(admin_only boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'aal'='aal2',false) and exists(
   select 1 from auth.sessions a join public.profiles p on p.id=a.user_id
   join eiforces_private.sessions s on s.sid=a.id and s.account=p.id
   left join eiforces_private.cutoffs c on c.account=s.account
   where a.user_id=auth.uid() and a.id=(auth.jwt()->>'session_id')::uuid
   and (p.role='admin' or (not admin_only and p.role='editor'))
   and s.revoked_at is null and s.last_seen>now()-interval '30 minutes'
   and (c.cutoff is null or a.created_at>c.cutoff)
 );
$$;
create or replace function public.is_staff() returns boolean language sql stable security definer
set search_path='' as $$select eiforces_private.has_access(false)$$;
create or replace function public.is_admin() returns boolean language sql stable security definer
set search_path='' as $$select eiforces_private.has_access(true)$$;

create or replace function public.open_staff_session() returns boolean
language plpgsql security definer set search_path='' as $$
declare s uuid := (auth.jwt()->>'session_id')::uuid;
begin
 if auth.jwt()->>'aal' is distinct from 'aal2' then return false; end if;
 insert into eiforces_private.sessions(sid,account)
 select a.id,a.user_id from auth.sessions a join public.profiles p on p.id=a.user_id
 left join eiforces_private.cutoffs c on c.account=p.id
 where a.id=s and p.id=auth.uid() and p.role in ('admin','editor')
 and a.created_at>now()-interval '30 minutes' and (c.cutoff is null or a.created_at>c.cutoff)
 on conflict do nothing;
 if found then
   insert into public.activity_log(action,target,user_id) values('Connexion MFA validée','Administration',auth.uid());
 end if;
 return public.is_staff();
end;
$$;
create or replace function public.touch_staff_session() returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_staff() then return false; end if;
 update eiforces_private.sessions set last_seen=greatest(last_seen,now())
 where sid=(auth.jwt()->>'session_id')::uuid and account=auth.uid() and revoked_at is null;
 return found;
end;
$$;
create or replace function public.end_staff_session() returns void
language plpgsql security definer set search_path='' as $$
begin
 update eiforces_private.sessions set revoked_at=now()
 where sid=(auth.jwt()->>'session_id')::uuid and account=auth.uid() and revoked_at is null;
 if found then
   insert into public.activity_log(action,target,user_id) values('Déconnexion','Administration',auth.uid());
 end if;
end;
$$;
create or replace function eiforces_private.close_all(uid uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 insert into eiforces_private.cutoffs values(uid,clock_timestamp())
 on conflict(account) do update set cutoff=greatest(eiforces_private.cutoffs.cutoff,excluded.cutoff);
 update eiforces_private.sessions set revoked_at=now() where account=uid and revoked_at is null;
end;
$$;
create or replace function public.revoke_staff_access(p_account uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise insufficient_privilege; end if;
 if not exists(select from public.profiles where id=p_account) then raise exception 'Compte introuvable'; end if;
 perform eiforces_private.close_all(p_account);
 insert into public.activity_log(action,target,user_id) values('Accès aux sessions révoqué',p_account::text,auth.uid());
end;
$$;
create or replace function eiforces_private.role_changed() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.id=auth.uid() then raise insufficient_privilege; end if;
 perform eiforces_private.close_all(new.id);
 insert into public.activity_log(action,target,user_id) values('Rôle modifié · '||old.role||' → '||new.role,new.id::text,auth.uid());
 return new;
end;
$$;
drop trigger if exists lot03_role_change on public.profiles;
create trigger lot03_role_change after update of role on public.profiles for each row
when(old.role is distinct from new.role) execute function eiforces_private.role_changed();
revoke update on public.profiles from authenticated;
grant update(role) on public.profiles to authenticated;

drop policy if exists activity_log_staff_select on public.activity_log;
create policy activity_log_staff_select on public.activity_log for select to authenticated using(public.is_admin());
revoke insert,update,delete on public.activity_log from anon,authenticated;
create or replace function eiforces_private.log_media() returns trigger
language plpgsql security definer set search_path='' as $$
declare label text;
begin
 label:=case when tg_op='DELETE' then 'Média supprimé'
   when tg_op='INSERT' then 'Média ajouté'
   when old.status is distinct from new.status then 'Média · '||new.status
   when old.show_in_public_gallery is distinct from new.show_in_public_gallery
     then case when new.show_in_public_gallery then 'Ajout à la galerie' else 'Retrait de la galerie' end
   else 'Média modifié' end;
 insert into public.activity_log(action,target,user_id) values(label,coalesce(new.id,old.id)::text,auth.uid());
 return null;
end;
$$;
drop trigger if exists lot03_log_media on public.media_assets;
create trigger lot03_log_media after insert or update or delete on public.media_assets
for each row execute function eiforces_private.log_media();
revoke delete on public.site_content from anon,authenticated;
drop policy if exists site_content_staff_delete on public.site_content;
drop policy if exists published_documents_staff_delete on public.published_documents;
create policy published_documents_staff_delete on public.published_documents for delete to authenticated using(public.is_admin());
create or replace function public.reset_editorial_content() returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise insufficient_privilege; end if;
 delete from public.site_content where key not in ('','media_library');
end;
$$;
revoke all on function public.open_staff_session(),public.touch_staff_session(),public.end_staff_session(),
 public.revoke_staff_access(uuid),public.reset_editorial_content() from public,anon;
grant execute on function public.open_staff_session(),public.touch_staff_session(),public.end_staff_session(),
 public.revoke_staff_access(uuid),public.reset_editorial_content() to authenticated;

-- Hook Auth à activer après la migration. Le verrou est attaché au compte.
create table if not exists eiforces_private.attempts(
 account uuid primary key, since_ts timestamptz not null, failures int not null
);
create or replace function public.eiforces_password_check(event jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid := (event->>'user_id')::uuid; attempts int;
begin
 if uid is null then return '{"decision":"continue"}'::jsonb; end if;
 insert into eiforces_private.attempts as a values(uid,now(),0)
 on conflict(account) do update set
 since_ts=case when a.since_ts<=now()-interval '15 minutes' then now() else a.since_ts end,
 failures=case when a.since_ts<=now()-interval '15 minutes' then 0 else a.failures end
 returning failures into attempts;
 if attempts>=5 then
   return jsonb_build_object('decision','reject','message','Patientez avant de réessayer.','should_logout_user',false);
 end if;
 update eiforces_private.attempts set failures=case when (event->>'valid')::boolean then 0 else failures+1 end,
 since_ts=case when failures=0 then now() else since_ts end where account=uid;
 return '{"decision":"continue"}'::jsonb;
end;
$$;
revoke all on function public.eiforces_password_check(jsonb) from public,anon,authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.eiforces_password_check(jsonb) to supabase_auth_admin;

create or replace function public.delete_media_asset(p_asset_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  perform 1 from public.media_assets where id=p_asset_id for update;
  if exists(select from public.media_versions v where v.asset_id=p_asset_id and (
    exists(select from public.published_documents d where v.storage_path in (d.pdf_storage_path,d.cover_storage_path))
    or exists(select from public.site_content s where s.key<>'media_library' and strpos(s.data::text,to_jsonb(v.public_url)::text)>0)
  )) then raise exception 'Ce fichier est encore référencé.'; end if;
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

create or replace function eiforces_private.log_form_delete() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.activity_log(action,target,user_id) values('Suppression · '||tg_table_name,old.id::text,auth.uid());
 return null;
end;
$$;
drop policy if exists contact_messages_staff_delete on public.contact_messages;
create policy contact_messages_staff_delete on public.contact_messages for delete to authenticated using(public.is_admin());
revoke update on public.contact_messages from authenticated;
grant update(status) on public.contact_messages to authenticated;
drop trigger if exists lot03_form_delete on public.contact_messages;
create trigger lot03_form_delete after delete on public.contact_messages for each row execute function eiforces_private.log_form_delete();
drop policy if exists reports_staff_delete on public.reports;
create policy reports_staff_delete on public.reports for delete to authenticated using(public.is_admin());
revoke update on public.reports from authenticated;
grant update(status) on public.reports to authenticated;
drop trigger if exists lot03_form_delete on public.reports;
create trigger lot03_form_delete after delete on public.reports for each row execute function eiforces_private.log_form_delete();
drop policy if exists newsletter_staff_delete on public.newsletter_subscribers;
create policy newsletter_staff_delete on public.newsletter_subscribers for delete to authenticated using(public.is_admin());
revoke update on public.newsletter_subscribers from authenticated;
grant update(status,unsubscribed_at) on public.newsletter_subscribers to authenticated;
drop trigger if exists lot03_form_delete on public.newsletter_subscribers;
create trigger lot03_form_delete after delete on public.newsletter_subscribers for each row execute function eiforces_private.log_form_delete();

commit;
