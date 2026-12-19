import matchAnalyses from './playerReviews';
import { buildSeasonStats, buildSummary, seasonData } from '../App';

const expectedStats = {
  고유순: { goals: 1, assists: 3, quarters: 6, plusMinus: 3, goalkeeperQuarters: 1 },
  곽찬웅: { goals: 7, assists: 2, quarters: 6, plusMinus: 6, goalkeeperQuarters: 1 },
  김장엽: { goals: 3, assists: 1, quarters: 6, plusMinus: 8, goalkeeperQuarters: 2 },
  이명건: { goals: 2, assists: 2, quarters: 5, plusMinus: 7, goalkeeperQuarters: 0 },
  전대영: { goals: 0, assists: 2, quarters: 6, plusMinus: 6, goalkeeperQuarters: 2 },
  전창욱: { goals: 1, assists: 4, quarters: 6, plusMinus: 8, goalkeeperQuarters: 1 },
  조도연: { goals: 6, assists: 2, quarters: 6, plusMinus: 3, goalkeeperQuarters: 1 },
};

const expectedGamsaStats = {
  고유순: { goals: 4, assists: 3, quarters: 6, plusMinus: 8, goalkeeperQuarters: 1, attendanceScore: 3 },
  김장엽: { goals: 4, assists: 2, quarters: 5, plusMinus: 13, goalkeeperQuarters: 1, attendanceScore: 3 },
  박경민: { goals: 5, assists: 3, quarters: 6, plusMinus: 15, goalkeeperQuarters: 1, attendanceScore: 3 },
  유재홍: { goals: 4, assists: 3, quarters: 5, plusMinus: 9, goalkeeperQuarters: 2, attendanceScore: 1 },
  전대영: { goals: 2, assists: 6, quarters: 6, plusMinus: 13, goalkeeperQuarters: 1, attendanceScore: 0 },
  정연규: { goals: 4, assists: 1, quarters: 6, plusMinus: 16, goalkeeperQuarters: 1, attendanceScore: 0 },
  황훈식: { goals: 9, assists: 6, quarters: 6, plusMinus: 16, goalkeeperQuarters: 1, attendanceScore: 0 },
};

const expectedGeomeoseuStats = {
  고유순: { goals: 5, assists: 1, quarters: 5, plusMinus: 1, goalkeeperQuarters: 0, attendanceScore: 3 },
  곽찬웅: { goals: 6, assists: 1, quarters: 5, plusMinus: 4, goalkeeperQuarters: 0, attendanceScore: 0 },
  김장엽: { goals: 3, assists: 2, quarters: 5, plusMinus: 1, goalkeeperQuarters: 0, attendanceScore: 3 },
  김태우: { goals: 1, assists: 1, quarters: 5, plusMinus: -3, goalkeeperQuarters: 0, attendanceScore: 0 },
  박진규: { goals: 0, assists: 1, quarters: 6, plusMinus: 2, goalkeeperQuarters: 6, attendanceScore: 3 },
  유재홍: { goals: 3, assists: 2, quarters: 5, plusMinus: 1, goalkeeperQuarters: 2, attendanceScore: 3 },
  이동섭: { goals: 1, assists: 2, quarters: 5, plusMinus: -6, goalkeeperQuarters: 0, attendanceScore: 3 },
  전창욱: { goals: 0, assists: 5, quarters: 4, plusMinus: 0, goalkeeperQuarters: 0, attendanceScore: 3 },
};

test('2026-11-07 Samil FC match records are internally consistent', () => {
  const match = seasonData.matches.find((item) => item.id === '20261107');
  const playerMap = Object.fromEntries(seasonData.players.map((player) => [player.id, player]));
  const quarterTotals = match.quarters.reduce(
    (totals, quarter) => ({ for: totals.for + quarter.for, against: totals.against + quarter.against }),
    { for: 0, against: 0 },
  );
  const eventTotals = match.quarters.flatMap((quarter) => quarter.events).reduce(
    (totals, event) => ({
      goals: totals.goals + (event.type === 'goal' ? 1 : 0),
      assists: totals.assists + (event.type === 'goal' && event.assist ? 1 : 0),
      against: totals.against + (event.type === 'against' ? 1 : 0),
    }),
    { goals: 0, assists: 0, against: 0 },
  );

  expect(match).toMatchObject({ date: '2026-11-07', venue: '마포', opponent: '삼일FC', teamScore: 20, opponentScore: 12 });
  expect(quarterTotals).toEqual({ for: 20, against: 12 });
  expect(eventTotals).toEqual({ goals: 20, assists: 16, against: 12 });
  expect(match.quarters[7].players).toHaveLength(6);

  Object.entries(match.playerStats).forEach(([playerId, stat]) => {
    const player = playerMap[playerId];
    const plusMinus = match.quarters.reduce(
      (total, quarter, index) => total + (stat.appearances[index] ? quarter.for - quarter.against : 0),
      0,
    );
    expect(stat).toMatchObject({ goals: expectedStats[player.name].goals, assists: expectedStats[player.name].assists });
    expect(stat.appearances.filter(Boolean)).toHaveLength(expectedStats[player.name].quarters);
    expect(plusMinus).toBe(expectedStats[player.name].plusMinus);
    expect(stat.goalkeeperAppearances.filter(Boolean)).toHaveLength(expectedStats[player.name].goalkeeperQuarters);
  });

  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.goals, 0)).toBe(20);
  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.assists, 0)).toBe(16);
  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.goals + stat.assists, 0)).toBe(36);
  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.attendanceScore, 0)).toBe(12);
  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.goalkeeperAppearances.filter(Boolean).length, 0)).toBe(8);
  expect(matchAnalyses[match.id].playerReviews).toHaveProperty('p17');
  expect(matchAnalyses[match.id].nextMatchPlan.title).toBe('삼일FC와의 다음 경기 운영 방향');
});

test('new external match updates official summary and keeps guest filtering data separate', () => {
  expect(buildSummary(seasonData)).toEqual({
    matches: 6,
    goalsFor: 116,
    goalsAgainst: 84,
    goalDiff: 32,
    wins: 4,
    draws: 1,
    losses: 1,
  });

  const rows = buildSeasonStats(seasonData);
  const rowsByName = Object.fromEntries(rows.map((row) => [row.name, row]));
  expect(rowsByName.곽찬웅).toMatchObject({ guest: true, matches: 2, attendanceScore: 0, goals: 13, assists: 3, points: 16 });
  expect(rowsByName.이명건).toMatchObject({ guest: true, matches: 1, attendanceScore: 0, goals: 2, assists: 2, points: 4 });
  expect(rowsByName.전대영).toMatchObject({ id: 'p8', guest: true });
  expect(seasonData.players.filter((player) => player.name === '전대영')).toHaveLength(1);
});

test('2026-12-04 Gamsa FC match records and derived totals are internally consistent', () => {
  const match = seasonData.matches.find((item) => item.id === '20261204');
  const playerMap = Object.fromEntries(seasonData.players.map((player) => [player.id, player]));
  const quarterTotals = match.quarters.reduce(
    (totals, quarter) => ({ for: totals.for + quarter.for, against: totals.against + quarter.against }),
    { for: 0, against: 0 },
  );
  const events = match.quarters.flatMap((quarter) => quarter.events);
  const eventTotals = events.reduce(
    (totals, event) => ({
      goals: totals.goals + (event.type === 'goal' ? 1 : 0),
      assists: totals.assists + (event.type === 'goal' && event.assist ? 1 : 0),
      against: totals.against + (event.type === 'against' ? 1 : 0),
    }),
    { goals: 0, assists: 0, against: 0 },
  );

  expect(seasonData.matches.filter((item) => item.id === '20261204')).toHaveLength(1);
  expect(match).toMatchObject({ date: '2026-12-04', venue: '마포', opponent: '감사FC', teamScore: 32, opponentScore: 14 });
  expect(match.quarters.map((quarter) => [quarter.for, quarter.against])).toEqual([
    [3, 2], [6, 0], [3, 3], [0, 3], [5, 1], [4, 2], [6, 1], [5, 2],
  ]);
  expect(quarterTotals).toEqual({ for: 32, against: 14 });
  expect(eventTotals).toEqual({ goals: 32, assists: 24, against: 14 });
  expect(events).toHaveLength(46);
  expect(eventTotals.goals - eventTotals.assists).toBe(8);
  expect(match.quarters.filter((quarter) => quarter.for > quarter.against)).toHaveLength(6);
  expect(match.quarters.filter((quarter) => quarter.for === quarter.against)).toHaveLength(1);
  expect(match.quarters.filter((quarter) => quarter.for < quarter.against)).toHaveLength(1);
  expect(match.quarters.slice(0, 4).reduce((sum, quarter) => sum + quarter.for, 0)).toBe(12);
  expect(match.quarters.slice(0, 4).reduce((sum, quarter) => sum + quarter.against, 0)).toBe(8);
  expect(match.quarters.slice(4).reduce((sum, quarter) => sum + quarter.for, 0)).toBe(20);
  expect(match.quarters.slice(4).reduce((sum, quarter) => sum + quarter.against, 0)).toBe(6);

  let appearances = 0;
  let goalkeeperAppearances = 0;
  let plusMinusTotal = 0;
  Object.entries(match.playerStats).forEach(([playerId, stat]) => {
    const playerName = playerMap[playerId].name;
    const expected = expectedGamsaStats[playerName];
    const plusMinus = match.quarters.reduce(
      (total, quarter, index) => total + (stat.appearances[index] ? quarter.for - quarter.against : 0),
      0,
    );
    const eventGoals = events.filter((event) => event.type === 'goal' && event.scorer === playerName).length;
    const eventAssists = events.filter((event) => event.type === 'goal' && event.assist === playerName).length;
    const lineupAppearances = match.quarters.map((quarter) => quarter.players.includes(playerName));
    const lineupGoalkeeperAppearances = match.quarters.map((quarter) => quarter.goalkeeper === playerName);
    expect(stat).toMatchObject({ goals: expected.goals, assists: expected.assists, attendanceScore: expected.attendanceScore });
    expect(stat.goals).toBe(eventGoals);
    expect(stat.assists).toBe(eventAssists);
    expect(stat.appearances).toEqual(lineupAppearances);
    expect(stat.goalkeeperAppearances).toEqual(lineupGoalkeeperAppearances);
    expect(stat.appearances.filter(Boolean)).toHaveLength(expected.quarters);
    expect(stat.goalkeeperAppearances.filter(Boolean)).toHaveLength(expected.goalkeeperQuarters);
    expect(plusMinus).toBe(expected.plusMinus);
    appearances += stat.appearances.filter(Boolean).length;
    goalkeeperAppearances += stat.goalkeeperAppearances.filter(Boolean).length;
    plusMinusTotal += plusMinus;
  });

  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.goals, 0)).toBe(32);
  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.assists, 0)).toBe(24);
  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.goals + stat.assists, 0)).toBe(56);
  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.attendanceScore, 0)).toBe(10);
  expect(appearances).toBe(40);
  expect(goalkeeperAppearances).toBe(8);
  expect(appearances - goalkeeperAppearances).toBe(32);
  expect((match.quarters.length * Object.keys(match.playerStats).length) - appearances).toBe(16);
  expect(plusMinusTotal).toBe(90);
  match.quarters.forEach((quarter) => {
    expect(quarter.players).toHaveLength(5);
    expect(quarter.players).toContain(quarter.goalkeeper);
  });
  expect(matchAnalyses[match.id].playerReviews).toHaveProperty('p12');
  expect(matchAnalyses[match.id].nextMatchPlan.title).toBe('감사FC와의 다음 경기 운영 방향');
});

test('2026-12-04 match increments official and player cumulative records exactly once', () => {
  const previousData = { ...seasonData, matches: seasonData.matches.filter((match) => match.id !== '20261204') };
  const previousSummary = buildSummary(previousData);
  const currentSummary = buildSummary(seasonData);
  expect(currentSummary).toEqual({
    matches: previousSummary.matches + 1,
    goalsFor: previousSummary.goalsFor + 32,
    goalsAgainst: previousSummary.goalsAgainst + 14,
    goalDiff: previousSummary.goalDiff + 18,
    wins: previousSummary.wins + 1,
    draws: previousSummary.draws,
    losses: previousSummary.losses,
  });

  const previousRows = Object.fromEntries(buildSeasonStats(previousData).map((row) => [row.name, row]));
  const currentRows = Object.fromEntries(buildSeasonStats(seasonData).map((row) => [row.name, row]));
  Object.entries(expectedGamsaStats).forEach(([name, expected]) => {
    expect(currentRows[name].externalMatches - previousRows[name].externalMatches).toBe(1);
    expect(currentRows[name].goals - previousRows[name].goals).toBe(expected.goals);
    expect(currentRows[name].assists - previousRows[name].assists).toBe(expected.assists);
    expect(currentRows[name].plusMinus - previousRows[name].plusMinus).toBe(expected.plusMinus);
    expect(currentRows[name].externalAttendanceScore - previousRows[name].externalAttendanceScore).toBe(expected.attendanceScore);
  });
});

test('2026-12-19 FC Geomeoseu match records and derived totals are internally consistent', () => {
  const match = seasonData.matches.find((item) => item.id === '20261219');
  const playerMap = Object.fromEntries(seasonData.players.map((player) => [player.id, player]));
  const events = match.quarters.flatMap((quarter) => quarter.events);
  const eventTotals = events.reduce(
    (totals, event) => ({
      goals: totals.goals + (event.type === 'goal' ? 1 : 0),
      assists: totals.assists + (event.type === 'goal' && event.assist ? 1 : 0),
      against: totals.against + (event.type === 'against' ? 1 : 0),
    }),
    { goals: 0, assists: 0, against: 0 },
  );

  expect(seasonData.matches.filter((item) => item.id === '20261219')).toHaveLength(1);
  expect(match).toMatchObject({ date: '2026-12-19', venue: '마포', opponent: 'FC거머스', teamScore: 19, opponentScore: 19 });
  expect(match.quarters.map((quarter) => [quarter.for, quarter.against])).toEqual([
    [1, 6], [3, 2], [2, 1], [2, 0], [1, 5], [1, 1], [5, 3], [4, 1],
  ]);
  expect(match.quarters[2].events).toEqual([
    { type: 'goal', scorer: '이동섭', assist: '전창욱' },
    { type: 'goal', scorer: '김태우', assist: '이동섭' },
    { type: 'against' },
  ]);
  expect(eventTotals).toEqual({ goals: 19, assists: 15, against: 19 });
  expect(events).toHaveLength(38);
  expect(eventTotals.goals - eventTotals.assists).toBe(4);
  expect(match.quarters.filter((quarter) => quarter.for > quarter.against)).toHaveLength(5);
  expect(match.quarters.filter((quarter) => quarter.for === quarter.against)).toHaveLength(1);
  expect(match.quarters.filter((quarter) => quarter.for < quarter.against)).toHaveLength(2);

  let appearances = 0;
  let goalkeeperAppearances = 0;
  let plusMinusTotal = 0;
  Object.entries(match.playerStats).forEach(([playerId, stat]) => {
    const playerName = playerMap[playerId].name;
    const expected = expectedGeomeoseuStats[playerName];
    const plusMinus = match.quarters.reduce(
      (total, quarter, index) => total + (stat.appearances[index] ? quarter.for - quarter.against : 0),
      0,
    );
    const eventGoals = events.filter((event) => event.type === 'goal' && event.scorer === playerName).length;
    const eventAssists = events.filter((event) => event.type === 'goal' && event.assist === playerName).length;
    expect(stat).toMatchObject({ goals: expected.goals, assists: expected.assists, attendanceScore: expected.attendanceScore });
    expect(stat.goals).toBe(eventGoals);
    expect(stat.assists).toBe(eventAssists);
    expect(stat.appearances).toEqual(match.quarters.map((quarter) => quarter.players.includes(playerName)));
    expect(stat.goalkeeperAppearances).toEqual(match.quarters.map((quarter) => quarter.goalkeeper === playerName));
    expect(stat.appearances.filter(Boolean)).toHaveLength(expected.quarters);
    expect(stat.goalkeeperAppearances.filter(Boolean)).toHaveLength(expected.goalkeeperQuarters);
    expect(plusMinus).toBe(expected.plusMinus);
    appearances += stat.appearances.filter(Boolean).length;
    goalkeeperAppearances += stat.goalkeeperAppearances.filter(Boolean).length;
    plusMinusTotal += plusMinus;
  });

  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.goals + stat.assists, 0)).toBe(34);
  expect(Object.values(match.playerStats).reduce((sum, stat) => sum + stat.attendanceScore, 0)).toBe(18);
  expect(appearances).toBe(40);
  expect(goalkeeperAppearances).toBe(8);
  expect(appearances - goalkeeperAppearances).toBe(32);
  expect(plusMinusTotal).toBe(0);
  match.quarters.forEach((quarter) => {
    expect(quarter.players).toHaveLength(5);
    expect(quarter.players).toContain(quarter.goalkeeper);
  });
  expect(matchAnalyses[match.id].playerReviews).toHaveProperty('p19');
  expect(matchAnalyses[match.id].nextMatchPlan.title).toBe('FC거머스와의 다음 경기 운영 방향');
});

test('2026-12-19 match increments official and player cumulative records exactly once', () => {
  const previousData = { ...seasonData, matches: seasonData.matches.filter((match) => match.id !== '20261219') };
  const previousSummary = buildSummary(previousData);
  const currentSummary = buildSummary(seasonData);
  expect(currentSummary).toEqual({
    matches: previousSummary.matches + 1,
    goalsFor: previousSummary.goalsFor + 19,
    goalsAgainst: previousSummary.goalsAgainst + 19,
    goalDiff: previousSummary.goalDiff,
    wins: previousSummary.wins,
    draws: previousSummary.draws + 1,
    losses: previousSummary.losses,
  });

  const previousRows = Object.fromEntries(buildSeasonStats(previousData).map((row) => [row.name, row]));
  const currentRows = Object.fromEntries(buildSeasonStats(seasonData).map((row) => [row.name, row]));
  Object.entries(expectedGeomeoseuStats).forEach(([name, expected]) => {
    expect(currentRows[name].externalMatches - previousRows[name].externalMatches).toBe(1);
    expect(currentRows[name].goals - previousRows[name].goals).toBe(expected.goals);
    expect(currentRows[name].assists - previousRows[name].assists).toBe(expected.assists);
    expect(currentRows[name].plusMinus - previousRows[name].plusMinus).toBe(expected.plusMinus);
    expect(currentRows[name].externalAttendanceScore - previousRows[name].externalAttendanceScore).toBe(expected.attendanceScore);
  });
});
