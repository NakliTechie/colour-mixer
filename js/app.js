/**
 * Colour Mixer — watercolour, gouache, acrylic, oil, ink
 * Pigment mixing via spectral.js (Kubelka–Munk)
 */
(function () {
  "use strict";

  const MAX_SLOTS = 4;
  const HISTORY_KEY = "colour-mixer-history-v1";
  const CUSTOM_KEY = "colour-mixer-custom-v1";
  const MAX_HISTORY = 24;
  const BRAND_KEY = "colour-mixer-brand-v1";
  const MODE_KEY = "colour-mixer-mode-v1";

  const MODES = ["watercolour", "gouache", "acrylic", "oil", "ink"];
  const MODE_SHORT = {
    watercolour: "WC",
    gouache: "Gou",
    acrylic: "Ac",
    oil: "Oil",
    ink: "Ink",
  };
  const DEFAULT_GROUND = {
    watercolour: "paper-white",
    gouache: "bristol",
    acrylic: "canvas",
    oil: "linen",
    ink: "paper-white",
  };

  function loadMode() {
    const m = localStorage.getItem(MODE_KEY);
    return MODES.includes(m) ? m : "watercolour";
  }

  /** @type {{ mode: string, slots: MixSlot[], water: number, white: number, black: number, opacity: number, glaze: GlazeLayer[], ground: string, tipIndex: number, custom: Paint[], sampleHex: string|null, brandId: string }} */
  const state = {
    mode: loadMode(),
    slots: [],
    water: 40,
    white: 0,
    black: 0,
    opacity: 90,
    glaze: [],
    ground: DEFAULT_GROUND[loadMode()] || "paper-white",
    tipIndex: 0,
    custom: loadJSON(CUSTOM_KEY, []),
    sampleHex: null,
    brandId: localStorage.getItem(BRAND_KEY) || "wn-pwc",
    /** @type {number|null} target hue 0–360 from wheel click */
    targetHue: null,
  };

  let wheelDrawn = false;
  let showHarmonyRings = true;
  let paintTagRenderer = null;

  // Undo / redo stacks
  const undoStack = [];
  const redoStack = [];
  const MAX_UNDO = 40;

  function usesWhiteBlack() {
    return state.mode === "acrylic" || state.mode === "oil" || state.mode === "gouache";
  }

  function usesDilution() {
    return (
      state.mode === "watercolour" ||
      state.mode === "gouache" ||
      state.mode === "ink"
    );
  }

  function usesBody() {
    return (
      state.mode === "acrylic" ||
      state.mode === "oil" ||
      state.mode === "gouache"
    );
  }

  function isWashMedium() {
    return state.mode === "watercolour" || state.mode === "ink";
  }

  function filterAcrylicOnly(p) {
    // White paints make sense on opaque mediums; hide pure acrylic whites on WC/ink
    if (p.acrylicOnly && isWashMedium()) return false;
    return true;
  }

  /**
   * @typedef {{ id: string, name: string, hex: string, parts: number, note?: string }} MixSlot
   * @typedef {{ id: string, name: string, hex: string, strength: number }} GlazeLayer
   * @typedef {{ id: string, name: string, hex: string, note?: string, family?: string, brandish?: string, acrylicOnly?: boolean }} Paint
   */

  // ——— DOM ———
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const el = {
    body: document.body,
    mixSlots: $("#mix-slots"),
    mixEmpty: $("#mix-empty"),
    waterSlider: $("#water-slider"),
    waterReadout: $("#water-readout"),
    whiteSlider: $("#white-slider"),
    whiteReadout: $("#white-readout"),
    blackSlider: $("#black-slider"),
    blackReadout: $("#black-readout"),
    opacitySlider: $("#opacity-slider"),
    opacityReadout: $("#opacity-readout"),
    swatchResult: $("#swatch-result"),
    swatchGround: $("#swatch-ground"),
    resultHex: $("#result-hex"),
    resultRgb: $("#result-rgb"),
    resultRecipe: $("#result-recipe"),
    comparePigment: $("#compare-pigment"),
    compareRgb: $("#compare-rgb"),
    copyHex: $("#copy-hex"),
    saveMix: $("#save-mix"),
    addGlazeFromMix: $("#add-glaze-from-mix"),
    clearMix: $("#clear-mix"),
    glazeLayers: $("#glaze-layers"),
    glazeEmpty: $("#glaze-empty"),
    glazePreview: $("#glaze-preview"),
    glazeHex: $("#glaze-hex"),
    copyGlazeHex: $("#copy-glaze-hex"),
    useGlazeAsMix: $("#use-glaze-as-mix"),
    clearGlaze: $("#clear-glaze"),
    groundSelect: $("#ground-select"),
    paletteLimited: $("#palette-limited"),
    paletteBrands: $("#palette-brands"),
    paletteBrandGrid: $("#palette-brand-grid"),
    brandSelect: $("#brand-select"),
    brandMeta: $("#brand-meta"),
    paletteNamed: $("#palette-named"),
    paletteSaved: $("#palette-saved"),
    paletteCustom: $("#palette-custom"),
    customSwatches: $("#custom-swatches"),
    customColor: $("#custom-color"),
    customName: $("#custom-name"),
    addCustomSwatch: $("#add-custom-swatch"),
    addCustomToMix: $("#add-custom-to-mix"),
    paletteHint: $("#palette-hint"),
    photoInput: $("#photo-input"),
    photoWorkspace: $("#photo-workspace"),
    photoCanvas: $("#photo-canvas"),
    sampleSwatch: $("#sample-swatch"),
    sampleHex: $("#sample-hex"),
    sampleToMix: $("#sample-to-mix"),
    matchSuggestions: $("#match-suggestions"),
    tipText: $("#tip-text"),
    nextTip: $("#next-tip"),
    historyList: $("#history-list"),
    clearHistory: $("#clear-history"),
    toast: $("#toast"),
    hueWheel: $("#hue-wheel"),
    wheelReadout: $("#wheel-readout"),
    wheelSuggestions: $("#wheel-suggestions"),
    ladders: $("#ladders"),
    valueStripHint: $("#value-strip-hint"),
    tempChip: $("#temp-chip"),
    stickyResult: $("#sticky-result"),
    stickySwatch: $("#sticky-swatch"),
    stickyHex: $("#sticky-hex"),
    stickyRecipe: $("#sticky-recipe"),
    stickyCopy: $("#sticky-copy"),
    trySampleMix: $("#try-sample-mix"),
    glazePanel: $("#glaze-panel"),
    referencePanel: $("#reference-panel"),
  };

  // ——— Utils ———
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore quota */
    }
  }

  function uid(prefix = "id") {
    return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function hexToRgb(hex) {
    const h = hex.replace("#", "").trim();
    const full =
      h.length === 3
        ? h
            .split("")
            .map((c) => c + c)
            .join("")
        : h;
    const n = parseInt(full, 16);
    return {
      r: (n >> 16) & 255,
      g: (n >> 8) & 255,
      b: n & 255,
    };
  }

  function rgbToHex(r, g, b) {
    const to = (v) =>
      clamp(Math.round(v), 0, 255)
        .toString(16)
        .padStart(2, "0");
    return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
  }

  function normalizeHex(hex) {
    if (!hex) return "#FFFFFF";
    let h = String(hex).trim();
    if (!h.startsWith("#")) h = "#" + h;
    const rgb = hexToRgb(h);
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  }

  function toast(msg) {
    el.toast.hidden = false;
    el.toast.textContent = msg;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      el.toast.hidden = true;
    }, 1800);
  }

  function spectralAvailable() {
    return typeof spectral !== "undefined" && spectral.Color && spectral.mix;
  }

  /** Mix pigments with spectral.js; fall back to weighted RGB if needed. */
  function mixPigments(entries) {
    // entries: [{ hex, factor }] factor > 0
    const valid = entries.filter((e) => e.factor > 0 && e.hex);
    if (!valid.length) return "#FFFFFF";

    if (spectralAvailable()) {
      try {
        const args = valid.map((e) => [
          new spectral.Color(normalizeHex(e.hex)),
          e.factor,
        ]);
        const mixed = spectral.mix(...args);
        return normalizeHex(mixed.toString({ format: "hex" }));
      } catch (err) {
        console.warn("spectral.mix failed, falling back", err);
      }
    }

    // RGB weighted average fallback
    let r = 0,
      g = 0,
      b = 0,
      t = 0;
    for (const e of valid) {
      const c = hexToRgb(normalizeHex(e.hex));
      r += c.r * e.factor;
      g += c.g * e.factor;
      b += c.b * e.factor;
      t += e.factor;
    }
    return rgbToHex(r / t, g / t, b / t);
  }

  function mixRgbAverage(entries) {
    const valid = entries.filter((e) => e.factor > 0 && e.hex);
    if (!valid.length) return "#FFFFFF";
    let r = 0,
      g = 0,
      b = 0,
      t = 0;
    for (const e of valid) {
      const c = hexToRgb(normalizeHex(e.hex));
      r += c.r * e.factor;
      g += c.g * e.factor;
      b += c.b * e.factor;
      t += e.factor;
    }
    return rgbToHex(r / t, g / t, b / t);
  }

  /** Alpha composite src over dst. alpha 0–1. */
  function compositeOver(dstHex, srcHex, alpha) {
    const a = clamp(alpha, 0, 1);
    const d = hexToRgb(normalizeHex(dstHex));
    const s = hexToRgb(normalizeHex(srcHex));
    return rgbToHex(
      s.r * a + d.r * (1 - a),
      s.g * a + d.g * (1 - a),
      s.b * a + d.b * (1 - a)
    );
  }

  /**
   * Optical glaze: blend glaze pigment toward underpainting with spectral mix,
   * then composite. strength 0–1 = wash strength / covering.
   */
  function applyGlazeLayer(underHex, layerHex, strength) {
    const s = clamp(strength, 0, 1);
    if (s <= 0.001) return underHex;

    // Mix under + glaze pigment by strength for more paint-like optical shift
    const optical = mixPigments([
      { hex: underHex, factor: 1 - s * 0.85 },
      { hex: layerHex, factor: s },
    ]);
    // Soften with alpha composite so paper/canvas still reads
    return compositeOver(underHex, optical, Math.min(1, s * 1.05));
  }

  function groundHex() {
    const g = window.GROUNDS[state.ground];
    return g ? g.hex : "#FFFEFA";
  }

  // ——— Core mix computation ———
  function baseMixEntries() {
    return state.slots.map((s) => ({
      hex: s.hex,
      factor: Math.max(0.01, s.parts),
      name: s.name,
      parts: s.parts,
    }));
  }

  function blackName() {
    return state.mode === "oil" || state.mode === "gouache" ? "Ivory Black" : "Carbon Black";
  }

  /**
   * @param {{ water?: number, white?: number, black?: number, opacity?: number, extra?: { hex: string, factor: number, name: string }[] }} [ov]
   *   `extra` factors are fractions of the mix's pigment total — 0.5 means half as much as all the tubes together.
   */
  function computeMassTone(ov = {}) {
    const white = ov.white ?? state.white;
    const black = ov.black ?? state.black;
    const base = baseMixEntries();
    if (!base.length) return null;

    const entries = [...base];
    const pigmentTotal = base.reduce((a, e) => a + e.factor, 0);
    if (usesWhiteBlack()) {
      if (white > 0) {
        entries.push({
          hex: "#F7F5F0",
          factor: (white / 100) * pigmentTotal * 1.4,
          name: state.mode === "gouache" ? "Zinc / Titanium White" : "Titanium White",
        });
      }
      if (black > 0) {
        entries.push({
          hex: "#1A1A1A",
          factor: (black / 100) * pigmentTotal * 1.1,
          name: blackName(),
        });
      }
    }
    for (const e of ov.extra || []) {
      if (e.factor > 0) entries.push({ ...e, factor: e.factor * pigmentTotal });
    }
    return {
      pigment: mixPigments(entries),
      rgbAvg: mixRgbAverage(entries),
      entries,
    };
  }

  /**
   * @param {{ water?: number, white?: number, black?: number, opacity?: number }} [ov]
   */
  function computeDisplayedResult(ov = {}) {
    const water = ov.water ?? state.water;
    const opacity = ov.opacity ?? state.opacity;
    const mass = computeMassTone(ov);
    const ground = groundHex();
    if (!mass) {
      return {
        display: ground,
        mass: null,
        pigment: ground,
        rgbAvg: ground,
        alpha: 0,
        recipe: "Add paints to build a recipe.",
      };
    }

    let display;
    let alpha;

    if (state.mode === "watercolour" || state.mode === "ink") {
      alpha = 1 - water / 100;
      const wash =
        water > 5
          ? mixPigments([
              { hex: mass.pigment, factor: Math.max(0.05, alpha) },
              { hex: ground, factor: water / 100 },
            ])
          : mass.pigment;
      const cover =
        state.mode === "ink"
          ? clamp(alpha * 1.12, 0.06, 1)
          : clamp(alpha * 1.05, 0.05, 1);
      display = compositeOver(ground, wash, cover);
    } else if (state.mode === "gouache") {
      const body = opacity / 100;
      const wet = 1 - water / 100;
      alpha = clamp(body * (0.45 + 0.55 * wet), 0.12, 1);
      const film =
        water > 10
          ? mixPigments([
              { hex: mass.pigment, factor: Math.max(0.1, wet) },
              { hex: ground, factor: water / 200 },
            ])
          : mass.pigment;
      display = compositeOver(ground, film, alpha);
    } else {
      alpha = opacity / 100;
      display = compositeOver(ground, mass.pigment, alpha);
    }

    return {
      display,
      mass: mass.pigment,
      pigment: mass.pigment,
      rgbAvg: mass.rgbAvg,
      alpha,
      recipe: buildRecipe(mass.entries),
    };
  }

  // ——— Colour helpers (wheel / temperature) ———
  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
          break;
        case g:
          h = ((b - r) / d + 2) / 6;
          break;
        default:
          h = ((r - g) / d + 4) / 6;
      }
    }
    return { h: h * 360, s, l };
  }

  function hexToHsl(hex) {
    const { r, g, b } = hexToRgb(normalizeHex(hex));
    return rgbToHsl(r, g, b);
  }

  function temperatureLabel(h, s, l) {
    if (s < 0.08 || l < 0.08 || l > 0.92) return "Neutral / low chroma";
    // Warm: red–yellow–orange; cool: green–cyan–blue–violet
    if (h < 70 || h >= 330) return "Warm bias";
    if (h >= 70 && h < 100) return "Warm–neutral (yellow-green)";
    if (h >= 100 && h < 280) return "Cool bias";
    return "Cool–warm edge (magenta)";
  }

  function hueDistance(a, b) {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  /** The water / white / black / body notes that follow a recipe's parts. */
  function recipeControlBits() {
    const bits = [];
    if (usesDilution()) {
      const word = state.mode === "ink" ? "dilution" : "water";
      const strength = state.mode === "ink" ? "strength" : "wash strength";
      bits.push(`${word} ~${state.water}% (${strength} ${100 - state.water}%)`);
    }
    if (state.white > 0 && usesWhiteBlack()) bits.push(`+${state.white}% white`);
    if (state.black > 0 && usesWhiteBlack()) bits.push(`+${state.black}% black`);
    if (usesBody()) bits.push(`body ${state.opacity}%`);
    return bits;
  }

  function buildRecipe(entries) {
    if (!entries || !entries.length) return "Add paints to build a recipe.";

    const named = entries.filter((e) => e.name);
    const fromSlots = named.length ? named : entries;

    if (state.slots.length) {
      const total = state.slots.reduce((a, s) => a + s.parts, 0) || 1;
      const parts = state.slots
        .map((s) => {
          const pct = Math.round((s.parts / total) * 100);
          return `${s.parts} part${s.parts === 1 ? "" : "s"} ${s.name} (${pct}%)`;
        })
        .join(" + ");

      const bits = recipeControlBits();
      const suffix = bits.length ? " · " + bits.join(", ") : "";
      return parts + suffix;
    }

    return fromSlots.map((e) => e.name || e.hex).join(" + ");
  }

  function computeGlazeComposite() {
    let under = groundHex();
    for (const layer of state.glaze) {
      under = applyGlazeLayer(under, layer.hex, layer.strength / 100);
    }
    return under;
  }

  // ——— Render ———
  const CONTROL_COPY = {
    "#water-label": { ink: "Dilution (water)", default: "Water" },
    "#water-hint": {
      watercolour:
        "More water → lighter wash. Paper is your lightest value — avoid white paint when you can.",
      gouache:
        "Water thins for washes; dry gouache is opaque. Designers often lighten with white, not only water.",
      ink: "More water → lighter wash. Layer dry glazes for depth; dye inks stain, pigment inks sit more on the surface.",
      default:
        "More water → lighter wash. Paper is your lightest value — avoid white paint when you can.",
    },
    "#white-label": {
      gouache: "White (zinc / titanium)",
      oil: "Titanium / lead white (proxy)",
      default: "Titanium white",
    },
    "#black-label": {
      oil: "Ivory / lamp black",
      gouache: "Ivory / lamp black",
      default: "Carbon black",
    },
    "#opacity-label": {
      oil: "Body / paint load",
      gouache: "Opacity / body",
      default: "Body / covering power",
    },
    "#body-hint": {
      gouache:
        "High opacity covers like designer’s gouache. Lower body + water for more watercolour-like layers.",
      oil: "Mass-tone first, then tint/shade. Lower body ≈ more medium — fat-over-lean still applies on the canvas.",
      default:
        "White tints, black shades. High body covers the ground; lower body acts more like a glaze.",
    },
  };

  function updateControlCopy() {
    for (const [sel, copy] of Object.entries(CONTROL_COPY)) {
      const node = $(sel);
      if (node) node.textContent = copy[state.mode] ?? copy.default;
    }
  }

  function renderMode() {
    el.body.dataset.mode = state.mode;
    try {
      localStorage.setItem(MODE_KEY, state.mode);
    } catch {
      /* ignore */
    }

    $$(".mode-btn").forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    // Support data-show-mode (single) and data-show-modes (space-separated)
    $$("[data-show-mode], [data-show-modes]").forEach((node) => {
      const multi = (node.dataset.showModes || "")
        .split(/\s+/)
        .filter(Boolean);
      const single = node.dataset.showMode;
      const modes = multi.length ? multi : single ? [single] : [];
      const show = modes.includes(state.mode);
      node.hidden = !show;
    });

    updateControlCopy();

    // Preferred ground for each medium (user can still change after)
    const preferred = DEFAULT_GROUND[state.mode];
    if (preferred && el.groundSelect && el.groundSelect.querySelector(`option[value="${preferred}"]`)) {
      state.ground = preferred;
      el.groundSelect.value = preferred;
    }

    // Ensure selected brand is valid for this medium
    const brands = brandsForMode();
    if (brands.length && !brands.some((b) => b.id === state.brandId)) {
      state.brandId = brands[0].id;
      try {
        localStorage.setItem(BRAND_KEY, state.brandId);
      } catch {
        /* ignore */
      }
    }
    renderTip();
    renderPalettes();
    renderAll();
  }

  function brandsForMode() {
    const list = window.BRAND_PALETTES || [];
    return list
      .filter((b) => {
        if (b.medium === "both" || b.medium === "all") return true;
        // Gouache can also use watercolour lines as planning proxies
        if (state.mode === "gouache") {
          return b.medium === "gouache" || b.medium === "watercolour";
        }
        return b.medium === state.mode;
      })
      .slice()
      .sort((a, b) => {
        // Prefer exact medium first
        const score = (x) => (x.medium === state.mode ? 0 : 1);
        const d = score(a) - score(b);
        if (d !== 0) return d;
        const ka = `${a.brand} ${a.line}`.toLowerCase();
        const kb = `${b.brand} ${b.line}`.toLowerCase();
        return ka.localeCompare(kb);
      });
  }

  function currentBrand() {
    const brands = brandsForMode();
    let brand = brands.find((b) => b.id === state.brandId);
    if (!brand) {
      brand = brands[0] || null;
      if (brand) state.brandId = brand.id;
    }
    return brand;
  }

  function renderBrandSelect() {
    if (!el.brandSelect) return;
    const brands = brandsForMode();
    el.brandSelect.innerHTML = brands
      .map(
        (b) =>
          `<option value="${escapeHtml(b.id)}">${escapeHtml(b.brand)} — ${escapeHtml(b.line)}</option>`
      )
      .join("");
    const brand = currentBrand();
    if (brand) {
      el.brandSelect.value = brand.id;
      el.brandMeta.textContent = brand.note
        ? `${brand.note} · approx. mass-tones for planning`
        : "Approximate mass-tones for planning — not brand-certified.";
    } else {
      el.brandMeta.textContent = "No brand lines for this medium.";
    }
  }

  function renderBrandGrid() {
    const brand = currentBrand();
    if (!brand || !el.paletteBrandGrid) {
      if (el.paletteBrandGrid) el.paletteBrandGrid.innerHTML = "";
      return;
    }
    const paints = brand.paints
      .filter(filterAcrylicOnly)
      .map((p) => ({
        ...p,
        id: p.id || `${brand.id}-${p.name}`,
        name: p.name,
        displayBrand: brand.brand,
        brandLine: brand.line,
      }));
    paintGrid(el.paletteBrandGrid, paints, false, {
      showPigment: true,
      brandLabel: `${brand.brand} ${brand.line}`,
    });
  }

  function renderPalettes() {
    paintGrid(el.paletteLimited, window.PAINT_PALETTES.limited);
    const named = window.PAINT_PALETTES.named.filter(filterAcrylicOnly);
    paintGrid(el.paletteNamed, named);
    paintGrid(el.customSwatches, state.custom, true);
    renderBrandSelect();
    renderBrandGrid();
  }

  function paintGrid(container, paints, isCustom = false, opts = {}) {
    if (!container) return;
    container.innerHTML = "";
    paints.forEach((paint) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch-btn";
      const bits = [
        paint.name,
        paint.pigment,
        paint.note || paint.brandish || "",
        opts.brandLabel,
        paint.hex,
      ].filter(Boolean);
      btn.title = bits.join(" — ");
      const pigmentHtml =
        opts.showPigment && paint.pigment
          ? `<span class="pigment">${escapeHtml(paint.pigment)}</span>`
          : "";
      const tagsHtml =
        typeof paintTagRenderer === "function" ? paintTagRenderer(paint) : "";
      btn.innerHTML = `<span class="chip" style="background:${normalizeHex(paint.hex)}"></span><span class="label">${escapeHtml(paint.name)}${pigmentHtml}${tagsHtml}</span>`;
      btn.addEventListener("click", () => {
        // When adding brand paint, include brand in the slot name if useful
        const mixPaint = { ...paint };
        if (paint.displayBrand && !paint.name.includes(paint.displayBrand)) {
          // Keep short tube name for recipe readability; brand is in title
          mixPaint.note = [paint.displayBrand, paint.brandLine, paint.note]
            .filter(Boolean)
            .join(" · ");
        }
        addToMix(mixPaint);
      });
      if (isCustom) {
        btn.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          state.custom = state.custom.filter((c) => c.id !== paint.id);
          saveJSON(CUSTOM_KEY, state.custom);
          renderPalettes();
          toast("Removed custom swatch");
        });
      }
      container.appendChild(btn);
    });
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMixSlots() {
    el.mixSlots.innerHTML = "";
    el.mixEmpty.hidden = state.slots.length > 0;

    state.slots.forEach((slot, index) => {
      const row = document.createElement("div");
      row.className = "mix-slot";
      const traits =
        typeof window.inferPaintTraits === "function"
          ? window.inferPaintTraits(slot)
          : slot;
      const tagsHtml =
        typeof paintTagRenderer === "function"
          ? paintTagRenderer(traits)
          : "";
      row.innerHTML = `
        <div class="slot-chip" style="background:${normalizeHex(slot.hex)}"></div>
        <div class="slot-meta">
          <div class="slot-name">${escapeHtml(slot.name)}</div>
          ${tagsHtml}
          <div class="slot-parts">
            <input type="range" min="1" max="12" step="1" value="${slot.parts}" data-slot-index="${index}" aria-label="Parts for ${escapeHtml(slot.name)}" />
            <span class="parts-val">${slot.parts} part${slot.parts === 1 ? "" : "s"}</span>
          </div>
        </div>
        <button type="button" class="remove-slot" data-remove="${index}" aria-label="Remove ${escapeHtml(slot.name)}">×</button>
      `;
      el.mixSlots.appendChild(row);
    });
  }

  function renderResult() {
    const result = computeDisplayedResult();
    const ground = groundHex();

    el.swatchGround.style.backgroundColor = ground;
    el.swatchResult.style.backgroundColor = result.display;
    el.resultHex.textContent = result.display;
    const rgb = hexToRgb(result.display);
    el.resultRgb.textContent = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    el.resultRecipe.textContent = result.recipe;

    el.comparePigment.style.backgroundColor = result.pigment;
    el.compareRgb.style.backgroundColor = result.rgbAvg;

    const hasMix = state.slots.length > 0;
    el.saveMix.disabled = !hasMix;
    el.addGlazeFromMix.disabled = !hasMix;

    // Readouts
    el.waterReadout.textContent = `${state.water}%`;
    el.whiteReadout.textContent = `${state.white}%`;
    el.blackReadout.textContent = `${state.black}%`;
    el.opacityReadout.textContent = `${state.opacity}%`;

    // Sticky mobile bar
    if (el.stickyResult) {
      if (hasMix) {
        el.stickyResult.hidden = false;
        if (el.stickySwatch) el.stickySwatch.style.backgroundColor = result.display;
        if (el.stickyHex) el.stickyHex.textContent = result.display;
        if (el.stickyRecipe) {
          el.stickyRecipe.textContent = result.recipe;
        }
      } else {
        el.stickyResult.hidden = true;
      }
    }

    renderHueWheel(result);
    renderLadders();

    document.dispatchEvent(
      new CustomEvent("mixer:update", {
        detail: {
          slots: state.slots.map((s) => ({ ...s })),
          result,
          mode: state.mode,
        },
      })
    );
  }

  function snapshotState() {
    return {
      mode: state.mode,
      slots: state.slots.map((s) => ({ ...s })),
      water: state.water,
      white: state.white,
      black: state.black,
      opacity: state.opacity,
      ground: state.ground,
      glaze: state.glaze.map((g) => ({ ...g })),
    };
  }

  function pushUndo() {
    undoStack.push(snapshotState());
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack.length = 0;
  }

  const SLIDER_KEYS = ["water", "white", "black", "opacity"];

  /** Push state's slider values into the range inputs. */
  function syncSliders() {
    for (const key of SLIDER_KEYS) {
      el[`${key}Slider`].value = String(state[key]);
    }
  }

  function applySnapshot(snap) {
    if (!snap) return;
    state.mode = MODES.includes(snap.mode) ? snap.mode : state.mode;
    state.slots = (snap.slots || []).map((s) => ({ ...s }));
    for (const key of SLIDER_KEYS) state[key] = snap[key] ?? state[key];
    if (snap.ground) state.ground = snap.ground;
    if (snap.glaze) state.glaze = snap.glaze.map((g) => ({ ...g }));
    syncSliders();
    if (el.groundSelect) el.groundSelect.value = state.ground;
    renderMode();
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshotState());
    applySnapshot(undoStack.pop());
    toast("Undo");
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshotState());
    applySnapshot(redoStack.pop());
    toast("Redo");
  }

  function clearSlotsOnly() {
    state.slots = [];
    renderAll();
  }

  function trySampleMix() {
    pushUndo();
    state.mode = "watercolour";
    state.slots = [];
    state.water = 40;
    state.white = 0;
    state.black = 0;
    state.opacity = 90;
    if (el.waterSlider) el.waterSlider.value = "40";
    if (el.whiteSlider) el.whiteSlider.value = "0";
    if (el.blackSlider) el.blackSlider.value = "0";
    if (el.opacitySlider) el.opacitySlider.value = "90";

    const limited = window.PAINT_PALETTES.limited || [];
    const ultra = limited.find((p) => /ultramarine/i.test(p.name));
    const sienna = limited.find((p) => /burnt sienna/i.test(p.name));
    if (ultra) {
      state.slots.push({
        id: uid("slot"),
        name: ultra.name,
        hex: normalizeHex(ultra.hex),
        parts: 1,
      });
    }
    if (sienna) {
      state.slots.push({
        id: uid("slot"),
        name: sienna.name,
        hex: normalizeHex(sienna.hex),
        parts: 1,
      });
    }
    if (el.referencePanel) el.referencePanel.open = true;
    renderMode();
    // The sample deliberately returns a neutral, and Mud watch will flag it.
    // Say why, so a first-timer reads the grey as the lesson, not a mistake.
    const lesson = document.getElementById("sample-lesson");
    if (lesson) {
      lesson.textContent =
        "This pair sits opposite each other on the wheel, so they cancel into a grey — that is what “Mud watch” is reporting. Complements are how you mix neutrals on purpose; slide the parts to lean it warm or cool.";
      lesson.hidden = false;
    }
    toast("Sample mix: Ultramarine + Burnt Sienna");
    const block = document.getElementById("result-block");
    if (block) {
      block.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function ensureWheelBase() {
    const canvas = el.hueWheel;
    if (!canvas || wheelDrawn) return;
    const size = canvas.width;
    const ctx = canvas.getContext("2d");
    const cx = size / 2;
    const cy = size / 2;
    const rOuter = size / 2 - 2;
    const rInner = rOuter * 0.22;
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const i = (y * size + x) * 4;
        if (dist > rOuter || dist < rInner) {
          data[i + 3] = 0;
          continue;
        }
        // angle: 0° at +x (red), clockwise in screen coords → standard HSL
        let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (ang < 0) ang += 360;
        const sat = (dist - rInner) / (rOuter - rInner);
        // HSL → RGB at L=0.5
        const h = ang / 360;
        const s = clamp(sat, 0, 1);
        const l = 0.5;
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        const hue2rgb = (t) => {
          if (t < 0) t += 1;
          if (t > 1) t -= 1;
          if (t < 1 / 6) return p + (q - p) * 6 * t;
          if (t < 1 / 2) return q;
          if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
          return p;
        };
        data[i] = Math.round(hue2rgb(h + 1 / 3) * 255);
        data[i + 1] = Math.round(hue2rgb(h) * 255);
        data[i + 2] = Math.round(hue2rgb(h - 1 / 3) * 255);
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // soft hole
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(cx, cy, rInner - 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
    // cache base to offscreen
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    off.getContext("2d").drawImage(canvas, 0, 0);
    canvas._base = off;
    wheelDrawn = true;
  }

  function renderHueWheel(result) {
    const canvas = el.hueWheel;
    if (!canvas) return;
    ensureWheelBase();
    const size = canvas.width;
    const ctx = canvas.getContext("2d");
    const cx = size / 2;
    const cy = size / 2;
    const rOuter = size / 2 - 2;
    const rInner = rOuter * 0.22;
    const rMid = (rInner + rOuter) / 2;

    if (canvas._base) {
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(canvas._base, 0, 0);
    }

    const plot = (hex, style) => {
      const hsl = hexToHsl(hex);
      if (hsl.s < 0.04) {
        // near-grey → center
        drawDot(cx, cy, style);
        return;
      }
      const ang = (hsl.h * Math.PI) / 180;
      const sat = clamp(hsl.s, 0.15, 1);
      const r = rInner + (rOuter - rInner) * sat;
      drawDot(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, style);
    };

    function drawDot(x, y, style) {
      ctx.beginPath();
      if (style === "mix") {
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#1c1a17";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = result.display;
        ctx.fill();
      } else if (style === "tube") {
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(28,26,23,0.55)";
        ctx.stroke();
      } else if (style === "target") {
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.strokeStyle = "#1c1a17";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 10, y);
        ctx.lineTo(x + 10, y);
        ctx.moveTo(x, y - 10);
        ctx.lineTo(x, y + 10);
        ctx.stroke();
      }
    }

    // Harmony rings for current mix
    if (showHarmonyRings && state.slots.length) {
      drawHarmonyRings(ctx, hexToHsl(result.display), cx, cy, rMid);
    }

    // Parent tubes
    state.slots.forEach((s) => plot(s.hex, "tube"));

    // Current mix
    if (state.slots.length) plot(result.display, "mix");
    renderWheelReadout(result);

    // Target from click
    if (state.targetHue != null) {
      const ang = (state.targetHue * Math.PI) / 180;
      drawDot(cx + Math.cos(ang) * rMid, cy + Math.sin(ang) * rMid, "target");
      renderWheelSuggestions(state.targetHue);
    } else if (el.wheelSuggestions) {
      el.wheelSuggestions.innerHTML = "";
    }
  }

  /** Analogous band plus complement and triad rings around the wheel's mid radius. */
  function drawHarmonyRings(ctx, hsl, cx, cy, rMid) {
    if (hsl.s < 0.08) return;
    const ringAt = (hue, color, width) => {
      const ang = (hue * Math.PI) / 180;
      const x = cx + Math.cos(ang) * rMid;
      const y = cy + Math.sin(ang) * rMid;
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = width || 1.5;
      ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    // analogous band
    ctx.beginPath();
    ctx.strokeStyle = "rgba(28,26,23,0.2)";
    ctx.lineWidth = 6;
    const start = ((hsl.h - 30) * Math.PI) / 180;
    const end = ((hsl.h + 30) * Math.PI) / 180;
    ctx.arc(cx, cy, rMid, start, end);
    ctx.stroke();
    ringAt((hsl.h + 180) % 360, "rgba(28,26,23,0.45)", 2);
    ringAt((hsl.h + 120) % 360, "rgba(43,76,155,0.5)", 1.5);
    ringAt((hsl.h + 240) % 360, "rgba(43,76,155,0.5)", 1.5);
  }

  function renderWheelReadout(result) {
    if (!state.slots.length) {
      if (el.tempChip) el.tempChip.hidden = true;
      if (el.wheelReadout) {
        el.wheelReadout.textContent = state.targetHue != null
          ? `Target hue ≈ ${Math.round(state.targetHue)}° — add paints or pick a suggestion`
          : "Add paints to place your mix on the wheel.";
      }
      return;
    }
    const hsl = hexToHsl(result.display);
    const temp = temperatureLabel(hsl.h, hsl.s, hsl.l);
    if (el.tempChip) {
      el.tempChip.hidden = false;
      el.tempChip.textContent = temp;
    }
    if (el.wheelReadout) {
      el.wheelReadout.textContent =
        hsl.s < 0.06
          ? `Mix is low-chroma (≈ neutral) · ${result.display}`
          : `Hue ≈ ${Math.round(hsl.h)}° · ${temp} · ${result.display}`;
    }
  }

  function renderWheelSuggestions(hue) {
    if (!el.wheelSuggestions) return;
    const paints = window.PAINT_PALETTES.limited
      .map((p) => {
        const hsl = hexToHsl(p.hex);
        return {
          ...p,
          dist: hsl.s < 0.05 ? 999 : hueDistance(hue, hsl.h),
          hue: hsl.h,
        };
      })
      .filter((p) => p.dist < 999)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);

    el.wheelSuggestions.innerHTML = paints
      .map(
        (p) =>
          `<button type="button" class="wheel-sug" data-sug-hex="${escapeHtml(p.hex)}" data-sug-name="${escapeHtml(p.name)}">
            <span class="mini" style="background:${normalizeHex(p.hex)}"></span>
            <span style="flex:1">${escapeHtml(p.name)}</span>
            <span class="micro">Δ${Math.round(p.dist)}°</span>
          </button>`
      )
      .join("");
  }

  function handleWheelPointer(clientX, clientY) {
    const canvas = el.hueWheel;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const rOuter = canvas.width / 2 - 2;
    const rInner = rOuter * 0.22;
    if (dist < rInner * 0.5 || dist > rOuter + 4) return;
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    state.targetHue = ang;
    renderHueWheel(computeDisplayedResult());
  }

  // ——— Tints · tones · shades ———
  // Every ladder is 7 steps of the current mix pushed one way: toward white
  // (or water on wash mediums), toward its complement, toward black. Opaque
  // mediums get a fourth row for body. Each step carries a `data-load` payload
  // so a tap can reproduce it in the mixer.

  const TINT_WATER = [0, 12, 25, 40, 55, 70, 85];
  const TINT_WHITE = [0, 10, 25, 40, 55, 70, 85];
  const SHADE_BLACK = [0, 5, 10, 20, 30, 45, 60];
  const EXTRA_FRACTIONS = [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1];
  const BODY_OPACITY = [20, 35, 50, 65, 80, 90, 100];
  const GOUACHE_BODY = [
    [70, 40], [50, 55], [35, 70], [20, 80], [10, 90], [5, 95], [0, 100],
  ];

  function inMix(paint) {
    return state.slots.some(
      (s) => s.hex.toLowerCase() === normalizeHex(paint.hex).toLowerCase()
    );
  }

  /** Nearest limited-palette paint to the complement of the mass tone, or null when the mix is already neutral. */
  function complementPaint(massHex) {
    const rgb = hexToRgb(normalizeHex(massHex));
    const chroma = (Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b)) / 255;
    if (chroma < 0.12) return null;
    const target = (hexToHsl(massHex).h + 180) % 360;
    const best = window.PAINT_PALETTES.limited
      .filter((p) => p.family !== "neutral" && filterAcrylicOnly(p) && !inMix(p))
      .map((p) => ({ p, dist: hueDistance(target, hexToHsl(p.hex).h) }))
      .sort((a, b) => a.dist - b.dist)[0];
    return best ? best.p : null;
  }

  /** A black tube from the current brand line, falling back to the limited palette's Ivory Black. */
  function washBlackPaint() {
    const brand = currentBrand();
    const order = ["ivory black", "lamp black", "mars black", "carbon black", "black"];
    const paints = (brand && brand.paints) || [];
    for (const key of order) {
      const hit = paints.find((p) => p.name.toLowerCase().includes(key) && !p.acrylicOnly);
      if (hit) return { name: hit.name, hex: hit.hex, note: hit.pigment };
    }
    return { name: "Ivory Black", hex: "#1A1A1A" };
  }

  function stepLabel(v, unit) {
    return v === 0 ? "mix" : `${unit}${v}`;
  }

  function fractionLabel(f) {
    if (f === 0) return "mix";
    return f === 1 ? "1:1" : `+${Math.round(f * 100)}%`;
  }

  /** A row that mixes `paint` in at each of EXTRA_FRACTIONS; wash mediums show it at full strength. */
  function extraPaintRow(name, via, paint, strength) {
    return {
      name,
      via,
      steps: EXTRA_FRACTIONS.map((f) => ({
        hex: computeDisplayedResult({
          ...strength,
          extra: [{ hex: paint.hex, factor: f, name: paint.name }],
        }).display,
        label: fractionLabel(f),
        current: false,
        load: f === 0 ? null : { paint, fraction: f },
      })),
    };
  }

  /** A row that sweeps one slider; the step matching the slider's value is marked current. */
  function sliderRow(name, via, key, values, label) {
    return {
      name,
      via,
      steps: values.map((v) => ({
        hex: computeDisplayedResult({ [key]: v }).display,
        label: label(v),
        current: state[key] === v,
        load: { [key]: v },
      })),
    };
  }

  function tintRow() {
    if (isWashMedium()) {
      const via = state.mode === "ink" ? "dilution" : "water — paper is the white";
      return sliderRow("Tints", via, "water", TINT_WATER, (v) => stepLabel(v, "w"));
    }
    const via = state.mode === "gouache" ? "zinc / titanium white" : "titanium white";
    return sliderRow("Tints", via, "white", TINT_WHITE, (v) => (v === 0 ? "0" : `+${v}`));
  }

  function toneRow(mass, strength) {
    const comp = complementPaint(mass);
    if (!comp) {
      return { name: "Tones", via: "mix is already neutral — nothing left to grey down", steps: [] };
    }
    const via = `+ ${comp.name} (complement)${isWashMedium() ? ", at full strength" : ""}`;
    return extraPaintRow("Tones", via, comp, strength);
  }

  function shadeRow(strength) {
    if (isWashMedium()) {
      const blk = washBlackPaint();
      const via = `+ ${blk.name}, at full strength — most painters darken with the complement instead`;
      return extraPaintRow("Shades", via, blk, strength);
    }
    return sliderRow("Shades", blackName().toLowerCase(), "black", SHADE_BLACK, (v) =>
      v === 0 ? "0" : `+${v}`
    );
  }

  /** Opaque mediums only — wash strength is already the tint row. */
  function bodyRow() {
    const isG = state.mode === "gouache";
    const via = isG ? "water and body — thin wash to full matte" : "thin glaze to full covering power";
    const steps = (isG ? GOUACHE_BODY : BODY_OPACITY).map((v) => {
      const ov = isG ? { water: v[0], opacity: v[1] } : { opacity: v };
      const opacity = isG ? v[1] : v;
      return {
        hex: computeDisplayedResult(ov).display,
        label: opacity === 100 ? "full" : `${opacity}%`,
        current: SLIDER_KEYS.every((k) => ov[k] == null || state[k] === ov[k]),
        load: ov,
      };
    });
    return { name: "Body", via, steps };
  }

  function ladderStepHtml(row, st) {
    const cls = `value-step${st.current ? " is-current" : ""}`;
    const inner = `<span class="chip" style="background:${st.hex}"></span>
      <span class="lbl">${escapeHtml(st.label)}</span>`;
    if (!st.load) return `<div class="${cls}" title="${escapeHtml(st.hex)}">${inner}</div>`;
    const load = escapeHtml(JSON.stringify(st.load));
    const aria = escapeHtml(`${row.name} ${st.label} — ${st.hex}`);
    return `<button type="button" class="${cls}" data-load="${load}" aria-label="${aria}">${inner}</button>`;
  }

  function renderLadders() {
    if (!el.ladders) return;
    if (!state.slots.length) {
      el.ladders.innerHTML =
        '<p class="micro">Add paints to see tints, tones and shades.</p>';
      return;
    }

    const wash = isWashMedium();
    const mass = computeMassTone().pigment;
    // Tones and shades are about the pigment mix, not the wash — on wash
    // mediums show them at full strength so the rows all start from one chip.
    const strength = wash ? { water: 0 } : {};
    const rows = [tintRow(), toneRow(mass, strength), shadeRow(strength)];
    if (!wash) rows.push(bodyRow());

    el.ladders.innerHTML = rows
      .map((row) => {
        const steps = row.steps.length
          ? `<div class="value-strip">${row.steps.map((st) => ladderStepHtml(row, st)).join("")}</div>`
          : "";
        return `<div class="ladder">
          <p class="ladder-head"><strong>${escapeHtml(row.name)}</strong> <span class="micro">${escapeHtml(row.via)}</span></p>
          ${steps}
        </div>`;
      })
      .join("");
  }

  // Add `paint` at `fraction` of the mix's current pigment total. Parts are
  // integers, so a small fraction of a 1-part mix scales the existing slots
  // up first — "+10%" on one tube becomes 10 parts to 1, not 1 to 1.
  function addToMixWithParts(paint, fraction) {
    const hex = normalizeHex(paint.hex).toLowerCase();
    const others = state.slots.filter(
      (s) => !(s.hex.toLowerCase() === hex && s.name === paint.name)
    );
    const total = others.reduce((a, s) => a + s.parts, 0);
    const maxPart = Math.max(...others.map((s) => s.parts), 1);
    let best = { m: 1, parts: 1, err: Infinity };
    for (let m = 1; m * maxPart <= 12; m++) {
      const parts = clamp(Math.round(fraction * total * m), 1, 12);
      const err = Math.abs(parts / (total * m) - fraction);
      if (err < best.err - 1e-9) best = { m, parts, err };
    }
    let slot = state.slots.find(
      (s) => s.hex.toLowerCase() === hex && s.name === paint.name
    );
    if (slot) {
      pushUndo();
    } else {
      if (!addToMix(paint)) return;
      slot = state.slots[state.slots.length - 1];
    }
    for (const s of others) s.parts = s.parts * best.m;
    slot.parts = best.parts;
    renderAll();
    toast(`${paint.name} at ${best.parts} part${best.parts === 1 ? "" : "s"} to ${total * best.m}`);
  }

  function loadLadderStep(load) {
    if (load.paint) {
      addToMixWithParts(load.paint, load.fraction);
      return;
    }
    pushUndo();
    for (const key of SLIDER_KEYS) {
      if (load[key] != null) state[key] = load[key];
    }
    syncSliders();
    renderResult();
  }

  function renderGlaze() {
    el.glazeLayers.innerHTML = "";
    el.glazeEmpty.hidden = state.glaze.length > 0;

    state.glaze.forEach((layer, index) => {
      const li = document.createElement("li");
      li.className = "glaze-layer";
      li.innerHTML = `
        <div class="layer-chip" style="background:${normalizeHex(layer.hex)}"></div>
        <div>
          <div class="layer-name">${index + 1}. ${escapeHtml(layer.name)}</div>
          <div class="layer-controls">
            <input type="range" min="5" max="100" value="${layer.strength}" data-glaze-index="${index}" aria-label="Strength for ${escapeHtml(layer.name)}" />
            <span class="parts-val">${layer.strength}%</span>
          </div>
        </div>
        <button type="button" class="remove-slot" data-remove-glaze="${index}" aria-label="Remove layer">×</button>
      `;
      el.glazeLayers.appendChild(li);
    });

    const composite = computeGlazeComposite();
    el.glazePreview.style.backgroundColor = composite;
    // subtle paper texture feel
    el.glazePreview.style.backgroundImage = `linear-gradient(0deg, ${composite}, ${composite})`;
    el.glazeHex.textContent = state.glaze.length ? composite : "—";
    el.copyGlazeHex.disabled = !state.glaze.length;
    el.useGlazeAsMix.disabled = !state.glaze.length;
  }

  function renderTip() {
    const tips = window.MODE_TIPS[state.mode] || [];
    if (!tips.length) return;
    state.tipIndex = state.tipIndex % tips.length;
    el.tipText.textContent = tips[state.tipIndex];
  }

  function renderHistory() {
    const history = loadJSON(HISTORY_KEY, []);
    el.historyList.innerHTML = "";
    if (!history.length) {
      const empty = document.createElement("li");
      empty.className = "micro";
      empty.textContent = "No saved mixes yet.";
      empty.style.listStyle = "none";
      el.historyList.appendChild(empty);
      return;
    }
    history.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "history-item";
      btn.innerHTML = `
        <span class="h-chip" style="background:${normalizeHex(item.displayHex)}"></span>
        <span class="h-text">${escapeHtml(item.recipe)}</span>
        <span class="micro">${MODE_SHORT[item.mode] || item.mode || "?"}</span>
      `;
      btn.title = "Load this mix";
      btn.addEventListener("click", () => loadHistoryItem(item));
      el.historyList.appendChild(btn);
    });
  }

  function renderAll() {
    renderMixSlots();
    renderResult();
    renderGlaze();
    renderHistory();
  }

  // ——— Actions ———
  // Returns true if the paint landed, false if the mix was already full — so
  // callers don't announce a success that didn't happen.
  function addToMix(paint, opts = {}) {
    if (state.slots.length >= MAX_SLOTS) {
      toast(`Max ${MAX_SLOTS} paints in a mix`);
      return false;
    }
    if (!opts.skipUndo) pushUndo();
    // If same paint already in mix, bump parts
    const existing = state.slots.find(
      (s) => s.hex.toLowerCase() === normalizeHex(paint.hex).toLowerCase() && s.name === paint.name
    );
    if (existing) {
      existing.parts = Math.min(12, existing.parts + 1);
    } else {
      state.slots.push({
        id: uid("slot"),
        name: paint.name,
        hex: normalizeHex(paint.hex),
        parts: 1,
        note: paint.note,
      });
    }
    renderAll();
    return true;
  }

  function clearMix() {
    pushUndo();
    const lesson = document.getElementById("sample-lesson");
    if (lesson) lesson.hidden = true;
    state.slots = [];
    state.water = 40;
    state.white = 0;
    state.black = 0;
    state.opacity = 90;
    el.waterSlider.value = "40";
    el.whiteSlider.value = "0";
    el.blackSlider.value = "0";
    el.opacitySlider.value = "90";
    renderAll();
  }

  function saveCurrentMix() {
    const result = computeDisplayedResult();
    if (!state.slots.length) return;
    const history = loadJSON(HISTORY_KEY, []);
    history.unshift({
      id: uid("hist"),
      mode: state.mode,
      slots: state.slots.map((s) => ({ ...s })),
      water: state.water,
      white: state.white,
      black: state.black,
      opacity: state.opacity,
      displayHex: result.display,
      massHex: result.pigment,
      recipe: result.recipe,
      ts: Date.now(),
    });
    saveJSON(HISTORY_KEY, history.slice(0, MAX_HISTORY));
    renderHistory();
    toast("Saved to history");
  }

  function loadHistoryItem(item) {
    state.mode = MODES.includes(item.mode) ? item.mode : "watercolour";
    state.slots = (item.slots || []).map((s) => ({ ...s }));
    state.water = item.water ?? 40;
    state.white = item.white ?? 0;
    state.black = item.black ?? 0;
    state.opacity = item.opacity ?? 90;
    el.waterSlider.value = String(state.water);
    el.whiteSlider.value = String(state.white);
    el.blackSlider.value = String(state.black);
    el.opacitySlider.value = String(state.opacity);
    renderMode();
    toast("Loaded mix");
  }

  function addGlazeFromMix() {
    const result = computeDisplayedResult();
    if (!state.slots.length) return;
    const name =
      state.slots.length === 1
        ? state.slots[0].name
        : `Mix (${state.slots.map((s) => s.name.split(" ")[0]).join("+")})`;
    const strength = usesDilution() && !usesBody()
      ? Math.round(100 - state.water)
      : usesBody()
        ? state.opacity
        : Math.round(100 - state.water);
    state.glaze.push({
      id: uid("glaze"),
      name,
      hex: result.pigment,
      strength: clamp(strength, 5, 100),
    });
    renderGlaze();
    toast("Glaze layer added");
    if (el.glazePanel) {
      // The panel is folded by default, but "Add glaze" lives over in the mix —
      // open it so the layer you just added is actually visible.
      if (el.glazePanel.tagName === "DETAILS") el.glazePanel.open = true;
      el.glazePanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function clearGlaze() {
    state.glaze = [];
    renderGlaze();
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied " + text);
    } catch {
      // fallback
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast("Copied " + text);
    }
  }

  // ——— Photo match ———
  let photoImage = null;

  // One way in for a photo, whatever picked it: the hidden file input on the
  // web, or the native photo picker in the packaged app (see MixerCore.loadPhoto).
  function loadPhotoFromSrc(src, done) {
    const img = new Image();
    img.onload = () => {
      photoImage = img;
      el.photoWorkspace.classList.remove("hidden");
      drawPhoto();
      if (done) done();
    };
    img.onerror = () => {
      toast("That photo would not open");
      if (done) done();
    };
    img.src = src;
  }

  function drawPhoto() {
    const canvas = el.photoCanvas;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!photoImage) return;
    const maxW = 480;
    const scale = Math.min(1, maxW / photoImage.width);
    canvas.width = Math.round(photoImage.width * scale);
    canvas.height = Math.round(photoImage.height * scale);
    ctx.drawImage(photoImage, 0, 0, canvas.width, canvas.height);
  }

  function sampleAt(clientX, clientY) {
    const canvas = el.photoCanvas;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((clientY - rect.top) / rect.height) * canvas.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const pixel = ctx.getImageData(
      clamp(x, 0, canvas.width - 1),
      clamp(y, 0, canvas.height - 1),
      1,
      1
    ).data;
    const hex = rgbToHex(pixel[0], pixel[1], pixel[2]);
    state.sampleHex = hex;
    el.sampleSwatch.style.backgroundColor = hex;
    el.sampleHex.textContent = hex;
    el.sampleToMix.disabled = false;
    suggestMatches(hex);
  }

  function colorDistance(hexA, hexB) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    // simple weighted Euclidean in RGB (good enough for ranking)
    const dr = a.r - b.r;
    const dg = a.g - b.g;
    const db = a.b - b.b;
    return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db);
  }

  function allPalettePaints() {
    const brand = currentBrand();
    const brandPaints = brand
      ? brand.paints.filter(filterAcrylicOnly).map((p) => ({ ...p, name: p.name }))
      : [];
    return [
      ...window.PAINT_PALETTES.limited,
      ...brandPaints,
      ...window.PAINT_PALETTES.named.filter(filterAcrylicOnly),
      ...state.custom,
    ];
  }

  function suggestMatches(targetHex) {
    const paints = allPalettePaints();
    // Best single paints
    const singles = paints
      .map((p) => ({
        type: "single",
        paints: [p],
        hex: normalizeHex(p.hex),
        dist: colorDistance(targetHex, p.hex),
        label: p.name,
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);

    // Best 2-paint mixes (limited set only for performance)
    const limited = window.PAINT_PALETTES.limited;
    const pairs = [];
    for (let i = 0; i < limited.length; i++) {
      for (let j = i + 1; j < limited.length; j++) {
        for (const ratio of [
          [2, 1],
          [1, 1],
          [1, 2],
          [3, 1],
          [1, 3],
        ]) {
          const hex = mixPigments([
            { hex: limited[i].hex, factor: ratio[0] },
            { hex: limited[j].hex, factor: ratio[1] },
          ]);
          pairs.push({
            type: "mix",
            paints: [limited[i], limited[j]],
            ratio,
            hex,
            dist: colorDistance(targetHex, hex),
            label: `${ratio[0]} ${limited[i].name.split(" (")[0]} + ${ratio[1]} ${limited[j].name.split(" (")[0]}`,
          });
        }
      }
    }
    pairs.sort((a, b) => a.dist - b.dist);
    const bestPairs = pairs.slice(0, 4);

    const suggestions = [...singles, ...bestPairs]
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 6);

    // Keep payloads out of HTML attributes (safer + no JSON escaping issues)
    el.matchSuggestions._payloads = suggestions.map((s) => ({
      type: s.type,
      paints: s.paints.map((p) => ({ name: p.name, hex: p.hex })),
      ratio: s.ratio || [1],
    }));

    el.matchSuggestions.innerHTML =
      `<p class="micro" style="margin:0 0 0.35rem">Closest from limited palette / singles:</p>` +
      suggestions
        .map((s, idx) => {
          return `<div class="match-row" data-match-idx="${idx}">
            <span class="mini" style="background:${s.hex}"></span>
            <span style="flex:1">${escapeHtml(s.label)}</span>
            <button type="button" class="btn btn-ghost btn-sm apply-match-btn">Use</button>
          </div>`;
        })
        .join("");
  }

  // ——— Events ———
  function bindEvents() {
    if (el.hueWheel) {
      el.hueWheel.addEventListener("click", (e) => {
        handleWheelPointer(e.clientX, e.clientY);
      });
    }
    if (el.ladders) {
      el.ladders.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-load]");
        if (!btn) return;
        loadLadderStep(JSON.parse(btn.dataset.load));
      });
    }

    if (el.wheelSuggestions) {
      el.wheelSuggestions.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sug-hex]");
        if (!btn) return;
        addToMix({
          name: btn.dataset.sugName || "Wheel pick",
          hex: btn.dataset.sugHex,
        });
      });
    }

    $$(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.mode;
        if (!MODES.includes(next) || next === state.mode) return;
        state.mode = next;
        // Sensible control defaults per medium (don't wipe an active mix palette)
        if (next === "gouache") {
          state.opacity = Math.max(state.opacity, 85);
          state.water = Math.min(state.water, 25);
          el.opacitySlider.value = String(state.opacity);
          el.waterSlider.value = String(state.water);
        } else if (next === "oil" || next === "acrylic") {
          state.opacity = Math.max(state.opacity, 85);
          el.opacitySlider.value = String(state.opacity);
        } else if (next === "ink") {
          state.water = state.water < 15 ? 30 : state.water;
          el.waterSlider.value = String(state.water);
        }
        renderMode();
      });
    });

    $$(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        $$(".tab").forEach((t) => {
          t.classList.toggle("is-active", t === tab);
          t.setAttribute("aria-selected", t === tab ? "true" : "false");
        });
        const which = tab.dataset.paletteTab;
        const panels = {
          limited: el.paletteLimited,
          brands: el.paletteBrands,
          named: el.paletteNamed,
          saved: el.paletteSaved,
          custom: el.paletteCustom,
        };
        Object.entries(panels).forEach(([key, node]) => {
          if (!node) return;
          const show = key === which;
          node.hidden = !show;
          node.classList.toggle("hidden", !show);
        });
        const hints = {
          limited:
            "Tap a paint to add it to the mix. Tags: opacity · staining · granulating.",
          brands:
            "Popular brand lines (W&N, Daniel Smith, Schmincke, Golden…). Hexes ≈ mass-tones for planning only.",
          named:
            "Generic common names. Prefer Brands when you know your tube manufacturer.",
          saved: "Your named tube sets — load one paint or the whole set into the mix.",
          custom:
            "Free pickers for any colour. Long-press / right-click a custom swatch to remove it.",
        };
        el.paletteHint.textContent = hints[which] || hints.limited;
        if (which === "saved") {
          document.dispatchEvent(new CustomEvent("mixer:saved-tab"));
        }
      });
    });

    if (el.brandSelect) {
      el.brandSelect.addEventListener("change", () => {
        state.brandId = el.brandSelect.value;
        try {
          localStorage.setItem(BRAND_KEY, state.brandId);
        } catch {
          /* ignore */
        }
        renderBrandGrid();
        const brand = currentBrand();
        if (brand) {
          el.brandMeta.textContent = brand.note
            ? `${brand.note} · approx. mass-tones for planning`
            : "Approximate mass-tones for planning — not brand-certified.";
        }
      });
    }

    let partsUndoArmed = false;
    el.mixSlots.addEventListener("pointerdown", (e) => {
      if (e.target.matches("input[type=range][data-slot-index]")) {
        if (!partsUndoArmed) {
          pushUndo();
          partsUndoArmed = true;
        }
      }
    });
    el.mixSlots.addEventListener("pointerup", () => {
      partsUndoArmed = false;
    });

    el.mixSlots.addEventListener("input", (e) => {
      const t = e.target;
      if (t.matches("input[type=range][data-slot-index]")) {
        const i = Number(t.dataset.slotIndex);
        if (state.slots[i]) {
          state.slots[i].parts = Number(t.value);
          renderResult();
          const val = t.parentElement.querySelector(".parts-val");
          if (val) {
            const p = state.slots[i].parts;
            val.textContent = `${p} part${p === 1 ? "" : "s"}`;
          }
        }
      }
    });

    el.mixSlots.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove]");
      if (!btn) return;
      const i = Number(btn.dataset.remove);
      pushUndo();
      state.slots.splice(i, 1);
      renderAll();
    });

    el.waterSlider.addEventListener("pointerdown", () => pushUndo());
    el.whiteSlider.addEventListener("pointerdown", () => pushUndo());
    el.blackSlider.addEventListener("pointerdown", () => pushUndo());
    el.opacitySlider.addEventListener("pointerdown", () => pushUndo());

    el.waterSlider.addEventListener("input", () => {
      state.water = Number(el.waterSlider.value);
      renderResult();
    });
    el.whiteSlider.addEventListener("input", () => {
      state.white = Number(el.whiteSlider.value);
      renderResult();
    });
    el.blackSlider.addEventListener("input", () => {
      state.black = Number(el.blackSlider.value);
      renderResult();
    });
    el.opacitySlider.addEventListener("input", () => {
      state.opacity = Number(el.opacitySlider.value);
      renderResult();
    });

    el.clearMix.addEventListener("click", clearMix);
    el.saveMix.addEventListener("click", saveCurrentMix);
    el.addGlazeFromMix.addEventListener("click", addGlazeFromMix);
    el.clearGlaze.addEventListener("click", clearGlaze);
    if (el.trySampleMix) {
      el.trySampleMix.addEventListener("click", trySampleMix);
    }
    if (el.stickyCopy) {
      el.stickyCopy.addEventListener("click", () => {
        if (el.stickyHex && el.stickyHex.textContent !== "—") {
          copyText(el.stickyHex.textContent);
        }
      });
    }

    el.copyHex.addEventListener("click", () =>
      copyText(el.resultHex.textContent)
    );
    el.copyGlazeHex.addEventListener("click", () => {
      if (el.glazeHex.textContent !== "—") copyText(el.glazeHex.textContent);
    });

    el.useGlazeAsMix.addEventListener("click", () => {
      const hex = computeGlazeComposite();
      state.slots = [
        {
          id: uid("slot"),
          name: "Glaze result",
          hex,
          parts: 1,
        },
      ];
      state.water = 0;
      state.white = 0;
      state.black = 0;
      state.opacity = 100;
      el.waterSlider.value = "0";
      el.whiteSlider.value = "0";
      el.blackSlider.value = "0";
      el.opacitySlider.value = "100";
      renderAll();
      toast("Glaze loaded as mix base");
      el.resultHex.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    el.groundSelect.addEventListener("change", () => {
      state.ground = el.groundSelect.value;
      renderResult();
      renderGlaze();
    });

    el.glazeLayers.addEventListener("input", (e) => {
      const t = e.target;
      if (t.matches("input[data-glaze-index]")) {
        const i = Number(t.dataset.glazeIndex);
        if (state.glaze[i]) {
          state.glaze[i].strength = Number(t.value);
          const val = t.parentElement.querySelector(".parts-val");
          if (val) val.textContent = `${t.value}%`;
          // partial update
          const composite = computeGlazeComposite();
          el.glazePreview.style.backgroundColor = composite;
          el.glazeHex.textContent = composite;
        }
      }
    });

    el.glazeLayers.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-glaze]");
      if (!btn) return;
      state.glaze.splice(Number(btn.dataset.removeGlaze), 1);
      renderGlaze();
    });

    el.addCustomSwatch.addEventListener("click", () => {
      const hex = normalizeHex(el.customColor.value);
      const name = (el.customName.value || "Custom colour").trim();
      state.custom.unshift({ id: uid("custom"), name, hex });
      state.custom = state.custom.slice(0, 24);
      saveJSON(CUSTOM_KEY, state.custom);
      renderPalettes();
      toast("Added to custom palette");
    });

    el.addCustomToMix.addEventListener("click", () => {
      const hex = normalizeHex(el.customColor.value);
      const name = (el.customName.value || "Custom colour").trim();
      addToMix({ name, hex });
    });

    el.nextTip.addEventListener("click", () => {
      state.tipIndex += 1;
      renderTip();
    });

    el.clearHistory.addEventListener("click", () => {
      saveJSON(HISTORY_KEY, []);
      renderHistory();
      toast("History cleared");
    });

    el.photoInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      loadPhotoFromSrc(url, () => URL.revokeObjectURL(url));
    });

    el.photoCanvas.addEventListener("click", (e) => {
      sampleAt(e.clientX, e.clientY);
    });

    el.sampleToMix.addEventListener("click", () => {
      if (!state.sampleHex) return;
      addToMix({ name: `Sample ${state.sampleHex}`, hex: state.sampleHex });
    });

    el.matchSuggestions.addEventListener("click", (e) => {
      const btn = e.target.closest(".apply-match-btn");
      if (!btn) return;
      const row = btn.closest("[data-match-idx]");
      if (!row) return;
      const payloads = el.matchSuggestions._payloads || [];
      const data = payloads[Number(row.dataset.matchIdx)];
      if (!data) return;
      state.slots = data.paints.map((p, i) => ({
        id: uid("slot"),
        name: p.name,
        hex: normalizeHex(p.hex),
        parts: data.ratio ? data.ratio[i] || 1 : 1,
      }));
      renderAll();
      toast("Match applied to mix");
    });
  }

  // ——— Init ———
  function init() {
    if (!spectralAvailable()) {
      console.warn("spectral.js not loaded — using RGB fallback");
    }
    const g = DEFAULT_GROUND[state.mode] || "paper-white";
    state.ground = g;
    if (el.groundSelect) el.groundSelect.value = g;
    bindEvents();
    renderMode();
    renderPalettes();
    renderAll();
  }

  // Public API for studio.js
  window.MixerCore = {
    getState: () => state,
    computeDisplayedResult,
    mixPigments,
    compositeOver,
    groundHex,
    hexToHsl,
    hexToRgb,
    normalizeHex,
    toast,
    addToMix,
    pushUndo,
    undo,
    redo,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    applySnapshot,
    clearSlotsOnly,
    setHarmonyRings: (on) => {
      showHarmonyRings = !!on;
      renderHueWheel(computeDisplayedResult());
    },
    setPaintTagRenderer: (fn) => {
      paintTagRenderer = fn;
      renderPalettes();
    },
    loadPhoto: (src) => loadPhotoFromSrc(src),
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
