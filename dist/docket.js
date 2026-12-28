// Stored under each user's existing progress collection. Each independent
// preference and receipt has its own key, so marking one item read cannot
// accidentally revert a different tab's choices.
export const alertTypes = {
  decision: 'Decisions',
  argument: 'Arguments',
  filing: 'Filings',
  order: 'Orders and docket entries'
};
const court = url => /^https:\/\/(?:www\.)?supremecourt\.gov\//i.test(url || '');
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const day = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s));
const newest = (a,b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
const prefKey = (id,kind) => '_alerts:' + id + ':' + kind;
const readKey = id => '_read:' + id;

// Derive baseline IDs from the Court URL and any known revision identifier.
// A short stable composite ID keeps Firestore paths independent of URL length.
function eventId(key) {
  let a=0x811c9dc5, b=0x1505;
  for (let i=0;i<key.length;i++) {
    a=Math.imul(a ^ key.charCodeAt(i),0x01000193);
    b=Math.imul(b,33) ^ key.charCodeAt(i);
  }
  return (a>>>0).toString(36) + '-' + (b>>>0).toString(36);
}

export function activity(record) {
  if (!record || !record.id) return [];
  const events = new Map();
  const add = (kind,date,label,url,docId,identity) => {
    if (!day(date) || !court(url) || !clean(label)) return;
    const key = JSON.stringify([record.id, identity]);
    if (events.has(key)) return;
    events.set(key,{key,id:eventId(key),caseId:record.id,kind,date,label:clean(label),url,docId});
  };
  const published = [...(record.documents || []), ...(record.courtLinks || [])];
  const urls=new Set();
  const transcripts = new Set(published.filter(d=>d.type==='Transcript' && court(d.sourceUrl || d.url) &&
    !d.auxiliary && (!d.filedFor || d.filedFor===record.id)).map(d=>d.date));
  for (const d of published) {
    if (d.auxiliary || d.filedFor && d.filedFor!==record.id) continue;
    if (d.type==='Audio' && transcripts.has(d.date)) continue;
    const url = d.sourceUrl || d.url;
    if(!court(url)||!day(d.date)||!clean(d.title || d.label))continue;
    const identity=url.split('#')[0];
    if(urls.has(identity))continue;
    urls.add(identity);
    // Pending emergency applications can carry interim stays in the
    // Decision category. An interim order does not decide the application.
    const kind = d.type==='Order' && (!record.decided || record.decided!==d.date) ? 'order'
      : /decision|opinion/i.test(d.category) ? 'decision'
      : /argument|transcript/i.test(d.category) ? 'argument'
      : /order/i.test(d.type || d.category) ? 'order' : 'filing';
    add(kind,d.date,d.title || d.label,url,d.id,
      ['source',identity,d.revisionSourceUrl || d.sourceSha256 || '']);
  }
  // Prefer a dated document to a second notice for the same milestone.
  for(const [kind,date,label] of [
    ['decision',record.decided,'Decision recorded'],
    ['argument',record.argued,'Oral argument'],
    ['argument',record.scheduledArgument,'Argument scheduled'],
    ['order',record.granted,'Review granted']
  ]) {
    if (![...events.values()].some(e=>e.kind===kind && e.date===date)) {
      add(kind,date,label,record.sourceUrl,null,[kind,date,label]);
    }
  }
  // Global orders include incidental citations. Only use entries attached
  // to the official docket for this case, never an inferred number match.
  const milestones=new Set([...events.values()].filter(e=>['decision','order'].includes(e.kind)).map(e=>e.date));
  for (const p of record.proceedings || []) {
    if (!/\b(?:order(?:ed)?|stay|denied|granted|dismissed|withdrawn|judgment|rehearing|reschedul\w+)\b/i.test(p.description)) continue;
    if (milestones.has(p.date)) continue;
    add('order',p.date,p.description,record.sourceUrl,null,['entry',p.date,clean(p.description)]);
  }
  return [...events.values()].sort(newest);
}

export function setAlert(positions,record,kind,enabled,now=Date.now()) {
  if (!Object.hasOwn(alertTypes,kind) || !record) return;
  const key=prefKey(record.id,kind);
  if (!!positions[key]?.enabled===enabled) return;
  const baseline=enabled ? activity(record).filter(e=>e.kind===kind).map(e=>e.id) : [];
  positions[key]={enabled,baseline,savedAt:now};
}

export function receipt(positions,event,now=Date.now()) {
  positions[readKey(event.id)]={savedAt:now,key:event.key};
}

export function docketModel(records,positions,sort='activity',asOf) {
  const entries=[],alerts=[],seen=new Set();
  for (const c of records) {
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id);
    const prefs=Object.fromEntries(Object.keys(alertTypes).map(k=>[k,positions[prefKey(c.id,k)]]));
    const events=activity(c);
    const changes=events.filter(e=>{
      const pref=prefs[e.kind];
      return pref?.enabled && Array.isArray(pref.baseline) && !pref.baseline.includes(e.id);
    }).map(e=>({...e,name:c.name,read:positions[readKey(e.id)]?.key===e.key}));
    alerts.push(...changes);
    const latestEvent=asOf?events.find(e=>e.date<=asOf):events[0];
    entries.push({c,prefs,events,latestEvent,unread:changes.filter(e=>!e.read).length});
  }
  const name=(a,b)=>a.c.name.localeCompare(b.c.name);
  const latest=(a,b)=>(b.latestEvent?.date||'').localeCompare(a.latestEvent?.date||'') || name(a,b);
  entries.sort(sort==='name'?name:sort==='unread'?(a,b)=>b.unread-a.unread||latest(a,b):latest);
  return {entries,alerts:alerts.sort(newest),unread:alerts.filter(e=>!e.read).length};
}

export function matchingNotes(notes,{query='',filter='all'}={},context=()=> '') {
  const q=query.trim().toLocaleLowerCase();
  return notes.filter(n=>{
    if(filter==='comments' && !n.comment?.trim())return false;
    if(filter==='highlights' && !n.quote?.trim())return false;
    if(!['all','comments','highlights'].includes(filter) && n.color!==filter)return false;
    return !q || [n.quote,n.comment,context(n)].some(s=>String(s||'').toLocaleLowerCase().includes(q));
  }).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
}

// Previously the first copy of a repeated quote always won. Map only a
// matching, unambiguous occurrence, or one whose ordinal can be established.
export function locateQuote(text,quote,ordinal) {
  if(!quote)return -1;
  let at=text.indexOf(quote);
  if(at<0)return -1;
  if(!Number.isInteger(ordinal))return text.indexOf(quote,at+1)===-1 ? at : -1;
  while(ordinal-->0 && at>=0)at=text.indexOf(quote,at+1);
  return at;
}

const comparable = text => String(text||'').normalize('NFKC').replace(/[\s\u00ad-]/gu,'');
export function anchorVerified(anchor,source) {
  if(!anchor || typeof source!=='string' || !Number.isInteger(anchor.start) ||
    !Number.isInteger(anchor.end) || anchor.start<0 || anchor.end<=anchor.start || anchor.end>source.length)return false;
  const segment=source.slice(anchor.start,anchor.end);
  if(typeof anchor.original==='string') {
    return segment===anchor.original &&
      (!anchor.before || source.slice(Math.max(0,anchor.start-anchor.before.length),anchor.start)===anchor.before) &&
      (!anchor.after || source.slice(anchor.end,anchor.end+anchor.after.length)===anchor.after);
  }
  return !!anchor.quote && comparable(segment)===comparable(anchor.quote);
}

export function pinAnchors(anchors,pages) {
  return anchors.map(a=>{
    const text=pages?.[a.page]?.text;
    if(!text || a.start<0 || a.end>text.length)return a;
    return {...a,original:text.slice(a.start,a.end),
      before:text.slice(Math.max(0,a.start-24),a.start),after:text.slice(a.end,a.end+24)};
  });
}
