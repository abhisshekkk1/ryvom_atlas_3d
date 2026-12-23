import { Layers, RotateCcw, X } from 'lucide-react';
import { getLayerLabel, getPresetLabel } from '../i18n/localize';
import type { LangCode } from '../i18n/strings';
import { DEFAULT_LAYERS, type LayerToggleState } from '../utils/structureLookup';
import type { LayerId, ModelManifest } from '../types/anatomy';

interface Props {
  open: boolean;
  lang: LangCode;
  layers: LayerToggleState;
  explode: number;
  hiddenCount: number;
  loadingLayers: LayerId[];
  manifest: ModelManifest;
  onClose: () => void;
  onToggleLayer: (key: keyof LayerToggleState) => void;
  onSetPreset: (preset: LayerToggleState) => void;
  onSetExplode: (val: number) => void;
  onUnhideAll: () => void;
  quality: 'auto' | 'high' | 'balanced';
  onSetQuality: (q: 'auto' | 'high' | 'balanced') => void;
  xray: number;
  onSetXray: (val: number) => void;
}

const LAYER_ITEMS: Array<{
  key: keyof LayerToggleState;
  label: string;
  dot: string;
  glb?: LayerId;
}> = [
  { key: 'muscles-superficial', label: 'Muscles (Superficial)', dot: '#b93836', glb: 'muscles-superficial' },
  { key: 'muscles-deep', label: 'Muscles (Deep)', dot: '#7f2428', glb: 'muscles-deep' },
  { key: 'bones', label: 'Bones & Cartilage', dot: '#d8ceb4', glb: 'bones' },
  { key: 'joints-capsules', label: 'Joints & Capsules', dot: '#669eb3', glb: 'joints-ligaments' },
  { key: 'ligaments', label: 'Ligaments', dot: '#cfc4aa', glb: 'joints-ligaments' },
  { key: 'tendons', label: 'Tendons & Retinacula', dot: '#ded7c8', glb: 'tendons-fascia' },
  { key: 'fascia', label: 'Fascia & Bursae', dot: '#94a3b8', glb: 'tendons-fascia' },
  { key: 'attachments', label: 'Origin / Insertion', dot: '#0284c7', glb: 'attachments' },
  { key: 'jointPins', label: 'Joint Hotspot Pins', dot: '#38bdf8' }
];

export function LayersDrawer({
  open,
  lang,
  layers,
  explode,
  hiddenCount,
  loadingLayers,
  manifest,
  onClose,
  onToggleLayer,
  onSetPreset,
  onSetExplode,
  onUnhideAll,
  quality,
  onSetQuality,
  xray,
  onSetXray
}: Props) {
  return (
    <aside
      className={`layers-drawer panel-glass ${open ? 'is-open' : ''}`}
      aria-label={lang === 'hi' ? 'शरीर की परतें' : 'Anatomy layers'}
    >
      <div className="drawer-header">
        <div className="drawer-title">
          <Layers size={16} />
          <span>{lang === 'hi' ? 'शरीर की परतें' : 'Anatomical Layers'}</span>
        </div>
        <button
          type="button"
          className="icon-btn mobile-only"
          onClick={onClose}
          aria-label={lang === 'hi' ? 'परतें बंद करें' : 'Close layers'}
        >
          <X size={18} />
        </button>
      </div>

      <div className="preset-row" role="group" aria-label={lang === 'hi' ? 'परत प्रीसेट' : 'Layer presets'}>
        <button
          type="button"
          className="preset-chip"
          onClick={() => onSetPreset(DEFAULT_LAYERS)}
        >
          {getPresetLabel('athletic', 'Athletic', lang)}
        </button>
        <button
          type="button"
          className="preset-chip"
          onClick={() =>
            onSetPreset({
              'muscles-superficial': false,
              'muscles-deep': true,
              bones: true,
              'joints-capsules': false,
              ligaments: false,
              tendons: false,
              fascia: false,
              attachments: false,
              jointPins: true
            })
          }
        >
          {getPresetLabel('deepCore', 'Deep Core', lang)}
        </button>
        <button
          type="button"
          className="preset-chip"
          onClick={() =>
            onSetPreset({
              'muscles-superficial': false,
              'muscles-deep': false,
              bones: true,
              'joints-capsules': true,
              ligaments: true,
              tendons: false,
              fascia: false,
              attachments: false,
              jointPins: true
            })
          }
        >
          {getPresetLabel('jointsLab', 'Joints Lab', lang)}
        </button>
        <button
          type="button"
          className="preset-chip"
          onClick={() =>
            onSetPreset({
              'muscles-superficial': true,
              'muscles-deep': true,
              bones: true,
              'joints-capsules': true,
              ligaments: true,
              tendons: true,
              fascia: false,
              attachments: false,
              jointPins: true
            })
          }
        >
          {getPresetLabel('all', 'All', lang)}
        </button>
      </div>

      <div className="layer-list">
        {LAYER_ITEMS.map((item) => {
          const active = layers[item.key];
          const isLoading = item.glb ? loadingLayers.includes(item.glb) : false;
          const mb = item.glb
            ? `${(manifest.layers[item.glb].bytes / 1e6).toFixed(1)} MB`
            : 'Pins';

          return (
            <label
              key={item.key}
              className={`layer-row ${active ? 'is-active' : ''}`}
            >
              <span className="layer-meta">
                <span className="layer-dot" style={{ background: item.dot }} />
                <span className="layer-label">{getLayerLabel(item.key, item.label, lang)}</span>
                <span className="layer-size">{isLoading ? (lang === 'hi' ? 'लोड हो रहा है…' : 'Loading…') : mb === 'Pins' && lang === 'hi' ? 'पिन' : mb}</span>
              </span>
              <input
                type="checkbox"
                checked={active}
                onChange={() => onToggleLayer(item.key)}
                aria-label={`Toggle ${item.label}`}
              />
            </label>
          );
        })}
      </div>

      <div className="explode-box">
        <div className="explode-head">
          <label htmlFor="explode-slider">{lang === 'hi' ? 'परत अलगाव' : 'Layer Separation'}</label>
          <span>{Math.round(explode * 100)}%</span>
        </div>
        <input
          id="explode-slider"
          type="range"
          min={0}
          max={100}
          value={Math.round(explode * 100)}
          onChange={(e) => onSetExplode(Number(e.target.value) / 100)}
        />
      </div>

      <div className="explode-box">
        <div className="explode-head">
          <label htmlFor="xray-slider">{lang === 'hi' ? 'मांसपेशी एक्स-रे' : 'Muscle X-Ray'}</label>
          <span>{Math.round(xray * 100)}%</span>
        </div>
        <input
          id="xray-slider"
          type="range"
          min={0}
          max={100}
          value={Math.round(xray * 100)}
          onChange={(e) => onSetXray(Number(e.target.value) / 100)}
          aria-label={lang === 'hi' ? 'मांसपेशी पारदर्शिता' : 'Muscle transparency'}
        />
      </div>

      <div className="explode-box">
        <div className="explode-head"><span>{lang === 'hi' ? 'रेंडर गुणवत्ता' : 'Render Quality'}</span></div>
        <div className="quality-row" role="group" aria-label={lang === 'hi' ? 'रेंडर गुणवत्ता' : 'Render quality'}>
          {(['auto', 'high', 'balanced'] as const).map((q) => (
            <button
              key={q}
              type="button"
              className={`preset-chip ${quality === q ? 'is-selected' : ''}`}
              onClick={() => onSetQuality(q)}
              aria-pressed={quality === q}
            >
              {lang === 'hi' ? (q === 'auto' ? 'ऑटो' : q === 'high' ? 'उच्च' : 'संतुलित') : q === 'auto' ? 'Auto' : q === 'high' ? 'High' : 'Balanced'}
            </button>
          ))}
        </div>
      </div>

      {hiddenCount > 0 && (
        <button type="button" className="unhide-btn" onClick={onUnhideAll}>
          <RotateCcw size={14} />
          <span>{lang === 'hi' ? `${hiddenCount} छिपी संरचनाएं दिखाएं` : `Show ${hiddenCount} hidden structures`}</span>
        </button>
      )}
    </aside>
  );
}
