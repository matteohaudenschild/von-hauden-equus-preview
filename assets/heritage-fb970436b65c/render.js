/* Real-time 3D presentation of the baked Blender performance. */
'use strict';
window.OnyxStage=(()=>{
 const vertex=`#version 300 es
 precision highp float;
 in vec2 position;
 in vec2 coord;
 uniform vec2 screen;
 uniform vec3 place;
 out vec2 uv;
 void main(){
   uv=coord;
   vec2 xy=position;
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
 uniform vec3 feet[4];
 uniform vec2 crest;
 uniform vec2 fireBase[8];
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
   c*=vec3(.923,.89,.92);
   c+=vec3(.019,.007,.009)*(1.-smoothstep(.18,.72,y));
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
   c+=vec3(.08,.013,.003)*gauss((world-vec2(583.,997.))/vec2(772.,75.));
   float shade=.74*gauss((world-vec2(562.,996.))/vec2(575.,26.));
   for(int i=0;i<4;i++){
     vec2 local=world-feet[i].xy;
     float air=clamp(feet[i].z*.021,0.,1.);
     shade+=gauss((local-vec2(-8.,1.))/vec2(80.+33.*air,9.+4.*air))*(1.15-.74*air);
   }
   c*=1.-min(shade,.97);
   c+=gauss((world-crest-vec2(153.,22.))/vec2(312.,192.))*vec3(.28,.067,.002)*(.7+.5*wave);
   c+=gauss((world-vec2(1047.,626.))/vec2(172.,272.))*vec3(.16,.05,.006)*(.5+wave);
   // Turbulent, backlit fire behind the physical guide locks. The sources
   // use the projected animated bones, not a screen-space sprite.
   vec2 pl=world-crest;
   if(pl.x>-128. && pl.x<697. && pl.y>-239. && pl.y<376.){
     vec2 smoke=pl;
     float f1=puff(pl*vec2(.009,.013)-vec2(t*1.72,-t*.58));
     float f2=puff(pl*vec2(.018,.034)-vec2(t*3.1,-t*1.12)+f1*3.9);
     smoke.y+=(f1-.46)*44.+(f2-.48)*22.;
     smoke.x+=70.*(f1-.55);
     float field=0.;
     for(int i=0;i<5;i++){
       vec2 ofs=smoke-(fireBase[i]-crest);
       ofs.y+=.21*ofs.x;
       field=max(field,gauss(ofs/vec2(123.,26.)));
     }
     float edge=(1.-smoothstep(600.,697.,pl.x))*smoothstep(-239.,-185.,pl.y)*(1.-smoothstep(327.,376.,pl.y));
     float flame=edge*field*(.38+f1*.39+f2*.65)*smoothstep(-88.,-25.,pl.x);
     // Frayed, wind-swept tips rather than a solid mass above the neck.
     flame*=.57+.54*n(pl*vec2(.013,.109)-vec2(t*2.,0.)+f2*1.35);
     c+=vec3(.51,.031,.001)*smoothstep(.11,.76,flame);
     c+=vec3(.47,.183,.017)*smoothstep(.53,1.05,flame);
     c+=vec3(.35,.25,.07)*smoothstep(.85,1.19,flame);
   }
   if(world.x>800. && world.x<1620. && world.y>181.){
     float f1=puff(world*vec2(.019,.011)+vec2(-t*1.55,-t*1.57));
     float glow=0.;
     for(int i=5;i<8;i++){
       vec2 dl=world-fireBase[i];dl.x-=.55*dl.y+(f1-.5)*66.;
       glow=max(glow,gauss(dl/vec2(50.,87.))*(i==5?.13:i==6?.6:1.));
     }
     float edge=smoothstep(800.,867.,world.x)*(1.-smoothstep(1535.,1620.,world.x))*smoothstep(181.,284.,world.y);
     c+=vec3(.8,.123,.032)*edge*glow*f1*1.39;
   }
   c+=(hash(gl_FragCoord.xy)-.5)*.010;
   fragColor=vec4(c,1.);
 }`;

const skin=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec2 matAO;
layout(location=2) in vec3 normal;
layout(location=3) in vec4 joints;
layout(location=4) in vec4 weights;
layout(location=5) in vec2 inlay;
out vec2 uv0;
uniform vec4 bones[144];
uniform vec2 screen;
uniform vec3 place;
uniform vec2 camera;
uniform float time;
out vec3 N,worldP,restP;
flat out int kind;
out float ao;
mat3x4 joint(int k){
  int i=k*3;
  return mat3x4(bones[i],bones[i+1],bones[i+2]);
}
void main(){
  mat3x4 B=joint(int(joints.x))*weights.x;
  if(weights.y>0.)B+=joint(int(joints.y))*weights.y;
  if(weights.z>0.)B+=joint(int(joints.z))*weights.z;
  if(weights.w>0.)B+=joint(int(joints.w))*weights.w;
  uv0=inlay;
  vec3 rest=position/16.;
  vec3 p=vec4(rest,1.)*B;
  N=normalize(vec4(normal,0.)*B);
  kind=int(matAO.x);ao=matAO.y/255.;
  if(kind>=11 && kind<14){
    float trail=max(smoothstep(220.,634.,rest.x)*(1.-smoothstep(329.,385.,rest.y)),smoothstep(872.,1168.,rest.x));
    float angle=time*4.4-rest.x*.023-rest.y*.007;
    p.y+=trail*(6.*sin(angle)+3.*cos(angle*1.23+rest.y*.056)+2.*sin(angle*2.83+rest.z*.09));
    p.z+=trail*7.8*cos(time*3.23-rest.x*.014);
  }
  restP=rest;worldP=p;
  float depth=dot(vec2(p.x-622.,p.z),vec2(-camera.y,camera.x));
  vec2 flatP=vec2(dot(vec2(p.x-622.,p.z),camera)+622.,p.y+.044*depth);
  vec2 xy=(flatP*place.z+place.xy)/screen;
  gl_Position=vec4(xy*vec2(2.,-2.)+vec2(-1.,1.),-(depth-.044*p.y)/1400.,1.);
}`;
const lacquer=`#version 300 es
precision highp float;
in vec3 N,worldP,restP;
in vec2 uv0;
uniform sampler2D steel;
uniform sampler2D grounded;
in float ao;
flat in int kind;
uniform vec2 camera;
uniform float time,blink;
uniform vec4 alloy[14];
uniform vec2 finish[14];
out vec4 color;
float noise3(vec3 p){
 p=fract(p*vec3(.1031,.103,.0973));
 p+=dot(p,p.zyx+31.32);
 return fract((p.x+p.y)*p.z);
}
float lobe(float x,float w){return exp(-x*x/(w*w));}
vec3 environment(vec3 r,float rough){
 float r2=rough*rough;
 float up=max(-r.y,0.);
 vec3 sky=mix(vec3(.042,.006,.003),vec3(.231,.221,.245),smoothstep(.0,.97,up));
 sky+=vec3(.078,.009,.002)*lobe(r.y-.23,.22);
 // Narrow ribbon softboxes, broad overcast skylight and a warm bounce.
 float stripe=lobe(r.y+.827+.17*r.z-.11*r.x,.04+r2*.34);
 float key=lobe(r.x+.80+.24*r.y,.052+r2*.43)*smoothstep(-.23,.57,r.z);
 float red=lobe(r.x-.93-.23*r.z,.073+r2*.35)*smoothstep(-.82,.47,r.z);
 float horizon=lobe(r.y+.23-.06*r.x,.027+r2*.24)*smoothstep(.18,.75,-r.z);
 float pool=smoothstep(.35,.91,r.y);
 sky+=vec3(3.35,2.88,2.65)*stripe*(.67+.33*r.x);
 sky+=vec3(2.42,2.42,2.65)*key+vec3(1.43,.238,.077)*red;
 sky+=vec3(4.5,.75,.19)*horizon;
 return sky*(1.-pool*.86)+pool*vec3(.055,.014,.006);
}
void main(){
 vec3 n=normalize(N);
 vec3 v=normalize(vec3(-camera.y,-.044,camera.x));
 if(dot(n,v)<0.)n=-n;
 if(kind>=14){
    vec3 plate=kind==14?texture(steel,uv0).rgb:texture(grounded,uv0).rgb;
    float lum=dot(plate,vec3(.27,.59,.14));
    float warmth=smoothstep(.22,.62,plate.r-plate.g)*smoothstep(.42,.93,plate.r);
    vec3 ref=reflect(-v,n);
    float rim=pow(1.-clamp(dot(n,v),.0,1.),3.);
    vec3 gloss=environment(ref,.32);
    float flicker=.8+.23*sin(time*4.12-restP.y*.037)+.17*sin(time*7.61+restP.x*.041);
    vec3 c=plate*vec3(1.02,1.016,1.033);
    c+=vec3(.21,.105,.032)*warmth*flicker;
    c+=gloss*(.022+.052*lum+.028*rim);
    c+=vec3(.12,.046,.026)*rim*max(.0,-n.y);
    c*=1.-.91*blink*(1.-smoothstep(.0018,.006,distance(uv0,vec2(.49043,.13496))));
    if(kind==15)c*=.72;
    color=vec4(c,1.);return;
 }
 vec4 base=alloy[kind];
 float rough=finish[kind].x,em=finish[kind].y;
 float micro=noise3(floor(restP*1.23))-.5;
 float grain=noise3(floor(restP*vec3(.14,1.36,.18)))-.5;
 float grainMask=clamp(1.7-length(fwidth(restP))*.22,.15,1.);
 n=normalize(n+vec3(grain,micro,-grain)*.029*grainMask);
 vec3 reflection=reflect(-v,n);
 float edge=pow(1.-clamp(dot(n,v),0.,1.),3.8);
 vec3 f0=mix(vec3(.034),base.rgb,base.w);
 vec3 fres=mix(f0,vec3(.79),edge);
 float side=smoothstep(-130.,65.,restP.z);
 float farSide=mix(1.,.51+.49*side,smoothstep(435.,636.,restP.y));
 float diffuse=max(0.,dot(n,normalize(vec3(-.54,-.74,.44))));
 vec3 radiance=environment(reflection,rough)*(fres+.027*base.w)*(.91-.67*rough);
 radiance+=base.rgb*(.12+diffuse*.48)*(1.-base.w*.83);
 // Contact at the flanks, hot wind from behind, cool outline on the face.
 float under=smoothstep(248.,532.,restP.y)*(1.-smoothstep(539.,720.,restP.y));
 float occ=ao*farSide*(1.-.33*under*max(0.,n.y));
 radiance*=occ*(1.+grainMask*(micro*.062+grain*.095));
 float silhouette=pow(max(0.,dot(n,normalize(vec3(.45,-.77,-.46)))),4.);
 radiance+=vec3(.92,.105,.017)*silhouette*(.15+1.15*edge)*ao;
 float fuel=.88+.16*sin(time*4.7-restP.x*.032+restP.z*.08)+.12*sin(time*7.35-restP.y*.06);
 float warmth=smoothstep(235.,380.,restP.x)*(1.-smoothstep(265.,400.,restP.y));
 radiance+=vec3(.047,.007,.002)*warmth*fuel*(.2+diffuse);
 if(kind>=11){
   float hairlight=pow(max(0.,dot(n,normalize(vec3(-.55,-.77,.25)))),4.);
   radiance*=.091;
   radiance+=vec3(.019,.004,.001)*fuel;
   radiance+=hairlight*vec3(.044,.018,.012);
 }
 if(em>.0){
    float flicker=kind>=11?(.54+fuel*.65):fuel;
    vec3 plume=base.rgb;
    if(kind>=11){
       plume.g*=1.24;plume.b*=1.33;
       flicker*=.28+2.42*smoothstep(-.77,.92,sin(restP.x*.037+restP.z*.032+restP.y*.016-time*4.6));
    }
    if(kind==8)plume=vec3(1.,.017,.001);
    radiance+=plume*em*flicker;
    if(kind==10)radiance*=1.-.99*blink;
 }
 float glint=lobe(reflection.z+.41-.33*reflection.x,.059+rough*.13);
 radiance+=vec3(.27,.158,.104)*glint*ao*smoothstep(-.73,.19,-n.y)*base.w;
 float gradient=sin(dot(restP,vec3(.015,.021,.007))+sin(restP.z*.063));
 radiance*=1.16+.096*gradient;
 float rim=pow(1.-clamp(dot(n,v),0.,1.),4.);
 radiance+=vec3(.29,.094,.035)*rim*ao*(.33+.67*max(-n.y,0.));
 vec3 col=clamp((radiance*(2.51*radiance+.03))/(radiance*(2.43*radiance+.59)+.14),0.,1.);
 color=vec4(pow(col,vec3(.462)),1.);
}`;
function program(gl,vs,fs){
    const pr=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(pr,sh);gl.deleteShader(sh);
    }
    gl.bindAttribLocation(pr,0,'position');gl.bindAttribLocation(pr,1,'coord');
    gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
    const u={};
    for(const n of ['screen','place','ground','feet','crest','fireBase','placeHorse','t','time','camera','bones','alloy','finish','blink','steel','grounded'])u[n]=gl.getUniformLocation(pr,n);
    return {pr,u};
  }
  function gpu(gl,mesh,back,plates=[]){
    const scene=program(gl,vertex,sky),horse=program(gl,skin,lacquer);
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,back);
    for(const e of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,e,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(horse.pr);
    plates.forEach((image,i)=>{
      gl.activeTexture(gl.TEXTURE1+i);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(i?horse.u.grounded:horse.u.steel,i+1);
    });
    gl.activeTexture(gl.TEXTURE0);
    function buffer(data,target=gl.ARRAY_BUFFER){
      let b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);
    }
    function attr(i,n,type,offset,stride=mesh.clip.stride,norm=false){
      gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,type,norm,stride,offset);
    }
    const quad=gl.createVertexArray();gl.bindVertexArray(quad);
    buffer(new Float32Array([0,0,1,0,0,1,1,1]));
    attr(0,2,gl.FLOAT,0,8);attr(1,2,gl.FLOAT,0,8);
    const stallion=gl.createVertexArray();gl.bindVertexArray(stallion);
    buffer(mesh.vertices);buffer(mesh.indices,gl.ELEMENT_ARRAY_BUFFER);
    attr(0,3,gl.SHORT,0);attr(1,2,gl.UNSIGNED_BYTE,6);
    attr(2,3,gl.BYTE,8,mesh.clip.stride,true);attr(3,4,gl.UNSIGNED_BYTE,12);
    attr(4,4,gl.UNSIGNED_BYTE,16,mesh.clip.stride,true);
    if(mesh.clip.stride===24)attr(5,2,gl.UNSIGNED_SHORT,20,24,true);
    gl.useProgram(horse.pr);
    const table=Object.values(mesh.clip.materials);
    gl.uniform4fv(horse.u.alloy,table.flatMap(x=>x.slice(0,4)));
    gl.uniform2fv(horse.u.finish,table.flatMap(x=>[x[4],x[5]||0]));
    gl.uniform2f(horse.u.camera,Onyx.c,Onyx.s);
    return (p,l)=>{
      const {x,y,z,w,h,base}=l;
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(scene.pr);gl.bindVertexArray(quad);
      const bg=scene.u;
      gl.uniform2f(bg.screen,w,h);gl.uniform3f(bg.place,0,0,1);
      gl.uniform1f(bg.t,p.t);gl.uniform1f(bg.ground,base/h);
      gl.uniform3f(bg.placeHorse,x+p.travel*z,y+p.drop*z,z);
      gl.uniform3fv(bg.feet,p.feet.flat());
      const [cx,cy]=Onyx.point(p,'NeckTop',234,86);
      gl.uniform2f(bg.crest,cx-p.travel,cy-p.drop);
      gl.uniform2fv(bg.fireBase,[
        ['Mane',205,58],['Mane',274,47],['Mane',325,79],
        ['ManeLow',382,115],['ManeLow',462,158],['Tail1',912,400],
        ['Tail2',998,583],['Tail3',1092,756]
      ].flatMap(o=>{const [u,v]=Onyx.point(p,...o);return [u-p.travel,v-p.drop]}));
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      if(x+(p.travel-80)*z>w)return;
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(horse.pr);gl.bindVertexArray(stallion);
      const u=horse.u;
      gl.uniform2f(u.screen,w,h);gl.uniform3f(u.place,x,y,z);
      gl.uniform1f(u.time,p.t);gl.uniform1f(u.blink,p.blink);
      gl.uniform4fv(u.bones,p.rows);
      gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_INT,0);
    };
  }
  function layout(w,h){
    const portrait=w<=h;
    const width=portrait?Math.min(.934*w,.573*h):Math.min(.576*w,.837*h);
    const z=width/1228;
    const base=h*(portrait?.798:.809);
    const left=portrait?(w-width)*.5:Math.min(w*.692-width*.5,w*.981-width);
    return {x:left,y:base-1001*z,z,w,h,base,left};
  }
  return {gpu,layout};
})();
