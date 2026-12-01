import {
  buildExternalRotation,
  normalizeRotationProgress,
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

test('includes a scoreless current quarter without relying on goal events', () => {
  const result = buildExternalRotation({
    players: [player],
    attendance: { p1: 'present' },
    quarters: [{ lineup: { p1: true }, goalkeeperId: 'p1' }],
    progress: { completedThrough: -1, activeQuarter: 0 },
  });

  expect(result.rows[0]).toMatchObject({ appearances: 1, field: 0, goalkeeper: 1 });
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
  })).toEqual({ completedThrough: 7, activeQuarter: null });
});
