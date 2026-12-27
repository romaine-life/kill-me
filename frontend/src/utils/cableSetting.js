// A cable machine's two notches, kept as one text the way Nelson writes it: "12V/2H" is
// vertical notch 12, horizontal notch 2. Either may be missing ("12V"), and either may be
// words, for a notch that is easier to say than count ("2nd to last V/4H").

const NOTCHES = /^\s*(?:([^/]+?)\s*v)?\s*\/?\s*(?:([^/]+?)\s*h)?\s*$/i;

export function parseCableSetting(setting) {
  const match = NOTCHES.exec(setting ?? '');
  return { vertical: match?.[1] ?? '', horizontal: match?.[2] ?? '' };
}

export function formatCableSetting({ vertical, horizontal }) {
  const part = (value, letter) => {
    const text = String(value ?? '').replaceAll('/', ' ').trim();
    if (!text) return '';
    return /^\d+$/.test(text) ? `${text}${letter}` : `${text} ${letter}`;
  };
  return [part(vertical, 'V'), part(horizontal, 'H')].filter(Boolean).join('/');
}

// Whether an exercise is done on a cable, from its equipment ("Cable Machine",
// "Dumbbells + Cable Machine").
export const usesCable = (equipment) => /cable/i.test(equipment ?? '');
