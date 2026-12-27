// The two notch fields of a cable machine, used wherever a cable setting is entered.
// The value is the saved text ("12V/2H"); see utils/cableSetting.js.
import { useState } from 'react';
import { colors } from '../colors.js';
import { formatCableSetting, parseCableSetting } from '../utils/cableSetting.js';

const FIELDS = [
  ['vertical', 'Vertical notch'],
  ['horizontal', 'Horizontal notch'],
];

export function CableNotches({ value, onChange }) {
  // Kept as typed, since the saved text drops a trailing space ("2nd " on the way to
  // "2nd to last"). A value from outside, such as another variation's, replaces it.
  const [typed, setTyped] = useState(() => parseCableSetting(value));
  const notches = formatCableSetting(typed) === (value ?? '') ? typed : parseCableSetting(value);
  const change = (next) => {
    setTyped(next);
    onChange(formatCableSetting(next));
  };
  return (
    <div style={styles.row}>
      {FIELDS.map(([key, label]) => (
        <label key={key} style={styles.label}>
          {label}
          <input
            type="text"
            value={notches[key]}
            onChange={(e) => change({ ...notches, [key]: e.target.value })}
            style={styles.input}
          />
        </label>
      ))}
    </div>
  );
}

const styles = {
  row: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 },
  label: {
    fontSize: 12,
    fontWeight: 700,
    color: colors.text.secondary,
    minWidth: 0,
  },
  input: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    marginTop: 4,
    padding: '10px 12px',
    fontSize: 16,
    fontWeight: 400,
    color: colors.text.primary,
    backgroundColor: colors.bg.surface,
    border: `1px solid ${colors.border.strong}`,
    borderRadius: 8,
  },
};
