// EMBERWING v2 — audio.js
// Synthesised sound, no audio files: engine hum, chimes, splash, whoosh,
// and the win/lose alarm. Everything is guarded — if the browser has no
// audio (or the player never pressed a key), the game stays silent and
// nothing throws.
(function (global) {
  "use strict";

  function makeAudio() {
    var a = {
      ctx: null,
      engineOsc: null,
      engineGain: null,
      muted: false,
      noiseBuf: null,

      // Called on the first key press (browsers need a gesture).
      unlock: function () {
        if (this.ctx) {
          if (this.ctx.state === "suspended") this.ctx.resume();
          return;
        }
        try {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          var len = this.ctx.sampleRate;
          this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          var d = this.noiseBuf.getChannelData(0);
          for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          this.engineOsc = this.ctx.createOscillator();
          this.engineOsc.type = "sawtooth";
          this.engineOsc.frequency.value = 55;
          this.engineGain = this.ctx.createGain();
          this.engineGain.gain.value = 0;
          var filt = this.ctx.createBiquadFilter();
          filt.type = "lowpass";
          filt.frequency.value = 320;
          this.engineOsc.connect(filt);
          filt.connect(this.engineGain);
          this.engineGain.connect(this.ctx.destination);
          this.engineOsc.start();
        } catch (e) {
          this.ctx = null;
        }
      },

      // Engine drone follows throttle; call every frame.
      engine: function (throttle, on) {
        if (!this.ctx || !this.engineGain) return;
        var target = (!on || this.muted) ? 0 : 0.02 + throttle * 0.05;
        this.engineGain.gain.value += (target - this.engineGain.gain.value) * 0.1;
        if (this.engineOsc) this.engineOsc.frequency.value = 45 + throttle * 65;
      },

      tone: function (freq, dur, type, vol, when) {
        if (!this.ctx || this.muted) return;
        try {
          var o = this.ctx.createOscillator();
          var g = this.ctx.createGain();
          o.type = type || "sine";
          o.frequency.value = freq;
          var t0 = this.ctx.currentTime + (when || 0);
          g.gain.setValueAtTime(0, t0);
          g.gain.linearRampToValueAtTime(vol || 0.12, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
          o.connect(g);
          g.connect(this.ctx.destination);
          o.start(t0);
          o.stop(t0 + dur + 0.05);
        } catch (e) { /* stay silent */ }
      },

      noise: function (dur, vol, freq, when) {
        if (!this.ctx || this.muted || !this.noiseBuf) return;
        try {
          var s = this.ctx.createBufferSource();
          s.buffer = this.noiseBuf;
          s.loop = true;
          var f = this.ctx.createBiquadFilter();
          f.type = "bandpass";
          f.frequency.value = freq || 800;
          f.Q.value = 0.8;
          var g = this.ctx.createGain();
          var t0 = this.ctx.currentTime + (when || 0);
          g.gain.setValueAtTime(0, t0);
          g.gain.linearRampToValueAtTime(vol || 0.15, t0 + 0.05);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
          s.connect(f);
          f.connect(g);
          g.connect(this.ctx.destination);
          s.start(t0);
          s.stop(t0 + dur + 0.05);
        } catch (e) { /* stay silent */ }
      },

      chime: function () {
        this.tone(880, 0.18, "sine", 0.12);
        this.tone(1318, 0.25, "sine", 0.10, 0.09);
      },

      buzz: function () {
        this.tone(160, 0.22, "square", 0.07);
      },

      splash: function () {
        this.noise(0.7, 0.2, 500);
        this.tone(300, 0.3, "sine", 0.06);
      },

      whoosh: function () {
        this.noise(0.5, 0.16, 1200);
      },

      alarm: function (kind) {
        if (kind === "win") {
          this.tone(523, 0.2, "sine", 0.12);
          this.tone(659, 0.2, "sine", 0.12, 0.15);
          this.tone(784, 0.4, "sine", 0.12, 0.3);
        } else {
          this.tone(220, 0.3, "square", 0.07);
          this.tone(180, 0.4, "square", 0.07, 0.25);
        }
      },

      toggleMute: function () {
        this.muted = !this.muted;
        return this.muted;
      }
    };
    return a;
  }

  global.EMBER_AUDIO = { makeAudio: makeAudio };
})(typeof window !== "undefined" ? window : globalThis);
