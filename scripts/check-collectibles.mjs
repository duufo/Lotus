import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const root = process.argv[2] || 'collectibles';
const items = JSON.parse(readFileSync('src/profile/collectibles.json', 'utf8'));
const ids = new Set();
const checked = new Set();
const counts = {};
for (const item of items) {
  assert(!ids.has(item.id), item.id);
  ids.add(item.id);
  counts[item.kind] = (counts[item.kind] || 0) + 1;
  assert(item.name && item.media.length, item.id);
  if (item.kind === 'nameplate') assert(item.still, item.id);
  for (const file of [...item.media.map(layer => layer.file), item.still].filter(Boolean)) {
    assert.match(file, /^[a-f0-9]{20}\.(png|webm)$/);
    if (checked.has(file)) continue;
    const bytes = readFileSync(join(root, file));
    assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 20), file.slice(0, 20), file);
    if (file === item.still || item.kind === 'frame') {
      assert(!bytes.includes(Buffer.from('acTL')), file);
    } else if (item.kind === 'nameplate') {
      assert.equal(bytes.readUInt32BE(), 0x1a45dfa3, file);
    } else {
      const offset = bytes.indexOf('acTL');
      assert(offset > 0 && bytes.readUInt32BE(offset + 4) > 1, file);
    }
    checked.add(file);
  }
}
console.log(counts, checked.size, 'files verified');
