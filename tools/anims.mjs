// Extract a chosen set of clips from the Universal Animation Library GLBs into one small skeleton-only GLB.
import fs from 'fs';
const [, , out, ...specs] = process.argv; // specs: file=Clip1,Clip2
const J = { asset: { version: '2.0' }, scene: 0, scenes: [], nodes: [], animations: [], accessors: [], bufferViews: [], buffers: [{}] };
const chunks = []; let off = 0;
specs.forEach((spec, si) => {
  const [file, list] = spec.split('='); const want = list.split(',');
  const b = fs.readFileSync(file); const jl = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + jl).toString());
  const bin = b.slice(20 + jl + 8);
  if (si === 0) { J.nodes = j.nodes.map((n) => { const m = { ...n }; delete m.mesh; delete m.skin; return m; }); J.scenes = j.scenes; }
  const name2idx = Object.fromEntries(J.nodes.map((n, i) => [n.name, i]));
  const accMap = new Map();
  const acc = (i) => {
    if (accMap.has(i)) return accMap.get(i);
    const a = { ...j.accessors[i] }, bv = j.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type] * 4 * a.count;
    const start = (bv.byteOffset || 0) + (a.byteOffset || 0);
    chunks.push(bin.slice(start, start + size));
    J.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: size }); off += size;
    a.bufferView = J.bufferViews.length - 1; delete a.byteOffset; J.accessors.push(a);
    accMap.set(i, J.accessors.length - 1); return J.accessors.length - 1;
  };
  for (const an of j.animations) {
    if (!want.includes(an.name)) continue;
    const samplers = [], channels = [];
    for (const ch of an.channels) {
      const node = name2idx[j.nodes[ch.target.node].name]; if (node === undefined) continue;
      const nm = j.nodes[ch.target.node].name;
      if (ch.target.path === 'scale') continue;                                   // keeps the file small; nothing scales
      if (ch.target.path === 'translation' && nm !== 'pelvis' && nm !== 'root') continue; // bones only rotate
      const s = an.samplers[ch.sampler];
      samplers.push({ input: acc(s.input), output: acc(s.output), interpolation: s.interpolation || 'LINEAR' });
      channels.push({ sampler: samplers.length - 1, target: { node, path: ch.target.path } });
    }
    J.animations.push({ name: an.name, samplers, channels });
  }
});
const bin = Buffer.concat(chunks); J.buffers[0].byteLength = bin.length;
let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
const h1 = Buffer.alloc(8); h1.writeUInt32LE(js.length, 0); h1.writeUInt32LE(0x4e4f534a, 4);
const h2 = Buffer.alloc(8); h2.writeUInt32LE(bin.length, 0); h2.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(out, Buffer.concat([head, h1, js, h2, bin]));
console.log(out, J.animations.map((a) => a.name).join(', '), Math.round((12 + 16 + js.length + bin.length) / 1024) + ' KB');
