import {
  claimTimerEnd,
  isTimerSoundEnabled,
  playTimerBuzzer,
  prepareTimerBuzzer,
  recoverTimerBuzzer,
  resetTimerBuzzerForTests,
  setTimerSoundEnabled,
  stopTimerBuzzer,
  TIMER_SOUND_STORAGE_KEY,
} from './timerBuzzer';

function createAudioContextMock({ initialState = 'suspended', resumeRejects = false } = {}) {
  const sources = [];
  const gains = [];
  const contexts = [];
  class AudioContextMock {
    constructor() {
      this.currentTime = 10;
      this.destination = {};
      this.state = initialState;
      this.resume = jest.fn(() => {
        if (resumeRejects) return Promise.reject(new Error('resume blocked'));
        this.state = 'running';
        return Promise.resolve();
      });
      contexts.push(this);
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
  return { AudioContextMock, sources, gains, contexts };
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

  test.each(['suspended', 'interrupted'])('resumes a %s context from the start-button preparation', async (state) => {
    const { AudioContextMock, contexts } = createAudioContextMock({ initialState: state });
    window.AudioContext = AudioContextMock;
    resetTimerBuzzerForTests();

    await expect(prepareTimerBuzzer()).resolves.toBe(true);
    expect(contexts[0].resume).toHaveBeenCalledTimes(1);
    expect(contexts[0].state).toBe('running');
  });

  test('recreates a context that iPadOS has closed', async () => {
    const { AudioContextMock, contexts } = createAudioContextMock();
    window.AudioContext = AudioContextMock;
    resetTimerBuzzerForTests();

    await prepareTimerBuzzer();
    contexts[0].state = 'closed';
    await expect(prepareTimerBuzzer()).resolves.toBe(true);
    expect(contexts).toHaveLength(2);
  });

  test('keeps timer operation safe when resume is rejected', async () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { AudioContextMock } = createAudioContextMock({ resumeRejects: true });
    window.AudioContext = AudioContextMock;
    resetTimerBuzzerForTests();

    await expect(prepareTimerBuzzer()).resolves.toBe(false);
    await expect(playTimerBuzzer()).resolves.toBe(false);
    expect(warning).toHaveBeenCalled();
    warning.mockRestore();
  });

  test('tries to recover an existing context on foreground return without sounding', async () => {
    const { AudioContextMock, contexts, sources } = createAudioContextMock();
    window.AudioContext = AudioContextMock;
    resetTimerBuzzerForTests();
    await prepareTimerBuzzer();
    const sourceCount = sources.length;
    contexts[0].state = 'interrupted';

    await expect(recoverTimerBuzzer()).resolves.toBe(true);
    expect(contexts[0].resume).toHaveBeenCalledTimes(2);
    expect(sources).toHaveLength(sourceCount);
  });

  test('supports eight distinct quarter endings without sharing completion claims', async () => {
    for (let quarter = 0; quarter < 8; quarter += 1) {
      expect(claimTimerEnd(`external:${quarter}:${1000 + quarter}`)).toBe(true);
      await expect(prepareTimerBuzzer()).resolves.toBe(true);
      await expect(playTimerBuzzer()).resolves.toBe(true);
      expect(claimTimerEnd(`external:${quarter}:${1000 + quarter}`)).toBe(false);
    }

    expect(window.__buzzerSources.filter((source) => source.type === 'sawtooth')).toHaveLength(8);
    expect(window.__buzzerSources.filter((source) => source.type === 'square')).toHaveLength(8);
  });
});
