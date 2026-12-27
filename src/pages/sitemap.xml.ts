import type { APIRoute } from "astro";
import { absoluteUrl } from "../config/site.ts";

const urls = [absoluteUrl("/")];

const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}
</urlset>
`;

export const GET: APIRoute = () =>
  new Response(SITEMAP_XML, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
