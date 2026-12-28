// Server-free first paint and hydrated navigation share the same markup.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const href = c => '#/case/'+encodeURIComponent(c.id);
const stamp = (day,long=false) => '<time datetime="'+esc(day)+'">'+new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:long?'long':'short',day:'numeric',...(long?{year:'numeric'}:{})})+'</time>';
const glyphs = {
 search:'M21 21l-6-6M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16',
 theme:'M20.8 14A9 9 0 0 1 10 3a9 9 0 1 0 10.8 11Z',
 account:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21a8 7 0 0 1 16 0',
 down:'M6 9l6 6 6-6', next:'M4 12h16m-6-6 6 6-6 6', menu:'M3 5h18M3 12h18M3 19h18',
 audio:'M3 14v-3a9 9 0 0 1 18 0v3 M3 12h4v8H3z M17 12h4v8h-4z',
 book:'M12 6Q6 3 2 5v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[name]+'"/></svg>';
export function publicHeader({page='home',user='',badge='',compact=false,asOf,personal=''}={}) {
 const link=([id,label])=>`<a href="#/${id}" ${page===id?'aria-current="page"':''}>${label}</a>`;
 const core=[['cases','Cases'],['orders','Orders'],['justices','Justices']];
 const more=[['applications','Emergency applications'],['advocates','Advocates'],['amici','Amicus briefs'],['areas','Areas of law'],['cases?view=all','Cases across all terms'],['about','About Decisum']];
 const explore=`<details class="explore-menu ${more.some(([id])=>id===page)?'current':''}"><summary>Explore ${icon('down')}</summary><div class="press-sheet">${more.map(link).join('')}</div></details>`;
 const alerts=`<button data-action="open-alerts">Alerts${badge}</button>`;
 const docket=link(['library','My Docket']);
 const resume=personal&&page!=='library'?`<details class="resume-menu"><summary>My Docket ${icon('down')}</summary>
   <div class="press-sheet"><a href="#/library">View My Docket</a>${personal}</div></details>`:docket;
 const search=`<button data-action="global-search" aria-label="Search">${icon('search')}<span>Search</span></button>`;
 const account=user?`<details class="account-menu"><summary aria-label="Account">${icon('account')}<span>Account</span></summary><div class="press-sheet"><strong>${esc(user)}</strong>${docket}${alerts}<button data-action="account-signout">Sign out</button></div></details>`:`<button data-action="account-signin">${icon('account')}<span>Sign in</span></button>`;
 return `<header class="app-header press${compact?' compact':''}">
 <a class="skip-press" href="#main-content">Skip to content</a>
 <div class="press-top">
   <div class="press-start">
     <details class="mobile-menu"><summary aria-label="Menu">${icon('menu')}<span>Menu</span></summary>
       <nav class="press-sheet" aria-label="Site menu">${asOf?`<strong>Updated ${stamp(asOf,true)}</strong>`:''}${[['home','Home'],...core,...more].map(link).join('')}${docket}${alerts}<button data-action="open-notes">Notes</button><button data-action="change-theme">Switch theme</button></nav>
     </details>
     ${compact?search:`<div class="press-edition"><span>Supreme Court of the United States</span>${asOf?`Updated ${stamp(asOf,true)}`:''}</div>`}
   </div>
   <a class="press-name" href="#/home" aria-label="Decisum home"><img src="brand/decisum.svg" width="218" height="44" alt="Decisum"></a>
   <div class="press-end">${compact?'':search}<button data-action="change-theme" aria-label="Switch theme" title="Switch theme">${icon('theme')}</button>${account}</div>
 </div>
 <nav class="press-nav" aria-label="Main navigation">
   <div>${core.map(link).join('')}</div><img src="brand/fan.svg" alt="" width="24" height="24">
   <div>${explore}<button class="phone-search" data-action="global-search">Search</button>${resume}${alerts}</div>
 </nav>
 </header>`;
}

export function homeContent({cases,term,issues,photo,courtroom}) {
 const merits = cases.filter(c=>!c.collectionOnly && c.collection==='Cases for argument');
 const active = merits.filter(c=>+c.term===+term.term);
 const orderBy = key => (a,b)=>String(b[key]).localeCompare(String(a[key])) || a.name.localeCompare(b.name);
 const decisions=merits.filter(c=>c.decided && c.decided<=term.asOf && c.decision?.holding && c.documents.some(d=>d.category==='Decision' && d.textPath)).sort(orderBy('decided'));
 const lead=decisions[0];
 const agenda=active.filter(c=>c.scheduledArgument>term.asOf && !c.argued && !c.decided).sort((a,b)=>a.scheduledArgument.localeCompare(b.scheduledArgument)||a.name.localeCompare(b.name));
 const events=[];
 for (const c of term.cases) {
   for(const [date,label] of [[c.decided,/\d+A\d/.test(c.docket)?'Order issued':c.status==='Dismissed'?'Dismissed':'Decision issued'],[c.granted,'Review granted'],[c.argued,'Argument heard']]){
     if(date && date<=term.asOf && !(c.id===lead?.id && date===lead.decided))events.push({date,label,c});
   }
   const records=[...(c.courtLinks||[]),...c.documents.filter(d=>!d.auxiliary&&d.sourceUrl?.includes('/DocketPDF/')).map(d=>({id:d.id,label:d.title,url:d.sourceUrl,date:d.date,category:d.category}))];
   for(const link of records)if(link.date && link.date<=term.asOf && !['Decision','Argument','Order'].includes(link.category))
     events.push({date:link.date,label:link.category==='Amicus'?'Amicus brief':'Filing',c,link});
 }
 const seen=new Set();
 const activity=events.sort((a,b)=>b.date.localeCompare(a.date)||a.c.name.localeCompare(b.c.name)).filter(({c})=>!seen.has(c.id)&&seen.add(c.id)).slice(0,3);
 const audioSeen=new Set();
 const recordings=active.filter(c=>c.audio?.url && issues[c.id] && c.argued && c.argued<=term.asOf).sort(orderBy('argued')).filter(c=>!audioSeen.has(c.audio.url)&&audioSeen.add(c.audio.url)).map(c=>({...c,text:issues[c.id].text}));
 return {decisions,recordings,activity,agenda,photo,courtroom,asOf:term.asOf};
}

function photograph(image,hero=false){
 return `<figure class="${hero?'hero-photo':'argument-photo'}"><img src="${esc(image.path)}" alt="${esc(image.alt)}" width="${image.width}" height="${image.height}" ${hero?'fetchpriority="high"':'loading="lazy"'} decoding="async"><figcaption>Carol M. Highsmith / Library of Congress</figcaption></figure>`;
}

function renderFeature(kind,items){
 const opinion=kind==='decisions';
 const c=items[0];
 const doc=opinion && c.documents.find(d=>d.category==='Decision' && d.textPath);
 // Keep spaced citations such as 52 U. S. C. together in the opinion preview.
 const description=opinion?c.decision.holding.split(/(?<=[a-z]{2}\.)\s+(?=[A-Z][a-z])/).slice(0,2).join(' '):c.text;
 return `<div class="dateline">${stamp(opinion?c.decided:c.argued,true)}</div>
 <h3><a href="${href(c)}">${esc(c.name)}</a></h3>
 <p class="feature-description">${esc(description)}</p>
 ${opinion?`<a class="read-lead" href="#/reader/${encodeURIComponent(c.id)}?doc=${encodeURIComponent(doc.id)}">${icon('book')} Read the opinion</a>`
 :`<button data-value="${esc(c.id)}" data-action="listen">${icon('audio')} Listen to argument</button>`}`;
}

function bulletin({date,label,c,link}){
 const target=link?.id?'#/reader/'+encodeURIComponent(c.id)+'?doc='+encodeURIComponent(link.id):link?.url||href(c);
 const external=link?.url&&!link.id;
 return `<li><a href="${esc(target)}" ${external?'target="_blank" rel="noopener noreferrer"':''}>
   <span class="dateline">${stamp(date)}<span>${esc(label)}</span></span>
   <span>${esc(c.name)}${external?' ↗':''}</span>
   ${link?`<span class="sr-only">${esc(link.label)}${external?' (Court website, new tab)':''}</span>`:''}
 </a></li>`;
}

function calendar(agenda){
 const days=new Map();
 for(const c of agenda){
   const day=c.scheduledArgument;
   if(!days.has(day)){
     if(days.size===4)break;
     days.set(day,[]);
   }
   days.get(day).push(c);
 }
 return [...days].map(([day,scheduled])=>`<div class="sitting-day">
   <div class="dateline">${stamp(day,true)}</div>
   ${scheduled.map(c=>`<a href="${href(c)}">${esc(c.name)}</a>`).join('')}
 </div>`).join('')||'<p>No upcoming arguments are scheduled in the archive.</p>';
}

export function renderHome(data){
 const {activity,agenda}=data;
 const story=(kind,image)=>{
   const items=data[kind],opinion=kind==='decisions';
   const label=opinion?'Recent opinions':'Recent oral arguments';
   return `<section class="court-story court-story--${opinion?'opinion':'argument'}" aria-labelledby="home-${kind}">
     <h2 class="home-section-title" id="home-${kind}">${label}</h2>
     ${items.length?`<article class="main-feature">
       <div data-feature="${kind}">${renderFeature(kind,items)}</div>${image?'\n       '+photograph(image):''}
     </article>${items.length>1?`<ul class="more-cases" aria-label="More ${opinion?'recent opinions':'recent oral arguments'}">${items.slice(1,3).map(c=>`<li><a href="${href(c)}">${esc(c.name)}</a>${stamp(opinion?c.decided:c.argued)}</li>`).join('')}</ul>`:''}`:`<p class="home-empty">${opinion?'No opinions are available in the archive.':'No recordings are available for this term.'}</p>`}
   </section>`;
 };
 return `<main class="main edition" id="main-content" tabindex="-1">
   <section class="archive-hero" aria-labelledby="archive-heading">
     <div class="hero-copy">
       <h1 id="archive-heading">Explore the Supreme Court’s record.</h1>
       <p>Read opinions and briefs, listen to oral arguments, and trace cases across terms in this independent archive.</p>
       <div class="hero-actions"><button data-action="global-search" type="button">${icon('search')} Search the archive</button><a href="#/cases?view=all">Browse all cases ${icon('next')}</a></div>
     </div>
     ${photograph(data.photo,true)}
   </section>
   <div class="home-content">
    <div class="home-features">
      ${story('decisions')}
      ${story('recordings',data.courtroom)}
    </div>
    <aside class="edition-desk" aria-label="Court calendar and activity">
     <section class="recent-filings"><h2 class="home-section-title">Latest activity</h2>
       ${activity.length?`<ul>${activity.map(bulletin).join('')}</ul>`:'<p>No recent filings or decisions in the archive.</p>'}
     </section>
     <section class="upcoming"><h2 class="home-section-title">Upcoming arguments</h2>${calendar(agenda)}<a class="schedule-link" href="#/cases">Browse the current term ${icon('next')}</a></section>
    </aside>
   </div>
 </main>`;
}
