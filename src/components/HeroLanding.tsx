import { useEffect, useState } from 'react';
import { ArrowRight, Play, X } from 'lucide-react';
import type { LangCode } from '../i18n/strings';
import type { CameraView } from '../types/anatomy';
import { AdSlot } from './AdSlot';

export type HeroRegionId = 'chest' | 'back' | 'legs' | 'arms' | 'shoulders' | 'core';

export interface HeroRegion {
  id: HeroRegionId;
  /** Representative muscle highlighted as the region preview. */
  muscleId: string;
  view: CameraView;
  /** Data regions counted for the honest muscle count on the card. */
  dataRegions: string[];
  label: { en: string; hi: string };
  tagline: { en: string; hi: string };
}

export const HERO_REGIONS: HeroRegion[] = [
  { id: 'chest', muscleId: 'pectoralis-major', view: 'front', dataRegions: ['chest'], label: { en: 'Chest', hi: 'छाती' }, tagline: { en: 'Best place to start', hi: 'शुरुआत के लिए सबसे अच्छा' } },
  { id: 'back', muscleId: 'latissimus-dorsi', view: 'back', dataRegions: ['back'], label: { en: 'Back', hi: 'पीठ' }, tagline: { en: 'Pull stronger', hi: 'मज़बूत पुल के लिए' } },
  { id: 'legs', muscleId: 'rectus-femoris', view: 'front', dataRegions: ['thigh', 'lower-leg'], label: { en: 'Legs', hi: 'पैर' }, tagline: { en: 'Your biggest muscles', hi: 'सबसे बड़ी मांसपेशियाँ' } },
  { id: 'arms', muscleId: 'biceps-brachii', view: 'front', dataRegions: ['arms', 'forearms'], label: { en: 'Arms', hi: 'बाँहें' }, tagline: { en: 'Curls and presses', hi: 'कर्ल और प्रेस' } },
  { id: 'shoulders', muscleId: 'deltoid', view: 'front', dataRegions: ['shoulders'], label: { en: 'Shoulders', hi: 'कंधे' }, tagline: { en: 'Width and stability', hi: 'चौड़ाई और स्थिरता' } },
  { id: 'core', muscleId: 'rectus-abdominis', view: 'front', dataRegions: ['core'], label: { en: 'Core', hi: 'कोर' }, tagline: { en: 'Brace every lift', hi: 'हर लिफ़्ट का सहारा' } }
];

const ROTATING: Record<LangCode, string[]> = {
  en: ['muscles', 'bones', 'joints', 'quiz'],
  hi: ['मांसपेशियाँ', 'हड्डियाँ', 'जोड़', 'क्विज़']
};

interface Props {
  lang: LangCode;
  leaving: boolean;
  activeRegion: HeroRegionId;
  /** Real muscle-record counts per region id, from the site's own data. */
  regionCounts: Partial<Record<HeroRegionId, number>>;
  adPreview: boolean;
  onRegion: (region: HeroRegion) => void;
  onEnter: (selectRegion?: boolean) => void;
  onWatch: () => void;
  onHotspot: (muscleId: string) => void;
  onSkip: () => void;
}

export function HeroLanding({
  lang,
  leaving,
  activeRegion,
  regionCounts,
  adPreview,
  onRegion,
  onEnter,
  onWatch,
  onHotspot,
  onSkip
}: Props) {
  const [wordIndex, setWordIndex] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(
      () => setWordIndex((i) => (i + 1) % ROTATING[lang].length),
      2600
    );
    return () => window.clearInterval(timer);
  }, [lang]);

  const hi = lang === 'hi';
  const word = ROTATING[lang][wordIndex % ROTATING[lang].length];

  return (
    <section
      className={`hero${leaving ? ' is-leaving' : ''}`}
      aria-label={hi ? 'Ryvom Atlas परिचय' : 'Ryvom Atlas introduction'}
    >
      <div className="hero-glow" aria-hidden="true" />

      <button
        type="button"
        className="hero-skip"
        onClick={onSkip}
        aria-label={hi ? 'परिचय छोड़ें' : 'Skip introduction'}
      >
        <X size={16} aria-hidden="true" />
        <span>{hi ? 'छोड़ें' : 'Skip'}</span>
      </button>

      <div className="hero-copy">
        <h2 className="hero-headline">
          {hi ? (
            <>
              अपनी
              <br />
              <span className="hero-word" key={word}>{word}</span> खोजें
              <span className="hero-period">।</span>
            </>
          ) : (
            <>
              Explore your
              <br />
              <span className="hero-word" key={word}>{word}</span>
              <span className="hero-period">.</span>
            </>
          )}
        </h2>
        <p className="hero-sub">
          {hi
            ? '3D body को छुओ। मांसपेशी समझो। सही एक्सरसाइज़ सीखो।'
            : 'Tap the 3D body. Understand the muscle. Learn the right exercise.'}
        </p>
        <div className="hero-actions">
          <button type="button" className="hero-cta" onClick={() => onEnter()}>
            {hi ? 'खोजना शुरू करें' : 'Start exploring'}
            <span className="hero-cta-arrow" aria-hidden="true"><ArrowRight size={16} /></span>
          </button>
          <button type="button" className="hero-watch" onClick={onWatch}>
            <Play size={15} aria-hidden="true" />
            {hi ? 'देखें कैसे काम करता है' : 'Watch how it works'}
          </button>
        </div>
        <ul className="hero-stats" aria-label={hi ? 'साइट के तथ्य' : 'Site facts'}>
          <li><strong>1,373</strong> {hi ? 'संरचनाएँ' : 'structures'}</li>
          <li><strong>82</strong> {hi ? 'मांसपेशियाँ' : 'muscles'}</li>
          <li><strong>39</strong> {hi ? 'एक्सरसाइज़' : 'exercises'}</li>
          <li>{hi ? 'मुफ़्त · साइन-अप नहीं' : 'Free · No sign-up'}</li>
        </ul>
        <p className="hero-disclaimer">
          {hi
            ? 'केवल शिक्षा के लिए — चिकित्सा सलाह नहीं।'
            : 'Educational only — not medical advice.'}
        </p>
      </div>

      {/* Floating glass hotspots over the model; tap opens that muscle. */}
      {activeRegion === 'back' ? (
        <button
          type="button"
          className="hero-hotspot hero-hotspot-pec"
          onClick={() => onHotspot('latissimus-dorsi')}
          aria-label={hi ? 'Latissimus dorsi खोलें' : 'Open Latissimus dorsi'}
        >
          <span className="hero-hotspot-dot" aria-hidden="true" />
          <span className="hero-hotspot-text">
            <strong>Latissimus dorsi</strong>
            <small>{hi ? '— खींचती है' : '— pulls'}</small>
          </span>
        </button>
      ) : (
        <>
      <button
        type="button"
        className="hero-hotspot hero-hotspot-pec"
        onClick={() => onHotspot('pectoralis-major')}
        aria-label={hi ? 'Pectoralis major खोलें' : 'Open Pectoralis major'}
      >
        <span className="hero-hotspot-dot" aria-hidden="true" />
        <span className="hero-hotspot-text">
          <strong>Pectoralis major</strong>
          <small>{hi ? '— धकेलती है' : '— pushes'}</small>
        </span>
      </button>
      <button
        type="button"
        className="hero-hotspot hero-hotspot-biceps"
        onClick={() => onHotspot('biceps-brachii')}
        aria-label={hi ? 'Biceps brachii खोलें' : 'Open Biceps brachii'}
      >
        <span className="hero-hotspot-dot" aria-hidden="true" />
        <span className="hero-hotspot-text">
          <strong>Biceps brachii</strong>
          <small>{hi ? '— कर्ल करती है' : '— curls'}</small>
        </span>
      </button>
        </>
      )}

      <nav
        className="hero-selector"
        aria-label={hi ? 'शरीर का हिस्सा चुनें' : 'Choose a body region'}
      >
        {HERO_REGIONS.map((region) => {
          const active = region.id === activeRegion;
          const count = regionCounts[region.id];
          return (
            <button
              key={region.id}
              type="button"
              className={`hero-card${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => (active ? onEnter(true) : onRegion(region))}
            >
              <span className="hero-card-label">{region.label[lang]}</span>
              <span className="hero-card-sub" aria-hidden={!active}>
                {count !== undefined && (
                  <>
                    {count} {hi ? 'मांसपेशियाँ' : 'muscles'} ·{' '}
                  </>
                )}
                {region.tagline[lang]}
              </span>
              <span className="hero-card-arrow" aria-hidden="true">
                <ArrowRight size={16} />
              </span>
            </button>
          );
        })}
      </nav>

      <AdSlot placement="hero-strip" lang={lang} preview={adPreview} />
    </section>
  );
}
