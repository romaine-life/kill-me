import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { errorText, log } from '../../log.js';

/**
 * Massage session routes.
 *
 * A massage is recovery work, not training, so it is its own record rather than
 * a cardio activity. It sits on the Activity page beside workouts and cardio,
 * and soreness can name one as its cause the same way it names a workout
 * (soreness `sourceKind: 'massage'`).
 *
 * `areas` are MUSCLE_TAXONOMY group names. They are what the soreness muscle
 * picker narrows to when soreness is logged against this massage.
 *
 * Public:
 *   GET    /api/massage-sessions
 *
 * Admin:
 *   POST   /api/massage-sessions
 *   PUT    /api/massage-sessions/:id
 *   DELETE /api/massage-sessions/:id
 */

const TIME_RE = /^\d{2}:\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseMassageBody(body = {}) {
  const { date, time = null, durationMinutes = null, style = '', areas = [], notes = '' } = body;

  if (!date || !DATE_RE.test(date)) return { error: 'Missing or invalid field: date (YYYY-MM-DD)' };
  if (time && !TIME_RE.test(time)) return { error: 'time must be HH:MM' };

  let duration = null;
  if (durationMinutes !== null && durationMinutes !== '') {
    duration = Number(durationMinutes);
    if (!Number.isFinite(duration) || duration <= 0) {
      return { error: 'durationMinutes must be a positive number' };
    }
  }

  if (!Array.isArray(areas) || areas.some((area) => typeof area !== 'string' || !area.trim())) {
    return { error: 'areas must be an array of muscle group names' };
  }

  return {
    value: {
      date,
      time: time || null,
      durationMinutes: duration,
      style: typeof style === 'string' ? style.trim() : '',
      areas: [...new Set(areas.map((area) => area.trim()))],
      notes: typeof notes === 'string' ? notes : '',
    },
  };
}

export function createMassageRoutes({ container, requireAuth, requireAdmin }) {
  const router = Router();

  router.get('/api/massage-sessions', async (req, res) => {
    try {
      const { resources: sessions } = await container.items.query({
        query: 'SELECT * FROM c WHERE c.type = @type ORDER BY c.date DESC',
        parameters: [{ name: '@type', value: 'massage-session' }],
      }).fetchAll();
      res.json({ sessions });
    } catch (error) {
      log.error('fetching massage sessions failed', { error: errorText(error) });
      res.status(500).json({ error: 'Failed to fetch massage sessions', message: error.message });
    }
  });

  router.post('/api/massage-sessions', requireAuth, requireAdmin, async (req, res) => {
    try {
      const userId = req.user.sub;
      const parsed = parseMassageBody(req.body);
      if (parsed.error) return res.status(400).json({ error: parsed.error });

      const now = new Date().toISOString();
      const doc = {
        id: `massage-${parsed.value.date}-${randomUUID()}`,
        type: 'massage-session',
        userId,
        ...parsed.value,
        createdAt: now,
        updatedAt: now,
      };

      const { resource } = await container.items.create(doc);
      res.status(201).json({ session: resource });
    } catch (error) {
      log.error('logging massage session failed', { error: errorText(error) });
      res.status(500).json({ error: 'Failed to log massage session', message: error.message });
    }
  });

  router.put('/api/massage-sessions/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const userId = req.user.sub;
      const { id } = req.params;
      const parsed = parseMassageBody(req.body);
      if (parsed.error) return res.status(400).json({ error: parsed.error });

      const { resource: existing } = await container.item(id, userId).read();
      if (!existing || existing.type !== 'massage-session') {
        return res.status(404).json({ error: 'Massage session not found' });
      }

      const doc = {
        ...existing,
        ...parsed.value,
        id,
        type: 'massage-session',
        userId,
        updatedAt: new Date().toISOString(),
      };
      const { resource } = await container.item(id, userId).replace(doc);
      res.json({ session: resource });
    } catch (error) {
      if (error.code === 404) return res.status(404).json({ error: 'Massage session not found' });
      log.error('updating massage session failed', { error: errorText(error) });
      res.status(500).json({ error: 'Failed to update massage session', message: error.message });
    }
  });

  // Soreness that names this massage keeps its link fields, as soreness from a
  // deleted workout does; it simply no longer resolves to a record.
  router.delete('/api/massage-sessions/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const userId = req.user.sub;
      const { id } = req.params;
      const { resource: existing } = await container.item(id, userId).read();
      if (!existing || existing.type !== 'massage-session') {
        return res.status(404).json({ error: 'Massage session not found' });
      }
      await container.item(id, userId).delete();
      res.status(204).send();
    } catch (error) {
      if (error.code === 404) return res.status(404).json({ error: 'Massage session not found' });
      log.error('deleting massage session failed', { error: errorText(error) });
      res.status(500).json({ error: 'Failed to delete massage session', message: error.message });
    }
  });

  return router;
}
