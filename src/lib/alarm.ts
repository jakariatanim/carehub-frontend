/**
 * Offline synthesized Web Audio alarm chime — zero external CDN or mp3 files required.
 */
export function playOfflineAlarmSound(soundKey = 'soft_chime') {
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
      gain.gain.setValueAtTime(0.08, now + idx * 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.2 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.2);
      osc.stop(now + idx * 0.2 + 0.36);
    });

    const totalMs = Math.ceil((tones.length * 0.2 + 0.5) * 1000);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, totalMs);
  } catch {
    // Ignore browser autoplay restrictions cleanly
  }
}
