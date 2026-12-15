/**
 * Builds a standalone HTML5 package for itch.io.
 *
 * Usage:
 *   npm run build:itch
 *   VITE_API_URL=https://dinnerbits.example/api/v1 npm run build:itch
 *
 * Outputs:
 *   - ecofriendly_frontend/dist-itch/index.html (relative-path static bundle)
 *   - dinnerbits-itch.zip at the repository root (ready to upload to itch.io)
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(FRONTEND_DIR, "..");
const OUT_DIR = path.join(FRONTEND_DIR, "dist-itch");
const ZIP_PATH = process.env.ITCH_ZIP_PATH
  ? path.resolve(process.env.ITCH_ZIP_PATH)
  : path.join(REPO_ROOT, "dinnerbits-itch.zip");

const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
const apiUrl = (process.env.VITE_API_URL || "").trim();

const buildEnv = {
  ...process.env,
  VITE_BASE: "./",
  VITE_STANDALONE: apiUrl ? "false" : "true",
};

console.log("Building DinnerBits HTML5 package for itch.io...");
execFileSync(npmBin, ["exec", "--", "tsc", "-b"], {
  cwd: FRONTEND_DIR,
  env: buildEnv,
  stdio: "inherit",
});

execFileSync(
  npmBin,
  ["exec", "--", "vite", "build", "--base=./", "--outDir", "dist-itch", "--emptyOutDir"],
  {
    cwd: FRONTEND_DIR,
    env: buildEnv,
    stdio: "inherit",
  },
);

for (const webOnlyFile of ["sitemap.xml", "robots.txt"]) {
  const target = path.join(OUT_DIR, webOnlyFile);
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
}

const itchIndex = path.join(OUT_DIR, "index.html");
if (fs.existsSync(itchIndex)) {
  const html = fs.readFileSync(itchIndex, "utf8");
  fs.writeFileSync(
    itchIndex,
    html.replace(/\s*<link rel="sitemap"[^>]*>\s*/i, "\n"),
  );
}

if (fs.existsSync(ZIP_PATH)) {
  fs.unlinkSync(ZIP_PATH);
}

execFileSync(
  "python3",
  [
    "-c",
    [
      "import os, sys, zipfile",
      "src, dst = sys.argv[1], sys.argv[2]",
      "with zipfile.ZipFile(dst, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:",
      "    for root, dirs, files in os.walk(src):",
      "        dirs.sort()",
      "        for name in sorted(files):",
      "            full = os.path.join(root, name)",
      "            rel = os.path.relpath(full, src).replace(os.sep, '/')",
      "            zf.write(full, rel)",
    ].join("\n"),
    OUT_DIR,
    ZIP_PATH,
  ],
  { stdio: "inherit" },
);

const stat = fs.statSync(ZIP_PATH);
const kb = (stat.size / 1024).toFixed(1);
console.log("");
console.log(`Created itch.io package: ${ZIP_PATH} (${kb} KB)`);
console.log(`Unpacked HTML5 folder:   ${OUT_DIR}`);
console.log("Cloud API:               " + (apiUrl ? apiUrl : "disabled (offline standalone)"));
