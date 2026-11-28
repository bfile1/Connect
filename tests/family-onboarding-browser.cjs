const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {spawn}=require('node:child_process');
(async()=>{
 const origin='http://localhost:'+(process.env.BETA_TEST_PORT||3011),server=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:process.env.BETA_TEST_PORT||3011},stdio:'ignore'});let browser;
 try{
  for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
  browser=await chromium.launch({executablePath:process.env.CONNECT_CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true,args:['--no-sandbox']});
  const beta='a'.repeat(64),partner='b'.repeat(64),tablet='c'.repeat(64),errors=[];
  const existing={id:'10000000-0000-0000-0000-000000000001',name:'Original family',profiles:[{person:0,name:'Original parent',icon:'🌿',age:null}],members:{root:[0]}};
  const sibling={id:'10000000-0000-0000-0000-000000000002',name:'',profiles:[],members:{}};
  const single={id:'10000000-0000-0000-0000-000000000003',name:'',profiles:[],members:{}};
  let createCount=0,signupCount=0,recoveryCount=0,resetCount=0,inviteRequests=[];
  async function pageFor(account,family){
   const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Australia/Brisbane'}),page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
   await page.route('https://vxpdafvikpxajktkzldm.supabase.co/**',async route=>{
    const req=route.request(),url=new URL(req.url()),name=url.pathname.split('/').pop();let data=[];
    if(url.pathname.includes('/auth/')){
     if(name==='token')data={access_token:account,refresh_token:'mock',expires_at:Math.floor(Date.now()/1000)+3600};
     if(name==='signup'){signupCount++;data={user:{id:account}}}
     if(name==='recover'){recoveryCount++;data={}}
     if(name==='user'){if(req.method()==='PUT')resetCount++;data={id:account,email:account+'@example.com'}}
    }else if(name==='connect_members')data=family.members[account]?[{family_id:family.id,slots:family.members[account]}]:[];
    else if(name==='connect_profiles')data=family.profiles;
    else if(name==='connect_families')data=[{id:family.id,name:family.name}];
    else if(url.pathname.includes('/rpc/')){
     const body=req.postDataJSON();
     if(name==='connect_family_status')data={name:family.name,has_unlinked_parent:family.profiles.some(p=>p.person===1)&&!Object.values(family.members).some(slots=>slots.includes(1)),unlinked_children:family.profiles.filter(p=>p.person>=2&&!Object.values(family.members).some(slots=>slots.includes(p.person))).map(p=>p.person),beta_invites:[],invites:[]};
     if(name==='connect_create_beta_invite')data=beta;
     if(name==='connect_create_family_invite'){inviteRequests.push(body);data=body.target==='parent'?partner:tablet;}
     if(name==='connect_create_family'){
      createCount++;assert.equal(body.beta_token,beta);family.name=body.family_name;family.profiles=[{person:0,name:body.parent_name,icon:'🌿',age:null}];if(body.second_parent_name)family.profiles.push({person:1,name:body.second_parent_name,icon:'🌸',age:null});body.children.forEach((child,i)=>family.profiles.push({person:i+2,name:child.name,icon:'🦁',age:child.age}));family.members[account]=[0];data=family.id;
     }
     if(name==='connect_join_family'){assert([partner,tablet].includes(body.invite_token));family.members[account]=body.invite_token===partner?[1]:family.profiles.filter(p=>p.person>=2).map(p=>p.person);data=family.id;}
    }
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
   });
   return {page,context};
  }
  async function login(page,account){await page.getByLabel('Email',{exact:true}).fill(account+'@example.com');await page.getByLabel('Password',{exact:true}).fill('example-password');await page.locator('#login button').click()}
  const root=await pageFor('root',existing);await root.page.goto(origin);await login(root.page,'root');await root.page.getByRole('heading',{name:'Hey Original parent, how are you?'}).waitFor();await root.page.getByRole('button',{name:'Family',exact:true}).click();await root.page.getByRole('button',{name:'Create a beta invitation',exact:true}).click();const betaLink=await root.page.getByLabel('Invitation link').inputValue();assert.equal(betaLink,origin+'/#beta='+beta);
  const next=await pageFor('sibling',sibling);await next.page.goto(betaLink);assert.equal(new URL(next.page.url()).hash,'');await next.page.getByRole('button',{name:'Create account',exact:true}).click();await next.page.getByLabel('Email',{exact:true}).fill('sibling@example.com');await next.page.getByLabel('Password',{exact:true}).fill('example-password');await next.page.locator('#signup button').click();await next.page.getByText('Check your email to confirm your account.',{exact:false}).waitFor();assert.equal(signupCount,1);await next.page.getByRole('button',{name:'Already have an account? Sign in',exact:true}).click();await login(next.page,'sibling');await next.page.getByRole('heading',{name:'Make room for your family'}).waitFor();
  await next.page.getByLabel('Family name',{exact:true}).fill('The Beta family');await next.page.getByLabel('Your name',{exact:true}).fill('Casey');await next.page.getByLabel('Second parent’s name (optional)',{exact:true}).fill('Jordan');for(let i=0;i<5;i++)await next.page.getByRole('button',{name:'+ Add a child',exact:true}).click();for(let i=0;i<6;i++){await next.page.locator('[name=childname]').nth(i).fill('Beta child '+(i+1));await next.page.locator('[name=childage]').nth(i).fill(String(i+6))}
  
  await next.page.getByRole('button',{name:'Create our family',exact:true}).click();await next.page.getByRole('heading',{name:'Hey Casey, how are you?'}).waitFor();assert.equal(await next.page.locator('#familyname').textContent(),'The Beta family');assert.equal(await next.page.locator('.side .row').count(),8);assert(!(await next.page.locator('main').textContent()).includes('Buddy'));assert.equal(createCount,1);
  await next.page.getByRole('button',{name:'Family',exact:true}).click();await next.page.getByRole('button',{name:'Invite the other parent',exact:true}).click();const partnerLink=await next.page.getByLabel('Invitation link').inputValue();assert.equal(partnerLink,origin+'/#join='+partner);await next.page.getByRole('button',{name:'Create children’s invitation',exact:true}).click();const tabletLink=await next.page.getByLabel('Invitation link').inputValue();assert.equal(inviteRequests.at(-1).child_person,null);assert.equal(tabletLink,origin+'/#join='+tablet);
  const other=await pageFor('partner',sibling);await other.page.goto(partnerLink);await login(other.page,'partner');await other.page.getByRole('button',{name:'Join this family',exact:true}).click();await other.page.getByRole('heading',{name:'Hey Jordan, how are you?'}).waitFor();assert.equal(await other.page.locator('#people [data-person]').count(),1);assert.equal(createCount,1);
  const shared=await pageFor('tablet',sibling);await shared.page.goto(tabletLink);await login(shared.page,'tablet');await shared.page.getByRole('button',{name:'Join this family',exact:true}).click();await shared.page.locator('#picker[open]').waitFor();assert.equal(await shared.page.locator('#pickerPeople [data-person]').count(),6);await shared.page.locator('#pickerPeople [data-person="7"]').click();await shared.page.getByRole('heading',{name:'Hey Beta child 6, how are you?'}).waitFor();assert.equal(await shared.page.locator('#managefamily').isVisible(),false);assert.equal(await shared.page.locator('#notifications').isVisible(),false);assert.equal(await shared.page.locator('[data-tab=history]').isVisible(),false);
  const solo=await pageFor('single',single);await solo.page.goto(betaLink);await login(solo.page,'single');await solo.page.getByLabel('Family name',{exact:true}).fill('Single parent family');await solo.page.getByLabel('Your name',{exact:true}).fill('Riley');await solo.page.locator('[name=childname]').fill('Kit');await solo.page.getByRole('button',{name:'Create our family',exact:true}).click();await solo.page.getByRole('heading',{name:'Hey Riley, how are you?'}).waitFor();assert.equal(await solo.page.locator('.side .row').count(),2);await solo.page.locator('[data-tab=messages]').click();assert.equal(await solo.page.locator('#recipient option').count(),3);
  await next.page.getByRole('button',{name:'Done',exact:true}).last().click();await next.page.getByRole('button',{name:'Sign out',exact:true}).click();await next.page.getByRole('button',{name:'Forgot password?',exact:true}).click();await next.page.getByLabel('Email',{exact:true}).fill('sibling@example.com');await next.page.getByRole('button',{name:'Send reset link',exact:true}).click();await next.page.getByText('If this account can receive email, a reset link is on its way.').waitFor();assert.equal(recoveryCount,1);
  await next.page.goto(origin+'/#access_token=mock&refresh_token=mock&type=recovery&expires_in=3600');await next.page.getByRole('heading',{name:'Choose a new password',exact:true}).waitFor();assert.equal(new URL(next.page.url()).hash,'');await next.page.getByLabel('New password',{exact:true}).fill('new-example-password');await next.page.getByRole('button',{name:'Save new password',exact:true}).click();await next.page.getByRole('heading',{name:'Hey Casey, how are you?'}).waitFor();assert.equal(resetCount,1);
  assert(await shared.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);assert.equal(existing.profiles[0].name,'Original parent');console.log('PASS: existing family invitations, confirmed-email signup flow, independent family setup, six-child shared tablet, partner joining, one-parent family, role controls and password recovery. All services mocked.');
 }finally{if(browser)await browser.close();server.kill('SIGTERM')}
})().catch(e=>{console.error(e);process.exit(1)});
