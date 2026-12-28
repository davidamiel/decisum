import {alertTypes,matchingNotes} from './docket.js';

export const sections={following:'Saved cases',alerts:'Alerts',recent:'Reading & listening',notes:'Notes'};

export function filteredNotes({state,view,ds,contextCase,noteCard,meaningfulNote}) {
  const matched=matchingNotes(state.notes.filter(meaningfulNote),view,n=>[ds(n.docId)?.title,contextCase(n.docId)?.name].join(' '));
  return matched.length ? matched.map(n=>noteCard(n,true)).join('')
    : '<p class="docket-empty" role="status">No notes match these filters. Try another passage or choose All notes.</p>';
}

export function renderDocket(model,context) {
  const {button,icon,esc,state,ds,view,contextCase,caseLink,followButton,date,time,displayDocket,tabLabel,caseMap,meaningfulNote}=context;
  const {entries,alerts,unread}=model;
  const link=(e)=>{
    const target=e.docId && ds(e.docId);
    const href=target && (target.textPath || target.pdfPath) ?
      '#/reader/'+encodeURIComponent(e.caseId)+'?doc='+encodeURIComponent(e.docId) : e.url;
    const outside=!href.startsWith('#/');
    return `<a class="docket-event" href="${esc(href)}" data-receipt="${e.id}" ${outside?'target="_blank" rel="noopener noreferrer"':''}>${esc(e.label)}${outside?' '+icon('external')+'<span class="sr-only"> (Court website, new tab)</span>':''}</a>`;
  };
  function followed() {
    if(!entries.length && !state.saved.length)return `<h2>No saved cases yet</h2><p>Choose “Add to My Docket” on a case to keep it here. You can choose which updates appear in Alerts.</p>${button('Browse cases','route','cases','outline')}`;
    return `<div class="docket-heading"><h2>${entries.length} saved ${entries.length===1?'case':'cases'}</h2>
      <label>Sort by <select id="docket-sort">${Object.entries({activity:'Latest activity',name:'Case name',unread:'Most unread'}).map(([id,label])=>`<option value="${id}" ${id===view.sort?'selected':''}>${label}</option>`).join('')}</select></label></div>
      ${entries.map(({c,latestEvent,prefs,unread})=>{
        const recent=state.recents.find(id=>ds(id)?.caseId===c.id);
        return `<article class="docket-item">
          <div class="docket-heading"><div><h3>${caseLink(c)}</h3><small>No. ${esc(displayDocket(c.docket))} · October Term ${esc(c.term)}</small></div>${followButton(c)}</div>
          ${latestEvent?`<div class="docket-latest"><time datetime="${latestEvent.date}">${date(latestEvent.date)}</time> ${link(latestEvent)}</div>`:''}
          <div class="docket-shortcuts">
            ${unread?button(unread+' unread','open-alerts'):''}
            ${recent?button('Continue reading','open',recent):''}
            <details data-alert-case="${esc(c.id)}" ${view.expanded.has(c.id)?'open':''}>
            <summary>Alert settings</summary>
            <fieldset><legend>Show new changes for ${esc(c.name)} in Alerts</legend>
              ${Object.entries(alertTypes).map(([key,label])=>`<label><input type="checkbox" data-case-prefs="${esc(c.id)}" value="${key}" ${prefs[key]?.enabled?'checked':''}> ${label}</label>`).join('')}
            </fieldset></details>
          </div>
        </article>`;
      }).join('')}
      ${state.saved.filter(id=>!caseMap.has(id)).map(id=>`<p>Saved case ${esc(id)} is temporarily unavailable. It remains in My Docket.</p>`).join('')}`;
  }
  function notifications() {
    const visible=alerts.filter(e=>!view.unreadOnly||!e.read);
    return `<div class="docket-heading"><h2>Case alerts</h2>${unread?button('Mark all read','read-all','','outline'):''}</div>
      <p>Alerts appear here when Decisum adds material after you opt in. Dates reflect Court activity.</p>
      ${alerts.length?`<label class="docket-check"><input type="checkbox" id="docket-unread" ${view.unreadOnly?'checked':''}> Unread only</label>`:''}
      ${visible.map(e=>`<article class="docket-item ${e.read?'':'docket-new'}">
        <div class="docket-heading"><small>${!e.read?'Unread · ':''}<time datetime="${e.date}">${date(e.date)}</time> · ${alertTypes[e.kind]}</small>${e.read?'':button('Mark read','read-alert',e.id)}</div>
        <h3>${caseLink(caseMap.get(e.caseId))}</h3>${link(e)}
      </article>`).join('')||`<p class="docket-empty" role="status">${alerts.length?'You have read all your alerts.':'No new alerts. Choose Alert settings under a saved case to get updates here.'}</p>`}
      ${button('Manage saved cases','open-docket','','outline')}`;
  }
  function recent() {
    const audio=Object.entries(state.audioProgress).filter(([,p])=>p && !p.completed && p.seconds>0 && (p.kind==='document'?ds(p.docId):caseMap.has(p.caseId))).sort((a,b)=>b[1].savedAt-a[1].savedAt);
    const docs=state.recents.filter(id=>ds(id));
    return `<h2>Continue reading</h2>${docs.map(id=>{
      const c=contextCase(id),pdf=state.documentFormats?.[id]==='pdf';
      const pos=state.positions[id+(pdf?':pdf':'')];
      return `<div class="docket-item">${button(`<strong>${esc(c?.name||ds(id).caseId)}</strong><span>${esc(tabLabel(ds(id)))}${pos?.page!==undefined?' · Page '+(Number(pos.page)+1):''}</span>`,'open',id,'docket-resume')}</div>`;
    }).join('') || '<p>Open a document to keep your place here.</p>'}
      <h2>Continue listening</h2>
      ${audio.map(([key,p])=>{
        const doc=ds(p.docId),c=caseMap.get(p.caseId||doc?.caseId);
        const title=p.kind==='document'?'Narration · '+tabLabel(doc):'Oral argument'+(p.session?' · '+p.session:'');
        return `<div class="docket-item">${button(`<strong>${esc(c?.name||doc?.title||'Recording')}</strong><span>${esc(title)} · Open listener at ${time(p.seconds)}</span>`,'resume-listener',key,'docket-resume')}</div>`;
      }).join('') || '<p>Pause an argument or narration to resume it here.</p>'}`;
  }
  function notes() {
    const count=state.notes.filter(meaningfulNote).length;
    return `<div class="docket-heading"><h2>Highlights and notes</h2>${count?button(icon('download')+'Export notes','export','','outline'):''}</div>
      ${count?`<div class="docket-filters"><label>Search notes<input id="docket-search" type="search" placeholder="Passage, note, case or document" value="${esc(view.query)}"></label>
        <label>Filter <select id="docket-filter">${Object.entries({all:'All notes',comments:'Comments',highlights:'Highlights',yellow:'Yellow',blue:'Blue',pink:'Pink',mint:'Mint'}).map(([id,label])=>`<option value="${id}" ${id===view.filter?'selected':''}>${label}</option>`).join('')}</select></label></div>
        <div id="docket-notes">${filteredNotes(context)}</div>`:'<p>Select text in a document to highlight it or add a note.</p>'}`;
  }
  const section={following:followed,alerts:notifications,recent,notes}[view.section] || followed;
  return `<nav class="docket-sections" aria-label="My Docket">${Object.entries(sections).map(([id,label])=>button(label+(id==='alerts'&&unread?' ('+unread+')':''),'docket-section',id,'',id===view.section?'aria-current="page"':'')).join('')}</nav>
    <section id="docket-panel" tabindex="-1">${section()}</section>`;
}
