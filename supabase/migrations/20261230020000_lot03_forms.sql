begin;
create table if not exists eiforces_private.quotas(
 fingerprint text primary key, until_ts timestamptz not null, hits int not null
);
create index if not exists quotas_expiry on eiforces_private.quotas(until_ts);
create or replace function eiforces_private.consume(k text,cap int,duration interval) returns void
language plpgsql set search_path='' as $$
declare n int;
begin
 insert into eiforces_private.quotas as q values(encode(sha256(convert_to(k,'UTF8')),'hex'),now()+duration,1)
 on conflict(fingerprint) do update set
 hits=case when q.until_ts<=now() then 1 else q.hits+1 end,
 until_ts=case when q.until_ts<=now() then excluded.until_ts else q.until_ts end
 returning hits into n;
 if n>cap then raise exception 'Envois trop fréquents' using errcode='PT429'; end if;
end;
$$;
create or replace function public.send_public_form(kind text,payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 mail text:=lower(btrim(coalesce(payload->>'email','')));
 who text:=btrim(coalesce(payload->>'name',''));
 title text:=btrim(coalesce(payload->>'subject',''));
 body text:=btrim(coalesce(payload->>'message',''));
 motif text:=coalesce(payload->>'category','');
 info text:=btrim(coalesce(payload->>'details',''));
 headers jsonb:=nullif(current_setting('request.headers',true),'')::jsonb;
 ip text:=coalesce(headers->>'cf-connecting-ip',headers->>'x-real-ip');
begin
 if kind is null or kind not in ('contact','newsletter','report') or jsonb_typeof(payload) is distinct from 'object'
 or octet_length(payload::text)>32000 then raise exception 'Formulaire invalide'; end if;
 if kind<>'report' and (length(mail) not between 5 and 254 or
  mail !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$') then raise exception 'Adresse invalide'; end if;
 if kind='contact' and (length(who) not between 1 and 100 or length(title) not between 1 and 120
  or length(body) not between 1 and 5000) then raise exception 'Message invalide'; end if;
 if kind='report' and (motif not in ('Comptes fictifs','Arnaques','Contenus suspects') or length(info)>2000)
  then raise exception 'Signalement invalide'; end if;
 delete from eiforces_private.quotas where until_ts<=now();
 perform eiforces_private.consume(kind||':all',120,interval '1 minute');
 if ip is not null then perform eiforces_private.consume(kind||':ip:'||ip,15,interval '10 minutes'); end if;
 if kind<>'report' then perform eiforces_private.consume(kind||':mail:'||mail,5,interval '15 minutes'); end if;
 perform eiforces_private.consume(kind||':dup:'||case when kind='report' then jsonb_build_array(ip,motif,info)::text
   when kind='contact' then jsonb_build_array(mail,title,body)::text else mail end,1,interval '1 minute');
 if kind='contact' then insert into public.contact_messages(name,email,subject,message) values(who,mail,title,body);
 elsif kind='report' then insert into public.reports(category,details) values(motif,nullif(info,''));
 else insert into public.newsletter_subscribers(email) values(mail) on conflict(email) do nothing; end if;
end;
$$;
revoke insert on public.contact_messages,public.reports,public.newsletter_subscribers from public,anon,authenticated;
revoke all on function public.send_public_form(text,jsonb) from public;
grant execute on function public.send_public_form(text,jsonb) to anon,authenticated;
commit;
