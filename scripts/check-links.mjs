#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE_URL = "https://vhspace.org";
const HTML_LANG = "en";

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeHtmlText(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity) => {
    if (entity[0] === "#") {
      const code =
        entity[1].toLowerCase() === "x"
          ? Number.parseInt(entity.slice(2), 16)
          : Number.parseInt(entity.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function markupWithoutCode(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
}

function visibleText(html) {
  return decodeHtmlText(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

export function htmlSitePath(rel) {
  const normalized = rel.split(path.sep).join("/");
  if (normalized === "index.html") return "/";
  if (!normalized.endsWith(".html")) {
    throw new Error(`expected an html page: ${rel}`);
  }
  return `/${normalized.slice(0, -".html".length)}`;
}

export function htmlHeadingOutline(html) {
  const source = markupWithoutCode(html);
  const headings = [];
  const pattern = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi;
  let match;
  while ((match = pattern.exec(source))) {
    headings.push({ level: Number(match[1]), text: visibleText(match[2]) });
  }
  return headings;
}

function collectIds(html) {
  const ids = [];
  const source = markupWithoutCode(html);
  const pattern = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match;
  while ((match = pattern.exec(source))) {
    ids.push(match[1] ?? match[2] ?? match[3] ?? "");
  }
  return ids;
}

function collectAttrs(html, attr) {
  const values = [];
  const source = markupWithoutCode(html);
  const pattern = new RegExp(`\\s${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "gi");
  let match;
  while ((match = pattern.exec(source))) {
    values.push(match[1] ?? match[2] ?? match[3] ?? "");
  }
  return values;
}

function countTags(html, tag) {
  const source = markupWithoutCode(html);
  const open = source.match(new RegExp(`<${tag}\\b`, "gi")) ?? [];
  return open.length;
}

function htmlLang(html) {
  const match = html.match(/<html\b[^>]*\slang\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  return match ? (match[1] ?? match[2] ?? match[3] ?? "") : "";
}

function innerHtmlBlocks(html, tag) {
  const blocks = [];
  const pattern = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, "gi");
  let match;
  while ((match = pattern.exec(html))) {
    blocks.push(match[1]);
  }
  return blocks;
}

function nestedInteractiveProblems(rel, html) {
  const problems = [];
  const source = markupWithoutCode(html);
  for (const inner of innerHtmlBlocks(source, "button")) {
    if (/<a\b/i.test(inner)) problems.push(`${rel}: <button> contains an <a>`);
  }
  for (const inner of innerHtmlBlocks(source, "a")) {
    if (/<button\b/i.test(inner)) problems.push(`${rel}: <a> contains a <button>`);
    if (/<a\b/i.test(inner)) problems.push(`${rel}: nested <a> elements`);
  }
  return problems;
}

export function headingLandmarkProblems(rel, html) {
  const problems = [];
  const mains = countTags(html, "main");
  if (mains === 0) problems.push(`${rel}: missing <main> landmark`);
  if (mains > 1) problems.push(`${rel}: multiple <main> landmarks`);

  const headings = htmlHeadingOutline(html);
  const h1s = headings.filter((heading) => heading.level === 1);
  if (h1s.length === 0) problems.push(`${rel}: missing <h1>`);
  if (h1s.length > 1) problems.push(`${rel}: multiple <h1> headings`);
  if (h1s.length === 1 && !h1s[0].text) problems.push(`${rel}: <h1> is empty`);
  if (headings.length > 0 && headings[0].level !== 1) {
    problems.push(`${rel}: first heading is <h${headings[0].level}> instead of <h1>`);
  }
  for (let i = 1; i < headings.length; i += 1) {
    const prev = headings[i - 1].level;
    const next = headings[i].level;
    if (next > prev + 1) {
      problems.push(`${rel}: heading hierarchy skips from <h${prev}> to <h${next}>`);
    }
  }

  const ids = collectIds(html);
  const seen = new Set();
  for (const id of ids) {
    if (!id) {
      problems.push(`${rel}: empty id attribute`);
      continue;
    }
    if (seen.has(id)) problems.push(`${rel}: duplicate id "${id}"`);
    seen.add(id);
  }

  const lang = htmlLang(html);
  if (lang !== HTML_LANG) {
    problems.push(`${rel}: <html lang> must be "${HTML_LANG}", got ${JSON.stringify(lang)}`);
  }

  problems.push(...nestedInteractiveProblems(rel, html));
  return problems;
}

function walkFiles(root) {
  const files = [];
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else files.push(full);
    }
  }
  return files;
}

function htmlFileForPath(distDir, sitePath) {
  if (sitePath === "/") return path.join(distDir, "index.html");
  const trimmed = sitePath.replace(/^\//, "");
  const asFile = path.join(distDir, `${trimmed}.html`);
  if (fs.existsSync(asFile)) return asFile;
  const asIndex = path.join(distDir, trimmed, "index.html");
  if (fs.existsSync(asIndex)) return asIndex;
  return asFile;
}

function splitHref(href) {
  const hashIndex = href.indexOf("#");
  const queryIndex = href.indexOf("?");
  let pathPart = href;
  let hash = "";
  if (hashIndex !== -1) {
    pathPart = href.slice(0, hashIndex);
    hash = href.slice(hashIndex + 1);
  }
  if (queryIndex !== -1 && (hashIndex === -1 || queryIndex < hashIndex)) {
    pathPart = pathPart.slice(0, queryIndex);
  }
  return { pathPart, hash };
}

function isExternal(href) {
  return /^(https?:)?\/\//i.test(href) || /^(mailto|tel|javascript):/i.test(href);
}

function resolveInternalTarget(distDir, fromRel, href) {
  const { pathPart, hash } = splitHref(href);
  if (!pathPart) {
    return { file: path.join(distDir, fromRel), hash, sitePath: htmlSitePath(fromRel) };
  }
  let sitePath = pathPart;
  if (!sitePath.startsWith("/")) {
    const fromDir = path.posix.dirname(`/${fromRel.split(path.sep).join("/")}`);
    sitePath = path.posix.normalize(`${fromDir}/${sitePath}`);
  }
  if (sitePath.endsWith("/")) sitePath = sitePath.slice(0, -1) || "/";
  const file = htmlFileForPath(distDir, sitePath === "" ? "/" : sitePath);
  return { file, hash, sitePath };
}

function assetPath(distDir, href) {
  const { pathPart } = splitHref(href);
  if (!pathPart || isExternal(pathPart) || pathPart.startsWith("data:")) return null;
  const rel = pathPart.startsWith("/") ? pathPart.slice(1) : pathPart;
  return path.join(distDir, rel);
}

function pageIds(html) {
  return new Set(collectIds(html).filter(Boolean));
}

export function checkDist(distDir) {
  const problems = [];
  if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) {
    return [`missing build output directory: ${distDir}`];
  }

  const required = ["index.html", "404.html", "robots.txt", "sitemap.xml", "og.png", "favicon.ico", "vhs1.svg"];
  for (const name of required) {
    const full = path.join(distDir, name);
    if (!fs.existsSync(full)) problems.push(`missing ${name}`);
  }

  const robotsPath = path.join(distDir, "robots.txt");
  if (fs.existsSync(robotsPath)) {
    const robots = fs.readFileSync(robotsPath, "utf8");
    if (!/^User-agent:\s*\*/m.test(robots)) problems.push("robots.txt: missing User-agent: *");
    if (!robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) {
      problems.push("robots.txt: missing Sitemap URL");
    }
  }

  const sitemapPath = path.join(distDir, "sitemap.xml");
  if (fs.existsSync(sitemapPath)) {
    const sitemap = fs.readFileSync(sitemapPath, "utf8");
    if (!sitemap.includes(`<loc>${SITE_URL}</loc>`) && !sitemap.includes(`<loc>${SITE_URL}/</loc>`)) {
      problems.push("sitemap.xml: missing homepage URL");
    }
    if (sitemap.includes("/404")) problems.push("sitemap.xml: must not include the 404 page");
  }

  const files = walkFiles(distDir);
  const htmlFiles = files
    .filter((file) => file.endsWith(".html"))
    .map((file) => path.relative(distDir, file));

  if (htmlFiles.length === 0) problems.push("no HTML pages in build output");

  const htmlByRel = new Map();
  for (const rel of htmlFiles) {
    htmlByRel.set(rel, fs.readFileSync(path.join(distDir, rel), "utf8"));
  }

  for (const rel of htmlFiles) {
    const html = htmlByRel.get(rel);
    problems.push(...headingLandmarkProblems(rel, html));

    if (!/<meta\b[^>]*name=["']viewport["'][^>]*>/i.test(html)) {
      problems.push(`${rel}: missing viewport meta`);
    } else if (!/initial-scale=1/.test(html)) {
      problems.push(`${rel}: viewport meta must include initial-scale=1`);
    }

    const hrefs = collectAttrs(html, "href");
    for (const href of hrefs) {
      if (!href || href.startsWith("data:") || isExternal(href)) continue;
      if (href.startsWith("#")) {
        const id = decodeURIComponent(href.slice(1));
        if (id && !pageIds(html).has(id)) {
          problems.push(`${rel}: fragment #${id} has no matching id`);
        }
        continue;
      }
      const target = resolveInternalTarget(distDir, rel, href);
      const asset = assetPath(distDir, href);
      if (fs.existsSync(target.file)) {
        if (target.hash) {
          const targetHtml = fs.readFileSync(target.file, "utf8");
          const id = decodeURIComponent(target.hash);
          if (!pageIds(targetHtml).has(id)) {
            problems.push(`${rel}: fragment ${href} has no matching id`);
          }
        }
        continue;
      }
      if (asset && fs.existsSync(asset) && fs.statSync(asset).isFile()) continue;
      problems.push(`${rel}: broken internal link ${href}`);
    }

    const assetAttrs = [
      ...collectAttrs(html, "src"),
      ...collectAttrs(html, "poster"),
    ];
    for (const src of assetAttrs) {
      if (!src || src.startsWith("data:") || isExternal(src)) continue;
      const asset = assetPath(distDir, src);
      if (!asset || !fs.existsSync(asset)) {
        problems.push(`${rel}: missing asset ${src}`);
      }
    }

    const srcsets = collectAttrs(html, "srcset");
    for (const srcset of srcsets) {
      for (const candidate of srcset.split(",")) {
        const src = candidate.trim().split(/\s+/)[0];
        if (!src || src.startsWith("data:") || isExternal(src)) continue;
        const asset = assetPath(distDir, src);
        if (!asset || !fs.existsSync(asset)) {
          problems.push(`${rel}: missing asset ${src}`);
        }
      }
    }
  }

  const forbidden = [
    ["vhspace.social", "dead vhspace.social link"],
    ["GTM-W47RWN2", "Google Tag Manager snippet"],
    ["googletagmanager.com", "Google Tag Manager host"],
    ["vercel.com", "stale Vercel footer"],
    ["Team Infra", "unrelated Team Infra branding"],
    ["teaminfra", "unrelated Team Infra branding"],
  ];
  for (const file of files) {
    const rel = path.relative(distDir, file);
    if (!/\.(html|txt|xml|css|js|svg)$/i.test(rel)) continue;
    const body = fs.readFileSync(file, "utf8");
    for (const [needle, label] of forbidden) {
      if (body.includes(needle)) problems.push(`${rel}: contains ${label}`);
    }
  }

  const indexHtml = htmlByRel.get("index.html");
  if (indexHtml && !indexHtml.includes("https://discord.gg/RE93FmF6Um")) {
    problems.push("index.html: missing Discord invite");
  }

  return problems;
}

function main() {
  const distDir = path.resolve(process.argv[2] ?? "dist");
  console.error(`check-links: scanning ${distDir}`);
  const problems = checkDist(distDir);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`check-links: ${problem}`);
    console.error(`check-links: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.error("check-links: ok");
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) main();
