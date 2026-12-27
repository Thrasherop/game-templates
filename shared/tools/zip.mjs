// Writes a zip with no dependencies. Times are fixed so the same files always give the same bytes.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
// `more` adds single files from elsewhere: { "name in the zip": "path" }.
export function zipDir(dir, keep = () => true, more = {}) {
  const files = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).replaceAll('\\', '/')).filter(keep).concat(Object.keys(more).filter((k) => more[k])).sort();
  const parts = [], cd = []; let off = 0;
  for (const f of files) {
    const raw = fs.readFileSync(more[f] ?? path.join(dir, f)), z = zlib.deflateRawSync(raw, { level: 9 }), n = Buffer.from(f), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x5a21, 12);
    h.writeUInt32LE(crc(raw), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(off, 42);
    parts.push(h, n, z); cd.push(c, n); off += 30 + n.length + z.length;
  }
  const dirBuf = Buffer.concat(cd), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dirBuf.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, dirBuf, end]);
}
