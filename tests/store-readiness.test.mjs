import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {storeDB,user,family,asUser} from './helpers/store-db.mjs';
test('release migration is gated and repeatable; deletion isolates families, clears known backups and queues physical cleanup',async()=>{
 const db=await storeDB();try{
  const before=(await db.query('select * from public.connect_checkins')).rows;
  const sql=await readFile(new URL('../supabase/migrations/20261129_store_readiness.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);assert.deepEqual((await db.query('select * from public.connect_checkins')).rows,before);
  await asUser(db,5);await assert.rejects(db.query("select public.connect_create_family(null,'New','Parent','', '[]'::jsonb)"),/valid beta/);
  await db.exec('reset role;update public.connect_release_settings set allow_family_signup=true');await asUser(db,5);await assert.rejects(db.query("select public.connect_create_family(null,'New','Parent','', '[]'::jsonb)"),/parent terms/);await db.query("select public.connect_accept_parent_terms('2026-11-29')");assert((await db.query("select public.connect_create_family(null,'New','Parent','', '[]'::jsonb) id")).rows[0].id);
  await asUser(db,1);await assert.rejects(db.query('select public.connect_prepare_deletion($1,$2,$3)',[user(1),'account',new Uint8Array(32).fill(0x11)]),/permission denied/);
  await db.exec('reset role');
  const ownPhoto=family(1)+'/0/30000000-0000-0000-0000-000000000001.jpg',childPhoto=family(1)+'/2/30000000-0000-0000-0000-000000000002.jpg',otherPhoto=family(2)+'/0/30000000-0000-0000-0000-000000000003.jpg';
  for(const name of [ownPhoto,childPhoto,otherPhoto])await db.query("insert into storage.objects(bucket_id,name) values('connect-snapshots',$1)",[name]);
  await db.query("insert into public.connect_native_push_subscriptions(user_id,family_id,token,environment) values($1,$2,$3,'production')",[user(1),family(1),'a'.repeat(64)]);
  await db.exec('set role service_role');
  const job=(await db.query('select public.connect_prepare_deletion($1,$2,$3) job',[user(1),'account',new Uint8Array(32).fill(0x11)])).rows[0].job;assert.deepEqual(job.storage_paths,[ownPhoto]);assert.deepEqual(job.delete_user_ids,[user(1)]);
  assert.equal((await db.query('select name from public.connect_profiles where family_id=$1 and person=0',[family(1)])).rows[0].name,'Former member');assert.equal((await db.query('select * from public.connect_native_push_subscriptions')).rows.length,0);
  await db.exec('reset role');assert.equal((await db.query('select * from connect_backups.checkins_20261128 where family_id=$1 and person=0',[family(1)])).rows.length,0);assert.equal((await db.query('select * from storage.objects')).rows.length,3,'physical deletion is deferred to storage API');
  await asUser(db,1);await assert.rejects(db.query("select public.connect_create_beta_invite()"),/being deleted/);
  await db.exec('set role service_role');const retry=(await db.query('select public.connect_prepare_deletion($1,$2,$3) job',[user(1),'account',new Uint8Array(32).fill(0x22)])).rows[0].job;assert.equal(retry.id,job.id);assert.equal((await db.query('select count(*)::int n from public.connect_deletion_jobs')).rows[0].n,1);
  await assert.rejects(db.query('select public.connect_prepare_deletion($1,$2,$3)',[user(3),'family',new Uint8Array(32).fill(0x33)]),/Only a parent/);
  const last=(await db.query('select public.connect_prepare_deletion($1,$2,$3) job',[user(2),'account',new Uint8Array(32).fill(0x44)])).rows[0].job;assert(last.storage_paths.includes(childPhoto));assert(!last.storage_paths.includes(otherPhoto));assert.equal((await db.query('select * from public.connect_families where id=$1',[family(1)])).rows.length,0);
  const other=(await db.query('select * from public.connect_checkins where family_id=$1',[family(2)])).rows;assert.deepEqual(other,before.filter(r=>r.family_id===family(2)));
  assert.equal((await db.query('select public.connect_claim_deletion($1) claimed',[job.id])).rows[0].claimed,true);assert.equal((await db.query('select public.connect_claim_deletion($1) claimed',[job.id])).rows[0].claimed,false);
  await asUser(db,4);await db.query("insert into public.connect_checkins(family_id,day,person,mood,note) values($1,'2026-11-29',0,4,'Normal writes still work')",[family(2)]);assert.equal((await db.query("select note from public.connect_checkins where day='2026-11-29'")).rows[0].note,'Normal writes still work');assert.match((await db.query('select public.connect_create_beta_invite() token')).rows[0].token,/^[a-f0-9]{64}$/);
 }finally{await db.close()}
});
