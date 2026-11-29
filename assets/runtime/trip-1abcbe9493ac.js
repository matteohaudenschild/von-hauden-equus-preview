/* A wheel takeover gets ONE signed distance ledger across both films.
   Positions use 24-fps source-frame units: entry 0..108, fire study 0..162.
   The two renderers share a pose at coordinate 108, not a second wheel budget. */
(() => {
 'use strict';
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
 window.EquusTrip=function(ride,anchor,io,startSide='entry'){
  const seam=108,span=162,end=seam+span;
  // Spend slightly more physical distance on the settling hoof either side
  // of the edit, paying it back further out. Endpoints and total stay fixed.
  const pose=x=>{const d=x-seam,t=clamp(Math.abs(d)/32,0,1);return seam+d*(.24+.76*t*t*(3-2*t))};
  function axis(frame){
   if(frame<=0)return 0;if(frame>=end)return end;if(frame===seam)return seam;
   let lo=0,hi=end;for(let i=0;i<24;i++){const m=(lo+hi)/2;if(pose(m)<frame)lo=m;else hi=m}
   return (lo+hi)/2;
  }
  const start=axis(anchor),fullGain=end/window.EquusWheel.detentsPerStudy;
  let gain=startSide==='main'?fullGain:(end-start)/window.EquusWheel.detentsPerStudy;
  let target=start,origin=start,logical=start,painted=anchor,last=-Infinity,
   pending=false,entry=startSide!=='main',lastEntryAt=0,zeroAt=0,mainLead=false,prime=true,firstPoll=0,packetMs=82,packed=false,
   dir=0,reverseZeroAt=0,openedAt=0,reentering=false;
  function rebase(syncMain){
   if(!entry)painted=seam+clamp(io.mainFrame(),0,span);
   target=origin=logical=axis(painted);
   if(entry)ride.sample(painted,true);
   else if(syncMain)io.main((painted-seam)/span);
   lastEntryAt=reverseZeroAt=firstPoll=0;mainLead=false;pending=false;
  }
  function hold(syncMain=false){rebase(syncMain);dir=0}
  function packet(n,now){
   if(!n)return false;
   if((!entry&&target>=end-1e-6&&n>0)||(entry&&target<=1e-6&&n<0))return pending;
   // An early outward ride can begin at any visible native frame. Full
   // outbound and return legs between endpoints always take twelve detents.
   if((!entry&&io.mainFrame()===span)||(entry&&painted===0))gain=fullGain;
   const sign=Math.sign(n);
   // Cancel speculative seeks from the old direction. Determine position
   // from the actually presented surface, not a future wheel destination.
   if(dir&&dir!==sign)rebase(true);
   dir=sign;origin=logical;target=clamp(target+n*gain,0,end);
   packed=Math.abs(n)>=1.85;packetMs=82+18*clamp(Math.abs(n)-1,0,3);
   last=now;pending=true;return true;
  }
  function step(now){
   if(!pending){if(entry)ride.refine();return}
   // Finite subframes, not a spring or a playback loop. A single detent uses
   // 82 ms; devices batching up to four detents give them up to 136 ms.
   const t=clamp((now-last)/packetMs,0,1);logical=origin+(target-origin)*(1-(1-t)**1.22);
   const goal=Math.round(pose(logical));let n=goal;
   const wantsMain=goal>=seam&&target>=seam&&dir>0,
    wantsEntry=goal<=seam&&target<=seam&&dir<0;
   if(entry){
    if(openedAt&&now-openedAt<13)return;
    if(prime&&Math.abs(n-painted)>3)n=painted+3*Math.sign(n-painted);
    else if(n>=seam&&painted<seam-8)n=seam-3;
    if(packed&&now-last<200)n=clamp(n,painted-12,painted+12);
    // Play the last arriving samples in reverse as well: the first
    // negative impulse must not take 108 directly to e.g. 72 at the splice.
    if(reentering&&n<painted&&now-last<205){
     const cap=painted>=seam-2?3:painted>=seam-8?6:12;
     n=Math.max(n,painted-cap);
    }
    n=clamp(n,0,seam);const old=painted;
    painted=ride.sample(n,t===1&&!prime);
    if(painted!==old)prime=false;
    if(painted<seam-20)reentering=false;
    if(painted===seam&&wantsMain){
     if(!lastEntryAt)lastEntryAt=now;
     if((io.steelReady()||now-lastEntryAt>650)&&now-lastEntryAt>=12){
      // Reveal the main texture at zero for a real presentation before moving it.
      ride.close();entry=false;zeroAt=now;painted=seam;reverseZeroAt=openedAt=firstPoll=0;mainLead=true;
     }
    }else lastEntryAt=0;
   }else{
    if(now-zeroAt<14)return;
    if(wantsEntry&&now-last>(packed?315:245)){
     // If the seam/entry media was unavailable for this entire impulse,
     // pin the actual visible main frame. A late network response must not
     // start the return after the visitor has taken their hand off the wheel.
     const seen=clamp(io.mainFrame(),0,span);io.main(seen/span);
     painted=seam+seen;logical=origin=axis(painted);pending=false;return;
    }
    let main=clamp(goal-seam,0,span);
    if(mainLead&&main>0&&dir>0){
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
    if(now-last<205&&(packed||seen<26||(wantsEntry&&seen<40))){
     const cap=seen<4?4:seen<14?7:13;main=clamp(main,seen-cap,seen+cap);
    }
    io.main(main/span);painted=seam+main;
    if(!wantsEntry)reverseZeroAt=0;
    else if(seen===0&&io.steelReady()){
     if(!reverseZeroAt)reverseZeroAt=now;
     if(now-reverseZeroAt>=13&&ride.open()){
      // Last visible main pose is zero; the newly exposed entry pose is its
      // registered frame 108. Never play() or show the empty opening plate.
      entry=true;painted=seam;openedAt=now;lastEntryAt=reverseZeroAt=0;reentering=prime=true;
     }
    }else reverseZeroAt=0;
   }
   if(t===1&&painted===Math.round(pose(target))&&!(entry&&wantsMain)&&!(!entry&&wantsEntry))pending=false;
  }
  return {packet,step,hold,get active(){return pending},get entry(){return entry},get target(){return target},get end(){return end}};
 };
})();
