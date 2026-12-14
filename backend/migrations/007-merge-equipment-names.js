// Equipment is now picked from a list of the names already in the library, so two
// spellings of one thing show up as two choices. Fold each into the name most
// exercises already use:
//
// - "Cable" (the two single-leg cable stretches) is the same machine other gym
//   exercises call "Cable Machine"; where it is stays on each exercise's location.
// - "Dumbbell" (the one-dumbbell Katana extension) joins "Dumbbells": the field
//   names the equipment, not how many.
//
// Only exercise definitions change. Logged workouts never stored equipment.
//
// Re-runnable: it rewrites only exercises still holding an old name, so a second
// run finds nothing to do.

const RENAMES = {
  Cable: 'Cable Machine',
  Dumbbell: 'Dumbbells',
};

export default {
  version: 7,
  name: 'Merge equipment name variants',

  async up({ container }) {
    const { resources } = await container.items
      .query({
        query: 'SELECT * FROM c WHERE c.type = @type',
        parameters: [{ name: '@type', value: 'exercise' }],
      })
      .fetchAll();

    const renamed = [];
    for (const exercise of resources) {
      const equipment = Object.hasOwn(RENAMES, exercise.equipment) ? RENAMES[exercise.equipment] : null;
      if (!equipment) continue;
      await container.items.upsert({ ...exercise, equipment });
      renamed.push(`${exercise.name}: ${exercise.equipment} -> ${equipment}`);
    }

    return { renamed: renamed.length, exercises: renamed };
  },
};
