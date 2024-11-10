import { useState, useEffect } from 'react';
import { logger } from '../utils/logger';
import { RTMPConnection, type RTMPConfig, type RTMPStats } from './rtmpServer';
import { ffmpegService, type FFmpegConfig } from '../services/ffmpegService';
import { useSettingsManager } from '../settings/settingsManager';

// Add Twitch ingest server list
const TWITCH_INGEST_SERVERS = {
  'US East': 'rtmp://live-jfk.twitch.tv/app',
  'US West': 'rtmp://live-sjc.twitch.tv/app',
  'US Central': 'rtmp://live-dfw.twitch.tv/app',
  'EU West': 'rtmp://live-cdg.twitch.tv/app',
  'EU Central': 'rtmp://live-fra.twitch.tv/app',
  'Asia Pacific': 'rtmp://live-tyo.twitch.tv/app'
};

export type StreamingState = {
  isStreaming: boolean;
  duration: number;
  bitrate: number;
  platform: 'twitch';
  includeAudio: boolean;
  health: StreamHealth;
  viewers: number;
  rtmpStats: RTMPStats | null;
  selectedServer: keyof typeof TWITCH_INGEST_SERVERS;
};

export type StreamHealth = {
  status: 'excellent' | 'good' | 'poor';
  fps: number;
  bitrate: number;
  droppedFrames: number;
};

export type StreamSettings = {
  resolution: '720p' | '1080p';
  fps: 30 | 60;
  bitrate: number;
  keyframeInterval: number;
};

export const useStreamManager = (previewStream: MediaStream | null, twitchToken?: string) => {
  const [streamingState, setStreamingState] = useState<StreamingState>({
    isStreaming: false,
    duration: 0,
    bitrate: 0,
    platform: 'twitch',
    includeAudio: true,
    health: {
      status: 'good',
      fps: 0,
      bitrate: 0,
      droppedFrames: 0
    },
    viewers: 0,
    rtmpStats: null,
    selectedServer: 'US East' // Default server
  });

  const [rtmpConnection, setRtmpConnection] = useState<RTMPConnection | null>(null);
  const [streamKey, setStreamKey] = useState<string>('');
  const [currentStream, setCurrentStream] = useState<MediaStream | null>(null);

  const { getSettings } = useSettingsManager();
  const settings = getSettings();

  // Initialize RTMP connection
  const initializeRTMP = async (streamKey: string) => {
    const config: RTMPConfig = {
      url: TWITCH_INGEST_SERVERS[streamingState.selectedServer],
      key: streamKey,
      port: 1935,
      secure: false
    };

    const connection = new RTMPConnection(config);
    await connection.connect();
    setRtmpConnection(connection);
    logger.info('system', 'RTMP connection initialized', { 
      server: streamingState.selectedServer 
    });
  };

  // Get Twitch stream key
  const getTwitchStreamKey = async () => {
    try {
      const response = await fetch('https://api.twitch.tv/helix/streams/key', {
        headers: {
          'Authorization': `Bearer ${twitchToken}`,
          'Client-Id': import.meta.env.VITE_TWITCH_CLIENT_ID
        }
      });

      if (!response.ok) throw new Error('Failed to get stream key');

      const data = await response.json();
      setStreamKey(data.data[0].stream_key);
      logger.info('system', 'Retrieved Twitch stream key');
      return data.data[0].stream_key;
    } catch (err) {
      logger.error('system', 'Failed to get Twitch stream key:', err);
      throw err;
    }
  };

  // Add retry logic for RTMP connection
  const connectWithRetry = async (maxRetries = 3, retryDelay = 2000) => {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await startStreaming();
        logger.info('streaming', 'Successfully connected to RTMP server');
        return true;
      } catch (err) {
        if (attempt === maxRetries) {
          logger.error('streaming', 'Failed to connect after max retries:', err);
          throw err;
        }
        logger.warn('streaming', `Connection attempt ${attempt} failed, retrying in ${retryDelay}ms`);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      }
    }
    return false;
  };

  // Initialize streaming with FFmpeg encoding
  const startStreaming = async () => {
    try {
      // Test connection first
      const testConnection = await testRTMPConnection(TWITCH_INGEST_SERVERS[streamingState.selectedServer]);
      if (!testConnection) {
        throw new Error('Failed to connect to RTMP server');
      }

      if (!previewStream) {
        logger.error('stream', 'No preview stream available');
        return;
      }

      try {
        // Get stream key and initialize RTMP
        const key = streamKey || await getTwitchStreamKey();
        await initializeRTMP(key);

        let finalStream = previewStream;

        // Add system audio if enabled
        if (streamingState.includeAudio) {
          try {
            const audioStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: settings.audio.echoCancellation || false,
                noiseSuppression: settings.audio.noiseSuppression || false,
                autoGainControl: settings.audio.autoGainControl || false
              }
            });

            const audioTrack = audioStream.getAudioTracks()[0];
            const videoTrack = previewStream.getVideoTracks()[0];
            finalStream = new MediaStream([videoTrack, audioTrack]);
            
            logger.info('stream', 'Added system audio to stream');
          } catch (err) {
            logger.error('stream', 'Failed to get system audio:', err);
          }
        }

        // Configure FFmpeg based on settings
        const ffmpegConfig: FFmpegConfig = {
          inputFormat: 'webm',
          outputFormat: 'flv', // Twitch requires FLV
          videoBitrate: `${settings.stream.bitrate}k`,
          audioBitrate: `${settings.audio.quality === 'high' ? '256' : 
                         settings.audio.quality === 'medium' ? '192' : '128'}k`,
          frameRate: Number(settings.stream.frameRate),
          resolution: settings.stream.resolution === '4k' ? '3840x2160' :
                     settings.stream.resolution === '1440p' ? '2560x1440' :
                     settings.stream.resolution === '1080p' ? '1920x1080' : '1280x720',
          audioCodec: 'aac', // Twitch requires AAC
          videoCodec: 'h264', // Twitch requires H.264
          // Additional settings from stream settings
          keyframeInterval: 2, // Twitch recommends 2 seconds
          preset: settings.stream.quality === 'high' ? 'slow' : 
                  settings.stream.quality === 'medium' ? 'medium' : 'fast',
          profile: 'main',
          tune: 'zerolatency'
        };

        logger.info('stream', 'Starting stream with settings:', {
          resolution: settings.stream.resolution,
          frameRate: settings.stream.frameRate,
          bitrate: settings.stream.bitrate,
          quality: settings.stream.quality
        });

        // Start MediaRecorder to get stream data
        const mediaRecorder = new MediaRecorder(finalStream, {
          mimeType: 'video/webm;codecs=vp8,opus',
          videoBitsPerSecond: Number(settings.stream.bitrate) * 1000
        });

        let streamBuffer: Blob[] = [];
        
        mediaRecorder.ondataavailable = async (event) => {
          if (event.data.size > 0) {
            streamBuffer.push(event.data);
            
            // Process and send data every second
            if (streamBuffer.length >= 1) {
              const chunk = new Blob(streamBuffer, { type: 'video/webm' });
              streamBuffer = [];

              try {
                // Encode chunk with FFmpeg using settings
                const encodedChunk = await ffmpegService.encodeStream(chunk, ffmpegConfig);
                
                // Send to RTMP server
                if (rtmpConnection) {
                  await rtmpConnection.sendStreamData(await encodedChunk.arrayBuffer());
                }
              } catch (err) {
                logger.error('encoder', 'Failed to encode stream chunk:', err);
              }
            }
          }
        };

        mediaRecorder.start(1000); // Capture every second
        setCurrentStream(finalStream);

        // Start monitoring stream health
        startStreamMonitoring();

        setStreamingState(prev => ({
          ...prev,
          isStreaming: true,
          duration: 0,
          bitrate: Number(settings.stream.bitrate)
        }));

        logger.info('stream', 'Started streaming with FFmpeg encoding');

      } catch (err) {
        logger.error('stream', 'Failed to start streaming:', err);
        cleanup();
        throw err;
      }
    } catch (err) {
      logger.error('streaming', 'Failed to start streaming:', err);
      throw new Error('Failed to connect to streaming server. Please check your connection and try again.');
    }
  };

  // Stop streaming
  const stopStreaming = async () => {
    try {
      cleanup();
      setStreamingState(prev => ({
        ...prev,
        isStreaming: false
      }));
      logger.info('system', 'Stopped streaming');
    } catch (err) {
      logger.error('system', 'Failed to stop streaming:', err);
    }
  };

  // Start stream monitoring
  const startStreamMonitoring = () => {
    const interval = setInterval(() => {
      if (rtmpConnection) {
        const stats = rtmpConnection.getStats();
        setStreamingState(prev => ({
          ...prev,
          rtmpStats: stats,
          health: {
            ...prev.health,
            bitrate: stats.currentBitrate,
            status: stats.connectionStatus === 'connected' ? 'good' : 'poor'
          }
        }));
      }
    }, 1000);

    return () => clearInterval(interval);
  };

  // Enhanced cleanup
  const cleanup = () => {
    if (currentStream) {
      currentStream.getTracks().forEach(track => track.stop());
      setCurrentStream(null);
    }
    if (rtmpConnection) {
      rtmpConnection.disconnect();
      setRtmpConnection(null);
    }
    ffmpegService.cleanup().catch(err => {
      logger.error('encoder', 'Failed to cleanup FFmpeg:', err);
    });
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, []);

  // Select ingest server
  const selectIngestServer = (server: keyof typeof TWITCH_INGEST_SERVERS) => {
    setStreamingState(prev => ({
      ...prev,
      selectedServer: server
    }));
    logger.info('system', 'Selected ingest server', { server });
  };

  // Test server connection
  const testServerConnection = async (server: keyof typeof TWITCH_INGEST_SERVERS) => {
    try {
      const startTime = Date.now();
      const response = await fetch(TWITCH_INGEST_SERVERS[server].replace('rtmp://', 'https://'), {
        method: 'HEAD'
      });
      const latency = Date.now() - startTime;

      return {
        server,
        latency,
        available: response.ok
      };
    } catch (err) {
      logger.error('system', 'Failed to test server connection:', err);
      return {
        server,
        latency: 0,
        available: false
      };
    }
  };

  // Find best server
  const findBestServer = async () => {
    const results = await Promise.all(
      Object.keys(TWITCH_INGEST_SERVERS).map(server => 
        testServerConnection(server as keyof typeof TWITCH_INGEST_SERVERS)
      )
    );

    const bestServer = results
      .filter(result => result.available)
      .sort((a, b) => a.latency - b.latency)[0];

    if (bestServer) {
      selectIngestServer(bestServer.server as keyof typeof TWITCH_INGEST_SERVERS);
    }
  };

  return {
    streamingState,
    startStreaming,
    stopStreaming,
    toggleAudioStreaming: (include: boolean) => {
      setStreamingState(prev => ({
        ...prev,
        includeAudio: include
      }));
    },
    selectIngestServer,
    findBestServer,
    availableServers: TWITCH_INGEST_SERVERS
  };
}; 