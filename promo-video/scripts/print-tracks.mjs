// Prints tap / scroll timing per clip so storyboard captions & playback rates can be aligned.
// usage: node scripts/print-tracks.mjs 04-ai-homework-nextstep 1.1
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'tracks');
const [id, rateArg] = process.argv.slice(2);
const rate = Number(rateArg || 1);
const files = id ? [`${id}.json`] : fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
for (const f of files) {
  const t = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const taps = t.events.filter((e) => e.k === 'd');
  const wheels = t.events.filter((e) => e.k === 'w');
  console.log(`\n${f}  clip=${t.duration}s  scene@${rate}x=${(t.duration / rate).toFixed(2)}s  taps=${taps.length}  wheel=${wheels.length}`);
  for (const e of taps) console.log(`  tap   clip ${e.t.toFixed(2)}s -> scene ${(e.t / rate).toFixed(2)}s  (${e.x},${e.y})`);
  if (wheels.length) {
    console.log(`  wheel clip ${wheels[0].t.toFixed(2)}s..${wheels[wheels.length - 1].t.toFixed(2)}s`);
  }
}
