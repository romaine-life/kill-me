// Steps a whole-number log field (reps, sets) by `delta`, for the −/+ buttons that
// let a count be kept while the workout is under way. The field holds whatever the
// user typed, so anything that isn't a number counts as zero, and a count never
// goes below zero.
export function stepCount(value, delta) {
  const current = Number.parseInt(value, 10);
  const base = Number.isFinite(current) ? current : 0;
  return Math.max(0, base + delta);
}

// A new log's sets field starts blank, with the target shown only as a placeholder,
// so counting sets with the + button starts from zero rather than from the target.
// A field left blank still records the target, exactly as the prefilled value did.
export function countOrTarget(value, target) {
  return value === '' || value == null ? (target ?? '') : value;
}
