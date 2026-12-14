import test from 'node:test';
import assert from 'node:assert/strict';
import { currentView, namesOf } from './events.js';

test('the view is the first path segment, as a log-safe name', () => {
  assert.equal(currentView('/'), 'activity');
  assert.equal(currentView('/list'), 'activity');
  assert.equal(currentView('/exercises'), 'exercises');
  assert.equal(currentView('/soreness/2026-12-13'), 'soreness');
  assert.equal(currentView('/Weird_Path!'), 'weird-path-');
  assert.equal(currentView('/123'), 'activity');
});

test('names of a result list are all logged while they fit, then counted', () => {
  const items = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) => ({ name }));
  assert.equal(namesOf(items), 'A, B, C, D, E, F, G');
  assert.equal(namesOf(items, 5), 'A, B, C, D, E, +2 more');
  assert.equal(namesOf([{ g: 'Quads' }], 5, (r) => r.g), 'Quads');
  assert.equal(namesOf([]), '');
  const long = Array.from({ length: 100 }, (_, i) => ({ name: `Exercise number ${i}` }));
  const logged = namesOf(long);
  assert.ok(logged.length <= 1000, logged.length);
  assert.match(logged, /^Exercise number 0, .*, \+\d+ more$/);
});
