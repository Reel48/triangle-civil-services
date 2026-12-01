#!/usr/bin/env node
/**
 * Builds every favicon / app icon from the TCS triangle in
 * public/brand/tcs-logo.svg, so the icons never drift from the logo.
 *
 *   node scripts/build-brand-icons.mjs
 *
 * Outputs:
 *   public/brand/tcs-mark.svg     triangle + "TCS" only (no wordmark), tight crop
 *   src/app/icon.svg              browser tab icon (SVG, transparent)
 *   src/app/favicon.ico           16/32/48 px fallback for older browsers + Safari
 *   src/app/apple-icon.png        180 px iOS home screen icon (opaque navy)
 *   public/icons/icon-192.png     web app manifest icons (rounded navy tile)
 *   public/icons/icon-512.png
 *   public/icons/icon-maskable-512.png   Android adaptive icon (full-bleed navy)
 *
 * Uses sharp, which ships with Next.js.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const sharp = require("sharp");

const NAVY = "#1e2445"; // --color-brand-navy

// --- Extract the mark (yellow triangle, white field, T, C, S) from the logo.
// The logo's first two polygons are the triangle; the next three <g> groups
// are the T, C and S. Everything after that is the "TRIANGLE CIVIL SERVICES"
// wordmark, which is unreadable at icon sizes and is left out.
const logo = readFileSync(join(root, "public/brand/tcs-logo.svg"), "utf8");
const start = logo.indexOf("<polygon");
let end = start;
for (let i = 0; i < 3; i++) end = logo.indexOf("</g>", end) + "</g>".length;
const fills = { st0: "#ffffff", st2: "#004399", st3: "#ffdf00" };
const mark = logo
  .slice(start, end)
  .replace(/class="(st\d)"/g, (_, c) => `fill="${fills[c]}"`)
  .replace(/\s*\n\s*/g, "");
if (!mark.includes('fill="#ffdf00"') || (mark.match(/<g>/g) ?? []).length !== 3) {
  throw new Error("tcs-logo.svg changed shape; update the mark extraction.");
}

// Triangle bounding box in logo units: x 40..860, y 40..720 (820 x 680).
const TRI = { x: 40, y: 40, w: 820, h: 680 };

/**
 * Square SVG with the triangle centred. `pad` is the margin around the
 * triangle's width in logo units; `drop` nudges the triangle down so it
 * looks optically centred (a triangle's visual weight sits low).
 */
function squareSvg({ pad = 0, drop = 0, background = null, radius = 0 }) {
  const size = TRI.w + pad * 2;
  const x = TRI.x - pad;
  const y = TRI.y + TRI.h / 2 - size / 2 - drop;
  const bg = background
    ? `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * radius}" fill="${background}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${size} ${size}">${bg}${mark}</svg>`;
}

const tightSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${TRI.x} ${TRI.y} ${TRI.w} ${TRI.h}" width="${TRI.w}" height="${TRI.h}">${mark}</svg>`;
const tabSvg = squareSvg({ drop: 20 });
// Rounded tile for places that show the icon unmasked (install dialogs).
const tileSvg = squareSvg({ pad: 150, drop: 40, background: NAVY, radius: 0.22 });
// Full bleed for iOS, which rounds the corners itself and shows transparency
// as black.
const appleSvg = squareSvg({ pad: 190, drop: 40, background: NAVY });
// Android maskable icon: the launcher may crop to a circle, so the whole
// triangle has to sit inside the central 80% safe zone.
const maskableSvg = squareSvg({ pad: 300, drop: 30, background: NAVY });

// The SVGs have no width/height, so they rasterise at viewBox size
// (820 to 1340 px) and are then downsampled, which keeps small sizes crisp.
async function png(svg, px) {
  return sharp(Buffer.from(svg))
    .resize(px, px)
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** ICO container holding PNG images (supported by every current browser). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + images.length * 16;
  for (const { px, data } of images) {
    const e = Buffer.alloc(16);
    e.writeUInt8(px >= 256 ? 0 : px, 0);
    e.writeUInt8(px >= 256 ? 0 : px, 1);
    e.writeUInt8(0, 2); // palette size
    e.writeUInt8(0, 3); // reserved
    e.writeUInt16LE(1, 4); // colour planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

const out = (p) => {
  const full = join(root, p);
  mkdirSync(dirname(full), { recursive: true });
  return full;
};

writeFileSync(out("public/brand/tcs-mark.svg"), `${tightSvg}\n`);
writeFileSync(out("src/app/icon.svg"), `${tabSvg}\n`);

const icoSizes = [16, 32, 48];
const icoImages = await Promise.all(
  icoSizes.map(async (px) => ({ px, data: await png(tabSvg, px) })),
);
writeFileSync(out("src/app/favicon.ico"), ico(icoImages));

writeFileSync(out("src/app/apple-icon.png"), await png(appleSvg, 180));
writeFileSync(out("public/icons/icon-192.png"), await png(tileSvg, 192));
writeFileSync(out("public/icons/icon-512.png"), await png(tileSvg, 512));
writeFileSync(out("public/icons/icon-maskable-512.png"), await png(maskableSvg, 512));

console.log("Brand icons written.");
