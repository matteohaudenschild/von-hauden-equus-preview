/* One native, muted establishing shot. It never writes to the scroll
   controller, starts the transformation, traps a gesture, or replays in-place. */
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
  if(!running)return;running=false;clearTimeout(alarm);ac.abort();layoutObserver?.disconnect();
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
 on(window,'wheel',e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.deltaY&&Math.abs(e.deltaY)>=Math.abs(e.deltaX))interrupt()},{capture:true,passive:true});
 for(const e of ['touchstart','pointerdown'])on(window,e,ev=>{if(ev.target!==skip&&!skip.contains(ev.target))interrupt()},{capture:true,passive:true});
 on(window,'keydown',e=>{if(['Escape',' ','PageDown','PageUp','ArrowDown','ArrowUp','Home','End'].includes(e.key))interrupt()},{capture:true});
 on(window,'input',interrupt,{capture:true});on(window,'scroll',()=>{if(scrollY>2)interrupt()},{passive:true});
 on(document,'click',e=>{if(e.target.closest('a,button'))interrupt()},{capture:true});
 on(window,'hashchange',interrupt);on(window,'pagehide',interrupt);on(window,'pageshow',e=>{if(e.persisted||scrollY>2)interrupt()});
 on(document,'visibilitychange',()=>{if(document.hidden)interrupt()});on(rm,'change',e=>{if(e.matches)interrupt()});
 on(v,'ended',()=>finish('done'));on(v,'error',interrupt);
 for(const e of ['progress','loadeddata','canplay','timeupdate'])on(v,e,lookAhead);
 on(v,'playing',()=>{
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
