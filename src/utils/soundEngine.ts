import { ClickSoundId, GoalSoundId } from '../types/football';

export interface SoundOption<T extends string> {
  id: T;
  name: string;
  durationSec: number;
  durationLabel: string;
  description: string;
}

export const GOAL_SOUND_OPTIONS: SoundOption<GoalSoundId>[] = [
  {
    id: 'stands_cheer',
    name: 'هتاف المدرجات',
    durationSec: 4.05,
    durationLabel: '4.05 ث',
    description: 'هدير جماهيري متصاعد يحاكي لحظة اهتزاز الشباك.',
  },
  {
    id: 'whistle_cheer',
    name: 'صفارة وهتاف',
    durationSec: 3.53,
    durationLabel: '3.53 ث',
    description: 'صفارة تأكيد الهدف يليها تفاعل سريع من المدرج.',
  },
  {
    id: 'crowd_applause',
    name: 'تصفيق جماعي',
    durationSec: 5.04,
    durationLabel: '5.04 ث',
    description: 'تصفيق حار وممتد لتحية الفريق المسجل.',
  },
  {
    id: 'stadium_celebration',
    name: 'احتفال الملعب',
    durationSec: 4.05,
    durationLabel: '4.05 ث',
    description: 'نبضة إيقاعية حماسية مع موجة هتاف متناغمة.',
  },
];

export const CLICK_SOUND_OPTIONS: SoundOption<ClickSoundId>[] = [
  {
    id: 'soft_touch',
    name: 'لمسة ناعمة',
    durationSec: 0.63,
    durationLabel: '0.63 ث',
    description: 'استجابة لمس هادئة وخفيفة للتنقل السريع.',
  },
  {
    id: 'digital_pulse',
    name: 'نبضة رقمية',
    durationSec: 0.63,
    durationLabel: '0.63 ث',
    description: 'إشارة HUD قصيرة بنغمة إلكترونية واضحة.',
  },
  {
    id: 'glass_chime',
    name: 'رنين زجاجي',
    durationSec: 0.73,
    durationLabel: '0.73 ث',
    description: 'نغمة بلورية ناعمة ذات صدى قصير.',
  },
  {
    id: 'mechanical_click',
    name: 'نقرة ميكانيكية',
    durationSec: 0.52,
    durationLabel: '0.52 ث',
    description: 'نقرة دقيقة وحاسمة تشبه المفاتيح الفيزيائية.',
  },
];

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  // Pink-ish noise for warmer crowd texture
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.15;
  }
  return buffer;
}

export function playGoalSound(soundId: GoalSoundId): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const option =
    GOAL_SOUND_OPTIONS.find((s) => s.id === soundId) || GOAL_SOUND_OPTIONS[0];
  const duration = option.durationSec;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.001, now);
  master.gain.exponentialRampToValueAtTime(0.45, now + 0.18);
  master.gain.setValueAtTime(0.4, now + duration - 0.8);
  master.gain.exponentialRampToValueAtTime(0.001, now + duration);
  master.connect(ctx.destination);

  // Crowd roar layer
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = createNoiseBuffer(ctx, duration);

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(soundId === 'crowd_applause' ? 1400 : 720, now);
  bandpass.frequency.exponentialRampToValueAtTime(
    soundId === 'crowd_applause' ? 1900 : 1150,
    now + duration * 0.4
  );
  bandpass.Q.value = soundId === 'crowd_applause' ? 0.7 : 1.1;

  const crowdGain = ctx.createGain();
  crowdGain.gain.setValueAtTime(0.85, now);

  if (soundId === 'crowd_applause') {
    // Rhythmic clapping modulation
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 7.5;
    lfoGain.gain.value = 0.25;
    lfo.connect(lfoGain);
    lfoGain.connect(crowdGain.gain);
    lfo.start(now);
    lfo.stop(now + duration);
  }

  noiseSrc.connect(bandpass);
  bandpass.connect(crowdGain);
  crowdGain.connect(master);
  noiseSrc.start(now);
  noiseSrc.stop(now + duration);

  if (soundId === 'whistle_cheer') {
    // Referee whistle burst at start
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const whistleGain = ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(2850, now);
    osc2.frequency.setValueAtTime(2920, now);

    whistleGain.gain.setValueAtTime(0.001, now);
    whistleGain.gain.linearRampToValueAtTime(0.18, now + 0.04);
    whistleGain.gain.setValueAtTime(0.18, now + 0.45);
    whistleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc1.connect(whistleGain);
    osc2.connect(whistleGain);
    whistleGain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.68);
    osc2.stop(now + 0.68);
  }

  if (soundId === 'stadium_celebration') {
    // Harmonic stadium horn triad pulse
    const freqs = [261.63, 329.63, 392.0];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 2.3);
    });
  }
}

export function playClickSound(soundId: ClickSoundId): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const option =
    CLICK_SOUND_OPTIONS.find((s) => s.id === soundId) || CLICK_SOUND_OPTIONS[0];
  const duration = option.durationSec;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  if (soundId === 'soft_touch') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
  } else if (soundId === 'digital_pulse') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1120, now + 0.06);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
  } else if (soundId === 'glass_chime') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1320, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + duration);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
  } else {
    // mechanical_click
    osc.type = 'square';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.07);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
  }

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}
