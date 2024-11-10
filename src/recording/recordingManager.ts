import { useState, useEffect, useCallback } from 'react';
import { logger } from '../utils/logger';
import { useSettingsManager } from '../settings/settingsManager';
import { useHardwareAcceleration } from '../system/hardwareAcceleration';

export type RecordingState = {
  isRecording: boolean;
  isPaused: boolean;
  duration: number;
  fileSize: number;
  includeAudio: boolean;
  formattedDuration?: string;
};

export const useRecordingManager = (previewStream: MediaStream | null) => {
  const { getSettings } = useSettingsManager();
  const settings = getSettings();
  
  // Add hardware acceleration hook with CPU usage monitoring
  const {
    gpuInfo,
    isHardwareEncodingEnabled,
    optimizeEncoderSettings,
    cpuInfo,
    threadAllocation,
    getEncoderMetrics
  } = useHardwareAcceleration(0); // We'll update CPU usage later

  const [recordingState, setRecordingState] = useState<RecordingState>({
    isRecording: false,
    isPaused: false,
    duration: 0,
    fileSize: 0,
    includeAudio: true
  });

  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [recordedChunks, setRecordedChunks] = useState<Blob[]>([]);
  const [systemAudioStream, setSystemAudioStream] = useState<MediaStream | null>(null);

  // Add new state for encoder metrics
  const [encoderMetrics, setEncoderMetrics] = useState(getEncoderMetrics());

  // Cleanup effect
  useEffect(() => {
    return () => {
      clearRecordingCache();
    };
  }, []);

  // Timer effect
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;

    if (recordingState.isRecording && !recordingState.isPaused) {
      interval = setInterval(() => {
        setRecordingState(prev => ({
          ...prev,
          duration: prev.duration + 1,
          fileSize: Number((recordedChunks.reduce((size, chunk) => size + chunk.size, 0) / (1024 * 1024)).toFixed(2))
        }));
      }, 1000);

      logger.info('recording', 'Started recording timer');
    }

    return () => {
      if (interval) {
        clearInterval(interval);
        logger.debug('recording', 'Cleared recording timer');
      }
    };
  }, [recordingState.isRecording, recordingState.isPaused, recordedChunks]);

  // Helper functions
  const formatDuration = (seconds: number): string => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const clearRecordingCache = useCallback(() => {
    setRecordedChunks([]);
    if (systemAudioStream) {
      systemAudioStream.getTracks().forEach(track => track.stop());
      setSystemAudioStream(null);
    }
    logger.info('recording', 'Cleared recording cache');
  }, [systemAudioStream]);

  // Toggle audio recording
  const toggleAudioRecording = (include: boolean) => {
    setRecordingState(prev => ({
      ...prev,
      includeAudio: include
    }));
    logger.info('recording', `Audio recording ${include ? 'enabled' : 'disabled'}`);
  };

  // Get system audio stream
  const getSystemAudioStream = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      setSystemAudioStream(stream);
      return stream;
    } catch (err) {
      logger.error('recording', 'Failed to get audio:', err);
      return null;
    }
  };

  // Stop recording and show save prompt
  const stopRecording = async () => {
    if (!mediaRecorder || mediaRecorder.state === 'inactive') {
      logger.warn('recording', 'No active recording to stop');
      return;
    }

    try {
      return new Promise<void>((resolve) => {
        const currentRecorder = mediaRecorder;
        currentRecorder.onstop = async () => {
          logger.info('recording', 'Recording stopped');
          await showSavePrompt();
          resolve();
        };
        
        // Stop recording
        currentRecorder.stop();
        setRecordingState(prev => ({
          ...prev,
          isRecording: false,
          isPaused: false
        }));
      });
    } catch (err) {
      logger.error('recording', 'Error stopping recording:', err);
      throw err;
    }
  };

  // Show save prompt
  const showSavePrompt = async () => {
    if (recordedChunks.length === 0) return;

    try {
      const blob = new Blob(recordedChunks, {
        type: mediaRecorder?.mimeType || 'video/webm'
      });

      // Create file input for save dialog
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.webm';
      
      // Generate default filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const defaultFileName = `recording_${timestamp}.webm`;
      
      // Create save dialog
      const dialogOverlay = document.createElement('div');
      dialogOverlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.75);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 9999;
      `;

      const dialog = document.createElement('div');
      dialog.style.cssText = `
        background: #12122A;
        padding: 24px;
        border-radius: 12px;
        width: 400px;
        color: white;
        font-family: system-ui, -apple-system, sans-serif;
      `;

      dialog.innerHTML = `
        <h3 style="margin: 0 0 16px; font-size: 18px;">Save Recording</h3>
        <div style="margin-bottom: 20px;">
          <label style="display: block; margin-bottom: 8px;">File Name:</label>
          <input type="text" id="fileName" value="${defaultFileName}" style="
            width: 100%;
            padding: 8px 12px;
            border-radius: 6px;
            background: #1E1E3F;
            border: 1px solid #4F46E5;
            color: white;
            font-size: 14px;
          ">
        </div>
        <div style="display: flex; justify-content: flex-end; gap: 8px;">
          <button id="cancelBtn" style="
            padding: 8px 16px;
            border-radius: 6px;
            background: #374151;
            border: none;
            color: white;
            cursor: pointer;
            font-size: 14px;
          ">Cancel</button>
          <button id="saveBtn" style="
            padding: 8px 16px;
            border-radius: 6px;
            background: #4F46E5;
            border: none;
            color: white;
            cursor: pointer;
            font-size: 14px;
          ">Save</button>
        </div>
      `;

      document.body.appendChild(dialogOverlay);
      dialogOverlay.appendChild(dialog);

      // Handle dialog actions
      return new Promise<void>((resolve) => {
        const handleSave = () => {
          const fileNameInput = dialog.querySelector('#fileName') as HTMLInputElement;
          const fileName = fileNameInput?.value || defaultFileName;

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);

          setRecordedChunks([]);
          document.body.removeChild(dialogOverlay);
          logger.info('recording', 'Recording saved', { fileName });
          resolve();
        };

        const handleCancel = () => {
          setRecordedChunks([]);
          document.body.removeChild(dialogOverlay);
          logger.info('recording', 'Recording discarded');
          resolve();
        };

        dialog.querySelector('#saveBtn')?.addEventListener('click', handleSave);
        dialog.querySelector('#cancelBtn')?.addEventListener('click', handleCancel);
      });
    } catch (err) {
      logger.error('recording', 'Failed to save recording:', err);
    }
  };

  // Initialize recording with preview stream
  const startRecording = async () => {
    if (!previewStream) {
      logger.error('recording', 'No preview stream available');
      return;
    }

    try {
      clearRecordingCache();

      const videoTracks = previewStream.getVideoTracks();
      if (videoTracks.length === 0) {
        throw new Error('No video track found in preview stream');
      }

      // Get the original video track settings
      const videoSettings = videoTracks[0].getSettings();
      
      // Create a canvas for high-quality rendering
      const canvas = document.createElement('canvas');
      canvas.width = videoSettings.width || 1920;
      canvas.height = videoSettings.height || 1080;
      
      const ctx = canvas.getContext('2d', {
        alpha: false,
        antialias: true,
        desynchronized: false,
        willReadFrequently: false
      }) as CanvasRenderingContext2D;

      if (!ctx) {
        throw new Error('Failed to get canvas context');
      }

      // Enable high-quality rendering
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Create a video element for the source stream
      const videoElement = document.createElement('video');
      videoElement.srcObject = new MediaStream([videoTracks[0]]);
      videoElement.muted = true;
      await videoElement.play();

      // Determine if we should use hardware acceleration
      const useHardwareEncoding = isHardwareEncodingEnabled && gpuInfo.isSupported;
      
      logger.info('recording', 'Encoder configuration:', {
        useHardwareEncoding,
        encoderType: gpuInfo.encoderType,
        gpuName: gpuInfo.name,
        cpuThreads: cpuInfo.threads
      });

      // Create a high-quality stream from the canvas
      const highQualityStream = canvas.captureStream(
        Number(settings.recording.quality === 'high' ? 60 : 30)
      );

      // Add the audio track if enabled
      if (recordingState.includeAudio) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ 
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              sampleRate: 48000,
              sampleSize: 24
            }
          });
          
          if (audioStream && audioStream.getAudioTracks().length > 0) {
            const audioTrack = audioStream.getAudioTracks()[0];
            highQualityStream.addTrack(audioTrack);
            setSystemAudioStream(audioStream);
          }
        } catch (err) {
          logger.warn('recording', 'Failed to get audio, continuing with video only:', err);
        }
      }

      // Set up the render loop for high-quality frame capture
      let animationFrame: number;
      const renderFrame = () => {
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
        animationFrame = requestAnimationFrame(renderFrame);
      };
      renderFrame();

      // Configure encoder based on hardware capabilities
      const format = settings.recording.format;
      let mimeType: string;
      let fileExtension: string;

      if (useHardwareEncoding) {
        // Use hardware-specific codecs if available
        switch (gpuInfo.encoderType) {
          case 'NVENC':
            mimeType = 'video/mp4;codecs=h264,aac';
            fileExtension = 'mp4';
            break;
          case 'QuickSync':
            mimeType = 'video/mp4;codecs=h264,aac';
            fileExtension = 'mp4';
            break;
          case 'AMF':
            mimeType = 'video/mp4;codecs=h264,aac';
            fileExtension = 'mp4';
            break;
          default:
            mimeType = 'video/webm;codecs=vp9,opus';
            fileExtension = 'webm';
        }
      } else {
        // Software encoding fallback
        switch (format) {
          case 'mp4':
            mimeType = 'video/mp4;codecs=h264,aac';
            fileExtension = 'mp4';
            break;
          case 'mp4-hevc':
            mimeType = 'video/mp4;codecs=hevc,aac';
            fileExtension = 'mp4';
            break;
          default:
            mimeType = 'video/webm;codecs=vp9,opus';
            fileExtension = 'webm';
        }
      }

      // Optimize encoder settings based on hardware
      const videoBitsPerSecond = useHardwareEncoding
        ? 20000000  // 20 Mbps for hardware encoding
        : settings.recording.quality === 'high'
          ? 12000000  // 12 Mbps for high quality software
          : 8000000;  // 8 Mbps for standard quality software

      if (!MediaRecorder.isTypeSupported(mimeType)) {
        logger.warn('recording', `MIME type ${mimeType} not supported, falling back to WebM`);
        mimeType = 'video/webm;codecs=vp9,opus';
        fileExtension = 'webm';
      }

      // Configure MediaRecorder with hardware-aware settings
      const options = {
        mimeType,
        videoBitsPerSecond
      };

      const recorder = new MediaRecorder(highQualityStream, options);

      // Monitor encoder performance
      const monitorInterval = setInterval(() => {
        const metrics = getEncoderMetrics();
        setEncoderMetrics(metrics);
        
        // Log performance metrics
        logger.debug('recording', 'Encoder metrics:', metrics);
      }, 1000);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          setRecordedChunks(prev => [...prev, event.data]);
        }
      };

      recorder.onerror = (event: Event) => {
        const error = event as ErrorEvent;
        logger.error('recording', 'MediaRecorder error:', error.message || 'Unknown error');
        clearInterval(monitorInterval);
        stopRecording();
      };

      recorder.onstop = async () => {
        logger.info('recording', 'Recording stopped, showing save prompt');
        clearInterval(monitorInterval);
        cancelAnimationFrame(animationFrame);
        highQualityStream.getTracks().forEach(track => track.stop());
        await showSavePrompt();
      };

      setMediaRecorder(recorder);
      setRecordingState(prev => ({
        ...prev,
        isRecording: true,
        isPaused: false,
        duration: 0,
        fileSize: 0
      }));

      recorder.start(1000);
      logger.info('recording', 'Started recording with configuration:', {
        useHardwareEncoding,
        encoder: useHardwareEncoding ? gpuInfo.encoderType : 'Software',
        mimeType,
        bitrate: videoBitsPerSecond,
        threadAllocation
      });

    } catch (err) {
      logger.error('recording', 'Failed to start recording:', err);
      clearRecordingCache();
      throw err;
    }
  };

  // Pause recording
  const pauseRecording = () => {
    if (!mediaRecorder || mediaRecorder.state !== 'recording') return;
    mediaRecorder.pause();
    setRecordingState(prev => ({
      ...prev,
      isPaused: true
    }));
  };

  // Resume recording
  const resumeRecording = () => {
    if (!mediaRecorder || mediaRecorder.state !== 'paused') return;
    mediaRecorder.resume();
    setRecordingState(prev => ({
      ...prev,
      isPaused: false
    }));
  };

  return {
    recordingState: {
      ...recordingState,
      formattedDuration: formatDuration(recordingState.duration)
    },
    encoderMetrics,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    toggleAudioRecording,
    isHardwareEncodingEnabled
  };
}; 