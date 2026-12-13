import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { parse } from '@ordos/logline';
import { createEventRoutes, MAX_FIELDS, PER_MINUTE, VALUE_LIMIT } from './events.js';

async function captured(fn) {
  const lines = [];
  const write = process.stdout.write;
  process.stdout.write = (chunk, ...rest) => {
    const text = String(chunk);
    if (/^\d{4}-\d\d-\d\dT/.test(text)) { lines.push(text); return true; }
    return write.call(process.stdout, chunk, ...rest);
  };
  try { await fn(); } finally { process.stdout.write = write; }
  return lines.join('').split('\n').filter(Boolean).map((line) => {
    const entry = parse(line);
    return { ...entry, fields: Object.fromEntries(entry.fields) };
  });
}

async function withServer(routes, fn) {
  const app = express();
  app.use(express.json());
  app.use(routes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const post = (body) => fetch(`${base}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return await fn(post);
  } finally { await new Promise((resolve) => server.close(resolve)); }
}

test('an action becomes one ui line with its fields', async () => {
  let status;
  const entries = await captured(() => withServer(createEventRoutes(), async (post) => {
    status = (await post({
      view: 'exercises',
      action: 'filter',
      fields: { query: 'bodyweight squat', results: 1, matches: 'Bodyweight Squat', tag_filter: false },
    })).status;
  }));
  assert.equal(status, 204);
  const [ui] = entries.filter((e) => e.message === 'ui');
  assert.equal(ui.level, 'info');
  assert.deepEqual(ui.fields, {
    view: 'exercises',
    action: 'filter',
    user: 'anonymous',
    query: 'bodyweight squat',
    results: '1',
    matches: 'Bodyweight Squat',
    tag_filter: 'false',
  });
});

test('a bad name is refused; odd, reserved and surplus fields are dropped; text is masked and capped', async () => {
  const statuses = [];
  const entries = await captured(() => withServer(createEventRoutes(), async (post) => {
    statuses.push((await post({ view: 'Exercises; drop', action: 'filter' })).status);
    statuses.push((await post({ view: 'exercises' })).status);
    const fields = { user: 'someone-else', nested: { a: 1 }, 'bad key': 'x', secret: 'password=hunter2', long: 'y'.repeat(VALUE_LIMIT + 50) };
    for (let i = 0; i < MAX_FIELDS + 5; i++) fields[`extra${i}`] = i;
    statuses.push((await post({ view: 'exercises', action: 'filter', fields })).status);
  }));
  assert.deepEqual(statuses, [400, 400, 204]);
  const lines = entries.filter((e) => e.message === 'ui');
  assert.equal(lines.length, 1);
  const { fields } = lines[0];
  assert.equal(fields.user, 'anonymous');
  assert.equal(fields.nested, undefined);
  assert.equal(fields['bad key'], undefined);
  assert.equal(fields.secret, 'password=***');
  assert.equal(fields.long.length, VALUE_LIMIT + 3);
  assert.ok(Object.keys(fields).length <= MAX_FIELDS + 3);
});

test('one address past its per-minute budget gets 429 until the minute turns', async () => {
  let t = 0;
  const statuses = [];
  await captured(() => withServer(createEventRoutes({ now: () => t }), async (post) => {
    for (let i = 0; i < PER_MINUTE + 1; i++) statuses.push((await post({ view: 'exercises', action: 'filter' })).status);
    t = 60_000;
    statuses.push((await post({ view: 'exercises', action: 'filter' })).status);
  }));
  assert.equal(statuses.filter((s) => s === 204).length, PER_MINUTE + 1);
  assert.equal(statuses[PER_MINUTE], 429);
});
