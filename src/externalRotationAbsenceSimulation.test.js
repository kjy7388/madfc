import {
  ROTATION_ROLE,
  buildRotationPlayerStats,
  recommendExternalRotation,
  recommendationToLineup,
} from './externalRotationRecommendation';

const players = Array.from({ length: 8 }, (_, index) => `p${index + 1}`);

function makeQuarter(fieldIds, goalkeeperId, unavailablePlayerIds = []) {
  const selected = new Set([...fieldIds, goalkeeperId]);
  return {
    lineup: Object.fromEntries(players.map((playerId) => [playerId, selected.has(playerId)])),
    goalkeeperId,
    unavailablePlayerIds,
  };
}

function automaticQuarter(completed, targetQuarter, unavailablePlayerIds = []) {
  const recommendation = recommendExternalRotation({
    attendingIds: players,
    teamSize: 6,
    completedQuarters: completed,
    targetQuarter,
    unavailablePlayerIds,
  });
  expect(recommendation.valid).toBe(true);
  return {
    quarter: {
      lineup: recommendationToLineup(recommendation, players),
      goalkeeperId: recommendation.goalkeeperId,
      unavailablePlayerIds,
    },
    recommendation,
  };
}

function forceField(quarter, playerId) {
  const next = { ...quarter, lineup: { ...quarter.lineup }, unavailablePlayerIds: [] };
  if (next.lineup[playerId] && next.goalkeeperId !== playerId) return next;
  const replacement = players.find((id) => next.lineup[id] && id !== next.goalkeeperId && id !== playerId);
  next.lineup[playerId] = true;
  if (next.goalkeeperId === playerId) next.goalkeeperId = replacement;
  else next.lineup[replacement] = false;
  return next;
}

function swapFieldAndRest(quarter) {
  const field = players.find((id) => quarter.lineup[id] && id !== quarter.goalkeeperId);
  const rest = players.find((id) => !quarter.lineup[id] && !(quarter.unavailablePlayerIds || []).includes(id));
  return {
    ...quarter,
    lineup: { ...quarter.lineup, [field]: false, [rest]: true },
    manualSwap: { fieldToRest: field, restToField: rest },
  };
}

function summarize(completed) {
  const stats = buildRotationPlayerStats(players, completed);
  return stats.map((stat) => ({
    playerId: stat.playerId,
    roles: stat.history.map((role) => ({
      [ROTATION_ROLE.FIELD]: 'F',
      [ROTATION_ROLE.GOALKEEPER]: 'GK',
      [ROTATION_ROLE.REST]: '-',
      [ROTATION_ROLE.UNAVAILABLE]: 'X',
    }[role])),
    available: stat.availableCount,
    field: stat.fieldCount,
    goalkeeper: stat.goalkeeperCount,
    appearances: stat.fieldCount + stat.goalkeeperCount,
    rest: stat.restCount,
    unavailable: stat.unavailableCount,
    appearanceRate: stat.availableCount
      ? Number(((stat.fieldCount + stat.goalkeeperCount) / stat.availableCount * 100).toFixed(1))
      : 0,
  }));
}

function expectEveryQuarterValid(completed) {
  completed.forEach((quarter) => {
    const unavailable = new Set(quarter.unavailablePlayerIds || []);
    const selected = players.filter((id) => quarter.lineup[id]);
    expect(selected).toHaveLength(6);
    expect(selected).toContain(quarter.goalkeeperId);
    expect(selected.some((id) => unavailable.has(id))).toBe(false);
  });
}

test('simulates a two-quarter late arrival without counting absence as rest', () => {
  const completed = [makeQuarter(['p2', 'p3', 'p4', 'p5', 'p6'], 'p7', ['p1'])];
  completed.push(automaticQuarter(completed, 1, ['p1']).quarter);
  const third = automaticQuarter(completed, 2).quarter;
  completed.push(forceField(third, 'p1'));
  while (completed.length < 8) completed.push(automaticQuarter(completed, completed.length).quarter);

  expectEveryQuarterValid(completed);
  const summary = summarize(completed);
  expect(summary[0]).toMatchObject({ available: 6, unavailable: 2 });
  expect(summary[0].roles.slice(0, 3)).toEqual(['X', 'X', 'F']);
  expect(summary[0].rest + summary[0].appearances).toBe(6);
  expect(summary.every((row) => row.roles.length === 8)).toBe(true);
});

test('simulates an early departure and carries absence through Q8', () => {
  const completed = [makeQuarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6')];
  while (completed.length < 6) completed.push(automaticQuarter(completed, completed.length).quarter);
  completed.push(automaticQuarter(completed, 6, ['p2']).quarter);
  completed.push(automaticQuarter(completed, 7, ['p2']).quarter);

  expectEveryQuarterValid(completed);
  const summary = summarize(completed);
  expect(summary[1].roles.slice(6)).toEqual(['X', 'X']);
  expect(summary[1].available).toBe(6);
  expect(summary[1].unavailable).toBe(2);
});

test('simulates attendance exclusion, late arrival, early departure and a manual swap', () => {
  const completed = [makeQuarter(['p2', 'p3', 'p4', 'p5', 'p6'], 'p7', ['p1'])];
  completed.push(automaticQuarter(completed, 1, ['p1']).quarter);
  completed.push(forceField(automaticQuarter(completed, 2).quarter, 'p1'));
  completed.push(automaticQuarter(completed, 3).quarter);
  const fifthAutomatic = automaticQuarter(completed, 4);
  const fifthManual = swapFieldAndRest(fifthAutomatic.quarter);
  completed.push(fifthManual);
  completed.push(automaticQuarter(completed, 5).quarter);
  completed.push(automaticQuarter(completed, 6, ['p8']).quarter);
  completed.push(automaticQuarter(completed, 7, ['p8']).quarter);

  expectEveryQuarterValid(completed);
  const summary = summarize(completed);
  expect(summary[0].roles.slice(0, 3)).toEqual(['X', 'X', 'F']);
  expect(summary[7].roles.slice(6)).toEqual(['X', 'X']);
  expect(fifthManual.manualSwap).toBeTruthy();
  expect(completed[5].lineup[fifthManual.manualSwap.restToField]).toBeDefined();
});
