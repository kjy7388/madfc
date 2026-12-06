import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import QuarterTimer, { TimerDurationInput } from './QuarterTimer';
import { normalizeMatchTimer } from './quarterTimerState';
import * as timerBuzzer from './timerBuzzer';

jest.mock('./timerBuzzer', () => {
  let enabled = true;
  const claimed = new Set();
  return {
    claimTimerEnd: jest.fn((key) => {
      if (!key || claimed.has(key)) return false;
      claimed.add(key);
      return true;
    }),
    isTimerSoundEnabled: jest.fn(() => enabled),
    playTimerBuzzer: jest.fn(() => Promise.resolve(true)),
    prepareTimerBuzzer: jest.fn(() => Promise.resolve(true)),
    recoverTimerBuzzer: jest.fn(() => Promise.resolve(true)),
    setTimerSoundEnabled: jest.fn((value) => { enabled = value; }),
    stopTimerBuzzer: jest.fn(),
    __resetMock: () => { enabled = true; claimed.clear(); },
  };
});

function TimerHarness({ initialTimer }) {
  const [timer, setTimer] = useState(initialTimer);
  return <QuarterTimer timer={timer} quarterIndex={0} onChange={setTimer} />;
}

function DurationHarness({ initialSeconds = 780, inline = false }) {
  const [duration, setDuration] = useState(initialSeconds);
  return (
    <>
      <TimerDurationInput durationSeconds={duration} onChange={setDuration} inline={inline} />
      <output data-testid="duration-value">{duration}</output>
    </>
  );
}

function pausedTimer(seconds = 32) {
  const timer = normalizeMatchTimer(null, 1, 0);
  timer.quarters[0] = {
    ...timer.quarters[0],
    remainingSeconds: seconds,
  };
  return timer;
}

describe('QuarterTimer rendering', () => {
  let now;
  let dateNow;

  beforeEach(() => {
    jest.useFakeTimers();
    timerBuzzer.__resetMock();
    jest.clearAllMocks();
    const claimed = new Set();
    timerBuzzer.isTimerSoundEnabled.mockReturnValue(true);
    timerBuzzer.claimTimerEnd.mockImplementation((key) => {
      if (!key || claimed.has(key)) return false;
      claimed.add(key);
      return true;
    });
    timerBuzzer.prepareTimerBuzzer.mockResolvedValue(true);
    timerBuzzer.playTimerBuzzer.mockResolvedValue(true);
    now = 1000;
    dateNow = jest.spyOn(Date, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    dateNow.mockRestore();
    jest.useRealTimers();
  });

  test('does not flash an old or default value when starting from 00:32', () => {
    render(<TimerHarness initialTimer={pausedTimer(32)} />);
    expect(screen.getByText('00:32')).toBeInTheDocument();

    now = 600000;
    fireEvent.click(screen.getByRole('button', { name: '시작' }));

    expect(screen.getByText('00:32')).toBeInTheDocument();
    expect(screen.queryByText('13:00')).not.toBeInTheDocument();

    now += 1000;
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('00:31')).toBeInTheDocument();
  });

  test('keeps the visible value stable through repeated pause and restart actions', () => {
    render(<TimerHarness initialTimer={pausedTimer(32)} />);

    for (let index = 0; index < 10; index += 1) {
      fireEvent.click(screen.getByRole('button', { name: '시작' }));
      expect(screen.getByText('00:32')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '일시정지' }));
      expect(screen.getByText('00:32')).toBeInTheDocument();
      now += 5000;
    }
  });

  test('preserves a paused value after remounting from saved timer state', () => {
    const savedTimer = pausedTimer(32);
    const { unmount } = render(<TimerHarness initialTimer={savedTimer} />);
    expect(screen.getByText('00:32')).toBeInTheDocument();
    unmount();

    now += 120000;
    render(<TimerHarness initialTimer={savedTimer} />);
    expect(screen.getByText('00:32')).toBeInTheDocument();
  });

  test('allows clearing and replacing minutes without inserting a leading zero', () => {
    render(<DurationHarness />);
    const minutes = screen.getByLabelText('기본 쿼터 시간 분');

    fireEvent.change(minutes, { target: { value: '' } });
    expect(minutes).toHaveValue('');
    expect(screen.getByTestId('duration-value')).toHaveTextContent('780');

    fireEvent.change(minutes, { target: { value: '12' } });
    expect(minutes).toHaveValue('12');
    fireEvent.blur(minutes);

    expect(minutes).toHaveValue('12');
    expect(screen.getByTestId('duration-value')).toHaveTextContent('720');
  });

  test('removes unnecessary leading zeros and commits only on blur', () => {
    render(<DurationHarness initialSeconds={0} inline />);
    const minutes = screen.getByLabelText('기본 쿼터 시간 분');

    fireEvent.change(minutes, { target: { value: '' } });
    fireEvent.change(minutes, { target: { value: '05' } });
    expect(minutes).toHaveValue('5');
    expect(screen.getByTestId('duration-value')).toHaveTextContent('0');

    fireEvent.blur(minutes);
    expect(screen.getByTestId('duration-value')).toHaveTextContent('300');
  });

  test('clamps seconds and treats an empty committed value as zero', () => {
    render(<DurationHarness initialSeconds={30} />);
    const seconds = screen.getByLabelText('기본 쿼터 시간 초');

    fireEvent.change(seconds, { target: { value: '' } });
    expect(seconds).toHaveValue('');
    fireEvent.change(seconds, { target: { value: '60' } });
    fireEvent.blur(seconds);
    expect(seconds).toHaveValue('59');
    expect(screen.getByTestId('duration-value')).toHaveTextContent('59');

    fireEvent.change(seconds, { target: { value: '' } });
    fireEvent.blur(seconds);
    expect(seconds).toHaveValue('0');
    expect(screen.getByTestId('duration-value')).toHaveTextContent('0');
  });

  test('keeps the timer stopped when the configured duration is 00:00', () => {
    const timer = normalizeMatchTimer({
      defaultDurationSeconds: 0,
      quarters: [{ durationSeconds: 0, remainingSeconds: 0, running: false, endAt: null }],
    }, 1);
    render(<TimerHarness initialTimer={timer} />);

    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '시작' })).toBeDisabled();
  });

  test('keeps the label and sound control in a shared header above the display and ended state', () => {
    const timer = normalizeMatchTimer({
      defaultDurationSeconds: 0,
      quarters: [{ durationSeconds: 0, remainingSeconds: 0, running: false, endAt: null }],
    }, 1);
    const { container } = render(<TimerHarness initialTimer={timer} />);
    const timerElement = container.querySelector('.quarter-timer');
    const topLine = timerElement.querySelector('.quarter-timer-topline');

    expect(topLine).toContainElement(screen.getByText('1Q 남은 시간'));
    expect(topLine).toContainElement(screen.getByRole('button', { name: '타이머 알림음 끄기' }));
    expect(timerElement.querySelector('.quarter-timer-display').nextElementSibling).toHaveClass('quarter-timer-ended');
  });

  test('plays the buzzer once when a running timer naturally expires', () => {
    render(<TimerHarness initialTimer={pausedTimer(1)} />);
    fireEvent.click(screen.getByRole('button', { name: '시작' }));
    expect(timerBuzzer.prepareTimerBuzzer).toHaveBeenCalledTimes(1);

    now += 1000;
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('종료')).toBeInTheDocument();
    expect(timerBuzzer.playTimerBuzzer).toHaveBeenCalledTimes(1);

    act(() => jest.advanceTimersByTime(2000));
    expect(timerBuzzer.playTimerBuzzer).toHaveBeenCalledTimes(1);
  });

  test('does not play for an already expired timer restored on mount', () => {
    const timer = normalizeMatchTimer(null, 1, 0);
    timer.quarters[0] = { ...timer.quarters[0], remainingSeconds: 1, running: true, endAt: 500 };
    render(<TimerHarness initialTimer={timer} />);

    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(timerBuzzer.playTimerBuzzer).not.toHaveBeenCalled();
  });

  test('persists the shared sound setting and suppresses automatic playback when off', () => {
    render(<TimerHarness initialTimer={pausedTimer(1)} />);
    fireEvent.click(screen.getByRole('button', { name: '타이머 알림음 끄기' }));
    expect(timerBuzzer.setTimerSoundEnabled).toHaveBeenCalledWith(false);
    expect(screen.getByRole('button', { name: '타이머 알림음 켜기' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: '시작' }));
    now += 1000;
    act(() => jest.advanceTimersByTime(1000));
    expect(timerBuzzer.playTimerBuzzer).not.toHaveBeenCalled();
  });

  test('allows preview while sound is off without changing the setting', async () => {
    render(<TimerHarness initialTimer={pausedTimer(10)} />);
    fireEvent.click(screen.getByRole('button', { name: '타이머 알림음 끄기' }));
    fireEvent.click(screen.getByRole('button', { name: '시간 설정' }));
    fireEvent.click(screen.getByRole('button', { name: '미리 듣기' }));
    await act(async () => Promise.resolve());

    expect(timerBuzzer.playTimerBuzzer).toHaveBeenCalledTimes(1);
    expect(timerBuzzer.setTimerSoundEnabled).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '타이머 알림음 켜기' })).toBeInTheDocument();
  });

  test('stops active sound on reset and component exit', () => {
    const { unmount } = render(<TimerHarness initialTimer={pausedTimer(10)} />);
    fireEvent.click(screen.getByRole('button', { name: '초기화' }));
    expect(timerBuzzer.stopTimerBuzzer).toHaveBeenCalled();
    const callsBeforeUnmount = timerBuzzer.stopTimerBuzzer.mock.calls.length;
    unmount();
    expect(timerBuzzer.stopTimerBuzzer.mock.calls.length).toBeGreaterThan(callsBeforeUnmount);
  });

  test('checks audio recovery when the page becomes visible again', () => {
    render(<TimerHarness initialTimer={pausedTimer(10)} />);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pageshow'));

    expect(timerBuzzer.recoverTimerBuzzer).toHaveBeenCalledTimes(2);
    expect(timerBuzzer.playTimerBuzzer).not.toHaveBeenCalled();
  });
});
