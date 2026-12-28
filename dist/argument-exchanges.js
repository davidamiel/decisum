// An exchange is an index into one unmodified transcript, never a second transcript.
const words = s => String(s ?? '').trim().replace(/\s+/g, ' ');
const nameKey = s => words(s).replace(/^(?:(?:chief )?justice|mr\.|mrs\.|ms\.|general)\s+/i,'')
  .replace(/,?\s*(?:jr|sr)\.?$/i,'').replace(/[.,]/g,'').toLowerCase();
const last = s => nameKey(s).split(' ').at(-1);
function resolve(speaker, names) {
  const key = nameKey(speaker);
  if (!key) return null;
  const exact = names.find(n=>nameKey(n)===key);
  if (exact) return exact;
  const surname = names.filter(n=>last(n)===last(speaker));
  // A title + surname or a name missing a middle initial may be resolved only
  // on a unique match to this hearing. Never substitute a namesake by surname.
  if (surname.length!==1 || key.includes(' ') && nameKey(surname[0]).split(' ')[0]!==key.split(' ')[0]) return null;
  return surname[0];
}
export function resolveSpeaker(label, bench=[], advocates=[]) {
  const justice = /^(?:chief )?justice /i.test(words(label));
  return resolve(label,justice?bench:advocates) || label;
}
export function sessionTerm(day, fallback) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(day||'');
  return match ? Number(match[1])-(Number(match[2])<10 ? 1 : 0) : Number(fallback);
}
// Each Callais docket retains the October-term case ID for both recordings.
// Official hearing lists for March and October 2025 are cited in the listener notes.
export function sitting(caseRecord, day, termBenches) {
  const term=sessionTerm(day,caseRecord.term);
  const callais=['24-109','24-110'].includes(caseRecord.id);
  const bench=termBenches[term]?.names || (callais && day==='2025-03-24'
    ? ['John G. Roberts, Jr.','Clarence Thomas','Samuel A. Alito, Jr.','Sonia Sotomayor','Elena Kagan',
       'Neil M. Gorsuch','Brett M. Kavanaugh','Amy Coney Barrett','Ketanji Brown Jackson'] : []);
  if (callais && ['2025-03-24','2025-10-15'].includes(day)) {
    const advocates=[{name:'J. Benjamin Aguinaga',role:'Louisiana'}, {name:'Edward D. Greim',role:'Appellees'}];
    if (day==='2025-03-24') advocates.push({name:'Stuart C. Naifeh',role:'Appellants in 24-110'});
    else advocates.push({name:'Janai Nelson',role:'Press Robinson et al.'}, {name:'Hashim M. Mooppan',role:'United States as amicus'});
    return {bench,advocates};
  }
  return {bench,advocates:caseRecord.advocates||[]};
}
export function turnTime(turn, duration=Infinity) {
  const {start,end}=turn||{};
  return Number.isFinite(start) && start>=0 && start<duration &&
    Number.isFinite(end) && end>start ? start : null;
}
function procedural(text) {
  const residue=text.replace(/\b(?:thank you(?:,? (?:co\s*unsel|general))?|the case is submi\s*tted|anything(?: further| else)?|justice [\p{L}’'-]+|(?:mr\.|ms\.|mrs\.|general) [\p{L}’'-]+|go ahead|you have [\w -]+ remaining|rebuttal|counsel|general|no|laughter|i'm sorry)\b/giu,'');
  if (/^we(?:'ll|’ll| will) hear from justice /i.test(text) || /^anything further (?:on|down) /i.test(text)) return true;
  if (/^(?:thank you, counsel\. )?(?:justice |m[rs]\. )/i.test(text)
    && /^(?:[\s!.,?—–-]|okay|no relation|oh|dos|santos|justice|sotomayor|anything further down on this end|supporting vacatur|court-appointed amicus curiae in support of the judgment below)+$/i.test(residue))return true;
  if (!/[\p{L}\d]/u.test(residue) || /^(?:thank|sure|certainly|yeah|all right|go ahead|counsel|justice|i'm sorry)[. \-–—]*$/i.test(residue)) return true;
  return /^(?:we(?:'ll|’ll| will) hear (?:the )?(?:argument|oral argument)|we(?:'ll|’ll| will) now hear|the case is submitted|the court (?:will|is)|counsel,? you have .*remaining|(?:thank you[,.!]?\s*)?(?:(?:mr\.|ms\.|mrs\.|general|(?:chief )?justice)\s+[\p{L}’'.-]+[.?,!]?\s*)+$|(?:thank you(?:,? counsel)?|thanks|okay|all right|yes|no|nothing further|anything (?:else|further)|you may (?:proceed|begin)|please (?:continue|proceed)|rebuttal)[.?,!]?$)/iu.test(text);
}
function transcriptText(turn) {
  return (turn.text ?? turn.parts?.map(p=>p.text).join(' ') ?? '').trim();
}
export function exchangesFor(turns, {bench=[], advocates=[], rebuttalSpeaker, duration, timed=true}={}) {
  const result=[], seen=new Set();
  let current=null, counsel=null, phase='', lastQuestion=null, openingRebuttal=false;
  const names=advocates.map(a=>a.name).filter(Boolean);
  const rebuttal=resolve(rebuttalSpeaker,names)||rebuttalSpeaker;
  for (const [i,turn] of (turns||[]).entries()) {
    const name=turn.speaker, text=transcriptText(turn);
    const isJustice=turn.justice===true || /^(?:chief )?justice /i.test(name||'');
    const namedAdvocate=/^(?:mr\.|ms\.|mrs\.|general) /i.test(name||'');
    const justice = namedAdvocate || turn.justice===false ? null : resolve(name,bench) || (isJustice?name:null);
    if (justice && text) {
      const start=timed?turnTime(turn,duration):null;
      if (procedural(words(text))) {
        // Calling on another speaker or ending a round breaks the floor.
        if (/\brebuttal\b/i.test(text)) openingRebuttal=true;
        if (/\b(?:justice|general|submitted|rebuttal)\b|(?:mr|ms|mrs)\./i.test(text)) current=null;
      } else {
        // Consecutive follow-ups during the same floor stay together, even
        // across interrupted answers. A new justice always starts a new entry.
        const continuation=current && current.justice===justice &&
          (start===null || lastQuestion===null ? i-current.lastQuestion<=4 : start-lastQuestion<=90);
        if (!continuation) {
          current={turn:i,lastQuestion:i,endTurn:i,justice,start,counsel,phase,response:null,
            excerpt:text.length>128 ? text.slice(0,125).replace(/\s+\S*$/,'')+'…' : text};
          result.push(current);
        }
        lastQuestion=start;current.lastQuestion=i;
      }
    } else if (name && text) {
      const advocate=resolve(name,names) || (namedAdvocate || turn.justice===false ||
        (bench.length && /^[\p{Lu}][\p{L}.’'-]+(?:\s+[\p{L},.’'-]+)+$/u.test(name) && !/unknown|unidentified/i.test(name)) ? name : null);
      if (advocate && (advocate!==counsel || openingRebuttal)) {
        if (current && counsel) current=null;
        phase=openingRebuttal || seen.has(advocate) && advocate===rebuttal ? 'Rebuttal' :
          seen.has(advocate) ? 'Further argument' : advocates.find(a=>a.name===advocate)?.role || '';
        openingRebuttal=false;seen.add(advocate);counsel=advocate;
      }
      if (current && advocate && current.response===null) {
        current.response=i;current.counsel=advocate;current.phase=phase;
      }
    }
    if (current) current.endTurn=i;
  }
  return result;
}
export function exchangeAt(items,turn) {
  return items.findIndex(q=>q.turn<=turn && turn<=q.endTurn);
}
