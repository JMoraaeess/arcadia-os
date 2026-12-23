// ============================================================================
// Arcadia OS Web — Console Audio Feedback Engine (Web Audio API)
// ============================================================================

const ArcadiaAudio = (() => {
  let ctx = null;
  let enabled = localStorage.getItem('arcadia_sound') !== 'off';

  function ensureCtx() {
    if (!enabled) return null;
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ctx = new AudioCtx();
      }
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function tone(freq, endFreq, duration = 0.07, type = 'sine', volume = 0.06) {
    const c = ensureCtx();
    if (!c) return;
    try {
      const now = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {}
  }

  return {
    isEnabled: () => enabled,
    toggle() {
      enabled = !enabled;
      localStorage.setItem('arcadia_sound', enabled ? 'on' : 'off');
      if (enabled) this.select();
      return enabled;
    },
    nav() {
      tone(520, 620, 0.045, 'sine', 0.05);
    },
    select() {
      tone(580, 880, 0.11, 'triangle', 0.08);
      setTimeout(() => tone(880, 1174, 0.12, 'sine', 0.05), 45);
    },
    back() {
      tone(440, 280, 0.09, 'sine', 0.06);
    },
    tab() {
      tone(400, 680, 0.08, 'sine', 0.06);
    },
    connect() {
      tone(523, 659, 0.09, 'triangle', 0.07);
      setTimeout(() => tone(659, 1046, 0.16, 'triangle', 0.07), 85);
    }
  };
})();
