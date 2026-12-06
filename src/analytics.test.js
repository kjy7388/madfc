import { publicPageBeforeSend } from './analytics';

const productionOrigin = 'https://madfc-nine.vercel.app';

describe('public Analytics filter', () => {
  test('allows the production public page and removes query and hash data', () => {
    expect(publicPageBeforeSend({
      type: 'pageview',
      url: `${productionOrigin}/?player=private#match-detail`,
    })).toEqual({ type: 'pageview', url: `${productionOrigin}/` });
  });

  test.each([
    '/scoreboard',
    '/scoreboard/',
    '/scoreboard/external',
    '/internal-match',
    '/internal-match/history',
    '/admin',
    '/admin/users',
    '/unknown',
  ])('excludes non-public path %s', (pathname) => {
    expect(publicPageBeforeSend({ type: 'pageview', url: productionOrigin + pathname })).toBeNull();
  });

  test.each([
    'http://localhost:3000/',
    'http://127.0.0.1:4173/',
    'https://madfc-git-feature-kjy7388.vercel.app/',
    'https://madfc-nine-preview.vercel.app/',
  ])('excludes local and preview origin %s', (url) => {
    expect(publicPageBeforeSend({ type: 'pageview', url })).toBeNull();
  });

  test('rejects custom events and malformed URLs without throwing', () => {
    expect(publicPageBeforeSend({ type: 'event', url: `${productionOrigin}/`, name: 'player-name' })).toBeNull();
    expect(publicPageBeforeSend({ type: 'pageview', url: 'invalid' })).toBeNull();
  });

  test('does not mutate the incoming pageview event', () => {
    const event = { type: 'pageview', url: `${productionOrigin}/?private=value#secret` };
    publicPageBeforeSend(event);
    expect(event.url).toBe(`${productionOrigin}/?private=value#secret`);
  });
});
