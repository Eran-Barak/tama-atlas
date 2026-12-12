// Check the destination without downloading a whole chart or source page.
async function request(url, method, fetchResponse) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  try {
    const response = await fetchResponse(url, { method, redirect: 'follow', signal: stop.signal, headers: { 'user-agent': 'Mozilla/5.0 (link check for a fan guide)' } });
    await response.body?.cancel();
    return response;
  } finally { clearTimeout(timer); }
}

const challenge = response => response.headers.get('cf-mitigated') === 'challenge';

export async function checkLink(url, fetchResponse = fetch) {
  try {
    let response = await request(url, 'HEAD', fetchResponse);
    // Some hosts refuse HEAD but serve the page. Respect explicit challenges and rate limits.
    if (response.status >= 400 && response.status !== 429 && !challenge(response)) {
      response = await request(url, 'GET', fetchResponse);
    }
    const status = response.status;
    if (challenge(response)) return 'challenge ' + status;
    if (status < 400) return 'ok';
    if (status === 401 || status === 403) return 'refused ' + status;
    if (status === 429) return 'rate limited ' + status;
    if (status === 404 || status === 410) return 'missing ' + status;
    if (status >= 500) return 'server error ' + status;
    return 'HTTP error ' + status;
  } catch (error) {
    return 'no answer (' + (error.name === 'AbortError' ? 'timed out' : error.cause?.code || error.message) + ')';
  }
}
