// Copies the web app (the repo root) into mobile/www, then adds the native
// glue script. The web app stays a plain static site with no build step: this
// script only reads it, so a Cloudflare Pages deploy is unaffected.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..");
const www = join(here, "www");

// Everything the app loads at runtime. Marketing images, store notes and the
// mobile folder itself are left out on purpose.
const COPY = ["index.html", "css", "js", "fonts", "vendor"];

// Scripts only the packaged app loads, injected here rather than added to the
// site's index.html, so the website carries nothing it does not use.
const GLUE = "native/native.js";
const QR = "vendor/qrcode.js";
// The web view caches these two by URL, and a rebuild alone does not clear it,
// so the query string carries a hash of what they contain. Edit either file and
// the app loads the new one.
let GLUE_VERSION = "0";

await rm(www, { recursive: true, force: true });
await mkdir(www, { recursive: true });

for (const entry of COPY) {
  await cp(join(repo, entry), join(www, entry), { recursive: true });
}

await mkdir(join(www, "native"), { recursive: true });
await cp(join(here, "src", "native.js"), join(www, GLUE));

const hash = createHash("sha256");
hash.update(await readFile(join(www, GLUE)));
hash.update(await readFile(join(www, QR)));
GLUE_VERSION = hash.digest("hex").slice(0, 8);

const indexPath = join(www, "index.html");
let html = await readFile(indexPath, "utf8");

const tags =
  `  <script defer src="${QR}?v=${GLUE_VERSION}"></script>\n` +
  `  <script defer src="${GLUE}?v=${GLUE_VERSION}"></script>\n`;
if (html.includes(GLUE)) {
  throw new Error("index.html already loads the native glue; sync aborted");
}
if (!html.includes("</body>")) {
  throw new Error("index.html has no </body>; sync aborted");
}
html = html.replace("</body>", `${tags}</body>`);

// The website footer links to sister sites, the source repo and the web
// address. A store app keeps only the Help button and the spectral.js credit.
const footerLinks = /<p class="footer-links">[\s\S]*?<\/p>/;
if ((html.match(new RegExp(footerLinks.source, "g")) || []).length !== 1) {
  throw new Error("expected exactly one footer-links paragraph; sync aborted");
}
html = html.replace(
  footerLinks,
  '<p class="footer-links">\n      <button type="button" class="footer-help-btn" id="open-help-footer">Help</button>\n    </p>'
);

// A packaged app has no network, so every asset it loads must be bundled.
// Links a painter can tap are fine: the native glue sends those to the system
// browser. This checks loaded subresources only — scripts, stylesheets,
// images, media — and fails loudly rather than shipping an app that waits on
// a server it cannot reach.
const remote = [
  ...(html.match(/\ssrc="https?:\/\/[^"]+"/g) || []),
  ...(html.match(/<link\b[^>]*\shref="https?:\/\/[^"]+"/g) || []),
];
if (remote.length) {
  throw new Error(
    `index.html loads remote assets, which a packaged app cannot reach: ${remote
      .map((m) => m.trim())
      .join(", ")}`
  );
}

await writeFile(indexPath, html);

console.log(`Synced ${COPY.length} entries into www and injected ${GLUE}`);
