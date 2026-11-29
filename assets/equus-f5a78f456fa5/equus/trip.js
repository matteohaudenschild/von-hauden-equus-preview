/* A wheel takeover gets ONE signed distance ledger across both films.
   Positions use 24-fps source-frame units: entry 0..108, fire study 0..162.
   The two renderers share a pose at coordinate 108, not a second wheel budget. */
(() => {
 'use strict';
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
 window.EquusTrip=function(ride,anchor,io){
  const seam=108,span=162,end=seam+span;
  // Spend slightly more physical distance on the settling hoof either side
  // of the edit, paying it back further out. Endpoints and total stay fixed.
  const pose=x=>{const d=x-seam,t=clamp(Math.abs(d)/32,0,1);return seam+d*(.24+.76*t*t*(3-2*t))};
  let lo=0,hi=end;for(let i=0;i<24;i++){const m=(lo+hi)/2;if(pose(m)<anchor)lo=m;else hi=m}
  const start=(lo+hi)/2,gain=(end-start)/window.EquusWheel.detentsPerStudy;
  let target=start,origin=start,logical=start,painted=anchor,last=-Infinity,
   pending=true,entry=true,lastEntryAt=0,zeroAt=0,mainLead=true,prime=true,firstPoll=0,packetMs=82,packed=false;
  function packet(n,now){
   if(!entry&&target>=end-1e-6&&n>0){return pending}
   if(!entry&&target===seam&&n<0)return false;
   // Keep fractions and prior wheel distance across pauses. A reversal that
   // arrives during interpolation starts from the visible direction immediately.
   if(Math.sign(n)*(target-logical)<0)target=logical;
   origin=logical;target=clamp(target+n*gain,entry?0:seam,end);
   packed=Math.abs(n)>=1.85;packetMs=82+18*clamp(Math.abs(n)-1,0,3);
   last=now;pending=true;return true;
  }
  function step(now){
   if(!pending){if(entry)ride.refine();return}
   // Finite subframes, not a spring or a playback loop. A single detent uses
   // 82 ms; devices batching up to four detents give them up to 136 ms.
   const t=clamp((now-last)/packetMs,0,1);logical=origin+(target-origin)*(1-(1-t)**1.22);
   const goal=Math.round(pose(logical));let n=goal;
   if(entry){
    if(prime&&Math.abs(n-painted)>3)n=painted+3*Math.sign(n-painted);
    else if(n>=seam&&painted<seam-8)n=seam-3;
    if(packed&&now-last<200)n=clamp(n,painted-12,painted+12);
    n=clamp(n,0,seam);const old=painted;
    painted=ride.sample(n,t===1&&!prime);
    if(painted!==old)prime=false;
    if(painted===seam&&goal>=seam){
     if(!lastEntryAt)lastEntryAt=now;
     if((io.steelReady()||now-lastEntryAt>650)&&now-lastEntryAt>=12){
      // Reveal the main texture at zero for a real presentation before moving it.
      ride.close();entry=false;zeroAt=now;painted=seam;
     }
    }else lastEntryAt=0;
   }else{
    if(now-zeroAt<14)return;
    let main=clamp(goal-seam,0,span);
    if(mainLead&&main>0){
     // Show the first articulated sample rather than jumping straight from
     // the matched still to one full detent (14–22 frames).
     if(!firstPoll){firstPoll=now;io.main(1/span);return}
     if(io.mainFrame()===0&&now-firstPoll<120)return;
     if(now-firstPoll<18)return;
     mainLead=false;
    }
    // If decoding consumed part of the input window at the edit, don't
    // repay it with a cut from frame 1 to frame 40 (or 70 on a batched wheel).
    const seen=io.mainFrame();
    if(now-last<205&&(packed||seen<26)){
     const cap=seen<4?4:seen<14?7:13;main=clamp(main,seen-cap,seen+cap);
    }
    io.main(main/span);painted=seam+main;
    if(seen>=14)window.EquusTripSource?.releasePins();
   }
   if(t===1&&painted===Math.round(pose(target))&&!(entry&&painted===seam))pending=false;
  }
  return {packet,step,get active(){return pending},get entry(){return entry},get target(){return target},get end(){return end}};
 };
})();
