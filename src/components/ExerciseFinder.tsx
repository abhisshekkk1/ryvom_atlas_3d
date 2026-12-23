import { useMemo, useState } from 'react';
import { Dumbbell, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { ExerciseVideoLink } from './ExerciseVideoLink';
import { getExerciseTitle, getStructureTitle } from '../i18n/localize';
import type { LangCode } from '../i18n/strings';
import type { ExerciseRecord, StructureRecord } from '../types/anatomy';

const EQUIPMENT_GROUPS: Array<{ label: string; match: RegExp }> = [
  { label: 'All equipment', match: /./ },
  { label: 'Barbell', match: /barbell|ez-bar/i },
  { label: 'Dumbbells', match: /dumbbell/i },
  { label: 'Bodyweight', match: /bodyweight|mat|wall|pull-up|rings/i },
  { label: 'Cable / Band', match: /cable|band|rope/i },
  { label: 'Machine', match: /machine|smith|roman chair|ghd|ab wheel|tib/i }
];

interface Props {
  open: boolean;
  lang: LangCode;
  exercises: ExerciseRecord[];
  structures: StructureRecord[];
  onClose: () => void;
  onPickExercise: (exercise: ExerciseRecord) => void;
}

export function ExerciseFinder({ open, lang, exercises, structures, onClose, onPickExercise }: Props) {
  const [pattern, setPattern] = useState('All');
  const [difficulty, setDifficulty] = useState('All');
  const [equipment, setEquipment] = useState('All equipment');
  const trapRef = useFocusTrap<HTMLDivElement>(open);

  const patterns = useMemo(
    () => ['All', ...Array.from(new Set(exercises.map((e) => e.pattern))).sort()],
    [exercises]
  );
  const structureMap = useMemo(() => new Map(structures.map((s) => [s.id, s])), [structures]);

  const visible = exercises.filter(
    (e) =>
      (pattern === 'All' || e.pattern === pattern) &&
      (difficulty === 'All' || e.difficulty === difficulty) &&
      (EQUIPMENT_GROUPS.find((g) => g.label === equipment)?.match.test(e.equipment) ?? true)
  );

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="finder-title">
      <div className="modal-card modal-wide panel-glass" ref={trapRef} tabIndex={-1}>
        <div className="modal-header">
          <div>
            <span className="eyebrow">39 EXERCISES · TAP TO SEE MUSCLES IN 3D</span>
            <h2 id="finder-title"><Dumbbell size={19} /> Exercise Finder</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close exercise finder">
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">
          <div className="finder-filters" role="group" aria-label="Filter by movement pattern">
            {patterns.map((p) => (
              <button key={p} type="button" className={`preset-chip ${pattern === p ? 'is-selected' : ''}`} onClick={() => setPattern(p)}>
                {p}
              </button>
            ))}
          </div>
          <div className="finder-filters" role="group" aria-label="Filter by difficulty and equipment">
            {['All', 'Beginner', 'Intermediate', 'Advanced'].map((d) => (
              <button key={d} type="button" className={`preset-chip ${difficulty === d ? 'is-selected' : ''}`} onClick={() => setDifficulty(d)}>
                {d}
              </button>
            ))}
            {EQUIPMENT_GROUPS.map((g) => (
              <button key={g.label} type="button" className={`preset-chip ${equipment === g.label ? 'is-selected' : ''}`} onClick={() => setEquipment(g.label)}>
                {g.label}
              </button>
            ))}
          </div>
          <p className="muted-line">{visible.length} exercise{visible.length === 1 ? '' : 's'} match. Selecting one frames its primary muscle in the atlas.</p>
          <div className="finder-grid">
            {visible.map((ex) => (
              <div key={ex.id} className="finder-card">
                <button type="button" className="finder-card-main" onClick={() => onPickExercise(ex)}>
                <strong>{getExerciseTitle(ex.id, ex.name, lang)}</strong>
                <span>
                  {ex.primaryMuscleIds
                    .map((id) => structureMap.get(id))
                    .filter(Boolean)
                    .map((s) => getStructureTitle(s!.id, s!.name, lang))
                    .join(' · ')}
                </span>
                <span>{ex.equipment}</span>
                <span className="finder-tags">
                  <em>{ex.pattern}</em>
                  <em>{ex.difficulty}</em>
                  <em>{ex.programming.sets} × {ex.programming.reps}</em>
                </span>
                </button>
                <ExerciseVideoLink exerciseId={ex.id} exerciseName={ex.name} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
