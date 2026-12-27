# Virtual HackerSpace

Landing page for the [Virtual HackerSpace](https://vhspace.org) Discord community. Astro 7, TypeScript, Preact, and plain CSS tokens. Static output.

This repository does not deploy, change DNS, or provision hosting. AWS Amplify + PR previews wait on explicit approval.

## Develop

Requires Node 22+.

```bash
npm ci
npm run dev
```

## Checks

```bash
npm run check
npm test
npm run build
npm run check:links
```

`npm run check` is `astro check`. `npm test` covers site copy, CI, and the link checker. `npm run build` writes the static site to `dist/`, including `robots.txt`, `sitemap.xml`, and `404.html`. `npm run check:links` inspects that output for internal links, fragments, duplicate IDs, heading hierarchy, landmarks, asset references, crawler files, and `<html lang="en">`.

## Community

Join the active Discord: https://discord.gg/RE93FmF6Um
