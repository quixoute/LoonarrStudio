import { useEffect, useRef } from 'react';
import { MonitorIcon } from 'lucide-react';
import { type Scene, type VideoSource } from '../scenes/sceneManager';
import { logger } from '../utils/logger';

type MainDisplayProps = {
  currentScene: Scene | null;
  isLive: boolean;
};

export const MainDisplay = ({ currentScene, isLive }: MainDisplayProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<{ [key: string]: HTMLVideoElement }>({});

  useEffect(() => {
    if (!currentScene) return;

    // Clean up function to stop all streams
    const cleanup = () => {
      Object.values(videoRefs.current).forEach(videoElement => {
        if (videoElement.srcObject) {
          videoElement.srcObject = null;
        }
      });
    };

    // Set up video sources for the current scene
    currentScene.sources
      .filter(source => 
        (source.type === 'video' || source.type === 'window' || source.type === 'screen') && 
        'stream' in source && 
        source.stream
      )
      .sort((a, b) => a.zIndex - b.zIndex)
      .forEach(source => {
        const videoElement = videoRefs.current[source.id];
        if (videoElement && 'stream' in source && source.stream) {
          try {
            logger.info('display', 'Setting up video source:', {
              sourceId: source.id,
              sourceName: source.name,
              sourceType: source.type
            });

            // Set the stream and play
            videoElement.srcObject = source.stream;
            videoElement.play().catch(err => {
              logger.error('display', 'Failed to play video:', err);
            });
          } catch (err) {
            logger.error('display', 'Failed to set video source:', err);
          }
        }
      });

    return cleanup;
  }, [currentScene]);

  if (!currentScene) {
    return (
      <div className="bg-[#090912] h-full rounded-xl flex items-center justify-center border border-indigo-900/30 shadow-xl relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/5 to-purple-600/5" />
        <MonitorIcon className="h-32 w-32 text-indigo-900" />
      </div>
    );
  }

  return (
    <div 
      ref={containerRef}
      className="bg-[#090912] h-full rounded-xl flex items-center justify-center border border-indigo-900/30 shadow-xl relative overflow-hidden"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/5 to-purple-600/5" />
      
      {/* Scene Sources */}
      {currentScene.sources
        .sort((a, b) => a.zIndex - b.zIndex)
        .map(source => {
          if ((source.type === 'video' || source.type === 'window' || source.type === 'screen') && 'stream' in source) {
            const videoSource = source as VideoSource;
            return (
              <video
                key={source.id}
                ref={el => {
                  if (el) videoRefs.current[source.id] = el;
                }}
                className="absolute inset-0 w-full h-full object-contain"
                style={{
                  opacity: source.visible ? source.opacity : 0,
                  zIndex: source.zIndex,
                  transform: `translate(${videoSource.settings.x}px, ${videoSource.settings.y}px)`,
                  width: `${videoSource.settings.width}px`,
                  height: `${videoSource.settings.height}px`,
                  display: source.visible ? 'block' : 'none'
                }}
                autoPlay
                playsInline
                muted
              />
            );
          }
          return null;
        })}

      {/* Debug Overlay */}
      <div className="absolute top-4 left-4 bg-[#12122A]/90 text-indigo-300 px-3 py-1.5 rounded-lg text-sm flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span>{currentScene.name}</span>
          {isLive && (
            <div className="bg-red-500 text-white px-2 py-0.5 rounded flex items-center gap-1 text-xs">
              <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
              LIVE
            </div>
          )}
        </div>
        <div className="text-xs opacity-50">
          Active Sources: {currentScene.sources.filter(s => s.visible).length}
        </div>
      </div>

      {/* Source List */}
      <div className="absolute bottom-4 right-4 bg-[#12122A]/90 text-indigo-300 px-3 py-1.5 rounded-lg text-xs">
        <div className="flex flex-col gap-1">
          {currentScene.sources.map(source => (
            <div key={source.id} className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${
                source.visible && source.enabled ? 'bg-green-400' : 'bg-red-400'
              }`} />
              <span>{source.name}</span>
              <span className="opacity-50">({source.type})</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};