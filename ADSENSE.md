# Google AdSense setup for Ryvom Atlas

Site prepared for approval on 24 December 2026. No publisher ID has been
invented or added. Ads are **not** live yet.

Already done in this repo:

- Crawlable pages: `/about`, `/privacy`, `/terms`
  (`public/about.html`, `public/privacy.html`, `public/terms.html`, with clean
  routes in `vercel.json`), linked from the About modal and More menu.
- `public/sitemap.xml` lists `/`, `/about`, `/privacy`, `/terms`;
  `public/robots.txt` allows crawling and points to the sitemap.
- `public/ads.txt` exists with a commented placeholder line ready for the
  real publisher ID.
- `index.html` has a commented AdSense script slot in `<head>`.
- Privacy Policy already discloses future Google AdSense cookies, opt-out via
  Google Ads Settings, and future affiliate links.

## Owner steps

1. Create a Google AdSense account at https://adsense.google.com using the
   Google account you want payments tied to. Use your real name/address —
   AdSense verifies identity and address (PIN by post) before payout.
2. In AdSense, add the site `www.ryvom.in` and choose the verification
   method. If it gives you an AdSense code snippet, copy the whole snippet.
3. Send Muse the snippet, or just the publisher ID inside it. It looks like
   `ca-pub-1234567890123456` (the `pub-...` part is your publisher ID).
   This ID is not a password, but do not share your Google account password
   or OTP with anyone.
4. Muse will then, in one commit:
   - uncomment the script in `index.html` with your real `ca-pub-...` ID;
   - write `google.com, pub-..., DIRECT, f08c47fec0942fa0` into
     `public/ads.txt`;
   - add the CSP allowances listed below to `vercel.json` and test that the
     site still loads with zero CSP violations;
   - place ad units only in non-cluttering spots agreed with you (never over
     the 3D model controls or quiz answer buttons).
5. Push/deploy, then in AdSense click verify / request review.
6. Approval usually takes a few days to a few weeks. Google checks content
   quality, navigation, privacy policy, and that the site is reachable.
   Keep publishing/sharing normally while waiting; do not resubmit daily.
7. After approval, ads may take a few hours to start showing. Set up payment
   details and tax info in AdSense when prompted; payout threshold in India
   is typically US$100.

## CSP decision (important)

The current CSP in `vercel.json` intentionally does **not** allow Google ad
domains yet. Justification: no ad script is loaded, so allowing ad domains
now would weaken the security posture for zero benefit and could mask real
CSP violations. Add these allowances only in the same commit that enables
the real AdSense script, then re-test:

- `script-src`: add
  `https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://adservice.google.com`
  (AdSense may also request `'unsafe-inline'` for some formats — prefer
  avoiding it; test Auto ads vs manual units and keep script-src as tight
  as the chosen format allows.)
- `frame-src`: add
  `https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com`
- `img-src`: add `https: data: blob:` only if ad creatives require it;
  otherwise add `https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net`.
- `connect-src`: add
  `https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://adservice.google.com`
- `style-src`: keep `'self' 'unsafe-inline'` (already present).

Verify after enabling: home, search, detail, quiz, More, Hindi — zero CSP
violations in console, ads render, 3D model still loads.

## Policy do / don't

Do:

- Bring real traffic: share the Daily Quiz result, link the site from
  @diabhites reels/bio, post anatomy explainers that point to the atlas.
- Keep content original and useful; keep About/Privacy/Terms reachable.
- Label any future affiliate links clearly near the link.

Don't:

- **Never click your own ads**, and never ask friends/family/viewers to
  click ads. That is invalid traffic and can get the account banned.
- No incentivised clicks/views ("click the ad to support me"), no bots, no
  traffic exchanges, no placing ads where users will tap by accident
  (over quiz answers, close buttons, or 3D controls).
- Do not copy other sites' anatomy text/images; Ryvom's credited
  open-licence assets and original summaries are the safe base.
- Do not put ads on pages with no content, error pages, or popups.

Traffic from your own reels and social posts is fine as long as people come
to use the atlas/quiz, not to click ads.

## If approval is rejected

Read the exact reason in AdSense, fix only that (common: not enough
content/traffic yet, navigation, or site unreachable), wait, and reapply.
More real usage and a few anatomy guide pages usually help more than any
code change.
