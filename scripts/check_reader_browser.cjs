/* Run against a local build. No remote account writes. */
const assert=require('node:assert/strict');
const base='http://127.0.0.1:4327/ninefold/';
async function checkReader(page,url=base,capture=async()=>{}){
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const loc=s=>page.locator(s).first();
 const action=(a,v)=>loc('[data-action="'+a+'"]'+(v?'[data-value="'+v+'"]':''));
 const go=async(id,doc,ready='.page-text')=>{
  await page.goto(new URL('#/reader/'+id+'?doc='+doc,url).href);
  await page.waitForFunction(()=>window.__court);
  await loc('[data-doc="'+doc+'"] '+ready).waitFor({timeout:20000});
  await page.evaluate(()=>document.fonts.ready);
 };
 const view=()=>action('reader-menu','view').click();
 const esc=()=>page.keyboard.press('Escape');
 async function fit(width,height){
  await page.setViewportSize({width,height});
  await page.waitForTimeout(100);
  const issues=await page.evaluate(()=>{
   const b=s=>document.querySelector(s).getBoundingClientRect();
   const failures=[];
   for(const sel of ['.reader-top','.reader-case','.reader-controls','.rail','.workspace','.work-main','.doc-scroll:not(.pdf-scroll)']){
    const el=document.querySelector(sel);
    if(!el)continue;
    const r=el.getBoundingClientRect();
    if(r.left<-.5||r.right>innerWidth+.5||el.scrollWidth>el.clientWidth+2)failures.push(sel+' overflow '+[r.left,r.right,el.scrollWidth,el.clientWidth]);
   }
   for(const el of document.querySelectorAll('.reader-controls button:enabled,.rail button:enabled')){
    const r=el.getBoundingClientRect();if(!r.width||r.top>b('.document-body').bottom||r.bottom>innerHeight)continue;
    const middle=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    if(!el.contains(middle))failures.push(el.textContent+' hit '+middle?.className);
    if(el.scrollWidth>el.clientWidth+2)failures.push(el.textContent+' label clipped');
   }
   if(b('.reader-top').bottom>b('.workspace').top+1||b('.doc-scroll').height<100)failures.push('Reader controls overlap document');
   return failures;
  });
  assert.deepEqual(issues,[],'Reader at '+width+'×'+height+' '+issues.join(', '));
 }
 await go('26A560','26A560-e0601b5a934c');
 for(const [w,h] of [[320,640],[390,844],[560,410],[760,960],[761,960],[768,1024],[844,390],[950,800],[951,800],[1120,840],[1440,900]]){
  await fit(w,h);if([320,390,844,1120].includes(w))await capture('reader-'+w);
 }
 const text=()=>page.locator('.page-text').allTextContents();
 const original=await text();
 const citation=loc('.page-text .citation');
 await citation.focus();await citation.press('Enter');
 const peek=loc('.peek[data-ref]');
 await peek.waitFor();await page.waitForFunction(()=>document.activeElement.closest('.peek'));
 await capture('reader-citation');
 await esc();
 assert(await citation.evaluate(el=>el===document.activeElement),'Return to the citing text');
 await view();
 await loc('[data-reader-pref=readerMeasure]').selectOption('narrow');
 await loc('[data-reader-pref=readerFont]').selectOption('sans');
 await loc('[data-reader-pref=readerSpacing]').selectOption('open');
 await loc('[data-reader-pref=readerTheme]').selectOption('dark');
 await loc('#text-size').press('End');
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('.page-text')).fontSize==='28px');
 assert.deepEqual(await text(),original);
 await capture('reader-settings');
 await esc();
 assert(await action('reader-menu','view').evaluate(el=>el===document.activeElement),'Restore focus on dismiss');
 await page.reload();
 await loc('.page-text').waitFor();
 assert.equal(await loc('.reader-shell').getAttribute('data-reader-theme'),'dark');
 assert.deepEqual(await text(),original);
 await page.keyboard.press('Control+f');
 const input=loc('#reader-find-bar input'),status=loc('#reader-find-bar output');
 await input.fill('Ruidosa');
 await page.waitForFunction(()=>document.querySelector('#reader-find-bar output').textContent.includes(' of '));
 await capture('reader-find-dark');
 if(await page.evaluate(()=>!!CSS.highlights)){
  assert.match(await page.evaluate(()=>[...CSS.highlights.get('reader-hit')][0].cloneContents().textContent),/Ruidosa/i);
 }
 await input.fill('nosuchword-000000');
 await page.waitForFunction(()=>document.querySelector('#reader-find-bar output').textContent==='No matches');
 await input.fill('the');
 await page.waitForFunction(()=>document.querySelector('#reader-find-bar output').textContent.startsWith('1 of '));
 await input.press('Enter');assert.match(await status.innerText(),/^2 of /);
 await input.press('Shift+Enter');assert.match(await status.innerText(),/^1 of /);
 await esc();assert(!await input.isVisible());
 assert.deepEqual(await text(),original);
 await view();
 await loc('[data-reader-pref=readerTheme]').selectOption('site');
 await loc('[data-reader-pref=readerFont]').selectOption('serif');
 await loc('[data-reader-pref=readerSpacing]').selectOption('normal');
 await loc('[data-reader-pref=readerMeasure]').selectOption('regular');
 await loc('#text-size').press('Home');
 for(let i=0;i<4;i++)await loc('#text-size').press('ArrowRight');
 if(await loc('.reader-fullscreen').isVisible()){
  await loc('.reader-fullscreen').click();
  await page.waitForFunction(()=>document.fullscreenElement);
  await view();await loc('.reader-fullscreen').click();
  await page.waitForFunction(()=>!document.fullscreenElement);
  await view();
 }
 const jump=loc('[data-page-input]');
 await jump.fill('3');await jump.press('Enter');
 await page.waitForFunction(()=>document.querySelector('.doc-scroll').scrollTop>80);
 await view();
 assert.match(await loc('[data-open-original]').getAttribute('href'),/^https:/);
 await action('format','pdf').click();
 await loc('.pdf-page[data-drawn] canvas').waitFor({timeout:20000});
 await capture('reader-pdf');
 await action('reader-find').click();await input.fill('Ruidosa');
 await page.waitForFunction(()=>document.querySelector('#reader-find-bar output').textContent.includes('p. '));
 await esc();
 await view();await action('format','reading').click();
 await loc('.page-text').waitFor();
 await fit(390,844);
 await action('tool','docs').click();await loc('.sidebar').waitFor();
 await capture('reader-files');
 await esc();assert.equal(await page.locator('.sidebar').count(),0);
 await go('24-440','24-440-55fd77b4c91b');
 const marker=loc('[data-action=footnote-preview][data-value$="|4"]');
 await marker.click();await loc('.footnote-dialog').waitFor();
 assert((await loc('.footnote-body').innerText()).length>100);
 await capture('reader-footnote');
 await loc('.footnote-dialog footer button').click();
 await page.waitForFunction(()=>document.activeElement.classList.contains('footnote-anchor'));
 await loc('.footnote-anchor').click();
 await loc('.footnote-dialog').waitFor();await esc();
 await page.waitForFunction(()=>!document.querySelector('.footnote-dialog'));
 await go('25-365','25-365-06668450ad03--5-626');
 await action('tool','contents').click();
 await loc('.sidebar').waitFor();await capture('reader-contents');
 await page.locator('.sidebar [data-action="heading-jump"]').last().click();
 await page.waitForFunction(()=>!document.querySelector('.sidebar')&&document.querySelector('.doc-scroll').scrollTop>100);
 await loc('.doc-scroll').focus();
 await page.evaluate(()=>{
  const t=document.querySelector('.page-text');
  t.scrollIntoView({block:'center'});const range=document.createRange();
  range.selectNodeContents(t);
  const walker=document.createTreeWalker(t,NodeFilter.SHOW_TEXT),first=walker.nextNode();
  range.setEnd(first,Math.min(16,first.length));
  const s=getSelection();s.removeAllRanges();s.addRange(range);
  document.dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowRight',shiftKey:true,bubbles:true}));
 });
 await loc('.selection-tools').waitFor();
 await capture('reader-selection');
 await page.keyboard.press('Tab');
 assert(await page.evaluate(()=>!!document.activeElement.closest('.selection-tools')));
 await page.keyboard.press('ArrowRight');
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.value),'blue');
 await esc();
 assert(await page.evaluate(()=>document.activeElement.classList.contains('doc-scroll')));
 await page.evaluate(()=>getSelection().removeAllRanges());
 await go('24-38','24-38-235a84ee0c58',':is(.pdf-page canvas,button)');
 if(!await loc('.pdf-scroll').count()){await view();await action('format','pdf').click()}
 await loc('.pdf-page[data-drawn] canvas').waitFor({timeout:20000});
 const ink=await loc('.pdf-page canvas').evaluate(canvas=>{
  const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  let dark=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]&&pixels[i]<150)dark++;
  return dark;
 });
 assert(ink>100,'The scanned page must be visible.');
 await capture('reader-scan');
 await view();assert.match(await loc('.reader-view').innerText(),/no searchable text/i);
 await esc();
 await go('25-840','25-840-argument-official-25-840','.speaker-turn');
 await fit(390,844);await capture('reader-transcript');
 await fit(1120,840);await capture('reader-transcript-wide');
 assert.deepEqual(errors,[]);
 console.log('Reader checks passed.');
}
module.exports=checkReader;
if(require.main===module)(async()=>{
 const {chromium}=require('playwright');
 const b=await chromium.launch(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{});
 try{await checkReader(await b.newPage(),process.argv[2]||base)}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
