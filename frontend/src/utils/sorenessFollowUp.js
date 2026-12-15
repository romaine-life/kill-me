// Carrying a logged soreness on to the next day.
//
// Soreness is logged once a day as it fades, so from any record the natural next
// step is the same soreness a day later. These helpers say which day that is and
// which of a day's records have not been carried on yet.

import { dateToLocal } from './dateUtils.js';

// The day after a YYYY-MM-DD date. Parsed at noon so DST can't shift it.
export function nextDate(date) {
  const day = new Date(`${date}T12:00:00`);
  day.setDate(day.getDate() + 1);
  return dateToLocal(day);
}

// Two records are the same soreness when they name the same originating workout
// and the same muscles. The workout alone is not enough: one workout can have
// several records on a day, each for different muscles.
function sorenessKey(entry) {
  const muscles = (entry.muscles || []).map((m) => `${m.group}/${m.muscle || ''}`).sort();
  return JSON.stringify([entry.sourceWorkoutId || null, muscles]);
}

// The record that already carries this soreness on to the next day, or null.
export function findFollowUp(entry, entries) {
  const date = nextDate(entry.date);
  const key = sorenessKey(entry);
  return entries.find((other) => other.date === date && sorenessKey(other) === key) || null;
}

// Every record on this one's day not yet carried on, this one first.
export function pendingFollowUps(entry, entries) {
  const others = entries.filter((other) => other.date === entry.date && other.id !== entry.id);
  return [entry, ...others].filter((other) => !findFollowUp(other, entries));
}
