import type { LangCode } from '../i18n/strings';

/**
 * Reserved ad placements — deliberately OUTSIDE the 3D canvas area so an
 * ad can never cover the muscles, the detail panel controls, or the
 * camera bar:
 *  - "hero-strip": below the hero region selector (wide desktop + phone),
 *    in normal flow, so the model area shrinks instead of being covered.
 *  - "rail": slim right gutter, only on >=1400px screens in atlas mode,
 *    hidden while the detail panel is open.
 *  - "detail": footer of the detail panel (phone), below the scrollable
 *    content, never over the sheet.
 *
 * No manual ad-unit slot IDs exist yet (AdSense site review pending), so
 * nothing is invented here. When approval lands, create ONE responsive
 * display unit per placement in AdSense and drop its <ins> markup into
 * the .ad-slot-fill div below (plus the adsbygoogle push), then remove
 * the `is-collapsed` behaviour so the reserved min-height holds the
 * space and prevents layout shift. Until then the empty slot collapses
 * to nothing. `preview` (owner-only, ?adpreview=1) shows the reserved
 * footprint so placements can be reviewed before approval.
 *
 * Note: Auto ads anchor/vignette formats are controlled in the AdSense
 * console, not here — keep those OFF so Google cannot overlay the body.
 */
export type AdPlacement = 'hero-strip' | 'rail' | 'detail';

interface Props {
  placement: AdPlacement;
  lang: LangCode;
  preview?: boolean;
}

export function AdSlot({ placement, lang, preview = false }: Props) {
  return (
    <aside
      className={`ad-slot ad-slot-${placement}${preview ? ' is-preview' : ' is-collapsed'}`}
      data-ad-placement={placement}
      aria-label={lang === 'hi' ? 'विज्ञापन' : 'Advertisement'}
      aria-hidden={!preview}
    >
      <span className="ad-slot-label">{lang === 'hi' ? 'विज्ञापन' : 'Advertisement'}</span>
      <div className="ad-slot-fill">
        {preview && (
          <span className="ad-slot-note">
            {lang === 'hi'
              ? 'विज्ञापन जगह — approval के बाद'
              : 'Ad space — after AdSense approval'}
          </span>
        )}
        {/* Manual AdSense unit goes here after approval. No slot ID yet. */}
      </div>
    </aside>
  );
}
