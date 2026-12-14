// Why an exercise matches the search text: the field that contains it, so a result
// that matched on a tag or a note doesn't look like a mistake. Null when it doesn't match.
export function searchMatch(e, query) {
  const q = query.trim().toLowerCase();
  if (!q) return '';
  if (e.name.toLowerCase().includes(q)) return 'name';
  if (e.equipment && e.equipment.toLowerCase().includes(q)) return `equipment: ${e.equipment}`;
  const tag = (e.tags || []).find(t => t.toLowerCase().includes(q));
  if (tag) return `tag: ${tag}`;
  if (e.notes && e.notes.toLowerCase().includes(q)) return 'notes';
  return null;
}
