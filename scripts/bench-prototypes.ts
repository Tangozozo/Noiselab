import { performance } from 'node:perf_hooks';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { renderPatchOffline } from '../src/synthesis/hybrid-dsp.ts';
import { analyzeStereoBuffer } from '../src/core/dsp-metrics.ts';

const SAMPLE_RATE = 48000;
const DURATION_SEC = 5;

function main(): void {
  const proc = new ProceduralEngine();
  const families = proc.listFamilies();

  console.log(`\n=== NOISELAB HYBRID DSP BENCHMARK (${DURATION_SEC}s @ ${SAMPLE_RATE} Hz) ===\n`);

  for (const fam of families) {
    const { patch } = proc.generate({ family: fam.id, seed: `bench-${fam.id}` });
    const t0 = performance.now();
    const buf = renderPatchOffline(patch, DURATION_SEC, SAMPLE_RATE);
    const elapsedMs = performance.now() - t0;

    const metrics = analyzeStereoBuffer(buf.left, buf.right, SAMPLE_RATE);
    const rtPct = (elapsedMs / (DURATION_SEC * 1000)) * 100;

    console.log(
      `[${fam.id.padEnd(23)}] ${elapsedMs.toFixed(1).padStart(6)} ms (${rtPct.toFixed(2)}% RT) | RMS ${metrics.rmsDb.toFixed(1)} | Peak ${metrics.peakDb.toFixed(1)} | Clicks ${metrics.clickCount} | Hash ${metrics.audioHash}`,
    );
  }
}

main();
