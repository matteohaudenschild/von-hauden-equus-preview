/* Software skinning for browsers without WebGL2. Use the same articulated
 * pose and UV seams as the GPU. Shared half-open scanlines avoid the fine
 * bright grid that clipped anti-aliased Canvas triangles would leave. */
'use strict';
window.canvasForge = (canvas,horse,back) => {
  const M=window.HorseMotion, ctx=canvas.getContext('2d',{alpha:false});
  const surface=document.createElement('canvas'), screen=surface.getContext('2d');
  const texture=document.createElement('canvas');
  texture.width=1536; texture.height=1024;
  const source=texture.getContext('2d',{willReadFrequently:true});
  source.drawImage(horse,0,0,1536,1024);
  const pixels=new Uint32Array(source.getImageData(0,0,1536,1024).data.buffer);
  texture.width=texture.height=1;
  const nodes=[],faces=[];
  function grid(id,cols,rows,point){
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const z=nodes.length,[u,v]=point(i/cols,j/rows);
      nodes.push({u,v,id,x:0,y:0});
      if(i&&j)faces.push(z-cols-2,z-cols-1,z,z-cols-2,z,z-1);
    }
  }
  const fore=y=>Math.max(274,318-.19*(y-600));
  const rear=y=>Math.min(946,904+.39*(y-600));
  const end=y=>Math.min(1192,1085+.49*(y-600));
  function limb(id,a,b){
    grid(id,id===-1?11:3,17,(u,v)=>{
      const y=600+424*v,l=typeof a==='function'?a(y):a,r=typeof b==='function'?b(y):b;
      return [l+u*(r-l),y];
    });
  }
  limb(0,70,fore);limb(2,693,rear);limb(-1,end,1536);
  limb(1,fore,459);limb(3,rear,end);
  grid(-1,37,18,(u,v)=>[1536*u,600*v]);
  let buf,image,stride,rows;
  const mask=0xff00ff;
  // Two packed channels at once; 8-bit subpixel weights retain clean metal
  // highlights when a motion is much smaller than a physical display pixel.
  function mix(a,b,f){
    const r=256-f;
    return (((a&mask)*r+(b&mask)*f)>>>8 & mask) |
      ((((a>>>8)&mask)*r+((b>>>8)&mask)*f)&0xff00ff00);
  }
  function triangle(a,b,c){
    let s;
    if(b.y<a.y){s=a;a=b;b=s;}
    if(c.y<a.y){s=a;a=c;c=s;}
    if(c.y<b.y){s=b;b=c;c=s;}
    const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
    const area=bx*cy-cx*by;
    if(Math.abs(area)<.00001)return;
    const du=((b.u-a.u)*cy-(c.u-a.u)*by)/area;
    const dv=((b.v-a.v)*cy-(c.v-a.v)*by)/area;
    const duY=((c.u-a.u)*bx-(b.u-a.u)*cx)/area;
    const dvY=((c.v-a.v)*bx-(b.v-a.v)*cx)/area;
    const stop=Math.min(rows,Math.ceil(c.y-.5));
    for(let row=Math.max(0,Math.ceil(a.y-.5));row<stop;row++){
      const y=row+.5,dy=y-a.y;
      const left=a.x+cx*dy/cy;
      const right=y<b.y?a.x+bx*dy/by:b.x+(c.x-b.x)*(y-b.y)/(c.y-b.y);
      const first=Math.max(0,Math.ceil(Math.min(left,right)-.5));
      const last=Math.min(stride,Math.ceil(Math.max(left,right)-.5));
      const dx=first+.5-a.x;
      let u=a.u-.5+dx*du+dy*duY,v=a.v-.5+dx*dv+dy*dvY;
      for(let k=row*stride+first,j=first;j<last;j++,k++,u+=du,v+=dv){
        const x=u|0,y=v|0;
        if(x<0||x>=1535||y<0||y>=1023)continue;
        const n=y*1536+x, fx=((u-x)*256)&255,fy=((v-y)*256)&255;
        const fg=mix(mix(pixels[n],pixels[n+1],fx),mix(pixels[n+1536],pixels[n+1537],fx),fy);
        if((fg>>>24)>(buf[k]>>>24)*.54)buf[k]=fg;
      }
    }
  }
  function glow(x,y,rx,ry,c){
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,c);g.addColorStop(1,'transparent');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  return (pose,layout)=>{
    const {w,h,x,y,z,base}=layout,dx=canvas.width/w,dy=canvas.height/h;
    ctx.setTransform(dx,0,0,dy,0,0);
    const sw=back.width*Math.min(1,Math.max(.39,w/h*.65)),sx=(back.width-sw)/2;
    const sy=back.height*.759;
    ctx.drawImage(back,sx,0,sw,sy,0,0,w,base+1);
    ctx.drawImage(back,sx,sy,sw,back.height*.229,0,base,w,h-base);
    if(x>w+12)return;
    ctx.translate(x,y);ctx.scale(z,z);
    glow(692,998,728,38,'rgba(4,0,0,.89)');
    for(let i=0;i<4;i++){
      const f=pose.legs[i].foot, home=M.legs[i].hy, air=Math.min(1,(home-f.y)/74);
      glow(f.x-5,home,99+30*air,13+7*air,'rgba(0,0,0,'+(.99-air*.7)+')');
    }
    const [hx,hy]=M.bodyPoint(300,94,pose);
    glow(hx+159,hy+40,344,217,'rgba(255,97,5,'+(.35+.05*Math.sin(pose.t*4.2))+')');
    const factor=Math.min(.659,Math.max(.27,z*dx));
    const target=Math.ceil(1860*factor);
    if(target!==stride){
      stride=surface.width=target;rows=surface.height=Math.ceil(1200*factor);
      image=screen.createImageData(stride,rows);buf=new Uint32Array(image.data.buffer);
    }
    buf.fill(0);
    for(const n of nodes){
      const point=n.id<0?M.bodyPoint(n.u,n.v,pose):M.legPoint(n.u,n.v,pose,n.id);
      n.x=(point[0]+142)*factor;n.y=(point[1]+116)*factor;
    }
    for(let i=0;i<faces.length;i+=3)triangle(nodes[faces[i]],nodes[faces[i+1]],nodes[faces[i+2]]);
    screen.putImageData(image,0,0);
    ctx.drawImage(surface,-142,-116,stride/factor,rows/factor);
    if(pose.blink>.01){
      const eye=M.bodyPoint(128,140,pose);
      ctx.globalAlpha=pose.blink;glow(eye[0],eye[1],19,13,'#140801');ctx.globalAlpha=1;
    }
  };
};
