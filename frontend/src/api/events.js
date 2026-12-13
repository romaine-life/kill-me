// Report what the visitor did to the backend's log (POST /api/events, backend/events.js).
//
// Searches and filters never leave the browser, so without this the server log shows
// only that a list was fetched. Each report becomes one `ui` log line naming the view,
// the action and what it showed (a count and the names that matched), so "it didn't
// work" can be answered from the log without asking what was typed or clicked.
//
// Fire and forget: a lost report never disturbs the page.

export const MAX_NAMES = 5;

export function logEvent(view, action, fields = {}) {
  try {
    fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      keepalive: true,
      body: JSON.stringify({ view, action, fields }),
    }).catch(() => {});
  } catch {
    // Reporting must never break the page.
  }
}

// The first few names of a result list, for the log line: what was on screen.
export function namesOf(items, max = MAX_NAMES) {
  const names = items.slice(0, max).map((item) => item.name);
  return items.length > max ? `${names.join(', ')}, +${items.length - max} more` : names.join(', ');
}
