// NINEFOLD_URL uses real HTTP. The offline mode serves identical bytes through Chromium's request API.
const {chromium,firefox,webkit} = require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.NINEFOLD_BUILD_DIR||'dist');
const out=process.env.EVIDENCE;
const host=process.env.NINEFOLD_URL||'http://127.0.0.1:3774/ninefold/';
const errors=[],diagnostics=[];
if(out)fs.mkdirSync(out,{recursive:true});
async function run(){
 const engine=process.env.ENGINE||'chromium';
 const browser=await ({chromium,firefox,webkit})[engine].launch(process.env.ENGINE?{}:{channel:'chrome'});
 try{
 const page=await browser.newPage({viewport:{width:1120,height:870},colorScheme:'light',reducedMotion:'reduce'});
 page.setDefaultTimeout(8500);
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(host))errors.push(r.status()+' '+r.url())});
 if(!process.env.NINEFOLD_URL)await page.route('**/*',r=>{
   const u=r.request().url();
   if(!u.startsWith(host))return r.abort();
   const file=decodeURIComponent(new URL(u).pathname.slice('/ninefold/'.length))||'index.html';
   const dest=path.resolve(root,file);
   if(!dest.startsWith(root+path.sep)||!fs.existsSync(dest))return r.fulfill({status:404});
   return r.fulfill({path:dest});
 });
 async function shot(name){await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
  if(out)await page.screenshot({path:path.join(out,name+'.png')})}
 const visit=async hash=>{await page.goto(host+'#/'+hash);await page.waitForFunction(route=>window.__court?.state.route===route,hash.split(/[/?]/)[0])};
 await visit('home');await shot('desktop');
 console.log('startup bytes',await page.evaluate(()=>performance.getEntriesByType('resource').reduce((sum,e)=>sum+e.encodedBodySize,0)));
 if(process.env.BASELINE)return;
 const check=async (w,route)=>{
   await page.setViewportSize({width:w,height:w<700?812:870});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const m=await page.evaluate(()=>{
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const delta=s=>{const r=box(s);return +(r.left+r.width/2-innerWidth/2).toFixed(2)};
     const header=box('.press'),main=box('#main-content');
     return {word:delta('.press-name img'),ornament:delta('.press-nav img'),edge:main.left-header.left,
       overflow:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth),
       below:box('.press-nav').bottom-header.bottom};
   });
   if(Object.values(m).some(n=>Math.abs(n)>1))diagnostics.push({w,route,...m});
 };
 for(const w of [1440,1120,971,970,801,800,768,741,740,701,700,640,560,420,390,320]){
  await check(w,'home');
  if([1440,768,390,320].includes(w))await shot('home-'+w);
 }
 await page.locator('[data-action=change-theme]').first().evaluate(el=>el.click());
 await shot('dark-phone');
 await page.locator('[data-action=change-theme]').first().evaluate(el=>el.click());
 if(process.env.VISUAL_ONLY){console.log({errors,diagnostics});return}
 for(const w of [390,1120]){
   await check(w,'home');
   await page.locator('.press [data-action=global-search]:visible').first().click();
   await page.locator('.global-search-dialog input').fill('xyznoresult');await page.getByText(/No matches/).waitFor();
   await page.locator('.global-search-dialog input').fill('chatr');
   await shot('search-'+w);
   await page.locator('.search-result').first().click();
   await page.waitForFunction(()=>window.__court.state.caseId==='25-112');await check(w,'case');await shot('case-'+w);
   await page.goBack();await page.locator('.global-search-dialog input').waitFor();
   assert.equal(await page.locator('.global-search-dialog input').inputValue(),'chatr');
   await page.keyboard.press('Escape');await page.locator('.global-search-dialog').waitFor({state:'hidden'});
   await page.locator('.read-lead').click();await page.locator('.document-body').first().waitFor();await shot('reader-'+w);
   const heading=await page.locator('.document-body .document-title').first().innerText();
   assert.equal((heading.match(/Gorsuch/g)||[]).length,1,'The Salazar author should appear once in the reader heading');
   await page.locator('[data-action=workspace-minimize]').click();await page.locator('.read-lead').waitFor();
   await page.goForward();await page.locator('.document-body').first().waitFor();
   await page.goBack();await page.locator('.read-lead').waitFor();
   await page.locator('.press [data-action=account-signin]').click();await page.locator('.account-dialog').waitFor();await shot('auth-'+w);
   await page.keyboard.press('Escape');
 }
 for(const route of ['cases?view=all','orders','applications','justices','areas','advocates','amici','library','about']){
   await visit(route);
   for(const w of [320,390,768,1120,1440])await check(w,route);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(diagnostics,[]);console.log('Passed header and shared edge checks, all-term search, reader return and account entry.');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e,{errors,diagnostics});process.exitCode=1});
