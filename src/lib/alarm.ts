/**
 * Offline synthesized Web Audio alarm & notification sounds — zero external CDN or mp3 files.
 *
 * NOTE (browser limitation): Web Audio plays loudly while the CareHub tab is open
 * (even in the background on desktop). Fully closed tabs or locked phone OS alarms
 * require a native mobile app or OS push notifications.
 */

export const ALARM_SOUND_OPTIONS = [
  { value: 'alarm_classic', labelBn: 'ক্লাসিক মোবাইল অ্যালার্ম (জোরালো)', labelEn: 'Classic Mobile Alarm (Loud)' },
  { value: 'alarm_bell', labelBn: 'ভারী ঘণ্টা অ্যালার্ম (টানা রিং)', labelEn: 'Heavy Bell Alarm (Long Ring)' },
  { value: 'alarm_urgent', labelBn: 'জরুরি হাই-অ্যালার্ট (উচ্চ শব্দ)', labelEn: 'Urgent High Alert (Very Loud)' },
  { value: 'soft_chime', labelBn: 'মৃদু চাইম (পুরনো টোন)', labelEn: 'Soft Chime (Legacy)' },
] as const;

export const NOTIFICATION_SOUND_OPTIONS = [
  { value: 'soft_chime', labelBn: 'মৃদু চাইম', labelEn: 'Soft Chime' },
  { value: 'voice_bn_water', labelBn: 'মৃদু পানি-ওষুধ টোন', labelEn: 'Gentle Water Tone' },
  { value: 'voice_bn_reminder', labelBn: 'রিমাইন্ডার টোন', labelEn: 'Reminder Tone' },
  { value: 'classic_bell', labelBn: 'ছোট ঘণ্টা', labelEn: 'Light Bell' },
] as const;

let activeAlarmCtx: AudioContext | null = null;
let activeAlarmTimer: number | null = null;

export function stopAlarmSound() {
  if (activeAlarmTimer !== null) {
    window.clearTimeout(activeAlarmTimer);
    activeAlarmTimer = null;
  }
  if (activeAlarmCtx) {
    const ctx = activeAlarmCtx;
    activeAlarmCtx = null;
    void ctx.close().catch(() => {});
  }
}

export function isAlarmPlaying(): boolean {
  return activeAlarmCtx !== null;
}

/**
 * Short, gentle chime for normal notifications (alerts badge, reminders, confirmations).
 */
export function playNotificationSound(soundKey = 'soft_chime') {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tones =
      soundKey === 'classic_bell'
        ? [880, 1175, 880]
        : soundKey === 'voice_bn_water'
          ? [523, 659, 784]
          : soundKey === 'voice_bn_reminder'
            ? [587, 740, 880]
            : [660, 880];

    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = soundKey === 'classic_bell' ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, now + idx * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.18);
      osc.stop(now + idx * 0.18 + 0.36);
    });

    const totalMs = Math.ceil((tones.length * 0.18 + 0.5) * 1000);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, totalMs);
  } catch {
    // Ignore browser autoplay restrictions cleanly
  }
}

/**
 * Loud, repeating mobile-style alarm ring (plays up to `durationSec`, default 10s).
 * Call `stopAlarmSound()` to stop early.
 */
export function playOfflineAlarmSound(soundKey = 'alarm_classic', durationSec = 10, onEnd?: () => void) {
  if (typeof window === 'undefined') return;
  stopAlarmSound();

  // If user chose the legacy soft chime, play it louder and repeat it clearly
  const isLegacy =
    soundKey === 'soft_chime' ||
    soundKey === 'classic_bell' ||
    soundKey === 'voice_bn_water' ||
    soundKey === 'voice_bn_reminder';

  if (isLegacy && soundKey !== 'classic_bell') {
    soundKey = 'alarm_classic';
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    activeAlarmCtx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.55; // noticeably louder than notification chimes
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 6;
    master.connect(compressor);
    compressor.connect(ctx.destination);

    const start = ctx.currentTime;
    const totalEnd = start + durationSec;

    if (soundKey === 'alarm_bell' || soundKey === 'classic_bell') {
      // Heavy double-ring analog alarm bell pattern
      for (let t = start; t < totalEnd - 0.15; t += 1.15) {
        for (let b = 0; b < 6; b++) {
          const bt = t + b * 0.11;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const g = ctx.createGain();
          osc1.type = 'triangle';
          osc2.type = 'square';
          osc1.frequency.setValueAtTime(988, bt);
          osc2.frequency.setValueAtTime(1480, bt);
          g.gain.setValueAtTime(0.001, bt);
          g.gain.linearRampToValueAtTime(0.55, bt + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, bt + 0.1);
          osc1.connect(g);
          osc2.connect(g);
          g.connect(master);
          osc1.start(bt);
          osc2.start(bt);
          osc1.stop(bt + 0.105);
          osc2.stop(bt + 0.105);
        }
      }
    } else if (soundKey === 'alarm_urgent') {
      // Urgent high-low rising phone alert
      for (let t = start; t < totalEnd - 0.25; t += 0.65) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, t);
        osc.frequency.exponentialRampToValueAtTime(1560, t + 0.24);
        osc.frequency.setValueAtTime(1040, t + 0.28);
        osc.frequency.exponentialRampToValueAtTime(1680, t + 0.5);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.52, t + 0.02);
        g.gain.setValueAtTime(0.52, t + 0.48);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + 0.56);
      }
    } else {
      // Classic smartphone beep-beep-beep-beep alarm
      for (let t = start; t < totalEnd - 0.2; t += 1.0) {
        for (let b = 0; b < 4; b++) {
          const bt = t + b * 0.16;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(b % 2 === 0 ? 1046 : 1318, bt);
          g.gain.setValueAtTime(0.001, bt);
          g.gain.linearRampToValueAtTime(0.5, bt + 0.01);
          g.gain.setValueAtTime(0.5, bt + 0.09);
          g.gain.exponentialRampToValueAtTime(0.001, bt + 0.12);
          osc.connect(g);
          g.connect(master);
          osc.start(bt);
          osc.stop(bt + 0.125);
        }
      }
    }

    activeAlarmTimer = window.setTimeout(() => {
      stopAlarmSound();
      onEnd?.();
    }, durationSec * 1000 + 250);
  } catch {
    stopAlarmSound();
    onEnd?.();
  }
}
