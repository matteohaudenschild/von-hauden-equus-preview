/* Equus: deterministic, articulated 2-D photographic puppet.
 * Three original, locally hosted layers per aspect: clean terrain and two
 * alpha-matted looks registered to one skeleton. Geometry consumes phase only;
 * the independent clock never reaches the skeleton or the landscape.
 */
(() => {
'use strict';
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
function s(a,b,x){const n=clamp((x-a)/(b-a));return n*n*(3-2*n)}
const vertex=`
 precision highp float;
 attribute vec2 xy,st;
 uniform vec4 crop;
 varying vec2 uv;
 void main(){uv=st;gl_Position=vec4(((xy-crop.zw)/crop.xy)*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}
`;
const fragment=`
 precision highp float;
 varying vec2 uv;
 uniform sampler2D bed,metal,fire;
 uniform float layer,phase,clock,tall;
 uniform vec2 size;
 vec4 coat(sampler2D tex,vec2 q,float ms,float ts,float speed){
  vec4 base=texture2D(tex,q);
  // Restrict the flow field to actual warm luminous filaments in the
  // free mane/tail; armor, head, hooves, sky and ground have zero velocity.
  float g=base.g,r=base.r,b=base.b;
  float energy=smoothstep(.025,.22,g)*smoothstep(.06,.47,r-b);
  float k=max(ms,ts)*energy;
  float z=clock*speed;
  vec2 offset=vec2(sin(z+q.y*78.)+.42*sin(z*1.53+q.x*65.),sin(z*1.32-q.x*46.+.7*sin(q.y*40.+z))+.42*sin(z*1.87+q.x*93.));
  vec4 lit=texture2D(tex,q+offset*k*vec2(3.9,5.4)/size);
  lit.rgb*=1.+(.054*sin(2.*z+q.x*32.-q.y*25.)+.025*sin(3.89*z+q.x*51.))*k;
  return lit;
 }
 float hash(vec2 q){return fract(sin(dot(q,vec2(12.35,95.32)))*41325.48);}
 float grain(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 void main(){
  vec2 q=uv;
  if(layer<.5){q.x=abs(q.x);gl_FragColor=vec4(texture2D(bed,q).rgb,1.);return;}
  vec2 halfpx=q*size*.5;
  // Same anatomical box, different compositions of the art.
  vec2 h=mix(halfpx,(halfpx-vec2(-192.4,316.6))/.78,tall);
  float maneStart=clamp(424.+(h.y-23.)*.92,423.,554.); float mane=smoothstep(maneStart,maneStart+15.,h.x)*(1.-smoothstep(142.,173.,h.y));
  float tailStart=690.+80.*smoothstep(177.,316.,h.y); float tail=smoothstep(tailStart,tailStart+14.,h.x)*smoothstep(143.,174.,h.y)*(1.-smoothstep(350.,385.,h.y));
  vec4 a=coat(metal,q,mane,tail,1.85),b=coat(fire,q,mane,tail,2.29);
  float front=length((h-vec2(478.,199.))*vec2(.00303,.00346));
  float detailed=grain(h*.048)*.078+grain(h*.013)*.121;
  float k=(phase<=0.)?0.:(phase>=1.)?1.:smoothstep(front-.12,front+.14,phase*1.68-.18+detailed);
  // Premultiplied before interpolation (no dark/bright halo on the mane).
  vec4 c=mix(vec4(a.rgb*a.a,a.a),vec4(b.rgb*b.a,b.a),k);
  gl_FragColor=c;
 }
`;
// points are in half-size wide art units, in anatomical rather than canvas space.
const joints=[[460,214],[379,230],[379,291],[403,324], // raised shoulder, carpus, fetlock, hoof
 [495,212],[488,301],[477,365],[462,404], // planted foreleg
 [601,223],[615,303],[591,368],[573,397], // inside hind
 [651,211],[711,300],[732,367],[726,404], // supporting hind
 [496,169],[448,70],[409,46],[388,119], // neck base, poll, skull, muzzle
 [554,192],[640,189],[704,182],[763,270],[793,334]]; // barrel, croup, tail
const limb=v=>v/180*Math.PI;
function interpolate(p,keys){
  const t=p*(keys.length-1),i=Math.min(keys.length-2,Math.floor(t)),f=t-i;
  // Hermite interpolation through authored poses, endpoint tangents zero.
  const a=keys[i],b=keys[i+1],ma=i?(keys[i+1]-keys[i-1])*.5:0,mb=i+2<keys.length?(keys[i+2]-a)*.5:0;
  return a+(b-a)*(f*f*(3-2*f))+ma*(f*f*f-2*f*f+f)+mb*(f*f*f-f*f);
}
function turn(x,y,cx,cy,deg){const a=limb(deg),c=Math.cos(a),n=Math.sin(a);return [cx+(x-cx)*c-(y-cy)*n,cy+(x-cx)*n+(y-cy)*c]}
function matrix(chain){
 let c=1,n=0,xx=0,yy=0;
 for(const [j,d] of chain){const [px,py]=joints[j], a=limb(d), ca=Math.cos(a),sa=Math.sin(a),
  dX=px-(px*ca-py*sa),dY=py-(px*sa+py*ca);
  xx+=c*dX-n*dY;yy+=n*dX+c*dY;const c2=c*ca-n*sa;n=n*ca+c*sa;c=c2;}
 return [c,n,xx,yy];
}
// Bone index, parent chains, and rigid limb solution. Only "p" is read here.
function pose(p){
 const curve=(...v)=>interpolate(p,v);
 const fA=curve(0,12,21,2,-21,-49,-61,-35,0),
  fB=curve(0,19,32,16,-5,13,37,20,0),fC=curve(0,-8,-17,-8,10,23,18,5,0);
 const hA=curve(0,-3,-6,-5,0,10,15,7,0),hB=curve(0,7,13,11,0,-24,-35,-17,0);
 const neck=curve(0,3,5,-2,-10,-17,-11,-4,0),skull=curve(0,4,8,2,-6,-9,1,5,0);
 const tail=curve(0,-4,-7,-1,5,6,2,-2,0);
 return [[],[[0,fA]],[[0,fA],[1,fB]],[[0,fA],[1,fB],[2,fC]],[[8,hA]],[[8,hA],[9,hB]],[[14,0]],[[16,neck]],[[16,neck],[18,skull]],[[22,tail]]].map(matrix);
}
function weights(x,y){
 // Part masks extend through the transparent margin, preserving rigid hoof
 // shapes without a residual duplicate of the old limb or shearing the sky.
 const jaw=(1-s(443,470,x))*s(4,31,y)*(1-s(126,157,y));
 const head=(1-s(420,450,x))*(1-s(137,166,y));
 const neck=(1-s(535,567,x))*(1-s(131,193,y));
 const neck2=clamp(Math.max(neck,head));
 const face=clamp(Math.max(jaw,head))*(1-s(160,185,y));
 const xfore=1-s(450,480,x),yfore=s(190,220,y);
 const foreLimit=465-38*s(224,263,y);const raised=clamp((1-s(foreLimit,foreLimit+17,x))*(s(217,255,y)+(1-s(217,255,y))*xfore*yfore));
 // Between carpus and fetlock, keep the fore cannon essentially rigid.
 // L-shaped elbow crease is differentiated from the upright shin by y and x.
 const lower=(1-s(390,421,x)) * s(218,244,y) + s(242,261,y);
 const fet=s(281,303,y);const hind= s(533,575,x)*(1-s(630,672,x))*s(215,260,y),hock=s(287,317,y);
 const tailStart=688+55*s(215,306,y);const tail=s(tailStart,tailStart+23,x)*(1-s(347,399,y));
 // Region of the distal mane that is free of body follows the upper neck.
 const plume=(1-s(103,166,y))*s(411,472,x)*(1-s(713,807,x));
 const w=[0, raised*(1-clamp(lower)), raised*clamp(lower)*(1-fet),raised*clamp(lower)*fet,
  hind*(1-hock),hind*hock,0,clamp(Math.max(neck2,plume))*(1-face),face,tail];
 let sum=w.reduce((a,b)=>a+b,0);
 if(sum>1)for(let k=1;k<w.length;k++)w[k]/=sum;else w[0]=1-sum;
 return w;
}
function makeGrid(portrait,wide,h){
 const scale=portrait?.78:1, ox=portrait?-192.4:0,oy=portrait?316.6:0;
 const xmin=portrait?77:338,xmax=wide+4,ymin=portrait?283:-8,ymax=portrait?652:422, spacing=portrait?3.7:4.9;
 const cols=Math.ceil((xmax-xmin)/spacing)+1,rows=Math.ceil((ymax-ymin)/spacing)+1,n=cols*rows;
 const xy=new Float32Array(n*2),uv=new Float32Array(n*2),skin=new Float32Array(n*10),idx=new Uint16Array((cols-1)*(rows-1)*6);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
 const id=j*cols+i,x=xmin+(xmax-xmin)*i/(cols-1),y=ymin+(ymax-ymin)*j/(rows-1),
  anatX=(x-ox)/scale,anatY=(y-oy)/scale;
 xy[id*2]=anatX;xy[id*2+1]=anatY;uv[2*id]=x/wide;uv[2*id+1]=y/h;
 skin.set(weights(anatX,anatY),id*10);
 }
 let t=0;for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){const a=j*cols+i,b=a+1,c=a+cols,d=c+1;idx.set([a,b,c,b,d,c],t);t+=6;}
 return {xy,uv,skin,idx,positions:new Float32Array(n*2),update(p){
 const mats=pose(p);for(let i=0;i<n;i++){
 const x=xy[i*2],y=xy[i*2+1];let dx=0,dy=0;
 for(let k=0;k<10;k++){const w=skin[i*10+k];if(!w)continue;const [c,n,xx,yy]=mats[k];dx+=w*(c*x-n*y+xx);dy+=w*(n*x+c*y+yy);}
 this.positions[2*i]=(dx*scale+ox)/wide;this.positions[2*i+1]=(dy*scale+oy)/h;
 }}};
}
const fetchImage=url=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Equus rig layer not available: '+url));im.src=window.equusAssets?.[url]||url;});
window.EquusRig=async function(canvas,steel,fire){
 if(!steel?.naturalWidth)return null;
 const portrait=steel.naturalWidth<steel.naturalHeight,key=portrait?'tall':'wide';
 const images=await Promise.all(['bed','steel','fire'].map(part=>fetchImage('equus/media/rig/'+key+'-'+part+'.webp')));
 const gl=canvas.getContext('webgl',{alpha:false,depth:false,stencil:false,antialias:false,powerPreference:'low-power'});if(!gl)return null;
 const refs=[],bufs=[],tex=[];let pr=null,dead=false;
 const clean=()=>{if(dead)return;dead=true;bufs.forEach(b=>gl.deleteBuffer(b));tex.forEach(t=>gl.deleteTexture(t));if(pr)gl.deleteProgram(pr);refs.forEach(sh=>gl.deleteShader(sh));};
 const makeShader=(kind,code)=>{const sh=gl.createShader(kind);refs.push(sh);gl.shaderSource(sh,code);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;};
 try{
 pr=gl.createProgram();gl.attachShader(pr,makeShader(gl.VERTEX_SHADER,vertex));gl.attachShader(pr,makeShader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
 const attrs=Object.fromEntries(['xy','st'].map(k=>[k,gl.getAttribLocation(pr,k)]));
 const uniform=Object.fromEntries(['crop','bed','metal','fire','layer','phase','clock','tall','size'].map(k=>[k,gl.getUniformLocation(pr,k)]));
 const buffer=(target,arr,usage=gl.STATIC_DRAW)=>{const b=gl.createBuffer();bufs.push(b);gl.bindBuffer(target,b);gl.bufferData(target,arr,usage);return b;};
 const quad=buffer(gl.ARRAY_BUFFER,new Float32Array([-4,0,2,0,-4,1,2,1]));
 const wide=images[0].naturalWidth/2,high=images[0].naturalHeight/2,mesh=makeGrid(portrait,wide,high);
 const pos=buffer(gl.ARRAY_BUFFER,mesh.positions,gl.DYNAMIC_DRAW),colors=buffer(gl.ARRAY_BUFFER,mesh.uv),elements=buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.idx);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
 for(let i=0;i<images.length;i++){const t=gl.createTexture();tex.push(t);gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);
 for(const [name,val] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,name,val);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,images[i]);}
 const attr=(loc,b)=>{gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);};
 gl.uniform1i(uniform.bed,0);gl.uniform1i(uniform.metal,1);gl.uniform1i(uniform.fire,2);gl.uniform2f(uniform.size,wide*2,high*2);gl.uniform1f(uniform.tall,portrait?1:0);
 let last=NaN,flameTime=0;
 return {destroy:clean,draw({p=0,time=0,still=false}={}){
 if(dead||gl.isContextLost())return false;const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return false;
 const ratio=Math.min(devicePixelRatio||1,4096/Math.max(w,h),Math.sqrt((3840*2160)/(w*h))),dw=Math.max(1,Math.round(w*ratio)),dh=Math.max(1,Math.round(h*ratio));
 if(canvas.width!==dw||canvas.height!==dh){canvas.width=dw;canvas.height=dh;}gl.viewport(0,0,dw,dh);
 const aspect=w/h/(wide/high);let sy=1,sx=aspect;if(portrait&&aspect>1){sy=Math.max(.74,1/aspect);sx=sy*aspect;}
 const ox=(1-sx)*(portrait?.55:.98),oy=(1-sy)*(portrait?.55:.5);
 gl.useProgram(pr);gl.uniform4f(uniform.crop,sx,sy,ox,oy);gl.uniform1f(uniform.phase,clamp(p));if(!still)flameTime=time;gl.uniform1f(uniform.clock,flameTime);
 gl.uniform1f(uniform.layer,0);attr(attrs.xy,quad);attr(attrs.st,quad);gl.disable(gl.BLEND);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 if(p!==last){mesh.update(clamp(p));gl.bindBuffer(gl.ARRAY_BUFFER,pos);gl.bufferSubData(gl.ARRAY_BUFFER,0,mesh.positions);last=p;}
 gl.uniform1f(uniform.layer,1);attr(attrs.xy,pos);attr(attrs.st,colors);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawElements(gl.TRIANGLES,mesh.idx.length,gl.UNSIGNED_SHORT,0);gl.disable(gl.BLEND);
 return true;
 }};
 }catch(e){clean();console.warn('Equus articulated fallback:',e.message);return null;}
};
})();




