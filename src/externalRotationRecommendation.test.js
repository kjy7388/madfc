import {
  ROTATION_ROLE,
  buildRotationPlayerStats,
  detectExternalMatchFormat,
  recommendationToLineup,
  recommendExternalRotation,
} from './externalRotationRecommendation';

const ids = (count) => Array.from({ length: count }, (_, index) => `p${index + 1}`);

function quarter(fieldIds, goalkeeperId) {
  return {
    initialized: true,
    lineup: Object.fromEntries([...fieldIds, goalkeeperId].map((id) => [id, true])),
    goalkeeperId,
  };
}

function unavailableQuarter(fieldIds, goalkeeperId, unavailablePlayerIds) {
  return { ...quarter(fieldIds, goalkeeperId), unavailablePlayerIds };
}

function roleOf(item, playerId) {
  if (item.goalkeeperId === playerId) return ROTATION_ROLE.GOALKEEPER;
  return item.lineup[playerId] ? ROTATION_ROLE.FIELD : ROTATION_ROLE.REST;
}

function maximumRoleStreak(history, includedRoles) {
  let maximum = 0;
  let current = 0;
  history.forEach((role) => {
    current = includedRoles.includes(role) ? current + 1 : 0;
    maximum = Math.max(maximum, current);
  });
  return maximum;
}

function simulate(teamSize, playerCount, firstShift = 0) {
  const players = ids(playerCount);
  const starters = Array.from({ length: teamSize }, (_, index) => players[(index + firstShift) % playerCount]);
  const completed = [quarter(starters.slice(0, teamSize - 1), starters[teamSize - 1])];

  for (let targetQuarter = 1; targetQuarter < 8; targetQuarter += 1) {
    const recommendation = recommendExternalRotation({
      attendingIds: players,
      teamSize,
      completedQuarters: completed,
      targetQuarter,
    });
    expect(recommendation.valid).toBe(true);
    expect(recommendation.fieldIds).toHaveLength(teamSize - 1);
    expect(new Set(recommendation.fieldIds).size).toBe(teamSize - 1);
    expect(recommendation.fieldIds).not.toContain(recommendation.goalkeeperId);
    expect(recommendation.restIds).toHaveLength(playerCount - teamSize);
    expect(new Set([...recommendation.fieldIds, recommendation.goalkeeperId, ...recommendation.restIds])).toEqual(new Set(players));
    completed.push({
      lineup: recommendationToLineup(recommendation, players),
      goalkeeperId: recommendation.goalkeeperId,
    });
  }

  return { players, completed, stats: buildRotationPlayerStats(players, completed) };
}

function simulateDedicatedGoalkeeper(teamSize, playerCount) {
  const players = ids(playerCount);
  const dedicatedGoalkeeperId = players[0];
  const fieldIds = players.slice(1, teamSize);
  const completed = [quarter(fieldIds, dedicatedGoalkeeperId)];

  for (let targetQuarter = 1; targetQuarter < 8; targetQuarter += 1) {
    const recommendation = recommendExternalRotation({
      attendingIds: players,
      teamSize,
      completedQuarters: completed,
      targetQuarter,
      dedicatedGoalkeeperId,
    });
    expect(recommendation).toMatchObject({
      valid: true,
      goalkeeperId: dedicatedGoalkeeperId,
      dedicatedGoalkeeperApplied: true,
    });
    expect(recommendation.fieldIds).toHaveLength(teamSize - 1);
    expect(recommendation.fieldIds).not.toContain(dedicatedGoalkeeperId);
    completed.push(quarter(recommendation.fieldIds, recommendation.goalkeeperId));
  }

  return { players, dedicatedGoalkeeperId, completed, stats: buildRotationPlayerStats(players, completed) };
}

describe('external automatic rotation recommendation', () => {
  test('keeps the existing recommendation unchanged when no dedicated goalkeeper is selected', () => {
    const input = {
      attendingIds: ids(8),
      teamSize: 6,
      completedQuarters: [quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6')],
      targetQuarter: 1,
    };

    expect(recommendExternalRotation({ ...input, dedicatedGoalkeeperId: null }))
      .toEqual(recommendExternalRotation(input));
  });

  test.each([
    [5, 7, [5, 5, 5, 5, 6, 6]],
    [6, 8, [5, 5, 6, 6, 6, 6, 6]],
  ])('keeps a dedicated goalkeeper fixed and balances %p-a-side field duty', (teamSize, playerCount, expectedFieldCounts) => {
    const { dedicatedGoalkeeperId, completed, stats } = simulateDedicatedGoalkeeper(teamSize, playerCount);
    const goalkeeper = stats.find((stat) => stat.playerId === dedicatedGoalkeeperId);
    const fieldPlayers = stats.filter((stat) => stat.playerId !== dedicatedGoalkeeperId);

    expect(goalkeeper).toMatchObject({ fieldCount: 0, goalkeeperCount: 8, restCount: 0 });
    expect(fieldPlayers.map((stat) => stat.fieldCount).sort((a, b) => a - b)).toEqual(expectedFieldCounts);
    expect(fieldPlayers.reduce((sum, stat) => sum + stat.fieldCount, 0)).toBe((teamSize - 1) * 8);
    fieldPlayers.forEach((stat) => {
      expect(stat.history.join('')).not.toContain(`${ROTATION_ROLE.REST}${ROTATION_ROLE.REST}`);
    });
    completed.slice(1).forEach((item, index) => {
      const previous = completed[index];
      fieldPlayers
        .filter((stat) => roleOf(previous, stat.playerId) === ROTATION_ROLE.REST)
        .forEach((stat) => expect(roleOf(item, stat.playerId)).toBe(ROTATION_ROLE.FIELD));
    });
  });

  test.each([
    [5, 5], [5, 6], [5, 7], [5, 8], [5, 9], [5, 10], [5, 11],
    [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [6, 11], [6, 12],
  ])('keeps dedicated-goalkeeper lineups valid for %p-a-side with %p attendees', (teamSize, playerCount) => {
    const { dedicatedGoalkeeperId, completed } = simulateDedicatedGoalkeeper(teamSize, playerCount);
    completed.forEach((item) => {
      expect(item.goalkeeperId).toBe(dedicatedGoalkeeperId);
      expect(Object.values(item.lineup).filter(Boolean)).toHaveLength(teamSize);
      expect(roleOf(item, dedicatedGoalkeeperId)).toBe(ROTATION_ROLE.GOALKEEPER);
    });
  });

  test('falls back to normal goalkeeper rotation while the dedicated goalkeeper is unavailable', () => {
    const result = recommendExternalRotation({
      attendingIds: ids(8),
      teamSize: 6,
      completedQuarters: [quarter(['p2', 'p3', 'p4', 'p5', 'p6'], 'p1')],
      targetQuarter: 1,
      unavailablePlayerIds: ['p1'],
      dedicatedGoalkeeperId: 'p1',
    });

    expect(result.valid).toBe(true);
    expect(result.dedicatedGoalkeeperApplied).toBe(false);
    expect(result.goalkeeperId).not.toBe('p1');
    expect([...result.fieldIds, result.goalkeeperId, ...result.restIds]).not.toContain('p1');
  });

  test('returns to the dedicated goalkeeper after a one-quarter manual goalkeeper override', () => {
    const result = recommendExternalRotation({
      attendingIds: ids(7),
      teamSize: 5,
      completedQuarters: [
        quarter(['p2', 'p3', 'p4', 'p5'], 'p1'),
        quarter(['p1', 'p3', 'p6', 'p7'], 'p2'),
      ],
      targetQuarter: 2,
      dedicatedGoalkeeperId: 'p1',
    });

    expect(result.goalkeeperId).toBe('p1');
    expect(result.reasons.p1).toEqual({ role: ROTATION_ROLE.GOALKEEPER, reason: '전담 GK 지정' });
  });

  test.each([
    [
      'field-field-goalkeeper',
      [
        quarter(['p1', 'p2', 'p3', 'p4'], 'p5'),
        quarter(['p1', 'p5', 'p6', 'p7'], 'p2'),
        quarter(['p3', 'p4', 'p6', 'p7'], 'p1'),
      ],
    ],
    [
      'field-goalkeeper-field',
      [
        quarter(['p1', 'p2', 'p3', 'p4'], 'p5'),
        quarter(['p2', 'p5', 'p6', 'p7'], 'p1'),
        quarter(['p1', 'p3', 'p4', 'p6'], 'p7'),
      ],
    ],
    [
      'goalkeeper-field-field',
      [
        quarter(['p2', 'p3', 'p4', 'p5'], 'p1'),
        quarter(['p1', 'p5', 'p6', 'p7'], 'p2'),
        quarter(['p1', 'p3', 'p4', 'p6'], 'p7'),
      ],
    ],
    [
      'field-field-field',
      [
        quarter(['p1', 'p2', 'p3', 'p4'], 'p5'),
        quarter(['p1', 'p5', 'p6', 'p7'], 'p2'),
        quarter(['p1', 'p3', 'p4', 'p6'], 'p7'),
      ],
    ],
  ])('prioritizes rest after three consecutive appearances in a %s sequence', (label, completedQuarters) => {
    const result = recommendExternalRotation({
      attendingIds: ids(7),
      teamSize: 5,
      completedQuarters,
      targetQuarter: 3,
    });

    expect(result.restIds).toContain('p1');
    expect(result.reasons.p1).toEqual({
      role: ROTATION_ROLE.REST,
      reason: 'GK 포함 3Q 연속 출전을 고려한 우선 휴식',
    });
  });

  test('rests a four-quarter appearance streak before a three-quarter streak when only one can rest', () => {
    const completedQuarters = [
      quarter(['p1', 'p3', 'p4', 'p5'], 'p6'),
      quarter(['p1', 'p2', 'p5', 'p6'], 'p7'),
      quarter(['p1', 'p2', 'p3', 'p4'], 'p7'),
      quarter(['p1', 'p2', 'p5', 'p6'], 'p3'),
    ];
    const result = recommendExternalRotation({
      attendingIds: ids(7),
      teamSize: 5,
      completedQuarters,
      targetQuarter: 4,
      unavailablePlayerIds: ['p7'],
    });

    expect(result.restIds).toEqual(['p1']);
    expect(result.reasons.p1.reason).toBe('4Q 연속 전체 출전을 고려한 우선 휴식');
  });

  test.each([
    ['normal 5-a-side with 7 attendees', () => simulate(5, 7), null],
    ['normal 6-a-side with 8 attendees', () => simulate(6, 8), null],
    ['dedicated goalkeeper 5-a-side with 7 attendees', () => simulateDedicatedGoalkeeper(5, 7), 'p1'],
    ['dedicated goalkeeper 6-a-side with 8 attendees', () => simulateDedicatedGoalkeeper(6, 8), 'p1'],
  ])('limits avoidable full-appearance streaks to three quarters in %s', (label, run, excludedPlayerId) => {
    const { stats } = run();
    stats
      .filter((stat) => stat.playerId !== excludedPlayerId)
      .forEach((stat) => {
        expect(maximumRoleStreak(stat.history, [ROTATION_ROLE.FIELD, ROTATION_ROLE.GOALKEEPER])).toBeLessThanOrEqual(3);
        expect(maximumRoleStreak(stat.history, [ROTATION_ROLE.REST])).toBeLessThanOrEqual(1);
      });
  });
  test.each([
    [5, 4],
    [6, 5],
  ])('detects a valid %p-a-side format with %p field players', (teamSize, fieldCount) => {
    const players = ids(teamSize + 2);
    const result = detectExternalMatchFormat({
      attendingIds: players,
      quarter: quarter(players.slice(0, fieldCount), players[fieldCount]),
    });

    expect(result).toMatchObject({ valid: true, teamSize, fieldCount });
  });

  test.each([
    [quarter(['p1', 'p2', 'p3', 'p4'], null), ids(7)],
    [quarter(['p1', 'p2', 'p3'], 'p4'), ids(7)],
    [quarter(['p1', 'p2', 'p3', 'p4'], 'missing'), ids(7)],
  ])('rejects an invalid opening lineup', (opening, attendingIds) => {
    expect(detectExternalMatchFormat({ quarter: opening, attendingIds }).valid).toBe(false);
  });

  test('returns a complete deterministic assignment without mutating its input', () => {
    const players = ids(8);
    const completed = [quarter(players.slice(0, 5), players[5])];
    const snapshot = JSON.stringify({ players, completed });
    const input = { attendingIds: players, teamSize: 6, completedQuarters: completed, targetQuarter: 1 };
    const first = recommendExternalRotation(input);
    const second = recommendExternalRotation(input);

    expect(first).toEqual(second);
    expect(first.fieldIds).toHaveLength(5);
    expect(first.restIds).toHaveLength(2);
    expect(first.reasons[first.goalkeeperId].role).toBe(ROTATION_ROLE.GOALKEEPER);
    expect(JSON.stringify({ players, completed })).toBe(snapshot);
  });

  test('returns previous resting players and the previous goalkeeper to the field when feasible', () => {
    const players = ids(8);
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: [quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6')],
      targetQuarter: 1,
    });

    expect(result.fieldIds).toEqual(expect.arrayContaining(['p6', 'p7', 'p8']));
    expect(result.goalkeeperId).not.toBe('p6');
  });

  test('avoids consecutive rest and goalkeeper assignments when the lineup permits it', () => {
    const players = ids(8);
    const first = quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6');
    const secondRecommendation = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: [first],
      targetQuarter: 1,
    });
    const second = {
      lineup: recommendationToLineup(secondRecommendation, players),
      goalkeeperId: secondRecommendation.goalkeeperId,
    };
    const third = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: [first, second],
      targetQuarter: 2,
    });

    secondRecommendation.restIds.forEach((playerId) => expect(third.restIds).not.toContain(playerId));
    expect(third.goalkeeperId).not.toBe(secondRecommendation.goalkeeperId);
  });

  test('uses stable player IDs even when names would be identical', () => {
    const result = recommendExternalRotation({
      attendingIds: ['same-1', 'same-2', 'p3', 'p4', 'p5', 'p6'],
      teamSize: 5,
      completedQuarters: [quarter(['same-1', 'same-2', 'p3', 'p4'], 'p5')],
      targetQuarter: 1,
    });

    expect(new Set([...result.fieldIds, result.goalkeeperId, ...result.restIds]).size).toBe(6);
  });

  test.each([
    [4, ids(8)],
    [6, ids(5)],
    [5, ['p1', 'p1', 'p2', 'p3', 'p4']],
  ])('fails safely for unsupported or incomplete inputs', (teamSize, attendingIds) => {
    const result = recommendExternalRotation({
      attendingIds,
      teamSize,
      completedQuarters: [quarter(['p1', 'p2', 'p3'], 'p4')],
      targetQuarter: 1,
    });
    expect(result.valid).toBe(false);
  });

  test('fails safely when a completed quarter has no valid goalkeeper record', () => {
    const result = recommendExternalRotation({
      attendingIds: ids(7),
      teamSize: 5,
      completedQuarters: [{ lineup: { p1: true, p2: true, p3: true, p4: true, p5: true }, goalkeeperId: null }],
      targetQuarter: 1,
    });

    expect(result.valid).toBe(false);
    expect(result.messages[0]).toMatch(/불완전/);
  });

  test.each([
    [5, 5], [5, 6], [5, 7], [5, 8], [5, 9], [5, 10],
    [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [6, 11], [6, 12],
    [5, 11],
  ])('keeps every 8-quarter %p-a-side simulation valid with %p attendees', (teamSize, playerCount) => {
    [0, Math.min(2, playerCount - 1)].forEach((shift) => {
      const { stats } = simulate(teamSize, playerCount, shift);
      expect(stats.every((stat) => stat.fieldCount + stat.goalkeeperCount + stat.restCount === 8)).toBe(true);
      expect(stats.reduce((sum, stat) => sum + stat.fieldCount, 0)).toBe((teamSize - 1) * 8);
      expect(stats.reduce((sum, stat) => sum + stat.goalkeeperCount, 0)).toBe(8);
      expect(stats.reduce((sum, stat) => sum + stat.restCount, 0)).toBe((playerCount - teamSize) * 8);
    });
  });

  test('balances the primary 6-a-side, 8-player scenario exactly', () => {
    const { stats } = simulate(6, 8);
    expect(stats.map((stat) => stat.fieldCount)).toEqual(Array(8).fill(5));
    expect(stats.map((stat) => stat.goalkeeperCount)).toEqual(Array(8).fill(1));
    expect(stats.map((stat) => stat.restCount)).toEqual(Array(8).fill(2));
  });

  test('prioritizes an inexperienced goalkeeper over an experienced player with a longer field streak', () => {
    const players = ids(6);
    const completed = [
      quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6'),
      quarter(['p1', 'p2', 'p3', 'p4', 'p6'], 'p5'),
      quarter(['p1', 'p2', 'p3', 'p5', 'p6'], 'p4'),
    ];
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: completed,
      targetQuarter: 3,
    });

    expect(['p1', 'p2', 'p3']).toContain(result.goalkeeperId);
    expect(result.reasons[result.goalkeeperId].reason).toBe('GK 미경험 선수 우선 배정');
  });

  test('uses cumulative goalkeeper count before recent field workload', () => {
    const players = ids(8);
    const completed = [
      quarter(['p8', 'p3', 'p7', 'p4', 'p5'], 'p2'),
      quarter(['p3', 'p7', 'p6', 'p8', 'p5'], 'p1'),
      quarter(['p7', 'p6', 'p5', 'p4', 'p3'], 'p8'),
      quarter(['p7', 'p5', 'p1', 'p8', 'p2'], 'p4'),
      quarter(['p8', 'p1', 'p5', 'p2', 'p6'], 'p7'),
      quarter(['p6', 'p2', 'p1', 'p8', 'p4'], 'p7'),
    ];
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: completed,
      targetQuarter: 6,
    });

    expect(result.goalkeeperId).toBe('p6');
    expect(result.reasons.p6.reason).toBe('GK 미경험 선수 우선 배정');
  });

  test('avoids the previous goalkeeper when cumulative counts are equal', () => {
    const players = ids(6);
    const completed = [
      quarter(['p2', 'p3', 'p4', 'p5', 'p6'], 'p1'),
      quarter(['p1', 'p3', 'p4', 'p5', 'p6'], 'p2'),
      quarter(['p1', 'p2', 'p4', 'p5', 'p6'], 'p3'),
      quarter(['p1', 'p2', 'p3', 'p5', 'p6'], 'p4'),
      quarter(['p1', 'p2', 'p3', 'p4', 'p6'], 'p5'),
      quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6'),
    ];
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: completed,
      targetQuarter: 6,
    });

    expect(result.goalkeeperId).not.toBe('p6');
  });

  test('reproduces the manual-change case and gives remaining quarters to inexperienced goalkeepers', () => {
    const players = ids(8);
    const completed = [
      quarter(['p2', 'p3', 'p4', 'p5', 'p6'], 'p1'),
      quarter(['p1', 'p2', 'p6', 'p7', 'p8'], 'p3'),
      quarter(['p1', 'p2', 'p3', 'p5', 'p8'], 'p4'),
      quarter(['p2', 'p3', 'p4', 'p6', 'p7'], 'p5'),
      quarter(['p1', 'p3', 'p4', 'p5', 'p8'], 'p7'),
      quarter(['p1', 'p2', 'p5', 'p6', 'p7'], 'p8'),
    ];

    [6, 7].forEach((targetQuarter) => {
      const recommendation = recommendExternalRotation({
        attendingIds: players,
        teamSize: 6,
        completedQuarters: completed,
        targetQuarter,
      });
      expect(recommendation.valid).toBe(true);
      completed.push(quarter(recommendation.fieldIds, recommendation.goalkeeperId));
    });

    expect(['p2', 'p6']).toContain(completed[6].goalkeeperId);
    expect(['p2', 'p6']).toContain(completed[7].goalkeeperId);
    expect(completed[7].goalkeeperId).not.toBe(completed[6].goalkeeperId);
    const stats = buildRotationPlayerStats(players, completed);
    expect(stats.map((stat) => stat.goalkeeperCount)).toEqual(Array(8).fill(1));
  });

  test('uses the manually changed completed lineup for the following recommendation', () => {
    const players = ids(7);
    const opening = quarter(['p1', 'p2', 'p3', 'p4'], 'p5');
    const second = quarter(['p1', 'p5', 'p6', 'p7'], 'p2');
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 5,
      completedQuarters: [opening, second],
      targetQuarter: 2,
    });

    expect(result.fieldIds).toEqual(expect.arrayContaining(['p3', 'p4']));
    expect(result.goalkeeperId).not.toBe('p2');
    expect(roleOf(second, 'p3')).toBe(ROTATION_ROLE.REST);
  });

  test('counts consecutive appearances across alternating field and goalkeeper roles', () => {
    const players = ids(6);
    const completed = [
      quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6'),
      quarter(['p2', 'p3', 'p4', 'p5', 'p6'], 'p1'),
      quarter(['p1', 'p2', 'p3', 'p4', 'p6'], 'p5'),
      quarter(['p1', 'p2', 'p3', 'p5', 'p6'], 'p4'),
      quarter(['p1', 'p2', 'p4', 'p5', 'p6'], 'p3'),
    ];
    const stats = Object.fromEntries(buildRotationPlayerStats(players, completed).map((row) => [row.playerId, row]));

    expect(stats.p1).toMatchObject({
      consecutiveAppearances: 5,
      consecutiveAppearanceField: 4,
      consecutiveAppearanceGoalkeeper: 1,
    });
  });

  test('resets consecutive appearances only after an actual completed rest', () => {
    const players = ids(7);
    const completed = [
      quarter(['p1', 'p2', 'p3', 'p4'], 'p5'),
      quarter(['p2', 'p3', 'p4', 'p5'], 'p6'),
      quarter(['p1', 'p3', 'p4', 'p5'], 'p2'),
    ];
    const stats = Object.fromEntries(buildRotationPlayerStats(players, completed).map((row) => [row.playerId, row]));

    expect(stats.p1.consecutiveAppearances).toBe(1);
    expect(stats.p1.consecutiveRest).toBe(0);
    expect(stats.p7.consecutiveAppearances).toBe(0);
    expect(stats.p7.consecutiveRest).toBe(3);
  });

  test('does not count current or future planned roles as completed appearances', () => {
    const players = ids(7);
    const completed = quarter(['p1', 'p2', 'p3', 'p4'], 'p5');
    const planned = quarter(['p1', 'p2', 'p5', 'p6'], 'p7');
    const stats = Object.fromEntries(buildRotationPlayerStats(players, [completed]).map((row) => [row.playerId, row]));

    expect(roleOf(planned, 'p1')).toBe(ROTATION_ROLE.FIELD);
    expect(stats.p1.consecutiveAppearances).toBe(1);
    expect(stats.p7.consecutiveAppearances).toBe(0);
  });

  test('excludes unavailable quarters from every count and resets all streaks', () => {
    const players = ids(7);
    const completed = [
      quarter(['p1', 'p2', 'p3', 'p4'], 'p5'),
      quarter(['p2', 'p3', 'p4', 'p5'], 'p1'),
      unavailableQuarter(['p2', 'p3', 'p4', 'p5'], 'p6', ['p1']),
    ];
    const stats = Object.fromEntries(buildRotationPlayerStats(players, completed).map((row) => [row.playerId, row]));

    expect(stats.p1).toMatchObject({
      history: [ROTATION_ROLE.FIELD, ROTATION_ROLE.GOALKEEPER, ROTATION_ROLE.UNAVAILABLE],
      fieldCount: 1,
      goalkeeperCount: 1,
      restCount: 0,
      availableCount: 2,
      unavailableCount: 1,
      consecutiveAppearances: 0,
      consecutiveField: 0,
      consecutiveGoalkeeper: 0,
      consecutiveRest: 0,
    });
  });

  test('never assigns a player unavailable for the target quarter', () => {
    const players = ids(8);
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: [quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6')],
      targetQuarter: 1,
      unavailablePlayerIds: ['p7'],
    });

    expect(result.valid).toBe(true);
    expect(result.unavailableIds).toEqual(['p7']);
    expect([...result.fieldIds, result.goalkeeperId, ...result.restIds]).not.toContain('p7');
  });

  test('fails safely instead of assigning unavailable players when too few are available', () => {
    const result = recommendExternalRotation({
      attendingIds: ids(7),
      teamSize: 6,
      completedQuarters: [quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6')],
      targetQuarter: 1,
      unavailablePlayerIds: ['p6', 'p7'],
    });

    expect(result.valid).toBe(false);
    expect(result.messages[0]).toMatch(/적습니다/);
  });

  test('keeps completed records valid after a player is removed from current attendance', () => {
    const result = recommendExternalRotation({
      attendingIds: ids(7).slice(0, 6),
      knownPlayerIds: ids(7),
      teamSize: 6,
      completedQuarters: [quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p7')],
      targetQuarter: 1,
    });

    expect(result.valid).toBe(true);
    expect([...result.fieldIds, result.goalkeeperId]).not.toContain('p7');
  });

  test('uses a four-quarter appearance streak as a secondary rest preference', () => {
    const players = ids(8);
    const completed = [
      quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6'),
      quarter(['p1', 'p2', 'p3', 'p7', 'p8'], 'p4'),
      quarter(['p1', 'p4', 'p5', 'p6', 'p7'], 'p8'),
      quarter(['p1', 'p2', 'p3', 'p4', 'p5'], 'p6'),
    ];
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: completed,
      targetQuarter: 4,
    });

    expect(result.restIds).toContain('p1');
    expect(result.reasons.p1).toEqual({
      role: ROTATION_ROLE.REST,
      reason: '4Q 연속 전체 출전을 고려한 우선 휴식',
    });
  });

  test('rests a five-quarter appearance streak ahead of returning the previous goalkeeper to field', () => {
    const players = ids(8);
    const completed = [
      quarter(['p2', 'p3', 'p4', 'p5', 'p6'], 'p1'),
      quarter(['p1', 'p2', 'p3', 'p7', 'p8'], 'p5'),
      quarter(['p1', 'p2', 'p3', 'p4', 'p6'], 'p5'),
      quarter(['p4', 'p5', 'p6', 'p7', 'p8'], 'p3'),
      quarter(['p1', 'p2', 'p4', 'p7', 'p8'], 'p3'),
    ];
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: completed,
      targetQuarter: 5,
    });

    expect(result.valid).toBe(true);
    expect(result.restIds).toContain('p3');
    expect(result.fieldIds).toEqual(expect.arrayContaining(['p5', 'p6']));
    expect(result.fieldIds).toHaveLength(5);
    expect(result.goalkeeperId).toBeTruthy();
    expect(result.restIds).toHaveLength(2);
    expect(result.reasons.p3).toEqual({
      role: ROTATION_ROLE.REST,
      reason: '5Q 연속 출전(필드 3Q, GK 2Q) 후 휴식',
    });
  });

  test('keeps required lineup size when no substitute can rest an extended appearance streak', () => {
    const players = ids(6);
    const completed = Array.from({ length: 5 }, (_, index) =>
      quarter(players.filter((_, playerIndex) => playerIndex !== index % players.length).slice(0, 5), players[index % players.length])
    );
    const result = recommendExternalRotation({
      attendingIds: players,
      teamSize: 6,
      completedQuarters: completed,
      targetQuarter: 5,
    });

    expect(result.valid).toBe(true);
    expect(result.fieldIds).toHaveLength(5);
    expect(result.restIds).toHaveLength(0);
    expect(new Set([...result.fieldIds, result.goalkeeperId]).size).toBe(6);
  });
});
