const PRODUCTION_ORIGIN = 'https://madfc-nine.vercel.app';

export function publicPageBeforeSend(event) {
  if (event.type !== 'pageview') return null;

  try {
    const url = new URL(event.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    // MAD FC public views share the root URL; scoreboards and non-production
    // deployments fail closed so they never contribute to public statistics.
    if (url.origin !== PRODUCTION_ORIGIN || pathname !== '/') return null;

    url.pathname = pathname;
    url.search = '';
    url.hash = '';
    return { ...event, url: url.href };
  } catch {
    return null;
  }
}
