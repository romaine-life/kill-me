// What a visitor did in the app, as one log line each, so "it didn't work" can be
// answered from the log alone.
//
// Searching and filtering run entirely in the browser, so the request log only ever
// saw the list being fetched, never what was typed, which filters were on, or what came
// back. The frontend reports those actions here (src/api/events.js) and each becomes:
//
//   ... info ui view=exercises action=filter user=Nelson role=admin query=squat results=4 ...
//
// Anyone can view the app, so anyone can report. The shape is fixed and small: a view
// and action from a closed alphabet, at most MAX_FIELDS fields of plain values, outside
// text masked and capped, and a per-address budget so a script can't flood the log.

import express from 'express';
import { currentCaller } from './auth.js';
import { log, outside } from './log.js';

const NAME = /^[a-z][a-z0-9-]{0,39}$/;
// logline's own key rule, narrowed: lowercase, digits and underscores.
const FIELD = /^[a-z][a-z0-9_]{0,29}$/;
const RESERVED = new Set(['view', 'action', 'user', 'role']);
export const MAX_FIELDS = 12;
export const VALUE_LIMIT = 1000;
export const PER_MINUTE = 120;

// Plain values only; anything else is dropped rather than rejected, so a frontend
// that sends one odd field still gets the rest of its line logged.
function fieldValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const text = outside(value);
    return text.length > VALUE_LIMIT ? `${text.slice(0, VALUE_LIMIT)}...` : text;
  }
  return undefined;
}

export function createEventRoutes({ now = () => Date.now() } = {}) {
  const router = express.Router();
  // Map<address, {windowStart, count}>, reset each minute.
  const budget = new Map();

  const overBudget = (address) => {
    const t = now();
    const entry = budget.get(address);
    if (!entry || t - entry.windowStart >= 60_000) {
      if (budget.size > 1000) budget.clear();
      budget.set(address, { windowStart: t, count: 1 });
      return false;
    }
    entry.count += 1;
    return entry.count > PER_MINUTE;
  };

  router.post('/api/events', async (req, res) => {
    const { view, action, fields } = req.body || {};
    if (typeof view !== 'string' || !NAME.test(view) || typeof action !== 'string' || !NAME.test(action)) {
      return res.status(400).json({ error: 'view and action must be short lowercase names' });
    }
    if (overBudget(req.ip)) return res.status(429).end();

    const caller = await currentCaller(req);
    const logged = { view, action, user: caller ? outside(caller.name || caller.sub) : 'anonymous', role: caller?.role };

    if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
      for (const [key, value] of Object.entries(fields).slice(0, MAX_FIELDS)) {
        if (!FIELD.test(key) || RESERVED.has(key)) continue;
        const v = fieldValue(value);
        if (v !== undefined) logged[key] = v;
      }
    }

    log.info('ui', logged);
    res.status(204).end();
  });

  return router;
}
