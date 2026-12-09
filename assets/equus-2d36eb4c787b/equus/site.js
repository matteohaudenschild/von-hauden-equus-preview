/* Page position owns the choreography. The flame clock cannot advance a horse pose. */
(() => {
'use strict';
const $=s=>document.querySelector(s),track=$('#equus'),stage=$('.stage'),steel=$('#steel'),fire=$('#fire'),
 rail=$('#phase'),motion=$('#motion'),movie=$('#film-source'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), smooth=(a,b,p)=>{const k=clamp((p-a)/(b-a));return k*k*(3-2*k)};
let y0=0,travel=1,view=true,raf=0,prev=0,clock=0,oldP=-1,scene=null,activeCanvas='',ambient=!reduce.matches,chosen=false,
 roll=null,jump=null,touch=null,geom=null,installID=0,rigMode=false,rigMedia='';
let viewportW=0,viewportH=0,pinnedPhase=null,anchoredY=NaN,trip=null;
const core=window.ENYHeroCore,input=window.EquusWheel;
function position(){return core.progressFromScroll(scrollY,geom)}
function rememberPin(){
 // Browsers may clamp scrollY as part of a rotation *before* firing resize.
 // Don't interpret that transient pixel offset as input in the old geometry.
 if(!geom||viewportW!==innerWidth||viewportH!==innerHeight)return;
 const y=scrollY;if(y===anchoredY&&pinnedPhase!==null)return;
 anchoredY=NaN;pinnedPhase=y>=y0-.5&&y<=y0+travel+.5?position():null;
}
function layout(){
 const next=core.measureScrollGeometry(track,stage),changed=geom&&(y0!==next.start||travel!==next.range);
 geom=next;y0=geom.start;travel=Math.max(1,geom.range);viewportW=innerWidth;viewportH=innerHeight;
 if(changed){
  roll=null;touch=null;
  if(pinnedPhase!==null){
   // The sticky range changes with viewport height. Preserve the addressed
   // pose, not its old CSS pixel offset; never drag a Studio visitor back.
   const count=scene?.count||(mainLast()+1),wanted=core.progressToFrame(pinnedPhase,count);
   let y=Math.round(y0+pinnedPhase*travel);
   if(core.progressToFrame(core.progressFromScroll(y,geom),count)!==wanted)
    y=Math.round(y0+travel*wanted/(count-1));
   window.scrollTo(0,y);anchoredY=scrollY;
  }
 }
 rememberPin();wake();
}
function pref(){stage.classList.toggle('still',!ambient);window.EquusIdle?.motion(ambient);motion.setAttribute('aria-pressed',String(ambient));
 motion.setAttribute('aria-label',ambient?'Feuermähne und Atmung pausieren':'Feuermähne und Atmung einschalten');$('#motion-text').textContent=ambient?'Animation an':'Animation aus';wake()}
function label(p){
 if(p===oldP)return;oldP=p;const pc=Math.round(p*100),prop=(k,v)=>stage.style.setProperty(k,v);
 prop('--p',p.toFixed(5));prop('--a',(1-smooth(.29,.37,p)).toFixed(3));prop('--g',(smooth(.35,.42,p)*(1-smooth(.59,.67,p))).toFixed(3));prop('--b',smooth(.65,.73,p).toFixed(3));prop('--ay',(-smooth(.36,.5,p)*8)+'px');prop('--by',((1-smooth(.48,.63,p))*9)+'px');
 rail.value=pc;rail.setAttribute('aria-valuetext',pc+' Prozent – '+(pc<38?'Stahl':pc>65?'Feuer':'Verwandlung'));stage.dataset.progress=pc;
}
function present(p){
 label(p);if(!scene)return;
 try{if(scene.draw({p,time:clock,still:!ambient})){
  if(rigMode)stage.dataset.frame=Math.round(p*(scene.count-1));
  stage.classList.add('rendered');stage.dataset.surface=activeCanvas;if(p>0&&+stage.dataset.frame>0)window.EquusIdle?.leave();
 }}catch(err){if(!rigMode)recover(err);else {drop();stage.dataset.engine='poster'}}
}
function phase(p){window.scrollTo(0,y0+clamp(p)*travel);rememberPin()}
function tick(now){
 raf=0;if(!view||document.hidden){prev=0;return}
 const dt=prev?clamp((now-prev)/1000,0,.05):0;prev=now;
 if(jump){const t=clamp((now-jump.start)/jump.span);phase(jump.from+(jump.to-jump.from)*t*t*(3-2*t));if(t===1)jump=null}
 trip?.step(now);
 const p=position(),idleOwns=p===0&&window.EquusIdle?.covers()&&stage.dataset.frame==='0';
 if(!idleOwns){if(ambient)clock+=dt;present(p)}
 if(jump||trip?.active||(ambient&&scene&&!idleOwns))raf=requestAnimationFrame(tick);else prev=0;
}
function wake(){if(!raf&&view&&!document.hidden)raf=requestAnimationFrame(tick)}
window.EquusTripWake=wake;
function mainFrame(){
 const raw=stage.dataset.frame,span=mainLast(),frames=Number(stage.dataset.frames)||span+1;
 return raw!==undefined&&Number.isFinite(+raw)?Math.round(clamp(+raw/(frames-1))*span):Math.round(position()*span);
}
function mainLast(){return (window.EquusIndex?.packets?.length||window.EquusSmallIndex?.packets?.length||163)-1}
function entryLast(){return (window.EquusEntryIndex?.packets?.length||1)-1}
const transport={
 steelReady:()=>stage.classList.contains('rendered')&&stage.dataset.frame==='0',
 mainFrame,mainLast,entryLast,main:p=>{phase(p);present(position())}
};
function cancel(){jump=roll=null;if(trip?.entry)window.EquusRide?.skip();trip=null}
function suspend(){jump=roll=touch=null;trip?.hold(view&&scrollY>=y0-.5&&scrollY<=y0+travel+.5)}
document.addEventListener('equus:cancel-trip',()=>{trip=null});
function goto(p,instant=false){
 cancel();const from=position();p=clamp(p);if(instant||reduce.matches){phase(p);wake();return}
 jump={from,to:p,start:performance.now(),span:260+Math.abs(p-from)*700};wake()
}
function wheel(e){
 if(e.ctrlKey||e.metaKey||e.shiftKey||!e.cancelable)return;
 const event=input.normalizeHeroWheel(e);if(!event)return;
 const now=performance.now(),dir=Math.sign(event.notches),relative=(scrollY-y0)/travel;
 if(relative<-.001||relative>1.001){cancel();return}
 const ride=window.EquusRide;
 if(ride?.parked&&dir<0)ride.prepare(wake);
 if(!trip){
  if(ride&&!ride.parked){
   const anchor=ride.take(wake);
   if(anchor!==null)trip=window.EquusTrip(ride,anchor,transport,'entry');
  }
  // The ordinary post-opening path and an explicit skip use exactly the
  // same quiet-turn profile; a skipped intro must not be rearmed on an up-scroll.
  if(!trip){
   const parked=ride?.parked?ride:null;
   trip=window.EquusTrip(parked,(parked?entryLast():0)+mainFrame(),transport,'main');
  }
 }
 if(trip){
  if(trip.packet(event.notches,now,event.kind)){e.preventDefault();jump=null;
   roll={at:now,dir,edge:(dir>0?trip.target>=trip.end-1e-6:trip.target<=1e-6)?now:-Infinity,p:position()};wake();return}
  trip=null;
 }
 const p=position(),outward=(p>=.999&&dir>0)||(p<=.001&&dir<0);
 if(outward){
  // Keep only the very last packets of the finishing roll inside the hero.
  if(roll?.dir===dir&&now-roll.at<360&&now-roll.edge<850){roll.at=now;e.preventDefault();return}
  cancel();return;
 }
 // If a renderer isn't yet able to display an inward pose, do not let a
 // delayed wheel event propel ordinary browser scrolling through the hero.
 e.preventDefault();jump=null;wake();
}
stage.addEventListener('wheel',wheel,{passive:false});
stage.addEventListener('touchstart',e=>{cancel();touch=null;if(e.touches.length!==1||e.target.closest('a,button,input,label'))return;
 const t=e.touches[0];touch={x:t.clientX,y:t.clientY,sy:scrollY,owned:false};},{passive:true});
stage.addEventListener('touchmove',e=>{
 if(!touch||e.touches.length!==1||!e.cancelable){touch=null;return}
 const delta=touch.y-e.touches[0].clientY,dx=touch.x-e.touches[0].clientX;
 if(!touch.owned){
  if(Math.abs(delta)<4)return;
  const p=(touch.sy-y0)/travel;if(Math.abs(dx)>Math.abs(delta)||p<-.001||p>1.001||(p<=.001&&delta<0)||(p>=.999&&delta>0)){touch=null;return}
  touch.owned=true;
 }
 // Direct drag disables OS fling inside the shot, but dragging past an end
 // continues to the following section. Links, range input and pinch stay native.
 e.preventDefault();window.scrollTo(0,touch.sy+delta*1.35);wake();
},{passive:false});
for(const name of ['touchend','touchcancel'])stage.addEventListener(name,()=>{
 // Lock to the *displayed* pose, not a distant, still-loading master sample.
 // Leave ordinary scrolling past the sticky range and native gestures alone.
 if(touch?.owned&&scrollY>y0+.5&&scrollY<y0+travel-.5){
  const shown=stage.dataset.frame!==undefined?mainFrame():0;phase(shown/mainLast());wake();
 }
 touch=null;
},{passive:true});
rail.addEventListener('input',()=>goto(Number(rail.value)/100,true));$('#to-steel').addEventListener('click',()=>goto(0));$('#to-fire').addEventListener('click',()=>goto(1));motion.addEventListener('click',()=>{chosen=true;ambient=!ambient;pref()});
document.addEventListener('keydown',e=>{
 if(e.target.matches('input,button,a,textarea,select')||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
 if(!['ArrowDown','ArrowUp'].includes(e.key)){cancel();return}
 const dir=e.key==='ArrowDown'?1:-1,p=(scrollY-y0)/travel;if(p<-.001||p>1.001||(p>=.999&&dir>0)||(p<=.001&&dir<0))return;
 e.preventDefault();goto((jump?jump.to:p)+dir*.125);
});
document.querySelectorAll('a[href^="#"]').forEach(a=>a.addEventListener('click',cancel));
document.addEventListener('pointerdown',e=>{if(e.target!==rail)cancel()},{passive:true});
function drop(){scene?.destroy();scene=null;stage.classList.remove('rendered');delete stage.dataset.surface;delete stage.dataset.frame}
async function recover(err){if(err)console.warn('Equus: using the articulated backup.',String(err));
 const id=++installID;drop();rigMode=true;stage.dataset.engine='loading-rig';
 try{await Promise.all([steel.decode(),fire.decode()]);if(id!==installID)return;
  const rig=await window.EquusRig($('#rig'),steel,fire);
  if(id!==installID){rig?.destroy();return}
  if(!rig)throw Error('Rig not available');scene=rig;scene.count=241;rigMedia=steel.currentSrc;
  activeCanvas='rig';stage.dataset.engine='articulated-rig';stage.dataset.frames=scene.count;wake();
 }catch{if(id===installID)stage.dataset.engine='poster';wake()}}
function film(){drop();++installID;rigMode=false;
 try{scene=window.EquusFilm($('#scene'),movie,wake,e=>queueMicrotask(()=>recover(e)));
  activeCanvas='film';stage.dataset.engine=scene.engine;stage.dataset.frames=scene.count;wake()
 }catch(e){recover(e)}}
steel.addEventListener('load',()=>{if(rigMode&&rigMedia&&steel.currentSrc!==rigMedia)recover()});
window.addEventListener('scroll',()=>{rememberPin();wake()},{passive:true});window.addEventListener('resize',layout);window.addEventListener('pageshow',layout);
reduce.addEventListener('change',()=>{if(!chosen){ambient=!reduce.matches;pref()}});
if('ResizeObserver' in window)new ResizeObserver(layout).observe(stage);
if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{view=e.isIntersecting;if(!view){suspend();prev=0;cancelAnimationFrame(raf);raf=0}else wake()}).observe(stage);
document.addEventListener('visibilitychange',()=>{prev=0;if(document.hidden){suspend();cancelAnimationFrame(raf);raf=0}else wake()});
layout();pref();
// While the visitor watches the opening, give its small streaming MP4 the
// connection instead of competing with the 23 MB random-access master.
// Capture-phase interruption releases this gate before the first input is used.
if(window.EquusEntryFirst){
 let queued=true,timer;
 const prepare=()=>{if(!queued)return;queued=false;clearTimeout(timer);document.removeEventListener('equus:prepare-scroll',prepare);film()};
 document.addEventListener('equus:prepare-scroll',prepare);timer=setTimeout(prepare,8000);
}else film();
})();
