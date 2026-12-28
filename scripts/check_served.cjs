// Run against a static /ninefold/ mount with a fresh browser, without account writes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.NINEFOLD_URL||'http://127.0.0.1:4173/ninefold/';
async function checkAccessibility(page,route,errors){
 if(!await page.evaluate(()=>!!window.axe))await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
 const violations=await page.evaluate(async()=> (await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.impact,v.nodes.length,v.nodes.slice(0,3).map(n=>n.target)]));
 console.log('Accessibility',route,JSON.stringify(violations));
 for(const [rule,impact] of violations){
  if(['critical','serious'].includes(impact))errors.push(route+' '+rule);
 }
}
(async()=>{
 const b=await chromium.launch(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(r.url()+' '+r.status())});
 p.setDefaultTimeout(20000);
 await p.goto(base);
 await p.waitForFunction(()=>window.__court);
 await p.evaluate(()=>document.fonts.ready);
 console.log('Homepage',await p.title(),await p.evaluate(()=>performance.getEntriesByType('resource').reduce((n,x)=>n+x.transferSize,0)));
 assert(await p.getByText('Salazar v. Paramount Global',{exact:true}).count());
 assert(await p.evaluate(()=>[...document.images].filter(i=>i.closest('header.press')).every(i=>i.naturalWidth)));
 for(const route of ['home','case/25-459','cases?view=all','reader/25-459?doc=25-459-f06eef683f78','library']){
  await p.goto(base+'#/'+route);
  await p.waitForFunction(r=>window.__court?.state.route===r,route.split(/[/?]/)[0]);
  if(route.startsWith('reader'))await p.waitForSelector('.document-body');
  if(process.env.AXE)await checkAccessibility(p,route,errors);
 }
 await p.goto(base+'#/case/25-459');
 await p.reload();await p.waitForFunction(()=>window.__court?.state.caseId==='25-459');
 await p.locator('[data-action="account-signin"]:visible').first().click();
 await p.locator('.account-google').waitFor();await p.keyboard.press('Escape');
 await p.goto(base+'#/case/25-840?section=Argument');
 await p.locator('[data-action="listen"][data-value="25-840"]').first().click();
 await p.locator('.audio-player.has-recording').waitFor();
 await p.locator('[data-action="show-exchanges"]:visible').first().click();
 await p.locator('.exchange-list[open] select').selectOption({label:'Clarence Thomas'});
 await p.locator('.exchange-list li button').first().click();
 await p.waitForSelector('.exchange-target');
 assert.match(await p.locator('.exchange-target strong').first().innerText(),/Thomas/);
 console.log('Timed jump',await p.locator('.exchange-target').first().innerText().then(t=>t.slice(0,100)));
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
