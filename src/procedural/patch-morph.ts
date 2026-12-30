import type { SynthPatch } from '../contracts/index.ts';
import { clamp } from '../core/dsp-utils.ts';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function logLerp(a: number, b: number, t: number): number {
  const safeA = Math.max(1e-3, a);
  const safeB = Math.max(1e-3, b);
  return safeA * Math.pow(safeB / safeA, t);
}

/**
 * Continuously morphs all DSP parameters between patchA (t=0) and patchB (t=1).
 * Keeps patchA's family and seed so AudioWorklet never triggers reseed() mid-sweep.
 */
export function morphPatches(patchA: SynthPatch, patchB: SynthPatch, amount: number): SynthPatch {
  const t = clamp(amount, 0, 1);
  const useBDiscrete = t >= 0.5;

  return {
    engineVersion: patchA.engineVersion,
    family: patchA.family,
    seed: patchA.seed,

    baseFreqHz: logLerp(patchA.baseFreqHz, patchB.baseFreqHz, t),
    subMix: lerp(patchA.subMix, patchB.subMix, t),
    subDetune: lerp(patchA.subDetune, patchB.subDetune, t),
    noiseWhiteMix: lerp(patchA.noiseWhiteMix, patchB.noiseWhiteMix, t),
    noisePinkMix: lerp(patchA.noisePinkMix, patchB.noisePinkMix, t),
    noiseBrownMix: lerp(patchA.noiseBrownMix, patchB.noiseBrownMix, t),
    humMix: lerp(patchA.humMix, patchB.humMix, t),
    humFreqHz: useBDiscrete ? patchB.humFreqHz : patchA.humFreqHz,
    crackleDensity: lerp(patchA.crackleDensity, patchB.crackleDensity, t),

    resonatorMix: lerp(patchA.resonatorMix, patchB.resonatorMix, t),
    resonatorDecay: lerp(patchA.resonatorDecay, patchB.resonatorDecay, t),
    resonatorDamp: lerp(patchA.resonatorDamp, patchB.resonatorDamp, t),
    resonatorRatios: [
      lerp(patchA.resonatorRatios[0], patchB.resonatorRatios[0], t),
      lerp(patchA.resonatorRatios[1], patchB.resonatorRatios[1], t),
      lerp(patchA.resonatorRatios[2], patchB.resonatorRatios[2], t),
    ],
    strikeRateHz: lerp(patchA.strikeRateHz, patchB.strikeRateHz, t),
    strikeIntensity: lerp(patchA.strikeIntensity, patchB.strikeIntensity, t),

    fmMix: lerp(patchA.fmMix, patchB.fmMix, t),
    fmRatio: lerp(patchA.fmRatio, patchB.fmRatio, t),
    fmIndex: lerp(patchA.fmIndex, patchB.fmIndex, t),
    fmFeedback: lerp(patchA.fmFeedback, patchB.fmFeedback, t),
    ringMix: lerp(patchA.ringMix, patchB.ringMix, t),
    ringFreqHz: logLerp(patchA.ringFreqHz, patchB.ringFreqHz, t),

    grainMix: lerp(patchA.grainMix, patchB.grainMix, t),
    grainSizeMs: lerp(patchA.grainSizeMs, patchB.grainSizeMs, t),
    grainPosition: lerp(patchA.grainPosition ?? 0.5, patchB.grainPosition ?? 0.5, t),
    grainSpray: lerp(patchA.grainSpray ?? 0.35, patchB.grainSpray ?? 0.35, t),
    grainDensity: lerp(patchA.grainDensity ?? 0.5, patchB.grainDensity ?? 0.5, t),
    grainPitch: lerp(patchA.grainPitch ?? 1, patchB.grainPitch ?? 1, t),
    grainReverse: useBDiscrete ? Boolean(patchB.grainReverse) : Boolean(patchA.grainReverse),

    modMode: useBDiscrete ? patchB.modMode : patchA.modMode,
    modRate: lerp(patchA.modRate, patchB.modRate, t),
    modDepth: lerp(patchA.modDepth, patchB.modDepth, t),
    wowFlutter: lerp(patchA.wowFlutter, patchB.wowFlutter, t),
    modMatrix: useBDiscrete ? patchB.modMatrix : patchA.modMatrix,

    filterMode: useBDiscrete ? patchB.filterMode : patchA.filterMode,
    cutoffHz: logLerp(patchA.cutoffHz, patchB.cutoffHz, t),
    resonanceQ: lerp(patchA.resonanceQ, patchB.resonanceQ, t),
    drive: lerp(patchA.drive, patchB.drive, t),
    asymmetry: lerp(patchA.asymmetry, patchB.asymmetry, t),
    bitGrit: lerp(patchA.bitGrit, patchB.bitGrit, t),

    delayTimeMs: lerp(patchA.delayTimeMs, patchB.delayTimeMs, t),
    delayFeedback: lerp(patchA.delayFeedback, patchB.delayFeedback, t),
    delayMix: lerp(patchA.delayMix, patchB.delayMix, t),
    reverbMix: lerp(patchA.reverbMix ?? 0.25, patchB.reverbMix ?? 0.25, t),
    reverbDecay: lerp(patchA.reverbDecay ?? 0.72, patchB.reverbDecay ?? 0.72, t),
    reverbDamp: lerp(patchA.reverbDamp ?? 0.55, patchB.reverbDamp ?? 0.55, t),
    reverbFreeze: useBDiscrete ? Boolean(patchB.reverbFreeze) : Boolean(patchA.reverbFreeze),
    tapeWear: lerp(patchA.tapeWear ?? 0, patchB.tapeWear ?? 0, t),
    tapeHiss: lerp(patchA.tapeHiss ?? 0, patchB.tapeHiss ?? 0, t),
    masterGain: lerp(patchA.masterGain, patchB.masterGain, t),
  };
}
