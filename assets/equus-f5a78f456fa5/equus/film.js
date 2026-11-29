/* Equus: an addressable film, not a two-image dissolve. No playback clock ever
   selects a pose. Each keyframe is independently decodable in either direction. */
(() => {
'use strict';
const limit=(v,l,h)=>Math.max(l,Math.min(h,v));
function nativeFrames(el,src,ix,wake,bail){
 let dead=false, busy=false, want=0, at=-1, held=null, goal=-1;
 el.muted=true;el.playsInline=true;el.preload='auto';
 function pump(){
  if(dead||busy||el.readyState<2||at===want)return;
  busy=true;goal=want;
  const t=Math.min(el.duration-.01,(goal+.2)/ix.fps);
  if(Math.abs(el.currentTime-t)<.0001)capture();else el.currentTime=t;
 }
 async function capture(){
  if(dead||!busy)return;
  const id=goal;
  try{
   let frame;if(typeof createImageBitmap==='function')frame=await createImageBitmap(el);
   else{frame=document.createElement('canvas');frame.width=ix.w;frame.height=ix.h;frame.getContext('2d').drawImage(el,0,0)}
   if(dead){frame.close?.();return}
   held?.close?.();held=frame;at=id;
  }catch{bail('Native frame unavailable');return}
  busy=false;wake();pump();
 }
 const failure=()=>bail('Film could not load');
 el.addEventListener('loadeddata',pump);el.addEventListener('seeked',capture);el.addEventListener('error',failure);
 el.src=src;el.load();
 return {get(n){want=n;pump();return held&&at===n?{img:held,id:at}:null},destroy(){
  dead=true;el.removeEventListener('loadeddata',pump);el.removeEventListener('seeked',capture);el.removeEventListener('error',failure);
  el.removeAttribute('src');el.load();held?.close?.();held=null;
 }};
}
function codedFrames(src,ix,wake,bail){
 let dead=false,want=0,dir=1,ready=0;
 const chunks=new Uint8Array(ix.bytes),cache=new Map(),waiting=new Set(),abort=new AbortController();
 // On a cold connection a user may be several megabytes ahead of the stream.
 // Fetch just the addressed independent frame, never a second whole movie.
 const extra=new Uint8Array(ix.packets.length);
 let rangeOK=!/^(?:data|blob):/i.test(src)&&/^https?:$/.test(new URL(src,document.baseURI).protocol),flight=null,timer=0,nextTry=0;
 function needsRange(){
  if(dead||!rangeOK||want===0||extra[want]||cache.has(want)||waiting.has(want))return false;
  const [off,len]=ix.packets[want];return off+len-ready>512*1024;
 }
 function queueRange(){
  if(flight||timer||!needsRange())return;
  timer=setTimeout(requestRange,Math.max(32,nextTry-performance.now()));
 }
 async function requestRange(){
  timer=0;if(flight||!needsRange())return;
  const frame=want,[off,len]=ix.packets[frame],end=off+len-1,ac=new AbortController();flight=ac;
  const timeout=setTimeout(()=>ac.abort(),3000);
  try{
   const r=await fetch(src,{headers:{Range:'bytes='+off+'-'+end},priority:'high',cache:'no-store',signal:ac.signal});
   if(r.status!==206||r.headers.get('Content-Range')!=='bytes '+off+'-'+end+'/'+ix.bytes){
    // Unsupported origin/proxy: cancel the duplicate response before consuming it.
    rangeOK=false;ac.abort();return;
   }
   const bytes=new Uint8Array(await r.arrayBuffer());
   if(bytes.length===len&&!dead){chunks.set(bytes,off);extra[frame]=1;pump();wake()}
   else if(!dead)rangeOK=false;
  }catch{if(!dead)nextTry=performance.now()+1500}
  finally{clearTimeout(timeout);flight=null;queueRange()}
 }
 const decoder=new VideoDecoder({output(frame){
  const n=Math.round(frame.timestamp*ix.fps/1e6);
  if(dead){frame.close();return}
  waiting.delete(n);cache.get(n)?.close();cache.set(n,frame);
  // Keep predicted forward/reverse wheel samples as well as fine-trackpad neighbours.
  // A fixed size below this complete working set could continually decode/evict.
  if(cache.size>9){const working=new Set(plan());const order=[...cache.keys()].sort((a,b)=>Number(working.has(a))-Number(working.has(b))||Math.abs(b-want)-Math.abs(a-want));cache.get(order[0]).close();cache.delete(order[0])}
  wake();pump();
 },error:e=>{if(!dead)bail(e)}});
 decoder.configure({codec:ix.codec,description:Uint8Array.from(atob(ix.config),c=>c.charCodeAt(0)),codedWidth:ix.w,codedHeight:ix.h,optimizeForLatency:true});
 function plan(){return [want,want+dir*14,want+dir*13,want+dir,want-dir,want-dir*14,want-dir*13,want+dir*2,want-dir*2]}
 function pump(){
  if(dead)return;
  try{for(const n of plan()){
   // Leave room for input: a requested sample jumps ahead of speculative work.
   if(waiting.size>=(n===want?4:2)||n<0||n>=ix.packets.length||cache.has(n)||waiting.has(n))continue;
   const [off,len]=ix.packets[n];if(ready<off+len&&!extra[n])continue;
   waiting.add(n);decoder.decode(new EncodedVideoChunk({type:'key',timestamp:Math.round(n*1e6/ix.fps),duration:Math.round(1e6/ix.fps),data:chunks.subarray(off,off+len)}));
  }}catch(err){if(!dead)bail(err)}
 }
 (async()=>{try{
  const r=await fetch(src,{signal:abort.signal});if(!r.ok)throw Error('Film '+r.status);
  if(r.body){const reader=r.body.getReader();while(!dead){const {done,value}=await reader.read();if(done)break;chunks.set(value,ready);ready+=value.length;pump()}}
  else {const bytes=new Uint8Array(await r.arrayBuffer());chunks.set(bytes);ready=bytes.length;pump()}
  if(!dead&&ready!==ix.bytes)throw Error('Incomplete film');
 }catch(err){if(!dead)bail(err)}})();
 return {get(n){if(n!==want)dir=Math.sign(n-want);want=n;pump();queueRange();
  // Never walk intermediate cached poses after the wheel has stopped. If the
  // requested sample isn't ready, keep the last texture and swap once only.
  return cache.has(n)?{img:cache.get(n),id:n}:null},destroy(){dead=true;clearTimeout(timer);flight?.abort();abort.abort();try{decoder.close()}catch{}for(const f of cache.values())f.close();cache.clear()}};
}
const VS='attribute vec2 pos; varying vec2 uv; void main(){uv=vec2(pos.x+1.,1.-pos.y)*.5;gl_Position=vec4(pos,0.,1.);}';
const FS='precision highp float; varying vec2 uv; uniform sampler2D film; uniform vec4 rect; uniform float clock,phase; '+
'float hot(vec3 c){return smoothstep(.26,.65,c.g)*smoothstep(.15,.48,c.r-c.b)*smoothstep(.53,.9,c.r);} '+
'void main(){vec2 q=uv*rect.xy+rect.zw;vec2 u=vec2(clamp(abs(q.x),0.,1.),clamp(q.y,0.,1.));vec3 col=texture2D(film,u).rgb;'+
'if(q.y<0.){float a=smoothstep(.0,.13,-q.y);vec3 sky=texture2D(film,vec2(.25+.09*uv.x,.018)).rgb;col=mix(col,sky,a)*max(.55,1.+q.y*.35);}'+
'else if(q.y>1.){float d=q.y-1.;vec2 rock=vec2(u.x,1.-min(.08,d*.34));col=mix(col,texture2D(film,rock).rgb,smoothstep(0.,.06,d))*max(.33,1.-d*1.6);}'+
'else if(q.x>.38 && q.y<.78){'+
'float mane=smoothstep(.47,.59,q.x)*(1.-smoothstep(.29,.48,q.y));float tail=smoothstep(.71,.85,q.x)*(1.-smoothstep(.66,.77,q.y));float zone=max(mane,tail)*(.30+.70*smoothstep(.015,.28,phase));'+
'float torso=(1.-smoothstep(.74,1.,length((q-vec2(.603,.414))/vec2(.18,.20))));float ember=hot(col)*torso;col+=vec3(.079,.065,.023)*ember*sin(q.x*65.+q.y*45.-clock*3.7)*(.2+.8*smoothstep(0.,.3,phase));'+
'if(zone>.001){float t=clock;float w=sin(32.*q.x-2.8*t+sin(19.*q.y+t))+.43*sin(67.*q.x-5.2*t+q.y*19.);'+
'vec2 d=vec2(.0014*sin(19.*q.y-2.1*t+q.x*16.),.005*w)*zone;vec3 flow=texture2D(film,clamp(u+d,vec2(0.),vec2(1.))).rgb;'+
'float mask=zone*max(hot(col),hot(flow));col=mix(col,flow,mask);col+=vec3(.068,.051,.017)*mask*(.57*sin(q.x*48.-t*4.4)+.43*sin(q.y*42.+q.x*23.-t*2.6));}}'+
'gl_FragColor=vec4(col,1.);}';
function framing(w,h,ix){
 const r=w/h,ar=ix.w/ix.h;
 if(r<=1){const sx=Math.max(.68,r*.87),sy=sx*ar/r;
  return [sx,sy,(1-sx)*.995,.48-sy*.535]}
 const sx=Math.max(.66,r/ar),sy=sx*ar/r;return [sx,sy,(1-sx)*.99,(1-sy)*.49];
}
// The native entry film and the addressable scroll film share one camera.
window.EquusFraming=framing;
window.EquusFrameReaders=Object.freeze({coded:codedFrames,native:nativeFrames});
function painterGL(canvas,ix){
 const gl=canvas.getContext('webgl',{alpha:false,depth:false,stencil:false,antialias:false,powerPreference:'low-power'});
 if(!gl)return null;
 const shaders=[VS,FS].map((src,i)=>{const s=gl.createShader(i?gl.FRAGMENT_SHADER:gl.VERTEX_SHADER);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s});
 const pr=gl.createProgram();shaders.forEach(s=>gl.attachShader(pr,s));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
 gl.useProgram(pr);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(pr,'pos');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
 const u=Object.fromEntries(['rect','clock','phase'].map(s=>[s,gl.getUniformLocation(pr,s)]));
 return {engine:'sequence-webgl',paint(frame,changed,rect,time,p,w,h){
  if(gl.isContextLost())throw Error('WebGL context lost');
  if(changed)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frame);
  gl.viewport(0,0,w,h);gl.uniform4fv(u.rect,rect);gl.uniform1f(u.clock,time);gl.uniform1f(u.phase,p);
  gl.drawArrays(gl.TRIANGLES,0,3);
 },destroy(){gl.deleteTexture(tex);gl.deleteBuffer(buf);gl.deleteProgram(pr);shaders.forEach(s=>gl.deleteShader(s))}};
}
function painter2D(canvas,ix){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas unavailable');
 const base=document.createElement('canvas'),b=base.getContext('2d',{alpha:false});
 const mask=document.createElement('canvas');mask.width=480;mask.height=Math.round(480*ix.h/ix.w);const m=mask.getContext('2d',{willReadFrequently:true});
 return {engine:'sequence-2d',paint(frame,changed,rect,time,p,w,h){
  if(changed){base.width=ix.w;base.height=ix.h;b.drawImage(frame,0,0,ix.w,ix.h);
   m.drawImage(base,0,0,mask.width,mask.height);
   const im=m.getImageData(0,0,mask.width,mask.height),d=im.data;
   for(let y=0,k=0;y<mask.height;y++)for(let x=0;x<mask.width;x++,k+=4){
    const u=x/mask.width,v=y/mask.height;const area=(u>.51&&v<.38)||(u>.80&&v>.22&&v<.72)||(u>.48&&u<.755&&v>.26&&v<.51);
    d[k+3]=area?Math.round(255*limit((d[k+1]-72)/100,0,1)*limit((d[k]-d[k+2]-45)/80,0,1)*limit((d[k]-140)/75,0,1)):0;
   }m.putImageData(im,0,0);
  }
  const [sx,sy,ox,oy]=rect,W=w/sx,H=h/sy,X=-ox*W,Y=-oy*H;
  ctx.fillStyle='#350506';ctx.fillRect(0,0,w,h);ctx.drawImage(base,0,0,base.width,1,X,0,W,Math.max(0,Y));ctx.drawImage(base,0,base.height-2,base.width,2,X,Y+H,W,Math.max(0,h-Y-H));ctx.drawImage(base,X,Y,W,H);
  {for(let row=0;row<mask.height*.75;row+=3){const dy=Math.sin(row*.13+time*3)*H*.0024;ctx.globalAlpha=.35+.18*Math.sin(row*.14-time*4);ctx.drawImage(mask,0,row,mask.width,3,X,Y+row/mask.height*H+dy,W,3/mask.height*H)}}ctx.globalAlpha=1;
 },destroy(){base.width=mask.width=1}};
}
window.EquusFilm=function(canvas,video,wake,fail){
 // Size is not a proxy for bandwidth: a high-density phone also gets native
 // Full HD. Only explicit browser Data Saver opts into the 720p alternative.
 const small=!!window.EquusSmallIndex&&!!video.dataset.liteSrc&&navigator.connection?.saveData===true;
 const ix=small?window.EquusSmallIndex:window.EquusIndex;if(!ix||!video.dataset.src)throw Error('Film index unavailable');
 const src=small?video.dataset.liteSrc:video.dataset.src,stage=canvas.closest('.stage'),count=ix.packets.length;let painter;
 stage.dataset.source=ix.w+'x'+ix.h;
 try{painter=painterGL(canvas,ix)}catch(e){console.warn('Equus film: WebGL not available.',String(e))}
 if(!painter){const next=canvas.cloneNode(false);canvas.replaceWith(next);canvas=next;painter=painter2D(canvas,ix)}
 let dead=false,reader=null,shown=-1,lastW=0,lastH=0,lastTime=-1,wasProxy=false,flight=-1,prevWant=-1,moved=0;
 function native(){if(dead)return;reader?.destroy();reader=nativeFrames(video,src,ix,wake,e=>{if(!dead)fail(e)});stage.dataset.decode='native'}
 try{if(!window.VideoDecoder||!window.EncodedVideoChunk)native();else {reader=codedFrames(src,ix,wake,native);stage.dataset.decode='indexed-avc'}}catch{native()}
 return {engine:painter.engine,count,draw({p,time,still}){
  if(dead)return false;
  const wanted=Math.round(limit(p,0,1)*(count-1)),hd=reader.get(wanted,shown),now=performance.now();
  let v=hd,isProxy=false;
  if(wanted!==prevWant){prevWant=wanted;moved=now}
  if(!v&&wanted!==shown&&window.EquusTripSource){
   // Finish an intermediate decode only if it still lies on the current
   // path. At rest, address ONLY the selected pose, never replay old seeks.
   if(flight<0||now-moved>48||(flight-shown)*(wanted-shown)<=0||Math.abs(flight-shown)>Math.abs(wanted-shown))flight=wanted;
   const proxy=window.EquusTripSource.get(109+flight);
   if(proxy){v={id:flight,img:proxy.img};isProxy=true;flight=-1}
  }else flight=-1;
  const changed=!!v&&(v.id!==shown||wasProxy!==isProxy);
  if(!v&&shown===-1)return false;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(w<1||h<1)return false;
  // Full-panel resolution up to UHD rather than the old 2.4 MP ceiling.
  // Beyond the master this improves the live flame pass, not source detail.
  const budget=painter.engine==='sequence-webgl'?3840*2160:1920*1080;
  const ratio=Math.min(devicePixelRatio||1,4096/Math.max(w,h),Math.sqrt(budget/(w*h))),dw=Math.max(1,Math.round(w*ratio)),dh=Math.max(1,Math.round(h*ratio));
  if(!changed&&lastW===dw&&lastH===dh&&Math.abs(lastTime-time)<1/32)return true;
  if(canvas.width!==dw||canvas.height!==dh){canvas.width=dw;canvas.height=dh}
  const id=changed?v.id:shown;
  const rect=framing(w,h,ix);
  if(w<=h&&(lastW!==dw||lastH!==dh)){for(const [key,q] of Object.entries({sky0:-.09,sky1:.035,rock0:.895,rock1:1.005}))stage.style.setProperty('--'+key,((q-rect[3])/rect[1]*100).toFixed(2)+'%')}
  painter.paint(v?.img,changed,rect,time,id/(count-1),dw,dh);
  lastW=dw;lastH=dh;lastTime=time;shown=id;stage.dataset.frame=id;
  if(changed){wasProxy=isProxy;stage.dataset.detail=isProxy?'motion':'master'}
  return true;
 },destroy(){dead=true;reader?.destroy();painter.destroy()}};
};
})();
