/* Run with Playwright and a fresh local /ninefold/ build. No account writes. */
const assert=require('node:assert/strict');
const base='http://127.0.0.1:4327/ninefold/';
async function checkListener(page,url=base,{capture=async()=>{},testMedia=true}={}){
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  window.checkedMedia=[];
  window.Audio=class extends Audio{
   constructor(...args){super(...args);window.checkedMedia.push(this)}
  };
 });
 const control=(key,scope=page)=>scope.locator('[data-action="'+key+'"]').first();
 const bar=page.locator('.audio-player.has-recording');
 const click=key=>control(key,bar).click();
 const open=async fragment=>{
  await page.goto(new URL('#/'+fragment,url).href);
  await page.waitForFunction(()=>window.__court);
 };
 const ready=()=>page.waitForFunction(()=>window.checkedMedia.at(-1)?.readyState>=1);
 const position=()=>page.evaluate(()=>window.checkedMedia.at(-1).currentTime);
 const paused=()=>page.evaluate(()=>window.checkedMedia.at(-1).paused);
 async function near(seconds){
  await page.waitForFunction(expected=>Math.abs(window.checkedMedia.at(-1).currentTime-expected)<2,seconds,{timeout:10000});
  const actual=await position();
  assert(Math.abs(seconds-actual)<2,'Expected '+seconds+' seconds, got '+actual);
 }
 async function seek(seconds){
  await bar.locator('.recording-seek').evaluate((el,value)=>{
   el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));
   el.dispatchEvent(new Event('change',{bubbles:true}));
  },seconds);
  await near(seconds);
 }
 async function fits(){
  const sizes=await page.evaluate(()=>{
   const root=document.documentElement,bar=document.querySelector('.audio-player.has-recording');
   const rect=bar.getBoundingClientRect();
   return [root.clientWidth,root.scrollWidth,bar.clientWidth,bar.scrollWidth,rect.left+rect.width/2-innerWidth/2,rect.bottom-innerHeight];
  });
  assert(sizes[1]<=sizes[0]+1&&sizes[3]<=sizes[2]+1&&Math.abs(sizes[4])<=1&&Math.abs(sizes[5])<=1,'Overflow '+sizes);
 }
 const reload=async()=>{await page.reload();await page.waitForFunction(()=>window.__court)};
 const casePath='case/25-840?section=Argument';
 await open(casePath);
 const openArgument=()=>page.locator('[data-action="listen"][data-value="25-840"]').first().click();
 await openArgument();
 assert(await paused(),'Opening must not autoplay');
 await click('recording-stop');await openArgument();
 assert.equal(await bar.count(),1);
 if(testMedia)await ready();
 for(const [width,height]of [[320,640],[390,844],[844,390],[768,1024],[940,800],[941,800],[1100,820],[1101,820],[1120,820],[1440,900]]){
  await page.setViewportSize({width,height});await fits();
  if([390,1120].includes(width))await capture('listener-'+width);
 }
 await page.setViewportSize({width:390,height:844});
 await click('show-exchanges');
 const list=page.locator('.exchange-list[open]');
 await list.locator('select').selectOption({label:'Clarence Thomas'});
 assert(await list.locator('li').count()>1);
 await capture('justice-index');
 await list.locator('li button').first().focus();
 await page.keyboard.press('Enter');
 await page.waitForSelector('.exchange-target');
 assert.equal(await page.locator('.exchange-target strong').first().innerText(),'Clarence Thomas');
 assert(await paused(),'A jump must preserve pause');
 if(testMedia)await near(145.36);
 await capture('justice-question');
 await click('show-exchanges');
 await list.locator('button[aria-current]').waitFor();
 await list.locator('[data-move="1"]').click();
 await page.waitForSelector('.exchange-target');
 await click('show-exchanges');
 await list.locator('[data-move="-1"]').click();
 if(testMedia)await near(145.36);
 await click('show-exchanges');
 await list.locator('[data-answer]').first().click();
 if(testMedia)await near(153.28);
 assert.equal(await page.locator('.exchange-target strong').first().innerText(),'Gene C. Schaerr');
 assert(await paused(),'The response link must preserve pause');
 await click('playback-expand');
 assert.equal(await bar.locator('.recording-seek').count(),0);
 await click('playback-expand');
 if(testMedia){
  await click('playback-toggle');
  await page.waitForFunction(()=>window.checkedMedia.at(-1).currentTime>153.7);
  await click('playback-toggle');assert(await paused());
  await seek(75);await reload();
  assert.equal(await bar.count(),0,'Reload must not reopen audio');
  await open(casePath);await openArgument();await ready();await near(75);assert(await paused());
  await seek(19);await reload();await openArgument();await ready();await near(19);
  await click('recording-stop');
  let release;
  const barrier=new Promise(resolve=>release=resolve);
  const delay=async r=>{await barrier;await r.fallback()};
  await page.route('**/25-840.mp3',delay);
  await openArgument();await click('recording-stop');await openArgument();
  await open('case/25-183?section=Argument');
  await page.locator('[data-action="listen"][data-value="25-183"]').first().click();
  await ready();await seek(36);release();await page.unroute('**/25-840.mp3',delay);
  await near(36);assert.equal(await bar.count(),1);
  await click('playback-toggle');await page.waitForFunction(()=>window.checkedMedia.at(-1).currentTime>36.2);
  await open(casePath);assert.equal(await paused(),false);
  await page.evaluate(()=>window.checkedMedia.at(-1).pause());
  await click('recording-stop');
  await page.route('**/25-840.mp3',r=>r.abort(),{times:1});
  await openArgument();await page.locator('.audio-warning').waitFor();
  assert.equal(await page.evaluate(()=>window.__court.state.audioProgress['audio:argument:25-840:official-25-840'].seconds),19);
  await click('playback-toggle');await ready();await near(19);
  await page.waitForFunction(()=>window.checkedMedia.at(-1).currentTime>19.1);
  await click('playback-toggle');assert(await paused());
 }
 await click('recording-stop');
 await open('reader/26A560?doc=26A560-e0601b5a934c');
 const chooseNarration=async()=>{
  await control('playback-expand').click();
  await page.locator('.audio-source-menu [data-action="document-listen"]').click();
 };
 await chooseNarration();assert(await paused());
 assert.match(await bar.innerText(),/Generated narration/);
 if(testMedia){
  await ready();await seek(115);await reload();await chooseNarration();await ready();await near(115);
  await seek(32);await reload();await chooseNarration();await ready();await near(32);
  await click('playback-options');
  await bar.locator('.recording-voice').selectOption('male');
  await ready();await page.waitForFunction(()=>window.checkedMedia.at(-1).currentTime>0);
  assert(await paused(),'Switching voice must preserve pause');
  await capture('narration');
  await click('playback-options');
  await click('playback-toggle');
  await page.waitForFunction(()=>!window.checkedMedia.at(-1).paused);
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await page.waitForTimeout(5500);
  const stored=await page.evaluate(()=>window.__court.state.audioProgress['audio:document:26A560-e0601b5a934c']);
  assert(Math.abs(await position()-stored.seconds)<5,'Expected a periodic local checkpoint');
 }
 await click('recording-stop');
 await open('case/24-109?section=Argument');
 await page.locator('[data-action="listen"][data-value="24-109"]').first().click();
 await click('playback-options');
 await bar.locator('.recording-session').selectOption('25842');
 assert.match(await bar.innerText(),/Oct(?:ober)? 15, 2025/);
 if(testMedia){
  await ready();await seek(71);await reload();await page.locator('[data-action="listen"][data-value="24-109"]').first().click();await ready();await near(71);
  assert.match(await bar.innerText(),/Oct(?:ober)? 15, 2025/);
 }
 await click('recording-stop');
 assert.equal(await bar.count(),0);
 async function checkUntimedSession(id){
  await open('case/'+id+'?section=Argument');
  await page.locator('[data-action="listen"][data-value="'+id+'"]').first().click();
  assert(await paused());
  if(testMedia){await ready();await seek(36)}
  await click('show-exchanges');
  await list.locator('select').waitFor();
  assert.match(await list.locator('section small').innerText(),/Transcript only/);
  const total=await list.locator('li').count();
  assert(total>0,'An untimed session should still provide speaker navigation');
  const questions=list.locator('li button:not([data-answer])'),count=await questions.count();
  assert.equal(count,total);
  assert.equal(await list.getByText('Text only',{exact:true}).count(),count);
  const middle=questions.nth(Math.floor(count/2));
  const speaker=await middle.locator('strong').innerText();
  await middle.click();
  const turn=page.locator('.untimed-conversation .exchange-target');
  await turn.waitFor();
  assert.equal(await turn.locator('strong').first().innerText(),speaker);
  if(testMedia)await near(36);
  assert(await paused());
  await click('show-exchanges');
  await list.locator('[aria-current="true"]').waitFor();
  await list.locator('button[data-answer]').last().click();
  await turn.waitFor();
  assert.equal(await turn.locator('strong').count(),1);
  if(testMedia)await near(36);
  await click('show-exchanges');
  await list.locator('footer button').click();
  await page.waitForFunction(()=>document.querySelector('.doc-scroll').scrollTop===0);
  await click('recording-stop');
  console.log(id,total,'transcript-only exchanges');
 }
 for(const id of ['25-1017','26-426','25-965'])await checkUntimedSession(id);
 if(testMedia){
  await open(casePath+'&listen=argument&session=official-25-840&t=92.12');
  await bar.waitFor();await ready();await near(92.12);assert(await paused());
  // Preview a second link to this session after the original element played.
  // Its passive seek and close must both leave the intentional rewind intact.
  const checkpoint=()=>page.evaluate(()=>window.__court.state.audioProgress['audio:argument:25-840:official-25-840']?.seconds);
  await click('playback-toggle');
  await page.waitForFunction(()=>window.checkedMedia.at(-1).currentTime>92.3);
  await click('playback-toggle');await seek(40);
  assert.equal(await checkpoint(),40);
  await open(casePath+'&listen=argument&session=official-25-840&t=143');
  await near(143);await ready();assert(await paused());
  await page.waitForFunction(()=>!window.checkedMedia.at(-1).seeking);
  assert.equal(await checkpoint(),40);
  await click('recording-stop');
  assert.equal(await checkpoint(),40);
  await open('reader/26A560?doc=26A560-e0601b5a934c&listen=document&voice=male&t=78.25');
  await bar.waitFor();await ready();await near(78.25);assert(await paused());
  await click('recording-stop');
 }
 assert.deepEqual(errors,[]);
 console.log('Listener browser walkthrough passed. Native playhead checks:',testMedia);
}
module.exports=checkListener;
if(require.main===module)(async()=>{
 const {chromium}=require('playwright');
 const browser=await chromium.launch(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{});
 try{await checkListener(await browser.newPage(),process.argv[2]||base)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
