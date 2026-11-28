-- Beta family setup. Requires all earlier migrations. Keeps existing family IDs/data.
-- Expanded checks replace validation rules, not records. Entire upgrade is transactional.
begin;
create table if not exists public.connect_families(
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 60),
 created_at timestamptz not null default now()
);
insert into public.connect_families(id,name) select distinct family_id,'Our family' from public.connect_members on conflict(id) do nothing;
alter table public.connect_families enable row level security;
revoke all on public.connect_families from public,anon,authenticated;
grant select on public.connect_families to authenticated;
do $$ begin
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='connect_families' and policyname='Own family only') then
 create policy "Own family only" on public.connect_families for select to authenticated using(id in(select family_id from public.connect_members where user_id=auth.uid()));
 end if;
end $$;
revoke insert,update,delete,truncate,references,trigger on public.connect_members from anon,authenticated;
-- Parent identities remain 0/1. Up to twelve child profiles use identities 2..13.
alter table public.connect_members drop constraint if exists connect_members_slots_check;
alter table public.connect_members add constraint connect_members_slots_check check(cardinality(slots)>0 and slots <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13]);
alter table public.connect_profiles drop constraint if exists connect_profiles_person_check;
alter table public.connect_profiles add constraint connect_profiles_person_check check(person between 0 and 13);
alter table public.connect_messages drop constraint if exists connect_messages_recipient_check;
alter table public.connect_messages add constraint connect_messages_recipient_check check(recipient='all' or recipient ~ '^(0|[1-9]|1[0-3])$');
alter table public.connect_push_events drop constraint if exists connect_push_events_person_check;
alter table public.connect_push_events add constraint connect_push_events_person_check check(person between 0 and 13);
alter policy "Connect upload own photos" on storage.objects with check(bucket_id='connect-snapshots' and name ~ '^[a-f0-9-]{36}/(0|[1-9]|1[0-3])/[a-f0-9-]{36}[.]jpg$' and exists(select 1 from public.connect_members m where m.user_id=auth.uid() and split_part(name,'/',1)=m.family_id::text and split_part(name,'/',2)=any(array(select unnest(m.slots)::text))));
create table if not exists public.connect_beta_invites(
 id uuid primary key default gen_random_uuid(),
 issued_family uuid not null references public.connect_families(id),
 token_hash bytea not null unique,
 expires_at timestamptz not null default now()+interval '14 days',
 created_at timestamptz not null default now(),
 used_by uuid references auth.users(id),
 created_family uuid references public.connect_families(id),
 used_at timestamptz,
 revoked_at timestamptz
);
create table if not exists public.connect_family_invites(
 id uuid primary key default gen_random_uuid(),
 family_id uuid not null references public.connect_families(id),
 token_hash bytea not null unique,
 slots integer[] not null check(cardinality(slots)>0 and slots <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13]),
 kind text not null check(kind in('parent','children')),
 expires_at timestamptz not null default now()+interval '7 days',
 created_at timestamptz not null default now(),
 used_by uuid references auth.users(id),
 used_at timestamptz,
 revoked_at timestamptz
);
alter table public.connect_beta_invites enable row level security;
alter table public.connect_family_invites enable row level security;
revoke all on public.connect_beta_invites,public.connect_family_invites from public,anon,authenticated;
-- Helpers are private: callers can only invoke the explicitly granted public operations.
create or replace function public.connect_verified_user() returns uuid
language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or not exists(select 1 from auth.users where id=caller and email_confirmed_at is not null) then
  raise exception 'Confirm your email address and sign in first.';
 end if;
 return caller;
end $$;
create or replace function public.connect_parent_family() returns uuid
language plpgsql security definer set search_path='' as $$
declare caller uuid:=public.connect_verified_user(); family uuid;
begin
 select family_id into family from public.connect_members where user_id=caller and cardinality(slots)=1 and slots[1] in(0,1);
 if family is null then raise exception 'Only a parent can manage family invitations.'; end if;
 return family;
end $$;
create or replace function public.connect_create_beta_invite() returns text
language plpgsql security definer set search_path='' as $$
declare family uuid:=public.connect_parent_family(); token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
begin
 perform 1 from public.connect_families where id=family for update;
 if (select count(*) from public.connect_beta_invites where issued_family=family and used_at is null and revoked_at is null and expires_at>now())>=10 then raise exception 'Please revoke an unused beta invitation before creating another.'; end if;
 insert into public.connect_beta_invites(issued_family,token_hash) values(family,sha256(convert_to(token,'UTF8')));
 return token;
end $$;
create or replace function public.connect_create_family(beta_token text,family_name text,parent_name text,second_parent_name text,children jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare caller uuid:=public.connect_verified_user(); invitation public.connect_beta_invites%rowtype; family uuid; existing_family uuid; child jsonb; idx integer:=2; age_value integer;
 icons text[]:=array['🦁','🐻','🦊','🐨','🐼','🐯','🐸','🐶','🐱','🦋','🐬','🦉'];
begin
 perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
 select family_id into existing_family from public.connect_members where user_id=caller;
 if existing_family is not null then
  if beta_token ~ '^[a-f0-9]{64}$' and exists(select 1 from public.connect_beta_invites where token_hash=sha256(convert_to(beta_token,'UTF8')) and used_by=caller and created_family=existing_family) then return existing_family; end if;
  raise exception 'This account already belongs to a family. Use a different account to create another family.';
 end if;
 if beta_token is null or beta_token !~ '^[a-f0-9]{64}$' then raise exception 'Open a valid beta invitation first.'; end if;
 select * into invitation from public.connect_beta_invites where token_hash=sha256(convert_to(beta_token,'UTF8')) for update;
 if not found or invitation.used_at is not null or invitation.revoked_at is not null or invitation.expires_at<=now() then raise exception 'This beta invitation is invalid, expired, or already used.'; end if;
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
create or replace function public.connect_create_family_invite(target text,child_person integer default null) returns text
language plpgsql security definer set search_path='' as $$
declare family uuid:=public.connect_parent_family(); caller uuid:=auth.uid(); assigned integer[]; own_slot integer; token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
begin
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
declare caller uuid:=public.connect_verified_user(); invitation public.connect_family_invites%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(caller::text,0));
 if invite_token is null or invite_token !~ '^[a-f0-9]{64}$' then raise exception 'Open a valid family invitation first.'; end if;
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
create or replace function public.connect_family_status() returns jsonb
language plpgsql security definer set search_path='' as $$
declare family uuid:=public.connect_parent_family();
begin
 return jsonb_build_object('name',(select name from public.connect_families where id=family),
 'has_unlinked_parent',exists(select 1 from public.connect_profiles p where p.family_id=family and p.person in(0,1) and not exists(select 1 from public.connect_members m where m.family_id=family and p.person=any(m.slots))),
 'unlinked_children',coalesce((select jsonb_agg(p.person order by p.person) from public.connect_profiles p where p.family_id=family and p.person>=2 and not exists(select 1 from public.connect_members m where m.family_id=family and p.person=any(m.slots))),'[]'::jsonb),
 'invites',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'created_at',i.created_at,'expires_at',i.expires_at,'used_at',i.used_at,'revoked_at',i.revoked_at) order by i.created_at desc) from public.connect_family_invites i where i.family_id=family),'[]'::jsonb),
 'beta_invites',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'created_at',i.created_at,'expires_at',i.expires_at,'used_at',i.used_at,'revoked_at',i.revoked_at) order by i.created_at desc) from public.connect_beta_invites i where i.issued_family=family),'[]'::jsonb));
end $$;
create or replace function public.connect_revoke_invite(invite_id uuid,beta boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare family uuid:=public.connect_parent_family();
begin
 if beta then update public.connect_beta_invites set revoked_at=now() where id=invite_id and issued_family=family and used_at is null;
 else update public.connect_family_invites set revoked_at=now() where id=invite_id and family_id=family and used_at is null;
 end if;
end $$;
revoke all on function public.connect_verified_user(),public.connect_parent_family(),public.connect_create_beta_invite(),public.connect_create_family(text,text,text,text,jsonb),public.connect_create_family_invite(text,integer),public.connect_join_family(text),public.connect_family_status(),public.connect_revoke_invite(uuid,boolean) from public,anon,authenticated;
grant execute on function public.connect_create_beta_invite(),public.connect_create_family(text,text,text,text,jsonb),public.connect_create_family_invite(text,integer),public.connect_join_family(text),public.connect_family_status(),public.connect_revoke_invite(uuid,boolean) to authenticated;
commit;
