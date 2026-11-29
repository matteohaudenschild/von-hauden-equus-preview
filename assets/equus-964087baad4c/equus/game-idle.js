/* Natural walk -> living rest -> occasional fidget. All visible horse motion
   here is native HD footage; the transformation renderer never supplies a
   "standing" interstitial. Every edit is registered to the last walk sample. */
(()=>{
'use strict';
const stage=document.querySelector('.stage'),rest=document.querySelector('#idle-film'),act=document.querySelector('#idle-fidget');
if(!stage||!rest||!act)return;
const clips=[rest,act],rm=matchMedia('(prefers-reduced-motion: reduce)');
let parked=false,allowed=true,inView=true,current=null,next=null,nextCB=0,nextTimer=0,deadline=0,stall=0,fade=0,activeCB=0,
    loading=new Set(),failed=new Set(),elapsed=0,previous=-1,due=0;
const visible=()=>parked&&allowed&&!rm.matches&&!document.hidden&&inView;
const optout=()=>rm.matches||!!navigator.connection?.saveData;
const wake=()=>window.EquusTripWake?.();
const random=(a,b)=>a+Math.random()*(b-a);
function unwatch(){if(current&&activeCB)current.cancelVideoFrameCallback?.(activeCB);activeCB=0}
function release(v){
 if(!loading.has(v))return;
 loading.delete(v);v.pause();v.removeAttribute('src');v.load();
}
function clearNext(){
 if(next&&nextCB)next.cancelVideoFrameCallback?.(nextCB);
 if(next&&next!==current)next.pause();
 next=null;nextCB=0;clearTimeout(nextTimer);nextTimer=0;
}
function abortDeadline(){clearTimeout(deadline);deadline=0;clearTimeout(stall);stall=0}
function reset(){unwatch();clearNext();abortDeadline();clearTimeout(fade);fade=0;parked=false;current=null;previous=-1;
 for(const v of clips)release(v);
 delete stage.dataset.idle;delete stage.dataset.idleAction;wake();
}
function fallback(){
 reset();stage.dataset.idle='fallback';wake();
}
function load(v){
 if(optout()||failed.has(v)||loading.has(v))return;
 loading.add(v);v.muted=true;v.defaultMuted=true;v.playsInline=true;v.loop=v===rest;v.preload='auto';v.src=v.dataset.src;v.load();
}
function rewind(v){
 if(v.readyState>=1&&v.currentTime>.015){try{v.currentTime=0}catch{}}
}
function miss(v){
 if(!v)return;const wasNext=next===v;if(wasNext)clearNext();
 if(v===act){
  failed.add(v);release(v);
  if(current===act&&parked){tryPlay(rest)}
 }else if(parked&&current!==act)fallback();
 else if(parked&&current===act&&current.ended)fallback();
}
function readyForBranch(v){
 if(failed.has(v)||v.readyState<3||v.seeking)return false;
 // A fidget is optional. Never start a gesture on a starved decoder.
 try{return v.buffered.length&&v.buffered.start(0)<.1&&v.buffered.end(0)>=Math.min(1.25,v.duration-.06)}catch{return false}
}
function onSample(v,t){
 if(!visible()||current!==v||next)return;
 const dur=v.duration;if(!Number.isFinite(dur)||dur<.2)return;
 if(v===rest){
  const wrapped=previous>=0&&t<previous;
  if(previous>=0){
   const delta=t>=previous?t-previous:dur-previous+t;
   // Accumulate *screen time*, never count background-tab time, stalls or seeks.
   if(delta>=0&&delta<.55)elapsed+=delta;
  }
  previous=t;
  if(elapsed>1.2&&!loading.has(act)&&!failed.has(act))load(act);
  if(elapsed>=due&&(t>=dur-.074||wrapped&&t<.23)&&readyForBranch(act))tryPlay(act);
 }else if(t>=dur-.05&&readyForBranch(rest))tryPlay(rest);
}
function watch(){
 unwatch();const v=current;if(!v||!visible()||!v.requestVideoFrameCallback)return;
 const frame=(_,meta)=>{activeCB=0;if(current!==v||!visible())return;onSample(v,meta.mediaTime);
  if(current===v&&visible())activeCB=v.requestVideoFrameCallback(frame)};
 activeCB=v.requestVideoFrameCallback(frame);
}
function expose(v){
 if(next!==v||!visible()||v.readyState<2)return;
 const from=current;unwatch();clearTimeout(nextTimer);nextTimer=0;nextCB=0;next=null;abortDeadline();
 current=v;previous=-1;stage.dataset.idleAction=v===rest?'rest':'fidget';stage.dataset.idle='playing';
 if(from&&from!==v){from.pause();rewind(from)}
 if(v===rest){elapsed=0;due=from===act?random(14,22):random(8.5,11)}
 watch();wake();
}
function tryPlay(v){
 if(!visible()||next||current===v||failed.has(v))return;
 if(!loading.has(v))load(v);
 if(v.readyState<2||v.seeking)return;
 next=v;
 // The first compositor-ready native frame owns the cut. In particular,
 // "play()" resolving alone is not a reason to expose a black/undecoded layer.
 if(v.requestVideoFrameCallback)nextCB=v.requestVideoFrameCallback(()=>expose(v));
 const p=v.play();
 if(p?.then)p.then(()=>{
  if(next===v&&!v.requestVideoFrameCallback)requestAnimationFrame(()=>requestAnimationFrame(()=>expose(v)));
 }).catch(()=>{if(next===v&&visible())miss(v)});
 nextTimer=setTimeout(()=>{
  if(next!==v||!visible())return;
  // Some mobile compositors deliver playing pixels but suppress callbacks
  // for transparent video. Accept that only with a real advancing clock.
  if(v.readyState>=2&&!v.paused&&v.currentTime>.003)expose(v);else miss(v);
 },v===rest?500:220);
}
function sync(){
 if(!parked)return;
 if(!visible()){
  unwatch();clearNext();abortDeadline();previous=-1;for(const v of clips)v.pause();
  stage.dataset.idle=current?'paused':'holding';return;
 }
 if(current){
  if(current===act&&(current.ended||failed.has(act))){tryPlay(rest);return}
  stage.dataset.idle='playing';
  const owner=current;owner.play()?.catch(()=>{if(parked&&current===owner&&visible())miss(owner)});
  watch();return;
 }
 if(failed.has(rest)||optout()){fallback();return}
 load(rest);if(!deadline)deadline=setTimeout(()=>{deadline=0;if(parked&&!current&&visible())fallback()},8000);
 tryPlay(rest);
}
for(const v of clips){
 v.addEventListener('playing',()=>{if(v===current){clearTimeout(stall);stall=0}});
 v.addEventListener('waiting',()=>{
  if(!visible()||v!==current||stall)return;
  const t=v.currentTime;
  stall=setTimeout(()=>{stall=0;if(visible()&&current===v&&Math.abs(v.currentTime-t)<.05)miss(v)},3200);
 });
 v.addEventListener('error',()=>{if(!loading.has(v))return;failed.add(v);miss(v)});
 for(const name of ['loadeddata','canplay','seeked'])v.addEventListener(name,()=>{
  if(visible()&&v===rest&&(!current||current===act&&(current.ended||failed.has(act))))tryPlay(rest);
 });
 v.addEventListener('timeupdate',()=>{if(!v.requestVideoFrameCallback)onSample(v,v.currentTime)});
}
act.addEventListener('ended',()=>{if(current===act&&visible()){if(failed.has(rest)){fallback();return}tryPlay(rest)}});
document.addEventListener('visibilitychange',sync);
rm.addEventListener('change',()=>{if(rm.matches)reset();else sync()});
window.addEventListener('pagehide',reset);
if(window.IntersectionObserver)new IntersectionObserver(([e])=>{if(inView!==e.isIntersecting){inView=e.isIntersecting;sync()}}).observe(stage);
window.EquusIdle={
 prime(){if(allowed&&!optout()&&!document.hidden)load(rest)},
 enter(){
  if(optout())return;
  parked=true;stage.dataset.idle='holding';delete stage.dataset.idleAction;sync();
 },
 covers(){return parked&&['holding','playing','paused'].includes(stage.dataset.idle)},
 motion(on){if(allowed!==on){allowed=on;sync()}},
 leave(){
  if(!parked)return;
  parked=false;unwatch();clearNext();abortDeadline();for(const v of clips)v.pause();
  if(current){stage.dataset.idle='out';fade=setTimeout(reset,135)}else reset();
 },
 cancel:reset
};
})();
