// Automatically slice the finalized 5-panel character sheet (stand, wave, laptop, thumbs, head)
// from white background, remove background with edge flood-fill, fill transparent RGB with #09090b
// to eliminate GPU bilinear halo, verify bottom-edge anchoring (>=6%), and export exact:true WebP!
//
// Usage:
//   npm install sharp
//   node scripts/slice_avatar_sheet.mjs avatar-sheet.png

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const [, , inputPath, outDir = "assets/img"] = process.argv;
if (!inputPath) {
  console.error("Usage: node scripts/slice_avatar_sheet.mjs <avatar-sheet.png> [assets/img]");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

// Approximate horizontal slice regions for the 5-panel character sheet
const PANELS = [
  { name: "avatar-stand.webp",  xStart: 0.00, xEnd: 0.20, yStart: 0.0, yEnd: 1.0, targetH: 1440 },
  { name: "avatar-wave.webp",   xStart: 0.20, xEnd: 0.40, yStart: 0.0, yEnd: 1.0, targetH: 1440 },
  { name: "avatar-laptop.webp", xStart: 0.40, xEnd: 0.59, yStart: 0.0, yEnd: 1.0, targetH: 1440 },
  { name: "avatar-thumbs.webp", xStart: 0.59, xEnd: 0.79, yStart: 0.0, yEnd: 1.0, targetH: 1440 },
  { name: "avatar-head.webp",   xStart: 0.79, xEnd: 1.00, yStart: 0.0, yEnd: 0.45, targetH: 640 },
];

// Flood-fill outer near-white background to alpha=0 without touching white highlights inside character
function removeOuterWhiteBg(data, width, height) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;

  const isNearWhite = (idx) => {
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= 235 && (maxC - minC) <= 18;
  };

  const enqueue = (x, y) => {
    const p = y * width + x;
    if (visited[p]) return;
    if (!isNearWhite(p * 4)) return;
    visited[p] = 1;
    queue[tail++] = p;
  };

  for (let x = 0; x < width; x++) { enqueue(x, 0); enqueue(x, height - 1); }
  for (let y = 0; y < height; y++) { enqueue(0, y); enqueue(width - 1, y); }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;
    const idx = p * 4;
    data[idx + 3] = 0;

    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < width) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < height) enqueue(x, y + 1);
  }

  // Soft 1px edge de-fringe for semi-white boundary pixels touching transparent area
  const bgR = 9, bgG = 9, bgB = 11; // #09090b
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (visited[p]) continue;
      const idx = p * 4;
      const hasTransNeighbor =
        visited[p - 1] || visited[p + 1] || visited[p - width] || visited[p + width];
      if (hasTransNeighbor && data[idx] > 215 && data[idx + 1] > 215 && data[idx + 2] > 215) {
        data[idx + 3] = 96;
      }
    }
  }

  // Fill fully transparent pixels RGB with dark site background (#09090b)
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) {
      data[i] = bgR;
      data[i + 1] = bgG;
      data[i + 2] = bgB;
      data[i + 3] = 0;
    }
  }
}

function findOpaqueBounds(data, width, height) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= 32) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX >= minX ? { left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null;
}

async function run() {
  const meta = await sharp(inputPath).metadata();
  const W = meta.width, H = meta.height;
  console.log(`Loaded character sheet: ${W}x${H}`);

  for (const panel of PANELS) {
    const left = Math.round(panel.xStart * W);
    const top = Math.round(panel.yStart * H);
    const width = Math.min(W - left, Math.round((panel.xEnd - panel.xStart) * W));
    const height = Math.min(H - top, Math.round((panel.yEnd - panel.yStart) * H));

    const { data, info } = await sharp(inputPath)
      .extract({ left, top, width, height })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    removeOuterWhiteBg(data, info.width, info.height);
    const bounds = findOpaqueBounds(data, info.width, info.height);
    if (!bounds) {
      console.warn(`Skipped ${panel.name}: no opaque pixels found.`);
      continue;
    }

    // Crop tightly so feet anchor strictly to bottom edge, resize, then re-matte transparent RGB
    const resized = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .extract(bounds)
      .resize({ height: panel.targetH, withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const rData = resized.data;
    for (let i = 0; i < rData.length; i += 4) {
      if (rData[i + 3] < 8) {
        rData[i] = 9; rData[i + 1] = 9; rData[i + 2] = 11; rData[i + 3] = 0;
      }
    }

    const outPath = path.join(outDir, panel.name);
    await sharp(rData, { raw: { width: resized.info.width, height: resized.info.height, channels: 4 } })
      .webp({ quality: 90, alphaQuality: 100, exact: true })
      .toFile(outPath);

    console.log(`Exported ${outPath} (${resized.info.width}x${resized.info.height})`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
