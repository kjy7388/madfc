import {
  ALL_SEASONS,
  buildSeasonOptions,
  filterMatchesBySeason,
  formatSeasonLabel,
  getKoreanSeasonYear,
  getMatchSeason,
  restoreSeasonSelection,
  serializeSeasonSelection,
} from './seasonUtils';

const matches = [
  { id: 'old', date: '2026-12-31', matchType: 'external' },
  { id: 'new', date: '2027-01-01', matchType: 'external' },
  { id: 'internal', date: '2027-03-01', matchType: 'internal' },
  { id: 'future', date: '2029-01-01', matchType: 'external' },
  { id: 'invalid', date: '2027-02-30', matchType: 'external' },
];

test('derives a season only from a valid match date', () => {
  expect(getMatchSeason('2026-11-07')).toBe(2026);
  expect(getMatchSeason('2028-02-29')).toBe(2028);
  expect(getMatchSeason('2027-02-29')).toBeNull();
  expect(getMatchSeason('invalid')).toBeNull();
});

test('determines the current season using the Asia/Seoul boundary', () => {
  expect(getKoreanSeasonYear(new Date('2026-12-31T14:59:59.000Z'))).toBe(2026);
  expect(getKoreanSeasonYear(new Date('2026-12-31T15:00:00.000Z'))).toBe(2027);
  expect(getKoreanSeasonYear(new Date('2027-12-31T15:00:00.000Z'))).toBe(2028);
});

test('builds descending season options with the current empty season and no future season', () => {
  expect(buildSeasonOptions(matches, 2028)).toEqual([2028, 2027, 2026]);
  expect(buildSeasonOptions(matches, 2027)).toEqual([2027, 2026]);
});

test('filters official and internal matches by the same date rule without mutating input', () => {
  expect(filterMatchesBySeason(matches, 2027).map((match) => match.id)).toEqual(['new', 'internal']);
  expect(filterMatchesBySeason(matches, ALL_SEASONS, 2028).map((match) => match.id)).toEqual(['old', 'new', 'internal']);
  expect(matches).toHaveLength(5);
});

test('restores a valid selection during the same year', () => {
  const savedSeason = serializeSeasonSelection(2026, 2026);
  const savedAll = serializeSeasonSelection(ALL_SEASONS, 2026);
  expect(restoreSeasonSelection(savedSeason, [2026], 2026)).toBe(2026);
  expect(restoreSeasonSelection(savedAll, [2026], 2026)).toBe(ALL_SEASONS);
});

test('moves to the new current season after a year change and recovers invalid storage', () => {
  expect(restoreSeasonSelection(serializeSeasonSelection(ALL_SEASONS, 2026), [2027, 2026], 2027)).toBe(2027);
  expect(restoreSeasonSelection('{broken', [2027, 2026], 2027)).toBe(2027);
  expect(restoreSeasonSelection(serializeSeasonSelection(2030, 2027), [2027, 2026], 2027)).toBe(2027);
});

test('formats season labels', () => {
  expect(formatSeasonLabel(2026)).toBe('2026 시즌');
  expect(formatSeasonLabel(ALL_SEASONS)).toBe('전체 누적');
});
