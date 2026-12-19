import { fireEvent, render, screen, within } from '@testing-library/react';
import App, { buildSeasonStats, buildSummary, seasonData } from './App';
import { ALL_SEASONS, SEASON_STORAGE_KEY, filterMatchesBySeason } from './seasonUtils';

beforeEach(() => {
  window.localStorage.removeItem(SEASON_STORAGE_KEY);
});

afterEach(() => {
  jest.useRealTimers();
});

test('renders the Mad FC report page', () => {
  render(<App />);
  expect(screen.getByRole('img', { name: /Mad FC/i })).toBeInTheDocument();
  expect(screen.getByText('2026 시즌 누적 스탯')).toBeInTheDocument();
});

test('renders collapsible internal match team reviews', () => {
  render(<App />);
  fireEvent.change(screen.getByLabelText('경기일정'), { target: { value: 'internal-20261031' } });

  expect(screen.getByText('개인 기량과 조직력의 맞대결')).toBeInTheDocument();
  expect(screen.getByText('개인 역량으로 승리했지만, 전술적 대응은 숙제로 남았다.')).toBeInTheDocument();
  expect(screen.getByText('초반의 위축을 극복하고, 조직력으로 역전까지 만들어냈다.')).toBeInTheDocument();

  const aToggle = screen.getByRole('button', { name: /A팀 선수별 평가 펼치기/ });
  expect(screen.queryByText(/후방에서 수비의 중심을 잡고 공격 방향을 전환했으며/)).not.toBeInTheDocument();
  fireEvent.click(aToggle);
  const aCard = aToggle.closest('.internal-team-review-card');
  expect(within(aCard).getAllByRole('article')).toHaveLength(5);
  expect(within(aCard).getByText('2골 · 1도움')).toBeInTheDocument();

  const bToggle = screen.getByRole('button', { name: /B팀 선수별 평가 펼치기/ });
  fireEvent.click(bToggle);
  const bCard = bToggle.closest('.internal-team-review-card');
  expect(within(bCard).getAllByRole('article')).toHaveLength(6);
  expect(within(bCard).getByText('7골 · 0도움')).toBeInTheDocument();
});

test('uses canonical player names without creating duplicate players', () => {
  render(<App />);
  fireEvent.change(screen.getByLabelText('경기일정'), { target: { value: 'internal-20261031' } });
  expect(screen.getAllByText('정연규').length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: '용병 포함' }));
  expect(screen.getAllByText('전대영').length).toBeGreaterThan(0);
  expect(screen.queryByText(/^연규$/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^대영$/)).not.toBeInTheDocument();
});

test('opens and closes the cumulative stats policy dialog', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'ⓘ 통계 기준' }));
  expect(screen.getByRole('dialog', { name: 'MAD FC 누적 스탯 반영 기준' })).toBeInTheDocument();
  expect(screen.getByText('정상출석: 3점')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'MAD FC 누적 스탯 반영 기준' })).not.toBeInTheDocument();
});

test('renders the 2026-11-07 Samil FC detail and analysis', () => {
  render(<App />);

  fireEvent.change(screen.getByLabelText('경기일정'), { target: { value: '20261107' } });
  expect(screen.getByText('Mad FC vs 삼일FC')).toBeInTheDocument();
  expect(screen.getByText(/최종 스코어 20 : 12/)).toBeInTheDocument();
  expect(screen.getAllByText(/GK ·/)).toHaveLength(8);

  fireEvent.click(screen.getByRole('button', { name: '경기 분석' }));
  expect(screen.getByText('11월 7일 삼일FC전 총평')).toBeInTheDocument();
  expect(screen.getByText('삼일FC와의 다음 경기 운영 방향')).toBeInTheDocument();
  expect(screen.getAllByText(/득실마진/).length).toBeGreaterThanOrEqual(7);
});

test('renders the 2026-12-04 Gamsa FC detail and analysis', () => {
  render(<App />);

  fireEvent.change(screen.getByLabelText('경기일정'), { target: { value: '20261204' } });
  expect(screen.getByText('Mad FC vs 감사FC')).toBeInTheDocument();
  expect(screen.getByText(/최종 스코어 32 : 14/)).toBeInTheDocument();
  expect(screen.getAllByText(/GK ·/)).toHaveLength(8);

  fireEvent.click(screen.getByRole('button', { name: '경기 분석' }));
  expect(screen.getByText('12월 4일 감사FC전 총평')).toBeInTheDocument();
  expect(screen.getByText('감사FC와의 다음 경기 운영 방향')).toBeInTheDocument();
  expect(screen.getAllByText(/득실마진/).length).toBeGreaterThanOrEqual(7);
});

test('renders the latest FC Geomeoseu detail and analysis', () => {
  render(<App />);

  expect(screen.getByText('Mad FC vs FC거머스')).toBeInTheDocument();
  expect(screen.getByText(/최종 스코어 19 : 19/)).toBeInTheDocument();
  expect(screen.getAllByText(/GK ·/)).toHaveLength(8);

  fireEvent.click(screen.getByRole('button', { name: '경기 분석' }));
  expect(screen.getByText('12월 19일 FC거머스전 총평')).toBeInTheDocument();
  expect(screen.getByText('FC거머스와의 다음 경기 운영 방향')).toBeInTheDocument();
  expect(screen.getAllByText(/득실마진/).length).toBeGreaterThanOrEqual(8);
});

test('defaults match detail to the latest registered match', () => {
  render(<App />);

  const matchSelect = screen.getByLabelText('경기일정');
  expect(matchSelect).toHaveValue('20261219');
  expect(screen.getByText('Mad FC vs FC거머스')).toBeInTheDocument();

  const optionValues = within(matchSelect)
    .getAllByRole('option')
    .map((option) => option.value);
  expect(optionValues[0]).toBe('20261219');
});

test('shows up to five official recent matches from newest to oldest', () => {
  const { container } = render(<App />);
  const recentButtons = [...container.querySelectorAll('.mobile-recent-form .form-chip')];

  expect(recentButtons).toHaveLength(5);
  expect(recentButtons.map((button) => button.getAttribute('aria-label'))).toEqual([
    expect.stringContaining('12월 19일'),
    expect.stringContaining('12월 4일'),
    expect.stringContaining('11월 7일'),
    expect.stringContaining('10월 24일'),
    expect.stringContaining('10월 3일'),
  ]);
});

test('shows the latest five results chronologically with result-specific colors', () => {
  render(<App />);

  const recentFormCard = screen.getByText('최근 흐름').closest('.metric-card');
  const results = [...recentFormCard.querySelectorAll('.recent-form-result')];

  expect(results.map((result) => result.textContent).join('')).toBe('승패승승무');
  expect(results.map((result) => result.className)).toEqual([
    expect.stringContaining('win'),
    expect.stringContaining('loss'),
    expect.stringContaining('win'),
    expect.stringContaining('win'),
    expect.stringContaining('draw'),
  ]);
  expect(within(recentFormCard).getByText('최근 5경기')).toBeInTheDocument();
});

test('offers the current season and all-time view from one common selector', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-06T03:00:00.000Z'));
  render(<App />);

  const selector = screen.getByLabelText('시즌 선택');
  expect(within(selector).getAllByRole('option').map((option) => option.textContent)).toEqual([
    '2026 시즌',
    '전체 누적',
  ]);

  fireEvent.change(selector, { target: { value: ALL_SEASONS } });
  expect(selector).toHaveValue(ALL_SEASONS);
  expect(screen.getByText('전체 누적 스탯')).toBeInTheDocument();
  jest.useRealTimers();
});

test('shows a safe empty state when a new Korean season has no matches yet', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-31T15:00:00.000Z'));
  render(<App />);

  expect(screen.getByLabelText('시즌 선택')).toHaveValue('2027');
  expect(screen.getAllByText('아직 등록된 경기 기록이 없습니다.').length).toBeGreaterThan(0);
  expect(screen.getByText('아직 등록된 득점 기록이 없습니다.')).toBeInTheDocument();
  expect(screen.queryByText(/NaN|Infinity|undefined/)).not.toBeInTheDocument();
  jest.useRealTimers();
});

test('keeps the existing 2026 aggregates identical to the unfiltered source data', () => {
  const filteredData = {
    ...seasonData,
    matches: filterMatchesBySeason(seasonData.matches, 2026),
  };

  expect(filteredData.matches).toHaveLength(seasonData.matches.length);
  expect(buildSummary(filteredData)).toEqual(buildSummary(seasonData));
  expect(buildSeasonStats(filteredData)).toEqual(buildSeasonStats(seasonData));
});

test('preserves the established 2026 official match summary', () => {
  const filteredData = {
    ...seasonData,
    matches: filterMatchesBySeason(seasonData.matches, 2026),
  };

  expect(buildSummary(filteredData)).toEqual({
    matches: 6,
    goalsFor: 116,
    goalsAgainst: 84,
    goalDiff: 32,
    wins: 4,
    draws: 1,
    losses: 1,
  });
});

test('keeps official and internal match policies separate across multiple seasons', () => {
  const official = seasonData.matches.find((match) => match.matchType !== 'internal');
  const internal = seasonData.matches.find((match) => match.matchType === 'internal');
  const mixedData = {
    ...seasonData,
    matches: [
      { ...official, id: 'official-2026', date: '2026-06-01' },
      { ...official, id: 'official-2027', date: '2027-06-01' },
      { ...internal, id: 'internal-2027', date: '2027-07-01' },
    ],
  };
  const season2027 = {
    ...mixedData,
    matches: filterMatchesBySeason(mixedData.matches, 2027, 2027),
  };
  const allSeasons = {
    ...mixedData,
    matches: filterMatchesBySeason(mixedData.matches, ALL_SEASONS, 2027),
  };

  expect(season2027.matches.map((match) => match.id)).toEqual(['official-2027', 'internal-2027']);
  expect(buildSummary(season2027).matches).toBe(1);
  expect(buildSummary(allSeasons).matches).toBe(2);
  expect(buildSeasonStats(season2027).some((row) => row.internalMatches > 0)).toBe(true);
  expect(buildSeasonStats(season2027).some((row) => row.externalMatches > 0)).toBe(true);
});
