import { useEffect, useRef, useMemo } from 'react';
import { MonitorIcon } from 'lucide-react';
import { type Scene } from '../scenes/sceneManager';
import { logger } from '../utils/logger';

type MainDisplayProps = {
  currentScene: Scene | null;
  isLive: boolean;
};

export const MainDisplay = ({ currentScene, isLive }: MainDisplayProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<{ [key: string]: HTMLVideoElement }>({});

  // Memoize sorted sources
  const sortedSources = useMemo(() => {
    if (!currentScene?.sources) return [];
    
    return [...currentScene.sources].sort((a, b) => a.zIndex - b.zIndex);
  }, [currentScene?.sources]);

  // Memoize active sources count
  const activeSourcesCount = useMemo(() => {
    if (!currentScene?.sources) return 0;
    
    return currentScene.sources.filter(s => s.visible && s.enabled).length;
  }, [currentScene?.sources]);

  // Handle scene changes
  useEffect(() => {
    if (!currentScene) return;

    logger.info('ui', 'Scene changed:', {
      sceneId: currentScene.id,
      sceneName: currentScene.name,
      sourceCount: currentScene.sources.length
    });

    // Clean up previous video elements and streams
    const cleanup = () => {
      Object.entries(videoRefs.current).forEach(([sourceId, videoElement]) => {
        // Check if this source is still active in the current scene
        const isSourceActive = currentScene.sources.some(s => s.id === sourceId);
        
        if (videoElement.srcObject && !isSourceActive) {
          const stream = videoElement.srcObject as MediaStream;
          
          // Check if tracks are still active before stopping
          stream.getTracks().forEach(track => {
            if (track.readyState === 'live') {
              track.stop();
              logger.info('ui', 'Stopped track:', {
                trackId: track.id,
                trackKind: track.kind,
                sourceId,
                wasActive: isSourceActive
              });
            }
          });
          
          videoElement.srcObject = null;
          delete videoRefs.current[sourceId];
          
          logger.info('ui', 'Cleaned up video element:', {
            sourceId,
            wasActive: isSourceActive
          });
        }
      });
    };

    // Run cleanup when scene changes
    cleanup();

    // Run cleanup on unmount or scene change
    return cleanup;
  }, [currentScene?.id]); // Only run when scene ID changes

  // Handle video sources
  useEffect(() => {
    if (!currentScene) return;

    // Set up video sources
    currentScene.sources.forEach(source => {
      if (!source.stream?.active) {
        logger.info('ui', 'Source has no active stream:', {
          sourceId: source.id,
          sourceName: source.name,
          hasStream: !!source.stream
        });
        return;
      }

      const videoElement = videoRefs.current[source.id];
      // Set up stream directly since ref is guaranteed to exist
      try {
        videoElement.srcObject = source.stream;
        videoElement.play().catch(err => {
          switch (err.name) {
            case 'NotAllowedError':
              logger.error('ui', 'Play not allowed - user interaction required:', {
                sourceId: source.id,
                sourceName: source.name,
                readyState: videoElement.readyState
              });
              break;

            case 'NotSupportedError':
              logger.error('ui', 'Video format or type not supported:', {
                sourceId: source.id,
                sourceName: source.name,
                readyState: videoElement.readyState,
                videoTracks: source.stream.getVideoTracks().length
              });
              break;

            case 'AbortError':
              logger.error('ui', 'Play request was interrupted:', {
                sourceId: source.id,
                sourceName: source.name,
                readyState: videoElement.readyState,
                streamActive: source.stream.active
              });

              // Retry play after a short delay
              setTimeout(() => {
                if (videoElement.srcObject) {
                  videoElement.play().catch(retryErr => {
                    logger.error('ui', 'Retry play failed:', {
                      sourceId: source.id,
                      error: retryErr,
                      readyState: videoElement.readyState
                    });
                  });
                }
              }, 100);
              break;

            default:
              logger.error('ui', 'Failed to play video:', {
                sourceId: source.id,
                sourceName: source.name,
                error: err,
                readyState: videoElement.readyState,
                streamActive: source.stream.active,
                trackCount: source.stream.getTracks().length
              });
          }
        });

        logger.info('ui', 'Set up video source:', {
          sourceId: source.id,
          sourceName: source.name,
          streamActive: source.stream.active,
          trackCount: source.stream.getTracks().length,
          readyState: videoElement.readyState,
          videoTracks: source.stream.getVideoTracks().map(track => ({
            id: track.id,
            enabled: track.enabled,
            readyState: track.readyState
          }))
        });
      } catch (err) {
        logger.error('ui', 'Failed to set up video source:', {
          sourceId: source.id,
          sourceName: source.name,
          error: err,
          streamActive: source.stream.active
        });
      }
    });
  }, [currentScene?.sources]); // Run when sources change

  // Main render
  return (
    <div 
      ref={containerRef}
      className="bg-[#090912] h-full rounded-xl flex items-center justify-center border border-indigo-900/30 shadow-xl relative"
    >
      {/* Video Sources */}
      {sortedSources.map(source => {
        if ((source.type === 'window' || source.type === 'screen') && source.stream) {
          const uniqueKey = `scene-${currentScene?.id}-source-${source.id}-${source.type}`;
          
          // Calculate visibility state
          const isVisible = source.visible && source.enabled;
          const displayOpacity = isVisible ? source.opacity : 0;
          
          return (
            <video
              key={uniqueKey}
              ref={el => {
                if (el) {
                  videoRefs.current[source.id] = el;
                  logger.info('ui', 'Video element created:', {
                    sourceId: source.id,
                    sourceName: source.name,
                    sceneId: currentScene?.id,
                    uniqueKey
                  });
                }
              }}
              className={`absolute inset-0 object-contain transition-opacity duration-200
                         ${isVisible ? 'pointer-events-auto' : 'pointer-events-none'}`}
              style={{
                opacity: displayOpacity,
                visibility: isVisible ? 'visible' : 'hidden',
                display: isVisible ? 'block' : 'none',
                zIndex: source.zIndex,
                transform: `translate(${source.settings.x}px, ${source.settings.y}px)`,
                width: `${source.settings.width}px`,
                height: `${source.settings.height}px`,
                backgroundColor: 'transparent',
                willChange: 'transform, opacity'
              }}
              autoPlay
              playsInline
              muted
              data-visible={isVisible}
              data-source-id={source.id}
              data-source-type={source.type}
            />
          );
        }
        return null;
      })}

      {/* Scene Info */}
      <div className="absolute top-4 left-4 bg-[#12122A]/90 text-indigo-300 px-3 py-1.5 rounded-lg text-sm">
        <div className="flex items-center gap-2">
          <span>{currentScene?.name}</span>
          {isLive && (
            <div className="bg-red-500 text-white px-2 py-0.5 rounded text-xs">
              LIVE
            </div>
          )}
        </div>
        <div className="text-xs opacity-50">
          Sources: {currentScene?.sources.length || 0} (Active: {activeSourcesCount})
        </div>
      </div>
    </div>
  );
};
