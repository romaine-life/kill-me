import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMassageBody } from './massage.js';
import { parseSorenessBody } from './soreness.js';

test('a massage needs only a date', () => {
  const { value, error } = parseMassageBody({ date: '2026-12-19' });
  assert.equal(error, undefined);
  assert.deepEqual(value, {
    date: '2026-12-19',
    time: null,
    durationMinutes: null,
    style: '',
    areas: [],
    notes: '',
  });
});

test('a massage keeps its duration, style and de-duplicated areas', () => {
  const { value } = parseMassageBody({
    date: '2026-12-19',
    time: '14:30',
    durationMinutes: '60',
    style: ' Deep tissue ',
    areas: ['Lats & Back', 'Glutes', 'Lats & Back'],
    notes: 'Focused on the upper back',
  });
  assert.equal(value.durationMinutes, 60);
  assert.equal(value.style, 'Deep tissue');
  assert.deepEqual(value.areas, ['Lats & Back', 'Glutes']);
});

test('a massage rejects bad input', () => {
  assert.ok(parseMassageBody({}).error);
  assert.ok(parseMassageBody({ date: '12/19/2026' }).error);
  assert.ok(parseMassageBody({ date: '2026-12-19', time: '2pm' }).error);
  assert.ok(parseMassageBody({ date: '2026-12-19', durationMinutes: -5 }).error);
  assert.ok(parseMassageBody({ date: '2026-12-19', areas: 'Glutes' }).error);
});

const soreness = {
  date: '2026-12-20',
  level: 5,
  muscles: [{ group: 'Lats & Back' }],
};

test('soreness from a massage records its kind and no cycle day', () => {
  const { value, error } = parseSorenessBody({
    ...soreness,
    sourceKind: 'massage',
    sourceWorkoutId: 'massage-2026-12-19-abc',
    sourceWorkoutDaySlug: 'back',
    sourceWorkoutDay: 9,
    sourceWorkoutDate: '2026-12-19',
  });
  assert.equal(error, undefined);
  assert.equal(value.sourceKind, 'massage');
  assert.equal(value.sourceWorkoutId, 'massage-2026-12-19-abc');
  assert.equal(value.sourceWorkoutDaySlug, null);
  assert.equal(value.sourceWorkoutDay, null);
  assert.equal(value.sourceWorkoutDate, '2026-12-19');
});

test('soreness with a source but no kind is from a workout, and without a source has no kind', () => {
  const fromWorkout = parseSorenessBody({
    ...soreness,
    sourceWorkoutId: 'workout-1',
    sourceWorkoutDaySlug: 'back',
    sourceWorkoutDay: 9,
    sourceWorkoutDate: '2026-12-19',
  });
  assert.equal(fromWorkout.value.sourceKind, 'workout');
  assert.equal(fromWorkout.value.sourceWorkoutDaySlug, 'back');

  const unattributed = parseSorenessBody({ ...soreness, sourceKind: 'massage' });
  assert.equal(unattributed.value.sourceKind, null);
});

test('soreness rejects an unknown source kind', () => {
  assert.ok(parseSorenessBody({ ...soreness, sourceKind: 'sauna', sourceWorkoutId: 'x', sourceWorkoutDate: '2026-12-19' }).error);
});
