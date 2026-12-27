import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCableSetting, parseCableSetting, usesCable } from './cableSetting.js';

test('notches round-trip through the saved text', () => {
  assert.deepEqual(parseCableSetting('12V/2H'), { vertical: '12', horizontal: '2' });
  assert.deepEqual(parseCableSetting('7v / 6h'), { vertical: '7', horizontal: '6' });
  assert.equal(formatCableSetting({ vertical: '12', horizontal: '2' }), '12V/2H');
});

test('one notch alone, or none, is allowed', () => {
  assert.equal(formatCableSetting({ vertical: '12', horizontal: '' }), '12V');
  assert.equal(formatCableSetting({ vertical: '', horizontal: '2' }), '2H');
  assert.equal(formatCableSetting({ vertical: '', horizontal: '' }), '');
  assert.deepEqual(parseCableSetting('2H'), { vertical: '', horizontal: '2' });
  assert.deepEqual(parseCableSetting(undefined), { vertical: '', horizontal: '' });
});

test('a notch can be words', () => {
  const words = { vertical: '2nd to last', horizontal: '4' };
  assert.equal(formatCableSetting(words), '2nd to last V/4H');
  assert.deepEqual(parseCableSetting('2nd to last V/4H'), words);
});

test('any equipment with a cable has notches', () => {
  assert.ok(usesCable('Cable Machine'));
  assert.ok(usesCable('Dumbbells + Cable Machine'));
  assert.ok(!usesCable('Dumbbells'));
  assert.ok(!usesCable(null));
});
