// Batch optimize photos for saixie.me photo gallery into lightweight WebP (max 1600px, quality 82)
// Usage: node scripts/optimize_photos.mjs <input_folder> assets/img/photos

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const [, , inputDir, outDir = "assets/img/photos"] = process.argv;
if (!inputDir) {
  console.error("Usage: node scripts/optimize_photos.mjs <input_folder> [assets/img/photos]");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
const exts = new Set([".jpg", ".jpeg", ".png", ".webp", ".heic"]);

async function run() {
  const entries = fs.readdirSync(inputDir);
  for (const name of entries) {
    const ext = path.extname(name).toLowerCase();
    if (!exts.has(ext)) continue;
    const src = path.join(inputDir, name);
    const outName = path.basename(name, ext) + ".webp";
    const dest = path.join(outDir, outName);

    await sharp(src)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(dest);

    const kb = (fs.statSync(dest).size / 1024).toFixed(1);
    console.log(`Optimized ${name} -> ${dest} (${kb} KB)`);
  }
}

run().catch((err) => { console.error(err); process.exit(1); });
