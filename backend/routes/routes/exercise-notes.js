/**
 * Notes entered while logging are kept on the exercise as `savedNotes`, newest first, so
 * the next workout can pick any of them. Returns the new list, or null when nothing in it
 * changes. Only an exact repeat is folded together: two wordings of one thing both stay.
 */
export function withSavedNote(savedNotes, note) {
  const text = typeof note === 'string' ? note.trim() : '';
  if (!text) return null;
  const current = Array.isArray(savedNotes) ? savedNotes : [];
  if (current[0] === text) return null;
  return [text, ...current.filter((entry) => entry !== text)];
}
