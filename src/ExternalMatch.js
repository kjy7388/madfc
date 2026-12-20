import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QuarterTimer, { TimerDurationInput } from './QuarterTimer';
import {
  normalizeMatchTimer,
  pauseQuarterTimer,
  setDefaultTimerDuration,
} from './quarterTimerState';
import {
  buildExternalRotation,
  normalizeRotationProgress,
  rotationBasisLabel,
  ROTATION_STATUS,
} from './externalRotation';
import {
  detectExternalMatchFormat,
  recommendExternalRotation,
  recommendationToLineup,
  ROTATION_ROLE,
} from './externalRotationRecommendation';
import { stopTimerBuzzer } from './timerBuzzer';
import './external-match.css';

export const EXTERNAL_STORAGE_KEY = 'madfc-external-match-v1';
export const AUTO_ROTATION_STORAGE_KEY = 'madfc-external-auto-rotation-enabled';
const DEFAULT_QUARTERS = 8;

export const ATTENDANCE_OPTIONS = [
  { value: '', label: '미선택', score: 0, attended: false },
  { value: 'present', label: '정상출석', score: 3, attended: true },
  { value: 'changed', label: '불참 후 참석변경', score: 2, attended: true },
  { value: 'late', label: '지각', score: 1, attended: true },
  { value: 'absent', label: '불참', score: 0, attended: false },
];
const GUEST_ATTENDANCE_OPTIONS = [
  { value: '', label: '미선택' },
  { value: 'present', label: '출석' },
];

function localDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function emptyQuarter(index) {
  return {
    number: index + 1,
    initialized: false,
    lineup: {},
    lineupRecorded: false,
    goalkeeperId: null,
    lineupSource: null,
    unavailablePlayerIds: [],
  };
}

export function createInitialExternalMatch() {
  return {
    version: 1,
    matchType: 'external-scoreboard',
    date: localDate(),
    venue: '',
    opponent: '',
    quarterCount: DEFAULT_QUARTERS,
    quarterMinutes: '',
    phase: 'setup',
    currentQuarter: 0,
    attendance: {},
    temporaryPlayers: [],
    quarters: Array.from({ length: DEFAULT_QUARTERS }, (_, index) => emptyQuarter(index)),
    events: [],
    nextSequence: 1,
    timer: normalizeMatchTimer(null, DEFAULT_QUARTERS),
    rotationProgress: { completedThrough: -1, activeQuarter: null },
    rotationAutomation: { teamSize: null, formatMessage: '', assignments: {} },
    dedicatedGoalkeeperId: null,
  };
}

function normalizeRotationAutomation(match) {
  const saved = match?.rotationAutomation;
  if (saved && typeof saved === 'object') {
    return {
      teamSize: [5, 6].includes(saved.teamSize) ? saved.teamSize : null,
      formatMessage: saved.formatMessage || '',
      assignments: saved.assignments && typeof saved.assignments === 'object' ? saved.assignments : {},
    };
  }
  const progress = normalizeRotationProgress(match);
  if (progress.completedThrough >= 0) {
    const attendingIds = Object.entries(match?.attendance || {})
      .filter(([, status]) => isAttending(status))
      .map(([playerId]) => playerId);
    const detected = detectExternalMatchFormat({ quarter: match?.quarters?.[0], attendingIds });
    if (detected.valid) return { teamSize: detected.teamSize, formatMessage: detected.message, assignments: {} };
  }
  return { teamSize: null, formatMessage: '', assignments: {} };
}

function loadSavedExternalMatch() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
    if (saved?.version === 1 && Array.isArray(saved.quarters) && Array.isArray(saved.events)) {
      const dedicatedGoalkeeperId = saved.dedicatedGoalkeeperId && isAttending(saved.attendance?.[saved.dedicatedGoalkeeperId])
        ? String(saved.dedicatedGoalkeeperId)
        : null;
      return {
        ...createInitialExternalMatch(),
        ...saved,
        attendance: saved.attendance || {},
        temporaryPlayers: saved.temporaryPlayers || [],
        quarters: saved.quarters.map((quarter, index) => ({
          ...emptyQuarter(index),
          ...quarter,
          lineup: quarter.lineup || {},
          unavailablePlayerIds: Array.isArray(quarter.unavailablePlayerIds)
            ? [...new Set(quarter.unavailablePlayerIds.filter(Boolean).map(String))]
            : [],
        })),
        timer: normalizeMatchTimer(saved.timer, saved.quarterCount || saved.quarters.length),
        rotationProgress: normalizeRotationProgress(saved),
        rotationAutomation: normalizeRotationAutomation(saved),
        dedicatedGoalkeeperId,
      };
    }
  } catch (error) {
    // Invalid browser data should not block the scoreboard.
  }
  return createInitialExternalMatch();
}

function getAttendanceOption(status) {
  return ATTENDANCE_OPTIONS.find((option) => option.value === status) || ATTENDANCE_OPTIONS[0];
}

function isAttending(status) {
  return getAttendanceOption(status).attended;
}

function isGuestPlayer(player) {
  return player?.guest === true || player?.temporary === true;
}

function guestAttendanceValue(status) {
  return status === 'present' || status === 'changed' || status === 'late' ? 'present' : '';
}

function sortPlayersByName(players) {
  return [...players].sort((a, b) => {
    const nameOrder = a.name.localeCompare(b.name, 'ko-KR');
    return nameOrder || String(a.id).localeCompare(String(b.id), 'ko-KR');
  });
}

function compareScoreboardPlayers(a, b) {
  const guestOrder = Number(isGuestPlayer(a)) - Number(isGuestPlayer(b));
  if (guestOrder) return guestOrder;
  const nameOrder = (a?.name || '').localeCompare(b?.name || '', 'ko-KR');
  return nameOrder || String(a?.id || '').localeCompare(String(b?.id || ''), 'ko-KR');
}

function sortScoreboardPlayers(players) {
  return [...players].sort(compareScoreboardPlayers);
}

function initializeQuarter(quarter, playerIds, previousQuarter = null) {
  if (quarter.initialized) return quarter;
  const lineup = Object.fromEntries(playerIds.map((playerId) => [playerId, previousQuarter?.lineup?.[playerId] === true]));
  const goalkeeperId = previousQuarter?.goalkeeperId && lineup[previousQuarter.goalkeeperId]
    ? previousQuarter.goalkeeperId
    : null;
  const unavailablePlayerIds = previousQuarter
    ? (previousQuarter.unavailablePlayerIds || []).filter((playerId) => playerIds.includes(playerId))
    : quarter.unavailablePlayerIds || [];
  unavailablePlayerIds.forEach((playerId) => { lineup[playerId] = false; });
  return {
    ...quarter,
    initialized: true,
    lineup,
    lineupRecorded: previousQuarter?.lineupRecorded === true,
    goalkeeperId,
    lineupSource: previousQuarter ? 'copied' : quarter.lineupSource,
    unavailablePlayerIds,
  };
}

function loadAutoRotationEnabled() {
  try {
    return window.localStorage.getItem(AUTO_ROTATION_STORAGE_KEY) !== 'false';
  } catch (error) {
    return true;
  }
}

function eventsForQuarter(match, quarterNumber) {
  return match.events
    .filter((event) => event.quarter === quarterNumber)
    .sort((a, b) => a.sequence - b.sequence);
}

export function getExternalQuarterScore(match, quarterNumber) {
  return eventsForQuarter(match, quarterNumber).reduce((score, event) => {
    if (event.team === 'MAD') score.mad += 1;
    if (event.team === 'OPPONENT') score.opponent += 1;
    return score;
  }, { mad: 0, opponent: 0 });
}

export function getExternalTotals(match) {
  return match.events.reduce((score, event) => {
    if (event.team === 'MAD') score.mad += 1;
    if (event.team === 'OPPONENT') score.opponent += 1;
    return score;
  }, { mad: 0, opponent: 0 });
}

export function getExternalPlayerTotals(match, playerMap) {
  const ids = new Set();
  Object.entries(match.attendance).forEach(([playerId, status]) => {
    if (isAttending(status)) ids.add(playerId);
  });
  match.quarters.forEach((quarter) => Object.keys(quarter.lineup || {}).forEach((playerId) => ids.add(playerId)));
  match.events.forEach((event) => {
    if (event.scorerId) ids.add(event.scorerId);
    if (event.assistId) ids.add(event.assistId);
  });

  const totals = Object.fromEntries([...ids].map((playerId) => [playerId, {
    playerId,
    goals: 0,
    assists: 0,
    appearances: 0,
    plusMinus: 0,
    goalkeeperQuarters: 0,
  }]));

  match.events.forEach((event) => {
    if (event.team !== 'MAD') return;
    if (event.scorerId && totals[event.scorerId]) totals[event.scorerId].goals += 1;
    if (event.assistId && totals[event.assistId]) totals[event.assistId].assists += 1;
  });

  match.quarters.forEach((quarter) => {
    const score = getExternalQuarterScore(match, quarter.number);
    Object.entries(quarter.lineup || {}).forEach(([playerId, played]) => {
      if (!played || !totals[playerId]) return;
      totals[playerId].appearances += 1;
      totals[playerId].plusMinus += score.mad - score.opponent;
    });
    if (quarter.goalkeeperId && totals[quarter.goalkeeperId]) totals[quarter.goalkeeperId].goalkeeperQuarters += 1;
  });

  return Object.values(totals)
    .filter((row) => playerMap[row.playerId])
    .sort((a, b) => (playerMap[a.playerId]?.name || '').localeCompare(playerMap[b.playerId]?.name || '', 'ko-KR'));
}

function formatSigned(value) {
  return value > 0 ? `+${value}` : `${value}`;
}

function attendanceLabel(match, playerId, player) {
  const option = getAttendanceOption(match.attendance[playerId]);
  if (isGuestPlayer(player)) return `${guestAttendanceValue(match.attendance[playerId]) ? '출석' : '미선택'} / 출석점수 제외`;
  return `${option.label} / ${option.score}점`;
}

function eventDescription(event, playerMap) {
  if (event.team === 'OPPONENT') return '실점';
  const scorer = playerMap[event.scorerId]?.name || '알 수 없는 선수';
  const assist = event.assistId ? `${playerMap[event.assistId]?.name || '알 수 없는 선수'} 도움` : '도움 없음';
  return `${scorer} 득점 / ${assist}`;
}

export function formatExternalExportText(match, playerMap) {
  const totals = getExternalTotals(match);
  const playerTotals = getExternalPlayerTotals(match, playerMap);
  const lines = [
    '[MAD FC 상대전 기록]', '',
    `경기일: ${match.date}`,
    `장소: ${match.venue || '미입력'}`,
    `상대팀: ${match.opponent || '미입력'}`,
    `전체 쿼터: ${match.quarterCount}쿼터`,
    '', '[최종 스코어]', `MAD FC ${totals.mad} : ${totals.opponent} ${match.opponent || '상대팀'}`,
    '', '[쿼터별 스코어]',
    ...match.quarters.map((quarter) => {
      const score = getExternalQuarterScore(match, quarter.number);
      return `${quarter.number}Q: MAD FC ${score.mad} - ${score.opponent} ${match.opponent || '상대팀'}`;
    }),
    '', '[쿼터별 득점 기록]',
  ];

  match.quarters.forEach((quarter) => {
    const events = eventsForQuarter(match, quarter.number);
    lines.push('', `[${quarter.number}Q]`);
    if (!events.length) lines.push('기록 없음');
    events.forEach((event, index) => lines.push(`${index + 1}. ${eventDescription(event, playerMap)}`));
  });

  lines.push('', '[쿼터별 출전 선수 및 골키퍼]');
  match.quarters.forEach((quarter) => {
    const names = Object.entries(quarter.lineup || {})
      .filter(([, played]) => played)
      .map(([playerId]) => playerMap[playerId]?.name || '알 수 없는 선수');
    const goalkeeper = quarter.goalkeeperId ? playerMap[quarter.goalkeeperId]?.name || '알 수 없는 선수' : '미선택';
    lines.push(`${quarter.number}Q: ${quarter.lineupRecorded ? (names.join(', ') || '출전 선수 없음') : '출전 정보 미입력'} / GK ${goalkeeper}`);
  });

  lines.push('', '[선수별 최종 기록]');
  playerTotals.forEach((row) => {
    const player = playerMap[row.playerId];
    const status = attendanceLabel(match, row.playerId, player);
    lines.push(`${player.name}: ${row.goals}골 ${row.assists}도움 ${row.goals + row.assists}P / ${row.appearances}쿼터 / 득실마진 ${formatSigned(row.plusMinus)} / GK ${row.goalkeeperQuarters}쿼터 / ${status}`);
  });

  return lines.join('\n');
}

function makeEventId() {
  return `event-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function ExternalMatch({ players, modeSwitcher = null }) {
  const [match, setMatch] = useState(loadSavedExternalMatch);
  const [temporaryName, setTemporaryName] = useState('');
  const [eventDraft, setEventDraft] = useState(null);
  const [copyStatus, setCopyStatus] = useState('');
  const [fallbackText, setFallbackText] = useState('');
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('record');
  const [rotationScope, setRotationScope] = useState('completed');
  const [autoRotationEnabled, setAutoRotationEnabledState] = useState(loadAutoRotationEnabled);
  const quarterAdvanceLock = useRef(false);
  const allPlayers = useMemo(() => [...players, ...match.temporaryPlayers], [players, match.temporaryPlayers]);
  const rotationPlayers = useMemo(() => sortScoreboardPlayers(allPlayers), [allPlayers]);
  const playerMap = useMemo(() => Object.fromEntries(allPlayers.map((player) => [player.id, player])), [allPlayers]);
  const attendingIds = allPlayers.filter((player) => isAttending(match.attendance[player.id])).map((player) => player.id);
  const dedicatedGoalkeeperId = attendingIds.includes(match.dedicatedGoalkeeperId)
    ? match.dedicatedGoalkeeperId
    : null;
  const activeQuarter = match.quarters[match.currentQuarter];
  const activePlayerIds = [...new Set([...Object.keys(activeQuarter?.lineup || {}), ...attendingIds])]
    .sort((firstId, secondId) => compareScoreboardPlayers(
      playerMap[firstId] || { id: firstId, name: firstId, guest: true },
      playerMap[secondId] || { id: secondId, name: secondId, guest: true }
    ));
  const totals = getExternalTotals(match);
  const activeScore = getExternalQuarterScore(match, activeQuarter?.number || 1);
  const playerTotals = getExternalPlayerTotals(match, playerMap);
  const activeLineupCount = activePlayerIds.filter((playerId) => activeQuarter?.lineup?.[playerId] === true).length;
  const activeGoalkeeperCount = activeQuarter?.goalkeeperId && activeQuarter.lineup?.[activeQuarter.goalkeeperId] === true ? 1 : 0;
  const activeFieldCount = Math.max(0, activeLineupCount - activeGoalkeeperCount);
  const activeUnavailableCount = (activeQuarter?.unavailablePlayerIds || []).filter((playerId) => activePlayerIds.includes(playerId)).length;
  const activeRestCount = Math.max(0, activePlayerIds.length - activeLineupCount - activeUnavailableCount);
  const rotationProgress = normalizeRotationProgress(match);
  const rotation = buildExternalRotation({
    players: rotationPlayers,
    attendance: match.attendance,
    quarters: match.quarters,
    progress: rotationProgress,
    includeCurrent: rotationScope === 'current',
    displayQuarterIndex: match.currentQuarter,
    dedicatedGoalkeeperId,
  });

  useEffect(() => {
    window.localStorage.setItem(EXTERNAL_STORAGE_KEY, JSON.stringify(match));
  }, [match]);

  function setAutoRotationEnabled(enabled) {
    setAutoRotationEnabledState(enabled);
    try {
      window.localStorage.setItem(AUTO_ROTATION_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch (error) {
      // The current match remains usable when preference storage is unavailable.
    }
  }

  const updateTimer = useCallback((updater) => {
    setMatch((current) => ({
      ...current,
      timer: updater(normalizeMatchTimer(current.timer, current.quarterCount)),
    }));
  }, []);

  function updateInfo(field, value) {
    setMatch((current) => ({ ...current, [field]: value }));
  }

  function changeQuarterCount(value) {
    const quarterCount = Math.min(12, Math.max(1, Number(value) || DEFAULT_QUARTERS));
    setMatch((current) => {
      const quarters = Array.from({ length: quarterCount }, (_, index) => current.quarters[index] || emptyQuarter(index));
      return {
        ...current,
        quarterCount,
        quarters,
        currentQuarter: Math.min(current.currentQuarter, quarterCount - 1),
        timer: normalizeMatchTimer(current.timer, quarterCount),
        rotationProgress: normalizeRotationProgress({
          ...current,
          quarterCount,
          quarters,
          currentQuarter: Math.min(current.currentQuarter, quarterCount - 1),
        }),
      };
    });
  }

  function updateAttendance(playerId, status) {
    setMatch((current) => ({
      ...current,
      attendance: { ...current.attendance, [playerId]: status },
      dedicatedGoalkeeperId: current.dedicatedGoalkeeperId === playerId && !isAttending(status)
        ? null
        : current.dedicatedGoalkeeperId,
    }));
  }

  function changeDedicatedGoalkeeper(playerId) {
    setMatch((current) => ({
      ...current,
      dedicatedGoalkeeperId: playerId && isAttending(current.attendance[playerId]) ? playerId : null,
    }));
  }

  function addTemporaryPlayer(event) {
    event.preventDefault();
    const name = temporaryName.trim();
    if (!name) return;
    const player = { id: `temp-${Date.now()}`, name, temporary: true, guest: true };
    setMatch((current) => ({
      ...current,
      temporaryPlayers: [...current.temporaryPlayers, player],
      attendance: { ...current.attendance, [player.id]: 'present' },
    }));
    setTemporaryName('');
  }

  function startMatch() {
    if (!match.opponent.trim()) {
      window.alert('상대팀 이름을 입력해 주세요.');
      return;
    }
    if (!attendingIds.length) {
      window.alert('실제 참석 선수를 한 명 이상 선택해 주세요.');
      return;
    }
    setMatch((current) => {
      const currentAttendees = allPlayers.filter((player) => isAttending(current.attendance[player.id])).map((player) => player.id);
      const quarters = [...current.quarters];
      quarters[0] = initializeQuarter(quarters[0], currentAttendees);
      return {
        ...current,
        phase: 'running',
        currentQuarter: 0,
        quarters,
        timer: normalizeMatchTimer(current.timer, current.quarterCount),
        rotationProgress: { completedThrough: -1, activeQuarter: 0 },
      };
    });
    setRotationScope('completed');
    setActiveWorkspaceTab('record');
  }

  function viewQuarter(index) {
    setMatch((current) => {
      if (index < 0 || index >= current.quarterCount) return current;
      const currentAttendees = allPlayers.filter((player) => isAttending(current.attendance[player.id])).map((player) => player.id);
      const quarters = [...current.quarters];
      quarters[index] = initializeQuarter(quarters[index], currentAttendees, index > 0 ? quarters[index - 1] : null);
      let timer = normalizeMatchTimer(current.timer, current.quarterCount);
      timer = pauseQuarterTimer(timer, current.currentQuarter);
      timer = pauseQuarterTimer(timer, index);
      return { ...current, currentQuarter: index, quarters, timer };
    });
  }

  function advanceQuarter() {
    if (quarterAdvanceLock.current) return;
    const progress = normalizeRotationProgress(match);
    if (!Number.isInteger(progress.activeQuarter)) return;

    if (match.currentQuarter !== progress.activeQuarter) {
      if (match.currentQuarter < progress.activeQuarter) {
        viewQuarter(Math.min(match.currentQuarter + 1, progress.activeQuarter));
      } else {
        window.alert(`실제 경기 진행 위치는 ${progress.activeQuarter + 1}Q입니다. 현재 진행 쿼터로 돌아갑니다.`);
        viewQuarter(progress.activeQuarter);
      }
      return;
    }

    const nextQuarter = progress.activeQuarter + 1;
    if (nextQuarter >= match.quarterCount) return;
    if (
      activeWorkspaceTab === 'rotation' &&
      !window.confirm(`현재 ${progress.activeQuarter + 1}Q 출전 선수를 구성 중입니다. ${progress.activeQuarter + 1}Q를 완료하고 ${nextQuarter + 1}Q로 이동하시겠습니까?`)
    ) return;

    quarterAdvanceLock.current = true;
    setMatch((current) => {
      const currentProgress = normalizeRotationProgress(current);
      if (
        current.currentQuarter !== currentProgress.activeQuarter ||
        currentProgress.activeQuarter !== progress.activeQuarter
      ) return current;

      const attendees = allPlayers.filter((player) => isAttending(current.attendance[player.id])).map((player) => player.id);
      const quarters = [...current.quarters];
      const existingTarget = quarters[nextQuarter];
      let targetQuarter = initializeQuarter(existingTarget, attendees, quarters[currentProgress.activeQuarter]);
      let rotationAutomation = normalizeRotationAutomation(current);

      if (!rotationAutomation.teamSize && currentProgress.activeQuarter === 0) {
        const format = detectExternalMatchFormat({ quarter: quarters[0], attendingIds: attendees });
        rotationAutomation = {
          ...rotationAutomation,
          teamSize: format.valid ? format.teamSize : null,
          formatMessage: format.message,
        };
      }

      const assignments = { ...rotationAutomation.assignments };
      const hasLegacyOrManualLineup = existingTarget.initialized && !existingTarget.lineupSource
        ? true
        : existingTarget.lineupSource === 'manual';
      if (hasLegacyOrManualLineup) {
        assignments[nextQuarter] = { status: 'protected', message: '기존에 직접 구성한 라인업을 유지했습니다.' };
      } else if (!autoRotationEnabled) {
        assignments[nextQuarter] = { status: 'disabled', message: '자동 로테이션이 꺼져 있습니다.' };
      } else if (!rotationAutomation.teamSize) {
        assignments[nextQuarter] = { status: 'unavailable', message: rotationAutomation.formatMessage || '경기 방식이 확정되지 않아 자동 배정을 적용하지 않았습니다.' };
      } else {
        const recommendation = recommendExternalRotation({
          attendingIds: attendees,
          knownPlayerIds: allPlayers.map((player) => player.id),
          teamSize: rotationAutomation.teamSize,
          completedQuarters: quarters.slice(0, nextQuarter),
          targetQuarter: nextQuarter,
          unavailablePlayerIds: targetQuarter.unavailablePlayerIds,
          dedicatedGoalkeeperId: current.dedicatedGoalkeeperId,
        });
        if (recommendation.valid) {
          const lineup = recommendationToLineup(recommendation, attendees);
          targetQuarter = {
            ...targetQuarter,
            initialized: true,
            lineup,
            goalkeeperId: recommendation.goalkeeperId,
            lineupRecorded: true,
            lineupSource: 'auto',
            unavailablePlayerIds: recommendation.unavailableIds,
          };
          assignments[nextQuarter] = {
            status: 'applied',
            teamSize: rotationAutomation.teamSize,
            fieldIds: recommendation.fieldIds,
            goalkeeperId: recommendation.goalkeeperId,
            restIds: recommendation.restIds,
            unavailableIds: recommendation.unavailableIds,
            reasons: recommendation.reasons,
            messages: recommendation.messages,
            initialLineup: lineup,
            dedicatedGoalkeeperApplied: recommendation.dedicatedGoalkeeperApplied,
          };
        } else {
          assignments[nextQuarter] = { status: 'unavailable', message: recommendation.messages[0] };
        }
      }
      quarters[nextQuarter] = targetQuarter;
      rotationAutomation = { ...rotationAutomation, assignments };
      let timer = normalizeMatchTimer(current.timer, current.quarterCount);
      timer = pauseQuarterTimer(timer, currentProgress.activeQuarter);
      timer = pauseQuarterTimer(timer, nextQuarter);
      return {
        ...current,
        currentQuarter: nextQuarter,
        quarters,
        timer,
        rotationProgress: { completedThrough: currentProgress.activeQuarter, activeQuarter: nextQuarter },
        rotationAutomation,
      };
    });
    setRotationScope('completed');
    setActiveWorkspaceTab('rotation');
    window.setTimeout(() => { quarterAdvanceLock.current = false; }, 350);
  }

  function finishMatch() {
    setMatch((current) => ({ ...current, phase: 'finished' }));
    setActiveWorkspaceTab('record');
  }

  function toggleLineup(playerId) {
    setMatch((current) => {
      const quarters = [...current.quarters];
      const quarter = quarters[current.currentQuarter];
      const nextPlayed = quarter.lineup?.[playerId] !== true;
      const unavailablePlayerIds = (quarter.unavailablePlayerIds || []).filter((id) => id !== playerId);
      quarters[current.currentQuarter] = {
        ...quarter,
        lineup: { ...(quarter.lineup || {}), [playerId]: nextPlayed },
        lineupRecorded: true,
        lineupSource: 'manual',
        goalkeeperId: !nextPlayed && quarter.goalkeeperId === playerId ? null : quarter.goalkeeperId,
        unavailablePlayerIds,
      };
      return { ...current, quarters };
    });
  }

  function changeGoalkeeper(playerId) {
    setMatch((current) => {
      const quarters = [...current.quarters];
      const quarter = quarters[current.currentQuarter];
      const unavailablePlayerIds = (quarter.unavailablePlayerIds || []).filter((id) => id !== playerId);
      const lineup = playerId ? { ...(quarter.lineup || {}), [playerId]: true } : quarter.lineup;
      quarters[current.currentQuarter] = { ...quarter, lineup, goalkeeperId: playerId || null, unavailablePlayerIds, lineupRecorded: true, lineupSource: 'manual' };
      return { ...current, quarters };
    });
  }

  function changeRotationStatus(playerId, status) {
    const progress = normalizeRotationProgress(match);
    if (!Number.isInteger(progress.activeQuarter)) return;
    const quarterNumber = progress.activeQuarter + 1;
    const hasPlayerEvent = match.events.some((event) =>
      event.quarter === quarterNumber && (event.scorerId === playerId || event.assistId === playerId)
    );
    if (
      (status === ROTATION_STATUS.REST || status === ROTATION_STATUS.UNAVAILABLE) && hasPlayerEvent &&
      !window.confirm('이 선수의 득점 또는 도움 기록이 있습니다. 경기 이벤트는 유지한 채 출전 명단에서 제외하시겠습니까?')
    ) return;

    setMatch((current) => {
      const currentProgress = normalizeRotationProgress(current);
      if (!Number.isInteger(currentProgress.activeQuarter)) return current;
      const index = currentProgress.activeQuarter;
      const quarters = [...current.quarters];
      const quarter = quarters[index];
      const lineup = { ...(quarter.lineup || {}) };
      let goalkeeperId = quarter.goalkeeperId;
      let unavailablePlayerIds = [...(quarter.unavailablePlayerIds || [])].filter((id) => id !== playerId);

      if (status === ROTATION_STATUS.FIELD) {
        lineup[playerId] = true;
        if (goalkeeperId === playerId) goalkeeperId = null;
      } else if (status === ROTATION_STATUS.GOALKEEPER) {
        lineup[playerId] = true;
        goalkeeperId = playerId;
      } else if (status === ROTATION_STATUS.UNAVAILABLE) {
        lineup[playerId] = false;
        unavailablePlayerIds.push(playerId);
        if (goalkeeperId === playerId) goalkeeperId = null;
      } else {
        lineup[playerId] = false;
        if (goalkeeperId === playerId) goalkeeperId = null;
      }

      quarters[index] = { ...quarter, lineup, goalkeeperId, unavailablePlayerIds, lineupRecorded: true, lineupSource: 'manual' };
      return { ...current, quarters };
    });
  }

  function addOpponentGoal() {
    setMatch((current) => ({
      ...current,
      events: [...current.events, {
        id: makeEventId(), quarter: current.currentQuarter + 1, sequence: current.nextSequence,
        team: 'OPPONENT', type: 'goal', scorerId: null, assistId: null, createdAt: new Date().toISOString(),
      }],
      nextSequence: current.nextSequence + 1,
    }));
  }

  function openMadGoal() {
    const lineupIds = activePlayerIds.filter((playerId) => activeQuarter.lineup?.[playerId] === true);
    if (!lineupIds.length) {
      window.alert('현재 쿼터 출전 선수를 먼저 선택해 주세요.');
      return;
    }
    setEventDraft({ id: null, team: 'MAD', quarter: activeQuarter.number, scorerId: '', assistId: '' });
  }

  function openEvent(event) {
    setEventDraft({ ...event });
  }

  function saveEventDraft() {
    if (!eventDraft) return;
    if (eventDraft.team === 'MAD' && !eventDraft.scorerId) {
      window.alert('득점 선수를 선택해 주세요.');
      return;
    }
    if (eventDraft.scorerId && eventDraft.scorerId === eventDraft.assistId) {
      window.alert('득점자와 어시스트 선수는 같을 수 없습니다.');
      return;
    }
    setMatch((current) => {
      if (eventDraft.id) {
        return { ...current, events: current.events.map((event) => event.id === eventDraft.id ? { ...event, ...eventDraft } : event) };
      }
      const event = {
        ...eventDraft,
        id: makeEventId(),
        sequence: current.nextSequence,
        type: 'goal',
        createdAt: new Date().toISOString(),
      };
      return { ...current, events: [...current.events, event], nextSequence: current.nextSequence + 1 };
    });
    setEventDraft(null);
  }

  function deleteEvent(eventId) {
    if (!window.confirm('이 득점 기록을 삭제할까요?')) return;
    setMatch((current) => ({ ...current, events: current.events.filter((event) => event.id !== eventId) }));
    setEventDraft(null);
  }

  function undoLastEvent() {
    if (!match.events.length) return;
    const lastEvent = [...match.events].sort((a, b) => b.sequence - a.sequence)[0];
    setMatch((current) => ({ ...current, events: current.events.filter((event) => event.id !== lastEvent.id) }));
  }

  async function copyMatch() {
    const text = formatExternalExportText(match, playerMap);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(text);
      setFallbackText('');
      setCopyStatus('전체 상대전 기록을 복사했습니다.');
    } catch (error) {
      setFallbackText(text);
      setCopyStatus('자동 복사가 지원되지 않습니다. 아래 텍스트를 직접 복사해 주세요.');
    }
  }

  function resetMatch() {
    if (!window.confirm('현재 상대전 기록이 삭제됩니다. 기록을 복사했는지 확인한 뒤 새 경기를 시작할까요?')) return;
    stopTimerBuzzer();
    setMatch(createInitialExternalMatch());
    setEventDraft(null);
    setCopyStatus('');
    setFallbackText('');
    setActiveWorkspaceTab('record');
    setRotationScope('completed');
  }

  const activeEvents = eventsForQuarter(match, activeQuarter?.number || 1);

  return (
    <div className="internal-page external-page">
      <header className="internal-scoreboard external-scoreboard">
        <div className="internal-topline"><a href="/" className="internal-back">← 공식 기록</a>{modeSwitcher}<span>EXTERNAL MATCH</span></div>
        <div className="scoreboard-header-content">
          <div className="scoreboard-match-info">
            <h1>{match.opponent ? `MAD FC vs ${match.opponent}` : 'MAD FC 상대전'}</h1>
            <time dateTime={match.date}>{match.date.replaceAll('-', '.')}</time>
            <div className="internal-main-score" aria-label={`MAD FC ${totals.mad} 대 ${totals.opponent} ${match.opponent || '상대팀'}`}>
              <span>MAD FC</span><strong>{totals.mad}</strong><em>:</em><strong>{totals.opponent}</strong><span>{match.opponent || 'OPPONENT'}</span>
            </div>
            <p>현재 {match.currentQuarter + 1}Q · {activeScore.mad} : {activeScore.opponent}</p>
          </div>
          <QuarterTimer timer={match.timer} quarterIndex={match.currentQuarter} onChange={updateTimer} timerKey="external" />
        </div>
      </header>

      {match.phase === 'setup' ? (
        <main className="internal-shell">
          <section className="internal-card external-setup-card">
            <div className="internal-section-head"><span>01</span><div><b>MATCH SETUP</b><h2>상대전 경기 설정</h2></div></div>
            <ExternalInfoFields match={match} onChange={updateInfo} onQuarterCountChange={changeQuarterCount}>
              <TimerDurationInput
                className="external-default-timer"
                inline
                durationSeconds={match.timer.defaultDurationSeconds}
                onChange={(seconds) =>
                  setMatch((current) => ({
                    ...current,
                    timer: setDefaultTimerDuration(current.timer, seconds, current.quarterCount),
                  }))
                }
              />
            </ExternalInfoFields>
            <AttendanceEditor players={allPlayers} attendance={match.attendance} onChange={updateAttendance} temporaryName={temporaryName} onTemporaryNameChange={setTemporaryName} onAddTemporary={addTemporaryPlayer} />
            <button className="internal-primary external-start" type="button" onClick={startMatch}>경기 시작</button>
          </section>
        </main>
      ) : (
        <main className="internal-shell external-shell">
          <section className="internal-card quarter-control-card external-quarter-control">
            <div className="quarter-tabs" role="tablist" aria-label="쿼터 선택">
              {match.quarters.map((quarter, index) => {
                const score = getExternalQuarterScore(match, quarter.number);
                return <button type="button" className={index === match.currentQuarter ? 'active' : ''} onClick={() => viewQuarter(index)} key={quarter.number}><b>{quarter.number}Q</b><small>{score.mad}:{score.opponent}</small></button>;
              })}
            </div>
            <div className="quarter-actions external-quarter-actions">
              {match.currentQuarter > 0 ? <button className="internal-secondary" type="button" onClick={() => viewQuarter(match.currentQuarter - 1)}>이전 Q</button> : null}
              {match.currentQuarter < match.quarterCount - 1 ? <button className="internal-primary" type="button" onClick={advanceQuarter}>다음 Q</button> : null}
              <button className="internal-secondary" type="button" onClick={finishMatch}>결과 보기</button>
            </div>
          </section>

          <nav className="external-workspace-tabs" aria-label="상대전 화면 선택">
            <button type="button" className={activeWorkspaceTab === 'record' ? 'active' : ''} aria-pressed={activeWorkspaceTab === 'record'} onClick={() => setActiveWorkspaceTab('record')}>경기 기록</button>
            <button type="button" className={activeWorkspaceTab === 'rotation' ? 'active' : ''} aria-pressed={activeWorkspaceTab === 'rotation'} onClick={() => setActiveWorkspaceTab('rotation')}>로테이션 현황</button>
          </nav>

          {activeWorkspaceTab === 'record' ? (
            <>
              <section className="external-live-grid">
            <section className="internal-card external-lineup-card">
              <header><div><span>{activeQuarter.number}Q</span><h2>출전 선수</h2></div><strong>{activeScore.mad} : {activeScore.opponent}</strong></header>
              <label className="goalkeeper-select">골키퍼
                <select value={activeQuarter.goalkeeperId || ''} onChange={(event) => changeGoalkeeper(event.target.value)}>
                  <option value="">미선택</option>
                  {activePlayerIds.filter((playerId) => activeQuarter.lineup?.[playerId] === true).map((playerId) => <option value={playerId} key={playerId}>{playerMap[playerId]?.name}</option>)}
                </select>
              </label>
              <div className="external-lineup-summary" aria-label={`${activeQuarter.number}Q 출전 인원 요약`}>
                <strong>{activeLineupCount} / {activePlayerIds.length}명 출전</strong>
                <span>GK {activeGoalkeeperCount}명 · 필드 {activeFieldCount}명 · 휴식 {activeRestCount}명 · 불참 {activeUnavailableCount}명</span>
              </div>
              <div className="external-lineup-list">
                {activePlayerIds.map((playerId) => {
                  const row = playerTotals.find((item) => item.playerId === playerId) || { goals: 0, assists: 0 };
                  const selected = activeQuarter.lineup?.[playerId] === true;
                  const unavailable = (activeQuarter.unavailablePlayerIds || []).includes(playerId);
                  const goalkeeper = selected && activeQuarter.goalkeeperId === playerId;
                  const role = unavailable ? '불참' : goalkeeper ? 'GK' : selected ? '필드' : '휴식';
                  const roleClass = unavailable ? 'is-unavailable' : goalkeeper ? 'is-goalkeeper' : selected ? 'is-field' : 'is-rest';
                  return (
                    <label className={`external-lineup-row ${roleClass}`} key={playerId}>
                      <input type="checkbox" checked={selected} onChange={() => toggleLineup(playerId)} aria-label={`${playerMap[playerId]?.name} 출전 선택`} />
                      <span className="external-lineup-player">{playerMap[playerId]?.name}{playerMap[playerId]?.guest ? <small>용병</small> : null}</span>
                      <b className="external-lineup-role">{role}</b>
                      <em>{row.goals}골 · {row.assists}도움</em>
                    </label>
                  );
                })}
              </div>
            </section>

            <section className="internal-card external-events-card">
              <div className="external-goal-actions">
                <button className="mad-goal-button" type="button" onClick={openMadGoal}>MAD FC 득점 +</button>
                <button className="opponent-goal-button" type="button" onClick={addOpponentGoal}>{match.opponent || '상대팀'} 득점 +</button>
                <button className="undo-event-button" type="button" onClick={undoLastEvent} disabled={!match.events.length}>실행 취소</button>
              </div>
              <header><div><span>GOAL EVENTS</span><h2>{activeQuarter.number}Q 득점 순서</h2></div></header>
              <div className="external-event-list">
                {!activeEvents.length ? <p className="internal-empty">아직 득점 기록이 없습니다.</p> : null}
                {activeEvents.map((event, index) => (
                  <article className={`external-event-row ${event.team === 'OPPONENT' ? 'opponent' : ''}`} key={event.id}>
                    <b>{index + 1}</b><span>{eventDescription(event, playerMap)}</span>
                    <button type="button" onClick={() => openEvent(event)}>수정</button>
                    <button type="button" onClick={() => deleteEvent(event.id)}>삭제</button>
                  </article>
                ))}
              </div>
            </section>
              </section>

              <section className="internal-card live-roster-card external-live-settings">
                <details>
                  <summary>경기 정보 및 참석 선수 수정</summary>
                  <ExternalInfoFields match={match} onChange={updateInfo} onQuarterCountChange={changeQuarterCount} compact />
                  <AttendanceEditor players={allPlayers} attendance={match.attendance} onChange={updateAttendance} temporaryName={temporaryName} onTemporaryNameChange={setTemporaryName} onAddTemporary={addTemporaryPlayer} compact />
                </details>
              </section>
            </>
          ) : (
            <RotationDashboard
              rotation={rotation}
              progress={rotationProgress}
              currentQuarter={match.currentQuarter}
              quarterCount={match.quarterCount}
              includeCurrent={rotationScope === 'current'}
              onScopeChange={(includeCurrent) => setRotationScope(includeCurrent ? 'current' : 'completed')}
              onStatusChange={changeRotationStatus}
              playerMap={playerMap}
              quarters={match.quarters}
              automation={normalizeRotationAutomation(match)}
              autoRotationEnabled={autoRotationEnabled}
              onAutoRotationChange={setAutoRotationEnabled}
              dedicatedGoalkeeperId={dedicatedGoalkeeperId}
              dedicatedGoalkeeperOptions={rotationPlayers.filter((player) => attendingIds.includes(player.id))}
              onDedicatedGoalkeeperChange={changeDedicatedGoalkeeper}
            />
          )}

          {match.phase === 'finished' ? <ExternalResultSummary match={match} playerMap={playerMap} playerTotals={playerTotals} onCopy={copyMatch} copyStatus={copyStatus} fallbackText={fallbackText} /> : null}
          <button className="internal-reset" type="button" onClick={resetMatch}>새 상대전 시작</button>
        </main>
      )}

      {eventDraft ? <EventEditor draft={eventDraft} match={match} playerMap={playerMap} onChange={setEventDraft} onSave={saveEventDraft} onDelete={eventDraft.id ? () => deleteEvent(eventDraft.id) : null} onClose={() => setEventDraft(null)} /> : null}
    </div>
  );
}

function ExternalInfoFields({ match, onChange, onQuarterCountChange, compact = false, children = null }) {
  return (
    <div className={`external-info-grid ${compact ? 'compact' : ''} ${children ? 'with-timer' : ''}`.trim()}>
      <label>경기 날짜<input type="date" value={match.date} onChange={(event) => onChange('date', event.target.value)} /></label>
      <label>경기 장소<input value={match.venue} onChange={(event) => onChange('venue', event.target.value)} placeholder="예: 용산" /></label>
      <label>상대팀 이름<input value={match.opponent} onChange={(event) => onChange('opponent', event.target.value)} placeholder="상대팀" /></label>
      <label>전체 쿼터 수<input type="number" min="1" max="12" value={match.quarterCount} disabled={match.phase !== 'setup'} onChange={(event) => onQuarterCountChange(event.target.value)} /></label>
      {children}
    </div>
  );
}

const ROTATION_CELL = {
  [ROTATION_STATUS.FIELD]: { text: 'F', label: '필드 출전' },
  [ROTATION_STATUS.GOALKEEPER]: { text: 'GK', label: '골키퍼 출전' },
  [ROTATION_STATUS.REST]: { text: '-', label: '휴식' },
  [ROTATION_STATUS.UNAVAILABLE]: { text: 'X', label: '불참' },
  [ROTATION_STATUS.PLANNED]: { text: 'F', label: '필드 출전 예정' },
  [ROTATION_STATUS.PLANNED_GOALKEEPER]: { text: 'GK', label: '골키퍼 출전 예정' },
  [ROTATION_STATUS.PLANNED_REST]: { text: '-', label: '휴식 예정' },
  [ROTATION_STATUS.PLANNED_UNAVAILABLE]: { text: 'X', label: '불참 예정' },
  [ROTATION_STATUS.UPCOMING]: { text: '·', label: '미진행' },
};

function RotationStatusCell({ status, current = false }) {
  const cell = ROTATION_CELL[status];
  return <span className={`rotation-status ${status} ${current ? 'current' : ''}`.trim()} title={cell.label} aria-label={cell.label}>{cell.text}</span>;
}

function RotationStatusEditor({ player, status, onChange }) {
  const [open, setOpen] = useState(false);
  const cell = ROTATION_CELL[status];
  return (
    <div className="rotation-status-editor">
      <button type="button" className={`rotation-status ${status} current`} aria-label={`${player.name} 현재 쿼터 출전 상태 변경`} aria-expanded={open} onClick={() => setOpen((value) => !value)}>{cell.text}</button>
      {open ? (
        <div className="rotation-status-menu" role="menu" aria-label={`${player.name} 출전 상태`}>
          <button type="button" onClick={() => { onChange(ROTATION_STATUS.FIELD); setOpen(false); }}>필드 출전</button>
          <button type="button" onClick={() => { onChange(ROTATION_STATUS.GOALKEEPER); setOpen(false); }}>GK 출전</button>
          <button type="button" onClick={() => { onChange(ROTATION_STATUS.REST); setOpen(false); }}>휴식</button>
          <button type="button" onClick={() => { onChange(ROTATION_STATUS.UNAVAILABLE); setOpen(false); }}>불참</button>
        </div>
      ) : null}
    </div>
  );
}

function RotationDashboard({ rotation, progress, currentQuarter, quarterCount, includeCurrent, onScopeChange, onStatusChange, playerMap, quarters, automation, autoRotationEnabled, onAutoRotationChange, dedicatedGoalkeeperId, dedicatedGoalkeeperOptions, onDedicatedGoalkeeperChange }) {
  const quarterIndexes = Array.from({ length: quarterCount }, (_, index) => index);
  const activeIndex = progress.activeQuarter;
  const activeLineup = Number.isInteger(activeIndex) ? quarters[activeIndex]?.lineup || {} : {};
  const plannedCount = Object.values(activeLineup).filter(Boolean).length;
  const plannedGoalkeeper = Number.isInteger(activeIndex) ? playerMap[quarters[activeIndex]?.goalkeeperId]?.name : null;
  const plannedFieldCount = Math.max(0, plannedCount - Number(Boolean(plannedGoalkeeper)));
  const plannedUnavailableCount = Number.isInteger(activeIndex) ? (quarters[activeIndex]?.unavailablePlayerIds || []).length : 0;
  const isViewingActualQuarter = currentQuarter === activeIndex;
  const activeAssignment = Number.isInteger(activeIndex) ? automation.assignments?.[activeIndex] : null;
  const automaticReasons = activeAssignment?.status === 'applied'
    ? Object.entries(activeAssignment.reasons || {}).map(([playerId, detail]) => ({
      playerId,
      name: playerMap[playerId]?.name || playerId,
      ...detail,
    }))
    : [];
  const manualChanges = activeAssignment?.status === 'applied'
    ? automaticReasons.filter(({ playerId, role }) => {
      const currentRole = (quarters[activeIndex]?.unavailablePlayerIds || []).includes(playerId)
        ? ROTATION_ROLE.UNAVAILABLE
        : quarters[activeIndex]?.goalkeeperId === playerId
        ? ROTATION_ROLE.GOALKEEPER
        : quarters[activeIndex]?.lineup?.[playerId] === true
          ? ROTATION_ROLE.FIELD
          : ROTATION_ROLE.REST;
      return currentRole !== role;
    }).map(({ playerId, name, role }) => {
      const currentRole = (quarters[activeIndex]?.unavailablePlayerIds || []).includes(playerId)
        ? ROTATION_ROLE.UNAVAILABLE
        : quarters[activeIndex]?.goalkeeperId === playerId
        ? ROTATION_ROLE.GOALKEEPER
        : quarters[activeIndex]?.lineup?.[playerId] === true
          ? ROTATION_ROLE.FIELD
          : ROTATION_ROLE.REST;
      const labels = { field: '필드', goalkeeper: 'GK', rest: '휴식', unavailable: '불참' };
      return `${name}: ${labels[role]} → ${labels[currentRole]}`;
    })
    : [];
  const recommendations = [
    rotation.recommendations.rest.length
      ? <p className="rest" key="rest"><b>휴식 권장</b>{rotation.recommendations.rest.map((row) => row.player.name).join(', ')} <span>(4Q 이상 연속 필드)</span></p>
      : null,
    rotation.recommendations.caution.length
      ? <p className="caution" key="caution"><b>체력 주의</b>{rotation.recommendations.caution.map((row) => row.player.name).join(', ')} <span>(3Q 연속 필드)</span></p>
      : null,
    rotation.recommendations.play.length
      ? <p className="play" key="play"><b>출전 권장</b>{rotation.recommendations.play.map((row) => row.player.name).join(', ')}</p>
      : null,
    rotation.recommendations.goalkeeper.length
      ? <p className="goalkeeper" key="goalkeeper"><b>GK 미경험</b>{rotation.recommendations.goalkeeper.map((row) => row.player.name).join(', ')}</p>
      : null,
  ].filter(Boolean);

  return (
    <section className="internal-card rotation-dashboard" aria-label="선수 로테이션 현황">
      <header className="rotation-head">
        <div><span>ROTATION STATUS</span><h2>선수 로테이션 현황</h2></div>
        <div className="rotation-scope-panel">
          <label className="auto-rotation-toggle">
            <input type="checkbox" checked={autoRotationEnabled} onChange={(event) => onAutoRotationChange(event.target.checked)} />
            <span>자동 로테이션 {autoRotationEnabled ? 'ON' : 'OFF'}</span>
          </label>
          <label className="dedicated-goalkeeper-select">
            <span>전담 GK</span>
            <select aria-label="전담 GK" value={dedicatedGoalkeeperId || ''} onChange={(event) => onDedicatedGoalkeeperChange(event.target.value)}>
              <option value="">없음 (기존 로테이션)</option>
              {dedicatedGoalkeeperOptions.map((player) => <option value={player.id} key={player.id}>{player.name}</option>)}
            </select>
          </label>
          <div className="rotation-scope-toggle" aria-label="로테이션 집계 기준">
            <button type="button" className={!includeCurrent ? 'active' : ''} aria-pressed={!includeCurrent} onClick={() => onScopeChange(false)}>이전 Q까지</button>
            <button type="button" className={includeCurrent ? 'active' : ''} aria-pressed={includeCurrent} onClick={() => onScopeChange(true)} disabled={!Number.isInteger(activeIndex)}>현재 Q 포함</button>
          </div>
          <strong>{rotationBasisLabel(progress, includeCurrent)}</strong>
          {!isViewingActualQuarter && Number.isInteger(activeIndex) ? <small>실제 진행 {activeIndex + 1}Q · 현재 {currentQuarter + 1}Q 조회 중</small> : null}
          {automation.teamSize ? <small>{automation.teamSize}대{automation.teamSize} 경기 방식</small> : null}
        </div>
      </header>

      <div className="rotation-summary">
        <p><span>현재 참석</span><b>{rotation.currentAttendingCount}명</b>{rotation.currentUnavailableCount > 0 ? <small>전체 {rotation.attendingCount}명 · 불참 {rotation.currentUnavailableCount}명</small> : null}</p>
        <p><span>평균 출전</span><b>{rotation.averageAppearances.toFixed(1)}Q</b></p>
        {rotation.dedicatedGoalkeeperApplied
          ? <p><span>전담 GK</span><b>{playerMap[dedicatedGoalkeeperId]?.name}</b></p>
          : <p><span>GK 미경험</span><b>{rotation.goalkeeperUnexperienced}명</b></p>}
      </div>

      {!rotation.rows.length ? <p className="internal-empty">현재 참석자로 등록된 선수가 없습니다.</p> : (
        <>
          <div className="rotation-table-wrap">
            <table className="rotation-table">
              <thead><tr>
                <th>선수</th><th>출전</th><th>필드</th><th>GK</th><th>연속<br />출전</th><th>연속<br />필드</th><th>연속<br />휴식</th>
                {quarterIndexes.map((index) => <th className={index === currentQuarter ? 'current' : ''} key={index}>{index + 1}Q</th>)}
              </tr></thead>
              <tbody>
                {rotation.rows.map((row) => (
                  <tr key={row.player.id}>
                    <td><b>{row.player.name}</b>{isGuestPlayer(row.player) ? <small>용병</small> : null}</td>
                    <td>{row.appearances}</td><td>{row.field}</td><td className={row.goalkeeper === 0 ? 'gk-zero' : ''}>{row.goalkeeper}</td>
                    <td>{row.consecutiveAppearances}</td>
                    <td className={row.consecutiveField >= 4 ? 'rest-alert' : row.consecutiveField === 3 ? 'caution-alert' : ''}>{row.consecutiveField}</td>
                    <td className={row.consecutiveRest >= 2 ? 'play-alert' : ''}>{row.consecutiveRest}</td>
                    {row.history.map((status, index) => <td className={index === currentQuarter ? 'current' : ''} key={index}>{index === activeIndex ? <RotationStatusEditor player={row.player} status={status} onChange={(nextStatus) => onStatusChange(row.player.id, nextStatus)} /> : <RotationStatusCell status={status} current={index === currentQuarter} />}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rotation-mobile-list">
            {rotation.rows.map((row) => (
              <article key={row.player.id}>
                <header><b>{row.player.name}{isGuestPlayer(row.player) ? <small>용병</small> : null}</b><span>출전 {row.appearances} · 필드 {row.field} · GK {row.goalkeeper}</span></header>
                <p><span>연속 출전 <b>{row.consecutiveAppearances}</b></span><span>연속 필드 <b>{row.consecutiveField}</b></span><span>연속 휴식 <b>{row.consecutiveRest}</b></span></p>
                <div>{row.history.map((status, index) => <label key={index}><em>{index + 1}Q</em>{index === activeIndex ? <RotationStatusEditor player={row.player} status={status} onChange={(nextStatus) => onStatusChange(row.player.id, nextStatus)} /> : <RotationStatusCell status={status} current={index === currentQuarter} />}</label>)}</div>
              </article>
            ))}
          </div>
        </>
      )}

      <div className="rotation-legend">
        {[ROTATION_STATUS.FIELD, ROTATION_STATUS.GOALKEEPER, ROTATION_STATUS.REST, ROTATION_STATUS.UNAVAILABLE, ROTATION_STATUS.PLANNED, ROTATION_STATUS.PLANNED_GOALKEEPER, ROTATION_STATUS.PLANNED_REST, ROTATION_STATUS.PLANNED_UNAVAILABLE, ROTATION_STATUS.UPCOMING].map((status) => (
          <span key={status}><RotationStatusCell status={status} />{ROTATION_CELL[status].label}</span>
        ))}
      </div>
      {Number.isInteger(activeIndex) ? <div className="rotation-plan-note"><b>{automation.teamSize ? `${automation.teamSize}대${automation.teamSize} · ` : ''}{activeIndex + 1}Q 출전 예정 {plannedCount}명 · GK {plannedGoalkeeper || '미지정'} · 필드 {plannedFieldCount}명 · 휴식 {Math.max(0, rotation.attendingCount - plannedCount - plannedUnavailableCount)}명 · 불참 {plannedUnavailableCount}명</b><span>{activeIndex + 1}Q 셀을 터치하여 출전 선수 및 GK를 변경할 수 있습니다.</span></div> : null}
      <div className="rotation-insights">
        <aside className="rotation-auto-reasons">
          <h3>{Number.isInteger(activeIndex) ? `${activeIndex + 1}Q 자동 로테이션 배정 사유` : '자동 로테이션'}</h3>
          {!Number.isInteger(activeIndex) ? <p>진행 중인 쿼터가 없습니다.</p> : activeIndex === 0 && !activeAssignment ? <p>1Q는 직접 구성하는 쿼터입니다.</p> : null}
          {activeAssignment?.status !== 'applied' && activeAssignment?.message ? <p>{activeAssignment.message}</p> : null}
          {activeAssignment?.status === 'applied' ? (
            <>
              {manualChanges.length ? <p className="manual-change"><b>수동 수정됨</b> 아래 내용은 최초 자동 배정 기준입니다.<br />{manualChanges.join(', ')}</p> : <p className="auto-complete">자동 배정 완료 · 최초 추천과 현재 라인업이 일치합니다.</p>}
              {[
                [ROTATION_ROLE.FIELD, '필드 배정'],
                [ROTATION_ROLE.GOALKEEPER, 'GK 배정'],
                [ROTATION_ROLE.REST, '휴식 배정'],
                [ROTATION_ROLE.UNAVAILABLE, '불참 제외'],
              ].map(([role, label]) => {
                const rows = automaticReasons.filter((item) => item.role === role);
                return rows.length ? <p key={role}><b>{label}</b>{rows.map((item) => `${item.name}: ${item.reason}`).join(' · ')}</p> : null;
              })}
              {(activeAssignment.messages || []).map((message) => <p className="auto-warning" key={message}>{message}</p>)}
            </>
          ) : null}
          {!activeAssignment && activeIndex > 0 ? <p>저장된 자동 배정 사유가 없습니다.</p> : null}
        </aside>
        <aside className="rotation-recommendations"><h3>전체 로테이션 현황 · {rotationBasisLabel(progress, includeCurrent)}</h3>{recommendations.length ? recommendations : <p>현재 표시할 운영 권장 사항이 없습니다.</p>}</aside>
      </div>
    </section>
  );
}

function AttendanceEditor({ players, attendance, onChange, temporaryName, onTemporaryNameChange, onAddTemporary, compact = false }) {
  const memberPlayers = sortPlayersByName(players.filter((player) => !isGuestPlayer(player)));
  const guestPlayers = sortPlayersByName(players.filter(isGuestPlayer));
  return (
    <section className={`external-attendance ${compact ? 'compact' : ''}`}>
      <div className="external-subhead"><span>ATTENDANCE</span><h2>참석 선수 및 출석 상태</h2></div>
      <div className="attendance-groups">
        <AttendanceGroup title="정규 멤버" players={memberPlayers} attendance={attendance} onChange={onChange} />
        <AttendanceGroup title="용병" players={guestPlayers} attendance={attendance} onChange={onChange} guest />
      </div>
      <form className="temporary-player-form" onSubmit={onAddTemporary}>
        <input value={temporaryName} onChange={(event) => onTemporaryNameChange(event.target.value)} placeholder="임시 용병 이름" aria-label="임시 용병 이름" />
        <button type="submit">용병 추가</button>
      </form>
    </section>
  );
}

function AttendanceGroup({ title, players, attendance, onChange, guest = false }) {
  return (
    <section className={`attendance-group ${guest ? 'guest' : 'member'}`}>
      <h3>{title}</h3>
      <div className="external-attendance-list">
        {players.length ? players.map((player) => {
          const option = getAttendanceOption(attendance[player.id]);
          const value = guest ? guestAttendanceValue(attendance[player.id]) : attendance[player.id] || '';
          const options = guest ? GUEST_ATTENDANCE_OPTIONS : ATTENDANCE_OPTIONS;
          return (
            <label className="external-attendance-row" key={player.id}>
              <span>{player.name}{guest ? <small>용병</small> : null}</span>
              <select value={value} onChange={(event) => onChange(player.id, event.target.value)} aria-label={`${player.name} 출석 상태`}>
                {options.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
              </select>
              <em>{guest ? '집계 제외' : `${option.score}점`}</em>
            </label>
          );
        }) : <p className="attendance-group-empty">등록된 선수가 없습니다.</p>}
      </div>
    </section>
  );
}

function EventEditor({ draft, match, playerMap, onChange, onSave, onDelete, onClose }) {
  const quarter = match.quarters[draft.quarter - 1];
  const lineupIds = Object.entries(quarter?.lineup || {}).filter(([, played]) => played).map(([playerId]) => playerId);
  return (
    <div className="external-event-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="external-event-modal" role="dialog" aria-modal="true" aria-labelledby="event-editor-title">
        <header><div><span>GOAL EVENT</span><h2 id="event-editor-title">{draft.id ? '득점 기록 수정' : 'MAD FC 득점 기록'}</h2></div><button type="button" onClick={onClose} aria-label="득점 기록 닫기">×</button></header>
        <label>쿼터<select value={draft.quarter} onChange={(event) => onChange({ ...draft, quarter: Number(event.target.value), scorerId: '', assistId: '' })}>{match.quarters.map((item) => <option value={item.number} key={item.number}>{item.number}Q</option>)}</select></label>
        {draft.team === 'MAD' ? (
          <>
            <label>득점 선수<select value={draft.scorerId || ''} onChange={(event) => onChange({ ...draft, scorerId: event.target.value, assistId: event.target.value === draft.assistId ? '' : draft.assistId })}><option value="">선택</option>{lineupIds.map((playerId) => <option value={playerId} key={playerId}>{playerMap[playerId]?.name}</option>)}</select></label>
            <label>어시스트<select value={draft.assistId || ''} onChange={(event) => onChange({ ...draft, assistId: event.target.value })}><option value="">없음</option>{lineupIds.filter((playerId) => playerId !== draft.scorerId).map((playerId) => <option value={playerId} key={playerId}>{playerMap[playerId]?.name}</option>)}</select></label>
          </>
        ) : <p>실점 이벤트의 쿼터를 수정할 수 있습니다.</p>}
        <div className="external-event-modal-actions">{onDelete ? <button className="delete" type="button" onClick={onDelete}>삭제</button> : null}<button type="button" onClick={onClose}>취소</button><button className="save" type="button" onClick={onSave}>저장</button></div>
      </section>
    </div>
  );
}

function ExternalResultSummary({ match, playerMap, playerTotals, onCopy, copyStatus, fallbackText }) {
  const totals = getExternalTotals(match);
  return (
    <section className="internal-card result-summary external-result-summary">
      <div className="internal-section-head"><span>FINAL</span><div><b>MATCH RESULT</b><h2>상대전 경기 결과</h2></div></div>
      <div className="external-result-info"><span>{match.date}</span><span>{match.venue || '장소 미입력'}</span><span>{match.quarterCount}쿼터</span></div>
      <div className="final-score">MAD FC <strong>{totals.mad} : {totals.opponent}</strong> {match.opponent}</div>
      <div className="external-result-grid">
        <div className="external-result-block"><h3>쿼터별 스코어</h3><table><thead><tr><th>쿼터</th><th>MAD FC</th><th>{match.opponent}</th></tr></thead><tbody>{match.quarters.map((quarter) => { const score = getExternalQuarterScore(match, quarter.number); return <tr key={quarter.number}><td>{quarter.number}Q</td><td>{score.mad}</td><td>{score.opponent}</td></tr>; })}</tbody></table></div>
        <div className="external-result-block"><h3>선수별 기록</h3><div className="external-result-players">{playerTotals.map((row) => <p key={row.playerId}><b>{playerMap[row.playerId]?.name}</b><span>{row.goals}골 · {row.assists}도움 · {row.goals + row.assists}P</span><em>{row.appearances}쿼터 · {formatSigned(row.plusMinus)} · GK {row.goalkeeperQuarters}Q</em><small>{attendanceLabel(match, row.playerId, playerMap[row.playerId])}</small></p>)}</div></div>
      </div>
      <div className="external-quarter-events-result"><h3>쿼터별 득점 기록</h3>{match.quarters.map((quarter) => { const events = eventsForQuarter(match, quarter.number); return <article key={quarter.number}><b>{quarter.number}Q · GK {quarter.goalkeeperId ? playerMap[quarter.goalkeeperId]?.name : '미선택'}</b>{events.length ? events.map((event, index) => <span key={event.id}>{index + 1}. {eventDescription(event, playerMap)}</span>) : <span>기록 없음</span>}</article>; })}</div>
      <button className="internal-primary" type="button" onClick={onCopy}>전체 상대전 기록 복사</button>
      {copyStatus ? <p className="copy-status" role="status">{copyStatus}</p> : null}
      {fallbackText ? <textarea className="copy-fallback" value={fallbackText} readOnly onFocus={(event) => event.target.select()} aria-label="직접 복사할 상대전 기록" /> : null}
    </section>
  );
}
