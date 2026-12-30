import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderPrototypeA } from '../src/prototypes/proto-a-subtractive.ts';
import { renderPrototypeB } from '../src/prototypes/proto-b-industrial.ts';
import { renderPrototypeC } from '../src/prototypes/proto-c-experimental.ts';
import { analyzeStereoBuffer } from '../src/prototypes/dsp-metrics.ts';
import { encodeWavPcm16 } from '../src/prototypes/wav-encoder.ts';
import { runChaosVsRandomExperiment } from '../src/prototypes/exp-chaos-vs-random.ts';
import { DEFAULT_PROTO_PARAMS } from '../src/prototypes/types.ts';

const outDir = join(process.cwd(), 'prototypes-output');
mkdirSync(outDir, { recursive: true });

const prototypes = [
  { id: 'proto-a-subtractive', fn: renderPrototypeA },
  { id: 'proto-b-industrial', fn: renderPrototypeB },
  { id: 'proto-c-experimental', fn: renderPrototypeC },
] as const;

console.log('=== NOISELAB PHASE 2 BENCHMARK (5s @ 48 kHz) ===');

for (const p of prototypes) {
  // Warmup
  p.fn({ ...DEFAULT_PROTO_PARAMS, durationSec: 0.5 });

  const runs = 5;
  let msTotal = 0;
  let lastBuf = p.fn(DEFAULT_PROTO_PARAMS);
  for (let r = 0; r < runs; r++) {
    const t0 = performance.now();
    lastBuf = p.fn(DEFAULT_PROTO_PARAMS);
    msTotal += performance.now() - t0;
  }
  const avgMs = msTotal / runs;
  const rtPercent = (avgMs / 5000) * 100;

  const m = analyzeStereoBuffer(lastBuf.left, lastBuf.right, lastBuf.sampleRate);

  // Measure diversity across 5 different seeds (centroid spread)
  const centroids: number[] = [];
  for (let s = 1; s <= 5; s++) {
    const b = p.fn({ ...DEFAULT_PROTO_PARAMS, seed: `div-${s}`, durationSec: 2 });
    centroids.push(analyzeStereoBuffer(b.left, b.right, b.sampleRate).spectralCentroidHz);
  }
  const minC = Math.min(...centroids);
  const maxC = Math.max(...centroids);

  const wav = encodeWavPcm16(lastBuf.left, lastBuf.right, lastBuf.sampleRate);
  writeFileSync(join(outDir, `${p.id}.wav`), wav);

  console.log(`\n[${p.id}]`);
  console.log(`  avgRenderMs         : ${avgMs.toFixed(2)} ms (${rtPercent.toFixed(2)}% of 5s real-time)`);
  console.log(`  rmsDb / peakDb      : ${m.rmsDb.toFixed(2)} dBFS / ${m.peakDb.toFixed(2)} dBFS`);
  console.log(`  crestFactorDb       : ${m.crestFactorDb.toFixed(2)} dB`);
  console.log(`  spectralCentroidHz  : ${m.spectralCentroidHz.toFixed(1)} Hz (5-seed spread: ${minC.toFixed(0)}..${maxC.toFixed(0)} Hz)`);
  console.log(`  spectralFlatness    : ${m.spectralFlatness.toFixed(3)}`);
  console.log(`  windowRmsVarDb2     : ${m.windowRmsVarianceDb.toFixed(3)} dB^2`);
  console.log(`  clickCount / nanInf : ${m.clickCount} / ${m.nanCount + m.infCount}`);
  console.log(`  audioHash           : ${m.audioHash}`);
}

console.log('\n=== EXPERIMENT: CHAOS (LORENZ) VS RANDOM (S&H) ===');
const exp = runChaosVsRandomExperiment();
console.log(JSON.stringify(exp, null, 2));
