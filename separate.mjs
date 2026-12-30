// Runs in its own process so the window stays responsive while the model works.
import { readFileSync, writeFileSync } from 'node:fs';
import separate from '@audio/neural-separate';

process.parentPort.once('message', async ({ data: { input, outputs } }) => {
  try {
    const raw = readFileSync(input);
    const both = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
    const channels = [0, 1].map(c => Float32Array.from({ length: both.length / 2 }, (_, i) => both[i * 2 + c]));
    const { stems } = await separate(channels, { sampleRate: 44100, model: 'mrx' });
    for (const [name, file] of Object.entries(outputs)) {
      const [left, right] = stems[name];
      const out = new Float32Array(left.length * 2);
      for (let i = 0; i < left.length; i++) { out[i * 2] = left[i]; out[i * 2 + 1] = right[i]; }
      writeFileSync(file, Buffer.from(out.buffer));
    }
    process.parentPort.postMessage({});
  } catch (e) {
    process.parentPort.postMessage({ error: e.message });
  }
});
