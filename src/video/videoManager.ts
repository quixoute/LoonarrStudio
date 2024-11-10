import { useState } from 'react';
import { logger } from '../utils/logger';

export type VideoSourceType = 'window' | 'screen';

export type VideoSource = {
  id: string;
  name: string;
  type: VideoSourceType;
  deviceId?: string;
  enabled: boolean;
  stream?: MediaStream;
  settings?: MediaTrackSettings;
};

export const useVideoManager = () => {
  const [videoSources, setVideoSources] = useState<VideoSource[]>([]);
  const [availableDevices, setAvailableDevices] = useState<MediaDeviceInfo[]>([]);
  const [isSelectingSource, setIsSelectingSource] = useState(false);
  const [activeSource, setActiveSource] = useState<VideoSource | null>(null);

  // Simplified getVideoDevices function (no camera check for now)
  const getVideoDevices = async (): Promise<MediaDeviceInfo[]> => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(device => device.kind === 'videoinput');
      setAvailableDevices(videoDevices);
      return videoDevices;
    } catch (err) {
      logger.error('video', 'Error accessing video devices:', err);
      return [];
    }
  };

  // Add video source
  const addVideoSource = async (type: VideoSourceType) => {
    try {
      let stream: MediaStream;
      let name = 'Video Source';

      switch (type) {
        case 'window':
          try {
            stream = await navigator.mediaDevices.getDisplayMedia({
              video: {
                displaySurface: 'window',
                width: { ideal: 1920 },
                height: { ideal: 1080 },
                frameRate: { ideal: 60 }
              }
            });

            const settings = stream.getVideoTracks()[0].getSettings();
            name = settings.displaySurface === 'window' ? 'Window Capture' : 'Application Capture';
            
            logger.info('video', 'Window capture created:', {
              settings,
              displaySurface: settings.displaySurface,
              trackId: stream.getVideoTracks()[0].id
            });

            stream.getVideoTracks()[0].onended = () => {
              logger.info('video', 'Window capture ended');
              setVideoSources(prev => prev.filter(s => s.stream !== stream));
            };

          } catch (err) {
            logger.error('video', 'Failed to start window capture:', err);
            throw new Error('Could not start window capture');
          }
          break;

        case 'screen':
          try {
            stream = await navigator.mediaDevices.getDisplayMedia({
              video: {
                displaySurface: 'monitor',
                width: { ideal: 1920 },
                height: { ideal: 1080 },
                frameRate: { ideal: 60 }
              }
            });

            name = 'Screen Capture';
            
            logger.info('video', 'Screen capture created:', {
              settings: stream.getVideoTracks()[0].getSettings(),
              trackId: stream.getVideoTracks()[0].id
            });

            stream.getVideoTracks()[0].onended = () => {
              logger.info('video', 'Screen capture ended');
              setVideoSources(prev => prev.filter(s => s.stream !== stream));
            };

          } catch (err) {
            logger.error('video', 'Failed to start screen capture:', err);
            throw new Error('Could not start screen capture');
          }
          break;

        default:
          throw new Error(`Unsupported video source type: ${type}`);
      }

      if (!stream || !stream.getVideoTracks().length) {
        throw new Error('No video track in created stream');
      }

      const newSource: VideoSource = {
        id: `${type}-${Date.now()}`,
        name,
        type,
        enabled: true,
        stream,
        settings: stream.getVideoTracks()[0].getSettings()
      };

      setVideoSources(prev => [...prev, newSource]);
      setActiveSource(newSource);
      
      logger.info('video', 'Added video source:', { 
        id: newSource.id,
        type: newSource.type,
        name: newSource.name,
        trackId: stream.getVideoTracks()[0].id,
        settings: newSource.settings
      });

      return newSource;

    } catch (err) {
      logger.error('video', 'Failed to add video source:', err);
      throw err;
    }
  };

  // Remove video source
  const removeVideoSource = (sourceId: string) => {
    setVideoSources(prev => {
      const source = prev.find(s => s.id === sourceId);
      if (source?.stream) {
        source.stream.getTracks().forEach(track => track.stop());
      }
      return prev.filter(s => s.id !== sourceId);
    });
    logger.info('video', 'Removed video source', { sourceId });
  };

  // Toggle video source
  const toggleVideoSource = (sourceId: string) => {
    setVideoSources(prev => prev.map(source => {
      if (source.id === sourceId) {
        if (source.stream) {
          source.stream.getVideoTracks().forEach(track => {
            track.enabled = !source.enabled;
          });
        }
        return { ...source, enabled: !source.enabled };
      }
      return source;
    }));
  };

  // Set active video source
  const setActiveVideoSource = (sourceId: string) => {
    const source = videoSources.find(s => s.id === sourceId);
    if (source) {
      setActiveSource(source);
      logger.info('video', 'Set active source', { sourceId });
    }
  };

  return {
    videoSources,
    availableDevices,
    isSelectingSource,
    setIsSelectingSource,
    getVideoDevices,
    addVideoSource,
    removeVideoSource,
    toggleVideoSource,
    activeSource,
    setActiveVideoSource
  };
}; 