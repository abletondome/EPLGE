import React from 'react';
import { AiAnalysisData } from '../types';
import { Sparkles, Activity, Gauge } from 'lucide-react';

interface AiMasteringProps {
  data: AiAnalysisData | null;
  isLoading: boolean;
  isEnabled: boolean;
  onToggle: () => void;
}

const AiMastering: React.FC<AiMasteringProps> = ({ data, isLoading, isEnabled, onToggle }) => {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 shadow-lg relative overflow-hidden flex flex-col gap-2">
      {/* Background glow effect */}
      {isEnabled && (
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-emerald-500/10 blur-[40px] rounded-full pointer-events-none" />
      )}

      {/* Header Compact */}
      <div className="flex items-center justify-between z-10">
        <div className="flex items-center gap-1.5">
          <Sparkles className={`w-3.5 h-3.5 ${isEnabled ? 'text-emerald-400' : 'text-zinc-600'}`} />
          <h3 className="font-bold text-xs uppercase tracking-wide text-zinc-300">
            AI Multiband
          </h3>
        </div>
        
        <button
          onClick={onToggle}
          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider transition-all border ${
            isEnabled 
              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' 
              : 'bg-zinc-800 text-zinc-600 border-zinc-700 hover:text-zinc-400'
          }`}
        >
          {isEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Main Content */}
      <div className="flex gap-3 z-10 h-24">
        
        {/* Loading State */}
        {isLoading && (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-zinc-500 animate-pulse">
            <Activity className="w-5 h-5" />
            <span className="text-[10px] font-mono">Analyzing...</span>
          </div>
        )}

        {/* Empty State */}
        {!data && !isLoading && (
          <div className="flex-1 flex flex-col items-center justify-center text-zinc-700 text-center">
             <div className="text-[10px]">No Data</div>
          </div>
        )}

        {/* Vertical Bands Visualization */}
        {data && !isLoading && (
          <div className="flex-1 flex flex-col justify-between">
             
             {/* Info Top */}
             <div className="flex justify-between items-end mb-1">
                <div className="flex flex-col">
                   <span className="text-[9px] text-zinc-500 uppercase">Genre</span>
                   <span className="text-[10px] font-medium text-emerald-400 truncate max-w-[80px]">{data.genre}</span>
                </div>
                <div className="flex flex-col items-end">
                   <span className="text-[9px] text-zinc-500 uppercase">Comp</span>
                   <span className="text-[10px] font-mono text-zinc-300">
                     {isEnabled ? `1:${Math.round(data.mastering.compressionRatio / 2)}` : '-'}
                   </span>
                </div>
             </div>

             {/* 3 Vertical Bars */}
             <div className="flex-1 grid grid-cols-3 gap-2 items-end pb-1 border-b border-zinc-800/50">
                {/* LOW */}
                <div className="flex flex-col items-center gap-1 h-full justify-end group">
                   <div className="relative w-full bg-zinc-800/50 rounded-sm overflow-hidden h-full flex items-end">
                      <div 
                         className={`w-full transition-all duration-1000 ${isEnabled ? 'bg-indigo-500/80 group-hover:bg-indigo-400' : 'bg-zinc-700 h-0'}`}
                         style={{ height: isEnabled ? `${50 + (data.mastering.lowGain * 12)}%` : '0%' }}
                      />
                   </div>
                   <span className="text-[9px] font-bold text-zinc-600">LOW</span>
                </div>

                {/* MID */}
                <div className="flex flex-col items-center gap-1 h-full justify-end group">
                   <div className="relative w-full bg-zinc-800/50 rounded-sm overflow-hidden h-full flex items-end">
                      <div 
                         className={`w-full transition-all duration-1000 ${isEnabled ? 'bg-emerald-500/80 group-hover:bg-emerald-400' : 'bg-zinc-700 h-0'}`}
                         style={{ height: isEnabled ? `${50 + (data.mastering.midGain * 12)}%` : '0%' }}
                      />
                   </div>
                   <span className="text-[9px] font-bold text-zinc-600">MID</span>
                </div>

                {/* HIGH */}
                <div className="flex flex-col items-center gap-1 h-full justify-end group">
                   <div className="relative w-full bg-zinc-800/50 rounded-sm overflow-hidden h-full flex items-end">
                      <div 
                         className={`w-full transition-all duration-1000 ${isEnabled ? 'bg-cyan-500/80 group-hover:bg-cyan-400' : 'bg-zinc-700 h-0'}`}
                         style={{ height: isEnabled ? `${50 + (data.mastering.highGain * 12)}%` : '0%' }}
                      />
                   </div>
                   <span className="text-[9px] font-bold text-zinc-600">HIGH</span>
                </div>
             </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AiMastering;