export const TIMER_SOUND_STORAGE_KEY = 'madfc-quarter-timer-sound-enabled';

const WHISTLE_BURSTS = [
  { startOffset: 0, duration: 0.4 },
  { startOffset: 0.6, duration: 0.8 },
];
const WHISTLE_PARTIALS = [
  { ratio: 1, level: 0.1 },
  { ratio: 2.01, level: 0.026 },
  { ratio: 3.02, level: 0.009 },
];
const WHISTLE_BASE_FREQUENCY = 2400;
const handledTimerRuns = new Set();
let audioContext = null;
let activeSources = [];

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioContext || audioContext.state === 'closed') audioContext = new AudioContextClass();
  return audioContext;
};

export function isTimerSoundEnabled() {
  if (typeof window === 'undefined') return true;
  return window.localStorage.getItem(TIMER_SOUND_STORAGE_KEY) !== 'false';
}

export function setTimerSoundEnabled(enabled) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(TIMER_SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  }
}

export async function prepareTimerBuzzer() {
  try {
    const context = getAudioContext();
    if (!context) return false;
    if (context.state === 'suspended') await context.resume();

    // A silent pulse in the user gesture unlocks later playback on iOS Safari.
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, context.currentTime);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(context.currentTime);
    oscillator.stop(context.currentTime + 0.01);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    return true;
  } catch (error) {
    return false;
  }
}

export function stopTimerBuzzer() {
  activeSources.forEach(({ oscillator, gain }) => {
    try { oscillator.stop(); } catch (error) { /* Already stopped. */ }
    try { oscillator.disconnect(); } catch (error) { /* Already disconnected. */ }
    try { gain.disconnect(); } catch (error) { /* Already disconnected. */ }
  });
  activeSources = [];
}

export async function playTimerBuzzer() {
  try {
    const context = getAudioContext();
    if (!context) return false;
    if (context.state === 'suspended') await context.resume();
    stopTimerBuzzer();

    const startAt = context.currentTime;
    activeSources = WHISTLE_BURSTS.flatMap(({ startOffset, duration }) => {
      const burstStart = startAt + startOffset;
      const burstStop = burstStart + duration;
      return WHISTLE_PARTIALS.map(({ ratio, level }) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const frequency = WHISTLE_BASE_FREQUENCY * ratio;
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency * 0.985, burstStart);
        oscillator.frequency.linearRampToValueAtTime(frequency * 1.015, burstStart + Math.min(0.09, duration / 3));
        oscillator.frequency.linearRampToValueAtTime(frequency, burstStop);
        gain.gain.setValueAtTime(0, burstStart);
        gain.gain.linearRampToValueAtTime(level, burstStart + 0.025);
        gain.gain.setValueAtTime(level, Math.max(burstStart + 0.025, burstStop - 0.07));
        gain.gain.linearRampToValueAtTime(0, burstStop);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(burstStart);
        oscillator.stop(burstStop);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
          activeSources = activeSources.filter((source) => source.oscillator !== oscillator);
        };
        return { oscillator, gain };
      });
    });
    return true;
  } catch (error) {
    stopTimerBuzzer();
    return false;
  }
}

export function claimTimerEnd(runKey) {
  if (!runKey || handledTimerRuns.has(runKey)) return false;
  handledTimerRuns.add(runKey);
  if (handledTimerRuns.size > 100) {
    const oldest = handledTimerRuns.values().next().value;
    handledTimerRuns.delete(oldest);
  }
  return true;
}

export function resetTimerBuzzerForTests() {
  stopTimerBuzzer();
  handledTimerRuns.clear();
  audioContext = null;
}
