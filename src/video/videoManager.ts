import { useState } from 'react';
import { logger } from '../utils/logger';

export type VideoSource = {
  id: string;
  name: string;
  type: 'screen' | 'window';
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
  const addVideoSource = async (type: VideoSource['type']) => {
    try {
      let stream: MediaStream | undefined;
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
              },
              audio: false
            });

            const settings = stream.getVideoTracks()[0].getSettings();
            name = settings.displaySurface === 'window' ? 'Window Capture' : 'Application Capture';
            
            logger.info('video', 'Window capture settings:', settings);
          } catch (err) {
            logger.error('video', 'Error accessing window capture:', err);
            throw new Error('Could not access window capture');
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
              },
              audio: false
            });
            name = 'Screen Capture';
          } catch (err) {
            logger.error('video', 'Error accessing screen:', err);
            throw new Error('Could not access screen');
          }
          break;
      }

      if (!stream) {
        throw new Error('Failed to create video stream');
      }

      stream.getVideoTracks().forEach(track => {
        track.onended = () => {
          logger.info('video', 'Video track ended:', { type, name });
          const sourceToRemove = videoSources.find(s => s.stream === stream);
          if (sourceToRemove) {
            removeVideoSource(sourceToRemove.id);
          }
        };
      });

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
      logger.info('video', 'Added video source', { 
        type, 
        name,
        settings: newSource.settings 
      });
      
      return newSource;
    } catch (err) {
      logger.error('video', 'Error adding video source:', err);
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