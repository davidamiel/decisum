/* Two isolated browser contexts. SDK events and remote state are simulated.
   Invocation uses the same Playwright setup as check_listener_browser.cjs. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
const fixture=read('scripts/fixtures/docket-firebase.js')+'\n'+
 read('src/firebase/client.js').replace(/^import .*$/gm,'')+
 '\nconst getDocsFromServer=async()=>({docs:[]});window.mock=testing;';
async function checkSync(first,second,url){
 const errors=[];
 const open=async(page,route)=>{await page.goto(url+'#/'+route);await page.waitForFunction(()=>window.__court&&window.mock)};
 const casePath='case/25-840?section=Argument',docPath='reader/26A560?doc=26A560-e0601b5a934c';
 const argKey='audio:argument:25-840:official-25-840',docKey='audio:document:26A560-e0601b5a934c';
 const activate=(page,user='A',rows=[])=>page.evaluate(({user,rows})=>{
  window.mock.signIn(user);
  if(!user)return;
  for(const name of ['saved','notes','progress']){
   const matches=rows.filter(([key])=>key.startsWith('users/'+user+'/'+name+'/')).map(([,value])=>value);
   window.mock.deliver(name,matches);
  }
 },{user,rows});
 const cloud=page=>page.evaluate(()=>[...window.mock.cloud]);
 async function listen(page,kind,seconds){
  if(kind==='argument'){
   await open(page,casePath);
   await page.locator('[data-action="listen"][data-value="25-840"]').first().click();
  }else{
   await open(page,docPath);
   await page.locator('[data-action="playback-expand"]').first().click();
   await page.locator('.audio-source-menu [data-action="document-listen"]').click();
  }
  await page.waitForFunction(()=>window.inspectedAudio.readyState>=1);
  if(seconds!==undefined)await page.waitForFunction(t=>Math.abs(window.inspectedAudio.currentTime-t)<2,seconds);
  assert(await page.evaluate(()=>window.inspectedAudio.paused));
 }
 async function seek(page,key,t){
  await page.locator('.recording-seek').evaluate((el,value)=>{
   el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));
  },t);
  await page.waitForFunction(({key,t})=>[...mock.cloud.values()].some(row=>row.id===key&&Math.abs(row.value.seconds-t)<2),{key,t});
  assert(Math.abs(t-await page.evaluate(()=>window.inspectedAudio.currentTime))<2);
 }
 const close=page=>page.locator('[data-action="recording-stop"]').click();
 for(const page of [first,second]){
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/vendor/firebase-client.js*',r=>r.fulfill({contentType:'text/javascript',body:fixture}));
  await page.addInitScript(()=>{
   window.Audio=class extends Audio{constructor(...args){super(...args);window.inspectedAudio=this}};
  });
  await open(page,casePath);
 }
 await activate(first);
 for(const [kind,key,seconds] of [['argument',argKey,60],['narration',docKey,80]]){
  await listen(first,kind);
  await seek(first,key,seconds);
  await close(first);
 }
 await activate(second,'A',await cloud(first));
 for(const [kind,key,seconds,rewind] of [['argument',argKey,60,15],['narration',docKey,80,20]]){
  await listen(second,kind,seconds);
  await seek(second,key,rewind);
  const stale=(await cloud(first)).filter(([key])=>key.startsWith('users/A/progress/')).map(([,v])=>v);
  await second.evaluate(rows=>window.mock.deliver('progress',rows),stale);
  assert(Math.abs(await second.evaluate(()=>window.inspectedAudio.currentTime)-rewind)<2);
  await close(second);
 }
 await activate(first,null);
 await activate(first,'A',await cloud(second));
 await listen(first,'argument',15);
 await close(first);
 await listen(first,'narration',20);
 await activate(first,'B');
 assert.equal(await first.locator('.audio-player.has-recording').count(),0);
 assert.deepEqual(await first.evaluate(()=>window.__court.state.audioProgress),{});
 await listen(first,'argument',0);
 await activate(first,null);
 assert.deepEqual(await first.evaluate(()=>window.__court.state.audioProgress),{});
 assert.equal(await first.locator('.audio-player.has-recording').count(),0);
 assert.deepEqual(errors,[]);
 console.log('Simulated account sync passed in two isolated browsers, including local rewind, stale snapshots, user switch and sign-out.');
}
module.exports=checkSync;
if(require.main===module)(async()=>{
 const {chromium}=require('playwright');
 const browser=await chromium.launch(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{});
 try{await checkSync(await browser.newPage(),await browser.newPage(),process.argv[2]||'http://127.0.0.1:4327/ninefold/')}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
