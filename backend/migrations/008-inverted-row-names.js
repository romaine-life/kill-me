// The Inverted Row was added from the app on 2026-12-13, minutes before equipment
// became a picker, so its equipment was typed as "Cable machine" and its name in
// lower case. Bring both in line with the rest of the library: "Cable Machine" is
// the name migration 007 settled on, and exercise names are title case.
//
// The document id (derived from the name when it was created) does not change, and
// neither does the workout logged that day: a logged workout is a faithful record.
//
// Re-runnable: it writes only when a field still differs, and does nothing if the
// exercise has since been deleted.

const ID = 'exercise-compound-pulls-inverted-row';
const FIXES = { name: 'Inverted Row', equipment: 'Cable Machine' };

export default {
  version: 8,
  name: 'Inverted Row name and equipment',

  async up({ container }) {
    const { resources } = await container.items
      .query({
        query: 'SELECT * FROM c WHERE c.type = @type AND c.id = @id',
        parameters: [
          { name: '@type', value: 'exercise' },
          { name: '@id', value: ID },
        ],
      })
      .fetchAll();

    const [exercise] = resources;
    if (!exercise) return { updated: false, reason: 'not found' };

    const changed = Object.keys(FIXES).filter((key) => exercise[key] !== FIXES[key]);
    if (changed.length === 0) return { updated: false };

    await container.items.upsert({ ...exercise, ...FIXES });
    return { updated: true, changed };
  },
};
