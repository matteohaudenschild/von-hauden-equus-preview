/* Von Hauden • gesture-unlocked spatial foley. No sounds are on timers:
   each contact and exhale is driven by the corresponding motion event. */
(() => {
  'use strict';
  const unit = x => Math.max(0, Math.min(1, x));
  const vary = spread => 1 + (Math.random() * 2 - 1) * spread;

  window.HorseSound = class HorseSound {
    constructor(baseURL, files) {
      this.files = files;
      this.base = baseURL;
      this.enabled = false;
      this.paused = false;
      this.voices = new Set();
    }

    async load(name, duration) {
      const response = await fetch(this.files ? this.files['sound/' + name + '.mp3'] : new URL(name + '.mp3', this.base));
      if (!response.ok) throw new Error('Audio: ' + response.status + ' ' + name);
      const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
      // Some MP3 decoders leave the LAME encoder + synthesis delay in place.
      const offset = buffer.duration > duration + .019 ? 1105 / 48000 : 0;
      return { buffer, offset };
    }

    async enable() {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Audio({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(this.ctx.destination);
      }
      clearTimeout(this.sleep);
      this.enabled = true;
      // Resume within the actual button gesture, before any network await.
      const unlock = this.ctx.resume();
      if (!this.loading) {
        this.loading = this.load('equine', 7).then(data => {
          this.cues = data;
        }).catch(error => {
          this.loading = null;
          throw error;
        });
      }
      try {
        await Promise.all([unlock, this.loading]);
      } catch (error) {
        this.mute();
        throw error;
      }
      if (!this.enabled) return;
      this.fade(.92);
      if (this.paused) this.suspend();
      // Do not hold up the first hoof strike on the larger ambience file.
      if (!this.air) {
        this.air = this.load('cinders', 32).then(({ buffer, offset }) => {
          const bed = this.ctx.createBufferSource();
          bed.buffer = buffer;
          bed.loop = true;
          bed.loopStart = offset;
          bed.loopEnd = offset + 32;
          const gain = this.ctx.createGain();
          gain.gain.value = 0;
          gain.gain.setTargetAtTime(.153, this.ctx.currentTime, .43);
          bed.connect(gain);
          gain.connect(this.master);
          bed.start(0, offset);
        }).catch(() => { this.air = null; });
      }
    }

    fade(value) {
      if (!this.master) return;
      const gain = this.master.gain, t = this.ctx.currentTime;
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(value, t, .006);
    }

    clearVoices() {
      if (!this.ctx) return;
      for (const voice of this.voices) voice.stop(this.ctx.currentTime + .028);
    }

    mute() {
      this.enabled = false;
      if (!this.ctx) return;
      this.fade(0);
      this.clearVoices();
      clearTimeout(this.sleep);
      this.sleep = setTimeout(() => {
        if (!this.enabled) this.ctx.suspend().catch(() => {});
      }, 45);
    }

    suspend() {
      this.paused = true;
      if (this.ctx) return this.ctx.suspend().catch(() => {});
    }

    resume() {
      this.paused = false;
      if (this.enabled && this.ctx) return this.ctx.resume().catch(() => {});
    }

    play(offset, duration, level, pan, rate) {
      if (!this.enabled || this.paused || !this.cues || !(level > 0)) return;
      const ctx = this.ctx;
      const voice = ctx.createBufferSource();
      voice.buffer = this.cues.buffer;
      voice.playbackRate.value = rate;
      const gain = ctx.createGain();
      gain.gain.value = level;
      voice.connect(gain);
      if (ctx.createStereoPanner) {
        const balance = ctx.createStereoPanner();
        balance.pan.value = Math.max(-1, Math.min(1, pan));
        gain.connect(balance);
        balance.connect(this.master);
      } else {
        gain.connect(this.master);
      }
      this.voices.add(voice);
      voice.onended = () => this.voices.delete(voice);
      voice.start(0, this.cues.offset + offset, duration);
    }

    step(index, pan = 0, strength = 1) {
      this.play((index & 3) * .75, .70, .69 * unit(strength) * vary(.04),
        pan * .61, vary(.037));
    }

    breath(strength = 1) {
      this.play(3, 1.97, .87 * unit(strength), -.17, vary(.075));
    }

    snort(strength = 1) {
      this.play(5, 1.89, .94 * unit(strength), -.19, vary(.053));
    }
  };
})();
