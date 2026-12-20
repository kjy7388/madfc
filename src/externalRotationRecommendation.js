export const ROTATION_ROLE = {
  FIELD: 'field',
  GOALKEEPER: 'goalkeeper',
  REST: 'rest',
  UNAVAILABLE: 'unavailable',
};

const uniqueIds = (ids) => [...new Set((ids || []).filter(Boolean).map(String))];

function roleForQuarter(quarter, playerId) {
  if ((quarter?.unavailablePlayerIds || []).map(String).includes(String(playerId))) return ROTATION_ROLE.UNAVAILABLE;
  if (quarter?.lineup?.[playerId] !== true) return ROTATION_ROLE.REST;
  return quarter.goalkeeperId === playerId ? ROTATION_ROLE.GOALKEEPER : ROTATION_ROLE.FIELD;
}

function trailingCount(history, role) {
  let count = 0;
  for (let index = history.length - 1; index >= 0 && history[index] === role; index -= 1) count += 1;
  return count;
}

function trailingAppearances(history) {
  let count = 0;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index] === ROTATION_ROLE.REST || history[index] === ROTATION_ROLE.UNAVAILABLE) break;
    count += 1;
  }
  return count;
}

function lastIndex(history, role) {
  return history.lastIndexOf(role);
}

export function buildRotationPlayerStats(attendingIds, completedQuarters) {
  return uniqueIds(attendingIds).map((playerId) => {
    const history = (completedQuarters || []).map((quarter) => roleForQuarter(quarter, playerId));
    const consecutiveAppearances = trailingAppearances(history);
    const appearanceStreak = consecutiveAppearances ? history.slice(-consecutiveAppearances) : [];
    return {
      playerId,
      history,
      previousRole: history.at(-1) || null,
      fieldCount: history.filter((role) => role === ROTATION_ROLE.FIELD).length,
      goalkeeperCount: history.filter((role) => role === ROTATION_ROLE.GOALKEEPER).length,
      restCount: history.filter((role) => role === ROTATION_ROLE.REST).length,
      availableCount: history.filter((role) => role !== ROTATION_ROLE.UNAVAILABLE).length,
      unavailableCount: history.filter((role) => role === ROTATION_ROLE.UNAVAILABLE).length,
      consecutiveAppearances,
      consecutiveAppearanceField: appearanceStreak.filter((role) => role === ROTATION_ROLE.FIELD).length,
      consecutiveAppearanceGoalkeeper: appearanceStreak.filter((role) => role === ROTATION_ROLE.GOALKEEPER).length,
      consecutiveField: trailingCount(history, ROTATION_ROLE.FIELD),
      consecutiveGoalkeeper: trailingCount(history, ROTATION_ROLE.GOALKEEPER),
      consecutiveRest: trailingCount(history, ROTATION_ROLE.REST),
      lastField: lastIndex(history, ROTATION_ROLE.FIELD),
      lastGoalkeeper: lastIndex(history, ROTATION_ROLE.GOALKEEPER),
      lastRest: lastIndex(history, ROTATION_ROLE.REST),
    };
  });
}

export function detectExternalMatchFormat({ quarter, attendingIds }) {
  const attendance = new Set(uniqueIds(attendingIds));
  const selectedIds = Object.entries(quarter?.lineup || {})
    .filter(([, selected]) => selected === true)
    .map(([playerId]) => String(playerId));
  const goalkeeperId = quarter?.goalkeeperId ? String(quarter.goalkeeperId) : null;

  if (!goalkeeperId) return { valid: false, teamSize: null, message: '1Q 골키퍼가 지정되지 않아 경기 방식을 확정하지 못했습니다.' };
  if (!attendance.has(goalkeeperId) || !selectedIds.includes(goalkeeperId)) {
    return { valid: false, teamSize: null, message: '1Q 골키퍼가 참석 및 출전 명단과 일치하지 않습니다.' };
  }
  if (new Set(selectedIds).size !== selectedIds.length || selectedIds.some((id) => !attendance.has(id))) {
    return { valid: false, teamSize: null, message: '1Q 출전 선수 데이터가 참석 명단과 일치하지 않습니다.' };
  }
  if (![5, 6].includes(selectedIds.length)) {
    return { valid: false, teamSize: null, message: '1Q 전체 출전 인원이 5명 또는 6명이 아니어서 자동 로테이션을 적용하지 않았습니다.' };
  }
  if (attendance.size < selectedIds.length) {
    return { valid: false, teamSize: null, message: '참석 인원이 경기 출전 인원보다 적습니다.' };
  }
  return {
    valid: true,
    teamSize: selectedIds.length,
    fieldCount: selectedIds.length - 1,
    message: `${selectedIds.length}대${selectedIds.length} 경기 방식이 확정되었습니다.`,
  };
}

function combinations(items, count, start = 0, selected = [], output = []) {
  if (selected.length === count) {
    output.push([...selected]);
    return output;
  }
  for (let index = start; index <= items.length - (count - selected.length); index += 1) {
    selected.push(items[index]);
    combinations(items, count, index + 1, selected, output);
    selected.pop();
  }
  return output;
}

const spread = (values) => values.length ? Math.max(...values) - Math.min(...values) : 0;
const squareSum = (values) => values.reduce((sum, value) => sum + value * value, 0);

function compareScore(left, right) {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function availabilityRate(count, availableCount) {
  return availableCount > 0 ? count / availableCount : null;
}

function scoreCandidate(stats, fieldSet, goalkeeperId) {
  const resulting = stats.map((stat) => {
    const role = stat.playerId === goalkeeperId
      ? ROTATION_ROLE.GOALKEEPER
      : fieldSet.has(stat.playerId)
        ? ROTATION_ROLE.FIELD
        : ROTATION_ROLE.REST;
    return {
      ...stat,
      role,
      nextField: stat.fieldCount + Number(role === ROTATION_ROLE.FIELD),
      nextGoalkeeper: stat.goalkeeperCount + Number(role === ROTATION_ROLE.GOALKEEPER),
      nextRest: stat.restCount + Number(role === ROTATION_ROLE.REST),
      nextAvailable: stat.availableCount + 1,
      nextConsecutiveAppearances: role === ROTATION_ROLE.REST ? 0 : stat.consecutiveAppearances + 1,
      nextConsecutiveField: role === ROTATION_ROLE.FIELD ? stat.consecutiveField + 1 : 0,
    };
  });
  const goalkeeper = resulting.find((row) => row.role === ROTATION_ROLE.GOALKEEPER);
  const previousGoalkeeper = stats.find((row) => row.previousRole === ROTATION_ROLE.GOALKEEPER);
  const roleRecency = resulting.reduce((sum, row) => {
    if (row.role === ROTATION_ROLE.FIELD) return sum + row.lastField;
    if (row.role === ROTATION_ROLE.GOALKEEPER) return sum + row.lastGoalkeeper;
    return sum + row.lastRest;
  }, 0);
  const hasDifferentAvailability = new Set(resulting.map((row) => row.availableCount)).size > 1;
  const fieldRates = resulting.map((row) => availabilityRate(row.nextField, row.nextAvailable));
  const goalkeeperRates = resulting.map((row) => availabilityRate(row.nextGoalkeeper, row.nextAvailable));
  const restRates = resulting.map((row) => availabilityRate(row.nextRest, row.nextAvailable));
  return [
    resulting.filter((row) => row.role === ROTATION_ROLE.REST && row.previousRole === ROTATION_ROLE.REST).length,
    -resulting.filter((row) => row.role === ROTATION_ROLE.FIELD && row.previousRole === ROTATION_ROLE.REST).length,
    Math.max(...resulting.map((row) => row.nextConsecutiveAppearances)),
    resulting.filter((row) => row.nextConsecutiveAppearances >= 4).length,
    squareSum(resulting.map((row) => row.nextConsecutiveAppearances)),
    goalkeeper?.goalkeeperCount ?? Number.MAX_SAFE_INTEGER,
    goalkeeper?.previousRole === ROTATION_ROLE.GOALKEEPER ? 1 : 0,
    -(goalkeeper?.consecutiveField || 0),
    -(goalkeeper?.fieldCount || 0),
    goalkeeper?.lastGoalkeeper ?? Number.MAX_SAFE_INTEGER,
    previousGoalkeeper && previousGoalkeeper.role !== ROTATION_ROLE.FIELD ? 1 : 0,
    Math.max(...resulting.map((row) => row.nextConsecutiveField)),
    squareSum(resulting.map((row) => row.nextConsecutiveField)),
    hasDifferentAvailability ? spread(goalkeeperRates) : 0,
    hasDifferentAvailability ? squareSum(goalkeeperRates) : 0,
    spread(resulting.map((row) => row.nextGoalkeeper)),
    squareSum(resulting.map((row) => row.nextGoalkeeper)),
    hasDifferentAvailability ? spread(fieldRates) : 0,
    hasDifferentAvailability ? squareSum(fieldRates) : 0,
    spread(resulting.map((row) => row.nextField)),
    squareSum(resulting.map((row) => row.nextField)),
    hasDifferentAvailability ? spread(restRates) : 0,
    hasDifferentAvailability ? squareSum(restRates) : 0,
    spread(resulting.map((row) => row.nextRest)),
    squareSum(resulting.map((row) => row.nextRest)),
    roleRecency,
  ];
}

function scoreDedicatedGoalkeeperCandidate(stats, fieldSet) {
  const resulting = stats.map((stat) => {
    const role = fieldSet.has(stat.playerId) ? ROTATION_ROLE.FIELD : ROTATION_ROLE.REST;
    return {
      ...stat,
      role,
      nextField: stat.fieldCount + Number(role === ROTATION_ROLE.FIELD),
      nextRest: stat.restCount + Number(role === ROTATION_ROLE.REST),
      nextAvailable: stat.availableCount + 1,
      nextConsecutiveAppearances: role === ROTATION_ROLE.FIELD ? stat.consecutiveAppearances + 1 : 0,
      nextConsecutiveField: role === ROTATION_ROLE.FIELD ? stat.consecutiveField + 1 : 0,
    };
  });
  const hasDifferentAvailability = new Set(resulting.map((row) => row.availableCount)).size > 1;
  const fieldRates = resulting.map((row) => availabilityRate(row.nextField, row.nextAvailable));
  const restRates = resulting.map((row) => availabilityRate(row.nextRest, row.nextAvailable));
  const roleRecency = resulting.reduce((sum, row) => (
    sum + (row.role === ROTATION_ROLE.FIELD ? row.lastField : row.lastRest)
  ), 0);

  return [
    resulting.filter((row) => row.role === ROTATION_ROLE.REST && row.previousRole === ROTATION_ROLE.REST).length,
    -resulting.filter((row) => row.role === ROTATION_ROLE.FIELD && row.previousRole === ROTATION_ROLE.REST).length,
    Math.max(...resulting.map((row) => row.nextConsecutiveAppearances)),
    resulting.filter((row) => row.nextConsecutiveAppearances >= 4).length,
    squareSum(resulting.map((row) => row.nextConsecutiveAppearances)),
    Math.max(...resulting.map((row) => row.nextConsecutiveField)),
    squareSum(resulting.map((row) => row.nextConsecutiveField)),
    hasDifferentAvailability ? spread(fieldRates) : 0,
    hasDifferentAvailability ? squareSum(fieldRates) : 0,
    spread(resulting.map((row) => row.nextField)),
    squareSum(resulting.map((row) => row.nextField)),
    hasDifferentAvailability ? spread(restRates) : 0,
    hasDifferentAvailability ? squareSum(restRates) : 0,
    spread(resulting.map((row) => row.nextRest)),
    squareSum(resulting.map((row) => row.nextRest)),
    roleRecency,
  ];
}

function reasonFor(stat, role, minimums) {
  if (role === ROTATION_ROLE.FIELD) {
    if (stat.previousRole === ROTATION_ROLE.REST) return '직전 Q 휴식 후 필드 복귀';
    if (stat.previousRole === ROTATION_ROLE.GOALKEEPER) return '직전 Q GK 후 필드 복귀';
    if (stat.fieldCount === minimums.field) return '누적 필드 출전 균형';
    return '필드 인원 구성 및 누적 출전 균형';
  }
  if (role === ROTATION_ROLE.GOALKEEPER) {
    if (stat.goalkeeperCount === 0) return 'GK 미경험 선수 우선 배정';
    if (stat.goalkeeperCount === minimums.goalkeeper && stat.consecutiveField >= 2) {
      return `GK 누적 횟수 동일 · 연속 필드 ${stat.consecutiveField}Q 후 GK 순환`;
    }
    if (stat.goalkeeperCount === minimums.goalkeeper) return 'GK 누적 출전 횟수 균형 고려';
    if (stat.consecutiveField >= 2) return `연속 필드 ${stat.consecutiveField}Q 후 GK 순환`;
    return '누적 GK 출전 횟수 균형';
  }
  if (stat.consecutiveAppearances >= 5) {
    return `${stat.consecutiveAppearances}Q 연속 출전(필드 ${stat.consecutiveAppearanceField}Q, GK ${stat.consecutiveAppearanceGoalkeeper}Q) 후 휴식`;
  }
  if (stat.consecutiveAppearances === 4) return '4Q 연속 전체 출전을 고려한 우선 휴식';
  if (stat.consecutiveAppearances === 3) return 'GK 포함 3Q 연속 출전을 고려한 우선 휴식';
  if (stat.consecutiveField >= 2) return `연속 필드 ${stat.consecutiveField}Q 후 휴식`;
  if (stat.restCount === minimums.rest) return '누적 휴식 횟수 균형';
  return '필드·휴식 횟수 균형';
}

export function recommendExternalRotation({ attendingIds, knownPlayerIds = attendingIds, teamSize, completedQuarters, targetQuarter, unavailablePlayerIds = [], dedicatedGoalkeeperId = null }) {
  const suppliedPlayerIds = (attendingIds || []).filter(Boolean).map(String);
  const attendingPlayerIds = uniqueIds(attendingIds);
  const unavailableSet = new Set(uniqueIds(unavailablePlayerIds));
  const playerIds = attendingPlayerIds.filter((playerId) => !unavailableSet.has(playerId));
  const fieldCount = Number(teamSize) - 1;
  if (![5, 6].includes(Number(teamSize))) {
    return { valid: false, targetQuarter, fieldIds: [], goalkeeperId: null, restIds: playerIds, reasons: {}, messages: ['경기 방식이 확정되지 않았습니다.'] };
  }
  if (playerIds.length < teamSize) {
    return { valid: false, targetQuarter, fieldIds: [], goalkeeperId: null, restIds: playerIds, reasons: {}, messages: ['참석 인원이 확정된 출전 인원보다 적습니다.'] };
  }
  if (suppliedPlayerIds.length !== attendingPlayerIds.length) {
    return { valid: false, targetQuarter, fieldIds: [], goalkeeperId: null, restIds: playerIds, reasons: {}, messages: ['참석 선수 ID가 중복되어 자동 배정을 적용하지 않았습니다.'] };
  }
  if (!Array.isArray(completedQuarters) || completedQuarters.length === 0) {
    return { valid: false, targetQuarter, fieldIds: [], goalkeeperId: null, restIds: playerIds, reasons: {}, messages: ['완료된 쿼터 기록이 없어 자동 배정을 계산할 수 없습니다.'] };
  }
  const knownPlayers = new Set(uniqueIds(knownPlayerIds));
  const hasInvalidCompletedQuarter = completedQuarters.some((quarter) => {
    const goalkeeperId = quarter?.goalkeeperId ? String(quarter.goalkeeperId) : null;
    const selectedIds = Object.entries(quarter?.lineup || {})
      .filter(([, selected]) => selected === true)
      .map(([playerId]) => String(playerId));
    return !goalkeeperId || !knownPlayers.has(goalkeeperId) || !selectedIds.includes(goalkeeperId) ||
      selectedIds.some((playerId) => !knownPlayers.has(playerId));
  });
  if (hasInvalidCompletedQuarter) {
    return { valid: false, targetQuarter, fieldIds: [], goalkeeperId: null, restIds: playerIds, reasons: {}, messages: ['완료된 쿼터의 출전 선수 또는 GK 기록이 불완전하여 자동 배정을 적용하지 않았습니다.'] };
  }

  const stats = buildRotationPlayerStats(attendingPlayerIds, completedQuarters)
    .filter((stat) => !unavailableSet.has(stat.playerId));
  const normalizedDedicatedGoalkeeperId = dedicatedGoalkeeperId ? String(dedicatedGoalkeeperId) : null;
  const dedicatedGoalkeeperApplied = Boolean(
    normalizedDedicatedGoalkeeperId && playerIds.includes(normalizedDedicatedGoalkeeperId)
  );
  let best = null;
  if (dedicatedGoalkeeperApplied) {
    const fieldCandidates = playerIds.filter((id) => id !== normalizedDedicatedGoalkeeperId);
    const rotationStats = stats.filter((stat) => stat.playerId !== normalizedDedicatedGoalkeeperId);
    combinations(fieldCandidates, fieldCount).forEach((fieldIds) => {
      const fieldSet = new Set(fieldIds);
      const score = scoreDedicatedGoalkeeperCandidate(rotationStats, fieldSet);
      const signature = `${normalizedDedicatedGoalkeeperId}|${[...fieldIds].sort().join(',')}`;
      if (!best || compareScore(score, best.score) < 0 || (compareScore(score, best.score) === 0 && signature < best.signature)) {
        best = { goalkeeperId: normalizedDedicatedGoalkeeperId, fieldIds, score, signature };
      }
    });
  } else {
    playerIds.forEach((goalkeeperId) => {
      const fieldCandidates = playerIds.filter((id) => id !== goalkeeperId);
      combinations(fieldCandidates, fieldCount).forEach((fieldIds) => {
        const fieldSet = new Set(fieldIds);
        const score = scoreCandidate(stats, fieldSet, goalkeeperId);
        const signature = `${goalkeeperId}|${[...fieldIds].sort().join(',')}`;
        if (!best || compareScore(score, best.score) < 0 || (compareScore(score, best.score) === 0 && signature < best.signature)) {
          best = { goalkeeperId, fieldIds, score, signature };
        }
      });
    });
  }

  const fieldSet = new Set(best.fieldIds);
  const restIds = playerIds.filter((id) => id !== best.goalkeeperId && !fieldSet.has(id));
  const rotationStats = dedicatedGoalkeeperApplied
    ? stats.filter((stat) => stat.playerId !== best.goalkeeperId)
    : stats;
  const minimums = {
    field: Math.min(...rotationStats.map((stat) => stat.fieldCount)),
    goalkeeper: Math.min(...rotationStats.map((stat) => stat.goalkeeperCount)),
    rest: Math.min(...rotationStats.map((stat) => stat.restCount)),
  };
  const reasons = Object.fromEntries(stats.map((stat) => {
    if (dedicatedGoalkeeperApplied && stat.playerId === best.goalkeeperId) {
      return [stat.playerId, { role: ROTATION_ROLE.GOALKEEPER, reason: '전담 GK 지정' }];
    }
    const role = stat.playerId === best.goalkeeperId
      ? ROTATION_ROLE.GOALKEEPER
      : fieldSet.has(stat.playerId)
        ? ROTATION_ROLE.FIELD
        : ROTATION_ROLE.REST;
    return [stat.playerId, { role, reason: reasonFor(stat, role, minimums) }];
  }));
  attendingPlayerIds.filter((playerId) => unavailableSet.has(playerId)).forEach((playerId) => {
    reasons[playerId] = { role: ROTATION_ROLE.UNAVAILABLE, reason: '불참 상태 유지로 자동 배정 제외' };
  });
  const consecutiveRestIds = stats
    .filter((stat) => stat.previousRole === ROTATION_ROLE.REST && restIds.includes(stat.playerId))
    .map((stat) => stat.playerId);
  const messages = consecutiveRestIds.length
    ? ['전체 출전 인원 제한으로 연속 휴식이 불가피한 선수가 있습니다.']
    : [];

  return {
    valid: true,
    targetQuarter,
    teamSize,
    fieldIds: [...best.fieldIds],
    goalkeeperId: best.goalkeeperId,
    restIds,
    unavailableIds: attendingPlayerIds.filter((playerId) => unavailableSet.has(playerId)),
    reasons,
    messages,
    dedicatedGoalkeeperApplied,
  };
}

export function recommendationToLineup(recommendation, attendingIds) {
  if (!recommendation?.valid) return null;
  const selected = new Set([...recommendation.fieldIds, recommendation.goalkeeperId]);
  return Object.fromEntries(uniqueIds(attendingIds).map((playerId) => [playerId, selected.has(playerId)]));
}
