export const TIMER_SOUND_STORAGE_KEY = 'madfc-quarter-timer-sound-enabled';

const BUZZER_DURATION_SECONDS = 3;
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
    const stopAt = startAt + BUZZER_DURATION_SECONDS;
    const frequencies = [110, 220];
    activeSources = frequencies.map((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = index === 0 ? 'sawtooth' : 'square';
      oscillator.frequency.setValueAtTime(frequency, startAt);
      gain.gain.setValueAtTime(index === 0 ? 0.12 : 0.055, startAt);
      gain.gain.setValueAtTime(index === 0 ? 0.12 : 0.055, stopAt - 0.08);
      gain.gain.linearRampToValueAtTime(0, stopAt);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(stopAt);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
        activeSources = activeSources.filter((source) => source.oscillator !== oscillator);
      };
      return { oscillator, gain };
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
