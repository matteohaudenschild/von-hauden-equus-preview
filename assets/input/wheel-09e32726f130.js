/* Page position owns the choreography. The flame clock cannot advance a horse pose. */
(() => {
'use strict';
const $=s=>document.querySelector(s),track=$('#equus'),stage=$('.stage'),steel=$('#steel'),fire=$('#fire'),
 rail=$('#phase'),motion=$('#motion'),movie=$('#film-source'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), smooth=(a,b,p)=>{const k=clamp((p-a)/(b-a));return k*k*(3-2*k)};
let y0=0,travel=1,view=true,raf=0,prev=0,clock=0,oldP=-1,scene=null,activeCanvas='',ambient=!reduce.matches,chosen=false,
 roll=null,jump=null,touch=null,geom=null,installID=0,rigMode=false,rigMedia='';
let viewportW=0,viewportH=0,pinnedPhase=null,anchoredY=NaN,bridge=null;
const core=window.ENYHeroCore,input=window.EquusWheel;
const studySpan=(window.EquusIndex?.packets?.length-1)/window.EquusIndex?.fps||162/24;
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
   const count=scene?.count||163,wanted=core.progressToFrame(pinnedPhase,count);
   let y=Math.round(y0+pinnedPhase*travel);
   if(core.progressToFrame(core.progressFromScroll(y,geom),count)!==wanted)
    y=Math.round(y0+travel*wanted/(count-1));
   window.scrollTo(0,y);anchoredY=scrollY;
  }
 }
 rememberPin();wake();
}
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
function phase(p){window.scrollTo(0,y0+clamp(p)*travel);rememberPin()}
function tick(now){
 raf=0;if(!view||document.hidden){prev=0;return}
 const dt=prev?clamp((now-prev)/1000,0,.05):0;prev=now;
 if(jump){const t=clamp((now-jump.start)/jump.span);phase(jump.from+(jump.to-jump.from)*t*t*(3-2*t));if(t===1)jump=null}
 if(bridge){
  const b=bridge,p=position();
  if(now-b.at>=96){
   // Discard unspent wheel distance: never ease toward a target after release.
   if(p>=.055)bridge=null;else {b.p=p;b.target=p;b.active=false}
  }else if(b.active){
   // Transfer the native velocity rather than spending an entire 14-frame
   // detent at the splice. After the first few poses recover normal wheel gain.
   const elapsed=clamp((now-b.tick)/1000,0,.04);b.tick=now;
   const ramp=smooth(.022,.14,b.p),cap=(b.speed+(7-b.speed)*ramp)*elapsed/studySpan,
    next=b.p+clamp(b.target-b.p,-cap,cap);
   if(next!==b.p){b.p=next;phase(next)}
   if(next===b.target)b.active=false;
  }
 }
 const p=position();if(ambient)clock+=dt;present(p);
 if(jump||bridge?.active||(ambient&&scene))raf=requestAnimationFrame(tick);else prev=0;
}
function wake(){if(!raf&&view&&!document.hidden)raf=requestAnimationFrame(tick)}
function cancel(){jump=roll=bridge=null}
document.addEventListener('equus:entry-seam',e=>{
 const {at,speed,credit}=e.detail,now=performance.now();
 const target=now-at<96?Math.min(credit/studySpan,.06):0;
 bridge={at,speed:clamp(speed,.65,2.15),p:0,target,tick:now,active:target>0};wake();
});
function goto(p,instant=false){
 cancel();const from=position();p=clamp(p);if(instant||reduce.matches){phase(p);wake();return}
 jump={from,to:p,start:performance.now(),span:260+Math.abs(p-from)*700};wake()
}
function wheel(e){
 if(e.ctrlKey||e.metaKey||e.shiftKey||!e.cancelable){cancel();return}
 const event=input.normalizeHeroWheel(e);if(!event){cancel();return}
 const now=performance.now(),dir=Math.sign(event.notches),relative=(scrollY-y0)/travel;
 if(relative<-.001||relative>1.001){cancel();return}
 if(window.EquusRideWheel?.(event.notches,now)){e.preventDefault();jump=roll=null;return}
 const p=position(),outward=(p>=.999&&dir>0)||(p<=.001&&dir<0);
 if(outward){
  // Keep only the very last packets of the finishing roll inside the hero.
  if(roll?.dir===dir&&now-roll.at<105&&now-roll.edge<350){roll.at=now;e.preventDefault();return}
  cancel();return;
 }
 e.preventDefault();jump=null;
 if(bridge){
  const b=bridge,fresh=now-b.at>=96;
  if((fresh&&p>=.055)||Math.abs(b.p-p)>1.1/travel)bridge=null;
  else{
   if(fresh){b.target=b.p=p;b.tick=now}
   // Preserve fractional packets and bound pending distance. No timed glide.
   b.at=now;b.target=clamp(b.target+event.notches/input.detentsPerStudy);
   if(!b.active)b.tick=now;b.active=true;wake();return;
  }
 }
 // Fractional trackpad packets and multi-notch mouse reports share ENY's
 // normalization. Commit the whole physical delta here, NEVER on a timer.
 // Retain sub-CSS-pixel precision but rebase if moved by any other control.
 const from=roll&&Math.abs(p-roll.p)<=1.1/travel?roll.p:p;
 const next=core.clamp01(from+event.notches/input.detentsPerStudy);
 roll={p:next,dir,at:now,edge:next<=1e-8||next>=1-1e-8?now:-Infinity};
 phase(next);present(position());wake();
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
window.addEventListener('scroll',()=>{rememberPin();wake()},{passive:true});window.addEventListener('resize',layout);window.addEventListener('pageshow',layout);
reduce.addEventListener('change',()=>{if(!chosen){ambient=!reduce.matches;pref()}});
if('ResizeObserver' in window)new ResizeObserver(layout).observe(stage);
if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{view=e.isIntersecting;if(!view){cancel();prev=0;cancelAnimationFrame(raf);raf=0}else wake()}).observe(stage);
document.addEventListener('visibilitychange',()=>{prev=0;cancel();if(document.hidden){cancelAnimationFrame(raf);raf=0}else wake()});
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
