
export interface Track {
  id: string;
  file: File;
  name: string;
  url: string;
  coverImage?: string;
  artist?: string;
  album?: string;
}

export enum PlaybackState {
  STOPPED,
  PLAYING,
  PAUSED
}

export interface EqualizerBand {
  frequency: number;
  label: string;
  gain: number;
}

export interface AiAnalysisData {
  summary: string;
  genre: string;
  bpm: string;
  key: string;
  mood: string;
  mastering: {
    lowGain: number;
    midGain: number;
    highGain: number;
    compressionRatio: number;
  };
}

export interface AudioEngineState {
  audioContext: AudioContext | null;
  sourceNode: MediaElementAudioSourceNode | null;
  // Main Gain (Volume)
  gainNode: GainNode | null;
  analyserNode: AnalyserNode | null;
  // Multiband Compressor Nodes
  splitterLow: BiquadFilterNode | null;
  splitterMidHigh: BiquadFilterNode | null;
  splitterMidLow: BiquadFilterNode | null;
  splitterHigh: BiquadFilterNode | null;
  compressorLow: DynamicsCompressorNode | null;
  compressorMid: DynamicsCompressorNode | null;
  compressorHigh: DynamicsCompressorNode | null;
  gainLow: GainNode | null;
  gainMid: GainNode | null;
  gainHigh: GainNode | null;
  // Normalization
  normalizerGain: GainNode | null;
  normalizerLimiter: DynamicsCompressorNode | null;
}
