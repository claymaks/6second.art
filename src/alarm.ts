/** A short alarm-clock ring, synthesised so there's no audio file to load. */
let ctx: AudioContext | null = null;
const KEY = 'sixsecond.muted';
export const isMuted = () => localStorage.getItem(KEY) === '1';
export const setMuted = (m: boolean) => (m ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY));

/** Browsers only allow sound after a tap, so warm the audio up on the first one. */
export function unlockAudio() {
  const go = () => {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  };
  window.addEventListener('pointerdown', go, { once: true });
  window.addEventListener('keydown', go, { once: true });
}

export function ringAlarm(seconds = 1.4) {
  if (isMuted() || !ctx) return;
  const t = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
  out.gain.setValueAtTime(0.18, t + seconds - 0.15);
  out.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  out.connect(ctx.destination);
  // the bell: two detuned tones, hammered on and off about 18 times a second
  const hammer = ctx.createGain();
  hammer.connect(out);
  for (let k = 0; k * 0.055 < seconds; k++) {
    hammer.gain.setValueAtTime(1, t + k * 0.055);
    hammer.gain.setValueAtTime(0.15, t + k * 0.055 + 0.03);
  }
  for (const f of [1046, 1568]) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    o.connect(hammer);
    o.start(t);
    o.stop(t + seconds);
  }
}
