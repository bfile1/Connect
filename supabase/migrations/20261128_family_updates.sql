-- Run once, or repeat safely, AFTER exporting live data and reviewing this migration.
-- Adds profiles/photos and allows blank answers. Does not delete entries or change IDs.
begin;
-- Preserve a private, pre-migration copy. Reruns never overwrite this copy.
create schema if not exists connect_backups;
revoke all on schema connect_backups from public,anon,authenticated;
create table if not exists connect_backups.checkins_20261128 as table public.connect_checkins;
create table if not exists connect_backups.messages_20261128 as table public.connect_messages;
create table if not exists connect_backups.ideas_20261128 as table public.connect_ideas;
create table if not exists connect_backups.votes_20261128 as table public.connect_votes;
create table if not exists connect_backups.members_20261128 as table public.connect_members;
revoke all on all tables in schema connect_backups from public,anon,authenticated;
-- No client policies: backup copies are accessible only to the database administrator.
alter table connect_backups.checkins_20261128 enable row level security;
alter table connect_backups.messages_20261128 enable row level security;
alter table connect_backups.ideas_20261128 enable row level security;
alter table connect_backups.votes_20261128 enable row level security;
alter table connect_backups.members_20261128 enable row level security;
alter table public.connect_checkins alter column mood drop not null;
alter table public.connect_checkins alter column wellbeing drop not null;
alter table public.connect_checkins alter column happiness drop not null;
alter table public.connect_checkins alter column energy drop not null;
alter table public.connect_checkins add column if not exists snapshot_path text;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='connect_snapshot_path' and conrelid='public.connect_checkins'::regclass) then
  alter table public.connect_checkins add constraint connect_snapshot_path check(snapshot_path is null or snapshot_path ~ ('^'||family_id::text||'/'||person::text||'/[a-f0-9-]{36}[.]jpg$'));
 end if;
end $$;
create table if not exists public.connect_profiles(
 family_id uuid not null,
 person integer not null check(person between 0 and 4),
 name text not null check(length(trim(name)) between 1 and 40),
 icon text not null check(icon in ('🌿','🌸','🦁','🐻','🦊','🐨','🐼','🐯','🐸','🐶','🐱','🦋','🐬','🦉','🌻','⭐','🚀','🌈','⚽','🎨')),
 age integer check(age between 0 and 120),
 primary key(family_id,person)
);
insert into public.connect_profiles(family_id,person,name,icon,age)
 select distinct m.family_id,p.person,p.name,p.icon,p.age from public.connect_members m cross join
 (values(0,'Dad','🌿',null::integer),(1,'Mum','🌸',null::integer),(2,'Buddy','🦁',7),(3,'Archie','🐻',9),(4,'Ashton','🦊',11)) as p(person,name,icon,age)
 where not exists(select 1 from public.connect_profiles existing where existing.family_id=m.family_id)
 on conflict(family_id,person) do nothing;
alter table public.connect_profiles enable row level security;
revoke all on public.connect_profiles from anon,authenticated;
grant select,update on public.connect_profiles to authenticated;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='connect_profiles' and policyname='Family profiles') then
  create policy "Family profiles" on public.connect_profiles for select to authenticated using(family_id in(select family_id from public.connect_members where user_id=auth.uid()));
 end if;
end $$;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='connect_profiles' and policyname='Edit own profile') then
  create policy "Edit own profile" on public.connect_profiles for update to authenticated
 using(exists(select 1 from public.connect_members m where m.user_id=auth.uid() and m.family_id=connect_profiles.family_id and connect_profiles.person=any(m.slots)))
 with check(exists(select 1 from public.connect_members m where m.user_id=auth.uid() and m.family_id=connect_profiles.family_id and connect_profiles.person=any(m.slots)));
 end if;
end $$;
-- Do not allow a profile edit to rename/reassign stable identity keys.
revoke update on public.connect_profiles from authenticated;
grant update(name,icon,age) on public.connect_profiles to authenticated;
-- Each snapshot is a unique JPEG in a PRIVATE bucket; only the family can read it.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('connect-snapshots','connect-snapshots',false,2621440,array['image/jpeg']) on conflict(id) do nothing;
do $$ begin
 if exists(select 1 from storage.buckets where id='connect-snapshots' and public) then raise exception 'connect-snapshots must be a private bucket. Review existing bucket configuration.'; end if;
end $$;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Connect family photos') then
  create policy "Connect family photos" on storage.objects for select to authenticated using(bucket_id='connect-snapshots' and exists(select 1 from public.connect_members m where m.user_id=auth.uid() and split_part(name,'/',1)=m.family_id::text));
 end if;
end $$;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Connect upload own photos') then
  create policy "Connect upload own photos" on storage.objects for insert to authenticated with check(bucket_id='connect-snapshots' and name ~ '^[a-f0-9-]{36}/[0-4]/[a-f0-9-]{36}[.]jpg$' and exists(select 1 from public.connect_members m where m.user_id=auth.uid() and split_part(name,'/',1)=m.family_id::text and split_part(name,'/',2)=any(array(select unnest(m.slots)::text))));
 end if;
end $$;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='Connect remove own photos') then
  create policy "Connect remove own photos" on storage.objects for delete to authenticated using(bucket_id='connect-snapshots' and exists(select 1 from public.connect_members m where m.user_id=auth.uid() and split_part(name,'/',1)=m.family_id::text and split_part(name,'/',2)=any(array(select unnest(m.slots)::text))));
 end if;
end $$;
commit;
