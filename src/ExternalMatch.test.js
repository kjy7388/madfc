import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ExternalMatch, {
  AUTO_ROTATION_STORAGE_KEY,
  createInitialExternalMatch,
  EXTERNAL_STORAGE_KEY,
  formatExternalExportText,
  getExternalPlayerTotals,
  getExternalQuarterScore,
  getExternalTotals,
} from './ExternalMatch';

const players = [
  { id: 'p1', name: '김장엽', position: 'DF' },
  { id: 'p2', name: '박경민', position: 'DF' },
  { id: 'p3', name: '용병A', position: 'FW', guest: true },
];

beforeEach(() => {
  window.localStorage.clear();
  jest.spyOn(window, 'alert').mockImplementation(() => {});
  jest.spyOn(window, 'confirm').mockImplementation(() => true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

function configureAndStart() {
  render(<ExternalMatch players={players} />);
  fireEvent.change(screen.getByLabelText('상대팀 이름'), { target: { value: '테스트 FC' } });
  const jangRow = screen.getByText('김장엽').closest('.external-attendance-row');
  const parkRow = screen.getByText('박경민').closest('.external-attendance-row');
  fireEvent.change(within(jangRow).getByRole('combobox'), { target: { value: 'present' } });
  fireEvent.change(within(parkRow).getByRole('combobox'), { target: { value: 'late' } });
  fireEvent.click(screen.getByRole('button', { name: '경기 시작' }));
}

function getLineupRow(playerName) {
  return within(document.querySelector('.external-lineup-list')).getByText(playerName).closest('.external-lineup-row');
}

test('records ordered goal events and recalculates score with undo', () => {
  configureAndStart();
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));
  fireEvent.click(within(getLineupRow('박경민')).getByRole('checkbox'));

  fireEvent.click(screen.getByRole('button', { name: 'MAD FC 득점 +' }));
  fireEvent.change(screen.getByLabelText('득점 선수'), { target: { value: 'p1' } });
  fireEvent.change(screen.getByLabelText('어시스트'), { target: { value: 'p2' } });
  fireEvent.click(screen.getByRole('button', { name: '저장' }));
  fireEvent.click(screen.getByRole('button', { name: '테스트 FC 득점 +' }));

  expect(screen.getByLabelText('MAD FC 1 대 1 테스트 FC')).toBeInTheDocument();
  expect(screen.getByText('김장엽 득점 / 박경민 도움')).toBeInTheDocument();
  expect(screen.getByText('실점')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '실행 취소' }));
  expect(screen.getByLabelText('MAD FC 1 대 0 테스트 FC')).toBeInTheDocument();
});

test('copies lineup and goalkeeper only when entering a new quarter', () => {
  configureAndStart();
  const jangRow = getLineupRow('김장엽');
  fireEvent.click(within(jangRow).getByRole('checkbox'));
  fireEvent.change(screen.getByLabelText('골키퍼'), { target: { value: 'p1' } });
  fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

  expect(screen.getByRole('button', { name: '로테이션 현황' })).toHaveClass('active');
  fireEvent.click(screen.getByRole('button', { name: '경기 기록' }));
  expect(within(getLineupRow('김장엽')).getByRole('checkbox')).toBeChecked();
  expect(screen.getByLabelText('골키퍼')).toHaveValue('p1');

  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: /1Q/ }));
  expect(within(getLineupRow('김장엽')).getByRole('checkbox')).toBeChecked();
});

test('shows field, goalkeeper and rest roles with a live lineup summary', () => {
  configureAndStart();
  const jangRow = getLineupRow('김장엽');
  const parkRow = getLineupRow('박경민');

  expect(jangRow).toHaveClass('is-rest');
  expect(within(jangRow).getByText('휴식')).toBeInTheDocument();
  expect(screen.getByLabelText('1Q 출전 인원 요약')).toHaveTextContent('0 / 2명 출전');
  expect(screen.getByLabelText('1Q 출전 인원 요약')).toHaveTextContent('GK 0명 · 필드 0명 · 휴식 2명');

  fireEvent.click(within(jangRow).getByRole('checkbox'));
  fireEvent.click(within(parkRow).getByRole('checkbox'));
  expect(jangRow).toHaveClass('is-field');
  expect(within(jangRow).getByText('필드')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('골키퍼'), { target: { value: 'p1' } });
  expect(jangRow).toHaveClass('is-goalkeeper');
  expect(within(jangRow).getByText('GK')).toBeInTheDocument();
  expect(parkRow).toHaveClass('is-field');
  expect(screen.getByLabelText('1Q 출전 인원 요약')).toHaveTextContent('2 / 2명 출전');
  expect(screen.getByLabelText('1Q 출전 인원 요약')).toHaveTextContent('GK 1명 · 필드 1명 · 휴식 0명');
});

test('calculates event stats, appearances, plus-minus and goalkeeper quarters', () => {
  const match = createInitialExternalMatch();
  match.opponent = '테스트 FC';
  match.attendance = { p1: 'present', p2: 'late' };
  match.quarters[0] = { ...match.quarters[0], initialized: true, lineupRecorded: true, lineup: { p1: true, p2: true }, goalkeeperId: 'p2' };
  match.quarters[1] = { ...match.quarters[1], initialized: true, lineupRecorded: true, lineup: { p1: true, p2: false }, goalkeeperId: null };
  match.events = [
    { id: 'e1', quarter: 1, sequence: 1, team: 'MAD', type: 'goal', scorerId: 'p1', assistId: 'p2' },
    { id: 'e2', quarter: 1, sequence: 2, team: 'OPPONENT', type: 'goal', scorerId: null, assistId: null },
    { id: 'e3', quarter: 2, sequence: 3, team: 'MAD', type: 'goal', scorerId: 'p1', assistId: null },
  ];
  const playerMap = Object.fromEntries(players.map((player) => [player.id, player]));
  const rows = Object.fromEntries(getExternalPlayerTotals(match, playerMap).map((row) => [row.playerId, row]));

  expect(getExternalQuarterScore(match, 1)).toEqual({ mad: 1, opponent: 1 });
  expect(getExternalTotals(match)).toEqual({ mad: 2, opponent: 1 });
  expect(rows.p1).toMatchObject({ goals: 2, assists: 0, appearances: 2, plusMinus: 1, goalkeeperQuarters: 0 });
  expect(rows.p2).toMatchObject({ goals: 0, assists: 1, appearances: 1, plusMinus: 0, goalkeeperQuarters: 1 });

  const copied = formatExternalExportText(match, playerMap);
  expect(copied).toContain('MAD FC 2 : 1 테스트 FC');
  expect(copied).toContain('1. 김장엽 득점 / 박경민 도움');
  expect(copied).toContain('2. 실점');
  expect(copied).not.toContain('상대팀 득점');
  expect(copied).toContain('김장엽: 2골 0도움 2P / 2쿼터 / 득실마진 +1');
  expect(copied).toContain('박경민: 0골 1도움 1P / 1쿼터 / 득실마진 0 / GK 1쿼터 / 지각 / 1점');
});

test('separates and sorts members and guests while simplifying legacy guest attendance', () => {
  const match = createInitialExternalMatch();
  match.attendance = { p3: 'late' };
  window.localStorage.setItem(EXTERNAL_STORAGE_KEY, JSON.stringify(match));
  const mixedPlayers = [
    { id: 'p2', name: '박경민' },
    { id: 'g2', name: '황훈식', guest: true },
    { id: 'p1', name: '고유순' },
    { id: 'p3', name: '용병A', guest: true },
    { id: 'g1', name: '류경상', guest: true },
  ];

  render(<ExternalMatch players={mixedPlayers} />);

  const memberGroup = screen.getByRole('heading', { name: '정규 멤버' }).closest('.attendance-group');
  const guestGroup = screen.getByRole('heading', { name: '용병' }).closest('.attendance-group');
  expect([...memberGroup.querySelectorAll('.external-attendance-row > span')].map((node) => node.textContent)).toEqual(['고유순', '박경민']);
  expect([...guestGroup.querySelectorAll('.external-attendance-row > span')].map((node) => node.firstChild.textContent)).toEqual(['류경상', '용병A', '황훈식']);

  const guestSelect = screen.getByLabelText('용병A 출석 상태');
  expect(guestSelect).toHaveValue('present');
  expect([...guestSelect.options].map((option) => option.text)).toEqual(['미선택', '출석']);
  expect(screen.queryByLabelText('쿼터당 시간(선택)')).not.toBeInTheDocument();
});

test('saves external match separately without touching internal match storage', async () => {
  window.localStorage.setItem('madfc-internal-match-v1', '{"preserved":true}');
  configureAndStart();
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));

  await waitFor(() => expect(window.localStorage.getItem(EXTERNAL_STORAGE_KEY)).toContain('"opponent":"테스트 FC"'));
  expect(window.localStorage.getItem('madfc-internal-match-v1')).toBe('{"preserved":true}');
});

test('shows live rotation totals and preserves records across workspace tabs', () => {
  configureAndStart();
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));
  fireEvent.change(screen.getByLabelText('골키퍼'), { target: { value: 'p1' } });

  fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
  const dashboard = screen.getByLabelText('선수 로테이션 현황');
  const jangRow = within(dashboard).getByText('김장엽', { selector: '.rotation-table td b' }).closest('tr');
  expect(within(jangRow).getAllByRole('cell')[1]).toHaveTextContent('0');
  expect(within(jangRow).getAllByRole('cell')[2]).toHaveTextContent('0');
  expect(within(jangRow).getAllByRole('cell')[3]).toHaveTextContent('0');
  expect(within(jangRow).getByRole('button', { name: '김장엽 현재 쿼터 출전 상태 변경' })).toHaveTextContent('GK');
  expect(screen.getByText('아직 완료된 쿼터가 없습니다 · 1Q 준비')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '현재 Q 포함' }));
  expect(within(jangRow).getAllByRole('cell')[1]).toHaveTextContent('1');
  expect(within(jangRow).getAllByRole('cell')[3]).toHaveTextContent('1');
  expect(screen.getByText('1Q 라인업 포함 · 예상 현황')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '경기 기록' }));
  expect(within(getLineupRow('김장엽')).getByRole('checkbox')).toBeChecked();
  expect(screen.getByLabelText('골키퍼')).toHaveValue('p1');
});

test('recalculates rotation after advancing and editing a completed quarter', () => {
  configureAndStart();
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));
  fireEvent.click(screen.getByRole('button', { name: '경기 기록' }));
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));

  fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
  let dashboard = screen.getByLabelText('선수 로테이션 현황');
  let jangRow = within(dashboard).getByText('김장엽', { selector: '.rotation-table td b' }).closest('tr');
  expect(within(jangRow).getAllByRole('cell')[1]).toHaveTextContent('1');
  expect(within(jangRow).getAllByRole('cell')[6]).toHaveTextContent('0');

  fireEvent.click(screen.getByRole('button', { name: '경기 기록' }));
  fireEvent.click(screen.getByRole('button', { name: /1Q/ }));
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));

  dashboard = screen.getByLabelText('선수 로테이션 현황');
  jangRow = within(dashboard).getByText('김장엽', { selector: '.rotation-table td b' }).closest('tr');
  expect(within(jangRow).getAllByRole('cell')[1]).toHaveTextContent('0');
  expect(within(jangRow).getAllByRole('cell')[6]).toHaveTextContent('1');
  expect(screen.getByText('1Q 종료 기준 · 2Q 준비')).toBeInTheDocument();
});

test('marks a preselected future lineup as planned without increasing appearances', () => {
  configureAndStart();
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: /3Q/ }));
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));

  const dashboard = screen.getByLabelText('선수 로테이션 현황');
  const jangRow = within(dashboard).getByText('김장엽', { selector: '.rotation-table td b' }).closest('tr');
  expect(within(jangRow).getAllByRole('cell')[1]).toHaveTextContent('0');
  expect(within(jangRow).getByLabelText('필드 출전 예정')).toHaveTextContent('F');
  expect(screen.getByText('아직 완료된 쿼터가 없습니다 · 1Q 준비')).toBeInTheDocument();
});

test('uses the same member-first Korean name order in record and rotation tabs', () => {
  const orderedPlayers = [
    { id: 'm-z', name: '전창욱' },
    { id: 'g-z', name: '황훈식', guest: true },
    { id: 'm-a', name: '고유순' },
    { id: 'g-a', name: '곽찬웅', guest: true },
  ];
  render(<ExternalMatch players={orderedPlayers} />);
  fireEvent.change(screen.getByLabelText('상대팀 이름'), { target: { value: '테스트 FC' } });
  orderedPlayers.forEach((player) => {
    fireEvent.change(screen.getByLabelText(`${player.name} 출석 상태`), { target: { value: 'present' } });
  });
  fireEvent.click(screen.getByRole('button', { name: '경기 시작' }));

  const recordOrder = [...document.querySelectorAll('.external-lineup-row > span')]
    .map((node) => node.firstChild.textContent);
  expect(recordOrder).toEqual(['고유순', '전창욱', '곽찬웅', '황훈식']);

  fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
  const rotationOrder = [...document.querySelectorAll('.rotation-table tbody td:first-child b')]
    .map((node) => node.textContent);
  expect(rotationOrder).toEqual(recordOrder);
});

test('edits the active planned lineup from rotation without changing completed totals', () => {
  configureAndStart();
  fireEvent.click(within(getLineupRow('김장엽')).getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

  const dashboard = screen.getByLabelText('선수 로테이션 현황');
  const jangRow = within(dashboard).getByText('김장엽', { selector: '.rotation-table td b' }).closest('tr');
  expect(within(jangRow).getAllByRole('cell')[1]).toHaveTextContent('1');

  fireEvent.click(within(jangRow).getByRole('button', { name: '김장엽 현재 쿼터 출전 상태 변경' }));
  fireEvent.click(within(jangRow).getByRole('button', { name: 'GK 출전' }));
  expect(within(jangRow).getAllByRole('cell')[1]).toHaveTextContent('1');
  expect(screen.getByText(/2Q 출전 예정 1명 · GK 김장엽/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '현재 Q 포함' }));
  expect(within(jangRow).getAllByRole('cell')[1]).toHaveTextContent('2');
  expect(within(jangRow).getAllByRole('cell')[3]).toHaveTextContent('1');

  fireEvent.click(screen.getByRole('button', { name: '경기 기록' }));
  expect(within(getLineupRow('김장엽')).getByRole('checkbox')).toBeChecked();
  expect(screen.getByLabelText('골키퍼')).toHaveValue('p1');
});

test('keeps actual progress while browsing completed and future quarters', () => {
  configureAndStart();
  fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));
  fireEvent.click(screen.getByRole('button', { name: '경기 기록' }));
  fireEvent.click(screen.getByRole('button', { name: /1Q/ }));
  fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));
  fireEvent.click(screen.getByRole('button', { name: /4Q/ }));
  fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));

  expect(screen.getByText('1Q 종료 기준 · 2Q 준비')).toBeInTheDocument();
  expect(screen.getByText('실제 진행 2Q · 현재 4Q 조회 중')).toBeInTheDocument();
});

test('blocks duplicate next-quarter taps and resets the expected scope', () => {
  configureAndStart();
  fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
  fireEvent.click(screen.getByRole('button', { name: '현재 Q 포함' }));
  fireEvent.click(screen.getByRole('button', { name: '경기 기록' }));
  const nextButton = screen.getByRole('button', { name: '다음 Q' });

  fireEvent.click(nextButton);
  fireEvent.click(nextButton);

  expect(screen.getByRole('button', { name: /2Q/ })).toHaveClass('active');
  expect(screen.getByRole('button', { name: '이전 Q까지' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('1Q 종료 기준 · 2Q 준비')).toBeInTheDocument();
});

test('asks before completing a quarter from the rotation planning tab', () => {
  configureAndStart();
  fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
  window.confirm.mockReturnValueOnce(false);

  fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

  expect(window.confirm).toHaveBeenCalledWith('현재 1Q 출전 선수를 구성 중입니다. 1Q를 완료하고 2Q로 이동하시겠습니까?');
  expect(screen.getByRole('button', { name: /1Q/ })).toHaveClass('active');
  expect(screen.getByText('아직 완료된 쿼터가 없습니다 · 1Q 준비')).toBeInTheDocument();
});

describe('automatic external rotation workflow', () => {
  const rotationPlayers = Array.from({ length: 8 }, (_, index) => ({
    id: `r${index + 1}`,
    name: `선수${index + 1}`,
    guest: index >= 6,
  }));

  function storePlayingMatch(targetQuarter = null) {
    const match = createInitialExternalMatch();
    match.phase = 'playing';
    match.opponent = '자동 로테이션 FC';
    match.rotationProgress = { completedThrough: -1, activeQuarter: 0 };
    match.attendance = Object.fromEntries(rotationPlayers.map((player) => [player.id, 'present']));
    match.quarters[0] = {
      ...match.quarters[0],
      initialized: true,
      lineupRecorded: true,
      lineupSource: 'manual',
      lineup: Object.fromEntries(rotationPlayers.map((player, index) => [player.id, index < 6])),
      goalkeeperId: 'r6',
    };
    if (targetQuarter) match.quarters[1] = { ...match.quarters[1], ...targetQuarter };
    window.localStorage.setItem(EXTERNAL_STORAGE_KEY, JSON.stringify(match));
  }

  test('confirms the Q1 format and applies one planned lineup on the first actual advance', async () => {
    storePlayingMatch();
    render(<ExternalMatch players={rotationPlayers} />);

    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

    expect(screen.getByRole('button', { name: '로테이션 현황' })).toHaveClass('active');
    expect(screen.getByText(/6대6 · 2Q 출전 예정 6명/)).toBeInTheDocument();
    expect(screen.getByText('2Q 자동 로테이션 배정 사유')).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.rotationAutomation.teamSize).toBe(6);
      expect(saved.rotationAutomation.assignments[1].status).toBe('applied');
      expect(Object.values(saved.quarters[1].lineup).filter(Boolean)).toHaveLength(6);
      expect(saved.quarters[1].lineupSource).toBe('auto');
      expect(saved.rotationProgress).toEqual({ completedThrough: 0, activeQuarter: 1 });
    });
  });

  test('carries an unavailable player only on actual quarter advance and excludes them from rotation', async () => {
    storePlayingMatch();
    render(<ExternalMatch players={rotationPlayers} />);
    fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
    fireEvent.click(screen.getAllByRole('button', { name: '선수1 현재 쿼터 출전 상태 변경' })[0]);
    fireEvent.click(screen.getByRole('button', { name: '불참' }));

    const attendanceSummary = screen.getByText('현재 참석').closest('p');
    expect(within(attendanceSummary).getByText('7명')).toBeInTheDocument();
    expect(within(attendanceSummary).getByText('전체 8명 · 불참 1명')).toBeInTheDocument();
    expect(within(screen.getByText('현재 참석').closest('.rotation-summary')).getByText('GK 미경험').closest('p')).toHaveTextContent('0명');

    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

    expect(within(screen.getByText('현재 참석').closest('.rotation-summary')).getByText('GK 미경험').closest('p')).toHaveTextContent('6명');

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.quarters[0].unavailablePlayerIds).toEqual(['r1']);
      expect(saved.quarters[1].unavailablePlayerIds).toEqual(['r1']);
      expect(saved.quarters[1].lineup.r1).toBe(false);
      expect(saved.rotationAutomation.assignments[1].unavailableIds).toEqual(['r1']);
    });
    expect(screen.getAllByTitle('불참 예정').length).toBeGreaterThan(0);
  });

  test('keeps a manually prepared future quarter instead of overwriting it with unavailable carryover', async () => {
    const manualLineup = Object.fromEntries(rotationPlayers.map((player, index) => [player.id, index >= 2]));
    storePlayingMatch({
      initialized: true,
      lineupRecorded: true,
      lineupSource: 'manual',
      lineup: manualLineup,
      goalkeeperId: 'r8',
      unavailablePlayerIds: [],
    });
    render(<ExternalMatch players={rotationPlayers} />);
    fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
    fireEvent.click(screen.getAllByRole('button', { name: '선수1 현재 쿼터 출전 상태 변경' })[0]);
    fireEvent.click(screen.getByRole('button', { name: '불참' }));
    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.rotationAutomation.assignments[1].status).toBe('protected');
      expect(saved.quarters[1].lineup).toEqual(manualLineup);
      expect(saved.quarters[1].unavailablePlayerIds).toEqual([]);
    });
  });

  test('keeps the legacy copied lineup when automatic rotation is off', async () => {
    storePlayingMatch();
    window.localStorage.setItem(AUTO_ROTATION_STORAGE_KEY, 'false');
    render(<ExternalMatch players={rotationPlayers} />);

    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

    expect(screen.getByText('자동 로테이션이 꺼져 있습니다.')).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.rotationAutomation.teamSize).toBe(6);
      expect(saved.rotationAutomation.assignments[1].status).toBe('disabled');
      expect(saved.quarters[1].goalkeeperId).toBe('r6');
      expect(saved.quarters[1].lineupSource).toBe('copied');
    });
  });

  test('carries unavailable state while automation is off and resumes rotation after release', async () => {
    storePlayingMatch();
    window.localStorage.setItem(AUTO_ROTATION_STORAGE_KEY, 'false');
    render(<ExternalMatch players={rotationPlayers} />);
    fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
    fireEvent.click(screen.getAllByRole('button', { name: '선수1 현재 쿼터 출전 상태 변경' })[0]);
    fireEvent.click(screen.getByRole('button', { name: '불참' }));
    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.quarters[1].unavailablePlayerIds).toEqual(['r1']);
      expect(saved.rotationAutomation.assignments[1].status).toBe('disabled');
    });

    fireEvent.click(screen.getByRole('checkbox', { name: /자동 로테이션/ }));
    fireEvent.click(screen.getAllByRole('button', { name: '선수1 현재 쿼터 출전 상태 변경' })[0]);
    fireEvent.click(screen.getByRole('button', { name: '필드 출전' }));
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.quarters[1].unavailablePlayerIds).toEqual([]);
      expect(saved.quarters[2].unavailablePlayerIds).toEqual([]);
      expect(saved.rotationAutomation.assignments[2].status).toBe('applied');
    });
  });

  test('protects a manually prepared future lineup from automatic replacement', async () => {
    const manualLineup = Object.fromEntries(rotationPlayers.map((player, index) => [player.id, index >= 2]));
    storePlayingMatch({
      initialized: true,
      lineupRecorded: true,
      lineupSource: 'manual',
      lineup: manualLineup,
      goalkeeperId: 'r8',
    });
    render(<ExternalMatch players={rotationPlayers} />);

    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

    expect(screen.getByText('기존에 직접 구성한 라인업을 유지했습니다.')).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.rotationAutomation.assignments[1].status).toBe('protected');
      expect(saved.quarters[1].lineup).toEqual(manualLineup);
      expect(saved.quarters[1].goalkeeperId).toBe('r8');
    });
  });

  test('does not rerun a saved automatic assignment after reload', async () => {
    storePlayingMatch();
    const firstRender = render(<ExternalMatch players={rotationPlayers} />);
    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY)).rotationAutomation.assignments[1]).toBeTruthy());
    const beforeReload = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
    firstRender.unmount();

    render(<ExternalMatch players={rotationPlayers} />);
    const afterReload = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));

    expect(afterReload.quarters[1].lineup).toEqual(beforeReload.quarters[1].lineup);
    expect(afterReload.rotationAutomation.assignments[1]).toEqual(beforeReload.rotationAutomation.assignments[1]);
    fireEvent.click(screen.getByRole('button', { name: '로테이션 현황' }));
    expect(screen.getByText('2Q 자동 로테이션 배정 사유')).toBeInTheDocument();
  });

  test('stores a dedicated goalkeeper without overwriting the current lineup and restores it after reload', async () => {
    storePlayingMatch();
    const firstRender = render(<ExternalMatch players={rotationPlayers} />);
    fireEvent.click(document.querySelectorAll('.external-workspace-tabs button')[1]);
    fireEvent.change(document.querySelector('.dedicated-goalkeeper-select select'), { target: { value: 'r5' } });

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.dedicatedGoalkeeperId).toBe('r5');
      expect(saved.quarters[0].goalkeeperId).toBe('r6');
    });

    fireEvent.click(document.querySelector('.external-quarter-actions .internal-primary'));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.quarters[1].goalkeeperId).toBe('r5');
      expect(saved.rotationAutomation.assignments[1].dedicatedGoalkeeperApplied).toBe(true);
      expect(saved.rotationAutomation.assignments[1].reasons.r5.reason).toBe('전담 GK 지정');
    });

    firstRender.unmount();
    render(<ExternalMatch players={rotationPlayers} />);
    fireEvent.click(document.querySelectorAll('.external-workspace-tabs button')[1]);
    expect(document.querySelector('.dedicated-goalkeeper-select select')).toHaveValue('r5');
  });

  test('falls back while the dedicated goalkeeper is unavailable and restores them on the next available quarter', async () => {
    storePlayingMatch();
    const savedMatch = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
    savedMatch.dedicatedGoalkeeperId = 'r5';
    savedMatch.quarters[0].unavailablePlayerIds = ['r5'];
    savedMatch.quarters[0].lineup.r5 = false;
    window.localStorage.setItem(EXTERNAL_STORAGE_KEY, JSON.stringify(savedMatch));
    const firstRender = render(<ExternalMatch players={rotationPlayers} />);

    fireEvent.click(document.querySelector('.external-quarter-actions .internal-primary'));
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.dedicatedGoalkeeperId).toBe('r5');
      expect(saved.quarters[1].unavailablePlayerIds).toEqual(['r5']);
      expect(saved.quarters[1].goalkeeperId).not.toBe('r5');
      expect(saved.rotationAutomation.assignments[1].dedicatedGoalkeeperApplied).toBe(false);
    });

    firstRender.unmount();
    const availableMatch = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
    availableMatch.quarters[1].unavailablePlayerIds = [];
    window.localStorage.setItem(EXTERNAL_STORAGE_KEY, JSON.stringify(availableMatch));
    render(<ExternalMatch players={rotationPlayers} />);
    fireEvent.click(document.querySelector('.external-quarter-actions .internal-primary'));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.quarters[2].goalkeeperId).toBe('r5');
      expect(saved.rotationAutomation.assignments[2].dedicatedGoalkeeperApplied).toBe(true);
    });
  });

  test('shows the extended appearance rest reason after applying the real five-quarter case', async () => {
    const match = createInitialExternalMatch();
    const completedQuarter = (fieldIds, goalkeeperId, index) => ({
      ...match.quarters[index],
      initialized: true,
      lineupRecorded: true,
      lineupSource: 'manual',
      lineup: Object.fromEntries(rotationPlayers.map((player) => [player.id, fieldIds.includes(player.id) || player.id === goalkeeperId])),
      goalkeeperId,
    });
    match.phase = 'playing';
    match.opponent = '연속 출전 FC';
    match.currentQuarter = 4;
    match.rotationProgress = { completedThrough: 3, activeQuarter: 4 };
    match.rotationAutomation = { teamSize: 6, formatMessage: '6대6 경기 방식이 확정되었습니다.', assignments: {} };
    match.attendance = Object.fromEntries(rotationPlayers.map((player) => [player.id, 'present']));
    match.quarters[0] = completedQuarter(['r2', 'r3', 'r4', 'r5', 'r6'], 'r1', 0);
    match.quarters[1] = completedQuarter(['r1', 'r2', 'r3', 'r7', 'r8'], 'r5', 1);
    match.quarters[2] = completedQuarter(['r1', 'r2', 'r3', 'r4', 'r6'], 'r5', 2);
    match.quarters[3] = completedQuarter(['r4', 'r5', 'r6', 'r7', 'r8'], 'r3', 3);
    match.quarters[4] = completedQuarter(['r1', 'r2', 'r4', 'r7', 'r8'], 'r3', 4);
    window.localStorage.setItem(EXTERNAL_STORAGE_KEY, JSON.stringify(match));
    render(<ExternalMatch players={rotationPlayers} />);

    fireEvent.click(screen.getByRole('button', { name: '다음 Q' }));

    expect(screen.getByText(/선수3: 5Q 연속 출전\(필드 3Q, GK 2Q\) 후 휴식/)).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(EXTERNAL_STORAGE_KEY));
      expect(saved.quarters[5].lineup.r3).toBe(false);
      expect(saved.quarters[5].lineup.r5).toBe(true);
      expect(saved.quarters[5].lineup.r6).toBe(true);
      expect(Object.values(saved.quarters[5].lineup).filter(Boolean)).toHaveLength(6);
    });
  });
});
