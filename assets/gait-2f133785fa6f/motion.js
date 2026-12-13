/* Coordinates follow stallion.png: +y downward, nose to the left.
 * One continuous gait clock, not a series of rest / action clips. */
'use strict';
window.HorseMotion = (() => {
  const TAU=Math.PI*2, sin=Math.sin, cos=Math.cos, max=Math.max, min=Math.min;
  const clamp=x=>max(0,min(1,x)), lerp=(a,b,u)=>a+(b-a)*u;
  function smooth(a,b,t){const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
  function envelope(t,a,b,c,d){return smooth(a,b,t)*(1-smooth(c,d,t))}
  // q is continuous step phase. Keep the four-beat walk but stretch time
  // smoothly over the final placements. Events use the same phase integral.
  const beat=.332,last=14,start=.17,pitch=132;
  function timeFor(q){
    return start+beat*q+.022*max(0,q-11)**2+.009*sin(q*1.52)+.004*sin(q*2.35);
  }
  const settle=timeFor(last);
  function phase(t){
    if(t>=settle)return last+(t-settle)/.47;
    let q=(t-start)/beat;
    for(let i=0;i<4;i++){
      q-=(timeFor(q)-t)/(beat+.044*max(0,q-11)+.01368*cos(q*1.52)+.0094*cos(q*2.35));
    }
    return q;
  }
  const legs=[
    {x:265,y:600,kx:239,ky:728,ax:199,ay:882,hx:152,hy:990,lead:136,stop:196,phase:last,swing:1.55},
    {x:372,y:600,kx:383,ky:728,ax:391,ay:882,hx:355,hy:1001,lead:181,stop:338,phase:last-2,swing:1.52},
    {x:839,y:600,kx:874,ky:724,ax:844,ay:881,hx:802,hy:990,lead:716,stop:832,phase:last-1,swing:1.62},
    {x:978,y:600,kx:1065,ky:717,ax:1122,ay:882,hx:1100,hy:1001,lead:815,stop:1059,phase:last-3,swing:1.59}
  ];
  for(const l of legs){
    l.a=Math.hypot(l.kx-l.x,l.ky-l.y);
    l.b=Math.hypot(l.ax-l.kx,l.ay-l.ky);
    l.bind=Math.atan2(l.ky-l.y,l.kx-l.x);
    l.cannon=Math.atan2(l.ay-l.ky,l.ax-l.kx);
  }
  function travel(q) {
    const k=max(0,last-q);
    return pitch*(k<2.8?k*k/5.6:k-1.4);
  }
  function plant(l,q){return q===l.phase?l.stop:travel(q)+l.lead}
  function sole(l,p,id) {
    const q=min(p.q,l.phase),next=l.phase+4*Math.ceil((q-l.phase)/4);
    const u=clamp((q-next+l.swing)/l.swing),fore=id<2;
    const a=plant(l,next-4),b=plant(l,next);
    const extent=.36+.64*clamp((a-b)/(4*pitch));
    // The heel lifts first, with the toe as the stationary pivot. A low
    // swing follows. The rear leg reaches under the belly a beat earlier.
    const tuck=fore?envelope(u,0,.30,.45,.872):envelope(u,0,.248,.356,.824);
    const tip=envelope(u,.864,.916,.929,1);
    const r=extent*((fore?-1.045:-.89)*tuck+.048*tip);
    const advance=smooth(.122,.931,u);
    const clear=envelope(u,.076,fore?.496:.436,.532,.985);
    const lift=44*Math.abs(sin(r))+extent*(fore?31:23)*clear;
    const pivot=44*(cos(r)-1)*(r<0?1:-1);
    const x=lerp(a,b,advance)+pivot-p.travel;
    const stride=1-smooth(l.phase+.14,l.phase+1.6,p.q);
    const load=envelope(4+q-next,0,.55,1.42,4-l.swing)*stride;
    const delta=l.hx-x;
    const tilt=(delta<0?.55*Math.tanh(delta*.0048):.24*Math.tanh(delta*.006))
      +load*(fore?.073:.048);
    // Fetlock / pastern and hoof do not form a single rigid lever.
    const flex=extent*(fore?-1.135:-.965)*tuck;
    const pastern=tilt*(1-tuck)+flex+.028*tip
      +(id===2?-.077:id===3?.041:.013)*p.relax;
    return {x,y:l.hy-lift,r,lift:clear,pastern,tuck,load,u,stride,extent};
  }
  const contacts=[];
  for(let n=0;n<=last;n++){
    const id=legs.findIndex(l=>(l.phase-n)%4===0),l=legs[id];
    contacts.push({at:timeFor(n),release:n<l.phase?timeFor(n+4-l.swing):Infinity,
      id,x:plant(l,n),strength:(id<2?.98:.83)*(1-.29*smooth(10,last,n))});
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
    const q=phase(t),idle=t-settle;
    const walk=1-smooth(last-3.1,last+.25,q),gait=Math.PI*q;
    const g=recent(t), z=t-g.at, sn=t-g.exhale;
    const dip=envelope(z,0,1.98,2.95,5.22)*g.depth;
    const blast=envelope(sn,-.07,.065,.16,.68);
    const air=sin(TAU*(t-.81)/4.21);
    // Idle has an attentive beat as well as a bow. Ears pick up the
    // motion first; the poll and muzzle follow, then the weight shifts.
    const look=envelope(idle,1.15,2.04,2.82,4.46)
      +.80*envelope(z,7.2,8.35,9.7,11.44);
    const relax=envelope(idle,1.22,2.38,3.54,5.45)
      +.84*envelope(z,6.65,7.79,10.36,12.17);
    const shift=(1-walk)*(sin(t*.72)*5.5+sin(t*.331)*3.1+9*look-9*dip);
    const settleIn=envelope(idle,-.58,.075,.15,1.09);
    const roll=walk*sin(gait*.5+.45);
    const foreY=walk*(8.9*cos(gait-.39)+1.55*sin(2*gait)) -air*2.7+settleIn*6+5*dip-3*look;
    const hindY=walk*(-9.6*cos(gait+.065)+1.3*sin(2*gait-.4))+.92*air-3.8*settleIn-4*dip+4*look;
    const reach=1-smooth(last-2.1,last+1.75,q);
    const nod=-.305*reach+walk*(-.035*cos(gait-.85)-.008*sin(gait*2))-.674*dip
      -.038*settleIn+.016*sin(t*1.35)+.011*sin(1.11*t+.38)+.042*blast+.043*look;
    const ear=envelope((t+.33)%5.71,1.01,1.16,1.24,1.6)-.54*envelope(t%8.82,3.8,4,4.23,4.58);
    const blink=max(envelope((t+.42)%4.97,1.22,1.31,1.34,1.45),envelope(sn,-.08,.04,.12,.32));
    const swish=envelope((t+.2)%8.37,3.7,4.52,4.68,6.34);
    const p={t,q,idle,walk,dip,blast,sn,ear,blink,swish,air,roll,sway:shift,
      foreY,hindY,nod,look,relax,reach,travel:travel(q),legs:[]};
    for(let i=0;i<4;i++)p.legs.push(solve(p,i));
    return p;
  }
  // Solve the folded foreleg / hock analytically. Both links keep their
  // bind length: an extended foot carries its shoulder, never scales a shin.
  function solve(p,i) {
    const l=legs[i],f=sole(l,p,i),fore=i<2;
    const ac=cos(f.pastern),as=sin(f.pastern);
    const ax=f.x+(l.ax-l.hx)*ac-(l.ay-l.hy)*as;
    const ay=f.y+(l.ax-l.hx)*as+(l.ay-l.hy)*ac;
    const rootX=l.x+p.sway*.75+34*Math.tanh((ax-l.ax)/131)
      +(fore?-1:1)*p.roll*3-(fore?9:5)*f.lift;
    const dx=ax-rootX;
    const fold=fore?envelope(f.u,.052,.485,.509,.901):envelope(f.u,.025,.5,.534,.917);
    const bend=(fore?.041+.049*f.load:(i===2?.468:.311)+.125*f.load)
      +[1.035,.85,.58,.815][i]*fold*f.extent
      +(i===2?.18:i===3?-.054:0)*p.relax;
    const span2=l.a*l.a+l.b*l.b+2*l.a*l.b*cos(bend);
    const rootY=ay-Math.sqrt(span2-dx*dx);
    const dy=ay-rootY,d=Math.hypot(dx,dy);
    const along=(l.a*l.a-l.b*l.b+d*d)/(2*d);
    const normal=(fore?-1:1)*Math.sqrt(max(0,l.a*l.a-along*along));
    const kx=rootX+(along*dx+normal*dy)/d;
    const ky=rootY+(along*dy-normal*dx)/d;
    const upper=Math.atan2(ky-rootY,kx-rootX)-l.bind;
    const lower=Math.atan2(ay-ky,ax-kx)-l.cannon;
    return {rootX,rootY,kx,ky,ax,ay,upper,lower,foot:f};
  }

  function legPoint(x,y,p,id) {
    const src=legs[id],dst=p.legs[id];
    // Map both sides of each hinge with a blended rotation, but don't
    // shorten a bone by interpolating between two rotated points.
    const delta=y-src.ky,after=max(0,delta);
    const a=(delta-after)/(src.ky-600),b=after/(src.ay-src.ky);
    const centre=src.kx+(src.kx-src.x)*a+(src.ax-src.kx)*b;
    const angle=lerp(dst.upper,dst.lower,smooth(src.ky-53,src.ky+53,y))*smooth(600,670,y);
    let xx=dst.kx+(dst.kx-dst.rootX)*a+(dst.ax-dst.kx)*b+(x-centre)*cos(angle);
    let yy=dst.ky+(dst.ky-dst.rootY)*a+(dst.ay-dst.ky)*b+(x-centre)*sin(angle);
    if(y<670){
      const base=bodyPoint(x,600,p),w=1-smooth(600,670,y);
      xx+=w*(base[0]-(dst.rootX+x-src.x)); yy+=w*(base[1]-dst.rootY);
    }
    if(y<src.ay-42)return [xx,yy];
    const f=dst.foot,c=cos(f.pastern),s=sin(f.pastern);
    const px=dst.ax+(x-src.ax)*c-(y-src.ay)*s;
    const py=dst.ay+(x-src.ax)*s+(y-src.ay)*c;
    const w=smooth(src.ay-42,src.ay+36,y);
    xx=lerp(xx,px,w); yy=lerp(yy,py,w);
    if(y<src.hy-91)return [xx,yy];
    const toe=smooth(src.hy-91,src.hy-36,y);
    const dx=x-src.hx,dy=y-src.hy;
    return [lerp(xx,f.x+dx*cos(f.r)-dy*sin(f.r),toe),
            lerp(yy,f.y+dx*sin(f.r)+dy*cos(f.r),toe)];
  }
  function bodyPoint(x,y,p) {
    const {t,air,walk,roll,nod,dip,blast,look}=p;
    const hip=smooth(418,922,x);
    const ribs=smooth(285,443,y)*(1-smooth(500,640,y));
    let px=x+p.sway+(hip-.5)*roll*8+(x-540)*.007*ribs*air;
    let py=y+lerp(p.foreY,p.hindY,hip)+ribs*air*5.5;
    // The barrel fills at the flank rather than bobbing as a rigid unit.
    const flank=smooth(394,551,x)*(1-smooth(695,805,x))*smooth(438,576,y);
    py+=flank*(7.1*air+2.6*sin(t*.89)-5.6*blast);
    if(x<799 && y<480){
      // A flexible neck, a rigid skull, and a second hinge at the poll.
      const jaw=(1-smooth(180,259,x))*(1-smooth(321,365,y));
      const neck=(1-smooth(197,498,y+x*.197))*(1-smooth(525,799,x));
      const amount=max(jaw,neck);
      const face=jaw*(.069*dip+.089*p.reach-.024*walk*sin(Math.PI*p.q-.6)+.036*blast-.126*look);
      const hx=x-176,hy=y-113;
      const xx=176+hx*cos(face)-hy*sin(face);
      const yy=113+hx*sin(face)+hy*cos(face);
      const rot=nod*amount;
      px+=337+(xx-337)*cos(rot)-(yy-355)*sin(rot)-x+dip*16*amount;
      py+=355+(xx-337)*sin(rot)+(yy-355)*cos(rot)-y+dip*22*amount;
      const muzzle=jaw*smooth(126,280,y);
      px+=muzzle*(19*look-6*blast)+amount*walk*9*sin(Math.PI*p.q+.22);
      py+=muzzle*(8*look+4*blast);
      const near=smooth(115,150,x);
      const flick=((near-.35)*p.ear*1.41+look*(near*1.3-.67))*(1-smooth(14,86,y))*(1-smooth(159,190,x));
      px+=flick*18;py+=flick*2;
      const loose=smooth(171,422,x-y*.44)*(1-smooth(244,359,y))*(1-smooth(670,799,x));
      px+=loose*(8*sin(t*3.6-x*.017+y*.011)+8*p.roll);
      py+=loose*(15*sin(t*4.0-x*.013+y*.021)+5*sin(t*7.7-x*.027)+12*p.roll);
    }
    if(y>404 && x<1108){
      // Transfer the stride into the shoulder plates and haunches. Feather
      // between the two limbs before they split at the mesh's visible seam.
      const rear=x>600,id=rear?2:0,L=p.legs[id],R=p.legs[id+1];
      const side=clamp((x-legs[id].x)/(legs[id+1].x-legs[id].x));
      const end=rear?smooth(625,824,x)*(1-smooth(1024,1108,x)):1-smooth(413,576,x);
      const fw=smooth(404,600,y)*end;
      const reach=lerp(L.rootX-legs[id].x,R.rootX-legs[id+1].x,side);
      px=lerp(px,x+reach,fw);
      py=lerp(py,y-600+lerp(L.rootY,R.rootY,side),fw);
    }
    if(x>986){
      const w=smooth(986,1210,x)*smooth(257,435,y);
      const length=clamp((x-1000+(y-331)*.49)/694);
      const gust=sin(t*2.25-length*5.2+.49)+.37*sin(t*5.1-length*6.8);
      const twist=p.swish*sin(4.05*t-length*4.34);
      const follow=walk*sin(p.q*1.571-length*3.05);
      px+=w*length*(gust*40+walk*14+twist*49+28*follow);
      py+=w*length*(gust*18-11-60*p.swish-46*walk+twist*22+sin(t*3.2-x*.015)*13-24*follow);
    }
    return [px,py];
  }
  return {pose,contacts,events,settle,bodyPoint,legPoint,legs,travel};
})();
