/**
 * Pure Node.js PNG Icon Generator for FairTyper
 * Generates 192x192, 512x512, maskable-192, and maskable-512 icons
 * matching FairTyper keycap branding with gold 'F' letter and caret.
 */

import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const assetsDir = path.resolve(__dirname, "../assets");

function createPNG(width, height, getPixel) {
  const crcTable = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[n] = c;
  }
  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function makeChunk(type, data) {
    const len = data.length;
    const buf = Buffer.alloc(12 + len);
    buf.writeUInt32BE(len, 0);
    buf.write(type, 4, 4, "ascii");
    data.copy(buf, 8);
    const crc = crc32(buf.subarray(4, 8 + len));
    buf.writeUInt32BE(crc, 8 + len);
    return buf;
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8 bit
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // no interlace

  const rowSize = 1 + width * 4;
  const rawData = Buffer.alloc(height * rowSize);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    rawData[rowOffset] = 0;
    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;
      const [r, g, b, a] = getPixel(x, y, width, height);
      rawData[pxOffset] = r;
      rawData[pxOffset + 1] = g;
      rawData[pxOffset + 2] = b;
      rawData[pxOffset + 3] = a;
    }
  }

  const idatData = zlib.deflateSync(rawData);
  const ihdrChunk = makeChunk("IHDR", ihdr);
  const idatChunk = makeChunk("IDAT", idatData);
  const iendChunk = makeChunk("IEND", Buffer.alloc(0));

  return Buffer.concat([sig, ihdrChunk, idatChunk, iendChunk]);
}

/**
 * Checks if point (x, y) is inside rounded rectangle
 */
function inRoundedRect(x, y, rx, ry, rw, rh, rad) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  if (x >= rx + rad && x <= rx + rw - rad) return true;
  if (y >= ry + rad && y <= ry + rh - rad) return true;

  const cx = x < rx + rad ? rx + rad : rx + rw - rad;
  const cy = y < ry + rad ? ry + rad : ry + rh - rad;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= rad * rad;
}

/**
 * Renders FairTyper keycap icon pixel
 */
function getIconPixel(px, py, size, isMaskable = false) {
  // Normalize coordinates to 0..64 viewBox
  const scale = 64 / size;
  let x = px * scale;
  let y = py * scale;

  // Maskable mode has safe-area inset (scales keycap by 0.75 centered)
  if (isMaskable) {
    x = (x - 32) / 0.75 + 32;
    y = (y - 32) / 0.75 + 32;
  }

  // Background for maskable is Deep Forest (#17251F)
  const bg = [23, 37, 31, 255];

  // Outside bounds in maskable mode -> background
  if (x < 0 || x > 64 || y < 0 || y > 64) {
    return isMaskable ? bg : [0, 0, 0, 0];
  }

  // Keycap Outer Border (rx=4, ry=4, rw=56, rh=56, rad=12)
  const inOuter = inRoundedRect(x, y, 4, 4, 56, 56, 12);
  if (!inOuter) {
    return isMaskable ? bg : [0, 0, 0, 0];
  }

  // Keycap Outer Bevel: Forest Green (#344B3A)
  const inInner = inRoundedRect(x, y, 8, 8, 48, 48, 8);
  if (!inInner) {
    return [52, 75, 58, 255];
  }

  // Keycap Inner Face: Deep Forest (#17251F)
  // Stylized 'F' Letter in Ivory Cream (#F1EBDD)
  const inStem = (x >= 22 && x <= 28 && y >= 18 && y <= 46);
  const inTopBar = (x >= 22 && x <= 40 && y >= 18 && y <= 24);
  const inMidBar = (x >= 28 && x <= 38 && y >= 30 && y <= 36);

  if (inStem || inTopBar || inMidBar) {
    return [241, 235, 221, 255];
  }

  // Caret Dot in Warm Sand (#D6C99A)
  if (x >= 42 && x <= 46 && y >= 38 && y <= 46) {
    return [214, 201, 154, 255];
  }

  return [23, 37, 31, 255];
}

console.log("Generating FairTyper PWA icons...");

// 1. icon-192.png
const icon192 = createPNG(192, 192, (x, y, s) => getIconPixel(x, y, s, false));
fs.writeFileSync(path.join(assetsDir, "icon-192.png"), icon192);
console.log("✓ Created assets/icon-192.png (" + icon192.length + " bytes)");

// 2. icon-512.png
const icon512 = createPNG(512, 512, (x, y, s) => getIconPixel(x, y, s, false));
fs.writeFileSync(path.join(assetsDir, "icon-512.png"), icon512);
console.log("✓ Created assets/icon-512.png (" + icon512.length + " bytes)");

// 3. icon-maskable-192.png
const maskable192 = createPNG(192, 192, (x, y, s) => getIconPixel(x, y, s, true));
fs.writeFileSync(path.join(assetsDir, "icon-maskable-192.png"), maskable192);
console.log("✓ Created assets/icon-maskable-192.png (" + maskable192.length + " bytes)");

// 4. icon-maskable-512.png
const maskable512 = createPNG(512, 512, (x, y, s) => getIconPixel(x, y, s, true));
fs.writeFileSync(path.join(assetsDir, "icon-maskable-512.png"), maskable512);
console.log("✓ Created assets/icon-maskable-512.png (" + maskable512.length + " bytes)");

console.log("All PWA icons generated successfully!");
