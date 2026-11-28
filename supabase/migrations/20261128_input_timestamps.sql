-- Additive only. Keeps all existing entries. No invented timestamps for old records.
begin;
alter table public.connect_checkins add column if not exists created_at timestamptz;
alter table public.connect_checkins add column if not exists updated_at timestamptz;
alter table public.connect_checkins add column if not exists snapshot_at timestamptz;
alter table public.connect_messages add column if not exists updated_at timestamptz;
alter table public.connect_ideas add column if not exists updated_at timestamptz;
alter table public.connect_votes add column if not exists created_at timestamptz;
alter table public.connect_votes add column if not exists updated_at timestamptz;
alter table public.connect_profiles add column if not exists created_at timestamptz;
alter table public.connect_profiles add column if not exists updated_at timestamptz;
create or replace function public.connect_stamp_input() returns trigger
language plpgsql set search_path='' as $$
declare saved_time timestamptz := clock_timestamp();
begin
 if TG_OP='INSERT' then
  NEW.created_at:=saved_time;
  NEW.updated_at:=saved_time;
  if TG_TABLE_NAME='connect_checkins' then
   NEW.snapshot_at:=case when NEW.snapshot_path is not null then saved_time else null end;
  end if;
 else
  -- Never let a client rewrite creation time, or treat migration time as submission time.
  NEW.created_at:=OLD.created_at;
  NEW.updated_at:=OLD.updated_at;
  if TG_TABLE_NAME='connect_checkins' then
   NEW.snapshot_at:=case when NEW.snapshot_path is distinct from OLD.snapshot_path then
    case when NEW.snapshot_path is not null then saved_time else null end
   else OLD.snapshot_at end;
  end if;
  if (to_jsonb(NEW)-'created_at'-'updated_at') is distinct from (to_jsonb(OLD)-'created_at'-'updated_at') then
   NEW.updated_at:=saved_time;
  end if;
 end if;
 return NEW;
end $$;
revoke all on function public.connect_stamp_input() from public,anon,authenticated;
do $$
declare table_name text;
begin
 foreach table_name in array array['connect_checkins','connect_messages','connect_ideas','connect_votes','connect_profiles'] loop
  if not exists(select 1 from pg_trigger where tgname='connect_input_timestamp' and tgrelid=('public.'||table_name)::regclass and not tgisinternal) then
   execute format('create trigger connect_input_timestamp before insert or update on public.%I for each row execute function public.connect_stamp_input()',table_name);
  end if;
 end loop;
end $$;
commit;
