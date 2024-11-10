import { useState, useEffect, useCallback } from 'react';
import { logger } from '../utils/logger';

// Types
export type AudioDeviceType = 'input' | 'output';

export type AudioDevice = {
  id: string;
  label: string;
  type: AudioDeviceType;
  deviceId: string;
  kind: 'audioinput' | 'audiooutput';
};

export type AudioSource = {
  id: string;
  name: string;
  type: 'device' | 'application';
  deviceId: string;
  volume: number;
  peakLevel: number;
  rmsLevel: number;
  muted: boolean;
  enabled: boolean;
  stream?: MediaStream;
  audioContext?: AudioContext;
  sourceNode?: MediaStreamAudioSourceNode;
  gainNode?: GainNode;
  analyserNode?: AnalyserNode;
  monitorNode?: MediaStreamAudioDestinationNode;
  monitoringInterval?: number;
};

export type AudioChannel = {
  id: string;
  name: string;
  type: AudioDeviceType;
  volume: number;
  peakLevel: number;
  muted: boolean;
  sources: AudioSource[];
};

// Move updateAudioMeter outside the hook and export it separately
export const updateAudioMeter = (peakLevel: number, rmsLevel: number) => {
  // Convert to dB scale
  const dbPeak = 20 * Math.log10(peakLevel || 0.00001);
  const dbRMS = 20 * Math.log10(rmsLevel || 0.00001);

  // Map to meter segments (-60dB to 0dB range)
  const greenWidth = Math.min(Math.max((dbRMS + 60) / 35 * 60, 0), 60); // -60dB to -25dB
  const yellowWidth = Math.min(Math.max((dbRMS + 25) / 15 * 20, 0), 20); // -25dB to -10dB
  const redWidth = Math.min(Math.max((dbRMS + 10) / 10 * 20, 0), 20); // -10dB to 0dB

  return {
    green: `${greenWidth}%`,
    yellow: `${yellowWidth}%`,
    red: `${redWidth}%`
  };
};

// Create the hook
export function useAudioManager() {
  // All state declarations first
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([]);
  const [audioChannels, setAudioChannels] = useState<AudioChannel[]>([]);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [monitoringDevice, setMonitoringDevice] = useState<string | null>(null);
  const [isSelectingDevice, setIsSelectingDevice] = useState(false);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);

  // Initialize audio context
  const [audioContext] = useState(() => new (window.AudioContext || (window as any).webkitAudioContext)());

  // Enumerate audio devices
  const enumerateDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioDevs = devices
        .filter(device => device.kind === 'audioinput' || device.kind === 'audiooutput')
        .map(device => ({
          id: `device-${device.deviceId}`,
          label: device.label || `Audio Device ${device.deviceId}`,
          type: device.kind === 'audioinput' ? 'input' as AudioDeviceType : 'output' as AudioDeviceType,
          deviceId: device.deviceId,
          kind: device.kind as 'audioinput' | 'audiooutput'
        }));

      setAudioDevices(audioDevs);
      logger.info('audio', 'Enumerated audio devices:', { count: audioDevs.length });
    } catch (err) {
      logger.error('audio', 'Failed to enumerate audio devices:', err);
    }
  }, []);

  // Initialize audio monitoring
  const initializeAudioMonitoring = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setIsMonitoring(true);
      logger.info('audio', 'Audio monitoring initialized');
      return stream;
    } catch (err) {
      logger.error('audio', 'Failed to initialize audio monitoring:', err);
      return null;
    }
  }, []);

  // Create audio source
  const createAudioSource = async (
    deviceId: string,
    type: 'device' | 'application'
  ): Promise<AudioSource | null> => {
    try {
      let stream: MediaStream;

      // Create a new audio context for each source
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // Resume the audio context
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }

      if (type === 'device') {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { exact: deviceId },
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          }
        });
      } else {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: 1,
            height: 1
          },
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          }
        });

        // Stop video track as we only need audio
        stream.getVideoTracks().forEach(track => track.stop());
      }

      // Create audio nodes after ensuring context is running
      const sourceNode = audioContext.createMediaStreamSource(stream);
      const gainNode = audioContext.createGain();
      const analyserNode = audioContext.createAnalyser();
      const monitorNode = audioContext.createMediaStreamDestination();

      // Configure analyzer
      analyserNode.fftSize = 2048;
      analyserNode.smoothingTimeConstant = 0.8;
      analyserNode.minDecibels = -90;
      analyserNode.maxDecibels = -10;

      // Connect nodes
      sourceNode.connect(gainNode);
      gainNode.connect(analyserNode);
      gainNode.connect(monitorNode);

      const device = audioDevices.find(d => d.deviceId === deviceId);
      const newSource: AudioSource = {
        id: `source-${Date.now()}`,
        name: device?.label || 'System Audio',
        type,
        deviceId,
        volume: 100,
        peakLevel: 0,
        rmsLevel: 0,
        muted: false,
        enabled: true,
        stream,
        audioContext,
        sourceNode,
        gainNode,
        analyserNode,
        monitorNode
      };

      // Add track ended handler
      stream.getAudioTracks().forEach(track => {
        track.onended = () => {
          logger.info('audio', 'Audio track ended:', { type, deviceId });
          cleanupSource(newSource);
          // Remove the source from any channel that has it
          setAudioChannels(prev => prev.map(channel => ({
            ...channel,
            sources: channel.sources.filter(s => s.id !== newSource.id)
          })));
        };
      });

      // Start monitoring this source
      startMonitoringSource(newSource);

      return newSource;
    } catch (err) {
      logger.error('audio', 'Failed to create audio source:', err);
      return null;
    }
  };

  // Add audio source to channel
  const addAudioSource = async (channelId: string, deviceId: string) => {
    try {
      const type = deviceId === 'desktop' ? 'application' : 'device';
      const source = await createAudioSource(deviceId, type);
      
      if (!source) {
        throw new Error('Failed to create audio source');
      }

      setAudioChannels(prev => prev.map(channel => {
        if (channel.id === channelId) {
          return {
            ...channel,
            sources: [...channel.sources, source]
          };
        }
        return channel;
      }));

      logger.info('audio', 'Added audio source:', { channelId, sourceId: source.id });
    } catch (err) {
      logger.error('audio', 'Failed to add audio source:', err);
      throw err;
    }
  };

  // Update audio levels
  const updateAudioLevels = useCallback(() => {
    setAudioChannels(prev => prev.map(channel => {
      const updatedSources = channel.sources.map(source => {
        if (source.analyserNode && source.enabled && !source.muted) {
          const dataArray = new Uint8Array(source.analyserNode.frequencyBinCount);
          source.analyserNode.getByteTimeDomainData(dataArray);

          // Calculate levels
          let sum = 0;
          let peak = 0;
          dataArray.forEach(value => {
            const amplitude = (value - 128) / 128;
            sum += amplitude * amplitude;
            peak = Math.max(peak, Math.abs(amplitude));
          });

          const rms = Math.sqrt(sum / dataArray.length);
          return {
            ...source,
            peakLevel: peak,
            rmsLevel: rms
          };
        }
        return source;
      });

      // Calculate channel peak level
      const peakLevel = Math.max(...updatedSources.map(s => s.peakLevel));
      return {
        ...channel,
        sources: updatedSources,
        peakLevel
      };
    }));
  }, []);

  // Start audio monitoring
  useEffect(() => {
    if (isMonitoring) {
      const interval = setInterval(updateAudioLevels, 50); // Update every 50ms
      return () => clearInterval(interval);
    }
  }, [isMonitoring, updateAudioLevels]);

  // Initialize devices
  useEffect(() => {
    enumerateDevices();
    const handleDeviceChange = () => {
      enumerateDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [enumerateDevices]);

  // Audio control functions
  const updateVolume = (channelId: string, sourceId: string, volume: number) => {
    try {
      setAudioChannels(prev => prev.map(channel => {
        if (channel.id === channelId) {
          return {
            ...channel,
            sources: channel.sources.map(source => {
              if (source.id === sourceId) {
                // Update the gain node value (convert percentage to gain)
                if (source.gainNode) {
                  const gainValue = volume / 100; // Convert percentage to 0-1 range
                  source.gainNode.gain.setValueAtTime(gainValue, source.audioContext?.currentTime || 0);
                  logger.info('audio', 'Updated source volume:', {
                    channelId,
                    sourceId,
                    volume,
                    gainValue
                  });
                }
                return { ...source, volume };
              }
              return source;
            })
          };
        }
        return channel;
      }));
    } catch (err) {
      logger.error('audio', 'Failed to update volume:', {
        error: err,
        channelId,
        sourceId,
        volume
      });
    }
  };

  const toggleMute = (channelId: string, sourceId: string) => {
    try {
      setAudioChannels(prev => prev.map(channel => {
        if (channel.id === channelId) {
          return {
            ...channel,
            sources: channel.sources.map(source => {
              if (source.id === sourceId) {
                const newMutedState = !source.muted;
                if (source.gainNode && source.audioContext) {
                  const gainValue = newMutedState ? 0 : source.volume / 100;
                  source.gainNode.gain.setValueAtTime(gainValue, source.audioContext.currentTime);
                }
                logger.info('audio', `${newMutedState ? 'Muted' : 'Unmuted'} audio source:`, {
                  channelId,
                  sourceId
                });
                return { ...source, muted: newMutedState };
              }
              return source;
            })
          };
        }
        return channel;
      }));
    } catch (err) {
      logger.error('audio', 'Failed to toggle mute:', {
        error: err,
        channelId,
        sourceId
      });
    }
  };

  // Add the missing functions before the return statement
  const addAudioChannel = (name: string, type: AudioDeviceType): string => {
    const newChannel: AudioChannel = {
      id: `channel-${Date.now()}`,
      name,
      type,
      volume: 100,
      peakLevel: 0,
      muted: false,
      sources: []
    };

    setAudioChannels(prev => [...prev, newChannel]);
    logger.info('audio', 'Added new audio channel:', { name, type });
    return newChannel.id;
  };

  const removeAudioChannel = (channelId: string) => {
    setAudioChannels(prev => {
      const channel = prev.find(ch => ch.id === channelId);
      if (channel) {
        // Clean up all sources in the channel
        channel.sources.forEach(source => {
          if (source.stream) {
            source.stream.getTracks().forEach(track => track.stop());
          }
          if (source.audioContext && source.audioContext.state !== 'closed') {
            source.audioContext.close();
          }
        });
      }
      return prev.filter(ch => ch.id !== channelId);
    });
    logger.info('audio', 'Removed audio channel:', { channelId });
  };

  // Add function to start monitoring a source
  const startMonitoringSource = (source: AudioSource) => {
    if (!source.analyserNode) return;

    const dataArray = new Uint8Array(source.analyserNode.frequencyBinCount);
    const updateLevels = () => {
      if (!source.enabled || source.muted) {
        source.peakLevel = 0;
        source.rmsLevel = 0;
        return;
      }

      source.analyserNode!.getByteFrequencyData(dataArray);
      
      let sum = 0;
      let peak = 0;
      
      for (let i = 0; i < dataArray.length; i++) {
        const amplitude = dataArray[i] / 255.0; // Normalize to 0-1
        sum += amplitude * amplitude;
        peak = Math.max(peak, amplitude);
      }

      const rms = Math.sqrt(sum / dataArray.length);
      
      // Update source levels
      source.peakLevel = peak;
      source.rmsLevel = rms;

      // Update audio channels containing this source
      setAudioChannels(prev => prev.map(channel => {
        if (channel.sources.some(s => s.id === source.id)) {
          const channelPeak = Math.max(...channel.sources.map(s => s.peakLevel));
          return {
            ...channel,
            peakLevel: channelPeak
          };
        }
        return channel;
      }));
    };

    // Update levels every 50ms
    const intervalId = setInterval(updateLevels, 50);

    // Store the interval ID for cleanup
    source.monitoringInterval = intervalId;
  };

  // Add cleanup for monitoring when removing a source
  const cleanupSource = (source: AudioSource) => {
    try {
      if (source.monitoringInterval) {
        clearInterval(source.monitoringInterval);
      }
      if (source.stream) {
        source.stream.getTracks().forEach(track => track.stop());
      }
      if (source.sourceNode) {
        source.sourceNode.disconnect();
      }
      if (source.gainNode) {
        source.gainNode.disconnect();
      }
      if (source.analyserNode) {
        source.analyserNode.disconnect();
      }
      if (source.audioContext && source.audioContext.state !== 'closed') {
        source.audioContext.close().catch(err => {
          logger.error('audio', 'Error closing audio context:', err);
        });
      }
    } catch (err) {
      logger.error('audio', 'Error cleaning up audio source:', err);
    }
  };

  // Update the removeAudioSource to use the cleanup function
  const removeAudioSource = (channelId: string, sourceId: string) => {
    setAudioChannels(prev => prev.map(channel => {
      if (channel.id === channelId) {
        const source = channel.sources.find(s => s.id === sourceId);
        if (source) {
          cleanupSource(source);
        }
        return {
          ...channel,
          sources: channel.sources.filter(s => s.id !== sourceId)
        };
      }
      return channel;
    }));
    logger.info('audio', 'Removed audio source:', { channelId, sourceId });
  };

  // Return all the necessary functions and state
  return {
    audioDevices,
    audioChannels,
    isMonitoring,
    isSelectingDevice,
    setIsSelectingDevice,
    selectedChannelId,
    setSelectedChannelId,
    addAudioSource,
    removeAudioSource,
    updateAudioVolume: updateVolume,
    toggleAudioSource: toggleMute,
    addAudioChannel,
    removeAudioChannel,
    startAddingAudioSource: (channelId: string) => {
      setSelectedChannelId(channelId);
      setIsSelectingDevice(true);
    }
  };
}
