# Colour Mixer

Single-page planning tool for **watercolour**, **gouache**, **acrylic**, **oil**, and **ink**.

- Pigment-aware blending via [spectral.js](https://github.com/rvanwijnen/spectral.js) (Kubelka–Munk)
- Five mediums with medium-specific controls, grounds, and tips
- Limited palette · **62 brand lines** · common names · saved sets · free pickers
- Paint library: search **~3,700 paints** by name/pigment · single-pigment & property filters · **cross-brand dupe finder** (ΔE)
- Mixing decks: **themed recipe cards** across 5 mediums · engine-mixed swatches · **two paints** (every ratio between two pigments) · **whole palette** (the N×N mixing chart, predicted or as a blank paint-into template) · **from a photo** · **match a colour** (reverse mixing by ΔE) · printable deck sheet
- Mix recipes with parts + water/dilution, white/black, body
- Hue wheel (harmony rings) · tints / tones / shades ladders (tap to load) · mud score · light preview
- Ratio sweep for the current mix · recipe card export · printable palette chart
- Compare A/B · share link + QR · undo/redo
- Glaze stack · photo match · tips · history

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
| Gouache | Water + white + body | Bristol |
| Acrylic | White + black + body | Canvas |
| Oil | White + black + body | Linen |
| Ink | Dilution (water) | Paper white |

Gouache brand list also includes watercolour lines as planning proxies.

## Brand palettes

**62 lines · ~3,700 paints** under **Brands** and the **Paint library** (filtered by medium): watercolour (22), acrylic (14), oil (9), gouache (8), ink (9).

## Notes

- Tube hex values are **approximate mass-tones for planning**, not brand spectral data or certified colour matches.
- Real paints vary by manufacturer, binder, and batch.
- `spectral.js` is MIT-licensed (vendored under `vendor/`).
