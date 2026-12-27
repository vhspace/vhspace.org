import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const FORBIDDEN = [
  "vhspace.social",
  "GTM-W47RWN2",
  "googletagmanager.com",
  "vercel.com",
  "Team Infra",
  "teaminfra",
  "teaminfra.si",
];

function read(rel: string): string {
  return fs.readFileSync(rel, "utf8");
}

test("site config points at the live Discord invite and vhspace.org", () => {
  const site = read("src/config/site.ts");
  assert.match(site, /https:\/\/discord\.gg\/RE93FmF6Um/);
  assert.match(site, /https:\/\/vhspace\.org/);
  assert.match(site, /Virtual HackerSpace/);
});

test("landing page copy covers the community, hackerspace explanation, and participation", () => {
  const index = read("src/pages/index.astro");
  assert.match(index, /makers, hackers, and engineers/);
  assert.match(index, /What a virtual hackerspace is/);
  assert.match(index, /Community Help/);
  assert.match(index, /Hackathons/);
  assert.match(index, /Build Together/);
  assert.match(index, /DISCORD_INVITE/);
  assert.doesNotMatch(index, /<button[\s\S]*<a /);
  assert.doesNotMatch(index, /class="card"[^>]*href=/);
});

test("layout includes skip link, lang, viewport, and shared landmarks", () => {
  const base = read("src/layouts/Base.astro");
  assert.match(base, /<html lang="en">/);
  assert.match(base, /width=device-width, initial-scale=1/);
  assert.match(base, /Skip to content/);
  assert.match(base, /<main id="main">/);
  assert.match(base, /rel="canonical"/);
  assert.match(base, /og:image/);
});

test("styles define tokens, focus-visible outlines, and reduced motion", () => {
  const tokens = read("src/styles/tokens.css");
  const global = read("src/styles/global.css");
  assert.match(tokens, /--accent:/);
  assert.match(global, /:focus-visible/);
  assert.match(global, /prefers-reduced-motion/);
  assert.doesNotMatch(global, /tailwind/i);
});

test("source tree does not keep legacy branding, trackers, or dead community links", () => {
  const roots = ["src", "public", "README.md", "astro.config.ts"];
  const files: string[] = [];
  const walk = (entry: string) => {
    const stat = fs.statSync(entry);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(entry)) walk(`${entry}/${child}`);
      return;
    }
    files.push(entry);
  };
  for (const root of roots) walk(root);
  for (const file of files) {
    if (!/\.(astro|ts|tsx|css|svg|txt|md)$/i.test(file) && file !== "README.md") continue;
    const body = fs.readFileSync(file, "utf8");
    for (const needle of FORBIDDEN) {
      assert.equal(body.includes(needle), false, `${file} contains ${needle}`);
    }
  }
});

test("legacy Next.js, SST, and oversized logo files are gone", () => {
  for (const rel of [
    "web",
    "services",
    "stacks",
    "sst.json",
    "seed.yml",
    "cdk.context.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "public/vhs-black-logo.svg",
    "public/vhspace-black.svg",
    "public/vhspace-black.png",
  ]) {
    assert.equal(fs.existsSync(rel), false, `${rel} should be removed`);
  }
  assert.equal(fs.existsSync("public/vhs1.svg"), true);
  assert.equal(fs.existsSync("public/favicon.ico"), true);
});

test("Astro config keeps a project-local cache and static file output", () => {
  const config = read("astro.config.ts");
  assert.match(config, /output:\s*"static"/);
  assert.match(config, /trailingSlash:\s*"never"/);
  assert.match(config, /format:\s*"file"/);
  assert.match(config, /cacheDir:\s*"\.\/\.astro\/cache"/);
  assert.match(config, /@astrojs\/preact/);
});
