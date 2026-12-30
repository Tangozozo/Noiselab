import type { MacroParams } from '../contracts/index.ts';

export type MacroKey = keyof MacroParams;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

// Physical KeyboardEvent.code layout (AZERTY & QWERTY agnostic)
const CODE_TO_SEMITONE: Record<string, number> = {
  // Lower row: C2..B2 (base MIDI 36)
  KeyZ: 0,
  KeyS: 1,
  KeyX: 2,
  KeyD: 3,
  KeyC: 4,
  KeyV: 5,
  KeyG: 6,
  KeyB: 7,
  KeyH: 8,
  KeyN: 9,
  KeyJ: 10,
  KeyM: 11,
  // Upper row: C3..E3 (base MIDI 48)
  KeyQ: 12,
  Digit2: 13,
  KeyW: 14,
  Digit3: 15,
  KeyE: 16,
  KeyR: 17,
  Digit5: 18,
  KeyT: 19,
  Digit6: 20,
  KeyY: 21,
  Digit7: 22,
  KeyU: 23,
  KeyI: 24,
};

export const DEFAULT_CC_TO_MACRO: Record<number, MacroKey> = {
  21: 'baseFreqHz',
  74: 'tone',
  22: 'tone',
  71: 'grit',
  23: 'grit',
  1: 'chaos',
  73: 'chaos',
  24: 'chaos',
  91: 'space',
  25: 'space',
  7: 'masterGain',
  26: 'masterGain',
};

export function midiNoteToHz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

export function midiNoteName(note: number): string {
  const n = Math.round(note);
  const name = NOTE_NAMES[((n % 12) + 12) % 12]!;
  const octave = Math.floor(n / 12) - 1;
  return `${name}${octave}`;
}

export function codeToMidiNote(code: string, octaveOffset: number): number | null {
  const semi = CODE_TO_SEMITONE[code];
  if (semi === undefined) return null;
  const note = 36 + semi + octaveOffset * 12;
  return note >= 12 && note <= 108 ? note : null;
}

export type ParsedMidiEvent =
  | { type: 'note-on'; note: number; velocity: number }
  | { type: 'note-off'; note: number }
  | { type: 'cc'; cc: number; valueNorm: number }
  | null;

export function parseMidiMessage(data: Uint8Array): ParsedMidiEvent {
  if (data.length < 3) return null;
  const status = data[0]! & 0xf0;
  const d1 = data[1]! & 0x7f;
  const d2 = data[2]! & 0x7f;

  if (status === 0x90) {
    return d2 > 0 ? { type: 'note-on', note: d1, velocity: d2 } : { type: 'note-off', note: d1 };
  }
  if (status === 0x80) {
    return { type: 'note-off', note: d1 };
  }
  if (status === 0xb0) {
    return { type: 'cc', cc: d1, valueNorm: d2 / 127 };
  }
  return null;
}

export interface MidiKeyboardCallbacks {
  onNoteHz: (hz: number, noteName: string) => void;
  onMacroCc: (macro: MacroKey, valueNorm: number) => void;
  onStatus?: (text: string) => void;
  onOctaveChange?: (octaveOffset: number) => void;
}

export class MidiKeyboardController {
  private readonly callbacks: MidiKeyboardCallbacks;
  private keyboardEnabled = false;
  private octaveOffset = 0;
  private midiInputsCount = 0;
  private readonly keydownHandler: (e: KeyboardEvent) => void;

  constructor(callbacks: MidiKeyboardCallbacks) {
    this.callbacks = callbacks;
    this.keydownHandler = (e: KeyboardEvent) => {
      if (!this.keyboardEnabled) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;

      if (e.code === 'BracketLeft') {
        this.octaveOffset = Math.max(-1, this.octaveOffset - 1);
        this.callbacks.onOctaveChange?.(this.octaveOffset);
        this.callbacks.onStatus?.(`Octave ${this.octaveOffset >= 0 ? `+${this.octaveOffset}` : this.octaveOffset}`);
        return;
      }
      if (e.code === 'BracketRight') {
        this.octaveOffset = Math.min(2, this.octaveOffset + 1);
        this.callbacks.onOctaveChange?.(this.octaveOffset);
        this.callbacks.onStatus?.(`Octave ${this.octaveOffset >= 0 ? `+${this.octaveOffset}` : this.octaveOffset}`);
        return;
      }

      if (e.repeat) return;
      const note = codeToMidiNote(e.code, this.octaveOffset);
      if (note === null) return;
      e.preventDefault();
      const hz = Math.min(880, Math.max(20, midiNoteToHz(note)));
      this.callbacks.onNoteHz(hz, midiNoteName(note));
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.keydownHandler);
    }
  }

  setKeyboardEnabled(enabled: boolean): void {
    this.keyboardEnabled = enabled;
  }

  isKeyboardEnabled(): boolean {
    return this.keyboardEnabled;
  }

  getOctaveOffset(): number {
    return this.octaveOffset;
  }

  async connectMidi(): Promise<string> {
    const nav = navigator as Navigator & {
      requestMIDIAccess?: () => Promise<{
        inputs: Map<string, { name?: string | null; onmidimessage: ((ev: { data: Uint8Array | null }) => void) | null }>;
        onstatechange: (() => void) | null;
      }>;
    };
    if (typeof nav.requestMIDIAccess !== 'function') {
      return 'MIDI N/A';
    }
    try {
      const access = await nav.requestMIDIAccess();
      let firstDeviceName = '';
      const bindInputs = () => {
        this.midiInputsCount = 0;
        firstDeviceName = '';
        for (const input of access.inputs.values()) {
          this.midiInputsCount++;
          if (!firstDeviceName && input.name) {
            firstDeviceName = input.name.trim().slice(0, 14);
          }
          input.onmidimessage = (ev: { data: Uint8Array | null }) => {
            if (!ev.data) return;
            const parsed = parseMidiMessage(ev.data);
            if (!parsed) return;
            if (parsed.type === 'note-on') {
              const hz = Math.min(880, Math.max(20, midiNoteToHz(parsed.note)));
              this.callbacks.onNoteHz(hz, midiNoteName(parsed.note));
            } else if (parsed.type === 'cc') {
              const macro = DEFAULT_CC_TO_MACRO[parsed.cc];
              if (macro) this.callbacks.onMacroCc(macro, parsed.valueNorm);
            }
          };
        }
      };
      bindInputs();
      access.onstatechange = bindInputs;
      if (this.midiInputsCount === 0) return 'MIDI OFF';
      return firstDeviceName ? `MIDI: ${firstDeviceName}` : `MIDI (${this.midiInputsCount})`;
    } catch {
      return 'MIDI Refusé';
    }
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.keydownHandler);
    }
  }
}
