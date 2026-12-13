/* WebGL2 character stage. Positions are skinned in model space; UVs stay on
 * the same character for the whole performance. Nothing is frame-scrubbed. */
'use strict';
window.ForgeRenderer = (() => {
 const M=window.HorseMotion;
 const vertex=`#version 300 es
 precision highp float;
 in vec2 position;
 in vec2 coord;
 uniform vec2 screen;
 uniform vec3 place;
 out vec2 uv;
 void main(){
   uv=coord;
   vec2 xy=(position*place.z+place.xy)/screen;
   gl_Position=vec4(xy*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
 }`;
 const noise=`
 float hash(vec2 p){
   vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
   h+=dot(h,h.yzx+33.33);
   return fract((h.x+h.y)*h.z);
 }
 float n(vec2 p){
   vec2 q=floor(p),u=fract(p);u*=u*(3.-2.*u);
   return mix(mix(hash(q),hash(q+vec2(1.,0.)),u.x),mix(hash(q+vec2(0.,1.)),hash(q+vec2(1.)),u.x),u.y);
 }
 float puff(vec2 p){return n(p)*.58+n(p*2.08+23.)*.29+n(p*4.44-13.)*.13;}
 float gauss(vec2 p){return exp(-dot(p,p));}
 `;
 const sky=`#version 300 es
 precision highp float;
 uniform sampler2D plate;
 uniform vec2 screen;
 uniform float t;
 uniform vec3 placeHorse;
 uniform float ground;
 uniform vec2 feet[4];
 uniform vec2 crest;
 in vec2 uv;out vec4 fragColor;
 ${noise}
 void main(){
   float aspect=screen.x/screen.y;
   float view=clamp(aspect*.65,.39,1.);
   float y=uv.y<ground?.759*uv.y/ground:.759+.229*(uv.y-ground)/(1.-ground);
   vec2 at=vec2((uv.x-.5)*view+.5,y);
   float band=exp(-pow(abs(y-.674)*28.,2.));
   float wave=puff(at*vec2(42.,15.)-vec2(t*.57,t*.18));
   at.y+=band*(wave-.45)*.006;
   vec3 c=texture(plate,at).rgb;
   vec2 world=(uv*screen-placeHorse.xy)/placeHorse.z;
   float gas=puff(at*vec2(3.1,13.)+vec2(-t*.048,t*.026)+wave*.07);
   float far=1.-smoothstep(.72,.74,y);
   // Spindrift curls along the distant ridges while the camera remains still.
   float slope=abs(y-.704+(gas-.5)*.045);
   float veil=exp(-slope*slope*670.)*far;
   float haze=smoothstep(.32,.78,gas*.82+wave*.18);
   c+=vec3(.195,.072,.036)*veil*haze;
   c-=vec3(.076,.019,.008)*(1.-haze)*far*smoothstep(.42,.61,y);
   c+=far*(.034*(gas-.54)+.075*band*gas)*vec3(1.,.51,.21);
   float ember=smoothstep(.115,.64,c.r-c.g)*smoothstep(.762,.815,y);
   float flux=puff(at*vec2(29.,49.)+vec2(t*.86,-t*.54));
   c+=vec3(.55,.265,.042)*ember*(flux*1.85-.40);
   // Sparse heat bleed on the shelf, cast shadow and four hoof contacts.
   c+=vec3(.08,.013,.003)*gauss((world-vec2(777.,997.))/vec2(772.,75.));
   float shade=.74*gauss((world-vec2(675.,996.))/vec2(575.,26.));
   for(int i=0;i<4;i++){
     vec2 local=world-vec2(feet[i].x,990.+mod(float(i),2.)*11.);
     float air=clamp(-feet[i].y*.012,0.,1.);
     shade+=gauss((local-vec2(-8.,1.))/vec2(80.+33.*air,9.+4.*air))*(1.15-.74*air);
   }
   c*=1.-min(shade,.97);
   c+=gauss((world-crest-vec2(153.,22.))/vec2(312.,192.))*vec3(.28,.067,.002)*(.7+.5*wave);
   c+=gauss((world-vec2(1343.,596.))/vec2(172.,272.))*vec3(.16,.05,.006)*(.5+wave);
   c+=(hash(gl_FragCoord.xy)-.5)*.010;
   fragColor=vec4(c,1.);
 }`;
 const armour=`#version 300 es
 precision highp float;
 uniform sampler2D plate;
 uniform float t;
 uniform float blink;
 uniform float gait;
 uniform float air;
 in vec2 uv;out vec4 fragColor;
 ${noise}
 void main(){
   vec2 p=uv*vec2(1536.,1024.);
   float mane=smoothstep(165.,396.,p.x-.56*p.y)*(1.-smoothstep(269.,362.,p.y));
   float tail=smoothstep(1052.,1260.,p.x);
   float fire=max(mane,tail);
   vec2 adv=vec2(p.x-.58*p.y,p.y*.98);
   float curl=puff(adv*.015+vec2(-t*1.87,t*.84));
   float f=puff(vec2(p.x*.018-t*3.48+curl,p.y*.039+t*.37+curl*2.65));
   vec2 move=vec2((curl-.5)*18.+(f-.5)*9.,(f-.5)*19.+(curl-.5)*27.);
   vec2 v=clamp(uv+move*fire/vec2(1536.,1024.),vec2(.0001),vec2(.9999));
   vec4 texel=texture(plate,v);
   if(texel.a<.022)discard;
   vec3 c=texel.rgb/texel.a;
   float a=smoothstep(.016,.984,texel.a);
   float hot=smoothstep(.16,.72,c.r-c.b)*smoothstep(.35,.91,c.r);
   float glow=hot*(.8+.28*sin(3.2*t+uv.x*9.)+.24*air);
   c*=vec3(.92,.9,.93);
   c+=vec3(.10,.024,.002)*glow;
   float shimmer=.66+f*.79-.12*sin(t*4.3+p.x*.03);
   c+=fire*hot*vec3(.26,.64,.29)*(shimmer-.64);
   c+=vec3(.12,.068,.035)*hot*(f-.5);
   float plume=fire*smoothstep(.095,.58,c.r-c.b);
   a=mix(a,smoothstep(.01,.94,texel.a*(.78+.54*shimmer)),plume);
   float plateGlint=pow(max(0.,sin(uv.x*18.+uv.y*8.-t*.62+gait*.5)),12.);
   c+=vec3(.17,.14,.12)*plateGlint*(1.-fire)*smoothstep(.20,.64,max(c.r,c.b));
   // The limbs behind the body stay in the shadow of the barrel. Use
   // bind-space coordinates, so the shading follows the limb at crossover.
   float sepF=max(274.,318.-.19*(p.y-600.));
   float sepH=min(946.,904.+.39*(p.y-600.));
   float rearPlane=1.-smoothstep(sepF-18.,sepF+15.,p.x)
     +smoothstep(635.,798.,p.x)*(1.-smoothstep(sepH-9.,sepH+14.,p.x));
   c*=1.-rearPlane*smoothstep(491.,646.,p.y)*vec3(.29,.32,.32);
   vec2 eye=p-vec2(128.,140.);
   float pupil=gauss(eye/vec2(16.,11.));
   c=mix(c,c*.055,blink*min(1.,pupil*2.95));
   c+=vec3(1.,.23,.041)*pupil*(1.-blink)*(.34+.13*air);
   fragColor=vec4(c*a,a);
 }`;

 function lightProgram(gl,fs) {
   const pr=gl.createProgram();
   for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fs]]) {
     const shader=gl.createShader(type);
     gl.shaderSource(shader,src);gl.compileShader(shader);
     if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
     gl.attachShader(pr,shader);gl.deleteShader(shader);
   }
   gl.bindAttribLocation(pr,0,'position');gl.bindAttribLocation(pr,1,'coord');gl.linkProgram(pr);
   if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
   const u={};
   for(const k of ['screen','t','ground','feet','place','placeHorse','blink','gait','air','crest'])u[k]=gl.getUniformLocation(pr,k);
   return {pr,u};
 }
 function texture(gl,image) {
   const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.generateMipmap(gl.TEXTURE_2D);
   return tex;
 }
 // Cut through the transparent channels between the legs, never through an
 // ankle or hoof. All meshes share the same top seam at y=600.
 function skeleton(){
   const joints=[],indices=[];
   const grid=(id,cols,rows,fn)=>{
     const offset=joints.length;
     for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
       const z=joints.length;
       const [x,y]=fn(i/cols,j/rows);
       joints.push([x,y,id]);
       if(i&&j)indices.push(z-cols-2,z-cols-1,z,z-cols-2,z,z-1);
     }
   };
   const fore=y=>Math.max(274,318-.19*(y-600));
   const hind=y=>Math.min(946,904+.39*(y-600));
   const end=y=>Math.min(1192,1085+.49*(y-600));
   function block(i,left,right){
     grid(i,24,53,(u,v)=>{
       const y=600+424*v, a=typeof left==='function'?left(y):left,b=typeof right==='function'?right(y):right;
       return [a+(b-a)*u,y];
     });
   }
   block(0,70,fore);block(2,693,hind);block(-1,end,1536);
   block(1,fore,459);block(3,hind,end);
   grid(-1,160,63,(u,v)=>[u*1536,v*600]);
   const data=new Float32Array(joints.length*4);
   joints.forEach(([x,y],i)=>{data[i*4+2]=x/1536;data[i*4+3]=y/1024;});
   return {joints,indices:new Uint16Array(indices),data};
 }
 function gpu(gl,image,back) {
   const landscape=lightProgram(gl,sky),horse=lightProgram(gl,armour);
   const vista=texture(gl,back),character=texture(gl,image);
   const bones=skeleton(),buffer=gl.createBuffer(),idx=gl.createBuffer();
   gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,bones.indices,gl.STATIC_DRAW);
   gl.bufferData(gl.ARRAY_BUFFER,bones.data.byteLength,gl.DYNAMIC_DRAW);
   gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
   gl.vertexAttribPointer(0,2,gl.FLOAT,false,16,0);
   gl.vertexAttribPointer(1,2,gl.FLOAT,false,16,8);
   gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   const quad=new Float32Array(16);
   return (p,l)=>{
     const {x,y,z,w,h,base}=l;
     gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
     gl.disable(gl.BLEND);
     quad.set([0,0,0,0,w,0,1,0,0,h,0,1,w,h,1,1]);
     gl.bufferSubData(gl.ARRAY_BUFFER,0,quad);
     gl.useProgram(landscape.pr);gl.bindTexture(gl.TEXTURE_2D,vista);
     let u=landscape.u;
     gl.uniform2f(u.screen,w,h);gl.uniform3f(u.place,0,0,1);
     gl.uniform3f(u.placeHorse,x,y,z);gl.uniform1f(u.t,p.t);
     gl.uniform1f(u.ground,base/h);
     const crest=M.bodyPoint(300,94,p);
     gl.uniform2f(u.crest,crest[0],crest[1]);
     gl.uniform2fv(u.feet,p.legs.flatMap(({foot:f},i)=>[
       f.x+44*Math.sin(f.r)*Math.cos(f.r),f.y+44*Math.abs(Math.sin(f.r))-M.legs[i].hy
     ]));
     gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
     if(x>w+12)return;
     const {joints,data,indices}=bones;
     for(let i=0;i<joints.length;i++){
       const j=joints[i],a=j[0],b=j[1];
       const loc=j[2]===-1?M.bodyPoint(a,b,p):M.legPoint(a,b,p,j[2]);
       data[i*4]=loc[0];data[i*4+1]=loc[1];
     }
     gl.enable(gl.BLEND);gl.useProgram(horse.pr);gl.bindTexture(gl.TEXTURE_2D,character);
     u=horse.u;
     gl.uniform2f(u.screen,w,h);gl.uniform3f(u.place,x,y,z);
     gl.uniform1f(u.t,p.t);gl.uniform1f(u.blink,p.blink);
     gl.uniform1f(u.gait,p.roll);gl.uniform1f(u.air,p.air);
     gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
     gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
   };
 }

 function layout(w,h,p){
   const portrait=w<=h;
   const width=portrait?Math.min(.934*w,.756*h):Math.min(.574*w,1.065*h);
   const z=width/1536;
   const base=h*(portrait?.798:.809);
   const left=portrait?(w-width)*.5:Math.min(w*.71-width*.5,w*.982-width);
   return {x:left+p.travel*z, y:base-1001*z,z,w,h,base,left};
 }
 return {layout,gpu,skeleton};
})();
