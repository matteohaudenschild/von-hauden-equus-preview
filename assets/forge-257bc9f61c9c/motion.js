/* Original four-beat gait, in the coordinates of the isolated stallion.
 * X grows to the right (he walks left). Feet have fixed world targets.
 * The same pose function runs before, during and after the last contact. */
'use strict';
window.HorseMotion = (() => {
  const TAU=Math.PI*2, sin=Math.sin, cos=Math.cos, max=Math.max, min=Math.min;
  const clamp=x=>max(0,min(1,x)), lerp=(a,b,u)=>a+(b-a)*u;
  function smooth(a,b,t){const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
  function envelope(t,a,b,c,d){return smooth(a,b,t)*(1-smooth(c,d,t))}
  // Near hind, near fore, far hind, far fore. Each limb supports the
  // horse for 61% of a stride. The final four landings have unique targets.
  const beat=.372, last=14, start=.17, pitch=130, swing=1.56;
  const settle=start+last*beat;
  const legs=[
    {x:265,y:600,kx:239,ky:728,ax:199,ay:882,hx:152,hy:990,lead:116,phase:last},
    {x:372,y:600,kx:383,ky:728,ax:391,ay:882,hx:355,hy:1001,lead:186,phase:last-2},
    {x:839,y:600,kx:874,ky:724,ax:844,ay:881,hx:802,hy:990,lead:700,phase:last-1},
    {x:978,y:600,kx:1065,ky:717,ax:1122,ay:882,hx:1100,hy:1001,lead:831,phase:last-3}
  ];
  function travel(q) {
    const k=max(0,last-q);
    return pitch*(k<2.6?k*k/5.2:k-1.3);
  }
  function plant(l,q){return q===l.phase?l.hx:travel(q)+l.lead}
  function sole(l,q,id) {
    const next=l.phase+4*Math.ceil((q-l.phase)/4);
    if(q>l.phase)return {x:l.hx-travel(q),y:l.hy,r:0,lift:0};
    const u=clamp((q-next+swing)/swing), a=plant(l,next-4), b=plant(l,next);
    const cycle=sin(Math.PI*u),reach=cycle*cycle;
    const final=next===l.phase;
    // The toe rolls off the basalt first, clears the ground, then reaches
    // forward. No lateral motion in the support portion of the stride.
    const tip=-.63*envelope(u,0,.24,.31,.72)+.115*envelope(u,.60,.81,.82,1);
    const roll=tip*(final?.8:1);
    const lift=(id<2?64:74)*(final?.82:1)*reach+Math.abs(roll)*44;
    return {x:lerp(a,b,smooth(.025,.955,u))-travel(q),y:l.hy-lift,r:roll,lift:reach};
  }
  const contacts=[];
  for(let n=0;n<=last;n++){
    const id=legs.findIndex(l=>(l.phase-n)%4===0);
    contacts.push({at:start+n*beat,id,x:plant(legs[id],n),strength:(id<2?.98:.83)*(n===last?.79:1)});
  }
  // The head motion is scheduled separately from the shorter breathing and
  // tail rhythms. A bow is always followed by an exhale, not a random sound.
  function gesture(n){
    const at=settle+4.35+15.35*n+1.35*sin(n*2.7);
    return {at,exhale:at+2.02,depth:.91+.08*cos(n*2.1)};
  }
  function recent(t) {
    const n=max(0,Math.floor((t-settle-3)/15.35));
    const a=gesture(n);
    return a.at>t && n>0?gesture(n-1):a;
  }
  function events(from,to,hit) {
    if(from>=to)return;
    const crosses=t=>from<t && to>=t;
    if(from<settle) for(const c of contacts) if(crosses(c.at))hit('step',c);
    const g=recent(to);
    if(crosses(g.exhale))hit('snort',g);
    const n=Math.floor((to-1.86)/4.21),breath=1.86+n*4.21;
    if(n>=0 && crosses(breath) && Math.abs(g.exhale-breath)>1.65)hit('breath',{at:breath,strength:to<settle?.68:.49+.12*sin(n*1.1)});
  }
  function pose(t) {
    const q=(t-start)/beat, idle=t-settle;
    const walk=1-smooth(last-2.6,last+.55,q), gait= Math.PI*q;
    const g=recent(t), z=t-g.at, sn=t-g.exhale;
    const dip=envelope(z,0,1.98,2.95,5.22)*g.depth;
    const blast=envelope(sn,-.07,.065,.16,.68);
    const air=sin(TAU*(t-.81)/4.21),slow=sin(1.11*t+.38);
    const sway=(1-walk)*(sin(t*.72)*5.5+sin(t*.331)*3.1);
    const follow=envelope(idle,-.35,.17,.22,1.34);
    const roll=walk*sin(gait*.5+.45);
    const lift=walk*(8*cos(gait+.19)+1.2*sin(2*gait)) -air*3.1+follow*6;
    const nod=walk*(-.065*cos(gait-.76)-.018*sin(gait*2))-.72*dip-.052*follow
      +.020*sin(t*1.35)+.011*slow+.038*blast;
    const ear=envelope((t+.33)%5.71,1.01,1.16,1.24,1.6)-.54*envelope(t%8.82,3.8,4,4.23,4.58);
    const blink=envelope((t+.42)%4.97,1.22,1.31,1.34,1.45);
    const swish=envelope((t+.2)%8.37,3.7,4.52,4.68,6.34);
    const p={t,q,idle,walk,dip,blast,sn,ear,blink,swish,air,roll,sway,lift,nod,travel:travel(q),legs:[]};
    for(let i=0;i<4;i++)p.legs.push(solve(p,i));
    return p;
  }
  // Constrained two-link knee/hock plus rotating pastern. In profile the
  // front carpus folds forward; the hind hock trails in the opposite direction.
  function solve(p,i) {
    const l=legs[i], f=sole(l,p.q,i), fore=i<2;
    const ax=f.x+(l.ax-l.hx)*cos(f.r)-(l.ay-l.hy)*sin(f.r);
    const ay=f.y+(l.ax-l.hx)*sin(f.r)+(l.ay-l.hy)*cos(f.r);
    const load=1-smooth(l.phase-.3,l.phase+.76,p.q);
    const rootX=l.x+p.sway*.75+(ax-l.ax)*.155+(fore?-1:1)*p.roll*3;
    const rootY=l.y+p.lift*.6+((fore?1:-1)*p.walk*5*cos(Math.PI*p.q))-.14*(l.ay-ay);
    const k=(l.ky-l.y)/(l.ay-l.y);
    const bend=l.kx-lerp(l.x,l.ax,k);
    const offset=fore?-1:1;
    const flex=(fore?85:63)*f.lift;
    const extension=clamp((Math.abs(ax-rootX)-72)/132);
    const dx=ax-rootX,dy=ay-rootY,d=Math.hypot(dx,dy);
    const curve=bend+offset*flex;
    const kx=lerp(rootX,ax,k)+curve*dy/d-(fore?1:-1)*load*6*(1-extension);
    const ky=lerp(rootY,ay,k)-offset*flex*dx/d;
    const angle=(a,b,c,d)=>Math.atan2(d,c)-Math.atan2(b,a);
    const upper=angle(l.kx-l.x,l.ky-l.y,kx-rootX,ky-rootY);
    const lower=angle(l.ax-l.kx,l.ay-l.ky,ax-kx,ay-ky);
    return {rootX,rootY,kx,ky,ax,ay,upper,lower,foot:f};
  }

  // Bind coordinates are never regenerated at a state change. For each
  // vertex use the adjacent bones, with smooth joint weights.
  function legPoint(x,y,p,id) {
    const src=legs[id], dst=p.legs[id];
    // Round off the bone centreline near the knee. The tangent at each
    // side matches its adjacent link, even when the carpus is fully bent.
    const delta=y-src.ky, radius=49, blend=clamp(.5+delta/(2*radius));
    const after=delta>=radius?delta:radius*blend*blend;
    const a=(delta-after)/(src.ky-600),b=after/(src.ay-src.ky);
    const centre=src.kx+(src.kx-src.x)*a+(src.ax-src.kx)*b;
    const angle=lerp(dst.upper,dst.lower,blend)*smooth(600,665,y);
    let xx=dst.kx+(dst.kx-dst.rootX)*a+(dst.ax-dst.kx)*b+(x-centre)*cos(angle);
    let yy=dst.ky+(dst.ky-dst.rootY)*a+(dst.ay-dst.ky)*b+(x-centre)*sin(angle);
    if(y<665){
      const base=bodyPoint(x,600,p),w=1-smooth(600,665,y);
      xx+=w*(base[0]-(dst.rootX+x-src.x)); yy+=w*(base[1]-dst.rootY);
    }
    if(y<src.ay-50)return [xx,yy];
    const c=cos(dst.foot.r),s=sin(dst.foot.r);
    const px=dst.ax+(x-src.ax)*c-(y-src.ay)*s;
    const py=dst.ay+(x-src.ax)*s+(y-src.ay)*c;
    const w=smooth(src.ay-50,src.ay+31,y);
    return [lerp(xx,px,w),lerp(yy,py,w)];
  }
  function bodyPoint(x,y,p) {
    const {t,air,walk,lift,roll,nod,dip,blast}=p;
    const hip=smooth(450,850,x);
    const torso=smooth(290,440,y)*(1-smooth(500,635,y));
    let px=x+p.sway+(hip-.5)*roll*6+(x-540)*.010*torso*air;
    let py=y+lift+(1-2*hip)*walk*6*cos(Math.PI*p.q)+torso*air*6;
    if(x<799 && y<480){
      // A flexible neck, a rigid skull, and a second hinge at the poll.
      const jaw=(1-smooth(180,259,x))*(1-smooth(321,365,y));
      const neck=1-smooth(197,498,y+x*.197);
      const amount=max(jaw,neck);
      const face=jaw*(.053*dip-.019*walk*sin(Math.PI*p.q)+.032*blast);
      const hx=x-176,hy=y-113;
      const xx=176+hx*cos(face)-hy*sin(face);
      const yy=113+hx*sin(face)+hy*cos(face);
      const rot=nod*amount;
      px+=337+(xx-337)*cos(rot)-(yy-355)*sin(rot)-x+dip*11*amount;
      py+=355+(xx-337)*sin(rot)+(yy-355)*cos(rot)-y+dip*22*amount;
      const flick=p.ear*(1-smooth(14,86,y))*(1-smooth(159,190,x));
      px+=flick*18;py+=flick*2;
      const loose=smooth(171,422,x-y*.44)*(1-smooth(244,359,y));
      px+=loose*(8*sin(t*3.6-x*.017+y*.011)+8*p.roll);
      py+=loose*(15*sin(t*4.0-x*.013+y*.021)+5*sin(t*7.7-x*.027)+12*p.roll);
    }
    if (y>485 && x<1060){
      const fw=smooth(485,600,y);
      const a=lerp(p.legs[0].rootX-265,p.legs[1].rootX-372,smooth(273,363,x));
      const b=lerp(p.legs[2].rootX-839,p.legs[3].rootX-978,smooth(851,952,x));
      const w=lerp(1-smooth(410,512,x),smooth(716,821,x),hip);
      px=lerp(px,x+lerp(a,b,hip),fw*w);
      py=lerp(py,y-600+lerp(lerp(p.legs[0].rootY,p.legs[1].rootY,smooth(270,362,x)),lerp(p.legs[2].rootY,p.legs[3].rootY,smooth(848,950,x)),hip),fw*w);
    }
    if (x>986){
      const w=smooth(986,1210,x)*smooth(257,435,y);
      const length=clamp((x-1000+(y-331)*.49)/694);
      const gust=sin(t*2.25-length*5.2+.49)+.37*sin(t*5.1-length*6.8);
      const twist=p.swish*sin(4.05*t-length*4.34);
      px+=w*length*(gust*45+walk*30+twist*49);
      py+=w*length*(gust*18-11-60*p.swish-46*walk+twist*22+sin(t*3.2-x*.015)*13);
    }
    return [px,py];
  }
  return {pose,contacts,events,settle,bodyPoint,legPoint,legs,travel};
})();
