// Bicep day becomes exactly the two curls actually done, each fully specified so the
// day needs no choices: a standing Bayesian curl on the cable machine and a dumbbell
// concentration curl. The standing dumbbell curl is dropped.
//
// Both replace the two multi-variation entries (Dumbbell Bicep Curl, Cable Bicep
// Curl), whose Bayesian and Concentration variations were the ones in use. A logged
// workout keeps the exercise and variation names it was logged with.
//
// The Bayesian curl's cable setting is 12V/2H and its working weight runs
// 10-13 lbs; the target holds the top of that range. The concentration curl starts
// at 15 lbs and drops each set.
//
// Re-runnable: deterministic ids and payloads, removals tolerate 404, and the day
// number is read from the active model rather than assumed.

const SHARED = 'shared';
const DAY_SLUG = 'bicep';

const exerciseId = (daySlug, name) =>
  `exercise-${daySlug}-${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

const REPLACED_EXERCISE_IDS = [
  exerciseId(DAY_SLUG, 'Dumbbell Bicep Curl'),
  exerciseId(DAY_SLUG, 'Cable Bicep Curl'),
];

const REPLACEMENTS = [
  {
    name: 'Standing Bayesian Curl',
    equipment: 'Cable Machine',
    location: 'Home',
    notes: 'Cable at 12V/2H. Working weight 10-13 lbs.',
    tags: ['isolation', 'curl', 'cable', 'biceps'],
    variations: [
      { name: 'Standard', targetWeight: 13, targetReps: 12, targetSets: 3, cableSetting: '12V/2H', default: true },
    ],
  },
  {
    name: 'Concentration Curl',
    equipment: 'Dumbbells',
    location: 'Home',
    notes: 'Start at 15 lbs and decrease the weight each set. Reps to failure.',
    tags: ['isolation', 'curl', 'dumbbell', 'biceps'],
    variations: [
      { name: 'Standard', targetWeight: 15, targetReps: 'Failure', targetSets: 3, default: true },
    ],
  },
];

const query = async (container, sql, parameters = []) => {
  const { resources } = await container.items.query({ query: sql, parameters }).fetchAll();
  return resources;
};

const remove = async (container, id) => {
  try {
    await container.item(id, SHARED).delete();
    return true;
  } catch (error) {
    if (error.code === 404) return false;
    throw error;
  }
};

export default {
  version: 9,
  name: 'Bicep day: Bayesian and concentration curls',

  async up({ container }) {
    const [model] = await query(
      container,
      'SELECT * FROM c WHERE c.type = @type AND c.active = true',
      [{ name: '@type', value: 'workout-model' }],
    );
    const day = model?.days?.find((entry) => entry.slug === DAY_SLUG);
    if (!day) {
      throw new Error(`Cannot place bicep exercises without a "${DAY_SLUG}" day in the active model`);
    }

    const existing = await query(
      container,
      'SELECT * FROM c WHERE c.type = @type',
      [{ name: '@type', value: 'exercise' }],
    );

    let created = 0;
    for (const replacement of REPLACEMENTS) {
      const id = exerciseId(DAY_SLUG, replacement.name);
      const current = existing.find((entry) => entry.id === id);

      await container.items.upsert({
        ...(current ?? {}),
        id,
        type: 'exercise',
        userId: SHARED,
        daySlug: DAY_SLUG,
        dayNumber: day.number,
        ...replacement,
        createdAt: current?.createdAt ?? new Date().toISOString(),
      });

      if (!current) created++;
    }

    let removed = 0;
    for (const id of REPLACED_EXERCISE_IDS) {
      if (await remove(container, id)) removed++;
    }

    return { dayNumber: day.number, created, removed };
  },
};
