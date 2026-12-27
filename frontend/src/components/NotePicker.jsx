// An exercise's notes for one workout: pick one used before, or write a new one. What is
// written is saved with the exercise when the workout is (backend exercise-notes.js), so
// it can be picked next time.
import { colors } from '../colors.js';

export function NotePicker({ value, choices, onChange }) {
  return (
    <div>
      {choices.length > 0 && (
        <div style={styles.choices} role="group" aria-label="Saved notes">
          {choices.map((note) => {
            const picked = value.trim() === note;
            return (
              <button
                key={note}
                type="button"
                aria-pressed={picked}
                onClick={() => onChange(picked ? '' : note)}
                style={{ ...styles.choice, ...(picked ? styles.picked : {}) }}
              >
                {note}
              </button>
            );
          })}
        </div>
      )}
      <label style={styles.label}>
        {choices.length > 0 ? 'Notes: pick one above or write a new one' : 'Notes'}
        <textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} style={styles.input} />
      </label>
    </div>
  );
}

const styles = {
  choices: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  choice: {
    maxWidth: '100%',
    padding: '8px 12px',
    borderRadius: 8,
    border: `1px solid ${colors.border.strong}`,
    background: 'transparent',
    color: colors.text.secondary,
    fontSize: 13,
    lineHeight: 1.4,
    textAlign: 'left',
    overflowWrap: 'anywhere',
    cursor: 'pointer',
  },
  picked: { border: `1px solid ${colors.accent.cyan}`, background: `${colors.accent.cyan}26`, color: colors.text.primary },
  label: { display: 'block', fontSize: 12, fontWeight: 700, color: colors.text.secondary },
  input: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    marginTop: 4,
    padding: '10px 12px',
    fontSize: 16,
    fontWeight: 400,
    fontFamily: 'inherit',
    lineHeight: 1.4,
    color: colors.text.primary,
    backgroundColor: colors.bg.surface,
    border: `1px solid ${colors.border.strong}`,
    borderRadius: 8,
    resize: 'vertical',
  },
};
