import { ExternalLink, ShieldAlert, X } from 'lucide-react';
import type { ModelManifest } from '../types/anatomy';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { LangCode } from '../i18n/strings';

interface Props {
  open: boolean;
  manifest: ModelManifest | null;
  lang?: LangCode;
  onClose: () => void;
}

const USE_CASES: Array<{ title: string; titleHi: string; body: string }> = [
  {
    title: 'Beginner gym-goer',
    titleHi: 'शुरुआती जिम जाने वाले',
    body: 'Tap a muscle, understand what it does in plain language in General mode, then switch to Trainer mode for its best exercises, sets and reps, and a Bodybuilding.com form video.'
  },
  {
    title: 'Trainer or coach',
    titleHi: 'ट्रेनर या कोच',
    body: 'Show a client in 3D why the chest works in a bench press, compare two exercises side by side, and back your programming with peer-reviewed evidence cards.'
  },
  {
    title: 'Medical or physio student',
    titleHi: 'मेडिकल या फिज़ियो छात्र',
    body: 'Medical mode gives origin, insertion, nerve and blood supply, and range-of-motion context, with a 3D origin–insertion overlay on the model itself.'
  },
  {
    title: 'Self-learner or exam prep',
    titleHi: 'स्वयं सीखने वाले / परीक्षा तैयारी',
    body: 'Quiz mode and 3D tap challenges turn revision into active recall, with learning progress, streaks, bookmarks and recents saved on your device.'
  },
  {
    title: 'Hindi-speaking audience',
    titleHi: 'हिंदी बोलने वाले उपयोगकर्ता',
    body: 'An EN/हिं toggle makes anatomy understandable in Hindi too — something the big anatomy apps do not offer.'
  }
];

const FEATURES: string[] = [
  'General, Trainer and Medical modes for every structure',
  '82 muscles, 24 bones, 28 connective structures, 7 joints, 39 exercises, 14 evidence cards',
  'Anatomical layers, isolate with ghost skeleton, hide, layer separation and muscle X-ray',
  'Exercise Finder and side-by-side exercise comparison',
  'Command palette (Ctrl/⌘ K), fuzzy search, bookmarks and recents',
  'Light, Dark and Auto themes; settings saved on your device',
  'Shareable deep links, print-friendly notes and screenshot export',
  'Guided joint tour and joint hotspot pins',
  'Installable PWA that works from the browser — no app store, no account'
];

export function CreditsModal({ open, manifest, lang = 'en', onClose }: Props) {
  const trapRef = useFocusTrap<HTMLDivElement>(open);
  if (!open) return null;
  const hi = lang === 'hi';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="credits-title">
      <div className="modal-card panel-glass about-card" ref={trapRef} tabIndex={-1}>
        <div className="modal-header">
          <div>
            <span className="eyebrow">{hi ? 'परिचय · स्रोत · ईमानदारी नीति' : 'ABOUT · CREDITS · HONESTY POLICY'}</span>
            <h2 id="credits-title">{hi ? 'Ryvom Atlas के बारे में' : 'About Ryvom Atlas'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={hi ? 'बंद करें' : 'Close about'}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="about-hero">
            <img className="about-logo" src="/logo.svg" alt="Ryvom Atlas logo" width={150} height={150} />
            <p className="about-tagline">
              {hi
                ? '3D शरीर पर टैप करें। मांसपेशी समझें। सही एक्सरसाइज़ सीखें, विज्ञान के साथ।'
                : 'Tap the 3D body. Understand the muscle. Learn the right exercise, backed by science.'}
            </p>
            <div className="about-stats" aria-label="Ryvom Atlas in numbers">
              <div><strong>1,373</strong><span>{hi ? 'चुनने योग्य संरचनाएँ' : 'selectable structures'}</span></div>
              <div><strong>82</strong><span>{hi ? 'मांसपेशियाँ' : 'muscles'}</span></div>
              <div><strong>39</strong><span>{hi ? 'एक्सरसाइज़' : 'exercises'}</span></div>
              <div><strong>14</strong><span>{hi ? 'शोध कार्ड' : 'evidence cards'}</span></div>
            </div>
          </div>

          <div className="disclaimer-box">
            <ShieldAlert size={18} />
            <div>
              <strong>Educational Resource Only — Not Medical Advice</strong>
              <p>
                Ryvom Atlas is built for fitness learners, coaches, and anatomy students. It is not
                a diagnostic, clinical, or rehabilitation prescription tool. All anatomical and
                research summaries are labeled clearly as{' '}
                <em>&ldquo;AI-checked vs cited sources · Not clinician-reviewed&rdquo;</em> unless
                explicitly audited by a qualified specialist. Structures whose verification is
                incomplete are marked <em>needs review</em> — that marker is never hidden.
              </p>
            </div>
          </div>

          <section className="credits-section about-section">
            <h3>{hi ? 'समस्या' : 'The problem'}</h3>
            <p>
              Learning anatomy is still scattered across flat 2D diagrams, dense textbooks, and
              disconnected apps. A gym-goer knows the exercise but not which muscle it trains,
              where that muscle attaches, or why their form feels wrong. A trainer needs a visual
              to explain movement to a client. A medical student needs origin, insertion, and
              nerve supply in one place. Existing 3D anatomy apps are either expensive, or built
              only for viewing, with no connection to actual training.
            </p>
          </section>

          <section className="credits-section about-section">
            <h3>{hi ? 'समाधान' : 'The solution'}</h3>
            <p>
              Ryvom Atlas is a free, browser-based 3D anatomy and resistance-training atlas. Tap
              any of 1,373 selectable structures on the 3D body and move from &ldquo;what is
              this?&rdquo; to &ldquo;how do I train it?&rdquo; in one place — no install, no
              account, and designed to work properly on a phone.
            </p>
          </section>

          <section className="credits-section about-section">
            <h3>{hi ? 'यह किसके लिए है' : 'Who it is for'}</h3>
            <div className="about-use-cases">
              {USE_CASES.map((u) => (
                <article className="about-use-card" key={u.title}>
                  <h4>{hi ? u.titleHi : u.title}</h4>
                  <p>{u.body}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="credits-section about-section">
            <h3>{hi ? 'मुख्य सुविधाएँ' : 'Key features'}</h3>
            <ul className="about-features">
              {FEATURES.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </section>

          <section className="credits-section about-section">
            <h3>{hi ? 'स्रोत, लाइसेंस और सत्यापन' : 'Credits, licences & verification'}</h3>
          </section>

          <section className="credits-section">
            <h3>3D Anatomy Geometry (CC BY-SA 4.0)</h3>
            <p>
              <strong>Z-Anatomy 1.0 (Human Male Reference)</strong> — Sculpted and organized by
              Gauthier Kervyn, derived from <strong>BodyParts3D 4.0</strong> (© The Database Center
              for Life Science).
            </p>
            <ul>
              <li>
                <strong>Z-Anatomy Licence:</strong> CC BY-SA 4.0 (pre-2027 FBX release:{' '}
                <code>MuscularSystem100.fbx</code>, <code>SkeletalSystem100.fbx</code>,{' '}
                <code>Joints100.fbx</code>; visceral/NC sensory files excluded).
              </li>
              <li>
                <strong>BodyParts3D Attribution:</strong> &ldquo;BodyParts3D, © The Database Center
                for Life Science licensed under CC Attribution 4.0 International.&rdquo;
              </li>
              <li>
                <strong>Adaptations:</strong> Converted FBX → glTF Binary (<code>.glb</code>),
                removed Blender helper label meshes, separated into 6 on-demand layers, simplified
                with <code>meshoptimizer</code>, quantized, and compressed with{' '}
                <code>EXT_meshopt_compression</code>.
              </li>
              {manifest && (
                <li>
                  <strong>Packaged Assets:</strong> {manifest.totalMeshes.toLocaleString()} meshes ·{' '}
                  {manifest.totalTriangles.toLocaleString()} triangles ·{' '}
                  {(manifest.totalBytes / 1e6).toFixed(2)} MB across 6 on-demand GLB files.
                </li>
              )}
            </ul>
            <div className="link-row">
              <a
                href="https://github.com/Z-Anatomy/Unity-app_Z-Anatomy/tree/PC-Version/Z-Anatomy%20PC/Assets/Models/1.0%20Models"
                target="_blank"
                rel="noopener noreferrer"
              >
                Z-Anatomy Source Models <ExternalLink size={13} />
              </a>
              <a
                href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                BodyParts3D 4.0 Licence <ExternalLink size={13} />
              </a>
              <a
                href="https://creativecommons.org/licenses/by-sa/4.0/"
                target="_blank"
                rel="noopener noreferrer"
              >
                CC BY-SA 4.0 Deed <ExternalLink size={13} />
              </a>
            </div>
          </section>

          <section className="credits-section">
            <h3>Reference Viewer &amp; Software Libraries</h3>
            <ul>
              <li>
                <strong>ashemag/human-atlas</strong> (MIT License) — Studied architecture; adapted{' '}
                <code>PointerTap</code> tap-vs-drag disambiguation and studio lighting approach.{' '}
                <a
                  href="https://github.com/ashemag/human-atlas"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Repository <ExternalLink size={12} />
                </a>
              </li>
              <li>
                <strong>Three.js</strong> (MIT), <strong>@gltf-transform</strong> (MIT),{' '}
                <strong>meshoptimizer</strong> (MIT), <strong>React</strong> (MIT),{' '}
                <strong>Lucide Icons</strong> (ISC).
              </li>
            </ul>
          </section>

          <section className="credits-section">
            <h3>Exercise Form Videos</h3>
            <p>
              &ldquo;Watch form video&rdquo; links open Bodybuilding.com exercise videos on
              YouTube in a new tab. Videos belong to Bodybuilding.com; Ryvom Atlas only links
              to them and does not embed or host them.
            </p>
          </section>

          <section className="credits-section">
            <h3>{hi ? 'गोपनीयता और शर्तें' : 'Privacy & Terms'}</h3>
            <p>
              {hi
                ? 'कोई अकाउंट नहीं चाहिए। क्विज़ अंक और बुकमार्क केवल आपके ब्राउज़र में रहते हैं।'
                : 'No account is needed. Quiz points and bookmarks stay only in your browser.'}
            </p>
            <div className="link-row">
              <a href="/about">{hi ? 'About पृष्ठ' : 'About page'}</a>
              <a href="/privacy">{hi ? 'गोपनीयता नीति' : 'Privacy Policy'}</a>
              <a href="/terms">{hi ? 'उपयोग की शर्तें' : 'Terms of Use'}</a>
            </div>
          </section>

          <section className="credits-section">
            <h3>Reference Scope &amp; Limitations</h3>
            <p>
              The 3D mesh depicts an adult male reference anatomy and does not capture individual
              anatomical variations, sex-specific pelvic differences, or tissue pathology.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
