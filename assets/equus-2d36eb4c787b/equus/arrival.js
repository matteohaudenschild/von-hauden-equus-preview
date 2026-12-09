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
 const entryIndex=window.EquusEntryIndex;
 const allowed=eligible()&&entryIndex?.packets?.length>1;window.EquusEntryDetach?.();delete window.EquusEntryDetach;
 let running=allowed,alarm=0,layoutObserver=null,lastTime=-1,starting=false;
 const fps=entryIndex?.fps||24,last=(entryIndex?.packets?.length||1)-1,cv=stage.querySelector('#arrival-samples');
 const idleStartFrame=Number(v.dataset.idleStartFrame),continuous=Number.isInteger(idleStartFrame)&&idleStartFrame>last;
 const idleStart=continuous?idleStartFrame/fps:NaN;
 let controlled=false,presented=false,closing=false,parked=false,raf=0,reader=null,ctx=null,shown=-1,pending=-1,notify=null,videoFrame=-1,vcb=0,seekId=-1,
  lite=null,primeLimit=0,parkLimit=0,soft=false,readerFailed=false;
 const ac=new AbortController(),on=(o,e,fn,extra={})=>o.addEventListener(e,fn,{signal:ac.signal,...extra});
 function releaseBandwidth(){
  if(!window.EquusEntryFirst)return;
  window.EquusEntryFirst=false;document.dispatchEvent(new Event('equus:prepare-scroll'));
 }
 function lookAhead(){
  const b=v.buffered;
  const end=continuous?idleStart:v.duration;
  if(b.length&&Number.isFinite(end)&&b.end(b.length-1)>=end-.06){
   if(!continuous&&!controlled&&!parked)window.EquusIdle?.prime();
   releaseBandwidth();
  }
 }
 function hide(state){
  const focused=document.activeElement===skip;
  stage.dataset.arrival=state;delete root.dataset.entry;
  if(focused)document.querySelector('#phase')?.focus({preventScroll:true});
 }
 function stopNative(){
  v.pause();if(vcb){v.cancelVideoFrameCallback?.(vcb);vcb=0}
  if(v.hasAttribute('src')){v.removeAttribute('src');v.load()}
  seekId=-1;
 }
 function finish(state,keepDragProxy=false){
  if(!running)return;running=false;clearTimeout(alarm);clearTimeout(parkLimit);clearTimeout(primeLimit);
  cancelAnimationFrame(raf);ac.abort();layoutObserver?.disconnect();
  delete window.EquusRide;if(window.EquusTripSource===lite)delete window.EquusTripSource;
  window.EquusIdle?.cancel();
  reader?.destroy();reader=null;
  if(keepDragProxy&&lite){
   // An early touch skips the entrance, but not the already cached HD motion
   // track. A cold main master must not make a completed swipe catch up later.
   const proxy=lite;window.EquusTripSource=proxy;
   const clear=()=>{if(window.EquusTripSource===proxy)delete window.EquusTripSource;proxy.destroy()};
   const expiry=setTimeout(()=>{window.removeEventListener('pagehide',leave);clear()},15000);
   function leave(){clearTimeout(expiry);clear()}
   window.addEventListener('pagehide',leave,{once:true});
  }else lite?.destroy();
  lite=null;stopNative();hide(state);if(cv)cv.width=cv.height=1;notify=null;
  releaseBandwidth();document.dispatchEvent(new Event('equus:cancel-trip'));
 }
 if(!allowed){stage.dataset.arrival='skipped';delete root.dataset.entry;return}
 window.EquusEntryFirst=true;
 const interrupt=()=>{if(!parked)finish('skipped')};
 function watchdog(ms){clearTimeout(alarm);alarm=setTimeout(interrupt,ms)}
 // Keep a presentation timestamp, not an estimate from a stretched playback clock.
 function observe(_,meta){
  vcb=0;
  videoFrame=Math.min(last,Math.max(0,Math.round(meta.mediaTime*fps)));
  if(!controlled&&running){
   stage.dataset.entryFrame=videoFrame;
   if(continuous&&meta.mediaTime>=idleStart-.001){endShot();return}
   vcb=v.requestVideoFrameCallback(observe);
  }
 }
 if(v.requestVideoFrameCallback)vcb=v.requestVideoFrameCallback(observe);
 function endShot(){
  if(!running||closing||controlled)return;
  closing=true;clearTimeout(alarm);releaseBandwidth();
  // No wait for or intermediate exposure of the differently lit WebGL image.
  // The last real approach frame stays visible until an idle frame is ready.
  park(true);
 }
 function paint(img,n,transient=false){
  ctx.drawImage(img,0,0,cv.width,cv.height);shown=n;pending=-1;
  soft=transient;
  if(n===last&&lite)window.EquusTripSource=lite;
  stage.dataset.entryFrame=n;stage.dataset.entrySurface='samples';return shown;
 }
 function near(t){const b=v.seekable;for(let i=0;i<b.length;i++)if(b.start(i)<=t&&b.end(i)>=t)return true;return false}
 function canvas(){
  if(ctx)return true;
  if(!cv)return false;
  try{cv.width=v.videoWidth||1920;cv.height=v.videoHeight||1080;ctx=cv.getContext('2d',{alpha:false});return !!ctx}catch{return false}
 }
 function prepare(wake){
  if(!running||rm.matches||navigator.connection?.saveData||!canvas())return false;
  clearTimeout(parkLimit);if(wake)notify=wake;
  if(!reader&&!readerFailed){
   try{reader=window.EquusEntrySamples(v.dataset.scrubSrc,()=>notify?.(),()=>{reader=null;readerFailed=true;notify?.()})}
   catch{readerFailed=true}
  }
  return true;
 }
 function park(natural=false){
  if(!running||parked)return;
  if(!canvas()){finish('skipped');return}
  clearTimeout(alarm);clearTimeout(primeLimit);clearTimeout(parkLimit);
  // A naturally finished shot hasn't used the canvas yet. Copy its real last
  // displayed sample BEFORE releasing the native element, while still hidden.
  if(!controlled&&v.ended&&v.readyState>=2&&canvas()){
   try{paint(v,last)}catch{shown=-1}
  }
  if(natural&&continuous&&!controlled&&v.readyState>=2&&canvas()){
   // Cache the first idle pose for an immediate reverse-wheel takeover, but
   // do not expose this canvas: the same native element stays on screen.
   try{ctx.drawImage(v,0,0,cv.width,cv.height);shown=last;pending=-1;stage.dataset.entryFrame=last}
   catch{shown=-1}
  }
  parked=true;controlled=true;closing=false;pending=-1;
  if(lite)window.EquusTripSource=lite;
  const adopted=natural&&continuous&&window.EquusIdle?.adopt(v,idleStart);
  if(natural&&!adopted&&shown===last){
   // Set idle ownership while the approach layer is still present. The class
   // and canvas swap happen in the same task, before the browser can paint.
   window.EquusIdle?.enter();
  }
  if(!adopted)stopNative();
  hide('done');releaseBandwidth();
  // Keep only a small entry-end backing canvas + shared motion buffer after an
  // extended visit to the main film. Rehydrate the HD address reader on demand.
  parkLimit=setTimeout(()=>{if(parked){reader?.destroy();reader=null}},30000);
 }
 // Original MP4 provides an immediately usable seek backup on range origins;
 // its in-flight seeks are never exposed directly underneath the visible copy.
 on(v,'seeked',()=>{notify?.()});
 window.EquusRide={
  get parked(){return parked},
  prepare,
  open(){
   // Merely decoding an old request must never change which layer is visible.
   // Only this synchronous call, after main frame zero was painted, may open.
   if(!running||!parked||document.hidden||!prepare())return false;
   if(shown!==last&&this.sample(last,true)!==last)return false;
   window.EquusIdle?.leave();clearTimeout(parkLimit);layout();parked=false;controlled=true;closing=false;
   stage.dataset.entrySurface='samples';stage.dataset.arrival='controlled';root.dataset.entry='controlled';
   return true;
  },
  take(wake){
   if(parked)return null;
   // Native src was intentionally released after the first pass. A new
   // in-page wheel ledger on an already visible returned canvas takes the
   // current painted pose; it must not require a native playback duration.
   if(running&&controlled&&shown>=0&&root.dataset.entry==='controlled'){prepare(wake);return shown}
   if(!running||!presented||!Number.isFinite(v.duration)||!cv){interrupt();return null}
   window.EquusIdle?.cancel();clearTimeout(alarm);controlled=true;notify=wake;
   if(vcb){v.cancelVideoFrameCallback?.(vcb);vcb=0}
   v.pause();shown=videoFrame>=0?videoFrame:Math.min(last,Math.floor(v.currentTime*fps));
   try{
    if(!canvas())throw Error('No canvas');
    // Copy the visible native frame before seeking. No placeholder or scene cut.
    paint(v,shown);
   }catch{interrupt();return null}
   stage.dataset.arrival='controlled';root.dataset.entry='controlled';
   prepare(wake);
   releaseBandwidth();return shown;
  },
  sample(n,force=false){
   n=Math.min(last,Math.max(0,Math.round(n)));if(n===shown){pending=-1;return shown}
   // Finish an actual decode rather than chasing a different missing sample at
   // every refresh. A direction change or expired input discards a stale request.
   if(pending<0||force||Math.sign(pending-shown)!==Math.sign(n-shown)||Math.abs(pending-shown)>Math.abs(n-shown))pending=n;
   const master=reader?.get(pending),hit=master||lite?.get(pending);
   if(hit){seekId=-1;return paint(hit.img,hit.id,!master)}
   const t=(pending+.12)/fps;
   if(!v.seeking&&v.readyState>=2&&seekId===pending&&Math.abs(v.currentTime-t)<.015)return paint(v,pending);
   if(!v.seeking&&near(t)&&seekId!==pending){seekId=pending;v.currentTime=t}
   return shown;
  },
  refine(){if(soft&&reader){const hd=reader.get(shown);if(hd)paint(hd.img,shown)}},
  close:park,
  skip:interrupt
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
 stage.dataset.arrival='loading';stage.dataset.entrySurface='native';layout();
 on(window,'resize',layout,{passive:true});
 if(window.ResizeObserver){layoutObserver=new ResizeObserver(layout);layoutObserver.observe(stage)}
 // The stage routes normalized, cancelable vertical wheel packets here.
 // Horizontal gestures, browser zoom and modifiers are left native.
 for(const e of ['touchstart','pointerdown'])on(window,e,ev=>{if(!parked&&ev.target!==skip&&!skip.contains(ev.target))finish('skipped',e==='touchstart'||ev.pointerType==='touch')},{capture:true,passive:true});
 on(window,'keydown',e=>{if(['Escape',' ','PageDown','PageUp','ArrowDown','ArrowUp','Home','End'].includes(e.key))interrupt()},{capture:true});
 on(window,'input',interrupt,{capture:true});on(window,'scroll',()=>{if(scrollY>2)interrupt()},{passive:true});
 on(document,'click',e=>{if(e.target.closest('a,button'))interrupt()},{capture:true});
 on(window,'hashchange',()=>{if(location.hash&&location.hash!=='#equus')interrupt()});
 on(window,'pagehide',()=>finish('skipped'));on(window,'pageshow',e=>{if(e.persisted||(!parked&&scrollY>2))finish('skipped')});
 on(document,'visibilitychange',()=>{if(document.hidden&&!parked&&!controlled)interrupt()});
 on(rm,'change',e=>{if(e.matches)finish('skipped')});
 on(v,'ended',endShot);on(v,'error',()=>{if(v.hasAttribute('src')&&!parked)interrupt()});
 for(const e of ['progress','loadeddata','canplay','timeupdate'])on(v,e,lookAhead);
 on(v,'timeupdate',()=>{if(continuous&&!controlled&&v.currentTime>=idleStart)endShot()});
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
 // On a cold visit, cache one small *complete* 1080p motion track before
 // competing bulk requests. Unlike a byte-range round trip per pose, this
 // lets an early wheel address both clips locally, even on a non-Range origin.
 // A missing acceleration track must never prevent the original opening.
 try{if(v.dataset.tripSrc&&window.EquusTripLite){
  lite=window.EquusTripLite(v.dataset.tripSrc,()=>{notify?.();window.EquusTripWake?.()});
  primeLimit=setTimeout(begin,1550);lite.ready.then(()=>{clearTimeout(primeLimit);begin()});
 }else begin()}catch{begin()}
})();
