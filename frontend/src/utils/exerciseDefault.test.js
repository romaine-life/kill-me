import test from 'node:test';
import assert from 'node:assert/strict';
import { isAlreadyDefault } from './exerciseDefault.js';

const curl = {
  id: 'exercise-bicep-curl',
  variations: [
    { name: 'Standard', default: true, targetWeight: 30, targetReps: '10', targetSets: 3 },
    { name: 'Hammer', default: false, targetWeight: 25, targetReps: '12', targetSets: 3 },
  ],
};
// A row as the log form prefills it: sets blank, falling back to the target.
const prefilled = { variation: 'Standard', weight: 30, reps: '10', sets: '', targetSets: 3 };

test('the prefilled default row is already the default', () => {
  assert.equal(isAlreadyDefault(curl, prefilled), true);
  assert.equal(isAlreadyDefault(curl, { ...prefilled, weight: '30', sets: '3' }), true);
});

test('a changed value or another variation is not the default', () => {
  assert.equal(isAlreadyDefault(curl, { ...prefilled, weight: '35' }), false);
  assert.equal(isAlreadyDefault(curl, { ...prefilled, reps: '8' }), false);
  assert.equal(isAlreadyDefault(curl, { ...prefilled, sets: '4' }), false);
  assert.equal(isAlreadyDefault(curl, { ...prefilled, weight: '' }), false);
  assert.equal(
    isAlreadyDefault(curl, { variation: 'Hammer', weight: 25, reps: '12', sets: '', targetSets: 3 }),
    false,
  );
});

test('multi-load and optional fields are compared too', () => {
  const press = {
    variations: [{
      name: 'Standard',
      default: true,
      weightFields: [{ key: 'dumbbell', label: 'Dumbbell', targetWeight: 20 }, { key: 'cable', label: 'Cable', targetWeight: null }],
      targetInclineDegrees: 30,
      targetReps: null,
      targetSets: null,
      cableSetting: '',
    }],
  };
  const row = {
    variation: 'Standard',
    weights: [{ key: 'dumbbell', value: 20 }, { key: 'cable', value: '' }],
    inclineDegrees: 30,
    reps: '',
    sets: '',
    targetSets: '',
    cableSetting: '',
  };
  assert.equal(isAlreadyDefault(press, row), true);
  assert.equal(isAlreadyDefault(press, { ...row, weights: [{ key: 'dumbbell', value: 20 }, { key: 'cable', value: 15 }] }), false);
  assert.equal(isAlreadyDefault(press, { ...row, inclineDegrees: 45 }), false);
  assert.equal(isAlreadyDefault(press, { ...row, cableSetting: '5' }), false);
});

test('an unknown exercise is never treated as the default', () => {
  assert.equal(isAlreadyDefault(undefined, prefilled), false);
});
