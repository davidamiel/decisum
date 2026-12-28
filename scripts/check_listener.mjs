import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ListeningTrack, boundedTime, mappedPosition, newerProgress, sameRecording} from '../dist/listening-track.js';
import {sitting, sessionTerm, exchangesFor, exchangeAt, turnTime} from '../dist/argument-exchanges.js';
import {sentenceAtTime} from '../dist/transcript-timing.js';

class Media extends EventTarget {
  readyState=0; paused=true; ended=false; currentTime=0; duration=Number.NaN;
  play(){ this.paused=false; return Promise.resolve() }
  pause(){this.paused=true}
  removeAttribute(name){if(name==='src')this.src=''}
  load(){this.readyState=0;this.currentTime=0;this.duration=Number.NaN}
  fire(type){this.dispatchEvent(new Event(type))}
  ready(){this.readyState=1; this.duration=200;this.fire('loadedmetadata')}
}
const saves=[],changes=[];
function make(seconds=47,waitForCue=false){
 const media=new Media();
 const t=new ListeningTrack({media,url:'./sample.mp3',seconds,waitForCue,
   onTick:()=>assert(Number.isFinite(t.position)),onChange:name=>changes.push(name),
   onSave:()=>{if(t.ready&&t.dirty){saves.push(t.position);t.dirty=false}}});
 t.load(false);return t;
}
const a=make();
assert.equal(a.position,47);
assert.equal(a.media.currentTime,0);
assert.equal(a.media.paused,true);
a.media.fire('timeupdate');a.media.fire('pause');a.dispose();
assert.equal(a.media.src,'','closing releases the recording');
assert.deepEqual(saves,[],'closing during startup cannot replace local progress with zero');
const b=make(35);
a.media.ready();a.media.fire('error');
assert.equal(b.position,35);assert.deepEqual(changes,['pause']);
b.media.ready();assert.equal(b.media.currentTime,35);assert.equal(b.media.muted,false);
await b.play();b.pause();assert.equal(b.media.paused,true);
b.seek(7);assert.equal(b.media.currentTime,7);assert.deepEqual(saves,[7]);
b.seek(-5);assert.equal(b.position,0);assert.equal(saves.at(-1),0,'intentional rewind');
b.seek(Infinity);assert.equal(b.position,0);
b.seek(230);assert.equal(b.position,200);
b.media.ended=true;b.media.fire('ended');assert.equal(b.wantsPlayback,false);
await b.play();assert.equal(b.position,0);
const delayed=make(25,true);
delayed.media.ready();assert.equal(delayed.media.muted,true);assert.equal(delayed.ready,false);
delayed.seek(28);assert.equal(delayed.media.currentTime,28);assert.equal(delayed.media.muted,false);
assert.equal(delayed.waitForCue,false,'late cue response cannot supersede a user seek');
const before=make();before.seek(127);assert.equal(before.media.currentTime,0);before.media.ready();assert.equal(before.media.currentTime,127);
const abandoned=make();let fail;
abandoned.media.play=()=>new Promise((resolve,reject)=>{fail=reject});
const request=abandoned.play();abandoned.pause();abandoned.dispose();
const events=changes.length;
fail(new Error('Interrupted'));await request;assert.equal(changes.length,events);
const after=make(67);after.media.ready();after.media.fire('error');assert.equal(after.failed,true);
assert.equal(after.position,67);assert.equal(after.wantsPlayback,false);
assert.equal(sameRecording({kind:'argument',recording:'a',audioSha256:'old'},'a','new'),false);
assert.equal(sameRecording({kind:'argument',seconds:56},'a'),true);
assert.equal(sameRecording({recording:'a'},'b'),false);
assert.equal(boundedTime(350,21.8),21.8);
const original={paragraph:1,start:20,end:30,text:'Same text',ranges:[{page:1,start:20,end:29}]};
const replacement={...original,start:90,end:110},other={...replacement,start:22,end:32,paragraph:2,ranges:[{page:3,start:0,end:9}]};
assert.equal(mappedPosition([other,replacement],null,original,25),100);
assert.equal(mappedPosition([other,replacement],{text:original.text,offset:2}),null);
assert.equal(mappedPosition([other,replacement],{text:original.text,offset:5,cueDuration:10,page:1,sourceStart:20}),100);
assert.equal(mappedPosition([other],{text:'Changed text',page:3,sourceStart:0}),null);
const local={'audio:argument:a:s':{seconds:5,savedAt:3}},remote={'audio:argument:a:s':{seconds:72,savedAt:2},'audio:document:d':{seconds:82,savedAt:1}};
assert.deepEqual(newerProgress(local,remote),{...remote,...local});
assert.deepEqual(newerProgress(remote,local),{...remote,...local});
assert.deepEqual(newerProgress(local,{foo:{seconds:1},'audio:bad':{seconds:null,savedAt:5}}),local);

const bench=['Justice First','Justice Second','Chief Justice Third'];
const advocates=[{name:'Ms. Respondent',role:'respondent'},{name:'Mr. Petitioner',role:'petitioner'}];
const turns=[
 ['Chief Justice Third','We will hear argument now in case 12.'],
 ['Mr. Petitioner','May it please the Court.'],
 ['Justice First','What do you mean?'],
 ['Mr. Petitioner','I mean --'],
 ['Justice First','What about a different case?'],
 ['Mr. Petitioner','That would depend.'],
 ['Justice Second','Would that be final?'],
 ['Justice First','One moment.'],
 ['Mr. Petitioner','Only if a judgment has been entered.'],
 ['Chief Justice Third','Thank you, counsel. Justice First? Justice Second?'],
 ['Ms. Respondent','Good morning.'],
 ['Justice First','How would that work?'],
 ['Ms. Respondent','As usual.'],
 ['Chief Justice Third','Thank you, counsel. Rebuttal, Mr. Petitioner?'],
 ['Mr. Petitioner','Two final points.'],
 ['Justice Second','What about jurisdiction?'],
 ['Mr. Petitioner','That issue is waived.'],
 ['Chief Justice Third','Thank you, counsel. The case is submitted.'],
].map(([speaker,text],i)=>({speaker,text,start:i*3,end:i*3+3}));
const grouped=exchangesFor(turns,{bench,advocates});
assert.deepEqual(grouped.map(x=>x.turn),[2,6,7,11,15]);
assert.equal(grouped[0].response,3);assert.equal(grouped[0].endTurn,5);
assert.equal(grouped[3].counsel,'Ms. Respondent');
assert.equal(grouped.at(-1).phase,'Rebuttal');
assert.equal(exchangeAt(grouped,4),0);assert.equal(exchangeAt(grouped,6),1);
assert.equal(exchangeAt(grouped,9),-1);
assert.equal(exchangesFor(turns,{bench,advocates,timed:false})[0].start,null);
assert.equal(exchangesFor([{text:'No speaker'}],{bench,advocates}).length,0);
assert.equal(turnTime({start:20,end:20}),null);assert.equal(turnTime({start:8,end:10},5),null);
assert.equal(sessionTerm('2025-03-24'),2024);assert.equal(sessionTerm('2025-10-15'),2025);

const read=name=>JSON.parse(fs.readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url),'utf8'));
const cases=new Map([...read('catalog').cases,...read('current-term').cases].map(c=>[c.id,c]));
const benches=read('term-benches'),records=read('argument-alignment');
let sessions=0,exchanges=0,untimed=0,replies=0,rebuttals=0;
const unique=new Set();
for(const [caseId,record] of Object.entries(records)){
 const c=cases.get(caseId);
 for(const s of record.sessions){
  const date=s.date||(/ - [A-Za-z]+ \d+, \d{4}$/.test(s.title)?new Date(s.title.split(' - ').at(-1)+' UTC').toISOString().slice(0,10):c.argued);
  const panel=sitting(c,date,benches),duration=s.alignmentQuality?.duration??Math.max(...s.turns.map(t=>t.end));
  const items=exchangesFor(s.turns,{...panel,duration,rebuttalSpeaker:s.rebuttalSpeaker});
  assert(items.length>0,'No exchange found for '+caseId+' '+s.id);
  let previous=-1;
  for(const item of items){
   const turn=s.turns[item.turn];
   assert(panel.bench.includes(item.justice));
   assert(item.turn>previous);previous=item.endTurn;
   assert(turn.text.trim().startsWith(item.excerpt.replace(/…$/,'')));
   assert(!/^We (?:will|shall) hear argument\b|^Thank you, counsel\. The case is submitted\./i.test(item.excerpt),item.excerpt);
   if(item.start===null)untimed++;
   else{
    assert.equal(item.start,turn.start);assert(item.start>=0&&item.start<duration);
    assert(sentenceAtTime(turn,item.start),'No matching text at '+caseId+' '+item.start);
   }
   if(item.response!==null){assert(item.response>item.turn&&item.response<=item.endTurn);replies++}
   if(item.phase==='Rebuttal')rebuttals++;
  }
  exchanges+=items.length;sessions++;unique.add(s.audioUrl);
 }
}
console.log('Listener and exchange checks passed.',{cases:Object.keys(records).length,sessions,distinctRecordings:unique.size,exchanges,untimed,replies,rebuttals});
