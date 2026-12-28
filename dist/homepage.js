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
 book:'M12 6Q6 3 2 5v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14',
 bell:'M3 17h18l-2-3V9a7 7 0 0 0-14 0v5l-2 3M10 20q2 3 4 0'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+glyphs[name]+'"/></svg>';
export function publicHeader({page='home',user='',badge='',compact=false}={}) {
 const link=([id,label])=>`<a href="#/${id}" ${page===id?'aria-current="page"':''}>${label}</a>`;
 const core=[['cases','Cases'],['orders','Orders'],['justices','Justices']];
 const more=[['applications','Emergency applications'],['advocates','Advocates'],['amici','Amicus briefs'],['areas','Areas of law'],['cases?view=terms','Browse terms'],['about','About Decisum']];
 const explore=`<details class="explore-menu ${more.some(([id])=>id===page)?'current':''}"><summary>Explore ${icon('down')}</summary><div class="press-sheet">${more.map(link).join('')}</div></details>`;
 const alerts=`<button data-action="open-alerts">Alerts${badge}</button>`;
 const docket=link(['library','My Docket']);
 const account=user?`<details class="account-menu"><summary aria-label="Account">${icon('account')}<span>Account</span></summary><div class="press-sheet"><strong>${esc(user)}</strong>${docket}${alerts}<button data-action="account-signout">Sign out</button></div></details>`:`<button data-action="account-signin">${icon('account')}<span>Sign in</span></button>`;
 return `<header class="app-header press${compact?' compact':''}">
 <a class="skip-press" href="#main-content">Skip to content</a>
 <div class="press-top">
   <div class="press-start">
     <details class="mobile-menu"><summary aria-label="Menu">${icon('menu')}<span>Menu</span></summary>
       <nav class="press-sheet" aria-label="Site menu">${[['home','Home'],...core,...more].map(link).join('')}${docket}${alerts}<button data-action="open-notes">Notes</button><button data-action="change-theme">Switch theme</button></nav>
     </details>
     <button data-action="global-search" aria-label="Search">${icon('search')}<span>Search</span></button>
   </div>
   <a class="press-name" href="#/home" aria-label="Decisum home"><img src="brand/decisum.svg" width="218" height="44" alt="Decisum"></a>
   <div class="press-end"><button data-action="change-theme" aria-label="Switch theme" title="Switch theme">${icon('theme')}</button>${account}</div>
 </div>
 <nav class="press-nav" aria-label="Main navigation">
   <div>${core.map(link).join('')}</div><img src="brand/fan.svg" alt="" width="24" height="24">
   <div>${explore}<button class="phone-search" data-action="global-search">Search</button>${docket}${alerts}</div>
 </nav>
 </header>`;
}

export function homeContent({cases,term,issues,profiles}) {
 const merits = cases.filter(c=>!c.collectionOnly && c.collection==='Cases for argument');
 const active = merits.filter(c=>+c.term===+term.term);
 const orderBy = key => (a,b)=>String(b[key]).localeCompare(String(a[key])) || a.name.localeCompare(b.name);
 const decisions=merits.filter(c=>c.decided && c.decided<=term.asOf && c.decision?.holding && c.documents.some(d=>d.category==='Decision' && d.textPath)).sort(orderBy('decided'));
 const lead=decisions[0], opinion=lead?.documents.find(d=>d.category==='Decision'&&d.textPath);
 const agenda=active.filter(c=>c.scheduledArgument>term.asOf && !c.argued && !c.decided).sort((a,b)=>a.scheduledArgument.localeCompare(b.scheduledArgument)||a.name.localeCompare(b.name));
 const events=[];
 for (const c of term.cases) {
   if(c.id===lead?.id)continue;
   for(const [date,label] of [[c.decided,/\d+A\d/.test(c.docket)?'Order issued':c.status==='Dismissed'?'Dismissed':'Decision issued'],[c.granted,'Review granted'],[c.argued,'Argument heard']]){
     if(date && date<=term.asOf)events.push({date,label,c});
   }
   const records=[...(c.courtLinks||[]),...c.documents.filter(d=>!d.auxiliary&&d.sourceUrl?.includes('/DocketPDF/')).map(d=>({id:d.id,label:d.title,url:d.sourceUrl,date:d.date,category:d.category}))];
   for(const link of records)if(link.date && link.date<=term.asOf && !['Decision','Argument','Order'].includes(link.category))
     events.push({date:link.date,label:link.category==='Amicus'?'Amicus brief':'Filing',c,link});
 }
 const seen=new Set();
 const activity=events.sort((a,b)=>b.date.localeCompare(a.date)||a.c.name.localeCompare(b.c.name)).filter(({c})=>!seen.has(c.id)&&seen.add(c.id)).slice(0,5);
 const audioSeen=new Set();
 const featured=active.filter(c=>c.audio?.url && issues[c.id] && c.argued && c.id!==lead?.id).sort(orderBy('argued')).filter(c=>!audioSeen.has(c.audio.url)&&audioSeen.add(c.audio.url)).map(c=>({...c,text:issues[c.id].text}));
 const terms=[...new Set(merits.map(c=>+c.term))].sort((a,b)=>b-a);
 const joined=p=>p.facts?.find(f=>f.label==='Joined the Court')?.value||'';
 const bench=Object.values(profiles).filter(p=>p.type==='justice'&&p.isCurrentJustice).sort((a,b)=>Number(/chief justice/i.test(b.role))-Number(/chief justice/i.test(a.role))||joined(a).localeCompare(joined(b)));
 return {lead,opinion,activity,featured,agenda,terms,bench,asOf:term.asOf,term:term.term};
}

export function renderFeature(items,index=0){
 if(!items.length)return '';
 const c=items[(index%items.length+items.length)%items.length];
 return `<header class="section-rule"><h2>Inside an argument</h2><div class="issue-cycle">
 <button data-action="feature-step" data-value="-1" aria-label="Previous argument">${icon('next')}</button>
 <button data-action="feature-step" data-value="1" aria-label="Next argument">${icon('next')}</button></div></header>
 <div class="argument-story" aria-live="polite"><div class="dateline">Heard ${stamp(c.argued,true)}</div>
 <h3><a href="${href(c)}">${esc(c.name)}</a></h3><p>${esc(c.text)}</p>
 <button class="press-text" data-value="${esc(c.id)}" data-action="listen">${icon('audio')} Open audio &amp; transcript</button></div>`;
}
export function renderHome(data,index=0,personal=''){
 const {lead:c,opinion:d,activity,agenda,terms,bench}=data;
 const primary=c?`<article class="opinion-story">
   <div class="dateline"><span>Opinion of the Court</span> ${stamp(c.decided,true)}</div>
   <h1><a href="${href(c)}">${esc(c.name)}</a></h1>
   <p>${esc(c.decision.holding.split(/(?<=\.)\s+/).slice(0,3).join(' '))}</p>
   <div class="lead-actions"><a class="read-lead" href="#/reader/${encodeURIComponent(c.id)}?doc=${encodeURIComponent(d.id)}">${icon('book')} Read the opinion</a>
   ${c.audio?.url?`<button data-action="listen" data-value="${esc(c.id)}">${icon('audio')} Listen to argument</button>`:''}</div>
   <div class="lead-meta"><a href="${href(c)}">Case details ${icon('next')}</a><span>No. ${esc(c.docket)}</span><a href="${href(c)}?section=Merits">Briefs</a></div>
 </article>`:'<h1>Supreme Court cases</h1>';
 return `<main class="main edition" id="main-content" tabindex="-1">
 <div class="edition-index"><span>Supreme Court of the United States</span><span>Updated ${stamp(data.asOf,true)}</span></div>
 <div id="continue-reading">${personal}</div>
 <div class="edition-grid">
 <div class="edition-column">${primary}
 <section class="front-feature">${renderFeature(data.featured,index)}</section>
 </div>
 <aside class="edition-column news" aria-label="Court activity">
 <section><header class="section-rule"><h2>Latest activity</h2><a href="#/orders">Orders ${icon('next')}</a></header>
 ${activity.map(({date,label,c,link})=>`<div class="bulletin"><div class="dateline">${stamp(date)} <span>${esc(label)}</span></div><a href="${href(c)}">${esc(c.name)}</a>${link?`<a class="court-filing" ${link.id?'':'target="_blank" rel="noopener noreferrer"'} href="${link.id?'#/reader/'+encodeURIComponent(c.id)+'?doc='+encodeURIComponent(link.id):esc(link.url)}">${esc(link.label)} ${link.id?'→':'↗'}</a>`:''}</div>`).join('')||'<p>No activity in this edition.</p>'}</section>
 <section><header class="section-rule"><h2>Upcoming arguments</h2></header>
 ${agenda.slice(0,3).map(c=>`<a class="calendar-item" href="${href(c)}">${stamp(c.scheduledArgument)} <span>${esc(c.name)}</span></a>`).join('')||'<p>No later arguments are listed in this edition.</p>'}</section>
 </aside></div>
 <div class="archive-row"><h2>Browse cases</h2>${terms.map(y=>`<a href="#/cases?term=${y}">October Term ${y} ${icon('next')}</a>`).join('')}<a href="#/cases?view=all">All cases ${icon('next')}</a></div>
 <section class="bench-row"><header class="section-rule"><h2>The justices</h2><a href="#/justices">View the Court ${icon('next')}</a></header>
 <div>${bench.map(p=>`<a href="#/profile/justices/${encodeURIComponent(p.name)}"><img src="${esc(p.illustrationPath||p.portraitPath)}" loading="lazy" alt="" width="104" height="112">${esc(p.name)}</a>`).join('')}</div></section>

 </main>`;
}
