/** Width and height of a PNG or JPEG, and whether it can be see-through, which App Store Connect refuses. */
export function sizeOf(b) {
  if (b.readUInt16BE(0) !== 0xffd8) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), alpha: b[25] === 4 || b[25] === 6 };
  for (let p = 2; p < b.length; p += 2 + b.readUInt16BE(p + 2)) if (b[p + 1] >= 0xc0 && b[p + 1] <= 0xc2) return { width: b.readUInt16BE(p + 7), height: b.readUInt16BE(p + 5), alpha: false };
  throw new Error('not a picture this can read');
}
