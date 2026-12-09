/* Normal entry and idle share one native video element and one continuous
   film. A separate idle element is kept only for a failed combined stream;
   the natural walk-to-idle boundary never switches player or canvas. */
(()=>{
'use strict';
const stage=document.querySelector('.stage'),rest=document.querySelector('#idle-film'),arrival=document.querySelector('#arrival-film');
if(!stage||!rest)return;
const rm=matchMedia('(prefers-reduced-motion: reduce)');
let parked=false,allowed=true,inView=true,loaded=false,failed=false,playing=false,starting=false,
    firstCB=0,firstTimer=0,deadline=0,stall=0,fade=0,adopted=null,loopStart=0,seekingLoop=false;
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
 adopted?.pause();adopted=null;seekingLoop=false;
 parked=false;playing=false;release();
 delete stage.dataset.idle;delete stage.dataset.idleAction;delete stage.dataset.idleSource;wake();
}
function fallback(){reset();stage.dataset.idle='fallback';wake()}
function failAdopted(){
 if(!adopted||!parked)return;
 adopted.pause();adopted=null;seekingLoop=false;playing=false;clearAlarms();
 stage.dataset.idle='holding';delete stage.dataset.idleAction;delete stage.dataset.idleSource;
 // Only a failed continuous film may switch to the separately registered
 // neutral film. The normal arrival-to-idle path never changes video element.
 sync();
}
function canSeekIdle(){
 if(!adopted)return false;
 const ranges=adopted.seekable;
 for(let i=0;i<ranges.length;i++)
  if(ranges.start(i)<=loopStart+.001&&ranges.end(i)>=loopStart+.1)return true;
 return false;
}
function loopAdopted(){
 if(!adopted||!parked||seekingLoop)return;
 // A static origin without byte ranges may report a seekable window of 0–0;
 // assigning currentTime there silently snaps to the beginning of the walk.
 if(!canSeekIdle()){failAdopted();return}
 seekingLoop=true;
 clearTimeout(deadline);
 deadline=setTimeout(()=>{deadline=0;if(adopted&&seekingLoop)failAdopted()},3200);
 try{adopted.currentTime=loopStart}catch{failAdopted()}
}
function load(){
 if(optout()||failed||loaded)return;
 loaded=true;rest.muted=true;rest.defaultMuted=true;rest.playsInline=true;
 rest.loop=true;rest.preload='auto';rest.src=rest.dataset.src;rest.load();
}
function expose(){
 if(!starting||!visible()||rest.readyState<2)return;
 clearStart();clearAlarms();playing=true;
 stage.dataset.idleAction='rest';stage.dataset.idleSource='separate';stage.dataset.idle='playing';wake();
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
 if(adopted){
  if(!visible()){
   clearAlarms();adopted.pause();stage.dataset.idle='paused';return;
  }
  stage.dataset.idle='playing';
  if(adopted.ended)loopAdopted();
  else if(!seekingLoop&&adopted.paused)adopted.play()?.catch(()=>{if(adopted&&visible())failAdopted()});
  wake();return;
 }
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
if(arrival){
 arrival.addEventListener('ended',loopAdopted);
 arrival.addEventListener('seeked',()=>{
  if(!adopted||!seekingLoop)return;
  if(Math.abs(adopted.currentTime-loopStart)>.1){failAdopted();return}
  seekingLoop=false;clearTimeout(deadline);deadline=0;
  if(visible())adopted.play()?.catch(failAdopted);
 });
 arrival.addEventListener('playing',()=>{if(adopted){clearTimeout(stall);stall=0}});
 arrival.addEventListener('waiting',()=>{
  if(!adopted||!visible()||stall)return;
  const t=adopted.currentTime;
  stall=setTimeout(()=>{
   stall=0;if(adopted&&visible()&&Math.abs(adopted.currentTime-t)<.05)failAdopted();
  },3200);
 });
 arrival.addEventListener('error',failAdopted);
}
document.addEventListener('visibilitychange',sync);
rm.addEventListener('change',()=>{if(rm.matches)reset();else sync()});
window.addEventListener('pagehide',reset);
if(window.IntersectionObserver)new IntersectionObserver(([e])=>{
 if(inView!==e.isIntersecting){inView=e.isIntersecting;sync()}
}).observe(stage);
window.EquusIdle={
 prime(){if(!arrival?.dataset.idleStartFrame&&allowed&&!optout()&&!document.hidden)load()},
 adopt(v,start){
  if(!v||v!==arrival||!Number.isFinite(start)||start<=0||optout())return false;
  if(fade)reset();
  if(loaded)release();
  parked=true;playing=true;adopted=v;loopStart=start;seekingLoop=false;
  stage.dataset.idle='playing';stage.dataset.idleAction='rest';stage.dataset.idleSource='arrival';
  // The walk film is already playing. Do not pause, seek or replace its src.
  sync();return true;
 },
 enter(){
  if(optout())return;
  // A fast reversal can re-enter during the outgoing 135 ms handoff.
  if(fade)reset();
  parked=true;stage.dataset.idle='holding';stage.dataset.idleSource='separate';delete stage.dataset.idleAction;sync();
 },
 covers(){return parked&&['holding','playing','paused'].includes(stage.dataset.idle)},
 motion(on){if(allowed!==on){allowed=on;sync()}},
 leave(){
  if(!parked)return;
  parked=false;clearStart();clearAlarms();if(adopted)adopted.pause();else rest.pause();
  if(playing){stage.dataset.idle='out';fade=setTimeout(reset,135)}else reset();
 },
 cancel:reset
};
})();
