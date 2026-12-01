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
        frequency: { setValueAtTime: jest.fn() },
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
      return {
        gain: {
          setValueAtTime: jest.fn(),
          linearRampToValueAtTime: jest.fn(),
        },
        connect: jest.fn(),
        disconnect: jest.fn(),
      };
    }
  }
  return { AudioContextMock, sources };
}

describe('timer buzzer', () => {
  beforeEach(() => {
    window.localStorage.clear();
    const { AudioContextMock, sources } = createAudioContextMock();
    window.AudioContext = AudioContextMock;
    window.__buzzerSources = sources;
    resetTimerBuzzerForTests();
  });

  afterEach(() => {
    stopTimerBuzzer();
    delete window.AudioContext;
    delete window.__buzzerSources;
  });

  test('defaults to on and stores a shared preference separately', () => {
    expect(isTimerSoundEnabled()).toBe(true);
    setTimerSoundEnabled(false);
    expect(window.localStorage.getItem(TIMER_SOUND_STORAGE_KEY)).toBe('false');
    expect(isTimerSoundEnabled()).toBe(false);
  });

  test('unlocks silently and schedules a three-second two-tone buzzer', async () => {
    await expect(prepareTimerBuzzer()).resolves.toBe(true);
    await expect(playTimerBuzzer()).resolves.toBe(true);

    const soundingSources = window.__buzzerSources.slice(-2);
    expect(soundingSources).toHaveLength(2);
    soundingSources.forEach((source) => {
      expect(source.start).toHaveBeenCalledWith(10);
      expect(source.stop).toHaveBeenCalledWith(13);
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
