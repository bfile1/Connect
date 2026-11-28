// Public browser key only. Database and storage policies enforce family access.
let session=null,membership=null,authGeneration=0,loadSequence=0,refreshing=null;

async function request(path,{method='GET',body,headers={}}={}){
 const response=await fetch(CONNECT_CONFIG.url+path,{method,headers:{apikey:CONNECT_CONFIG.publishableKey,...(session?.access_token?{Authorization:'Bearer '+session.access_token}:{}),...(body instanceof Blob?{}:{'Content-Type':'application/json'}),...headers},...(body!==undefined?{body:body instanceof Blob?body:JSON.stringify(body)}:{})});
 const text=await response.text();let value;try{value=JSON.parse(text)}catch{value=text}
 if(!response.ok)throw new Error(value?.msg||value?.message||value?.error_description||'Unable to connect. Please try again.');return value;
}
async function refreshSession(){
 if(!session||session.expires_at*1000>Date.now()+60000)return;
 if(!refreshing){const generation=authGeneration,token=session.refresh_token;refreshing=request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:token}}).then(async next=>{if(generation===authGeneration){session=next;await saveAuthSession(session)}}).finally(()=>refreshing=null)}
 await refreshing;
}
async function rest(table,options={}){await refreshSession();return request('/rest/v1/'+table,options)}
async function allRows(query){
 const rows=[];for(let offset=0;;){const page=await rest(query+'&limit=500&offset='+offset);rows.push(...page);if(page.length<500)return rows;offset+=page.length}
}
async function loadCloud(){
 const sequence=++loadSequence,generation=authGeneration;
 const members=await rest('connect_members?select=family_id,slots'),member=members[0];if(!member){if(sequence===loadSequence&&generation===authGeneration){membership=null;data={checks:{},messages:[],ideas:[]};applyProfiles([])}return false;}
 const filter='?family_id=eq.'+encodeURIComponent(member.family_id)+'&select=*';
 const [checks,messages,ideas,votes,profiles,families]=await Promise.all([
 rest('connect_checkins'+filter+'&day=eq.'+day()),allRows('connect_messages'+filter+'&order=created_at.asc,id.asc'),
 allRows('connect_ideas'+filter+'&order=created_at.desc,id.desc'),allRows('connect_votes'+filter+'&order=idea_id.asc,person.asc'),rest('connect_profiles'+filter),rest('connect_families?id=eq.'+member.family_id+'&select=id,name')
 ]);
 if(sequence!==loadSequence||generation!==authGeneration)return false;
 const next={checks:{},messages:messages.map(x=>({from:x.person,to:x.recipient,text:x.body,createdAt:x.created_at,updatedAt:x.updated_at})),ideas:ideas.map(x=>({id:x.id,from:x.person,category:x.category,text:x.body,createdAt:x.created_at,updatedAt:x.updated_at,voteDetails:votes.filter(v=>v.idea_id===x.id),votes:votes.filter(v=>v.idea_id===x.id).map(v=>v.person)}))};
 checks.forEach(x=>{next.checks[x.day]??={};next.checks[x.day][x.person]=x});
 membership={...member,family_name:families[0]?.name||'Our family'};applyProfiles(profiles);data=next;return true;
}
async function writeCloud(table,body,options={}){await rest(table,{method:'POST',body:{family_id:membership.family_id,...body},...options});await loadCloud()}
function showLogin(message=''){
 $('#picker').close();$('#people').innerHTML='';document.querySelector('nav').hidden=true;
 $('#content').innerHTML=`<section class="card login"><span class="tag">YOUR PRIVATE FAMILY SPACE</span><h2>Welcome home</h2><p>Sign in to share a little of your day.</p><form id="login"><label for="email">Email</label><input id="email" name="email" type="email" required autocomplete="username"><label for="password">Password</label><input id="password" name="password" type="password" required autocomplete="current-password"><p id="loginerror" role="alert"></p><button class="primary">Sign in</button></form><div class="auth-links">${pendingInvitation?'<p>You have a '+(pendingInvitation.kind==='beta'?'new-family beta':'family')+' invitation.</p>'+(CONNECT_CONFIG.manualAccounts?'<p>Sign in using the account created for you by the beta organiser.</p>':'<button id="opensignup" class="quiet">Create account</button>'):(CONNECT_CONFIG.selfServiceFamilies&&!CONNECT_CONFIG.manualAccounts?'<button id="opensignup" class="quiet">Create a parent account</button>':'<p>Joining the beta? Ask a family already using Connect for an invitation link.</p>')}<button id="forgotpassword" class="quiet">${CONNECT_CONFIG.manualAccounts?"Account help":"Forgot password?"}</button></div></section>`;
 $('#loginerror').textContent=message;$('#switch').hidden=true;$('#switch').textContent='Sign in';$('#switch').onclick=()=>$('#email').focus();$('#account').hidden=!session;$('#signout').hidden=true;$('#notifications').hidden=true;$('#editprofile').hidden=true;$('#managefamily').hidden=true;$('#familyname').hidden=true;
 showDeletionStatus();if($('#opensignup'))$('#opensignup').onclick=showSignup;$('#forgotpassword').onclick=showRecovery;
 $('#login').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button'),generation=++authGeneration;b.disabled=true;try{const f=new FormData(e.target);const result=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:f.get('email'),password:f.get('password')}});if(generation!==authGeneration)return;session=result;await saveAuthSession(session);await bootCloud()}catch(error){if(generation===authGeneration&&$('#loginerror'))$('#loginerror').textContent=error.message}finally{b.disabled=false}};
}
async function bootCloud(){if(!session)return showLogin();try{if(!await loadCloud()){if(session&&!membership)showFamilySetup();return;}current=membership.slots.length===1?membership.slots[0]:null;document.querySelector('nav').hidden=false;$('#switch').hidden=false;$('#switch').textContent='Switch person';$('#switch').onclick=()=>{if(saving)return;current=null;render();$('#picker').showModal()};$('#account').hidden=false;$('#signout').hidden=false;$('#editprofile').hidden=false;$('#familyname').textContent=membership.family_name;$('#familyname').hidden=false;render();if(current===null)$('#picker').showModal()}catch(error){showLogin('Could not load Connect. '+error.message)}}
async function cloudAction(action){try{await action();render();return true}catch(error){toast(error.message);return false}}
