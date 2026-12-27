/**
 * Editing an exercise definition from the app: its name, notes and variations.
 * Logged workouts are separate documents and never change with it.
 */
export class ExerciseEditError extends Error {}

const blank = (value) => value === null || value === undefined || value === '';

function number(value, label) {
  if (blank(value)) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new ExerciseEditError(`${label} must be a number or blank`);
  return parsed;
}

function text(value, label) {
  if (typeof value !== 'string') throw new ExerciseEditError(`${label} must be text`);
  return value.trim();
}

const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** The exercise on this day that already has this name, other than the one given. */
export function findNameOnDay(dayExercises, name, exceptId = null) {
  return dayExercises.find(
    (entry) => !entry.removedAt && entry.id !== exceptId && sameName(entry.name, name),
  ) ?? null;
}

function editedVariation(input) {
  if (!input || typeof input !== 'object') throw new ExerciseEditError('each variation must be an object');
  const name = text(input.name, 'variation name');
  if (!name) throw new ExerciseEditError('every variation needs a name');

  const variation = {
    name,
    default: input.default === true,
    targetReps: blank(input.targetReps) ? null : String(input.targetReps).trim(),
    targetSets: number(input.targetSets, `${name} sets`),
  };

  // Several loads (dumbbell + cable) replace the single weight.
  if (Array.isArray(input.weightFields) && input.weightFields.length > 0) {
    variation.weightFields = input.weightFields.map((field) => ({
      key: text(field?.key, 'weight key'),
      label: text(field?.label, 'weight label'),
      targetWeight: number(field.targetWeight, `${name} ${field.label} weight`),
    }));
  } else {
    variation.targetWeight = number(input.targetWeight, `${name} weight`);
  }
  if (!blank(input.targetInclineDegrees)) {
    variation.targetInclineDegrees = number(input.targetInclineDegrees, `${name} incline`);
  }
  if (!blank(input.cableSetting)) {
    variation.cableSetting = text(input.cableSetting, `${name} cable setting`);
  }
  return variation;
}

/** A copy of the exercise with the given fields replaced; fields left out stay as they are. */
export function withExerciseEdits(exercise, { name, notes, savedNotes, variations } = {}) {
  const updated = { ...exercise };

  if (name !== undefined) {
    updated.name = text(name, 'name');
    if (!updated.name) throw new ExerciseEditError('name is required');
  }
  if (notes !== undefined) updated.notes = text(notes, 'notes');
  if (savedNotes !== undefined) {
    if (!Array.isArray(savedNotes)) throw new ExerciseEditError('savedNotes must be a list');
    updated.savedNotes = savedNotes.map((note) => text(note, 'a saved note')).filter(Boolean);
  }

  if (variations !== undefined) {
    if (!Array.isArray(variations) || variations.length === 0) {
      throw new ExerciseEditError('an exercise needs at least one variation');
    }
    updated.variations = variations.map(editedVariation);
    const names = new Set(updated.variations.map((variation) => variation.name.toLowerCase()));
    if (names.size !== updated.variations.length) {
      throw new ExerciseEditError('two variations have the same name');
    }
    if (updated.variations.filter((variation) => variation.default).length !== 1) {
      throw new ExerciseEditError('exactly one variation must be the default');
    }
  }

  updated.updatedAt = new Date().toISOString();
  return updated;
}
