// Massage sessions — recovery work that sits on the Activity page beside
// workouts and cardio, and that soreness can name as its cause.
//
// A soreness record's source keeps its `sourceWorkout*` field names whatever
// its kind: `sourceKind: 'massage'` says the id and date belong to a massage,
// and the cycle-day fields are null. Records with a source but no kind predate
// massages and are workouts. The helpers below read either kind, from a soreness
// record or from a recovery track (which copies the same fields).

import { CARDIO_CONFIG } from './cardioConfig.js';
import { DAY_DESIGN, SORENESS_TIER_COLORS, dayColor, pad2 } from './dayDesign.js';
import { getDayInfo } from './dayConfig.js';

export const MASSAGE_COLOR = '#d9b99b';

// Offered as suggestions; the field takes any text.
export const MASSAGE_STYLES = [
  'Deep tissue',
  'Sports',
  'Swedish',
  'Trigger point',
  'Myofascial release',
  'Thai',
];

export const massageName = (session) =>
  session?.style ? `${session.style} massage` : 'Massage';

export const isMassageSource = (record) => record?.sourceKind === 'massage';

// The colour a soreness record or track takes from its source.
export const sourceColor = (record) =>
  isMassageSource(record) ? MASSAGE_COLOR : dayColor(record?.sourceWorkoutDaySlug);

// The short tag beside a source: the day number, or MSG for a massage.
export const sourceTag = (record) =>
  isMassageSource(record) ? 'MSG' : `D${pad2(record?.sourceWorkoutDay)}`;

// The source's name, without its date.
export const sourceName = (record) => {
  if (isMassageSource(record)) return 'Massage';
  return getDayInfo(record?.sourceWorkoutDaySlug)?.name || `Day ${record?.sourceWorkoutDay}`;
};

// Colours are semantic data (cardioConfig.js says why): a massage must not
// borrow a day's, a soreness tier's or a cardio activity's colour.
const taken = [
  ...Object.values(DAY_DESIGN).map(({ color }) => color),
  ...Object.values(SORENESS_TIER_COLORS),
  ...Object.values(CARDIO_CONFIG).map(({ color }) => color),
].map((color) => color.toLowerCase());
if (taken.includes(MASSAGE_COLOR.toLowerCase())) {
  throw new Error('Massage palette collision: MASSAGE_COLOR reuses another activity or soreness color.');
}
