// Exercise library — card carousel view with filtering and anatomy visualization.
//
// Displays one exercise at a time in a detailed card with anatomy diagrams
// showing which muscle groups are worked. Supports filtering by tags, days,
// equipment, and text search. Admin users can add new exercises or copy
// existing exercises from other days.

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, ChevronDown, Pencil, Plus, Copy, Trash2, X, Search } from 'lucide-react';
import { apiFetch } from '../api/client.js';
import { useApi } from '../api/useApi.js';
import { logEvent, namesOf } from '../api/events.js';
import { getDays, getDaySlugs, getDayInfo } from '../utils/dayConfig.js';
import { AnatomyDiagram } from './AnatomyDiagrams.jsx';
import { ExercisePose } from './ExercisePoses.jsx';
import { colors } from '../colors.js';
import { searchMatch } from '../utils/exerciseSearch.js';
import { usesCable } from '../utils/cableSetting.js';
import { CableNotches } from './CableNotches.jsx';
import { ExerciseEditor } from './ExerciseEditor.jsx';

// Map exercise tags to anatomy diagram muscle groups.
// Tags that don't map to a diagram group are skipped (e.g. "compound", "press").
const TAG_TO_ANATOMY_GROUP = {
  'quads': 'Quadriceps',
  'hamstrings': 'Hamstrings',
  'glutes': 'Glutes',
  'calves': 'Calves',
  'chest': 'Pecs',
  'back': 'Lats & Back',
  'lats': 'Lats & Back',
  'traps': 'Lats & Back',
  'erector-spinae': 'Lats & Back',
  'front-delt': 'Deltoids',
  'side-delt': 'Deltoids',
  'rear-delt': 'Deltoids',
  'rotator-cuff': 'Deltoids',
  'biceps': 'Biceps',
  'triceps': 'Triceps',
  'forearms': 'Forearms & Grip',
  'grip': 'Forearms & Grip',
  'abs': 'Abs & Core',
  'core': 'Abs & Core',
  'obliques': 'Abs & Core',
  'hip': 'Hip & Adductors',
  'hip-flexors': 'Hip & Adductors',
  'adductors': 'Hip & Adductors',
  'abductors': 'Hip & Adductors',
};

function getDefaultVariation(exercise) {
  const vars = exercise.variations;
  if (!vars || !Array.isArray(vars) || vars.length === 0) {
    return {
      name: 'Standard',
      targetWeight: exercise.targetWeight,
      targetReps: exercise.targetReps,
      targetSets: exercise.targetSets,
    };
  }
  return vars.find(v => v.default) || vars[0];
}

// Collect all unique tags from exercises for the filter UI
function collectAllTags(exercises) {
  const tagSet = new Set();
  for (const ex of exercises) {
    if (Array.isArray(ex.tags)) {
      for (const t of ex.tags) tagSet.add(t);
    }
  }
  return [...tagSet].sort();
}

const NEW_EXERCISE = {
  name: '', equipment: '', notes: '', variation: 'Standard', cableSetting: '', targetWeight: '', targetReps: '', targetSets: '', tags: '',
};

// How a new exercise is done. One-sided work is a variation, as across the library,
// so a two-arm version can sit beside it later.
const NEW_VARIATIONS = [
  ['Standard', 'Both sides together'],
  ['Single Arm', 'One arm at a time'],
  ['Single Leg', 'One leg at a time'],
];

// The picker value for typing a new equipment name; no real equipment is called this.
const OTHER_EQUIPMENT = '__other__';

// Distinct equipment names across the library, sorted, ignoring blanks, "None" (the
// picker's own empty choice) and case repeats.
function collectEquipment(exercises) {
  const byKey = new Map();
  for (const ex of exercises) {
    const name = (ex.equipment || '').trim();
    const key = name.toLowerCase();
    if (name && key !== 'none' && !byKey.has(key)) byKey.set(key, name);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}

// Get anatomy groups for an exercise based on its tags
function getAnatomyGroups(exercise) {
  const groups = new Set();
  if (Array.isArray(exercise.tags)) {
    for (const tag of exercise.tags) {
      const group = TAG_TO_ANATOMY_GROUP[tag];
      if (group) groups.add(group);
    }
  }
  return [...groups];
}

const exerciseKey = (e) => e.id || `${e.daySlug}-${e.name}`;

export function ExercisesTab({ currentDay, isAdmin, initialDay, initialExercise }) {
  const [allExercises, setAllExercises] = useState([]);
  // Taken off their day: out of every list here except "Add existing".
  const [removedExercises, setRemovedExercises] = useState([]);
  const [editingKey, setEditingKey] = useState(null);
  const [confirmRemoveKey, setConfirmRemoveKey] = useState(null);
  const [actionError, setActionError] = useState('');
  const [loading, setLoading] = useState(true);
  // The exercise on screen, by identity: a filter change keeps it while it still matches.
  const [selectedKey, setSelectedKey] = useState(null);
  const [direction, setDirection] = useState(0);
  const [showFullList, setShowFullList] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const cardRef = useRef(null);
  const { fetchAllExercises } = useApi();

  // Filters
  const [searchText, setSearchText] = useState('');
  const [enabledDays, setEnabledDays] = useState(() => {
    // If navigated with a specific day, start filtered to that day
    if (initialDay) {
      const days = {};
      for (const slug of getDaySlugs()) days[slug] = slug === initialDay;
      return days;
    }
    const days = {};
    for (const slug of getDaySlugs()) days[slug] = true;
    return days;
  });
  const [activeTags, setActiveTags] = useState(new Set());

  // Add existing exercise flow
  const [showAddExisting, setShowAddExisting] = useState(false);
  const [addTargetDay, setAddTargetDay] = useState(currentDay);
  const [newTargetDay, setNewTargetDay] = useState(currentDay);
  // The current day arrives after the first render: until a day is picked, the add
  // forms follow it instead of keeping the empty first value (which showed as Day 1).
  const pickedTargetDay = useRef(false);
  useEffect(() => {
    if (pickedTargetDay.current || !currentDay) return;
    setAddTargetDay(currentDay);
    setNewTargetDay(currentDay);
  }, [currentDay]);
  const [addSearchText, setAddSearchText] = useState('');
  const [adding, setAdding] = useState(false);

  // New exercise form
  const [showNewForm, setShowNewForm] = useState(false);
  const [newExercise, setNewExercise] = useState(NEW_EXERCISE);

  const loadExercises = useCallback(async () => {
    const all = (await fetchAllExercises()).exercises || [];
    setAllExercises(all.filter(e => !e.removedAt));
    setRemovedExercises(all.filter(e => e.removedAt));
  }, [fetchAllExercises]);

  // Fetch all exercises on mount
  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        await loadExercises();
      } catch (error) {
        console.error('Error fetching all exercises:', error);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [loadExercises]);

  const allTags = useMemo(() => collectAllTags(allExercises), [allExercises]);
  // Every equipment value already in the library, for the new-exercise picker.
  const equipmentOptions = useMemo(() => collectEquipment(allExercises), [allExercises]);
  // "Other…" in the picker: the equipment is typed instead of chosen.
  const [customEquipment, setCustomEquipment] = useState(false);

  // Apply filters
  const filteredExercises = useMemo(() => {
    let result = allExercises;

    // Day filter
    result = result.filter(e => enabledDays[e.daySlug]);

    // Tag filter (AND logic — exercise must have all active tags)
    if (activeTags.size > 0) {
      result = result.filter(e => {
        const eTags = new Set(e.tags || []);
        for (const t of activeTags) {
          if (!eTags.has(t)) return false;
        }
        return true;
      });
    }

    // Text search
    if (searchText.trim()) {
      result = result.filter(e => searchMatch(e, searchText) !== null);
    }

    return result;
  }, [allExercises, enabledDays, activeTags, searchText]);

  // When navigated from another tab with a specific exercise, select it after load.
  useEffect(() => {
    if (loading || !initialExercise) return;
    const match = allExercises.find(e => e.name === initialExercise);
    if (match) setSelectedKey(exerciseKey(match));
  }, [loading, initialExercise, allExercises]);

  // The selected exercise's place in the results; the first result when it no longer matches.
  const foundIndex = filteredExercises.findIndex(e => exerciseKey(e) === selectedKey);
  const currentIndex = foundIndex >= 0 ? foundIndex : 0;
  const isNarrowed = filteredExercises.length < allExercises.length;
  const hasFilters = Boolean(searchText.trim()) || activeTags.size > 0 || !getDaySlugs().every(slug => enabledDays[slug]);

  // Exercises available for "add existing" (not already on target day)
  const addableExercises = useMemo(() => {
    const namesOnTargetDay = new Set(
      allExercises.filter(e => e.daySlug === addTargetDay).map(e => e.name)
    );
    // One removed from this very day comes first, so it returns with its own settings.
    const removedHere = removedExercises.filter(e => e.daySlug === addTargetDay);
    const removedElsewhere = removedExercises.filter(e => e.daySlug !== addTargetDay);
    let result = [...removedHere, ...allExercises, ...removedElsewhere]
      .filter(e => !namesOnTargetDay.has(e.name));
    if (addSearchText.trim()) {
      const q = addSearchText.toLowerCase();
      result = result.filter(e =>
        e.name.toLowerCase().includes(q) ||
        (e.equipment && e.equipment.toLowerCase().includes(q)) ||
        (e.tags || []).some(tag => tag.toLowerCase().includes(q))
      );
    }
    // Deduplicate by name (same exercise on multiple days)
    const seen = new Set();
    return result.filter(e => {
      if (seen.has(e.name)) return false;
      seen.add(e.name);
      return true;
    });
  }, [allExercises, removedExercises, addTargetDay, addSearchText]);

  const exercise = filteredExercises[currentIndex];

  // What the visitor searched for and what the list showed, once typing settles
  // (api/events.js). Searching never reaches the server otherwise.
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      const slugs = getDaySlugs();
      const days = slugs.filter(slug => enabledDays[slug]);
      logEvent('exercises', 'filter', {
        query: searchText.trim(),
        tags: [...activeTags].join(','),
        days: days.length === slugs.length ? 'all' : days.join(','),
        results: filteredExercises.length,
        total: allExercises.length,
        matches: namesOf(filteredExercises),
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [loading, searchText, activeTags, enabledDays, filteredExercises, allExercises.length]);

  // Which card is on screen.
  const shownName = exercise?.name ?? '';
  useEffect(() => {
    if (loading || !shownName) return;
    const timer = setTimeout(() => {
      logEvent('exercises', 'show', { name: shownName, position: currentIndex + 1, of: filteredExercises.length });
    }, 800);
    return () => clearTimeout(timer);
  }, [loading, shownName, currentIndex, filteredExercises.length]);

  // The admin "add existing" search and what it offered.
  useEffect(() => {
    if (!showAddExisting) return;
    const timer = setTimeout(() => {
      logEvent('exercises', 'add-existing-search', {
        query: addSearchText.trim(),
        day: addTargetDay,
        results: addableExercises.length,
        matches: namesOf(addableExercises),
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [showAddExisting, addSearchText, addTargetDay, addableExercises]);

  const navigate = useCallback((dir) => {
    if (filteredExercises.length === 0) return;
    setDirection(dir);
    const next = (currentIndex + dir + filteredExercises.length) % filteredExercises.length;
    setSelectedKey(exerciseKey(filteredExercises[next]));
  }, [filteredExercises, currentIndex]);

  // Open a result from the list, and bring its card into view (below the list on a phone).
  const openResult = (index) => {
    setDirection(index > currentIndex ? 1 : -1);
    setSelectedKey(exerciseKey(filteredExercises[index]));
    requestAnimationFrame(() => cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };

  const clearFilters = () => {
    setSearchText('');
    setActiveTags(new Set());
    const days = {};
    for (const slug of getDaySlugs()) days[slug] = true;
    setEnabledDays(days);
  };

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') navigate(-1);
      if (e.key === 'ArrowRight') navigate(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  const toggleDay = (day) => {
    setEnabledDays(prev => ({ ...prev, [day]: !prev[day] }));
  };

  const toggleTag = (tag) => {
    setActiveTags(prev => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const enableAllDays = () => {
    const days = {};
    for (const slug of getDaySlugs()) days[slug] = true;
    setEnabledDays(days);
  };

  const clearAllDays = () => {
    const days = {};
    for (const slug of getDaySlugs()) days[slug] = false;
    setEnabledDays(days);
  };

  const handleAddExisting = async (sourceExercise) => {
    setAdding(true);
    setActionError('');
    try {
      const defaultVar = getDefaultVariation(sourceExercise);
      if (sourceExercise.removedAt && sourceExercise.daySlug === addTargetDay) {
        await apiFetch(`/api/exercises/${encodeURIComponent(sourceExercise.id)}/restore`, { method: 'POST' });
      } else await apiFetch('/api/exercises', {
        method: 'POST',
        body: JSON.stringify({
          daySlug: addTargetDay,
          name: sourceExercise.name,
          equipment: sourceExercise.equipment,
          notes: sourceExercise.notes,
          tags: sourceExercise.tags || [],
          variations: [{
            name: defaultVar.name || 'Standard',
            default: true,
            targetWeight: defaultVar.targetWeight ?? null,
            weightFields: defaultVar.weightFields,
            targetInclineDegrees: defaultVar.targetInclineDegrees ?? null,
            targetReps: defaultVar.targetReps ?? null,
            targetSets: defaultVar.targetSets ?? null,
            cableSetting: defaultVar.cableSetting || undefined,
          }],
          savedNotes: sourceExercise.savedNotes,
        }),
      });
      await loadExercises();
      setShowAddExisting(false);
      setAddSearchText('');
      logEvent('exercises', 'add-existing', { name: sourceExercise.name, day: addTargetDay, ok: true });
    } catch (error) {
      logEvent('exercises', 'add-existing', { name: sourceExercise.name, day: addTargetDay, ok: false, error: String(error?.message ?? error) });
      console.error('Error adding existing exercise:', error);
      setActionError(`Could not add ${sourceExercise.name}: ${error?.message ?? error}`);
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (target) => {
    setAdding(true);
    setActionError('');
    try {
      await apiFetch(`/api/exercises/${encodeURIComponent(target.id)}`, { method: 'DELETE' });
      await loadExercises();
      logEvent('exercises', 'remove', { name: target.name, day: target.daySlug, ok: true });
    } catch (error) {
      logEvent('exercises', 'remove', { name: target.name, day: target.daySlug, ok: false, error: String(error?.message ?? error) });
      setActionError(`Could not remove ${target.name}: ${error?.message ?? error}`);
    } finally {
      setConfirmRemoveKey(null);
      setAdding(false);
    }
  };

  const handleAddNew = async () => {
    if (!newExercise.name.trim()) return;
    setAdding(true);
    setActionError('');
    try {
      const tags = newExercise.tags
        ? newExercise.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
        : [];
      await apiFetch('/api/exercises', {
        method: 'POST',
        body: JSON.stringify({
          daySlug: newTargetDay,
          name: newExercise.name.trim(),
          equipment: newExercise.equipment.trim(),
          notes: newExercise.notes.trim(),
          tags,
          variations: [{
            name: newExercise.variation,
            default: true,
            cableSetting: (usesCable(newExercise.equipment) && newExercise.cableSetting) || undefined,
            targetWeight: newExercise.targetWeight ? Number(newExercise.targetWeight) : null,
            targetReps: newExercise.targetReps || null,
            targetSets: newExercise.targetSets ? Number(newExercise.targetSets) : null,
          }],
        }),
      });
      await loadExercises();
      setShowNewForm(false);
      setNewExercise(NEW_EXERCISE);
      setCustomEquipment(false);
      logEvent('exercises', 'add-new', { name: newExercise.name.trim(), day: newTargetDay, tags: tags.join(','), ok: true });
    } catch (error) {
      logEvent('exercises', 'add-new', { name: newExercise.name.trim(), day: newTargetDay, ok: false, error: String(error?.message ?? error) });
      console.error('Error adding new exercise:', error);
      setActionError(`Could not add ${newExercise.name.trim()}: ${error?.message ?? error}`);
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <p className="text-slate-400">Loading exercises...</p>
      </div>
    );
  }

  const anatomyGroups = exercise ? getAnatomyGroups(exercise) : [];
  const dayConfig = exercise ? getDayInfo(exercise.daySlug) : null;

  return (
    <div style={{ maxWidth: 900 }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-5xl font-black text-cyan-400 uppercase tracking-wide">
          Exercises
        </h2>
      </div>

      {/* ── Search bar ── */}
      <div style={styles.searchRow}>
        <Search size={16} style={{ color: colors.text.tertiary, flexShrink: 0 }} />
        <input
          type="text"
          placeholder="Search exercises..."
          value={searchText}
          onChange={e => setSearchText(e.target.value)}
          style={styles.searchInput}
        />
        {searchText && (
          <button onClick={() => setSearchText('')} style={styles.clearBtn}>
            <X size={14} />
          </button>
        )}
      </div>

      {/* ── Day filter strip ── */}
      <div style={styles.filterSection}>
        <div style={styles.filterRow}>
          <div style={styles.dayStrip}>
            {getDays().map((day) => {
              const enabled = enabledDays[day.slug];
              const isCurrent = day.slug === currentDay;
              return (
                <button
                  key={day.slug}
                  onClick={() => toggleDay(day.slug)}
                  style={{
                    ...styles.dayPill,
                    ...(enabled ? styles.dayPillEnabled : styles.dayPillDisabled),
                    ...(isCurrent ? { boxShadow: `0 0 0 2px ${colors.accent.green}` } : {}),
                  }}
                  title={`Day ${day.number}: ${day.name}${isCurrent ? ' (today)' : ''}`}
                >
                  {day.number}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button onClick={enableAllDays} style={styles.smallBtn}>All</button>
            <button onClick={clearAllDays} style={styles.smallBtn}>None</button>
          </div>
        </div>
      </div>

      {/* ── Tag filters: closed by default; the selected ones stay visible ── */}
      {allTags.length > 0 && (
        <div style={styles.tagFilterWrap}>
          <button
            onClick={() => setShowTags(open => !open)}
            aria-expanded={showTags}
            style={styles.tagToggle}
          >
            Tags{activeTags.size > 0 ? ` (${activeTags.size})` : ''}
            <ChevronDown size={12} style={{ transform: showTags ? 'rotate(180deg)' : 'none' }} />
          </button>
          {(showTags ? allTags : allTags.filter(tag => activeTags.has(tag))).map(tag => {
            const isActive = activeTags.has(tag);
            return (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                aria-pressed={isActive}
                style={{
                  ...styles.tagPill,
                  ...(isActive ? styles.tagPillActive : {}),
                }}
              >
                {tag}
              </button>
            );
          })}
          {activeTags.size > 1 && (
            <span style={styles.tagHint}>exercises with every selected tag</span>
          )}
        </div>
      )}

      {/* ── Results: how many, a way back to everything, and every match by name ── */}
      <div style={styles.resultsBar}>
        <span style={styles.resultsCount}>
          {isNarrowed
            ? `${filteredExercises.length} of ${allExercises.length} exercises`
            : `All ${allExercises.length} exercises`}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          {!isNarrowed && allExercises.length > 0 && (
            <button onClick={() => setShowFullList(open => !open)} style={styles.smallBtn}>
              {showFullList ? 'Hide list' : 'List them'}
            </button>
          )}
          {hasFilters && (
            <button onClick={clearFilters} style={styles.smallBtn}>Clear filters</button>
          )}
        </div>
      </div>

      {/* ── Every match, so a narrowed search shows what it found, not just one card ── */}
      {filteredExercises.length > 0 && (isNarrowed || showFullList) && (
        <div style={styles.resultList} aria-label="Matching exercises">
          {filteredExercises.map((e, i) => {
            const day = getDayInfo(e.daySlug);
            const why = searchMatch(e, searchText);
            const current = i === currentIndex;
            return (
              <button
                key={e.id || `${e.daySlug}-${e.name}`}
                onClick={() => openResult(i)}
                aria-current={current ? 'true' : undefined}
                style={{ ...styles.resultRow, ...(current ? styles.resultRowCurrent : {}) }}
              >
                <span style={styles.resultDay}>D{String(day?.number ?? '?').padStart(2, '0')}</span>
                <span style={styles.resultName}>{e.name}</span>
                {why && why !== 'name' && <span style={styles.resultWhy}>{why}</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* ── Card carousel ── */}
      {filteredExercises.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <p>No exercises match.</p>
          {hasFilters && (
            <button onClick={clearFilters} style={{ ...styles.smallBtn, marginTop: 10 }}>Clear filters</button>
          )}
        </div>
      ) : (
        <div ref={cardRef} style={styles.carouselWrap}>
          {/* Which result is showing, and stepping through them, above the card */}
          <div style={styles.pager}>
            <button
              onClick={() => navigate(-1)}
              style={styles.pagerBtn}
              disabled={filteredExercises.length <= 1}
              aria-label="Previous exercise"
            >
              <ChevronLeft size={18} />
            </button>
            <span style={styles.pagerPosition}>
              {currentIndex + 1} of {filteredExercises.length}
            </span>
            <button
              onClick={() => navigate(1)}
              style={styles.pagerBtn}
              disabled={filteredExercises.length <= 1}
              aria-label="Next exercise"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div style={styles.cardContainer}>
            {/* Only an entrance: the card on screen is always the selected exercise, even
                if an animation is paused (a hidden tab) or interrupted. */}
              <motion.div
                key={exercise.id || `${exercise.daySlug}-${exercise.name}`}
                initial={{ x: direction * 80, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.2 }}
                style={styles.card}
              >
                {/* Day badge + exercise name */}
                <div style={styles.cardHeader}>
                  <div style={styles.dayBadge}>
                    Day {dayConfig?.number ?? '—'}
                    <span style={styles.dayBadgeName}>
                      {dayConfig?.name}
                    </span>
                  </div>
                  {isAdmin && editingKey !== exerciseKey(exercise) && (
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button
                        onClick={() => { setEditingKey(exerciseKey(exercise)); setConfirmRemoveKey(null); }}
                        style={styles.cardBtn}
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      <button
                        onClick={() => setConfirmRemoveKey(exerciseKey(exercise))}
                        style={styles.cardBtn}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  )}
                </div>

                {confirmRemoveKey === exerciseKey(exercise) && (
                  <div style={styles.confirmRemove}>
                    <p style={{ margin: 0 }}>
                      Remove {exercise.name} from Day {dayConfig?.number}? Past workouts keep it, and
                      Add Existing to Day brings it back with these settings.
                    </p>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => handleRemove(exercise)} disabled={adding} style={{ ...styles.cardBtn, borderColor: colors.accent.red, color: colors.accent.red }}>
                        {adding ? 'Removing...' : `Remove from Day ${dayConfig?.number}`}
                      </button>
                      <button onClick={() => setConfirmRemoveKey(null)} disabled={adding} style={styles.cardBtn}>Keep</button>
                    </div>
                  </div>
                )}

                {isAdmin && editingKey === exerciseKey(exercise) ? (
                  <ExerciseEditor
                    exercise={exercise}
                    onSaved={async () => { await loadExercises(); setEditingKey(null); }}
                    onCancel={() => setEditingKey(null)}
                  />
                ) : (<>
                <h3 style={styles.exerciseName}>{exercise.name}</h3>

                {exercise.equipment && (
                  <div style={styles.equipmentLine}>
                    {exercise.equipment}
                    {exercise.location && (
                      <span style={styles.locationBadge}>{exercise.location}</span>
                    )}
                  </div>
                )}

                {exercise.notes && (
                  <p style={styles.notes}>{exercise.notes}</p>
                )}

                {/* Tags */}
                {exercise.tags && exercise.tags.length > 0 && (
                  <div style={styles.tagsRow}>
                    {exercise.tags.map(tag => (
                      <span key={tag} style={styles.tagChip}>{tag}</span>
                    ))}
                  </div>
                )}

                {/* Exercise pose illustration */}
                <ExercisePose exercise={exercise} />

                {/* Variations */}
                <div style={styles.variationsSection}>
                  <h4 style={styles.sectionLabel}>Variations</h4>
                  <div style={styles.variationsList}>
                    {(exercise.variations || []).map((v, vi) => (
                      <div
                        key={vi}
                        style={{
                          ...styles.variationCard,
                          ...(v.default ? styles.variationDefault : {}),
                        }}
                      >
                        <div style={styles.variationHeader}>
                          <span style={{
                            fontWeight: 600,
                            fontSize: 13,
                            color: v.default ? colors.accent.cyan : colors.text.primary,
                          }}>
                            {v.name}
                          </span>
                          {v.default && <span style={styles.defaultBadge}>default</span>}
                        </div>
                        <div style={styles.variationTargets}>
                          {v.targetWeight != null && (
                            <span style={styles.targetChip}>{v.targetWeight} lbs</span>
                          )}
                          {(v.weightFields || []).map((field) => (
                            <span key={field.key} style={styles.targetChip}>
                              {field.label}: {field.targetWeight} lbs
                            </span>
                          ))}
                          {v.targetInclineDegrees != null && (
                            <span style={styles.targetChip}>{v.targetInclineDegrees}° incline</span>
                          )}
                          {v.targetReps != null && (
                            <span style={styles.targetChip}>{v.targetReps} reps</span>
                          )}
                          {v.targetSets != null && (
                            <span style={styles.targetChip}>{v.targetSets} sets</span>
                          )}
                          {v.cableSetting && (
                            <span style={styles.targetChip}>Notches: {v.cableSetting}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Anatomy visualization */}
                {anatomyGroups.length > 0 && (
                  <div style={styles.anatomySection}>
                    <h4 style={styles.sectionLabel}>Muscles Worked</h4>
                    <div style={styles.anatomyGrid}>
                      {anatomyGroups.map(group => (
                        <div key={group} style={styles.anatomyItem}>
                          <AnatomyDiagram group={group} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                </>)}
              </motion.div>
          </div>
        </div>
      )}

      {/* ── Admin actions ── */}
      {isAdmin && (
        <div style={styles.adminActions}>
          {actionError && <p role="alert" style={{ color: colors.accent.red, fontSize: 13 }}>{actionError}</p>}
          {!showAddExisting && !showNewForm && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => { setShowAddExisting(true); setShowNewForm(false); }}
                style={styles.actionBtn}
              >
                <Copy size={16} /> Add Existing to Day
              </button>
              <button
                onClick={() => { setShowNewForm(true); setShowAddExisting(false); }}
                style={styles.actionBtn}
              >
                <Plus size={16} /> New Exercise
              </button>
            </div>
          )}

          {/* ── Add Existing Exercise panel ── */}
          {showAddExisting && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              style={styles.panel}
            >
              <div style={styles.panelHeader}>
                <h3 style={styles.panelTitle}>Add Existing Exercise</h3>
                <button onClick={() => { setShowAddExisting(false); setAddSearchText(''); }} style={styles.closeBtn}>
                  <X size={18} />
                </button>
              </div>

              {/* Target day selector */}
              <div style={{ marginBottom: 12 }}>
                <label style={styles.fieldLabel}>Add to Day:</label>
                <div style={styles.dayStrip}>
                  {getDays().map((day) => {
                    return (
                      <button
                        key={day.slug}
                        onClick={() => { pickedTargetDay.current = true; setAddTargetDay(day.slug); }}
                        style={{
                          ...styles.dayPill,
                          ...(day.slug === addTargetDay ? styles.dayPillEnabled : styles.dayPillDisabled),
                        }}
                        title={day.name}
                      >
                        {day.number}
                      </button>
                    );
                  })}
                </div>
                <SelectedDayCaption daySlug={addTargetDay} />
              </div>

              {/* Search */}
              <div style={{ ...styles.searchRow, marginBottom: 12 }}>
                <Search size={16} style={{ color: colors.text.tertiary, flexShrink: 0 }} />
                <input
                  type="text"
                  placeholder="Search exercises to add..."
                  value={addSearchText}
                  onChange={e => setAddSearchText(e.target.value)}
                  style={styles.searchInput}
                />
              </div>

              {/* Exercise list */}
              <div style={styles.addList}>
                {addableExercises.length === 0 ? (
                  <div style={{ padding: 16, color: colors.text.tertiary, textAlign: 'center', fontSize: 13 }}>
                    No exercises available to add.
                  </div>
                ) : (
                  addableExercises.map(ex => (
                    <div key={`${ex.daySlug}-${ex.name}`} style={styles.addListItem}>
                      <div>
                        <span style={{ color: colors.text.primary, fontWeight: 500, fontSize: 14 }}>
                          {ex.name}
                        </span>
                        {ex.equipment && (
                          <span style={{ color: colors.text.tertiary, fontSize: 12, marginLeft: 8 }}>
                            ({ex.equipment})
                          </span>
                        )}
                        <span style={styles.fromDayBadge}>Day {getDayInfo(ex.daySlug)?.number ?? '—'}{ex.removedAt ? ' (removed)' : ''}</span>
                      </div>
                      <button
                        onClick={() => handleAddExisting(ex)}
                        disabled={adding}
                        style={styles.addBtn}
                      >
                        {adding ? '...' : 'Add'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {/* ── New Exercise form ── */}
          {showNewForm && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              style={styles.panel}
            >
              <div style={styles.panelHeader}>
                <h3 style={styles.panelTitle}>New Exercise</h3>
                <button onClick={() => setShowNewForm(false)} style={styles.closeBtn}>
                  <X size={18} />
                </button>
              </div>

              {/* Target day */}
              <div style={{ marginBottom: 12 }}>
                <label style={styles.fieldLabel}>Day:</label>
                <div style={styles.dayStrip}>
                  {getDays().map((day) => {
                    return (
                      <button
                        key={day.slug}
                        onClick={() => { pickedTargetDay.current = true; setNewTargetDay(day.slug); }}
                        style={{
                          ...styles.dayPill,
                          ...(day.slug === newTargetDay ? styles.dayPillEnabled : styles.dayPillDisabled),
                        }}
                        title={day.name}
                      >
                        {day.number}
                      </button>
                    );
                  })}
                </div>
                <SelectedDayCaption daySlug={newTargetDay} />
              </div>

              <input
                type="text"
                placeholder="Exercise name *"
                value={newExercise.name}
                onChange={e => setNewExercise(prev => ({ ...prev, name: e.target.value }))}
                style={styles.input}
              />
              <select
                aria-label="Equipment"
                value={customEquipment ? OTHER_EQUIPMENT : newExercise.equipment}
                onChange={e => {
                  const value = e.target.value;
                  const other = value === OTHER_EQUIPMENT;
                  setCustomEquipment(other);
                  setNewExercise(prev => ({ ...prev, equipment: other ? '' : value }));
                }}
                style={{
                  ...styles.input,
                  cursor: 'pointer',
                  color: newExercise.equipment || customEquipment ? colors.text.primary : colors.text.tertiary,
                }}
              >
                <option value="" style={styles.option}>Equipment (none)</option>
                {equipmentOptions.map(name => (
                  <option key={name} value={name} style={styles.option}>{name}</option>
                ))}
                <option value={OTHER_EQUIPMENT} style={styles.option}>Other…</option>
              </select>
              {customEquipment && (
                <input
                  type="text"
                  placeholder="New equipment name"
                  value={newExercise.equipment}
                  onChange={e => setNewExercise(prev => ({ ...prev, equipment: e.target.value }))}
                  style={styles.input}
                  autoFocus
                />
              )}
              <select
                aria-label="Arms or legs"
                value={newExercise.variation}
                onChange={e => setNewExercise(prev => ({ ...prev, variation: e.target.value }))}
                style={{ ...styles.input, cursor: 'pointer' }}
              >
                {NEW_VARIATIONS.map(([value, label]) => (
                  <option key={value} value={value} style={styles.option}>{label}</option>
                ))}
              </select>
              {usesCable(newExercise.equipment) && (
                <div style={{ marginBottom: 8 }}>
                  <CableNotches
                    value={newExercise.cableSetting}
                    onChange={value => setNewExercise(prev => ({ ...prev, cableSetting: value }))}
                  />
                </div>
              )}
              <input
                type="text"
                placeholder="Notes (optional)"
                value={newExercise.notes}
                onChange={e => setNewExercise(prev => ({ ...prev, notes: e.target.value }))}
                style={styles.input}
              />
              <input
                type="text"
                placeholder="Tags (comma-separated, e.g. compound, press, chest)"
                value={newExercise.tags}
                onChange={e => setNewExercise(prev => ({ ...prev, tags: e.target.value }))}
                style={styles.input}
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <input
                  type="text"
                  placeholder="Weight (lbs)"
                  value={newExercise.targetWeight}
                  onChange={e => setNewExercise(prev => ({ ...prev, targetWeight: e.target.value }))}
                  style={styles.input}
                />
                <input
                  type="text"
                  placeholder="Reps"
                  value={newExercise.targetReps}
                  onChange={e => setNewExercise(prev => ({ ...prev, targetReps: e.target.value }))}
                  style={styles.input}
                />
                <input
                  type="text"
                  placeholder="Sets"
                  value={newExercise.targetSets}
                  onChange={e => setNewExercise(prev => ({ ...prev, targetSets: e.target.value }))}
                  style={styles.input}
                />
              </div>

              <button
                onClick={handleAddNew}
                disabled={adding || !newExercise.name.trim()}
                style={{
                  ...styles.submitBtn,
                  opacity: adding || !newExercise.name.trim() ? 0.5 : 1,
                }}
              >
                {adding ? 'Adding...' : 'Add Exercise'}
              </button>
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

// The day pills show only a number; this names the picked day and says what it is for,
// so choosing a day for an exercise needs no hover tooltip and no trip to the Cycle tab.
function SelectedDayCaption({ daySlug }) {
  const day = getDayInfo(daySlug);
  if (!day) return null;
  return (
    <div style={styles.dayCaption}>
      <span style={styles.dayCaptionName}>Day {day.number} · {day.name}</span>
      {day.focus && <span style={styles.dayCaptionFocus}>{day.focus}</span>}
    </div>
  );
}

const styles = {
  searchRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bg.surface,
    border: `1px solid ${colors.border.subtle}`,
    borderRadius: 10,
    padding: '8px 14px',
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    background: 'transparent',
    border: 'none',
    outline: 'none',
    color: colors.text.primary,
    fontSize: 14,
  },
  clearBtn: {
    background: 'transparent',
    border: 'none',
    color: colors.text.tertiary,
    cursor: 'pointer',
    padding: 2,
    display: 'flex',
  },

  filterSection: {
    marginBottom: 10,
  },
  filterRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  dayStrip: {
    display: 'flex',
    gap: 4,
    flexWrap: 'wrap',
  },
  dayCaption: {
    marginTop: 8,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  dayCaptionName: {
    fontSize: 13,
    fontWeight: 600,
    color: colors.accent.cyan,
  },
  dayCaptionFocus: {
    fontSize: 12,
    color: colors.text.secondary,
  },
  dayPill: {
    width: 34,
    height: 34,
    borderRadius: 8,
    border: '1px solid transparent',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 13,
    fontWeight: 'bold',
    fontFamily: 'monospace',
    transition: 'all 0.15s ease',
    padding: 0,
  },
  dayPillEnabled: {
    backgroundColor: 'rgba(34, 211, 238, 0.15)',
    borderColor: colors.accent.cyan,
    color: colors.accent.cyan,
  },
  dayPillDisabled: {
    backgroundColor: colors.bg.surface,
    borderColor: colors.border.subtle,
    color: colors.text.disabled,
  },
  resultList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
    gap: 4,
    marginBottom: 16,
  },
  resultRow: {
    display: 'flex',
    alignItems: 'baseline',
    gap: 8,
    minWidth: 0,
    padding: '6px 10px',
    borderRadius: 8,
    border: `1px solid ${colors.border.subtle}`,
    background: 'transparent',
    color: colors.text.secondary,
    fontSize: 13,
    textAlign: 'left',
    cursor: 'pointer',
  },
  resultRowCurrent: {
    borderColor: colors.accent.cyan,
    color: colors.text.primary,
    backgroundColor: colors.bg.surface,
  },
  resultDay: {
    fontFamily: 'var(--font-mono)',
    fontSize: 11,
    color: colors.text.tertiary,
    flexShrink: 0,
  },
  // The name takes the room it needs; the match reason gets what is left.
  resultName: {
    fontWeight: 600,
    flex: '0 1 auto',
    minWidth: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  resultWhy: {
    marginLeft: 'auto',
    fontSize: 11,
    color: colors.text.tertiary,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    flex: '1 1 0',
    minWidth: 0,
    textAlign: 'right',
  },

  smallBtn: {
    background: 'transparent',
    border: `1px solid ${colors.border.subtle}`,
    color: colors.text.tertiary,
    fontSize: 11,
    padding: '4px 8px',
    borderRadius: 6,
    cursor: 'pointer',
  },

  tagFilterWrap: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    marginBottom: 12,
  },
  tagToggle: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '3px 10px',
    borderRadius: 12,
    fontSize: 12,
    fontWeight: 600,
    background: 'transparent',
    border: `1px solid ${colors.border.strong}`,
    color: colors.text.secondary,
    cursor: 'pointer',
  },
  tagHint: {
    fontSize: 11,
    color: colors.text.tertiary,
    marginLeft: 4,
  },
  resultsBar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    margin: '4px 0 8px',
    paddingTop: 10,
    borderTop: `1px solid ${colors.border.subtle}`,
  },
  resultsCount: {
    fontSize: 13,
    fontWeight: 600,
    color: colors.text.secondary,
  },
  tagPill: {
    padding: '3px 10px',
    borderRadius: 12,
    fontSize: 11,
    fontWeight: 600,
    border: `1px solid ${colors.border.subtle}`,
    backgroundColor: colors.bg.surface,
    color: colors.text.tertiary,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  tagPillActive: {
    backgroundColor: `${colors.accent.cyan}26`,
    borderColor: colors.accent.cyan,
    color: colors.accent.cyan,
  },

  // Carousel
  carouselWrap: {
    scrollMarginTop: 80,
  },
  pager: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 8,
  },
  pagerBtn: {
    display: 'grid',
    placeItems: 'center',
    width: 36,
    height: 32,
    background: 'transparent',
    border: `1px solid ${colors.border.strong}`,
    borderRadius: 8,
    color: colors.text.secondary,
    cursor: 'pointer',
  },
  pagerPosition: {
    fontSize: 13,
    color: colors.text.secondary,
    fontVariantNumeric: 'tabular-nums',
    minWidth: 70,
    textAlign: 'center',
  },
  cardContainer: {
    flex: 1,
    minHeight: 300,
    overflow: 'hidden',
  },
  card: {
    backgroundColor: colors.bg.raised,
    border: `1px solid ${colors.border.subtle}`,
    borderRadius: 16,
    padding: 24,
  },
  cardHeader: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dayBadge: {
    fontSize: 12,
    fontWeight: 700,
    color: colors.accent.cyan,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  },
  dayBadgeName: {
    color: colors.text.tertiary,
    fontWeight: 400,
    marginLeft: 8,
    textTransform: 'none',
  },
  cardBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
    minHeight: 36,
    padding: '6px 12px',
    borderRadius: 8,
    border: `1px solid ${colors.border.strong}`,
    background: 'transparent',
    color: colors.text.secondary,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  confirmRemove: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    padding: 12,
    marginBottom: 8,
    borderRadius: 10,
    border: `1px solid ${colors.accent.red}`,
    color: colors.text.secondary,
    fontSize: 13,
    lineHeight: 1.5,
  },
  exerciseName: {
    fontSize: 28,
    fontWeight: 900,
    color: colors.text.primary,
    margin: '4px 0 8px',
    lineHeight: 1.2,
  },
  equipmentLine: {
    fontSize: 14,
    color: colors.text.secondary,
    marginBottom: 8,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  locationBadge: {
    fontSize: 11,
    padding: '2px 8px',
    borderRadius: 6,
    backgroundColor: colors.bg.overlay,
    color: colors.text.tertiary,
  },
  notes: {
    fontSize: 13,
    color: colors.text.tertiary,
    margin: '0 0 12px',
    lineHeight: 1.5,
    fontStyle: 'italic',
  },
  tagsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 16,
  },
  tagChip: {
    padding: '2px 8px',
    borderRadius: 10,
    fontSize: 11,
    fontWeight: 600,
    backgroundColor: colors.bg.overlay,
    color: colors.text.secondary,
  },

  // Variations
  variationsSection: {
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: 700,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    marginBottom: 8,
  },
  variationsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  variationCard: {
    padding: '10px 14px',
    borderRadius: 10,
    border: `1px solid ${colors.border.subtle}`,
    backgroundColor: colors.bg.surface,
  },
  variationDefault: {
    borderColor: 'rgba(34, 211, 238, 0.3)',
    backgroundColor: 'rgba(34, 211, 238, 0.05)',
  },
  variationHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  defaultBadge: {
    fontSize: 9,
    fontWeight: 700,
    textTransform: 'uppercase',
    padding: '1px 5px',
    borderRadius: 4,
    backgroundColor: 'rgba(34, 211, 238, 0.2)',
    color: colors.accent.cyan,
  },
  variationTargets: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
  },
  targetChip: {
    fontSize: 12,
    color: colors.text.secondary,
  },

  // Anatomy
  anatomySection: {
    marginTop: 20,
  },
  anatomyGrid: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
  },
  anatomyItem: {
    width: 140,
    flexShrink: 0,
  },

  // Admin actions
  adminActions: {
    marginTop: 20,
  },
  actionBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '10px 18px',
    borderRadius: 10,
    border: `2px dashed ${colors.border.strong}`,
    backgroundColor: 'transparent',
    color: colors.text.secondary,
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  },
  panel: {
    backgroundColor: colors.bg.raised,
    border: `1px solid rgba(34, 211, 238, 0.3)`,
    borderRadius: 14,
    padding: 20,
  },
  panelHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  panelTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: colors.text.primary,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  closeBtn: {
    background: 'transparent',
    border: 'none',
    color: colors.text.tertiary,
    cursor: 'pointer',
    padding: 4,
    display: 'flex',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: 600,
    color: colors.text.tertiary,
    textTransform: 'uppercase',
    marginBottom: 6,
    display: 'block',
  },

  addList: {
    maxHeight: 280,
    overflowY: 'auto',
    borderRadius: 8,
    border: `1px solid ${colors.border.subtle}`,
  },
  addListItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '10px 14px',
    borderBottom: `1px solid ${colors.border.subtle}`,
  },
  fromDayBadge: {
    whiteSpace: 'nowrap',
    fontSize: 10,
    fontWeight: 600,
    color: colors.accent.cyan,
    marginLeft: 8,
  },
  addBtn: {
    padding: '4px 14px',
    borderRadius: 6,
    border: `1px solid ${colors.accent.cyan}`,
    backgroundColor: 'transparent',
    color: colors.accent.cyan,
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
    flexShrink: 0,
  },

  input: {
    width: '100%',
    backgroundColor: colors.bg.surface,
    border: `1px solid ${colors.border.subtle}`,
    borderRadius: 8,
    padding: '10px 14px',
    color: colors.text.primary,
    fontSize: 14,
    outline: 'none',
    marginBottom: 8,
    boxSizing: 'border-box',
  },
  option: {
    backgroundColor: colors.bg.surface,
    color: colors.text.primary,
  },
  submitBtn: {
    width: '100%',
    padding: '12px 0',
    borderRadius: 10,
    border: 'none',
    background: `linear-gradient(to right, ${colors.accent.cyan}, ${colors.accent.blue})`,
    color: '#fff',
    fontSize: 14,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    cursor: 'pointer',
    marginTop: 4,
  },
};
