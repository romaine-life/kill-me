import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import migration from '../../migrations/010-cable-notches-from-notes.js';
import fixes from '../../migrations/011-inverted-row-and-chest-press.js';
import { memoryContainer } from '../../migrations/memory-container.js';
import { ExerciseEditError, withExerciseEdits } from './exercise-edits.js';
import { createWorkoutRoutes } from './workouts.js';

const press = {
  id: 'exercise-pecs-mobility-chest-press',
  type: 'exercise',
  userId: 'shared',
  daySlug: 'pecs-mobility',
  name: 'Chest Press',
  equipment: 'Cable Machine',
  notes: '',
  variations: [{ name: 'Standard', default: true, targetWeight: 10, targetReps: '12-18', targetSets: 3 }],
};

test('a Single Arm variation with its own notches can be added', () => {
  const updated = withExerciseEdits(press, {
    variations: [
      { ...press.variations[0], default: false },
      { name: ' Single Arm ', default: true, targetWeight: '7', targetReps: '12', targetSets: '', cableSetting: '7V/6H' },
    ],
  });
  assert.deepEqual(updated.variations[1], {
    name: 'Single Arm', default: true, targetWeight: 7, targetReps: '12', targetSets: null, cableSetting: '7V/6H',
  });
  assert.equal(updated.name, 'Chest Press');
  assert.equal(press.variations.length, 1);
});

test('edits keep a two-load variation and its incline', () => {
  const variation = {
    name: 'Incline', default: true, targetReps: null, targetSets: 3, targetInclineDegrees: 30,
    weightFields: [{ key: 'dumbbell', label: 'Dumbbell', targetWeight: 20 }],
  };
  assert.deepEqual(withExerciseEdits(press, { variations: [variation] }).variations, [variation]);
});

test('bad edits are refused', () => {
  const [standard] = press.variations;
  for (const edits of [
    { name: ' ' },
    { variations: [] },
    { variations: [{ ...standard, name: '' }] },
    { variations: [{ ...standard, targetWeight: 'heavy' }] },
    { variations: [{ ...standard, default: false }] },
    { variations: [standard, { ...standard, default: false, name: 'standard' }] },
  ]) assert.throws(() => withExerciseEdits(press, edits), ExerciseEditError);
});

async function withApi(documents, run) {
  const memory = memoryContainer([
    { id: 'model', type: 'workout-model', active: true, version: 1, days: [{ slug: 'pecs-mobility', number: 11, name: 'Pecs' }] },
    ...documents,
  ]);
  const container = {
    items: {
      ...memory.container.items,
      create: async (doc) => { await memory.container.items.create(doc); return { resource: doc }; },
      upsert: async (doc) => { await memory.container.items.upsert(doc); return { resource: doc }; },
    },
    item: (id) => ({
      replace: async (doc) => { memory.store.set(id, structuredClone(doc)); return { resource: doc }; },
    }),
  };
  const pass = (req, res, next) => { req.user = { sub: 'nelson' }; next(); };
  const app = express();
  app.use(express.json());
  app.use(createWorkoutRoutes({ container, requireAuth: pass, requireAdmin: pass }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const call = async (method, path, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    });
    return { status: res.status, body: await res.json() };
  };
  try { await run(call); } finally { server.close(); }
}

const names = async (call, path) => (await call('GET', path)).body.exercises.map((e) => e.name);
const DAY = '/api/exercises/day/pecs-mobility';

test('a removed exercise leaves its day and comes back with its settings', () => withApi([press], async (call) => {
  assert.equal((await call('DELETE', `/api/exercises/${press.id}`)).status, 200);
  assert.deepEqual(await names(call, DAY), []);
  assert.deepEqual(await names(call, '/api/exercises'), []);
  assert.deepEqual(await names(call, '/api/exercises?includeRemoved=true'), ['Chest Press']);

  const { body } = await call('POST', `/api/exercises/${press.id}/restore`);
  assert.deepEqual(body.exercise, press);
  assert.deepEqual(await names(call, DAY), ['Chest Press']);
}));

test('adding never overwrites an exercise already on the day, even a renamed one', () => withApi([press], async (call) => {
  assert.equal((await call('POST', '/api/exercises', { daySlug: 'pecs-mobility', name: 'chest press' })).status, 409);

  await call('PUT', `/api/exercises/${press.id}`, { name: 'Standing Chest Press' });
  assert.equal((await call('POST', '/api/exercises', { daySlug: 'pecs-mobility', name: 'Chest Press' })).status, 201);
  assert.deepEqual((await names(call, DAY)).sort(), ['Chest Press', 'Standing Chest Press']);
}));

test('every note logged can be picked next time, the latest first', () => withApi([press], async (call) => {
  const logNote = async (notes) => (await call('POST', '/api/log-workout', {
    daySlug: 'pecs-mobility', mode: 'detailed', exercises: [{ name: 'Chest Press', notes }],
  })).body.workout;
  const saved = async () => (await call('GET', DAY)).body.exercises[0].savedNotes;

  await logNote('elbow in');
  const workout = await logNote(' slow lowering ');
  await logNote('');
  assert.deepEqual(await saved(), ['slow lowering', 'elbow in']);
  await logNote('elbow in');
  assert.deepEqual(await saved(), ['elbow in', 'slow lowering']);

  await call('PUT', `/api/logged-workouts/${workout.id}`, { exercises: [{ name: 'Chest Press', notes: 'wide stance' }] });
  assert.deepEqual(await saved(), ['wide stance', 'elbow in', 'slow lowering']);

  await call('PUT', `/api/exercises/${press.id}`, { savedNotes: ['elbow in'] });
  assert.deepEqual(await saved(), ['elbow in']);
}));

test('migration 11 fixes the two exercises, and leaves one edited since', async () => {
  const row = { ...press, id: 'exercise-compound-pulls-inverted-row', name: 'Inverted Row', notes: 'V bar 2nd to last, h bar 4' };
  const chess = { ...press, id: 'exercise-pecs-mobility-one-armed-standing-chess-press', name: 'One armed Standing chess press' };
  const memory = memoryContainer([row, chess]);
  assert.equal((await fixes.up(memory)).changed.length, 2);
  assert.equal(memory.store.get(row.id).variations[0].cableSetting, '2nd to last V/4H');
  assert.equal(memory.store.get(chess.id).name, 'Standing Chest Press');
  assert.equal(memory.store.get(chess.id).variations[0].name, 'Single Arm');
  assert.deepEqual(await fixes.up(memory), { changed: [] });

  const edited = memoryContainer([{ ...row, notes: 'mine' }, { ...chess, name: 'My press' }]);
  assert.deepEqual(await fixes.up(edited), { changed: [] });
});

test('migration 10 moves notes that are only notches, once', async () => {
  const words = { ...press, id: 'words', notes: 'V bar 2nd to last, h bar 4' };
  const memory = memoryContainer([{ ...press, notes: '7v/6h' }, words]);
  assert.deepEqual(await migration.up(memory), { moved: ['Chest Press'] });
  assert.equal(memory.store.get(press.id).variations[0].cableSetting, '7V/6H');
  assert.equal(memory.store.get(press.id).notes, '');
  assert.deepEqual(memory.store.get('words'), words);
  assert.deepEqual(await migration.up(memory), { moved: [] });
});
