const people=[];
const profileIcons=['🌿','🌸','🦁','🐻','🦊','🐨','🐼','🐯','🐸','🐶','🐱','🦋','🐬','🦉','🌻','⭐','🚀','🌈','⚽','🎨'];
function applyProfiles(rows){people.length=0;for(const row of rows){people[row.person]={name:row.name,emoji:row.icon,age:row.age,createdAt:row.created_at,updatedAt:row.updated_at,role:(row.person<2?'Parent':'')+(row.age!==null?(row.person<2?' · ':'')+'Age '+row.age:'')}}}
const checkinDrafts=new Map(),snapshotCache=new Map();
let saving=false;
function setSaving(value){saving=value;for(const selector of ['#switch','#signout','#editprofile','#managefamily','[data-person]','nav button','#checkform button','#checkform input','#checkform textarea','#messageform button','#messageform textarea','#messageform select','#ideaform button','#ideaform input','#ideaform select'])document.querySelectorAll(selector).forEach(b=>b.disabled=value)}
function snapshotMarkup(path,addedAt){return path?`<figure class="snapshot"><img data-snapshot="${esc(path)}" alt="Family snapshot attached to this check-in" loading="lazy"><figcaption>Daily snapshot${timestampMarkup(addedAt,null,{label:"Photo added"})}</figcaption></figure>`:''}
async function hydrateSnapshots(container){
 const images=[...container.querySelectorAll('[data-snapshot]')],generation=authGeneration;
 const paths=[...new Set(images.map(img=>img.dataset.snapshot))];if(!paths.length)return;
 try{
  const needed=paths.filter(path=>!snapshotCache.has(path)||snapshotCache.get(path).expires<Date.now());
  if(needed.length){await refreshSession();const signed=await request('/storage/v1/object/sign/connect-snapshots',{method:'POST',body:{paths:needed,expiresIn:3600}});
   if(generation!==authGeneration)return;
   for(const entry of signed){const relative=entry.signedURL||entry.signedUrl;if(relative){const url=new URL(relative.startsWith('/object/')?'/storage/v1'+relative:relative,CONNECT_CONFIG.url);if(url.origin===new URL(CONNECT_CONFIG.url).origin)snapshotCache.set(entry.path,{url:url.href,expires:Date.now()+3300000})}}
  }
  if(generation!==authGeneration)return;
  for(const img of images){if(!img.isConnected)continue;const cached=snapshotCache.get(img.dataset.snapshot);if(cached)img.src=cached.url;else{const text=document.createElement('p');text.textContent='Photo unavailable. Refresh to try again.';img.replaceWith(text)}}
 }catch{for(const img of images){if(img.isConnected){const text=document.createElement('p');text.textContent='Photo unavailable. Refresh to try again.';img.replaceWith(text)}}}
}
async function prepareSnapshot(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Please choose a JPEG, PNG, or WebP photo.');
 if(file.size>20*1024*1024)throw new Error('Choose a photo smaller than 20 MB.');
 const url=URL.createObjectURL(file),image=new Image();
 try{image.src=url;await image.decode();if(!image.naturalWidth)throw new Error('This photo could not be opened.');const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.82));if(!blob||blob.size>2621440)throw new Error('This photo is too large. Please choose a smaller one.');return blob}catch(error){throw new Error(error.message||'This photo could not be opened. Please choose another.')}finally{URL.revokeObjectURL(url)}
}
async function saveCheckin(person,draft){
 const family=membership.family_id,entryDay=day();let uploaded=null;
 try{
  if(draft.file&&draft.uploadedPath)uploaded=draft.uploadedPath;
  else if(draft.file){const blob=await prepareSnapshot(draft.file);uploaded=family+'/'+person+'/'+crypto.randomUUID()+'.jpg';await refreshSession();await request('/storage/v1/object/connect-snapshots/'+uploaded,{method:'POST',headers:{'Content-Type':'image/jpeg','x-upsert':'false'},body:blob});draft.uploadedPath=uploaded}
  const body={family_id:family,day:entryDay,person,mood:draft.mood,wellbeing:draft.wellbeing,happiness:draft.happiness,energy:draft.energy,note:draft.note,snapshot_path:uploaded||(draft.removePhoto?null:draft.snapshot_path||null)};
  await rest('connect_checkins?on_conflict=family_id,day,person',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body});
 }catch(error){
  // Retain an uploaded image on an ambiguous network error: the database may have committed.
  // This avoids deleting a photo that an acknowledged/retried entry might reference.
  throw error;
 }
}
function openProfile(){
 if(current===null){$('#picker').showModal();toast('Choose your profile, then tap My profile.');return}
 const person=current,p=people[person];$('#profilebody').innerHTML=`<form id="profileform">${timestampMarkup(p.createdAt,p.updatedAt,{label:"Profile created"})}<label for="profilename">Name</label><input id="profilename" name="name" value="${esc(p.name)}" maxlength="40" required><label for="profileicon">Icon</label><select id="profileicon" name="icon">${profileIcons.map(icon=>`<option ${icon===p.emoji?'selected':''}>${icon}</option>`).join('')}</select><label for="profileage">Age (optional)</label><input id="profileage" name="age" type="number" min="0" max="120" step="1" value="${p.age??''}"><p id="profileerror" role="alert"></p><button class="primary">Save my profile</button></form>${canViewHistory()?'<details><summary>Change password</summary><form id="changepassword"><label for="accountpassword">New account password</label><input id="accountpassword" type="password" minlength="10" autocomplete="new-password" required><p>This changes the signed-in account’s password. On a shared tablet it applies to that shared account.</p><p id="passwordstatus" role="status"></p><button class="primary">Change password</button></form></details>':''}`;$('#profilesettings').showModal();
 if($('#changepassword'))$('#changepassword').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button'),generation=authGeneration;button.disabled=true;try{await refreshSession();await request('/auth/v1/user',{method:'PUT',body:{password:$('#accountpassword').value}});if(generation===authGeneration&&$('#passwordstatus')){$('#accountpassword').value='';$('#passwordstatus').textContent='Your account password has been changed.'}}catch(error){if(generation===authGeneration&&$('#passwordstatus'))$('#passwordstatus').textContent=error.message}finally{button.disabled=false}};
 $('#profileform').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),name=f.get('name').trim(),age=f.get('age');if(!name)return;const button=e.target.querySelector('button');button.disabled=true;try{await rest('connect_profiles?family_id=eq.'+membership.family_id+'&person=eq.'+person,{method:'PATCH',body:{name,icon:f.get('icon'),age:age===''?null:Number(age)}});await loadCloud();$('#profilesettings').close();render();toast('Your profile is updated.')}catch(error){$('#profileerror').textContent=error.message}finally{button.disabled=false}};
}
