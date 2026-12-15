/* A single clock for the horse, fire, dust, breathing and spatial audio. */
'use strict';
(() => {
  const M=window.Onyx,R=window.OnyxStage;
  const $=id=>document.getElementById(id);
  const world=document.querySelector('.world'), fx=$('sparks').getContext('2d');
  const files=window.forgeBundle;
  const root=new URL(document.currentScript.dataset.resources,document.baseURI);
  const asset=name=>files?files[name]:new URL(name,root);
  const sound=new HorseSound(files?root:new URL('sound/',$('foley-src').src),files);
  let canvas=$('horse'),render,frame,prev=0;
  let still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t=still?6.55:0,w=0,h=0;
  const clamp=x=>Math.min(1,Math.max(0,x)), {sin,cos,PI}=Math;
  const fract=x=>x-Math.floor(x);
  const seed=i=>fract(sin(i*127.113+34)*93714.155);
  const dust=Array.from({length:216},(_,i)=>[seed(i),seed(i+322),seed(i+654),seed(i+927),seed(i+1234)]);
  function sprite(size,colors){
    const c=document.createElement('canvas');c.width=c.height=size;
    const ctx=c.getContext('2d'),r=size/2,g=ctx.createRadialGradient(r,r,0,r,r,r);
    for(const [a,s] of colors)g.addColorStop(a,s);
    ctx.fillStyle=g;ctx.fillRect(0,0,size,size);return c;
  }
  const fire=sprite(32,[[0,'#ffec93'],[.19,'#ffaf50'],[.34,'#ff670564'],[1,'#ff310000']]);
  const haze=sprite(64,[[0,'#fee0be'],[.41,'#ffc99788'],[1,'#ffb07900']]);
  const cloud=document.createElement('canvas');
  cloud.width=cloud.height=160;
  const brush=cloud.getContext('2d');
  for(const [a,b,c,d,e] of dust){
    const r=6+38*a;
    brush.globalAlpha=.08+.21*e;
    brush.drawImage(haze,80+cos(b*6.28)*c*58-r*.5,80+sin(b*6.28)*c*48-r*d*.5,r,r*d+7);
  }
  function spark(x,y,r,alpha,ratio=1){
    if(x>w+20||x<0||y<0||y>h+20)return;
    fx.globalAlpha=clamp(alpha);
    fx.drawImage(fire,x-r*ratio,y-r,r*ratio*2,r*2);
  }
  function mist(x,y,r,alpha,k){
    fx.save();fx.translate(x,y);fx.rotate(k);
    fx.globalAlpha=clamp(alpha);fx.drawImage(cloud,-r,-r,r*2,r*2);fx.restore();
  }
  function air(p,l){
    const {x,y,z,base,left}=l;
    fx.clearRect(0,0,w,h);
    fx.globalCompositeOperation='lighter';
    const scale=Math.min(1.7,.58+z*.82);
    for(let i=0;i<dust.length;i++){
      const [a,b,c,d,e]=dust[i];
      if(i<123){
        const u=fract(t*(.052+.11*c)+b);
        const drift=.06*u+.019*sin(t*.71+32*a+u*5);
        const px=w*fract(a+drift),py=h*(.991-(.2+e*.72)*u);
        spark(px,py,scale*(1.15+3.5*d*d),(.28+.7*e)*sin(PI*u)**2*(.87+.13*cos(t*4+10*a)),.67);
      }else if(x<w+5){
        const u=fract(t*(.56+.71*e)+b);
        const [mx,my]=i<185 ? M.point(p,a<.45?'Mane':'ManeLow',181+301*a,47+186*a*a+36*d)
                               : M.point(p,a<.33?'Tail1':a<.6?'Tail2':'Tail3',876+234*a,396+418*a+41*d);
        const drift=(102+204*d+p.walk*70)*u;
        spark(x+z*(mx+drift),y+z*(my-(55+c*159)*u+15*u*sin(t*4+a*47)),
              (.9+d*3.2)*scale,sin(u*PI)*(.43+.56*e),1.25);
      }
    }
    if(t<M.settle+1)for(const contact of M.contacts){
      const dt=t-contact.at;
      if(dt<0||dt>1)continue;
      const xx=left+contact.x*z,yy=base+z*(contact.y-1001);
      if(xx>w+100)continue;
      mist(xx+dt*63*z,yy-28*dt*z,(42+94*dt)*z,.29*(1-dt)**2,dt*.8);
      for(let i=contact.id*12;i<contact.id*12+12;i++){
        const [a,b,c,d]=dust[i];
        const u=dt/(.18+.36*c);
        if(u<1)spark(xx+((a-.34)*(83+114*u))*z,yy-(3+(14+b*45)*sin(u*PI))*z,
                     scale*(1.5+3*d),.88*(1-u),1.14);
      }
    }
    if(p.sn>0&&p.sn<2.1){
      // Emission points are sampled at the *earlier* pose, so vapor detaches
      // from the nostril rather than following the head on the upswing.
      for(let i=0;i<24;i++){
        const [a,b,c,d]=dust[i],dt=p.sn-i*.027;
        if(dt<0||dt>1.39)continue;
        const old=M.pose(t-dt),[nx,ny]=M.point(old,'Head',105,275,44);
        const u=dt/1.39,k=1-Math.exp(-u*3.3),r=z*(9+(73+b*96)*k);
        mist(x+z*(nx-(37+67*a)*k+39*u*u),y+z*(ny+17+(95+89*c)*k-112*u*u),
             r,.175*(1-u)**1.5*(1-i*.023),d*5+u*(2+a));
      }
    }
    fx.globalAlpha=1;
  }
  function cue(type,c,l){
    if(!sound.enabled)return;
    if(type==='step'){
      const position=(l.left+c.x*l.z)/w;
      sound.step(c.id,clamp(position)*2-1,c.strength*(1-.38*clamp((position-.87)*2.1)));
    }else if(type==='snort')sound.snort(c.depth);
    else sound.breath(c.strength);
  }
  const stopped=()=>world.dataset.engine==='still'||still||document.hidden||$('about').open;
  function paint(from=t){
    if(!render||!w||!h)return;
    const p=M.pose(t),l=R.layout(w,h,p);
    render(p,l);air(p,l);
    M.events(from,t,(k,e)=>cue(k,e,l));
    const state=stopped()?'paused':t<M.settle?'arriving':'idle';
    if(world.dataset.state!==state)world.dataset.state=state;
    world.dataset.time=t.toFixed(3);
  }
  function tick(now){
    if(stopped()||!render)return;
    const from=t;
    if(prev)t+=Math.min(.075,Math.max(0,(now-prev)*.001));
    prev=now;paint(from);
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);prev=0;
    $('motion').toggleAttribute('data-still',still);
    const label=still?'Animation abspielen':'Animation pausieren';
    $('motion').title=label;$('motion').setAttribute('aria-label',label);
    paint();
    if(stopped())sound.suspend();
    else{
      sound.resume();
      if(render)frame=requestAnimationFrame(tick);
    }
  }
  function resize(){
    w=world.clientWidth;h=world.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(Math.max(window.devicePixelRatio||1,1.22),2.65,Math.sqrt(6400000/(w*h)));
    for(const c of [canvas,fx.canvas]){
      c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
    }
    fx.setTransform(fx.canvas.width/w,0,0,fx.canvas.height/h,0,0);
    paint();
  }
  function toggle(){still=!still;sync()}
  $('replay').addEventListener('click',()=>{
    sound.clearVoices();t=0;still=false;sync();
  });
  $('motion').addEventListener('click',toggle);
  $('studio').addEventListener('click',()=>{$('about').showModal();sync()});
  $('about').addEventListener('close',sync);
  $('about').addEventListener('click',e=>{if(e.target===$('about')&&e.clientX<$('about').getBoundingClientRect().left)$('about').close()});
  document.addEventListener('keydown',e=>{
    if(world.dataset.engine!=='still'&&e.code==='Space'&&!e.repeat&&!e.target.closest('button')&&!$('about').open){e.preventDefault();toggle()}
  });
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',resize);
  function soundUI(on){
    $('sound').setAttribute('aria-pressed',String(on));
    $('sound').setAttribute('aria-label',on?'Klang ausschalten':'Klang einschalten');
    $('sound-label').textContent=on?'Sound an':'Sound aus';
  }
  $('sound').addEventListener('click',async()=>{
    $('notice').textContent='';
    if(sound.enabled){sound.mute();soundUI(false);return}
    soundUI(true);
    try{await sound.enable()}
    catch(e){sound.mute();soundUI(false);$('notice').textContent='Ton konnte nicht geladen werden. Bitte erneut versuchen.'}
  });
  async function load(name){
    const image=new Image();image.src=asset(name);
    await image.decode();return image;
  }
  async function geometry(){
    const resp=await fetch(asset('equus.vh'));
    if(!resp.ok)throw Error('Missing 3D asset');
    const bytes=await resp.arrayBuffer();
    const raw=new Uint8Array(bytes);
    if(raw[0]===31&&raw[1]===139){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return M.attach(await new Response(stream).arrayBuffer());
    }
    return M.attach(bytes);
  }
  async function start(){
    resize();
    const [mesh,back,...plates]=await Promise.all([geometry(),load('basalt.png'),load('equus.webp'),load('grounded.webp')]);
    const gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:true,premultipliedAlpha:true,powerPreference:'high-performance'});
    if(!gl)throw Error('WebGL2 unavailable');
    render=R.gpu(gl,mesh,back,plates);
    world.dataset.engine='webgl2';
    world.dataset.triangles=mesh.indices.length/3;
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();render=null;cancelAnimationFrame(frame);sound.suspend()});
    canvas.addEventListener('webglcontextrestored',()=>{render=R.gpu(gl,mesh,back,plates);sync()});
    sync();
  }
  start().catch(error=>{
    console.warn('3D unavailable:',error);
    still=true;render=null;cancelAnimationFrame(frame);sound.suspend();
    const picture=document.createElement('picture'),portrait=document.createElement('source');
    portrait.media='(max-aspect-ratio:1/1)';portrait.srcset=asset('portrait.webp');
    const img=new Image();img.className='still';img.alt='';img.src=asset('poster.webp');
    picture.append(portrait,img);canvas.replaceWith(picture);
    world.dataset.engine='still';world.dataset.state='paused';
    world.setAttribute('aria-label','Ein schwarzes Pferd aus Metall mit brennender Mähne auf einem Lavafeld.');
    $('notice').textContent='Standbild · Für die 3D-Animation ist WebGL 2 erforderlich.';
  });
})();
