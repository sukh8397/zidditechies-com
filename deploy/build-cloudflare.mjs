import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, ".cloudflare-dist");

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

const excluded = new Set([
  ".git",
  ".wrangler",
  ".netlify",
  ".cloudflare-dist",
  ".github",
  "deploy",
  "node_modules",
  "wrangler.jsonc",
  "netlify.toml",
]);

for (const entry of await readdir(root, { withFileTypes: true })) {
  if (excluded.has(entry.name)) continue;
  await cp(path.join(root, entry.name), path.join(output, entry.name), {
    recursive: true,
    force: true,
  });
}

const withheld = path.join(output, "case-studies", "ziddi-ladki.html");
await rm(withheld, { force: true });

// Keep originals in source history but exclude screenshots with retail prices from the public build.
for (const file of ["app-home-720.webp","app-home.webp","app-search.webp","before-search-flow.webp","app-results.webp","app-search.png","app-results.png"]) {
  await rm(path.join(output, "assets", "img", "cobb-italy", file), { force: true });
}

// Give the theme stylesheet a content-derived URL so stale browser caches cannot mask updates.
const themeSource = await readFile(path.join(output, "assets/css/ziddi-rebrand.css"));
const themeHash = createHash("sha256").update(themeSource).digest("hex").slice(0, 12);
const themeAsset = "/assets/css/ziddi-rebrand." + themeHash + ".css";
await writeFile(path.join(output, themeAsset.slice(1)), themeSource);
const switchSource = await readFile(path.join(output, "assets/js/zt-switch.js"));
const switchHash = createHash("sha256").update(switchSource).digest("hex").slice(0, 12);
const switchAsset = "/assets/js/zt-switch." + switchHash + ".js";
await writeFile(path.join(output, switchAsset.slice(1)), switchSource);
async function versionAsset(relative) {
  const source = await readFile(path.join(output, relative));
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 12);
  const extension = path.extname(relative);
  const filename = relative.slice(0, -extension.length) + "." + hash + extension;
  await writeFile(path.join(output, filename), source);
  return "/" + filename;
}
const mainStyle = await versionAsset("assets/css/styles.css");
const mainScript = await versionAsset("assets/js/main.js");
// Apply the saved theme before styles paint, only on pages with the rocker.
const themeBootstrap = '<script>(function(){var t="light";try{if(localStorage.getItem("zt-workbench-theme")==="dark")t="dark"}catch(e){}document.documentElement.setAttribute("data-theme",t)})();</script>';
async function versionThemeLinks(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, item.name);
    if (item.isDirectory()) await versionThemeLinks(file);
    else if (item.isFile() && item.name.endsWith(".html")) {
      const original = await readFile(file, "utf8");
      let updated = original.replaceAll('href="/assets/css/ziddi-rebrand.css"', 'href="' + themeAsset + '"');
      updated = updated.replace(/href="\/assets\/css\/styles\.css(?:\?[^"]*)?"/g, 'href="' + mainStyle + '"');
      updated = updated.replace(/src="\/assets\/js\/main\.js(?:\?[^"]*)?"/g, 'src="' + mainScript + '"');
      if (updated.includes('src="/assets/js/zt-switch.js"')) {
        updated = updated.replaceAll('src="/assets/js/zt-switch.js"', 'src="' + switchAsset + '"');
        updated = updated.replace(/<head>/i, "<head>\n  " + themeBootstrap);
      }
      if (updated !== original) await writeFile(file, updated, "utf8");
    }
  }
}
await versionThemeLinks(output);

const toml = await readFile(path.join(root, "netlify.toml"), "utf8");

function blocks(section) {
  const pattern = new RegExp(
    "\\[\\[" + section + "\\]\\]([\\s\\S]*?)(?=\\n\\[\\[|$)",
    "g",
  );
  return Array.from(toml.matchAll(pattern), (match) => match[1]);
}

function field(block, key) {
  const pattern = new RegExp(
    "^\\s*" + key + "\\s*=\\s*\"([^\"]*)\"",
    "m",
  );
  return block.match(pattern)?.[1] ?? "";
}

const redirects = [
  "# Generated from netlify.toml - do not edit by hand",
  "/  /index.html  200",
  "/insights  /insights/  301",
  "/insights/  /insights/index.html  200",
];

for (const block of blocks("redirects")) {
  const from = field(block, "from");
  const to = field(block, "to");
  const status = block.match(/^\s*status\s*=\s*(\d{3})/m)?.[1] ?? "301";
  // Host/scheme redirects are handled in worker.js; Workers static asset rules require a path.
  if (from.startsWith("/") && to) redirects.push(from + "  " + to + "  " + status);
}


// Check all canonical sitemap entries before Cloudflare upload and derive clean URL aliases.
const sitemap = await readFile(path.join(output, "sitemap.xml"), "utf8");
const locations = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => match[1].trim());
if (!locations.length || new Set(locations).size !== locations.length) {
  throw new Error("Empty or duplicate sitemap locations");
}
const existingSources = new Set(redirects.filter((line) => !line.startsWith("#")).map((line) => line.split(/\s+/)[0]));
const siteHash = createHash("sha256");
for (const location of locations) {
  const url = new URL(location);
  if (url.origin !== "https://zidditechies.com" || url.search || url.hash) throw new Error("Unexpected sitemap location: " + location);
  const pathname = url.pathname;
  const relative = pathname.endsWith("/") ? pathname.slice(1) + "index.html" : pathname.slice(1);
  const html = await readFile(path.join(output, relative), "utf8");
  const canonical = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?\s*>/i)?.[1];
  if (canonical !== location) throw new Error("Canonical mismatch: " + location + " -> " + canonical);
  if (/<meta\s+name="robots"[^>]*content="[^"]*noindex/i.test(html)) throw new Error("Noindex URL in sitemap: " + location);
  siteHash.update(location + "\n" + html);
  if (pathname.endsWith(".html")) {
    const alias = pathname.slice(0, -5);
    for (const source of [alias, alias + "/"]) {
      if (!existingSources.has(source)) {
        redirects.push(source + "  " + pathname + "  301");
        existingSources.add(source);
      }
    }
  }
}
// Include generated public assets and the Worker routing code in the release proof.
// Sitemap HTML alone cannot distinguish releases that only retire a public image.
async function hashPublicFiles(directory, prefix = "") {
  const entries = (await readdir(directory, { withFileTypes: true })).sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  for (const entry of entries) {
    const relative = prefix + entry.name;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) await hashPublicFiles(absolute, relative + "/");
    else if (entry.isFile()) {
      const digest = createHash("sha256").update(await readFile(absolute)).digest("hex");
      siteHash.update("file:" + relative + ":" + digest + "\n");
    }
  }
}
await hashPublicFiles(output);
siteHash.update("worker:" + createHash("sha256").update(await readFile(path.join(root, "deploy/worker.js"))).digest("hex") + "\n");
siteHash.update("redirects:" + redirects.join("\n"));
// Publish only the deterministic digest, never source files or runtime configuration.
await writeFile(path.join(output, "site-version.json"), JSON.stringify({
  contentHash: siteHash.digest("hex"),
  sitemapCount: locations.length,
}, null, 2) + "\n");
console.log("Validated " + locations.length + " canonical sitemap pages.");

await writeFile(
  path.join(output, "_redirects"),
  redirects.join("\n") + "\n",
  "utf8",
);

const headers = ["# Generated from netlify.toml - do not edit by hand"];
for (const block of blocks("headers")) {
  const route = field(block, "for");
  if (!route) continue;
  headers.push(route);
  for (const match of block.matchAll(/^\s{4}([A-Za-z0-9-]+)\s*=\s*"([^"]*)"/gm)) {
    if (match[1].toLowerCase() === "for") continue;
    headers.push("  " + match[1] + ": " + match[2]);
  }
  headers.push("");
}

// Immutable cache only for files whose names are derived from their content.
for (const versioned of [themeAsset, switchAsset, mainStyle, mainScript]) headers.push(versioned, "  Cache-Control: public, max-age=31536000, immutable", "");
headers.push("/site-version.json", "  Cache-Control: no-cache", "  X-Robots-Tag: noindex", "");
await writeFile(path.join(output, "_headers"), headers.join("\n"), "utf8");
console.log("Prepared Cloudflare assets, redirects, and headers from repository sources.");
