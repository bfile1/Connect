-- STAGING FIRST. Adds release gates, native subscriptions and deliberate deletion support.
-- Installation does not delete existing family data or enable public family signup.
begin;
create table if not exists public.connect_release_settings(id integer primary key check(id=1),allow_family_signup boolean not null default false);
insert into public.connect_release_settings values(1,false) on conflict do nothing;
alter table public.connect_release_settings enable row level security;
revoke all on public.connect_release_settings from public,anon,authenticated;
create table if not exists public.connect_parent_consents(user_id uuid primary key references auth.users(id) on delete cascade,policy_version text not null,accepted_at timestamptz not null default now());
alter table public.connect_parent_consents enable row level security;
revoke all on public.connect_parent_consents from public,anon,authenticated;
create table if not exists public.connect_native_push_subscriptions(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,family_id uuid not null,
 token text not null check(token ~ '^[a-fA-F0-9]{64,200}$'),environment text not null check(environment in('development','production')),created_at timestamptz not null default now(),unique(token,environment)
);
create table if not exists public.connect_native_push_deliveries(event_id uuid references public.connect_push_events(id) on delete cascade,subscription_id uuid references public.connect_native_push_subscriptions(id) on delete cascade,sent_at timestamptz not null default now(),primary key(event_id,subscription_id));
alter table public.connect_native_push_subscriptions enable row level security;
alter table public.connect_native_push_deliveries enable row level security;
revoke all on public.connect_native_push_subscriptions,public.connect_native_push_deliveries from public,anon,authenticated;
grant all on public.connect_native_push_subscriptions,public.connect_native_push_deliveries to service_role;
create table if not exists public.connect_deletion_jobs(
 id uuid primary key default gen_random_uuid(),receipt_hash bytea not null unique,requester_id uuid,family_id uuid,delete_user_ids uuid[] not null,storage_paths text[] not null,
 status text not null default 'pending' check(status in('pending','running','completed')),locked_until timestamptz,created_at timestamptz not null default now(),completed_at timestamptz
);
alter table public.connect_deletion_jobs enable row level security;
revoke all on public.connect_deletion_jobs from public,anon,authenticated;
grant all on public.connect_deletion_jobs to service_role;
create or replace function public.connect_verified_user() returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or not exists(select 1 from auth.users where id=caller and email_confirmed_at is not null) then raise exception 'Confirm your email address and sign in first.'; end if;
 if exists(select 1 from public.connect_deletion_jobs where status<>'completed' and caller=any(delete_user_ids)) then raise exception 'This account is being deleted.'; end if;
 return caller;
end $$;
create or replace function public.connect_accept_parent_terms(version text) returns void language plpgsql security definer set search_path='' as $$
declare caller uuid:=public.connect_verified_user();
begin
 if version is distinct from '2026-11-29' then raise exception 'Please review the current parent terms.'; end if;
 insert into public.connect_parent_consents(user_id,policy_version) values(caller,version) on conflict(user_id) do update set policy_version=excluded.policy_version,accepted_at=now();
end $$;
-- Called ONLY by the service-role function after identity verification and password reauthentication.
create or replace function public.connect_prepare_deletion(actor uuid,scope text,receipt_hash_value bytea) returns jsonb
language plpgsql security definer set search_path='' as $$
declare member public.connect_members%rowtype;job public.connect_deletion_jobs%rowtype;family uuid;persons integer[];whole boolean:=false;paths text[];backup text;removed boolean;
begin
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 select * into job from public.connect_deletion_jobs where actor=any(delete_user_ids) and status<>'completed' limit 1;
 if found then update public.connect_deletion_jobs set receipt_hash=receipt_hash_value where id=job.id returning * into job;return to_jsonb(job)-'receipt_hash';end if;
 if scope not in('account','family') then raise exception 'Invalid deletion scope.'; end if;
 select * into member from public.connect_members where user_id=actor;
 family:=member.family_id;
 if family is not null then perform pg_advisory_xact_lock(hashtextextended(family::text,1));select * into member from public.connect_members where user_id=actor for update;family:=member.family_id;end if;
 if family is not null then
  perform pg_advisory_xact_lock(hashtextextended(family::text,1));
  if scope='family' and not(cardinality(member.slots)=1 and member.slots[1] in(0,1)) then raise exception 'Only a parent can delete a family.'; end if;
  whole:=scope='family' or (cardinality(member.slots)=1 and member.slots[1] in(0,1) and not exists(select 1 from public.connect_members where family_id=family and user_id<>actor and cardinality(slots)=1 and slots[1] in(0,1)));
  persons:=case when whole then array(select person from public.connect_profiles where family_id=family) else member.slots end;
  select coalesce(array_agg(name),'{}') into paths from storage.objects where bucket_id='connect-snapshots' and split_part(name,'/',1)=family::text and (whole or split_part(name,'/',2)=any(array(select unnest(persons)::text)));
 else
  if scope='family' then raise exception 'No family to delete.'; end if;
  persons:='{}';paths:='{}';
 end if;
 insert into public.connect_deletion_jobs(receipt_hash,requester_id,family_id,delete_user_ids,storage_paths) values(receipt_hash_value,actor,family,array[actor],paths) returning * into job;
 if family is not null then
  -- Suppress ordinary new-input alerts for deliberate deletion, in this transaction only.
  perform set_config('connect.account_deletion','on',true);
  delete from public.connect_members where family_id=family and (whole or user_id=actor);
  delete from public.connect_checkins where family_id=family and person=any(persons);
  delete from public.connect_messages where family_id=family and person=any(persons);
  delete from public.connect_ideas where family_id=family and person=any(persons);
  delete from public.connect_votes where family_id=family and person=any(persons);
  delete from public.connect_push_events where family_id=family and person=any(persons);
  delete from public.connect_push_subscriptions where family_id=family and (whole or user_id=actor);
  delete from public.connect_native_push_subscriptions where family_id=family and (whole or user_id=actor);
  if whole then delete from public.connect_profiles where family_id=family;
  else update public.connect_profiles set name='Former member',icon='🌿',age=null where family_id=family and person=any(persons);end if;
  -- Remove the subject's copies in the known private migration backups as well.
  foreach backup in array array['checkins_20261128','messages_20261128','ideas_20261128','votes_20261128','members_20261128'] loop
   if to_regclass('connect_backups.'||backup) is not null then
    if backup='members_20261128' then execute format('delete from connect_backups.%I where family_id=$1 and ($2 or user_id=$3)',backup) using family,whole,actor;
    else execute format('delete from connect_backups.%I where family_id=$1 and ($2 or person=any($3))',backup) using family,whole,persons;end if;
   end if;
  end loop;
  if whole then
   delete from public.connect_family_invites where family_id=family;
   delete from public.connect_beta_invites where issued_family=family;
   update public.connect_beta_invites set created_family=null where created_family=family;
   delete from public.connect_families where id=family;
  else update public.connect_family_invites set revoked_at=now() where family_id=family and slots&&persons and used_at is null;end if;
 end if;
 update public.connect_beta_invites set used_by=null where used_by=actor;
 update public.connect_family_invites set used_by=null where used_by=actor;
 delete from public.connect_parent_consents where user_id=actor;
 return to_jsonb(job)-'receipt_hash';
end $$;
create or replace function public.connect_claim_deletion(job_id uuid) returns boolean language sql security definer set search_path='' as $$
 with claimed as(update public.connect_deletion_jobs set status='running',locked_until=now()+interval '2 minutes' where id=job_id and status<>'completed' and (locked_until is null or locked_until<now()) returning id) select exists(select 1 from claimed);
$$;
revoke all on function public.connect_verified_user(),public.connect_accept_parent_terms(text),public.connect_prepare_deletion(uuid,text,bytea),public.connect_claim_deletion(uuid) from public,anon,authenticated;
grant execute on function public.connect_accept_parent_terms(text) to authenticated;
grant execute on function public.connect_prepare_deletion(uuid,text,bytea),public.connect_claim_deletion(uuid) to service_role;
create or replace function public.connect_create_family(beta_token text,family_name text,parent_name text,second_parent_name text,children jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare caller uuid:=public.connect_verified_user(); invitation public.connect_beta_invites%rowtype; family uuid; existing_family uuid; child jsonb; idx integer:=2; age_value integer;
 icons text[]:=array['🦁','🐻','🦊','🐨','🐼','🐯','🐸','🐶','🐱','🦋','🐬','🦉'];
begin
 perform pg_advisory_xact_lock(hashtextextended(caller::text,0));perform public.connect_verified_user();
 select family_id into existing_family from public.connect_members where user_id=caller;
 if existing_family is not null then
  if beta_token ~ '^[a-f0-9]{64}$' and exists(select 1 from public.connect_beta_invites where token_hash=sha256(convert_to(beta_token,'UTF8')) and used_by=caller and created_family=existing_family) then return existing_family; end if;
  raise exception 'This account already belongs to a family. Use a different account to create another family.';
 end if;
 if beta_token is not null or not coalesce((select allow_family_signup from public.connect_release_settings where id=1),false) then
 if beta_token is null or beta_token !~ '^[a-f0-9]{64}$' then raise exception 'Open a valid beta invitation first.'; end if;
 select * into invitation from public.connect_beta_invites where token_hash=sha256(convert_to(beta_token,'UTF8')) for update;
 if not found or invitation.used_at is not null or invitation.revoked_at is not null or invitation.expires_at<=now() then raise exception 'This beta invitation is invalid, expired, or already used.'; end if;
 else
  if not exists(select 1 from public.connect_parent_consents where user_id=caller and policy_version='2026-11-29') then raise exception 'Please accept the parent terms before creating a family.';end if;
 end if;
 if family_name is null or length(trim(family_name)) not between 1 and 60 or parent_name is null or length(trim(parent_name)) not between 1 and 40 then raise exception 'Add a family name and your name.'; end if;
 if length(trim(coalesce(second_parent_name,'')))>40 then raise exception 'Parent names must be 40 characters or fewer.'; end if;
 if children is null or jsonb_typeof(children)<>'array' then raise exception 'Children must be a list.'; end if;
 if jsonb_array_length(children)>12 then raise exception 'The beta supports up to twelve children per family.'; end if;
 insert into public.connect_families(name) values(trim(family_name)) returning id into family;
 insert into public.connect_profiles(family_id,person,name,icon) values(family,0,trim(parent_name),'🌿');
 if length(trim(coalesce(second_parent_name,'')))>0 then insert into public.connect_profiles(family_id,person,name,icon) values(family,1,trim(second_parent_name),'🌸'); end if;
 for child in select value from jsonb_array_elements(children) loop
  if jsonb_typeof(child)<>'object' or jsonb_typeof(child->'name') is distinct from 'string' or child->>'name' is null or length(trim(child->>'name')) not between 1 and 40 then raise exception 'Each child needs a name of 1–40 characters.'; end if;
  age_value:=null;
  if child->>'age' is not null and child->>'age'<>'' then
   if child->>'age' !~ '^[0-9]{1,3}$' then raise exception 'Ages must be whole numbers from 0 to 120.'; end if;
   age_value:=(child->>'age')::integer;
   if age_value not between 0 and 120 then raise exception 'Ages must be from 0 to 120.'; end if;
  end if;
  insert into public.connect_profiles(family_id,person,name,icon,age) values(family,idx,trim(child->>'name'),icons[idx-1],age_value);
  idx:=idx+1;
 end loop;
 insert into public.connect_members(user_id,family_id,slots) values(caller,family,array[0]);
 update public.connect_beta_invites set used_by=caller,used_at=now(),created_family=family where id=invitation.id;
 return family;
end $$;
create or replace function public.connect_queue_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare row_data jsonb; kind_value text;
begin
 if current_setting('connect.account_deletion',true)='on' then if TG_OP='DELETE' then return OLD;else return NEW;end if;end if;
 if TG_OP='UPDATE' and to_jsonb(NEW)=to_jsonb(OLD) then return NEW; end if;
 if TG_OP='DELETE' then row_data:=to_jsonb(OLD); else row_data:=to_jsonb(NEW); end if;
 kind_value:=case TG_TABLE_NAME when 'connect_checkins' then 'check-in' when 'connect_messages' then 'message' when 'connect_ideas' then 'idea' when 'connect_votes' then 'vote' end;
 insert into public.connect_push_events(family_id,person,kind,action)
 values((row_data->>'family_id')::uuid,(row_data->>'person')::integer,kind_value,
 case TG_OP when 'UPDATE' then 'updated' when 'DELETE' then 'removed' else 'added' end);
 if TG_OP='DELETE' then return OLD; else return NEW; end if;
end $$;
grant select on public.connect_members,public.connect_profiles,public.connect_families,public.connect_checkins,public.connect_messages,public.connect_ideas,public.connect_votes to service_role;
create or replace function public.connect_export_photo_paths(actor uuid) returns text[] language plpgsql security definer set search_path='' as $$
declare member public.connect_members%rowtype;parent boolean;
begin
 select * into member from public.connect_members where user_id=actor;
 if not found then return '{}';end if;
 parent:=cardinality(member.slots)=1 and member.slots[1] in(0,1);
 return array(select name from storage.objects where bucket_id='connect-snapshots' and split_part(name,'/',1)=member.family_id::text and (parent or split_part(name,'/',2)=any(array(select unnest(member.slots)::text))) order by name);
end $$;
revoke all on function public.connect_export_photo_paths(uuid) from public,anon,authenticated;
grant execute on function public.connect_export_photo_paths(uuid) to service_role;
-- Serialize family writes with deletion so an in-flight entry cannot be saved after access removal.
create or replace function public.connect_guard_family_write() returns trigger language plpgsql set search_path='' as $$
declare family uuid;person_value integer;
begin
 if current_user not in('authenticated','anon') then if TG_OP='DELETE' then return OLD;else return NEW;end if;end if;
 if TG_OP='DELETE' then family:=OLD.family_id;person_value:=OLD.person;else family:=NEW.family_id;person_value:=NEW.person;end if;
 perform pg_advisory_xact_lock(hashtextextended(family::text,1));
 if not exists(select 1 from public.connect_members where user_id=auth.uid() and family_id=family and person_value=any(slots)) then raise exception 'This profile is no longer available to this account.';end if;
 if TG_OP='DELETE' then return OLD;else return NEW;end if;
end $$;
revoke all on function public.connect_guard_family_write() from public,anon,authenticated;
do $$ declare table_name text;begin
 foreach table_name in array array['connect_checkins','connect_messages','connect_ideas','connect_votes','connect_profiles'] loop
 if not exists(select 1 from pg_trigger where tgname='connect_guard_family_write' and tgrelid=('public.'||table_name)::regclass and not tgisinternal) then
 execute format('create trigger connect_guard_family_write before insert or update or delete on public.%I for each row execute function public.connect_guard_family_write()',table_name);
 end if;end loop;
end $$;
create or replace function public.connect_create_beta_invite() returns text
language plpgsql security definer set search_path='' as $$
declare family uuid:=public.connect_parent_family(); token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
begin
 perform pg_advisory_xact_lock(hashtextextended(family::text,1));
 if public.connect_parent_family() is distinct from family then raise exception 'This parent no longer belongs to the family.';end if;
 perform 1 from public.connect_families where id=family for update;
 if (select count(*) from public.connect_beta_invites where issued_family=family and used_at is null and revoked_at is null and expires_at>now())>=10 then raise exception 'Please revoke an unused beta invitation before creating another.'; end if;
 insert into public.connect_beta_invites(issued_family,token_hash) values(family,sha256(convert_to(token,'UTF8')));
 return token;
end $$;

create or replace function public.connect_create_family_invite(target text,child_person integer default null) returns text
language plpgsql security definer set search_path='' as $$
declare family uuid:=public.connect_parent_family(); caller uuid:=auth.uid(); assigned integer[]; own_slot integer; token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
begin
 perform pg_advisory_xact_lock(hashtextextended(family::text,1));
 if public.connect_parent_family() is distinct from family then raise exception 'This parent no longer belongs to the family.';end if;
 perform 1 from public.connect_families where id=family for update;
 select slots[1] into own_slot from public.connect_members where user_id=caller;
 if target='parent' then
  assigned:=array[1-own_slot];
  if not exists(select 1 from public.connect_profiles where family_id=family and person=assigned[1]) then raise exception 'This family has no second parent profile.'; end if;
 elsif target='children' then
  select array_agg(p.person order by p.person) into assigned from public.connect_profiles p where p.family_id=family and p.person>=2 and (child_person is null or p.person=child_person) and not exists(select 1 from public.connect_members m where m.family_id=family and p.person=any(m.slots));
 else raise exception 'Choose a parent or children invitation.';
 end if;
 if assigned is null or exists(select 1 from public.connect_members where family_id=family and slots&&assigned) then raise exception 'Those profiles already have an account. Sign in with that existing account instead.'; end if;
 if (select count(*) from public.connect_family_invites where family_id=family and used_at is null and revoked_at is null and expires_at>now())>=20 then raise exception 'Please revoke an unused family invitation first.'; end if;
 insert into public.connect_family_invites(family_id,token_hash,slots,kind) values(family,sha256(convert_to(token,'UTF8')),assigned,target);
 return token;
end $$;

create or replace function public.connect_join_family(invite_token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare caller uuid:=public.connect_verified_user(); invitation public.connect_family_invites%rowtype;invite_family uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(caller::text,0));perform public.connect_verified_user();
 if invite_token is null or invite_token !~ '^[a-f0-9]{64}$' then raise exception 'Open a valid family invitation first.'; end if;
 select family_id into invite_family from public.connect_family_invites where token_hash=sha256(convert_to(invite_token,'UTF8'));
 if invite_family is null then raise exception 'This family invitation is invalid, expired, or already used.';end if;
 perform pg_advisory_xact_lock(hashtextextended(invite_family::text,1));
 select * into invitation from public.connect_family_invites where token_hash=sha256(convert_to(invite_token,'UTF8')) for update;
 if not found then raise exception 'This family invitation is invalid, expired, or already used.'; end if;
 if invitation.used_by=caller and exists(select 1 from public.connect_members where user_id=caller and family_id=invitation.family_id and slots=invitation.slots) then return invitation.family_id; end if;
 if invitation.used_at is not null or invitation.revoked_at is not null or invitation.expires_at<=now() then raise exception 'This family invitation is invalid, expired, or already used.'; end if;
 if exists(select 1 from public.connect_members where user_id=caller) then raise exception 'This account already belongs to a family. Sign in with a separate account to accept this invitation.'; end if;
 perform 1 from public.connect_families where id=invitation.family_id for update;
 if exists(select 1 from public.connect_members where family_id=invitation.family_id and slots&&invitation.slots) then raise exception 'Those profiles have already been linked to an account.'; end if;
 insert into public.connect_members(user_id,family_id,slots) values(caller,invitation.family_id,invitation.slots);
 update public.connect_family_invites set used_by=caller,used_at=now() where id=invitation.id;
 return invitation.family_id;
end $$;
commit;
