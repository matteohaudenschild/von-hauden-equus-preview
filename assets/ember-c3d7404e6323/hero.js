'use strict';
(() => {
  const get = id=>document.getElementById(id);
  const film = get('film'), motion = get('motion'), replay = get('replay');
  const sound = get('sound'), studio = get('studio'), about = get('about');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const time = window.EquusTimeline(film,play);
  let wantsMotion = !reduced.matches && !navigator.connection?.saveData;
  if (!wantsMotion) film.poster = film.dataset.rest;
  // Prime the decoder immediately, but let the first paint and type reveal
  // settle before the very first stride. Never delay manual playback.
  let opening = wantsMotion, warmup = 0, lastPaint = 0, steady = 0;
  const readyBy = performance.now() + 1350;
  function ready(t) {
    warmup = 0;
    if (!active()) return;
    steady = t-lastPaint < 42 ? steady+1 : 0;
    lastPaint = t;
    if (t < readyBy && (steady < 3 || t < readyBy - 900)) {
      warmup = requestAnimationFrame(ready);
    } else {opening = false; play();}
  }
  let audio, gain, buffer, source, wantsSound = false;
  let toastId, failed = false;
  const active = ()=>wantsMotion && !document.hidden && !about.open && !failed;
  function notice(msg) {
    clearTimeout(toastId);
    get('notice').textContent = msg;
    toastId = setTimeout(()=> {get('notice').textContent = '';},4000);
  }
  function play() {
    if (!active()) return;
    if (opening) {
      if (!warmup) warmup = requestAnimationFrame(ready);
      return;
    }
    film.play().catch(e=>{
      if (e.name === 'AbortError' || !active()) return;
      if (e.name === 'NotAllowedError') {wantsMotion = false; film.poster=film.dataset.rest; update();}
    });
  }
  function update() {
    const label = wantsMotion ? 'Animation pausieren' : 'Animation abspielen';
    motion.title = label;
    motion.setAttribute('aria-label',label);
    motion.toggleAttribute('data-still',!wantsMotion);
    if (!active()) film.pause();
    else if (!time.started) time.start();
    else if (film.paused) play();
    wake();
  }
  film.addEventListener('error',()=>{
    // If MediaSource has already switched to a native retry, let it load first.
    if (!film.error || film.src.startsWith('blob:')) return;
    failed = true; wantsMotion = false;
    film.poster = film.dataset.rest;
    notice('Der Film konnte nicht geladen werden. Zum erneuten Laden auf Play drücken.');
    update();
  });
  motion.addEventListener('click',()=>{
    opening=false;
    if (failed) {failed=false;film.load();}
    wantsMotion = !wantsMotion; update();
  });
  replay.addEventListener('click',()=>{
    opening=false;
    if (failed) {failed=false;film.load();}
    wantsMotion = true; time.replay(); update();
  });
  studio.addEventListener('click',()=>{about.showModal();update();});
  about.addEventListener('close',update);
  about.addEventListener('click',e=>{if(e.clientX < about.getBoundingClientRect().left) about.close();});
  reduced.addEventListener('change',()=>{wantsMotion=!reduced.matches;update();});
  window.addEventListener('pageshow',update);
  document.addEventListener('visibilitychange',()=>{update();level();});
  document.addEventListener('keydown',e=>{
    if (e.code==='Space' && !about.open && e.target===document.body) {e.preventDefault();motion.click();}
  });

  // Ambient sound is never fetched, decoded or played without a gesture.
  function level() {
    sound.setAttribute('aria-pressed',String(wantsSound));
    sound.setAttribute('aria-label',wantsSound?'Klang ausschalten':'Klang einschalten');
    get('sound-label').textContent = wantsSound?'Sound an':'Sound aus';
    if (!gain) return;
    const on = wantsSound && !document.hidden;
    gain.gain.cancelScheduledValues(audio.currentTime);
    gain.gain.setTargetAtTime(on ? .76 : 0,audio.currentTime,on ? .30 : .06);
    if(!on) setTimeout(()=>{if(!wantsSound||document.hidden) audio.suspend().catch(()=>{});},450);
    else audio.resume().catch(()=>{});
  }
  sound.addEventListener('click',async ()=>{
    wantsSound=!wantsSound;
    if(!wantsSound) return level();
    try {
      if(!audio) {
        audio=new (window.AudioContext||window.webkitAudioContext)();
        gain=audio.createGain();gain.gain.value=0;gain.connect(audio.destination);
      }
      level();
      await audio.resume();
      if (!buffer) buffer=fetch(sound.dataset.src).then(r=>r.arrayBuffer()).then(b=>audio.decodeAudioData(b));
      const decoded=await buffer;
      if(source||!wantsSound) return;
      source=audio.createBufferSource(); source.buffer=decoded; source.loop=true;
      source.connect(gain); source.start();
    } catch {
      buffer=null; wantsSound=false;level();notice('Der Klang konnte nicht geladen werden.');
    }
  });

  // Sparse airborne cinders. Their clock is independent of the recorded loop.
  const canvas=get('sparks'),ctx=canvas.getContext('2d',{alpha:true});
  const particles=Array.from({length:136},(_,i)=>({
    seed:Math.random(),x:Math.random()*1.04-.09,y:Math.random(),r:Math.random()**2,
    age:Math.random(),life:4+Math.random()*11,hot:i<36
  }));
  let w,h,scale,last=0,now=0,raf=0;
  function resize() {
    w=innerWidth;h=innerHeight;scale=Math.min(devicePixelRatio||1,2);
    canvas.width=w*scale;canvas.height=h*scale;
    ctx?.setTransform(scale,0,0,scale,0,0);
  }
  function draw(stamp) {
    raf=0;
    if(!active() || !ctx) {last=0;return;}
    if(last && stamp-last<22){wake();return;}
    now+=last?Math.min(stamp-last,80)*.001:0;last=stamp;
    ctx.clearRect(0,0,w,h);
    ctx.globalCompositeOperation='lighter';
    const unit=Math.max(.65,Math.min(w/1440,h/805));
    for(const p of particles){
      const life=(p.age+now/p.life)%1;
      const intensity=Math.sin(Math.PI*life)**2;
      const x=w*(p.x+life*(.055+.06*p.seed)) + unit*9*Math.sin(now*.63+p.seed*75);
      const y=h*((p.hot ? .99 : .99-p.y*.6)-life*(.25+.21*p.seed));
      const r=unit*(.37+1.18*p.r);
      const alpha=intensity*(.28+.47*p.r)*(.84+.16*Math.cos(p.seed*72+now*4.8));
      ctx.fillStyle='rgba(255,97,18,'+alpha*.28+')';
      ctx.beginPath();ctx.arc(x,y,r*2.7,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='rgba(255,158,66,'+alpha+')';
      ctx.beginPath();ctx.ellipse(x,y,r*.79,r*1.35,.76,0,Math.PI*2);ctx.fill();
    }
    wake();
  }
  function wake() {
    if(active()&&!raf&&ctx) raf=requestAnimationFrame(draw);
    if(!active()){cancelAnimationFrame(raf);raf=last=0;}
  }
  window.addEventListener('resize',resize);
  resize();update();
})();
