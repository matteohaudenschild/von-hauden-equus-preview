/* One native film owns the complete character idle: breathing, living flames,
   a quiet head-lower/snort and the return to the same registered stance. The
   browser loops that film; no second video element can introduce a hard cut. */
(()=>{
'use strict';
const stage=document.querySelector('.stage'),rest=document.querySelector('#idle-film');
if(!stage||!rest)return;
const rm=matchMedia('(prefers-reduced-motion: reduce)');
let parked=false,allowed=true,inView=true,loaded=false,failed=false,playing=false,starting=false,
    firstCB=0,firstTimer=0,deadline=0,stall=0,fade=0;
const visible=()=>parked&&allowed&&!rm.matches&&!document.hidden&&inView;
const optout=()=>rm.matches||!!navigator.connection?.saveData;
const wake=()=>window.EquusTripWake?.();
function clearStart(){
 if(firstCB)rest.cancelVideoFrameCallback?.(firstCB);firstCB=0;
 clearTimeout(firstTimer);firstTimer=0;starting=false;
}
function clearAlarms(){clearTimeout(deadline);deadline=0;clearTimeout(stall);stall=0}
function release(){
 if(!loaded)return;
 rest.pause();rest.removeAttribute('src');rest.load();loaded=false;
}
function reset(){
 clearStart();clearAlarms();clearTimeout(fade);fade=0;
 parked=false;playing=false;release();
 delete stage.dataset.idle;delete stage.dataset.idleAction;wake();
}
function fallback(){reset();stage.dataset.idle='fallback';wake()}
function load(){
 if(optout()||failed||loaded)return;
 loaded=true;rest.muted=true;rest.defaultMuted=true;rest.playsInline=true;
 rest.loop=true;rest.preload='auto';rest.src=rest.dataset.src;rest.load();
}
function expose(){
 if(!starting||!visible()||rest.readyState<2)return;
 clearStart();clearAlarms();playing=true;
 stage.dataset.idleAction='rest';stage.dataset.idle='playing';wake();
}
function tryPlay(){
 if(!visible()||starting||playing||failed)return;
 load();if(rest.readyState<2||rest.seeking)return;
 starting=true;
 // The first compositor-ready frame, not play() resolving, owns the handoff.
 if(rest.requestVideoFrameCallback)firstCB=rest.requestVideoFrameCallback(()=>{firstCB=0;expose()});
 const p=rest.play();
 if(p?.then)p.then(()=>{
  if(starting&&!rest.requestVideoFrameCallback)requestAnimationFrame(()=>requestAnimationFrame(expose));
 }).catch(()=>{if(starting&&visible())fallback()});
 firstTimer=setTimeout(()=>{
  if(!starting||!visible())return;
  // Mobile compositors occasionally suppress callbacks for transparent video.
  if(rest.readyState>=2&&!rest.paused&&rest.currentTime>.003)expose();
  else fallback();
 },800);
}
function sync(){
 if(!parked)return;
 if(!visible()){
  clearStart();clearAlarms();rest.pause();
  stage.dataset.idle=playing?'paused':'holding';return;
 }
 if(failed||optout()){fallback();return}
 if(playing){
  stage.dataset.idle='playing';
  rest.play()?.catch(()=>{if(parked&&visible())fallback()});wake();return;
 }
 load();if(!deadline)deadline=setTimeout(()=>{
  deadline=0;if(parked&&!playing&&visible())fallback();
 },8000);
 tryPlay();
}
rest.addEventListener('playing',()=>{clearTimeout(stall);stall=0});
rest.addEventListener('waiting',()=>{
 if(!visible()||!playing||stall)return;
 const t=rest.currentTime;
 stall=setTimeout(()=>{
  stall=0;if(visible()&&playing&&Math.abs(rest.currentTime-t)<.05)fallback();
 },3200);
});
rest.addEventListener('error',()=>{if(loaded){failed=true;fallback()}});
for(const name of ['loadeddata','canplay','seeked'])rest.addEventListener(name,tryPlay);
document.addEventListener('visibilitychange',sync);
rm.addEventListener('change',()=>{if(rm.matches)reset();else sync()});
window.addEventListener('pagehide',reset);
if(window.IntersectionObserver)new IntersectionObserver(([e])=>{
 if(inView!==e.isIntersecting){inView=e.isIntersecting;sync()}
}).observe(stage);
window.EquusIdle={
 prime(){if(allowed&&!optout()&&!document.hidden)load()},
 enter(){
  if(optout())return;
  // A fast reversal can re-enter during the outgoing 135 ms handoff.
  if(fade)reset();
  parked=true;stage.dataset.idle='holding';delete stage.dataset.idleAction;sync();
 },
 covers(){return parked&&['holding','playing','paused'].includes(stage.dataset.idle)},
 motion(on){if(allowed!==on){allowed=on;sync()}},
 leave(){
  if(!parked)return;
  parked=false;clearStart();clearAlarms();rest.pause();
  if(playing){stage.dataset.idle='out';fade=setTimeout(reset,135)}else reset();
 },
 cancel:reset
};
})();
