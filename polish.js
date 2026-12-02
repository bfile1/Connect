// Presentation only: keep the original controls and their authorization/handlers.
function updateShell(){
 const signedIn=Boolean(membership&&!document.querySelector('nav').hidden);
 document.body.classList.toggle('family-ready',signedIn);
 const switcher=document.querySelector('#switch');
 if(signedIn&&switcher){
  const person=current===null?null:people[current];
  switcher.textContent=person?person.emoji+' '+person.name+' ▾':'Choose person ▾';
  switcher.setAttribute('aria-label',person?'Switch person, currently '+person.name:'Choose person');
 }
}
document.addEventListener('DOMContentLoaded',()=>{
 const header=document.querySelector('header');
 const menu=document.createElement('dialog');menu.id='settingsmenu';menu.setAttribute('aria-labelledby','settingstitle');
 menu.innerHTML='<h2 id="settingstitle">Settings</h2><section class="settings-group"><h3>Personal</h3><div id="personalsettings"></div></section><section class="settings-group"><h3>Family</h3><div id="familyoptions"></div></section><section class="settings-group"><h3>Account</h3><div id="accountoptions"></div></section><div class="settings-signout"></div><div class="dialog-actions"><button type="button" class="quiet" id="closesettings">Done</button></div>';
 document.body.append(menu);
 for(const [group,ids] of [['personalsettings',['editprofile','appearance','notifications']],['familyoptions',['managefamily']],['accountoptions',['account']]]){
  for(const id of ids){const control=document.querySelector('#'+id);control.setAttribute('aria-label',control.textContent.trim());control.classList.add('settings-row');menu.querySelector('#'+group).append(control)}
 }
 menu.querySelector('.settings-signout').append(document.querySelector('#signout'));
 const open=document.createElement('button');open.id='opensettings';open.type='button';open.className='quiet';open.textContent='Settings';open.setAttribute('aria-haspopup','dialog');header.append(open);
 open.onclick=()=>{for(const group of menu.querySelectorAll('.settings-group'))group.hidden=![...group.querySelectorAll('button')].some(button=>!button.hidden);menu.showModal()};
 document.querySelector('#closesettings').onclick=()=>menu.close();
 menu.addEventListener('click',event=>{const button=event.target.closest('button');if(button&&button.id!=='closesettings')menu.close()},true);
 menu.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))open.focus()});
 const titles={profilesettings:'My profile',appearancesettings:'Appearance',pushsettings:'Notifications',familysettings:'Family & devices'};
 for(const dialog of document.querySelectorAll('dialog')){
  const title=dialog.querySelector('h2');if(title){if(titles[dialog.id])title.textContent=titles[dialog.id];title.id||=dialog.id+'title';dialog.setAttribute('aria-labelledby',title.id)}
  // The profile picker deliberately requires selecting an assigned person.
  if(dialog.id==='picker'||dialog===menu)continue;
  const done=dialog.querySelector(':scope > button');
  if(done){const footer=document.createElement('div');footer.className='dialog-actions';done.before(footer);footer.append(done)}
  dialog.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))open.focus()});
 }
 new MutationObserver(updateShell).observe(document.querySelector('nav'),{attributes:true,attributeFilter:['hidden']});
 updateShell();
});
