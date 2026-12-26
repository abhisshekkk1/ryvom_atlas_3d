import { safeHttpsUrl } from '../utils/appState';
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Bug,
  ChevronDown,
  ChevronUp,
  Printer,
  Check,
  ChevronRight,
  Crosshair,
  EyeOff,
  ExternalLink,
  Focus,
  Link2,
  Share2,
  Sparkles,
  X
} from 'lucide-react';
import {
  getCategoryLabel,
  getExerciseTitle,
  getHiUiString,
  getRegionLabel,
  getStructureSummary,
  getStructureTitle,
  getStructureWhatItDoes
} from '../i18n/localize';
import { UI_STRINGS, type LangCode } from '../i18n/strings';
import { ExerciseVideoLink } from './ExerciseVideoLink';
import { AdSlot } from './AdSlot';
import { formatMeshDisplayName } from '../utils/structureLookup';
import type {
  EvidenceCardRecord,
  ExerciseRecord,
  JointRecord,
  SelectionTarget,
  UserMode
} from '../types/anatomy';

interface Props {
  selection: SelectionTarget | null;
  mode: UserMode;
  lang: LangCode;
  isolate: boolean;
  ghostSkeleton: boolean;
  showAttachments: boolean;
  exercises: ExerciseRecord[];
  joints: JointRecord[];
  evidence: EvidenceCardRecord[];
  onSetMode: (mode: UserMode) => void;
  onToggleIsolate: () => void;
  onToggleGhostSkeleton: () => void;
  onToggleAttachments: () => void;
  onHideSelected: () => void;
  onClose: () => void;
  onSelectStructureById: (id: string) => void;
  onSelectJointById: (id: string) => void;
  onOpenEvidenceId: (id: string) => void;
  onOpenComparePair?: (firstExerciseId: string) => void;
  onCopyShareLink: () => void;
  bookmarked: boolean;
  onToggleBookmark: () => void;
  onReportError: () => void;
  onShare: (e: ReactMouseEvent<HTMLButtonElement>) => void;
  shareOpen: boolean;
  adPreview?: boolean;
}

export function DetailPanel({
  selection,
  mode,
  lang,
  isolate,
  ghostSkeleton,
  showAttachments,
  exercises,
  joints,
  evidence,
  onSetMode,
  onToggleIsolate,
  onToggleGhostSkeleton,
  onToggleAttachments,
  onHideSelected,
  onClose,
  onSelectStructureById,
  onSelectJointById,
  onOpenEvidenceId,
  onOpenComparePair,
  onCopyShareLink,
  bookmarked,
  onToggleBookmark,
  onReportError,
  onShare,
  shareOpen,
  adPreview = false
}: Props) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const touchStartY = useRef<number | null>(null);
  const selectionKey =
    selection?.kind === 'structure'
      ? `s:${selection.structure.id}`
      : selection?.kind === 'joint'
        ? `j:${selection.joint.id}`
        : selection
          ? `r:${selection.node.nodeName}`
          : '';
  useEffect(() => {
    setExpanded(false);
  }, [selectionKey]);
  if (!selection) return null;

  const isPhone = () =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
  // Scrolling down inside the sheet auto-expands it to full height;
  // no need to tap Expand. Pulling down at the very top collapses it.
  const handleSheetScroll = (e: React.UIEvent<HTMLElement>) => {
    const el = e.target as HTMLElement;
    if (!el.classList?.contains('detail-scroll')) return;
    if (isPhone() && !expanded && el.scrollTop > 6) setExpanded(true);
  };
  const handleSheetTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartY.current = e.touches[0]?.clientY ?? null;
  };
  const handleSheetTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (!isPhone() || touchStartY.current === null) return;
    const y = e.touches[0]?.clientY;
    if (y === undefined) return;
    const dy = touchStartY.current - y; // >0 = finger moving up = scrolling down
    const scroller = (e.target as HTMLElement).closest?.('.detail-scroll') as HTMLElement | null;
    if (!expanded && dy > 28 && scroller) {
      setExpanded(true);
      touchStartY.current = y;
    } else if (expanded && dy < -80 && scroller && scroller.scrollTop <= 0) {
      setExpanded(false);
      touchStartY.current = y;
    }
  };

  const t = UI_STRINGS[lang];
  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const jointMap = new Map(joints.map((j) => [j.id, j]));
  const evidenceMap = new Map(evidence.map((ev) => [ev.id, ev]));

  const handleCopy = () => {
    onCopyShareLink();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const renderBadge = (status: 'ai-checked' | 'expert-reviewed' | 'needs_review') => {
    if (status === 'expert-reviewed') {
      return <span className="status-pill is-expert">{t.expertReviewedBadge}</span>;
    }
    if (status === 'needs_review') {
      return <span className="status-pill is-warn">{t.needsReviewBadge}</span>;
    }
    return <span className="status-pill is-ai">{t.aiCheckedBadge}</span>;
  };

  return (
    <section
      className={`detail-drawer panel-glass ${isolate ? 'is-isolated' : ''} ${expanded ? 'is-expanded' : ''}`}
      aria-label={lang === 'hi' ? 'संरचना विवरण' : 'Structure details'}
      onScrollCapture={handleSheetScroll}
      onTouchStart={handleSheetTouchStart}
      onTouchMove={handleSheetTouchMove}
    >
      <button
        type="button"
        className="sheet-handle"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={expanded ? (lang === 'hi' ? 'पैनल छोटा करें' : 'Collapse panel') : (lang === 'hi' ? 'पैनल पूरी ऊंचाई तक बढ़ाएं' : 'Expand panel to full height')}
      >
        <span className="sheet-grip" />
        {expanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        <span>{expanded ? (lang === 'hi' ? 'छोटा करें' : 'Collapse') : (lang === 'hi' ? 'बढ़ाएं' : 'Expand')}</span>
      </button>
      <div className="detail-top">
        <div className="detail-head-row">
          <div className="eyebrow">
            {selection.kind === 'structure'
              ? `${getCategoryLabel(selection.structure.category, lang)} · ${getRegionLabel(selection.structure.region, lang)}`
              : selection.kind === 'joint'
                ? `${getCategoryLabel('joint', lang)} · ${selection.joint.jointType.toUpperCase()}`
                : `3D · ${selection.node.layer.toUpperCase()}`}
          </div>
        <div className="detail-top-btns">
          <button
            type="button"
            className="icon-btn"
            onClick={handleCopy}
            title={t.copyLink}
            aria-label={t.copyLink}
          >
            {copied ? <Check size={17} /> : <Link2 size={17} />}
          </button>
          <button
            type="button"
            className={`icon-btn ${bookmarked ? 'is-bookmarked' : ''}`}
            onClick={onToggleBookmark}
            title={bookmarked ? (lang === 'hi' ? 'बुकमार्क हटाएं' : 'Remove bookmark') : (lang === 'hi' ? 'बुकमार्क' : 'Bookmark')}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this structure'}
            aria-pressed={bookmarked}
          >
            {bookmarked ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => window.print()}
            title={lang === 'hi' ? 'एक-पेज नोट्स प्रिंट करें' : 'Print one-page notes'}
            aria-label={lang === 'hi' ? 'एक-पेज नोट्स प्रिंट करें' : 'Print one-page notes'}
          >
            <Printer size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onReportError}
            title={lang === 'hi' ? 'गलती रिपोर्ट करें' : 'Report an error'}
            aria-label={lang === 'hi' ? 'इस सामग्री में गलती रिपोर्ट करें' : 'Report an error in this content'}
          >
            <Bug size={17} />
          </button>
          <button
            type="button"
            data-share-btn
            className={`icon-btn ${shareOpen ? 'is-active' : ''}`}
            onClick={onShare}
            title={lang === 'hi' ? 'शेयर करें' : 'Share'}
            aria-label={lang === 'hi' ? 'शेयर करें' : 'Share'}
            aria-expanded={shareOpen}
            aria-haspopup="menu"
          >
            <Share2 size={17} />
          </button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={lang === 'hi' ? 'पैनल बंद करें' : 'Close panel'}>
            <X size={18} />
          </button>
        </div>
        </div>
        <div className="detail-title-group">
          <h2>
            {selection.kind === 'structure'
              ? getStructureTitle(selection.structure.id, selection.structure.name, lang)
              : selection.kind === 'joint'
                ? getStructureTitle(selection.joint.id, selection.joint.name, lang)
                : formatMeshDisplayName(selection.node.nodeName).label}
          </h2>
          {selection.kind === 'structure' && selection.structure.latinName && (
            <div className="latin-sub">{selection.structure.latinName}</div>
          )}
          {selection.kind !== 'raw-mesh' && selection.clickedNodeName && (
            <div className="clicked-part">
              {lang === 'hi' ? 'चुनी हुई मेश' : 'Selected mesh'}: {formatMeshDisplayName(selection.clickedNodeName).label}
              {formatMeshDisplayName(selection.clickedNodeName).sideLabel
                ? ` (${formatMeshDisplayName(selection.clickedNodeName).sideLabel})`
                : ''}
            </div>
          )}
        </div>
      </div>

      <div className="detail-toolbar">
        <button
          type="button"
          className={`action-chip ${isolate ? 'is-active' : ''}`}
          onClick={onToggleIsolate}
        >
          <Focus size={15} />
          <span>{isolate ? t.unisolate : t.isolate}</span>
        </button>

        {isolate && (
          <button
            type="button"
            className={`action-chip ${ghostSkeleton ? 'is-active' : ''}`}
            onClick={onToggleGhostSkeleton}
          >
            <span>{t.ghostSkeleton}</span>
          </button>
        )}

        <button type="button" className="action-chip" onClick={onHideSelected}>
          <EyeOff size={15} />
          <span>{t.hide}</span>
        </button>

        {selection.kind === 'structure' &&
          ((selection.structure.originAttachmentPatterns?.length ?? 0) > 0 ||
            (selection.structure.insertionAttachmentPatterns?.length ?? 0) > 0 ||
            (selection.structure.attachmentPatterns?.length ?? 0) > 0) && (
            <button
              type="button"
              className={`action-chip ${showAttachments ? 'is-active' : ''}`}
              onClick={onToggleAttachments}
            >
              <Crosshair size={15} />
              <span>{t.attachments3d}</span>
            </button>
          )}
      </div>

      {selection.kind === 'structure' && (
        <>
          <div className="mode-tabs" role="tablist" aria-label={lang === 'hi' ? 'सामग्री स्तर' : 'Content depth mode'}>
            {(['general', 'trainer', 'medical'] as UserMode[]).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={`mode-tab mode-${m} ${mode === m ? 'is-active' : ''}`}
                onClick={() => onSetMode(m)}
              >
                {m === 'general' ? t.modeGeneral : m === 'trainer' ? t.modeTrainer : t.modeMedical}
              </button>
            ))}
          </div>

          <div className="detail-scroll">
            <div className="badge-row">
              {renderBadge(selection.structure.reviewStatus)}
              {selection.structure.coverageLevel === 'group-overview' && (
                <span className="status-pill is-neutral">{lang === 'hi' ? 'क्षेत्रीय समूह अवलोकन' : 'Regional group overview'}</span>
              )}
            </div>

            {mode === 'general' && (
              <div className="content-stack">
                <p className="lead-copy">
                  {getStructureSummary(
                    selection.structure.id,
                    selection.structure.general.summary,
                    lang
                  )}
                </p>
                <div className="info-card">
                  <h3>{t.whatItDoes}</h3>
                  <p>
                    {getStructureWhatItDoes(
                      selection.structure.id,
                      selection.structure.general.whatItDoes,
                      lang
                    )}
                  </p>
                </div>

                {selection.structure.general.bestExercises.length > 0 && (
                  <div className="info-card">
                    <h3>{t.bestExercises}</h3>
                    <ul className="clean-list">
                      {selection.structure.general.bestExercises.map((ex, i) => (
                        <li key={i}>{ex}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selection.structure.general.commonMistakes.length > 0 && (
                  <div className="info-card is-warn">
                    <h3>{t.commonMistakes}</h3>
                    <ul className="clean-list">
                      {selection.structure.general.commonMistakes.map((m, i) => (
                        <li key={i}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {mode === 'trainer' && (
              <div className="content-stack">
                <div className="metric-grid">
                  <div className="metric-box">
                    <span>{getHiUiString('setsLabel', 'Sets', lang)}</span>
                    <strong>{selection.structure.trainer.sets}</strong>
                  </div>
                  <div className="metric-box">
                    <span>{getHiUiString('repsLabel', 'Reps', lang)}</span>
                    <strong>{selection.structure.trainer.reps}</strong>
                  </div>
                  <div className="metric-box">
                    <span>{getHiUiString('freqLabel', 'Frequency', lang)}</span>
                    <strong>{selection.structure.trainer.frequency}</strong>
                  </div>
                </div>

                {selection.structure.trainer.programmingNote && (
                  <p className="note-text">{selection.structure.trainer.programmingNote}</p>
                )}

                {selection.structure.trainer.formCues.length > 0 && (
                  <div className="info-card">
                    <h3>{t.formCues}</h3>
                    <ul className="clean-list">
                      {selection.structure.trainer.formCues.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="split-cards">
                  <div className="info-card">
                    <h3>{t.regressions}</h3>
                    <ul className="clean-list">
                      {selection.structure.trainer.regressions.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="info-card">
                    <h3>{t.progressions}</h3>
                    <ul className="clean-list">
                      {selection.structure.trainer.progressions.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {selection.structure.trainer.alternatives.length > 0 && (
                  <div className="info-card">
                    <h3>{t.alternatives}</h3>
                    <ul className="clean-list">
                      {selection.structure.trainer.alternatives.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {mode === 'medical' && (
              <div className="content-stack">
                {showAttachments && (
                  <div className="attachment-legend">
                    <span className="legend-dot is-origin" /> Origin zone
                    <span className="legend-dot is-insertion" /> Insertion zone
                  </div>
                )}

                <div className="info-card">
                  <h3>{t.origin}</h3>
                  <ul className="clean-list">
                    {selection.structure.medical.origin.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </div>

                <div className="info-card">
                  <h3>{t.insertion}</h3>
                  <ul className="clean-list">
                    {selection.structure.medical.insertion.map((ins, i) => (
                      <li key={i}>{ins}</li>
                    ))}
                  </ul>
                </div>

                <div className="kv-list">
                  <div>
                    <span>{t.nerveSupply}</span>
                    <strong>{selection.structure.medical.nerveSupply}</strong>
                  </div>
                  <div>
                    <span>{t.bloodSupply}</span>
                    <strong>{selection.structure.medical.bloodSupply}</strong>
                  </div>
                  {selection.structure.medical.jointTypeContext && (
                    <div>
                      <span>{lang === 'hi' ? 'जोड़ का प्रकार' : 'Joint type'}</span>
                      <strong>{selection.structure.medical.jointTypeContext}</strong>
                    </div>
                  )}
                  {selection.structure.medical.rangeOfMotionContext && (
                    <div>
                      <span>{lang === 'hi' ? 'ROM संदर्भ' : 'ROM context'}</span>
                      <strong>{selection.structure.medical.rangeOfMotionContext}</strong>
                    </div>
                  )}
                </div>

                <div className="info-card">
                  <h3>{t.actions}</h3>
                  <ul className="clean-list">
                    {selection.structure.medical.actions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                <div className="info-card is-clinical">
                  <h3>{t.clinicalNotes}</h3>
                  <ul className="clean-list">
                    {selection.structure.medical.clinicalNotes.map((cn, i) => (
                      <li key={i}>{cn}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {(selection.structure.relatedExerciseIds?.length ?? 0) > 0 && (
              <div className="info-card">
                <div className="section-head-row">
                  <h3>{getHiUiString('exerciseLinksTitle', 'Exercise Library Links', lang)}</h3>
                  {onOpenComparePair && selection.structure.relatedExerciseIds?.[0] && (
                    <button
                      type="button"
                      className="preset-chip"
                      onClick={() => onOpenComparePair(selection.structure.relatedExerciseIds![0])}
                    >
                      <ArrowLeftRight size={12} /> {t.compareBtn}
                    </button>
                  )}
                </div>
                <div className="pill-links">
                  {selection.structure.relatedExerciseIds?.map((eid) => {
                    const ex = exerciseMap.get(eid);
                    if (!ex) return null;
                    return (
                      <div key={eid} className="exercise-mini">
                        <strong>{getExerciseTitle(eid, ex.name, lang)}</strong>
                        <span>
                          {ex.equipment} · {ex.programming.sets} × {ex.programming.reps}
                        </span>
                        <ExerciseVideoLink exerciseId={ex.id} exerciseName={ex.name} />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(selection.structure.relatedJointIds?.length ?? 0) > 0 && (
              <div className="info-card">
                <h3>{t.relatedJoints}</h3>
                <div className="link-btns">
                  {selection.structure.relatedJointIds?.map((jid) => {
                    const j = jointMap.get(jid);
                    if (!j) return null;
                    return (
                      <button
                        key={jid}
                        type="button"
                        className="jump-btn"
                        onClick={() => onSelectJointById(jid)}
                      >
                        <span>{getStructureTitle(j.id, j.name, lang)}</span>
                        <ChevronRight size={14} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(selection.structure.relatedEvidenceIds?.length ?? 0) > 0 && (
              <div className="info-card">
                <h3>
                  <Sparkles size={14} /> {getHiUiString('evidenceSectionTitle', 'Evidence Cards', lang)}
                </h3>
                <div className="link-btns">
                  {selection.structure.relatedEvidenceIds?.map((cid) => {
                    const ev = evidenceMap.get(cid);
                    if (!ev) return null;
                    return (
                      <button
                        key={cid}
                        type="button"
                        className="jump-btn"
                        onClick={() => onOpenEvidenceId(cid)}
                      >
                        <span>{ev.question}</span>
                        <ChevronRight size={14} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="sources-box">
              <h3>
                <BookOpen size={14} /> {t.sources}
              </h3>
              <ul>
                {selection.structure.sources.map((src, i) => (
                  <li key={i}>
                    <a href={safeHttpsUrl(src.url) ?? undefined} target="_blank" rel="noopener noreferrer">
                      {src.publisher}: {src.title} <ExternalLink size={12} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}

      {selection.kind === 'joint' && (
        <div className="detail-scroll">
          <div className="badge-row">{renderBadge(selection.joint.reviewStatus)}</div>
          <p className="lead-copy">
            {getStructureSummary(selection.joint.id, selection.joint.generalSummary, lang)}
          </p>

          <div className="kv-list">
            <div>
              <span>{getHiUiString('jointTypeLabel', 'Joint type', lang)}</span>
              <strong>{selection.joint.jointType}</strong>
            </div>
            <div>
              <span>{getHiUiString('classificationLabel', 'Classification', lang)}</span>
              <strong>{selection.joint.classification}</strong>
            </div>
          </div>

          <div className="info-card">
            <h3>{getHiUiString('romLabel', 'Normal Range of Motion', lang)}</h3>
            <div className="rom-grid">
              {selection.joint.rangeOfMotion.map((r, i) => (
                <div key={i} className="rom-item">
                  <span>{r.movement}</span>
                  <strong>{r.degrees}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="info-card">
            <h3>{t.movementsAndMuscles}</h3>
            {selection.joint.movements.map((mv, i) => (
              <div key={i} className="movement-block">
                <div className="movement-head">
                  <strong>{mv.name}</strong>
                  <span>{mv.plane}</span>
                </div>
                <div className="link-btns">
                  {mv.primaryMuscles.map((pm) => (
                    <button
                      key={pm.structureId}
                      type="button"
                      className="jump-btn"
                      onClick={() => onSelectStructureById(pm.structureId)}
                    >
                      <span>{getStructureTitle(pm.structureId, pm.name, lang)}</span>
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
                {mv.secondaryMuscles.length > 0 && (
                  <p className="muted-line">Assist: {mv.secondaryMuscles.join(', ')}</p>
                )}
              </div>
            ))}
          </div>

          <div className="info-card">
            <h3>{t.formInLifts}</h3>
            {selection.joint.liftForm.map((lf, i) => (
              <div key={i} className="lift-block">
                <strong>{lf.liftName}</strong>
                <ul className="clean-list">
                  {lf.jointPositionCues.map((c, ci) => (
                    <li key={ci}>{c}</li>
                  ))}
                </ul>
                <p className="fault-line">Avoid: {lf.commonFaults.join('; ')}</p>
              </div>
            ))}
          </div>

          <div className="info-card is-clinical">
            <h3>{t.clinicalNotes}</h3>
            <ul className="clean-list">
              {selection.joint.clinicalNotes.map((cn, i) => (
                <li key={i}>{cn}</li>
              ))}
            </ul>
          </div>

          <div className="sources-box">
            <h3>
              <BookOpen size={14} /> {t.sources}
            </h3>
            <ul>
              {selection.joint.sources.map((src, i) => (
                <li key={i}>
                  <a href={safeHttpsUrl(src.url) ?? undefined} target="_blank" rel="noopener noreferrer">
                    {src.publisher}: {src.title} <ExternalLink size={12} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {selection.kind === 'raw-mesh' && (
        <div className="detail-scroll">
          <div className="badge-row">
            <span className="status-pill is-warn">
              <AlertTriangle size={12} /> Needs review · Granular mesh not yet enriched
            </span>
          </div>
          <p className="lead-copy">
            This 3D mesh comes directly from Z-Anatomy / BodyParts3D and is scheduled in{' '}
            <code>GAPS.md</code> for detailed General, Trainer, and Medical authoring.
          </p>
          <div className="kv-list">
            <div>
              <span>{lang === 'hi' ? 'परत' : 'Layer'}</span>
              <strong>{selection.node.layer}</strong>
            </div>
            <div>
              <span>{lang === 'hi' ? 'उप-परत' : 'Sub-layer'}</span>
              <strong>{selection.node.subLayer}</strong>
            </div>
            <div>
              <span>{lang === 'hi' ? 'क्षेत्र' : 'Region'}</span>
              <strong>{selection.node.region}</strong>
            </div>
            <div>
              <span>{lang === 'hi' ? 'पक्ष' : 'Side'}</span>
              <strong>{selection.node.side}</strong>
            </div>
          </div>
        </div>
      )}
      <AdSlot placement="detail" lang={lang} preview={adPreview} />
    </section>
  );
}
