// Supply two previously built site directories, old first. No external requests.
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');
const host='http://127.0.0.1:4117/ninefold/';
async function compare(browser,dir) {
 const root=path.resolve(dir),page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 let next=0,bodyBytes=0;
 await page.route('**/*',async r=>{
  const u=r.request().url();
  if(!u.startsWith(host))return r.abort();
  const dest=path.resolve(root,decodeURIComponent(new URL(u).pathname.slice('/ninefold/'.length))||'index.html');
  if(!dest.startsWith(root+path.sep)||!fs.existsSync(dest))return r.fulfill({status:404});
  const bytes=fs.statSync(dest).size;
  // One shared 5 Mbit/s budget with 120 ms request latency and whole-response delivery.
  next=Math.max(Date.now()+120,next)+bytes/625;
  await delay(Math.max(0,next-Date.now()));
  bodyBytes+=bytes;
  await r.fulfill({path:dest}).catch(()=>{});
 });
 await page.goto(host,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__court,{},{timeout:90000});
 await page.waitForTimeout(800);
 const start=await page.evaluate(()=>({firstContent:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime),readyCheck:Math.round(performance.now())}));
 const initial=bodyBytes;
 const click=Date.now();
 await page.evaluate(()=>{location.hash='#/case/25-112'});
 await page.waitForFunction(()=>window.__court.state.caseId==='25-112'&&document.body.innerText.toLowerCase().includes('chatrie'));
 console.log(dir,JSON.stringify({...start,initialBytes:initial,caseMs:Date.now()-click,caseBytes:bodyBytes-initial}));
 await page.close();
}
(async()=>{
 if(process.argv.length!==4)throw new Error('Expected baseline and release build paths');
 const browser=await chromium.launch(process.env.ENGINE?{}:{channel:'chrome'});
 try{for(const dir of process.argv.slice(2))await compare(browser,dir)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
