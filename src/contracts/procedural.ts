import type { MacroParams, SoundFamilyId, SynthPatch } from './audio.ts';

export interface FamilyDescriptor {
  id: SoundFamilyId;
  label: string;
  shortDescription: string;
  defaultBaseFreqHz: number;
}

export interface GenerationRequest {
  family: SoundFamilyId;
  seed: string;
  macros?: Partial<MacroParams>;
  variationIndex?: number;
}

export interface GeneratedPatch {
  patch: SynthPatch;
  macros: MacroParams;
  seedHashHex: string;
}

export interface ProceduralEnginePort {
  listFamilies(): readonly FamilyDescriptor[];
  generate(request: GenerationRequest): GeneratedPatch;
  applyMacros(patch: SynthPatch, macros: Partial<MacroParams>): SynthPatch;
  createVariation(patch: SynthPatch, amount: number, variationSeed: string): GeneratedPatch;
}
