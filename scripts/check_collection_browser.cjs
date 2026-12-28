const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const dist=path.resolve(process.env.NINEFOLD_BUILD_DIR||path.join(__dirname,'../dist'));
const target=process.env.COLLECTION_EVIDENCE;
const host='http://127.0.0.1:3344/ninefold/';
const widths=[320,390,450,451,600,601,760,761,768,860,861,1000,1001,1080,1081,1120,1440];

async function serveLocal(route){
  const url=route.request().url();
  if(!url.startsWith(host))return route.abort();
  const file=decodeURIComponent(new URL(url).pathname.slice('/ninefold/'.length))||'index.html';
  const dest=path.resolve(dist,file);
  if(file==='vendor/firebase-client.js')return route.fulfill({body:`export function connect(_config,notify){
    const api={user:null,ready:false,configured:true,isAdmin:async()=>api.user?.uid==='admin',
      save:async()=>{},loadContentDraft:async()=>null,loadPublishedContent:async()=>[]};
    window.switchFixture=uid=>{
      api.user=uid?{uid}:null;api.ready=!!uid;
      notify({type:'session',user:api.user});
      if(uid)notify({type:'library',uid,notes:[],positions:{},saved:[],recents:[],audioProgress:{}});
    };
    return api;
  }`,contentType:'text/javascript'});
  if(!dest.startsWith(dist+path.sep)||!fs.existsSync(dest))return route.fulfill({status:404});
  return route.fulfill({path:dest});
}

async function collectionRoutes(page,visit){
  await visit('cases');
  assert.equal(await page.locator('link[href*="collection.css"]').count(),1);
  const paths=['cases','cases?view=all','case/24-1016','case/25-459','case/26A841','case/25-1017?section=Argument','case/24-351','orders','applications','about'];
  for(const section of ['justices','advocates','areas','amici']){
    await visit(section);
    const href=await page.locator('.directory-card').first().getAttribute('href');
    paths.push(section,href.slice(2));
  }
  return paths;
}

function measureCollection(){
  const main=document.querySelector('main.main');
  const rect=main.getBoundingClientRect();
  const overflow=[...main.querySelectorAll('a,button,input,select,article,h1,h2,h3,section,.register-controls')].filter(el=>{
    const r=el.getBoundingClientRect();
    return r.width>0 && (r.right>innerWidth+1 || r.left<0 || (el.tagName!=='SELECT'&&el.tagName!=='INPUT'&&el.scrollWidth>el.clientWidth+2&&el.clientWidth>0));
  }).slice(0,3).map(el=>[el.tagName,el.className,el.clientWidth,el.scrollWidth,el.innerText.slice(0,38)]);
  const narrow=[...main.querySelectorAll('.register-controls input,.register-controls select')].filter(el=>el.clientWidth<150).map(el=>el.id);
  const clipped=main.scrollHeight>main.clientHeight+2;
  const unnamed=[...main.querySelectorAll('a,button')].filter(el=>!el.textContent.trim()&&!el.getAttribute('aria-label')&&!el.getAttribute('title')&&!el.querySelector('[alt]')).slice(0,3).map(el=>el.className);
  return {w:document.documentElement.scrollWidth,mainW:main.scrollWidth,mainBox:main.clientWidth,x:rect.left,overflow,narrow,clipped,unnamed,heading:main.querySelector('h1')?.textContent};
}

async function checkViewport({page,shot,issues},key,width){
  const zoom=width===640;
  await page.setViewportSize({width,height:zoom?400:820});
  if(zoom)await page.evaluate(()=>document.documentElement.style.zoom='200%');
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
  const report=await page.evaluate(measureCollection);
  if (!report.heading||report.w>width+1 ||report.mainW>report.mainBox+2 || report.overflow.length||report.narrow.length||report.clipped||report.unnamed.length||report.x<15)issues.push({key,width,zoom,report});
  if([390,1120].includes(width))await shot(key.replace(/[^a-z0-9-]/ig,'_')+'-'+width);
  if(zoom)await page.evaluate(()=>document.documentElement.style.zoom='');
}

async function checkLayouts(context,paths){
  for(const key of paths){
    await context.visit(key);
    for(const width of [...widths,640]){
      await checkViewport(context,key,width);
    }
  }
}

async function checkTheme({page,visit,shot}){
  await page.setViewportSize({width:1120,height:820});
  await page.locator('[data-action=change-theme]:visible').first().click();
  await page.waitForSelector('html[data-theme=dark]');
  for(const key of ['cases','case/24-351','orders','applications','justices','about']){
    await visit(key);
    await shot('dark-'+key.replace('/','_'));
  }
  await page.locator('[data-action=change-theme]:visible').first().click();
}

async function checkDiscovery({page,visit}){
  await page.setViewportSize({width:390,height:820});
  await visit('justices');
  await page.locator('#entity-search').fill('zzxxmissing');
  await page.locator('[data-action=reset-directory]').press('Enter');
  await page.locator('#entity-search').fill('rober');
  await page.locator('.directory-card').first().press('Enter');
  await page.locator('#profile-term').selectOption('2025');
  await page.locator('.authored-entry').first().waitFor();
  await visit('applications');
  await page.locator('.emergency-history>summary').first().press('Enter');
  await page.locator('.emergency-history[open] li').first().waitFor();
  await visit('case/26A841');
  await page.locator('.case-timeline time[datetime="2026-12-11"]').waitFor();
  await visit('case/24-351');
  await page.locator('[data-action=case-section][data-value=Amicus]').press('Enter');
  await page.locator('.amicus-profile').first().waitFor();
  await visit('cases');
  await page.locator('#term-dropdown').selectOption('2025');
  await page.locator('#case-search').fill('konan');
  await page.locator('.case-register-row[href="#/case/24-351"]').waitFor();
  await page.locator('#case-search').fill('zzxxnotacase');
  await page.locator('[data-action=broaden-cases]').click();
  await page.locator('[data-action=clear-term]').click();
  await page.locator('.case-register-row').first().waitFor();
  await page.locator('.register-line [data-action=save]').first().click();
  await page.locator('.account-dialog').waitFor();
  await page.keyboard.press('Escape');
}

async function checkEditor({page,visit,shot,issues}){
  await visit('case/24-1016');
  assert.equal(await page.locator('[data-action=edit-case]:visible').count(),0);
  await page.evaluate(()=>switchFixture('member'));
  assert.equal(await page.locator('[data-action=edit-case]:visible').count(),0);
  await page.evaluate(()=>switchFixture('admin'));
  await page.locator('[data-action=edit-case]:visible').click();
  await page.locator('dialog.case-editor[open]').waitFor();
  for(const width of [1120,390,320]){
    await page.setViewportSize({width,height:820});
    await shot('editor-'+width);
    const excess=await page.locator('dialog.case-editor').evaluate(el=>el.scrollWidth-el.clientWidth);
    if(excess>1)issues.push({key:'editor',width,excess});
  }
  const originalTitle=await page.locator('.case-hero h1').innerText();
  await page.locator('.case-editor [name=title]').fill('Unpublished title');
  await page.locator('[data-edit=preview]').click();
  await page.locator('.editor-preview-bar').waitFor();
  assert.equal(await page.locator('.case-hero h1').innerText(),'Unpublished title');
  await page.evaluate(()=>switchFixture('member'));
  assert.equal(await page.locator('.case-hero h1').innerText(),originalTitle);
  assert.equal(await page.locator('.editor-resume,.case-editor,.editor-preview-bar').count(),0);
  assert.equal(await page.locator('[data-action=edit-case]:visible').count(),0);
}

const exercise=async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const page=await b.newPage({viewport:{width:1120,height:820}});
 const errors=[],issues=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 page.setDefaultTimeout(5000);
 await page.route('**/*',serveLocal);
 if(target)fs.mkdirSync(target,{recursive:true});
 const shot=async label=>{if(target)await page.screenshot({path:path.join(target,label+'.png')})};
 const visit=async fragment=>{
   await page.goto(host+'#/'+fragment);
   await page.waitForFunction(route=>window.__court?.state.route===route,fragment.split(/[/?]/)[0]);
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(r))});
 };
 try{
   const context={page,visit,shot,issues};
   const paths=await collectionRoutes(page,visit);
   await checkLayouts(context,paths);
   await checkTheme(context);
   await checkDiscovery(context);
   await checkEditor(context);
   console.log('Checked',paths.length,'routes at',widths.length,'widths plus 200% CSS zoom,',issues.length,'layout failures.');
   if(target)fs.writeFileSync(path.join(target,'issues.json'),JSON.stringify(issues,null,2));
   if(issues.length)console.log(JSON.stringify(issues.slice(0,5)));
   assert.deepEqual(errors,[]);
   assert.equal(issues.length,0);
 }finally{await b.close()}
};
exercise().catch(e=>{console.error(e);process.exitCode=1});
