// Log or edit a massage session. Part of the Log tab, beside Strength and Cardio.
//
// "Areas worked" are muscle-taxonomy groups. They are optional, and when they are
// filled in, soreness later logged against this massage opens its muscle picker
// on just those groups.

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api/client.js';
import { todayLocal, nowLocalTime } from '../utils/dateUtils';
import { MUSCLE_GROUPS } from '../utils/muscleTaxonomy';
import { MASSAGE_COLOR, MASSAGE_STYLES } from '../utils/massageConfig.js';

const inputClass =
  'w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-3 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-200/70';
const labelClass = 'block text-sm font-bold text-slate-300 mb-2 uppercase tracking-wide';

export function MassageForm({ viewMassage = null, onNew, onSaved }) {
  const isEdit = !!viewMassage;
  const [date, setDate] = useState(todayLocal());
  const [time, setTime] = useState(nowLocalTime());
  const [duration, setDuration] = useState('');
  const [style, setStyle] = useState('');
  const [areas, setAreas] = useState([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState(null);
  const dateRef = useRef(null);

  useEffect(() => {
    setDate(viewMassage?.date || todayLocal());
    setTime(viewMassage ? viewMassage.time || '' : nowLocalTime());
    setDuration(viewMassage?.durationMinutes ?? '');
    setStyle(viewMassage?.style || '');
    setAreas(viewMassage?.areas || []);
    setNotes(viewMassage?.notes || '');
    setConfirmDelete(false);
    setError(null);
  }, [viewMassage]);

  const toggleArea = (group) => {
    setAreas((current) => (current.includes(group)
      ? current.filter((g) => g !== group)
      : [...current, group]));
  };

  const handleSubmit = async () => {
    setSaving(true);
    setError(null);
    try {
      const body = JSON.stringify({
        date,
        time: time || null,
        durationMinutes: duration === '' ? null : Number(duration),
        style,
        // Keep the taxonomy's order so the record reads the same way every time.
        areas: MUSCLE_GROUPS.filter((group) => areas.includes(group)),
        notes,
      });
      const { session } = await apiFetch(
        isEdit ? `/api/massage-sessions/${encodeURIComponent(viewMassage.id)}` : '/api/massage-sessions',
        { method: isEdit ? 'PUT' : 'POST', body },
      );
      onSaved?.(session);
    } catch (err) {
      setError(err.message || 'Failed to save the massage.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/api/massage-sessions/${encodeURIComponent(viewMassage.id)}`, { method: 'DELETE' });
      onSaved?.(null);
    } catch (err) {
      setError(err.message || 'Failed to delete the massage.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="mb-6">
        <h2 className="text-4xl font-black uppercase tracking-wide mb-2" style={{ color: MASSAGE_COLOR }}>
          {isEdit ? 'Edit Massage' : 'Log Massage'}
        </h2>
        {isEdit ? (
          <button onClick={onNew} className="text-sm text-slate-500 hover:text-slate-300 transition-colors">
            ← Log New Massage
          </button>
        ) : (
          <p className="text-slate-400">Record a massage, then link any soreness it leaves</p>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label className={labelClass}>Date</label>
            <input
              ref={dateRef}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              onClick={() => { try { dateRef.current?.showPicker(); } catch { /* showPicker is optional */ } }}
              max={todayLocal()}
              className={`${inputClass} cursor-pointer`}
            />
          </div>
          <div className="w-full sm:w-40 sm:shrink-0">
            <label className={labelClass}>Time</label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={`${inputClass} px-3 cursor-pointer`}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Duration (min)</label>
            <input
              type="number"
              min="1"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="60"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Style</label>
            <input
              type="text"
              list="massage-styles"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              placeholder="Deep tissue"
              className={inputClass}
            />
            <datalist id="massage-styles">
              {MASSAGE_STYLES.map((s) => <option key={s} value={s} />)}
            </datalist>
          </div>
        </div>

        <div>
          <label className={labelClass}>Areas worked (optional)</label>
          <div className="flex flex-wrap gap-2">
            {MUSCLE_GROUPS.map((group) => {
              const on = areas.includes(group);
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => toggleArea(group)}
                  aria-pressed={on}
                  className={`px-3 py-2 rounded-lg text-sm font-semibold border transition-all ${
                    on ? 'text-slate-900' : 'text-slate-300 border-slate-600 bg-slate-800 hover:border-slate-400'
                  }`}
                  style={on ? { backgroundColor: MASSAGE_COLOR, borderColor: MASSAGE_COLOR } : {}}
                >
                  {group}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className={labelClass}>Notes (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Therapist, pressure, anything that stood out"
            className={inputClass}
          />
        </div>

        {error && <p className="text-red-400 text-sm">{error}</p>}

        <button
          onClick={handleSubmit}
          disabled={saving || !date}
          className="w-full text-slate-900 px-8 py-4 rounded-xl font-black text-xl uppercase tracking-wider shadow-lg transition-all hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: `linear-gradient(to right, ${MASSAGE_COLOR}, #c79f7c)` }}
        >
          {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Log Massage'}
        </button>

        {isEdit && (
          confirmDelete ? (
            <div className="flex gap-2">
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-3 rounded-xl font-bold uppercase tracking-wide transition-all disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="flex-1 bg-slate-700 hover:bg-slate-600 text-slate-200 px-4 py-3 rounded-xl font-bold uppercase tracking-wide transition-all"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="w-full bg-slate-800 hover:bg-red-900/50 text-slate-400 hover:text-red-400 px-6 py-3 rounded-xl font-bold uppercase tracking-wide border border-slate-700 hover:border-red-500/50 transition-all"
            >
              Delete Massage
            </button>
          )
        )}
      </div>
    </>
  );
}
