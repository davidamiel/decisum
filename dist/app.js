import {normalizeCaseReference,selectAppendixPages,appendixPage as caseAppendixPage} from './case-records.js';
import {reconcileLibrary,newerPositions,readingHistory} from './account-sync.js';
import {alertTypes,setAlert,receipt,docketModel,anchorVerified,pinAnchors,locateQuote} from './docket.js';
import {renderDocket,filteredNotes,sections as docketSections} from './docket-view.js';
import {updatePlaybackView} from './playback-view.js';
import {searchDocument,showMatch,searchPages} from './reader-find.js';
import {ListeningTrack, newerProgress, mappedPosition, sameRecording, checkpointMs} from './listening-track.js';
import {sitting, exchangesFor, exchangeAt, turnTime, resolveSpeaker} from './argument-exchanges.js';
import {homeContent,renderHome,renderFeature,publicHeader} from './homepage.js';
import {applicationRelief,applicationEvents,applicationState,applicationOutcome,applicationActivity} from './emergency-docket.js';
import {cueAt,cueForSource,matchingCue,bufferedSpans,isBuffering} from './recorded-audio.js';
import {createContentPatch,applyContentPatch,validateContentPatch} from './content-patch.js';
import {createEditorSession} from './editor-session.js';
import {openReaderEditor} from './reader-editor.js';
import {renderReaderContent,readerOutline,numberedReading,numberedParagraph} from './reader-content.js';
import {figureParagraphIndex,readerFigureHTML,installReaderFigureHandlers} from './reader-figures.js';

import {openCaseEditor} from './case-editor.js';
import {compileDocument,validateContent,escapeMarkdown} from './content-model.js';
import {sentenceAtTime,timeAtSentenceOffset} from './transcript-timing.js';
import {briefContents} from './reader-contents.js';
import {preparedReading,preparedOutline,printedPageLabel} from './prepared-reading.js';
import {pdfSources,nativePDFURL,pdfPageRange,normalizePDFURL} from './pdf-source.js';
import {preparePDFLayout} from './pdf-layout.js';
import {citationsIn,passageAround,excerptOf,citedNames,shortCaseIn} from './reader-authorities.js';
let pdfjsLib,pdfLibrary;
function loadPDFLibrary(){
 return pdfLibrary??=Promise.all([
  import('./vendor/pdfjs/pdf.mjs'),
  new Promise((resolve,reject)=>{
   const style=document.createElement('link');style.rel='stylesheet';style.href='vendor/pdfjs/pdf_viewer.css';
   style.onload=resolve;style.onerror=()=>{style.remove();reject(new Error('PDF viewer styles could not load'))};document.head.append(style);
  })
 ]).then(([library])=>{pdfjsLib=library;library.GlobalWorkerOptions.workerSrc='./vendor/pdfjs/pdf.worker.mjs';return library}).catch(error=>{pdfLibrary=null;throw error});
}
const app=document.querySelector('#app'),overlays=document.querySelector('#overlays');
installReaderFigureHandlers(app);
const paths={book:'M10 13a5 5 0 0 0 7 .1l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7-.1l-3 3a5 5 0 0 0 7 7l1.7-1.7',back:'M15 5l-7 7 7 7 M8 12h13',arrow:'M9 5l7 7-7 7 M3 12h13',external:'M14 3h7v7 M21 3l-11 11 M10 3H4v17h17v-6',close:'M6 6l12 12 M18 6L6 18',plus:'M12 5v14 M5 12h14',file:'M14 2H5v20h14V7z M14 2v6h5 M8 12h8 M8 16h8',files:'M7 5h12v16H7z M4 17V2h12',list:'M8 6h13 M8 12h13 M8 18h13 M3 6h1 M3 12h1 M3 18h1',note:'M4 3h16v13l-5 5H4z M15 21v-5h5 M8 7h8 M8 11h6',info:'M12 8h.01 M12 11v6 M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20',view:'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',audio:'M3 14v-3a9 9 0 0 1 18 0v3 M3 12h4v8H3z M17 12h4v8h-4z',save:'M6 3h12v19l-6-4-6 4z',search:'M21 21l-6-6 M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16',split:'M3 4h18v16H3z M12 4v16',sidebar:'M3 4h18v16H3z M16 4v16',play:'M7 3l14 9-14 9z',pause:'M7 4v16 M17 4v16',trash:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',download:'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',check:'M4 12l5 5L20 6',float:'M3 9V3h12 M3 15v6h6 M9 9h12v12H9z',highlight:'M4 17L15 6l5 5-11 11H4z M15 6l2-2 5 5-2 2 M2 22h10',calendar:'M3 5h18v16H3z M7 2v6 M17 2v6 M3 10h18'};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[n]||paths.file}"/></svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>{try{const x=new URL(u,location.href);return ['http:','https:'].includes(x.protocol)?x.href:'#'}catch{return '#'}};
const button=(label,a,v='',cls='',extra='')=>`<button class="${cls}" data-action="${a}" data-value="${esc(v)}" ${extra}>${label}</button>`;
const external=(url,label='Source')=>`<a class="external" href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
const date=d=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—';
const shortdate=d=>d?new Date(String(d).slice(0,10)+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}):'—';
let account=null,appReady=false,applyingAccount=false;
const signedIn=()=>!!account?.user;
paths.minimize='M4 9h5V4 M9 9L3 3 M20 15h-5v5 M15 15l6 6';paths.chevron='m6 9 6 6 6-6';
paths.library='M4 3h4v18H4z M10 3h4v18h-4z M17 3l4 17-4 1-4-17';paths.account='M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 22v-3a8 8 0 0 1 16 0v3';
const STORAGE='court-reader-v1';
let persisted={};try{persisted=JSON.parse(localStorage.getItem(STORAGE)||'{}')}catch{}
const state={route:'home',caseId:null,workspaces:{},workspaceId:null,pageMarkers:false,marginNotes:true,profileTerm:'all',participation:'all',tabs:[],active:null,split:null,side:false,tool:'info',group:'All',query:'',sort:'name',docQuery:'',docGroup:'All',includeAdmin:false,tabCases:{},calendarLimit:14,refs:[],ref:null,notes:[],saved:[],recents:[],positions:{},textSize:17,focusedNote:null,month:'all',...persisted,notes:[],saved:[],recents:[],positions:{},audioProgress:{}};
let courtOrders={documents:[],terms:[]},catalog,cases=[],caseMap=new Map(),docs=new Map(),docCache=new Map(),docPending=new Map(),selection=null,toastTimer,renderGeneration=0,audioCase=null,sourceFailed=false;
let audio=new Audio(),documentAudio=new Audio(),track=null,listenerOpener=null;
function argumentURL(c){return c?.audio?.url||c?.officialAudioUrl||argumentAlignment[c?.id]?.sessions?.[0]?.audioUrl}
const recordingErrorMessage='The recording could not play. Check your connection and retry.';
const validGroups=['All','Certiorari','Merits','Amicus','Argument','Decision','Lower courts','Appendices','Other'];
let profiles={},opinionSections={},justiceQuotes={},justiceSignatures={},historyReady=false,restoringHistory=false;const quoteChoices=new Map();
const workspaceFields=['tabs','active','split','paneOrder','refs','ref','side','tool','docGroup','pdfDocs','tabCases'];
const readingKey=uid=>STORAGE+':reading:'+(uid?'user:'+encodeURIComponent(uid):'guest');
const activeOwner=()=>signedIn() && account.user.uid===accountUserId;
let livePositions={},switchingAccount=false;
let accountResolved=false;
const wasSignedInKey=STORAGE+':signed-in';
let lastReadingJSON='';
function readLocalLibrary(uid) {
  try {
    const saved=JSON.parse(localStorage.getItem(readingKey(uid)) || '{}');
    return {positions:saved?.positions||{},recents:Array.isArray(saved?.recents)?saved.recents:[],workspaces:saved?.workspaces||{}};
  } catch {return {positions:{},recents:[],workspaces:{}}}
}
function saveLocalReading() {
  const uid=accountUserId;
  const local=readLocalLibrary(uid);
  const positions=newerPositions(local.positions,newerPositions(livePositions,state.positions));
  const recents=readingHistory(state.recents,local.recents,positions);
  // Only read positions and workspace state belong in this checkpoint.
  // Never copy a quote, comment, email, or Firebase profile to public state.
  const json=JSON.stringify({positions,recents,workspaces:state.workspaces});
  if(lastReadingJSON!==json){localStorage.setItem(readingKey(uid),json);lastReadingJSON=json}
}
function persist(flush=false,removals){
  if(switchingAccount||!accountResolved)return;
  for(const [key,remote] of Object.entries(livePositions)){
    if([...app.querySelectorAll('.doc-scroll')].some(el=>positionKey(el)===key))continue;
    if((remote.savedAt||0)>(state.positions[key]?.savedAt||0))state.positions[key]=remote;
    delete livePositions[key];
  }
  if(activeOwner() && !applyingAccount)account.save(state,flush===true,removals);
  const {notes,saved,recents,positions,audioProgress,focusedNote,explicitTarget,...publicState}=state;
  for (const key of ['workspaceId','workspaces',...workspaceFields])delete publicState[key];
  try{
    localStorage.setItem(STORAGE,JSON.stringify(publicState));
    saveLocalReading();
  }catch{toast('Device storage is unavailable. Export your notes from My Docket.')}
}
function flushReading(){
  storePositions();
  saveWorkspace();
  persist(true);
}
window.addEventListener('pagehide',flushReading);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushReading()});
window.addEventListener('online',()=>{if(activeOwner())persist(true)});
window.addEventListener('storage',event=>{
  if(!event.newValue || event.key!==readingKey(accountUserId))return;
  const incoming=readLocalLibrary(accountUserId);
  const visible=new Set([...app.querySelectorAll('.doc-scroll')].map(positionKey));
  for(const [key,value] of Object.entries(incoming.positions)){
    if(!Number.isFinite(value?.savedAt)||value.savedAt<=(state.positions[key]?.savedAt||0))continue;
    if(visible.has(key))livePositions[key]=value;
    else state.positions[key]=value;
  }
  state.recents=readingHistory(state.recents,incoming.recents,state.positions);
  if(state.route==='library')refreshDocket();
  updateFollowControls();
});

function toast(t){clearTimeout(toastTimer);const box=document.querySelector('#toast');box.className='toast';box.textContent=t;toastTimer=setTimeout(()=>{box.className='';box.textContent=''},3500)}
function category(d){if(d.editorCategory)return d.category;if(!d.auxiliary&&/^(?:(?:Joint|Supplemental|Supplementary|Corrected)\s+)*(?:Appendix|Appendices)\b/i.test(d.title))return 'Appendices';return d.category||'Other'}
function getCase(){return caseMap.get(state.caseId)||cases[0]}
function ds(id){return docs.get(id)}
// A shared filing keeps the case it was opened from, but unrelated filings
// still switch to their own case. Use the effective collection so authored
// document removals and canonical transcript/legacy aliases are respected.
function documentCaseId(id,preferred){const d=ds(canonicalDocId(id)),c=caseMap.get(preferred);if(c&&(!caseMap.has(d?.caseId)||caseDocuments(c).some(entry=>canonicalDocId(entry.id)===canonicalDocId(id))))return c.id;return caseMap.has(d?.caseId)?d.caseId:null}
function contextCase(id){const preferred=state.route==='case'?state.caseId:state.tabCases[id]||state.workspaceId;return caseMap.get(documentCaseId(id,preferred))||getCase()}
function counts(){const filingDocs=[...new Map(cases.flatMap(c=>c.documents).map(d=>[d.id,d])).values()];return {cases:cases.length,docs:filingDocs.length,text:filingDocs.filter(d=>d.textPath).length,argued:cases.filter(c=>c.argued).length,decided:cases.filter(c=>c.decided).length}}
function status(c){return c.status||(c.decided?'Decided':c.argued?'Argued':'On docket')}
// Prepared text splits a printed page into many inline spans. Remember
// which one was visible and its source offset, not only the page number.
function capturePosition(el){
  if(el.dataset.nativePDF || el._pdfPreparing || switchingAccount || !el.isConnected)return;
  const spans=[...el.querySelectorAll('.source-page')],top=el.getBoundingClientRect().top;
  const node=spans.find(p=>p.getBoundingClientRect().bottom>top+1);
  if(!node)return;
  const page=node.dataset.page,r=node.getBoundingClientRect();
  const part=spans.filter(p=>p.dataset.page===page).indexOf(node);
  const ratio=Math.max(0,Math.min(1,(top-r.top)/Math.max(1,r.height)));
  const offset=displayMaps.get(node.querySelector('.page-text')?.dataset.mapKey)?.[0];
  return {scroll:el.scrollTop,page,part,ratio,...(Number.isFinite(offset)?{offset}:{})};
}
function checkpointReading(el){
  const key=positionKey(el),before=state.positions[key];
  if (!el.dataset.doc || el._restoring || el._restoreTop===el.scrollTop || !el._moved && !el.scrollTop) return;
  const pos=capturePosition(el);
  if (!pos || pos.scroll===before?.scroll && pos.page===before?.page && pos.part===before?.part)return;
  state.positions[key]={...pos,savedAt:Date.now()};
  delete livePositions[key];
}
function storePositions(){document.querySelectorAll('.doc-scroll').forEach(checkpointReading)}
function visiblePage(el){const r=el.getBoundingClientRect();return [...el.querySelectorAll('.source-page')].find(p=>p.getBoundingClientRect().bottom>r.top+60)?.dataset.page||'0'}
function restorePositions(target){
  (target?[target]:document.querySelectorAll('.doc-scroll')).forEach(el=>{
    const key=positionKey(el),pos=state.positions[key];
    if(!pos || el._pdfPreparing || el.dataset.nativePDF)return;
    const nodes=[...el.querySelectorAll('.source-page')].filter(n=>n.dataset.page===String(pos.page));
    const node=(Number.isFinite(pos.offset)&&nodes.find(n=>displayMaps.get(n.querySelector('.page-text')?.dataset.mapKey)?.[0]===pos.offset)) || nodes[pos.part] || nodes[0];
    const top=pos.scroll===0?0:node&&Number.isFinite(pos.ratio)?el.scrollTop+node.getBoundingClientRect().top-el.getBoundingClientRect().top+pos.ratio*node.getBoundingClientRect().height:pos.scroll||0;
    el.scrollTo({top,behavior:'instant'});
    el._restoring=true;el._restoreTop=el.scrollTop;
    requestAnimationFrame(()=>{el._restoring=false});
  })
}
function header(){
 const page=state.route==='profile'?state.profileType:state.route==='case'?(isApplication(getCase())?'applications':'cases'):state.route;
 const markup=publicHeader({page,user:signedIn()?(account.user.displayName||account.user.email||'Account'):'',badge:unreadBadge(),compact:state.route==='reader'});
 return markup+(state.route!=='reader'&&(audioCase||documentPlayback)?`<div id="global-playback">${playbackControls()}</div>`:'');
}
function personalLinks(){
 const recent=state.recents.map(ds).find(Boolean);
 const audio=Object.entries(state.audioProgress||{}).filter(([,p])=>!p.completed&&p.seconds>0&&(ds(p.docId)||caseMap.has(p.caseId))).sort((a,b)=>b[1].savedAt-a[1].savedAt)[0];
 const actions=[
  recent && button(icon('file')+'<span>Continue reading · '+esc(contextCase(recent.id)?.name||tabLabel(recent))+'</span>','open',recent.id),
  audio && button(icon('audio')+'<span>Resume at '+time(audio[1].seconds)+' · '+esc(caseMap.get(audio[1].caseId)?.name||ds(audio[1].docId)?.title||'Audio')+'</span>','resume-listener',audio[0]),
  state.notes.some(meaningfulNote)&&button(icon('note')+'Notes','open-notes'),
  state.saved.length&&button(icon('save')+'Following ('+state.saved.length+')','open-docket')
 ].filter(Boolean);
 return actions.length?'<nav aria-label="Pick up where you left off" class="continue-row">'+actions.join('')+'</nav>':'';
}
function toggleTheme(){
 const html=document.documentElement;
 const value=html.dataset.theme==='dark'?'light':'dark';
 html.dataset.theme=value;
 try{localStorage.setItem('decisum-theme',value)}catch{}
 document.querySelector('meta[name=theme-color]').content=value==='dark'?'#142333':'#FAF9F6';
 announceTheme();
}
function announceTheme(){
 const dark=document.documentElement.dataset.theme==='dark';
 for(const control of document.querySelectorAll('[data-action=change-theme]')){
  const label=dark?'Use light theme':'Use dark theme';
  control.title=label;control.setAttribute('aria-label',label);
  if(control.closest('nav'))control.textContent=label;
  else if(dark)control.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0"/></svg>';
  else control.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 14A9 9 0 0 1 10 3a9 9 0 1 0 10.8 11Z"/></svg>';
 }
}
function titleAndLandmarks(){
 const main=app.querySelector('main,.reader-shell');
 if(main){main.id='main-content';main.tabIndex=-1}
 const page=state.route==='home'?'U.S. Supreme Court':state.route==='reader'?tabLabel(ds(state.active)):state.route==='case'?getCase()?.name:main?.querySelector('h1')?.textContent?.trim();
 document.title=page?page+' · Decisum':'Decisum';
 announceTheme();
}
document.addEventListener('click',event=>{
 if(event.target.closest('[data-action="change-theme"]'))toggleTheme();
 if(event.target.closest('.skip-press')){event.preventDefault();app.querySelector('#main-content')?.focus()}
});


function caseLink(c){return button(esc(c.name),'case',c.id,'case-link')}
function metrics(){const n=counts();return `<div class="metrics"><div class="metric"><strong>${n.cases}</strong><span>Docketed matters</span></div><div class="metric"><strong>${n.docs.toLocaleString()}</strong><span>Indexed documents</span></div><div class="metric"><strong>${n.text.toLocaleString()}</strong><span>Reader documents</span></div><div class="metric"><strong>${n.argued}</strong><span>With argument dates</span></div></div>`}
function termPage(){return casesPage()}
const termSittings=[['October Sitting','2025-10-06','2025-10-15'],['November Sitting','2025-11-03','2025-11-12'],['December Sitting','2025-12-01','2025-12-10'],['January Sitting','2026-01-12','2026-01-21'],['February Sitting','2026-02-23','2026-03-04'],['March Sitting','2026-03-23','2026-04-01'],['April Sitting','2026-04-20','2026-04-29']].map(([name,start,end])=>({name,start,end,sourceUrl:'https://www.supremecourt.gov/oral_arguments/argument_audio/2025'}));
function termYears(emergency=false) {
  const years = cases.filter(c=>isApplication(c)===emergency).flatMap(c=>[Number(c.term),...Object.keys(c.priorTermOrders||{}).map(Number)]);
  return [...new Set(years.filter(y=>Number.isInteger(y)&&y>0))].sort((a,b)=>b-a);
}
function sittingForTerm(year){return Number(year)===Number(currentTerm.term)?(currentTerm.sittings||[]).map(s=>({...s,name:s.name.replace(/ Sitting$/,'')+' Sitting'})):termSittings}
function defaultSitting(year){const sessions=sittingForTerm(year),asOf=currentTerm.asOf||new Date().toISOString().slice(0,10);return (Number(year)===Number(currentTerm.term)?sessions.find(x=>asOf>=x.start&&asOf<=x.end)||sessions.find(x=>x.start>asOf)||sessions.at(-1):sessions[0])?.name||'Awaiting Scheduling'}
function openTerm(year,explicit=true){state.browseTerm=termYears().includes(Number(year))?Number(year):termYears()[0];state.termExplicit=explicit;state.termChooserOpen=false;state.sitting=defaultSitting(state.browseTerm);state.termView='sittings';state.query='';state.termArea='';state.argumentMonth='';route('cases')}
function termDropdown(year,emergency=false){return `<select id="term-dropdown" aria-label="October term">${(emergency?['all',...termYears(true)]:termYears()).map(key=>`<option value="${key}" ${String(key)===String(year)?'selected':''}>${key==='all'?'All terms':'October Term '+key}</option>`).join('')}</select>`}
function termChooser(year,emergency){const bench=termBenches[year]?.names||[];return `<section class="term-chooser ${state.courtExpanded?'court-expanded':''}" aria-label="Term and Court composition">${bench.length?`${button('Justices '+icon('chevron'),'court-toggle','','court-toggle',`aria-expanded="${!!state.courtExpanded}" aria-controls="chooser-bench"`)}<div class="chooser-bench" id="chooser-bench"><div class="archive-bench" aria-label="Justices of October Term ${year}">${bench.map(n=>button(`${portrait(n,'archive-portrait')}<span>${esc(n)}</span>`,'entity','justices|'+n,'bench-person')).join('')}</div></div>`:''}</section>`}

function setTermChooser(open,focus=false) {
  state.termChooserOpen=open;
  render();
  if(focus) app.querySelector(open?'#term-search':'.term-picker')?.focus({preventScroll:true});
}
function chooseTerm(value) {
  if(state.route==='applications') {
    state.applicationTerm=value==='all'?'all':Number(value);
    state.applicationOutcome='';state.applicationRelief='';
  } else {
    state.termView=value==='all'?'all':'sittings';
    state.termExplicit=value!=='all';
    if(state.termExplicit) state.browseTerm=Number(value);
    state.termArea='';
    state.argumentMonth='';
  }
  setTermChooser(state.route!=='applications'&&state.termView!=='all',false);
  if(state.route==='applications')app.querySelector('#term-dropdown')?.focus({preventScroll:true});
}
document.addEventListener('input',event=>{
  if(event.target.id!=='term-search') return;
  const panel=event.target.closest('.term-chooser'),query=event.target.value.trim().toLowerCase();
  for(const option of panel.querySelectorAll('[data-action="choose-term"]'))
    option.hidden=!option.textContent.toLowerCase().includes(query);
  panel.querySelector('.year-empty').hidden=!!panel.querySelector('.year-results button:not([hidden])');
});
document.addEventListener('keydown',event=>{
  if(!state.termChooserOpen||!event.target.closest('.term-picker,.term-chooser')) return;
  if(event.key==='Escape') {event.preventDefault();setTermChooser(false,true)}
  if(event.target.id==='term-search'&&['ArrowDown','Enter'].includes(event.key)) {
    const first=app.querySelector('.year-results button:not([hidden])');
    if(first) {event.preventDefault();if(event.key==='Enter') first.click();else first.focus()}
  }
});

function aboutPage() {
  const portraits = Object.values(profiles).filter(p=>p.portraitPath && p.portraitCredit);
  return `<main class="main about-page"><header class="collection-title"><h1>About Decisum</h1></header>
    <p class="about-intro">Read Supreme Court cases, compare briefs and opinions, and listen to oral arguments. Decisum is an independent reader for the Supreme Court of the United States.</p>
    <section><h2>Finding a case</h2>
      <p>The Court’s annual term begins in October. Browse a term by sitting, the group of days when the Court hears arguments, or search across the terms in this collection. Emergency applications and orders have their own indexes.</p>
      <div class="source-links"><a href="#/cases?view=all">Browse all cases</a><a href="#/orders">Court orders</a><a href="#/applications">Emergency applications</a></div>
    </section>
    <section><h2>Reading the record</h2><p>Briefs present arguments to the Court. Opinions explain the justices’ reasoning. A syllabus summarizes an opinion. Open the official docket for the Court’s complete record and check the source PDF for original formatting or revisions.</p>
      <p>Use Open listener to review a recording before playing it. Narration reads a document aloud and is separate from the Court’s argument recordings. Audio and synchronized speaker timings are available for selected materials.</p>
    </section>
    <section><h2>My Docket</h2><p>You can read and listen without an account. Sign in to follow cases, choose in-app alerts, save highlights and notes, and sync reading and listening progress. Guest positions stay on this browser when storage is available.</p>
    <div class="source-links"><a href="#/library">Open My Docket</a><a href="#/justices">Explore the justices</a></div></section>
    <section class="about-credits"><h2>Sources and credits</h2><p>${external(courtPhoto.sourceUrl,'U.S. Supreme Court exterior')} · ${esc(courtPhoto.creator)}, public domain.</p>
    <p>${external(collectionPhoto.sourceUrl,'U.S. Supreme Court courtroom')} · ${esc(collectionPhoto.credit)}.</p><h3>Portraits</h3><ul>${portraits.map(p=>`<li>${p.portraitSourceUrl||p.portraitUrl?external(p.portraitSourceUrl||p.portraitUrl,p.name):esc(p.name)} · ${p.portraitLicenseUrl?esc(p.portraitArtist||p.portraitCredit)+' · '+external(p.portraitLicenseUrl,p.portraitLicense||'License'):esc(p.portraitCredit)}${p.portraitNote?' · '+esc(p.portraitNote):''}</li>`).join('')}</ul>
    <p>Advocate biography pages show source photographs. Other advocate portraits use AI-generated ink illustrations adapted from the source photographs.</p><h3>Signatures</h3><ul>${Object.entries(justiceSignatures).map(([name,s])=>`<li>${external(s.sourceUrl,name)} · ${esc(s.license||s.sourceTitle)}</li>`).join('')}</ul>
    <h3>Authorities</h3><p>Precedent records draw on U.S. Reports in the ${external('https://www.loc.gov/collections/united-states-reports/','Library of Congress')} and the Court’s published opinions. Additional opinion texts come from Harvard Law School’s ${external('https://case.law/','Caselaw Access Project')}. Statutory text comes from the ${external('https://www.govinfo.gov/app/collection/uscode/2024','2024 edition of the United States Code')}. Federal rule references use the December 1, 2025 editions published by the Government Publishing Office. Each reference links to its source.</p>
    <h3>Oral arguments</h3><p>Argument recordings and transcripts come from the Supreme Court of the United States. Speaker timing for selected arguments comes from ${external('https://www.oyez.org/','Oyez')}.</p></section></main>`;
}

let featuredCaseIndex = 0;
function homepageContent(){return homeContent({cases,term:currentTerm,profiles,issues:caseIssues,areas:currentAreas,photo:courtPhoto})}
function featuredCaseCard(){return renderFeature(homepageContent().featured,featuredCaseIndex)}

function ordersNavigation(selected) {
  return `<nav class="orders-navigation" aria-label="Orders views"><a href="#/orders" ${selected==='orders'?'aria-current="page"':''}>Court orders</a><a href="#/applications" ${selected==='applications'?'aria-current="page"':''}>Emergency applications</a></nav>`;
}
function registerCourtOrders() {
  for(const term of courtOrders.terms||[]) {
    const id='orders-'+term,documents=courtOrders.documents.filter(d=>Number(d.term)===Number(term));
    caseMap.set(id,{id,name:'Court Orders · OT '+term,docket:'',term,collectionOnly:true,documents,advocates:[],amici:[],sourceUrl:'https://www.supremecourt.gov/orders/ordersofthecourt/'+String(term).slice(-2)});
    for(const d of documents)docs.set(d.id,{...d,title:d.title===d.kind?d.kind+' · '+date(d.date):d.title+' · '+date(d.date)});
  }
}
function courtOrdersPage() {
  const term=state.ordersTerm||currentTerm.term,query=(state.ordersQuery||'').trim().toLowerCase();
  const pool=[...courtOrders.documents,...(courtOrders.externalDocuments||[])].filter(d=>Number(d.term)===Number(term));
  const matches=pool.filter(d=>(!state.orderKind||d.kind===state.orderKind)&&[d.title,d.kind,d.searchText,...d.dockets].join(' ').toLowerCase().includes(query))
    .sort((a,b)=>(state.ordersSort==='oldest'?a.date.localeCompare(b.date):b.date.localeCompare(a.date))||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
  const row=d=>{const related=cases.filter(c=>d.dockets.includes(c.docket.replace(/^(\d{2}A)-/,'$1'))),individual=d.kind!=='Order List',name=individual?(d.title!==d.kind?d.title:related.map(c=>c.name).join('; ')||d.dockets.map(displayDocket).join(', ')):d.title;
    return `<article class="court-order"><div class="court-order-meta"><time datetime="${esc(d.date)}">${date(d.date)}</time>${d.kind==='Order List'?'':`<span>${esc(d.kind)}</span>`}</div>${d.externalOnly?external(d.sourceUrl,(name||d.kind)+' · Court PDF').replace('class="external"','class="court-order-title external"'):`<button class="court-order-title" data-action="orders-open" data-value="${esc(d.id)}">${esc(name||d.kind)}${icon('arrow')}</button>`}${related.length?`<details class="order-related"><summary>Cases with matching docket numbers</summary><ul>${related.map(c=>`<li><a href="#/case/${encodeURIComponent(c.id)}">${esc(c.name)}</a><small>No. ${esc(displayDocket(c.docket))}</small>${followButton(c)}</li>`).join('')}</ul></details>`:''}<div class="court-order-links">${d.externalOnly?'':external(d.sourceUrl,'Original PDF')}${d.circuitSourceUrl?external(d.circuitSourceUrl,'By circuit'):''}</div></article>`;};
  const body=courtOrders.error?`<div class="empty" role="status"><h2>Orders could not load</h2>${button('Retry','orders-retry','','outline')}</div>`:matches.length?`<div class="court-order-list">${matches.map(row).join('')}</div>`:`<div class="empty" role="status"><h2>No matching orders</h2>${button('Clear filters','orders-reset','','outline')}</div>`;
  return `<main class="main term-page emergency-page orders-page"><header class="collection-title"><h1>Orders</h1></header>${ordersNavigation('orders')}<div class="register-controls emergency-filters orders-filters"><label class="emergency-search"><span>Search</span><input id="orders-search" type="search" placeholder="Case, docket, or text" value="${esc(state.ordersQuery||'')}"></label><div class="emergency-filter"><label for="orders-term">Term</label><select id="orders-term">${(courtOrders.terms?.length?courtOrders.terms:[currentTerm.term]).map(t=>`<option value="${t}" ${Number(t)===Number(term)?'selected':''}>October Term ${t}</option>`).join('')}</select></div><div class="emergency-filter"><label for="order-kind">Type</label><select id="order-kind"><option value="">All orders</option>${[...new Set(pool.map(d=>d.kind))].sort().map(k=>`<option value="${esc(k)}" ${state.orderKind===k?'selected':''}>${esc(k)}</option>`).join('')}</select></div><div class="emergency-filter"><label for="orders-sort">Sort</label><select id="orders-sort"><option value="newest">Newest first</option><option value="oldest" ${state.ordersSort==='oldest'?'selected':''}>Oldest first</option></select></div></div><section class="register-scroll" aria-label="Court orders" tabindex="0"><p class="result-count" role="status">${matches.length} ${matches.length===1?'order':'orders'} · October Term ${esc(term)}</p>${body}</section></main>`;
}
function emergencyPage() {
  const scope=state.applicationTerm||currentTerm.term;
  const pool=cases.filter(isApplication).filter(c=>scope==='all'||Number(c.term)===Number(scope)||c.priorTermOrders?.[scope])
    .map(c=>c.priorTermOrders?.[scope]?{...c,...c.priorTermOrders[scope]}:c);
  const query=state.query.trim().toLowerCase();
  const matches=pool.filter(c=>(!state.applicationOutcome||applicationOutcome(c)===state.applicationOutcome)&&(!state.applicationRelief||applicationRelief(c)===state.applicationRelief)&&
    [c.name,c.fullName,c.docket,displayDocket(c.docket),applicationRelief(c),...caseAreas(c),caseIssues[c.id]?.text,c.officialSummary].filter(Boolean).join(' ').toLowerCase().includes(query))
    .sort(state.applicationSort==='name'?(a,b)=>a.name.localeCompare(b.name):(a,b)=>applicationActivity(b).localeCompare(applicationActivity(a))||a.name.localeCompare(b.name));
  const option=(value,label,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
  const matter=c=>{
    const events=applicationEvents(c),day=applicationActivity(c),latest=events.filter(e=>e.date===day).map(e=>e.text).join(' ');
    return `<article class="emergency-matter" data-matter="${esc(c.id)}">
      <div class="emergency-matter-heading"><div><p class="application-docket">No. ${esc(displayDocket(c.docket))} · ${esc(applicationRelief(c))}</p><h2><a href="#/case/${encodeURIComponent(c.id)}">${esc(c.name)}</a></h2>${caseAreas(c).length?`<p class="application-subject">${esc(caseAreas(c).join(' · '))}</p>`:''}</div><div class="matter-state"><span class="application-outcome ${applicationState(c)}">${esc(applicationOutcome(c))}</span>${followButton(c)}</div></div>
      ${day?`<div class="application-latest"><time datetime="${esc(day)}">${date(day)}</time>${latest?`<p>${esc(latest)}</p>`:''}</div>`:''}
      ${events.length?`<details class="emergency-history" data-matter="${esc(c.id)}" ${(state.applicationExpanded||[]).includes(c.id)?'open':''}><summary>Docket activity<span class="sr-only"> for ${esc(c.name)}, No. ${esc(displayDocket(c.docket))}</span></summary><ol>${events.map(e=>`<li><time datetime="${esc(e.date)}">${date(e.date)}</time><p>${esc(e.text)}</p></li>`).join('')}</ol></details>`:''}
    </article>`;
  };
  const body=matches.length?`<div class="emergency-matters">${matches.map(matter).join('')}</div>`:`<div class="empty" role="status"><h2>No matching applications</h2><p>Try another name, docket number, or filter.</p>${button('Clear filters','application-reset','','outline')}</div>`;
  return `<main class="main term-page emergency-page"><header class="collection-title"><h1>Orders</h1></header>${ordersNavigation('applications')}
    <div class="register-controls emergency-filters"><label class="emergency-search"><span>Search</span><input id="case-search" type="search" placeholder="Name, docket, or subject" value="${esc(state.query)}"></label>
      <div class="emergency-filter"><label for="term-dropdown">Term</label>${termDropdown(scope,true)}</div>
      <div class="emergency-filter"><label for="application-relief">Relief</label><select id="application-relief"><option value="">All relief</option>${[...new Set(pool.map(applicationRelief))].sort().map(v=>option(v,v,state.applicationRelief)).join('')}</select></div>
      <div class="emergency-filter"><label for="application-outcome">Outcome</label><select id="application-outcome"><option value="">All outcomes</option>${[...new Set(pool.map(applicationOutcome))].sort().map(v=>option(v,v,state.applicationOutcome)).join('')}</select></div>
      <div class="emergency-filter"><label for="application-sort">Sort</label><select id="application-sort">${option('activity','Latest activity',state.applicationSort||'activity')}${option('name','Case name',state.applicationSort)}</select></div>
    </div><section class="register-scroll" aria-label="Emergency applications" tabindex="0"><p class="result-count" role="status">${matches.length} ${matches.length===1?'application':'applications'}</p>${body}</section></main>`;
}

document.addEventListener('toggle',event=>{
  const details=event.target;
  if(!details.matches?.('.emergency-history')||!details.isConnected)return;
  const expanded=new Set(state.applicationExpanded||[]);
  if(details.open)expanded.add(details.dataset.matter);else expanded.delete(details.dataset.matter);
  state.applicationExpanded=[...expanded];persist();
},true);

function applicationTimeline(c) {
  return `<section class="matter-timeline" aria-label="Docket activity"><ol>${applicationEvents(c).map(e=>`<li><time datetime="${esc(e.date)}">${date(e.date)}</time><p>${esc(e.text)}</p></li>`).join('')}</ol>${external(c.sourceUrl,'Official docket')}</section>`;
}

function casesPage() {
  if(state.route==='orders')return courtOrdersPage();
  if(state.route==='applications')return emergencyPage();
  const allTerms = state.termView === 'all';
  const year = Number(state.browseTerm || currentTerm.term || catalog.term);
  const scope = allTerms ? 'all' : year;
  const sessions = sittingForTerm(year);
  const pool = cases.filter(c=>!isApplication(c) && (allTerms || Number(c.term)===year));
  const argDate = c => c.argued || c.scheduledArgument || '';
  const statusFor = c => c.status === 'Dismissed' ? 'Dismissed' : c.decided ? 'Decided' : c.argued ? 'Argued' : c.scheduledArgument ? 'Scheduled' : c.status || (c.granted?'Review granted':'');
  const areas = [...new Set(pool.flatMap(caseAreas))].sort();
  const months = [...new Set(pool.map(argDate).filter(Boolean).map(day=>day.slice(0,7)))].sort();
  const query = state.query.trim().toLowerCase();
  const matches = pool.filter(c => [c.name,...(c.aliases||[]),displayDocket(c.docket),c.docket].join(' ').toLowerCase().includes(query) &&
    (!state.termArea || caseAreas(c).includes(state.termArea)) && (!state.argumentMonth || argDate(c).startsWith(state.argumentMonth)));
  const options = (values, selected, text = v=>v) => values.map(v=>`<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(text(v))}</option>`).join('');
  const row = c => {
    const issue = caseIssues[c.id]?.text;
    const day=c.decided || argDate(c) || c.granted;
    return `<article class="register-line"><a class="case-register-row" href="#/case/${encodeURIComponent(c.id)}">
      <span class="register-entry"><span class="register-case-name">${esc(c.name)}</span>${issue?`<span class="register-issue">${esc(issue)}</span>`:''}</span>
      <span class="register-meta"><span class="register-docket">No. ${esc(displayDocket(c.docket))}${allTerms?' · October Term '+esc(c.term):''}</span>
      <span>${esc(statusFor(c))}${day?` · <time datetime="${esc(day)}">${date(day)}</time>`:''}</span></span></a>
      ${followButton(c)}</article>`;

  };
  const sortName = (a,b)=>a.name.localeCompare(b.name);
  let body = '';
  if (!allTerms) {
    const grouped = new Map([...sessions.map(s=>s.name), 'Awaiting scheduling','Other cases'].map(key=>[key,[]]));
    for (const c of matches) {
      const day = argDate(c);
      const group = sessions.find(s => day && day >= s.start && day <= s.end)?.name || (day||c.status==='Dismissed'||c.decided?'Other cases':'Awaiting scheduling');
      grouped.get(group).push(c);
    }
    for (const [title, entries] of grouped) {
      if (!entries.length) continue;
      entries.sort((a,b)=>argDate(a).localeCompare(argDate(b))||sortName(a,b));
      const session = sessions.find(s=>s.name===title);
      body += `<section class="register-sitting"><header><h2>${esc(title)}</h2>${session?`<small>${shortdate(session.start)} – ${date(session.end)}</small>`:''}</header><div class="case-register">${entries.map(row).join('')}</div></section>`;
    }
  } else if (matches.length) {
    matches.sort(sortName);
    body = `<div class="case-register">${matches.map(row).join('')}</div>`;
  }
  return `<main class="main term-page cases-index"><header class="collection-title"><h1>Cases</h1>
    <div class="browse-mode" role="group" aria-label="Browse cases">${button('By term','browse-mode','term',!allTerms?'active':'',`aria-pressed="${!allTerms}"`)}${button('All terms','browse-mode','all',allTerms?'active':'',`aria-pressed="${allTerms}"`)}</div>
    </header><div class="register-controls">
      <label class="case-find">Search ${allTerms?'all terms':'this term'}<input id="case-search" type="search" placeholder="Case name or docket number" value="${esc(state.query)}"></label>
      ${allTerms?'':`<label>Term${termDropdown(scope)}</label>`}
      ${areas.length?`<label>Area of law<select id="term-area"><option value="">All areas</option>${options(areas,state.termArea)}</select></label>`:''}
      ${allTerms?`<label>Argument month<select id="argument-month"><option value="">Any month</option>${options(months,state.argumentMonth,m=>new Date(m+'-15T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'}))}</select></label>`:''}
    </div>
    ${!allTerms?termChooser(scope,false):''}
    <div class="register-scroll"><p class="result-count" role="status">${matches.length} ${matches.length===1?'case':'cases'} · ${allTerms?'All terms':'October Term '+scope}</p>
    ${body||`<section class="empty"><h2>No matching cases</h2><p>Try a shorter name or docket number.${allTerms?'':' You can also check the other terms.'}</p>${!allTerms?button('Search all terms','broaden-cases','','outline'):''}${button('Clear filters','clear-term','','outline')}</section>`}</div></main>`;
}
function materialIntro(section){
  const text={Decision:'Opinions explain the Court’s decision and the views of individual justices.',Certiorari:'These filings ask the Court to hear a case or explain why it should decline review.',Merits:'The parties explain how they believe the Court should decide the case.',Amicus:'Individuals and organizations outside the case offer their views to the Court.',Appendices:'Supporting records and exhibits filed with the Court.'};
  return text[section]?`<p class="material-intro">${text[section]}</p>`:'';
}
function narrationStatus(d){return audioAvailable(d)?`<span class="narration-status">${icon('audio')} Narration available</span>`:''}
function docRow(d,showProfile=true){const amicus=category(d)==='Amicus',name=amicus?amiciName(d):(/per curiam/i.test(d.opinionType||'')?documentLabel(d):d.title).replace(/\s*VIDED\.?\s*$/i,'').replace(/\s+filed\.?$/i,''),profile=showProfile!==false&&amicus?amicusIdentity(name):null;return `<article class="docrow ${profile?'with-profile':''}"><button class="doc-main" data-action="open" data-value="${esc(d.id)}"><span class="doc-title">${esc(name)}</span><span class="read-label">Read ${icon('arrow')}</span>${narrationStatus(d)}<span class="meta">${d.date?(category(d)==='Decision'?'Issued ':'Filed ')+date(d.date):''}</span></button>${profile?button('View profile','entity','amici|'+profile,'amicus-profile'):''}</article>`}

function caseAreas(c) {
  return c.areas?.length ? c.areas : currentAreas[c.id]?.areas || [];
}

function materialGroup(d) {
  if(d.editorCategory)return d.category;
  if (d.opinionType === 'Syllabus') return 'Syllabus';
  const group = category(d);
  if (group === 'Amicus' && d.stage === 'Certiorari') return 'Certiorari';
  if (!d.auxiliary && /^petition for (?:a |an )?writ of certiorari/i.test(d.title)) return 'Certiorari';
  if (/^lower court (?:orders|opinion)/i.test(d.title)) return 'Lower courts';
  return group;
}

function caseTimeline(c) {
  const record = milestones[c.id] || {};
  const petition = c.documents.find(d => /^petition for (?:a |an )?writ of certiorari/i.test(d.title));
  const application = (c.proceedings || []).find(p => /^Application .*submitted to (?:the Chief )?Justice/i.test(p.description));
  const applicationOrders = new Set([
    ...Object.values(c.priorTermOrders||{}).map(o=>o.decided),
    ...[...c.documents,...(c.courtLinks||[])].filter(d=>d.type==='Order').map(d=>d.date),
    c.decided
  ].filter(Boolean));
  const events = isApplication(c)
    ? [['Application filed', c.applicationFiled || application?.date], ...[...applicationOrders].sort().map(day=>['Order issued',day])]
    : [[record.appealFiled?'Appeal filed':'Petition filed', record.petitionFiled || record.appealFiled || petition?.date], [record.grantLabel||'Review granted', record.granted || c.granted],
       [c.argued ? 'Argued' : 'Argument scheduled', c.argued || c.scheduledArgument],
       [c.status === 'Dismissed' ? 'Dismissed' : 'Decided', c.decided]];
  const dated = events.filter(([, day]) => day);
  if (!dated.length) return '';
  return `<section class="case-timeline" aria-label="Case timeline"><h2>Case timeline</h2><ol>${dated.map(([label, day]) =>
    `<li><span>${esc(label)}</span><time datetime="${esc(day)}">${date(day)}</time></li>`).join('')}</ol></section>`;
}

function caseRelationships(related,display){const consolidated=related.filter(id=>display.consolidation?.dockets?.includes(id)),other=related.filter(id=>!consolidated.includes(id));return `${consolidated.length?`<div class="companion-line">Consolidated with ${consolidated.map(id=>caseLink(caseMap.get(id))).join('')} ${external(display.consolidation.sourceUrl,'Consolidation order')}</div>`:''}${other.length?`<div class="companion-line">Related ${other.length===1?'Case':'Cases'} ${other.map(id=>caseLink(caseMap.get(id))).join('')}</div>`:''}`}

function casePage() {
  const c = getCase();if(c.collectionOnly)return courtOrdersPage();const emergency = isApplication(c), display = caseDisplay[c.id] || {};
  const all = caseDocuments(c).filter(d => !d.auxiliary || materialGroup(d) === 'Lower courts');
  const sections = emergency
    ? [['Decision','Orders & opinions'],['Application','Application & responses'],['Activity','Docket activity'],['Amicus','Amicus briefs'],['Lower courts','Lower court'],['Appendices','Appendix'],['Other','Other documents']]
    : [['Decision','Opinions'],['Argument','Oral argument'],['Certiorari','Petitions for review'],['Merits','Merits briefs'],['Amicus','Amicus briefs'],['Appendices','Appendix'],['Lower courts','Lower court'],['Other','Other documents']];
  const sectionDocs = key => all.filter(d => key === 'Application'
    ? ['Merits','Certiorari'].includes(materialGroup(d)) || (materialGroup(d) === 'Other' && /^(application|response|reply)/i.test(d.title))
    : materialGroup(d) === key);
  // Source-only filings must not enter the reader, annotation or playback indexes.
  const linkedDocs = id => (c.courtLinks || []).filter(d => d.category !== 'Argument' &&
    (id === 'Application' ? ['Merits','Certiorari'].includes(d.category) : d.category === id));
  const linkedMaterials = id => linkedDocs(id).map(d =>
    `<article class="docrow"><div class="doc-main">${external(d.url,d.label)}<span class="meta">${date(d.date)} · Court PDF</span></div></article>`
  ).join('');
  const available = sections.filter(([id]) => sectionDocs(id).length || linkedDocs(id).length || (id==='Activity'&&applicationEvents(c).length) || (id === 'Argument' && (c.audio?.url || c.officialAudioUrl)));
  const section = available.some(([id]) => id === state.caseSection) ? state.caseSection : available[0]?.[0];
  const material = sectionDocs(section);
  const syllabus = all.find(d => materialGroup(d) === 'Syllabus');
  const vote = verifiedVotes[c.id]?.label || c.decision?.vote;
  const subtitle = display.beneficiaryText || (emergency && applicationState(c)==='pending' && applicationRelief(c)!=='Other relief' ? 'Relief requested · '+applicationRelief(c) : '') || (!c.decided && c.granted && !c.argued && !c.scheduledArgument ? date(c.granted) : outcomeExplanation(c));
  const disposition=(emergency && applicationState(c)==='pending' ? 'Pending' : display.outcomeLabel || outcomeLabel(c)).split(/\s*\(opinion also for/i)[0];
  const decided = !!c.decided && !emergency && c.status!=='Dismissed';
  const holding = c.decision?.holding || c.officialSummary;
  const areas = caseAreas(c);
  const related = (c.relatedDockets || []).filter(id => caseMap.has(id));
  return `<main class="main case-page case-desktop"><header class="case-hero"><div class="breadcrumb">${button(emergency?'Emergency applications':'October Term '+c.term,emergency?'route':'browse-term',emergency?'applications':String(c.term))}<span class="breadcrumb-separator">/</span><span>No. ${esc(displayDocket(c.docket))}</span>${validCitation(c)?`<span class="case-cite">${esc(validCitation(c))}</span>`:''}</div>
    <div class="row between"><h1>${esc(c.name)}</h1>${followButton(c)}</div>${caseRelationships(related,display)}${signedIn()?button('Edit case','edit-case',c.id,'outline'):''}</header>
    <div class="case-canvas"><aside class="case-summary-scroll" data-case="${esc(c.id)}">
      <section class="outcome-card"><h2>${decided?'Decided':esc(disposition)}</h2><p class="outcome-subtitle">${decided&&disposition!=='Decided'?esc(disposition)+' · ':''}${esc(subtitle)}</p>
      ${holding?`<p class="holding">${esc(holding)}</p>`:''}
      ${votePortraits(c)}${vote||syllabus?`<div class="outcome-foot">${vote?`<span>Court vote <strong>${esc(vote)}</strong></span>`:''}${syllabus?button('Read syllabus','open',syllabus.id):''}</div>`:''}</section>
      ${!emergency && (c.question || display.questions?.length)?`<section class="question-card"><h2>Questions presented</h2>${caseQuestions(c)}</section>`:''}
      <section class="connections-card">${areas.length?`<h3>Areas of law</h3><div class="entity-links">${areas.map(a=>entityButton('areas',a)).join('')}</div>`:''}
      ${c.advocates?.length?`<h3>Advocates</h3>${c.advocates.map(a=>`<div class="advocate-link">${entityButton('advocates',a.name)}<span>${esc(advocateRole(a.role))}</span></div>`).join('')}`:''}
      ${c.courtBelow?`<h3>From the lower court</h3><p>${esc(c.courtBelow)}</p>`:''}

      <div class="source-links">${external(c.sourceUrl,'Official docket')}${display.latestPublicationUrl?external(display.latestPublicationUrl,display.reporterCitation+' (preliminary print)'):''}${c.audio?.url?external(c.audio.url,'Argument recording'):''}${(c.courtLinks||[]).filter(d=>d.type==='Audio').map(d=>external(d.url,d.label)).join('')}${c.questionSource?external(c.questionSource,'Questions presented (PDF)'):''}</div></section></aside>
      <div class="case-workbench">${caseTimeline(c)}
      ${available.length?`<section class="case-materials"><div class="material-top"><h2>Case materials</h2></div><nav class="document-sections" aria-label="Case materials" tabindex="0">${available.map(([id,title])=>button(title,'case-section',id,section===id?'active':'',`aria-pressed="${section===id}"`)).join('')}</nav>
      <div class="material-scroll">${!emergency?materialIntro(section):''}${section==='Activity'?applicationTimeline(c):section==='Decision'?opinionsView(c,material):section==='Argument'?argumentView(c,material):`<div class="document-shelf">${material.map(docRow).join('')}</div>`}${linkedMaterials(section)}</div></section>`:''}</div></div></main>`;
}


// Keep the narrow-screen reading and keyboard order meaningful, rather than
// stacking the complete desktop sidebar ahead of the documents.
function arrangeCaseCards() {
  const canvas = document.querySelector('.case-canvas');
  if (!canvas) return;
  const active = document.activeElement;
  const focusedCardControl = active && canvas.contains(active) && active.closest('.outcome-card, .question-card, .case-materials, .case-timeline, .connections-card') ? active : null;
  const summary = canvas.querySelector('.case-summary-scroll');
  const workbench = canvas.querySelector('.case-workbench');
  const narrow = window.matchMedia('(max-width: 860px)').matches;
  const groups = narrow
    ? [[canvas, ['outcome-card', 'case-timeline', 'case-materials', 'question-card', 'connections-card']]]
    : [[summary, ['outcome-card', 'question-card', 'connections-card']], [workbench, ['case-timeline', 'case-materials']]];
  for (const [parent, classes] of groups) {
    for (const name of classes) {
      const card = canvas.querySelector('.' + name);
      if (card && card.parentElement !== parent) parent.append(card);
    }
  }
  if (focusedCardControl?.isConnected && document.activeElement !== focusedCardControl) {
    focusedCardControl.focus({preventScroll: true});
  }
}
window.matchMedia('(max-width: 860px)').addEventListener('change', arrangeCaseCards);


let caseDisplay={},currentTerm={},currentTextIndex={},caseIssues={},courtPhoto={},collectionPhoto={};
let verifiedVotes={},milestones={},recordSupplement={},currentAreas={},termBenches={};
const splitParents = new Map();
function isApplication(c){return /\d{2}A-?\d+/i.test(c?.docket||'')}
function advocateRole(role){const r=String(role||'').trim();return !r?'':/^for\b/i.test(r)?r[0].toUpperCase()+r.slice(1):'For '+r.replace(/^on behalf of\s+/i,'').replace(/^the\s+/i,'the ')}
function validCitation(c){const value=caseDisplay[c.id]?.reporterCitation||c.citation||caseMap.get(c.sharedDecisionFrom)?.citation;return /^\d+\s+U\.?\s*S\.?\s+\d+$/.test(value||'')?value:''}
function outcomeLabel(c){if(c.result)return c.result[0].toUpperCase()+c.result.slice(1).toLowerCase();const h=c.decision?.holding||c.officialSummary||'';if(isApplication(c)&&/grants? .*application|application .*granted/i.test(h))return 'Application granted';if(isApplication(c)&&/denies|denied/i.test(h))return 'Application denied';return c.status==='Dismissed'?'Dismissed':c.decided?'Decided':c.argued?'Awaiting decision':c.scheduledArgument?'Argument scheduled':c.granted?'Review granted':'Pending'}
function outcomeExplanation(c){if(!c.argued&&!c.decided&&c.scheduledArgument)return date(c.scheduledArgument);if(!c.decided&&c.argued)return 'Argued '+date(c.argued);const r=(c.result||'').toLowerCase();if(r.includes('remand'))return 'Returned to the lower court for further proceedings';if(r.includes('affirm'))return 'The lower court’s judgment stands';if(r.includes('revers'))return 'The lower court’s judgment is reversed';if(r.includes('dismiss'))return 'The proceeding has been dismissed';return isApplication(c)?'':c.decided?'Judgment of the Court':'Before the U.S. Supreme Court'}
function caseQuestions(c){const q=caseDisplay[c.id]?.questions||[];if(q.length){const idx=Math.min(state.qpIndex||0,q.length-1),item=q[idx];return `${q.length>1?`<div class="qp-tabs">${q.map((x,i)=>button((x.label||x.partyRole)+(q.filter(y=>y.label===x.label).length>1&&x.partyName?' · '+x.partyName:''),'qp',String(i),i===idx?'active':'')).join('')}</div>`:''}<div class="qp-versions">${q.map((entry,i)=>`<div class="qp-text" ${i===idx?'':'inert aria-hidden="true"'}>${esc(entry.text)}</div>`).join('')}</div>`};return c.question?questionHTML(c.question):'<p class="small muted">The question is stated in the filed petition.</p>'}
function opinionJoiners(c,o){const names=[...(o.joinedBy||[])];if(o.joiningScope&&!/Court/i.test(o.type)){for(const n of justiceNames()){const surname=n.replace(', Jr.','').split(' ').at(-1);if(n!==o.author&&new RegExp('Justice '+surname+'\\b').test(o.sourceExcerpt||'')&&!names.includes(n))names.push(n)}}if(/unanimous/i.test(c.decision?.compositionText||'')&&/Court/i.test(o.type))return justiceNames().filter(n=>n!==o.author&&participation(c,n).length);return names}
function opinionCard(c,o,featured=false){const filed=ds(o.documentId),d=filed?.opinionType?filed:(opinionSections[c.id]||[]).find(d=>d.opinionAuthor===o.author&&d.opinionType===o.type)||filed,unsigned=/per curiam/i.test(o.author||o.type),title=d?.editorTitle?d.title:unsigned?'Opinion of the Court':titleCaseLabel(o.type);return `<article class="opinion-tile ${featured?'featured-opinion':''}" data-action="open" data-value="${esc(d?.id||'')}"><button class="opinion-open" data-action="open" data-value="${esc(d?.id||'')}"><span class="opinion-heading"><strong>${esc(title)}</strong><span class="opinion-byline">${!unsigned&&profiles[o.author]?portrait(o.author,'opinion-portrait'):''}<span>${unsigned?'Per Curiam':esc(o.author||'The Court')}</span></span></span>${narrationStatus(d)}<span class="opinion-open-indicator" aria-hidden="true">${icon('arrow')}</span></button>${opinionJoiners(c,o).length?`<div class="joined-line"><span>Joined by</span>${opinionJoiners(c,o).map(n=>`<span>${entityButton('justices',n)}${joiningNote(o,n)}</span>`).join('')}</div>`:''}</article>`}

function opinionsView(c,material){
 const sections=material.filter(d=>d.opinionType && d.opinionType!=='Syllabus');
 const ops=c.decision?.opinions||[];
 if(sections.length)return '<div class="opinion-presentation">'+sections.map((d,i)=>{
   const original=ops.find(o=>o.type===d.opinionType && o.author===d.opinionAuthor);
   return opinionCard(c,{...original,type:d.opinionType,author:d.opinionAuthor,documentId:d.id},i===0);
 }).join('')+material.filter(d=>!d.opinionType).map(docRow).join('')+'</div>';
 return '<div class="opinion-presentation">'+material.filter(d=>d.opinionType!=='Syllabus').map(docRow).join('')+'</div>';
}
function argumentView(c,material){const day=c.argued||c.scheduledArgument,advocates=(c.advocates||[]).filter(a=>a.name);return `<section class="argument-session" aria-label="Oral argument"><header class="argument-heading"><h3>Oral argument</h3>${day?`<p>${c.argued?'Argued':'Scheduled for'} <time datetime="${esc(day)}">${date(day)}</time></p>`:''}</header><div class="argument-actions">${argumentURL(c)?button(icon('audio')+'Open listener','listen',c.id,'primary')+button(icon('play')+'Play argument','play-argument',c.id,'outline'):'<span class="muted">Recording unavailable</span>'}${(c.courtLinks||[]).filter(link=>link.type==='Transcript').map(link=>external(link.url,'Official transcript')).join('')}${material.map(d=>button(icon('file')+(material.length>1?esc(documentLabel(d)):'Read transcript'),'open',d.id,'outline')).join('')}</div>${advocates.length?`<section class="argument-advocates" aria-label="Advocates"><h4>${c.argued?'Argued by':'Advocates'}</h4>${advocates.map(a=>`<article>${personImage(a.name,'directory-portrait')}<div>${entityButton('advocates',a.name)}${a.role?`<p>${esc(advocateRole(a.role))}</p>`:''}</div></article>`).join('')}</section>`:''}</section>`}
function siteFooter(){
 return state.route==='reader'?'':'<footer class="press-footer"><a href="#/home">Decisum</a><span>Independent Supreme Court archive</span><a href="#/about">About &amp; sources</a></footer>';
}
function hydrateSyllabi(){document.querySelectorAll('[data-syllabus]').forEach(el=>el.addEventListener('toggle',async()=>{if(!el.open||el.dataset.loaded)return;el.dataset.loaded='true';const id=el.dataset.syllabus,data=await ensureDoc(id),range=ds(id).sourceRange;if(data){const text=data.pages.map((p,i)=>{if(i<range.startPage||i>range.endPage)return '';return readingText(p.text,id,i,data,i===range.startPage?range.startOffset:0,i===range.endPage?range.endOffset:p.text.length).text}).filter(Boolean).join(' ');el.querySelector('.syllabus-content').textContent=text}}))}

function recentRow(id){const d=ds(id);if(!d)return '';const c=contextCase(id),w=state.workspaces[c?.id];return button(`<span class="recent-case-title">${esc(c?.name||d.caseId)}</span><span class="recent-document">${esc(tabLabel(d))}</span>`,w?.tabs?.length?'workspace':'open',w?.tabs?.length?c.id:id,'recent recent-case')}
function recentCases(){const seen=new Set();return state.recents.filter(id=>{const c=contextCase(id)?.id;if(!c||seen.has(c))return false;seen.add(c);return true})}
function displayDocket(d){return String(d).replace(/^(\d{2}[AO])(\d+)$/,'$1-$2')}

const defaultDocketView=()=>({section:'following',sort:'activity',filter:'all',query:'',expanded:new Set(),unreadOnly:false});
let docketView=defaultDocketView(),syncProblem='',pendingIntent=null,removedNotes=[];
function docketData(){
  return docketModel(state.saved.map(id=>caseMap.get(id)),state.positions,docketView.sort);
}
function docketContext(){
  return {state,view:docketView,button,icon,esc,ds,noteCard,meaningfulNote,contextCase,caseLink,followButton,date,time,displayDocket,tabLabel,caseMap};
}
function unreadBadge(){
  const count=activeOwner()?docketData().unread:0;
  return '<span class="docket-badge" data-unread'+(count?'':' hidden')+'>'+count+'<span class="sr-only"> unread</span></span>';
}
function followButton(c){
  if(!c || c.collectionOnly)return '';
  const follows=state.saved.includes(c.id);
  return button(icon(follows?'check':'save')+(follows?'Following':'Follow'),'save',c.id,'outline follow-case',
    `aria-pressed="${follows}" aria-label="${follows?'Unfollow':'Follow'} ${esc(c.name)}" title="${follows?'Unfollow case':'Follow in My Docket'}"`);
}
function libraryPage(){
  let body='';
  if(!activeOwner())body=`<p>Follow cases, choose alerts and pick up where you left off. Sign in to sync notes, reading and listening across devices.</p>${button('Sign in or create an account','account-signin','','outline')}`;
  else if(!account.ready)body=syncProblem?'':'<p role="status">Loading your cases and notes…</p>';
  else body=renderDocket(docketData(),docketContext());
  const feedback=syncProblem?`<div class="docket-status" role="alert">${esc(syncProblem)} ${button('Try again','retry-sync','','outline')}</div>`:'';
  return `<main class="main library-page docket-page">
    <header class="collection-title docket-heading"><h1 tabindex="-1">My Docket</h1>${activeOwner()?button('About saved data','library-storage'):''}</header>
    ${feedback}${activeOwner()&&!navigator.onLine?'<p role="status">Offline. Pending changes will sync when this device reconnects.</p>':''}${body}</main>`;
}
function refreshDocket(){
  if(state.route!=='library')return;
  const main=app.querySelector('.docket-page');
  if(!main)return;
  const focused=document.activeElement;
  const selector=focused?.id?'#'+CSS.escape(focused.id):focused?.dataset.action?`[data-action="${CSS.escape(focused.dataset.action)}"][data-value="${CSS.escape(focused.dataset.value||'')}"]`:
    focused?.dataset.casePrefs?`[data-case-prefs="${CSS.escape(focused.dataset.casePrefs)}"][value="${CSS.escape(focused.value)}"]`:null;
  const top=main.scrollTop;
  main.outerHTML=libraryPage();
  const next=app.querySelector('.docket-page');
  next.scrollTop=top;
  const restored=selector && next.querySelector(selector);
  if(restored){
    restored.focus({preventScroll:true});
    if(focused.id==='docket-search')restored.setSelectionRange(focused.selectionStart,focused.selectionEnd);
  }
}
function updateFollowControls(){
  for(const control of app.querySelectorAll('[data-action="save"]')){
    const c=caseMap.get(control.dataset.value);
    if(!c)continue;
    const follows=state.saved.includes(c.id);
    control.innerHTML=icon(follows?'check':'save')+(follows?'Following':'Follow');
    control.setAttribute('aria-pressed',String(follows));
    control.setAttribute('aria-label',(follows?'Unfollow ':'Follow ')+c.name);
    control.title=follows?'Unfollow case':'Follow in My Docket';
  }
  for(const badge of app.querySelectorAll('[data-unread]'))badge.outerHTML=unreadBadge();
}
function toggleFollow(id){
  const c=caseMap.get(id);
  if(!c || !activeOwner() || !account.ready)return;
  const following=state.saved.includes(id);
  state.saved=following?state.saved.filter(x=>x!==id):[id,...state.saved];
  if(following)for(const kind of Object.keys(alertTypes))setAlert(state.positions,c,kind,false);
  persist(true,following?{case:id}:undefined);updateFollowControls();refreshDocket();
  toast(following?'Removed from My Docket.':'Following in My Docket. Choose Alert settings there for updates.');
}
function markAlerts(id){
  const unread=docketData().alerts.filter(e=>!e.read && (!id||e.id===id));
  if(!activeOwner() || !unread.length)return;
  for(const e of unread)receipt(state.positions,e);
  persist(true);updateFollowControls();
}
function showDocketSection(section){
  docketView.section=section;
  if(state.route!=='library')route('library');
  else refreshDocket();
  (app.querySelector('#docket-panel')||app.querySelector('.docket-page h1'))?.focus({preventScroll:true});
}
document.addEventListener('toggle',e=>{
  const id=e.target.dataset?.alertCase;
  if(id && e.target.isConnected){if(e.target.open)docketView.expanded.add(id);else docketView.expanded.delete(id)}
},true);
document.addEventListener('click',e=>{
  const link=e.target.closest('[data-receipt]');
  if(link){markAlerts(link.dataset.receipt);setTimeout(refreshDocket,0);return}
  const b=e.target.closest('[data-action]');
  if(!b)return;
  const {action:a,value:v}=b.dataset;
  if(a==='docket-section' && Object.hasOwn(docketSections,v))showDocketSection(v);
  else if(a==='open-docket')showDocketSection('following');
  else if(a==='open-alerts')showDocketSection('alerts');
  else if(a==='open-recent')showDocketSection('recent');
  else if(a==='open-notes')showDocketSection('notes');
  else if(a==='read-alert'||a==='read-all'){
    markAlerts(a==='read-alert'?v:null);refreshDocket();
    (app.querySelector('[data-action="read-alert"]')||app.querySelector('#docket-panel'))?.focus({preventScroll:true});
  }
  else if(a==='retry-sync'){
    if(account?.ready){syncProblem='';account.retry?.();persist(true);refreshDocket()}
    else location.reload();
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='docket-search'){
    docketView.query=e.target.value;
    app.querySelector('#docket-notes').innerHTML=filteredNotes(docketContext());
  }
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='docket-filter'){docketView.filter=t.value;refreshDocket()}
  if(t.id==='docket-sort'){docketView.sort=t.value;refreshDocket()}
  if(t.id==='docket-unread'){docketView.unreadOnly=t.checked;refreshDocket()}
  if(t.dataset.casePrefs && activeOwner() && account.ready && state.saved.includes(t.dataset.casePrefs)){
    setAlert(state.positions,caseMap.get(t.dataset.casePrefs),t.value,t.checked);
    persist(true);updateFollowControls();refreshDocket();
    toast(t.checked?'New updates will appear in Alerts.':'Alerts turned off for this event.');
  }
});
for(const event of ['online','offline'])window.addEventListener(event,refreshDocket);
function sourcesPage(){const unavailable=cases.flatMap(c=>(c.unavailableFilings||[]).map(f=>({...f,caseId:c.id,caseName:c.name}))),years=[...new Set(cases.map(c=>c.term))].sort(),sources=[...(catalog.sources||[]),...(currentTerm.sources||[])],uniqueSources=[...new Map(sources.map(s=>[typeof s==='string'?s:s.url||s.sourceUrl,s])).values()];return `<main class="main"><div class="page-title"><span class="caps">Primary sources</span><h1>Sources & coverage</h1><p class="lede">Browse the available Supreme Court record for October Terms ${years.map(esc).join(' and ')}. The collection is updated from official dockets, but it is not a guarantee that every filing is present.</p>${metrics()}</div><div class="notice">Counts are by docket and indexed document. Consolidated matters may appear separately. Reader documents have extracted text; some scanned filings and fixed-layout forms open as the original PDF.</div><div class="source-list">${uniqueSources.map(s=>`<div class="source-card"><h3>${esc(typeof s==='string'?s:s.title||s.name||'Source')}</h3>${external(typeof s==='string'?s:s.url||s.sourceUrl,'Open source')}<p>${esc(typeof s==='string'?'':s.description||'')}</p></div>`).join('')}</div><div class="section-title"><h2>Known limits</h2></div><div class="source-card"><p>${unavailable.length?`${unavailable.length} filings are currently marked unavailable in the collection. These filings are omitted from document lists.`:'No filings are currently marked unavailable. This does not establish that every docket entry has been collected.'}</p><p>Administrative entries, alternate copies, and supporting attachments may not all be indexed. The official docket is the authoritative source for the complete record and recent updates.</p><p>Extracted text may contain errors, especially in scans, tables, and forms. Compare the original PDF when the wording or layout matters. Printed page labels may differ from source PDF page numbers.</p><p>Highlights and comments belong to the selected source text. Citation previews cover references resolved to material in this collection; other citations provide a source lookup.</p></div></main>`}
function meaningfulNote(n){return !!(n.quote?.trim()||n.comment?.trim()||n.anchors?.length||n.pdfRects?.length)}
function noteSaveLabel(){
  if(syncProblem)return 'Sync issue';
  if(!navigator.onLine)return 'Offline';
  return activeOwner()&&account.ready?'Autosave on':'Waiting for sync';
}
function updateNoteSaveLabels(){
  for(const el of document.querySelectorAll('.note-save-state'))el.textContent=noteSaveLabel();
}
window.addEventListener('offline',updateNoteSaveLabels);
window.addEventListener('online',updateNoteSaveLabels);
function noteCard(n,inLibrary=false){const d=ds(n.docId),c=contextCase(n.docId);if(!meaningfulNote(n)&&n.id!==state.focusedNote)return '';if(inLibrary)return `<article class="library-annotation"><button data-action="goto-note" data-value="${n.id}"><span class="annotation-context"><strong>${esc(c?.name||'Case')}</strong><small>${esc(tabLabel(d))}</small></span>${n.quote?`<blockquote>${esc(n.quote)}</blockquote>`:''}${n.comment?`<p>${esc(n.comment)}</p>`:''}<span class="annotation-open">Show passage ${icon('arrow')}</span></button></article>`;return `<article class="note-card ${n.color||'yellow'}" data-note-card="${n.id}"><div class="row between"><strong>${n.comment?'Comment':'Highlight'}</strong>${button(icon('trash'),'delete-note',n.id,'danger',`aria-label="Delete annotation"`)}</div>${n.quote?`<blockquote class="quote">${esc(n.quote)}</blockquote>`:''}<label class="note-comment-label">Comment<textarea data-note-edit="${n.id}" aria-label="Comment on selected passage" placeholder="Write a comment…">${esc(n.comment||'')}</textarea></label><div class="note-color-row"><span>Highlight color</span><div class="colors">${['yellow','blue','pink','mint'].map(col=>button('','note-color',n.id+':'+col,'swatch '+col+(n.color===col?' active':''),`aria-label="${col} highlight" aria-pressed="${n.color===col}"`)).join('')}</div></div><div class="note-footer"><span class="note-save-state" role="status">${noteSaveLabel()}</span>${button('Show passage','goto-note',n.id)}</div></article>`}
const tools=[['info','info','Case'],['document-info','file','Document info'],['docs','files','Documents'],['contents','list','Contents'],['notes','note','Notes'],['refs','book','Authorities']];
function sidebar(){const title=tools.find(t=>t[0]===state.tool)?.[2]||'Explorer';return `<aside class="sidebar"><div class="sidebar-head"><strong>${title}</strong>${button(icon('close'),'close-side','','',`aria-label="Close explorer"`)}</div><div class="sidebar-scroll">${sidebarContent()}</div></aside>`}

let readerTabObserver;
let readerReturnLocation = '';
const browsePositions = new Map();
function rememberBrowsePosition() {
  const main = app.querySelector('main[data-browse-key]');
  if (!main) return;
  const top = selector => main.querySelector(selector)?.scrollTop || 0;
  browsePositions.set(main.dataset.browseKey, {main:main.scrollTop, summary:top('.case-summary-scroll'),
    bench:top('.case-workbench'), materials:top('.material-scroll'), section:main.dataset.section});
}
function restoreBrowsePosition() {
  const main = app.querySelector('main');
  if (!main) return;
  const key = state.route==='case' ? 'case/'+state.caseId : locationKey();
  main.dataset.browseKey = key;
  main.dataset.section = state.caseSection || '';
  const position = browsePositions.get(key);
  if (!position) return;
  main.scrollTop = position.main;
  for (const [selector,top] of [['.case-summary-scroll',position.summary],['.case-workbench',position.bench],
    ['.material-scroll',position.section===main.dataset.section ? position.materials : 0]]) {
    const panel = main.querySelector(selector);
    if (panel) panel.scrollTop = top;
  }
}

// Opinion authors occupy a deliberate second line in the tab.
function readerTabLabel(doc) { return esc(tabLabel(doc)); }

function tabs(ids=state.tabs) {
  const items = ids.map(id => {
    const doc = ds(id);
    const title = esc(documentLabel(doc));
    return `<div class="tab ${state.active === id ? 'selected' : ''} ${state.split === id ? 'in-split' : ''}" draggable="true" data-tab-id="${esc(id)}">
      <button aria-pressed="${state.active === id}" aria-controls="reader-panes" data-action="activate" data-value="${esc(id)}" title="${title}" aria-label="${esc(tabLabel(doc))}">${readerTabLabel(doc)}</button>
      <button class="close" data-action="close-tab" data-value="${esc(id)}" aria-label="Close ${title}">${icon('close')}</button>
    </div>`;
  }).join('');
  return `<div class="tabbar" role="group" aria-label="Open documents">${items}<button hidden class="tab-overflow" data-action="all-tabs" aria-haspopup="dialog">All Tabs</button></div>`;
}

// Keep the active document visible, including when opening the explorer reduces the available width.
function fitReaderTabs(bar) {
  const tabs = [...bar.querySelectorAll('[data-tab-id]')];
  const menu = bar.querySelector('.tab-overflow');
  const style = getComputedStyle(bar), gap = parseFloat(style.columnGap) || 0;
  const room = bar.clientWidth - (parseFloat(style.paddingLeft)||0) - (parseFloat(style.paddingRight)||0);
  const minWidth = 164;
  menu.hidden = tabs.length * minWidth + Math.max(0,tabs.length-1)*gap <= room || tabs.length < 2;
  const available = menu.hidden ? tabs.length : Math.max(1, Math.floor((room - menu.offsetWidth) / (minWidth + gap)));
  const priority = [...new Set([state.active, state.split, ...tabs.map(t=>t.dataset.tabId)].filter(id=>tabs.some(t=>t.dataset.tabId===id)))];
  const visible = new Set(priority.slice(0, available));
  for (const tab of tabs) tab.hidden = !visible.has(tab.dataset.tabId);
}

function focusActiveTab(){
 const tab=[...app.querySelectorAll('.tab.selected > [data-action=activate]')].find(el=>el.getClientRects().length);
 (tab||app.querySelector('[data-action="tool"][data-value="docs"]'))?.focus({preventScroll:true});
}
document.addEventListener('keydown',event=>{
 const tab=event.target.closest?.('.tabbar .tab > [data-action=activate]');
 if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 const bar=tab.closest('.tabbar'),tabs=[...bar.querySelectorAll('.tab:not([hidden]) > [data-action=activate]')];
 const index=tabs.indexOf(tab),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
 event.preventDefault();tabs[next]?.click();
});
function bindReaderTabs(){bindReaderPreferences();readerTabObserver?.disconnect();const bars=[...app.querySelectorAll('.tabbar')];readerTabObserver=new ResizeObserver(entries=>entries.forEach(e=>{if(e.target.clientWidth)fitReaderTabs(e.target)}));for(const bar of bars){if(bar.clientWidth)fitReaderTabs(bar);readerTabObserver.observe(bar)}}

function showReaderTabList(trigger) {
  const list = state.tabs.map(id => button(
    esc(tabLabel(ds(id))), 'activate', id, 'listbutton',
    state.active === id ? 'aria-current="page"' : ''
  )).join('');
  const menu = mountMenu(trigger, list, 'reader-tab-list');
  if (!menu) return;
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Open documents');
  menu.querySelector('[aria-current]')?.focus();
}

// Each entry remembers its public parent. No user text or note content in history.
history.scrollRestoration='manual';
let explicitTarget=null;
function rememberReaderReturn(){
 if(state.route!=='reader')readerReturnLocation=location.hash||'#/home';
}
function minimizeReader(){
 const steps=history.state?.readerSteps;
 if(steps && steps<history.length && history.state?.returnTo===readerReturnLocation){
  storePositions();saveWorkspace();history.go(-steps);return;
 }
 const c=getCase();
 const dest=readerReturnLocation || (c?.collectionOnly?'#/orders':c?'#/case/'+encodeURIComponent(c.id):'#/cases');
 history.replaceState(null,'',dest);restoreRoute();
}
function savePageContext(event){
 if(!appReady || state.route==='reader')return;
 const el=event.target.closest('button,a,summary,input,select');
 if(!el)return;
 // Keep enough identity to restore a row after lists are rebuilt.
 const items=[...app.querySelectorAll('button,a,summary,input,select')];
 const i=items.indexOf(el);if(i<0)return;
 const focus={i,action:el.dataset.action,value:el.dataset.value,href:el.getAttribute('href'),id:el.id};
 history.replaceState({...history.state,y:window.scrollY,focus},'');
}
document.addEventListener('click',savePageContext,true);
document.addEventListener('click',e=>{
 if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 const anchor=e.target.closest('a[href^="#/reader/"]');
 if(!anchor || anchor.target || anchor.hasAttribute('data-receipt'))return;
 const q=new URLSearchParams(anchor.hash.split('?')[1]);
 if(!q.has('doc')||q.has('listen')||q.has('page')||q.has('split')||!docs.has(q.get('doc')))return;
 e.preventDefault();openDoc(q.get('doc'));
});
function applyExplicitTarget(id){
 const point=explicitTarget;
 if(!point||state.route!=='reader'||state.active!==id||point.id!==id)return;
 const pane=app.querySelector('.doc-scroll[data-doc="'+CSS.escape(id)+'"]');
 if(!pane||pane._pdfPreparing||!pane.querySelector('.source-page'))return;
 explicitTarget=null;
 if(!pane.querySelector('.source-page[data-page="'+point.page+'"]')){toast('This page is unavailable in this document.');return}
 if(point.offset!=null)jumpHeading(id,point.page,point.offset);
 else jumpPage(id,point.page);
}
function restoreRoute(){
 if(!appReady)return;
 storePositions();saveWorkspace();restoringHistory=true;
 const entry=history.state;
 try{readLocation();render()}finally{restoringHistory=false}
 if(state.route!=='reader'){
  window.scrollTo({top:entry?.y||0,behavior:'instant'});
  const f=entry?.focus;
  if(f){
   const items=[...app.querySelectorAll('button,a,summary,input,select')];
   const match=e=>e?.dataset.action===f.action && e?.dataset.value===f.value && e?.id===f.id && e?.getAttribute('href')===f.href;
   const control=match(items[f.i])?items[f.i]:items.find(match);
   control?.focus({preventScroll:true});
  }else app.querySelector('#main-content')?.focus({preventScroll:true});
 }
 if(entry?.search)showGlobalSearch(app.querySelector('.press [data-action=global-search]'),entry.search);
}


function readerPage(){
 const d=ds(state.active),c=contextCase(d?.id),name=c?.name||'Reading workspace';
 const caseTitle=c&&!c.collectionOnly?`<a href="#/case/${encodeURIComponent(c.id)}" aria-label="Open case · ${esc(name)}" title="${esc(name)}">${icon('back')}<span>${esc(name)}</span></a>`:esc(name);
 const rail=tools.map(([id,ic,label])=>{
  const active=state.side&&state.tool===id;
  const title=c?.collectionOnly&&id==='info'?'Orders':label;
  return button(icon(ic)+`<span>${esc(title)}</span>`,'tool',id,active?'active':'',`aria-label="${esc(title)}" aria-expanded="${active}"`);
 }).join('');
 const primary=state.split&&state.paneOrder?.includes(state.active)?state.paneOrder[0]:state.active;
 const secondary=state.paneOrder?.includes(state.split)?state.paneOrder[1]:state.split;
 return `<section class="reader-shell" aria-label="Document reader">
  <div class="reader-top"><div class="reader-heading"><div class="reader-case">${caseTitle}</div></div>
   <div class="reader-controls">
    <div id="reader-playback">${playbackControls()}</div>
    ${signedIn()&&!c?.collectionOnly?button('Edit','edit-case',state.caseId,'reader-edit-button'):''}
    ${button(icon('search')+'Find','reader-find','','','aria-expanded="false" aria-controls="reader-find-bar" '+(d?'':'disabled'))}
    ${button(icon('view')+'View','reader-menu','view','','aria-expanded="false"')}
    ${button(icon('minimize')+'<span>Exit</span>','workspace-minimize','','reader-minimize','aria-label="Exit reader and keep tabs"')}
   </div>
  </div>
  <form id="reader-find-bar" role="search" aria-label="Find in document" hidden>
   <input type="search" autocomplete="off" aria-label="Find in document" placeholder="Find in document">
   <output role="status"></output>
   <button type="button" data-find="-1" aria-label="Previous match">${icon('back')}</button>
   <button type="button" data-find="1" aria-label="Next match">${icon('arrow')}</button>
   <button type="button" data-find="0" aria-label="Close find">${icon('close')}</button>
  </form>
  <div class="workspace"><nav class="rail" aria-label="Reader tools">${rail}</nav>
   ${state.side?sidebar():''}
   <div class="work-main">${tabs()}<div class="panes ${state.split?'split':''}" id="reader-panes" role="region" aria-label="Document view">
    ${state.active?pane(primary,false):`<div class="reader-empty"><h2>Choose a document</h2>${button('Browse case documents','tool','docs','outline')}</div>`}
    ${state.split?pane(secondary,true):''}
   </div></div>
  </div></section>`;
}

function pane(id,second){const d=ds(id),data=docCache.get(id);if(!d)return '';const pdf=state.pdfDocs?.includes(id);return `<section class="pane ${state.active===id?'is-focused':''} ${second?'secondary-pane':''}" data-pane="${esc(id)}" role="region" aria-label="${state.active===id?'Active document: ':'Document: '}${esc(tabLabel(d))}">${state.split?`<div class="pane-tabs">${tabs(second?[id]:state.tabs.filter(t=>t!==(state.paneOrder?.[1]||state.split)))}</div>`:''}<div class="doc-scroll ${pdf?'pdf-scroll':''}" tabindex="0" role="region" aria-label="${esc(tabLabel(d))} text" data-doc="${esc(id)}">${pdf?'<div class="loading">Opening PDF…</div>':data||d.readerContent||!d.textPath&&!d.timedSession?documentHTML(id,data||{pages:[]}):'<div class="loading">Opening document…</div>'}</div><div class="drop-zone">Open Side by Side</div></section>`}


function time(s){return Math.floor((s||0)/60)+':'+String(Math.floor((s||0)%60)).padStart(2,'0')}
function rememberDocumentFormat(id,pdf){state.documentFormats={...state.documentFormats,[id]:pdf?'pdf':'reading'}}
function render(){
 saveListeningProgress(true);
 const focusedAudio=document.activeElement?.closest('.audio-player')?document.activeElement:null;const audioFocus=focusedAudio?.dataset.action?'[data-action="'+CSS.escape(focusedAudio.dataset.action)+'"]':focusedAudio?.matches('input,select')?'.'+focusedAudio.classList[0]:null;
 const focusedTab=state.route==='reader'&&document.activeElement?.matches('.tabbar .tab > [data-action=activate]')?document.activeElement.dataset.value:null;
 document.body.dataset.signedIn=String(signedIn());
 if(state.active===state.split)state.split=null;
 if(state.split&&(!state.paneOrder||!state.paneOrder.includes(state.active)||!state.paneOrder.includes(state.split)))state.paneOrder=[state.active,state.split];
 rememberBrowsePosition();storePositions();saveWorkspace();renderGeneration++;clearTransient();if(['view','audio'].includes(state.tool))state.tool='info';if(state.route==='term')state.route='cases';
 document.body.classList.toggle('reader-mode',state.route==='reader'); document.body.dataset.page=state.route;
 const content=state.route==='home'?homePage():state.route==='about'?aboutPage():state.route==='reader'?readerPage():state.route==='case'?casePage():state.route==='library'?libraryPage():state.route==='sources'?sourcesPage():['areas','justices','advocates','amici','profile'].includes(state.route)?peoplePage():casesPage();
 app.innerHTML=header()+content+siteFooter()+workspaceDock();titleAndLandmarks();arrangeCaseCards();lastSpokenKey=null;hydrateSyllabi();bindReaderTabs();restoreBrowsePosition();if(state.route==='reader'&&state.side&&state.tool==='refs'){refreshSidebar();hydrateReference(state.refs.find(r=>r.key===state.ref))}

 sizeListener();restorePositions();bindScroll();scheduleMargins();if(audioCase&&!documentPlayback)updateTranscript();if(state.route==='reader'){loadExtendedAuthorities();for(const id of [state.active,state.split].filter(Boolean)){ensureDoc(id).then(()=>{applyExplicitTarget(id);for(const voice of ['female','male'])void loadRecordingCues(id,voice).catch(()=>{})});if(state.pdfDocs?.includes(id))renderPDF(id).then(()=>applyExplicitTarget(id))}}if(documentPlayback)updateDocumentHighlight();if(focusedTab&&focusedTab===state.active)focusActiveTab();if(audioFocus)document.querySelector('.audio-player '+(focusedAudio.closest('.audio-options')?'.audio-options ':'')+audioFocus)?.focus({preventScroll:true});persist();syncLocation();
}
function bindScroll(){
  if(state.route==='reader' && state.active && !state.recents.includes(state.active))
    state.recents=[state.active,...state.recents].slice(0,100);
  document.querySelectorAll('.doc-scroll').forEach(el=>el.addEventListener('scroll',()=>{
    if(el.dataset.nativePDF||!el.isConnected)return;
    if(el._restoreTop!==el.scrollTop){
      delete el._restoreTop;
      el._restoring=false;el._moved=true;
      checkpointReading(el);
      clearTimeout(el._save);
      el._save=setTimeout(()=>{if(el.isConnected)persist()},400)
    }
    clearPeek();
    if(readerMenuTrigger&&el.contains(readerMenuTrigger))closeReaderMenu();
    positionSelection();
    const input=app.querySelector(`[data-page-input="${CSS.escape(el.dataset.doc)}"]`);
    if(input&&document.activeElement!==input)input.value=Number(visiblePage(el))+1;
  },{passive:true}))
}
async function sourceJSON(path) {
 const packed=document.documentElement.dataset.packedText==='true' &&
   (/^data\/(?:docs|current-docs|statutes|reader-assets|prepared-text)\/.+\.json$/.test(path) || ['data/reading-layout.json','data/catalog.json','data/current-term.json','data/argument-alignment.json','data/reader-structure.json','data/brief-precedent-summaries.json','data/precedent-index.json','data/statute-index.json','data/cited-opinions.json','data/rules-index.json'].includes(path));
 const response=await fetchContent(packed?path+'.gz':path);
 if(!response.ok) throw Error('Source request '+response.status);
 if(!packed) return response.json();
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes[0]===31 && bytes[1]===139) {
   return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 }
 return JSON.parse(new TextDecoder().decode(bytes));
}
const readerAssetRequests=new Map();
function readerAssetKeys(id){const d=ds(id);return [...new Set([textSourceId(id),d?.independentText?id:d?.parentDocumentId||id,d?.textPath?.split('/').at(-1)?.replace('.json','')].filter(Boolean))]}
function readerAssetPaths(id){return [...new Set([...readerAssetKeys(id).map(key=>readerAssetsIndex[key]),ds(id)?.timedSession?.turnsPath].filter(Boolean))]}
function fetchReaderAsset(path){
 if(!readerAssetRequests.has(path))readerAssetRequests.set(path,sourceJSON(path).catch(error=>{readerAssetRequests.delete(path);throw error}));
 return readerAssetRequests.get(path);
}
async function ensureReaderAssets(id){
 const d=ds(id);if(!d||d.editorContent)return;
 await Promise.all(readerAssetKeys(id).map(async key=>{
  const path=readerAssetsIndex[key];if(!path)return;
  const value=await fetchReaderAsset(path);
  if(value.layout)readingLayout[key]=value.layout;
  if(value.structure)readerStructure[key]=value.structure;
 }));
 if(d.timedSession?.turnsPath&&!d.timedSession.turns)d.timedSession.turns=await fetchReaderAsset(d.timedSession.turnsPath);
}
async function ensureDoc(id){
 const d=ds(id);if(d?.editorContent){if(!docCache.get(id)?.edited||docCache.get(id)?.revision!==d.editorContent.revision)docCache.set(id,compileDocument(d.editorContent));return docCache.get(id)}if(docCache.has(id)&&(!preparedDocument(id)||preparedTextCache.has(preparedDocument(id).textPath)))return docCache.get(id);if(!d?.textPath&&!d?.timedSession)return;if(docPending.has(id))return docPending.get(id);
 const p=Promise.resolve().then(async()=>{try{
 await Promise.all([ensureReaderAssets(id),ensurePreparedReader(id)]);
 let data;if(d.timedSession){data={pages:d.timedSession.turns.map((t,i)=>({number:i+1,text:t.text}))}}else if(d.referenceSummary && d.textPath==='inline'){const entry=d.referenceSummary;data={pages:[{number:1,text:await authorityBody(entry)}]}}else if(d.parentDocumentId && !d.independentText)data=await ensureDoc(d.parentDocumentId);else{let path=d.textPath.replace(/^\.\//,'');if(!path.startsWith('data/'))path='data/'+path;data=await sourceJSON(path);if(!Array.isArray(data.pages))throw Error('No pages');data.pages=data.pages.map((p,i)=>typeof p==='string'?{number:i+1,text:p}:{...p,text:String(p.text||'')})}if(!data)throw Error('Document not loaded');if(ds(id)!==d){if(docPending.get(id)===p)docPending.delete(id);return ensureDoc(id);}docCache.set(id,data);
 if(state.route==='reader'){const target=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(id)}"]`);if(target&&!state.pdfDocs?.includes(id)){target.innerHTML=documentHTML(id,data);restorePositions();scheduleMargins()}if(state.side&&['contents','refs'].includes(state.tool))refreshSidebar();if(d.timedSession&&audioCase===d.caseId)updateTranscript()}
 return data;
 }catch(e){if(ds(id)!==d){if(docPending.get(id)===p)docPending.delete(id);return ensureDoc(id);}const target=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(id)}"]`);if(target)target.innerHTML=`<div class="reader-empty"><h2>Unable to open text</h2>${button('Try Again','retry-document',id,'outline')}${d.pdfPath?button('Open PDF','pdf-toggle',id,'outline'):filedPDF(d)?button('Open PDF','pdf-toggle',id,'outline'):d.sourceUrl?external(d.sourceUrl,'Open Source'):''}</div>`;console.warn('Document load failed',id,e.message);return null}finally{if(docPending.get(id)===p)docPending.delete(id)}});docPending.set(id,p);return p;
}
function hasSourceText(data,range){return (data?.pages||[]).some((p,i)=>{if(range&&(i<range.startPage||i>range.endPage))return false;const start=range&&i===range.startPage?range.startOffset:0,end=range&&i===range.endPage?range.endOffset:p.text.length;return !!p.text.slice(start,end).trim()})}
function pageJoin(previous,current,begins){const citationContinuation=/[,–-]\s*$/.test(previous)&&/^(?:n\.\s*\d|\d+(?:[–-]\d+)?(?:\s*\(\d{4}\)|[,;]))/.test(current);return previous?(begins&&!citationContinuation?'\n\n':' '):''}
function documentHTML(id,data){const d=ds(id);if(preparedDocument(id))return preparedDocumentHTML(id,data);if(d?.readerContent){const content=d.readerContent;delete d.readerContent;let original;try{original=documentHTML(id,data);}finally{d.readerContent=content;}const template=document.createElement('template');template.innerHTML=original;let article=template.content.querySelector('.document-body');if(!article){article=document.createElement('article');article.className='document-body '+(state.pageMarkers?'show-page-markers ':'')+(state.marginNotes?'show-margin-notes':'');article.dataset.document=id;const header=document.createElement('header');header.className='document-title';const heading=document.createElement('h1');heading.textContent=documentLabel(d);header.append(heading);article.append(header);}const title=article.querySelector('.document-title')?.outerHTML||'';article.innerHTML=title+renderReaderContent(content)+'<aside class="document-margin" aria-label="Notes and references"></aside>';for(const [key,ref]of refsIndex)if(ref.fromDoc===id)refsIndex.delete(key);for(const ref of content.references)refsIndex.set(ref.key,ref);article.querySelectorAll('.page-text').forEach((span,index)=>{span.dataset.page=String(index);const key=id+':reader:'+index;span.dataset.mapKey=key;displayMaps.set(key,Array.from({length:span.textContent.length},(_,i)=>i));const matches=state.notes.filter(n=>noteMatches(n,id)).flatMap(n=>(n.anchors||[]).filter(a=>Number(a.page)===index).map(a=>({...a,n}))).sort((a,b)=>b.start-a.start);for(const a of matches){const range=textRange(span,a.start,a.end);if(!range)continue;const mark=document.createElement('mark');mark.className='annotation '+(['yellow','blue','pink','mint'].includes(a.n.color)?a.n.color:'yellow')+(a.n.comment?' has-comment':'');mark.dataset.annotation=a.n.id;mark.append(range.extractContents());range.insertNode(mark);}});return article.outerHTML;}if(!hasSourceText(data,d.sourceRange))return `<div class="reader-empty"><h2>Reading text unavailable</h2><p>This document has no extracted text in this section. Open the original PDF to read it.</p>${d.pdfPath||filedPDF(d)?button('Open PDF','pdf-toggle',id,'outline'):d.sourceUrl?external(d.sourceUrl,'Open Source'):''}</div>`;if(d.timedSession)return transcriptHTML(id,data);if(category(d)==='Argument'&&!d.editorContent)return untimedTranscriptHTML(id,data);const range=d.sourceRange;let previous='';return `<article class="document-body ${state.pageMarkers?'show-page-markers':''} ${state.marginNotes?'show-margin-notes':''}" data-document="${esc(id)}"><header class="document-title"><h1>${esc(documentLabel(d))}</h1>${d.opinionAuthor&&!documentLabel(d).toLowerCase().includes(d.opinionAuthor.toLowerCase())?`<p>${esc(/^per curiam$/i.test(d.opinionAuthor)?'Per Curiam':d.opinionAuthor)}</p>`:''}${d.referenceSummary?`<p>${esc([d.citation,d.referenceSummary.year,d.referenceSummary.edition,d.referenceSummary.excerptLabel].filter(Boolean).join(' · '))} ${external(d.sourceUrl,d.referenceSummary.kind==='case'?'Case Source':'Official Text')}</p>`:''}</header>${data.pages.map((p,i)=>{if(range&&(i<range.startPage||i>range.endPage||(i===range.endPage&&!range.endOffset)))return '';const start=range&&i===range.startPage?range.startOffset:0,end=range&&i===range.endPage?range.endOffset:p.text.length;const text=readingText(p.text,id,i,data,start,end);if(!text.text.trim())return '';const layout=layoutPage(id,i),begins=layout?.paragraphStarts?.some(n=>n>=start&&n<=text.map[0]+2);const gap=pageJoin(previous,text.text,begins),reading=!d.editorContent?numberedReading(text.text,text.map,readingCitationRanges(text.text,id,i,text.map),previous):null;previous=reading?.text||text.text;return `${gap}<span class="source-page" data-page="${i}"><span class="page-marker" data-marker-page="${i}" aria-hidden="true">${esc(printedPageLabel(p,i))}</span><span class="page-text" data-text-doc="${esc(id)}" data-page="${i}">${renderText(text.text,id,i,text.map,id+':'+i,[],reading)}</span></span>`}).join('')}${footnotesHTML(id,data)}<aside class="document-margin" aria-label="Notes and references"></aside></article>`}

const refsIndex=new Map(), authoritiesByCitation=new Map(), referenceDocs=new Map(), caseByCitation=new Map();
let authorityLoad;
const statuteTitles=new Map();
async function authorityBody(entry) {
  if(!entry.bodyPath) {
    if(entry.text||entry.summary||entry.excerpt) return entry.summary||entry.text||entry.excerpt;
    if(entry.subjects?.length) return 'Subject headings\n\n'+entry.subjects.join(' · ');
    return '';
  }
  if(!statuteTitles.has(entry.bodyPath)) statuteTitles.set(entry.bodyPath,sourceJSON(entry.bodyPath).catch(error=>{statuteTitles.delete(entry.bodyPath);throw error}));
  const sections=await statuteTitles.get(entry.bodyPath);
  const text=sections[entry.citation];
  if(!text?.trim()) throw Error('Section text unavailable');
  return text;
}

function citationRanges(text,id,page,map,reviewed=[]) {
 if(ds(id)?.editorContent)return (docCache.get(id)?.pages[page]?.citations||[]).map(hit=>{const ref={...hit.ref,key:[id,page,hit.start,hit.ref.id].join('|'),fromDoc:id,page,offset:hit.start,passage:passageAround(text,hit.start,hit.end)};refsIndex.set(ref.key,ref);return {...hit,ref}});
  const c=contextCase(id);
  const detected=preparedTextCache.get(preparedDocument(id)?.textPath)?.reviewedCitations?[]:citationsIn(text,c?.id==='24-440'||/Federal Rules? of Civil Procedure|Fed\. R\. Civ\. P/i.test(text),c?.id==='24-440',(v,r,n)=>shortCaseIn(docCache.get(id),v,r,n),preparedTextCache.get(preparedDocument(id)?.textPath)?.sectionSources);
  return [...reviewed,...detected.filter(hit=>!reviewed.some(r=>hit.start<r.end&&hit.end>r.start))].sort((a,b)=>a.start-b.start).map(hit=>{
    if(hit.suppressReference)return hit;
    // Reviewed short forms use the same unambiguous source lookup as raw text.
    if(hit.type==='case'&&/\bat\b/.test(hit.canonical||'')){
      const resolved=citationsIn(hit.fullLabel||hit.label,false,false,(v,r,n)=>shortCaseIn(docCache.get(id),v,r,n)).find(c=>c.type==='case'&&/\bat\b/.test(c.label)&&!/\bat\b/.test(c.canonical));
      if(resolved)hit={...hit,canonical:resolved.canonical};
    }
    const referencePage=hit.referencePage??page,referenceOffset=hit.referenceOffset??map?.[hit.start]??hit.start,label=hit.fullLabel||hit.label;
    hit=normalizeCaseReference(hit);
    const key=[hit.type,id,referencePage,referenceOffset,label].join('|');
    const ref=hit.continuation&&refsIndex.has(key)?refsIndex.get(key):{key,label,type:hit.type,canonical:hit.canonical,related:hit.related,fromDoc:id,caseName:hit.caseName,page:referencePage,offset:hit.referenceOffset??map?.[hit.start]??displayMaps.get(id+':'+page)?.[hit.start]??hit.start,
      passage:passageAround(text,hit.start,hit.end)};
    ref.number=referenceNumber(id,ref.canonical||ref.label);refsIndex.set(key,ref);
    return {...hit,ref};
  });
}
function authorityIdentity(citation) {
  const usc=citation.match(/^(\d+)\s*U\.?\s*S\.?\s*C\.?\s*§\s*(.+)$/i);
  return usc?usc[1]+'usc§'+usc[2].replace(/\s+/g,''):authorityKey(citation);
}
function registerAuthority(entry,citation) {
  const key=authorityIdentity(citation);
  const existing=authoritiesByCitation.get(key);
  if(existing) {
    if (entry.kind==='rule') {
      Object.assign(existing,entry,{excerptLabel:'Rule text'});
      const old=docs.get('reference-'+key);
      if(old) Object.assign(old,{sourceUrl:entry.sourceUrl,type:'Federal Rule',title:entry.name});
    }
    if(entry.bodyPath) Object.assign(existing,{bodyPath:entry.bodyPath,edition:entry.edition});
    if(entry.summary && !existing.summary) Object.assign(existing,entry);
    if(entry.subjects?.length && !existing.subjects) existing.subjects=entry.subjects;
    if(entry.textPath) {
      existing.textPath=entry.textPath;
      existing.court ||= entry.court;
      if(!existing.excerpt && entry.excerpt) Object.assign(existing,{excerpt:entry.excerpt,excerptLabel:entry.excerptLabel});
      const openable=docs.get('reference-'+key);
      if(openable) openable.textPath=entry.textPath;
    }
    entry=existing;
    if(docs.get('reference-'+key)) return;
  } else authoritiesByCitation.set(key,entry);
  const body=entry.text||entry.summary||entry.excerpt||entry.bodyPath;
  if(!body && !entry.textPath) return;
  const id='reference-'+key;
  docs.set(id,{id,title:entry.name||citation,category:'Authority',type:entry.kind==='case'?'Case Reference':entry.kind==='rule'?'Federal Rule':'Statute',
    textPath:entry.textPath||'inline',sourceUrl:entry.sourceUrl,citation,referenceKey:citation,referenceSummary:entry});
  referenceDocs.set(key,id);
}
function loadExtendedAuthorities() {
  if(!authorityLoad) authorityLoad=Promise.allSettled(['brief-precedent-summaries','precedent-index','statute-index','cited-opinions','rules-index'].map(async file=>{
    return sourceJSON('data/'+file+'.json');
  })).then(datasets=>{
    for(const result of datasets) if(result.status==='fulfilled')
      for(const [citation,entry] of Object.entries(result.value)) registerAuthority(entry,citation);
    if(datasets.some(r=>r.status==='rejected')) authorityLoad=null;
    return datasets.every(r=>r.status==='fulfilled');
  }).catch(()=>{authorityLoad=null;return false});
  return authorityLoad;
}
function appendixPage(data,citation,range){return caseAppendixPage(data,citation,range);}
function appendixTargets(ref) {
 const owner=contextCase(ref.fromDoc),label=ref.label+' '+(ref.canonical||'');
 const joint=/^(?:J\.?\s*A\.?|Joint Appendix)\s*\d/i.test(label),petition=/Pet\.|Petition|App\.\s+to\s+Pet/i.test(label);
 const items=caseDocuments(owner).filter(d=>!d.auxiliary&&category(d)==='Appendices'&&(!joint||/joint/i.test(d.title))&&(!petition||!/joint/i.test(d.title)));
 if(petition){const filing=caseDocuments(owner).find(d=>/^petition for (?:a |an )?writ of certiorari/i.test(d.title)&&!d.auxiliary);if(filing)items.push(filing);}
 return [...new Map(items.map(d=>[d.id,d])).values()];
}
async function locateAppendix(ref, stillNeeded) {
 Object.assign(ref,normalizeCaseReference(ref));
 if(ref.type!=='appendix'||!stillNeeded())return;
 await Promise.all(appendixTargets(ref).map(d=>ensureDoc(d.id)));
}
function appendixIdentity(ref) {
  if(ref.type!=='appendix'||!/^J\.?\s*A\.?/i.test(ref.label)) return null;
  const source=(docCache.get(ref.fromDoc)?.pages||[]).map(p=>p.text||'').join('\n');
  // Name the lower court only when this filing explicitly defines its JA label.
  const court=source.match(/\bCA\s*(\d{1,2})\s+Appendix\s*\([“"']?J\.?\s*A\.?[”"']?\)/i);
  const ordinals=['','First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth','Eleventh'];
  const circuit=ordinals[Number(court?.[1])];
  const page=ref.label.match(/\d+[a-z]?$/i)?.[0];
  return {title:'Joint Appendix',meta:[circuit?circuit+' Circuit':'',page?'p. '+page:ref.label].filter(Boolean).join(' · ')};
}
function officialStatutesSource(citation){
 const match=/^(\d+)\s+Stat\.\s+(\d+)(?:[–-]\d+)?$/.exec(citation);
 return match?'https://www.govinfo.gov/content/pkg/STATUTE-'+match[1]+'/pdf/STATUTE-'+match[1]+'-Pg'+match[2]+'.pdf':null;
}
function officialRegisterSource(citation){
 const match=/^(\d+) Fed\. Reg\. (\d+)$/.exec(citation);
 return match?'https://www.federalregister.gov/citation/'+match[1]+'-FR-'+match[2]:null;
}
function localAppendixMaterial(ref) {
 if(ref.type!=='appendix')return null;
 const candidates=appendixTargets(ref),loaded=candidates.filter(d=>docCache.has(d.id));
 if(!loaded.length)return null;
 const matches=[];
 for(const doc of loaded){const selected=selectAppendixPages(docCache.get(doc.id),ref,doc.sourceRange);if(selected?.complete)matches.push({doc,selected});}
 const explicit=matches.filter(m=>category(m.doc)==='Appendices'),preferred=explicit.length?explicit:matches;
 const unique=new Map(preferred.map(m=>[(m.doc.sourceUrl||m.doc.textPath||m.doc.id)+'|'+m.selected.pages.map(p=>p.sourceIndex).join(','),m]));
 if(unique.size!==1)return null;
 const {doc,selected}=unique.values().next().value;
 const excerpt=selected.pages.map(p=>p.printedLabel+'\n'+p.text.trim().replace(new RegExp('^'+p.printedLabel+'\\s*\\n'), '')).join('\n\n');
 return {doc,targetPage:selected.targetPage,targetOffset:0,title:doc.title,meta:selected.locator.label,locator:selected.locator,excerpt,kind:'Cited Appendix Pages',caseRecord:contextCase(ref.fromDoc),source:doc.sourceUrl,hasSourceText:true};
}

function materialFor(ref) {
  ref=normalizeCaseReference(ref);
  const localAppendix=localAppendixMaterial(ref);if(localAppendix)return localAppendix;
  const old=ref.canonical||ref.summary?.citation||citationsIn(ref.label,true,true)[0]?.canonical||ref.label;
  const key=authorityIdentity(old),entry=authoritiesByCitation.get(key)||ref.summary;
  const c=caseByCitation.get(key),bibliography=ref.type==='case'?citedNames(docCache.get(ref.fromDoc)).get(old):null;
  let id=referenceDocs.get(key)||ref.docId,embedded=false,caseRecord,appendixSource;
  if(ref.type==='appendix') {
    caseRecord=contextCase(ref.fromDoc);
    const candidates=appendixTargets(ref);
    const found=candidates.find(d=>docCache.has(d.id)&&appendixPage(docCache.get(d.id),ref.label,d.sourceRange)>=0);
    id=found?.id;
    embedded=found && category(found)==='Certiorari';
    if(candidates.length===1) appendixSource=candidates[0].sourceUrl;
  }
  const doc=ds(id),data=docCache.get(id);
  const targetPage=ref.type==='record'?(ref.recordPage??-1):ref.type==='appendix'&&data?appendixPage(data,ref.label,doc.sourceRange):-1;
  if(ref.type==='record')return {doc,targetPage,title:old,meta:'Court record citation',excerpt:data?.pages[targetPage]?.text||'This citation identifies a filing in the lower-court record. Its source document has not been matched in this collection.',kind:data?'Cited record page':'Record not linked',source:doc?.sourceUrl,record:true};
  const official=c?.decision?.holding;
  const text=entry?.summary||entry?.text||entry?.excerpt||official||'';
  let excerpt=text,kind=entry?.summary||official?'Summary':entry?.excerptLabel||(entry?.kind==='statute'?'Section text':entry?.kind==='rule'?'Rule text':'');
  if(!excerpt && data && !entry?.subjects?.length) {
    const pages=targetPage>=0?[data.pages[targetPage]]:data.pages;
    const first=pages.find(p=>p.text?.trim().length>60);
    if(first) {excerpt=first.text;kind=ref.type==='appendix'?(targetPage>=0?'Appendix · '+ref.label.match(/\d+[a-z]?$/i)[0]:'From the appendix'):ref.type==='case'?'Opinion excerpt':'Section text'}
  }
  const missingAppendix=ref.type==='appendix'&&targetPage<0;
  const contextOnly=!excerpt&&!!ref.passage;
  if(contextOnly) {excerpt=ref.passage;kind=missingAppendix?'Context from this filing':'Citing passage'}
  const identity=appendixIdentity(ref);
  return {entry,doc,targetPage,c,caseRecord,excerpt,kind,contextOnly,missingAppendix,title:identity?.title||(embedded?'Petition Appendix':entry?.name||c?.name||bibliography?.name||ref.caseName||doc?.title||old),
    meta:identity?.meta||[entry?.citation||old,entry?.court,entry?.year||c?.decided?.slice(0,4)||bibliography?.year,entry?.edition].filter(Boolean).join(' · '),
    source:entry?.sourceUrl||doc?.sourceUrl||appendixSource||c?.sourceUrl||officialStatutesSource(old)||officialRegisterSource(old),
    lookup:'https://www.courtlistener.com/?q='+encodeURIComponent('"'+old+'"')};
}

function readingCitationRanges(text,id,page,map,reviewed=[]){
 const counsel=verifiedCounselBlocks(id,page).map(b=>({...b,start:lowerBound(map,b.start),end:lowerBound(map,b.end)}));
 return citationRanges(text,id,page,map,reviewed).filter(c=>!counsel.some(b=>c.start<b.end&&b.start<c.end));
}
function renderText(text,id,page,map,mapKey=id+':'+page,reviewed=[],reading=null,blockStructure=false){
 let citations=reading?.citations||readingCitationRanges(text,id,page,map,reviewed);if(!ds(id)?.editorContent){const transformed=reading||numberedReading(text,map,citations);text=transformed.text;map=transformed.map;citations=transformed.citations;displayMaps.set(mapKey,map)}const annotations=state.notes.filter(n=>noteMatches(n,id)).flatMap(n=>(n.anchors||[]).filter(a=>Number(a.page)===page).map(a=>({start:lowerBound(map,a.start),end:lowerBound(map,a.end),note:n})));
 const headings=(blockStructure?[]:structureFor(id,docCache.get(id)).headings||[]).filter(h=>h.page===page).map(h=>extendHeadingMarker(h,structureFor(id,docCache.get(id)))).map(h=>({...h,start:lowerBound(map,h.start),end:lowerBound(map,h.end)}));const footnoteMarkers=(structureFor(id,docCache.get(id)).footnoteMarkers||[]).filter(m=>m.page===page).map(m=>({...m,start:lowerBound(map,m.start),end:lowerBound(map,m.end)}));const counsel=verifiedCounselBlocks(id,page).map(b=>({...b,start:lowerBound(map,b.start),end:lowerBound(map,b.end)}));const cells=counselGridCells(id,page,map);const formats=docCache.get(id)?.pages[page]?.marks||[];const cuts=new Set([0,text.length]);for(const r of [...citations,...annotations,...headings,...footnoteMarkers,...formats,...counsel,...cells]){cuts.add(Math.max(0,Math.min(text.length,r.start)));cuts.add(Math.max(0,Math.min(text.length,r.end)))}const sorted=[...cuts].sort((a,b)=>a-b);let html='',activeHeading=null,activeCounsel=null,activeCell=null;
 for(let i=0;i<sorted.length-1;i++){const a=sorted[i],b=sorted[i+1];if(a===b)continue;const cell=cells.find(c=>c.start<=a&&c.end>=b);if(cell!==activeCell&&activeCell){html+='</span>';activeCell=null}const block=counsel.find(c=>c.start<=a&&c.end>=b);if(block!==activeCounsel){if(activeCounsel)html+='</span>';if(block)html+='<span class="counsel-block">';activeCounsel=block}if(cell!==activeCell){if(cell)html+=`<span class="counsel-cell counsel-${cell.side} counsel-row-${cell.row}">`;activeCell=cell}const h=headings.find(h=>h.start<=a&&h.end>=b);if(h!==activeHeading){if(activeHeading)html+='</span>';if(h)html+=`<span class="reader-section-heading ${h.level?'minor':''}" role="heading" aria-level="${h.level?3:2}">`;activeHeading=h}let chunk=esc(text.slice(a,b));for(const f of formats)if(f.start<=a&&f.end>=b)chunk=`<${f.tag}>${chunk}</${f.tag}>`;const marker=footnoteMarkers.find(m=>m.start<=a&&m.end>=b);if(marker)chunk=`<sup><button class="footnote-anchor" data-action="footnote-preview" data-value="${esc(id)}|${page}|${esc(marker.label)}" aria-label="Footnote ${esc(marker.label)}">${chunk}</button></sup>`;const cr=citations.find(r=>r.start<=a&&r.end>=b);if(cr)chunk=`<span class="citation" role="button" tabindex="0" data-ref-key="${esc(cr.ref.key)}">${chunk}</span>`;const an=annotations.filter(r=>r.start<=a&&r.end>=b).at(-1);if(an)chunk=`<mark class="annotation ${an.note.color||'yellow'} ${an.note.comment?'has-comment':''} ${state.focusedNote===an.note.id?'focused':''}" data-annotation="${an.note.id}">${chunk}</mark>`;html+=chunk}if(activeHeading)html+='</span>';if(activeCell)html+='</span>';if(activeCounsel)html+='</span>';return html;
}
function refreshDocuments(){storePositions();document.querySelectorAll('.doc-scroll').forEach(el=>{const data=docCache.get(el.dataset.doc);if(data&&!state.pdfDocs?.includes(el.dataset.doc))el.innerHTML=documentHTML(el.dataset.doc,data);else if(state.pdfDocs?.includes(el.dataset.doc))renderPDFNotes(el)});restorePositions();scheduleMargins();if(documentPlayback)updateDocumentHighlight()}
function refreshSidebar(){const side=app.querySelector('.sidebar');if(side)side.outerHTML=sidebar()}
function openDoc(id,{split=false,pdf}={}){
 rememberReaderReturn();id=canonicalDocId(id);const d=ds(id);if(!d)return;storePositions();const selected=caseMap.get(state.caseId);
 const preferred=state.route==='reader'?state.workspaceId:state.route==='case'?selected?.id:null;
 const owner=documentCaseId(id,preferred)||selected?.id;
 switchWorkspace(owner||state.caseId);if(d.scanOnly)pdf=true;if(pdf===undefined&&state.documentFormats?.[id])pdf=state.documentFormats[id]==='pdf';if(typeof pdf==='boolean'){state.pdfDocs=(state.pdfDocs||[]).filter(x=>x!==id);if(pdf)state.pdfDocs.push(id);rememberDocumentFormat(id,pdf)}if(!state.tabs.includes(id))state.tabs.push(id);
 if(split&&state.active&&state.active!==id){state.split=id;state.paneOrder=[state.active,id];state.side=false}else{state.active=id;if(state.split===id)state.split=null}
 state.tabCases[id]=state.workspaceId;state.caseId=state.workspaceId;state.route='reader';
 const closeDocuments=state.side&&state.tool==='docs'&&matchMedia('(max-width:760px)').matches;if(closeDocuments)state.side=false;
 state.recents=[id,...state.recents.filter(x=>x!==id)].slice(0,24);clearPeek();render();ensureDoc(id);if(closeDocuments)focusActiveTab();
}
function referenceDetails(ref,compact=false) {
  const m=materialFor(ref);
  const full=docCache.get(m.doc?.id)?.pages?.map(p=>p.text).join(' ')||m.excerpt||'';const canOpen=m.doc&&(m.doc.pdfPath||m.doc.pageCount>2||full.length>2400)&&!m.contextOnly;
  const sourceLabel=m.entry?.kind==='case'?'Case Source':ref.type==='statute'?'Official Text':'Source';
  const custom=compact?ref.popupText:ref.sidebarText;
  const text=typeof custom==='string'&&custom.trim()?custom:(m.excerpt?excerptOf(m.excerpt,compact?560:2200):'');
  const subjects=m.entry?.subjects?.slice(0,compact?3:6).join(' · ');
  return `${m.meta!==m.title?`<p class="reference-meta">${esc(m.meta)}</p>`:''}${ref.label!==m.meta?`<p class="reference-citation">${esc(ref.label)}</p>`:''}${m.missingAppendix?'<p class="small muted"><strong>Cited page unavailable.</strong> This appendix page is not available in this collection.</p>':''}${subjects?`<p class="reference-subjects">${esc(subjects)}</p>`:''}${text?(m.missingAppendix&&m.contextOnly?`<details class="reference-context"><summary>Show context from this filing</summary><div class="reference-content"><p>${esc(text)}</p></div></details>`:`<div class="reference-content">${m.kind?`<strong>${esc(m.kind)}</strong>`:''}<p>${esc(text)}</p></div>`):'<p class="small muted">Full text is unavailable for this citation.</p>'}
    <div class="ref-actions">${compact?button('Keep Open','keep-ref',ref.key):''}${canOpen?button('New Tab','open-reference',ref.key):''}
    ${m.c?`<a href="#/case/${encodeURIComponent(m.c.id)}">Case Page</a>`:''}
    ${!compact&&canOpen?button('Float','float-ref',ref.key):''}
    ${(ref.related||[]).filter(r=>r.canonical!==ref.canonical).map(r=>external(officialRegisterSource(r.canonical),r.canonical)).join('')}
    ${ref.type==='appendix'&&!m.source&&m.caseRecord?`<a href="#/case/${encodeURIComponent(m.caseRecord.id)}?section=Appendices">Case Materials</a>`:m.record&&!m.source?'':external(m.source||m.lookup,m.source?sourceLabel:'Search Citation')}</div>`;
}
function referenceHTML(ref) {
  return ref?`<h2 class="ref-title">${esc(ref.name||materialFor(ref).title)}</h2>${referenceDetails(ref)}`:'';
}
function clearPeek(){
 const old=overlays.querySelector('.peek');
 const ref=old?.dataset.ref&&old.contains(document.activeElement)?peekAnchor:null;
 old?.remove();if(ref?.isConnected)ref.focus({preventScroll:true});
}
async function showPeek(trigger) {
  const ref=refsIndex.get(trigger.dataset.refKey);
  if(!ref||!trigger.isConnected) return;
  clearPeek();peekAnchor=trigger;
  const el=document.createElement('section');el.className='peek';el.dataset.ref=ref.key;
  el.setAttribute('role','dialog');el.setAttribute('aria-label','Citation preview');
  const keyboard=document.activeElement===trigger&&trigger.matches(':focus-visible');
  overlays.append(el);
  function position() {
    if(!el.isConnected||!trigger.isConnected) return;
    const r=trigger.getBoundingClientRect();
    const root=document.documentElement.getBoundingClientRect();
    el.style.left=Math.max(9,Math.min(r.left-root.left,root.width-el.offsetWidth-9))+'px';
    el.style.top=Math.max(9,Math.min(r.bottom+7,innerHeight-el.offsetHeight-9))+'px';
  }
  function paint() {
    if(!el.isConnected||!trigger.isConnected) return;
    const contextOpen=el.querySelector('.reference-context')?.open;
    const focused=el.contains(document.activeElement)?document.activeElement.dataset.action:null;
    el.innerHTML=`<div class="peek-heading"><h3>${esc(ref.name||materialFor(ref).title)}</h3>${button(icon('close'),'dismiss-peek','','','aria-label="Close preview"')}</div>${referenceDetails(ref,true)}`;
    if(contextOpen&&el.querySelector('.reference-context'))el.querySelector('.reference-context').open=true;
    position();
    if(focused||keyboard&&document.activeElement===trigger){
     const target=focused?el.querySelector('[data-action="'+CSS.escape(focused)+'"]'):null;
     (target||el.querySelector('button'))?.focus({preventScroll:true});
    }
  }
  el.addEventListener('toggle',position,true);
  paint();
  await loadExtendedAuthorities();
  if(!el.isConnected) return;
  const m=materialFor(ref);
  if(ref.type==='record')await locateRecord(ref);
  if(ref.type==='appendix') await locateAppendix(ref,()=>el.isConnected);
  else if(m.doc&&!m.entry) await ensureDoc(m.doc.id);
  paint();
}

async function keepRef(key) {
  const ref=refsIndex.get(key)||state.refs.find(r=>r.key===key);
  if(!ref) return;
  if(!state.refs.some(r=>r.key===key)) state.refs.push(ref);
  state.ref=key;state.tool='refs';state.side=true;clearPeek();render();
  await hydrateReference(ref);
}
async function hydrateReference(ref) {
  if(ref)Object.assign(ref,normalizeCaseReference(ref));
  if(!ref) return;
  await loadExtendedAuthorities();
  if(ref.type==='record')await locateRecord(ref);
  if(ref.type==='appendix') await locateAppendix(ref,()=>state.ref===ref.key);
  const doc=materialFor(ref).doc;
  if(doc) await ensureDoc(doc.id);
  if(state.ref===ref.key&&state.route==='reader'&&state.side&&state.tool==='refs') refreshSidebar();
}
function referencesSidebar() {
 const active=(state.refs||[]).find(r=>r.key===state.ref&&r.fromDoc===state.active);
 const items=new Map();for(const ref of refsIndex.values())if(ref.fromDoc===state.active&&!items.has(ref.id||ref.canonical||ref.label))items.set(ref.id||ref.canonical||ref.label,ref);
 if(active)return `<div class="reference-back">${button(icon('back')+'All References','references-back')}</div><div id="reference-detail">${referenceHTML(active)}${materialFor(active).contextOnly?button('Go to Passage','reference-location',active.key,'outline'):`<section class="reference-context"><h3>Referenced Here</h3><p>${esc(active.passage||'')}</p>${button('Go to Passage','reference-location',active.key,'outline')}</section>`}</div>`;
 return `<div class="reference-list">${[...items.values()].map(r=>`<article>${button(`<strong>[${esc(r.number)}] ${esc(r.name||materialFor(r).title)}</strong><small>${esc(r.canonical||r.label)} · Source p. ${(r.page??Number(r.key.split('|')[2])??0)+1}</small><span>${esc(excerptOf(r.passage||'',180))}</span>`,'keep-ref',r.key,'document-reference')}</article>`).join('')||'<p class="small muted">No recognized citations in this document.</p>'}</div>`;
}
async function floatRef(key){const ref=state.refs.find(r=>r.key===key)||refsIndex.get(key);if(!ref)return;const doc=materialFor(ref).doc;if(!doc)return;const data=await ensureDoc(doc.id);const el=document.createElement('section');el.className='floatref';el.innerHTML=`<div class="drag"><span>${esc(doc.title)}</span>${button(icon('close'),'close-float','','',`aria-label="Close floating reference"`)}</div><div class="floatbody">${data?esc(data.pages.map(p=>p.text).join('\n\n')):'Reader text unavailable.'}</div>`;overlays.append(el);const handle=el.querySelector('.drag');handle.onpointerdown=e=>{if(e.target.closest('button'))return;const r=el.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;handle.setPointerCapture(e.pointerId);handle.onpointermove=ev=>{el.style.left=Math.max(0,Math.min(innerWidth-el.offsetWidth,ev.clientX-dx))+'px';el.style.top=Math.max(0,Math.min(innerHeight-50,ev.clientY-dy))+'px';el.style.right='auto'};handle.onpointerup=()=>handle.onpointermove=null}}
function readSelection(){const s=window.getSelection();if(!s||s.isCollapsed||!s.rangeCount){clearSelection();return}const r=s.getRangeAt(0);if((r.startContainer.parentElement||r.startContainer).closest('.pdf-document')){readPDFSelection(r);return}const start=r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement;const end=r.endContainer.nodeType===1?r.endContainer:r.endContainer.parentElement;const article=start.closest('.document-body');if(!article||article!==end.closest('.document-body'))return;const id=article.dataset.document,anchors=[];for(const p of article.querySelectorAll('.page-text')){if(!r.intersectsNode(p))continue;let a=0,b=p.textContent.length;if(p.contains(r.startContainer)){const rr=document.createRange();rr.selectNodeContents(p);rr.setEnd(r.startContainer,r.startOffset);a=rr.toString().length}if(p.contains(r.endContainer)){const rr=document.createRange();rr.selectNodeContents(p);rr.setEnd(r.endContainer,r.endOffset);b=rr.toString().length}if(b>a){const m=displayMaps.get(p.dataset.mapKey||id+':'+p.dataset.page);anchors.push({page:Number(p.dataset.page),start:m?.[a]??a,end:b>0?(m?.[b-1]??(b-1))+1:b,quote:p.textContent.slice(a,b)})}}if(!anchors.length)return;const quote=anchors.map(a=>a.quote).join('\n');if(!quote.trim())return;selection={docId:id,sourceDocId:textSourceId(id),anchors:ds(id)?.readerContent?anchors:pinAnchors(anchors,docCache.get(id)?.pages),quote};showSelectionTools(id,r)}
function refreshNotes(removedId){
  if(state.route==='reader'){
    refreshDocuments();
    if(state.side && state.tool==='notes')refreshSidebar();
  }
  if(state.route==='library')refreshDocket();
  persist(true,removedId?{note:removedId}:undefined);
}
function removeNote(id){
  const note=state.notes.find(n=>n.id===id);
  if(!note)return;
  removedNotes.push({note,index:state.notes.indexOf(note)});
  state.notes=state.notes.filter(n=>n.id!==id);
  state.focusedNote=null;
  clearPeek();
  refreshNotes(id);
  toast('Note removed. ');
  document.querySelector('#toast')?.insertAdjacentHTML('beforeend',button('Undo','undo-note'));
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{const t=document.querySelector('#toast');t.replaceChildren();t.className=''},10000);
}
document.addEventListener('click',e=>{
  if(!e.target.closest('[data-action="undo-note"]') || !activeOwner() || !removedNotes.length)return;
  const {note,index}=removedNotes.pop();
  if(!state.notes.some(n=>n.id===note.id))state.notes.splice(index,0,note);
  refreshNotes();toast('Note restored.');
});
function addAnnotation(color='yellow',comment=false){
  if(!selection?.quote?.trim() || !activeOwner())return;
  const d=ds(selection.docId);
  const source=docCache.get(selection.sourceDocId)||docCache.get(selection.docId);
  const n={id:crypto.randomUUID(),...selection,color,comment:'',createdAt:new Date().toISOString(),sourceUrl:d?.sourceUrl};
  if(!d?.readerContent && !n.anchors.every(a=>a.original!==undefined))n.anchors=pinAnchors(n.anchors,source?.pages);
  if(n.pdfRects?.length)n.pdfVersion=d?.sourceSha256||d?.revisionSourceUrl||d?.sourceUrl||null;
  state.notes.push(n);state.focusedNote=n.id;
  clearSelection();window.getSelection()?.removeAllRanges();refreshNotes();
  if(comment)requestAnimationFrame(()=>{
    const trigger=app.querySelector(`[data-annotation="${n.id}"]`);
    if(trigger)showNoteEditor(trigger,n.id);
    else if(state.notes.includes(n)){state.tool='notes';state.side=true;render();app.querySelector(`[data-note-edit="${n.id}"]`)?.focus()}
  });
  else toast('Highlight saved');
}
async function goNote(id){
  const n=state.notes.find(x=>x.id===id);
  if(!n)return;
  const uid=accountUserId;
  state.focusedNote=id;
  const targetId=canonicalDocId(n.docId),target=ds(targetId);
  if(!target){toast('Document unavailable. Your note and original passage are still in My Docket.');return}
  const pdf=target?.timedSession?(n.sourceDocId||n.docId)===target.pdfSourceId:!!n.pdfRects?.length;
  if(matchMedia('(max-width:760px)').matches)state.side=false;
  openDoc(targetId,{pdf});
  await ensureDoc(targetId);
  if(state.pdfDocs?.includes(targetId))await renderPDF(targetId);
  if(uid!==accountUserId || state.route!=='reader' || state.active!==targetId)return;
  const page=n.anchors?.[0]?.page??n.pdfRects?.[0]?.page??n.page??0;
  const p=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(targetId)}"]`);
  if(!p)return;
  if(!noteMatches(n,targetId)){
    toast('The source changed. Your original note is preserved, but the exact passage could not be verified.');
    state.tool='notes';state.side=true;render();return;
  }
  if(nativePDF(targetId)){jumpPage(targetId,page);toast('Opened the source page. This PDF viewer cannot display highlights.');return}
  let mark=p.querySelector(`[data-annotation="${CSS.escape(id)}"]`);
  if(!mark && pdf){jumpPage(targetId,page);renderPDFNotes(p);mark=p.querySelector(`[data-annotation="${CSS.escape(id)}"]`)}
  if(!mark && (n.anchors?.length || n.pdfRects?.length))toast('Exact highlight unavailable in this view. Showing the source page.');
  const element=mark || p.querySelector(`.source-page[data-page="${CSS.escape(String(page))}"]`);
  if(!element)return;
  for(const detail of p.querySelectorAll('details'))if(detail.contains(element))detail.open=true;
  element.scrollIntoView({block:'center',behavior:'instant'});
  element.tabIndex=mark?0:-1;element.focus({preventScroll:true});
}
function exportNotes(){const data={format:'court-reader-annotations-v1',exportedAt:new Date().toISOString(),term:catalog.term,annotations:state.notes.map(n=>({...n,documentTitle:ds(n.docId)?.title,caseName:caseMap.get(ds(n.docId)?.caseId)?.name})),savedCases:state.saved.map(id=>caseMap.get(id)).filter(Boolean).map(c=>({id:c.id,name:c.name,sourceUrl:c.sourceUrl}))};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='decisum-notes.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function argumentDocument(){
 if(!audioCase)return;
 return currentTimedDoc()||caseDocuments(caseMap.get(audioCase)).find(d=>category(d)==='Argument'&&!d.auxiliary);
}
function listenerTitle(){
 if(documentPlayback)return [documentLabel(ds(documentPlayback.id)),caseMap.get(ds(documentPlayback.id)?.caseId)?.name].filter(Boolean).join(' · ');
 return caseMap.get(audioCase)?.name||'Oral argument';
}
function listen(id,sessionId=null,start=null,{expand=true,play=false,saveTarget=true}={}){
 const c=caseMap.get(id),sessions=argumentAlignment[id]?.sessions||[],saved=start===null?savedArgumentProgress(id,sessionId):null;
 const candidate=sessionId||(id===audioCase?audioSession:saved?.session);
 const session=sessions.find(s=>s.id===candidate)||sessions[0];
 if(sessionId&&session?.id!==sessionId){toast('This session is no longer available.');return}
 const url=session?.audioUrl||argumentURL(c);
 if(!url){toast('No argument recording is available.');return}
 if(expand)playbackExpanded=true;
 // Passive links need a fresh play history. A prior play on a reused
 // element would let its seeked event checkpoint the link's preview time.
 if(saveTarget&&audioCase===id&&audioSession===(session?.id||null)&&track?.url===url&&!argumentError){
   if(start!==null)track.seek(start,{user:saveTarget});
   if(play&&!track.wantsPlayback)void track.play();
   refreshPlayback();return;
 }
 const same=sameRecording(saved,url,session?.audioSha256);
 if(saved&&!saved.completed&&!same)toast('The recording changed. Review it from the beginning.');
 const seconds=start??(same&&!saved.completed?saved.seconds:0);
 stopDocumentAudio();stopArgument();
 playbackOptionsOpen=false;argumentError=null;followTranscript=state.followAudioText!==false;
 audioCase=id;audioSession=session?.id||null;audio=new Audio();
 const duration=session?.alignmentQuality?.duration||(same?saved.duration:0)||session?.turns?.at(-1)?.end||0;
 const owner=beginListening(audio,{url,seconds,duration},play);
 if(start!==null)owner.seek(start,{user:saveTarget});
 if(session?.turnsPath&&!session.turns)fetchReaderAsset(session.turnsPath).then(turns=>{
   session.turns=turns;
   if(track!==owner)return;
   owner.estimate||=turns.at(-1)?.end||0;
   updateTranscript();refreshPlayback();
 }).catch(()=>{if(track===owner){owner.transcriptFailed=true;refreshPlayback()}});
 refreshPlayback();closeReaderMenu();

}

function jumpPage(id,index){const p=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(id)}"]`);if(p?._pdfPreparing){p._pdfJump=index;return}const frame=nativePDF(id);if(frame){const source=pdfSources(ds(id),ds).find(s=>new URL(s.url,location.href).href.split('#')[0]===frame.src.split('#')[0]);frame.src=nativePDFURL(frame.src,source?.sliced?Math.max(0,index-(ds(id)?.sourceRange?.startPage||0)):index,location.href);state.positions[id+':pdf']={page:index,scroll:0};persist();return}const target=p?.querySelector(`.source-page[data-page="${index}"],.page-text[data-page="${index}"]`);if(!target){toast('This page is outside the reading text. Open the original PDF.');return}target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
function route(name){storePositions();saveWorkspace();state.route=name;clearPeek();overlays.querySelector('.selection-tools')?.remove();render();if(name!=='reader')window.scrollTo(0,0)}
document.addEventListener('click',async e=>{const citation=e.target.closest('[data-ref-key]');if(citation){showPeek(citation);return}const mark=e.target.closest('[data-annotation]');if(mark){showNoteEditor(mark,mark.dataset.annotation);return}const b=e.target.closest('[data-action]');if(!b||e.target.closest('.joining-detail'))return;const a=b.dataset.action,v=b.dataset.value;if(a==='orders-open'){state.caseId=ds(v)?.caseId;openDoc(v)}else if(a==='orders-reset'){state.ordersQuery='';state.orderKind='';render();app.querySelector('#orders-search')?.focus()}else if(a==='orders-retry'){try{courtOrders=await sourceJSON('data/court-orders.json');registerCourtOrders()}catch{courtOrders.error=true}render()}else if(a==='application-reset'){state.query='';state.applicationOutcome='';state.applicationRelief='';render();app.querySelector('#case-search')?.focus()}else if(a==='qp'){state.qpIndex=Number(v);render()}else if(a==='term-picker'){setTermChooser(!state.termChooserOpen,true)}else if(a==='choose-term'){chooseTerm(v)}else if(a==='term-area'){state.termArea=v;render();window.scrollTo(0,0)}else if(a==='clear-term'){state.termArea='';state.query='';state.argumentMonth='';render()}else if(a==='participation'){state.participation=v;render()}else if(a==='workspace'){if(state.route==='reader'&&state.workspaceId===v){minimizeReader()}else{rememberReaderReturn();switchWorkspace(v);state.caseId=v;route('reader')}}else if(a==='workspace-minimize'){minimizeReader()}else if(a==='workspace-close'){storePositions();const wasActive=state.workspaceId===v;delete state.workspaces[v];if(wasActive){state.workspaceId=null;state.tabs=[];state.active=null;state.split=null;if(state.route==='reader'){minimizeReader();return}}render()}else if(a==='opinion-open'){const pos=v.lastIndexOf('|'),id=v.slice(0,pos),page=Number(v.slice(pos+1));openDoc(id);await ensureDoc(id);jumpPage(id,page)}else if(a==='case-section'){state.caseSection=v;render();app.querySelector(`[data-action="case-section"][data-value="${v}"]`)?.focus({preventScroll:true})}else if(a==='entity'){const pos=v.indexOf('|');state.profileType=v.slice(0,pos);state.profileName=v.slice(pos+1);state.profileTerm='all';state.participation='all';route('profile')}else if(a==='pdf-toggle'){state.pdfDocs=state.pdfDocs||[];state.pdfDocs=state.pdfDocs.includes(v)?state.pdfDocs.filter(x=>x!==v):[...state.pdfDocs,v];rememberDocumentFormat(v,state.pdfDocs.includes(v));render()}else if(a==='route'){state.entityQuery='';if(v==='cases')openTerm(currentTerm.term,false);else {if(v==='applications'){state.query='';state.applicationStatus='';state.applicationTerm=state.applicationTerm||currentTerm.term;state.termChooserOpen=false}route(v)}}else if(a==='case'){state.caseSection='Decision';state.qpIndex=0;state.caseId=v;state.group='All';state.docQuery='';route('case')}else if(a==='open')openDoc(v);else if(a==='activate'){if(state.split&&[state.active,state.split].includes(v)){focusReaderPane(v)}else{storePositions();if(state.split){const replaced=b.closest('.pane')?.dataset.pane||state.active;const other=[state.active,state.split].find(id=>id!==replaced);state.paneOrder=(state.paneOrder||[state.active,state.split]).map(id=>id===replaced?v:id);state.split=other}state.active=v;render()}focusActiveTab()}else if(a==='close-tab'){storePositions();const idx=state.tabs.indexOf(v);state.tabs=state.tabs.filter(id=>id!==v);if(state.active===v)state.active=state.tabs[Math.min(idx,state.tabs.length-1)]||null;if(state.split===v)state.split=null;render();focusActiveTab()}else if(a==='tool'){state.side=!(state.side&&state.tool===v);state.tool=v;render()}else if(a==='toggle-side'){state.side=!state.side;render()}else if(a==='close-side'){state.side=false;render()}else if(a==='single'){state.split=null;render()}else if(a==='split-doc')openDoc(v,{split:true});else if(a==='swap'){[state.active,state.split]=[state.split,state.active];render()}else if(a==='save'){toggleFollow(v)}else if(a==='group'){state.group=v;render()}else if(a==='month'){state.month=v;state.calendarLimit=14;render()}else if(a==='more-events'){state.calendarLimit=1000;render()}else if(a==='highlight')addAnnotation(v);else if(a==='comment')addAnnotation('yellow',true);else if(a==='dismiss-selection'){selection=null;overlays.querySelector('.selection-tools')?.remove()}else if(a==='delete-note'){removeNote(v)}else if(a==='note-color'){const [id,col]=v.split(':');const n=state.notes.find(n=>n.id===id);if(n){n.color=col;overlays.querySelectorAll('.note-editor .swatch').forEach(b=>{const active=b.dataset.value===v;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});if(state.route==='reader'){refreshDocuments();refreshSidebar();persist()}else render()}}else if(a==='goto-note')goNote(v);else if(a==='page-note'){if(!state.active)return;const p=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(state.active)}"]`);const n={id:crypto.randomUUID(),docId:state.active,sourceDocId:annotationSourceId(state.active),page:Number(p?visiblePage(p):0),anchors:[],quote:'',comment:'',color:'yellow',createdAt:new Date().toISOString()};state.notes.push(n);state.focusedNote=n.id;state.tool='notes';state.side=true;render();const editor=app.querySelector(`[data-note-edit="${n.id}"]`);editor?.scrollIntoView({block:'nearest'});editor?.focus();scheduleMargins()}else if(a==='export')exportNotes();else if(a==='retry-document'){await ensureDoc(v)}else if(a==='open-reference'){const ref=refsIndex.get(v)||state.refs.find(r=>r.key===v);if(ref){const m=materialFor(ref);if(m.doc){openDoc(m.doc.id);if(m.targetPage>=0)jumpPage(m.doc.id,m.targetPage)}}}else if(a==='keep-ref')keepRef(v);else if(a==='ref-select'){state.ref=v;refreshSidebar();persist();hydrateReference(state.refs.find(r=>r.key===v))}else if(a==='dismiss-peek')clearPeek();else if(a==='float-ref')floatRef(v);else if(a==='close-float')b.closest('.floatref')?.remove();else if(a==='page-jump'){const at=v.lastIndexOf(':');jumpPage(v.slice(0,at),Number(v.slice(at+1)))}else if(a==='listen')listen(v);});
let searchTimer;document.addEventListener('input',e=>{const t=e.target;if(['entity-search','case-search','doc-search','orders-search'].includes(t.id)){const key={'entity-search':'entityQuery','case-search':'query','doc-search':'docQuery','orders-search':'ordersQuery'}[t.id];state[key]=t.value;clearTimeout(searchTimer);if(e.isComposing)return;searchTimer=setTimeout(()=>{if(!t.isConnected)return;refreshSearchResults(t)},120)}else if(t.dataset.noteEdit){const n=state.notes.find(n=>n.id===t.dataset.noteEdit);if(n){n.comment=t.value;persist();document.querySelectorAll(`[data-annotation="${n.id}"]`).forEach(m=>m.classList.toggle('has-comment',!!n.comment));scheduleMargins();const status=t.closest('.note-card')?.querySelector('.note-save-state');if(status)status.textContent=noteSaveLabel()}}else if(t.id==='text-size'){state.textSize=Number(t.value);document.documentElement.style.setProperty('--reader-size',state.textSize+'px');scheduleMargins();persist()}});
document.addEventListener('change',e=>{const t=e.target;if(['orders-term','order-kind','orders-sort'].includes(t.id)){state[{'orders-term':'ordersTerm','order-kind':'orderKind','orders-sort':'ordersSort'}[t.id]]=t.value;if(t.id==='orders-term')state.orderKind='';render();app.querySelector('#'+t.id)?.focus({preventScroll:true})}else if(t.id==='application-relief'||t.id==='application-outcome'){state[t.id==='application-relief'?'applicationRelief':'applicationOutcome']=t.value;render();app.querySelector('#'+t.id)?.focus({preventScroll:true})}else if(t.id==='application-sort'){state.applicationSort=t.value;render();app.querySelector('#application-sort')?.focus({preventScroll:true})}else if(t.id==='term-view-select'){state.termView=t.value;render()}else if(t.id==='sitting-select'){state.sitting=t.value;render()}else if(t.id==='term-area'){state.termArea=t.value;render()}else if(t.id==='profile-term'){state.profileTerm=t.value;render();app.querySelector('#profile-term')?.focus({preventScroll:true})}else if(t.id==='page-markers'){state.pageMarkers=t.checked;refreshDocuments();persist()}else if(t.id==='margin-notes'){state.marginNotes=t.checked;refreshDocuments();persist()}else if(t.id==='argument-month'){state.argumentMonth=t.value;render()}else if(t.id==='admin-toggle'){state.includeAdmin=t.checked;render()}else if(t.id==='case-sort'){state.sort=t.value;render()}else if(t.id==='side-group'){state.docGroup=t.value;refreshSidebar();persist()}else if(t.id==='split-select'&&t.value)openDoc(t.value,{split:true});else if(t.dataset.pageInput)jumpPage(t.dataset.pageInput,Number(t.value)-1);});
document.addEventListener('pointerup',e=>{if(e.target.closest('.document-body,.pdf-document'))setTimeout(readSelection,20)});
// Mobile selection handles can change a range after pointerup. Wait for
// movement to settle and never replace the toolbar while it has focus.
let mobileSelectionTimer;
document.addEventListener('selectionchange',()=>{
  clearTimeout(mobileSelectionTimer);
  if(!matchMedia('(pointer: coarse)').matches || state.route!=='reader')return;
  const selected=window.getSelection();
  if(!selected?.anchorNode?.parentElement?.closest('.document-body,.pdf-document'))return;
  mobileSelectionTimer=setTimeout(()=>{
    if(!document.activeElement?.closest('.selection-tools,dialog,.note-editor'))readSelection();
  },180);
});
document.addEventListener('keyup',e=>{if(e.shiftKey&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))readSelection();if(e.key==='Escape'){clearPeek();overlays.querySelector('.selection-tools')?.remove();selection=null}});
let hoverTimer;document.addEventListener('pointerover',e=>{const note=e.target.closest('[data-note-preview]');if(note&&e.pointerType!=='touch'&&!overlays.querySelector('.note-editor')){clearTimeout(hoverTimer);hoverTimer=setTimeout(()=>showNotePeek(note),200);return}const c=e.target.closest('[data-ref-key]');if(c&&e.pointerType!=='touch'){clearTimeout(hoverTimer);hoverTimer=setTimeout(()=>{if(window.getSelection()?.isCollapsed)showPeek(c)},250)}});
window.addEventListener('beforeunload',()=>{storePositions();persist()});
function amicusIdentity(value){let name=String(value||'').replace(/^Amicus brief of /i,'').replace(/ submitted$/i,'').replace(/,?\s+et\.?\s+al\.?$/i,'').replace(/[,\s]+$/,'').trim();if(!name)return null;
 const generic=/^(?:\d+\b|One Hundred|Two |Three |Four |Five |Six |Seven |Eight |Nine |Ten |Thirteen |Fourteen |Bipartisan |Current and Former |Anonymous |Members of |Legislators from |Plaintiffs in |Individuals and Organizations |Court-appointed |Opposition of |Scholars of |Professors of |Experts (?:in|on) |Parents of |Coaches,|Professional, Olympic)/i;
 const roles=/(?:Scholars|Professors|Officials|Judges|Governors|Commissioners|Administrators|Attorneys|Lawyers|Secretaries|Organizations|Groups|Professionals|Scientists|Physiologists|Economists|Technologists|Leaders|Stakeholders|Denominations|Holders|Amici|Historians|Directors|Commissioners|Counselors|Congress|Prisons Officials|Boards and Commissions|Federal Reserve System|Equal Employment Opportunity Commission|Torture|War Crimes Issues\/Global Criminal Justice)$/i;
 const namedInstitution=/\b(?:Association|Institute|Foundation|Center|Centre|Council|Society|Union|Federation|Committee|Clinic|University|Alliance|League|Network|United|Project|Fund|Inc|LLC|Corporation)\b/i;
 const excluded=new Set(['Former Commissioners of the United States Sentencing Commission','Former FCC Chairs','Former Government Officials and Advisors','Former Ohio Attorneys General','Former Ohio State Attorneys General','Independent Agency Board Members','State and Local Election Officials, etc','Trade Scholars in Economics, Politics, and Law','Academic Medical Centers','Advocates for Girls\' and Women\'s Rights','Business Leaders','Doctors of Sports Medicine','Faith Leaders in Congressional District 6','Farm Bureau Organizations of California','Haitian TPS Holders','Insurance Companies','Interested Freight Brokers','Land-Surveyor and Civil-Engineer Trade Associations','Law & Technology','Lay Roman Catholics','Local Governments','Milligan Plaintiffs','National Agricultural Associations','Oil and Gas Associations','Persecuted Christian Minorities','Roundup and Paraquat MDL Court-appointed Leadership','Tribal Nations','Williams Institute Scholars','Louisiana Mathematics and Computer-Science Professors in support on neither party']);
 name=name.replace(/ and \d+ Other States$/i,'').replace(/ and Former White House Lawyers$/i,'');if(generic.test(name)||excluded.has(name)||(roles.test(name)&&!namedInstitution.test(name)))return null;return name;}

function amiciName(d){return d.amiciName||d.title.replace(/^Brief\s+(?:of\s+)?(?:amici\s+curiae|amicus\s+curiae)\s+(?:of\s+|for\s+|by\s+)?/i,'').replace(/\s*VIDED\.?\s*$/i,'').replace(/\s+filed\.?$/i,'')}
function titleCaseLabel(text){const small=new Set(['a','an','and','as','at','but','by','for','in','nor','of','on','or','per','the','to','via','with']);return String(text).replace(/\b[a-z][a-z'-]*\b/g,(word,index)=>index>0&&small.has(word)?word:word[0].toUpperCase()+word.slice(1))}
function entityButton(type,name){return button(esc(name),'entity',type+'|'+name,'entity-link')}
function entityEntries(type){const map=new Map();for(const c of cases){let names=[];if(type==='areas')names=(c.areas||[]).map(x=>typeof x==='string'?x:x.name);if(type==='justices')names=justiceNames().filter(n=>participation(c,n).length);if(type==='advocates')names=(c.advocates||[]).map(a=>speakerProfile(a.name)?.name||a.name);if(type==='amici')names=(c.amici||[]).map(a=>amicusIdentity(a.name)).filter(Boolean);for(const n of names){if(!n)continue;if(!map.has(n))map.set(n,new Set());map.get(n).add(c.id)}}if(type==='justices')for(const n of justiceNames())if(!map.has(n))map.set(n,new Set());const order=justiceNames();return [...map].map(([name,ids])=>({name,ids:[...ids]})).sort((a,b)=>type==='justices'?order.indexOf(a.name)-order.indexOf(b.name):a.name.localeCompare(b.name))}
function peopleDirectory(type, entries, title) {
  const query = (state.entityQuery || '').toLowerCase();
  const people = type === 'justices' || type === 'advocates';
  const cards = entries.filter(e=>e.name.toLowerCase().includes(query)).map(e=>{
    const p = profiles[e.name];
    const role = type === 'justices' ? justiceRole(e.name) : p?.role;
    const detail = type === 'justices' ? justiceTenure(e.name) : e.ids.length + (e.ids.length===1?' case':' cases');
    const url = '#/profile/'+type+'/'+encodeURIComponent(e.name);
    return `<a class="directory-card" href="${esc(url)}" aria-label="${esc(e.name)}">${people ? personImage(e.name,'directory-portrait') : ''}<div><strong>${esc(e.name)}</strong>
      ${role?`<span>${esc(role)}</span>`:''}<small>${esc(detail)}</small></div></a>`;
  }).join('');
  return `<main class="main directory-page"><header class="collection-title"><h1>${esc(title)}</h1>${type==='amici'?'<p>Amici are people or organizations who file briefs without being parties to a case.</p>':type==='advocates'?'<p>Lawyers who have argued before the Court in this collection.</p>':''}</header><div class="filterbar"><input id="entity-search" type="search" aria-label="Find ${esc(title)}" placeholder="Find ${esc(title.toLowerCase())}" value="${esc(state.entityQuery||'')}"></div>
    <div class="people-directory ${people?'with-portraits':''} ${type==='justices'?'justice-directory':type+'-directory'}">${cards||'<p class="empty" role="status">No matches. Try part of a name or <button data-action="reset-directory">clear the search</button>.</p>'}</div></main>`;
}
function amicusArt(){return '<figure class="amicus-art" aria-hidden="true"><img src="images/amici-art/amicus-briefs.webp" alt="" width="512" height="512" loading="lazy"></figure>'}
function justiceRole(name) {
  return /chief justice/i.test(profiles[name]?.role||'') ? 'Chief Justice' : 'Associate Justice';
}
function personImage(name, cls) {
  const p=speakerProfile(name);
  if (p?.portraitPath || p?.illustrationPath) return portrait(name,cls);
  return `<figure class="${cls} generic-avatar" aria-hidden="true"><svg viewBox="0 0 48 48" focusable="false"><circle cx="24" cy="17" r="8"/><path d="M7 43v-3c0-8 8-13 17-13s17 5 17 13v3Z"/></svg></figure>`;
}
function profileTermSelect(years) {
  return `<select id="profile-term" aria-label="Filter by October term"><option value="all">All terms</option>${years.map(y=>`<option value="${y}" ${String(y)===state.profileTerm?'selected':''}>October Term ${y}</option>`).join('')}</select>`;
}
function personProfileHero(name, justice) {
  const p=profiles[name] || {};
  const facts=(p.facts||[]).map(f=>`<div><dt>${esc(f.label)}</dt><dd>${esc(/^\d{4}-\d{2}-\d{2}$/.test(f.value)?date(f.value):f.value)}</dd></div>`).join('');
  return `<div class="breadcrumb">${button(justice?'Justices':'Advocates','route',justice?'justices':'advocates')}</div><section class="person-hero ${justice?'justice-hero':''}">${personImage(name,'profile-portrait')}<div class="person-intro">
    <span class="profile-role">${esc(justice?justiceRole(name):p.role||'Advocate')}</span><h1>${esc(name)}</h1>
    ${p.bio?`<p class="profile-bio">${esc(p.bio)}</p>`:''}${p.sourceUrl?external(p.sourceUrl,'Biography'):''}</div>
    ${facts?`<dl class="person-facts">${facts}</dl>`:''}${justice?justiceVoice(name):''}</section>`;
}
function votingPartners(name, term) {
  const relationships = new Map(), seen = new Set();
  for (const [id, record] of Object.entries(verifiedVotes)) {
    const c=caseMap.get(id);
    if (!c || (term!=='all' && String(c.term)!==term)) continue;
    const key=c.sharedDecisionFrom || id;
    if (seen.has(key)) continue;
    const agree=record.groups.find(g=>g.label==='For the Judgment')?.names || [];
    const dissent=record.groups.find(g=>g.label==='Dissented')?.names || [];
    if (!agree.includes(name) && !dissent.includes(name)) continue;
    seen.add(key);
    for (const other of [...agree,...dissent]) {
      if (other===name) continue;
      const stat=relationships.get(other)||{other,same:0,total:0}; stat.total++;
      if (agree.includes(other)===agree.includes(name)) stat.same++;
      relationships.set(other,stat);
    }
  }
  return [...relationships.values()].sort((a,b)=>b.same/b.total-a.same/a.total||b.total-a.total||a.other.localeCompare(b.other));
}
function justiceProfile(name) {
  const selected=state.profileTerm||'all', authored=[], seen=new Set();
  for (const c of cases) {
    if (selected!=='all' && String(c.term)!==selected) continue;
    for (const d of opinionSections[c.id]||[]) {
      if (d.opinionAuthor!==name) continue;
      const key=[d.sourceUrl||c.id,d.opinionType,d.sourceRange?.startPage,d.sourceRange?.startOffset].join('|');
      if (seen.has(key)) continue;
      seen.add(key); authored.push({c,d});
    }
  }
  authored.sort((a,b)=>(b.c.decided||'').localeCompare(a.c.decided||'')||a.c.name.localeCompare(b.c.name));
  const areas=new Map(); for(const {c} of authored) for(const area of caseAreas(c)) areas.set(area,(areas.get(area)||0)+1);
  const partners=votingPartners(name,selected);
  const groups=[
    ['Opinions of the Court',authored.filter(({d})=>d.opinionType==='Opinion of the Court')],
    ['Separate opinions',authored.filter(({d})=>d.opinionType!=='Opinion of the Court')]
  ];
  const opinionGroup=([heading,items],index)=>`<section class="authored-group"><h4>${heading}</h4>
    ${items.length?`<div class="opinion-group-list" role="region" aria-label="${heading}" tabindex="0">${items.map(({c,d})=>`<a class="authored-entry" href="#/reader/${esc(c.id)}?doc=${encodeURIComponent(d.id)}">
    <strong>${esc(c.name)}</strong><small>${esc([index?d.opinionType:'',date(d.date||c.decided)].filter(Boolean).join(' · '))}</small></a>`).join('')}</div>`:'<p class="record-empty">None recorded for this term selection.</p>'}</section>`;
  return `<main class="main profile-page person-page">${personProfileHero(name,true)}
    <section class="profile-collection justice-record"><header><h2>Judicial record</h2><div class="record-term">${profileTermSelect(termYears())}</div></header>
    <div class="record-panels"><section class="record-panel"><h3>Opinions written</h3>
    <div class="authored-groups">${groups.map(opinionGroup).join('')}</div></section>
    <section class="record-panel"><h3>Voting agreement</h3>
    ${partners.length?`<p class="record-caption">Same side of the judgment, including unanimous decisions. Each pair’s total includes only decisions where both cast a recorded vote for or against the judgment.</p>
    <ul class="agreement-list">${partners.map(x=>`<li><a href="#/profile/justices/${encodeURIComponent(x.other)}">
    ${portrait(x.other,'partner-portrait')}<span>${esc(x.other)}</span><small>${x.same} of ${x.total}</small><strong>${Math.round(100*x.same/x.total)}%</strong></a></li>`).join('')}</ul>`:
    '<p class="record-empty">No comparable votes recorded for this term selection.</p>'}</section></div>
    ${areas.size?`<section class="opinion-areas"><h3>Areas of authored opinions</h3><div class="area-links">${[...areas].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([a])=>entityButton('areas',a)).join('')}</div></section>`:''}</section></main>`;

}
function advocateProfile(name, entries) {
  name=speakerProfile(name)?.name||name;
  const ids=entries.find(e=>e.name===name)?.ids||[];
  const all=ids.map(id=>caseMap.get(id)).filter(Boolean);
  const years=[...new Set(all.map(c=>Number(c.term)))].sort((a,b)=>b-a);
  const items=all.filter(c=>state.profileTerm==='all'||String(c.term)===state.profileTerm).sort((a,b)=>(b.argued||'').localeCompare(a.argued||'')||a.name.localeCompare(b.name));
  return `<main class="main profile-page person-page">${personProfileHero(name,false)}<section class="profile-collection"><header><h2>Oral arguments</h2>${profileTermSelect(years)}</header>
  <div class="work-list appearance-list">${items.map(c=>{
    const role=advocateRole(c.advocates.find(a=>(speakerProfile(a.name)?.name||a.name)===name)?.role);
    const transcript=caseDocuments(c).find(d=>materialGroup(d)==='Argument');
    return `<article><div><a href="#/case/${esc(c.id)}?section=Argument">${esc(c.name)}</a><span>${[role,c.argued?date(c.argued):'','No. '+displayDocket(c.docket)].filter(Boolean).map(esc).join(' · ')}</span></div>
      <div class="appearance-actions">${transcript?button('Read transcript','open',transcript.id,'outline'):''}${argumentURL(c)?button(icon('audio')+'Open listener','listen',c.id,'outline'):'<span>Recording unavailable</span>'}${followButton(c)}</div></article>`;
  }).join('')||'<p class="empty">No arguments recorded for this term.</p>'}</div></section></main>`;
}

function peoplePage(){
 const type=state.route==='profile'?state.profileType:state.route,name=state.profileName,titles={areas:'Areas of law',justices:'Justices',advocates:'Advocates',amici:'Amici'},entries=entityEntries(type);
 if(state.route!=='profile')return peopleDirectory(type,entries,titles[type]);
 if(type==='justices')return justiceProfile(name);
 if(type==='advocates')return advocateProfile(name,entries);
 const profile=profiles[name],record=entries.find(e=>e.name===name),all=(record?.ids||[]).map(id=>caseMap.get(id)),terms=[...new Set(all.map(c=>String(c.term||catalog.term)))].sort().reverse();
 const cs=all.filter(c=>state.profileTerm==='all'||String(c.term||catalog.term)===state.profileTerm);const events=[...new Map(cs.flatMap(c=>participation(c,name).map(o=>({...o,c}))).map(o=>[(o.sourceUrl||o.readId)+'|'+o.author+'|'+o.type+'|'+o.authored,o])).values()];
 const counts={court:events.filter(o=>o.authored&&/Court|plurality/i.test(o.type)).length,concur:events.filter(o=>o.authored&&/concur/i.test(o.type)).length,dissent:events.filter(o=>o.authored&&/dissent/i.test(o.type)).length,joined:events.filter(o=>!o.authored).length};
 const filtered=cs.filter(c=>state.participation==='all'||participation(c,name).some(o=>state.participation==='written'?o.authored:state.participation==='joined'?!o.authored:new RegExp(state.participation,'i').test(o.type)));
 return `<main class="main profile-page"><div class="breadcrumb">${button(titles[type],'route',type)}</div><section class="profile-hero">${['justices','advocates'].includes(type)?portrait(name,'profile-portrait'):''}<div class="profile-summary"><div class="profile-introduction"><span class="profile-role">${esc(profile?.role||({advocates:'Advocate',justices:'Justice',amici:'Amicus participant',areas:'Area of law'}[type]))}</span><h1>${esc(name)}</h1>${profile?.bio?`<p class="profile-bio">${esc(profile.bio)}</p>`:''}<div class="profile-tags">${(profile?.tags||[]).map(t=>`<span>${esc(t)}</span>`).join('')}</div>${profile?.sourceUrl?external(profile.sourceUrl,'Biography'):''}</div>${type==='justices'?justiceVoice(name):''}</div>${profile?.facts?.length?`<dl class="profile-facts">${profile.facts.map(f=>`<div><dt>${esc(f.label)}</dt><dd>${esc(/^\d{4}-\d{2}-\d{2}$/.test(f.value)?date(f.value):f.value)}</dd></div>`).join('')}</dl>`:''}</section>
 <section class="participation-section"><div class="section-title"><h2>${type==='justices'?'Opinions & participation':type==='advocates'?'Argument appearances':type==='amici'?'Briefs & cases':'Cases'}</h2><label class="term-select"><select id="profile-term" aria-label="Filter by October term"><option value="all">All available terms</option>${terms.map(t=>`<option value="${t}" ${state.profileTerm===t?'selected':''}>October Term ${t}</option>`).join('')}</select></label></div>
 ${type==='justices'?`<div class="participation-summary">${[['Court / plurality',counts.court],['Concurrences',counts.concur],['Dissents',counts.dissent],['Opinions joined',counts.joined]].map(([label,n])=>`<div><strong>${n}</strong><span>${label}</span><div class="bar"><i style="width:${Math.max(2,n/Math.max(1,...Object.values(counts))*100)}%"></i></div></div>`).join('')}</div><div class="participation-filter" aria-label="Filter participation">${[['all','All participation'],['written','Written'],['joined','Joined'],['concur','Concurrences'],['dissent','Dissents']].map(([v,t])=>button(t,'participation',v,state.participation===v?'active':'')).join('')}</div>`:''}
 <div class="profile-cases">${filtered.map(c=>`<article class="participation-case"><div class="participation-case-heading"><span class="docket">${esc(displayDocket(c.docket))} · October Term ${c.term||catalog.term}</span>${caseLink(c)}${followButton(c)}${c.decision?.vote?`<span class="small muted">${esc(c.decision.vote)}</span>`:''}</div>${type==='justices'?participation(c,name).map(o=>`<div class="participation-row"><span class="participation-role ${/dissent/i.test(o.type)?'dissent':''}">${o.authored?'Wrote':'Joined'}</span><span>${esc(o.type)}${!o.authored?' · '+esc(o.author):''}</span>${o.readId?button('Read','open',o.readId,'outline'):o.sourceUrl?external(o.sourceUrl,'Court PDF'):''}${!o.authored?joiningNote(o,name):''}</div>`).join(''):type==='advocates'?`<div class="participation-row"><span>${esc(advocateRole((c.advocates||[]).find(a=>a.name===name)?.role))}</span>${(c.advocates||[]).find(a=>a.name===name)?.documentId?button('Transcript','open',(c.advocates||[]).find(a=>a.name===name).documentId,'outline'):''}${argumentURL(c)?button('Open listener','listen',c.id,'outline'):''}</div>`:type==='amici'?c.documents.filter(d=>category(d)==='Amicus'&&amicusIdentity(amiciName(d))===name&&!d.auxiliary).map(d=>docRow(d,false)).join('') + (c.courtLinks||[]).filter(d=>d.category==='Amicus'&&amicusIdentity(d.label.replace(' (submitted)',''))===name).map(d=>external(d.url,d.label+' (Court PDF)')).join(''):''}</article>`).join('')||'<p class="empty">No matching participation.</p>'}</div></section></main>`;
}

function caseDocuments(c){if(editedCaseDocuments.has(c?.id))return editedCaseDocuments.get(c.id);const sections=opinionSections[c?.id]||[],parents=new Set(sections.map(d=>d.parentDocumentId)),timed=[...docs.values()].filter(d=>d.caseId===c?.id&&d.timedSession),backing=new Set(timed.map(d=>d.pdfSourceId).filter(Boolean));return [...(c?.documents||[]).filter(d=>(!d.filedFor||d.filedFor===c.id)&&!parents.has(d.id)&&!backing.has(d.id)&&!/^questions? presented[. ]*$/i.test(d.title)),...sections,...timed]}

// Photographs belong on biography pages; inline advocates always use drawn art.
function inlinePortraitPath(person){return person?.illustrationPath||(person?.type==='advocate'?null:person?.portraitPath)}
function portrait(name,cls){const p=speakerProfile(name),illustrated=cls!=='profile-portrait'&&p?.illustrationPath,path=cls==='profile-portrait'?p?.portraitPath:inlinePortraitPath(p);return path?`<figure class="${cls}${illustrated?' illustrated-portrait':p.type==='advocate'?' advocate-photo'+(p.portraitFraming==='lecture'?' lecture-photo':''):''}"><img src="${esc(path)}" alt="${esc(name)}" ${cls==='profile-portrait'?'':'loading="lazy"'}>${cls==='profile-portrait'?`${p.type==='justice'?justiceSignature(name):''}`:''}</figure>`:`<div class="${cls} portrait-initials" aria-hidden="true">${esc(name.split(' ').filter(x=>x.length>2).map(x=>x[0]).slice(0,2).join(''))}</div>`}
function justiceSignature(name) {
  const signature=justiceSignatures[name];
  return signature?.path?`<figcaption class="justice-signature"><img src="${esc(signature.path)}" alt="Signature of ${esc(name)}"></figcaption>`:'';
}
function justiceVoice(name){const quotes=justiceQuotes[name]||[];if(!quotes.length)return '';if(!quoteChoices.has(name))quoteChoices.set(name,Math.floor(Math.random()*quotes.length));const q=quotes[quoteChoices.get(name)%quotes.length];return `<section class="justice-voice" aria-label="In their words"><blockquote>“${esc(q.text)}”</blockquote><div class="quote-attribution"><a href="${esc(safeUrl(q.sourceUrl))}" target="_blank" rel="noopener noreferrer">${esc(q.sourceTitle)}${q.year?' · '+esc(q.year):''}</a></div>${q.context?`<p class="quote-context">${esc(q.context)}</p>`:''}</section>`}
function justiceNames(){return Object.values(profiles).filter(p=>p.type==='justice').sort((a,b)=>{const chief=p=>/chief justice/i.test(p.role||'');if(chief(a)!==chief(b))return chief(a)?-1:1;const joined=p=>p.facts?.find(f=>f.label==='Joined the Court')?.value||'9999';return joined(a).localeCompare(joined(b))}).map(p=>p.name)}
function participation(c,name){const ops=c.decision?.opinions||[],unanimous=/unanimous/i.test(c.decision?.compositionText||'');return ops.filter(o=>o.author===name||o.joinedBy?.includes(name)||(unanimous&&/Opinion of the Court/i.test(o.type)&&!new RegExp(name.split(' ').at(-1)+'.{0,70}took no part','i').test(c.decision.compositionText))).map(o=>({...o,authored:o.author===name,readId:(opinionSections[c.id]||[]).find(d=>d.opinionAuthor===o.author&&d.opinionType===o.type)?.id||o.documentId}))}
function questionHTML(raw){if(!raw)return '<p class="qp-text">See the petition for the questions presented.</p>';const m=/The questions? presented (?:is|are)[:\s]+/i.exec(raw);if(!m||m.index<100)return `<div class="qp-text">${esc(raw)}</div>`;const question=raw.slice(m.index+m[0].length).trim();return `<div class="qp-text">${esc(question)}</div><details class="question-context"><summary>Background</summary><p>${esc(raw.slice(0,m.index).trim())}</p></details>`}




function homePage(){return renderHome(homepageContent(),featuredCaseIndex,personalLinks())}
function workspaceDock(){const entries=Object.entries(state.workspaces||{}).filter(([id,w])=>caseMap.has(id)&&w.tabs?.some(tab=>docs.has(tab)));return entries.length?`<nav class="workspace-dock" aria-label="Reading"><span class="workspace-dock-label">Reading</span>${entries.map(([id,w])=>`<div class="workspace-task ${state.route==='reader'&&state.workspaceId===id?'active':''}">${button(`<span>${esc(caseMap.get(id).name)}</span>`,'workspace',id,'workspace-resume',`aria-label="${state.route==='reader'&&state.workspaceId===id?'Minimize':'Resume'} ${esc(caseMap.get(id).name)}" title="${esc(caseMap.get(id).name+'\n'+w.tabs.map(t=>documentLabel(ds(t))).join('\n'))}"`)}${button(icon('close'),'workspace-close',id,'workspace-close',`aria-label="Close reader for ${esc(caseMap.get(id).name)}"`)}</div>`).join('')}</nav>`:''}
function saveWorkspace(){if(!state.workspaceId)return;state.workspaces=state.workspaces||{};if(!state.tabs.length){delete state.workspaces[state.workspaceId];return}state.workspaces[state.workspaceId]=Object.fromEntries(workspaceFields.map(k=>[k,structuredClone(state[k]??(k==='tabs'||k==='refs'||k==='pdfDocs'?[]:null))]))}
function switchWorkspace(id){if(state.workspaceId===id)return;saveWorkspace();const w=state.workspaces[id]||{tabs:[],active:null,split:null,refs:[],ref:null,side:false,tool:'info',docGroup:'All',pdfDocs:[],tabCases:{}};state.workspaceId=id;for(const k of workspaceFields)state[k]=structuredClone(w[k]??(k==='tabs'||k==='refs'||k==='pdfDocs'?[]:k==='tabCases'?{}:null));state.caseId=id}
function locationKey(){const q=new URLSearchParams();let path=state.route;if(path==='cases'){if(state.termView==='all')q.set('view','all');else{if(state.termExplicit)q.set('term',state.browseTerm);if(state.termChooserOpen)q.set('view','terms')}if(state.sitting)q.set('sitting',state.sitting);if(state.termArea)q.set('area',state.termArea)}if(path==='orders'){q.set('term',state.ordersTerm||currentTerm.term);if(state.ordersQuery)q.set('q',state.ordersQuery);if(state.orderKind)q.set('type',state.orderKind)}if(path==='applications'){
 if(state.applicationTerm)q.set('term',state.applicationTerm);
 if(state.applicationRelief)q.set('relief',state.applicationRelief);
 if(state.applicationOutcome)q.set('outcome',state.applicationOutcome)}
 if(['amici','advocates','justices','areas'].includes(path)&&state.entityQuery)q.set('q',state.entityQuery);
 if(path==='case'){path+='/'+encodeURIComponent(state.caseId);if(state.caseSection)q.set('section',state.caseSection)}if(path==='profile'){path+='/'+encodeURIComponent(state.profileType)+'/'+encodeURIComponent(state.profileName);if(state.profileTerm&&state.profileTerm!=='all')q.set('term',state.profileTerm)}if(state.route==='reader'){path+='/'+encodeURIComponent(state.workspaceId||state.caseId);if(state.active)q.set('doc',state.active);
 if(state.pdfDocs?.includes(state.active))q.set('mode','pdf');
 if(explicitTarget?.id===state.active&&explicitTarget){q.set('page',String(explicitTarget.page+1));if(explicitTarget.offset!=null)q.set('offset',String(explicitTarget.offset))}
 if(state.split){q.set('split',state.split);if(state.paneOrder?.[1]===state.active)q.set('focus','right')}}if(['cases','applications'].includes(state.route)&&state.query)q.set('q',state.query);return '#/'+path+(q.size?'?'+q:'')}
function syncLocation(replace=false){
 if(!historyReady||restoringHistory)return;
 const next=locationKey();
 if(location.hash===next)return;
 const reader=state.route==='reader';
 const entry=reader?{returnTo:readerReturnLocation,readerSteps:readerReturnLocation?1+(history.state?.readerSteps||0):0}:null;
 if(replace)history.replaceState(history.state,'',next);
 else history.pushState(entry,'',next);
}
function decodeRoutePart(part){try{return decodeURIComponent(part)}catch{return part}}
function readLocation(){const [path,query='']=location.hash.replace(/^#\/?/,'').split('?'),parts=path.split('/').map(decodeRoutePart),q=new URLSearchParams(query);state.route=['home','about','terms','orders','applications','cases','case','reader','profile','areas','justices','advocates','amici','library'].includes(parts[0])?parts[0]:'home';if(state.route==='cases'||state.route==='terms'){const year=Number(state.route==='terms'?parts[1]:q.get('term'));state.termExplicit=termYears().includes(year);state.termChooserOpen=q.get('view')==='terms'||state.route==='terms'&&!parts[1];state.route='cases';state.browseTerm=state.termExplicit?year:termYears()[0];state.sitting=q.get('sitting')||defaultSitting(state.browseTerm);state.termView=q.get('view')==='all'?'all':'sittings';state.argumentMonth='';state.termArea=q.get('area')||''}if(state.route==='orders'){state.ordersTerm=Number(q.get('term'))||currentTerm.term;state.ordersQuery=q.get('q')||'';state.orderKind=q.get('type')||''}if(state.route==='applications'){const year=Number(q.get('term'));state.applicationTerm=q.get('term')==='all'?'all':termYears(true).includes(year)?year:currentTerm.term;state.termChooserOpen=false;state.applicationStatus='';state.applicationOutcome=q.get('outcome')||'';state.applicationRelief=q.get('relief')||'';state.query=q.get('q')||''}if(state.route==='case'){
 if(!caseMap.has(parts[1])){state.route='cases';state.query=parts[1]||'';state.termView='all';state.termArea='';return}
 state.caseId=parts[1];if(getCase()?.collectionOnly)state.route='orders';state.caseSection=q.get('section')||'Decision'}if(state.route==='profile'){state.profileType=['areas','justices','advocates','amici'].includes(parts[1])?parts[1]:'justices';state.profileName=parts[2]||'';state.profileTerm=termYears().includes(Number(q.get('term')))?q.get('term'):'all';state.participation='all'}explicitTarget=null;
 if(state.route==='reader'){
 readerReturnLocation=history.state?.returnTo||'';
 if(!caseMap.has(parts[1])){state.route='cases';state.termView='all';return}switchWorkspace(parts[1]);state.caseId=parts[1];const id=canonicalDocId(q.get('doc'));
 if(q.has('doc')&&!docs.has(id)){state.route=getCase()?.collectionOnly?'orders':'case';state.caseSection='Decision';toast('This document is unavailable. Browse the case materials.');return}
 if(id&&docs.has(id)){
 if(q.has('page')&&/^[1-9]\d*$/.test(q.get('page')))explicitTarget={id,page:Number(q.get('page'))-1,offset:q.has('offset')?Math.max(0,Number(q.get('offset'))||0):null};
 if(ds(id)?.scanOnly||q.has('mode')){state.pdfDocs=(state.pdfDocs||[]).filter(x=>x!==id);if(ds(id)?.scanOnly||q.get('mode')==='pdf')state.pdfDocs.push(id)}
 const owner=documentCaseId(id,parts[1])||parts[1];if(owner!==state.workspaceId){state.tabs=state.tabs.filter(x=>x!==id);saveWorkspace();switchWorkspace(owner);state.caseId=owner}if(!state.tabs.includes(id))state.tabs.push(id);state.active=id;state.tabCases[id]=owner;const split=canonicalDocId(q.get('split'));state.split=split&&split!==id&&docs.has(split)&&documentCaseId(split,owner)===owner?split:null;if(state.split){if(!state.tabs.includes(split))state.tabs.push(split);state.tabCases[split]=owner;state.paneOrder=q.get('focus')==='right'?[split,id]:[id,split]}else state.paneOrder=null}}if(state.route==='cases')state.query=q.get('q')||'';if(['amici','advocates','justices','areas'].includes(state.route))state.entityQuery=q.get('q')||''}
window.addEventListener('popstate',restoreRoute);
document.addEventListener('submit',e=>{if(e.target.id==='home-search-form'){e.preventDefault();state.query=document.querySelector('#home-search').value;route('cases')}});


const displayMaps=new Map(),readingCache=new Map(),runningLineCache=new WeakMap();
function noteMatches(n,id){
  if((n.sourceDocId||n.docId)!==annotationSourceId(id) && !(!n.sourceDocId&&n.docId===id&&!ds(id)?.timedSession))return false;
  const d=ds(id);
  if(n.pdfVersion && n.pdfVersion!==(d?.sourceSha256||d?.revisionSourceUrl||d?.sourceUrl))return false;
  if(n.pdfFingerprint && state.pdfDocs?.includes(id) && pdfFingerprints.get(id)!==n.pdfFingerprint)return false;
  if(d?.readerContent && n.sourceDocId===id+'@reader-'+d.readerContent.revision)return true;
  const data=docCache.get(n.sourceDocId)||docCache.get(id);
  if(!n.anchors?.length)return !n.pdfRects?.length || !!n.pdfFingerprint || !!n.pdfVersion;
  return n.anchors.every(a=>anchorVerified(a,data?.pages?.[a.page]?.text));
}
function lowerBound(map,value){let lo=0,hi=map.length;while(lo<hi){const mid=(lo+hi)>>1;if(map[mid]<value)lo=mid+1;else hi=mid}return lo}
function normalizedMargin(s){return s.replace(/\d+/g,'#').replace(/\s+/g,' ').trim()}
function runningLines(data){if(runningLineCache.has(data))return runningLineCache.get(data);const counts=new Map();for(const p of data.pages){const lines=p.text.split('\n').map(x=>x.trim()).filter(Boolean);for(const t of new Set([...lines.slice(0,4),...lines.slice(-3)].map(normalizedMargin)))if(t.length>5&&t.length<100)counts.set(t,(counts.get(t)||0)+1)}const repeated=new Set([...counts].filter(([s,n])=>n>=Math.max(3,Math.ceil(data.pages.length*.18))).map(([s])=>s));runningLineCache.set(data,repeated);return repeated}
function readingText(raw,id,page,data,start=0,end=raw.length,includeFootnotes=false,registerDisplayMap=true){
 if(ds(id)?.editorContent){const text=raw.slice(start,end),map=Array.from({length:text.length},(_,i)=>start+i);if(registerDisplayMap)displayMaps.set(id+':'+page,map);return {text,map}}
 const mapKey=id+':'+page+(includeFootnotes?':fn:'+start:''),key=mapKey+':'+start+':'+end;if(readingCache.has(key)){const c=readingCache.get(key);if(registerDisplayMap)displayMaps.set(mapKey,c.map);return c}
 if(ds(id)?.type==='Statute'){
    const text=raw.slice(start,end),map=Array.from({length:text.length},(_,i)=>start+i);
    if(registerDisplayMap)displayMaps.set(mapKey,map);readingCache.set(key,{text,map});return {text,map};
 }
 const structure=structureFor(id,data);if(!includeFootnotes){if(page<structure.bodyStart.page)return {text:'',map:[]};if(page===structure.bodyStart.page)start=Math.max(start,structure.bodyStart.offset)}const all=[...raw.matchAll(/[^\n]*(?:\n|$)/g)].filter(m=>m[0]),lines=[];
 const isTranscript=category(ds(id))==='Argument';
 for(let i=0;i<all.length;i++){
  const m=all[i];let value=m[0].replace(/\n$/,''),a=m.index,b=a+value.length;if(b<=start||a>=end)continue;if(!includeFootnotes&&structure.omitRanges.some(r=>r.page===page&&a>=r.start&&b<=r.end&&(r.expectedText===undefined||raw.slice(r.start,r.end)===r.expectedText)))continue;if(!includeFootnotes&&layoutPage(id,page)?.footnotes?.some(f=>a>=f.start&&a<f.end))continue;
  if(a<start){value=value.slice(start-a);a=start}if(b>end)value=value.slice(0,end-a);
  const leading=value.match(/^\s*/)[0].length;a+=leading;value=value.trim();
  const edge=i<5||i>=all.length-4,verifiedHeading=structure.headings.some(h=>h.page===page&&Math.abs(h.start-a)<3);
  if(!value){lines.push({text:'',at:a});continue}
  const folio = value.replace(/^\((.+)\)$/, '$1');
  if (edge && !verifiedHeading && /^[ivxlcdm]+$/.test(folio) && folio === data.pages[page]?.label) continue;
  if(edge&&!verifiedHeading&&(/^(?:USCA\d+ Case:|Page Proof Pending Publication|Cite as:|OCTOBER TERM,?\s+\d|Heritage Reporting Corporation|Official - Subject to Final Review)/i.test(value)||/^\d{1,4}$/.test(value)||/^(?:Opinion of the Court|Opinion of (?:[A-Z][a-z]+|[A-Z]+),?\s+(?:C\.\s*)?J\.|Syllabus|(?:[A-Z][a-z]+|[A-Z]+),?\s+J\.,?\s+(?:concurring|dissenting))$/i.test(value)))continue;
  if(edge&&!verifiedHeading&&(/^(?:\d+\s+)?[A-Z][A-Z ,.'’\-]+\s+v\.\s+[A-Z][A-Z ,.'’\-]+(?:\s+\d+)?$/.test(value)))continue;
  if(isTranscript){const number=value.match(/^\d{1,2}\s+/);if(number){a+=number[0].length;value=value.slice(number[0].length)}}
  lines.push({text:value,at:a});
 }
 let text='',map=[],previous='',previousAt=-1,blank=false;
 function add(str,at){text+=str;for(let j=0;j<str.length;j++)map.push(at+j)}
 for(const line of lines){if(!line.text){blank=true;continue}const t=line.text;
  const heading=structure.headingMode==='verified'?structure.headings.some(h=>h.page===page&&line.at>=h.start&&line.at<h.end):/^(?:[IVXLC]+|[A-H]|\d{1,2})\.?$/.test(t)||(/^[A-Z\s\d.,:;()'’—–-]{4,85}$/.test(t)&&/[A-Z]{3}/.test(t));
  const prevHeading=structure.headingMode==='verified'?structure.headings.some(h=>h.page===page&&previousAt>=h.start&&previousAt<h.end):/^(?:[IVXLC]+|[A-H]|\d{1,2})\.?$/.test(previous)||(/^[A-Z\s\d.,:;()'’—–-]{4,85}$/.test(previous)&&/[A-Z]{3}/.test(previous));
  const sameHeading=structure.headings.some(h=>h.page===page&&line.at>h.start&&line.at<h.end);const isLayoutStart=layoutPage(id,page)?.paragraphStarts?.some(n=>n>=line.at-3&&n<=line.at+3);const paragraph=!sameHeading&&((structure.paragraphStarts||[]).some(p=>p.page===page&&p.start===line.at&&raw.slice(p.start,p.end)===p.expectedText)||isLayoutStart||blank||heading||prevHeading||(/^\(?[a-z0-9]{1,2}[.)]\s/.test(t)&&!/^n\.\s*\d/.test(t))||(isTranscript&&/^(?:JUSTICE|CHIEF JUSTICE|MR\.|MS\.|MRS\.)\s/.test(t)));
  if(text){if(text.endsWith('-')&&/^[a-z]/.test(t)&&!paragraph){text=text.slice(0,-1);map.pop()}else{const sep=paragraph?'\n\n':' ';text+=sep;for(let j=0;j<sep.length;j++)map.push(Math.max(map.at(-1)||0,line.at-1))}}
  add(t,line.at);previous=t;previousAt=line.at;blank=false;
 }
 let result=normalizeReadingTypography(text,map);result=repairReading(result,structure.repairs.filter(r=>r.page===page),raw);result=tidyHeadingSpace(result,structure.headings.filter(h=>h.page===page).map(h=>extendHeadingMarker(h,structure)));result=tidyFootnoteMarkers(result,(structure.footnoteMarkers||[]).filter(m=>m.page===page));result=preserveCounselBlocks(result,raw,(structure.counselBlocks||[]).filter(b=>b.page===page&&b.start>=start&&b.end<=end));readingCache.set(key,result);if(registerDisplayMap)displayMaps.set(mapKey,result.map);return result;
}
// Source-pinned signature layouts keep their exact whitespace and source anchors.
function preserveCounselBlocks(value,raw,blocks){let {text,map}=value;for(const block of [...blocks].sort((a,b)=>b.start-a.start)){if(raw.slice(block.start,block.end)!==block.expectedText)continue;const a=lowerBound(map,block.start),b=lowerBound(map,block.end);if(b<=a)continue;const literal=raw.slice(block.start,block.end);text=text.slice(0,a)+literal+text.slice(b);map=[...map.slice(0,a),...Array.from({length:literal.length},(_,i)=>block.start+i),...map.slice(b)];}return {text,map};}
function verifiedCounselBlocks(id,page){const data=docCache.get(id),raw=data?.pages[page]?.text;return (structureFor(id,data).counselBlocks||[]).filter(b=>b.page===page&&typeof raw==='string'&&raw.slice(b.start,b.end)===b.expectedText);}

// CSS repositions verified column cells, but DOM/source text stays in original order.
function counselGridCells(id,page,map){const cells=[];for(const block of verifiedCounselBlocks(id,page)){if(!Array.isArray(block.columnBreaks))continue;let offset=block.start;const lines=block.expectedText.match(/[^\n]*(?:\n|$)/g).filter(Boolean);if(lines.length!==block.columnBreaks.length||lines.length>64)continue;for(let row=0;row<lines.length;row++){const line=lines[row],split=block.columnBreaks[row],end=offset+line.length;if(split!==null&&(!Number.isInteger(split)||split<0||split>line.length)){offset=end;continue}for(const [start,finish,side]of (split===null?[[offset,end,'full']]:[[offset,offset+split,'left'],[offset+split,end,'right']])){const a=lowerBound(map,start),b=lowerBound(map,finish);if(b>a)cells.push({start:a,end:b,side,row});}offset=end;}}return cells;}

function paneTools(id,second){const d=ds(id),data=docCache.get(id),pdf=state.pdfDocs?.includes(id)||!d.textPath,range=d.sourceRange;return `<span class="reading-format">${pdf?'Original PDF':'Reading view'}</span>${!pdf&&data?`<label class="page-jump-label">Source p. <input type="number" min="${(range?.startPage||0)+1}" max="${range?(range.endPage+(range.endOffset?1:0)):data.pages.length}" value="${Number(state.positions[id]?.page??range?.startPage??0)+1}" data-page-input="${esc(id)}" aria-label="Jump to source page"></label>`:''}${d.textPath?button(pdf?'Reading view':'Original PDF','pdf-toggle',id):''}${second?button(icon('close'),'single','','',`aria-label="Close split view"`):state.split?button('Switch pane','swap','','mobile-switch'):''}`}
let marginFrame;
function scheduleMargins(){
  cancelAnimationFrame(marginFrame);
  marginFrame=requestAnimationFrame(()=>{
    for(const mark of app.querySelectorAll('mark[data-annotation]')){
      mark.tabIndex=0;mark.setAttribute('role','button');
      mark.setAttribute('aria-label','Edit highlight: '+mark.textContent.slice(0,80));
    }
    layoutMargins();
  });
}
document.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ') && e.target.matches('mark[data-annotation]')){
    e.preventDefault();showNoteEditor(e.target,e.target.dataset.annotation);
  }
});
// Use the first rendered line, not an inline element's multi-line bounding box.
function marginAnchor(el,origin){const range=document.createRange();range.selectNodeContents(el);const rect=[...range.getClientRects()].find(r=>r.height&&r.width)||el.getBoundingClientRect();return rect.top+rect.height/2-origin}
function layoutMargins(){
 document.querySelectorAll('.document-body').forEach(article=>{
  const aside=article.querySelector('.document-margin');if(!aside)return;aside.replaceChildren();
  const origin=article.getBoundingClientRect().top,seen=new Set(),rows=[];
  const add=(el,key,html)=>{const center=marginAnchor(el,origin);let row=rows.find(r=>Math.abs(r.center-center)<6);if(!row){row={center,items:[],keys:new Set()};rows.push(row)}if(row.keys.has(key))return;row.keys.add(key);seen.add(key);row.items.push(html)};
  if(state.marginNotes){
   for(const el of article.querySelectorAll('.page-text [data-annotation],.page-text .citation,.reader-edit-content .citation')){
    const noteId=el.dataset.annotation,key=noteId||el.dataset.refKey;if(!key)continue;
    if(noteId){const n=state.notes.find(n=>n.id===noteId);add(el,'note:'+key,button(icon(n?.comment?'note':'highlight')+`<span class="margin-label">${esc(n?.comment||'Highlight')}</span>`,'edit-margin-note',noteId,'margin-note',`aria-label="${esc(n?.comment||'Highlight')}" title="${esc(n?.comment||'Highlight')}" data-note-preview="${esc(noteId)}"`))}
    else{if(matchMedia('(max-width:760px)').matches||seen.has('ref:'+key))continue;const ref=refsIndex.get(key),number=ref?.number||el.dataset.refNumber;add(el,'ref:'+key,`<button class="margin-reference" data-ref-key="${esc(key)}" aria-label="Preview ${esc(el.textContent)}" title="${esc(el.textContent)}">${icon('book')}${number?`<small>${esc(number)}</small>`:''}<span class="margin-label">${esc(el.textContent)}</span></button>`)}
   }
   for(const n of state.notes.filter(n=>noteMatches(n,article.dataset.document)&&!seen.has('note:'+n.id))){const target=article.querySelector(`.page-text[data-page="${n.page??0}"]`);if(target)add(target,'note:'+n.id,button(icon('note')+`<span class="margin-label">${esc(n.comment||'Note')}</span>`,'edit-margin-note',n.id,'margin-note',`data-note-preview="${esc(n.id)}" aria-label="Open note" title="${esc(n.comment||'Note')}"`))}
   let bottom=0;
   for(const row of rows.sort((a,b)=>a.center-b.center)){
    const item=document.createElement('div');item.className='margin-item';item.innerHTML=row.items.join('');aside.append(item);
    const top=Math.max(0,row.center-item.offsetHeight/2,bottom);item.style.top=top+'px';bottom=top+item.offsetHeight+2;
   }
  }
  article.querySelectorAll('.page-marker').forEach(m=>{const text=m.nextElementSibling;if(text){const r=document.createRange();r.selectNodeContents(text);if(text.firstChild)r.setEnd(text.firstChild,text.firstChild.nodeType===3?Math.min(1,text.firstChild.length):0);m.style.top=(r.getBoundingClientRect().top-origin)+'px'}});
 });positionSelection();
}
window.addEventListener('resize',scheduleMargins);
document.fonts?.ready.then(scheduleMargins);
document.fonts?.addEventListener('loadingdone',scheduleMargins);

async function init(){try{
 loadedContentBase=await readContentBase().catch(()=>null);
 const names=['catalog','reader-assets/index','reader-assets/arguments','pdf-paths','reference-summaries','case-display','profiles','opinion-sections','justice-quotes','justice-signatures','current-term','current-text-index','case-issues','court-photo','collection-photo','verified-votes','case-milestones','record-supplement','opinion-section-overrides','current-areas','term-benches','court-orders','advocate-portraits','opinion-figures'];
 const [values,inventory]=await Promise.all([Promise.all(names.map(name=>sourceJSON('data/'+name+'.json'))),sourceJSON('data/prepared-documents.json')]);
 preparedDocuments=inventory;
 let overrides,photos;
 [catalog,readerAssetsIndex,argumentAlignment,pdfPaths,referenceSummaries,caseDisplay,profiles,opinionSections,justiceQuotes,justiceSignatures,currentTerm,currentTextIndex,caseIssues,courtPhoto,collectionPhoto,verifiedVotes,milestones,recordSupplement,overrides,currentAreas,termBenches,courtOrders,photos,opinionFigures]=values;
 Object.assign(opinionSections,overrides);
 for(const [name,photo] of Object.entries(photos))profiles[name]={name,type:'advocate',...profiles[name],...photo};
 for(const list of Object.values(opinionSections)){
   for(const section of list){
     const parent=section.parentDocumentId;
     if(parent&&(!splitParents.has(parent)||section.opinionType==='Opinion of the Court'))splitParents.set(parent,section.id);
   }
 }
 cases=[...catalog.cases,...(currentTerm.cases||[])].map(mergeCaseSources).map(c=>({...c,id:String(c.id||c.docket),docket:String(c.docket||c.id),documents:(c.documents||[]).map(d=>({...d,...(currentTextIndex[d.id]||{}),id:String(d.id),caseId:String(c.id||c.docket)}))}));caseMap=new Map(cases.map(c=>[c.id,c]));docs=new Map(cases.flatMap(c=>c.documents).map(d=>[d.id,d]));for(const d of catalog.authorities||[])docs.set(d.id,d);for(const list of Object.values(opinionSections))for(const d of list)docs.set(d.id,d);for(const c of cases){const cite=validCitation(c);if(cite&&!caseByCitation.has(authorityKey(cite)))caseByCitation.set(authorityKey(cite),c);const opinion=c.documents.find(d=>category(d)==='Decision'&&d.textPath);if(opinion&&c.citation)opinion.citation=c.citation}registerCourtOrders();registerReferenceSummaries();registerTimedTranscripts();normalizeReaderDocuments();state.notes=state.notes.filter(meaningfulNote);for(const [id,path]of Object.entries(pdfPaths))if(docs.has(id)&&!docs.get(id).pdfPath)docs.get(id).pdfPath=path;if(location.hash.startsWith('#/reader'))await loadExtendedAuthorities();state.pdfDocs=(state.pdfDocs||[]).filter(id=>embeddedPDF(ds(id))&&state.documentFormats?.[id]==='pdf');for(const w of Object.values(state.workspaces))w.pdfDocs=(w.pdfDocs||[]).filter(id=>embeddedPDF(ds(id))&&state.documentFormats?.[id]==='pdf');state.tabs=state.tabs.filter(id=>docs.has(id));if(!docs.has(state.active))state.active=state.tabs[0]||null;if(!docs.has(state.split))state.split=null;if(!caseMap.has(state.caseId))state.caseId=cases[0]?.id;state.saved=state.saved.filter(id=>caseMap.has(id));state.recents=state.recents.filter(id=>docs.has(id));for(const ref of state.refs){ref.canonical=ref.canonical||ref.summary?.citation;refsIndex.set(ref.key,ref)}document.title='Decisum · U.S. Supreme Court';if(!state.workspaceId&&state.tabs.length){state.workspaceId=state.tabCases[state.active]||ds(state.active)?.caseId;saveWorkspace()}for(const [id,w] of Object.entries(state.workspaces)){w.tabs=(w.tabs||[]).filter(id=>docs.has(id));if(!docs.has(w.active))w.active=w.tabs[0]||null;if(!docs.has(w.split))w.split=null}restoringHistory=true;readLocation();restoringHistory=false;history.replaceState(history.state,'',locationKey());historyReady=true;document.documentElement.style.setProperty('--reader-size',state.textSize+'px');if(loadedContentBase&&await readContentBase().catch(()=>null)!==loadedContentBase)loadedContentBase=null;captureImportedContent();appReady=true;render();initializeAccount();window.dispatchEvent(new Event('ninefold:ready'));window.__court={get state(){return state},get catalog(){return catalog},get docs(){return docs},get cache(){return docCache}}}catch(e){sourceFailed=true;window.dispatchEvent(new Event('ninefold:failed'));console.error(e)}}

document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.term-case')){e.preventDefault();e.target.click()}});
let preparedDocuments={},opinionFigures={},readerAssetsIndex={},readingLayout={},argumentAlignment={},pdfPaths={},readerStructure={},referenceSummaries={},selectionRange=null,peekAnchor=null,readerMenu=null,readerMenuTrigger=null;
let audioSession=null,followTranscript=state.followAudioText!==false,documentPlayback=null,playbackExpanded=false,playbackOptionsOpen=false,lastSpokenKey=null,argumentError=null;
const pdfCache=new Map(),pdfLoading=new Map();
function layoutPage(id,page){const key=textSourceId(id),layout=readingLayout[key]?.[page]||{},footnotes=readerStructure[key]?.footnotes?.filter(f=>f.page===page);return footnotes?.length?{...layout,footnotes}:layout}
function documentLabel(d){if(!d)return 'Document';if(d.editorTitle)return d.title;if(d.timedSession)return d.title;if(category(d)==='Argument')return 'Transcript';if(/per curiam/i.test(d.opinionType||''))return 'Opinion of the Court';if(!d.sourceRange&&Object.values(opinionSections).some(list=>list.some(x=>x.parentDocumentId===d.id)))return 'Syllabus & Opinions';return d.title}
function readerDocumentInfo(d){
 if(!d)return '<p class="small muted">Open a document to see its information.</p>';
 const prepared=preparedDocument(d.id),c=contextCase(d.id),author=d.opinionAuthor||d.author||prepared?.author;
 const rows=[['Type',d.opinionType?'Opinion':d.type||category(d)],['Date',d.date?date(d.date):prepared?.date?date(prepared.date):''],['Author',/^per curiam$/i.test(author||'')?'Per Curiam':author],['Joined by',prepared?.joinedBy],['Participation',prepared?.participation],['Filed by',d.filedBy||d.partyName],['Counsel of record',d.counselOfRecord||prepared?.counselOfRecord],['Signatories',d.signatories],['Source pages',d.pageCount||docCache.get(d.id)?.pages.length]];
 const value=v=>Array.isArray(v)?v.map(x=>typeof x==='string'?x:x.name).filter(Boolean).join(', '):typeof v==='object'?v?.name||'':v;
 const source=d.sourceUrl||prepared?.sourceUrl;
 return `<div class="document-information"><h2>${esc(prepared?.title||documentLabel(d))}</h2>${c?`<p class="document-info-case">${esc(c.name)}</p>`:''}<div class="document-audio-status">${audioAvailability(d)}<span>${audioAvailable(d)?documentRecording(d.id)?'Generated narration · Two voices':'Oral argument recording':'Audio unavailable'}</span></div><dl>${rows.filter(([,v])=>value(v)).map(([label,v])=>`<dt>${esc(label)}</dt><dd>${esc(value(v))}</dd>`).join('')}</dl>${documentRecording(d.id)?`<div class="document-info-audio">${button(icon('audio')+'Open narration','document-listen',d.id,'outline')}</div>`:''}<div class="document-info-links">${source?external(source,/\.pdf(?:$|[?#])/i.test(source)?'Original PDF':d.timedSession?'Oyez source':'Official source').replace('class="external"','class="external" data-open-original'):''}${prepared?.revisionSourceUrl?external(prepared.revisionSourceUrl,'Revised PDF'):''}${embeddedPDF(d)&&!source?button(isPDF(d.id)?'Reading view':'View PDF','pdf-toggle',d.id,'listbutton'):''}</div></div>`;
}
function preparedBlocks(id,data,body){
 return preparedReading(body,{pages:data.pages,structure:structureFor(id,data),layout:readingLayout[textSourceId(id)]||{},brief:['Certiorari','Merits','Amicus'].includes(category(ds(id)))});
}
function preparedDocumentHTML(id,data){
 const prepared=preparedDocument(id),d=ds(id),body=preparedTextCache.get(prepared.textPath);
 if(!body)return '<div class="loading">Opening document…</div>';
 const figures=opinionFigures[id]||opinionFigures[textSourceId(id)],placed=new Set(),figuresByParagraph=new Map();
 for(const figure of figures?.figures||[]){const index=figureParagraphIndex(figure,body.paragraphs);if(!figuresByParagraph.has(index))figuresByParagraph.set(index,[]);figuresByParagraph.get(index).push(figure);}
 const markedPages=new Set();
 const pageMarker=page=>{if(markedPages.has(page))return '';markedPages.add(page);const source=data.pages[page];return `<span class="page-marker" data-marker-page="${page}" aria-hidden="true">${esc(printedPageLabel(source,page))}</span>`;};
 const sourceAnchorHTML=(anchor,key)=>{
  const map=Array.from({length:anchor.text.length},(_,index)=>anchor.start+index);displayMaps.set(key,map);
  return `<span class="source-page" data-page="${anchor.page}">${pageMarker(anchor.page)}<span class="page-text" data-text-doc="${esc(id)}" data-page="${anchor.page}" data-map-key="${esc(key)}">${renderText(anchor.text,id,anchor.page,map,key,[])}</span></span>`;
 };
 const blocks=preparedBlocks(id,data,body);
 const paragraphs=blocks.map((paragraph,index)=>{const segments=numberedParagraph(paragraph.segments.map(part=>({...part,citations:readingCitationRanges(part.text,id,part.page,part.map,part.citations)})));const content=segments.map((part,segment)=>{
  const key=id+':prepared:'+index+':'+segment;displayMaps.set(key,part.map);
  return `<span class="source-page" data-page="${part.page}">${pageMarker(part.page)}<span class="page-text" data-text-doc="${esc(id)}" data-page="${part.page}" data-map-key="${key}">${renderText(part.text,id,part.page,part.map,key,[],part,true)}</span></span>`;
 }).join('');
 if(paragraph.kind==='heading'){const level=paragraph.heading?.level||0,tag=level?'h3':'h2';return `<${tag} class="prepared-section-heading reader-section-heading ${level?'minor':''}">${content}</${tag}>`;}
 const text=paragraph.kind==='quote'?`<blockquote class="prepared-quotation"><p class="prepared-paragraph">${content}</p></blockquote>`:`<p class="prepared-paragraph">${content}</p>`;
 const matches=paragraph.paragraphs.flatMap(i=>figuresByParagraph.get(i)||[]).filter(figure=>!placed.has(figure.id));
 if(matches.length){for(const figure of matches)placed.add(figure.id);if(matches.length===1&&paragraph.text.trim()===matches[0].caption.text.trim())return readerFigureHTML(matches[0],text);return matches.map(figure=>readerFigureHTML(figure,'')).join('')+text;}
 return paragraph.kind==='footnote'?`<aside class="prepared-footnote"${paragraph.citationOnly?' data-citation-only':''} aria-label="Footnote ${esc(paragraph.label)}"><h3>Footnote ${esc(paragraph.label)}</h3>${text}</aside>`:text;}).join('');
 const appendix=(figures?.figures||[]).filter(figure=>!placed.has(figure.id));
 const appendixHTML=appendix.length?(figures.appendixHeading?`<h2 class="prepared-section-heading">${sourceAnchorHTML(figures.appendixHeading,id+':figure-heading')}</h2>`:'')+appendix.map(figure=>readerFigureHTML(figure,sourceAnchorHTML(figure.caption,id+':figure:'+figure.id))).join(''):'';
 return `<article class="document-body prepared-document ${state.pageMarkers?'show-page-markers':''} ${state.marginNotes?'show-margin-notes':''}" data-document="${esc(id)}"><header class="document-title"><h1>${esc(prepared.title||documentLabel(d))}</h1>${prepared.author&&!(prepared.title||documentLabel(d)).toLowerCase().includes(prepared.author.toLowerCase())?`<p>${esc(prepared.author)}</p>`:''}</header>${paragraphs}${appendixHTML}<aside class="document-margin" aria-label="Notes and references"></aside></article>`;
}

function readerCaseInfo(c) {
  if(c?.collectionOnly)return `<h3>${esc(c.name)}</h3>${button('Browse orders','route','orders','listbutton')}${external(c.sourceUrl,'Official order lists')}`;
  if (!c) return '';
  const vote = verifiedVotes[c.id];
  const areas = caseAreas(c);
  const dates = [['Review Granted', c.granted], ['Argued', c.argued], ['Decided', c.decided]].filter(([,value]) => value);
  const groups = (vote?.groups || []).map(({label, names}) => `<section class="reader-vote-group"><h4>${esc(label)}</h4><ul>${names.map(name => {
    const label = name.replace(/,? Jr\.$/, '').split(' ').at(-1);
    return `<li>${button(portrait(name, 'reader-vote-portrait') + `<span>${esc(label)}</span>`, 'entity', 'justices|' + name, 'reader-voter', `title="${esc(name)}" aria-label="${esc(name)}"`)}</li>`;
  }).join('')}</ul></section>`).join('');
  return `<div class="reader-case-info">
    <h2>${esc(c.name)}</h2><div class="reader-case-meta"><span>No. ${esc(displayDocket(c.docket))}</span><a href="#/case/${encodeURIComponent(c.id)}">Case Page</a></div>
    ${areas.length ? `<div class="reader-case-areas">${areas.map(area => button(esc(area), 'entity', 'areas|' + area)).join('')}</div>` : ''}
    <h3>${esc(caseDisplay[c.id]?.outcomeLabel || outcomeLabel(c))}</h3>${caseDisplay[c.id]?.beneficiaryText?`<p class="judgment-beneficiary">${esc(caseDisplay[c.id].beneficiaryText)}</p>`:''}
    ${c.decision?.holding ? `<p>${esc(c.decision.holding)}</p>` : ''}
    ${dates.length ? `<dl class="reader-case-dates">${dates.map(([label,value]) => `<dt>${label}</dt><dd>${date(value)}</dd>`).join('')}</dl>` : ''}
    ${vote ? `<section class="reader-votes"><h3>Vote${vote.label && !/^unanimous$/i.test(vote.label) ? ' · ' + esc(vote.label) : ''}</h3>${votePortraits(c)}</section>` : ''}
  </div>`;
}

function readerDocuments(c, activeDoc) {
  if(c?.collectionOnly)return c.documents.map(d=>docRow(ds(d.id)||d)).join('');
  const emergency = isApplication(c);
  const order = emergency
    ? [['Decision','Orders & Opinions'],['Application','Application & Responses'],['Amicus','Amicus Briefs'],['Argument','Oral Argument'],['Appendices','Appendices'],['Lower courts','Lower Court']]
    : [['Decision','Opinions'],['Syllabus','Syllabus'],['Argument','Oral Argument'],['Certiorari','Certiorari'],['Merits','Merits Briefs'],['Amicus','Amicus Briefs'],['Appendices','Appendices'],['Lower courts','Lower-Court Opinions']];
  const documents = caseDocuments(c).filter(doc => !doc.auxiliary || materialGroup(doc)==='Lower courts');
  const groupFor = doc => {
    const group=materialGroup(doc);
    return emergency && (['Merits','Certiorari'].includes(group) || group==='Other' && /^(application|response|reply)/i.test(doc.title)) ? 'Application' : group;
  };
  const sections = order.map(([group,label]) => ({group, label, items: documents.filter(doc => groupFor(doc) === group)})).filter(section => section.items.length);
  const preferred = activeDoc && groupFor(activeDoc);
  const initial = sections.some(section => section.group === preferred) ? preferred : sections[0]?.group;
  const expanded = state.expandedDocGroups?.[c.id] ?? [initial];
  const sectionHTML = sections.map(({group,label,items}) => {
    const rows = items.map(doc => {
      const title = category(doc) === 'Amicus' ? amiciName(doc) : documentLabel(doc);
      const filed = doc.date && !['Decision','Argument','Syllabus'].includes(group);
      return `<div class="explorer-document"><button class="explorer-document-main" data-action="open" data-value="${esc(doc.id)}" ${doc.id === state.active ? 'aria-current="page"' : ''}><strong>${esc(title)}</strong>${filed ? `<small>Filed ${date(doc.date)}</small>` : ''}</button>
        ${button('⋯','document-menu',doc.id,'explorer-document-options',`aria-label="Options for ${esc(title)}"`)}
      </div>`;
    }).join('');
    return `<details class="explorer-section" data-doc-section="${esc(group)}" ${expanded.includes(group) ? 'open' : ''}><summary><svg aria-hidden="true" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg><span>${esc(label)}</span></summary>${rows}</details>`;
  }).join('');
  return `<div class="explorer-documents" data-case-docs="${esc(c.id)}">${sectionHTML}</div>`;
}
function sidebarContent(){const d=ds(state.active),c=contextCase(d?.id);
 if(state.tool==='info')return readerCaseInfo(c);
 if(state.tool==='document-info')return readerDocumentInfo(d);
 if(state.tool==='docs')return readerDocuments(c,d);
 if(state.tool==='contents'){const data=docCache.get(state.pdfDocs?.includes(d?.id)&&d?.pdfSourceId?d.pdfSourceId:d?.id);if(!data)return '<p class="small muted">Open a document to see its contents.</p>';if(!d.readerContent&&category(d)==='Argument'&&!d.timedSession&&!state.pdfDocs?.includes(d.id))return exchangeButton(d)+'<p class="small muted">Transcript only. No synchronized times.</p>';if(!d.readerContent&&d.timedSession&&!state.pdfDocs?.includes(d.id))return exchangeButton(d)+`<nav class="conversation-contents" aria-label="Argument sections">${argumentChapterLinks(d)}</nav>`;const headings=d.readerContent&&!state.pdfDocs?.includes(d.id)?readerOutline(d.readerContent):contentsFor(d,data),pdf=state.pdfDocs?.includes(d.id),count=d.sourceRange?d.sourceRange.endPage+(d.sourceRange.endOffset?1:0):data.pages.length;return `${pdf&&!nativePDF(d.id)?`<div class="document-navigation"><label>Page <input type="number" data-page-input="${esc(d.id)}" min="${(d.sourceRange?.startPage||0)+1}" max="${count}" value="${Number(state.positions[d.id+':pdf']?.page??d.sourceRange?.startPage??0)+1}" aria-label="Go to page"></label><span>of ${count}</span></div>`:''}<nav class="contents-outline" aria-label="Document sections">${headings.length?headings.map(h=>button(`<span class="contents-label">${esc(h.label||h.text)}</span>${h.excerpt?`<span class="contents-excerpt">${esc(h.excerpt)}</span>`:''}`,h.index===undefined?'heading-jump':'edited-heading',h.index===undefined?d.id+'|'+h.page+'|'+h.offset:String(h.index),'contents-entry '+(h.level?'subheading':'')+(h.level>1?' deeper':''))).join(''):'<p class="small muted">This document has no section headings.</p>'}</nav>`}
 if(state.tool==='notes'){const ns=state.notes.filter(n=>noteBelongsToDocument(n,state.active)&&(meaningfulNote(n)||n.id===state.focusedNote));return `<div class="notes-toolbar">${removedNotes.length?button('Undo removal','undo-note'):''}${button(icon('download'),'export','','',`aria-label="Export notes" title="Export notes"`)}</div>${ns.slice().reverse().map(n=>noteCard(n)).join('')||'<p class="small muted">Select text to highlight it or add a comment.</p>'}`}
 if(state.tool==='refs')return referencesSidebar();return ''}
function contentsFor(d,data){
 if(preparedDocument(d.id)){
  const body=preparedTextCache.get(preparedDocument(d.id).textPath);
  const headings=body?preparedOutline(preparedBlocks(d.id,data,body)):[];
  const appendix=(opinionFigures[d.id]||opinionFigures[textSourceId(d.id)])?.appendixHeading;
  if(appendix)headings.push({text:appendix.text,label:appendix.text,page:appendix.page,offset:appendix.start,level:0});
  return headings;
 }
 const structure=structureFor(d.id,data),range=d.sourceRange;return structure.headings.filter(h=>!range||(h.page>range.startPage||h.page===range.startPage&&h.start>=range.startOffset)&&(h.page<range.endPage||h.page===range.endPage&&h.start<range.endOffset)).filter(h=>!/^(?:table of (?:contents|authorities)|contents|authorities)$/i.test(h.text)).map(h=>({text:h.text,label:h.text,page:h.page,offset:h.start,level:h.level||0}));
}
function clearSelection(){selection=null;selectionRange=null;overlays.querySelector('.selection-tools')?.remove()}
function clearTransient(){overlays.querySelector('.global-search-dialog[open]')?.close();clearPeek();closeReaderMenu();clearSelection()}
function showSelectionTools(id,range){
 selectionRange=range.cloneRange();overlays.querySelector('.selection-tools')?.remove();
 const canRead=!!documentRecording(id)&&!!selection?.anchors?.length;
 const t=document.createElement('div');t.className='selection-tools';t.setAttribute('role','toolbar');t.setAttribute('aria-label','Annotate selection');
 t.innerHTML=`<div class="colors">${['yellow','blue','pink','mint'].map(c=>button('','highlight',c,'swatch '+c,`aria-label="Highlight ${c}" title="Highlight ${c}"`)).join('')}</div>
  ${button(icon('note')+'Comment','comment')}${canRead?button(icon('play')+'Read from here','read-selection'):''}
  ${button(icon('close'),'dismiss-selection','','','aria-label="Close annotation tools"')}`;
 t.addEventListener('mousedown',e=>e.preventDefault());
 const restore=()=>range.startContainer.parentElement?.closest('.doc-scroll')?.focus({preventScroll:true});
 t.addEventListener('focusin',()=>{t.dataset.visited='true'});
 t.querySelector('[data-action=dismiss-selection]').addEventListener('click',restore);
 t.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();restore();clearSelection();return}
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  const buttons=[...t.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);
  buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length].focus();
 });
 overlays.append(t);positionSelection();
}
function positionSelection(){
 const t=overlays.querySelector('.selection-tools');if(!t||!selectionRange)return;
 const scroll=selectionRange.startContainer.parentElement?.closest('.doc-scroll');
 if(!scroll?.isConnected){t.hidden=true;return}
 const bounds=scroll.getBoundingClientRect(),viewport=window.visualViewport;
 const y=viewport?.offsetTop||0,x=viewport?.offsetLeft||0,right=x+(viewport?.width||innerWidth),bottom=Math.min(bounds.bottom,y+(viewport?.height||innerHeight));
 const top=Math.max(y,bounds.top);
 const rects=[...selectionRange.getClientRects()].filter(r=>r.width>0&&r.height>0&&r.bottom>top&&r.top<bottom);
 t.hidden=!rects.length;if(t.hidden)return;
 const first=rects[0],last=rects.at(-1);
 const root=document.documentElement.getBoundingClientRect();
 t.style.maxWidth=Math.max(100,Math.min(root.width,right-x)-16)+'px';
 t.style.left=Math.max(x+8,Math.min(first.left-root.left,Math.min(root.width,right)-t.offsetWidth-8))+'px';
 const above=first.top-t.offsetHeight-12,below=last.bottom+12;
 t.style.top=Math.max(y+5,Math.min(above>=top+5?above:below,bottom-t.offsetHeight-5))+'px';
}
window.visualViewport?.addEventListener('resize',positionSelection);
window.visualViewport?.addEventListener('scroll',positionSelection);
document.addEventListener('keydown',event=>{
 if(!selection||event.key!=='Tab'||event.shiftKey||event.target.closest('.selection-tools,textarea,input'))return;
 const first=overlays.querySelector('.selection-tools:not([hidden],[data-visited]) button');
 if(first){event.preventDefault();first.focus({preventScroll:true})}
});
function closeReaderMenu(restoreFocus=false){const trigger=readerMenuTrigger;overlays.querySelector('.reader-popover')?.remove();trigger?.setAttribute('aria-expanded','false');readerMenu=null;readerMenuTrigger=null;if(restoreFocus&&trigger?.isConnected)trigger.focus({preventScroll:true})}
function positionReaderPopover(el,trigger){
 if(!el?.isConnected||!trigger?.isConnected)return;
 const r=trigger.getBoundingClientRect(),root=document.documentElement.getBoundingClientRect();
 el.style.left=Math.max(8,Math.min(r.left-root.left,root.width-el.offsetWidth-8))+'px';
 el.style.top=Math.max(8,Math.min(r.bottom+6,innerHeight-el.offsetHeight-8))+'px';
}
window.addEventListener('resize',()=>positionReaderPopover(readerMenu,readerMenuTrigger));
function mountMenu(trigger,html,cls=''){
 const repeated=readerMenu&&readerMenuTrigger===trigger;closeReaderMenu();if(repeated)return null;
 const el=document.createElement('section');el.className='reader-popover '+cls;el.innerHTML=html;overlays.append(el);
 positionReaderPopover(el,trigger);
 readerMenu=el;readerMenuTrigger=trigger;trigger.setAttribute('aria-expanded','true');
 return el;
}
function embeddedPDF(d) {
  return !!(d?.pdfPath || ds(d?.parentDocumentId)?.pdfPath || ds(d?.pdfSourceId)?.pdfPath || filedPDF(d));
}
function filedPDF(d) {
  if(d?.editorPdfUrl){try{return normalizePDFURL(d.editorPdfUrl);}catch{return '';}}
  if(!d || d.category==='Authority') return '';
  const url=d.sourceUrl||d.sourceMirrorUrl;
  return /\.pdf(?:$|[?#])/i.test(url||'') ? url : '';
}
function originalPDFLink(d){const url=filedPDF(d)||filedPDF(ds(d?.parentDocumentId));return url?`<a class="external original-pdf-link" data-open-original href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">Open original PDF in new tab</a>`:''}
function readerPreferences(){
 return {readerFont:['serif','sans'].includes(state.readerFont)?state.readerFont:'serif',
  readerMeasure:['narrow','regular','wide'].includes(state.readerMeasure)?state.readerMeasure:'regular',
  readerSpacing:['compact','normal','open'].includes(state.readerSpacing)?state.readerSpacing:'normal',
  readerTheme:['light','dark','site'].includes(state.readerTheme)?state.readerTheme:'site'};
}
function applyReaderSettings(){
 const root=app.querySelector('.reader-shell');
 if(!root)return;
 Object.assign(root.dataset,readerPreferences());
 root.style.setProperty('--reader-size',Math.max(14,Math.min(28,Number(state.textSize)||17))+'px');
}
function bindReaderPreferences(){
 CSS.highlights?.delete('reader-hit');
 const form=app.querySelector('#reader-find-bar');
 if(!form)return;
 applyReaderSettings();
 const dock=app.querySelector('.workspace-dock'),task=dock?.querySelector('.workspace-task.active');
 if(task&&dock.scrollWidth>dock.clientWidth){
  const frame=dock.getBoundingClientRect(),active=task.getBoundingClientRect();
  if(active.left<frame.left||active.right>frame.right)dock.scrollLeft+=active.left-frame.left-8;
 }
 const input=form.querySelector('input'),out=form.querySelector('output'),trigger=app.querySelector('[data-action=reader-find]');
 let results=[],index=0,pending,generation=0,previous='';
 async function show(direction=0){
  clearTimeout(pending);
  if(form.hidden||!form.isConnected)return;
  const id=state.active,d=ds(id),isFile=isPDF(id),request=++generation;
  const root=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(id)}"]`);
  CSS.highlights?.delete('reader-hit');
  if(!direction||previous!==input.value){
   const source=d?.pdfSourceId||id;
   if(isFile&&input.value.trim()&&!docCache.has(source)&&ds(source)?.textPath){
    out.textContent='Searching…';
    await ensureDoc(source);
    if(request!==generation||!form.isConnected||form.hidden||id!==state.active)return;
   }
   const pages=docCache.get(source)?.pages||[];
   previous=input.value;
   results=isFile?searchPages(pages,input.value,d?.sourceRange):searchDocument(root,input.value);
   index=0;
   if(isFile&&!pages.length&&input.value.trim()){out.textContent='No text layer';previous='';return}
  }else if(results.length)index=(index+direction+results.length)%results.length;
  const hit=results[index];
  out.textContent=!input.value.trim()?'':hit?(index+1)+' of '+results.length+(isFile?' · p. '+(hit.page+1):''):'No matches';
  if(hit&&isFile)jumpPage(id,hit.page);
  else if(hit)showMatch(hit);
 }
 function toggle(open){
  form.hidden=!open;trigger.setAttribute('aria-expanded',String(open));
  if(open){
   input.placeholder=isPDF(state.active)?'Find pages':'Find in document';
   const s=window.getSelection();
   if(s?.anchorNode?.parentElement?.closest('.page-text')&&!s.isCollapsed&&s.toString().length<150)input.value=s.toString();
   input.focus({preventScroll:true});input.select();show();
  }else{
   clearTimeout(pending);CSS.highlights?.delete('reader-hit');trigger.focus({preventScroll:true});
  }
 }
 trigger.addEventListener('click',()=>toggle(form.hidden));
 input.addEventListener('input',()=>{
  clearTimeout(pending);pending=setTimeout(()=>show(),120);
 });
 form.addEventListener('click',e=>{
  const target=e.target.closest('[data-find]');if(!target)return;
  const direction=Number(target.dataset.find);
  if(direction)show(direction);else toggle(false);
 });
 form.addEventListener('submit',e=>{e.preventDefault();show(1)});
 form.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();toggle(false)}
  else if(e.target===input&&e.key==='Enter'){e.preventDefault();show(e.shiftKey?-1:1)}
 });
}
function pagePicker(d){
 if(!d||d.readerContent||d.timedSession&&!isPDF(d.id))return '';
 const pdf=isPDF(d.id),id=d.id,range=d.sourceRange,first=(range?.startPage||0)+1;
 const count=range?range.endPage+Number(!!range.endOffset):docCache.get(pdf&&d.pdfSourceId||id)?.pages?.length||d.pageCount;
 if(!count)return '';
 const scroll=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(id)}"]`);
 const page=scroll?Number(visiblePage(scroll))+1:first;
 return `<div class="document-navigation"><label>Source page <input type="number" data-page-input="${esc(id)}" min="${first}" max="${count}" value="${page}" aria-label="Go to source page"> of ${count}</label>
  <button type="button" data-reader-go>Go</button></div>`;
}
function viewMenu(trigger){
 const d=ds(state.active),pdf=isPDF(d?.id),native=!!nativePDF(d?.id);
 function field(key,title,choices){
  const value=readerPreferences()[key];
  return `<label class="menu-field">${title}<select data-reader-pref="${key}">${choices.map(([k,t])=>`<option value="${k}" ${value===k?'selected':''}>${t}</option>`).join('')}</select></label>`;
 }
 const el=mountMenu(trigger,`<div class="view-title"><h3>Reading settings</h3>${button(icon('close'),'close-reader-view','','','aria-label="Close reading settings"')}</div>
  ${embeddedPDF(d)?`<div class="segmented" role="group" aria-label="Document format">${button('Reading','format','reading',pdf?'':'active',!d?.textPath&&!d?.timedSession?'disabled aria-label="Reading view unavailable for this filing"':'aria-pressed="'+!pdf+'"')}${button('PDF','format','pdf',pdf?'active':'','aria-pressed="'+pdf+'"')}</div>`:''}
  ${pdf?(native?'<p class="small muted">Use the browser PDF tools for zoom and page navigation.</p>':`<label class="menu-field">Zoom<select id="pdf-zoom" aria-label="PDF zoom">${[['width','Fit width'],['page','Fit page'],['0.75','75%'],['1','100%'],['1.25','125%'],['1.5','150%'],['2','200%']].map(([v,t])=>`<option value="${v}" ${(state.pdfZoom?.[d.id]||'width')===v?'selected':''}>${t}</option>`).join('')}</select></label>`):`
   <label class="menu-field">Text size <input id="text-size" type="range" min="14" max="28" value="${Number(state.textSize)||17}" aria-label="Text size"><output>${Number(state.textSize)||17} px</output></label>
   ${field('readerFont','Typeface',[['serif','Serif'],['sans','Sans serif']])}
   ${field('readerMeasure','Line width',[['narrow','Narrow'],['regular','Regular'],['wide','Wide']])}
   ${field('readerSpacing','Line spacing',[['compact','Compact'],['normal','Regular'],['open','Relaxed']])}
   ${field('readerTheme','Page color',[['site','Use site theme'],['light','Light'],['dark','Dark']])}
   ${d?.timedSession?'':`<label class="view-check"><input id="page-markers" type="checkbox" ${state.pageMarkers?'checked':''}>Show page numbers</label>`}
   <label class="view-check"><input id="margin-notes" type="checkbox" ${state.marginNotes?'checked':''}>Show margin notes</label>`}
  ${native?'':pagePicker(d)}
  ${d?.scanOnly?'<p class="small muted">This scan has no searchable text. Use the original PDF.</p>':''}
  ${originalPDFLink(d)}${state.split?button('Close split view','single','','listbutton'):''}
  <button type="button" class="reader-fullscreen">${document.fullscreenElement?'Exit full screen':'Full screen'}</button>`,'reader-view');
 if(!el)return;
 el.setAttribute('role','dialog');el.setAttribute('aria-label','Reading settings');
 el.querySelector('[data-action=close-reader-view]').onclick=()=>closeReaderMenu(true);
 function go(){
  const input=el.querySelector('[data-page-input]');if(!input)return;
  if(!input.checkValidity()){input.reportValidity();return}
  jumpPage(d.id,Number(input.value)-1);closeReaderMenu(true);
 }
 const goBtn=el.querySelector('[data-reader-go]');if(goBtn)goBtn.onclick=go;
 el.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.pageInput){e.preventDefault();go()}});
 el.addEventListener('input',e=>{
  const t=e.target,key=t.dataset.readerPref;
  if(!key&&t.id!=='text-size')return;
  storePositions();
  if(key&&Object.hasOwn(readerPreferences(),key))state[key]=t.value;
  if(t.id==='text-size'){state.textSize=t.valueAsNumber;el.querySelector('output').textContent=t.value+' px'}
  applyReaderSettings();restorePositions();scheduleMargins();persist();
 });
 const screen=el.querySelector('.reader-fullscreen');screen.hidden=!document.fullscreenEnabled;
 screen.onclick=async()=>{
  closeReaderMenu(true);
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{toast('Full screen is unavailable in this window.')}
 };
 el.querySelector('[data-action=close-reader-view]').focus({preventScroll:true});
}
document.addEventListener('keydown',e=>{
 if(state.route!=='reader'||document.querySelector('dialog[open]'))return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'&&!nativePDF(state.active)&&state.active){
  e.preventDefault();const form=app.querySelector('#reader-find-bar');
  if(form?.hidden)app.querySelector('[data-action=reader-find]')?.click();
  else form?.querySelector('input')?.select();
 }
 if(e.key==='Escape'&&readerMenu){e.preventDefault();closeReaderMenu(true)}
 else if(e.key==='Escape'&&state.side&&e.target.closest('.sidebar')&&!e.target.matches('input,textarea')){
  e.preventDefault();app.querySelector('[data-action=close-side]')?.click();
 }
});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b||state.route!=='reader')return;
 if(b.dataset.action==='tool'||b.dataset.action==='close-side'){
  const target=state.side?'.sidebar [data-action="close-side"]':`.rail [data-value="${CSS.escape(state.tool)}"]`;
  app.querySelector(target)?.focus({preventScroll:true});
 }
});
function isPDF(id){return !!state.pdfDocs?.includes(id)}

function openOptions(trigger,id){
 const actions=[];
 if(id!==state.active){
  actions.push(button(state.tabs.includes(id)?'Show Tab':'Open in New Tab','open',id,'listbutton'));
  if(state.active&&id!==state.split)actions.push(button('Open Side by Side','split-doc',id,'listbutton'));
 }
 if(state.split&&[state.active,state.split].includes(id))actions.push(button('Close Split View','single','','listbutton'));
 if(state.tabs.includes(id))actions.push(button('Close Tab','close-tab',id,'listbutton'));
 const menu=mountMenu(trigger,actions.join(''),'open-menu');
 if(menu){menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Document options');menu.querySelector('button')?.focus({preventScroll:true})}
}

const exchangeIndexes=new WeakMap();
function indexFor(d,turns){
 let model=exchangeIndexes.get(d);
 if(model)return model;
 const c=caseMap.get(d.caseId),session=d.timedSession;
 const items=exchangesFor(turns,{...sitting(c,d.date||c.argued,termBenches),
  rebuttalSpeaker:session?.rebuttalSpeaker,duration:session?.alignmentQuality?.duration,timed:!!session});
 model={items,turns,current:-1,justice:''};exchangeIndexes.set(d,model);
 return model;
}
function exchangeButton(d){
 return button('By justice','show-exchanges',d.id,'outline','aria-label="Browse exchanges by justice"');
}
function updateExchangeFocus(id,i){
 const model=exchangeIndexes.get(ds(id));if(!model||i<0)return;
 const next=exchangeAt(model.items,i);
 if(model.current===next)return;
 model.current=next;
 const dialog=overlays.querySelector('dialog.exchange-list[open]');
 if(dialog?.dataset.doc===id)dialog.updateActive?.();
}
function playheadTurn(d){
 if(currentTimedDoc()?.id!==d.id)return -1;
 return d.timedSession.turns?.findIndex(t=>t.start<=currentPosition()&&currentPosition()<t.end)??-1;
}
async function revealTurn(d,index,{focus=true}={}){
 if(state.route!=='reader'||state.active!==d.id||state.pdfDocs?.includes(d.id))openDoc(d.id,{pdf:false});
 if(state.side&&matchMedia('(max-width:760px)').matches){state.side=false;render()}
 if(!docCache.has(d.id))await ensureDoc(d.id);
 if(state.route!=='reader'||state.active!==d.id)return;
 const body=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(d.id)}"]`);
 const target=body?.querySelector(`.speaker-turn[data-turn="${index}"]`);
 if(!target)return;
 body.querySelectorAll('.exchange-target').forEach(el=>el.classList.remove('exchange-target'));
 target.classList.add('exchange-target');target.tabIndex=-1;
 if(focus)target.focus({preventScroll:true});
 target.scrollIntoView({block:'start',behavior:'instant'});
}
function chooseExchange(d,model,index,answer=false){
 const item=model.items[index];if(!item)return;
 model.current=index;
 const turn=answer?item.response:item.turn;
 const start=answer?turnTime(model.turns[turn]):item.start;
 if(start!==null&&d.timedSession?.audioUrl){
  const play=!!track?.wantsPlayback;
  listen(d.caseId,d.timedSession.id,start,{expand:!track,play});
 }
 void revealTurn(d,turn);
}
async function showExchanges(d,opener){
 if(!d)return;
 const dialog=document.createElement('dialog');
 dialog.className='exchange-list';dialog.dataset.doc=d.id;
 dialog.setAttribute('aria-labelledby','exchange-title');
 dialog.innerHTML=`<header><h2 id="exchange-title">Exchanges by justice</h2><button type="button" aria-label="Close exchanges">${icon('close')}</button></header>
  <p>${esc(caseMap.get(d.caseId)?.name)}${d.date?' · '+date(d.date):''}</p>
  <section aria-live="polite">Loading speakers…</section><ol></ol>
  <footer><button type="button">Full transcript</button></footer>`;
 let restore=true;
 dialog.querySelector('header button').onclick=()=>dialog.close();
 dialog.querySelector('footer button').onclick=()=>{
  dialog.close();restore=false;
  if(state.route!=='reader'||state.active!==d.id||state.pdfDocs?.includes(d.id))openDoc(d.id,{pdf:false});
  const pane=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(d.id)}"]`);
  pane?.querySelector('[data-action="show-exchanges"]')?.focus({preventScroll:true});
  pane?.scrollTo({top:0,behavior:'instant'});
 };
 dialog.onclose=()=>{dialog.remove();if(restore&&opener?.isConnected)opener.focus({preventScroll:true})};
 overlays.append(dialog);dialog.showModal();
 const body=dialog.querySelector('section'),list=dialog.querySelector('ol');
 const data=await ensureDoc(d.id);
 if(!dialog.open||!dialog.isConnected)return;
 if(!data){body.innerHTML=`<p>The transcript could not load.</p><button type="button">Try again</button>`;
  body.querySelector('button').onclick=()=>{restore=false;dialog.close();void showExchanges(d,opener)};return}
 const model=indexFor(d,d.timedSession?.turns||officialTranscriptTurns(d.id,data)),{items}=model;
 if(!items.length){body.textContent='No exchanges with identified justices are available for this session.';return}
 const activeTurn=playheadTurn(d);
 if(activeTurn>=0)model.current=exchangeAt(items,activeTurn);
 const people=[...new Set(items.map(item=>item.justice))].sort();
 body.innerHTML=`<label>Justice<select aria-label="Filter by justice"><option value="">All justices</option>${people.map(name=>`<option ${name===model.justice?'selected':''} value="${esc(name)}">${esc(name)}</option>`).join('')}</select></label>
  <div class="exchange-nav"><button type="button" data-move="-1">Previous</button><span role="status"></span><button type="button" data-move="1">Next</button></div>
  <small>${d.timedSession?'Times are approximate. Select an exchange to move the playhead.':'Transcript only. Selecting an exchange leaves playback unchanged.'}</small>`;
 body.removeAttribute('aria-live');
 const select=body.querySelector('select'),previous=body.querySelector('[data-move="-1"]'),next=body.querySelector('[data-move="1"]');
 const choose=(index,answer=false)=>{restore=false;dialog.close();chooseExchange(d,model,index,answer)};
 let visible=[];
 dialog.updateActive=()=>{
  const index=visible.indexOf(model.current);
  const prev=visible.findLast(i=>i<model.current),following=visible.find(i=>i>model.current);
  previous.disabled=prev===undefined;next.disabled=following===undefined;
  previous.onclick=()=>choose(prev);next.onclick=()=>choose(following);
  body.querySelector('[role=status]').textContent=index<0?visible.length+' exchanges':(index+1)+' of '+visible.length;
  list.querySelector('[aria-current]')?.removeAttribute('aria-current');
  list.querySelector(`[data-index="${model.current}"]`)?.setAttribute('aria-current','true');
 };
 function paint(){
  visible=items.map((item,i)=>i).filter(i=>!model.justice||items[i].justice===model.justice);
  list.innerHTML=visible.map(i=>{
   const item=items[i];
   const phase=item.phase?.split(/\.\s+(?=[A-Z][A-Z])/)[0]||'';
   const participant=[item.counsel,phase].filter(Boolean).join(' · ');
   return `<li><button type="button" data-index="${i}"><strong>${esc(item.justice)}</strong><span>${item.start===null?'Text only':time(item.start)}</span>
    ${participant?`<small>${esc(participant)}</small>`:''}<q>${esc(item.excerpt)}</q></button>
    ${item.response===null?'':`<button type="button" data-index="${i}" data-answer aria-label="Go to ${esc(item.counsel)}’s response to ${esc(item.justice)}">${turnTime(model.turns[item.response])===null?'Response in text':'Response · '+time(model.turns[item.response].start)}${icon('arrow')}</button>`}</li>`;
  }).join('');
  dialog.updateActive();
  list.scrollTop=0;list.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
 }
 select.onchange=()=>{model.justice=select.value;paint()};
 list.onclick=event=>{const b=event.target.closest('button[data-index]');if(b)choose(Number(b.dataset.index),b.hasAttribute("data-answer"))};
 paint();
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-action="show-exchanges"]');
 if(b)void showExchanges(ds(b.dataset.value),b);
});
function argumentChapters(d){
 const chapters=[],seen=new Set();let previous=null;
 for(const turn of d?.timedSession?.turns||[]){
  const person=speakerProfile(turn.speaker);if(person?.type!=='advocate'&&!caseMap.get(d.caseId)?.advocates?.some(a=>a.name===turn.speaker))continue;
  if(turn.speaker===previous)continue;
  const role=sitting(caseMap.get(d.caseId),d.date,termBenches).advocates.find(a=>a.name===turn.speaker)?.role||'';
  chapters.push({start:turn.start,speaker:turn.speaker,label:turn.speaker+(seen.has(turn.speaker)?' · '+(d.timedSession.rebuttalSpeaker===turn.speaker?'Rebuttal':'Further argument'):role?' · '+advocateRole(role):'')});
  seen.add(turn.speaker);previous=turn.speaker;
 }
 return chapters;
}
function argumentChapterLinks(d){return argumentChapters(d).filter(t=>Number.isFinite(t.start)).map(t=>button(`<span>${time(t.start)}</span><span>${esc(t.label)}</span>`,'transcript-seek',d.id+'|'+t.start,'listbutton')).join('')}
function transcriptHTML(id,data){const d=ds(id),session=d.timedSession,multiple=argumentAlignment[d.caseId]?.sessions.length>1;return `<article class="document-body conversation ${state.marginNotes?'show-margin-notes':''}" data-document="${esc(id)}"><header class="conversation-header"><div><h2>${multiple?esc(documentLabel(d)):'Oral Argument'}</h2>${!multiple&&d.date?`<p>${date(d.date)}</p>`:''}</div>${button(icon('audio')+'Open listener','transcript-listen',id,'outline')+exchangeButton(d)}<label class="transcript-follow"><input type="checkbox" class="recording-follow" ${followTranscript?'checked':''}>Follow audio</label><details class="argument-chapters"><summary>Argument sections</summary><nav class="conversation-contents" aria-label="Argument sections">${argumentChapterLinks(d)}</nav></details><small class="timing-note">Times are approximate. Select a time to seek without starting playback.</small></header>${session.turns.map((t,i)=>{const {text,map}=conversationText(t);displayMaps.set(id+':'+i,map);const speaker=speakerProfile(t.speaker),justice=speaker?.type==='justice';return `<section class="speaker-turn source-page ${justice?'justice-turn':'advocate-turn'}" data-page="${i}" data-turn="${i}" data-start="${t.start}" data-end="${t.end}"><div class="speaker-avatar ${speaker?.illustrationPath?'illustrated-speaker':''}">${inlinePortraitPath(speaker)?`<img src="${esc(inlinePortraitPath(speaker))}" alt="${esc(t.speaker)}">`:`<span>${esc(t.speaker.split(' ').filter(x=>x.length>1).map(x=>x[0]).slice(0,2).join(''))}</span>`}</div><div class="speaker-message"><header><strong>${esc(t.speaker)}</strong>${turnTime(t)===null?'<small>Text only</small>':button(time(t.start),'transcript-seek',id+'|'+t.start,'turn-time',`aria-label="Go to ${esc(t.speaker)} at ${time(t.start)}"`)}</header><div class="page-text" data-text-doc="${esc(id)}" data-page="${i}">${timedParagraphs(text,map,t,id,i)}</div></div></section>`}).join('')}<footer class="transcript-credit">${session.timingMethod==='speech-aligned'?`<a href="${esc(safeUrl(d.sourceUrl))}" target="_blank" rel="noopener">Official Court transcript</a> · Timing aligned to the Court recording by Decisum. Timestamps are approximate.`:`Transcript and timing: <a href="${esc(safeUrl(d.attributionUrl))}" target="_blank" rel="noopener">Oyez</a> · <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener">CC BY-NC 4.0</a>. Reformatted for reading.`}</footer><aside class="document-margin"></aside></article>`}
function argumentSessionDate(session){
 if(/^\d{4}-\d{2}-\d{2}$/.test(session.date||''))return session.date;
 const match=session.title?.match(/ - ([A-Za-z]+) (\d{1,2}), (\d{4})$/),month=['January','February','March','April','May','June','July','August','September','October','November','December'].indexOf(match?.[1])+1;
 return match&&month?`${match[3]}-${String(month).padStart(2,'0')}-${match[2].padStart(2,'0')}`:null;
}
function registerTimedTranscripts(){
 for(const [caseId,record]of Object.entries(argumentAlignment)){
  const c=caseMap.get(caseId);if(!c)continue;
  const filed=c.documents.filter(d=>category(d)==='Argument'&&!d.auxiliary);
  for(const session of record.sessions){
   // A sole official alignment is tied to its sole filed transcript; its date
   // comes from that source, never from the case's latest argument date.
   const official=record.sessions.length===1&&session.timingMethod==='speech-aligned'&&filed.length===1?filed[0]:null;
   const day=argumentSessionDate(session)||official?.date,matches=day?filed.filter(d=>d.date===day):[],source=matches.length===1?matches[0]:null,id=caseId+'-argument-'+session.id;
   // Shared filings keep their original case alias; never borrow another session's PDF.
   if(source&&(!transcriptAliases.has(source.id)||!source.sharedFrom))transcriptAliases.set(source.id,id);
   const title=record.sessions.length>1?(day?'Transcript · '+date(day):session.title):'Transcript';
   docs.set(id,{id,caseId,title,category:'Argument',type:'Transcript',timedSession:session,pageCount:source?.pageCount,pdfSourceId:source?.id,pdfPath:source?.pdfPath||pdfPaths[source?.id],sourceUrl:source?.sourceUrl||session.sourceUrl,attributionUrl:record.attributionUrl,date:day});
   if(session.turns)docCache.set(id,{pages:session.turns.map((t,i)=>({number:i+1,text:t.text}))});
  }
 }
 migrateTranscriptWorkspaces();
}

function currentTimedDoc(){return audioCase&&audioSession?docs.get(audioCase+'-argument-'+audioSession):null}
function updateSpeakerPortrait(){
 const face=document.querySelector('#audio-speaker-portrait');if(!face)return;
 const session=argumentAlignment[audioCase]?.sessions?.find(s=>s.id===audioSession),turns=session?.turns||[];
 const name=turns.find(t=>currentPosition()>=t.start&&currentPosition()<t.end)?.speaker||'';
 if(face.dataset.speaker===name)return;
 face.dataset.speaker=name;face.setAttribute('role','img');face.setAttribute('aria-label',name||'Oral argument');face.title=name||'Oral argument';
 const path=inlinePortraitPath(name?speakerProfile(name):null);
 face.classList.toggle('illustrated-speaker',!!path);
 face.innerHTML=path?`<img src="${esc(path)}" alt="">`:name?`<span>${esc(name.split(' ').filter(x=>x.length>1).map(x=>x[0]).slice(0,2).join(''))}</span>`:'';
}
function clearSpoken(){CSS.highlights?.delete('spoken');document.querySelectorAll('.speaker-turn.speaking').forEach(el=>el.classList.remove('speaking'));lastSpokenKey=null}
function updateTranscript(){
 updateSpeakerPortrait();
 const d=currentTimedDoc();if(!d||audio.ended){clearSpoken();return}
 const turns=d.timedSession.turns||[],i=turns.findIndex(t=>currentPosition()>=t.start&&currentPosition()<t.end),turn=turns[i];
 updateExchangeFocus(d.id,i);
 const selector=`.doc-scroll[data-doc="${CSS.escape(d.id)}"] .speaker-turn[data-turn="${i}"]`;
 document.querySelectorAll('.speaker-turn.speaking').forEach(el=>{if(!el.matches(selector))el.classList.remove('speaking')});
 document.querySelectorAll(selector).forEach(el=>el.classList.add('speaking'));
 const sentence=turn?sentenceAtTime(turn,currentPosition()):null,key=sentence?`${d.id}:${i}:${sentence.start}:${sentence.end}`:null;
 CSS.highlights?.delete('spoken');
 if(sentence){const el=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(d.id)}"] .page-text[data-page="${i}"]`),map=displayMaps.get(d.id+':'+i);if(el&&map){const range=textRange(el,lowerBound(map,sentence.start),lowerBound(map,sentence.end));if(range){if(CSS.highlights)CSS.highlights.set('spoken',new Highlight(range));if(followTranscript&&track?.wantsPlayback&&key!==lastSpokenKey)followAudioRange(el,range)}}}
 lastSpokenKey=key;
}
function endListening(){
 track?.dispose();track=null;
 if(applyingAccount){listenerOpener=null;playbackExpanded=false;playbackOptionsOpen=false}
 if('mediaSession' in navigator){
  navigator.mediaSession.metadata=null;
  for(const action of ['play','pause','seekto','seekbackward','seekforward']){
   try{navigator.mediaSession.setActionHandler(action,null)}catch{}
  }
 }
}
function stopArgument(){
 if(!audioCase)return;
 endListening();audioCase=null;audioSession=null;argumentError=null;clearSpoken();refreshPlayback();
}
const cueRequests=new Map(),preparedTextCache=new Map(),preparedTextRequests=new Map();
function preparedDocument(id){const d=ds(id);return d&&!d.readerContent&&!d.editorContent?(preparedDocuments[id]||preparedDocuments[textSourceId(id)]):null}
async function ensurePreparedReader(id){
 const metadata=preparedDocument(id);if(!metadata||preparedTextCache.has(metadata.textPath))return;
 if(!preparedTextRequests.has(metadata.textPath))preparedTextRequests.set(metadata.textPath,sourceJSON(metadata.textPath).then(body=>{if(body.version!==metadata.version)throw Error('Reader text version mismatch.');preparedTextCache.set(metadata.textPath,body)}).catch(error=>{preparedTextRequests.delete(metadata.textPath);throw error}));
 return preparedTextRequests.get(metadata.textPath);
}
function documentRecording(id,voice=state.audioVoice||'female'){return preparedDocument(id)?.recordings?.[voice]}
function audioAvailable(d){return !!(d&&(documentRecording(d.id)||category(d)==='Argument'&&(d.timedSession?.audioUrl||argumentURL(contextCase(d.id)))))}
function audioAvailability(d){const available=audioAvailable(d),label=available?'Audio available':'Audio unavailable';return `<span class="audio-availability ${available?'available':'unavailable'}" role="img" aria-label="${label}" data-tooltip="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths.audio}"/>${available?'':'<path d="M3 3l18 18"/>'}</svg></span>`}
function loadRecordingCues(id,voice=state.audioVoice||'female'){
 const recording=documentRecording(id,voice);if(!recording)return Promise.resolve([]);
 if(!cueRequests.has(recording.cuesPath))cueRequests.set(recording.cuesPath,sourceJSON(recording.cuesPath).then(data=>{if(data.version!==preparedDocument(id).version)throw Error('The recording does not match this document.');return data.cues}).catch(error=>{cueRequests.delete(recording.cuesPath);throw error}));
 return cueRequests.get(recording.cuesPath);
}
function currentMedia(){return documentPlayback?documentAudio:audio}
function currentDuration(){return track?.duration||0}
function currentPosition(){return track?.position||0}
function beginListening(media,options,play){
 const owner=new ListeningTrack({
  media,...options,rate:state.audioSpeed||1,
  onTick(){
   if(track!==owner)return;
   updateSeek();
   if(documentPlayback)updateDocumentHighlight();else updateTranscript();
  },
  onSave(force){if(track===owner)saveListeningProgress(force)},
  onChange(event){
   if(track!==owner)return;
   if(event==='error'||event==='blocked'){
    const message=event==='blocked'?'Tap Play to start audio.':recordingErrorMessage;
    if(documentPlayback)documentPlayback.error=message;else argumentError=message;
   }
   if(event==='playing'&&!owner.failed){
    if(documentPlayback)documentPlayback.error=null;else argumentError=null;
   }
   refreshPlayback();
  }
 });
 track=owner;
 bindMediaControls(media,listenerTitle(),documentPlayback?'Decisum · Generated narration':'Oral argument');
 owner.load(play);
 return owner;
}
function documentCue(){return documentPlayback?cueAt(documentPlayback.cues,currentPosition()):null}
function followAudioRange(el,range){
 const scroll=el.closest('.doc-scroll');if(!scroll)return;
 const box=[...range.getClientRects()].find(rect=>rect.width&&rect.height);if(!box)return;
 const bounds=scroll.getBoundingClientRect(),viewport=window.visualViewport;
 const top=Math.max(bounds.top,viewport?.offsetTop||0),player=app.querySelector('.audio-player')?.getBoundingClientRect();
 const bottom=Math.min(bounds.bottom,(viewport?.offsetTop||0)+(viewport?.height||innerHeight),player&&player.top>top?player.top:Infinity);
 if(box.top<top+24||box.bottom>bottom-24){const distance=box.top-top-Math.min(70,Math.max(24,(bottom-top)/4));scroll.scrollBy({top:distance,behavior:Math.abs(distance)>bounds.height*2||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
}
function updateDocumentHighlight(){
 CSS.highlights?.delete('document-audio');const n=documentPlayback,parent=documentCue(),cue=parent&&(parent.highlights?cueAt(parent.highlights,currentPosition()):parent);if(!n||!cue)return;
 const ranges=[];let first;
 for(const source of cue.ranges){for(const el of app.querySelectorAll(`.doc-scroll[data-doc="${CSS.escape(n.id)}"] .page-text[data-page="${source.page}"]`)){
  const map=displayMaps.get(el.dataset.mapKey||n.id+':'+source.page);if(!map?.length)continue;
  const a=lowerBound(map,source.start),b=lowerBound(map,source.end);if(b<=a)continue;
  const range=textRange(el,a,b);if(range){ranges.push(range);first||={el,range}}
 }}
 if(ranges.length&&CSS.highlights)CSS.highlights.set('document-audio',new Highlight(...ranges));
 if(followTranscript&&track?.wantsPlayback&&first&&(n.highlighted!==cue.start||n.highlightedElement!==first.el))followAudioRange(first.el,first.range);
 n.highlighted=cue.start;n.highlightedElement=first?.el;
}
function stopDocumentAudio(){
 if(!documentPlayback)return;
 endListening();documentPlayback=null;CSS.highlights?.delete('document-audio');refreshPlayback();
}
async function startDocumentAudio(anchor=null,{paused=false,resume=false,voice=null,expand=true,previousCue=null,retry=false,secondsAt=null}={}){
 const id=anchor?.docId||state.active;
 const savedVoice=resume?state.audioProgress[audioProgressKey('document',id)]?.voice:null;
 voice??=['female','male'].includes(savedVoice)&&documentRecording(id,savedVoice)?savedVoice:state.audioVoice||'female';
 const recording=documentRecording(id,voice);
 if(!recording){toast('Audio is not available for this document.');return}
 if(expand)playbackExpanded=true;
 if(!retry&&documentPlayback?.id===id&&documentPlayback.voice===voice&&resume&&!documentPlayback.error){
  if(!paused&&!track.wantsPlayback)void track.play();
  refreshPlayback();return;
 }
 const previousTime=currentPosition(),sameDoc=documentPlayback?.id===id;
 stopDocumentAudio();stopArgument();
 if(!sameDoc)playbackOptionsOpen=false;
 const saved=resume?state.audioProgress[audioProgressKey('document',id)]:null;
 const same=sameRecording(saved,recording.url);
 const mapSource=anchor?.page!==undefined||!!previousCue||!!(saved&&!same&&!saved.completed);
 const seconds=secondsAt??(same&&!saved.completed?saved.seconds:0);
 const n={id,voice,recording,cues:[],error:null,anchor};
 documentPlayback=n;state.audioVoice=voice;followTranscript=state.followAudioText!==false;
 documentAudio=new Audio();
 const owner=beginListening(documentAudio,{url:recording.url,seconds,duration:recording.duration,waitForCue:mapSource},!paused);
 closeReaderMenu();refreshPlayback();persist();
 try{
  const cues=await loadRecordingCues(id,voice);
  if(track!==owner)return;
  n.cues=cues;
  // Any explicit user seek while loading takes precedence over this request.
  if(owner.waitForCue){
   const target=anchor?.page!==undefined?cueForSource(cues,anchor.page,anchor.offset||0)?.start:
     mappedPosition(cues,saved,previousCue,previousTime);
   if(!Number.isFinite(target)){
    owner.pause();owner.seek(0,{user:false});
    toast('The passage could not be matched. Choose a position to continue.');
   }else owner.seek(target,{user:true});
  }
  updateDocumentHighlight();refreshPlayback();
 }catch(error){
  if(track!==owner)return;
  if(owner.waitForCue){n.error='The matching passage could not load. Retry audio.';owner.pause()}
  else {owner.transcriptFailed=true;refreshPlayback()}
 }
}
function bindMediaControls(media,title,artist){
 if(!('mediaSession' in navigator))return;
 if(typeof MediaMetadata==='function')navigator.mediaSession.metadata=new MediaMetadata({title,artist});
 const owner=track;
 const actions={play:()=>owner.play(),pause:()=>owner.pause(),seekto:v=>owner.seek(v.seekTime),
  seekbackward:v=>owner.seek(owner.position-(v.seekOffset||10)),seekforward:v=>owner.seek(owner.position+(v.seekOffset||10))};
 for(const [action,handler] of Object.entries(actions)){
  try{navigator.mediaSession.setActionHandler(action,handler)}catch{}
 }
}
function listeningContext(){return state.route==='reader'?contextCase(state.active):audioCase?caseMap.get(audioCase):documentPlayback?contextCase(documentPlayback.id):null}
function listeningStatus(){
 const error=documentPlayback?.error||argumentError;
 if(error)return 'Unavailable';
 if(!track)return 'Ready';
 const media=track.media;
 if(media.ended)return 'Finished';
 if(!track.wantsPlayback)return 'Paused';
 if(!track.ready||isBuffering(media))return 'Buffering';
 return 'Playing';
}
function updateListeningStatus(){const el=document.querySelector('.recording-status'),value=listeningStatus();if(el&&el.textContent!==value)el.textContent=value}
function voiceSelect(){return `<label class="audio-menu-field">Voice<select class="recording-voice" aria-label="Document voice"><option value="female" ${(documentPlayback?.voice||state.audioVoice||'female')==='female'?'selected':''}>Female</option><option value="male" ${(documentPlayback?.voice||state.audioVoice)==='male'?'selected':''}>Male</option></select></label>`}
function audioControl(name,action,value='',glyph=name){
 const symbols={
  back10:'<path d="M5 8a8 8 0 1 1-1 8 M5 3v5h5"/><text x="12" y="15" text-anchor="middle">10</text>',
  forward10:'<path d="M19 8a8 8 0 1 0 1 8 M19 3v5h-5"/><text x="12" y="15" text-anchor="middle">10</text>',
  restart:'<path d="M4 8a9 9 0 1 1-1 8 M4 2v6h6"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="1"/>',
  text:'<path d="M14 2H5v20h14V7z M14 2v6h5 M8 12h8 M8 16h5"/>'
 };
 return button(`<svg viewBox="0 0 24 24" aria-hidden="true">${symbols[glyph]||symbols.text}</svg>`,action,value,'audio-icon',`aria-label="${esc(name)}" title="${esc(name)}"`);
}
// Share only public document and session identifiers. Opening a link is
// passive. It must never overwrite a saved position before the user acts.
function listeningLink(){
 const url=new URL(location.href),q=new URLSearchParams();
 let path;
 if(documentPlayback){
  path='reader/'+encodeURIComponent(ds(documentPlayback.id)?.caseId||contextCase(documentPlayback.id)?.id);
  q.set('doc',documentPlayback.id);q.set('listen','document');q.set('voice',documentPlayback.voice);
 }else{
  path='case/'+encodeURIComponent(audioCase);
  q.set('section','Argument');q.set('listen','argument');
  if(audioSession)q.set('session',audioSession);
 }
 q.set('t',currentPosition().toFixed(2));url.hash='/'+path+'?'+q;
 return url.href;
}
function openListeningLink(hash){
 const [path,query]=hash.split('?'),q=new URLSearchParams(query),kind=q.get('listen');
 if(!['document','argument'].includes(kind)||!appReady)return;
 const seconds=q.has('t')?Number(q.get('t')):0;
 if(!Number.isFinite(seconds)||seconds<0||!['#/case/','#/reader/'].some(prefix=>path.startsWith(prefix)))return;
 const id=decodeRoutePart(path.split('/')[2]);if(id!==state.caseId)return;
 if(kind==='document'&&state.route==='reader'&&state.active===q.get('doc')){
  const voice=['female','male'].includes(q.get('voice'))?q.get('voice'):null;
  void startDocumentAudio({docId:state.active},{voice,secondsAt:seconds,paused:true});
 }else if(kind==='argument'){
  if(track?.wantsPlayback)track.pause();
  listen(id,q.get('session'),seconds,{saveTarget:false});
 }
}
const initialListeningLink=location.hash;
window.addEventListener('ninefold:ready',()=>openListeningLink(initialListeningLink),{once:true});
window.addEventListener('popstate',()=>{
 const hash=location.hash;
 if(appReady&&hash.includes('listen='))setTimeout(()=>openListeningLink(hash),0);
},{capture:true});
function audioSourceChoices(){
 const d=state.route==='reader'?ds(state.active):null,c=listeningContext();
 const choices=[];
 const choice=(label,action,value,saved)=>{
  const at=saved&&!saved.completed&&saved.seconds>0?' · '+time(saved.seconds):'';
  return button(icon('audio')+esc(label+at),action,value,'audio-source');
 };
 if(d&&documentRecording(d.id)&&documentPlayback?.id!==d.id)
  choices.push(choice('Open narration','document-listen',d.id,state.audioProgress[audioProgressKey('document',d.id)]));
 if(argumentURL(c)&&(audioCase!==c.id||d?.timedSession&&d.timedSession.id!==audioSession)){
  const id=d?.timedSession?.id;
  choices.push(choice('Open oral argument','recording-argument',c.id+'|'+(id||''),savedArgumentProgress(c.id,id)));
 }
 return choices.length?`<div class="audio-source-choices">${choices.join('')}</div>`:'';
}
function playbackControls(){
 if(!track){
  const choices=audioSourceChoices();
  return `<div class="audio-player">${button(icon('audio')+'<span>'+(choices?'Listen':'No audio')+'</span>','playback-expand','','audio-expand',
   `aria-label="${choices?'Listen to this document':'No audio available'}" aria-expanded="${playbackExpanded}" ${choices?'':'disabled'}`)}
   ${playbackExpanded&&choices?`<section class="audio-options audio-source-menu" aria-label="Choose audio">${choices}</section>`:''}</div>`;
 }
 const media=track.media,duration=currentDuration(),position=currentPosition(),error=documentPlayback?.error||argumentError;
 const playing=track.wantsPlayback&&!media.ended&&!error;
 const label=error?'Retry audio':media.ended?'Replay':playing?'Pause':'Play';
 const play=button(icon(playing?'pause':'play'),'playback-toggle',playing?'pause':'play','audio-play',`id="playback-toggle" aria-label="${label}" title="${label}"`);
 const expanded=playbackExpanded,title=listenerTitle();
 const session=audioCase?argumentAlignment[audioCase]?.sessions?.find(s=>s.id===audioSession):null;
 const day=argumentSessionDate(session||{})||argumentDocument()?.date||caseMap.get(audioCase)?.argued;
 const source=documentPlayback?'Generated narration':'Oral argument'+(day?' · '+date(day):'');
 const rates=[.75,1,1.25,1.5,1.75,2];
 const speed=`<label class="audio-rate"><span class="sr-only">Playback speed</span><select class="recording-speed" aria-label="Playback speed">${rates.map(v=>`<option value="${v}" ${(state.audioSpeed||1)===v?'selected':''}>${v}×</option>`).join('')}</select></label>`;
 const seek=`<div class="audio-position"><div class="audio-track"><div class="audio-buffers" aria-hidden="true">${bufferedSpans(media,duration).map(r=>`<span style="left:${r.left}%;width:${r.width}%"></span>`).join('')}</div><div class="audio-played" style="width:${duration?Math.min(100,position/duration*100):0}%" aria-hidden="true"></div><input class="recording-seek" type="range" min="0" max="${duration}" value="${position}" step=".1" aria-valuetext="${time(position)}" aria-label="${documentPlayback?'Document':'Argument'} position" ${duration?'':'disabled'}></div>
  <div class="audio-caption"><span class="recording-time">${time(position)} / ${duration?time(duration):'—'}</span>${speed}</div></div>`;
 const sessions=argumentAlignment[audioCase]?.sessions||[];
 const sessionMenu=sessions.length>1?`<label class="audio-menu-field">Session<select class="recording-session">${sessions.map(s=>`<option value="${esc(s.id)}" ${s.id===audioSession?'selected':''}>${esc(s.title)}</option>`).join('')}</select></label>`:'';
 const transport=`<div class="audio-transport" role="group" aria-label="Playback controls">${audioControl('Back 10 seconds','recording-skip','-10','back10')}${audioControl('Forward 10 seconds','recording-skip','10','forward10')}</div>`;
 const doc=argumentDocument(),externalTranscript=caseMap.get(audioCase)?.courtLinks?.find(l=>l.type==='Transcript');
 const textAction=documentPlayback||doc?button(documentPlayback?'Read document':'Full transcript','return-audio','','audio-return'):
  externalTranscript?external(externalTranscript.url,'Official transcript'):'<span>Transcript unavailable</span>';
 const byJustice=doc&&!doc.editorContent&&doc.textPath!==null?button('By justice','show-exchanges',doc.id,'audio-justice'):'';
 const more=button('Options','playback-options','','audio-more',`aria-expanded="${playbackOptionsOpen}"`);
 const options=expanded&&playbackOptionsOpen?`<section id="audio-options" class="audio-options" aria-label="Audio options">
   <strong>${esc(title)}</strong>${documentPlayback?voiceSelect():''}${sessionMenu}
   ${documentPlayback||session?`<label class="audio-follow"><input class="recording-follow" type="checkbox" ${followTranscript?'checked':''}>Follow text</label>`:''}
   ${button('Restart from beginning','recording-restart')+button('Copy link to this time','copy-listening-link')+audioSourceChoices()}
  </section>`:'';
 return `<section aria-label="Listener" class="audio-player has-recording ${expanded?'expanded':''}">
   ${expanded&&(error||track.transcriptFailed)?`<p class="audio-warning" role="alert">${esc(error||'Text highlighting unavailable.')} ${error?button('Retry','playback-toggle','play'):button('Retry','retry-cues')}</p>`:''}
  <div class="audio-bar">${play}${audioCase?'<span id="audio-speaker-portrait" class="audio-speaker-portrait"></span>':''}
   <div class="audio-identity"><strong title="${esc(title)}">${esc(title)}</strong><div><span>${esc(source)}</span><span class="recording-status" role="status">${esc(listeningStatus())}</span></div></div>
   ${expanded?`<div class="audio-expanded">${transport}${seek}</div><div class="audio-actions">${textAction}${byJustice}${more}</div>`:''}
   <div class="audio-window">${button(expanded?'Minimize':'Restore','playback-expand','','audio-expand',`aria-expanded="${expanded}" aria-label="${expanded?'Minimize':'Restore'} listener"`)}
    ${button(icon('close'),'recording-stop','','audio-close','aria-label="Close listener and stop audio" title="Close listener and stop audio"')}</div>
   ${options}
  </div></section>`;
}
const barObserver=new ResizeObserver(entries=>{
 for(const entry of entries)if(entry.target.isConnected){
  app.style.setProperty('--listener-height',Math.ceil(entry.target.getBoundingClientRect().height)+'px');
 }
});
let observedBar=null;
function sizeListener(){
 const bar=app.querySelector('.audio-player.has-recording');
 if(bar===observedBar)return;
 barObserver.disconnect();observedBar=bar;
 if(bar)barObserver.observe(bar);
 else app.style.removeProperty('--listener-height');
}
function refreshPlayback(){
 let slot=document.querySelector('#reader-playback,#global-playback');
 if(state.route!=='reader'){
  if(!track){document.querySelector('#global-playback')?.remove();sizeListener();return}
  if(!slot){app.insertAdjacentHTML('beforeend','<div id="global-playback"></div>');slot=document.querySelector('#global-playback')}
 }
 if(slot){updatePlaybackView(slot,playbackControls());sizeListener();if(audioCase)updateTranscript()}
}
function updateSeek(){
 if(!track)return;
 const media=currentMedia(),duration=currentDuration(),position=currentPosition(),slider=document.querySelector('.recording-seek');
 if(slider){
  slider.max=duration;slider.disabled=!duration;
  if(!slider.matches(':active'))slider.value=position;
  slider.setAttribute('aria-valuetext',time(position));
 }
 const label=document.querySelector('.recording-time');if(label)label.textContent=time(position)+' / '+(duration?time(duration):'—');
 const buffers=document.querySelector('.audio-buffers');if(buffers)buffers.innerHTML=bufferedSpans(media,duration).map(r=>`<span style="left:${r.left}%;width:${r.width}%"></span>`).join('');
 const played=document.querySelector('.audio-played');if(played)played.style.width=(duration?Math.min(100,position/duration*100):0)+'%';updateListeningStatus();
}
function toggleListening(intent){
 if(!track)return;
 if(intent==='pause'){track.pause();return}
 if(documentPlayback?.error){
  const anchor=track.waitForCue&&documentPlayback.anchor||{docId:documentPlayback.id};
  void startDocumentAudio(anchor,{voice:documentPlayback.voice,resume:true,expand:playbackExpanded,retry:true});
  return;
 }
 if(argumentError){listen(audioCase,audioSession,currentPosition(),{play:true,expand:playbackExpanded});return}
 void track.play();
}
function collapseListening(restoreFocus=false){
 if(!playbackExpanded&&!playbackOptionsOpen)return;
 playbackOptionsOpen=false;playbackExpanded=false;refreshPlayback();
 if(restoreFocus)document.querySelector('[data-action="playback-expand"]')?.focus({preventScroll:true});
}
function closeListener(){
 const opener=listenerOpener;
 listenerOpener=null;playbackOptionsOpen=false;playbackExpanded=false;stopDocumentAudio();stopArgument();
 const fallback=document.querySelector('#reader-playback button,main [data-action="listen"],.brand');
 (opener?.isConnected?opener:fallback)?.focus({preventScroll:true});
}
document.addEventListener('click',async event=>{
 const b=event.target.closest('[data-action]'),a=b?.dataset.action,v=b?.dataset.value;
 if(!event.target.closest('.audio-player')&&(!track&&playbackExpanded||playbackOptionsOpen)){
  playbackOptionsOpen=false;
  if(!track)playbackExpanded=false;
  refreshPlayback();
 }
 if(['listen','play-argument','document-listen','resume-listener','recording-argument','transcript-listen'].includes(a))listenerOpener=b;
 if(a==='playback-options'){playbackOptionsOpen=!playbackOptionsOpen;refreshPlayback()}
 if(a==='playback-toggle')toggleListening(v);
 if(a==='play-argument')listen(v,null,null,{play:true});
 if(a==='document-listen')void startDocumentAudio({docId:v},{resume:true,paused:true});
 if(a==='transcript-listen'){const d=ds(v);listen(d.caseId,d.timedSession?.id)}
 if(a==='recording-argument'){const [id,session]=v.split('|');listen(id,session||null)}
 if(a==='resume-listener'){
  const p=state.audioProgress[v];
  if(p?.kind==='argument')listen(p.caseId,p.session);
  else if(p?.kind==='document')void startDocumentAudio({docId:p.docId},{resume:true,paused:true});
 }
 if(a==='recording-stop')closeListener();
 if(a==='copy-listening-link'&&track){
  const link=listeningLink();
  try{await navigator.clipboard.writeText(link);toast('Link copied. It opens with playback paused.')}
  catch{window.prompt('Copy this link to the recording',link)}
 }
 if(a==='recording-restart'){track?.seek(0);playbackOptionsOpen=false;refreshPlayback();document.querySelector('#playback-toggle')?.focus({preventScroll:true})}
 if(a==='recording-skip')track?.seek(currentPosition()+Number(v));
 if(a==='retry-cues'){
  if(documentPlayback)void startDocumentAudio({docId:documentPlayback.id},{voice:documentPlayback.voice,resume:true,retry:true,paused:!track.wantsPlayback});
  else if(audioCase){argumentError='Retry';listen(audioCase,audioSession,currentPosition(),{play:track.wantsPlayback})}
 }
 if(a==='read-selection'&&selection)void startDocumentAudio({docId:selection.docId,page:selection.anchors[0].page,offset:selection.anchors[0].start});
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape'||!playbackExpanded||document.querySelector('dialog[open]')||!event.target.closest('.audio-player'))return;
 event.preventDefault();
 if(playbackOptionsOpen){playbackOptionsOpen=false;refreshPlayback();document.querySelector('[data-action=playback-options]')?.focus({preventScroll:true})}
 else collapseListening(true);
});
document.addEventListener('input',event=>{if(event.target.matches('.recording-seek'))track?.seek(Number(event.target.value))});
document.addEventListener('change',event=>{
 if(event.target.matches('.recording-speed')){state.audioSpeed=Number(event.target.value);currentMedia().playbackRate=state.audioSpeed;persist()}
 if(event.target.matches('.recording-follow')){followTranscript=event.target.checked;state.followAudioText=followTranscript;document.querySelectorAll('.recording-follow').forEach(el=>el.checked=followTranscript);persist();if(followTranscript){if(documentPlayback){documentPlayback.highlighted=null;updateDocumentHighlight()}else{lastSpokenKey=null;updateTranscript()}}}
 if(event.target.matches('.recording-session')){listen(audioCase,event.target.value);document.querySelector('[data-action=playback-options]')?.focus({preventScroll:true})}
 if(event.target.matches('.recording-voice')&&documentPlayback){
  void startDocumentAudio({docId:documentPlayback.id},{voice:event.target.value,resume:true,paused:!track.wantsPlayback,expand:playbackExpanded,previousCue:documentCue()});
 }
});

function textRange(el,start,end){const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),r=document.createRange();let n,at=0,begun=false;while(n=w.nextNode()){const next=at+n.length;if(!begun&&start<=next){r.setStart(n,Math.max(0,start-at));begun=true}if(begun&&end<=next){r.setEnd(n,Math.max(0,end-at));return r}at=next}return null}
function jumpHeading(id,page,offset){
 if(state.side&&matchMedia('(max-width:760px)').matches){state.side=false;render();requestAnimationFrame(()=>jumpHeading(id,page,offset));return}
 if(state.pdfDocs?.includes(id)){jumpPage(id,page);return}
 const spans=[...app.querySelectorAll(`.doc-scroll[data-doc="${CSS.escape(id)}"] .page-text[data-page="${page}"]`)];
 const mapFor=span=>displayMaps.get(span.dataset.mapKey||id+':'+page)||[];
 const el=spans.find(span=>{const map=mapFor(span);return map.length&&map[0]<=offset&&map.at(-1)>=offset})||spans.find(span=>mapFor(span)[0]>offset)||spans.at(-1);
 if(!el)return;const map=mapFor(el),pos=Math.max(0,Math.min(map.length-1,lowerBound(map,offset))),r=textRange(el,pos,pos+1),scroll=el.closest('.doc-scroll');
 if(r){const distance=r.getBoundingClientRect().top-scroll.getBoundingClientRect().top-30;scroll.scrollBy({top:distance,behavior:Math.abs(distance)>scroll.clientHeight*2||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
}

async function loadSourcePDF(url) {
  await loadPDFLibrary();
  if (pdfCache.has(url)) return pdfCache.get(url);
  if (!pdfLoading.has(url)) {
    const task=pdfjsLib.getDocument({url,cMapUrl:'vendor/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'vendor/pdfjs/standard_fonts/'}).promise;
    pdfLoading.set(url,task.then(pdf=>{pdfCache.set(url,pdf);return pdf;}).finally(()=>pdfLoading.delete(url)));
  }
  return pdfLoading.get(url);
}
function nativePDF(id){return app.querySelector(`.doc-scroll[data-doc="${CSS.escape(id)}"] .native-pdf-frame`)}
function showNativePDF(id,scroll,source){
 const d=ds(id),sourcePage=scroll._pdfJump??state.positions[id+':pdf']?.page??d.sourceRange?.startPage??0;
 const page=source.sliced?Math.max(0,sourcePage-(d.sourceRange?.startPage||0)):sourcePage;
 const url=nativePDFURL(source.url,page,location.href);if(!url)return false;
 const reading=d.textPath||d.timedSession;
 scroll.innerHTML=`<section class="native-pdf" aria-label="Original PDF"><div class="native-pdf-status"><p>The interactive PDF reader could not open this file. Your browser's PDF viewer is shown below. ${reading?'Use Reading view to add highlights and comments.':'Decisum highlights are unavailable in this viewer.'}${d.sourceRange&&!source.sliced?` This is the full original filing; this section starts on PDF page ${d.sourceRange.startPage+1}.`:''}</p><div>${reading?button('Reading View','pdf-toggle',id,'outline'):''}${originalPDFLink(d)||`<a class="external" data-open-original href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open PDF in new tab</a>`}</div><p class="small muted">Page position in this viewer is not saved. If the PDF does not appear, open it in a new tab.</p></div><iframe class="native-pdf-frame" ${d.editorPdfUrl?'sandbox="allow-scripts allow-downloads"':''} title="${esc(d.title||'Original PDF')}" src="${esc(url)}" referrerpolicy="no-referrer"></iframe></section>`;
 delete scroll._pdfJump;scroll._pdfPreparing=false;scroll.dataset.nativePDF='true';if(state.side&&state.tool==='contents')refreshSidebar();return true;
}
const pdfFingerprints=new Map();
async function renderPDF(id){
 const d=ds(id),scroll=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(id)}"]`);if(!d||!scroll)return;
 const request={};scroll._pdfRequest=request;scroll._pdfPreparing=true;scroll._pdfObserver?.disconnect();delete scroll.dataset.nativePDF;
 const current=()=>scroll.isConnected&&scroll._pdfRequest===request;
 const sources=pdfSources(d,ds);let selected,pdf,lastError;
 try{
  if(d.pdfSourceId)await ensureDoc(d.pdfSourceId);
  for(const source of sources){try{pdf=await loadSourcePDF(source.url);selected=source;break}catch(error){lastError=error}if(!current())return}
  if(!current())return;
  if(!pdf)throw lastError||new Error('No PDF source is available');
  pdfFingerprints.set(id,pdf.fingerprints?.filter(Boolean).join(':')||'');
  const {first,last,sourceOffset}=pdfPageRange(d,selected,pdf.numPages);
  const layout=await preparePDFLayout(pdf,first,last,{width:Math.max(100,scroll.clientWidth-(innerWidth<760?16:36)),height:scroll.clientHeight,zoom:state.pdfZoom?.[id]||'width'},current);
  if(!current()||!layout)return;
  scroll.innerHTML=`<article class="pdf-document" data-document="${esc(id)}">${layout.map(({index:pi,viewport})=>{const source=pi+sourceOffset;return `<section class="pdf-page source-page" data-page="${source}" data-pdf-page="${pi}" style="width:${viewport.width}px;height:${viewport.height}px"><canvas></canvas><div class="textLayer" data-text-doc="${esc(id)}" data-page="${source}"></div><div class="pdf-notes"></div><span class="pdf-page-number">${source+1}</span></section>`}).join('')}</article>`;
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&!entry.target.dataset.loaded){entry.target.dataset.loaded='true';drawPDFPage(pdf,entry.target,id,current).catch(error=>{if(current()){console.warn('PDF page unavailable',id,error.message);observer.disconnect();scroll._pdfRequest={};showNativePDF(id,scroll,selected)}})}},{root:scroll,rootMargin:'1000px'});
  scroll.querySelectorAll('.pdf-page').forEach((el,j)=>{el._pdfViewport=layout[j].viewport;observer.observe(el)});scroll._pdfObserver=observer;scroll._pdfPreparing=false;restorePositions(scroll);if(scroll._pdfJump!==undefined){const page=scroll._pdfJump;delete scroll._pdfJump;jumpPage(id,page)}
 }catch(e){
  if(!current())return;
  scroll._pdfRequest={};scroll._pdfPreparing=false;const source=sources.find(s=>s.url===filedPDF(d))||sources[0];
  if(!source||!showNativePDF(id,scroll,source))scroll.innerHTML=`<div class="reader-empty"><h2>PDF Could Not Load</h2>${d.textPath||d.timedSession?button('Reading View','pdf-toggle',id,'outline'):''}<p>The PDF could not load in the reader.</p>${button('Retry PDF','retry-pdf',id)}${originalPDFLink(d)}</div>`;
  console.warn('PDF unavailable',id,e.message);
 }
}
async function drawPDFPage(pdf,el,id,current=()=>true){if(!el.isConnected||!current())return;const page=await pdf.getPage(Number(el.dataset.pdfPage)+1);if(!el.isConnected||!current())return;const viewport=el._pdfViewport,ratio=Math.min(devicePixelRatio||1,2),canvas=el.querySelector('canvas');el.style.setProperty('--scale-factor',viewport.scale);el.style.setProperty('--total-scale-factor',viewport.scale);canvas.width=Math.floor(viewport.width*ratio);canvas.height=Math.floor(viewport.height*ratio);canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';await page.render({canvasContext:canvas.getContext('2d'),viewport,transform:ratio===1?null:[ratio,0,0,ratio,0,0]}).promise;if(!el.isConnected||!current())return;const layer=el.querySelector('.textLayer');const text=await page.getTextContent();if(!el.isConnected||!current())return;await new pdfjsLib.TextLayer({textContentSource:text,container:layer,viewport}).render();if(!el.isConnected||!current())return;renderPDFNotes(el.closest('.doc-scroll'));el.dataset.drawn='true'}
function normalizedText(text){let clean='',map=[];for(let i=0;i<text.length;i++){let c=text[i].normalize('NFKD').toLowerCase();if(/[a-z0-9]/.test(c))for(const ch of c){clean+=ch;map.push(i)}}return {clean,map}}
function readPDFSelection(r){const first=r.startContainer.parentElement?.closest('.pdf-document'),last=r.endContainer.parentElement?.closest('.pdf-document');if(!first||first!==last)return;const id=first.dataset.document,data=docCache.get(ds(id)?.pdfSourceId||id),anchors=[],pdfRects=[];for(const page of first.querySelectorAll('.pdf-page')){const layer=page.querySelector('.textLayer');if(!r.intersectsNode(layer))continue;const partial=r.cloneRange();if(!layer.contains(r.startContainer))partial.setStart(layer,0);if(!layer.contains(r.endContainer))partial.setEnd(layer,layer.childNodes.length);const quote=partial.toString(),pi=Number(page.dataset.page),raw=data?.pages[pi]?.text||'',norm=normalizedText(raw),needle=normalizedText(quote).clean,at=locateQuote(norm.clean,needle);if(needle&&at>=0)anchors.push({page:pi,start:norm.map[at],end:norm.map[at+needle.length-1]+1,quote:raw.slice(norm.map[at],norm.map[at+needle.length-1]+1)});const box=page.getBoundingClientRect();for(const rect of partial.getClientRects()){if(rect.width<1||rect.height<1)continue;pdfRects.push({page:pi,x:(rect.left-box.left)/box.width,y:(rect.top-box.top)/box.height,w:rect.width/box.width,h:rect.height/box.height})}}if(!pdfRects.length)return;selection={docId:id,pdfFingerprint:pdfFingerprints.get(id)||'',sourceDocId:ds(id)?.pdfSourceId||textSourceId(id),anchors,pdfRects,quote:r.toString()};showSelectionTools(id,r)}
function renderPDFNotes(scroll){if(!scroll)return;const id=scroll.dataset.doc,data=docCache.get(ds(id)?.pdfSourceId||id);for(const page of scroll.querySelectorAll('.pdf-page')){const layer=page.querySelector('.textLayer'),overlay=page.querySelector('.pdf-notes'),pi=Number(page.dataset.page),box=page.getBoundingClientRect();overlay.innerHTML='';for(const n of state.notes.filter(n=>noteMatches(n,id))){let rects=n.pdfRects?.filter(r=>r.page===pi)||[];if(!rects.length&&data&&layer.textContent){const norm=normalizedText(layer.textContent);for(const a of (n.anchors||[]).filter(a=>a.page===pi)){const needle=normalizedText(data.pages[pi]?.text?.slice(a.start,a.end)).clean,at=locateQuote(norm.clean,needle);if(at<0||!needle)continue;const r=textRange(layer,norm.map[at],norm.map[at+needle.length-1]+1);if(r)rects.push(...[...r.getClientRects()].map(x=>({x:(x.left-box.left)/box.width,y:(x.top-box.top)/box.height,w:x.width/box.width,h:x.height/box.height})))}}for(const r of rects)overlay.insertAdjacentHTML('beforeend',`<button class="pdf-highlight ${n.color||'yellow'}" data-annotation="${n.id}" title="${esc(n.comment||'Highlight')}" style="left:${r.x*100}%;top:${r.y*100}%;width:${r.w*100}%;height:${r.h*100}%"></button>`)}}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-action]'),a=b?.dataset.action,v=b?.dataset.value;if(!e.target.closest('.reader-popover')&&!['reader-menu','document-menu','all-tabs'].includes(a))closeReaderMenu();if(!e.target.closest('.peek,[data-ref-key],[data-annotation],[data-note-preview]'))clearPeek();if(a==='all-tabs'){showReaderTabList(b)}else if(a==='reader-menu'&&v==='view'){viewMenu(b)}else if(a==='document-menu')openOptions(b,v);else if(a==='format'){const id=state.active;state.pdfDocs=(state.pdfDocs||[]).filter(x=>x!==id);if(v==='pdf')state.pdfDocs.push(id);rememberDocumentFormat(id,v==='pdf');render()}else if(a==='heading-jump'){const [id,page,offset]=v.split('|');jumpHeading(id,Number(page),Number(offset))}else if(a==='remove-ref'){state.refs=state.refs.filter(r=>r.key!==v);if(state.ref===v)state.ref=state.refs[0]?.key;refreshSidebar();persist()}else if(a==='transcript-seek'){const [id,start]=v.split('|'),d=ds(id);const seconds=Number(start),i=d.timedSession.turns.findIndex(t=>turnTime(t)===seconds);if(i<0)return;listen(d.caseId,d.timedSession.id,seconds,{expand:!track,play:!!track?.wantsPlayback});void revealTurn(d,i)}});

document.addEventListener('pointerdown',e=>{if(e.target.closest('.selection-tools'))e.preventDefault();if(!e.target.closest('.selection-tools,.document-body,.pdf-document'))clearSelection()});
document.addEventListener('dragstart',e=>{const tab=e.target.closest('[data-tab-id]');if(!tab)return;e.dataTransfer.setData('application/x-court-document',tab.dataset.tabId);e.dataTransfer.effectAllowed='move';document.body.classList.add('dragging-tab')});
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('application/x-court-document')&&e.target.closest('.pane,.tab')){e.preventDefault();e.dataTransfer.dropEffect='move'}});
document.addEventListener('drop',e=>{const id=e.dataTransfer.getData('application/x-court-document');if(!id)return;e.preventDefault();document.body.classList.remove('dragging-tab');const target=e.target.closest('[data-tab-id]');if(target){const next=state.tabs.filter(t=>t!==id),at=next.indexOf(target.dataset.tabId);next.splice(at<0?next.length:at,0,id);state.tabs=next;render()}else if(e.target.closest('.pane')&&id!==state.active)openDoc(id,{split:true})});
document.addEventListener('dragend',()=>document.body.classList.remove('dragging-tab'));
document.addEventListener('pointerout',e=>{if(e.target.closest('[data-ref-key]'))clearTimeout(hoverTimer)});
document.addEventListener('scroll',e=>{if(e.target.closest?.('.doc-scroll'))clearTimeout(hoverTimer)},true);
window.addEventListener('resize',()=>{clearPeek();positionSelection()});

function conversationText(turn){const segments=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('en',{granularity:'sentence'}).segment(turn.text)].map(x=>({text:x.segment,start:x.index})):(turn.blocks||[]).map(x=>({text:x.text,start:turn.text.indexOf(x.text)}));const breaks=new Set();let count=0;for(const part of segments){if(part.start<0)continue;if(count>60){breaks.add(part.start);count=0}count+=part.text.trim().split(/\s+/).length}let text='',map=[];for(let i=0;i<turn.text.length;i++){if(breaks.has(i)&&text){text+='\n\n';map.push(i,i)}text+=turn.text[i];map.push(i)}return {text,map}}

function footnotesHTML(id,data){const d=ds(id),range=d.sourceRange,items=[];data.pages.forEach((p,i)=>{if(range&&(i<range.startPage||i>range.endPage))return;for(const f of layoutPage(id,i)?.footnotes||[]){const start=Math.max(f.start,i===range?.startPage?range.startOffset:0),end=Math.min(f.end,i===range?.endPage?range.endOffset:p.text.length);if(end<=start)continue;const text=readingText(p.text,id,i,data,start,end,true);items.push(`<div class="footnote-entry"><small>${esc(f.label||'Note')}</small><span class="page-text" data-text-doc="${esc(id)}" data-page="${i}" data-map-key="${esc(id+':'+i+':fn:'+start)}">${renderText(text.text,id,i,text.map,id+':'+i+':fn:'+start)}</span></div>`)}});return items.length?`<details class="reader-footnotes"><summary>Footnotes</summary>${items.join('')}</details>`:''}

function tabLabel(d){if(!d)return 'Document';if(d.caseId?.startsWith('orders-'))return (d.kind==='Order List'?'Order List':d.title.split(' · ')[0])+' · '+shortdate(d.date);if(d.editorTitle)return d.title;if(d.timedSession)return d.title;if(category(d)==='Argument')return 'Transcript';if(!d.sourceRange&&Object.values(opinionSections).some(list=>list.some(x=>x.parentDocumentId===d.id)))return 'Syllabus & Opinions';if(d.opinionType){if(/per curiam/i.test(d.opinionType))return 'Opinion of the Court';if(/concur|dissent/i.test(d.opinionType)){const last=(d.opinionAuthor||'').replace(/, Jr\.$/,'').split(' ').at(-1);return (/concur/i.test(d.opinionType)?'Concurrence':'Dissent')+(last?' · '+last:'')}return d.opinionType;}if(isApplication(caseMap.get(d.caseId))){if(/^application\b/i.test(d.title))return 'Application';if(/^response\b/i.test(d.title))return 'Response';if(/^reply\b/i.test(d.title))return 'Reply';}if(category(d)==='Amicus')return amiciName(d);if(/reply/i.test(d.title))return 'Reply Brief';if(category(d)==='Merits'){if(/petitioner/i.test(d.title))return 'Petitioner’s Brief';if(/respondent/i.test(d.title))return 'Respondent’s Brief';return 'Merits Brief'}if(/petition for.*certiorari/i.test(d.title))return 'Cert Petition';return d.title.split(' · ')[0]}


function speakerProfile(name){const aliases={'Neil Gorsuch':'Neil M. Gorsuch','Neal Kumar Katyal':'Neal K. Katyal','Aimee Brown':'Aimee W. Brown','Mr. Hammach':'Joshua I. Hammack'};name=aliases[name]||name;if(profiles[name])return profiles[name];const key=x=>String(x||'').replace(/^(?:Chief Justice|Justice)\s+/i,'').replace(/[^a-z]/gi,'').toLowerCase();return Object.values(profiles).find(p=>key(p.name)===key(name))}

const transcriptAliases=new Map();
function canonicalDocId(id){return splitParents.get(id)||transcriptAliases.get(id)||id}
function textSourceId(id){if(ds(id)?.readerContent)return id+'@reader-'+ds(id).readerContent.revision;if(ds(id)?.editorContent)return id+'@'+ds(id).editorContent.revision;const d=ds(id);return d?.independentText?id:(d?.parentDocumentId||id)}
function annotationSourceId(id){const d=ds(id);return state.pdfDocs?.includes(id)&&d?.pdfSourceId?d.pdfSourceId:textSourceId(id)}
function noteBelongsToDocument(n,id){const d=ds(id);return canonicalDocId(n.docId)===id||[d?.pdfSourceId,textSourceId(id),id].filter(Boolean).includes(n.sourceDocId||n.docId)}
function positionKey(el){return el.dataset.doc+(el.classList.contains('pdf-scroll')?':pdf':'')}
function migrateTranscriptWorkspaces(){const migrate=w=>{const oldActive=w.active,activeWasPDF=(w.pdfDocs||[]).includes(oldActive);w.tabs=[...new Set((w.tabs||[]).map(canonicalDocId))];w.active=canonicalDocId(w.active);w.split=canonicalDocId(w.split);if(w.active===w.split)w.split=null;w.pdfDocs=[...new Set((w.pdfDocs||[]).map(canonicalDocId))];if(ds(w.active)?.timedSession&&!activeWasPDF)w.pdfDocs=w.pdfDocs.filter(id=>id!==w.active);if(w.tabCases)for(const [id,c]of Object.entries(w.tabCases))w.tabCases[canonicalDocId(id)]=c};migrate(state);for(const w of Object.values(state.workspaces||{}))migrate(w);state.recents=[...new Set(state.recents.map(canonicalDocId))];for(const n of state.notes)if(transcriptAliases.has(n.docId)){n.sourceDocId=n.sourceDocId||n.docId;n.docId=canonicalDocId(n.docId)}for(const [old,id]of transcriptAliases)if(state.positions[old]&&!state.positions[id+':pdf'])state.positions[id+':pdf']=state.positions[old]}

function showNotePeek(trigger){const n=state.notes.find(n=>n.id===trigger.dataset.notePreview);if(!n||!trigger.isConnected)return;clearPeek();peekAnchor=trigger;const el=document.createElement('div');el.className='peek note-peek';el.innerHTML=`<div class="peek-heading"><h3>${n.quote?'Highlight':'Note'}</h3>${button(icon('close'),'dismiss-peek','','',`aria-label="Close preview"`)}</div><div class="peek-content"><p>${esc(n.comment||n.quote||'Empty note')}</p></div>${button('Edit Note','edit-margin-note',n.id)}`;overlays.append(el);const r=trigger.getBoundingClientRect();el.style.left=Math.max(9,Math.min(r.left,innerWidth-el.offsetWidth-9))+'px';el.style.top=Math.max(9,Math.min(r.bottom+7,innerHeight-el.offsetHeight-9))+'px'}

function normalizeReadingTypography(text,map){let out='',offsets=[];for(let i=0;i<text.length;){if(/[ \t\u00a0]/.test(text[i])){let end=i+1;while(end<text.length&&/[ \t\u00a0]/.test(text[end]))end++;const previous=out.at(-1)||'',next=text[end]||'';if(!/[“‘(\[{]/.test(previous)&&!/[.,;:!?%”’\])}]/.test(next)&&previous!=='\n'&&next!=='\n'){out+=' ';offsets.push(map[i])}i=end;continue}const ligatures={'ﬀ':'ff','ﬁ':'fi','ﬂ':'fl','ﬃ':'ffi','ﬄ':'ffl','ﬅ':'st','ﬆ':'st'},value=ligatures[text[i]]||text[i];out+=value;for(let j=0;j<value.length;j++)offsets.push(map[i]);i++}return {text:out,map:offsets}}

// An argued stay application is still outside full merits review.
function isMeritsDocket(c){return c.collection==='Cases for argument'&&!!c.granted}
function searchSection(id,label,content){
 return content?`<section class="search-group" aria-labelledby="search-${id}"><h3 id="search-${id}">${esc(label)}</h3>${content}</section>`:'';
}
function globalSearchResults(query){
 const q=query.trim().toLowerCase(),normalized=q.replace(/[^a-z0-9]/g,'');if(!q)return '';
 const matches=cases.filter(c=>!c.collectionOnly&&([c.name,...(c.aliases||[])].some(name=>name.toLowerCase().includes(q))||normalized&&String(c.docket).replace(/[^a-z0-9]/gi,'').toLowerCase().includes(normalized)));
 let html='';
 for(const [merits,id,label] of [[true,'merits','Merits Docket'],[false,'non-merits','Other Applications & Cases']]){
  const hits=matches.filter(c=>isMeritsDocket(c)===merits);
  html+=searchSection(id,label,hits.map(c=>button(`<span class="search-name">${esc(c.name)}</span><small>No. ${esc(displayDocket(c.docket))} · Term ${esc(c.term)}</small>`,'case',c.id,'search-result')).join(''));
 }
 for(const [type,label] of [['justices','Justices'],['advocates','Advocates'],['areas','Areas of Law'],['amici','Amici']]){
  const found=entityEntries(type).filter(e=>e.name.toLowerCase().includes(q)).slice(0,4);
  html+=searchSection(type,label,found.map(e=>button(`<span class="search-name">${esc(e.name)}</span>`,'entity',type+'|'+e.name,'search-result')).join(''));
 }
 return html||'<p class="search-empty" role="status">No matches. Try part of a case name, a docket number, or a surname.</p>';
}
function showGlobalSearch(trigger=document.activeElement,previous=null){
 overlays.querySelector('.global-search-dialog')?.remove();
 const dialog=document.createElement('dialog');dialog.className='global-search-dialog';dialog.setAttribute('aria-label','Search');
 dialog.innerHTML=`<form method="dialog" class="global-search-top">${icon('search')}<input type="search" aria-label="Search matters and people" placeholder="Cases, justices, advocates…" autocomplete="off"><button aria-label="Close search">${icon('close')}</button></form><p class="search-label">Search all terms · Cases, justices, advocates and topics</p><div class="global-search-results"></div>`;
 overlays.append(dialog);const input=dialog.querySelector('input'),results=dialog.querySelector('.global-search-results');
 input.addEventListener('input',()=>{results.innerHTML=globalSearchResults(input.value)});
 if(previous){input.value=previous.text;results.innerHTML=globalSearchResults(previous.text);history.replaceState({...history.state,search:null},'')}
 input.addEventListener('keydown',event=>{
  if(event.isComposing)return;
  if(event.key==='Escape'){event.preventDefault();dialog.close()}
  if(event.key==='Enter'){event.preventDefault();results.querySelector('.search-result')?.click()}
 });
 dialog.addEventListener('click',event=>{
   const row=event.target.closest('.search-result');
   if(row)history.replaceState({...history.state,y:window.scrollY,search:{text:input.value,top:results.scrollTop,index:[...results.querySelectorAll('.search-result')].indexOf(row)}},'');
   if(event.target===dialog||row)dialog.close();
 });
 dialog.addEventListener('close',()=>{dialog.remove();if(trigger?.isConnected)(trigger.getClientRects().length?trigger:[...app.querySelectorAll('[data-action=global-search]')].find(e=>e.getClientRects().length))?.focus({preventScroll:true})});dialog.showModal();input.focus();
 if(previous){results.scrollTop=previous.top;results.querySelectorAll('.search-result')[previous.index]?.focus({preventScroll:true})}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b?.dataset.action==='global-search')showGlobalSearch(b);if(b?.dataset.action==='home-sitting'){state.sitting=b.dataset.value;state.termView='sittings';state.query='';state.termArea='';state.argumentMonth='';route('cases')}});

document.addEventListener('click',e=>{const b=e.target.closest('[data-action="next-quote"]');if(!b)return;const name=b.dataset.value,quotes=justiceQuotes[name]||[];if(quotes.length<2)return;quoteChoices.set(name,((quoteChoices.get(name)||0)+1)%quotes.length);b.closest('.justice-voice').outerHTML=justiceVoice(name)});

function showNoteEditor(trigger,id){const n=state.notes.find(x=>x.id===id);if(!n)return;clearPeek();clearSelection();const el=document.createElement('section');el.className='peek note-editor';el.dataset.note=id;el.innerHTML=`<div class="peek-heading"><h3>Passage note</h3>${button(icon('trash')+'Remove','delete-note',n.id,'danger',`aria-label="Delete annotation"`)}${button(icon('close'),'dismiss-peek','','',`aria-label="Close note"`)}</div>${noteCard(n)}${button('Done','dismiss-peek','','note-done')}`;overlays.append(el);const r=trigger.getBoundingClientRect();el.style.left=Math.max(8,Math.min(r.right+10,innerWidth-el.offsetWidth-8))+'px';el.style.top=Math.max(8,Math.min(r.top,innerHeight-el.offsetHeight-8))+'px';el.querySelector('textarea')?.focus()}
document.addEventListener('click', event => {
  const summary = event.target.closest('.explorer-section > summary');
  if (!summary) return;
  event.preventDefault();
  const section = summary.parentElement;
  section.open = !section.open;
  const list = section.closest('.explorer-documents');
  state.expandedDocGroups ||= {};
  state.expandedDocGroups[list.dataset.caseDocs] = [...list.querySelectorAll('details[open]')].map(el => el.dataset.docSection);
  persist();
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b?.dataset.action==='edit-margin-note')showNoteEditor(b,b.dataset.value);if(b?.dataset.action==='library-storage')toast('My Docket syncs to your account. This device caches data offline. Export notes to keep a separate copy.');if(b?.dataset.action==='delete-note'&&overlays.querySelector('.note-editor')?.dataset.note===b.dataset.value)clearPeek();});
document.addEventListener('change',e=>{if(e.target.id==='term-dropdown')chooseTerm(e.target.value);if(e.target.id==='pdf-zoom'){storePositions();state.pdfZoom={...state.pdfZoom,[state.active]:e.target.value};renderPDF(state.active);persist();}});

function justiceTenure(name){const joined=profiles[name]?.facts?.find(f=>/Joined the Court/i.test(f.label))?.value;return joined?String(joined).slice(0,4)+'–Present':''}
const derivedStructures=new Map();
function structureFor(id,data){if(ds(id)?.editorContent||ds(id)?.timedSession)return {bodyStart:{page:0,offset:0},omitRanges:[],headings:[],repairs:[]};const key=textSourceId(id),known=readerStructure[key]||readerStructure[ds(id)?.textPath?.split('/').at(-1)?.replace('.json','')];if(known)return {bodyStart:{page:0,offset:0},omitRanges:[],headings:[],repairs:[],...known,headings:(known.headings||[]).filter(h=>h.expectedText===undefined||data?.pages[h.page]?.text.slice(h.start,h.end)===h.expectedText)};if(derivedStructures.has(key))return derivedStructures.get(key);if(!data)return {bodyStart:{page:0,offset:0},omitRanges:[],headings:[],repairs:[]};const d=ds(key)||ds(id),result={bodyStart:{page:0,offset:0},omitRanges:[],headings:[],repairs:[]};
 const printed = d && ['Certiorari','Merits','Amicus'].includes(category(d)) && !d.sourceRange ? briefContents(data.pages) : null;
 data.pages.forEach((p,page)=>{const raw=p.text,lines=[...raw.matchAll(/[^\n]+/g)].map(m=>({text:m[0].trim(),start:m.index,end:m.index+m[0].length})).filter(x=>x.text);const lead=lines.slice(0,5).map(l=>l.text).join(' ');const front=/\bTABLE OF (?:CONTENTS|(?:CITED )?AUTHORITIES)\b/i.test(lead)||/^[ivxlcdm]+$/i.test(p.label||'')&&/^(?:[ivxlcdm]+\s+)?Cited Authorities\b/i.test(lead)||page===0&&/PRELIMINARY PRINT|OFFICIAL REPORTS|ON (?:PETITION|WRIT) (?:FOR|OF) CERTIORARI|No\.\s*\d{2}[-–]\d+/i.test(raw)&&!/(?:QUESTION(?:S)? PRESENTED|INTEREST OF|INTRODUCTION|Justice .* delivered)/.test(raw);if((front||printed?.omit.has(page))&&!d?.sourceRange){result.omitRanges.push({page,start:0,end:raw.length,reason:'Front matter'});return}const starts=layoutPage(id,page)?.headings||[];
 for(let i=0;i<lines.length;i++){const l=lines[i];if(!starts.some(h=>Math.abs(h.offset-l.start)<5)&&!(/^[A-Z][A-Z ,’'().:;—–\-\d]{4,}$/.test(l.text)&&l.text.length<170))continue;if(/PRELIMINARY|REPORTS|Cite as|Page Proof|OCTOBER TERM|TABLE OF|^\d|^No\.|^Syllabus$/i.test(l.text))continue;let last=i,text=l.text;while(last+1<lines.length&&/^[A-Z][A-Z ,’'().:;—–\-\d]{3,}$/.test(lines[last+1].text)&&!starts.some(h=>Math.abs(h.offset-lines[last+1].start)<5)&&text.length<400){text+=' '+lines[++last].text}result.headings.push({page,start:l.start,end:lines[last].end,text,level:/^[A-H]\.\s/.test(text)?1:0});i=last}
 });
 if(printed?.headings.length) {
   const actual = new Map();
   for (const h of printed.headings) {if (!actual.has(h.page)) actual.set(h.page, []); actual.get(h.page).push(h);}
   result.headings = result.headings.filter(h=>!actual.get(h.page)?.some(p=>p.start<h.end && h.start<p.end));
   result.headings.push(...printed.headings.filter(h=>!result.omitRanges.some(r=>r.page===h.page && r.start<=h.start && h.end<=r.end)));
   result.headings.sort((a,b)=>a.page-b.page||a.start-b.start);
 }
 for(let page=0;page<data.pages.length;page++){if(result.omitRanges.some(r=>r.page===page&&r.start===0&&r.end===data.pages[page].text.length)){result.bodyStart={page:page+1,offset:0};continue}break}derivedStructures.set(key,result);return result}
function repairReading(value,repairs,raw){let {text,map}=value;for(const r of [...repairs].sort((a,b)=>b.start-a.start)){if(r.expectedText!==undefined&&(typeof raw!=='string'||raw.slice(r.start,r.end)!==r.expectedText))continue;const a=lowerBound(map,r.start),b=lowerBound(map,r.end);if(b<=a)continue;const replacement=r.text??r.replacement??'';text=text.slice(0,a)+replacement+text.slice(b);map=[...map.slice(0,a),...Array.from({length:replacement.length},(_,i)=>r.start+Math.min(r.end-r.start-1,Math.floor(i*(r.end-r.start)/Math.max(1,replacement.length)))),...map.slice(b)]}return {text,map}}
function authorityKey(s){return s.replace(/\s+/g,'').replace(/[.,]/g,'').toLowerCase()}
function registerReferenceSummaries() {
  for(const [citation,entry] of Object.entries(referenceSummaries)) registerAuthority(entry,citation);
  for(const [key,c] of caseByCitation) {
    const citation=validCitation(c),holding=c.decision?.holding;
    if(citation&&holding) registerAuthority({kind:'case',citation,name:c.name,sourceUrl:c.decision.sourceUrl||c.sourceUrl,
      year:c.decided?.slice(0,4),summary:holding},citation);
  }
  for(const d of catalog.authorities||[]) if(!referenceDocs.has(authorityIdentity(d.referenceKey))) referenceDocs.set(authorityIdentity(d.referenceKey),d.id);
}


function tidyHeadingSpace(value,headings){
 let {text,map}=value;const runs=[];
 for(const h of headings){const a=lowerBound(map,h.start),b=lowerBound(map,h.end);let l=a,r=b;while(l>0&&/\s/.test(text[l-1]))l--;while(r<text.length&&/\s/.test(text[r]))r++;if(a>l)runs.push({start:l,end:a});if(r>b)runs.push({start:b,end:r})}
 // Adjacent headings share a whitespace run. Apply it only once so the next
 // heading's first source character and annotation offset remain intact.
 const merged=[];
 for(const run of runs.sort((a,b)=>a.start-b.start||a.end-b.end)){const previous=merged.at(-1);if(previous&&run.start<=previous.end)previous.end=Math.max(previous.end,run.end);else merged.push({...run})}
 for(const x of merged.reverse()){text=text.slice(0,x.start)+' '+text.slice(x.end);map=[...map.slice(0,x.start),map[x.start],...map.slice(x.end)]}
 return {text,map};
}

function extendHeadingMarker(h,structure){const marker=structure.footnoteMarkers?.find(m=>m.page===h.page&&m.start===h.end);return marker?{...h,end:marker.end}:h}
function tidyFootnoteMarkers(value,markers){let {text,map}=value;for(const m of [...markers].sort((a,b)=>b.start-a.start)){const a=lowerBound(map,m.start);let start=a;while(start>0&&/\s/.test(text[start-1]))start--;if(a>start){text=text.slice(0,start)+text.slice(a);map=[...map.slice(0,start),...map.slice(a)]}}return {text,map}}
document.addEventListener('click',event=>{
 const marker=event.target.closest('[data-action="footnote-preview"]');if(!marker)return;
 const [id,page,label]=marker.dataset.value.split('|'),d=ds(id),article=marker.closest('.document-body');
 if(!article||!d)return;
 const entries=[...article.querySelectorAll('.footnote-entry,.prepared-footnote')].filter(el=>
  (el.querySelector('small')?.textContent||el.querySelector('h3')?.textContent?.replace(/^Footnote /i,''))===label);
 const entry=entries.find(el=>el.querySelector('.page-text')?.dataset.page===page);
 const data=docCache.get(id),source=data?.pages[page]?.text||'',records=layoutPage(id,Number(page))?.footnotes||[];
 const record=records.find(f=>String(f.label)===label);
 let content=entry?[...entry.querySelectorAll('.page-text')].map(el=>el.textContent).join(''):
  record&&source?readingText(source,id,Number(page),data,record.start,record.end,true).text:null;
 if(content&&entry){
  for(let next=entry.nextElementSibling;next?.classList.contains('footnote-entry')&&next.querySelector('small')?.textContent==='continued';next=next.nextElementSibling){
   content+='\n'+next.querySelector('.page-text').textContent;
  }
 }
 // Legacy imports can tag a reference but miss the text block, especially
 // where a reporter's page number was treated as a new footnote. Display
 // the surrounding source text and explicitly identify its uncertain extent.
 const preview=!content;
 if(preview&&source){
  const starts=[...source.matchAll(/\n\s*\n(\d{1,3})\s+/g)].filter(m=>m[1]===label);
  const start=starts.length===1?starts[0].index:0;
  content=source.slice(start).trim();
 }
 if(!content){toast('A matching footnote could not be located. Check the original PDF.');return}
 clearPeek();closeReaderMenu();
 const dialog=document.createElement('dialog');dialog.className='footnote-dialog';dialog.setAttribute('aria-labelledby','footnote-title');
 dialog.innerHTML=`<header><h2 id="footnote-title">Footnote ${esc(label)}</h2>
  <button type="button" aria-label="Close footnote">${icon('close')}</button></header>
  ${preview?`<p>Source page ${Number(page)+1}. The footnote boundaries are uncertain. ${originalPDFLink(d)}</p>`:''}
  <div class="footnote-body" tabindex="0">${esc(content)}</div>
  <footer><button type="button">${icon('back')} Return to passage</button></footer>`;
 dialog.addEventListener('click',e=>{if(e.target.closest('button'))dialog.close()});
 dialog.addEventListener('close',()=>{dialog.remove();if(marker.isConnected)marker.focus({preventScroll:true})},{once:true});
 overlays.append(dialog);dialog.showModal();
});
let pdfResizeTimer;window.addEventListener('resize',()=>{clearTimeout(pdfResizeTimer);pdfResizeTimer=setTimeout(()=>{if(state.route!=='reader')return;storePositions();for(const id of [state.active,state.split].filter(Boolean)){const zoom=state.pdfZoom?.[id]||'width';if(isPDF(id)&&!nativePDF(id)&&['width','page'].includes(zoom))renderPDF(id)}},200)});


document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b?.dataset.action==='browse-term')openTerm(b.dataset.value);});

function closeSiteMenus(target) {
  for (const menu of document.querySelectorAll('.library-actions[open], .explore-menu[open], .account-menu[open], .mobile-menu[open]')) {
    if (!menu.contains(target)) menu.open = false;
  }
}
document.addEventListener('pointerdown', event => closeSiteMenus(event.target));
document.addEventListener('focusin', event => closeSiteMenus(event.target));
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if(readerMenu){event.preventDefault();closeReaderMenu(true);}
  for (const menu of document.querySelectorAll('.library-actions[open], .explore-menu[open], .account-menu[open], .mobile-menu[open]')) {
    menu.open = false; menu.querySelector('summary')?.focus();
  }
});
document.addEventListener('click', event => {
  const control = event.target.closest('[data-action="feature-step"]');
  if (control) {
    const count = homepageContent().featured.length;
    featuredCaseIndex = (featuredCaseIndex + Number(control.dataset.value) + count) % count;
    document.querySelector('.front-feature').innerHTML = featuredCaseCard();
    document.querySelector('.front-feature [data-value="'+control.dataset.value+'"]')?.focus({preventScroll:true});
  }
  const action = event.target.closest('.library-actions button');
  if (action) action.closest('details').open = false;
});

function normalizeReaderDocuments() {
  function migrate(w) {
    if (!w) return;
    w.tabs = [...new Set((w.tabs||[]).map(canonicalDocId))];
    w.active = canonicalDocId(w.active);
    w.split = canonicalDocId(w.split);
    if (w.active === w.split) w.split = null;
    if (w.pdfDocs) w.pdfDocs = w.pdfDocs.map(canonicalDocId).filter(id=>!ds(id)?.referenceSummary && ds(id)?.type!=='Statute');
  }
  for (const note of state.notes || []) {
    const part=ds(note.docId);
    const retained=note.docId?.endsWith('--annotated-copy') && note.sourceDocId;
    const source=retained || (part?.independentText && note.sourceDocId===part.parentDocumentId ? part.parentDocumentId : note.docId);
    if(!splitParents.has(source))continue;
    const old=ds(source);
    if(!old)continue;
    const anchor=note.anchors?.[0];
    const sections=opinionSections[old.caseId] || [];
    const match=anchor && sections.find(d=>{
      const r=d.sourceRange;
      return d.parentDocumentId===source && !d.independentText && r &&
        (anchor.page>r.startPage || anchor.page===r.startPage && anchor.start>=r.startOffset) &&
        (anchor.page<r.endPage || anchor.page===r.endPage && anchor.start<r.endOffset);
    });
    if(match){note.docId=match.id;note.sourceDocId=source;continue}
    const archiveId=source+'--annotated-copy';
    if(!docs.has(archiveId))docs.set(archiveId,{...old,id:archiveId,title:'Annotated Source',parentDocumentId:source});
    note.docId=archiveId;note.sourceDocId=source;
  }
  migrate(state);
  Object.values(state.workspaces||{}).forEach(migrate);
  state.recents = [...new Set(state.recents.map(canonicalDocId))];
}

function mergeCaseSources(c) {
  const combined = new Map((c.documents || []).map(d => [d.id,d]));
  for (const d of recordSupplement[c.id] || []) combined.set(d.id,{...combined.get(d.id),...d});
  return {...c,areas:caseAreas(c),documents:[...combined.values()]};
}

function joiningNote(o,name){
 const scope=o.joiningScope;if(!scope)return '';
 if(typeof scope==='object'){const value=scope[name];return value?` <small>(${esc(Array.isArray(value)?value.join(', '):value)})</small>`:''}
 const surname=name.replace(/, Jr\.$/,'').split(' ').at(-1),excerpt=o.sourceExcerpt||'';
 const direct=excerpt.match(new RegExp('(?:Justice )?'+surname+'(?:,? J{1,2}\\.)?\\s+joins?\\s+(?:as to|with respect to)\\s+(Parts?[^,;.]+)','i'));
 const limited=excerpt.match(/an opinion with respect to (Parts?[^,;]+), in which ([\s\S]*?)joined/i);
 const part=direct?.[1]||(limited&&limited[2].includes(surname)?limited[1]:null);
 return part?` <small>(${esc(part.trim())})</small>`:'';
}
function votePortraits(c){const vote=verifiedVotes[c.id];if(!vote)return '';return `<div class="vote-portraits" aria-label="Court votes">${vote.groups.map(g=>{const minority=/dissent|against/i.test(g.label);return `<div class="vote-coalition ${minority?'minority':'majority'}"><span>${minority?(/in part/i.test(g.label)?'Partial Dissent':'Dissent'):/not participat|recus/i.test(g.label)?'Not Participating':vote.groups.length===1?'Unanimous':'Majority'}</span><div>${g.names.map(n=>button(portrait(n,'vote-face'),'entity','justices|'+n,'vote-person',`aria-label="${esc(n+' · '+g.label)}"`)).join('')}</div></div>`}).join('')}</div>`}
function focusReaderPane(id){if(!state.split||![state.active,state.split].includes(id)||id===state.active)return;state.paneOrder=[...document.querySelectorAll('.pane')].map(p=>p.dataset.pane);[state.active,state.split]=[state.split,state.active];document.querySelectorAll('[data-tab-id]').forEach(t=>{t.classList.toggle('selected',t.dataset.tabId===id);t.classList.toggle('in-split',t.dataset.tabId===state.split);t.querySelector('[data-action=activate]')?.setAttribute('aria-pressed',String(t.dataset.tabId===id))});document.querySelectorAll('.pane').forEach(p=>{p.classList.toggle('is-focused',p.dataset.pane===id);p.setAttribute('aria-label',(p.dataset.pane===id?'Active document: ':'Document: ')+tabLabel(ds(p.dataset.pane)))});refreshSidebar();refreshPlayback();saveWorkspace();persist();syncLocation()}
for(const name of ['pointerdown','focusin'])document.addEventListener(name,event=>{const pane=event.target.closest('.pane');if(pane)focusReaderPane(pane.dataset.pane)});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]'),a=b?.dataset.action,v=b?.dataset.value;
 if(a==='browse-mode'){state.termView=v==='all'?'all':'sittings';state.termChooserOpen=v!=='all';state.argumentMonth='';render()}
 if(a==='broaden-cases'){state.termView='all';state.termChooserOpen=false;state.termArea='';state.argumentMonth='';render();app.querySelector('#case-search')?.focus()}
 if(a==='reset-directory'){state.entityQuery='';render();app.querySelector('#entity-search')?.focus()}
 if(a==='court-toggle'){state.courtExpanded=!state.courtExpanded;render();document.querySelector('.court-toggle')?.focus({preventScroll:true});persist()}
 if(a==='playback-expand'){if(!track)listenerOpener=b;playbackOptionsOpen=false;playbackExpanded=!playbackExpanded;refreshPlayback();document.querySelector('[data-action=playback-expand]')?.focus({preventScroll:true})}
 if(a==='edited-heading'){const article=app.querySelector(`.doc-scroll[data-doc="${CSS.escape(state.active)}"] .document-body`);article?.querySelectorAll('.reader-section-heading')[Number(b.dataset.value)]?.scrollIntoView({block:'center'});}

 if(a==='return-audio'){
  const d=documentPlayback?ds(documentPlayback.id):argumentDocument();
  if(d){
   if(state.route!=='reader'||state.active!==d.id||state.pdfDocs?.includes(d.id))openDoc(d.id,{pdf:false});
   const owner=track;
   await ensureDoc(d.id);
   if(track!==owner||state.route!=='reader'||state.active!==d.id)return;
   if(documentPlayback){
    const cue=documentCue(),range=cue?.ranges?.[0];
    if(range)jumpHeading(d.id,range.page,range.start);
   }else if(d.timedSession){
    const turn=playheadTurn(d);if(turn>=0)await revealTurn(d,turn);
   }
  }
 }
 if(a==='references-back'){state.ref=null;refreshSidebar();persist()}
 if(a==='reference-location'){const r=refsIndex.get(v)||state.refs.find(r=>r.key===v);if(r){jumpHeading(r.fromDoc,r.page??Number(r.key.split('|')[2]),r.offset??0)}}
 if(a==='retry-pdf')renderPDF(v);
 if(a==='focus-pane')focusReaderPane(v);
 const turn=e.target.closest('.speaker-turn');if(turn&&!b&&!e.target.closest('[data-ref-key],[data-annotation]')&&window.getSelection()?.isCollapsed&&!e.target.closest('a')){const id=turn.closest('[data-document]').dataset.document;await seekTranscriptText(e,turn,id)}
 if(!turn&&documentPlayback&&!b&&!e.target.closest('a,[data-ref-key],[data-annotation]')&&window.getSelection()?.isCollapsed){const text=e.target.closest('.page-text'),body=text?.closest('[data-document]');if(body)await seekTranscriptText(e,body,body.dataset.document)}
});
// App previews replace native title tooltips on these controls.
const tooltipObserver=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1){for(const el of [node,...node.querySelectorAll('[title]')])if(el.hasAttribute('title')&&(el.matches('button,summary,.audio-player')||el.closest('.reader-shell'))){if(!el.hasAttribute('aria-label')&&el.matches('button,summary'))el.setAttribute('aria-label',el.getAttribute('title'));el.removeAttribute('title')}}});tooltipObserver.observe(document.body,{subtree:true,childList:true});

async function locateRecord(ref){
 Object.assign(ref,normalizeCaseReference(ref));
 if(ref.type==='appendix'){await locateAppendix(ref,()=>true);return;}if(ref.docId)return;const match=ref.label.match(/CA\s*(\d+)\s*[-–]?\s*ECF\s*(\d+(?:[-–]\d+)?).*?\bat\s+(\d+)/i);if(!match)return;const candidates=caseDocuments(contextCase(ref.fromDoc)).filter(d=>materialGroup(d)==='Lower courts');for(const d of candidates){const data=await ensureDoc(d.id);if(!data)continue;const header=data.pages.slice(0,2).map(p=>p.text).join(' ');if(new RegExp('USCA'+match[1]+'\\s+Case:').test(header)&&new RegExp('Document:\\s*'+match[2]+'(?:\\s|$)').test(header)){ref.docId=d.id;ref.recordPage=Number(match[3])-1;return}}}

function refreshSearchResults(input){
 const selector=input.id==='entity-search'?'.people-directory':['case-search','orders-search'].includes(input.id)?'.register-scroll':null;
 if(selector){const template=document.createElement('template');template.innerHTML=input.id==='entity-search'?peopleDirectory(state.route,entityEntries(state.route),{areas:'Areas of Law',justices:'Justices',advocates:'Advocates',amici:'Amici'}[state.route]):casesPage();const next=template.content.querySelector(selector),current=app.querySelector(selector);if(next&&current){current.replaceWith(next);persist();syncLocation(true);return}}
 const focused=document.activeElement===input,start=input.selectionStart,end=input.selectionEnd,direction=input.selectionDirection,id=input.id;render();if(focused){const next=document.getElementById(id);next?.focus({preventScroll:true});if(start!==null)try{next?.setSelectionRange(start,end,direction)}catch{}}
}

function officialTranscriptTurns(id,data){
 const d=ds(id),c=contextCase(id),turns=[],declaredNames=[...data.pages.slice(0,4).map(p=>p.text).join('\n').matchAll(/\b([A-Z][A-Za-z .’'-]+), ESQ\./g)].map(m=>titleCaseLabel(m[1].trim().toLowerCase()).replace(/\bMc([a-z])/g,(_,ch)=>'Mc'+ch.toUpperCase()));
 let current=null,finished=false;
 const flush=(page,value,map)=>{
  if(!current||!value.trim())return;
  const normalized=normalizeReadingTypography(value,map),key=id+':'+page+':turn:'+turns.length+':'+current.parts.length;
  displayMaps.set(key,normalized.map);current.parts.push({page,text:normalized.text,map:normalized.map,key});
 };
 for(let page=0;page<data.pages.length&&!finished;page++){
  const raw=data.pages[page].text,lines=[...raw.matchAll(/[^\n]+/g)];let value='',map=[];
  for(let i=0;i<lines.length;i++){
   const source=lines[i],leading=source[0].match(/^\s*/)[0].length;let text=source[0].trim(),at=source.index+leading;
   if(!text||/^\d+$/.test(text)||/^(?:Official - Subject to Final Review|Heritage Reporting Corporation)$/.test(text))continue;
   const number=text.match(/^\d{1,2}\s+/);if(number){at+=number[0].length;text=text.slice(number[0].length);}
   if(/^\(Whereupon,|^\(The case is submitted\./i.test(text)){finished=true;break;}
   if(/^(?:ORAL ARGUMENT OF|REBUTTAL (?:ORAL )?ARGUMENT OF|ON BEHALF OF|FOR THE UNITED STATES|AS AMICUS CURIAE|SUPPORTING THE|P R O C E E D I N G S)\b/.test(text)||/^\(\d{1,2}:\d{2}\s*[ap]\.m\.\)$/.test(text))continue;
   // Find turns in the source lines before paragraph/heading inference can join them.
   const speaker=text.match(/^((?:(?:CHIEF )?JUSTICE|MR\.|MS\.|MRS\.|GENERAL)\s+[A-Z][A-Za-z .’'–-]*):\s*/);
   if(speaker){
    flush(page,value,map);value='';map=[];
    const label=speaker[1],surname=label.replace(/^(?:(?:CHIEF )?JUSTICE|MR\.|MS\.|MRS\.|GENERAL)\s+/,'').trim().toUpperCase();
    const {bench,advocates}=sitting(c,d.date||c.argued,termBenches);
    const person=resolveSpeaker(label,bench,[...new Set([...advocates.map(a=>a.name),...declaredNames].filter(Boolean))]);
    current={speaker:person?(person===person.toUpperCase()?titleCaseLabel(person.toLowerCase()):person):titleCaseLabel(label.toLowerCase()),justice:/JUSTICE/.test(label),parts:[]};turns.push(current);
    at+=speaker[0].length;text=text.slice(speaker[0].length);
   }
   if(!current||!text)continue;
   if(value){value+=' ';map.push(Math.max(0,at-1));}
   value+=text;map.push(...Array.from({length:text.length},(_,n)=>at+n));
  }
  flush(page,value,map);
 }
 return turns;
}
function untimedTranscriptHTML(id,data){
 const d=ds(id),c=contextCase(id),turns=officialTranscriptTurns(id,data);
 return `<article class="document-body conversation untimed-conversation" data-document="${esc(id)}"><header class="conversation-header"><div><h2>Oral Argument</h2><p>${date(d.date||c.argued)}</p><small>Synchronized timing is not yet available.</small></div>${exchangeButton(d)+(argumentURL(c)?button(icon('audio')+'Open listener','listen',c.id,'outline'):'')}</header>${turns.map((t,i)=>`<section data-turn="${i}" class="speaker-turn ${t.justice?'justice-turn':'advocate-turn'}"><div class="speaker-avatar ${speakerProfile(t.speaker)?.illustrationPath?'illustrated-speaker':''}">${portrait(t.speaker,'transcript-face')}</div><div class="speaker-message"><header><strong>${esc(t.speaker)}</strong></header>${t.parts.map(p=>`<span class="source-page" data-page="${p.page}"><span class="page-text" data-text-doc="${esc(id)}" data-page="${p.page}" data-map-key="${esc(p.key)}">${renderText(p.text,id,p.page,p.map,p.key)}</span></span>`).join(' ')}</div></section>`).join('')}<footer class="transcript-credit">Official Court transcript · Speaker formatting preserves the filed text.</footer><aside class="document-margin"></aside></article>`;
}

async function seekTranscriptText(event,turn,id){
 if(event.target.closest('.footnote-entry,.reader-footnotes,.prepared-footnote[data-citation-only]'))return;
 const d=ds(id);if(!d)return;
 const text=event.target.closest('.page-text'),page=Number(text?.dataset.page??turn.dataset.turn),offset=transcriptClickOffset(event,turn,id);
 if(documentPlayback?.id===id&&offset!==null){const cue=cueForSource(documentPlayback.cues,page,offset);if(cue){track?.seek(cue.start)}return}
 if(d.timedSession&&audioCase===d.caseId&&audioSession===d.timedSession.id){const record=d.timedSession.turns[page],seconds=offset===null?Number(turn.dataset.start):timeAtSentenceOffset(record,offset);if(Number.isFinite(seconds))track.seek(seconds)}
}

// Native hit-testing keeps source offsets independent of wrapping and inline markup.
function transcriptClickOffset(event, turn, id) {
 const text=event.target.closest('.page-text');if(!text||!turn.contains(text))return null;
 let node,offset;
 if(document.caretPositionFromPoint){const caret=document.caretPositionFromPoint(event.clientX,event.clientY);node=caret?.offsetNode;offset=caret?.offset;}
 else if(document.caretRangeFromPoint){const caret=document.caretRangeFromPoint(event.clientX,event.clientY);node=caret?.startContainer;offset=caret?.startOffset;}
 if(!node||!text.contains(node))return null;
 const range=document.createRange();range.selectNodeContents(text);try{range.setEnd(node,offset);}catch{return null;}
 const map=displayMaps.get(text.dataset.mapKey||id+':'+text.dataset.page);if(!map?.length)return null;
 return map[Math.min(range.toString().length,map.length-1)]??null;
}
function timedParagraphs(text,map,turn,id,page){let offset=0;const displayMap=[];const html=text.split('\n\n').map((part,index)=>{if(index)displayMap.push(...map.slice(offset-2,offset));const source=map[offset]??0,start=timeAtSentenceOffset(turn,source)??turn.start;const partMap=map.slice(offset,offset+part.length);displayMaps.set(id+':'+page,partMap);const rendered=renderText(part,id,page,partMap);displayMap.push(...displayMaps.get(id+':'+page));offset+=part.length+2;return `<span class="transcript-paragraph" data-seek-start="${start}">${rendered}</span>`}).join('\n\n');displayMaps.set(id+':'+page,displayMap);return html}

// Filed PDFs opened anywhere in the application remain in the reading workspace.
document.addEventListener('click',e=>{const link=e.target.closest('a[href]');if(!link||link.hasAttribute('data-open-original')||!(/\.pdf(?:$|[?#])/i.test(link.href)))return;const source=[...docs.values()].find(d=>[d.sourceUrl,d.sourceMirrorUrl,d.pdfPath].some(u=>u&&new URL(u,location.href).href===link.href));if(!source)return;e.preventDefault();e.stopImmediatePropagation();const id=canonicalDocId(source.id);openDoc(id);state.pdfDocs=[...new Set([...(state.pdfDocs||[]),id])];render()},true);

let accountUserId=null,accountLibraryLoaded=false;
function applyPendingIntent(){
  if(!pendingIntent || !activeOwner() || !account.ready || pendingIntent.uid!==accountUserId)return;
  const intent=pendingIntent;
  pendingIntent=null;
  if(intent.route!==locationKey())return;
  if(intent.action==='save'){
    if(!state.saved.includes(intent.value))toggleFollow(intent.value);
    app.querySelector('[data-action="save"][data-value="'+CSS.escape(intent.value)+'"]')?.focus({preventScroll:true});
  }else if(intent.selection && state.active===intent.selection.docId && ['highlight','comment'].includes(intent.action)){
    selection=intent.selection;
    addAnnotation(intent.action==='comment'?'yellow':intent.value,intent.action==='comment');
  }else if(intent.action==='page-note' && state.active===intent.docId){
    app.querySelector('[data-action="page-note"]')?.click();
  }
}
function updateAccountLibrary(event){
  if(!activeOwner() || event.uid && event.uid!==accountUserId)return;
  const initial=!accountLibraryLoaded;
  if(!event.cached)accountLibraryLoaded=true;
  const before=state.positions;
  const visible=[...app.querySelectorAll('.doc-scroll')].filter(el=>
    !initial || el._moved || state.explicitTarget?.id===el.dataset.doc || pendingIntent?.selection
  ).map(positionKey);
  for(const id of visible){
    if((event.positions?.[id]?.savedAt||0)>(before[id]?.savedAt||0))livePositions[id]=event.positions[id];
    if(!before[id]){
      const pane=[...app.querySelectorAll('.doc-scroll')].find(el=>positionKey(el)===id);
      const current=pane && capturePosition(pane);
      if(current)before[id]=current;
    }
  }
  const changed=reconcileLibrary(state,event,visible);
  if(changed.notes)normalizeReaderDocuments();
  if(typeof mergeListeningProgress==='function')mergeListeningProgress();
  if(activeOwner() && account.ready)for(const [key,value] of Object.entries(state.audioProgress)){
    if(value.savedAt>(event.audioProgress?.[key]?.savedAt||0))account.saveAudioProgress(key,value);
  }
  const alertChange=Object.keys({...before,...state.positions}).some(key=>
    key.startsWith('_') && JSON.stringify(before[key])!==JSON.stringify(state.positions[key]));
  if(!appReady)return;
  const centerChanged=initial||changed.notes||changed.saved||changed.recents||changed.audioProgress||alertChange;
  if(centerChanged && state.route==='library')refreshDocket();
  if(initial || changed.saved || alertChange)updateFollowControls();
  if(state.route==='home' && centerChanged){
    const input=app.querySelector('input:focus');
    if(!input)render();
  }
  if(state.route==='reader'){
    if(initial)for(const el of app.querySelectorAll('.doc-scroll'))if(!visible.includes(positionKey(el)))restorePositions(el);
    if(changed.notes){
      const editable=document.activeElement?.dataset.noteEdit;
      const selectionActive=selection || window.getSelection()?.isCollapsed===false;
      if(!selectionActive)refreshDocuments();
      if(!editable && state.side&&state.tool==='notes')refreshSidebar();
      if(editable && !state.notes.some(n=>n.id===editable)){
        clearPeek();refreshSidebar();toast('This note was removed on another device.');
      }
    }
  }
  if(changed.audioProgress&&!documentPlayback&&!audioCase)refreshPlayback();
  if(pendingIntent && (!event.cached || !navigator.onLine))queueMicrotask(applyPendingIntent);
}
let contentAdminUid=null;
function canEditContent(){return !!accountUserId && activeOwner() && contentAdminUid===accountUserId}
async function checkEditorAccess(uid){
  contentAdminUid=null;
  delete document.body.dataset.contentAdmin;
  if(!uid || !account?.isAdmin)return;
  try{
    if(await account.isAdmin() && accountUserId===uid && activeOwner()){
      contentAdminUid=uid;
      document.body.dataset.contentAdmin='true';
    }
  }catch{ /* A failed claim check cannot grant editor access. */ }
}
function changeAccount(next){
  if(next===accountUserId)return;
  if(accountUserId){history.replaceState(null,'');readerReturnLocation='';browsePositions.clear()}
  const previous=accountUserId;
  if(previous || !next)pendingIntent=null;
  const current=state.route==='reader' && state.active;
  const keepContext=!previous && current && (pendingIntent || app.querySelector('.doc-scroll')?._moved);
  const currentPosition=keepContext && app.querySelector('.doc-scroll') ? capturePosition(app.querySelector('.doc-scroll')) : null;
  switchingAccount=true;
  try{
    stopDocumentAudio();stopArgument();clearSelection();clearPeek();overlays.replaceChildren();
    // A private edit or preview must not outlive its signed-in session.
    document.querySelectorAll('.case-editor,.reader-editor-panel').forEach(el=>el.dispatchEvent(new Event('editor-session-ended')));
    document.querySelectorAll('.editor-preview-bar,.editor-resume').forEach(el=>el.remove());
    clearTimeout(toastTimer);
    const toastBox=document.querySelector('#toast');
    if(toastBox){toastBox.replaceChildren();toastBox.className=''}
    accountUserId=next;accountLibraryLoaded=false;
    void checkEditorAccess(next);
    docketView=defaultDocketView();syncProblem='';removedNotes=[];livePositions={};lastReadingJSON='';
    state.notes=[];state.saved=[];state.focusedNote=null;
    state.audioProgress={};
    try{state.audioProgress=JSON.parse(localStorage.getItem(STORAGE+':audio:'+(next||'guest'))||'{}')}catch{}
    const local=readLocalLibrary(next);
    state.recents=local.recents;state.positions=local.positions;state.workspaces=local.workspaces;
    for(const key of workspaceFields)state[key]=['tabs','refs','pdfDocs'].includes(key)?[]:key==='tabCases'?{}:null;
    state.workspaceId=null;
    state.tool='info';state.side=false;
    if(current && !previous){
      readLocation();
      if(currentPosition)state.positions[current+(state.pdfDocs?.includes(current)?':pdf':'')]=currentPosition;
    }else if(previous && current){
      // End the private workspace on a shared device; keep the public case.
      state.route=caseMap.has(state.caseId)&&!caseMap.get(state.caseId).collectionOnly?'case':'home';
      history.replaceState(null,'',locationKey());
    }
    if(appReady)render();
  }finally{switchingAccount=false}
}
// Public reading starts immediately. Do not retain its URL or playback in
// guest history before Firebase has identified this browser session.
function resolveSession(uid,unavailable=false){
  if(unavailable && accountResolved)return;
  try{
    // If this device last had a signed-in session, an unavailable SDK does
    // not establish that it is safe to retain this reader as a guest.
    if(unavailable && localStorage.getItem(wasSignedInKey)==='yes')return;
    if(!unavailable)localStorage.setItem(wasSignedInKey,uid?'yes':'no');
  }catch{}
  const first=!accountResolved;
  changeAccount(uid);
  accountResolved=true;
  if(first && appReady){
    persist();
    mergeListeningProgress();
  }
}
async function initializeAccount(){
 try{let contentChanged=false;const {createAccount}=await import('./account.js');account=await createAccount(event=>{
  applyingAccount=true;
  try{
   if(event.type==='session')resolveSession(event.user?.uid||null);
   else if(event.type==='library'){updateAccountLibrary(event);updateNoteSaveLabels()}
   else if(event.type==='error'){syncProblem=event.message;updateNoteSaveLabels();toast(syncProblem);refreshDocket()}
   else if(event.type==='content-cleanup-warning')toast(event.message);
  }finally{applyingAccount=false}
 });
 if(!account?.configured)resolveSession(null,true);
 if(account?.loadPublishedContent){try{for(const record of await account.loadPublishedContent()){try{applyEditedCase(record.value,false);contentChanged=true;}catch(error){console.warn('Case edit was not applied',record.id,error.message);}}}catch(e){console.warn('Published edits unavailable',e)}}if(appReady&&contentChanged)render();}catch(error){resolveSession(null,true);console.error('Account initialization failed',error);toast('Sign-in is unavailable. Public reading is still available.');}
}

function showSignIn(intent=null){
  overlays.querySelector('.account-dialog')?.remove();
  const dialog=document.createElement('dialog');
  dialog.className='account-dialog';
  dialog.setAttribute('aria-labelledby','account-title');
  dialog.setAttribute('aria-describedby','account-why');
  dialog.addEventListener('close',()=>{if(!activeOwner())pendingIntent=null;dialog.remove()},{once:true});
  const close=`<form method="dialog"><button class="account-dialog-close" aria-label="Close">${icon('close')}</button></form>`;
  if(!account?.configured){
    dialog.innerHTML=close+`<h2 id="account-title">Sign-in unavailable</h2><p id="account-why">You can still read and listen. Check your connection and try again.</p><button class="outline account-retry">Try again</button>`;
    dialog.querySelector('.account-retry').onclick=async()=>{
      if(account===null){dialog.close();location.reload();return}
      if(!account.configured)await initializeAccount();
      if(dialog.isConnected)showSignIn(intent);
    };
    overlays.append(dialog);dialog.showModal();return;
  }
  const why=intent?.action==='save'?'Sign in to follow this case in My Docket.':
    intent?'Sign in to keep this note with the passage.':'Sign in to sync My Docket, notes and reading and listening progress across devices.';
  dialog.innerHTML=close+`<h2 id="account-title">Sign in to Decisum</h2><p id="account-why">${why} You can read and listen without an account.</p>
    <button type="button" class="outline account-google" autofocus>Continue with Google</button>
    <form class="account-email">
      <label>Email<input name="email" type="email" inputmode="email" autocomplete="email" required></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
      <button type="submit" class="outline">Sign in</button>
      <button type="button" class="account-create">Create account</button>
      <button type="button" class="account-reset">Reset password</button>
    </form><p class="account-feedback" role="status"></p>`;
  overlays.append(dialog);dialog.showModal();
  const form=dialog.querySelector('.account-email'),feedback=dialog.querySelector('.account-feedback');
  const attempt=async(fn,reset=false)=>{
    if(dialog.getAttribute('aria-busy')==='true')return;
    const controls=dialog.querySelectorAll('button:not(.account-dialog-close)');
    controls.forEach(b=>b.disabled=true);
    dialog.setAttribute('aria-busy','true');
    feedback.textContent=reset?'Requesting a reset…':'Signing in…';
    if(!reset)pendingIntent=intent;
    try{
      const result=await fn();
      if(reset){feedback.textContent='If an account exists, check your email for a password reset link.';return}
      if(intent && pendingIntent===intent){
        intent.uid=result?.user?.uid;
        applyPendingIntent();
      }
      if(dialog.open)dialog.close();
    }catch(e){
      pendingIntent=null;
      const messages={'auth/invalid-credential':'The email or password is incorrect.','auth/email-already-in-use':'An account already exists for this email. Sign in or reset your password.','auth/weak-password':'Choose a stronger password.','auth/popup-blocked':'Allow the Google sign-in popup and try again.','auth/popup-closed-by-user':'Sign-in cancelled.','auth/unauthorized-domain':'This website address is unavailable for sign-in.','auth/network-request-failed':'Check your connection and try again.','auth/too-many-requests':'Too many attempts. Please try again later.'};
      feedback.textContent=messages[e.code]||(reset?'Could not request a reset. Please try again.':'Sign-in could not be completed. Please try again.');
    }finally{dialog.removeAttribute('aria-busy');controls.forEach(b=>b.disabled=false)}
  };
  dialog.querySelector('.account-google').onclick=()=>attempt(()=>account.login());
  form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())attempt(()=>account.emailLogin(form.email.value,form.password.value,false))};
  dialog.querySelector('.account-create').onclick=()=>{if(form.reportValidity())attempt(()=>account.emailLogin(form.email.value,form.password.value,true))};
  dialog.querySelector('.account-reset').onclick=()=>{if(form.email.reportValidity())attempt(()=>account.reset(form.email.value),true)};
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-action]');if(!b)return;
  const {action,value}=b.dataset;
  if(action==='account-signin'){event.stopImmediatePropagation();showSignIn();return}
  if(action==='account-signout'){
    event.stopImmediatePropagation();
    const owner=accountUserId;
    const editor=document.querySelector('.case-editor,.reader-editor-panel');
    if(editor?.requestClose && !await editor.requestClose())return;
    if(owner!==accountUserId)return;
    document.querySelectorAll('.editor-preview-bar').forEach(el=>el.remove());
    saveListeningProgress(true);flushReading();
    account?.logout().catch(()=>toast('Sign-out failed. Please try again.'));
    return;
  }
  if(['save','highlight','comment','page-note','delete-note','note-color','undo-note'].includes(action)){
    if(!activeOwner()){
      event.preventDefault();event.stopImmediatePropagation();
      showSignIn({action,value,selection:selection && structuredClone(selection),docId:state.active,route:locationKey()});
    }else if(!account.ready){
      event.preventDefault();event.stopImmediatePropagation();
      toast(syncProblem||'Please wait for My Docket to finish loading.');
    }
  }
},true);

// Keep the case-document categories in a single accessible horizontal row.
function revealMaterialSection(button){const nav=button?.closest('.document-sections');if(!nav)return;const b=button.getBoundingClientRect(),r=nav.getBoundingClientRect();if(b.left<r.left)nav.scrollLeft-=r.left-b.left;if(b.right>r.right)nav.scrollLeft+=b.right-r.right}
document.addEventListener('focusin',event=>{if(event.target.matches?.('.document-sections button'))revealMaterialSection(event.target)});
document.addEventListener('keydown',event=>{const nav=event.target.closest?.('.document-sections');if(!nav||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const buttons=[...nav.querySelectorAll('button')],current=buttons.indexOf(document.activeElement),index=event.key==='Home'?0:event.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,current+(event.key==='ArrowRight'?1:-1)));event.preventDefault();buttons[index]?.focus({preventScroll:true});revealMaterialSection(buttons[index])});
document.addEventListener('click',event=>{const b=event.target.closest('[data-action="case-section"]');if(b){const active=document.querySelector('.document-sections .active');active?.focus({preventScroll:true});revealMaterialSection(active)}});

// Inline reference spans wrap like prose and retain button keyboard activation.
document.addEventListener('keydown',event=>{const ref=event.target.closest?.('.citation[role="button"][data-ref-key]');if(ref&&['Enter',' '].includes(event.key)){event.preventDefault();showPeek(ref)}});

// Case editing keeps published data and private previews separate from source imports.
const referenceNumbers=new Map(),editedCaseDocuments=new Map();
function referenceNumber(id,key){let numbers=referenceNumbers.get(id);if(!numbers){numbers=new Map();referenceNumbers.set(id,numbers)}if(!numbers.has(key))numbers.set(key,numbers.size+1);return numbers.get(key)}
function caseSnapshot(c){return {schema:1,caseId:c.id,name:c.name,description:c.decision?.holding||c.officialSummary||'',questions:structuredClone(caseDisplay[c.id]?.questions||[{label:'Questions presented',text:c.question||''}]),documents:caseDocuments(c).map(d=>({id:d.id,title:d.title,category:materialGroup(d),...(d.editorPdfUrl?{pdfUrl:d.editorPdfUrl}:{}),...(d.editorContent?{content:structuredClone(d.editorContent)}:{}),...(d.readerContent?{readerContent:structuredClone(d.readerContent)}:{})}))}}
const importedCaseContent=new Map(),appliedContentPatches=new Map();let loadedContentBase=null;
function fetchContent(path){const url=new URL(path,location.href);if(/^data\/(?:reader-assets|prepared-text)\/[a-f\d]{24}\.json(?:\.gz)?$/.test(path))return fetch(url.href,{cache:'force-cache'});if(loadedContentBase)url.searchParams.set('base',loadedContentBase);return fetch(url.href,{cache:'no-cache'});}
async function readContentBase(){const response=await fetch('data/content-base-version.json',{cache:'no-store'});if(!response.ok)throw Error('Collection version unavailable. Reload after the site build is complete.');const value=await response.json();if(value.schema!==1||!/^[a-f0-9]{64}$/.test(value.version))throw Error('Invalid collection version.');return value.version;}
async function assertCurrentContentBase(){if(!loadedContentBase)throw Error('This site build has no verified collection version. Editing cannot be published.');if(await readContentBase()!==loadedContentBase)throw Error('The imported collection changed while this editor was open. Save your draft, reload the site, and review the latest source before publishing.');}
function captureImportedContent(){for(const c of cases)importedCaseContent.set(c.id,{record:structuredClone(c),display:structuredClone(caseDisplay[c.id]||{}),snapshot:caseSnapshot(c),documents:new Map(caseDocuments(c).map(d=>[d.id,structuredClone(d)]))});}
function applyEditedCase(patch,refresh=true){
 validateContentPatch(patch);const base=importedCaseContent.get(patch.caseId),c=caseMap.get(patch.caseId);if(!base||!c)return;
 const result=applyContentPatch(base.snapshot,patch),previous=appliedContentPatches.get(c.id),before=caseDocuments(c);
 const touched=new Set([...Object.keys(previous?.documents||{}),...Object.keys(patch.documents),...(previous?.addedDocuments||[]).map(d=>d.id),...patch.addedDocuments.map(d=>d.id),...(previous?.removedDocuments||[]),...patch.removedDocuments]);
 const list=result.documents.map(item=>{
  const source=base.documents.get(item.id),change=source?patch.documents[item.id]:item;
  if(source&&!change)return structuredClone(source);
  const d=source?structuredClone(source):{id:item.id,caseId:c.id};
  if(Object.hasOwn(change,'title')){d.title=change.title;d.editorTitle=true;}
  if(Object.hasOwn(change,'category')){d.category=change.category;d.editorCategory=true;}
  if(Object.hasOwn(change,'pdfUrl'))d.editorPdfUrl=normalizePDFURL(change.pdfUrl);
  if(Object.hasOwn(change,'readerContent'))d.readerContent=structuredClone(change.readerContent);
  if(Object.hasOwn(change,'content')){d.editorContent=structuredClone(change.content);d.independentText=true;d.textPath='inline';delete d.parentDocumentId;delete d.sourceRange;delete d.timedSession;}
  return d;
 });
 for(const id of touched){const replacement=list.find(d=>d.id===id);state.refs=state.refs.flatMap(r=>{if(r.fromDoc!==id)return [r];if(!replacement)return [];if(!replacement.readerContent)return [r];const updated=replacement.readerContent.references.find(x=>x.key===r.key);return updated?[structuredClone(updated)]:[];});if(replacement)docs.set(id,replacement);else if(!cases.some(other=>other.id!==c.id&&caseDocuments(other).some(d=>d.id===id)))docs.delete(id);docCache.delete(id);referenceNumbers.delete(id);for(const [key,r]of refsIndex)if(r.fromDoc===id)refsIndex.delete(key);}
 for(const key of Object.keys(c))delete c[key];Object.assign(c,structuredClone(base.record));caseDisplay[c.id]=structuredClone(base.display);
 if(Object.hasOwn(patch.fields,'name'))c.name=patch.fields.name;
 if(Object.hasOwn(patch.fields,'description')){c.decision={...c.decision,holding:patch.fields.description};c.officialSummary=patch.fields.description;}
 if(Object.hasOwn(patch.fields,'questions')){c.question=patch.fields.questions.map(q=>q.text).join('\n\n');caseDisplay[c.id].questions=structuredClone(patch.fields.questions);}
 const byId=new Map(list.map(d=>[d.id,d]));c.documents=c.documents.filter(d=>!patch.removedDocuments.includes(d.id)).map(d=>byId.get(d.id)||d);for(const d of list)if(!base.documents.has(d.id))c.documents.push(d);
 const changed=Object.keys(patch.fields).length||Object.keys(patch.documents).length||patch.addedDocuments.length||patch.removedDocuments.length;
 if(changed)editedCaseDocuments.set(c.id,list);else editedCaseDocuments.delete(c.id);appliedContentPatches.set(c.id,structuredClone(patch));
 const removed=before.filter(d=>!byId.has(d.id));for(const d of removed){state.tabs=state.tabs.filter(id=>id!==d.id);if(state.active===d.id)state.active=state.tabs[0]||null;if(state.split===d.id)state.split=null;for(const w of Object.values(state.workspaces)){w.tabs=(w.tabs||[]).filter(id=>id!==d.id);if(w.active===d.id)w.active=w.tabs[0]||null;if(w.split===d.id)w.split=null;}}
 for(const d of list)if(!embeddedPDF(d)){state.pdfDocs=(state.pdfDocs||[]).filter(id=>id!==d.id);for(const w of Object.values(state.workspaces))w.pdfDocs=(w.pdfDocs||[]).filter(id=>id!==d.id);}
 readingCache.clear();displayMaps.clear();if(refresh)render();
}

async function importEditableDocument(id){const d=ds(id),data=await ensureDoc(id);if(!data)throw Error('Document text could not load.');const references=[],byKey=new Map(),pages=[];for(let page=0;page<data.pages.length;page++){const raw=data.pages[page],range=d.sourceRange;if(range&&(page<range.startPage||page>range.endPage))continue;const clean=readingText(raw.text,id,page,data,range&&page===range.startPage?range.startOffset:0,range&&page===range.endPage?range.endOffset:raw.text.length,true);let markdown=clean.text;const hits=citationRanges(clean.text,id,page,clean.map);for(const hit of hits){const key=hit.ref.canonical||hit.ref.label;if(!byKey.has(key)){const ref={id:'r'+(references.length+1),number:references.length+1,name:materialFor(hit.ref).title,label:hit.ref.label,canonical:hit.ref.canonical||hit.ref.label,type:hit.ref.type};byKey.set(key,ref);references.push(ref)}}let cursor=0;markdown='';for(const hit of hits.slice().sort((a,b)=>a.start-b.start)){if(hit.start<cursor)continue;markdown+=escapeMarkdown(clean.text.slice(cursor,hit.start))+'[@'+byKey.get(hit.ref.canonical||hit.ref.label).id+']';cursor=hit.end;}markdown+=escapeMarkdown(clean.text.slice(cursor));pages.push({label:String(raw.label||raw.number||page+1),markdown});}return {revision:crypto.randomUUID(),pages:pages.length?pages:[{label:'1',markdown:''}],references}}
document.addEventListener('click',async event=>{
 const editButton=event.target.closest('[data-action="edit-case"]');if(!editButton)return;
 if(!signedIn()){showSignIn();return;}
 if(!canEditContent()){toast('Content administrator access is required.');return;}
 const wantsCase=editButton.dataset.editorMode==='case'||state.route!=='reader';
 const existing=document.querySelector('.reader-editor-panel,.case-editor[open]');
 if(existing){
  const same=wantsCase?existing.classList.contains('case-editor')&&existing.dataset.caseId===state.caseId:existing.dataset.documentId===state.active;
  if(same){existing.dispatchEvent(new Event('editor-resume'));return;}
  if(!existing.requestClose||!await existing.requestClose())return;
 }
 const c=getCase(),base=importedCaseContent.get(c.id);if(!base)return;
 let checkpoint=structuredClone(appliedContentPatches.get(c.id)||createContentPatch(base.snapshot,base.snapshot,{baseVersion:loadedContentBase}));
 let readerCheckpoint=structuredClone({tabs:state.tabs,active:state.active,split:state.split,workspaces:state.workspaces});
 const session=createEditorSession({account,base:base.snapshot,baseVersion:loadedContentBase,checkBase:assertCurrentContentBase,applyPatch:applyEditedCase});
 const restore=()=>{applyEditedCase(checkpoint,false);Object.assign(state,structuredClone(readerCheckpoint));render();};
 try{const open=wantsCase?openCaseEditor:openReaderEditor;await open({documentId:state.active,renderDocument:async id=>{await ensureDoc(id);return documentHTML(id,docCache.get(id));},references:()=>[...refsIndex.values()],refreshMargins:scheduleMargins,openCaseDetails:()=>{const b=document.createElement('button');b.dataset.action='edit-case';b.dataset.editorMode='case';b.hidden=true;document.body.append(b);b.click();b.remove();},openInReader:id=>{openDoc(id);setTimeout(()=>document.querySelector('[data-action="edit-case"]')?.click(),100);},account:session.account,toast,initialDocument:wantsCase?null:state.active,signIn:showSignIn,snapshot:()=>caseSnapshot(c),apply:session.apply,restore,
 commit:()=>{checkpoint=structuredClone(appliedContentPatches.get(c.id)||checkpoint);readerCheckpoint=structuredClone({tabs:state.tabs,active:state.active,split:state.split,workspaces:state.workspaces});},
 importDocument:async id=>{await assertCurrentContentBase();const content=await importEditableDocument(id);await assertCurrentContentBase();return session.rememberImport(id,content);},
 pdf:id=>{const d=ds(id)||base.documents.get(id);if(d?.editorPdfUrl)return safeUrl(d.editorPdfUrl);return d?.pdfPath?safeUrl(d.pdfPath):d?.sourceUrl&&/\.pdf(?:$|\?)/i.test(d.sourceUrl)?safeUrl(d.sourceUrl):null},
 preview:(resume,cancel)=>{const bar=document.createElement('div');bar.className='editor-preview-bar';bar.innerHTML='<strong>Private draft preview</strong><button>Return to editor</button><button>Stop preview</button>';document.body.append(bar);bar.querySelectorAll('button')[0].onclick=()=>{bar.remove();resume()};bar.querySelectorAll('button')[1].onclick=()=>{bar.remove();cancel()};}
 });}catch(e){toast(e.message)}
});

// Start only after all module state and event handlers are initialized.
const guestReading=readLocalLibrary(null);
state.positions=guestReading.positions;
state.recents=guestReading.recents;
state.workspaces={...guestReading.workspaces,...state.workspaces};
try{state.audioProgress=JSON.parse(localStorage.getItem(STORAGE+':audio:guest')||'{}')}catch{}
init();

let lastListeningSave=0;
function audioProgressKey(kind,id,session){return 'audio:'+kind+':'+(id||'')+(kind==='argument'?':'+(session||argumentAlignment[id]?.sessions?.[0]?.id||'official'):'')}
function savedArgumentProgress(id,session=null){
 if(session)return state.audioProgress[audioProgressKey('argument',id,session)];
 const sessions=argumentAlignment[id]?.sessions||[];
 const progress=sessions.length?sessions.map(s=>{const p=state.audioProgress[audioProgressKey('argument',id,s.id)];return p?.session===s.id?p:null}):[state.audioProgress[audioProgressKey('argument',id)]];
 return progress.filter(Boolean).sort((a,b)=>(b.savedAt||0)-(a.savedAt||0))[0];
}
function listeningStorage(){return STORAGE+':audio:'+(accountUserId||'guest')}
function mergeListeningProgress(){
 let local={};
 try{local=JSON.parse(localStorage.getItem(listeningStorage())||'{}')}catch{}
 state.audioProgress=newerProgress(local,state.audioProgress);
 try{
  if(accountResolved&&JSON.stringify(local)!==JSON.stringify(state.audioProgress))localStorage.setItem(listeningStorage(),JSON.stringify(state.audioProgress));
 }catch{if(!track?.storageWarning){if(track)track.storageWarning=true;toast('This browser could not save your listening position.')}}
}
function saveListeningProgress(force=false){
 if(!track?.ready||(!force&&Date.now()-lastListeningSave<checkpointMs))return;
 const media=currentMedia(),seconds=currentPosition(),cue=documentCue();
 if(!Number.isFinite(seconds)||seconds<0)return;
 // A pause or page hide can arrive before the next native timeupdate.
 if(!track.dirty&&(!force||!track.started||seconds===track.lastCheckpoint))return;
 const key=documentPlayback?audioProgressKey('document',documentPlayback.id):audioProgressKey('argument',audioCase,audioSession);
 const value={seconds,recording:track.url,duration:currentDuration(),completed:media.ended,
  savedAt:Math.max(Date.now(),(state.audioProgress[key]?.savedAt||0)+1)};
 if(documentPlayback)Object.assign(value,{kind:'document',docId:documentPlayback.id,voice:documentPlayback.voice,
  page:cue?.ranges[0]?.page||0,sourceStart:cue?.ranges[0]?.start||0,text:cue?.text||'',
  cueDuration:cue?cue.end-cue.start:0,offset:cue?Math.max(0,seconds-cue.start):0});
 else Object.assign(value,{kind:'argument',caseId:audioCase,session:audioSession,audioSha256:currentTimedDoc()?.timedSession?.audioSha256||''});
 state.audioProgress[key]=value;mergeListeningProgress();
 track.dirty=false;track.lastCheckpoint=seconds;lastListeningSave=Date.now();
 if(!applyingAccount&&account?.ready&&account.user?.uid===accountUserId&&accountUserId)account.saveAudioProgress(key,state.audioProgress[key]);
}
window.addEventListener('storage',event=>{
 if(event.key===listeningStorage()&&event.newValue){mergeListeningProgress();if(!track)refreshPlayback()}
});
window.addEventListener('online',()=>{
 if(!account?.ready||!accountUserId||account.user?.uid!==accountUserId)return;
 mergeListeningProgress();
 for(const [key,p] of Object.entries(state.audioProgress))account.saveAudioProgress(key,p);
});
window.addEventListener('pagehide',()=>saveListeningProgress(true));document.addEventListener('visibilitychange',()=>{if(document.hidden)saveListeningProgress(true)});

document.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)&&event.target.matches('[data-ref-key]')){event.preventDefault();event.target.click()}});
