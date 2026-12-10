// Renders the app icons from one SVG. Run once with `node scripts/icons.mjs`; the PNGs are committed.
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const mark = (pad) => {
  // The ring of three on plum. `pad` shrinks the mark for maskable icons (safe zone).
  const s = 512, c = s / 2, r = (s / 2 - pad) * 0.62, dot = r * 0.3;
  const at = (deg) => [c + r * Math.cos((deg * Math.PI) / 180), c + r * Math.sin((deg * Math.PI) / 180)];
  const [a, b, d] = [at(-90), at(150), at(30)];
  return `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#fff" stroke-width="${r * 0.3}"/>
    <circle cx="${a[0]}" cy="${a[1]}" r="${dot}" fill="#7dd3a0" stroke="#5b2a86" stroke-width="${dot * 0.5}"/>
    <circle cx="${b[0]}" cy="${b[1]}" r="${dot}" fill="#fff" stroke="#5b2a86" stroke-width="${dot * 0.5}"/>
    <circle cx="${d[0]}" cy="${d[1]}" r="${dot}" fill="#fff" stroke="#5b2a86" stroke-width="${dot * 0.5}"/>`;
};
const svg = (rounded, pad) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="#5b2a86"/>${mark(pad)}</svg>`;

await sharp(Buffer.from(svg(true, 40))).resize(192).png().toFile("public/icon-192.png");
await sharp(Buffer.from(svg(true, 40))).png().toFile("public/icon-512.png");
await sharp(Buffer.from(svg(false, 110))).png().toFile("public/icon-maskable-512.png");
await sharp(Buffer.from(svg(false, 50))).resize(180).png().toFile("public/apple-touch-icon.png");
await writeFile("src/app/icon.svg", svg(true, 40));
console.log("icons written");
