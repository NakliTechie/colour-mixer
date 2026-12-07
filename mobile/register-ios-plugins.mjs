// Adds this app's own Capacitor plugins to the iOS plugin list.
//
// On iOS, Capacitor registers exactly the classes named in the copy of
// capacitor.config.json inside the app bundle (CapacitorBridge.registerPlugins
// reads its packageClassList and resolves each name with NSClassFromString).
// `npx cap sync` writes that list from the plugins installed from npm, so a
// plugin written in this app's own source is never in it, and the bridge's
// registerPluginType() is a no-op while that list is in use. Appending the
// class name here is what makes it reachable from JavaScript.
//
// Run after every `cap sync` or `cap copy`, because both rewrite the file.
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const configPath = join(here, "ios", "App", "App", "capacitor.config.json");

// Objective-C class names, as declared by @objc(...) on each Swift plugin.
const LOCAL_PLUGINS = ["CMPrintPlugin"];

const config = JSON.parse(await readFile(configPath, "utf8"));
const list = config.packageClassList;
if (!Array.isArray(list)) {
  throw new Error(`${configPath} has no packageClassList array; run cap sync first`);
}

const added = LOCAL_PLUGINS.filter((name) => !list.includes(name));
if (added.length) {
  config.packageClassList = [...list, ...added];
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
}
console.log(
  added.length
    ? `Registered local iOS plugins: ${added.join(", ")}`
    : `Local iOS plugins already registered: ${LOCAL_PLUGINS.join(", ")}`
);
