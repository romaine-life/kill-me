// Admin editing of one exercise on its card: name, notes, and each variation with its
// starting values. One-arm and one-leg work is a variation, so it is added here.
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { colors } from '../colors.js';
import { usesCable } from '../utils/cableSetting.js';
import { CableNotches } from './CableNotches.jsx';

const QUICK_VARIATIONS = ['Single Arm', 'Single Leg'];

export function ExerciseEditor({ exercise, onSaved, onCancel }) {
  const [name, setName] = useState(exercise.name);
  const [notes, setNotes] = useState(exercise.notes || '');
  const [savedNotes, setSavedNotes] = useState(exercise.savedNotes || []);
  const [variations, setVariations] = useState(() => {
    const list = exercise.variations?.length ? exercise.variations : [{ name: 'Standard' }];
    const defaultIndex = Math.max(0, list.findIndex((v) => v.default));
    return list.map((v, i) => ({ ...v, default: i === defaultIndex }));
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const cable = usesCable(exercise.equipment);

  const change = (index, fields) => setVariations((prev) => (
    prev.map((v, i) => (i === index ? { ...v, ...fields } : v))
  ));
  const makeDefault = (index) => setVariations((prev) => prev.map((v, i) => ({ ...v, default: i === index })));
  const remove = (index) => setVariations((prev) => {
    const rest = prev.filter((_, i) => i !== index);
    return prev[index].default ? rest.map((v, i) => ({ ...v, default: i === 0 })) : rest;
  });
  // A new variation starts from the same reps and sets; its weight and notches differ.
  const add = (variationName) => setVariations((prev) => {
    const base = prev.find((v) => v.default) || prev[0];
    return [...prev, {
      name: variationName,
      default: false,
      targetReps: base.targetReps ?? null,
      targetSets: base.targetSets ?? null,
      ...(base.weightFields?.length
        ? { weightFields: base.weightFields.map((field) => ({ ...field, targetWeight: null })) }
        : { targetWeight: null }),
    }];
  });

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/api/exercises/${encodeURIComponent(exercise.id)}`, {
        method: 'PUT',
        body: JSON.stringify({ name, notes, savedNotes, variations }),
      });
      await onSaved();
    } catch (err) {
      setError(String(err?.message ?? err));
      setSaving(false);
    }
  };

  const has = (variationName) => variations.some((v) => v.name.trim().toLowerCase() === variationName.toLowerCase());

  return (
    <div style={styles.editor}>
      <Field label="Name" value={name} onChange={setName} />
      <Field label="Notes" value={notes} onChange={setNotes} />
      {savedNotes.length > 0 && (
        <div>
          <div style={styles.label}>Saved notes to pick from when logging</div>
          {savedNotes.map((note) => (
            <div key={note} style={styles.savedNote}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{note}</span>
              <button
                type="button"
                onClick={() => setSavedNotes((prev) => prev.filter((entry) => entry !== note))}
                aria-label={`Delete saved note ${note}`}
                style={styles.iconBtn}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      {variations.map((v, i) => (
        <fieldset key={i} style={{ ...styles.variation, ...(v.default ? styles.variationDefault : {}) }}>
          <div style={styles.variationTop}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Field label="Variation" value={v.name} onChange={(value) => change(i, { name: value })} />
            </div>
            {variations.length > 1 && (
              <button type="button" onClick={() => remove(i)} aria-label={`Delete variation ${v.name}`} style={styles.iconBtn}>
                <Trash2 size={16} />
              </button>
            )}
          </div>
          <div style={styles.numbers}>
            {v.weightFields?.length > 0 ? v.weightFields.map((field) => (
              <Field
                key={field.key}
                label={`${field.label} (lbs)`}
                value={field.targetWeight ?? ''}
                onChange={(value) => change(i, {
                  weightFields: v.weightFields.map((f) => (f.key === field.key ? { ...f, targetWeight: value } : f)),
                })}
              />
            )) : (
              <Field label="Weight (lbs)" value={v.targetWeight ?? ''} onChange={(value) => change(i, { targetWeight: value })} />
            )}
            {v.targetInclineDegrees != null && (
              <Field label="Incline (°)" value={v.targetInclineDegrees} onChange={(value) => change(i, { targetInclineDegrees: value })} />
            )}
            <Field label="Reps" value={v.targetReps ?? ''} onChange={(value) => change(i, { targetReps: value })} />
            <Field label="Sets" value={v.targetSets ?? ''} onChange={(value) => change(i, { targetSets: value })} />
          </div>
          {(cable || v.cableSetting) && (
            <CableNotches value={v.cableSetting} onChange={(value) => change(i, { cableSetting: value })} />
          )}
          {variations.length > 1 && (
            <label style={styles.defaultLabel}>
              <input type="radio" name={`default-${exercise.id}`} checked={v.default} onChange={() => makeDefault(i)} />
              Start with this one when logging
            </label>
          )}
        </fieldset>
      ))}

      <div style={styles.addRow}>
        {QUICK_VARIATIONS.filter((quick) => !has(quick)).map((quick) => (
          <button key={quick} type="button" onClick={() => add(quick)} style={styles.addBtn}>
            <Plus size={14} /> {quick}
          </button>
        ))}
        <button type="button" onClick={() => add('')} style={styles.addBtn}>
          <Plus size={14} /> Other variation
        </button>
      </div>

      {error && <p role="alert" style={styles.error}>{error}</p>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={save} disabled={saving} style={{ ...styles.saveBtn, opacity: saving ? 0.5 : 1 }}>
          {saving ? 'Saving...' : 'Save changes'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} style={styles.cancelBtn}>Cancel</button>
      </div>
    </div>
  );
}

function Field({ label, value, onChange }) {
  return (
    <label style={styles.label}>
      {label}
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} style={styles.input} />
    </label>
  );
}

const button = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  minHeight: 40,
  padding: '8px 14px',
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  background: 'transparent',
  border: `1px solid ${colors.border.strong}`,
  color: colors.text.secondary,
};

const styles = {
  editor: { display: 'flex', flexDirection: 'column', gap: 12 },
  label: { display: 'block', minWidth: 0, fontSize: 12, fontWeight: 700, color: colors.text.secondary },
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
  savedNote: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, fontSize: 14, color: colors.text.primary },
  variation: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    minWidth: 0,
    margin: 0,
    padding: 12,
    borderRadius: 10,
    border: `1px solid ${colors.border.subtle}`,
  },
  variationDefault: { border: `1px solid ${colors.accent.cyan}` },
  variationTop: { display: 'flex', alignItems: 'flex-end', gap: 8 },
  numbers: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 8 },
  defaultLabel: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: colors.text.secondary, cursor: 'pointer' },
  iconBtn: { ...button, padding: 0, width: 42, height: 42, justifyContent: 'center', flexShrink: 0 },
  addRow: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  addBtn: { ...button, borderStyle: 'dashed' },
  saveBtn: { ...button, borderColor: colors.accent.cyan, color: colors.accent.cyan },
  cancelBtn: button,
  error: { margin: 0, fontSize: 13, color: colors.accent.red },
};
