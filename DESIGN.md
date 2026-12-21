---
project: First Snow Valley (初雪山谷)
format: awesome-design-md / impeccable-compatible
aesthetic: Handmade 3D Pop-up Storybook & 300g Tactile Cotton Paper
target_viewports:
  desktop: 1280x720 (DPR 1-2)
  mobile_landscape: 844x390 (DPR 3)
offline_bundle: single-file HTML compatible (zero external font/CDN hard dependencies)
---

# Design System: First Snow Valley (初雪山谷)

## 1. Visual Theme & Atmosphere

First Snow Valley is an interactive 3D winter pop-up storybook. The 3D WebGL valley, snow-covered cabin, and day/night lighting are the primary artwork; **every 2D UI element must behave like physical paper, bookmark tabs, hand-stitched thread, or wax seals resting delicately at the edge of the book—never like a SaaS dashboard, mobile game HUD, or floating glassmorphism card.**

- **Core Materiality:** Uncoated 300g warm cotton paper (`#F3ECE0` to `#E4D8C3`), subtle letterpress ink debossing, deckled or crisp die-cut edges, and soft spine/fold shadows cast at shallow physical angles.
- **Color Restraint:** All vivid scenery color belongs to the 3D scene and editorial illustrations. The UI chrome stays quiet in warm ivory, oat, and ink-brown, reserving a single **Winter Red Cotton Thread (`#B33A32`)** for active progress, stitches, wax seals, and primary focal cues.
- **Lighting-Aware Surfaces:** Because the 3D scene transitions across Dawn, Noon, Dusk, Night, and Warm Cabin Interior, HUD overlays adapt between **Warm Cotton Paper (Day/Loading)** and **Smoked Translucent Vellum (Night/3D Overlay)** without ever dropping into pure cold black (`#000000`) or sterile white (`#FFFFFF`).

---

## 2. Color Palette & Roles

### Paper & Surface Ramp (Day / Loading / Storybook Sheets)
| Token | Hex | Role |
|---|---|---|
| `--paper-base` | `#F3ECE0` | Primary 300g cotton paper sheet background |
| `--paper-elevated` | `#F8F3E8` | Top folded flap, active bookmark ear, sunlit paper face |
| `--paper-recessed` | `#E8DEC9` | Under-page, spine gutter, inactive tab face |
| `--paper-edge` | `#D4C5AC` | Paper thickness edge, hairline crease, subtle rule (`1px`) |
| `--paper-shadow` | `rgba(43, 34, 27, 0.14)` | Warm umber contact shadow (never cold pure black) |

### Vellum Overlay Ramp (In-World 3D HUD & Night/Indoor States)
| Token | Hex / RGBA | Role |
|---|---|---|
| `--vellum-dark` | `rgba(29, 24, 20, 0.78)` | Smoked warm-umber scrim for subtitles & night prompts |
| `--vellum-dark-border` | `rgba(243, 236, 224, 0.18)` | Delicate parchment hairline edge on dark overlays |
| `--vellum-light` | `rgba(243, 236, 224, 0.88)` | Frosted cotton-paper tag over bright snow scenes |

### Ink & Typography Roles
| Token | Hex | Contrast on `#F3ECE0` | Role |
|---|---|---|---|
| `--ink-primary` | `#2B221B` | ~12.8:1 (AAA) | Titles, chapter headings, primary interactive labels |
| `--ink-secondary` | `#5E5044` | ~6.5:1 (AA+) | Story narration, secondary metadata, inactive controls |
| `--ink-muted` | `#7D6D5E` | ~4.4:1 | Captions, non-critical timestamps, paper folio numbers |
| `--ink-on-dark` | `#F5EFE4` | ~14.2:1 (on `#1D1814`) | Subtitles & prompts over dark vellum / night valley |

### Semantic & Craft Accents
| Token | Hex | Role |
|---|---|---|
| `--thread-red` | `#B33A32` | **Sole primary accent:** red cotton thread progress, active bookmark stitch, wax seal base |
| `--thread-red-hover` | `#962D26` | Pressed wax seal / active focus emphasis |
| `--pine-ink` | `#354F3E` | Quiet secondary accent for nature/year notes or verified states |
| `--brass-ochre` | `#A67C46` | Lantern glow hint, subtle gold-foil folio divider |

### Strictly Banned Colors
- Pure digital white (`#FFFFFF`) or cold gray (`#F5F5F5`, `#E5E7EB`, `#9CA3AF`) surfaces.
- SaaS / tech blues, indigos, or purples (`#3B82F6`, `#6366F1`, `#8B5CF6`).
- Neon, fluorescent, or glowing cyber gradients.

---

## 3. Typography Rules

### Offline-Safe Font Stacks (Zero External CDN Required)
```css
:root {
  --font-serif: "Songti SC", "Noto Serif SC", "Source Han Serif SC", "STSong", "Georgia", "Times New Roman", serif;
  --font-sans: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
  --font-mono: ui-monospace, "Cascadia Mono", "SFMono-Regular", monospace;
}
```

### Type Scale & Hard Legibility Floor
- **Book Cover / Chapter Title:** `clamp(24px, 3.2vw, 38px)`, `--font-serif`, weight `600`, line-height `1.25`, letter-spacing `0.08em`.
- **Editorial Lead / Act Heading:** `clamp(16px, 2vw, 22px)`, `--font-serif`, weight `600`, line-height `1.35`, letter-spacing `0.05em`.
- **Story Subtitle & Narration:**
  - Desktop (`1280x720`): `15px–16px`, `--font-serif`, line-height `1.65`, max-width `42ch`.
  - Mobile Landscape (`844x390`): `13px–14px`, `--font-serif`, line-height `1.5`, max 2 visible lines.
- **Interactive Controls (Bookmarks, Labels, Prompts):** `12px–14px`, `--font-sans` or `--font-serif`, weight `500`.
- **Hard Floor (Impeccable Quality Gate):** **Zero interactive or content-bearing UI text may be smaller than `11px`** (even in footers, folio numbers, or mobile badges). Do not bypass this by adding smaller tokens.

### Editorial Cadence
- Pair a crisp short label or chapter numeral directly into a serif story line rather than stacking boxed headings and subtitles.
- Never place tiny tracked all-caps "kicker" labels directly above headings.

---

## 4. Component Stylings & Surface Grammar

Replace generic rounded rectangles and cards with **physical bookbinding metaphors**:

### 1. Bookmark Ears (书签耳 — Year / Chapter / Mode Switchers)
- Anchored flush to a viewport edge (top or side), appearing as die-cut paper tabs protruding from the book edge (`border-radius: 0 0 4px 4px` or subtle ribbon notch), **never floating rounded pill clusters** in mid-air.
- Active state slides outward by `4px–6px`, shifts to `--paper-elevated`, and reveals a `2px` dashed or solid `--thread-red` stitch line along the inner edge.

### 2. Paper Slip Panels & Record Labels (纸签与记录卡)
- Flat cotton paper (`--paper-base`) with a crisp `1px solid var(--paper-edge)` hairline border, tight corners (`border-radius: 2px` to `4px`), and an asymmetric physical drop shadow (`0 4px 14px var(--paper-shadow), 0 1px 0 rgba(255,255,255,0.6) inset`).
- Texture grain must come from a **pre-baked static low-opacity tile/data-URI texture** (or subtle CSS radial/linear gradient paper fibers)—**never real-time SVG `<feTurbulence>` filters** that tank GPU frame time.

### 3. Red Cotton Thread Progress (红棉线缝线进度)
- Replace generic rounded pill progress bars with an SVG stitched line (`stroke: var(--thread-red)`, `stroke-linecap: round`, subtle needle-hole dots along the paper seam) animated via `stroke-dashoffset`.

### 4. Wax Seal Primary Action (火漆蜡印主按钮)
- Used strictly for singular high-ceremony actions (e.g., entering the valley / opening the book): organic irregular circular silhouette or embossed stamp ring in `--thread-red` with subtle inner deboss (`inset 0 1px 2px rgba(255,235,220,0.35)`), subtle scale-down on press (`0.97`).

### 5. Subtitles & Interaction Prompts (字幕与交互提示)
- Subtitles sit in the lower center safe zone on a lightweight smoked vellum strip (`--vellum-dark`) with soft horizontal edge fade or thin hairline border—no heavy opaque black boxes.
- Interaction prompts (`[E]` / tap cue) use compact die-cut paper tags with an unobtrusive keycap outline; never overlap subtitle lines or bookmark controls.

---

## 5. Layout Principles & Responsive Budgets

### Viewport Preservation
- During 3D gameplay, **at least 80% of the viewport must remain unobstructed** for the Three.js canvas.
- Push all persistent controls to the perimeter safe margins; never center-stack modal widgets over the cabin or valley focal point unless the user explicitly opens a story page or sub-experience.

### Desktop Budget (`1280x720`)
- Outer safe margin: `20px–24px`.
- Bookmark controls, record labels, subtitles, and interaction prompts occupy mutually exclusive screen zones with at least `16px` clearance between bounding boxes.

### Mobile Landscape Budget (`844x390`, DPR=3)
- Outer safe margin: `10px–14px` (respecting `env(safe-area-inset-*)`).
- Compact single-row perimeter docking; minimum touch target `36px x 36px` (can expand hit area via padding while keeping visual paper tab slim).
- **Zero Overlap Rule (Playwright Automated Gate):** Bookmark ears, record labels, subtitles, and interaction prompts must maintain **zero bounding-box intersection** at both `1280x720` and `844x390`.

---

## 6. Motion & Micro-Interaction Grammar

All UI motion is **pure native CSS** (adapted from `transitions.dev` tokens—**zero external animation runtimes such as `mojs` or Framer Motion**). Motion should feel like heavy cotton paper settling onto a desk: smooth deceleration, zero rubbery bounce.

```css
:root {
  /* Paper-weighted easing curves */
  --ease-paper-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-paper-in-out: cubic-bezier(0.45, 0, 0.2, 1);

  /* Durations */
  --dur-quick: 150ms;   /* exit, tooltip, button press */
  --dur-fast: 250ms;    /* bookmark slide, tab swap, prompt reveal */
  --dur-medium: 360ms;  /* paper slip drawer, panel unfold */
  --dur-page: 650ms;    /* 3D book page turn */
  --dur-stagger: 40ms;  /* sequential line/element entrance */
}
```

### Approved Pure-CSS Recipes
- **Bookmark / Dropdown Unfold:** Anchor `transform-origin` to the book edge; animate `transform` + `opacity` over `--dur-fast` with `--ease-paper-out`.
- **Story Line Reveal:** `translateY(6px) -> 0` + `opacity: 0 -> 1` with `--dur-stagger` (no heavy Gaussian blur transitions).
- **Red Thread Draw-On:** SVG `stroke-dashoffset` transition synced to real asset loading progress.
- **Wax Seal Stamp Feedback:** Press depress (`scale(0.97)`) + optional 6–8 lightweight CSS radial wax/snow flecks (`opacity` + `translate`) on confirm—no bouncy overshoot.

### Motion Guardrails
- **Banned:** `--ease-bounce`, spring overshoot, perpetual pulsing/glowing idle loops, cyber shimmer bars, matrix dot loaders, and layout-thrashing animations (animate only `transform`, `opacity`, `clip-path`, or SVG `stroke-dashoffset`).
- **Accessibility:** Every transition and keyframe block must degrade cleanly under `@media (prefers-reduced-motion: reduce)` (instant opacity crossfade, zero 3D flip motion).

---

## 7. Loading Screen — 3-Act Paper Flipbook Spec

The cold-load sequence is a physical 3-act paper flipbook staged directly on `--paper-base` with a central spine shadow and visible right-edge page stack:

1. **Act 1 — Embossed Paper Cover & Red Thread Stitch:** Warm cotton paper cover, serif title debossed in `--ink-primary`, stitched `--thread-red` progress seam advancing deterministically with real preload progress.
2. **Act 2 — Pixel Santa Vignette (复古像素圣诞老人插画页):**
  - Rendered inside a matte framed paper cutout window (like a tipped-in printed plate), **not** floating directly on a dark screen.
  - **Strict Vintage Low-Saturation Palette (Lospec-inspired):**
    - Coat Red: `#A83B33` (shadow `#73241F`)
    - Beard & Trim Cream: `#EFE6D5` (shadow `#CFC0A8`)
    - Pine / Mittens: `#3B5946`
    - Lantern Warm Ochre: `#D9A45B`
    - Deep Ink Outline: `#2E241E` (never pure `#000000` or neon `#FF0000`)
  - **Crisp Pixel Rendering:** Enforce `image-rendering: pixelated; image-rendering: crisp-edges;`, integer scaling, and pre-cleaned alpha edges (zero semi-transparent white/gray halo fringes). Subtle 2-frame breathing/lantern flicker at `600ms–800ms` steps.
3. **Act 3 — Physical Page Turn Reveal:** Once the 3D scene first frame is ready (zero black-screen flash), the front paper leaf folds smoothly (`rotateY`, `--dur-page`, `--ease-paper-in-out`) with dynamic crease shading to unveil the live 3D First Snow Valley canvas.

---

## 8. Anti-Patterns & Guardrails (Do's & Don'ts)

These rules are enforced both by human review and automated `impeccable detect` checks:

### Strictly Forbidden (AI Slop Rejections)
- **No `side-tab` accent bars:** Never put a thick colored `border-left: 4px solid ...` on a rounded box.
- **No card-inside-card nesting:** Never stack bordered white/gray cards inside outer panels. Separate paper sections with whitespace, subtle `1px` hairlines (`--paper-edge`), or stitched thread dividers.
- **No uniform button grids:** Never lay out equal-width, equal-height rounded pill buttons in a symmetrical dashboard row.
- **No uppercase kicker labels:** Never place tiny tracked uppercase category badges above section titles.
- **No theater-slop copy:** Never write generic AI filler ("Experience the magic", "Unlock your journey", "Powered by next-gen WebGL"). Keep all copy concise, literary, and grounded in the winter valley story.
- **No heavy runtime dependencies:** Do not import `mojs`, React, Tailwind CDN, or external Google Fonts that break single-file offline packaging (`first-snow-valley-single.html`) or bloat cold-load budgets.

### Verification Checklist Before Shipping Any UI Change
1. Run `npx impeccable detect` against modified HTML/CSS with this `DESIGN.md` in the repo root — **0 new slop or legibility findings**.
2. Run Playwright captures at `1280x720` and `844x390` (DPR=3) — **0 console/WebGL/HTTP errors, 0 HUD element overlaps, 0 duplicate downloads**.
3. Verify offline single-file build renders identical cotton-paper typography, textures, and pixel art with network disabled.
