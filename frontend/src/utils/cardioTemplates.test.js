import test from 'node:test';
import assert from 'node:assert/strict';
import { isWalkAtDefault } from './cardioTemplates.js';

const walk = { steady: true, intervals: [{ type: 'walk', speedMph: 3.2, durationMinutes: 30 }] };

test('the stored pace and duration are already the walk default', () => {
  assert.equal(isWalkAtDefault(walk, '3.2', '30'), true);
  assert.equal(isWalkAtDefault(walk, 3.2, 30), true);
});

test('a changed or missing value is not the default', () => {
  assert.equal(isWalkAtDefault(walk, '3.5', '30'), false);
  assert.equal(isWalkAtDefault(walk, '3.2', '45'), false);
  assert.equal(isWalkAtDefault(walk, '', '30'), false);
  assert.equal(isWalkAtDefault(walk, '3.2', ''), false);
  assert.equal(isWalkAtDefault(undefined, '3.2', '30'), false);
  assert.equal(isWalkAtDefault({ intervals: [] }, '3.2', '30'), false);
});
