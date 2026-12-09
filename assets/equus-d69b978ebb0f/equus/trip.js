/* A displacement, not a play command. Each input packet has a short finite
   envelope. Only fresh input can fund the next pose; no catch-up after idle. */
(() => {
 'use strict';
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 window.EquusTrip=function(ride,anchor,io,startSide='entry'){
  const cfg=window.EquusWheel.profile,seam=ride?io.entryLast():0,span=io.mainLast(),end=seam+span;
  let entry=!!ride&&startSide==='entry',painted=clamp(anchor,0,end),x=painted,goal=x,pulses=[],
   dir=0,active=false,last=-Infinity,clock=0,atJoin=-1,switched=-Infinity;
  const seen=()=>entry?painted:seam+clamp(io.mainFrame(),0,span);
  function hold(syncMain=true){
   painted=seen();
   // Retain the fractional position of a settled fine trackpad move. Never
   // retain a queued whole pose, delayed decode or velocity across release.
   const rest=Math.round(goal)===painted?goal:painted;
   x=goal=rest;pulses=[];dir=0;active=false;atJoin=-1;
   if(entry)ride.sample(painted,true);else if(syncMain)io.main((painted-seam)/span);
  }
  function packet(notches,now,kind){
   if(!notches)return false;
   if(active&&now-last>=cfg.idleMs)hold();
   const sign=Math.sign(notches),visible=seen();
   if(sign>0&&visible>=end||sign<0&&visible<=0){hold(false);return false}
   if(dir&&dir!==sign){hold();x=goal=seen()}
   if(!active)clock=now;
   const s=entry?6:span/cfg.detentsPerStudy;
   const next=clamp(clamp(goal+notches*s,visible-Math.max(6,s*2.25),visible+Math.max(6,s*2.25)),0,end);
   const width=(Math.abs(notches)<.8&&kind==='pixels')?cfg.finePulseMs:cfg.pulseMs;
   if(next!==goal)pulses.push({t:now,d:next-goal,width});
   goal=next;dir=sign;last=now;active=true;return true;
  }
  function step(now){
   if(!active){if(entry)ride.refine();return}
   if(now-last>=cfg.idleMs){hold();return}
   const current=seen(),dt=clamp(now-clock,0,42)/1000;clock=now;
   pulses=pulses.filter(e=>now-e.t<e.width);
   let funded=goal;
   for(const e of pulses){
    const u=clamp((now-e.t)/e.width,0,1);
    // A mostly linear envelope with soft shoulders. Unlike a target spring
    // it reaches its funded distance on an isolated, unhurried notch.
    const t=u-.13*Math.sin(2*Math.PI*u)/(2*Math.PI);
    funded-=e.d*(1-t);
   }
   const speed=entry?35:cfg.maxPoseHz;
   x+=clamp(funded-x,-speed*dt,speed*dt);
   // Don't play past the last confirmed image on a late decoder.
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
   if(!crossing&&!pulses.length&&Math.abs(x-goal)<.01&&painted===Math.round(goal)){active=false;dir=0}
  }
  return {packet,step,hold,get active(){return active},get entry(){return entry},get target(){return goal},get end(){return end}};
 };
})();
