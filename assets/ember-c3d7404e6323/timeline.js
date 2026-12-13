/* A silent single-track fragmented MP4. The first 170 frames are played once.
 * Each subsequent pass appends the two standing performances to the same clock.
 * Neither a timer, a second video nor scroll position advances the film. */
'use strict';
window.EquusTimeline = (film, requestPlay) => {
  const codec = 'video/mp4; codecs="avc1.640029"';
  const horizon = film.getAttribute('poster');
  const loopTime = 170 / 24, cycle = 656 / 24;
  const streamable = location.protocol !== 'file:' && window.MediaSource?.isTypeSupported(codec);
  const fragments = [];
  let generation = 0, url = '', loaded = false, started = false, native = false;
  let source, track, next = 0, repeat = 0, fetching, minimum = 0, firstIdle = -1;

  // Fetch once, append complete fragments as they arrive. Keep the fMP4 init and
  // the decodable fragments for replay. Locate the exact idle keyframe by PTS.
  async function load() {
    const response = await fetch(film.dataset.src, {signal:fetching.signal});
    if (!response.ok || !response.body) throw Error('Video not available');
    const reader = response.body.getReader();
    let data = new Uint8Array(4 * 1024 * 1024), length = 0, pos = 0;
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      if (length + value.length > data.length) {
        const bigger = new Uint8Array(Math.max(data.length*2,length + value.length));
        bigger.set(data); data = bigger;
      }
      data.set(value,length); length += value.length;
      while (pos + 8 <= length) {
        const dv = new DataView(data.buffer,pos);
        const size = dv.getUint32(0), type = dv.getUint32(4);
        if (size < 8 || size > 1e7) throw Error('Unexpected MP4 box');
        if (pos + size > length) break;
        if (type === 0x6d6f6f66) { // moof; tfdt holds decode time in 24,000 Hz
          for(let j=12;j<=size-16;j++) {
            if (dv.getUint32(j)!==0x74666474) continue;
            const ticks = dv.getUint32(j + (dv.getUint8(j+4)===1 ? 12 : 8));
            if(ticks===170000) firstIdle=fragments.length;
            break;
          }
        }
        pos += size;
        if (type !== 0x6d646174) continue; // mdat closes a decodable chunk
        fragments.push(data.slice(0,pos));
        data.copyWithin(0,pos,length); length -= pos; pos = 0;
        pump();
      }
    }
    if (firstIdle < 1 || fragments.length - firstIdle !== 56 || length) throw Error('Truncated film');
    loaded = true;
    pump();
  }
  function pump() {
    if (native || !track || track.updating || source.readyState !== 'open') return;
    try {
      // Start with at least 1.25s already received, not a few dozen frames
      // that could run out before the second portion crosses the network.
      if (!next && fragments.length < 3) return;
      if (!next) {
        const head = new Uint8Array(fragments[0].length + fragments[1].length + fragments[2].length);
        let pos = 0;
        while (next < 3) {
          const part = fragments[next++];
          head.set(part,pos); pos+=part.length;
        }
        track.appendBuffer(head);
        return;
      }
      const t = film.currentTime;
      // Retain a little behind the playhead, not an ever-growing film.
      if (t - minimum > 36) {
        minimum = t - 8;
        track.remove(0,minimum);
        return;
      }
      // Reuse the compressed bytes in small pieces. No per-cycle allocation
      // of the entire movie or synchronous seek on the last displayed frame.
      if (repeat && track.buffered.length && track.buffered.end(track.buffered.length-1)-t>13) return;
      if (next === fragments.length) {
        if (!loaded || loopTime + cycle * (1 + repeat) - t >= 11) return;
        track.timestampOffset = (++repeat) * cycle;
        next = firstIdle;
      }
      track.appendBuffer(fragments[next++]);
    } catch {fallback();}
  }
  function attach() {
    const id = ++generation;
    if (url) URL.revokeObjectURL(url);
    source = new MediaSource();
    track = null; next = repeat = minimum = 0;
    source.addEventListener('sourceopen', () => {
      if (id !== generation || native || track) return;
      try {
        track = source.addSourceBuffer(codec);
        track.addEventListener('updateend',()=>{if(id===generation) pump();});
        track.addEventListener('error',()=>{if(id===generation) fallback();});
        pump();
      } catch {fallback();}
    }, {once:true});
    url = URL.createObjectURL(source);
    film.src = url;
    requestPlay();
  }
  function fallback() {
    if (native) return;
    native = true; generation++;
    const t = film.currentTime;
    fetching?.abort();
    if (url) URL.revokeObjectURL(url);
    film.src = film.dataset.src;
    if (t > .05) film.addEventListener('loadedmetadata',()=>{
      film.currentTime = t < loopTime ? t : loopTime + (t - loopTime) % cycle;
    },{once:true});
    requestPlay();
  }
  film.addEventListener('timeupdate',pump);
  film.addEventListener('error',()=>{if (started && !native) fallback();});
  film.addEventListener('ended',()=>{
    if (!native) return;
    film.currentTime = loopTime;
    requestPlay();
  });
  return {
    get started(){return started;},
    start() {
      if (started) return;
      started = true;
      film.muted = true;
      if(film.getAttribute('poster')!==horizon) film.poster = horizon;
      if (!streamable) return fallback();
      fetching = new AbortController();
      attach();
      if (!native) load().catch(fallback);
    },
    replay() {
      if (!started) return this.start();
      if (!native && (minimum || (track?.buffered.length && track.buffered.start(0)>.01))) {
        attach();
      } else {
        film.currentTime = 0;
        requestPlay();
      }
    }
  };
};
