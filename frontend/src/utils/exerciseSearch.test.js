import test from 'node:test';
import assert from 'node:assert/strict';
import { searchMatch } from './exerciseSearch.js';

const squat = { name: 'Bodyweight Squat', equipment: '', tags: [] };
const dips = { name: 'Dips', equipment: 'Dip Machine', tags: ['compound', 'bodyweight'], notes: 'Assisted at -90 lbs' };

test('a search says which field matched, and null when none does', () => {
  assert.equal(searchMatch(squat, 'body'), 'name');
  assert.equal(searchMatch(dips, 'BODY'), 'tag: bodyweight');
  assert.equal(searchMatch(dips, 'machine'), 'equipment: Dip Machine');
  assert.equal(searchMatch(dips, 'assisted'), 'notes');
  assert.equal(searchMatch(dips, 'squat'), null);
  assert.equal(searchMatch(dips, '  '), '');
});
