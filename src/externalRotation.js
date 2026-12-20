export const ROTATION_STATUS = {
  FIELD: 'field',
  GOALKEEPER: 'goalkeeper',
  REST: 'rest',
  UNAVAILABLE: 'unavailable',
  PLANNED_UNAVAILABLE: 'planned-unavailable',
  PLANNED: 'planned',
  PLANNED_GOALKEEPER: 'planned-goalkeeper',
  PLANNED_REST: 'planned-rest',
  UPCOMING: 'upcoming',
};

export function normalizeRotationProgress(match) {
  const maxIndex = Math.max(0, (match?.quarterCount || match?.quarters?.length || 1) - 1);
  const saved = match?.rotationProgress;
  if (saved && Number.isInteger(saved.completedThrough)) {
    return {
      completedThrough: Math.min(maxIndex, Math.max(-1, saved.completedThrough)),
      activeQuarter: Number.isInteger(saved.activeQuarter)
        ? Math.min(maxIndex, Math.max(0, saved.activeQuarter))
        : null,
    };
  }

  if (match?.phase === 'setup') return { completedThrough: -1, activeQuarter: null };
  const activeQuarter = Math.min(maxIndex, Math.max(0, match?.currentQuarter || 0));
  return { completedThrough: activeQuarter - 1, activeQuarter };
}

function countTrailing(statuses, predicate) {
  let count = 0;
  for (let index = statuses.length - 1; index >= 0; index -= 1) {
    if (!predicate(statuses[index])) break;
    count += 1;
  }
  return count;
}

function statusForQuarter(quarter, playerId, index, progress) {
  const unavailable = (quarter?.unavailablePlayerIds || []).map(String).includes(String(playerId));
  if (unavailable) {
    return index <= progress.completedThrough
      ? ROTATION_STATUS.UNAVAILABLE
      : ROTATION_STATUS.PLANNED_UNAVAILABLE;
  }
  const selected = quarter?.lineup?.[playerId] === true;
  if (index <= progress.completedThrough) {
    if (!selected) return ROTATION_STATUS.REST;
    return quarter.goalkeeperId === playerId
      ? ROTATION_STATUS.GOALKEEPER
      : ROTATION_STATUS.FIELD;
  }
  if (index === progress.activeQuarter) {
    if (!selected) return ROTATION_STATUS.PLANNED_REST;
    return quarter.goalkeeperId === playerId
      ? ROTATION_STATUS.PLANNED_GOALKEEPER
      : ROTATION_STATUS.PLANNED;
  }
  if (!selected) return ROTATION_STATUS.UPCOMING;
  return quarter.goalkeeperId === playerId
    ? ROTATION_STATUS.PLANNED_GOALKEEPER
    : ROTATION_STATUS.PLANNED;
}

function actualStatus(status) {
  if (status === ROTATION_STATUS.PLANNED) return ROTATION_STATUS.FIELD;
  if (status === ROTATION_STATUS.PLANNED_GOALKEEPER) return ROTATION_STATUS.GOALKEEPER;
  if (status === ROTATION_STATUS.PLANNED_REST) return ROTATION_STATUS.REST;
  if (status === ROTATION_STATUS.PLANNED_UNAVAILABLE) return ROTATION_STATUS.UNAVAILABLE;
  return status;
}

export function buildExternalRotation({
  players,
  attendance,
  quarters,
  progress,
  includeCurrent = false,
  displayQuarterIndex = progress?.activeQuarter,
  dedicatedGoalkeeperId = null,
}) {
  const attendingPlayers = players.filter((player) =>
    ['present', 'changed', 'late'].includes(attendance?.[player.id])
  );
  const normalizedProgress = progress || { completedThrough: -1, activeQuarter: null };
  const displayUnavailableIds = new Set(
    Number.isInteger(displayQuarterIndex)
      ? (quarters[displayQuarterIndex]?.unavailablePlayerIds || []).map(String)
      : []
  );
  const actualQuarterIndexes = quarters
    .map((_, index) => index)
    .filter((index) =>
      index <= normalizedProgress.completedThrough ||
      (includeCurrent && index === normalizedProgress.activeQuarter)
    );

  const rows = attendingPlayers.map((player) => {
    const history = quarters.map((quarter, index) =>
      statusForQuarter(quarter, player.id, index, normalizedProgress)
    );
    const actualHistory = actualQuarterIndexes.map((index) => actualStatus(history[index]));
    const appearances = actualHistory.filter((status) =>
      status === ROTATION_STATUS.FIELD || status === ROTATION_STATUS.GOALKEEPER
    ).length;
    const goalkeeper = actualHistory.filter((status) => status === ROTATION_STATUS.GOALKEEPER).length;
    const field = appearances - goalkeeper;
    const unavailable = actualHistory.filter((status) => status === ROTATION_STATUS.UNAVAILABLE).length;
    const available = actualHistory.length - unavailable;

    return {
      player,
      history,
      appearances,
      field,
      goalkeeper,
      unavailable,
      available,
      currentlyAvailable: !displayUnavailableIds.has(String(player.id)),
      consecutiveAppearances: countTrailing(
        actualHistory,
        (status) => status === ROTATION_STATUS.FIELD || status === ROTATION_STATUS.GOALKEEPER
      ),
      consecutiveField: countTrailing(actualHistory, (status) => status === ROTATION_STATUS.FIELD),
      consecutiveRest: countTrailing(actualHistory, (status) => status === ROTATION_STATUS.REST),
    };
  });

  const totalAppearances = rows.reduce((sum, row) => sum + row.appearances, 0);
  const averageAppearances = rows.length ? totalAppearances / rows.length : 0;
  const currentlyAvailableRows = rows.filter((row) => row.currentlyAvailable);
  const normalizedDedicatedGoalkeeperId = dedicatedGoalkeeperId ? String(dedicatedGoalkeeperId) : null;
  const dedicatedGoalkeeperApplied = Boolean(
    normalizedDedicatedGoalkeeperId &&
    currentlyAvailableRows.some((row) => String(row.player.id) === normalizedDedicatedGoalkeeperId)
  );
  const recommendationRows = dedicatedGoalkeeperApplied
    ? rows.filter((row) => String(row.player.id) !== normalizedDedicatedGoalkeeperId)
    : rows;
  const currentlyAvailableRecommendationRows = recommendationRows.filter((row) => row.currentlyAvailable);
  const recommendationAppearances = recommendationRows.reduce((sum, row) => sum + row.appearances, 0);
  const recommendationAverage = recommendationRows.length ? recommendationAppearances / recommendationRows.length : 0;

  const hasActualQuarters = actualQuarterIndexes.length > 0;
  return {
    rows,
    attendingCount: rows.length,
    currentAttendingCount: currentlyAvailableRows.length,
    currentUnavailableCount: rows.length - currentlyAvailableRows.length,
    averageAppearances,
    dedicatedGoalkeeperApplied,
    goalkeeperUnexperienced: hasActualQuarters
      ? currentlyAvailableRows.filter((row) => row.goalkeeper === 0).length
      : 0,
    actualQuarterIndexes,
    recommendations: {
      rest: hasActualQuarters ? recommendationRows.filter((row) => row.consecutiveField >= 4) : [],
      caution: hasActualQuarters ? recommendationRows.filter((row) => row.consecutiveField === 3) : [],
      play: hasActualQuarters ? currentlyAvailableRecommendationRows.filter((row) =>
        row.consecutiveField < 3 &&
        (row.consecutiveRest >= 2 || (recommendationAverage >= 1 && row.appearances <= recommendationAverage - 1))
      ) : [],
      goalkeeper: hasActualQuarters && !dedicatedGoalkeeperApplied
        ? currentlyAvailableRows.filter((row) => row.goalkeeper === 0)
        : [],
    },
  };
}

export function rotationBasisLabel(progress, includeCurrent = false) {
  if (Number.isInteger(progress.activeQuarter) && includeCurrent) {
    return `${progress.activeQuarter + 1}Q 라인업 포함 · 예상 현황`;
  }
  if (Number.isInteger(progress.activeQuarter) && progress.completedThrough < 0) {
    return `아직 완료된 쿼터가 없습니다 · ${progress.activeQuarter + 1}Q 준비`;
  }
  if (Number.isInteger(progress.activeQuarter)) {
    return `${progress.completedThrough + 1}Q 종료 기준 · ${progress.activeQuarter + 1}Q 준비`;
  }
  if (progress.completedThrough >= 0) return `${progress.completedThrough + 1}Q 종료 기준`;
  return '경기 시작 전';
}
