/* ENY v23k's proportional 24-fps wheel spring, shared by both Equus films.
   Work in actual source-frame units. One normalized notch asks for 10,
   not one twelfth of the entire story. Renderer back-pressure and an idle
   cutoff keep old inputs from turning into autoplay or a burst of catch-up. */
(() => {
 'use strict';
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 window.EquusTrip=function(ride,anchor,io,startSide='entry'){
  const cfg=window.EquusWheel.profile,seam=ride?io.entryLast():0,span=io.mainLast(),end=seam+span;
  let entry=!!ride&&startSide==='entry',painted=clamp(anchor,0,end),x=painted,goal=x,velocity=0,
   dir=0,active=false,last=-Infinity,clock=0,atJoin=-1,switched=-Infinity;
  const seen=()=>entry?painted:seam+clamp(io.mainFrame(),0,span);
  function hold(syncMain=true){
   painted=seen();
   // Retain the fractional position of a settled fine trackpad move. Never
   // retain a queued whole pose, delayed decode or velocity across release.
   const rest=Math.round(goal)===painted?goal:painted;
   x=goal=rest;velocity=0;dir=0;active=false;atJoin=-1;
   if(entry)ride.sample(painted,true);else if(syncMain)io.main((painted-seam)/span);
  }
  function packet(notches,now){
   if(!notches)return false;
   if(active&&now-last>=cfg.idleMs)hold();
   const sign=Math.sign(notches),visible=seen();
   if(sign>0&&visible>=end||sign<0&&visible<=0){hold(false);return false}
   if(dir&&dir!==sign){hold();x=goal=seen()}
   if(!active){clock=now;velocity=0}
   const delta=notches*cfg.framesPerNotch,lead=cfg.leadNotches*cfg.framesPerNotch;
   // Same bounded distance rule as ENY: excess events may not stockpile.
   goal=clamp(clamp(goal+delta,x-lead,x+lead),0,end);
   dir=sign;last=now;active=true;return true;
  }
  function step(now){
   if(!active){if(entry)ride.refine();return}
   if(now-last>=cfg.idleMs){hold();return}
   const current=seen();
   // ENY's critically damped integrator: 8 ms substeps, omega 14/s,
   // 1.75x native-speed ceiling, no overshoot or deferred velocity.
   let ms=clamp(now-clock,0,64);clock=now;
   const fps=entry?(window.EquusEntryIndex?.fps||24):(window.EquusIndex?.fps||24),vmax=cfg.maxSpeed*fps;
   while(ms>0){
    const sub=Math.min(8,ms),h=sub/1000;ms-=sub;
    const gap=goal-x;
    if(Math.abs(gap)<=.3&&Math.abs(velocity)<=12){x=goal;velocity=0;break}
    velocity=clamp(velocity+(cfg.omega*cfg.omega*gap-2*cfg.omega*velocity)*h,-vmax,vmax);
    const next=x+velocity*h;
    if((goal-x)*(goal-next)<=0){x=goal;velocity=0;break}
    x=next;
   }
   // This is stronger than seek coalescing: even on a slow decoder a new
   // request can be only ONE real source frame ahead of the visible horse.
   x=clamp(x,current-1,current+1);
   const wanted=Math.round(x);
   if(entry){
    painted=ride.sample(clamp(wanted,0,seam),true);
    if(dir>0&&goal>=seam&&wanted>=seam&&painted===seam){
     if(atJoin<0)atJoin=now;
     if(now-atJoin>=12&&io.steelReady()){ride.close();entry=false;x=painted=seam;switched=now;atJoin=-1}
    }else atJoin=-1;
   }else{
    if(now-switched<12)return;
    const n=clamp(wanted-seam,0,span);
    io.main(n/span);painted=seam+io.mainFrame();
    if(ride&&dir<0&&goal<=seam&&wanted<=seam&&painted===seam&&io.steelReady()){
     if(atJoin<0)atJoin=now;
     if(now-atJoin>=12&&ride.open()){entry=true;x=painted=seam;switched=now;atJoin=-1}
    }else atJoin=-1;
   }
   const crossing=ride&&((entry&&dir>0&&goal>=seam)||(!entry&&dir<0&&goal<=seam));
   if(!crossing&&x===goal&&velocity===0&&painted===Math.round(goal)){active=false;dir=0}
  }
  return {packet,step,hold,get active(){return active},get entry(){return entry},get target(){return goal},get end(){return end}};
 };
})();
