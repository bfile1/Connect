import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
export const user=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
export const family=n=>'10000000-0000-0000-0000-'+String(n).padStart(12,'0');
export async function storeDB(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,delete on storage.objects to authenticated;`);
 for(let n=1;n<=6;n++)await db.query('insert into auth.users values($1,now())',[user(n)]);
 for(const file of ['schema.sql','notifications.sql'])await db.exec(await readFile(new URL('../../supabase/'+file,import.meta.url),'utf8'));
 await db.exec(`insert into public.connect_members values('${user(1)}','${family(1)}',array[0]),('${user(2)}','${family(1)}',array[1]),('${user(3)}','${family(1)}',array[2,3,4]),('${user(4)}','${family(2)}',array[0]);
 insert into public.connect_checkins values('${family(1)}','2026-10-01',0,3,4,5,2,'Parent entry'),('${family(1)}','2026-10-01',2,3,4,5,2,'Child entry'),('${family(2)}','2026-10-01',0,3,4,5,2,'Other family entry');
 insert into public.connect_messages(family_id,person,recipient,body) values('${family(1)}',0,'all','Owned message'),('${family(1)}',1,'0','Other parent’s message');`);
 for(const file of ['20261128_family_updates.sql','20261128_input_timestamps.sql','20261128_family_beta.sql'])await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
 return db;
}
export async function asUser(db,n){await db.exec(`reset role;select set_config('request.jwt.claim.sub','${user(n)}',false);set role authenticated`)}
