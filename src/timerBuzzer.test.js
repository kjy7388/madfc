import {
  claimTimerEnd,
  isTimerSoundEnabled,
  playTimerBuzzer,
  prepareTimerBuzzer,
  resetTimerBuzzerForTests,
  setTimerSoundEnabled,
  stopTimerBuzzer,
  TIMER_SOUND_STORAGE_KEY,
} from './timerBuzzer';

function createAudioContextMock() {
  const sources = [];
  const gains = [];
  class AudioContextMock {
    constructor() {
      this.currentTime = 10;
      this.destination = {};
      this.state = 'suspended';
      this.resume = jest.fn(() => { this.state = 'running'; return Promise.resolve(); });
    }

    createOscillator() {
      const oscillator = {
        type: 'sine',
        frequency: { setValueAtTime: jest.fn(), linearRampToValueAtTime: jest.fn() },
        connect: jest.fn(),
        disconnect: jest.fn(),
        start: jest.fn(),
        stop: jest.fn(),
        onended: null,
      };
      sources.push(oscillator);
      return oscillator;
    }

    createGain() {
      const gain = {
        gain: {
          setValueAtTime: jest.fn(),
          linearRampToValueAtTime: jest.fn(),
        },
        connect: jest.fn(),
        disconnect: jest.fn(),
      };
      gains.push(gain);
      return gain;
    }
  }
  return { AudioContextMock, sources, gains };
}

describe('timer buzzer', () => {
  beforeEach(() => {
    window.localStorage.clear();
    const { AudioContextMock, sources, gains } = createAudioContextMock();
    window.AudioContext = AudioContextMock;
    window.__buzzerSources = sources;
    window.__buzzerGains = gains;
    resetTimerBuzzerForTests();
  });

  afterEach(() => {
    stopTimerBuzzer();
    delete window.AudioContext;
    delete window.__buzzerSources;
    delete window.__buzzerGains;
  });

  test('defaults to on and stores a shared preference separately', () => {
    expect(isTimerSoundEnabled()).toBe(true);
    setTimerSoundEnabled(false);
    expect(window.localStorage.getItem(TIMER_SOUND_STORAGE_KEY)).toBe('false');
    expect(isTimerSoundEnabled()).toBe(false);
  });

  test('unlocks silently and schedules the original two-second two-tone buzzer', async () => {
    await expect(prepareTimerBuzzer()).resolves.toBe(true);
    await expect(playTimerBuzzer()).resolves.toBe(true);

    const soundingSources = window.__buzzerSources.slice(-2);
    expect(soundingSources).toHaveLength(2);
    expect(soundingSources[0].type).toBe('sawtooth');
    expect(soundingSources[0].frequency.setValueAtTime).toHaveBeenCalledWith(110, 10);
    expect(soundingSources[1].type).toBe('square');
    expect(soundingSources[1].frequency.setValueAtTime).toHaveBeenCalledWith(220, 10);
    const soundingGains = window.__buzzerGains.slice(-2);
    expect(soundingGains[0].gain.setValueAtTime).toHaveBeenNthCalledWith(1, 0.12, 10);
    expect(soundingGains[0].gain.setValueAtTime).toHaveBeenNthCalledWith(2, 0.12, 11.92);
    expect(soundingGains[1].gain.setValueAtTime).toHaveBeenNthCalledWith(1, 0.055, 10);
    expect(soundingGains[1].gain.setValueAtTime).toHaveBeenNthCalledWith(2, 0.055, 11.92);
    soundingGains.forEach((gain) => {
      expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 12);
    });
    soundingSources.forEach((source) => {
      expect(source.start).toHaveBeenCalledWith(10);
      expect(source.stop).toHaveBeenCalledWith(12);
    });
  });

  test('claims each timer execution only once', () => {
    expect(claimTimerEnd('external:0:1000')).toBe(true);
    expect(claimTimerEnd('external:0:1000')).toBe(false);
    expect(claimTimerEnd('external:1:2000')).toBe(true);
  });

  test('stops all active oscillators without throwing', async () => {
    await playTimerBuzzer();
    const soundingSources = window.__buzzerSources.slice(-2);
    stopTimerBuzzer();
    soundingSources.forEach((source) => expect(source.stop).toHaveBeenCalled());
  });
});
