// Exercise the local UI in Chrome without sending credentials or account writes.
const {chromium}=require('playwright');
const {randomBytes}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const dist=path.resolve(process.env.NINEFOLD_BUILD_DIR||path.join(root,'dist'));
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const fixture=read('scripts/fixtures/docket-firebase.js')+'\n'+
  read('src/firebase/client.js').replace(/^import .*$/gm,'')+`
  const getDocsFromServer=async()=>({docs:[]});
  const sendPasswordResetEmail=async()=>{window.resetRequested=true};
  const GoogleAuthProvider=class {};
  const signInWithPopup=async()=>{window.googleRequested=true;throw Object.assign(Error('Popup closed'),{code:'auth/popup-closed-by-user'})};
  const signInWithEmailAndPassword=async()=>{
    testing.signIn('A');
    for(const name of ['notes','saved','progress'])testing.deliver(name,[]);
    return {user:authMock.currentUser};
  };
  window.mock=testing;
  setTimeout(()=>{if(!window.delaySession && !authMock.currentUser && testing.session)testing.signIn(null)},0);`;
const output=process.env.DOCKET_EVIDENCE;
const origin='http://127.0.0.1:3199/ninefold/';
const run=async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:1120,height:820}});
  const page=await context.newPage();
  const errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,240))});
  const capture=async name=>{if(output){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,name+'.png')})}};
  const serve=route=>{
    const url=route.request().url();
    if(!url.startsWith(origin))return route.abort();
    const file=decodeURIComponent(new URL(url).pathname.slice('/ninefold/'.length))||'index.html';
    if(file==='vendor/firebase-client.js')return route.fulfill({body:fixture,contentType:'text/javascript'});
    const dest=path.resolve(dist,file);
    if(!dest.startsWith(dist+path.sep))return route.abort();
    if(!fs.existsSync(dest) && ['data/reader-assets/index.json','data/reader-assets/arguments.json'].includes(file) && !process.env.NINEFOLD_BUILD_DIR){
      return route.fulfill({body:'{}',contentType:'application/json'});
    }
    if(!fs.existsSync(dest)){console.error('Missing asset',file);return route.fulfill({status:404})}
    return route.fulfill({path:dest});
  };
  await page.context().route('**/*',serve);
  async function verifyColdReader(mode){
    const cold=await browser.newPage();
    const key='court-reader-v1:reading:guest',doc='24-1016-2e002e493d99';
    cold.setDefaultTimeout(10000);
    cold.on('pageerror',e=>errors.push(e.message));
    await cold.addInitScript(mode=>{
      window.delaySession=true;
      if(mode==='member-offline')localStorage.setItem('court-reader-v1:signed-in','yes');
    },mode);
    await cold.route('**/*',route=>{
      const path=new URL(route.request().url()).pathname;
      if(mode==='config-offline' && path.endsWith('firebase-config.json'))return route.abort();
      if(mode.endsWith('sdk-offline')||mode==='member-offline'){
        if(path.endsWith('vendor/firebase-client.js'))return route.abort();
      }
      return serve(route);
    });
    try{
      await cold.goto(origin+'#/reader/24-1016?doc='+doc);
      await cold.locator('.page-text').first().waitFor();
      const guest=()=>cold.evaluate(key=>JSON.parse(localStorage.getItem(key)||'{}'),key);
      if(mode==='delayed-member'||mode==='delayed-guest'){
        await cold.waitForFunction(()=>window.mock?.session);
        await cold.waitForTimeout(150);
        assert.deepEqual(await guest(),{},'auth still unknown');
        await cold.evaluate(member=>{
          window.mock.signIn(member?'slow':null);
          if(member)for(const name of ['notes','saved','progress'])window.mock.deliver(name,[]);
        },mode==='delayed-member');
      }
      if(mode==='delayed-member'){
        assert.ok(await cold.evaluate(doc=>window.__court.state.recents.includes(doc),doc));
        await cold.evaluate(()=>window.mock.signIn(null));
        await cold.goto(origin+'#/home');
        await cold.waitForFunction(()=>window.__court.state.route==='home');
        assert.deepEqual(await cold.evaluate(()=>window.__court.state.recents),[]);
        assert.equal(await cold.locator('.workspace-dock').count(),0);
      }
      if(mode==='delayed-member'||mode==='member-offline'){
        const stored=await guest();
        assert.deepEqual(stored.recents||[],[]);
        assert.deepEqual(stored.workspaces||{},{});
      }else{
        await cold.waitForFunction(([key,doc])=>JSON.parse(localStorage.getItem(key)||'{}').recents?.includes(doc),[key,doc]);
      }
    }finally{await cold.close()}
  }
  try{
    const ready=()=>page.waitForFunction(()=>window.__court && window.mock);
    await page.goto(origin+'#/library');
    await ready();
    assert.equal(await page.locator('link[href*="docket.css"]').count(),1);
    const action=a=>page.locator('[data-action="'+a+'"]:visible').first();
    await page.evaluate(()=>{
      window.mock.signIn('empty');
      for(const name of ['notes','saved','progress'])window.mock.deliver(name,[]);
    });
    await page.locator('#docket-panel').waitFor();
    assert.ok(!(await page.locator('.docket-page').innerText()).includes('Loading'),'empty account should not keep spinning');
    await page.evaluate(()=>window.mock.signIn(null));
    const hash=async value=>{await page.evaluate(v=>{location.hash=v},value);await page.waitForFunction(v=>window.__court.state.route===v.split('/')[1].split('?')[0],value)};
    await hash('#/case/24-1016');
    await action('save').click();
    await page.locator('.account-dialog').waitFor();
    await capture('sign-in');
    await page.locator('.account-google').click();
    await page.waitForFunction(()=>window.googleRequested);
    await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
    await page.locator('.account-reset').click();
    await page.waitForFunction(()=>window.resetRequested);
    await page.locator('.account-email input[type=password]').fill(randomBytes(24).toString('base64url'));
    await page.locator('.account-email button[type=submit]').click();
    await page.waitForFunction(()=>window.__court.state.saved.includes('24-1016'));
    await hash('#/library');
    await page.locator('summary').filter({hasText:'Alert settings'}).click();
    await page.locator('input[data-case-prefs][value=filing]').check();
    await capture('my-docket');
    const key='_alerts:24-1016:filing';
    await page.evaluate(key=>{
      const p=window.__court.state.positions[key];
      const baseline=p.baseline.slice(1);
      window.mock.deliver('saved',[{id:'24-1016',value:{caseId:'24-1016'}}]);
      window.mock.deliver('progress',[{id:key,value:{...p,baseline,savedAt:p.savedAt+1}}]);
    },key);
    await page.locator('[data-action=docket-section][data-value=alerts]').click();
    assert.equal(await page.locator('[data-action=read-alert]').count(),1);
    await capture('case-alerts');
    await action('read-alert').click();
    assert.equal(await page.locator('[data-action=read-alert]').count(),0);
    await hash('#/reader/24-1016?doc=24-1016-2e002e493d99');
    await page.locator('.page-text').first().waitFor();
    await page.evaluate(()=>{
      const node=[...document.querySelectorAll('.page-text')].find(e=>e.innerText.length>50);
      const walk=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);let first=walk.nextNode();
      while(first && first.length<35)first=walk.nextNode();
      const range=new Range();range.setStart(first,0);range.setEnd(first,Math.min(35,first.length));
      const s=window.getSelection();s.removeAllRanges();s.addRange(range);
      node.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));
    });
    await action('comment').click();
    const editor=page.locator('[data-note-edit]:visible').first();
    await editor.fill('An isolated comment');
    const status=page.locator('.note-editor .note-save-state');
    assert.equal(await status.innerText(),'Autosave on');
    await context.setOffline(true);
    await status.filter({hasText:'Offline'}).waitFor();
    await context.setOffline(false);
    await status.filter({hasText:'Autosave on'}).waitFor();
    await capture('passage-note');
    await action('delete-note').click();
    await action('undo-note').click();
    assert.equal(await page.evaluate(()=>window.__court.state.notes.length),1);
    await page.evaluate(()=>{const s=document.querySelector('.doc-scroll');s.scrollTop=1500});
    await page.waitForFunction(()=>Object.values(window.__court.state.positions).some(p=>p.scroll>1000));
    const y=await page.locator('.doc-scroll').evaluate(s=>s.scrollTop);
    await page.evaluate(()=>{
      const s=window.__court.state;
      window.mock.deliver('notes',s.notes.map(n=>({id:n.id,value:n})));
      window.mock.deliver('progress',[{id:s.active,value:{page:1,scroll:25,savedAt:Date.now()+1}}]);
    });
    assert.equal(await page.locator('.doc-scroll').evaluate(s=>s.scrollTop),y,'no jump on remote update');
    await hash('#/library');
    await page.locator('[data-action=docket-section][data-value=notes]').click();
    await page.locator('#docket-search').fill('isolated');
    assert.equal(await page.locator('.library-annotation').count(),1);
    const download=page.waitForEvent('download');
    await action('export').click();
    assert.equal((await download).suggestedFilename(),'decisum-notes.json');
    for(const width of [320,390,768,1120,1440]){
      await page.setViewportSize({width,height:820});
      assert.ok(await page.evaluate(()=>{
        const main=document.querySelector('.docket-page');
        return document.documentElement.scrollWidth<=innerWidth && main.scrollWidth<=main.clientWidth+2 && main.scrollHeight<=main.clientHeight+2;
      }),width+'px overflow');
      if(width===390)await capture('notes-mobile');
    }
    await action('goto-note').click();
    await page.locator('mark[data-annotation]').first().waitFor();
    await page.evaluate(()=>window.mock.signIn(null));
    assert.deepEqual(await page.evaluate(()=>window.__court.state.notes),[]);
    assert.ok(!await page.evaluate(()=>document.body.textContent.includes('An isolated comment')));
    await page.evaluate(()=>{window.mock.signIn('B');for(const n of ['notes','saved','progress'])window.mock.deliver(n,[])});
    assert.deepEqual(await page.evaluate(()=>window.__court.state.saved),[]);
    assert.ok(!await page.evaluate(()=>localStorage.getItem('court-reader-v1').includes('An isolated comment')));
    await page.evaluate(()=>window.mock.signIn(null));
    await page.setViewportSize({width:390,height:760});
    const reader='#/reader/24-1016?doc=24-1016-2e002e493d99';
    await hash(reader);
    await page.locator('.page-text').first().waitFor();
    await page.evaluate(async()=>{await document.fonts.ready;document.querySelector('.doc-scroll').scrollTop=2400});
    await page.waitForFunction(()=>Object.values(window.__court.state.positions).some(p=>p.scroll>2300));
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await page.reload();await ready();
    await page.locator('.page-text').first().waitFor();
    await page.waitForFunction(()=>document.querySelector('.doc-scroll').scrollTop>1500);
    const second=await page.context().newPage();
    try{
      second.setDefaultTimeout(8000);
      await second.setViewportSize({width:390,height:760});
      await second.goto(origin+reader);
      await second.waitForFunction(()=>document.querySelector('.doc-scroll')?.scrollTop>1500);
      await second.evaluate(()=>{document.querySelector('.doc-scroll').scrollTop=3600});
      await second.waitForFunction(()=>Object.values(window.__court.state.positions).some(p=>p.scroll>3500));
      await second.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
      await page.waitForFunction(()=>Object.values(JSON.parse(localStorage.getItem('court-reader-v1:reading:guest')).positions).some(p=>p.scroll>3500));
      assert.ok(await page.locator('.doc-scroll').evaluate(s=>s.scrollTop<3500),'active tab must not jump');
    }finally{await second.close()}
    assert.deepEqual(errors,[]);
    for(const mode of ['delayed-member','delayed-guest','config-offline','sdk-offline','member-offline'])await verifyColdReader(mode);
    assert.deepEqual(errors,[]);
    console.log('Cold reader isolation passed with delayed member, delayed guest, failed config, failed SDK and previously signed-in offline browser.');
    console.log('Chrome docket journey passed (Firebase substitute): empty account, sign-in, Google cancellation, password reset UI, follow, one simulated alert, read, note, delete/undo, no background jump, filter, export, jump, sign-out, account switch, guest reload and two tabs.');
  }catch(e){
    await capture('docket-failure');
    console.error(await page.evaluate(()=>[location.hash,document.body.innerText.slice(0,360)]));
    throw e;
  }finally{await browser.close()}
};
run().catch(e=>{console.error(e.stack);process.exitCode=1});
