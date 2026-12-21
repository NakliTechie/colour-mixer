#!/usr/bin/env node
// Exports js/palettes.js into catalog.json for ColourMixerCore (Swift),
// and generates golden parity test vectors from vendor/spectral.js and js/illuminants.js.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");

const palettesSrc = await readFile(join(repo, "js", "palettes.js"), "utf8");
const spectralSrc = await readFile(join(repo, "vendor", "spectral.js"), "utf8");
const illuminantsSrc = await readFile(join(repo, "js", "illuminants.js"), "utf8");

// 1. Evaluate palettes.js
const palCtx = { window: {} };
palCtx.globalThis = palCtx;
vm.runInNewContext(palettesSrc, palCtx);

const limited = (palCtx.window.PAINT_PALETTES?.limited || []).map((p) => ({
  id: p.id || "",
  name: p.name,
  hex: p.hex,
  family: p.family || null,
  note: p.note || null,
  pigment: p.pigment || null,
  opacity: p.opacity || null,
  staining: p.staining || null,
  granulating: Boolean(p.granulating),
  acrylicOnly: Boolean(p.acrylicOnly),
}));

const named = (palCtx.window.PAINT_PALETTES?.named || []).map((p) => ({
  id: p.id || "",
  name: p.name,
  hex: p.hex,
  family: p.family || null,
  note: p.note || null,
  pigment: p.pigment || null,
  opacity: p.opacity || null,
  staining: p.staining || null,
  granulating: Boolean(p.granulating),
  acrylicOnly: Boolean(p.acrylicOnly),
}));

const brands = (palCtx.window.BRAND_PALETTES || []).map((b) => ({
  id: b.id || `${b.brand}-${b.line}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  brand: b.brand,
  line: b.line,
  medium: b.medium,
  note: b.note || null,
  paints: (b.paints || []).map((p) => ({
    name: p.name,
    hex: p.hex,
    pigment: p.pigment || null,
    opacity: p.opacity || null,
    staining: p.staining || null,
    granulating: Boolean(p.granulating),
    acrylicOnly: Boolean(p.acrylicOnly),
  })),
}));

const grounds = Object.entries(palCtx.window.GROUNDS || {}).map(([id, g]) => ({
  id,
  name: g.name,
  hex: g.hex,
}));

const tips = palCtx.window.MODE_TIPS || {};

const catalog = { limited, named, brands, grounds, tips };

const resourcesDir = join(
  repo,
  "ios",
  "ColourMixerCore",
  "Sources",
  "ColourMixerCore",
  "Resources"
);
await mkdir(resourcesDir, { recursive: true });
await writeFile(join(resourcesDir, "catalog.json"), JSON.stringify(catalog));

// 2. Evaluate spectral.js + illuminants.js for golden parity vectors
const engCtx = {};
engCtx.window = engCtx;
engCtx.globalThis = engCtx;
vm.runInNewContext(spectralSrc, engCtx);
vm.runInNewContext(illuminantsSrc, engCtx);

const { spectral, LabIlluminants } = engCtx;

const mixCases = [
  { name: "blue+yellow 1:1", entries: [["#2B4C9B", 1], ["#F5D031", 1]] },
  { name: "blue+yellow 1:3", entries: [["#2B4C9B", 1], ["#F5D031", 3]] },
  { name: "ultramarine+burnt-sienna 1:1", entries: [["#2B4C9B", 1], ["#8A3B1E", 1]] },
  { name: "quin-rose+hansa-yellow 2:1", entries: [["#C4356A", 2], ["#F5D031", 1]] },
  { name: "three-pigment mix", entries: [["#E23C28", 1.5], ["#2B4C9B", 2], ["#F2B705", 0.5]] },
  { name: "tint with white", entries: [["#C4356A", 1], ["#F7F5F0", 1.4]] },
  { name: "shade with black", entries: [["#C4356A", 1], ["#1A1A1A", 0.66]] },
  { name: "phthalo+cad-yellow", entries: [["#0A4D8C", 1], ["#F2B705", 2]] },
];

const mixVectors = mixCases.map((tc) => {
  const args = tc.entries.map(([hex, f]) => [new spectral.Color(hex), f]);
  const res = spectral.mix(...args);
  return {
    name: tc.name,
    entries: tc.entries.map(([hex, factor]) => ({ hex, factor })),
    expectedHex: res.toString({ format: "hex" }),
    expectedSRGB: res.sRGB,
    expectedOKLab: res.OKLab,
  };
});

const illuminantCases = [
  { hex: "#2B4C9B", ill: "d65", ground: null, alpha: null },
  { hex: "#2B4C9B", ill: "a", ground: null, alpha: null },
  { hex: "#2B4C9B", ill: "d75", ground: null, alpha: null },
  { hex: "#C4356A", ill: "a", ground: "#FFFEFA", alpha: 0.6 },
  { hex: "#F5D031", ill: "d75", ground: "#F5EDE0", alpha: 0.4 },
  { hex: "#8A3B1E", ill: "a", ground: "#E8DCC8", alpha: 0.85 },
];

const illuminantVectors = illuminantCases.map((tc) => ({
  ...tc,
  expectedHex: LabIlluminants.underIlluminant(
    tc.hex,
    tc.ill,
    tc.ground ?? undefined,
    tc.alpha ?? undefined
  ),
}));

const fixturesDir = join(
  repo,
  "ios",
  "ColourMixerCore",
  "Tests",
  "ColourMixerCoreTests",
  "Fixtures"
);
await mkdir(fixturesDir, { recursive: true });
await writeFile(
  join(fixturesDir, "parity-vectors.json"),
  JSON.stringify({ mixVectors, illuminantVectors }, null, 2)
);

const totalBrandPaints = brands.reduce((n, b) => n + b.paints.length, 0);
console.log(
  `Exported catalog.json (${limited.length} limited, ${named.length} named, ${brands.length} brands / ${totalBrandPaints} brand paints, ${grounds.length} grounds) and parity-vectors.json (${mixVectors.length} mix, ${illuminantVectors.length} illuminant)`
);
