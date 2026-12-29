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

// Give the theme stylesheet a content-derived URL so stale browser caches cannot mask updates.
const themeSource = await readFile(path.join(output, "assets/css/ziddi-rebrand.css"));
const themeHash = createHash("sha256").update(themeSource).digest("hex").slice(0, 12);
const themeAsset = "/assets/css/ziddi-rebrand." + themeHash + ".css";
await writeFile(path.join(output, themeAsset.slice(1)), themeSource);
async function versionThemeLinks(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, item.name);
    if (item.isDirectory()) await versionThemeLinks(file);
    else if (item.isFile() && item.name.endsWith(".html")) {
      const original = await readFile(file, "utf8");
      const updated = original.replaceAll('href="/assets/css/ziddi-rebrand.css"', 'href="' + themeAsset + '"');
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
  if (from && to) redirects.push(from + "  " + to + "  " + status);
}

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

await writeFile(path.join(output, "_headers"), headers.join("\n"), "utf8");
console.log("Prepared Cloudflare assets, redirects, and headers from repository sources.");
