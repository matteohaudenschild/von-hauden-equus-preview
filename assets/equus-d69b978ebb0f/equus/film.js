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
// Artist-marked poll (behind the ears) and withers in the original 960x540
// reference. Grounded study starts at old sample 24; its timing stays physical.
const marks=[[24,426,73,605,159],[32,411,78,604,158],[40,402,84,598,159],
 [48,426,64,594,155],[56,447,40,591,148],[64,445,41,591,150],[72,450,38,588,146],
 [80,450,40,594,149],[88,447,44,599,150],[96,453,43,606,154],[104,470,53,612,159],
 [112,506,62,614,166],[162,505,62,613,167]];
const ramp=(a,b,x)=>{const t=limit((x-a)/(b-a),0,1);return t*t*(3-2*t)};
function landmark(p){
 const frame=24+p*138;let i=1;while(i<marks.length-1&&frame>marks[i][0])i++;
 const a=marks[i-1],b=marks[i],k=limit((frame-a[0])/(b[0]-a[0]),0,1);
 return a.map((v,n)=>v+k*(b[n]-v));
}
function living(p,t,life,map,crest){
 // Blend the tracked poll/withers of the *actual* pair of registered poses,
 // not the time of a hoof cycle which was deliberately removed in the edit.
 const a=landmark(map?map[0]/162:p),b=map?landmark(map[1]/162):a,k=map?map[2]:0;
 const v=n=>crest?crest[n-1]:a[n]+k*(b[n]-a[n]),ax=v(1)/960,ay=v(2)/540;
 if(map)p=(map[0]+k*(map[1]-map[0]))/162;
 const u=(.68+.075*ramp(.1,.6,p))*448/960,vx=((v(3)/960-ax)-.24107*u)/.57692,vy=(v(4)/540-ay)/.57692;
 const breath=(Math.sin(t*1.33)+.18*Math.sin(t*2.66+.32))*.85*life,
  nod=(.72*Math.sin(t*.89+.35)+.28*Math.sin(t*1.61+1.18))*life, drift=Math.sin(t*.69+.04)*life;
 return {chart:[ax-.03348*u-.32967*vx,ay-.32967*vy,u,vx],vy,ax,ay,
  body:[breath,nod,drift],gain:life*(1-ramp(.39,.69,p))*.91,cell:(t*19)%48};
}
const FS=`precision highp float;
 varying vec2 uv;uniform sampler2D film,firelight;uniform vec4 rect,chart;
 uniform vec3 body;uniform vec2 poll;uniform float clock,phase,vh,cell,flame;
 float hot(vec3 c){return smoothstep(.23,.59,c.g)*smoothstep(.17,.47,c.r-c.b)*smoothstep(.53,.9,c.r);}
 float hill(vec2 d){return 1.-smoothstep(.35,1.,dot(d,d));}
 vec3 atlas(vec2 st,float i){vec2 tile=vec2(mod(i,6.),floor(i/6.));return texture2D(firelight,(tile+clamp(st,vec2(.002),vec2(.998)))/vec2(6.,8.)).rgb;}
 void main(){
  vec2 q=uv*rect.xy+rect.zw;
  // Source-space inverse deformation: a small thoracic expansion and a
  // separately phased head nod. Absolute zero displacement at hooves and terrain.
  float chest=hill((q-vec2(.602,.397))/vec2(.168,.238));
  float head=hill((q-(poll+vec2(-.006,.083)))/vec2(.123,.227));
  q-=vec2(body.x*(q.x-.625)*.021*chest+.00155*body.z*head,
          -.0039*body.x*chest+.0048*body.y*head);
  vec2 u=vec2(clamp(abs(q.x),0.,1.),clamp(q.y,0.,1.));vec3 col=texture2D(film,u).rgb;
  if(q.y<0.){float a=smoothstep(.0,.13,-q.y);vec3 sky=texture2D(film,vec2(.25+.09*uv.x,.018)).rgb;col=mix(col,sky,a)*max(.55,1.+q.y*.35);}
  else if(q.y>1.){float d=q.y-1.;vec2 rock=vec2(u.x,1.-min(.08,d*.34));col=mix(col,texture2D(film,rock).rgb,smoothstep(0.,.06,d))*max(.33,1.-d*1.6);}
  else if(q.x>.35 && q.y<.78){
   float mane=smoothstep(.45,.59,q.x)*(1.-smoothstep(.29,.46,q.y));float tail=smoothstep(.71,.85,q.x)*(1.-smoothstep(.66,.77,q.y));float zone=max(mane,tail)*(.30+.70*smoothstep(.015,.28,phase));
   float torso=hill((q-vec2(.603,.414))/vec2(.18,.20));float ember=hot(col)*torso;
   col+=vec3(.079,.065,.023)*ember*sin(q.x*65.+q.y*45.-clock*3.7)*(.2+.8*smoothstep(0.,.3,phase));
   if(zone>.001){float t=clock;float w=sin(31.*q.x-2.35*t+sin(17.*q.y+t))+.48*sin(62.*q.x-3.8*t+q.y*23.);
    vec2 d=vec2(.0035*sin(21.*q.y-2.15*t+q.x*16.),.009*w)*zone;
    vec3 flow=texture2D(film,clamp(u+d,vec2(0.),vec2(1.))).rgb;
    float mask=zone*max(hot(col),hot(flow));col=mix(col,flow,mask);
    col+=vec3(.078,.060,.021)*mask*(.57*sin(q.x*48.-t*4.4)+.43*sin(q.y*42.+q.x*23.-t*2.6));
   }
   if(flame>.001){float y=(q.y-chart.y)/vh;vec2 st=vec2((q.x-chart.x-y*chart.w)/chart.z,y);
    if(min(st.x,st.y)>0.&&max(st.x,st.y)<1.){
     float i=floor(cell);vec3 e=mix(atlas(st,i),atlas(st,mod(i+1.,48.)),fract(cell));col+=(1.-col)*e*flame;
    }
   }
  }
  gl_FragColor=vec4(col,1.);
 }`;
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
 const emission=gl.createTexture(),atlas=document.getElementById('mane-emission');let uploaded=false;
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,emission);
 for(const [k,val] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,val);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0]));
 gl.uniform1i(gl.getUniformLocation(pr,'firelight'),1);gl.activeTexture(gl.TEXTURE0);
 const u=Object.fromEntries(['rect','clock','phase','chart','body','poll','vh','cell','flame'].map(s=>[s,gl.getUniformLocation(pr,s)]));
 return {engine:'sequence-webgl',paint(frame,changed,rect,time,p,w,h,fx){
  if(gl.isContextLost())throw Error('WebGL context lost');
  if(!uploaded&&atlas?.complete&&atlas.naturalWidth){
   let plate=atlas;const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
   if(atlas.naturalWidth>max||atlas.naturalHeight>max){
    const a=document.createElement('canvas'),k=Math.min(max/atlas.naturalWidth,max/atlas.naturalHeight);
    a.width=Math.floor(atlas.naturalWidth*k);a.height=Math.floor(atlas.naturalHeight*k);
    a.getContext('2d').drawImage(atlas,0,0,a.width,a.height);plate=a;
   }
   gl.activeTexture(gl.TEXTURE1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,plate);gl.activeTexture(gl.TEXTURE0);uploaded=true;
  }
  if(changed)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,frame);
  gl.viewport(0,0,w,h);gl.uniform4fv(u.rect,rect);gl.uniform1f(u.clock,time);gl.uniform1f(u.phase,p);
  gl.uniform4fv(u.chart,fx.chart);gl.uniform3fv(u.body,fx.body);gl.uniform2f(u.poll,fx.ax,fx.ay);gl.uniform1f(u.vh,fx.vy);
  gl.uniform1f(u.cell,fx.cell);gl.uniform1f(u.flame,fx.gain);
  gl.drawArrays(gl.TRIANGLES,0,3);
 },destroy(){gl.deleteTexture(tex);gl.deleteTexture(emission);gl.deleteBuffer(buf);gl.deleteProgram(pr);shaders.forEach(s=>gl.deleteShader(s))}};
}
function painter2D(canvas,ix){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas unavailable');
 const base=document.createElement('canvas'),b=base.getContext('2d',{alpha:false});
 const mask=document.createElement('canvas');mask.width=480;mask.height=Math.round(480*ix.h/ix.w);const m=mask.getContext('2d',{willReadFrequently:true});
 const atlas=document.getElementById('mane-emission'),mix=document.createElement('canvas');mix.width=640;mix.height=260;
 const f=mix.getContext('2d',{alpha:false});let last=-1;
 const hill=(x,y)=>1-ramp(.35,1,x*x+y*y);
 return {engine:'sequence-2d',paint(frame,changed,rect,time,p,w,h,fx){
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
  // Portable compositor: warp only the head and ribcage. Keep the land and
  // legs outside the mesh; draw straight from the master, never a thumbnail.
  const [breath,nod,drift]=fx.body,cols=23,rows=22,uw=.54/cols,vh=.65/rows;
  if(Math.abs(breath)+Math.abs(nod)+Math.abs(drift)>.001){
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const u=.26+i*uw,v=j*vh,x=u+.5*uw,y=v+.5*vh,
     chest=hill((x-.602)/.168,(y-.397)/.238),head=hill((x-fx.ax+.006)/.123,(y-fx.ay-.083)/.227),
     dx=breath*(x-.625)*.021*chest+.00155*drift*head,dy=-.0039*breath*chest+.0048*nod*head;
    if((Math.abs(dx)*W+Math.abs(dy)*H)<.13)continue;
    // Whole destination pixels prevent light seams where the patches meet.
    const l=Math.round(X+u*W),r=Math.round(X+(u+uw)*W),a=Math.round(Y+v*H),z=Math.round(Y+(v+vh)*H);
    ctx.drawImage(base,((l-X)/W-dx)*base.width,((a-Y)/H-dy)*base.height,(r-l)/W*base.width,(z-a)/H*base.height,l,a,r-l,z-a);
   }
  }
  {for(let row=0;row<mask.height*.75;row+=3){const dy=Math.sin(row*.13+time*3)*H*.0024;ctx.globalAlpha=.35+.18*Math.sin(row*.14-time*4);ctx.drawImage(mask,0,row,mask.width,3,X,Y+row/mask.height*H+dy,W,3/mask.height*H)}}ctx.globalAlpha=1;
  if(fx.gain>.001&&atlas?.complete&&atlas.naturalWidth){
   const i=Math.floor(fx.cell),k=(i+1)%48,paste=n=>f.drawImage(atlas,n%6*640,Math.floor(n/6)*260,640,260,0,0,640,260);
   if(fx.cell!==last){f.globalAlpha=1;paste(i);f.globalAlpha=fx.cell-i;paste(k);last=fx.cell}
   const [x,y,ux,vx]=fx.chart;ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=fx.gain;
   // Main roots move with the poll, secondary roots converge on the withers.
   ctx.transform(ux*W,0,vx*W,fx.vy*H,X+(x+.00155*drift)*W,Y+(y+.0048*nod)*H);
   ctx.drawImage(mix,0,0,1,1);ctx.restore();
  }
 },destroy(){base.width=mask.width=mix.width=1}};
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
 let wasEntry=true,settledAt=performance.now(),lastLife=-1,lastPaint=0,travelDir=0;
 const atlas=document.getElementById('mane-emission'),refresh=()=>{lastTime=-1;wake()};
 atlas?.addEventListener('load',refresh);
 function native(){if(dead)return;reader?.destroy();reader=nativeFrames(video,src,ix,wake,e=>{if(!dead)fail(e)});stage.dataset.decode='native'}
 try{if(!window.VideoDecoder||!window.EncodedVideoChunk)native();else {reader=codedFrames(src,ix,wake,native);stage.dataset.decode='indexed-avc'}}catch{native()}
 return {engine:painter.engine,count,draw({p,time,still}){
  if(dead)return false;
  const wanted=Math.round(limit(p,0,1)*(count-1)),hd=reader.get(wanted,shown),now=performance.now();
  let v=hd,isProxy=false;
  const entry=!!document.documentElement.dataset.entry;
  if(wanted!==prevWant||entry||wasEntry)settledAt=now;
  wasEntry=entry;if(wanted!==prevWant){travelDir=Math.sign(wanted-prevWant);prevWant=wanted;moved=now}
  if(!v&&wanted!==shown&&window.EquusTripSource){
   // Finish an intermediate decode only if it still lies on the current
   // path. At rest, address ONLY the selected pose, never replay old seeks.
   if(flight<0||now-moved>48||(flight-shown)*(wanted-shown)<=0||Math.abs(flight-shown)>Math.abs(wanted-shown))flight=wanted;
   const proxy=window.EquusTripSource.get(window.EquusEntryIndex.packets.length+flight);
   if(proxy){v={id:flight,img:proxy.img};isProxy=true;flight=-1}
  }else flight=-1;
  const changed=!!v&&(v.id!==shown||wasProxy!==isProxy);
  if(!v&&shown===-1)return false;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(w<1||h<1)return false;
  // Full-panel resolution up to UHD rather than the old 2.4 MP ceiling.
  // Beyond the master this improves the live flame pass, not source detail.
  const budget=painter.engine==='sequence-webgl'?3840*2160:1920*1080;
  const ratio=Math.min(devicePixelRatio||1,4096/Math.max(w,h),Math.sqrt(budget/(w*h))),dw=Math.max(1,Math.round(w*ratio)),dh=Math.max(1,Math.round(h*ratio));
  const id=changed?v.id:shown,progress=id/(count-1);
  // A practical ember is baked into the entry. Raise emission, not the pose,
  // when it comes to rest. On rewind it naturally falls back into that ember.
  // Carry the fully kindled crest into the transformation on the first wheel
  // event. Never let an address change alone extinguish or flash a lit mane.
  const target=Math.max(ramp(.008,.105,progress),ramp(.04,.86,(now-settledAt)/1000),travelDir>0&&lastLife>.985?1:0);
  const step=.0028*Math.min(100,now-lastPaint);
  const life=entry?0:still?(lastLife>0?lastLife:1):lastLife<0?target:limit(target,lastLife-step,lastLife+step);
  if(!changed&&lastW===dw&&lastH===dh&&Math.abs(lastTime-time)<1/32&&Math.abs(life-lastLife)<.022)return true;
  if(canvas.width!==dw||canvas.height!==dh){canvas.width=dw;canvas.height=dh}
  const rect=framing(w,h,ix);
  if(w<=h&&(lastW!==dw||lastH!==dh)){for(const [key,q] of Object.entries({sky0:-.09,sky1:.035,rock0:.895,rock1:1.005}))stage.style.setProperty('--'+key,((q-rect[3])/rect[1]*100).toFixed(2)+'%')}
  painter.paint(v?.img,changed,rect,time,progress,dw,dh,living(progress,time,life,ix.tracking?.[id],ix.crest?.[id]));
  lastW=dw;lastH=dh;lastTime=time;lastLife=life;lastPaint=now;shown=id;stage.dataset.frame=id;
  if(changed){wasProxy=isProxy;stage.dataset.detail=isProxy?'motion':'master'}
  return true;
 },destroy(){dead=true;atlas?.removeEventListener('load',refresh);reader?.destroy();painter.destroy()}};
};
})();
