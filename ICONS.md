# ICONS.md

## Origin

**Classic Duotone** custom SVG icon set for the **DASURECO SBU System**, chosen via side-by-side Light/Dark UI preview. Rules come from the product's design system: geometric-humanist type (`Plus Jakarta Sans` + `Inter`), soft rounded controls (`rounded-xl` / `0.75rem`), tinted teal/emerald/gold status surfaces, and dense 12px–16px enterprise data tables in both Light and Dark themes.

## Rules

| Trait | Value (16×16 primary canvas) | Value (32×32 optical canvas) |
| :--- | :--- | :--- |
| **Canvas** | `viewBox="0 0 16 16"` | `viewBox="0 0 32 32"` |
| **Live area** | `13×13` (`1.5` to `14.5`), optical center `(8, 8)` | `26×26` (`3` to `29`), optical center `(16, 16)` |
| **Keyshapes** | Square `12×12` (`2..14`), Circle `r=6.2`, Vertical rect `10.6×12.6`, Horizontal rect `12.6×9.6` | Square `24×24` (`4..28`), Circle `r=12.4`, Vertical rect `21×25`, Horizontal rect `25×19` |
| **View** | Straight-on orthographic | Straight-on orthographic |
| **Construction** | Primary stroked paths (`fill="none"`) over a secondary closed body shape (`stroke="none"`) | Same |
| **Weight** | `stroke-width="1.4"` (uniform; never overridden via CSS/props) | `stroke-width="2.2"` (lighter relative weight for large empty states/dropzones) |
| **Ends & corners** | `stroke-linecap="round"`, `stroke-linejoin="round"`; container `rx="2"`, small shapes `rx="1"` | `stroke-linecap="round"`, `stroke-linejoin="round"`; container `rx="3.5"`, small shapes `rx="1.75"` |
| **Line quality** | Exact geometric curves and lines | Same |
| **Tones & layers** | Primary: `currentColor` at `1.0`. Secondary body tint: `fill="currentColor" fill-opacity="0.22" stroke="none"` (closed body only; open line icons like arrows, chevrons, plus, cross have no secondary fill). Compound cut-outs (e.g., `map-pin` center hole) use `fill-rule="evenodd"` so tints never stack. | Same |
| **Surface** | Plain (no grain, hatching, or gradients) | Same |
| **Negative space** | Minimum gap `1.25u` (≥ 1 display pixel at 12px–16px) | Minimum gap `2.2u` |
| **Modifiers** | Bottom-right corner badge (`cx=11.8, cy=11.8`, ~`4.2u` span) with base outline trimmed cleanly around it | Bottom-right corner badge (`cx=23.5, cy=23.5`, ~`8.4u` span) |
| **Signature** | Consistent `0.22` duotone body tint inside every closed container/object | Same |

## Sizes

- **Primary UI (`10px`–`20px`, 98% of instances):** Drawn on `viewBox="0 0 16 16"` at `stroke-width="1.4"`. Gaps are verified at `16px` display size on Light and Dark contact sheets.
- **Large / Empty State / Dropzone (`24px`–`40px`):** Separate optical drawings on `viewBox="0 0 32 32"` at `stroke-width="2.2"` in `frontend/src/assets/icons/32/` for the 6 icons shown at ≥24px:
  - `calendar`, `check-circle`, `clipboard-list`, `compass`, `loader`, `cloud-upload`

## Shared Parts (16×16 source geometry)

- **Circle container:** `<circle cx="8" cy="8" r="6.2" />`
- **Document body:** `M4 1.7h5.2L12.5 5v9.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2.7a1 1 0 0 1 1-1Z` with fold `M9.2 1.7V5h3.3`
- **Calendar container:** `<rect x="2" y="3.2" width="12" height="10.8" rx="2" />` with rings `M5.2 1.7v2.4M10.8 1.7v2.4` and header rule `M2 6.8h12`
- **Clipboard body:** `<rect x="3" y="2.8" width="10" height="11.5" rx="1.6" />` with top clip `<rect x="5.5" y="1.6" width="5" height="2.4" rx="0.8" />`
- **Shield body:** `M8 1.7 13.3 3.7v4c0 3.3-2.2 5.4-5.3 6.6-3.1-1.2-5.3-3.3-5.3-6.6v-4L8 1.7Z`
- **Person head & shoulders:** Head `<circle cx="8" cy="5.2" r="2.4" />`, Shoulders `M3 14.1a5 5 0 0 1 10 0` (shifted left to `cx=6.2` when paired with a right-side modifier)
- **Magnifier lens & handle:** Lens `<circle cx="7.1" cy="7.1" r="4.6" />`, Handle `m10.5 10.5 3.6 3.6`
- **Chevron base (pointing down):** `m4.2 6.2 3.8 3.8 3.8-3.8` (rotated 90°/180°/270° for Left/Up/Right)

## Decisions

- **`moon` is fillable via CSS `fill`:** `FieldTravel` views pass `fill-current` / `fill-amber-*` on `Moon` to indicate overnight stays. Its outer crescent path omits an explicit `fill` attribute (inheriting `<svg fill="none">` by default, and filling solidly when a Tailwind `fill-*` class is applied), in addition to its `0.22` duotone base layer.
- **Localized domain metaphors:**
  - `DollarSign` is mapped to `peso` (Philippine Peso `₱` currency badge) to match DASURECO's PHP financial tables.
  - `Plane` (used for Travel Allowance Requests) is mapped to `travel-route` (field travel itinerary/pin-route badge) rather than an airplane.
- **Consolidated duplicates:** `FileCheck` + `FileCheck2` share `document-check.svg`; `Building` + `Building2` share `building.svg`.
- **Legacy `strokeWidth` prop ignored:** The React icon wrapper accepts `strokeWidth` in its TypeScript signature for backward compatibility but never forwards it to `<svg>`, preserving exact drawn stroke-to-gap ratios.
- **Excluded assets:** `public/dasureco-sbu-logo.png`/`.jpg` (official brand logo) and `SolarBackdrop.tsx` (decorative 40×40 grid pattern) remain untouched.

## Neighbors

When drawing new icons for this set, always render them beside **`calendar`**, **`map-pin`**, and **`shield-check`** on both light and `--dark` contact sheets at `16px`.
