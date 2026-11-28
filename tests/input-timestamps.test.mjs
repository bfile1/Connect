import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const family='10000000-0000-0000-0000-000000000001',user='00000000-0000-0000-0000-000000000001',idea='20000000-0000-0000-0000-000000000001';
test('timestamps preserve legacy data, use server time, resist spoofing, and change only with inputs',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text,name text);alter table storage.objects enable row level security;`);
 await db.exec(await readFile(new URL('../supabase/schema.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/notifications.sql',import.meta.url),'utf8'));
 await db.exec(`insert into auth.users values('${user}');insert into public.connect_members values('${user}','${family}',array[0]);insert into public.connect_checkins values('${family}','2026-10-01',0,3,4,5,2,'Legacy note');insert into public.connect_ideas(id,family_id,person,category,body) values('${idea}','${family}',0,'🌳 Outings','Legacy idea');insert into public.connect_votes values('${idea}','${family}',0);`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261128_family_updates.sql',import.meta.url),'utf8'));
 const before=(await db.query('select * from public.connect_ideas')).rows;
 const migration=await readFile(new URL('../supabase/migrations/20261128_input_timestamps.sql',import.meta.url),'utf8');await db.exec(migration);await db.exec(migration);
 let old=(await db.query('select * from public.connect_checkins')).rows[0];assert.equal(old.created_at,null);assert.equal(old.updated_at,null);assert.equal(old.note,'Legacy note');assert.equal((await db.query('select created_at from public.connect_votes')).rows[0].created_at,null);assert.equal((await db.query('select created_at from public.connect_ideas')).rows[0].created_at.toISOString(),before[0].created_at.toISOString());
 await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${user}',false);insert into public.connect_checkins(family_id,day,person,mood,created_at,updated_at) values('${family}','2026-11-28',0,null,'1999-01-01','1999-01-01');`);
 const get=async date=>(await db.query('select * from public.connect_checkins where day=$1',[date])).rows[0];
 const first=await get('2026-11-28');assert(first.created_at.getTime()>Date.UTC(2020,0,1));assert.equal(first.updated_at.getTime(),first.created_at.getTime());assert.equal(first.mood,null);
 const countEvents=async()=>{await db.exec('reset role');const count=(await db.query('select count(*)::int n from public.connect_push_events')).rows[0].n;await db.exec('set role authenticated');return count};const eventCount=await countEvents();
 await db.exec("update public.connect_checkins set created_at='1990-01-01',updated_at='1990-01-01' where day='2026-11-28'");const unchanged=await get('2026-11-28');assert.equal(unchanged.created_at.getTime(),first.created_at.getTime());assert.equal(unchanged.updated_at.getTime(),first.updated_at.getTime());assert.equal(await countEvents(),eventCount);
 await db.exec("update public.connect_checkins set energy=5 where day='2026-11-28'");const changed=await get('2026-11-28');assert.equal(changed.created_at.getTime(),first.created_at.getTime());assert(changed.updated_at>=first.updated_at);
 await db.exec("update public.connect_checkins set note='Updated legacy note' where day='2026-10-01'");old=await get('2026-10-01');assert.equal(old.created_at,null);assert(old.updated_at);
 const photo=family+'/0/30000000-0000-0000-0000-000000000001.jpg';await db.query("update public.connect_checkins set snapshot_path=$1 where day='2026-11-28'",[photo]);const attached=await get('2026-11-28');assert(attached.snapshot_at);await db.exec("update public.connect_checkins set note='Photo stays' where day='2026-11-28'");assert.equal((await get('2026-11-28')).snapshot_at.getTime(),attached.snapshot_at.getTime());
 await db.exec("update public.connect_profiles set age=40 where person=0");const profile=(await db.query('select * from public.connect_profiles where person=0')).rows[0];assert.equal(profile.created_at,null);assert(profile.updated_at);
 await db.exec(`delete from public.connect_votes where person=0;insert into public.connect_votes values('${idea}','${family}',0);`);const vote=(await db.query('select * from public.connect_votes')).rows[0];assert(vote.created_at);await db.exec(`insert into public.connect_votes values('${idea}','${family}',0) on conflict(idea_id,person) do nothing`);assert.equal((await db.query('select * from public.connect_votes')).rows[0].created_at.getTime(),vote.created_at.getTime());
 }finally{await db.close()}
});
