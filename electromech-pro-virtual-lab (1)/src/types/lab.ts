export type LabId = 'electronics' | 'mechanics' | 'arduino' | 'calculators' | 'guided';

export type ElectronicsPresetId =
  | 'rc-lowpass'
  | 'rc-highpass'
  | 'rlc-bandpass'
  | 'diode-rectifier'
  | 'voltage-divider';

export interface ElectronicsPresetConfig {
  topology: ElectronicsPresetId;
  waveform: 'sine' | 'square' | 'triangle' | 'sawtooth';
  frequencyHz: number;
  amplitudeV: number;
  resistanceOhm: number;
  capacitanceUf: number;
  inductanceMh: number;
  resistance2Ohm: number;
}

export interface MechanicsPresetConfig {
  mode: 'utm' | 'beam';
  materialId?: string;
  beamType?: 'cantilever' | 'simply-supported';
  spanM?: number;
  pointLoadKn?: number;
  udlKnPerM?: number;
}

export interface ArduinoPresetConfig {
  presetId: string;
}

export interface LabLaunchRequest {
  lab: LabId;
  electronics?: Partial<ElectronicsPresetConfig>;
  mechanics?: Partial<MechanicsPresetConfig>;
  arduino?: Partial<ArduinoPresetConfig>;
}
