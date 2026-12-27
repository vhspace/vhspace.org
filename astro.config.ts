import preact from "@astrojs/preact";
import { defineConfig } from "astro/config";

/**
 * build.format "file" pairs with trailingSlash "never": /404 is written as
 * 404.html, so hosts serve it without redirecting to /404/ and the URL matches
 * the canonical link.
 */
export default defineConfig({
  site: "https://vhspace.org",
  output: "static",
  trailingSlash: "never",
  // Keep Astro's content-layer cache inside this project instead of following a
  // symlinked node_modules into a shared cache used by parallel or temp builds.
  cacheDir: "./.astro/cache",
  build: { format: "file" },
  integrations: [preact()],
});
