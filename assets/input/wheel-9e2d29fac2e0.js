/* Page position owns the choreography. The flame clock cannot advance a horse pose. */
(() => {
'use strict';
const $=s=>document.querySelector(s),track=$('#equus'),stage=$('.stage'),steel=$('#steel'),fire=$('#fire'),
 rail=$('#phase'),motion=$('#motion'),movie=$('#film-source'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), smooth=(a,b,p)=>{const k=clamp((p-a)/(b-a));return k*k*(3-2*k)};
let y0=0,travel=1,view=true,raf=0,prev=0,clock=0,oldP=-1,scene=null,activeCanvas='',ambient=!reduce.matches,chosen=false,
 wheelDrive=null,roll=null,fineAt=-Infinity,jump=null,touch=null,installID=0,rigMode=false,rigMedia='';
const THIRD=1/3,IMPULSE_MS=252,PACKET_GAP=105;
// Integrate a raised-cosine velocity envelope. Unlike an ease-out jump,
// it starts gently, spends most of its time moving, then lands without a snap.
function glide(t){
 const a=.15,b=.39,z=1-(a+b)/2;
 const edge=(u,k)=>(u-k*Math.sin(Math.PI*u/k)/Math.PI)*.5;
 if(t<a)return edge(t,a)/z;
 if(t>1-b)return 1-edge(1-t,b)/z;
 return (t-a/2)/z;
}
function position(){return clamp((scrollY-y0)/travel)}
function layout(){y0=scrollY+track.getBoundingClientRect().top;travel=Math.max(1,track.offsetHeight-stage.offsetHeight);wake()}
function pref(){stage.classList.toggle('still',!ambient);motion.setAttribute('aria-pressed',String(ambient));
 motion.setAttribute('aria-label',ambient?'Flammenbewegung pausieren':'Flammenbewegung einschalten');$('#motion-text').textContent=ambient?'Flammen an':'Flammen aus';wake()}
function label(p){
 if(p===oldP)return;oldP=p;const pc=Math.round(p*100),prop=(k,v)=>stage.style.setProperty(k,v);
 prop('--p',p.toFixed(5));prop('--a',(1-smooth(.29,.37,p)).toFixed(3));prop('--g',(smooth(.35,.42,p)*(1-smooth(.59,.67,p))).toFixed(3));prop('--b',smooth(.65,.73,p).toFixed(3));prop('--ay',(-smooth(.36,.5,p)*8)+'px');prop('--by',((1-smooth(.48,.63,p))*9)+'px');
 rail.value=pc;rail.setAttribute('aria-valuetext',pc+' Prozent – '+(pc<38?'Stahl':pc>65?'Feuer':'Verwandlung'));stage.dataset.progress=pc;
}
function present(p){
 label(p);if(!scene)return;
 try{if(scene.draw({p,time:clock,still:!ambient})){
  if(rigMode)stage.dataset.frame=Math.round(p*(scene.count-1));
  stage.classList.add('rendered');stage.dataset.surface=activeCanvas;
 }}catch(err){if(!rigMode)recover(err);else {drop();stage.dataset.engine='poster'}}
}
function phase(p){window.scrollTo(0,y0+clamp(p)*travel)}
function tick(now){
 raf=0;if(!view||document.hidden){prev=0;return}
 const dt=prev?clamp((now-prev)/1000,0,.05):0;prev=now;
 if(wheelDrive){
  const m=wheelDrive, elapsed=now-m.start, t=clamp(elapsed/m.span);
  phase(m.from+(m.to-m.from)*glide(t));if(t===1)wheelDrive=null;
 }
 if(jump){const t=clamp((now-jump.start)/jump.span);phase(jump.from+(jump.to-jump.from)*t*t*(3-2*t));if(t===1)jump=null}
 const p=position();if(ambient)clock+=dt;present(p);
 if(jump||wheelDrive||(ambient&&scene))raf=requestAnimationFrame(tick);else prev=0;
}
function wake(){if(!raf&&view&&!document.hidden)raf=requestAnimationFrame(tick)}
function cancel(){jump=wheelDrive=roll=null;fineAt=-Infinity}
function goto(p,instant=false){
 cancel();const from=position();p=clamp(p);if(instant||reduce.matches){phase(p);wake();return}
 jump={from,to:p,start:performance.now(),span:260+Math.abs(p-from)*700};wake()
}
function wheel(e){
 if(e.ctrlKey||e.metaKey||e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||!e.deltaY||!e.cancelable){cancel();return}
 const now=performance.now(),raw=Math.abs(e.deltaY),dir=Math.sign(e.deltaY),p=(scrollY-y0)/travel;
 const elapsed=roll?now-roll.at:Infinity,packet=roll?.dir===dir&&elapsed<PACKET_GAP;
 if(p<-.001||p>1.001){cancel();return}
 if((p>=.999&&dir>0)||(p<=.001&&dir<0)){
  // Absorb the tail of the finishing gesture, not a deliberate next scroll into Studio.
  if(packet&&now-(roll.edgeAt??now)<140){roll.edgeAt??=now;roll.at=now;e.preventDefault();return}
  cancel();return;
 }
 const legacy=Math.abs(e.wheelDeltaY||0);
 const detent=e.deltaMode!==0||[40,53,100,120].some(n=>raw>=n-1.6&&Math.abs(raw-Math.round(raw/n)*n)<1.6)||
  (legacy>=120&&legacy%120===0&&raw>=32&&Number.isInteger(raw));
 // A trackpad stroke sometimes crosses an integer notch value for one sample.
 // Preserve the fractional control when that sample belongs to a fine stream.
 const discrete=detent&&(e.deltaMode!==0||now-fineAt>100);
 e.preventDefault();jump=null;
 if(!discrete){roll=wheelDrive=null;fineAt=now;phase(p+e.deltaY/travel);wake();return}
 const from=position();
 if(packet){
  roll.at=now;
  // OS event packets inside one physical flick must not enqueue more chapters.
  // Only sustained input AFTER the first accent adds movement, paid for by
  // actual wheel time. This continuation has zero trailing timeline debt.
  if(!wheelDrive&&now-roll.began>=IMPULSE_MS){phase(from+dir*Math.min(.078,elapsed*.00065));wake()}
  return;
 }
 const third=Math.round(from*3)/3,base=Math.abs(from-third)<=1.1/travel?third:from;
 // If a second distinct turn arrives just before landing, credit the previous
 // target only if it is already almost on screen. Never bank a whole unseen pose.
 const anchor=wheelDrive?.dir===dir&&Math.abs(wheelDrive.to-from)<.055?wheelDrive.to:base;
 const to=clamp(anchor+dir*THIRD);
 roll={dir,began:now,at:now};
 if(reduce.matches){wheelDrive=null;phase(to)}else{
  // First visible pose immediately. Roughly the last 40 ms move just one
  // or two source frames. A reversal always starts at the pose on screen.
  const first=from+dir*Math.min(1/Math.max(60,(scene?.count||163)-1),Math.abs(to-from));phase(first);
  wheelDrive={from:first,to,dir,start:now,span:IMPULSE_MS}
 }wake()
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
for(const name of ['touchend','touchcancel'])stage.addEventListener(name,()=>touch=null,{passive:true});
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
window.addEventListener('scroll',wake,{passive:true});window.addEventListener('resize',layout);window.addEventListener('pageshow',layout);
reduce.addEventListener('change',()=>{if(!chosen){ambient=!reduce.matches;pref()}});
if('ResizeObserver' in window)new ResizeObserver(layout).observe(stage);
if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{view=e.isIntersecting;if(!view){cancel();prev=0;cancelAnimationFrame(raf);raf=0}else wake()}).observe(stage);
document.addEventListener('visibilitychange',()=>{prev=0;cancel();if(document.hidden){cancelAnimationFrame(raf);raf=0}else wake()});
layout();pref();film();
})();
