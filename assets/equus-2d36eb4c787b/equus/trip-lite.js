/* A short-lived motion proxy, never the final retained texture. Exactly the
   original entry samples, followed by the original transformation
   samples: no resampling, frame thinning, or changes of projection. */
(() => {
 'use strict';
 window.EquusTripLite=function(src,wake=()=>{}){
  let dead=false,reader=null,url=null,want=0,settle,decodable=false,live=false;
  // Keep a tiny splice working set while the original opening begins. Without
  // this, one coalesced 4-detent packet can pay several serial decoder seeks
  // exactly at the steel pose. No extra requests; discard after crossing it.
  const cut=window.EquusEntryIndex.packets.length,count=cut+(window.EquusIndex?.packets?.length||163);
  const pins=new Map(),prime=[cut-4,cut-1,cut,cut+1,cut+5];
  function releasePins(){prime.length=0;for(const c of pins.values())c.width=c.height=1;pins.clear()}
  function warm(){
   if(dead||live||!reader||!prime.length)return;
   const id=prime[0],v=reader.get(id);if(!v)return;
   const c=document.createElement('canvas');c.width=ix.w;c.height=ix.h;
   try{c.getContext('2d',{alpha:false}).drawImage(v.img,0,0);pins.set(id,c)}catch{}
   prime.shift();if(prime.length)queueMicrotask(warm);
  }
  const abort=new AbortController(),ready=new Promise(resolve=>{settle=resolve});
  const ix={w:1920,h:1080,fps:window.EquusEntryIndex.fps};
  function dispose(){
   abort.abort();reader?.destroy();reader=null;
   releasePins();
   if(url){URL.revokeObjectURL(url);url=null}
  }
  function fail(){if(dead)return;dead=true;dispose();settle(false);wake()}
  (async()=>{
   try{
    const r=await fetch(src,{signal:abort.signal,priority:'high'});if(!r.ok)throw Error('Proxy '+r.status);
    const blob=await r.blob();if(dead)return;
    if(!blob.size)throw Error('Empty motion proxy');
    url=URL.createObjectURL(blob);
    const v=document.createElement('video');
    // Paused private decoder. Using a Blob gives identical seek semantics on
    // CDNs, local HTTP/1.0 servers and within the self-contained HTML bundle.
    reader=window.EquusFrameReaders.native(v,url,ix,()=>{
     if(dead)return;
     if(!decodable){decodable=true;settle(true)}
     if(!live)queueMicrotask(warm);
     wake();
    },fail);
    reader.get(want);
   }catch(e){if(!dead)fail()}
  })();
  return {count,fps:ix.fps,ready,releasePins,
   get(n){
    if(dead||!Number.isFinite(n))return null;
    live=true;want=Math.max(0,Math.min(count-1,Math.round(n)));
    if(pins.has(want))return {id:want,img:pins.get(want)};
    return reader?.get(want)||null;
   },
   destroy(){if(!dead){dead=true;dispose();settle(false)}}
  };
 };
})();
