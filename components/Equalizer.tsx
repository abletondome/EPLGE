import React from 'react';
import { EqualizerBand } from '../types';
import { Sliders } from 'lucide-react';

interface EqualizerProps {
  bands: EqualizerBand[];
  onChange: (index: number, value: number) => void;
  isOpen: boolean;
  onToggle: () => void;
}

const Equalizer: React.FC<EqualizerProps> = ({ bands, onChange, isOpen, onToggle }) => {
  return (
    <div className="flex flex-col gap-4 bg-zinc-900 p-4 rounded-xl border border-zinc-800 shadow-xl">
      <div className="flex items-center justify-between cursor-pointer" onClick={onToggle}>
        <div className="flex items-center gap-2 text-emerald-400 font-semibold">
          <Sliders size={20} />
          <span>Hangszínszabályzó (Equalizer)</span>
        </div>
        <button className="text-zinc-500 hover:text-white text-sm">
          {isOpen ? 'Bezárás' : 'Megnyitás'}
        </button>
      </div>

      {isOpen && (
        <div className="grid grid-cols-5 gap-y-6 gap-x-2 md:grid-cols-10 mt-2">
          {bands.map((band, index) => (
            <div key={band.frequency} className="flex flex-col items-center gap-2 h-40">
              <input
                type="range"
                min="-12"
                max="12"
                step="0.5"
                value={band.gain}
                onChange={(e) => onChange(index, parseFloat(e.target.value))}
                className="h-28 -rotate-90 w-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer"
                style={{ width: '4px', appearance: 'slider-vertical' } as any} // 'slider-vertical' is non-standard but works in many browsers, fallback is needed usually but for this demo using rotation
              />
              <span className="text-[10px] text-zinc-400 font-mono mt-auto">{band.label}</span>
              <span className="text-[10px] text-emerald-500 font-mono">{band.gain > 0 ? '+' : ''}{band.gain}dB</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Equalizer;