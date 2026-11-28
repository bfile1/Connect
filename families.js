// Invitations are kept only in this tab, never in analytics or persistent app data.
let pendingInvitation=null;
try{pendingInvitation=JSON.parse(sessionStorage.getItem('connect-invitation'))}catch{}
function captureInvitation(){
 const invitationHash=new URLSearchParams(location.hash.slice(1));
 for(const kind of ['beta','join'])if(/^[a-f0-9]{64}$/.test(invitationHash.get(kind)||'')){
  pendingInvitation={kind,token:invitationHash.get(kind)};try{sessionStorage.setItem('connect-invitation',JSON.stringify(pendingInvitation))}catch{}
  history.replaceState(null,'',location.pathname+location.search);return true;
 }
 return false;
}
captureInvitation();
function clearInvitation(){pendingInvitation=null;try{sessionStorage.removeItem('connect-invitation')}catch{}}
async function familyRPC(name,body={}){return rest('rpc/'+name,{method:'POST',body})}
function authPanel(title,description,body){
 $('#picker').close();document.querySelector('nav').hidden=true;$('#people').replaceChildren();$('#familyname').hidden=true;
 $('#account').hidden=!session;for(const id of ['notifications','editprofile','managefamily'])$('#'+id).hidden=true;
 $('#content').innerHTML=`<section class="card login"><span class="tag">CONNECT · FAMILY BETA</span><h2>${esc(title)}</h2><p>${esc(description)}</p>${body}</section>`;
 $('#signout').hidden=!session;$('#switch').hidden=true;
}
function showSignup(){
 if(CONNECT_CONFIG.manualAccounts)return showLogin('Ask the beta organiser to create your account, then sign in through your invitation link.');
 if(!pendingInvitation&&!CONNECT_CONFIG.selfServiceFamilies)return showLogin('Open your beta or family invitation link to create an account.');
 authPanel('A little closer, together',pendingInvitation?'Create your own account. Keep this invitation link so you can reopen it after confirming your email.':'Create your parent account, confirm your email, then sign in to set up your family.',`<form id="signup"><label for="signupemail">Email</label><input id="signupemail" name="email" type="email" autocomplete="email" required><label for="signuppassword">Password</label><input id="signuppassword" name="password" type="password" minlength="10" autocomplete="new-password" required><p id="signuperror" role="alert"></p><button class="primary">Create account</button></form><p id="signupstatus" role="status"></p><button class="quiet" id="backlogin">Already have an account? Sign in</button>`);
 $('#backlogin').onclick=()=>showLogin();
 $('#signup').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button'),generation=++authGeneration;button.disabled=true;try{
  const f=new FormData(e.target),result=await request('/auth/v1/signup?redirect_to='+encodeURIComponent(authRedirect()),{method:'POST',body:{email:f.get('email'),password:f.get('password')}});
  if(generation!==authGeneration)return;
  if(result.access_token){session=result;await saveAuthSession(session);await bootCloud()}
  else{$('#signup').hidden=true;$('#signupstatus').textContent=pendingInvitation?'Check your email to confirm your account. Then reopen your invitation link and sign in here to finish setting up.':'Check your email to confirm your account, then return and sign in to set up your family.'}
 }catch(error){if(generation===authGeneration&&$('#signuperror'))$('#signuperror').textContent=error.message;button.disabled=false}};
}
function showFamilySetup(){
 if(!pendingInvitation&&!CONNECT_CONFIG.selfServiceFamilies){authPanel('Welcome to Connect','Your account is ready. Open a beta invitation from another family to create your own space, or a family invitation to join someone.',`<p>Each account belongs to one family. Your family’s entries stay private.</p><button class="quiet" id="setupback">Back to sign in</button>`);$('#setupback').onclick=()=>showLogin();return}
 if(pendingInvitation?.kind==='join'){
  authPanel('Join your family','This invitation links your signed-in account to the profiles selected by a parent.',`<p>Use your own account for a parent profile, or a separate account you control for a shared tablet. Children don’t need individual email addresses.</p><p id="joinerror" role="alert"></p><button id="acceptfamily" class="primary">Join this family</button>`);
  $('#acceptfamily').onclick=async e=>{const button=e.target,generation=authGeneration;button.disabled=true;try{await familyRPC('connect_join_family',{invite_token:pendingInvitation.token});if(generation!==authGeneration)return;clearInvitation();await bootCloud()}catch(error){if(generation===authGeneration&&$('#joinerror'))$('#joinerror').textContent=error.message;button.disabled=false}};return;
 }
 authPanel('Make room for your family','Choose the names your family will see. You can change names, icons and ages later.',`<form id="newfamily"><label for="newfamilyname">Family name</label><input id="newfamilyname" name="family" maxlength="60" placeholder="The Smith family" required><label for="newparentname">Your name</label><input id="newparentname" name="parent" maxlength="40" placeholder="Your name or nickname" required><label for="secondparent">Second parent’s name (optional)</label><input id="secondparent" name="second" maxlength="40"><h3>Children</h3><p>Up to twelve child profiles. A shared tablet can switch between them.</p><div id="newchildren"></div><button id="addchild" type="button" class="quiet">+ Add a child</button><label class="parent-consent"><input id="parentconsent" type="checkbox" required> I am a parent or guardian and accept the <a href="/terms.html" target="_blank">parent terms</a> and <a href="/privacy.html" target="_blank">privacy policy</a>.</label><p id="familyerror" role="alert"></p><button class="primary">Create our family</button></form>`);
 let count=0;
 function addChild(){if(count>=12)return;const id=count++,row=document.createElement('div');row.className='child-setup';row.innerHTML=`<label>Child’s name<input name="childname" maxlength="40" required></label><label>Age (optional)<input name="childage" type="number" min="0" max="120" step="1"></label><button type="button" class="quiet" aria-label="Remove child profile">Remove</button>`;row.dataset.child=String(id);row.querySelector('button').onclick=()=>{row.remove();count--;$('#addchild').disabled=false};$('#newchildren').append(row);$('#addchild').disabled=count>=12}
 $('#addchild').onclick=addChild;addChild();
 $('#newfamily').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('.primary'),generation=authGeneration;button.disabled=true;const f=new FormData(e.target),children=[...e.target.querySelectorAll('.child-setup')].map(row=>({name:row.querySelector('[name=childname]').value.trim(),age:row.querySelector('[name=childage]').value===''?null:Number(row.querySelector('[name=childage]').value)}));
  try{await familyRPC('connect_accept_parent_terms',{version:'2026-11-29'});await familyRPC('connect_create_family',{beta_token:pendingInvitation?.token||null,family_name:f.get('family').trim(),parent_name:f.get('parent').trim(),second_parent_name:f.get('second').trim(),children});if(generation!==authGeneration)return;clearInvitation();await bootCloud()}catch(error){if(generation===authGeneration&&$('#familyerror'))$('#familyerror').textContent=error.message;button.disabled=false}
 };
}
function showRecovery(){
 if(CONNECT_CONFIG.manualAccounts){authPanel('Account help','Accounts are created manually during this beta. Ask the beta organiser to create your account or reset a forgotten password in Supabase.',`<p>Email confirmation and password-reset emails are not enabled. Signed-in parents can change their own password under My profile. Ask the beta organiser for forgotten-password or shared-device resets.</p><button id="manualback" class="quiet">Back to sign in</button>`);$('#manualback').onclick=()=>showLogin();return}
 authPanel('Find your way back','Enter your account email and we’ll request a password reset link.',`<form id="recover"><label for="recoveremail">Email</label><input id="recoveremail" name="email" type="email" autocomplete="email" required><button class="primary">Send reset link</button></form><p id="recoverstatus" role="status"></p><button class="quiet" id="recoverback">Back to sign in</button>`);
 $('#recoverback').onclick=()=>showLogin();$('#recover').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{await request('/auth/v1/recover?redirect_to='+encodeURIComponent(authRedirect()),{method:'POST',body:{email:new FormData(e.target).get('email'),...(CONNECT_CONFIG.requirePKCE?await recoveryChallenge():{})}});$('#recoverstatus').textContent='If this account can receive email, a reset link is on its way.'}catch(error){$('#recoverstatus').textContent=error.message}finally{button.disabled=false}};
}
function resetPasswordScreen(user){
 authPanel('Choose a new password','Resetting the password for '+user.email,`<form id="resetpassword"><label for="newpassword">New password</label><input id="newpassword" type="password" minlength="10" autocomplete="new-password" required><p id="reseterror" role="alert"></p><button class="primary">Save new password</button></form>`);
 $('#resetpassword').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{await request('/auth/v1/user',{method:'PUT',body:{password:$('#newpassword').value}});await bootCloud()}catch(error){$('#reseterror').textContent=error.message;button.disabled=false}};
}
async function initialiseAuth(){
 if(!session)try{session=await readAuthSession()}catch{showLogin('Secure sign-in storage is unavailable. Please reopen Connect.');return}

 const params=new URLSearchParams(location.hash.slice(1));const code=params.get('auth_code')||new URLSearchParams(location.search).get('code');
 if(code){history.replaceState(null,'',location.pathname);try{const verifier=await readRecoveryVerifier();if(!verifier)throw new Error('Request a new reset link on this device, then open it here.');const result=await request('/auth/v1/token?grant_type=pkce',{method:'POST',body:{auth_code:code,code_verifier:verifier}});await saveRecoveryVerifier(null);session=result;authGeneration++;await saveAuthSession(session);const user=await request('/auth/v1/user');resetPasswordScreen(user)}catch(error){showLogin(error.message)}return}
 if(params.has('error_description')){history.replaceState(null,'',location.pathname+location.search);showLogin(params.get('error_description'));return}
 if(params.get('access_token')){
  history.replaceState(null,'',location.pathname+location.search);
  if(params.get('type')==='recovery'&&params.get('refresh_token')){
   if(CONNECT_CONFIG.requirePKCE){showLogin('Request a new reset link from this device. This older link is not supported.');return}
   const previous=session;session={access_token:params.get('access_token'),refresh_token:params.get('refresh_token'),expires_at:Math.floor(Date.now()/1000)+Number(params.get('expires_in')||3600)};const generation=++authGeneration;
   try{const user=await request('/auth/v1/user');if(generation!==authGeneration)return;await saveAuthSession(session);authPanel('Choose a new password','Resetting the password for '+user.email,`<form id="resetpassword"><label for="newpassword">New password</label><input id="newpassword" type="password" minlength="10" autocomplete="new-password" required><p id="reseterror" role="alert"></p><button class="primary">Save new password</button></form>`);$('#resetpassword').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{await request('/auth/v1/user',{method:'PUT',body:{password:$('#newpassword').value}});await bootCloud()}catch(error){$('#reseterror').textContent=error.message;button.disabled=false}};return}catch{if(generation!==authGeneration)return;session=previous;showLogin('This password reset link could not be verified. Request a fresh link.');return}
  }
  showLogin('Email confirmed. Sign in to continue. If needed, reopen your invitation link.');return;
 }
 await bootCloud();
}
function invitationMarkup(row,beta){
 const state=row.used_at?'Accepted':row.revoked_at?'Revoked':new Date(row.expires_at)<new Date()?'Expired':'Waiting';
 return `<li><span>${beta?'New family':row.kind==='parent'?'Parent':'Children’s account'} · ${state}</span>${timestampMarkup(row.created_at,null,{label:'Created'})}${timestampMarkup(row.expires_at,null,{label:'Expires'})}${state==='Waiting'?`<button class="quiet" data-revoke="${esc(row.id)}" data-beta="${beta}">Revoke link</button>`:''}</li>`;
}
async function openFamilyManager(){
 if(!canViewHistory())return;const generation=authGeneration,familyId=membership.family_id,stillCurrent=()=>generation===authGeneration&&membership?.family_id===familyId;const dialog=$('#familysettings');dialog.showModal();$('#familybody').textContent='Loading your family…';
 try{
  const status=await familyRPC('connect_family_status');if(!session||!canViewHistory()||!dialog.open||!stillCurrent())return;
  $('#familybody').innerHTML=`<p><strong>${esc(status.name)}</strong></p><section class="family-section"><h3>Invite another family to the beta</h3><p>They’ll create a separate family space with their own entries and accounts.</p><button id="newbetainvite" class="primary">Create a beta invitation</button></section><section class="family-section"><h3>Connect your own family’s devices</h3><p>Share these privately. A parent invitation gives access to one parent profile. A children’s account can switch between its assigned profiles.</p>${status.has_unlinked_parent?'<button id="newparentinvite" class="quiet">Invite the other parent</button>':''}${status.unlinked_children.length?`<label for="invitechildren">Children’s account</label><select id="invitechildren"><option value="all">Shared tablet · all unlinked children</option>${status.unlinked_children.map(person=>`<option value="${person}">${esc(people[person].name)} only</option>`).join('')}</select><button id="newchildinvite" class="quiet">Create children’s invitation</button>`:'<p>All child profiles are already linked. Use their existing account on another device.</p>'}</section><div id="newinvitation" role="status"></div><p id="inviteerror" role="alert"></p><details><summary>Manage invitation links</summary><ul class="invitation-list">${status.beta_invites.map(row=>invitationMarkup(row,true)).join('')}${status.invites.map(row=>invitationMarkup(row,false)).join('')}</ul></details>`;
  async function makeLink(kind){
   const controls=[...$('#familybody').querySelectorAll('button')];controls.forEach(b=>b.disabled=true);$('#inviteerror').textContent='';$('#newinvitation').textContent='Creating invitation link…';
   try{const child=$('#invitechildren')?.value,token=kind==='beta'?await familyRPC('connect_create_beta_invite'):await familyRPC('connect_create_family_invite',{target:kind,child_person:kind==='children'&&child!=='all'?Number(child):null});if(!dialog.open||!session||!stillCurrent())return;const url=publicSiteURL()+'/#'+(kind==='beta'?'beta':'join')+'='+token;$('#newinvitation').replaceChildren();const text=document.createElement('p');text.textContent=kind==='beta'?'Copy this one-use link for a new family. It expires in 14 days.':'Copy this private one-use link. It expires in 7 days.';const input=document.createElement('input');input.value=url;input.readOnly=true;input.setAttribute('aria-label','Invitation link');input.onclick=()=>input.select();const copy=document.createElement('button');copy.textContent='Copy invitation link';copy.className='primary';copy.onclick=async()=>{try{if(window.ConnectNative?.isNative){await window.ConnectNative.share(url);text.textContent='Invitation ready to share.';return}await navigator.clipboard.writeText(url);text.textContent='Copied. Share the invitation privately.'}catch{input.select();text.textContent='Select the link and copy it manually.'}};$('#newinvitation').append(text,input,copy)}catch(error){if(dialog.open&&stillCurrent()){$('#newinvitation').replaceChildren();$('#inviteerror').textContent=error.message}}finally{controls.forEach(b=>b.disabled=false)}
  }
  $('#newbetainvite').onclick=()=>makeLink('beta');if($('#newparentinvite'))$('#newparentinvite').onclick=()=>makeLink('parent');if($('#newchildinvite'))$('#newchildinvite').onclick=()=>makeLink('children');
  document.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await familyRPC('connect_revoke_invite',{invite_id:b.dataset.revoke,beta:b.dataset.beta==='true'});dialog.close();await openFamilyManager()}catch(error){$('#inviteerror').textContent=error.message;b.disabled=false}});
 }catch(error){if(stillCurrent()&&dialog.open)$('#familybody').textContent='Could not load family settings. '+error.message}
}
document.addEventListener('DOMContentLoaded',()=>{
 window.addEventListener('hashchange',()=>{if(captureInvitation()){if(!session)showLogin();else if(!membership)showFamilySetup();else toast('This account already has a family. Sign out to use the invitation with another account.')}else if(location.hash.includes('access_token=')||location.hash.includes('auth_code=')||location.hash.includes('error_description='))initialiseAuth()});
 window.addEventListener('connect:deep-link',e=>{const fragment=e.detail;if(typeof fragment!=='string')return;location.hash=fragment});
 if(window.ConnectNative){window.ConnectNative.uiReady=true;window.ConnectNative.consumeLaunchURL?.()}
 $('#managefamily').onclick=openFamilyManager;$('#closefamily').onclick=()=>$('#familysettings').close();$('#familysettings').addEventListener('close',()=>$('#familybody').replaceChildren());
});
