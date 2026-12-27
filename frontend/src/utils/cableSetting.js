// A cable machine's two notches, kept as one text the way Nelson writes it: "12V/2H" is
// vertical notch 12, horizontal notch 2. Either may be missing ("12V").

const NOTCHES = /^\s*(?:(\d+)\s*v)?\s*\/?\s*(?:(\d+)\s*h)?\s*$/i;

export function parseCableSetting(setting) {
  const match = NOTCHES.exec(setting ?? '');
  return { vertical: match?.[1] ?? '', horizontal: match?.[2] ?? '' };
}

export function formatCableSetting({ vertical, horizontal }) {
  const digits = (value) => String(value ?? '').replace(/\D/g, '');
  const v = digits(vertical);
  const h = digits(horizontal);
  return [v && `${v}V`, h && `${h}H`].filter(Boolean).join('/');
}

// Whether an exercise is done on a cable, from its equipment ("Cable Machine",
// "Dumbbells + Cable Machine").
export const usesCable = (equipment) => /cable/i.test(equipment ?? '');
