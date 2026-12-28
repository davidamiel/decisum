import assert from 'node:assert/strict';
import fs from 'node:fs';
import {reconcileLibrary,readingHistory} from '../dist/account-sync.js';
import {activity,setAlert,docketModel,receipt,pinAnchors,anchorVerified,locateQuote,matchingNotes} from '../dist/docket.js';

const record={id:'25-1',name:'Case',sourceUrl:'https://www.supremecourt.gov/example',granted:'2026-03-01',documents:[]};
const p={};
setAlert(p,record,'order',true,100);
assert.equal(docketModel([record],p).unread,0,'no first-use flood');
record.proceedings=[{date:'2026-03-12',description:'Rehearing denied.'}];
record.proceedings.push({...record.proceedings[0]});
const first=docketModel([record,record],p);
assert.equal(first.alerts.length,1);
assert.equal(first.unread,1);
receipt(p,first.alerts[0],120);
assert.equal(docketModel([record],structuredClone(p)).unread,0);
setAlert(p,record,'filing',true,130);
record.documents.push({date:'2026-11-12',title:'Brief',sourceUrl:record.sourceUrl+'/brief.pdf',id:'brief'});
record.documents.push({...record.documents[0],id:'other'});
assert.equal(docketModel([record],p).unread,1);
setAlert(p,record,'filing',false);
assert.equal(docketModel([record],p).unread,0);
setAlert(p,record,'filing',true);
assert.equal(docketModel([record],p).unread,0,'restoring preferences re-baselines');
assert.equal(activity({...record,sourceUrl:'https://example.org',documents:[]}).length,0,'unverified external update');
const interim={id:'26A841',status:'Pending',courtLinks:[{date:'2026-12-11',type:'Order',category:'Decision',label:'Interim stay and request for response',url:record.sourceUrl+'/interim.pdf'}]};
assert.equal(activity(interim)[0].kind,'order','interim relief is not a final decision');
const oral={id:'25-965',argued:'2026-12-09',courtLinks:['Audio','Transcript'].map(type=>({date:'2026-12-09',type,category:'Argument',label:type,url:record.sourceUrl+'/'+type}))};
assert.deepEqual(activity(oral).map(e=>e.label),['Transcript'],'one alert for a transcript and companion recording');
const terms=['catalog','current-term'].flatMap(name=>JSON.parse(fs.readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url),'utf8')).cases);
let count=0;
for(const c of terms){
  const e=activity(c);count+=e.length;
  assert.equal(new Set(e.map(item=>item.id)).size,e.length);
  assert.deepEqual(activity(c),e);
  for(const item of e)assert.ok(item.url.startsWith('https://'));
}
const raw='the question presented is here';
const [anchor]=pinAnchors([{page:0,start:4,end:12,quote:'question'}],[{text:raw}]);
assert.ok(anchorVerified(anchor,raw));
assert.ok(!anchorVerified(anchor,'the decision presented is here'));
assert.ok(!anchorVerified(anchor,raw.replace('here','elsewhere')));
assert.ok(anchorVerified({start:4,end:12,quote:'question'},raw),'legacy quote');
assert.equal(locateQuote('same same','same'),-1);
assert.equal(locateQuote('same same','same',1),5);
assert.equal(matchingNotes([{quote:'Important passage',comment:'comment'}],{query:'port',filter:'comments'}).length,1);
const state={positions:{doc:{page:10,savedAt:101}},recents:['doc'],audioProgress:{},notes:[],saved:[]};
const note={id:'note',docId:'doc',comment:'memo'};
reconcileLibrary(state,{positions:{doc:{page:11,savedAt:100}},notes:[note,note],saved:['a','a'],recents:['other','doc']});
assert.equal(state.positions.doc.page,10);
assert.equal(state.notes.length,1);assert.deepEqual(state.saved,['a']);
assert.deepEqual(readingHistory(['new'],['old'],{old:{savedAt:1},new:{savedAt:3}}),['new','old']);

// Exercise the actual client against minimal in-memory Firebase substitutes.
// This is a transport-contract test. It does not contact Firebase or test rules.
const src=fs.readFileSync(new URL('../src/firebase/client.js',import.meta.url),'utf8');
const mock=fs.readFileSync(new URL('./fixtures/docket-firebase.js',import.meta.url),'utf8');
const wrapped=mock+'\n'+src.replace(/^import .*$/gm,'');
const {connect,testing:t}=await import('data:text/javascript;base64,'+Buffer.from(wrapped).toString('base64'));
const calls=[];
const client=connect({},e=>calls.push(e));
const wait=()=>new Promise(resolve=>setImmediate(resolve));
t.signIn('A');
t.deliver('notes',[{id:note.id,value:note}]);
t.deliver('saved',[{id:'legacy',value:{caseId:'legacy'}}]);
t.deliver('progress',[{id:'doc',value:{page:10,savedAt:200}}]);
assert.equal(client.ready,true);
assert.equal(calls.at(-1).uid,'A');
const old=t.watchers.get('notes');
await client.save({...state,notes:[],saved:[]},true);
assert.ok(!t.writes.some(w=>w.remove),'no partial snapshot deletions');
assert.ok(!t.writes.some(w=>w.ref.endsWith('/doc')),'no stale visible reader push');
const audio='audio:argument:25-1:s1';
const path='users/A/progress/'+encodeURIComponent(audio);
t.cloud.set(path,{id:audio,value:{seconds:85,savedAt:120}});
client.saveAudioProgress(audio,{seconds:100,savedAt:100});
await wait();
assert.equal(t.cloud.get(path).value.seconds,85,'ignore stale progress writes');
client.saveAudioProgress(audio,{seconds:14,savedAt:130});
await wait();
assert.equal(t.cloud.get(path).value.seconds,14,'newest intentional rewind');
await client.save({...state,notes:[],saved:[]},true,{case:'legacy',note:'note'});
assert.equal(t.writes.filter(w=>w.remove).length,2);
t.failNext=true;
await client.save({...state,notes:[note]},true);
await wait();assert.equal(calls.at(-1).type,'error');
// A snapshot from a different collection must not hide an unsynced note.
t.deliver('progress',[]);
assert.equal(calls.at(-1).notes[0].comment,'memo');
client.retry();await wait();
assert.equal(t.cloud.get('users/A/notes/note').value.comment,'memo');
// A separate SDK instance has a distinct auth/listener/cache lifetime.
const peerModule=await import('data:text/javascript;base64,'+Buffer.from(wrapped+'\n// second simulated device').toString('base64'));
const peer=peerModule.testing,peerCalls=[];
peer.cloud=t.cloud;
const client2=peerModule.connect({},e=>peerCalls.push(e));
peer.signIn('A');
peer.deliver('notes',[peer.cloud.get('users/A/notes/note')]);
peer.deliver('saved',[]);
peer.deliver('progress',[peer.cloud.get(path)]);
assert.equal(peerCalls.at(-1).audioProgress[audio].seconds,14);
assert.equal(peerCalls.at(-1).notes[0].comment,'memo');
client2.saveAudioProgress(audio,{seconds:44,savedAt:140});
client.saveAudioProgress(audio,{seconds:80,savedAt:132});
await wait();
// Replaying an older device checkpoint after the newer transaction cannot
// undo the seek even when the page remains open on that device.
client2.saveAudioProgress(audio,{seconds:46,savedAt:142});
await wait();
client.saveAudioProgress(audio,{seconds:80,savedAt:132});
await wait();assert.equal(t.cloud.get(path).value.seconds,46);
const previousNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');
Object.defineProperty(globalThis,'navigator',{value:{onLine:false},configurable:true});
try{
  client2.saveAudioProgress(audio,{seconds:8,savedAt:150});
  await wait();
  assert.equal(t.cloud.get(path).value.seconds,46,'offline checkpoints wait for reconnection');
  globalThis.navigator.onLine=true;
  client2.retry();
  await wait();
  assert.equal(t.cloud.get(path).value.seconds,8,'offline rewind survives reconnect');
}finally{
  if(previousNavigator)Object.defineProperty(globalThis,'navigator',previousNavigator);
  else delete globalThis.navigator;
}
client2.dispose();
t.signIn('B');
old.next({docs:[{data:()=>({id:note.id,value:note})}],metadata:{}});
old.error(new Error('late'));
assert.equal(calls.at(-1).type,'session','ignore late callbacks');
for(const key of ['notes','saved','progress'])t.deliver(key,[]);
assert.deepEqual(calls.at(-1).notes,[]);
assert.equal(calls.at(-1).uid,'B');
assert.equal(client.ready,true);
await client.logout();
assert.equal(client.user,null);
client.dispose();
console.log('Docket checks passed:',terms.length,'records,',count,'activity entries, opt-ins, receipts, deduplication, anchors, timestamp reconciliation, partial writes, retry, account isolation (Firebase substitute).');
