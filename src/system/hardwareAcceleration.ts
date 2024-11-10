import { useState, useEffect } from 'react';

export type GPUInfo = {
  name: string;
  vendor: string;
  memory: number;  // in MB
  isSupported: boolean;
  encoderType: 'NVENC' | 'QuickSync' | 'AMF' | 'Software';
  capabilities: string[];
};

export type EncoderSettings = {
  preset: 'quality' | 'performance' | 'lowLatency';
  profile: 'high' | 'main' | 'baseline';
  level: '4.1' | '4.2' | '5.1' | '5.2';
  maxBitrate: number;
  bufferSize: number;
  rateControl: 'CBR' | 'VBR' | 'CQP';
};

export type StreamQuality = {
  resolution: string;
  fps: number;
  bitrateKbps: number;
  encoder: 'x264' | 'NVENC' | 'QuickSync';
  preset: string;
};

export type CPUInfo = {
  cores: number;
  threads: number;
  model: string;
  features: string[];
  isHyperThreadingEnabled: boolean;
};

export type ThreadAllocation = {
  encoding: number;
  decoding: number;
  preprocessing: number;
  available: number;
};

export const useHardwareAcceleration = (cpuUsage: number) => {
  const [gpuInfo, setGPUInfo] = useState<GPUInfo>({
    name: '',
    vendor: '',
    memory: 0,
    isSupported: false,
    encoderType: 'Software',
    capabilities: []
  });

  const [streamQuality, setStreamQuality] = useState<StreamQuality>({
    resolution: '1920x1080',
    fps: 60,
    bitrateKbps: 6000,
    encoder: 'x264',
    preset: 'veryfast'
  });

  const [encoderSettings, setEncoderSettings] = useState<EncoderSettings>({
    preset: 'quality',
    profile: 'high',
    level: '5.1',
    maxBitrate: 6000,
    bufferSize: 8000,
    rateControl: 'CBR'
  });

  const [isHardwareEncodingEnabled, setIsHardwareEncodingEnabled] = useState(false);

  const [cpuInfo, setCPUInfo] = useState<CPUInfo>({
    cores: 0,
    threads: 0,
    model: '',
    features: [],
    isHyperThreadingEnabled: false
  });

  const [threadAllocation, setThreadAllocation] = useState<ThreadAllocation>({
    encoding: 2,
    decoding: 2,
    preprocessing: 1,
    available: 1
  });

  // Detect GPU and capabilities
  useEffect(() => {
    const detectGPU = async () => {
      try {
        const canvas = document.createElement('canvas');
        const gl = canvas.getContext('webgl2');
        
        if (gl) {
          const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
          if (debugInfo) {
            const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
            const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);

            let encoderType: GPUInfo['encoderType'] = 'Software';
            const capabilities: string[] = [];

            if (vendor.toLowerCase().includes('nvidia')) {
              encoderType = 'NVENC';
              capabilities.push('H.264', 'HEVC', 'AV1');
            } else if (vendor.toLowerCase().includes('intel')) {
              encoderType = 'QuickSync';
              capabilities.push('H.264', 'HEVC');
            } else if (vendor.toLowerCase().includes('amd')) {
              encoderType = 'AMF';
              capabilities.push('H.264', 'HEVC');
            }

            setGPUInfo({
              name: renderer,
              vendor: vendor,
              memory: estimateGPUMemory(),
              isSupported: encoderType !== 'Software',
              encoderType,
              capabilities
            });

            // Auto-enable hardware encoding if supported
            setIsHardwareEncodingEnabled(encoderType !== 'Software');
            
            // Update stream quality with detected encoder
            if (encoderType !== 'Software') {
              setStreamQuality(prev => ({
                ...prev,
                encoder: encoderType as StreamQuality['encoder']
              }));
            }
          }
        }
      } catch (err) {
        console.error('Error detecting GPU:', err);
      }
    };

    detectGPU();
  }, []);

  // Detect CPU capabilities
  useEffect(() => {
    const detectCPU = () => {
      try {
        const logicalCores = navigator.hardwareConcurrency || 4;
        const physicalCores = Math.floor(logicalCores / 2); // Estimate physical cores
        const hasHyperThreading = logicalCores > physicalCores;

        // Detect CPU features using navigator.userAgent and other browser APIs
        const features: string[] = [];
        const userAgent = navigator.userAgent.toLowerCase();

        if (userAgent.includes('sse4')) features.push('SSE4');
        if (userAgent.includes('avx')) features.push('AVX');
        if (userAgent.includes('avx2')) features.push('AVX2');
        if (userAgent.includes('aes')) features.push('AES');

        setCPUInfo({
          cores: physicalCores,
          threads: logicalCores,
          model: detectCPUModel(),
          features,
          isHyperThreadingEnabled: hasHyperThreading
        });

        // Initial thread allocation
        optimizeThreadAllocation(logicalCores);
      } catch (err) {
        console.error('Error detecting CPU:', err);
      }
    };

    detectCPU();
  }, []);

  // Detect CPU model
  const detectCPUModel = (): string => {
    const userAgent = navigator.userAgent;
    if (userAgent.includes('Intel')) return 'Intel CPU';
    if (userAgent.includes('AMD')) return 'AMD CPU';
    return 'Generic CPU';
  };

  // Optimize thread allocation based on workload
  const optimizeThreadAllocation = (totalThreads: number) => {
    let newAllocation: ThreadAllocation;

    if (cpuUsage > 80) {
      // High CPU usage - prioritize encoding
      newAllocation = {
        encoding: Math.floor(totalThreads * 0.5),
        decoding: Math.floor(totalThreads * 0.3),
        preprocessing: Math.floor(totalThreads * 0.1),
        available: Math.floor(totalThreads * 0.1)
      };
    } else if (cpuUsage > 50) {
      // Medium CPU usage - balanced allocation
      newAllocation = {
        encoding: Math.floor(totalThreads * 0.4),
        decoding: Math.floor(totalThreads * 0.3),
        preprocessing: Math.floor(totalThreads * 0.2),
        available: Math.floor(totalThreads * 0.1)
      };
    } else {
      // Low CPU usage - reserve more threads for other tasks
      newAllocation = {
        encoding: Math.floor(totalThreads * 0.3),
        decoding: Math.floor(totalThreads * 0.3),
        preprocessing: Math.floor(totalThreads * 0.2),
        available: Math.floor(totalThreads * 0.2)
      };
    }

    setThreadAllocation(newAllocation);
  };

  // Monitor CPU usage and adjust thread allocation
  useEffect(() => {
    if (cpuInfo.threads > 0) {
      optimizeThreadAllocation(cpuInfo.threads);
    }
  }, [cpuUsage, cpuInfo.threads]);

  // Auto-switch to hardware encoding when CPU usage is high
  useEffect(() => {
    if (cpuUsage > 80 && gpuInfo.isSupported && !isHardwareEncodingEnabled) {
      setIsHardwareEncodingEnabled(true);
      setStreamQuality(prev => ({
        ...prev,
        encoder: gpuInfo.encoderType as StreamQuality['encoder']
      }));
    }
  }, [cpuUsage, gpuInfo.isSupported, gpuInfo.encoderType, isHardwareEncodingEnabled]);

  const estimateGPUMemory = (): number => {
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      if (!gl) return 0;
      
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (!debugInfo) return 0;

      const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL).toLowerCase();
      
      if (renderer.includes('rtx')) return 8192;
      if (renderer.includes('gtx')) return 6144;
      return 4096;
    } catch {
      return 0;
    }
  };

  // Enhanced encoder optimization with CPU awareness
  const optimizeEncoderSettings = (targetBitrate: number, targetFPS: number) => {
    if (!isHardwareEncodingEnabled || !gpuInfo.isSupported) {
      // CPU encoding optimization
      const newSettings: EncoderSettings = {
        ...encoderSettings,
        maxBitrate: targetBitrate,
        bufferSize: targetBitrate * 1.5,
      };

      // Adjust settings based on CPU capabilities
      if (cpuInfo.features.includes('AVX2')) {
        newSettings.preset = 'performance';
      } else if (cpuInfo.features.includes('AVX')) {
        newSettings.preset = targetFPS > 60 ? 'performance' : 'quality';
      } else {
        newSettings.preset = 'performance';
        targetFPS = Math.min(targetFPS, 60); // Limit FPS for older CPUs
      }

      setEncoderSettings(newSettings);
      setStreamQuality(prev => ({
        ...prev,
        fps: targetFPS,
        bitrateKbps: targetBitrate
      }));
    } else {
      // Existing GPU optimization code...
    }
  };

  // Worker pool management for CPU encoding
  const createEncodingWorkerPool = () => {
    const workerCount = threadAllocation.encoding;
    // In a real implementation, create and manage Web Workers for encoding
    console.log(`Creating encoding worker pool with ${workerCount} workers`);
  };

  // Enhanced metrics including CPU information
  const getEncoderMetrics = () => {
    const baseMetrics = isHardwareEncodingEnabled ? {
      encoderType: gpuInfo.encoderType,
      currentPreset: encoderSettings.preset,
      gpuUtilization: Math.random() * 100,
      encoderUtilization: Math.random() * 100,
      memoryUsage: Math.random() * gpuInfo.memory
    } : null;

    return {
      ...baseMetrics,
      cpuInfo: {
        cores: cpuInfo.cores,
        threads: cpuInfo.threads,
        threadAllocation,
        features: cpuInfo.features
      }
    };
  };

  return {
    gpuInfo,
    streamQuality,
    encoderSettings,
    isHardwareEncodingEnabled,
    optimizeEncoderSettings,
    toggleHardwareEncoding: () => {
      if (!gpuInfo.isSupported) {
        console.warn('Hardware encoding is not supported on this device');
        return;
      }
      setIsHardwareEncodingEnabled(prev => !prev);
      setStreamQuality(prev => ({
        ...prev,
        encoder: !isHardwareEncodingEnabled ? 
          (gpuInfo.encoderType as StreamQuality['encoder']) : 
          'x264'
      }));
    },
    cpuInfo,
    threadAllocation,
    optimizeThreadAllocation,
    createEncodingWorkerPool,
    getEncoderMetrics
  };
}; 