import { countOrTarget } from './stepCount.js';

// The variation an exercise prefills with: the one marked default, else the
// first. Old documents with flat targets read as a single Standard variation.
export function getDefaultVariation(exercise) {
  const variations = exercise.variations;
  if (!variations || !Array.isArray(variations) || variations.length === 0) {
    return {
      name: 'Standard',
      targetWeight: exercise.targetWeight,
      targetReps: exercise.targetReps,
      targetSets: exercise.targetSets,
    };
  }
  return variations.find((variation) => variation.default) || variations[0];
}

const blank = (value) => value === null || value === undefined || value === '';
const sameNumber = (entered, stored) =>
  blank(entered) ? blank(stored) : !blank(stored) && Number(entered) === Number(stored);
const sameText = (entered, stored) =>
  blank(entered) ? blank(stored) : !blank(stored) && String(entered) === String(stored);

/**
 * Whether ticking "This is the new default" for this log row would change
 * nothing: the row's variation is already the default and every value it would
 * write (see backend exercise-defaults.js) equals what is stored. The checkbox
 * is greyed out then, since promoting it would be a no-op.
 */
export function isAlreadyDefault(definition, row) {
  if (!definition) return false;
  const current = getDefaultVariation(definition);
  if (current.name !== row.variation) return false;

  const weightFields = current.weightFields || [];
  if (weightFields.length > 0) {
    const entered = new Map((row.weights || []).map((entry) => [entry.key, entry.value]));
    if (weightFields.some((field) => entered.has(field.key) && !sameNumber(entered.get(field.key), field.targetWeight))) {
      return false;
    }
  } else if (!sameNumber(row.weight, current.targetWeight)) {
    return false;
  }

  if (Object.hasOwn(current, 'targetInclineDegrees') && !sameNumber(row.inclineDegrees, current.targetInclineDegrees)) {
    return false;
  }
  if (!sameText(row.reps, current.targetReps)) return false;
  if (!sameNumber(countOrTarget(row.sets, row.targetSets), current.targetSets)) return false;
  if (Object.hasOwn(current, 'cableSetting') && !sameText(row.cableSetting, current.cableSetting)) {
    return false;
  }
  return true;
}
