import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { checkDist, headingLandmarkProblems, htmlHeadingOutline } from "../scripts/check-links.mjs";

const VALID_PAGE = [
  '<!doctype html><html lang="en"><head>',
  '<meta name="viewport" content="width=device-width, initial-scale=1" />',
  '<script>const ignored = "<h4>Not a heading</h4>";</script>',
  "<style>.x::after { content: \"<h5>Not a heading</h5>\"; }</style>",
  "</head><body>",
  '<a class="skip" href="#main">Skip to content</a>',
  '<header><nav aria-label="Primary"><a href="/">Home</a></nav></header>',
  '<main id="main">',
  "<h1>Virtual HackerSpace</h1>",
  '<h2 id="about">What a virtual hackerspace is</h2>',
  "<h3>Community Help</h3>",
  "</main>",
  "</body></html>",
].join("");

test("heading checks pass a valid page and ignore script/style content", () => {
  assert.deepEqual(headingLandmarkProblems("index.html", VALID_PAGE), []);
  assert.deepEqual(htmlHeadingOutline(VALID_PAGE), [
    { level: 1, text: "Virtual HackerSpace" },
    { level: 2, text: "What a virtual hackerspace is" },
    { level: 3, text: "Community Help" },
  ]);
});

test("heading and landmark checks report missing main, bad H1s, skipped levels, and nested links", () => {
  const wrap = (body: string) =>
    `<html lang="en"><head></head><body>${body}</body></html>`;
  const cases: Array<[string, string, string]> = [
    ["missing main", wrap("<h1>Virtual HackerSpace</h1>"), "missing <main> landmark"],
    [
      "multiple mains",
      wrap("<main><h1>Virtual HackerSpace</h1></main><main><p>Duplicate</p></main>"),
      "multiple <main> landmarks",
    ],
    ["missing h1", wrap("<main><h2>Only a section</h2></main>"), "missing <h1>"],
    [
      "multiple h1",
      wrap("<main><h1>First heading</h1><h1>Second heading</h1></main>"),
      "multiple <h1> headings",
    ],
    ["empty h1", wrap("<main><h1> </h1></main>"), "<h1> is empty"],
    [
      "skipped level",
      wrap("<main><h1>Virtual HackerSpace</h1><h3>Jumped</h3></main>"),
      "heading hierarchy skips from <h1> to <h3>",
    ],
    [
      "h2 before h1",
      wrap("<main><h2>Intro</h2><h1>Virtual HackerSpace</h1></main>"),
      "first heading is <h2> instead of <h1>",
    ],
    [
      "button wraps link",
      wrap('<main><h1>Virtual HackerSpace</h1><button><a href="/">Home</a></button></main>'),
      "<button> contains an <a>",
    ],
    [
      "missing lang",
      "<html><head></head><body><main><h1>Virtual HackerSpace</h1></main></body></html>",
      '<html lang> must be "en"',
    ],
  ];
  for (const [name, html, expected] of cases) {
    const problems = headingLandmarkProblems("index.html", html);
    assert.ok(problems.some((problem) => problem.includes(expected)), `${name}: ${problems.join("\n")}`);
  }
});

test("CLI fixture rejects broken links, missing fragments, and crawler files", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "vhs-check-links-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (rel: string, body: string) => {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  };
  const page = (title: string, body: string) =>
    [
      `<html lang="en"><head><title>${title}</title>`,
      '<meta name="viewport" content="width=device-width, initial-scale=1" />',
      "</head><body>",
      '<main id="main">',
      `<h1>${title}</h1>${body}`,
      "</main></body></html>",
    ].join("");

  const base: Record<string, string> = {
    "dist/index.html": page(
      "Virtual HackerSpace",
      '<p><a href="https://discord.gg/RE93FmF6Um">Join</a> <a href="/#about">About</a> <a href="/404">Missing</a></p><h2 id="about">About</h2><img src="/vhs1.svg" alt="" />',
    ),
    "dist/404.html": page("Page not found", '<p><a href="/">Home</a></p>'),
    "dist/vhs1.svg": "<svg></svg>",
    "dist/favicon.ico": "ico",
    "dist/og.png": "png",
    "dist/robots.txt": "User-agent: *\nAllow: /\nSitemap: https://vhspace.org/sitemap.xml\n",
    "dist/sitemap.xml":
      '<?xml version="1.0"?><urlset><url><loc>https://vhspace.org</loc></url></urlset>\n',
  };
  for (const [rel, body] of Object.entries(base)) write(rel, body);

  const cli = path.resolve("scripts/check-links.mjs");
  const run = (): { status: number | null; output: string } => {
    const result = spawnSync(process.execPath, [cli, "dist"], { cwd: root, encoding: "utf8" });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };

  const clean = run();
  assert.equal(clean.status, 0, clean.output);

  write("dist/index.html", base["dist/index.html"].replace('href="/404"', 'href="/missing"'));
  const broken = run();
  write("dist/index.html", base["dist/index.html"]);
  assert.equal(broken.status, 1, broken.output);
  assert.match(broken.output, /broken internal link \/missing/);

  write("dist/index.html", base["dist/index.html"].replace('id="about"', 'id="elsewhere"'));
  const fragment = run();
  write("dist/index.html", base["dist/index.html"]);
  assert.equal(fragment.status, 1, fragment.output);
  assert.match(fragment.output, /fragment \/#about has no matching id/);

  fs.unlinkSync(path.join(root, "dist/robots.txt"));
  const robots = run();
  write("dist/robots.txt", base["dist/robots.txt"]);
  assert.equal(robots.status, 1, robots.output);
  assert.match(robots.output, /missing robots.txt/);
});

test("checkDist reports a missing output directory", () => {
  const problems = checkDist(path.join(os.tmpdir(), "vhs-missing-dist-dir"));
  assert.ok(problems.some((problem) => problem.includes("missing build output directory")));
});
