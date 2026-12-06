export const ALL_SEASONS = 'all';
export const SEASON_STORAGE_KEY = 'madfc-public-season-v1';

export function getMatchSeason(dateString) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString ?? '');
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) return null;

  return year;
}

export function getKoreanSeasonYear(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
  }).formatToParts(date);
  return Number(parts.find((part) => part.type === 'year')?.value);
}

export function buildSeasonOptions(matches, currentYear = getKoreanSeasonYear()) {
  const years = new Set([currentYear]);

  matches.forEach((match) => {
    const year = getMatchSeason(match.date);
    if (year && year <= currentYear) years.add(year);
  });

  return [...years].sort((a, b) => b - a);
}

export function filterMatchesBySeason(matches, selectedSeason, currentYear = getKoreanSeasonYear()) {
  if (selectedSeason === ALL_SEASONS) {
    return matches.filter((match) => {
      const year = getMatchSeason(match.date);
      return year !== null && year <= currentYear;
    });
  }

  return matches.filter((match) => getMatchSeason(match.date) === selectedSeason);
}

export function restoreSeasonSelection(savedValue, availableYears, currentYear) {
  if (!savedValue) return currentYear;

  try {
    const saved = JSON.parse(savedValue);
    if (saved.currentYear !== currentYear) return currentYear;
    if (saved.selection === ALL_SEASONS) return ALL_SEASONS;
    return availableYears.includes(saved.selection) ? saved.selection : currentYear;
  } catch {
    return currentYear;
  }
}

export function serializeSeasonSelection(selection, currentYear) {
  return JSON.stringify({ selection, currentYear });
}

export function formatSeasonLabel(selection) {
  return selection === ALL_SEASONS ? '전체 누적' : `${selection} 시즌`;
}
