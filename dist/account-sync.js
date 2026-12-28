// Keep background library acknowledgements separate from page navigation.
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const validId = id => typeof id==='string' && id.length>0;
const unique = values => [...new Set((Array.isArray(values) ? values : []).filter(validId))];
export function newerPositions(previous, incoming) {
  const next={...incoming};
  for(const [id,value] of Object.entries(previous||{})){
    if (Number.isFinite(value?.savedAt) && value.savedAt > (next[id]?.savedAt || 0)) next[id]=value;
  }
  return next;
}

export function readingHistory(remote, local, positions) {
  const stamp = id => Math.max(positions[id]?.savedAt || 0,positions[id+':pdf']?.savedAt || 0);
  return unique([...unique(remote),...unique(local)])
    .sort((a,b)=>stamp(b)-stamp(a)).slice(0,100);
}

export function reconcileLibrary(state, incoming, visiblePositions = []) {
  const changed = {};
  const positions = newerPositions(state.positions,incoming.positions);
  for (const key of ['notes', 'saved', 'recents']) {
    const next = key==='notes' ?
      [...new Map((Array.isArray(incoming.notes)?incoming.notes:[]).filter(n=>validId(n?.id) && validId(n.docId) &&
        (n.anchors==null || Array.isArray(n.anchors)) && (n.pdfRects==null || Array.isArray(n.pdfRects)) &&
        (n.quote==null || typeof n.quote==='string') && (n.comment==null || typeof n.comment==='string')
      ).map(n=>[n.id,n])).values()] :
      key==='recents' ? readingHistory(incoming.recents,state.recents,positions) : unique(incoming.saved);
    changed[key] = !equal(state[key], next);
    state[key] = next;
  }
  for (const key of visiblePositions) {
    if (Object.hasOwn(state.positions, key)) positions[key] = state.positions[key];
  }
  state.positions = positions;
  // An intentional rewind with a later checkpoint wins over an older,
  // higher playhead. Keep legacy local records without a timestamp, too.
  const progress = {...state.audioProgress,...newerPositions(state.audioProgress,incoming.audioProgress)};
  changed.audioProgress = !equal(state.audioProgress, progress);
  state.audioProgress = progress;
  return changed;
}
