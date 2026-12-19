import fs from 'fs';
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f); const len = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + len).toString());
  const tris = (j.meshes || []).reduce((a, m) => a + m.primitives.reduce((x, p) => x + (j.accessors[p.indices ?? p.attributes.POSITION].count / 3), 0), 0);
  console.log(f, '| nodes', j.nodes.length, 'skins', (j.skins || []).length, 'joints', j.skins?.[0]?.joints.length, 'tris', Math.round(tris), 'tex', (j.images || []).length, '| anims:', (j.animations || []).map((a) => a.name).join(', '));
}
