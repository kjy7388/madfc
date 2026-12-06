import { useEffect, useRef, useState } from 'react';
import {
  formatTimer,
  getTimerRemaining,
  pauseQuarterTimer,
  resetQuarterTimer,
  setQuarterTimerDuration,
  startQuarterTimer,
  stopExpiredQuarterTimer,
} from './quarterTimerState';
import {
  claimTimerEnd,
  isTimerSoundEnabled,
  playTimerBuzzer,
  prepareTimerBuzzer,
  recoverTimerBuzzer,
  setTimerSoundEnabled,
  stopTimerBuzzer,
} from './timerBuzzer';
import './quarter-timer.css';

const sanitizeTimeDraft = (value) =>
  String(value).replace(/\D/g, '').replace(/^0+(?=\d)/, '');

const normalizeTimePart = (value, max) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || value === '') return 0;
  return Math.min(max, Math.max(0, Math.floor(parsed)));
};

const selectInputValue = (event) => event.currentTarget.select();

export function TimerDurationInput({ durationSeconds, onChange, className = '', inline = false }) {
  const [minutes, setMinutes] = useState(String(Math.floor(durationSeconds / 60)));
  const [seconds, setSeconds] = useState(String(durationSeconds % 60));

  useEffect(() => {
    setMinutes(String(Math.floor(durationSeconds / 60)));
    setSeconds(String(durationSeconds % 60));
  }, [durationSeconds]);

  const commit = (nextMinutes = minutes, nextSeconds = seconds) => {
    const validMinutes = normalizeTimePart(nextMinutes, 99);
    const validSeconds = normalizeTimePart(nextSeconds, 59);
    setMinutes(String(validMinutes));
    setSeconds(String(validSeconds));
    onChange(validMinutes * 60 + validSeconds);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    }
  };

  const minuteInput = (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={minutes}
      onFocus={selectInputValue}
      onChange={(event) => setMinutes(sanitizeTimeDraft(event.target.value))}
      onBlur={() => commit(minutes, seconds)}
      onKeyDown={handleKeyDown}
      aria-label="기본 쿼터 시간 분"
    />
  );
  const secondInput = (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={seconds}
      onFocus={selectInputValue}
      onChange={(event) => setSeconds(sanitizeTimeDraft(event.target.value))}
      onBlur={() => commit(minutes, seconds)}
      onKeyDown={handleKeyDown}
      aria-label="기본 쿼터 시간 초"
    />
  );

  if (inline) {
    return (
      <div className={`timer-duration-inline ${className}`.trim()}>
        <span className="timer-duration-title">기본 쿼터 시간</span>
        <div className="timer-duration-inline-fields">
          <label>{minuteInput}<span>분</span></label>
          <label>{secondInput}<span>초</span></label>
        </div>
      </div>
    );
  }

  return (
    <fieldset className={`timer-duration-input ${className}`.trim()}>
      <legend>기본 쿼터 시간</legend>
      <label>{minuteInput}분</label>
      <label>{secondInput}초</label>
    </fieldset>
  );
}

function TimerSettings({ quarter, onSave, onClose, onPreview }) {
  const [minutes, setMinutes] = useState(String(Math.floor(quarter.remainingSeconds / 60)));
  const [seconds, setSeconds] = useState(String(quarter.remainingSeconds % 60));
  const save = () => {
    const validMinutes = normalizeTimePart(minutes, 99);
    const validSeconds = normalizeTimePart(seconds, 59);
    setMinutes(String(validMinutes));
    setSeconds(String(validSeconds));
    onSave(validMinutes * 60 + validSeconds);
    onClose();
  };
  const normalizeDraft = () => {
    setMinutes(String(normalizeTimePart(minutes, 99)));
    setSeconds(String(normalizeTimePart(seconds, 59)));
  };
  const handleSettingsKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      save();
    }
  };

  return (
    <div className="quarter-timer-settings" role="dialog" aria-label="현재 쿼터 시간 설정">
      <div className="quarter-timer-settings-fields">
        <label><input type="text" inputMode="numeric" pattern="[0-9]*" value={minutes} onFocus={selectInputValue} onChange={(event) => setMinutes(sanitizeTimeDraft(event.target.value))} onBlur={normalizeDraft} onKeyDown={handleSettingsKeyDown} aria-label="현재 쿼터 시간 분" />분</label>
        <label><input type="text" inputMode="numeric" pattern="[0-9]*" value={seconds} onFocus={selectInputValue} onChange={(event) => setSeconds(sanitizeTimeDraft(event.target.value))} onBlur={normalizeDraft} onKeyDown={handleSettingsKeyDown} aria-label="현재 쿼터 시간 초" />초</label>
      </div>
      <div className="quarter-timer-settings-actions">
        <button type="button" onClick={() => setMinutes((value) => Math.max(0, Number(value) - 1))}>-1분</button>
        <button type="button" onClick={() => setMinutes((value) => Math.min(99, Number(value) + 1))}>+1분</button>
        <button type="button" className="is-primary" onClick={save}>적용</button>
        <button type="button" onClick={onPreview}>미리 듣기</button>
        <button type="button" onClick={onClose}>취소</button>
      </div>
    </div>
  );
}

export default function QuarterTimer({ timer, quarterIndex, onChange, timerKey = 'scoreboard' }) {
  const [now, setNow] = useState(Date.now());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(isTimerSoundEnabled);
  const quarter = timer.quarters[quarterIndex];
  const remaining = getTimerRemaining(quarter, now);
  const runKey = quarter?.endAt ? `${timerKey}:${quarterIndex}:${quarter.endAt}` : null;
  const viewedQuarter = useRef(quarterIndex);
  const suppressedExpiredRun = useRef(quarter?.running && remaining <= 0 ? runKey : null);
  if (viewedQuarter.current !== quarterIndex) {
    viewedQuarter.current = quarterIndex;
    suppressedExpiredRun.current = quarter?.running && remaining <= 0 ? runKey : null;
  }

  useEffect(() => {
    if (!quarter?.running) return undefined;
    const intervalId = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(intervalId);
  }, [quarter?.running, quarter?.endAt]);

  useEffect(() => {
    if (quarter?.running && remaining <= 0) {
      if (runKey !== suppressedExpiredRun.current && claimTimerEnd(runKey) && soundEnabled) {
        playTimerBuzzer();
      }
      onChange((current) => stopExpiredQuarterTimer(current, quarterIndex));
    }
  }, [onChange, quarter?.running, quarterIndex, remaining, runKey, soundEnabled]);

  useEffect(() => {
    stopTimerBuzzer();
    setSettingsOpen(false);
    setNow(Date.now());
  }, [quarterIndex]);

  useEffect(() => () => stopTimerBuzzer(), []);

  useEffect(() => {
    const recoverAudio = () => {
      if (document.visibilityState === 'visible') recoverTimerBuzzer();
    };
    document.addEventListener('visibilitychange', recoverAudio);
    window.addEventListener('pageshow', recoverAudio);
    return () => {
      document.removeEventListener('visibilitychange', recoverAudio);
      window.removeEventListener('pageshow', recoverAudio);
    };
  }, []);

  const urgency = remaining === 0
    ? 'is-ended'
    : remaining <= 10
      ? 'is-danger'
      : remaining <= 60
        ? 'is-warning'
        : '';

  const toggleTimer = () => {
    const actionTime = Date.now();
    setNow(actionTime);
    if (!quarter.running) prepareTimerBuzzer();
    onChange((current) =>
      quarter.running
        ? pauseQuarterTimer(current, quarterIndex, actionTime)
        : startQuarterTimer(current, quarterIndex, actionTime)
    );
  };

  const resetTimer = () => {
    stopTimerBuzzer();
    const actionTime = Date.now();
    setNow(actionTime);
    onChange((current) => resetQuarterTimer(current, quarterIndex, actionTime));
  };

  const saveDuration = (seconds) => {
    stopTimerBuzzer();
    const actionTime = Date.now();
    setNow(actionTime);
    onChange((current) =>
      setQuarterTimerDuration(current, quarterIndex, seconds, actionTime)
    );
  };

  const toggleSound = () => {
    const enabled = !soundEnabled;
    setSoundEnabled(enabled);
    setTimerSoundEnabled(enabled);
    if (enabled) prepareTimerBuzzer();
    else stopTimerBuzzer();
  };

  const previewSound = () => {
    prepareTimerBuzzer().then(() => playTimerBuzzer());
  };

  return (
    <section className="quarter-timer" aria-label={`${quarterIndex + 1}쿼터 타이머`}>
      <div className="quarter-timer-topline">
        <p className="quarter-timer-label">{quarterIndex + 1}Q 남은 시간</p>
        <button
          type="button"
          className={`quarter-timer-sound-toggle ${soundEnabled ? 'is-on' : 'is-off'}`}
          onClick={toggleSound}
          aria-label={`타이머 알림음 ${soundEnabled ? '끄기' : '켜기'}`}
          aria-pressed={soundEnabled}
          title={`알림음 ${soundEnabled ? 'ON' : 'OFF'}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4z" />
            {soundEnabled ? <path d="M16 8c1.3 1 2 2.3 2 4s-.7 3-2 4M18.5 5.5c2 1.7 3 3.8 3 6.5s-1 4.8-3 6.5" /> : <path d="m16 9 5 6m0-6-5 6" />}
          </svg>
        </button>
      </div>
      <strong className={`quarter-timer-display ${urgency}`.trim()} aria-live="polite">{formatTimer(remaining)}</strong>
      {remaining === 0 && <span className="quarter-timer-ended">종료</span>}
      <div className="quarter-timer-controls">
        <button
          type="button"
          className="is-primary"
          onClick={toggleTimer}
          disabled={remaining <= 0 && !quarter.running}
        >
          {quarter.running ? '일시정지' : '시작'}
        </button>
        <button type="button" onClick={resetTimer}>초기화</button>
        <button type="button" onClick={() => setSettingsOpen((open) => !open)}>시간 설정</button>
      </div>
      {settingsOpen && (
        <TimerSettings
          quarter={{ ...quarter, remainingSeconds: remaining }}
          onSave={saveDuration}
          onPreview={previewSound}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </section>
  );
}
