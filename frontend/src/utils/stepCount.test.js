import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepCount, countOrTarget } from './stepCount.js';

test('a blank count records the target', () => {
  assert.equal(countOrTarget('', 10), 10);
  assert.equal(countOrTarget(undefined, 10), 10);
  assert.equal(countOrTarget('', undefined), '');
});

test('an entered count, zero included, wins over the target', () => {
  assert.equal(countOrTarget(4, 10), 4);
  assert.equal(countOrTarget(0, 10), 0);
  assert.equal(countOrTarget('7', 10), '7');
});

test('steps a number up and down', () => {
  assert.equal(stepCount(3, 1), 4);
  assert.equal(stepCount(3, -1), 2);
});

test('steps a typed string', () => {
  assert.equal(stepCount('12', 1), 13);
});

test('treats an empty or non-numeric field as zero', () => {
  assert.equal(stepCount('', 1), 1);
  assert.equal(stepCount(null, 1), 1);
  assert.equal(stepCount('abc', 1), 1);
});

test('never goes below zero', () => {
  assert.equal(stepCount(0, -1), 0);
  assert.equal(stepCount('', -1), 0);
});
