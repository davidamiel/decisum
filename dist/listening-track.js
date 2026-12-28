import {matchingCue} from './recorded-audio.js';

export const checkpointMs=5000;
export function boundedTime(value,duration) {
  const seconds=Number.isFinite(value)?Math.max(0,value):0;
  return Number.isFinite(duration)&&duration>0?Math.min(seconds,duration):seconds;
}
export function newerProgress(...sources) {
  const merged={};
  for(const source of sources) for(const [key, value] of Object.entries(source||{})){
    if(!key.startsWith('audio:')||!Number.isFinite(value?.seconds)||value.seconds<0)continue;
    if(!merged[key]||(merged[key].savedAt||0)<(value.savedAt||0))merged[key]=value;
  }
  return merged;
}
export function sameRecording(saved,url,hash) {
  if(!saved)return false;
  if(saved.audioSha256 && hash)return saved.audioSha256===hash;
  if(saved.recording)return saved.recording===url;
  return saved.kind==='argument'||!saved.text&&!Number.isFinite(saved.sourceStart);
}
// Narration voices have distinct clocks. Match a PDF range and sentence, then
// preserve the fraction into the sentence. Repeated text alone is ambiguous.
export function mappedPosition(cues, saved, previous, oldSeconds) {
  const exact=matchingCue(cues,previous);
  if(exact){
    const fraction=boundedTime((oldSeconds-previous.start)/(previous.end-previous.start),1);
    return exact.start+fraction*(exact.end-exact.start);
  }
  if(!saved?.text)return null;
  const candidates=cues.filter(c=>c.text===saved.text);
  const anchored=candidates.filter(c=>c.ranges?.some(r=>r.page===saved.page&&r.start===saved.sourceStart));
  const match=anchored.length===1?anchored[0]:candidates.length===1?candidates[0]:null;
  if(!match)return null;
  const length=match.end-match.start;
  return match.start+boundedTime(saved.cueDuration ? saved.offset*length/saved.cueDuration : saved.offset,length);
}

// Own a fresh element per load. A detached source cannot emit a late pause,
// error, or loadedmetadata event into the next track, including A → B → A.
export class ListeningTrack {
  constructor({media,url,duration=0,seconds=0,rate=1,waitForCue=false,onTick,onChange,onSave}){
    Object.assign(this,{media,url,estimate:duration,rate,onTick,onChange,onSave});
    this.pending=boundedTime(seconds,duration);
    this.lastCheckpoint=this.pending;
    this.waitForCue=waitForCue;
    this.intent=0;
    this.wantsPlayback=false;
    this.abort=new AbortController();
    const watch=(events,fn)=>events.split(' ').forEach(name=>media.addEventListener(name,fn,{signal:this.abort.signal}));
    watch('loadedmetadata durationchange canplay',()=>{this.applyTarget();onTick()});
    watch('timeupdate seeked progress',({type})=>{
      if(type!=='progress' && this.ready && !media.paused) this.dirty=true;
      onTick();
      if(type!=='progress')onSave(type==='seeked');
    });
    watch('playing waiting pause ended error',({type})=>{
      if(type==='error'){this.failed=true;this.wantsPlayback=false}
      if(type==='playing')this.started=true;
      if(type==='ended'){this.wantsPlayback=false;this.dirty=true}
      if(type==='playing'&&!this.wantsPlayback)media.pause();
      if(type==='pause'&&media.paused&&!media.seeking)this.wantsPlayback=false;
      if(['pause','ended','error'].includes(type))onSave(true);
      onChange(type);
    });
  }
  get disposed(){return this.abort.signal.aborted}
  get duration(){return Number.isFinite(this.media.duration)&&this.media.duration>0?this.media.duration:this.estimate}
  get position(){return this.pending??this.media.currentTime}
  get ready(){return !this.disposed&&!this.waitForCue&&this.pending===null&&this.media.readyState>=1}
  load(play=false){
    const m=this.media;
    m.preload='metadata';m.src=this.url;m.playbackRate=this.rate;
    m.muted=this.waitForCue||this.pending>0;
    if(play)this.play();
  }
  applyTarget(){
    const m=this.media;
    if(this.disposed||m.readyState<1||this.waitForCue||this.pending===null)return;
    const target=boundedTime(this.pending,this.duration);
    if(target!==m.currentTime)m.currentTime=target;
    this.pending=null;
    m.muted=false;
    if(this.dirty)this.onSave(true);
  }
  seek(seconds,{user=true}={}){
    if(this.disposed||!Number.isFinite(seconds))return;
    this.waitForCue=false;
    this.pending=boundedTime(seconds,this.duration);
    if(user)this.dirty=true;
    this.applyTarget();
    this.onTick();
  }
  async play(){
    if(this.disposed||this.failed)return;
    if(this.media.ended)this.seek(0);
    this.wantsPlayback=true;
    const request=++this.intent;
    try{
      // Keep play() in the originating user interaction, even while a voice
      // change or selection is waiting for its source offsets.
      const promise=this.media.play();
      this.onChange('play');
      await promise;
    }catch(error){
      if(!this.disposed&&request===this.intent){
        this.wantsPlayback=false;
        this.onChange(error.name==='NotAllowedError'?'blocked':'error');
      }
    }
  }
  pause(){
    if(this.disposed)return;
    this.intent++;this.wantsPlayback=false;
    this.media.pause();this.onSave(true);this.onChange('pause');
  }
  dispose(){
    if(this.disposed)return;
    this.onSave(true);
    this.abort.abort();
    this.media.pause();this.media.removeAttribute('src');this.media.load();
  }
}
