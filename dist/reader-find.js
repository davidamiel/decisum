// Map matches back to text nodes. Do not split text nodes or replace marked-up
// contents, since citation and annotation offsets belong to the source text.
const searchKey=value=>value.replace(/\s+/gu,' ').toLowerCase();
export function searchDocument(root, query) {
  const needle=searchKey(query.trim());
  if(!needle||!root)return [];
  const matches=[];
  for(const el of root.querySelectorAll('.page-text')){
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    let node,offset=0;
    const parts=[];
    while((node=walker.nextNode())){
      if(!node.length)continue;
      parts.push({node,start:offset,end:offset+node.length});offset+=node.length;
    }
    if(!parts.length)continue;
    const raw=el.textContent,source=searchKey(raw);
    let start=source.indexOf(needle);
    if(start<0)continue;
    // Preserve all spaces, line breaks and Unicode expansions in source offsets.
    const map=[];
    if(raw.length!==source.length){
      for(const m of raw.matchAll(/\s+|[^\s]/gu)){
        const length=searchKey(m[0]).length;
        for(let i=0;i<length;i++)map.push(m.index);
      }
      map.push(raw.length);
    }
    let i=0;
    while(start!==-1){
      const end=start+needle.length;
      const first=map[start]??start,last=map[end]??end;
      while(parts[i]&&parts[i].end<=first)i++;
      const left=parts[i];
      while(parts[i]&&parts[i].end<last)i++;
      const right=parts[i];
      if(left&&right&&last>first)matches.push({left:left.node,from:first-left.start,right:right.node,to:last-right.start});
      start=source.indexOf(needle,end);
    }
  }
  return matches;
}
export function showMatch(match) {
  const range=document.createRange();
  if(!match?.left?.isConnected||!match?.right?.isConnected)return;
  const parent=match.left.parentElement,section=parent.closest('details');
  if(section)section.open=true;
  range.setStart(match.left,match.from);range.setEnd(match.right,match.to);
  if(CSS.highlights)CSS.highlights.set('reader-hit',new Highlight(range));
  else {const s=window.getSelection();s.removeAllRanges();s.addRange(range)}
  const scroll=parent.closest('.doc-scroll');
  const target=range.getBoundingClientRect(),box=scroll.getBoundingClientRect();
  scroll.scrollBy({top:target.top-box.top-Math.max(12,(box.height-target.height)/3),behavior:'instant'});
}
// In PDF mode the extraction is a search index, not a pixel map. Each match
// moves to one source page, even if a word occurs many times on that page.
export function searchPages(pages,query,range){
  const needle=searchKey(query.trim());
  if(!needle)return [];
  return pages.flatMap((page,i)=>{
    if(range&&(i<range.startPage||i>range.endPage))return [];
    const start=i===range?.startPage?range.startOffset:0;
    const end=i===range?.endPage?range.endOffset:undefined;
    const source=searchKey((page?.text||'').slice(start,end));
    return source.includes(needle)?[{page:i}]:[];
  });
}
