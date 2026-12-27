// Two exercises Nelson added from the app before it could hold what they needed.
//
// Inverted Row: its notes are its cable notches ("V bar 2nd to last, h bar 4"), so they
// move to the cable setting, his words kept. "One armed Standing chess press": one-arm
// work is a variation, so it becomes Standing Chest Press, Single Arm.
//
// Each is changed only while it still reads as he first typed it, so an edit made in the
// app wins and a retry does nothing. Workouts already logged keep the old name.

const INVERTED_ROW = 'exercise-compound-pulls-inverted-row';
const CHEST_PRESS = 'exercise-pecs-mobility-one-armed-standing-chess-press';

export default {
  version: 11,
  name: 'Inverted Row notches, Standing Chest Press one-armed',

  async up({ container }) {
    const { resources } = await container.items
      .query({
        query: 'SELECT * FROM c WHERE c.type = @type',
        parameters: [{ name: '@type', value: 'exercise' }],
      })
      .fetchAll();
    const changed = [];

    const row = resources.find((exercise) => exercise.id === INVERTED_ROW);
    if (row?.notes === 'V bar 2nd to last, h bar 4' && row.variations.every((v) => !v.cableSetting)) {
      await container.items.upsert({
        ...row,
        notes: '',
        variations: row.variations.map((v) => (v.default ? { ...v, cableSetting: '2nd to last V/4H' } : v)),
      });
      changed.push(row.name);
    }

    const press = resources.find((exercise) => exercise.id === CHEST_PRESS);
    if (press?.name === 'One armed Standing chess press') {
      await container.items.upsert({
        ...press,
        name: 'Standing Chest Press',
        variations: press.variations.map((v) => (v.name === 'Standard' ? { ...v, name: 'Single Arm' } : v)),
      });
      changed.push(press.name);
    }
    return { changed };
  },
};
