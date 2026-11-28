import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

export function createAccountHandler({admin,reauth,env,now=()=>Date.now(),random=()=>crypto.randomUUID()}){
 const site=env.get('CONNECT_SITE_URL')||'https://connect-7t0.pages.dev';
 const allowed=[site,'capacitor://localhost'];
 const checked=r=>{if(r.error)throw new Error('Operation could not be completed.');return r.data};
 const digest=async value=>{const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));return '\\x'+[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('')};
 async function finish(job){
  if(!checked(await admin.rpc('connect_claim_deletion',{job_id:job.id})))return false;
  try{
   for(let i=0;i<job.storage_paths.length;i+=100){const result=await admin.storage.from('connect-snapshots').remove(job.storage_paths.slice(i,i+100));if(result.error&&!['404',404].includes(result.error.statusCode||result.error.status))throw new Error('Photo cleanup pending.');}
   for(const id of job.delete_user_ids){const result=await admin.auth.admin.deleteUser(id);if(result.error&&result.error.status!==404)throw new Error('Identity cleanup pending.')}
   checked(await admin.from('connect_deletion_jobs').update({status:'completed',completed_at:new Date(now()).toISOString(),locked_until:null,requester_id:null,family_id:null,delete_user_ids:[],storage_paths:[]}).eq('id',job.id));return true;
  }catch{await admin.from('connect_deletion_jobs').update({status:'pending',locked_until:null}).eq('id',job.id);return false}
 }
 return async req=>{
  const origin=req.headers.get('origin'),headers={'Content-Type':'application/json','Access-Control-Allow-Origin':allowed.includes(origin)?origin:site,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS',Vary:'Origin'};
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'Use POST.'});
  try{
   const raw=await req.text();if(raw.length>8192)return reply(413,{error:'Request too large.'});let body;try{body=JSON.parse(raw)}catch{return reply(400,{error:'Invalid request.'})}if(!body||typeof body!=='object')return reply(400,{error:'Invalid request.'});
   if(body.action==='deletion-status'){
    if(typeof body.receipt!=='string'||!/^[a-f0-9]{64}$/.test(body.receipt))return reply(400,{error:'Invalid receipt.'});
    const job=checked(await admin.from('connect_deletion_jobs').select('status').eq('receipt_hash',await digest(body.receipt)).maybeSingle());return job?reply(200,{status:job.status}):reply(404,{error:'Receipt not found or expired.'});
   }
   if(body.action==='drain'){
    const secret=env.get('CONNECT_WEBHOOK_SECRET'),given=req.headers.get('x-connect-webhook-secret');if(!secret||!given||await digest(secret)!==await digest(given))return reply(401,{error:'Unauthorized.'});
    const jobs=checked(await admin.from('connect_deletion_jobs').select('*').neq('status','completed').limit(10));let completed=0;for(const job of jobs)if(await finish(job))completed++;
    checked(await admin.from('connect_deletion_jobs').delete().eq('status','completed').lt('completed_at',new Date(now()-30*86400000).toISOString()));return reply(200,{completed});
   }
   const token=req.headers.get('authorization')?.replace(/^Bearer /i,'');if(!token)return reply(401,{error:'Sign in first.'});
   const {data:auth,error}=await admin.auth.getUser(token);if(error||!auth.user)return reply(401,{error:'Sign in again.'});
   const member=checked(await admin.from('connect_members').select('family_id,slots').eq('user_id',auth.user.id).maybeSingle());
   const family=member?checked(await admin.from('connect_families').select('id,name').eq('id',member.family_id).maybeSingle()):null;
   const parent=member?.slots.length===1&&[0,1].includes(member.slots[0]);
   if(body.action==='status')return reply(200,{email:auth.user.email,family,parent:Boolean(parent),hasFamily:Boolean(member)});
   if(body.action==='export'){
    const output={version:1,exportedAt:new Date(now()).toISOString(),family,profiles:[],checkins:[],messages:[],ideas:[],votes:[]};
    if(member){for(const [key,table] of Object.entries({profiles:'connect_profiles',checkins:'connect_checkins',messages:'connect_messages',ideas:'connect_ideas',votes:'connect_votes'})){
     let offset=0;while(true){let query=admin.from(table).select('*').eq('family_id',member.family_id);if(!parent)query=query.in('person',member.slots);const page=checked(await query.range(offset,offset+499));output[key].push(...page);if(page.length<500)break;offset+=500}
    }}const paths=checked(await admin.rpc('connect_export_photo_paths',{actor:auth.user.id}));output.photos=[];for(let i=0;i<paths.length;i+=100){const batch=checked(await admin.storage.from('connect-snapshots').createSignedUrls(paths.slice(i,i+100),3600));for(const photo of batch){if(photo.error)throw new Error('Photo export unavailable.');output.photos.push({path:photo.path,url:photo.signedUrl,expiresAt:new Date(now()+3600000).toISOString()})}}return reply(200,output);
   }
   if(!['delete-account','delete-family'].includes(body.action))return reply(400,{error:'Unknown account action.'});
   if(body.action==='delete-family'&&(!parent||body.confirm!==family?.name))return reply(403,{error:'A parent must confirm the exact family name.'});
   if(body.action==='delete-account'&&body.confirm!=='DELETE')return reply(400,{error:'Type DELETE to confirm.'});
   if(typeof body.password!=='string'||body.password.length>1024)return reply(400,{error:'Enter your current password.'});
   const verified=await reauth(auth.user.email,body.password);if(!verified||verified.id!==auth.user.id)return reply(403,{error:'Your password could not be verified.'});
   const receipt=(random()+random()).replace(/-/g,'');
   const job=checked(await admin.rpc('connect_prepare_deletion',{actor:auth.user.id,scope:body.action==='delete-family'?'family':'account',receipt_hash_value:await digest(receipt)}));
   const completed=await finish(job);return reply(completed?200:202,{receipt,status:completed?'completed':'pending',message:completed?'Deletion completed.':'Access has been removed. Cleanup is queued and will be retried.'});
  }catch{return reply(503,{error:'The account service is unavailable. Please try again.'})}
 };
}

// Edge runtime entrypoint
if(typeof Deno!=='undefined'){
 const options={auth:{persistSession:false,autoRefreshToken:false}};
 const admin=createClient(Deno.env.get('SUPABASE_URL'),Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),options);
 const reauth=async(email,password)=>{const client=createClient(Deno.env.get('SUPABASE_URL'),Deno.env.get('SUPABASE_ANON_KEY'),options);const {data,error}=await client.auth.signInWithPassword({email,password});return error?null:data.user};
 Deno.serve(createAccountHandler({admin,reauth,env:Deno.env}));
}
