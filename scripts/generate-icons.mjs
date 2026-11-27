// Generates placeholder PWA icons into public/icons. Run: node scripts/generate-icons.mjs
// Colours mirror src/lib/theme-colors.ts (blue accent, white glyph).
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const accent = "#0562ef";
const out = new URL("../public/icons/", import.meta.url);
await mkdir(out, { recursive: true });

// maskable icons keep the glyph inside the central 80% safe zone.
const svg = (size, maskable) => {
  const r = maskable ? 0 : size * 0.22;
  const font = size * (maskable ? 0.42 : 0.56);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="${accent}"/>
  <text x="50%" y="50%" dy="0.35em" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif"
    font-weight="700" font-size="${font}" fill="#ffffff">₹</text></svg>`);
};

const jobs = [
  ["icon-192.png", 192, false],
  ["icon-512.png", 512, false],
  ["maskable-512.png", 512, true],
  ["apple-touch-icon.png", 180, true],
];
for (const [name, size, maskable] of jobs) {
  await sharp(svg(size, maskable))
    .png()
    .toFile(new URL(name, out).pathname.replace(/^\/(\w:)/, "$1"));
  console.log("wrote", name);
}
