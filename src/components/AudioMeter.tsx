import { useEffect, useRef } from 'react';
import { type AudioSource } from '../audio/audioManager';
import { logger } from '../utils/logger';

type AudioMeterProps = {
  channelName: string;
  sources: AudioSource[];
  height: number;
};

export const AudioMeter = ({ channelName, sources, height }: AudioMeterProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number>();
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodesRef = useRef<MediaStreamAudioSourceNode[]>([]);
  const analyserNodesRef = useRef<AnalyserNode[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    logger.debug('audio', 'Setting up audio meter', {
      channelName,
      sourceCount: sources.length,
      activeSources: sources.filter(s => s.enabled && s.analyserNode).length
    });

    const drawMeter = () => {
      const WIDTH = canvas.width;
      const HEIGHT = canvas.height;

      // Clear canvas
      ctx.fillStyle = '#090912';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Process each source
      sources.forEach((source, index) => {
        if (!source.enabled || !source.analyserNode) return;

        const analyser = source.analyserNode;
        const dataArray = new Float32Array(analyser.frequencyBinCount);
        analyser.getFloatTimeDomainData(dataArray);

        // Calculate RMS
        let rms = 0;
        for (let i = 0; i < dataArray.length; i++) {
          rms += dataArray[i] * dataArray[i];
        }
        rms = Math.sqrt(rms / dataArray.length);

        // Convert to dB
        const db = 20 * Math.log10(Math.max(rms, 0.0000001));
        const normalizedValue = Math.max(0, Math.min(1, (db + 60) / 60));

        // Draw meter
        const barWidth = normalizedValue * WIDTH;
        const gradient = ctx.createLinearGradient(0, 0, WIDTH, 0);
        gradient.addColorStop(0, '#4F46E5');
        gradient.addColorStop(0.6, '#818CF8');
        gradient.addColorStop(0.8, '#F59E0B');
        gradient.addColorStop(1, '#EF4444');

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, barWidth, HEIGHT);

        // Draw peak marker
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(barWidth - 2, 0, 2, HEIGHT);
      });

      animationFrameRef.current = requestAnimationFrame(drawMeter);
    };

    drawMeter();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [sources]);

  return (
    <div className="flex items-center gap-4 w-full" style={{ height: `${height}px` }}>
      <div className="w-32 text-sm text-indigo-300 truncate">{channelName}</div>
      <div className="flex-1 bg-[#12122A] rounded overflow-hidden" style={{ height: `${height - 4}px` }}>
        <canvas 
          ref={canvasRef}
          width={500}
          height={height - 4}
          className="w-full h-full"
        />
      </div>
    </div>
  );
}; 