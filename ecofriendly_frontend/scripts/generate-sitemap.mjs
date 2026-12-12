/**
 * Generates public/sitemap.xml and public/robots.txt.
 *
 * The game is a single-page app, so the sitemap contains the canonical home
 * URL. Set SITE_URL (or VITE_SITE_URL) when building for a real domain:
 *
 *   SITE_URL=https://dinnerbits.example npm run sitemap:generate
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../public");
const raw = (process.env.SITE_URL || process.env.VITE_SITE_URL || "https://dinnerbits.nevatal.id").trim();
const base = raw.replace(/\/+$/, "");
const url = new URL(base);
if (!["http:", "https:"].includes(url.protocol)) {
  throw new Error("SITE_URL must use http:// or https://");
}

const home = `${base}/`;
const lastmod = new Date().toISOString().slice(0, 10);
const pages = [
  { path: "", changefreq: "weekly", priority: "1.0" },
  { path: "privacy.html", changefreq: "yearly", priority: "0.3" },
  { path: "terms.html", changefreq: "yearly", priority: "0.3" },
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .map(
    (page) => `  <url>
    <loc>${home}${page.path}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`,
  )
  .join("\n")}
</urlset>
`;

const robots = `User-agent: *
Allow: /

Sitemap: ${base}/sitemap.xml
`;

fs.mkdirSync(PUBLIC_DIR, { recursive: true });
fs.writeFileSync(path.join(PUBLIC_DIR, "sitemap.xml"), sitemap);
fs.writeFileSync(path.join(PUBLIC_DIR, "robots.txt"), robots);

console.log(`Sitemap: ${home}`);
console.log(`robots.txt -> ${base}/sitemap.xml`);
