export const ROTATION_STATUS = {
  FIELD: 'field',
  GOALKEEPER: 'goalkeeper',
  REST: 'rest',
  PLANNED: 'planned',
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
  if (match?.phase === 'finished') {
    return { completedThrough: Math.min(maxIndex, Math.max(0, match.currentQuarter || 0)), activeQuarter: null };
  }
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
  const isActual = index <= progress.completedThrough || index === progress.activeQuarter;
  const selected = quarter?.lineup?.[playerId] === true;
  if (!isActual) return selected ? ROTATION_STATUS.PLANNED : ROTATION_STATUS.UPCOMING;
  if (!selected) return ROTATION_STATUS.REST;
  return quarter.goalkeeperId === playerId
    ? ROTATION_STATUS.GOALKEEPER
    : ROTATION_STATUS.FIELD;
}

export function buildExternalRotation({ players, attendance, quarters, progress }) {
  const attendingPlayers = players.filter((player) =>
    ['present', 'changed', 'late'].includes(attendance?.[player.id])
  );
  const normalizedProgress = progress || { completedThrough: -1, activeQuarter: null };
  const actualQuarterIndexes = quarters
    .map((_, index) => index)
    .filter((index) => index <= normalizedProgress.completedThrough || index === normalizedProgress.activeQuarter);

  const rows = attendingPlayers.map((player) => {
    const history = quarters.map((quarter, index) =>
      statusForQuarter(quarter, player.id, index, normalizedProgress)
    );
    const actualHistory = actualQuarterIndexes.map((index) => history[index]);
    const appearances = actualHistory.filter((status) =>
      status === ROTATION_STATUS.FIELD || status === ROTATION_STATUS.GOALKEEPER
    ).length;
    const goalkeeper = actualHistory.filter((status) => status === ROTATION_STATUS.GOALKEEPER).length;
    const field = appearances - goalkeeper;

    return {
      player,
      history,
      appearances,
      field,
      goalkeeper,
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

  return {
    rows,
    attendingCount: rows.length,
    averageAppearances,
    goalkeeperUnexperienced: rows.filter((row) => row.goalkeeper === 0).length,
    actualQuarterIndexes,
    recommendations: {
      rest: rows.filter((row) => row.consecutiveField >= 4),
      caution: rows.filter((row) => row.consecutiveField === 3),
      play: rows.filter((row) =>
        row.consecutiveField < 3 &&
        (row.consecutiveRest >= 2 || (averageAppearances >= 1 && row.appearances <= averageAppearances - 1))
      ),
      goalkeeper: rows.filter((row) => row.goalkeeper === 0),
    },
  };
}

export function rotationBasisLabel(progress) {
  if (Number.isInteger(progress.activeQuarter)) {
    return `현재 ${progress.activeQuarter + 1}Q 진행 중 · ${progress.activeQuarter + 1}Q 포함`;
  }
  if (progress.completedThrough >= 0) return `${progress.completedThrough + 1}Q 종료 기준`;
  return '경기 시작 전';
}
