import assert from 'node:assert/strict';
import test from 'node:test';
import { findFollowUp, nextDate, pendingFollowUps } from './sorenessFollowUp.js';

const entry = (id, date, sourceWorkoutId, ...groups) => ({
  id, date, sourceWorkoutId, muscles: groups.map((group) => ({ group, muscle: null, level: 5 })),
});

test('the next day crosses months, years and clock changes', () => {
  assert.equal(nextDate('2026-12-14'), '2026-12-15');
  assert.equal(nextDate('2026-12-31'), '2027-01-01');
  assert.equal(nextDate('2026-03-08'), '2026-03-09');
  assert.equal(nextDate('2026-11-01'), '2026-11-02');
});

test('a follow-up is the same workout and muscles one day later', () => {
  const first = entry('a', '2026-12-14', 'pulls', 'Triceps', 'Biceps');
  const same = entry('b', '2026-12-15', 'pulls', 'Biceps', 'Triceps');
  assert.equal(findFollowUp(first, [first, same]), same);
  assert.equal(findFollowUp(first, [first, entry('c', '2026-12-16', 'pulls', 'Triceps', 'Biceps')]), null);
  assert.equal(findFollowUp(first, [first, entry('d', '2026-12-15', 'knee', 'Triceps', 'Biceps')]), null);
  assert.equal(findFollowUp(first, [first, entry('e', '2026-12-15', 'pulls')]), null);
});

test('pending records start with the chosen one and leave out those carried on', () => {
  const whole = entry('a', '2026-12-14', 'pulls');
  const knee = entry('b', '2026-12-14', 'knee', 'Hamstrings');
  const arms = entry('c', '2026-12-14', 'pulls', 'Biceps');
  const kneeNext = entry('d', '2026-12-15', 'knee', 'Hamstrings');
  assert.deepEqual(pendingFollowUps(arms, [whole, knee, arms, kneeNext]), [arms, whole]);
});
