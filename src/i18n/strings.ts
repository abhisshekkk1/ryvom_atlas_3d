export type LangCode = 'en' | 'hi';

export const UI_STRINGS: Record<
  LangCode,
  {
    brandTitle: string;
    brandTagline: string;
    disclaimer: string;
    modeGeneral: string;
    modeTrainer: string;
    modeMedical: string;
    searchPlaceholder: string;
    layersBtn: string;
    evidenceBtn: string;
    quizBtn: string;
    compareBtn: string;
    creditsBtn: string;
    isolate: string;
    unisolate: string;
    hide: string;
    showHidden: string;
    reset: string;
    ghostSkeleton: string;
    attachments3d: string;
    aiCheckedBadge: string;
    expertReviewedBadge: string;
    needsReviewBadge: string;
    whatItDoes: string;
    bestExercises: string;
    commonMistakes: string;
    programming: string;
    formCues: string;
    regressions: string;
    progressions: string;
    alternatives: string;
    origin: string;
    insertion: string;
    nerveSupply: string;
    bloodSupply: string;
    actions: string;
    clinicalNotes: string;
    relatedJoints: string;
    movementsAndMuscles: string;
    formInLifts: string;
    sources: string;
    copyLink: string;
    copied: string;
    searchBtn: string;
    aboutBtn: string;
    moreBtn: string;
    exercisesBtn: string;
    tourBtn: string;
    quickFind: string;
    shortcutsBtn: string;
    themeLight: string;
    themeDark: string;
    themeAuto: string;
    screenshotSaved: string;
    screenshotFailed: string;
  }
> = {
  en: {
    brandTitle: 'Ryvom Atlas',
    brandTagline: 'Interactive 3D Anatomy & Training',
    disclaimer: 'Educational resource only — not medical advice.',
    modeGeneral: 'General',
    modeTrainer: 'Trainer',
    modeMedical: 'Medical',
    searchPlaceholder: 'Search muscles, joints, bones, or exercises…',
    layersBtn: 'Layers',
    evidenceBtn: 'Evidence',
    quizBtn: 'Quiz',
    compareBtn: 'Compare',
    creditsBtn: 'About & Credits',
    isolate: 'Isolate',
    unisolate: 'Show Context',
    hide: 'Hide',
    showHidden: 'Unhide all',
    reset: 'Reset',
    ghostSkeleton: 'Ghost skeleton',
    attachments3d: '3D Origin & Insertion',
    aiCheckedBadge: 'AI-checked vs cited sources · Not clinician-reviewed',
    expertReviewedBadge: 'Reviewed by specialist',
    needsReviewBadge: 'Needs review — verification incomplete',
    whatItDoes: 'What it does',
    bestExercises: 'Best exercises',
    commonMistakes: 'Common mistakes',
    programming: 'Training guidelines',
    formCues: 'Form cues',
    regressions: 'Regressions',
    progressions: 'Progressions',
    alternatives: 'Alternatives',
    origin: 'Origin',
    insertion: 'Insertion',
    nerveSupply: 'Nerve supply',
    bloodSupply: 'Blood supply',
    actions: 'Actions',
    clinicalNotes: 'Clinical & functional notes',
    relatedJoints: 'Related joints',
    movementsAndMuscles: 'Movements & prime movers',
    formInLifts: 'Form in major lifts',
    sources: 'Verified sources',
    copyLink: 'Share link',
    copied: 'Link copied',
    searchBtn: 'Search',
    aboutBtn: 'About',
    moreBtn: 'More',
    exercisesBtn: 'Exercises',
    tourBtn: 'Joint tour',
    quickFind: 'Quick find',
    shortcutsBtn: 'Keyboard shortcuts',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeAuto: 'Auto',
    screenshotSaved: 'Screenshot saved',
    screenshotFailed: 'Screenshot failed — please try again'
  },
  hi: {
    brandTitle: 'Ryvom Atlas',
    brandTagline: '3D शरीर रचना और प्रशिक्षण गाइड',
    disclaimer: 'केवल शैक्षिक जानकारी — यह चिकित्सकीय सलाह नहीं है।',
    modeGeneral: 'सामान्य (General)',
    modeTrainer: 'ट्रेनर (Trainer)',
    modeMedical: 'मेडिकल (Medical)',
    searchPlaceholder: 'मांसपेशी, जोड़, हड्डी या एक्सरसाइज़ खोजें…',
    layersBtn: 'परतें',
    evidenceBtn: 'शोध',
    quizBtn: 'क्विज़',
    compareBtn: 'तुलना',
    creditsBtn: 'परिचय व स्रोत',
    isolate: 'अलग देखें',
    unisolate: 'संदर्भ दिखाएं',
    hide: 'छिपाएं',
    showHidden: 'सभी दिखाएं',
    reset: 'रीसेट',
    ghostSkeleton: 'हल्का कंकाल',
    attachments3d: '3D उत्पत्ति व जुड़ाव',
    aiCheckedBadge: 'संदर्भों से AI-जाँचित · डॉक्टर द्वारा समीक्षित नहीं',
    expertReviewedBadge: 'विशेषज्ञ द्वारा समीक्षित',
    needsReviewBadge: 'समीक्षा आवश्यक',
    whatItDoes: 'यह क्या करता है',
    bestExercises: 'प्रमुख एक्सरसाइज़',
    commonMistakes: 'आम गलतियाँ',
    programming: 'सेट, रेप्स और आवृत्ति',
    formCues: 'फॉर्म संकेत (Cues)',
    regressions: 'आसान विकल्प (Regressions)',
    progressions: 'कठिन स्तर (Progressions)',
    alternatives: 'वैकल्पिक अभ्यास',
    origin: 'उत्पत्ति (Origin)',
    insertion: 'जुड़ाव (Insertion)',
    nerveSupply: 'तंत्रिका आपूर्ति (Nerve)',
    bloodSupply: 'रक्त आपूर्ति (Blood)',
    actions: 'मुख्य क्रियाएं (Actions)',
    clinicalNotes: 'क्लिनिकल व कार्यात्मक नोट्स',
    relatedJoints: 'संबंधित जोड़',
    movementsAndMuscles: 'गतियाँ व मुख्य मांसपेशियाँ',
    formInLifts: 'प्रमुख लिफ्ट्स में फॉर्म',
    sources: 'सत्यापित संदर्भ',
    copyLink: 'लिंक शेयर करें',
    copied: 'लिंक कॉपी हुआ',
    searchBtn: 'खोजें',
    aboutBtn: 'परिचय',
    moreBtn: 'और',
    exercisesBtn: 'एक्सरसाइज़',
    tourBtn: 'जोड़ टूर',
    quickFind: 'तेज़ खोज',
    shortcutsBtn: 'कीबोर्ड शॉर्टकट',
    themeLight: 'हल्का',
    themeDark: 'गहरा',
    themeAuto: 'अपने आप',
    screenshotSaved: 'स्क्रीनशॉट सेव हुआ',
    screenshotFailed: 'स्क्रीनशॉट नहीं बन पाया — फिर कोशिश करें'
  }
};
