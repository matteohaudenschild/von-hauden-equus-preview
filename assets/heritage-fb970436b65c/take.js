/* Onyx | native Blender armature samples. The camera, contact shadows,
   airborne particles and sound cues share the same world and clock. */
'use strict';
window.Onyx = (() => {
  const skew=.318, c=Math.cos(skew),s=Math.sin(skew);
  let clip,keys,tracks,length;
  const project=(x,y,d)=>[c*(x-622)+s*d+622, y+.044*(-s*(x-622)+c*d)];
  let active=[];
  function attach(buffer){
    const header=new DataView(buffer).getUint32(0,true);
    clip=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,header)));
    keys=Object.fromEntries(clip.keys.map((name,i)=>[name,i*12]));
    length=clip.keys.length*12;
    const vo=4+header, io=vo+clip.verts*clip.stride;
    tracks=new Float32Array(buffer,io+clip.indices*4);
    if(clip.keys.length>48||tracks.length!==length*(1+(clip.loop+clip.period)*clip.fps))throw Error('Incomplete performance');
    Object.assign(model,{settle:clip.settle,contacts:clip.steps.map(o=>{
      const [x,y]=project(o.x,1001,o.depth);
      return {...o,x,y};
    })});
    active=clip.feet.map((a,i)=>keys[['Hoof.R','Hoof.L','RearHoof.R','RearHoof.L'][i]]);
    return {vertices:new Uint8Array(buffer,vo,io-vo),indices:new Uint32Array(buffer,io,clip.indices),clip};
  }
  function transform(rows,k,x,y,d){
    return [0,4,8].map(i=>rows[k+i]*x+rows[k+i+1]*y+rows[k+i+2]*d+rows[k+i+3]);
  }
  function point(p,bone,x,y,d=0){
    const pt=transform(p.rows,keys[bone],x,y,d);
    return project(...pt);
  }
  const clock=t=>t<clip.loop?t:clip.loop+(t-clip.loop)%clip.period;
  const bell=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
  function pose(t){
    const local=clock(t),f=local*clip.fps,i=Math.floor(f),frac=f-i;
    const rows=new Float32Array(length);
    for(let k=0;k<length;k++){
      const index=i*length+k;
      rows[k]=tracks[index]*(1-frac)+tracks[index+length]*frac;
    }
    const root=rows[keys.Root+3], travel=c*root;
    const feet=active.map((j,i)=>{
      const [x,y,d]=transform(rows,j,...clip.feet[i]);
      const [sx,sy]=project(x,1001,d);
      return [sx-travel,sy+.044*s*root,Math.max(0,1001-y)];
    });
    const h=local-clip.loop, sn=h<11?h-5.15:h-17.93;
    const blink=[1.43,4.07,5.27,8.81,10.06,13.43,16.9,18.1,22.17].reduce((v,z)=>Math.max(v,bell(z-.088,z,h)*(1-bell(z+.024,z+.124,h))),0);
    return {t,local,sn,rows,feet,travel,drop:-.044*s*root,blink,walk:1-bell(4.05,clip.settle,t)};
  }
  function events(from,to,hit){
    const cross=at=>from<at&&at<=to;
    for(const c of model.contacts)if(cross(c.at))hit('step',c);
    if(cross(1.86))hit('breath',{strength:.59});
    if(cross(6.03))hit('breath',{strength:.63});
    const origin=clip.loop+clip.period*Math.max(0,Math.floor((to-clip.loop)/clip.period));
    for(const h of [2.05,8.81,12.76,20.78])if(cross(origin+h))hit('breath',{strength:.42+.11*Math.cos(h)});
    if(cross(origin+5.15))hit('snort',{depth:.91});
    if(cross(origin+17.93))hit('snort',{depth:.65});
  }
  const model={attach,point,events,pose,s,c};
  return model;
})();
