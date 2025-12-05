import React, { useRef, useEffect } from 'react';

interface VisualizerProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
}

const Visualizer: React.FC<VisualizerProps> = ({ analyser, isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!analyser || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let animationId: number;

    const draw = () => {
      animationId = requestAnimationFrame(draw);

      if (!isPlaying) {
        // Fade out effect when paused
        ctx.fillStyle = 'rgba(9, 9, 11, 0.2)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        return;
      }

      analyser.getByteFrequencyData(dataArray);

      ctx.fillStyle = '#09090b'; // Clear with background color
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Thinner bars for thinner visualizer
      const barWidth = (canvas.width / bufferLength) * 2.5;
      let barHeight;
      let x = 0;

      // Draw bars
      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i];

        // Gradient color based on height (loudness)
        const hue = 160 + (barHeight / 255) * 60; // Greenish to Cyan
        const saturation = 100;
        const lightness = 60;

        ctx.fillStyle = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
        
        // Scale height to canvas
        const scaledHeight = (barHeight / 255) * canvas.height;
        
        ctx.fillRect(x, canvas.height - scaledHeight, barWidth, scaledHeight);

        x += barWidth + 1;
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [analyser, isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={100}
      className="w-full h-16 rounded-md bg-zinc-900/50 shadow-inner border border-zinc-800/50 opacity-80"
    />
  );
};

export default Visualizer;