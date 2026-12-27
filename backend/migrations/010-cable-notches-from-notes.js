// Cable exercises added from the app had nowhere to save the cable machine's notches, so
// Nelson typed them as the notes ("7v/7h"). The app now has fields for them: move a note
// that is nothing but notches into the default variation's cable setting ("7V/7H").
//
// Notes that say anything more are left alone, and so is a setting already saved.
// Logged workouts are not touched. Re-runnable: a moved note no longer matches.

const ONLY_NOTCHES = /^\s*(\d+)\s*v\s*\/\s*(\d+)\s*h\s*$/i;

export default {
  version: 10,
  name: 'Cable notches move from notes to the cable setting',

  async up({ container }) {
    const { resources } = await container.items
      .query({
        query: 'SELECT * FROM c WHERE c.type = @type',
        parameters: [{ name: '@type', value: 'exercise' }],
      })
      .fetchAll();

    const moved = [];
    for (const exercise of resources) {
      const notches = ONLY_NOTCHES.exec(exercise.notes ?? '');
      const variations = exercise.variations ?? [];
      const target = variations.find((variation) => variation.default) ?? variations[0];
      if (!notches || !target || target.cableSetting) continue;

      await container.items.upsert({
        ...exercise,
        notes: '',
        variations: variations.map((variation) => (
          variation === target
            ? { ...variation, cableSetting: `${notches[1]}V/${notches[2]}H` }
            : variation
        )),
      });
      moved.push(exercise.name);
    }
    return { moved };
  },
};
