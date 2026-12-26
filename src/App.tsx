import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  ArrowLeftRight,
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  AtSign,
  Briefcase,
  Compass,
  Dumbbell,
  Link2,
  Mail,
  MessageCircle,
  Send,
  Keyboard,
  FlaskConical,
  HelpCircle,
  History,
  Info,
  Languages,
  Layers,
  Monitor,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Share2,
  Shield,
  Sun,
  Tag,
  Trophy,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { SceneCanvas } from './components/SceneCanvas';
import { HeroLanding, HERO_REGIONS, type HeroRegion, type HeroRegionId } from './components/HeroLanding';
import { AdSlot } from './components/AdSlot';
import { LayersDrawer } from './components/LayersDrawer';
import { DetailPanel } from './components/DetailPanel';
import type { QuizInitialScreen, QuizTapArm, QuizTapResult } from './components/QuizModal';
import type { PaletteItem } from './components/CommandPalette';

// Heavy dialogs are code-split; deep links still open them via Suspense.
const CreditsModal = lazy(() => import('./components/CreditsModal').then((m) => ({ default: m.CreditsModal })));
const EvidenceModal = lazy(() => import('./components/EvidenceModal').then((m) => ({ default: m.EvidenceModal })));
const CompareModal = lazy(() => import('./components/CompareModal').then((m) => ({ default: m.CompareModal })));
const QuizModal = lazy(() => import('./components/QuizModal').then((m) => ({ default: m.QuizModal })));
const CommandPalette = lazy(() => import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })));
const ExerciseFinder = lazy(() => import('./components/ExerciseFinder').then((m) => ({ default: m.ExerciseFinder })));
const ShortcutsModal = lazy(() => import('./components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal })));
const ReportModal = lazy(() => import('./components/ReportModal').then((m) => ({ default: m.ReportModal })));
import type { ReportContext } from './components/ReportModal';
import { getHiUiString, getStructureTitle, loadHindi } from './i18n/localize';
import { UI_STRINGS, type LangCode } from './i18n/strings';
import { AtlasViewer } from './engine/AtlasViewer';
import { dailyDayNumber, istDateKey } from './utils/dailyDate';
import {
  isRecord,
  isSafeId,
  nextThemePref,
  pushRecent,
  readStored,
  resolveTheme,
  sanitizeBoolean,
  sanitizeQuality,
  sanitizeSavedItems,
  sanitizeThemePref,
  writeStored,
  type SavedItemRef,
  type ThemePref
} from './utils/appState';
import {
  buildPatternIndex,
  DEFAULT_LAYERS,
  findMatchingNodeNames,
  findRecordForNode,
  searchAtlas,
  type LayerToggleState
} from './utils/structureLookup';
import type {
  CameraView,
  EvidenceCardRecord,
  ExerciseRecord,
  JointRecord,
  LayerId,
  ModelManifest,
  QuizQuestion,
  SelectionTarget,
  StructureRecord,
  UserMode
} from './types/anatomy';

function getInitialUrlConfig() {
  if (typeof window === 'undefined') {
    return {
      mode: 'general' as UserMode,
      lang: 'en' as LangCode,
      layers: DEFAULT_LAYERS,
      structureId: null as string | null,
      jointId: null as string | null,
      evidenceId: null as string | null,
      comparePair: null as [string, string] | null
    };
  }
  const params = new URLSearchParams(window.location.search);
  const storedMode = readStored<UserMode>('mode', 'general');
  const rawMode = params.get('m');
  const mode: UserMode =
    rawMode === 'trainer' || rawMode === 'medical' || rawMode === 'general'
      ? rawMode
      : storedMode === 'trainer' || storedMode === 'medical'
        ? storedMode
        : 'general';
  const storedLang = readStored<LangCode>('lang', 'en');
  const rawLang = params.get('lang');
  const lang: LangCode = rawLang === 'hi' ? 'hi' : rawLang === 'en' ? 'en' : storedLang === 'hi' ? 'hi' : 'en';

  const lParam = params.get('l');
  const storedLayers = readStored<unknown>('layers-v2', {});
  let layers: LayerToggleState = { ...DEFAULT_LAYERS };
  if (isRecord(storedLayers)) {
    for (const k of Object.keys(DEFAULT_LAYERS) as Array<keyof LayerToggleState>) {
      if (typeof storedLayers[k] === 'boolean') layers[k] = storedLayers[k] as boolean;
    }
  }
  if (lParam !== null) {
    const active = new Set(lParam.slice(0, 512).split(',').filter(Boolean));
    layers = {
      'muscles-superficial': active.has('muscles-superficial'),
      'muscles-deep': active.has('muscles-deep'),
      bones: active.has('bones'),
      'joints-capsules': active.has('joints-capsules'),
      ligaments: active.has('ligaments'),
      tendons: active.has('tendons'),
      fascia: active.has('fascia'),
      attachments: active.has('attachments'),
      jointPins: active.has('jointPins')
    };
  }

  const cmpParam = params.get('cmp');
  const cmpParts = cmpParam ? cmpParam.slice(0, 300).split(',').filter(Boolean) : [];
  const comparePair: [string, string] | null =
    cmpParts.length === 2 && isSafeId(cmpParts[0]) && isSafeId(cmpParts[1])
      ? [cmpParts[0], cmpParts[1]]
      : null;
  // Deep-link ids are attacker-controllable via shared links: accept only
  // the app's own id shape, anything else is ignored (no lookup, no render).
  const safeParam = (key: string): string | null => {
    const v = params.get(key);
    return isSafeId(v) ? v : null;
  };

  return {
    mode,
    lang,
    layers,
    structureId: safeParam('s'),
    jointId: safeParam('j'),
    evidenceId: safeParam('e'),
    comparePair
  };
}

export function App() {
  const viewerRef = useRef<AtlasViewer | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const initialConfig = useMemo(() => getInitialUrlConfig(), []);
  const deepLinkAppliedRef = useRef(false);

  const [manifest, setManifest] = useState<ModelManifest | null>(null);
  const [manifestAttempt, setManifestAttempt] = useState(0);
  const [loadError, setLoadError] = useState<{ message: string; layer?: LayerId } | null>(null);
  const [loadingLayers, setLoadingLayers] = useState<LayerId[]>([]);
  const [loadProgress, setLoadProgress] = useState<Partial<Record<LayerId, number>>>({});
  // Theme preference: Light / Dark / Auto (system). Existing saved
  // light/dark choice is honoured; new users default to Auto.
  const [themePref, setThemePref] = useState<ThemePref>(() => {
    const savedPref = readStored<unknown>('theme-pref', null);
    if (savedPref !== null) return sanitizeThemePref(savedPref);
    const legacy = readStored<unknown>('theme', null);
    return legacy === 'light' || legacy === 'dark' ? legacy : 'auto';
  });
  const [systemDark, setSystemDark] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  );
  const theme = resolveTheme(themePref, systemDark);
  const cycleTheme = useCallback(() => {
    setThemePref((prev) => nextThemePref(prev));
  }, []);
  const [showPins, setShowPins] = useState(() => sanitizeBoolean(readStored<unknown>('showPins', true), true));
  const [hintDismissed, setHintDismissed] = useState(() => sanitizeBoolean(readStored<unknown>('welcome-v2-dismissed', false), false));
  // Hero landing: first visit only, never over a deep link. Returning
  // users can reopen it from the More menu ("Home").
  const adPreview = useMemo(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('adpreview') === '1',
    []
  );
  const [heroOpen, setHeroOpen] = useState(
    () =>
      !initialConfig.structureId &&
      !initialConfig.jointId &&
      !initialConfig.evidenceId &&
      !initialConfig.comparePair &&
      !sanitizeBoolean(readStored<unknown>('hero-v1-dismissed', false), false)
  );
  const [heroLeaving, setHeroLeaving] = useState(false);
  const heroCloseTimer = useRef<number | null>(null);
  const [heroRegion, setHeroRegion] = useState<HeroRegionId>('chest');
  const [bookmarks, setBookmarks] = useState<SavedItemRef[]>(() => sanitizeSavedItems(readStored<unknown>('bookmarks', [])));
  const [recents, setRecents] = useState<SavedItemRef[]>(() => sanitizeSavedItems(readStored<unknown>('recents', []), 8));
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [quality, setQuality] = useState<'auto' | 'high' | 'balanced'>(() =>
    sanitizeQuality(readStored<unknown>('quality', 'auto'))
  );
  const [xray, setXray] = useState(0);

  const [mode, setMode] = useState<UserMode>(initialConfig.mode);
  const [lang, setLang] = useState<LangCode>(initialConfig.lang);
  const [layers, setLayers] = useState<LayerToggleState>(initialConfig.layers);
  const [layersOpen, setLayersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [reportContext, setReportContext] = useState<ReportContext | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(Boolean(initialConfig.evidenceId));
  const [activeEvidenceId, setActiveEvidenceId] = useState<string | null>(initialConfig.evidenceId);
  const [compareOpen, setCompareOpen] = useState(Boolean(initialConfig.comparePair));
  const [comparePair, setComparePair] = useState<[string, string] | null>(initialConfig.comparePair);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizInitialScreen, setQuizInitialScreen] = useState<QuizInitialScreen>('home');
  // Daily-quiz popup: appears ~1.2s after load, only while today's daily
  // is unplayed, and stays dismissed for the rest of the IST day.
  const quizTodayKey = useMemo(() => istDateKey(), []);
  const [quizPopupReady, setQuizPopupReady] = useState(false);
  const [quizPopupDismissedDate, setQuizPopupDismissedDate] = useState<string | null>(
    () => {
      const v = readStored<unknown>('quiz-popup-dismissed-date', null);
      return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
    }
  );
  const [quizDailyState, setQuizDailyState] = useState<'not-started' | 'in-progress' | 'done'>(() => {
    const attempts = readStored<unknown>('quiz-daily-v1', {});
    const today = isRecord(attempts) ? attempts[istDateKey()] : undefined;
    const status = isRecord(today) ? today.status : undefined;
    return status === 'done' ? 'done' : status === 'in-progress' ? 'in-progress' : 'not-started';
  });
  useEffect(() => {
    const timer = window.setTimeout(() => setQuizPopupReady(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);
  // Re-check after the quiz closes: playing today's daily must retire the popup.
  useEffect(() => {
    if (quizOpen) return;
    const attempts = readStored<unknown>('quiz-daily-v1', {});
    const today = isRecord(attempts) ? attempts[quizTodayKey] : undefined;
    const status = isRecord(today) ? today.status : undefined;
    setQuizDailyState(status === 'done' ? 'done' : status === 'in-progress' ? 'in-progress' : 'not-started');
  }, [quizOpen, quizTodayKey]);
  const dismissQuizPopup = useCallback(() => {
    setQuizPopupDismissedDate(quizTodayKey);
    writeStored('quiz-popup-dismissed-date', quizTodayKey);
  }, [quizTodayKey]);
  const openQuiz = useCallback((screen: QuizInitialScreen) => {
    setQuizInitialScreen(screen);
    setQuizOpen(true);
    setSearchOpen(false);
    setLayersOpen(false);
  }, []);
  // QuizModal owns quiz state; App only arms the 3D tap interceptor.
  const [quizTapArm, setQuizTapArm] = useState<QuizTapArm | null>(null);
  const [quizTapResult, setQuizTapResult] = useState<QuizTapResult | null>(null);
  const [quizHighlightId, setQuizHighlightId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState('');
  const toastTimerRef = useRef<number | undefined>(undefined);
  const showToast = useCallback((message: string) => {
    setShareToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setShareToast(''), 2600);
  }, []);
  const [query, setQuery] = useState('');

  const [selection, setSelection] = useState<SelectionTarget | null>(null);
  const [isolate, setIsolate] = useState(false);
  const [ghostSkeleton, setGhostSkeleton] = useState(true);
  const [showAttachments, setShowAttachments] = useState(false);
  const [hiddenNodes, setHiddenNodes] = useState<string[]>([]);
  const [explode, setExplode] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [view, setView] = useState<CameraView>('three-quarter');
  const [resetCounter, setResetCounter] = useState(0);
  const [focusCounter, setFocusCounter] = useState(0);

  // Anatomy records (~570 KB JSON) load in parallel after first paint;
  // the shell, search button and welcome card are usable immediately.
  const [muscles, setMuscles] = useState<StructureRecord[]>([]);
  const [bones, setBones] = useState<StructureRecord[]>([]);
  const [connective, setConnective] = useState<StructureRecord[]>([]);
  const [joints, setJoints] = useState<JointRecord[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all([
      import('./data/muscles.json'),
      import('./data/bones.json'),
      import('./data/connective.json'),
      import('./data/joints.json')
    ]).then(([m, b, c, j]) => {
      if (!live) return;
      setMuscles(m.default as StructureRecord[]);
      setBones(b.default as StructureRecord[]);
      setConnective(c.default as StructureRecord[]);
      setJoints(j.default as JointRecord[]);
    });
    return () => { live = false; };
  }, []);
  // Exercise/evidence/quiz data (~104 KB) loads on first use, not at startup.
  const [exercises, setExercises] = useState<ExerciseRecord[]>([]);
  const [evidence, setEvidence] = useState<EvidenceCardRecord[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const [morePos, setMorePos] = useState<{ top: number; right: number }>({ top: 64, right: 12 });
  // The More menu is portalled to <body>: .top-controls has overflow-x:auto
  // (and a fade mask on phones), which clipped/masked the dropdown so it
  // existed in the DOM but was invisible and untappable.
  const toggleMore = useCallback(() => {
    setMoreOpen((open) => {
      if (!open && moreBtnRef.current) {
        const r = moreBtnRef.current.getBoundingClientRect();
        setMorePos({
          top: Math.round(r.bottom + 8),
          right: Math.max(8, Math.round(window.innerWidth - r.right))
        });
      }
      return !open;
    });
  }, []);
  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (moreMenuRef.current?.contains(t) || moreBtnRef.current?.contains(t)) return;
      setMoreOpen(false);
    };
    const onResize = () => setMoreOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onResize);
    };
  }, [moreOpen]);
  const [, setHiReady] = useState(0);

  const allStructures = useMemo(
    () => [...muscles, ...bones, ...connective],
    [muscles, bones, connective]
  );

  const structureIndex = useMemo(() => buildPatternIndex(allStructures), [allStructures]);
  const jointIndex = useMemo(() => buildPatternIndex(joints), [joints]);

  useEffect(() => {
    const abort = new AbortController();
    fetch('/models/manifest.json', { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw new Error('Could not load anatomy model manifest.');
        return r.json();
      })
      .then((data: ModelManifest) => {
        // Manifest is same-origin, but validate shape + layer URLs anyway:
        // a tampered manifest must not point the loader at external files.
        const layerUrlsOk =
          isRecord(data?.layers) &&
          Object.values(data.layers).every(
            (l) =>
              isRecord(l) &&
              typeof l.url === 'string' &&
              /^\/models\/[a-z0-9-]+\.glb$/.test(l.url)
          );
        if (!data || !Array.isArray(data.nodes) || !layerUrlsOk) {
          throw new Error('Anatomy model manifest was malformed.');
        }
        setManifest(data);
        setLoadError(null);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setLoadError({ message: err.message });
      });
    return () => abort.abort();
  }, [manifestAttempt]);

  useEffect(() => {
    if (lang === 'hi') void loadHindi().then(() => setHiReady((c) => c + 1));
  }, [lang]);
  useEffect(() => {
    if ((selection || finderOpen || compareOpen || paletteOpen || quizOpen) && exercises.length === 0) {
      void import('./data/exercises.json').then((m) => setExercises(m.default as ExerciseRecord[]));
    }
  }, [selection, finderOpen, compareOpen, paletteOpen, quizOpen, exercises.length]);
  useEffect(() => {
    if ((selection || evidenceOpen || compareOpen) && evidence.length === 0) {
      void import('./data/evidence.json').then((m) => setEvidence(m.default as EvidenceCardRecord[]));
    }
  }, [selection, evidenceOpen, compareOpen, evidence.length]);
  useEffect(() => {
    if (quizOpen && quizQuestions.length === 0) {
      void import('./data/quiz.json').then((m) => setQuizQuestions(m.default as QuizQuestion[]));
    }
  }, [quizOpen, quizQuestions.length]);

  // Persist preferences (URL params still win on first load).
  useEffect(() => writeStored('mode', mode), [mode]);
  useEffect(() => writeStored('lang', lang), [lang]);
  useEffect(() => writeStored('layers-v2', layers), [layers]);
  useEffect(() => writeStored('theme-pref', themePref), [themePref]);
  useEffect(() => writeStored('showPins', showPins), [showPins]);
  useEffect(() => writeStored('bookmarks', bookmarks), [bookmarks]);
  useEffect(() => writeStored('recents', recents), [recents]);
  useEffect(() => writeStored('quality', quality), [quality]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const selectStructureRecord = useCallback(
    (structure: StructureRecord, clickedNodeName?: string) => {
      setRecents((prev) => pushRecent(prev, { kind: 'structure', id: structure.id }));
      setSelection({ kind: 'structure', structure, clickedNodeName });
      setLayers((prev) => {
        if (structure.layer === 'joints-ligaments') {
          return { ...prev, 'joints-capsules': true, ligaments: true };
        }
        if (structure.layer === 'tendons-fascia') {
          return structure.category === 'fascia'
            ? { ...prev, fascia: true }
            : { ...prev, tendons: true };
        }
        return { ...prev, [structure.layer]: true };
      });
      setSearchOpen(false);
      setLayersOpen(false);
      setFocusCounter((c) => c + 1);
    },
    []
  );

  const selectJointRecord = useCallback((joint: JointRecord, clickedNodeName?: string) => {
    setRecents((prev) => pushRecent(prev, { kind: 'joint', id: joint.id }));
    setSelection({ kind: 'joint', joint, clickedNodeName });
    setSearchOpen(false);
    setLayersOpen(false);
    viewerRef.current?.framePoint(joint.anchor);
  }, []);

  useEffect(() => {
    if (!manifest || allStructures.length === 0 || deepLinkAppliedRef.current) return;
    deepLinkAppliedRef.current = true;
    if (initialConfig.structureId) {
      const targetStruct = allStructures.find((item) => item.id === initialConfig.structureId);
      if (targetStruct) {
        selectStructureRecord(targetStruct);
      }
    } else if (initialConfig.jointId) {
      const targetJoint = joints.find((item) => item.id === initialConfig.jointId);
      if (targetJoint) {
        selectJointRecord(targetJoint);
      }
    }
  }, [allStructures, initialConfig, joints, manifest, selectJointRecord, selectStructureRecord]);


  const handleSelectMesh = useCallback(
    (nodeName: string) => {
      const matchedStruct = findRecordForNode(nodeName, structureIndex);

      if (quizOpen && quizTapArm && quizTapResult?.questionId !== quizTapArm.questionId) {
        const tappedId = matchedStruct?.id ?? nodeName;
        const tappedLabel = matchedStruct
          ? getStructureTitle(matchedStruct.id, matchedStruct.name, lang)
          : nodeName;
        const correct = matchedStruct?.id === quizTapArm.targetId;
        setQuizTapResult({
          questionId: quizTapArm.questionId,
          tappedStructureId: tappedId,
          tappedLabel,
          correct
        });
        setQuizHighlightId(correct ? tappedId : quizTapArm.targetId);
        return;
      }

      if (matchedStruct) {
        selectStructureRecord(matchedStruct, nodeName);
        return;
      }
      const matchedJoint = findRecordForNode(nodeName, jointIndex);
      if (matchedJoint) {
        selectJointRecord(matchedJoint, nodeName);
        return;
      }
      const mNode = manifest?.nodes.find((n) => n.nodeName === nodeName);
      if (mNode) {
        setSelection({ kind: 'raw-mesh', node: mNode });
        setSearchOpen(false);
        setLayersOpen(false);
        setFocusCounter((c) => c + 1);
      }
    },
    [
      jointIndex,
      lang,
      manifest,
      quizOpen,
      quizTapArm,
      quizTapResult,
      selectJointRecord,
      selectStructureRecord,
      structureIndex
    ]
  );

  const handleSelectJointId = useCallback(
    (jointId: string) => {
      const j = joints.find((item) => item.id === jointId);
      if (j) selectJointRecord(j);
    },
    [joints, selectJointRecord]
  );

  const handleSelectStructureId = useCallback(
    (structureId: string) => {
      const s = allStructures.find((item) => item.id === structureId);
      if (s) selectStructureRecord(s);
    },
    [allStructures, selectStructureRecord]
  );

  const heroRegionCounts = useMemo(() => {
    const counts: Partial<Record<HeroRegionId, number>> = {};
    for (const region of HERO_REGIONS) {
      counts[region.id] = muscles.filter((m) => region.dataRegions.includes(m.region)).length;
    }
    return counts;
  }, [muscles]);

  const closeHero = useCallback(() => {
    writeStored('hero-v1-dismissed', true);
    setHintDismissed(true);
    writeStored('welcome-v2-dismissed', true);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setHeroOpen(false);
      return;
    }
    setHeroLeaving(true);
    if (heroCloseTimer.current) window.clearTimeout(heroCloseTimer.current);
    heroCloseTimer.current = window.setTimeout(() => {
      heroCloseTimer.current = null;
      setHeroOpen(false);
      setHeroLeaving(false);
    }, 340);
  }, []);

  const enterFromHero = useCallback(
    (selectRegion = false) => {
      const region = HERO_REGIONS.find((r) => r.id === heroRegion);
      closeHero();
      if (selectRegion && region) {
        window.setTimeout(() => handleSelectStructureId(region.muscleId), 360);
      }
    },
    [closeHero, handleSelectStructureId, heroRegion]
  );

  const handleHeroRegion = useCallback((region: HeroRegion) => {
    setHeroRegion(region.id);
    setView(region.view);
  }, []);

  // Selecting anything (canvas tap, search, deep link) or starting the
  // quiz/tour retires the hero so it never covers the atlas.
  useEffect(() => {
    if (heroOpen && (selection || quizOpen || tourIndex !== null)) {
      writeStored('hero-v1-dismissed', true);
      setHeroOpen(false);
      setHeroLeaving(false);
    }
  }, [heroOpen, selection, quizOpen, tourIndex]);

  const selectedNodes = useMemo(() => {
    if (!manifest) return [];
    if (quizOpen && quizHighlightId) {
      const qs = allStructures.find((item) => item.id === quizHighlightId);
      if (qs) return findMatchingNodeNames(qs.meshPatterns, manifest, [qs.layer]);
    }
    if (heroOpen) {
      const region = HERO_REGIONS.find((r) => r.id === heroRegion);
      const preview = region ? allStructures.find((item) => item.id === region.muscleId) : undefined;
      if (preview) return findMatchingNodeNames(preview.meshPatterns, manifest, [preview.layer]);
    }
    if (!selection) return [];
    if (selection.kind === 'raw-mesh') return [selection.node.nodeName];
    if (selection.kind === 'joint') {
      return findMatchingNodeNames(selection.joint.meshPatterns, manifest, ['joints-ligaments', 'bones']);
    }
    return findMatchingNodeNames(selection.structure.meshPatterns, manifest, [selection.structure.layer]);
  }, [allStructures, heroOpen, heroRegion, manifest, quizHighlightId, quizOpen, selection]);

  const { highlightedOriginAttachments, highlightedInsertionAttachments } = useMemo(() => {
    if (!showAttachments || !manifest || selection?.kind !== 'structure') {
      return { highlightedOriginAttachments: [] as string[], highlightedInsertionAttachments: [] as string[] };
    }
    const origPats = selection.structure.originAttachmentPatterns ?? [];
    const insPats = selection.structure.insertionAttachmentPatterns ?? [];
    const legacyPats = selection.structure.attachmentPatterns ?? [];

    const orig = origPats.length > 0 ? findMatchingNodeNames(origPats, manifest, ['attachments']) : [];
    const ins = insPats.length > 0 ? findMatchingNodeNames(insPats, manifest, ['attachments']) : [];
    if (orig.length === 0 && ins.length === 0 && legacyPats.length > 0) {
      const legacy = findMatchingNodeNames(legacyPats, manifest, ['attachments']);
      return {
        highlightedOriginAttachments: legacy.filter((n) => /\.[o][0-9]*[rl]?$/i.test(n)),
        highlightedInsertionAttachments: legacy.filter((n) => /\.[e][0-9]*[rl]?$/i.test(n))
      };
    }
    return { highlightedOriginAttachments: orig, highlightedInsertionAttachments: ins };
  }, [manifest, selection, showAttachments]);

  const handleReset = useCallback(() => {
    setSelection(null);
    setIsolate(false);
    setHiddenNodes([]);
    setExplode(0);
    setAutoRotate(false);
    setShowAttachments(false);
    setLayers(DEFAULT_LAYERS);
    setView('three-quarter');
    setResetCounter((c) => c + 1);
  }, []);

  // URL deep linking (Phase 1 foundation, expanded in Phase 7)
  const buildShareUrl = useCallback(() => {
    const params = new URLSearchParams();
    params.set('m', mode);
    params.set('lang', lang);
    const activeLayers = (Object.keys(layers) as Array<keyof LayerToggleState>).filter((k) => layers[k]);
    params.set('l', activeLayers.join(','));
    if (selection?.kind === 'structure') params.set('s', selection.structure.id);
    else if (selection?.kind === 'joint') params.set('j', selection.joint.id);
    window.history.replaceState(null, '', `?${params.toString()}`);
    return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
  }, [lang, layers, mode, selection]);

  const handleCopyShareLink = useCallback(() => {
    void navigator.clipboard?.writeText(buildShareUrl()).catch(() => {});
    showToast(UI_STRINGS[lang].copied);
  }, [buildShareUrl, lang, showToast]);

  // Muscle share menu (DetailPanel header only): copy link always first, then platform share URLs,
  // plus the native share sheet as "More apps…" when available. A selected
  // structure/joint shares its deep link; otherwise the plain site URL so
  // link previews stay clean.
  const [shareOpen, setShareOpen] = useState(false);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const [sharePos, setSharePos] = useState<{ top: number; right: number }>({ top: 64, right: 12 });
  const shareData = useCallback(() => {
    const selectedName =
      selection?.kind === 'structure'
        ? getStructureTitle(selection.structure.id, selection.structure.name, lang)
        : selection?.kind === 'joint'
          ? getStructureTitle(selection.joint.id, selection.joint.name, lang)
          : null;
    const url = selectedName ? buildShareUrl() : 'https://www.ryvom.in';
    const text = selectedName
      ? lang === 'hi'
        ? `${selectedName} को 3D में देखें — Ryvom Atlas पर, मुफ़्त, हिंदी/English:`
        : `See ${selectedName} in 3D on Ryvom Atlas — free, English/Hindi:`
      : lang === 'hi'
        ? '3D body को छुओ, मांसपेशी समझो, सही एक्सरसाइज़ सीखो। मुफ़्त, हिंदी/English:'
        : 'Tap the 3D body, understand the muscle, learn the right exercise. Free, English/Hindi:';
    return { title: 'Ryvom Atlas — 3D Anatomy & Training', text, url };
  }, [buildShareUrl, lang, selection]);

  const [sharePayload, setSharePayload] = useState<{ title: string; text: string; url: string } | null>(null);
  const toggleShare = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setSharePos({
      top: Math.round(r.bottom + 8),
      right: Math.max(8, Math.round(window.innerWidth - r.right))
    });
    setSharePayload(shareData());
    setShareOpen((open) => !open);
  }, [shareData]);

  useEffect(() => {
    if (!shareOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (shareMenuRef.current?.contains(e.target as Node)) return;
      if ((e.target as HTMLElement).closest('[data-share-btn]')) return;
      setShareOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShareOpen(false);
    };
    const onResize = () => setShareOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [shareOpen]);

  const copyShareLink = useCallback(async () => {
    const { url } = sharePayload ?? shareData();
    setShareOpen(false);
    try {
      await navigator.clipboard.writeText(url);
      showToast(lang === 'hi' ? 'लिंक कॉपी हो गया! कहीं भी शेयर करें।' : 'Link copied! Share it anywhere.');
    } catch {
      showToast(url);
    }
  }, [lang, shareData, sharePayload, showToast]);

  const nativeShare = useCallback(async () => {
    setShareOpen(false);
    try {
      await navigator.share(sharePayload ?? shareData());
    } catch {
      // user dismissed the sheet
    }
  }, [shareData, sharePayload]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === '?' && !inInput) {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key === '/' && !inInput) {
        e.preventDefault();
        setSearchOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        setTimeout(() => searchInputRef.current?.focus(), 40);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setCreditsOpen(false);
        setReportContext(null);
        setEvidenceOpen(false);
        setCompareOpen(false);
        setQuizOpen(false);
        setQuizHighlightId(null);
        setQuizTapArm(null);
        setLayersOpen(false);
        setPaletteOpen(false);
        setFinderOpen(false);
        setShortcutsOpen(false);
        setMoreOpen(false);
        setTourIndex(null);
      } else if (!inInput && e.key.toLowerCase() === 'r') {
        handleReset();
      } else if (!inInput && e.key === 'ArrowLeft') {
        viewerRef.current?.nudgeOrbit(-0.18, 0);
      } else if (!inInput && e.key === 'ArrowRight') {
        viewerRef.current?.nudgeOrbit(0.18, 0);
      } else if (!inInput && e.key === 'ArrowUp') {
        viewerRef.current?.nudgeOrbit(0, -0.14);
      } else if (!inInput && e.key === 'ArrowDown') {
        viewerRef.current?.nudgeOrbit(0, 0.14);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleReset]);

  const selectionRef: SavedItemRef | null =
    selection?.kind === 'structure'
      ? { kind: 'structure', id: selection.structure.id }
      : selection?.kind === 'joint'
        ? { kind: 'joint', id: selection.joint.id }
        : null;
  const isBookmarked = Boolean(
    selectionRef && bookmarks.some((b) => b.kind === selectionRef.kind && b.id === selectionRef.id)
  );

  const handleToggleBookmark = useCallback(() => {
    if (!selectionRef) return;
    setBookmarks((prev) =>
      prev.some((b) => b.kind === selectionRef.kind && b.id === selectionRef.id)
        ? prev.filter((b) => !(b.kind === selectionRef.kind && b.id === selectionRef.id))
        : [selectionRef, ...prev].slice(0, 24)
    );
  }, [selection]);

  const handleReportError = useCallback(() => {
    const name =
      selection?.kind === 'structure'
        ? `${selection.structure.name} (${selection.structure.id})`
        : selection?.kind === 'joint'
          ? `${selection.joint.name} (${selection.joint.id})`
          : selection?.kind === 'raw-mesh'
            ? selection.node.nodeName
            : 'General feedback';
    // Open the in-app report modal instead of jumping straight to GitHub:
    // signed-out users hit a sign-in / "page not found" dead end there.
    setReportContext({ name, mode, lang, pageUrl: window.location.href });
  }, [lang, mode, selection]);

  const handleScreenshot = useCallback(() => {
    const strings = UI_STRINGS[lang];
    try {
      const viewer = viewerRef.current;
      if (!viewer) throw new Error('viewer not ready');
      const dataUrl = viewer.captureScreenshot();
      if (!dataUrl.startsWith('data:image/')) throw new Error('capture failed');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `ryvom-atlas-${selectionRef?.id ?? 'view'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast(strings.screenshotSaved);
    } catch {
      showToast(strings.screenshotFailed);
    }
  }, [lang, selection, showToast]);

  const startTour = useCallback(() => {
    setTourIndex(0);
    if (joints[0]) selectJointRecord(joints[0]);
  }, [joints, selectJointRecord]);

  const tourStep = useCallback(
    (dir: 1 | -1) => {
      setTourIndex((cur) => {
        if (cur === null) return cur;
        const next = Math.min(joints.length - 1, Math.max(0, cur + dir));
        if (joints[next]) selectJointRecord(joints[next]);
        return next;
      });
    },
    [joints, selectJointRecord]
  );

  const savedTitle = useCallback(
    (item: SavedItemRef): string => {
      const rec =
        item.kind === 'structure'
          ? allStructures.find((x) => x.id === item.id)
          : joints.find((x) => x.id === item.id);
      return rec ? getStructureTitle(rec.id, rec.name, lang) : item.id;
    },
    [allStructures, joints, lang]
  );

  const openSaved = useCallback(
    (item: SavedItemRef) => {
      if (item.kind === 'structure') handleSelectStructureId(item.id);
      else handleSelectJointId(item.id);
    },
    [handleSelectJointId, handleSelectStructureId]
  );

  const searchHits = useMemo(
    () => searchAtlas(query, allStructures, joints, manifest, 36),
    [allStructures, joints, manifest, query]
  );

  const t = UI_STRINGS[lang];
  const themeLabel =
    themePref === 'light' ? t.themeLight : themePref === 'dark' ? t.themeDark : t.themeAuto;
  const nextThemeLabel =
    themePref === 'light' ? t.themeDark : themePref === 'dark' ? t.themeAuto : t.themeLight;
  // Auto follows the system, so on a light system Light and Auto look the
  // same; the tooltip states the current mode and what a tap does next.
  const themeTooltip =
    lang === 'hi'
      ? `थीम: ${themeLabel}${themePref === 'auto' ? ' (सिस्टम के अनुसार)' : ''} — ${nextThemeLabel} के लिए टैप करें`
      : `Theme: ${themeLabel}${themePref === 'auto' ? ' (follows system)' : ''} — tap for ${nextThemeLabel}`;

  const paletteItems: PaletteItem[] = useMemo(
    () => [
      ...allStructures.map((st) => ({
        id: st.id,
        title: getStructureTitle(st.id, st.name, lang),
        subtitle: `${st.category} · ${st.region}`,
        kind: 'Structure' as const,
        run: () => handleSelectStructureId(st.id)
      })),
      ...joints.map((j) => ({
        id: j.id,
        title: getStructureTitle(j.id, j.name, lang),
        subtitle: `${j.jointType} joint`,
        kind: 'Joint' as const,
        run: () => handleSelectJointId(j.id)
      })),
      ...exercises.map((ex) => ({
        id: ex.id,
        title: ex.name,
        subtitle: `${ex.pattern} · ${ex.equipment}`,
        kind: 'Exercise' as const,
        run: () => {
          if (ex.primaryMuscleIds[0]) handleSelectStructureId(ex.primaryMuscleIds[0]);
        }
      })),
      { id: 'act-tour', title: 'Start joint tour', subtitle: 'Guided tour of 7 joints', kind: 'Action' as const, run: startTour },
      { id: 'act-finder', title: 'Exercise finder', subtitle: 'Filter 39 exercises', kind: 'Action' as const, run: () => setFinderOpen(true) },
      { id: 'act-quiz', title: 'Open quiz', subtitle: 'Anatomy quiz', kind: 'Action' as const, run: () => openQuiz('home') },
      { id: 'act-theme', title: 'Theme: Light / Dark / Auto', subtitle: `Current: ${themePref}`, kind: 'Action' as const, run: () => cycleTheme() },
      { id: 'act-shot', title: 'Save screenshot', subtitle: 'Download PNG of current view', kind: 'Action' as const, run: handleScreenshot },
      { id: 'act-shortcuts', title: 'Keyboard shortcuts', subtitle: 'All shortcuts', kind: 'Action' as const, run: () => setShortcutsOpen(true) }
    ],
    [allStructures, exercises, handleScreenshot, handleSelectJointId, handleSelectStructureId, joints, lang, openQuiz, startTour]
  );

  const quizPopupVisible =
    quizPopupReady &&
    quizPopupDismissedDate !== quizTodayKey &&
    quizDailyState !== 'done' &&
    !heroOpen && !selection && !quizOpen && tourIndex === null &&
    !layersOpen && !searchOpen && !moreOpen && !creditsOpen && !evidenceOpen &&
    !compareOpen && !paletteOpen && !finderOpen && !shortcutsOpen &&
    reportContext === null;
  useEffect(() => {
    if (!quizPopupVisible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissQuizPopup();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quizPopupVisible, dismissQuizPopup]);

  return (
    <div className="app-shell" data-theme={theme} data-mode={mode} data-hero={heroOpen || undefined}>
      <a className="skip-link" href="#atlas-search">{lang === 'hi' ? 'खोज पर जाएं' : 'Skip to search'}</a>
      <div className="sr-only" role="status" aria-live="polite">
        {selection?.kind === 'structure'
          ? `Selected ${selection.structure.name}`
          : selection?.kind === 'joint'
            ? `Selected ${selection.joint.name}`
            : ''}
      </div>
      {manifest && (
        <SceneCanvas
          manifest={manifest}
          joints={joints}
          viewerRef={viewerRef}
          state={{
            layers,
            selectedNodes,
            highlightedOriginAttachments,
            highlightedInsertionAttachments,
            hiddenNodes,
            isolate,
            ghostSkeleton,
            explode,
            autoRotate,
            view,
            resetCounter,
            focusCounter,
            inspectorOpen: Boolean(selection),
            showPins: showPins && !heroOpen,
            theme,
            quality,
            xray,
            heroMode: heroOpen
          }}
          onSelectMesh={handleSelectMesh}
          onSelectJoint={handleSelectJointId}
          onLoadingChange={setLoadingLayers}
          onProgress={(layer, ratio) =>
            setLoadProgress((prev) => {
              const next = { ...prev };
              if (ratio === null) delete next[layer];
              else next[layer] = ratio;
              return next;
            })
          }
          onError={(message, layer) => setLoadError({ message, layer })}
        />
      )}

      <header className="top-bar">
        <div className="brand-card panel-glass">
          <img className="brand-logo" src="/logo-mark.svg" alt="" aria-hidden="true" width={34} height={34} />
          <div className="brand-text">
          <div className="brand-row">
            <h1>{t.brandTitle}</h1>
            <span className="brand-tag">3D</span>
          </div>
          <span className="disclaimer-inline">{t.disclaimer}</span>
          </div>
        </div>

        <nav className="top-controls" aria-label={lang === 'hi' ? 'मुख्य नियंत्रण' : 'Primary controls'}>
          <button
            type="button"
            className={`nav-pill ${layersOpen ? 'is-active' : ''}`}
            onClick={() => { setLayersOpen((v) => !v); setSearchOpen(false); setMoreOpen(false); }}
            aria-label={t.layersBtn}
            aria-expanded={layersOpen}
          >
            <Layers size={17} />
            <span>{t.layersBtn}</span>
          </button>
          <button
            type="button"
            className={`nav-pill ${searchOpen ? 'is-active' : ''}`}
            onClick={() => {
              setSearchOpen((v) => !v);
              setLayersOpen(false);
              setMoreOpen(false);
              setTimeout(() => searchInputRef.current?.focus(), 20);
            }}
            aria-label={t.searchBtn}
          >
            <Search size={17} id="atlas-search" />
            <span>{t.searchBtn}</span>
          </button>
          <button
            type="button"
            className={`nav-pill ${quizOpen ? 'is-active' : ''}`}
            onClick={() => { openQuiz('home'); setMoreOpen(false); }}
            aria-label={t.quizBtn}
          >
            <HelpCircle size={17} />
            <span>{t.quizBtn}</span>
          </button>
          <button
            type="button"
            className={`nav-pill nav-secondary ${lang === 'hi' ? 'is-active' : ''}`}
            onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
            aria-label={lang === 'hi' ? 'भाषा बदलें: हिंदी / English' : 'Switch language between English and Hindi'}
          >
            <Languages size={17} />
            <span className="nav-optional">{lang === 'en' ? 'EN / हिं' : 'हिं / EN'}</span>
          </button>
          <button type="button" className="nav-pill nav-secondary" onClick={() => setCreditsOpen(true)} aria-label={t.creditsBtn}>
            <Info size={17} />
            <span className="nav-optional">{t.aboutBtn}</span>
          </button>
          <div className="more-wrap">
            <button
              ref={moreBtnRef}
              type="button"
              className={`nav-pill ${moreOpen ? 'is-active' : ''}`}
              onClick={toggleMore}
              aria-label={t.moreBtn}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
            >
              <MoreHorizontal size={17} />
              <span>{t.moreBtn}</span>
            </button>
            {moreOpen &&
              createPortal(
                <div
                  ref={moreMenuRef}
                  className="more-menu panel-glass"
                  role="menu"
                  aria-label={t.moreBtn}
                  data-theme={theme}
                  style={{ top: morePos.top, right: morePos.right }}
                >
                <button type="button" role="menuitem" onClick={() => { if (heroCloseTimer.current) { window.clearTimeout(heroCloseTimer.current); heroCloseTimer.current = null; } setTourIndex(null); setQuizOpen(false); setSelection(null); setHeroLeaving(false); setHeroOpen(true); setMoreOpen(false); }}>
                  <Info size={16} /> {lang === 'hi' ? 'होम' : 'Home'}
                  <small>{lang === 'hi' ? 'परिचय स्क्रीन फिर देखें' : 'See the intro screen again'}</small>
                </button>
                <button type="button" role="menuitem" className="more-mobile-only" onClick={() => { setLang((l) => (l === 'en' ? 'hi' : 'en')); setMoreOpen(false); }}>
                  <Languages size={16} /> {lang === 'en' ? 'हिंदी में देखें' : 'View in English'}
                  <small>Language / भाषा</small>
                </button>
                <button type="button" role="menuitem" className="more-mobile-only" onClick={() => { setCreditsOpen(true); setMoreOpen(false); }}>
                  <Info size={16} /> {t.aboutBtn}
                  <small>{lang === 'hi' ? 'Ryvom Atlas किसके लिए है' : 'What Ryvom Atlas is for'}</small>
                </button>
                <button type="button" role="menuitem" onClick={() => { setActiveEvidenceId(null); setEvidenceOpen(true); setMoreOpen(false); }}>
                  <FlaskConical size={16} /> {t.evidenceBtn}
                  <small>{lang === 'hi' ? 'शोध-आधारित प्रशिक्षण विज्ञान' : 'Peer-reviewed training science'}</small>
                </button>
                <button type="button" role="menuitem" onClick={() => { setCompareOpen(true); setMoreOpen(false); }}>
                  <ArrowLeftRight size={16} /> {t.compareBtn}
                  <small>{lang === 'hi' ? 'दो एक्सरसाइज़ साथ-साथ' : 'Two exercises side by side'}</small>
                </button>
                <button type="button" role="menuitem" onClick={() => { setFinderOpen(true); setMoreOpen(false); }}>
                  <Dumbbell size={16} /> {t.exercisesBtn}
                  <small>{lang === 'hi' ? 'मांसपेशी या उपकरण से खोजें' : 'Find by muscle or equipment'}</small>
                </button>
                <button type="button" role="menuitem" onClick={() => { if (tourIndex === null) startTour(); else setTourIndex(null); setMoreOpen(false); }}>
                  <Compass size={16} /> {t.tourBtn}
                  <small>{lang === 'hi' ? '7 जोड़ों का गाइडेड टूर' : 'Guided tour of 7 joints'}</small>
                </button>
                <button type="button" role="menuitem" onClick={() => { setPaletteOpen(true); setMoreOpen(false); }}>
                  <Keyboard size={16} /> {t.quickFind} <kbd>Ctrl K</kbd>
                  <small>{lang === 'hi' ? 'सब कुछ तेज़ी से खोजें' : 'Search everything fast'}</small>
                </button>
                <button type="button" role="menuitem" onClick={() => { setShortcutsOpen(true); setMoreOpen(false); }}>
                  <Keyboard size={16} /> {t.shortcutsBtn}
                  <small>{lang === 'hi' ? 'सभी शॉर्टकट' : 'All shortcuts'}</small>
                </button>
                <a role="menuitem" href="/privacy">
                  <Shield size={16} /> {lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}
                  <small>{lang === 'hi' ? 'आपका डेटा आपके डिवाइस पर' : 'Your data stays on your device'}</small>
                </a>
                <a role="menuitem" href="/terms">
                  <Info size={16} /> {lang === 'hi' ? 'उपयोग की शर्तें' : 'Terms of Use'}
                  <small>{lang === 'hi' ? 'केवल शिक्षा के लिए' : 'Educational use only'}</small>
                </a>
                </div>,
                document.body
              )}
          </div>
        </nav>

        {shareOpen && sharePayload &&
          createPortal(
            <div
              ref={shareMenuRef}
              className="more-menu panel-glass"
              role="menu"
              aria-label={lang === 'hi' ? 'शेयर करें' : 'Share'}
              data-theme={theme}
              style={{ top: sharePos.top, right: sharePos.right }}
            >
              <button type="button" role="menuitem" onClick={() => void copyShareLink()}>
                <Link2 size={16} /> {lang === 'hi' ? 'लिंक कॉपी करें' : 'Copy link'}
                <small className="share-url">{sharePayload.url.replace('https://', '')}</small>
              </button>
              <a role="menuitem" target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}
                href={`https://wa.me/?text=${encodeURIComponent(`${sharePayload.text} ${sharePayload.url}`)}`}>
                <MessageCircle size={16} /> WhatsApp
              </a>
              <a role="menuitem" target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}
                href={`https://t.me/share/url?url=${encodeURIComponent(sharePayload.url)}&text=${encodeURIComponent(sharePayload.text)}`}>
                <Send size={16} /> Telegram
              </a>
              <a role="menuitem" target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(sharePayload.text)}&url=${encodeURIComponent(sharePayload.url)}`}>
                <AtSign size={16} /> X
              </a>
              <a role="menuitem" target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(sharePayload.url)}`}>
                <Briefcase size={16} /> LinkedIn
              </a>
              <a role="menuitem" onClick={() => setShareOpen(false)}
                href={`mailto:?subject=${encodeURIComponent(sharePayload.title)}&body=${encodeURIComponent(`${sharePayload.text} ${sharePayload.url}`)}`}>
                <Mail size={16} /> {lang === 'hi' ? 'ईमेल' : 'Email'}
              </a>
              {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button type="button" role="menuitem" onClick={() => void nativeShare()}>
                  <Share2 size={16} /> {lang === 'hi' ? 'और ऐप्स…' : 'More apps…'}
                </button>
              )}
            </div>,
            document.body
          )}

        <button
          type="button"
          className="theme-toggle"
          onClick={cycleTheme}
          aria-label={themeTooltip}
          title={themeTooltip}
          data-theme-pref={themePref}
        >
          {themePref === 'light' ? (
            <Sun size={17} />
          ) : themePref === 'dark' ? (
            <Moon size={17} />
          ) : (
            <Monitor size={17} />
          )}
          <span className="theme-label">{themeLabel}</span>
        </button>
      </header>

      {manifest && (
        <LayersDrawer
          open={layersOpen}
          lang={lang}
          layers={layers}
          explode={explode}
          hiddenCount={hiddenNodes.length}
          loadingLayers={loadingLayers}
          manifest={manifest}
          onClose={() => setLayersOpen(false)}
          onToggleLayer={(key) =>
            setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
          }
          onSetPreset={(preset) => setLayers(preset)}
          onSetExplode={setExplode}
          onUnhideAll={() => setHiddenNodes([])}
          quality={quality}
          onSetQuality={setQuality}
          xray={xray}
          onSetXray={setXray}
        />
      )}

      {searchOpen && (
        <div className="search-popover panel-glass" role="search">
          <div className="search-input-wrap">
            <Search size={16} />
            <input
              ref={searchInputRef}
              autoFocus
              type="search"
              maxLength={80}
              value={query}
              onChange={(e) => setQuery(e.target.value.slice(0, 80))}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
            />
          </div>
          {query.trim() === '' && (bookmarks.length > 0 || recents.length > 0) && (
            <div className="saved-lists">
              {bookmarks.length > 0 && (
                <>
                  <div className="saved-head"><Bookmark size={13} /> {lang === 'hi' ? 'बुकमार्क' : 'Bookmarks'}</div>
                  {bookmarks.slice(0, 6).map((item) => (
                    <button key={`b-${item.kind}-${item.id}`} type="button" className="search-hit" onClick={() => openSaved(item)}>
                      <strong>{savedTitle(item)}</strong>
                      <span>{item.kind === 'joint' ? (lang === 'hi' ? 'जोड़' : 'Joint') : (lang === 'hi' ? 'संरचना' : 'Structure')} · {lang === 'hi' ? 'बुकमार्क' : 'bookmarked'}</span>
                    </button>
                  ))}
                </>
              )}
              {recents.length > 0 && (
                <>
                  <div className="saved-head"><History size={13} /> {lang === 'hi' ? 'हाल के' : 'Recent'}</div>
                  {recents.slice(0, 6).map((item) => (
                    <button key={`r-${item.kind}-${item.id}`} type="button" className="search-hit" onClick={() => openSaved(item)}>
                      <strong>{savedTitle(item)}</strong>
                      <span>{item.kind === 'joint' ? (lang === 'hi' ? 'जोड़' : 'Joint') : (lang === 'hi' ? 'संरचना' : 'Structure')} · {lang === 'hi' ? 'हाल का' : 'recent'}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
          <div className="search-results">
            {searchHits.length === 0 ? (
              <div className="search-hit">
                <span>
                  {getHiUiString(
                    'noSearchMatch',
                    'No structures found. Try "pectoralis", "clavicle", or "femur".',
                    lang
                  )}
                </span>
              </div>
            ) : (
              searchHits.map((hit) => (
                <button
                  key={`${hit.kind}-${hit.id}`}
                  type="button"
                  className="search-hit"
                  onClick={() => {
                    if (hit.kind === 'structure') handleSelectStructureId(hit.id);
                    else if (hit.kind === 'joint') handleSelectJointId(hit.id);
                    else if (hit.nodeName && hit.layer) {
                      setLayers((prev) => ({ ...prev, [hit.layer!]: true }));
                      handleSelectMesh(hit.nodeName);
                    }
                  }}
                >
                  <strong>{getStructureTitle(hit.id, hit.title, lang)}</strong>
                  <span>{hit.subtitle}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      <DetailPanel
        selection={tourIndex !== null || (quizOpen && quizTapArm) ? null : selection}
        mode={mode}
        lang={lang}
        isolate={isolate}
        ghostSkeleton={ghostSkeleton}
        showAttachments={showAttachments}
        exercises={exercises}
        joints={joints}
        evidence={evidence}
        onSetMode={setMode}
        onToggleIsolate={() => setIsolate((v) => !v)}
        onToggleGhostSkeleton={() => setGhostSkeleton((v) => !v)}
        onToggleAttachments={() => {
          setShowAttachments((v) => !v);
          setMode('medical');
        }}
        onHideSelected={() => {
          if (selectedNodes.length === 0) return;
          setHiddenNodes((prev) => [...new Set([...prev, ...selectedNodes])]);
          setSelection(null);
          setIsolate(false);
        }}
        onClose={() => {
          setSelection(null);
          setIsolate(false);
          setShareOpen(false);
        }}
        onSelectStructureById={handleSelectStructureId}
        onSelectJointById={handleSelectJointId}
        onOpenEvidenceId={(cid) => {
          setActiveEvidenceId(cid);
          setEvidenceOpen(true);
        }}
        onOpenComparePair={(eid) => {
          const second =
            exercises.find((e) => e.id !== eid && e.primaryMuscleIds[0] === exercises.find((x) => x.id === eid)?.primaryMuscleIds[0])?.id ??
            'dumbbell-chest-fly';
          setComparePair([eid, second]);
          setCompareOpen(true);
        }}
        onCopyShareLink={handleCopyShareLink}
        bookmarked={isBookmarked}
        onToggleBookmark={handleToggleBookmark}
        onReportError={handleReportError}
        onShare={toggleShare}
        shareOpen={shareOpen}
        adPreview={adPreview}
      />

      {heroOpen && (
        <HeroLanding
          lang={lang}
          leaving={heroLeaving}
          activeRegion={heroRegion}
          regionCounts={heroRegionCounts}
          adPreview={adPreview}
          onRegion={handleHeroRegion}
          onEnter={enterFromHero}
          onWatch={() => {
            closeHero();
            window.setTimeout(startTour, 380);
          }}
          onHotspot={(muscleId) => {
            closeHero();
            window.setTimeout(() => handleSelectStructureId(muscleId), 360);
          }}
          onSkip={closeHero}
        />
      )}
      {!heroOpen && !selection && !quizPopupVisible && <AdSlot placement="rail" lang={lang} preview={adPreview} />}

      <div className="camera-bar panel-glass" role="toolbar" aria-label={lang === 'hi' ? 'कैमरा नियंत्रण' : 'Camera controls'}>
        {(['three-quarter', 'front', 'side', 'back'] as CameraView[]).map((v) => (
          <button
            key={v}
            type="button"
            className={`cam-btn ${view === v ? 'is-active' : ''}`}
            aria-label={`${v === 'three-quarter' ? '3/4' : v} ${lang === 'hi' ? 'कैमरा दृश्य' : 'camera view'}`}
            onClick={() => {
              setView(v);
              setAutoRotate(false);
              viewerRef.current?.setCameraPreset(v);
            }}
          >
            <span className="desktop-only">
              {v === 'three-quarter' ? '3/4' : lang === 'hi' ? (v === 'front' ? 'सामने' : v === 'side' ? 'बगल' : 'पीछे') : v.charAt(0).toUpperCase() + v.slice(1)}
            </span>
            <span className="mobile-only">
              {v === 'three-quarter' ? '3/4' : lang === 'hi' ? (v === 'front' ? 'सा' : v === 'side' ? 'ब' : 'पी') : v.charAt(0).toUpperCase()}
            </span>
          </button>
        ))}
        <span className="cam-sep" />
        <button
          type="button"
          className="cam-btn"
          onClick={() => viewerRef.current?.zoomBy(0.8)}
          aria-label={lang === 'hi' ? 'ज़ूम इन' : 'Zoom in'} title={lang === 'hi' ? 'ज़ूम इन' : 'Zoom in'}
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          className="cam-btn"
          onClick={() => viewerRef.current?.zoomBy(1.25)}
          aria-label={lang === 'hi' ? 'ज़ूम आउट' : 'Zoom out'} title={lang === 'hi' ? 'ज़ूम आउट' : 'Zoom out'}
        >
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          className={`cam-btn ${autoRotate ? 'is-active' : ''}`}
          onClick={() => setAutoRotate((r) => !r)}
          aria-label={autoRotate ? (lang === 'hi' ? 'ऑटो-रोटेट रोकें' : 'Pause auto-rotate') : (lang === 'hi' ? 'ऑटो-रोटेट' : 'Auto-rotate')}
        >
          {autoRotate ? <Pause size={16} /> : <RotateCw size={16} />}
        </button>
        <button
          type="button"
          className={`cam-btn ${showPins ? 'is-active' : ''}`}
          onClick={() => setShowPins((v) => !v)}
          aria-label={showPins ? (lang === 'hi' ? 'जोड़ लेबल छिपाएं' : 'Hide joint labels') : (lang === 'hi' ? 'जोड़ लेबल दिखाएं' : 'Show joint labels')}
          aria-pressed={showPins}
        >
          <Tag size={16} />
        </button>
        <button type="button" className="cam-btn" onClick={handleScreenshot} aria-label={lang === 'hi' ? 'स्क्रीनशॉट सेव करें' : 'Save screenshot PNG'} title={lang === 'hi' ? 'स्क्रीनशॉट सेव करें' : 'Save screenshot'}>
          <Camera size={16} />
        </button>
        <button type="button" className="cam-btn" onClick={handleReset} aria-label={t.reset}>
          <RotateCcw size={16} />
          <span className="desktop-only">{t.reset}</span>
        </button>
      </div>

      {loadingLayers.length > 0 && (
        <div className="loading-toast panel-glass" role="status" aria-live="polite">
          <Activity size={15} />
          <span>
            {lang === 'hi' ? 'लोड हो रहा है' : 'Loading'}{' '}
            {loadingLayers
              .map((l) =>
                loadProgress[l] !== undefined ? `${l} ${Math.round(loadProgress[l]! * 100)}%` : l
              )
              .join(', ')}
            …
          </span>
          <span className="load-bar" aria-hidden="true">
            <span
              style={{
                width: `${Math.round(
                  (loadingLayers.reduce((sum, l) => sum + (loadProgress[l] ?? 0.15), 0) /
                    Math.max(1, loadingLayers.length)) *
                    100
                )}%`
              }}
            />
          </span>
        </div>
      )}

      {!manifest && !loadError && (
        <div className="loading-toast panel-glass" role="status" aria-live="polite">
          <Activity size={15} />
          <span>{lang === 'hi' ? 'एनाटॉमी एटलस लोड हो रहा है…' : 'Loading anatomy atlas…'}</span>
          <span className="load-bar" aria-hidden="true"><span style={{ width: '35%' }} /></span>
        </div>
      )}

      {shareToast && (
        <div className="loading-toast share-toast panel-glass" role="status">
          <span>{shareToast}</span>
        </div>
      )}

      {loadError && (
        <div className="loading-toast error-toast panel-glass" role="alert">
          <span>{loadError.message}</span>
          <button
            type="button"
            className="toast-action"
            onClick={() => {
              const layer = loadError.layer;
              setLoadError(null);
              if (layer && viewerRef.current) viewerRef.current.retryLayers([layer]);
              else if (!manifest) setManifestAttempt((c) => c + 1);
              else if (layer) setLayers((prev) => ({ ...prev }));
            }}
          >
            Retry
          </button>
          <button type="button" className="toast-action" onClick={() => setLoadError(null)} aria-label="Dismiss error">
            <X size={14} />
          </button>
        </div>
      )}

      {!hintDismissed && !heroOpen && !quizPopupVisible && !selection && !quizOpen && tourIndex === null &&
        !layersOpen && !searchOpen && !moreOpen && !creditsOpen && !evidenceOpen &&
        !compareOpen && !paletteOpen && !finderOpen && !shortcutsOpen &&
        reportContext === null && (
        <div className="welcome-card panel-glass" role="note" aria-label={lang === 'hi' ? 'शुरुआत' : 'Getting started'}>
          <div className="welcome-head">
            <img className="hint-logo" src="/logo-mark.svg" alt="" aria-hidden="true" width={28} height={28} />
            <strong>{lang === 'hi' ? 'शुरू करें' : 'New here?'}</strong>
            <button
              type="button"
              className="icon-btn welcome-close"
              aria-label={lang === 'hi' ? 'स्वागत बंद करें' : 'Dismiss welcome'}
              onClick={() => {
                setHintDismissed(true);
                writeStored('welcome-v2-dismissed', true);
              }}
            >
              <X size={15} />
            </button>
          </div>
          <p>{lang === 'hi' ? 'घुमाने के लिए खींचें, किसी मांसपेशी पर टैप करें।' : 'Drag to rotate. Tap any muscle to see what it does and how to train it.'}</p>
          <div className="starter-chips">
            <button type="button" className="starter-chip" onClick={() => handleSelectStructureId('pectoralis-major')}>
              {lang === 'hi' ? 'छाती देखें' : 'Try: Chest'}
            </button>
            <button type="button" className="starter-chip" onClick={() => handleSelectStructureId('biceps-brachii')}>
              {lang === 'hi' ? 'बाइसेप्स देखें' : 'Try: Biceps'}
            </button>
            <button type="button" className="starter-chip" onClick={() => openQuiz('home')}>
              {lang === 'hi' ? 'क्विज़ लें' : 'Take the quiz'}
            </button>
          </div>
        </div>
      )}

      {quizPopupVisible && (
        <div
          className="quiz-popup panel-glass"
          role="dialog"
          aria-modal="false"
          aria-labelledby="quiz-popup-title"
          aria-describedby="quiz-popup-desc"
        >
          <div className="quiz-popup-head">
            <span className="quiz-popup-badge" aria-hidden="true">🏆</span>
            <strong id="quiz-popup-title">
              {lang === 'hi' ? 'रोज़ का Body Quiz आ गया है!' : 'Daily Body Quiz is live!'}
            </strong>
            <button
              type="button"
              className="icon-btn quiz-popup-close"
              aria-label={lang === 'hi' ? 'क्विज़ पॉपअप बंद करें' : 'Dismiss quiz popup'}
              onClick={dismissQuizPopup}
            >
              <X size={15} />
            </button>
          </div>
          <p id="quiz-popup-desc">
            {lang === 'hi'
              ? `क्विज़ #${dailyDayNumber(quizTodayKey)} · 5 सवाल · 1 मौका · अंक कमाएँ और लीडरबोर्ड में आगे बढ़ें`
              : `Quiz #${dailyDayNumber(quizTodayKey)} · 5 questions · 1 attempt · earn points & climb the leaderboard`}
          </p>
          <div className="quiz-popup-actions">
            <button
              type="button"
              className="quiz-popup-play"
              onClick={() => { dismissQuizPopup(); openQuiz('home'); }}
            >
              <Play size={15} aria-hidden="true" />
              {quizDailyState === 'in-progress'
                ? (lang === 'hi' ? 'आज का क्विज़ जारी रखें' : "Resume today's quiz")
                : (lang === 'hi' ? 'आज का क्विज़ खेलें' : "Play today's quiz")}
            </button>
            <button
              type="button"
              className="quiz-popup-board"
              onClick={() => { dismissQuizPopup(); openQuiz('leaderboard'); }}
            >
              <Trophy size={15} aria-hidden="true" />
              {lang === 'hi' ? 'लीडरबोर्ड देखें' : 'See leaderboard'}
            </button>
            <button type="button" className="quiz-popup-later" onClick={dismissQuizPopup}>
              {lang === 'hi' ? 'बाद में' : 'Later'}
            </button>
          </div>
        </div>
      )}

      {tourIndex !== null && joints[tourIndex] && (
        <div className="tour-card panel-glass" role="dialog" aria-label="Guided joint tour">
          <div className="tour-head">
            <span className="eyebrow">JOINT TOUR · {tourIndex + 1} / {joints.length}</span>
            <button type="button" className="icon-btn" onClick={() => setTourIndex(null)} aria-label="Exit tour">
              <X size={16} />
            </button>
          </div>
          <h2>{getStructureTitle(joints[tourIndex].id, joints[tourIndex].name, lang)}</h2>
          <p>{joints[tourIndex].generalSummary}</p>
          <div className="tour-actions">
            <button type="button" className="action-chip" onClick={() => tourStep(-1)} disabled={tourIndex === 0}>
              <ChevronLeft size={15} /> Prev
            </button>
            <button
              type="button"
              className="action-chip is-active"
              onClick={() => (tourIndex + 1 >= joints.length ? setTourIndex(null) : tourStep(1))}
            >
              {tourIndex + 1 >= joints.length ? 'Finish' : 'Next'} <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
      <ReportModal
        open={reportContext !== null}
        context={reportContext}
        onClose={() => setReportContext(null)}
      />

      <CreditsModal
        open={creditsOpen}
        manifest={manifest}
        lang={lang}
        onClose={() => setCreditsOpen(false)}
      />

      <EvidenceModal
        open={evidenceOpen}
        lang={lang}
        evidence={evidence}
        structures={allStructures}
        activeEvidenceId={activeEvidenceId}
        onClose={() => setEvidenceOpen(false)}
        onSelectStructureById={handleSelectStructureId}
      />

      <CompareModal
        open={compareOpen}
        lang={lang}
        exercises={exercises}
        structures={allStructures}
        joints={joints}
        evidence={evidence}
        initialPair={comparePair}
        onClose={() => setCompareOpen(false)}
        onSelectStructureById={handleSelectStructureId}
        onSelectJointById={handleSelectJointId}
        onOpenEvidenceId={(cid) => {
          setActiveEvidenceId(cid);
          setEvidenceOpen(true);
        }}
      />

      <QuizModal
        open={quizOpen}
        initialScreen={quizInitialScreen}
        lang={lang}
        muscles={muscles}
        exercises={exercises}
        curated={quizQuestions}
        tapResult={quizTapResult}
        onArmTap={(arm) => {
          setQuizTapArm(arm);
          if (!arm) setQuizHighlightId(null);
        }}
        onHintFrame={(targetId) => {
          const st = allStructures.find((x) => x.id === targetId);
          if (!st || !manifest) return;
          setLayers((prev) => {
            if (st.layer === 'tendons-fascia') {
              return st.category === 'fascia' ? { ...prev, fascia: true } : { ...prev, tendons: true };
            }
            if (st.layer === 'joints-ligaments') {
              return { ...prev, 'joints-capsules': true, ligaments: true };
            }
            return { ...prev, [st.layer]: true, fascia: false };
          });
          const nodes = findMatchingNodeNames(st.meshPatterns, manifest, [st.layer]);
          if (nodes.length > 0) viewerRef.current?.frameNodes(nodes, false);
        }}
        onInspectTarget={(targetId) => {
          setQuizOpen(false);
          setQuizHighlightId(null);
          setQuizTapArm(null);
          handleSelectStructureId(targetId);
        }}
        onClose={() => {
          setQuizOpen(false);
          setQuizHighlightId(null);
          setQuizTapArm(null);
        }}
      />

      <CommandPalette open={paletteOpen} items={paletteItems} onClose={() => setPaletteOpen(false)} />
      <ExerciseFinder
        open={finderOpen}
        lang={lang}
        exercises={exercises}
        structures={allStructures}
        onClose={() => setFinderOpen(false)}
        onPickExercise={(ex) => {
          setFinderOpen(false);
          if (ex.primaryMuscleIds[0]) handleSelectStructureId(ex.primaryMuscleIds[0]);
        }}
      />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      </Suspense>
    </div>
  );
}
