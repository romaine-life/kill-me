// The two notch fields of a cable machine, used wherever a cable setting is entered.
// The value is the saved text ("12V/2H"); see utils/cableSetting.js.
import { colors } from '../colors.js';
import { formatCableSetting, parseCableSetting } from '../utils/cableSetting.js';

const FIELDS = [
  ['vertical', 'Vertical notch'],
  ['horizontal', 'Horizontal notch'],
];

export function CableNotches({ value, onChange }) {
  const notches = parseCableSetting(value);
  return (
    <div style={styles.row}>
      {FIELDS.map(([key, label]) => (
        <label key={key} style={styles.label}>
          {label}
          <input
            type="text"
            inputMode="numeric"
            value={notches[key]}
            onChange={(e) => onChange(formatCableSetting({ ...notches, [key]: e.target.value }))}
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
