---
name: ui-animation
description: "UI animation for ryvom-atlas-3d (Ryvom Atlas, atlas.ryvom.in), the interactive 3D anatomy and resistance-training atlas built with Vite + React 19 + TypeScript + Three.js. Use whenever adding, fixing, or polishing animation or transitions in its glass HUD, DetailPanel, LayersDrawer, modals (Compare, Credits, Evidence, Quiz), bottom-sheet inspector, camera presets/focus, layer toggles, isolate/ghost mode, hotspot pins, or quiz feedback."
---

# UI Animation — ryvom-atlas-3d (Ryvom Atlas)

Ryvom Atlas is an educational 3D anatomy atlas: a Three.js body (1,373 selectable meshes across muscle, bone, joint, tendon/fascia and attachment layers) inside a React shell with a floating glass HUD on desktop and a bottom-sheet inspector on mobile. Animation here has one job: keep the user oriented in the body. Every transition should answer where am I looking, what just changed, and what is selected now. If it does not, cut it.

This is an educational product, not a game. Motion stays calm, clinical, and precise. No bounce, no celebration confetti, no playful springs on panels or text.

## Stack facts (verify, then obey)

- Vite + React 19 + TypeScript + Three.js 0.183, `lucide-react` icons. No Tailwind, no GSAP, no Framer Motion, no React Three Fiber.
- All styling lives in `src/styles/app.css`. UI animation = CSS transitions/keyframes there. Camera and 3D highlight animation = `requestAnimationFrame` inside `src/engine/AtlasViewer.ts`.
- Do NOT add an animation library for a UI transition. If a task genuinely needs timeline choreography CSS + rAF cannot do, say so and ask before installing anything.
- Key files: `src/App.tsx` (shell/HUD), `src/components/DetailPanel.tsx`, `LayersDrawer.tsx`, `CompareModal.tsx`, `CreditsModal.tsx`, `EvidenceModal.tsx`, `QuizModal.tsx`, `SceneCanvas.tsx`; engine `src/engine/AtlasViewer.ts` + `PointerTap.ts` (tap-vs-drag).
- Scripts: `npm run dev` (127.0.0.1:4173), `npm run check` (tsc), `npm run lint`, `npm test` (vitest), `npm run build`.
- Read `STATUS.md` and `PLAN.md` before large changes; they record what is already verified (desktop 1280×800, mobile 390×844 and 320×568) and the honesty/medical-disclaimer rules. Never animate in a way that hides `needs_review` markers, evidence badges, or the disclaimer.

## Motion tokens

Define once at the top of `app.css` as CSS custom properties and reuse; never scatter magic numbers.

- Durations: `--motion-micro: 120ms` (hover, press, icon swap), `--motion-small: 200ms` (tooltip, toggle, tab), `--motion-panel: 320ms` (DetailPanel, drawer, modal, bottom sheet), `--motion-camera: 600ms` (preset/focus moves; up to 900ms for long reframes).
- Easing: `--ease-enter: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-exit: cubic-bezier(0.55, 0, 1, 0.45)` (exits faster than enters), `--ease-move: cubic-bezier(0.65, 0, 0.35, 1)` for camera and repositioning.
- Travel distance: panels/cards 8-16px, scale from 0.97, never from 0. Stagger siblings 30-50ms, at most 6 items.

## Hard rules

1. Animate `transform` and `opacity` only. The glass HUD already pays for `backdrop-filter` over a WebGL canvas; never animate blur, width, height, top/left, or box-shadow on large surfaces.
2. Everything is interruptible. Dragging the body, tapping another mesh, switching layers, or pressing Esc cancels/retargets the running animation immediately. Input is never locked during a transition or camera move.
3. HUD containers keep `pointer-events: none`; only real controls get `pointer-events: auto`, so orbit/zoom and mesh tapping keep working around panels.
4. `prefers-reduced-motion`: replace travel/scale with a 100ms fade, stop pin pulsing, make camera presets/focus jump (or ≤150ms fade of position). Test this path, do not just write it.
5. 60fps over the canvas: no per-frame React state for camera/pin positions (refs + direct style writes, or engine-side updates), `will-change` only while animating, dispose tweens/listeners on unmount.
6. Hover has a touch equivalent. Nothing essential (muscle name, origin/insertion meaning, evidence strength) may exist only on hover.
7. Colour meaning is fixed: origin patches red, insertion patches blue, selection highlight consistent everywhere. Animation must never flash a structure in a colour that implies a different meaning (no green "correct" flash on a muscle outside Quiz feedback, and even there keep it to the HUD, not the mesh colour, unless the quiz already does so).

## Patterns by surface

### DetailPanel (desktop) and bottom-sheet inspector (mobile)
- Desktop enter: opacity + translateX(16px→0), 320ms ease-enter; exit 200ms ease-exit, then unmount. Switching selection while open: content cross-fades/slides 200ms in place; the panel shell does not close and reopen.
- Mobile sheet: translateY(100%→0) 320ms ease-enter, drag-to-dismiss follows the finger with no transition, release either completes (200ms) or springs back (250ms ease-move). Respect the mobile view offset so the selected structure stays visible above the sheet.
- Panel sections (General / Trainer / Medical mode content, exercises, evidence) stagger in 40ms apart after the shell; mode switch cross-fades content 200ms without moving the shell.

### LayersDrawer and layer toggles
- Drawer slides 320ms; toggle thumb 200ms. The 3D layer itself fades (material opacity) over ~300ms so the user sees muscles/bones/joints/tendons appear or leave, instead of popping.
- On-demand GLB layers (deep muscles, joints-ligaments, tendons-fascia, attachments) show a small inline loading state on that toggle row while fetching; the rest of the UI stays usable. No full-screen spinner.
- Layer Separation slider: direct manipulation, no easing lag on the thumb; separated layers ease to the slider value with a short 120ms smoothing so fast drags do not jitter.

### Camera presets, auto-focus, isolate/ghost
- Presets (3/4, Front, Side, Back) and selection auto-focus share one fly-to helper in `AtlasViewer.ts`: ease-move, 600ms (900ms max), interpolating position + target together, keeping the mobile view offset.
- User drag/scroll/pinch during a camera move cancels it instantly at the current position; controls never fight the tween.
- Isolate: non-selected structures fade to ghost opacity over 350ms; ghost skeleton toggle cross-fades 300ms. Unhide reverses the same way. Highlight (including bilateral/multi-mesh) fades emissive/colour in 200ms, out 250ms, so rapid tapping through structures does not strobe.

### Joint hotspot pins and labels
- Pins scale 1→1.15 on hover/focus in 120ms with an expanding ring; selected pin keeps its ring and label. Only the featured/selected pin may pulse gently; never pulse all pins.
- Pin/label positions update via ref/rAF from the engine, not React state. Labels fade by zoom/overlap (200ms) instead of popping, and clamp inside the viewport with a 12px margin.
- Origin/insertion patch overlays fade in with the selection (250ms) and carry their legend; do not animate them separately from the structure they belong to.

### Modals: Compare, Evidence, Credits, Quiz
- Backdrop fades 200ms; dialog enters opacity + translateY(12px) + scale(0.98→1), 320ms ease-enter; exit 200ms. Esc and backdrop click close; focus returns to the opener.
- Compare: choosing/changing an exercise cross-fades that column 200ms; shared vs unique muscle highlighting updates without layout jump (reserve row space).
- Evidence: strength badge and `needs_review` state are visible immediately, never revealed late by a stagger.
- Quiz: answer feedback is instant colour + icon in the HUD (120ms), explanation slides in 250ms, score counts up 300ms. In 3D Tap challenges the tapped mesh highlights 200ms; wrong answers do not shake the body or flash red over anatomy (red means origin here). Desktop quiz HUD stays docked right so the figure remains centred.

### Search, categories, EN/हिं toggle
- Search results list staggers 30ms per row (max 6), selecting a result triggers the shared fly-to + DetailPanel sequence above.
- Category/region chips: active state slides/fades 200ms; filtering the list animates opacity only, no height animation.
- Language toggle swaps strings with a 120ms fade; layout must not jump when Hindi text is longer (test at 320×568).

### Loading and first paint
- Initial model load (`muscles-superficial.glb` + `bones.glb`): calm progress indication tied to real load progress where available, HUD skeleton in glass style, body fades in 400ms once ready. No intro camera swoop that delays first interaction; if a gentle settle-in exists, any input cancels it.

## Workflow

1. Read the component, its CSS in `app.css`, and the engine calls it makes. List the states you will animate: idle, hover, pressed, selected, disabled, loading, empty, error. Design missing states instead of skipping them.
2. Implement in `app.css` + the component; camera/highlight work goes through the shared helpers in `AtlasViewer.ts`, not new per-component tweens.
3. Run `npm run check`, `npm run lint`, `npm test`, and `npm run build`. Fix what you broke; report pre-existing failures as pre-existing.
4. Verify in the browser at 1280×800, 390×844, and 320×568: trigger each animation, interrupt it mid-way (drag body, tap another mesh, Esc), toggle reduced motion, and check the console. Screenshot start/mid/end states.
5. Confirm the medical/educational framing survived: disclaimer, evidence badges, and `needs_review` markers still visible and not delayed by animation.

## Anti-patterns

- Adding GSAP/Framer/Tailwind for one transition; animating layout properties or backdrop blur.
- Bouncy/elastic easing, confetti, shaking, or red/green flashes on anatomy outside quiz HUD feedback.
- Closing and reopening the DetailPanel on every new selection; full-screen loaders for on-demand layers.
- Camera moves that cannot be interrupted, auto-rotation that fights the user, idle sway.
- Hover-only labels, pins that all pulse, labels that pop while zooming.
- Staggering in safety-relevant text (disclaimer, evidence strength, review status) after decorative content.

## QA checklist

- [ ] Enter and exit animated, exit faster; selection change animates in place
- [ ] Interruptible by drag, tap, Esc, layer switch at any moment
- [ ] transform/opacity only; 60fps with the 3D scene running
- [ ] Reduced-motion path verified, not just written
- [ ] Touch targets ≥40px; no hover-only information; sheet drag-to-dismiss works
- [ ] Keyboard focus visible; Esc closes modal/drawer/deselects; focus returns to opener
- [ ] EN and हिं both fit at 320×568 without layout jump
- [ ] check/lint/test/build pass; console clean; no leaked listeners or tweens
- [ ] Disclaimer, evidence badges, `needs_review` markers untouched by motion
