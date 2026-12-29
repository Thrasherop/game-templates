#!/usr/bin/env node
// Checks the 3D box a game stands in, and reads from it what the arcade needs to know. The rules are in docs/CABINET.md.
//   node tools/cabinet.mjs cabinet.glb            a machine in the row
//   node tools/cabinet.mjs cabinet.glb table      a table standing free, for the arcade's entrance
// The game templates and the arcade share this file.
import fs from 'node:fs';

export const LIMITS = {
  row: { min: [-0.72, 0, -0.5], max: [0.72, 2.3, 0.75], least: [0.4, 0.7, 0.3], triangles: 5000, surfaces: 10, kB: 300, screen: [0.6, 1.1], centre: [0.6, 1.7] },
  table: { min: [-1.6, 0, -0.95], max: [1.6, 0.95, 0.95], least: [1.4, 0.6, 0.8], triangles: 8000, surfaces: 12, kB: 400, screen: [1.2, 2.4], centre: [0.6, 0.95] },
};
const SHAPE = 1.6, PICTURE = 512, EYE = 1.62, NEAR = 0.75, PLATES = ['screen', 'title', 'maker', 'title_back'];
const add = (a, b) => a.map((x, i) => x + b[i]), sub = (a, b) => a.map((x, i) => x - b[i]), mul = (a, k) => a.map((x) => x * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.sqrt(dot(a, a)), unit = (a) => mul(a, 1 / (len(a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const m2 = (x) => `${+x.toFixed(2)} m`;

// ---- reading a .glb: only what's needed, and nothing outside the file
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function open(b) {
  if (b.length < 20 || b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2) throw new Error("it isn't a binary glTF 2.0 file (.glb)");
  const n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bin = b.subarray(28 + n);
  const read = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], k = PARTS[a.type], s = SIZE[a.componentType], step = v.byteStride || k * s, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = [];
    const get = { 5121: (o) => bin.readUInt8(o), 5123: (o) => bin.readUInt16LE(o), 5125: (o) => bin.readUInt32LE(o), 5126: (o) => bin.readFloatLE(o) }[a.componentType]; if (!get) throw new Error('it stores numbers in a way the checker does not read'); for (let e = 0; e < a.count; e++) { const p = []; for (let c = 0; c < k; c++) p.push(get(from + e * step + c * s)); out.push(k === 1 ? p[0] : p); } return out; };
  return { g, read };
}
const turn = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
const place = (node, p) => node.matrix ? [0, 1, 2].map((r) => node.matrix[r] * p[0] + node.matrix[4 + r] * p[1] + node.matrix[8 + r] * p[2] + node.matrix[12 + r]) : add(turn(node.rotation ?? [0, 0, 0, 1], p.map((x, i) => x * (node.scale?.[i] ?? 1))), node.translation ?? [0, 0, 0]);

// A flat rectangle: its middle, which way is right, up and out, and how big it is.
function plate(tris) {
  const all = tris.flat(), pts = all.filter((p, i) => all.findIndex((q) => len(sub(p, q)) < 1e-4) === i); if (pts.length !== 4 || tris.length !== 2) return null;
  const n = unit(cross(sub(tris[0][1], tris[0][0]), sub(tris[0][2], tris[0][0]))), at = mul(pts.reduce(add), 0.25), ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [0, 0, -1], up = unit(sub(ref, mul(n, dot(ref, n)))), right = cross(up, n);
  const x = pts.map((p) => dot(sub(p, at), right)), y = pts.map((p) => dot(sub(p, at), up)), w = Math.max(...x) * 2, h = Math.max(...y) * 2;
  if (pts.some((p, i) => Math.abs(Math.abs(x[i]) - w / 2) > 0.004 || Math.abs(Math.abs(y[i]) - h / 2) > 0.004 || Math.abs(dot(sub(p, at), n)) > 0.004)) return null;
  return { at, right, up, out: n, w, h };
}
// Is something between a and b?
function blocked(tris, a, b) {
  const d = sub(b, a); for (const [p, q, r] of tris) { const e1 = sub(q, p), e2 = sub(r, p), h = cross(d, e2), k = dot(e1, h); if (Math.abs(k) < 1e-12) continue; const s = sub(a, p), u = dot(s, h) / k; if (u < 0 || u > 1) continue; const c = cross(s, e1), v = dot(d, c) / k; if (v < 0 || u + v > 1) continue; const t = dot(e2, c) / k; if (t > 0.001 && t < 0.997) return true; } return false;
}
const covered = (tris, p, eye) => { let bad = 0; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if (blocked(tris, eye, add(p.at, add(mul(p.right, p.w * (i / 8 - 0.5) * 0.98), mul(p.up, p.h * (j / 8 - 0.5) * 0.98))))) bad++; return Math.round(bad / 0.81); };
const seen = (p, eye) => dot(unit(sub(eye, p.at)), p.out);

/** Returns { problems: [text], facts: {...}, data: what the room uses, or null }. kind: 'row' or 'table'. */
export function readCabinet(bytes, kind = 'row') {
  const L = LIMITS[kind], problems = [], bad = (s) => problems.push(s); let g, read;
  try { ({ g, read } = open(bytes)); } catch (e) { return { problems: [e.message], facts: {}, data: null }; }
  const kB = bytes.length / 1000; if (kB > L.kB) bad(`the file is ${Math.round(kB)} kB; at most ${L.kB}`);
  if (g.animations?.length) bad('it has animations; the arcade shows none'); if (g.cameras?.length || g.extensions?.KHR_lights_punctual) bad('it has cameras or lights; leave them out'); if (g.skins?.length) bad('it has a skeleton; leave it out');
  if (g.extensionsRequired?.length) bad(`it needs ${g.extensionsRequired.join(', ')}; export it without compression or extensions`);
  if (g.buffers?.some((b) => b.uri) || g.images?.some((i) => i.uri)) bad('part of it is in other files; everything must be inside the .glb');
  if ((g.images?.length ?? 0) > 1) bad(`it has ${g.images.length} pictures; at most one, ${PICTURE} x ${PICTURE}`);
  for (const i of problems.length ? [] : g.images ?? []) { const v = g.bufferViews[i.bufferView], at = 28 + bytes.readUInt32LE(12) + (v.byteOffset ?? 0), s = pictureSize(bytes.subarray(at, at + v.byteLength)); if (!s) bad('its picture must be a PNG or a JPEG'); else if (Math.max(...s) > PICTURE) bad(`its picture is ${s.join(' x ')}; at most ${PICTURE} x ${PICTURE}`); }
  if (problems.length) return { problems, facts: { kB }, data: null };
  const tris = [], parts = {}; let surfaces = 0, count = 0; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const visit = (i, up) => { const node = g.nodes[i], path = [node, ...up];
    if (node.mesh != null) for (const p of g.meshes[node.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) { bad(`"${node.name}" isn't made of triangles`); continue; } if (p.attributes.NORMAL == null) bad(`"${node.name}" has no normals`);
      const pos = read(p.attributes.POSITION).map((v) => path.reduce((q, n) => place(n, q), v)), idx = p.indices != null ? read(p.indices) : pos.map((_, k) => k), own = []; for (let k = 0; k + 2 < idx.length; k += 3) own.push([pos[idx[k]], pos[idx[k + 1]], pos[idx[k + 2]]]);
      if (pos.some((v) => v.some((x) => !Number.isFinite(x)))) { bad(`"${node.name}" has broken numbers`); continue; }
      count += own.length; if (PLATES.includes(node.name)) (parts[node.name] ??= []).push(...own); else { surfaces++; for (const t of own) tris.push(t); } for (const v of pos) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], v[a]); hi[a] = Math.max(hi[a], v[a]); }
    }
    for (const c of node.children ?? []) visit(c, path); };
  for (const i of g.scenes?.[g.scene ?? 0]?.nodes ?? []) visit(i, []);
  if (!tris.length) return { problems: [...problems, 'there is nothing in it'], facts: { kB }, data: null };
  if (count > L.triangles) bad(`it has ${count} triangles; at most ${L.triangles}`); if (surfaces > L.surfaces) bad(`it has ${surfaces} surfaces; at most ${L.surfaces}. Join everything into one mesh, so that there is one surface per material`);
  const E = 0.005, AX = [['left', 'right'], ['below the floor', 'up'], ['to the back', 'to the front']];
  for (let a = 0; a < 3; a++) { if (lo[a] < L.min[a] - E) bad(`it reaches ${m2(Math.abs(lo[a]))} ${AX[a][0]}; at most ${m2(Math.abs(L.min[a]))}`); if (hi[a] > L.max[a] + E) bad(`it reaches ${m2(hi[a])} ${AX[a][1]}; at most ${m2(L.max[a])}`); if (hi[a] - lo[a] < L.least[a]) bad(`it is only ${m2(hi[a] - lo[a])} ${['wide', 'high', 'deep'][a]}; at least ${m2(L.least[a])}`); }
  if (lo[1] > 0.02) bad(`it floats ${m2(lo[1])} above the floor`);
  const front = [0, EYE, (kind === 'table' ? hi[2] : Math.max(hi[2], 0.3)) + NEAR], eyes = kind === 'table' ? [front, [0, EYE, lo[2] - NEAR], [hi[0] + NEAR, EYE, 0], [lo[0] - NEAR, EYE, 0]] : [front], data = {};
  if (parts.title_back && kind === 'row') bad('"title_back" is only for tables');
  for (const n of PLATES) {
    const eye = n === 'title_back' ? [0, EYE, lo[2] - NEAR] : front, from = n === 'title_back' ? 'behind' : 'the front';
    if (!parts[n]) { if (n !== 'title_back' && (n !== 'maker' || kind === 'row')) bad(`there is no "${n}": a separate flat rectangle with that name`); continue; }
    const p = plate(parts[n]); if (!p) { bad(`"${n}" must be exactly one flat rectangle of two triangles, not tilted sideways`); continue; }
    data[n] = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => +x.toFixed(4)) : +v.toFixed(4)]));
    if (n === 'screen') {
      if (Math.abs(p.w / p.h - SHAPE) > 0.03) bad(`"screen" is ${m2(p.w)} x ${m2(p.h)}; it must be ${SHAPE} times as wide as high`); if (p.w < L.screen[0] - E || p.w > L.screen[1] + E) bad(`"screen" is ${m2(p.w)} wide; between ${m2(L.screen[0])} and ${m2(L.screen[1])}`);
      if (p.at[1] < L.centre[0] || p.at[1] > L.centre[1]) bad(`the middle of "screen" is ${m2(p.at[1])} high; between ${m2(L.centre[0])} and ${m2(L.centre[1])}`); if (Math.abs(p.at[0]) > 0.2) bad('"screen" is too far to one side');
      if (kind === 'table' ? p.out[1] < 0.98 : seen(p, front) < 0.6) bad(kind === 'table' ? '"screen" must lie flat and face up' : '"screen" faces away from the player: turn it towards someone standing in front, 1.62 m tall to the eyes');
      for (const eye of [...eyes, add(p.at, mul(p.out, p.w))]) { const c = covered(tris, p, eye); if (c) { bad(`something covers ${c}% of "screen", seen from ${eye.map((x) => +x.toFixed(2)).join(', ')}`); break; } }
    } else {
      const least = n !== 'maker' ? [0.45, 0.06] : [0.35, 0.035]; if (p.w < least[0] || p.h < least[1]) bad(`"${n}" is ${m2(p.w)} x ${m2(p.h)}; at least ${m2(least[0])} x ${m2(least[1])}`);
      if (seen(p, eye) < 0.35) bad(`"${n}" can't be read from ${from}`); else { const c = covered(tris, p, eye); if (c > 5) bad(`something covers ${c}% of "${n}", seen from ${from}`); }
    }
  }
  const r = (v) => v.map((x) => +x.toFixed(3)); return { problems, facts: { kB: Math.round(kB), triangles: count, surfaces, min: r(lo), max: r(hi) }, data: problems.length ? null : { kind, min: r(lo), max: r(hi), ...data } };
}
function pictureSize(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length;) { const k = b[i + 1]; if (k >= 0xc0 && k <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(k)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); }
  return null;
}

const FONTS = ['pixel', 'neon', 'round', 'wide'];
/** "cabinet" in arcade.json: a file name, or { file, font, title_color, maker_color, designed_by, modelled_by }. */
export function cabinetInfo(c) {
  const i = typeof c === 'string' ? { file: c } : c, bad = []; if (!i || typeof i.file !== 'string' || !/^[\w-]+(\/[\w-]+)*\.glb$/.test(i.file)) return { problems: ['"cabinet" must name a .glb file'] };
  for (const k of ['title_color', 'maker_color']) if (i[k] != null && !/^#[0-9a-f]{6}$/i.test(i[k])) bad.push(`"cabinet": "${k}" must look like "#ffd27a"`); if (i.font != null && !FONTS.includes(i.font)) bad.push(`"cabinet": "font" must be ${FONTS.join(', ')}`);
  for (const k of ['designed_by', 'modelled_by']) if (i[k] != null && typeof i[k] !== 'string') bad.push(`"cabinet": "${k}" must be text`); return { problems: bad, info: i };
}

if (process.argv[1] && import.meta.filename === fs.realpathSync(process.argv[1])) {
  const [f, kind = 'row'] = process.argv.slice(2); if (!f || !LIMITS[kind]) { console.error('usage: node cabinet.mjs <cabinet.glb> [row|table]'); process.exit(2); }
  const r = readCabinet(fs.readFileSync(f), kind); console.log(JSON.stringify(r.facts)); if (r.problems.length) { console.log('Problems:\n' + r.problems.map((p) => '  - ' + p).join('\n')); process.exit(1); } console.log('This box fits the arcade.');
}
