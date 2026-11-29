/* The same native shot owns both autoplay and a mid-stride wheel takeover.
   Never replace a running gallop with a stationary steel poster. */
(() => {
 'use strict';
 const root=document.documentElement,stage=document.querySelector('.stage'),v=document.querySelector('#arrival-film');
 if(!v||!stage)return;
 const skip=stage.querySelector('.arrival-skip'),rm=matchMedia('(prefers-reduced-motion: reduce)');
 const storePosition=()=>{try{sessionStorage.setItem('equus:offtop:'+location.pathname,scrollY>2?'1':'0')}catch{}};
 window.addEventListener('pagehide',storePosition);
 const eligible=()=>{
  const nav=performance.getEntriesByType('navigation')[0]?.type;
  return !!root.dataset.entry&&scrollY<=2&&!document.hidden&&!rm.matches&&!navigator.connection?.saveData&&
   (!location.hash||location.hash==='#equus')&&nav!=='back_forward';
 };
 const allowed=eligible();window.EquusEntryDetach?.();delete window.EquusEntryDetach;
 let running=allowed,alarm=0,layoutObserver=null,lastTime=-1,starting=false;
 const idle=96,fps=24,clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
 let controlled=false,presented=false,closing=false,dir=1,at=-Infinity,tick=0,raf=0,credit=0,
     speed=1,desired=1,measured=0,reverseTime=0,seamSince=0;
 const ac=new AbortController(),on=(o,e,fn,extra={})=>o.addEventListener(e,fn,{signal:ac.signal,...extra});
 function releaseBandwidth(){
  if(!window.EquusEntryFirst)return;
  window.EquusEntryFirst=false;document.dispatchEvent(new Event('equus:prepare-scroll'));
 }
 function lookAhead(){
  const b=v.buffered;
  if(b.length&&Number.isFinite(v.duration)&&b.end(b.length-1)>=v.duration-.06)releaseBandwidth();
 }
 function finish(state){
  if(!running)return;running=false;clearTimeout(alarm);cancelAnimationFrame(raf);ac.abort();layoutObserver?.disconnect();
  delete window.EquusRideWheel;
  const focused=document.activeElement===skip;
  stage.dataset.arrival=state;delete root.dataset.entry;
  v.pause();v.removeAttribute('src');v.load();
  releaseBandwidth();
  if(focused)document.querySelector('#phase')?.focus({preventScroll:true});
 }
 if(!allowed){stage.dataset.arrival='skipped';delete root.dataset.entry;return}
 window.EquusEntryFirst=true;
 const interrupt=()=>finish('skipped');
 function watchdog(ms){clearTimeout(alarm);alarm=setTimeout(interrupt,ms)}
 function nativePlay(){
  if(!v.paused||v.ended)return;
  const playback=v.play();playback?.catch(err=>{if(running&&err.name!=='AbortError')interrupt()});
 }
 function wake(){if(!raf)raf=requestAnimationFrame(drive)}
 function endShot(){
  if(!running||closing)return;
  closing=true;clearTimeout(alarm);releaseBandwidth();seamSince=performance.now();wake();
 }
 function drive(now){
  raf=0;if(!running)return;
  if(closing){
   // The two masters meet at the same pose. Keep the *last* native sample
   // visible until the first interactive texture is actually on the canvas.
   if(!(stage.classList.contains('rendered')&&stage.dataset.frame==='0')&&now-seamSince<750){wake();return}
   if(controlled)document.dispatchEvent(new CustomEvent('equus:entry-seam',{detail:{at,speed,credit:dir>0?credit:0}}));
   finish('done');return;
  }
  if(!controlled)return;
  const dt=clamp((now-tick)/1000,0,.05);tick=now;
  if(dir>0){credit=Math.max(0,credit-Math.max(0,v.currentTime-measured));measured=v.currentTime}
  if(now-at>=idle||credit<=.0001){v.pause();credit=0;speed=1;return}
  speed+=(desired-speed)*(1-Math.exp(-dt/.12));
  if(dir>0){
   if(Math.abs(v.playbackRate-speed)>.035)v.playbackRate=speed;
   nativePlay();
  }else{
   // Native negative playbackRate isn't portable. Seek only backwards, one
   // seek in flight, and never accumulate a catch-up queue during idle.
   const step=Math.min(credit,dt*speed);credit-=step;
   reverseTime=Math.max(0,reverseTime-step);
   if(!v.seeking&&v.currentTime-reverseTime>=1/fps-.001){
    const target=Math.max(0,Math.floor(reverseTime*fps)/fps),r=v.seekable;
    // A plain HTTP/1.0 preview may report [0,0] even after downloading
    // the whole movie. Seeking there would teleport back to an empty set.
    let canSeek=false;for(let i=0;i<r.length;i++)if(r.end(i)>r.start(i)&&r.start(i)<=target&&r.end(i)>=target){canSeek=true;break}
    if(canSeek)v.currentTime=target;else reverseTime=v.currentTime;
   }
  }
  wake();
 }
 window.EquusRideWheel=(notches,now)=>{
  if(!running)return false;
  if(!presented||!Number.isFinite(v.duration)){
   // No moving horse has been presented yet. Don't block the first input
   // behind a network request (a paused, previously buffered pose is valid).
   if(!controlled){interrupt();return false}
  }
  const sign=Math.sign(notches),gap=now-at,fresh=gap>=idle||sign!==dir;
  if(!controlled){
   controlled=true;clearTimeout(alarm);stage.dataset.arrival='controlled';root.dataset.entry='controlled';
   // Do not change src, currentTime or the displayed layer. The first
   // forward packet inherits the native playback clock exactly where it is.
   // Unlike an explicit skip we still need the rest of the entry MP4.
   // Don't let the 23 MB master crowd it out on a cold connection.
   lookAhead();measured=v.currentTime;tick=now;speed=v.playbackRate||1;
  }
  if(fresh){credit=0;measured=reverseTime=v.currentTime;tick=now}
  desired=clamp(Math.abs(notches)*.56*1000/clamp(fresh?100:gap,12,160),.35,2.15);
  credit=Math.min(.5,credit+Math.abs(notches)*.56);at=now;dir=sign;
  if(!closing){if(dir<0)v.pause();else nativePlay()}
  wake();return true;
 };
 function layout(){
  const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
  const [sx,sy,ox,oy]=window.EquusFraming(w,h,{w:1920,h:1080});
  const set=(k,v)=>stage.style.setProperty(k,v);
  for(const [k,n] of Object.entries({aw:w/sx,ah:h/sy,ax:-ox*w/sx,ay:-oy*h/sy}))
   set('--ride-'+k,n.toFixed(3)+'px');
  for(const [k,q] of Object.entries({sky0:-.09,sky1:.035,rock0:.895,rock1:1.005}))
   set('--ride-'+k,((q-oy)/sy*100).toFixed(3)+'%');
 }
 stage.dataset.arrival='loading';layout();
 on(window,'resize',layout,{passive:true});
 if(window.ResizeObserver){layoutObserver=new ResizeObserver(layout);layoutObserver.observe(stage)}
 // The stage routes normalized, cancelable vertical wheel packets here.
 // Horizontal gestures, browser zoom and modifiers are left native.
 for(const e of ['touchstart','pointerdown'])on(window,e,ev=>{if(ev.target!==skip&&!skip.contains(ev.target))interrupt()},{capture:true,passive:true});
 on(window,'keydown',e=>{if(['Escape',' ','PageDown','PageUp','ArrowDown','ArrowUp','Home','End'].includes(e.key))interrupt()},{capture:true});
 on(window,'input',interrupt,{capture:true});on(window,'scroll',()=>{if(scrollY>2)interrupt()},{passive:true});
 on(document,'click',e=>{if(e.target.closest('a,button'))interrupt()},{capture:true});
 on(window,'hashchange',interrupt);on(window,'pagehide',interrupt);on(window,'pageshow',e=>{if(e.persisted||scrollY>2)interrupt()});
 on(document,'visibilitychange',()=>{if(document.hidden)interrupt()});on(rm,'change',e=>{if(e.matches)interrupt()});
 on(v,'ended',endShot);on(v,'error',interrupt);
 for(const e of ['progress','loadeddata','canplay','timeupdate'])on(v,e,lookAhead);
 on(v,'playing',()=>{
  presented=true;if(controlled||closing)return;
  stage.dataset.arrival='playing';root.dataset.entry='playing';watchdog(2100);
 });
 // A stalled decoder must never leave an empty vista over usable controls.
 // Reset only on actual progress (not repeated buffering notifications).
 on(v,'timeupdate',()=>{if(v.currentTime>lastTime&&stage.dataset.arrival==='playing'){lastTime=v.currentTime;watchdog(2100)}});
 function begin(){
  if(starting||!running)return;starting=true;if(!eligible()){interrupt();return}
  try{v.controls=false;v.muted=true;v.defaultMuted=true;v.playsInline=true;v.loop=false;v.preload='auto';
   v.poster=v.dataset.poster;v.src=v.dataset.src;
   watchdog(3800);const attempt=v.play();if(attempt)attempt.catch(interrupt);
  }catch{interrupt()}
 }
 begin();
})();
