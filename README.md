# Colour Mixer

Single-page planning tool for **watercolour**, **gouache**, **acrylic**, **oil**, and **ink**.
No server, no account, no build step — everything runs and stays in the browser.

- Pigment-aware blending via [spectral.js](https://github.com/rvanwijnen/spectral.js) (Kubelka–Munk)
- Five mediums with medium-specific controls, grounds, and tips
- Limited palette · **62 brand lines** · common names · saved sets · free pickers
- Paint library: search **~3,700 paints** by name/pigment · single-pigment & property filters · **cross-brand dupe finder** (ΔE)
- Mixing decks: **themed recipe cards** across 5 mediums · engine-mixed swatches · **two paints** (every ratio between two pigments) · **whole palette** (the N×N mixing chart, predicted or as a blank paint-into template) · **from a photo** · **match a colour** (reverse mixing by ΔE) · printable deck sheet
- Mix recipes with parts + water/dilution, white/black, body
- **Tints · tones · shades** — three ladders of the current mix: toward white (or water), toward the nearest complement tube, toward black; tap a step to load it
- Hue wheel (harmony rings) · mud score · light preview
- Ratio sweep for the current mix · recipe card export · printable palette chart
- Compare A/B · share link + QR · undo/redo
- Glaze stack · photo match · tips · history
- First-run **guided tour** (seven stops) · in-app **Help** (`?`)

**Host:** `https://mixer.naklitechie.com`  
**Repo:** https://github.com/NakliTechie/colour-mixer  
**Sister:** [Hue & Cry](https://hueandcry.naklitechie.com/) — Sanzo Wada combinations from a photo

## Run locally

Any static server:

```bash
cd colour-mixer
python3 -m http.server 8765
# open http://127.0.0.1:8765
```

Or open `index.html` directly (clipboard and some features work best over http).

## Deploy (Cloudflare Pages)

**Git-connected Pages project:** `colour-mixer`  
- Repo: `NakliTechie/colour-mixer` · branch `main`  
- Build command: *(none)* · output directory: `/`  
- Auto-deploys on every push to `main` (and preview deploys for other branches/PRs)

**URLs**
- https://colour-mixer.pages.dev  
- https://mixer.naklitechie.com (custom domain)

No build step. No backend. Static files from repo root.

## Mediums

| Medium | Controls | Default ground |
|--------|----------|----------------|
| Watercolour | Water | Paper white |
| Gouache | Water + white + black + body | Bristol |
| Acrylic | White + black + body | Canvas |
| Oil | White + black + body | Linen |
| Ink | Dilution (water) | Paper white |

Gouache brand list also includes watercolour lines as planning proxies.

## Tints, tones and shades

Painters' terms, applied to whatever is in the mix:

| Row | Wash mediums (watercolour, ink) | Opaque mediums (gouache, acrylic, oil) |
|-----|------|------|
| Tints | Water sweep — paper is the white; no white tube | White slider sweep |
| Tones | + the nearest limited-palette paint to the complement hue, up to 1:1, at full strength | Same, at the current body |
| Shades | + a black from the current brand line, with the reminder that most painters darken with the complement | Black slider sweep |
| Body | — | Opacity sweep (gouache: water + body pairs) |

A neutral mix gets no Tones row — there is nothing left to grey down. Tapping a slider step sets the slider; tapping a paint step adds the tube with the existing parts scaled so the ratio stays honest ("+10%" on one tube becomes 10 parts to 1, not 1 to 1). Both are one Undo.

## Guided tour

Seven stops — medium, palette, mix, ladders, decks, library, help — with a spotlight over each and a card at the foot of the screen. Runs once on a first visit (never on a shared `?mix=` link, never under automation), and any time from **Help → Take the tour**. Arrow keys move, `Esc` leaves. The tour loads the sample mix only when the bench is empty; Undo restores whatever was there.

## Files

| Path | Role |
|------|------|
| `index.html` | Markup, Help, tour and modal shells |
| `js/app.js` | Mixer core: state, pigment engine (`spectral.js`), palette, wheel, ladders, undo |
| `js/studio.js` | Mud score, illuminant preview, ratio sweep, export, print, share, Help modal |
| `js/finder.js` | Paint library search, filters, cross-brand dupes |
| `js/decks.js` | Mixing decks: themes, two paints, whole palette, photo, match |
| `js/tour.js` | Guided tour |
| `js/palettes.js` | Limited palette + 62 brand lines |
| `js/illuminants.js` | CIE illuminant / CMF tables |

Cache-busting is a hand-bumped `?v=N` on every `css/` and `js/` reference in `index.html` — bump it on any change to those files.

## Brand palettes

**62 lines · ~3,700 paints** under **Brands** and the **Paint library** (filtered by medium): watercolour (22), acrylic (14), oil (9), gouache (8), ink (9).

## Notes

- Tube hex values are **approximate mass-tones for planning**, not brand spectral data or certified colour matches.
- Real paints vary by manufacturer, binder, and batch.
- `spectral.js` is MIT-licensed (vendored under `vendor/`).
