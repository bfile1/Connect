const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawn}=require('node:child_process');
const path=require('node:path');
(async()=>{
 const port=process.env.TEST_PORT||3010,origin='http://localhost:'+port;
 const server=spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:port},stdio:'ignore'});
 let browser;
 try{
  let ready=false;for(let i=0;i<50;i++){try{const res=await fetch(origin);if(res.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}assert(ready,'test server started');
  browser=await chromium.launch({headless:true,executablePath:process.env.CONNECT_CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
  const family='10000000-0000-0000-0000-000000000001',today=new Date().toLocaleDateString('en-CA');
  let slots=[0],voteWrites=0,uploads=0,failUpload=false,failVote=false;
  const profiles=[['Dad','🌿',null],['Mum','🌸',null],['Buddy','🦁',7],['Archie','🐻',9],['Ashton','🦊',11]].map(([name,icon,age],person)=>({family_id:family,person,name,icon,age}));
  const checks=[{family_id:family,day:'2026-10-01',person:2,mood:3,wellbeing:4,happiness:5,energy:2,note:'Sample older check-in',snapshot_path:null}];
  const ideas=[{id:'old',family_id:family,person:0,category:'🌳 Outings',body:'Sample older outing',created_at:'2026-10-01T00:00:00Z'},{id:'snack',family_id:family,person:2,category:'🍓 Snacks',body:'Sample fruit snack',created_at:'2026-10-02T00:00:00Z'},{id:'dinner',family_id:family,person:1,category:'🍝 Dinners',body:'Sample pasta night',created_at:'2026-10-03T00:00:00Z'},{id:'new',family_id:family,person:4,category:'🌳 Outings',body:'Sample newest outing',created_at:'2026-10-04T00:00:00Z'}],votes=[];
  const image=fs.readFileSync(path.resolve(__dirname,'../family-icon.png'));
  await page.route('https://vxpdafvikpxajktkzldm.supabase.co/**',async route=>{
   const req=route.request(),url=new URL(req.url()),table=url.pathname.split('/').pop();let data=[];
   if(url.pathname.includes('/auth/')){if(table==='token')data={access_token:'mock',refresh_token:'mock',expires_at:Math.floor(Date.now()/1000)+3600};}
   else if(url.pathname.includes('/storage/')){
    if(req.method()==='POST'&&url.pathname.includes('/object/sign/'))data=req.postDataJSON().paths.map(p=>({path:p,signedURL:'/object/sign/connect-snapshots/'+p+'?token=mock'}));
    else if(req.method()==='POST'){uploads++;assert.equal(req.headers()['content-type'],'image/jpeg');assert.equal(req.postDataBuffer()[0],255);if(failUpload){failUpload=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Sample upload failure'})})}data={Key:url.pathname};}
    else return route.fulfill({status:200,contentType:'image/png',body:image});
   }
   else if(table==='connect_members')data=[{family_id:family,slots}];
   else if(table==='connect_profiles'){if(req.method()==='PATCH')Object.assign(profiles[Number(url.searchParams.get('person').slice(3))],req.postDataJSON());data=profiles;}
   else if(table==='connect_checkins'){
    if(req.method()==='POST'){const row=req.postDataJSON(),old=checks.find(x=>x.day===row.day&&x.person===row.person);if(old)Object.assign(old,row);else checks.push(row)}
    data=checks.filter(x=>url.searchParams.getAll('day').every(q=>q.startsWith('eq.')?x.day===q.slice(3):q.startsWith('gte.')?x.day>=q.slice(4):x.day<=q.slice(4))).filter(x=>!url.searchParams.has('person')||x.person===Number(url.searchParams.get('person').slice(3))).sort((a,b)=>b.day.localeCompare(a.day)||a.person-b.person);
   }
   else if(table==='connect_ideas'){if(req.method()==='POST')ideas.push({...req.postDataJSON(),id:'added',created_at:'2099-01-01T00:00:00Z'});data=ideas.slice().sort((a,b)=>b.created_at.localeCompare(a.created_at));}
   else if(table==='connect_votes'){
    if(req.method()==='POST'){voteWrites++;await new Promise(r=>setTimeout(r,150));if(failVote){failVote=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Sample vote failure'})})}const vote=req.postDataJSON();if(!votes.some(v=>v.idea_id===vote.idea_id&&v.person===vote.person))votes.push(vote)}
    if(req.method()==='DELETE'){const i=votes.findIndex(v=>v.idea_id===url.searchParams.get('idea_id').slice(3)&&v.person===Number(url.searchParams.get('person').slice(3)));if(i>=0)votes.splice(i,1)}data=votes;
   }
   if(Array.isArray(data)&&url.searchParams.has('limit')){const offset=Number(url.searchParams.get('offset')||0);data=data.slice(offset,offset+Number(url.searchParams.get('limit')))}
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  });
  const login=async()=>{await page.getByLabel('Email',{exact:true}).fill('sample@example.com');await page.getByLabel('Password',{exact:true}).fill('sample');await page.locator('#login button').click();};
  await page.goto(origin);await login();await page.getByRole('heading',{name:'Hey Dad, how are you?'}).waitFor();
  await page.locator('[data-tab=ideas]').click();assert.equal(await page.locator('[data-category=all]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.idea-card p').first().textContent(),'Sample newest outing');
  await page.getByRole('button',{name:'Colours',exact:true}).click();await page.getByRole('button',{name:'Lavender',exact:true}).click();await page.getByRole('button',{name:'Done',exact:true}).last().click();assert.equal(await page.locator('html').getAttribute('data-theme'),'lavender');assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).backgroundColor),'rgb(247, 244, 250)');
  fs.mkdirSync(path.resolve(__dirname,'../review'),{recursive:true});await page.screenshot({path:path.resolve(__dirname,'../review/ideas-lavender.png'),fullPage:true});
  await page.locator('[data-category="🍓 Snacks"]').click();assert.equal(await page.locator('.idea-card').count(),1);assert.equal(await page.locator('.idea-card p').textContent(),'Sample fruit snack');
  await page.locator('[data-category=all]').click();await page.locator('[data-like=new]').evaluate(b=>{b.click();b.click();b.click()});await page.waitForFunction(()=>document.querySelector('[data-like=new]').getAttribute('aria-pressed')==='true');assert.equal(voteWrites,1);assert.equal(votes.length,1);
  await page.locator('[data-like=new]').click();await page.getByLabel('Your idea',{exact:true}).fill('Keep this draft');await page.waitForFunction(()=>document.querySelector('[data-like=new]').getAttribute('aria-pressed')==='false');assert.equal(await page.getByLabel('Your idea',{exact:true}).inputValue(),'Keep this draft');assert.equal(votes.length,0);
  failVote=true;await page.locator('[data-like=new]').click();await page.getByRole('status').filter({hasText:'Sample vote failure'}).waitFor();assert.equal(await page.locator('[data-like=new]').isEnabled(),true);assert.equal(votes.length,0);
  await page.getByLabel('Your idea',{exact:true}).fill('Sample brand new snack');await page.getByLabel('Kind of idea',{exact:true}).selectOption('🍓 Snacks');await page.getByRole('button',{name:'Add an idea +',exact:true}).click();await page.getByText('Sample brand new snack',{exact:true}).waitFor();assert.equal(await page.locator('.idea-card p').first().textContent(),'Sample brand new snack');
  await page.locator('[data-tab=checkin]').click();assert.equal(await page.locator('.score.chosen').count(),0);await page.locator('[data-score=energy][data-value="4"]').click();await page.getByLabel('Anything else on your mind?',{exact:false}).fill('Sample note');await page.locator('#snapshot').setInputFiles({name:'sample.png',mimeType:'image/png',buffer:image});failUpload=true;
  await page.getByRole('button',{name:'Share my check-in ♡',exact:true}).click();await page.getByRole('status').filter({hasText:'Sample upload failure'}).waitFor();assert.equal(checks.some(x=>x.person===0),false);assert.equal(await page.locator('#note').inputValue(),'Sample note');
  await page.getByRole('button',{name:'Share my check-in ♡',exact:true}).click();await page.getByRole('button',{name:'Update my check-in ♡',exact:true}).waitFor();assert.equal(await page.locator('#checkform .primary').isEnabled(),true);let saved=checks.find(x=>x.person===0);assert.equal(saved.mood,null);assert.equal(saved.wellbeing,null);assert.equal(saved.happiness,null);assert.equal(saved.energy,4);assert(saved.snapshot_path);assert.equal(uploads,2);
  await page.locator('[data-score=wellbeing][data-value="5"]').click();await page.getByRole('button',{name:'Update my check-in ♡',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#checkform .primary').disabled===false);saved=checks.find(x=>x.person===0);assert.equal(saved.wellbeing,5);assert.equal(saved.energy,4);assert.equal(saved.mood,null);assert.equal(uploads,2);
  await page.getByRole('button',{name:'My profile',exact:true}).click();await page.getByLabel('Name',{exact:true}).fill('Dad <3');await page.getByLabel('Icon',{exact:true}).selectOption('🐨');await page.getByLabel('Age (optional)',{exact:true}).fill('40');await page.getByRole('button',{name:'Save my profile',exact:true}).click();await page.getByRole('heading',{name:'Hey Dad <3, how are you?'}).waitFor();assert.equal(profiles[0].age,40);assert.equal(checks.find(x=>x.person===0).note,'Sample note');
  await page.getByRole('button',{name:'Colours',exact:true}).click();await page.getByRole('button',{name:'Ocean mist',exact:true}).click();await page.getByRole('button',{name:'Done',exact:true}).last().click();await page.evaluate(()=>document.querySelector('#toast').style.display='none');await page.screenshot({path:path.resolve(__dirname,'../review/checkin-ocean.png'),fullPage:true});
  await page.locator('[data-tab=history]').click();await page.getByText('Sample older check-in',{exact:true}).waitFor();assert(!(await page.locator('#historyentries').textContent()).includes('undefined'));assert(!(await page.locator('#historyentries').textContent()).includes('null / 5'));assert.equal(await page.locator('#historyentries [data-snapshot]').count(),1);
  await page.reload();await page.getByRole('heading',{name:'Hey Dad <3, how are you?'}).waitFor();assert.equal(await page.locator('html').getAttribute('data-theme'),'ocean');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.getByRole('button',{name:'Sign out',exact:true}).click();slots=[2,3,4];await login();await page.locator('#picker[open]').waitFor();await page.locator('#pickerPeople [data-person="2"]').click();await page.getByRole('button',{name:'Share my check-in ♡',exact:true}).click();await page.locator('#picker[open]').waitFor();assert.equal(checks.find(x=>x.person===2&&x.day===today).mood,null);assert.equal(await page.locator('[data-tab=history]').isVisible(),false);
  assert.deepEqual(errors,[]);console.log('PASS: soft themes persist; newest/category ideas; rapid/failed loves; skipped and resumed check-ins; private JPEG upload and failure retention; editable profile; snapshots/history; shared iPad; mobile layout. All Supabase responses are local fixtures.');
 }finally{if(browser)await browser.close();server.kill('SIGTERM')}
})().catch(e=>{console.error(e);process.exit(1)});
