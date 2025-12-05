import React, { useRef, useEffect } from 'react';
import { Track } from '../types';
import { Disc, Music2 } from 'lucide-react';

interface ThreeDCarouselProps {
  tracks: Track[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

const ThreeDCarousel: React.FC<ThreeDCarouselProps> = ({ tracks, currentIndex, onSelect }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const VISIBLE_RANGE = 3; 

  const getVisibleItems = () => {
    if (tracks.length === 0) return [];
    
    const items = [];
    for (let i = -VISIBLE_RANGE; i <= VISIBLE_RANGE; i++) {
        const index = currentIndex + i;
        if (index >= 0 && index < tracks.length) {
            items.push({ track: tracks[index], originalIndex: index, offset: i });
        }
    }
    return items;
  };

  const getGradientClass = (track: Track) => {
    const gradients = [
      'from-emerald-600 to-teal-900',
      'from-indigo-600 to-purple-900',
      'from-rose-600 to-pink-900',
      'from-amber-600 to-orange-900',
      'from-cyan-600 to-blue-900',
      'from-violet-600 to-fuchsia-900',
      'from-lime-600 to-green-900',
    ];
    let hash = 0;
    for (let i = 0; i < track.name.length; i++) {
      hash = track.name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return gradients[Math.abs(hash) % gradients.length];
  };

  const visibleItems = getVisibleItems();

  if (tracks.length === 0) {
      return (
          <div className="w-full h-full flex items-center justify-center opacity-30">
              <Disc size={120} className="animate-spin-slow" />
          </div>
      );
  }

  return (
    <div className="relative w-full h-80 md:h-96 flex items-center justify-center perspective-1000 overflow-visible z-10 my-4">
      {/* 3D Scene Container */}
      <div className="relative w-64 h-64 md:w-80 md:h-80 preserve-3d transition-transform duration-500 ease-out">
        {visibleItems.map(({ track, originalIndex, offset }) => {
          const isCenter = offset === 0;
          const absOffset = Math.abs(offset);
          
          const xTrans = offset * 60; 
          const zTrans = -absOffset * 150; 
          const rotateY = isCenter ? 0 : offset < 0 ? 45 : -45;
          const opacity = isCenter ? 1 : Math.max(0.2, 1 - absOffset * 0.3);
          const blur = isCenter ? 0 : absOffset * 2;
          
          // Deterministic gradient based on track name
          const gradientClass = getGradientClass(track);

          return (
            <div
              key={track.id}
              onClick={() => onSelect(originalIndex)}
              className={`absolute top-0 left-0 w-full h-full rounded-xl shadow-2xl transition-all duration-500 ease-out cursor-pointer border border-white/10 overflow-hidden bg-zinc-900 ${isCenter ? 'z-20 ring-2 ring-emerald-500/50 shadow-emerald-500/20' : 'z-10 hover:brightness-125'}`}
              style={{
                transform: `translateX(${xTrans}%) translateZ(${zTrans}px) rotateY(${rotateY}deg)`,
                opacity: opacity,
                filter: `blur(${blur}px) brightness(${isCenter ? 1.1 : 0.7})`,
              }}
            >
              {/* Cover Art Container */}
              <div className={`w-full h-full relative group`}>
                 
                 {track.coverImage ? (
                    // Generated AI Image
                    <div className="w-full h-full relative">
                        <img 
                            src={track.coverImage} 
                            alt={track.name} 
                            className="w-full h-full object-cover"
                        />
                         <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80" />
                    </div>
                 ) : (
                    // Fallback Gradient
                    <div className={`w-full h-full bg-gradient-to-br ${gradientClass} flex flex-col items-center justify-center relative`}>
                        {/* Vinyl Groove Effect */}
                        <div className="absolute inset-0 opacity-20 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0IiBoZWlnaHQ9IjQiPgo8cmVjdCB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZmZmIi8+CjxyZWN0IHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMwMDAiLz4KPC9zdmc+')] mix-blend-overlay" />
                        
                        <div className="relative z-10 w-24 h-24 md:w-32 md:h-32 rounded-full border-4 border-white/10 bg-black/30 backdrop-blur-sm flex items-center justify-center shadow-2xl">
                            <Music2 className="text-white/90 w-10 h-10 md:w-14 md:h-14 drop-shadow-lg" />
                        </div>
                    </div>
                 )}

                 {/* Text Overlay */}
                 <div className="absolute bottom-0 left-0 w-full p-6 z-20 bg-gradient-to-t from-black/90 to-transparent">
                    <h3 className="text-white font-bold text-lg md:text-xl truncate drop-shadow-md">
                        {track.name}
                    </h3>
                    <p className="text-white/60 text-xs md:text-sm uppercase tracking-widest mt-1 font-medium">
                        {track.coverImage ? 'AI Art' : 'No Cover'}
                    </p>
                 </div>

                 {/* Shine effect */}
                 <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent pointer-events-none" />
              </div>
            </div>
          );
        })}
      </div>
      
      {/* Floor Reflection Effect */}
      <div className="absolute bottom-10 w-full h-20 bg-gradient-to-t from-zinc-950 to-transparent z-30 pointer-events-none" />
    </div>
  );
};

export default ThreeDCarousel;