import {
  buildExternalRotation,
  normalizeRotationProgress,
  rotationBasisLabel,
  ROTATION_STATUS,
} from './externalRotation';

const player = { id: 'p1', name: '테스트 선수' };

function rotationFor(statuses) {
  const quarters = statuses.map((status, index) => ({
    number: index + 1,
    lineup: { p1: status !== 'rest' },
    goalkeeperId: status === 'goalkeeper' ? 'p1' : null,
  }));
  return buildExternalRotation({
    players: [player],
    attendance: { p1: 'present' },
    quarters,
    progress: { completedThrough: statuses.length - 1, activeQuarter: null },
  }).rows[0];
}

test.each([
  [['field', 'field', 'field', 'field'], { appearances: 4, field: 4, goalkeeper: 0, consecutiveAppearances: 4, consecutiveField: 4, consecutiveRest: 0 }],
  [['field', 'field', 'goalkeeper', 'field'], { appearances: 4, field: 3, goalkeeper: 1, consecutiveAppearances: 4, consecutiveField: 1, consecutiveRest: 0 }],
  [['field', 'rest', 'field', 'field'], { appearances: 3, field: 3, goalkeeper: 0, consecutiveAppearances: 2, consecutiveField: 2, consecutiveRest: 0 }],
  [['field', 'field', 'rest', 'rest'], { appearances: 2, field: 2, goalkeeper: 0, consecutiveAppearances: 0, consecutiveField: 0, consecutiveRest: 2 }],
  [['field', 'field', 'field', 'goalkeeper'], { appearances: 4, field: 3, goalkeeper: 1, consecutiveAppearances: 4, consecutiveField: 0, consecutiveRest: 0 }],
])('calculates rotation streaks for %j', (statuses, expected) => {
  expect(rotationFor(statuses)).toMatchObject(expected);
});

test('excludes planned future lineups from totals and marks them as planned', () => {
  const result = buildExternalRotation({
    players: [player],
    attendance: { p1: 'present' },
    quarters: [
      { lineup: { p1: true }, goalkeeperId: null },
      { lineup: { p1: false }, goalkeeperId: null },
      { lineup: { p1: true }, goalkeeperId: null },
    ],
    progress: { completedThrough: 0, activeQuarter: null },
  });

  expect(result.rows[0].appearances).toBe(1);
  expect(result.rows[0].history).toEqual([
    ROTATION_STATUS.FIELD,
    ROTATION_STATUS.UPCOMING,
    ROTATION_STATUS.PLANNED,
  ]);
});

test('includes a scoreless current quarter only in expected mode', () => {
  const input = {
    players: [player],
    attendance: { p1: 'present' },
    quarters: [{ lineup: { p1: true }, goalkeeperId: 'p1' }],
    progress: { completedThrough: -1, activeQuarter: 0 },
  };
  const completedOnly = buildExternalRotation(input);
  const withCurrent = buildExternalRotation({ ...input, includeCurrent: true });

  expect(completedOnly.rows[0]).toMatchObject({ appearances: 0, field: 0, goalkeeper: 0 });
  expect(completedOnly.goalkeeperUnexperienced).toBe(0);
  expect(completedOnly.rows[0].history[0]).toBe(ROTATION_STATUS.PLANNED_GOALKEEPER);
  expect(completedOnly.recommendations.goalkeeper).toHaveLength(0);
  expect(withCurrent.rows[0]).toMatchObject({ appearances: 1, field: 0, goalkeeper: 1 });
});

test('applies the same completed or expected boundary to every metric', () => {
  const secondPlayer = { id: 'p2', name: '두 번째 선수' };
  const input = {
    players: [player, secondPlayer],
    attendance: { p1: 'present', p2: 'present' },
    quarters: [
      { lineup: { p1: true, p2: false }, goalkeeperId: 'p1' },
      { lineup: { p1: true, p2: false }, goalkeeperId: null },
      { lineup: { p1: true, p2: true }, goalkeeperId: 'p2' },
    ],
    progress: { completedThrough: 1, activeQuarter: 2 },
  };

  const completed = buildExternalRotation(input);
  const expected = buildExternalRotation({ ...input, includeCurrent: true });

  expect(completed.rows[0]).toMatchObject({ appearances: 2, field: 1, goalkeeper: 1, consecutiveAppearances: 2, consecutiveField: 1 });
  expect(completed.rows[1]).toMatchObject({ appearances: 0, goalkeeper: 0, consecutiveRest: 2 });
  expect(completed.averageAppearances).toBe(1);
  expect(completed.goalkeeperUnexperienced).toBe(1);
  expect(expected.rows[0]).toMatchObject({ appearances: 3, field: 2, goalkeeper: 1, consecutiveAppearances: 3, consecutiveField: 2 });
  expect(expected.rows[1]).toMatchObject({ appearances: 1, field: 0, goalkeeper: 1, consecutiveRest: 0 });
  expect(expected.averageAppearances).toBe(2);
  expect(expected.goalkeeperUnexperienced).toBe(0);
});

test('describes completed and expected rotation scopes without changing progress', () => {
  const progress = { completedThrough: 2, activeQuarter: 3 };
  expect(rotationBasisLabel(progress)).toBe('3Q 종료 기준 · 4Q 준비');
  expect(rotationBasisLabel(progress, true)).toBe('4Q 라인업 포함 · 예상 현황');
  expect(progress).toEqual({ completedThrough: 2, activeQuarter: 3 });
});

test('migrates legacy saved matches without rotation progress', () => {
  expect(normalizeRotationProgress({
    phase: 'running',
    currentQuarter: 3,
    quarterCount: 8,
  })).toEqual({ completedThrough: 2, activeQuarter: 3 });

  expect(normalizeRotationProgress({
    phase: 'setup',
    currentQuarter: 0,
    quarterCount: 8,
  })).toEqual({ completedThrough: -1, activeQuarter: null });

  expect(normalizeRotationProgress({
    phase: 'finished',
    currentQuarter: 7,
    quarterCount: 8,
  })).toEqual({ completedThrough: 6, activeQuarter: 7 });
});
