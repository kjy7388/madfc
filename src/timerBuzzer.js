export const TIMER_SOUND_STORAGE_KEY = 'madfc-quarter-timer-sound-enabled';

const BUZZER_DURATION_SECONDS = 2;
const handledTimerRuns = new Set();
let audioContext = null;
let activeSources = [];

const reportAudioFailure = (label, error) => {
  if (process.env.NODE_ENV !== 'production') {
    console.warn(`[timer buzzer] ${label}`, error);
  }
};

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioContext || audioContext.state === 'closed') audioContext = new AudioContextClass();
  return audioContext;
};

const resumeAudioContext = async (context, label) => {
  if (context.state === 'running') return true;
  if (context.state === 'closed' || typeof context.resume !== 'function') return false;

  try {
    await context.resume();
    return context.state === 'running';
  } catch (error) {
    reportAudioFailure(`${label}: ${context.state}`, error);
    return false;
  }
};

const createSilentUnlockPulse = (context) => {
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
  return { oscillator, gain };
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
  let pulse = null;
  try {
    const context = getAudioContext();
    if (!context) return false;
    // Create the silent pulse before awaiting resume so iOS sees both actions
    // in the original start-button gesture.
    pulse = createSilentUnlockPulse(context);
    const ready = await resumeAudioContext(context, 'unlock failed');
    if (!ready) {
      try { pulse.oscillator.stop(); } catch (error) { /* Already stopped. */ }
      try { pulse.oscillator.disconnect(); } catch (error) { /* Already disconnected. */ }
      try { pulse.gain.disconnect(); } catch (error) { /* Already disconnected. */ }
    }
    return ready;
  } catch (error) {
    try { pulse?.oscillator.stop(); } catch (stopError) { /* Already stopped. */ }
    try { pulse?.oscillator.disconnect(); } catch (disconnectError) { /* Already disconnected. */ }
    try { pulse?.gain.disconnect(); } catch (disconnectError) { /* Already disconnected. */ }
    reportAudioFailure('unlock setup failed', error);
    return false;
  }
}

export async function recoverTimerBuzzer() {
  if (!audioContext || audioContext.state === 'closed') return false;
  return resumeAudioContext(audioContext, 'foreground recovery failed');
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
    if (!await resumeAudioContext(context, 'playback recovery failed')) return false;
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
    reportAudioFailure('playback failed', error);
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
