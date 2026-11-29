/* Random-access twin of the 24 fps native opening. Nothing is requested until
   constructed. A seek never touches the visible, already playing entry video. */
(() => {
 'use strict';
 window.EquusEntrySamples=function(src,wake,fail=()=>{}){
  const ix=window.EquusEntryIndex,readers=window.EquusFrameReaders;
  if(!src||!ix?.packets?.length||!readers)throw Error('Entry frame index unavailable');
  let dead=false,mode='starting',reader=null,blobURL=null,request=null,want=0;
  const signal=()=>{if(!dead)wake()};
  function dispose(){
   reader?.destroy();reader=null;request?.abort();request=null;
   if(blobURL){URL.revokeObjectURL(blobURL);blobURL=null}
  }
  function unavailable(e){if(dead)return;mode='failed';dispose();fail(e)}
  async function native(){
   if(dead||mode==='native'||mode==='loading-native'||mode==='failed')return;
   mode='loading-native';dispose();
   try{
    // A complete blob is seekable even on servers lacking HTTP Range. Never
    // silently substitute frame zero if the browser clamps a native seek.
    request=new AbortController();
    const res=await fetch(src,{signal:request.signal});if(!res.ok)throw Error('Entry sample track '+res.status);
    const blob=await res.blob();if(dead)return;
    if(blob.size!==ix.bytes)throw Error('Incomplete entry sample track');
    request=null;blobURL=URL.createObjectURL(blob);
    const video=document.createElement('video');mode='native';
    reader=readers.native(video,blobURL,ix,signal,unavailable);reader.get(want);signal();
   }catch(err){if(!dead)unavailable(err)}
  }
  if(window.VideoDecoder&&window.EncodedVideoChunk){
   try{mode='coded';reader=readers.coded(src,ix,signal,native)}
   catch{native()}
  }else native();
  return {count:ix.packets.length,fps:ix.fps,
   get(n){
    if(dead||!Number.isFinite(n))return null;
    want=Math.min(ix.packets.length-1,Math.max(0,Math.round(n)));
    return reader?.get(want)||null;
   },
   destroy(){if(!dead){dead=true;dispose()}}
  };
 };
})();
