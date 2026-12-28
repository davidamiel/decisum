/**
 * Dependency-free Chromium regression check, against the actual static build.
 * NINEFOLD_BUILD_DIR points to the packaged site; CHROME_PATH can override Chrome;
 * EVIDENCE is an optional directory for screenshots and measurements.
 * Uses an isolated temporary browser profile; authenticates to no services.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(process.env.NINEFOLD_BUILD_DIR || path.join(here,'../dist'));
const evidence=process.env.EVIDENCE && path.resolve(process.env.EVIDENCE);
if(evidence)fs.mkdirSync(evidence,{recursive:true});
assert(fs.existsSync(path.join(root,'index.html')),'Build or set NINEFOLD_BUILD_DIR first');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.gz':'application/gzip','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.pdf':'application/pdf'};
const server=http.createServer((req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    if(!pathname.startsWith('/ninefold/')){res.writeHead(404);res.end();return;}
    const file=path.resolve(root,pathname.slice('/ninefold/'.length)||'index.html');
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
    const size=fs.statSync(file).size;
    const headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Accept-Ranges':'bytes','Cache-Control':'no-store'};
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    if(range){
      const start=+range[1],end=range[2]?Math.min(+range[2],size-1):size-1;
      if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return;}
      res.writeHead(206,{...headers,'Content-Length':end-start+1,'Content-Range':`bytes ${start}-${end}/${size}`});
      if(req.method==='HEAD')res.end();else fs.createReadStream(file,{start,end}).pipe(res);
    }else{
      res.writeHead(200,{...headers,'Content-Length':size});
      if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
    }
  }catch(error){res.writeHead(500);res.end(String(error));}
});
await new Promise((resolve,reject)=>{server.on('error',reject);server.listen(0,'127.0.0.1',resolve);});
const base=`http://127.0.0.1:${server.address().port}/ninefold/`;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'decisum-visual-'));
const chromium=process.env.CHROME_PATH || (process.platform==='win32'?(process.env.ProgramFiles||'C:\\Program Files')+'\\Google\\Chrome\\Application\\chrome.exe':'chromium');
// The Windows managed execution host requires no-sandbox for isolated local test profiles.
// This harness serves only a local tree and intentionally blocks all HTTPS requests.
const args=['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'];
if(process.platform==='win32'||process.env.CHROME_NO_SANDBOX==='1')args.unshift('--no-sandbox');
const browser=spawn(chromium,args,{stdio:['ignore','ignore','pipe'],windowsHide:true});
let browserError='';
browser.stderr.on('data',chunk=>{browserError=(browserError+chunk.toString()).slice(-6000);});
let launchError=null;browser.on('error',e=>{launchError=e;});
let socket=null;
const events=new Map(),pending=new Map();let callId=0;
const pageErrors=[],failedLocal=[],measurements=[];
async function wait(predicate,description,timeout=30000){
  const until=Date.now()+timeout;
  while(Date.now()<until){if(await predicate())return;await delay(120);}
  throw new Error('Timed out: '+description);
}
function call(method,params={}){
  const id=++callId;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error('CDP call timed out: '+method));},35000);
    pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});
    socket.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
  if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
  return result.result.value;
}
const js=value=>JSON.stringify(value);
async function ready(route){await wait(()=>evaluate(`window.__court?.state.route===${js(route)}`),'route '+route,45000);}
async function settle(){await evaluate(`(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return true})()`);}
async function visit(route){await call('Page.navigate',{url:base+'#/'+route});await ready(route.split(/[/?]/)[0]);await settle();}
async function visible(selector){return evaluate(`Array.from(document.querySelectorAll(${js(selector)})).some(e=>e.getClientRects().length && getComputedStyle(e).visibility==='visible')`);}
async function click(selector){
  const bounds=await evaluate(`(()=>{const e=Array.from(document.querySelectorAll(${js(selector)})).find(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible');if(!e)return null;e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  assert(bounds,`Missing visible control: ${selector}`);
  await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...bounds});
  await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...bounds});
}
async function key(key,code,windowsVirtualKeyCode){await call('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode});await call('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode});}
async function viewport(width,height){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<=768});
  await call('Emulation.setTouchEmulationEnabled',{enabled:width<=768});
  await settle();
}
async function capture(name){
  if(!evidence)return;
  await settle();
  const shot=await call('Page.captureScreenshot',{format:'png',fromSurface:true});
  fs.writeFileSync(path.join(evidence,name+'.png'),Buffer.from(shot.data,'base64'));
}
async function captureMaterials(width){
  await evaluate(`document.querySelector('.court-story--argument img')?.scrollIntoView({block:'center'})`);
  await wait(()=>evaluate(`(document.querySelector('.court-story--argument img')?.naturalWidth||0)>0`),'courtroom photo decoded after scroll');
  assert(await evaluate(`document.querySelector('.court-story--argument img')?.alt?.length>0`),'Courtroom photo has meaningful alt text');
  await capture('home-materials-'+width);
  await evaluate('scrollTo(0,0)');await settle();
}
async function switchTheme(theme){
  const selector='header.press [data-action="change-theme"]';
  if(!await visible(selector))await click('header.press .mobile-menu summary');
  await click(selector);
  await wait(()=>evaluate(`document.documentElement.dataset.theme===${js(theme)}`),theme+' theme');
  await settle();
}
async function measure(route,width,theme){
  const m=await evaluate(`(()=>{
    const box=s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
    const center=s=>{const r=box(s);return r?+(r.left+r.width/2-innerWidth/2).toFixed(2):null};
    const header=box('header.press'),main=box('#main-content');
    const images=Array.from(document.querySelectorAll('#main-content img')).filter(i=>/\\.(jpg|jpeg|png|webp)(\\?|$)/i.test(i.getAttribute('src')||'')).map(i=>{const r=i.getBoundingClientRect();return {path:i.getAttribute('src'),naturalWidth:i.naturalWidth,width:r.width,height:r.height,top:r.top,bottom:r.bottom,alt:i.getAttribute('alt')}}).filter(i=>i.width&&i.height);
    const nav=box('.press-nav');
    const textBottom=e=>{const tree=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n,ys=[];while(n=tree.nextNode())if(n.textContent.trim()&&n.parentElement.getClientRects().length&&getComputedStyle(n.parentElement).visibility==='visible'){const range=new Range();range.selectNodeContents(n);for(const r of range.getClientRects())if(r.width&&r.height)ys.push(r.bottom)}return ys.length?Math.max(...ys):null};
    const baselines=Array.from(document.querySelectorAll('.press-nav>div>a,.press-nav>div>button,.press-nav>div>details>summary')).filter(e=>e.getClientRects().length).map(e=>({label:e.textContent.trim(),bottom:textBottom(e)})).filter(e=>e.bottom!==null);
    const upper=Array.from(document.querySelectorAll('.press-top .press-edition,.press-top .press-start>details>summary,.press-top .press-end>button,.press-top .press-end>details>summary')).filter(e=>e.getClientRects().length).map(e=>({label:e.textContent.trim(),bottom:textBottom(e)})).filter(e=>e.bottom!==null);
    const heroImage=document.querySelector('.hero-photo img');
    return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,word:center('.press-name img'),ornament:center('.press-nav img'),edge:main&&header?main.left-header.left:null,header,main,nav,upperRule:box('.press-top')?.bottom,baselines,upper,images,h1:document.querySelectorAll('#main-content h1').length,hero:box('.archive-hero'),heroImage:heroImage?{naturalWidth:heroImage.naturalWidth,alt:heroImage.alt,bounds:box('.hero-photo img')}:null,heroTitle:box('.hero-copy h1'),heroAction:box('.hero-actions [data-action="global-search"]')};
  })()`);
  const diagnostic={route,width,theme,...m};measurements.push(diagnostic);
  assert.equal(m.viewport,width,`${route} ${width}px effective viewport`);
  assert(m.documentWidth<=width+1,`${route} ${width}px horizontal overflow: ${m.documentWidth}`);
  assert(m.word!==null && Math.abs(m.word)<=1,`${route} ${width}px wordmark center offset ${m.word}`);
  if(m.ornament!==null)assert(Math.abs(m.ornament)<=1,`${route} ${width}px rosette center offset ${m.ornament}`);
  if(m.edge!==null)assert(Math.abs(m.edge)<=1,`${route} ${width}px main/header edge drift ${m.edge}`);
  const spread=labels=>labels.length>1?Math.max(...labels.map(l=>l.bottom))-Math.min(...labels.map(l=>l.bottom)):0;
  assert(spread(m.baselines)<=2.5,`${route} ${width}px nav labels have mismatched optical baselines: ${JSON.stringify(m.baselines)}`);
  if(m.nav&&m.baselines.length){const distance=m.nav.bottom-Math.max(...m.baselines.map(l=>l.bottom));assert(distance>=0&&distance<=16,`${route} ${width}px nav labels not anchored near rule: ${distance}`);}
  if(width>=1120&&m.upper.length){const distance=m.upperRule-Math.max(...m.upper.map(l=>l.bottom));assert(spread(m.upper)<=3.5,`${route} ${width}px masthead utilities have mismatched baselines: ${JSON.stringify(m.upper)}`);assert(distance>=0&&distance<=18,`${route} ${width}px utilities not anchored near rule: ${distance}`);}
  if(route==='home'){
    assert.equal(m.h1,1,'Home should have exactly one main heading');
    assert(m.hero&&m.heroTitle&&m.heroAction,'Home must have an identifiable discovery hero, heading and search action');
    assert(m.images.length>=2,'Home must contain the exterior and courtroom photographs');
    for(const image of m.images.filter(i=>i.top<(width<=768?812:870)&&i.bottom>0)){
      assert(image.naturalWidth>0,'Illustration failed to load: '+image.path);
      assert(image.alt!==null,'Illustration is missing alt text: '+image.path);
    }
    assert(m.heroImage?.naturalWidth>0&&m.heroImage.alt&&m.heroImage.bounds.width>=190&&m.heroImage.bounds.height>=120,'Hero exterior must load with meaningful size and alt text');
    assert(m.heroImage.bounds.top<(width<=768?812:870),'Hero photograph should appear within the initial viewport');
    assert(await visible('.court-story--opinion .read-lead') && await visible('.court-story--argument [data-action="listen"]') && await visible('.edition-desk'),'Opinion, argument, and activity actions must remain available');
  }
  return diagnostic;
}
try{
  const portFile=path.join(profile,'DevToolsActivePort');
  await wait(()=>{if(launchError)throw launchError;if(browser.exitCode!==null)throw new Error('Chrome exited: '+browserError);return fs.existsSync(portFile);},'Chrome DevTools endpoint',15000);
  const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0];
  const tabs=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab=tabs.find(t=>t.type==='page');assert(tab,'No Chrome page target');
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  socket.addEventListener('message',event=>{
    const response=JSON.parse(event.data);
    if(response.id&&pending.has(response.id)){
      const p=pending.get(response.id);pending.delete(response.id);
      if(response.error)p.reject(new Error(response.error.message));else p.resolve(response.result);return;
    }
    if(response.method)for(const listener of events.get(response.method)||[])listener(response.params);
  });
  const on=(name,fn)=>events.set(name,[...(events.get(name)||[]),fn]);
  on('Runtime.exceptionThrown',e=>pageErrors.push(e.exceptionDetails.exception?.description||e.exceptionDetails.text));
  on('Network.responseReceived',e=>{if(e.response.url.startsWith(base)&&e.response.status>=400)failedLocal.push([e.response.status,e.response.url]);});
  await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
  await call('Network.setBlockedURLs',{urls:['https://*']});
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'},{name:'prefers-reduced-motion',value:'reduce'}]});
  await viewport(1120,870);await visit('home');
  for(const w of [320,390,768,1120,1440]){
    await viewport(w,w<=768?812:870);await evaluate('scrollTo(0,0)');await settle();
    await capture('home-'+w);console.log(JSON.stringify(await measure('home',w,'light')));
    if(w===390||w===1120||w===1440)await captureMaterials(w);
  }
  for(const w of [390,1120]){
    await viewport(w,w<=768?812:870);await switchTheme('dark');await evaluate('scrollTo(0,0)');await measure('home',w,'dark');await capture('home-dark-'+w);await switchTheme('light');
  }
  for(const w of [390,1120]){
    await viewport(w,w<=768?812:870);await visit('home');
    await click('.hero-actions [data-action="global-search"]');
    await wait(()=>visible('.global-search-dialog input'),'global search input');
    await click('.global-search-dialog input');await call('Input.insertText',{text:'chatr'});
    await wait(()=>visible('.search-result'),'partial case search results');await capture('search-'+w);
    await click('.search-result');
    await wait(()=>evaluate(`window.__court?.state.caseId==='25-112'`),'historical case result');
    await settle();await measure('case',w,'light');await capture('case-'+w);
    await evaluate('history.back()');await wait(()=>visible('.global-search-dialog input'),'restored search');
    assert.equal(await evaluate(`document.querySelector('.global-search-dialog input').value`),'chatr','Search term restored after Back');
    await key('Escape','Escape',27);await wait(async()=>!await visible('.global-search-dialog'),'search dismissed');
    await click('.read-lead');await ready('reader');
    await wait(()=>visible('.document-body'),'opinion reader content');await capture('reader-'+w);
    await click('[data-action="workspace-minimize"]');await ready('home');
    await wait(()=>visible('.read-lead'),'returned homepage');
    await click('header.press [data-action="account-signin"]');
    await wait(()=>visible('.account-dialog'),'sign-in dialog');await capture('signin-'+w);
    await key('Escape','Escape',27);
  }
  for(const route of ['cases?view=all','orders','applications','justices','areas','advocates','amici','library','about']){
    await visit(route);
    for(const w of [320,390,768,1120,1440]){await viewport(w,w<=768?812:870);await measure(route,w,'light');}
  }
  assert.deepEqual(failedLocal,[],'Missing/failed local assets');
  assert.deepEqual(pageErrors,[],'Uncaught browser exceptions');
  console.log(`Passed ${measurements.length} geometry checks, photo loading, partial-name search and Back, opinion reader entry/exit, theme and sign-in entry.`);
}finally{
  if(evidence)fs.writeFileSync(path.join(evidence,'geometry.json'),JSON.stringify({measurements,pageErrors,failedLocal},null,2));
  socket?.close();browser.kill();server.close();
  // A fresh, unique temporary profile is used each run. Keep it if Chrome has not exited yet.
  const tempRoot=path.resolve(os.tmpdir());
  if(browser.exitCode!==null&&path.resolve(profile).startsWith(tempRoot+path.sep)&&path.basename(profile).startsWith('decisum-visual-'))try{fs.rmSync(profile,{recursive:true,force:true});}catch{}
}
