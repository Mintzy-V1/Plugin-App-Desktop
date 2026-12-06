import { useEffect } from 'react';

const REPEAT_MS = 8000;

/** Two short beeps through Web Audio (no sound file to ship). Fails silently. */
function beep(): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.35].forEach((at) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.12, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.26);
    });
    setTimeout(() => { void ctx.close(); }, 1200);
  } catch {
    // No audio device or autoplay blocked: the dialog itself still shows
  }
}

/** While `active`, beep now and every 8 s until the alert is acknowledged. */
export function useAlarm(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    beep();
    const id = setInterval(beep, REPEAT_MS);
    return () => clearInterval(id);
  }, [active]);
}
