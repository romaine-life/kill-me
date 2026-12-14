// Report what the visitor did to the backend's log (POST /api/events, backend/events.js).
//
// Searches, filters and most clicks never leave the browser, so without this the server
// log shows only that data was fetched. Each report becomes one `ui` log line, so "it
// didn't work" can be answered from the log without asking what was typed or clicked.
//
// Two layers:
// - installActionLog() records every click, keystroke (once typing settles) and change
//   on every screen, named by what the visitor saw (button text, label, placeholder),
//   plus page errors. A new screen is covered without doing anything.
// - logEvent() is called by a screen for what an action *returned*: a search's result
//   count and the names that matched, a save's outcome.
//
// Fire and forget: a lost report never disturbs the page.

// A result list is logged by name, as many as fit in one log value (backend/events.js
// VALUE_LIMIT), so "was X in what I saw?" is answered from the log alone.
export const MAX_NAMES = 200;
const NAMES_BUDGET = 900;
const LABEL_LIMIT = 80;
const TYPING_SETTLE_MS = 800;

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
export function namesOf(items, max = MAX_NAMES, nameOf = (item) => item.name) {
  const names = [];
  let length = 0;
  for (const item of items.slice(0, max)) {
    const name = String(nameOf(item));
    if (names.length && length + name.length + 2 > NAMES_BUDGET) break;
    names.push(name);
    length += name.length + 2;
  }
  const rest = items.length - names.length;
  return rest > 0 ? `${names.join(', ')}, +${rest} more` : names.join(', ');
}

// The screen the visitor is on, from the URL: /exercises -> exercises. The root is the
// Activity screen (App.jsx's pathFromTab), as are its old /list and /history links.
export function currentView(pathname = window.location.pathname) {
  const first = (pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
  if (!first || first === 'list' || first === 'history') return 'activity';
  const view = first.replace(/[^a-z0-9-]/g, '-').replace(/^[^a-z]+/, '');
  return view.slice(0, 40) || 'activity';
}

const squash = (text) => (text || '').replace(/\s+/g, ' ').trim().slice(0, LABEL_LIMIT);
const textOf = (el) => el.innerText ?? el.textContent ?? '';
const firstLine = (text) => (text || '').split('\n').map((line) => line.trim()).find(Boolean) || '';

// What the visitor would call this control: its visible text, else its accessible name,
// else the icon it shows.
export function controlLabel(el) {
  const named = el.getAttribute('data-log') || el.getAttribute('aria-label') || el.getAttribute('title');
  if (named) return squash(named);
  if (el.matches('input, select, textarea')) {
    const own = el.getAttribute('placeholder') || el.getAttribute('name');
    if (own) return squash(own);
    const byFor = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    const wrapping = el.closest('label');
    const before = el.previousElementSibling?.tagName === 'LABEL' ? el.previousElementSibling : null;
    const label = byFor || wrapping || before;
    if (label) return squash(label.innerText);
    return el.type || el.tagName.toLowerCase();
  }
  const text = squash(textOf(el));
  if (text) return text;
  const icon = el.querySelector('svg[class*="lucide-"]');
  const iconName = icon && [...icon.classList].find((c) => c.startsWith('lucide-'));
  return iconName ? `icon:${iconName.slice('lucide-'.length)}` : el.tagName.toLowerCase();
}

const CLICKABLE = 'button, a, [role="button"], [role="tab"], [role="option"], summary, input[type="checkbox"], input[type="radio"]';

// What was clicked: a real control, else the outermost element showing a pointer cursor
// (the app draws some controls, such as the cycle dial, as SVG shapes with handlers).
function clickTarget(start) {
  if (!start || start.nodeType !== 1) return null;
  const control = start.closest(CLICKABLE);
  if (control) return control;
  let found = null;
  for (let n = start; n && n !== document.body; n = n.parentElement) {
    if (getComputedStyle(n).cursor !== 'pointer') break;
    found = n;
  }
  return found;
}

// Where a control sits, for one with no words of its own (a checkbox in an exercise
// row, a weight field in a card): the first line of text around it that isn't its label.
export function contextOf(el, label) {
  for (let n = el.parentElement, depth = 0; n && n !== document.body && depth < 6; n = n.parentElement, depth++) {
    const line = squash(firstLine(textOf(n)));
    if (line && line !== label) return line;
  }
  return '';
}
const TYPED = new Set(['text', 'search', 'number', 'email', 'url', 'tel', '']);

let installed = false;

export function installActionLog(target = document) {
  if (installed) return;
  installed = true;

  target.addEventListener('click', (event) => {
    const el = clickTarget(event.target);
    if (!el) return;
    const label = controlLabel(el);
    const fields = { target: label, kind: el.tagName.toLowerCase() };
    if (el.matches('input[type="checkbox"], input[type="radio"]')) {
      fields.checked = el.checked;
      fields.context = contextOf(el, label);
    }
    if (el.getAttribute('aria-pressed')) fields.pressed = el.getAttribute('aria-pressed');
    logEvent(currentView(), 'click', fields);
  }, true);

  // Typing is reported once it settles, one line per field, with what was typed.
  const pending = new Map();
  target.addEventListener('input', (event) => {
    const el = event.target;
    const typed = (el.tagName === 'INPUT' && TYPED.has(el.type)) || el.tagName === 'TEXTAREA';
    if (!typed) return;
    clearTimeout(pending.get(el));
    pending.set(el, setTimeout(() => {
      pending.delete(el);
      const label = controlLabel(el);
      logEvent(currentView(), 'type', { field: label, context: contextOf(el, label), value: el.value });
    }, TYPING_SETTLE_MS));
  }, true);

  // Pickers settle at once: selects, dates, times, sliders.
  target.addEventListener('change', (event) => {
    const el = event.target;
    if (!el.matches?.('select, input[type="date"], input[type="time"], input[type="datetime-local"], input[type="range"], input[type="color"]')) return;
    const value = el.tagName === 'SELECT' ? (el.selectedOptions[0]?.text ?? el.value) : el.value;
    const label = controlLabel(el);
    logEvent(currentView(), 'change', { field: label, context: contextOf(el, label), value });
  }, true);

  // A page that broke is the first thing "it didn't work" needs.
  window.addEventListener('error', (event) => {
    logEvent(currentView(), 'page-error', { error: String(event.message || event.error), source: `${event.filename || ''}:${event.lineno || ''}` });
  });
  window.addEventListener('unhandledrejection', (event) => {
    logEvent(currentView(), 'page-error', { error: String(event.reason?.message ?? event.reason) });
  });
}
