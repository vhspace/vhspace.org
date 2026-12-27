import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const raw = fs.readFileSync(".github/workflows/ci.yml", "utf8");

test("CI uses Node 22, read-only permissions, and the required quality gates", () => {
  assert.match(raw, /permissions:\n {2}contents: read/);
  assert.match(raw, /node-version: "22/);
  assert.match(raw, /run: npm ci/);
  assert.match(raw, /run: npm run check/);
  assert.match(raw, /run: npm test/);
  assert.match(raw, /run: npm run build/);
  assert.match(raw, /run: npm run check:links/);
  assert.doesNotMatch(raw, /contents: write/);
  assert.doesNotMatch(raw, /pull_request_target/);
  assert.doesNotMatch(raw, /pnpm/);
});

test("CI pins checkout and setup-node to commit SHAs", () => {
  const uses = [...raw.matchAll(/^\s+(?:- )?uses: (\S+)/gm)].map((match) => match[1]);
  assert.ok(uses.length >= 2, "CI should use checkout and setup-node");
  for (const action of uses) {
    assert.match(action, /^[^@\s]+@[0-9a-f]{40}$/, `${action} must be pinned to a full commit SHA`);
  }
  assert.match(raw, /persist-credentials: false/);
});

test("Amplify static build publishes the Astro dist directory", () => {
  const amplify = fs.readFileSync("amplify.yml", "utf8");
  assert.match(amplify, /npm ci/);
  assert.match(amplify, /npm run build/);
  assert.match(amplify, /baseDirectory: dist/);
});
