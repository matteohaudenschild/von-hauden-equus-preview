/* A continuous GPU-particle transformation: HH seal -> dust -> vortex -> horse.
 * Every grain keeps its identity from the monogram to the original artwork.
 * The motion is choreographed analytically, so replay and fixed-time QA agree.
 */
(() => {
  'use strict';
  const DURATION = 6.8;
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = (a, b, t) => { const p = clamp((t - a) / (b - a)); return p*p*(3-2*p); };

  // An original, provisional interlocking HH mark. Rectangles form serif letters.
  // Coordinates match brand/hh-monogram.svg; this is not an existing approved mark.
  function letter(x, y, w, h) {
    const stem = .105, serif = .21, cap = .033;
    return [[x+.045,y,stem,h], [x+w-.15,y,stem,h],
      [x+.12,y+h*.46,w-.24,.064], [x,y,serif,cap], [x+w-serif,y,serif,cap],
      [x,y+h-cap,serif,cap], [x+w-serif,y+h-cap,serif,cap]];
  }
  const strokes = [...letter(-.55,-.58,.59,1.02), ...letter(-.04,-.40,.59,1.02)];
  function inMark(x, y) {
    const r = Math.hypot(x,y);
    return Math.abs(r - .96) < .009 || strokes.some(([a,b,w,h]) => x>=a && x<=a+w && y>=b && y<=b+h);
  }
  function randomGenerator() {
    let seed = 0x48415544;
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function makeParticles(canvas, count) {
    const {width, height} = canvas;
    const rgba = canvas.getContext('2d', {willReadFrequently:true}).getImageData(0,0,width,height).data;
    const cdf = new Float64Array(width*height);
    let total = 0;
    for (let i=0; i<cdf.length; i++) {
      const density = 1-smooth(.02,.70,rgba[i*4]/255);
      const y = Math.floor(i/width)/height;
      total += Math.pow(density,1.15)*(1-smooth(.91,.99,y));
      cdf[i] = total;
    }
    if (!(total>0)) throw new Error('No horse silhouette in the density map');
    const random = randomGenerator(), data = new Float32Array(count*8);
    for (let i=0; i<count; i++) {
      let x,y;
      do { x=random()*2-1; y=random()*2-1; } while (!inMark(x,y));
      let low=0, high=cdf.length-1;
      const sample=random()*total;
      while (low<high) { const mid=(low+high)>>>1; if(cdf[mid]<sample) low=mid+1; else high=mid; }
      const offset=i*8;
      data[offset]=x; data[offset+1]=y;
      data[offset+2]=(low%width+random())/width;
      data[offset+3]=(Math.floor(low/width)+random())/height;
      for(let j=4;j<8;j++) data[offset+j]=random();
    }
    return data;
  }

  async function prepare(gl, densityCanvas, {signal}={}) {
    if(signal?.aborted) throw new DOMException('Aborted','AbortError');
    const count = (window.innerWidth || 1920)<600 ? 42000 : 72000;
    const smokeCount = Math.floor(count/24);
    const shaders=[], programs=[], buffers=[];
    let disposed=false;
    function dispose() {
      if(disposed) return;
      disposed=true;
      buffers.forEach(b=>gl.deleteBuffer(b));
      shaders.forEach(s=>gl.deleteShader(s));
      programs.forEach(p=>gl.deleteProgram(p));
    }
    function compile(type, source) {
      const s=gl.createShader(type); shaders.push(s);
      gl.shaderSource(s,source); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    function program(vertex, fragment, uniformNames) {
      const p=gl.createProgram(); programs.push(p);
      gl.attachShader(p,compile(gl.VERTEX_SHADER,vertex));
      gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fragment));
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const uniforms={}; uniformNames.forEach(n=>uniforms[n]=gl.getUniformLocation(p,n));
      return {program:p, uniforms};
    }
    const noiseGLSL=`
      float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
    `;
    try {
      const atmosphere=program(`
        attribute vec2 aPosition;
        void main(){gl_Position=vec4(aPosition,0.,1.);}
      `,`
        precision highp float;
        uniform vec2 uResolution;
        uniform float uTime;
        ${noiseGLSL}
        void main(){
          vec2 uv=gl_FragCoord.xy/uResolution;
          vec2 p=(gl_FragCoord.xy-uResolution*.5)/min(uResolution.x,uResolution.y);
          float glow=exp(-dot(p,p)*3.);
          float grain=hash(gl_FragCoord.xy+floor(uTime*12.));
          float cloud=noise(uv*7.+vec2(uTime*.055,-uTime*.03));
          vec3 ink=vec3(.025,.027,.030)+glow*vec3(.034,.031,.025)+(grain-.5)*.008+cloud*.006;
          gl_FragColor=vec4(ink,1.-smoothstep(2.75,4.85,uTime));
        }
      `,['uResolution','uTime']);
      const particles=program(`
        precision highp float;
        attribute vec2 aLogo;
        attribute vec2 aHorse;
        attribute vec4 aSeed;
        uniform vec2 uResolution;
        uniform vec4 uRect;
        uniform float uDpr;
        uniform float uTime;
        uniform float uReveal;
        uniform float uLayer;
        uniform float uMaxPointSize;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vSmoke;
        varying float vSeed;
        const float TAU=6.28318530718;
        // Analytic curl of a three-component potential: coherent, divergence-free eddies.
        vec3 curl(vec3 p,float t){
          float ax=cos(1.3*p.y+1.1*p.z+t);
          float ay=cos(1.2*p.z+1.7*p.x-t*.7);
          float az=cos(1.5*p.x+1.4*p.y+t*.6);
          return vec3(1.4*az-1.2*ay,1.1*ax-1.5*az,1.7*ay-1.3*ax);
        }
        void main(){
          float t=uTime;
          float unit=min(uResolution.x,uResolution.y);
          float radius=min(unit*.175,172.*uDpr);
          vec2 screenCenter=uResolution*.5;
          vec3 logo=vec3(aLogo*radius,(aSeed.z-.5)*1.3*uDpr);
          float turn=smoothstep(.95,2.5,t)*TAU;
          float c=cos(turn),s=sin(turn);
          logo=vec3(c*logo.x+s*logo.z,logo.y,-s*logo.x+c*logo.z);
          float roll=-smoothstep(1.25,2.55,t)*.32;
          logo.xy=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*logo.xy;
          logo.y-=unit*.025;

          float phase=aSeed.x;
          float arm=floor(aSeed.w*2.);
          float spin=max(t-1.35,0.);
          float theta=phase*TAU*1.65+arm*TAU/2.+spin*(1.05+2.0*(1.-phase));
          theta+=(aSeed.y-.5)*(.16+.24*phase);
          float r=radius*(.20+2.35*pow(phase,.68));
          float width=(aSeed.y+aSeed.z-1.)*radius*(.16+.44*phase);
          vec3 vortex=vec3(cos(theta)*(r+width),sin(theta)*(r+width)*.55,sin(theta)*r*.58);
          vortex.z+=(aSeed.z-.5)*radius*.46;
          vortex.xy=mat2(.970,-.243,.243,.970)*vortex.xy;
          vec3 field=curl(vortex/(radius*.53),t*.70);
          field+=curl(vortex/(radius*.24)+7.1,t*.9)*.36;
          vortex+=field*radius*(.055+.075*aSeed.w);
          vec2 horseCenter=uRect.xy+uRect.zw*vec2(.64,.46)-screenCenter;
          vortex.xy+=horseCenter*smoothstep(3.15,5.2,t)*.48;
          vortex.y-=unit*.025;

          // Each individual point leaves the seal, turns in the vortex, then finds its target.
          float release=smoothstep(1.55+aSeed.y*.65,2.65+aSeed.y*.35,t);
          vec3 world=mix(logo,vortex,release);
          float delay=(1.-aHorse.x)*.48+aSeed.z*.38;
          float gather=smoothstep(3.65+delay,5.35+delay*.36,t);
          vec3 target=vec3(uRect.xy+aHorse*uRect.zw-screenCenter,0.);
          vec3 bridge=curl(vec3(aHorse*5.,aSeed.z*3.),t*.65)*radius*.19;
          world=mix(world,target,gather)+bridge*sin(gather*3.14159265);
          float free=release*(1.-gather);
          world.z+=(aSeed.y-.5)*radius*.25*free;
          float perspective=(1100.*uDpr)/(1100.*uDpr+world.z);
          vec2 screen=world.xy*perspective+screenCenter;
          gl_Position=vec4(screen.x/uResolution.x*2.-1.,1.-screen.y/uResolution.y*2.,0.,1.);

          float paper=smoothstep(2.75,4.85,t);
          float pigment=smoothstep(.22+aSeed.y*.35,.48+aSeed.y*.35,paper);
          vec3 light=mix(vec3(.66,.61,.51),vec3(.96,.93,.85),aSeed.z);
          vec3 dark=mix(vec3(.055,.054,.052),vec3(.15,.135,.115),aSeed.z*.45);
          vColor=mix(light,dark,pigment);
          float born=smoothstep(.05,.65,t);
          float coreSize=mix(.83,1.65,pow(aSeed.w,3.));
          float defocus=abs(world.z)/max(radius,1.);
          float size=coreSize*(1.+defocus*.65)*mix(1.,2.15,gather)*uDpr*perspective;
          float opacity=mix(.52,.90,aSeed.z)*born*(1.-uReveal);
          if(uLayer>.5){
            size=(24.+aSeed.w*42.)*uDpr*perspective;
            opacity=.080*smoothstep(1.70,2.55,t)*(1.-smoothstep(4.35,5.75,t));
            vColor=mix(vec3(.60,.54,.44),vec3(.055,.055,.053),pigment);
          }
          gl_PointSize=clamp(size,1.,uMaxPointSize);
          vAlpha=opacity;
          vSmoke=uLayer;
          vSeed=aSeed.x;
        }
      `,`
        precision highp float;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vSmoke;
        varying float vSeed;
        ${noiseGLSL}
        void main(){
          if(vAlpha<.0001) discard;
          vec2 p=gl_PointCoord*2.-1.;
          float r=dot(p,p);
          if(r>1.) discard;
          float falloff=1.-smoothstep(.18,1.,r);
          if(vSmoke>.5){
            float fibres=noise(p*4.+vSeed*17.)*.65+noise(p*9.-vSeed*12.)*.35;
            falloff=exp(-r*4.5)*(1.-smoothstep(.55,1.,r))*mix(.40,1.,fibres);
          }
          gl_FragColor=vec4(vColor,vAlpha*falloff);
        }
      `,['uResolution','uRect','uDpr','uTime','uReveal','uLayer','uMaxPointSize']);
      const quad=gl.createBuffer(); buffers.push(quad);
      gl.bindBuffer(gl.ARRAY_BUFFER,quad);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
      const grains=gl.createBuffer(); buffers.push(grains);
      gl.bindBuffer(gl.ARRAY_BUFFER,grains);
      gl.bufferData(gl.ARRAY_BUFFER,makeParticles(densityCanvas,count),gl.STATIC_DRAW);
      const quadLocation=gl.getAttribLocation(atmosphere.program,'aPosition');
      const attributes=['aLogo','aHorse','aSeed'].map(n=>gl.getAttribLocation(particles.program,n));
      const range=gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
      const maxPointSize=range?.[1] || 64;
      if(signal?.aborted) throw new DOMException('Aborted','AbortError');
      return {
        duration:DURATION,
        stats:Object.freeze({particles:count,smoke:smokeCount}),
        reveal:time=>smooth(5.45,6.70,time),
        draw({time,rect,width,height,dpr}){
          if(disposed || time>=DURATION) return;
          const t=Math.max(time,0);
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
          if(t<4.85){
            gl.useProgram(atmosphere.program);
            gl.bindBuffer(gl.ARRAY_BUFFER,quad);
            gl.enableVertexAttribArray(quadLocation);
            gl.vertexAttribPointer(quadLocation,2,gl.FLOAT,false,0,0);
            gl.uniform2f(atmosphere.uniforms.uResolution,width,height);
            gl.uniform1f(atmosphere.uniforms.uTime,t);
            gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
            gl.disableVertexAttribArray(quadLocation);
          }

          gl.useProgram(particles.program);
          gl.bindBuffer(gl.ARRAY_BUFFER,grains);
          attributes.forEach((a,i)=>{
            gl.enableVertexAttribArray(a);
            gl.vertexAttribPointer(a,i===2?4:2,gl.FLOAT,false,32,i*8);
          });
          const U=particles.uniforms;
          gl.uniform2f(U.uResolution,width,height);
          gl.uniform4f(U.uRect,...rect);
          gl.uniform1f(U.uDpr,dpr);
          gl.uniform1f(U.uTime,t);
          gl.uniform1f(U.uReveal,smooth(5.45,6.70,t));
          gl.uniform1f(U.uMaxPointSize,maxPointSize);
          if(t>1.70 && t<5.75){
            gl.uniform1f(U.uLayer,1);
            gl.drawArrays(gl.POINTS,0,smokeCount);
          }
          gl.uniform1f(U.uLayer,0);
          gl.drawArrays(gl.POINTS,0,count);
          attributes.forEach(a=>gl.disableVertexAttribArray(a));
          gl.disable(gl.BLEND);
        },
        dispose
      };
    } catch(error){dispose();throw error;}
  }
  window.HorseArrival=Object.freeze({prepare});
})();
