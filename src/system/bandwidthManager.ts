import { useState, useEffect } from 'react';
import { logger } from '../utils/logger';

export type NetworkMetrics = {
  bandwidthUsage: number;      // in Mbps
  availableBandwidth: number;  // in Mbps
  latency: number;             // in ms
  packetLoss: number;         // percentage
  uploadSpeed: number;        // in Mbps
  downloadSpeed: number;      // in Mbps
  jitter: number;            // in ms
  bufferHealth: number;      // percentage
};

export type BitrateConfig = {
  current: number;
  min: number;
  max: number;
  target: number;
};

export type StreamHealthStatus = 'excellent' | 'good' | 'fair' | 'poor';

export type NetworkMode = 'normal' | 'lowLatency' | 'ultraLowLatency';

export const useBandwidthManager = (isStreaming: boolean = false) => {
  const [networkMetrics, setNetworkMetrics] = useState<NetworkMetrics>({
    bandwidthUsage: 0,
    availableBandwidth: 0,
    latency: 0,
    packetLoss: 0,
    uploadSpeed: 0,
    downloadSpeed: 0,
    jitter: 0,
    bufferHealth: 100
  });

  const [bitrateConfig, setBitrateConfig] = useState<BitrateConfig>({
    current: 6000,
    min: 2000,
    max: 8000,
    target: 6000
  });

  const [streamHealth, setStreamHealth] = useState<StreamHealthStatus>('good');
  const [isAdaptiveBitrateEnabled, setIsAdaptiveBitrateEnabled] = useState(true);
  const [networkMode, setNetworkMode] = useState<NetworkMode>('normal');

  // Network speed test implementation
  const measureNetworkSpeed = async () => {
    try {
      // In a real implementation, use WebRTC stats or speedtest
      const stats = await getNetworkStats();
      return {
        uploadSpeed: stats.uploadSpeed,
        downloadSpeed: stats.downloadSpeed,
        latency: stats.latency,
        packetLoss: stats.packetLoss,
        jitter: stats.jitter
      };
    } catch (err) {
      logger.error('network', 'Failed to measure network speed', err);
      return null;
    }
  };

  // Monitor network conditions
  useEffect(() => {
    if (!isStreaming) return;

    let networkMonitorInterval: number;

    const updateNetworkMetrics = async () => {
      const networkSpeed = await measureNetworkSpeed();
      if (!networkSpeed) return;

      setNetworkMetrics(prev => ({
        ...prev,
        ...networkSpeed,
        bandwidthUsage: bitrateConfig.current / 1000,
        bufferHealth: calculateBufferHealth(networkSpeed)
      }));

      updateStreamHealth(networkSpeed);
      adjustNetworkMode(networkSpeed);
    };

    networkMonitorInterval = window.setInterval(updateNetworkMetrics, 2000);

    return () => {
      clearInterval(networkMonitorInterval);
    };
  }, [isStreaming, bitrateConfig.current]);

  // Adaptive bitrate control
  useEffect(() => {
    if (!isStreaming || !isAdaptiveBitrateEnabled) return;

    const adaptBitrate = () => {
      const { uploadSpeed, latency, packetLoss, jitter } = networkMetrics;

      // Calculate optimal bitrate based on network conditions
      let optimalBitrate = calculateOptimalBitrate({
        uploadSpeed,
        latency,
        packetLoss,
        jitter,
        networkMode
      });

      if (optimalBitrate !== bitrateConfig.current) {
        logger.info('network', 'Adjusting bitrate', {
          from: bitrateConfig.current,
          to: optimalBitrate,
          reason: 'Network conditions changed'
        });

        setBitrateConfig(prev => ({
          ...prev,
          current: optimalBitrate,
          target: optimalBitrate
        }));
      }
    };

    const bitrateInterval = setInterval(adaptBitrate, 5000);
    return () => clearInterval(bitrateInterval);
  }, [isStreaming, isAdaptiveBitrateEnabled, networkMetrics, networkMode]);

  // Helper functions
  const calculateBufferHealth = (networkStats: any): number => {
    const { latency, packetLoss, jitter } = networkStats;
    const baseHealth = 100;
    const latencyImpact = Math.min(30, latency) / 30 * 25;
    const packetLossImpact = Math.min(5, packetLoss) / 5 * 50;
    const jitterImpact = Math.min(50, jitter) / 50 * 25;

    return Math.max(0, baseHealth - latencyImpact - packetLossImpact - jitterImpact);
  };

  const calculateOptimalBitrate = (params: {
    uploadSpeed: number;
    latency: number;
    packetLoss: number;
    jitter: number;
    networkMode: NetworkMode;
  }): number => {
    const { uploadSpeed, latency, packetLoss, jitter, networkMode } = params;
    let optimalBitrate = bitrateConfig.current;

    // Adjust based on network mode
    const latencyThreshold = networkMode === 'ultraLowLatency' ? 50 
      : networkMode === 'lowLatency' ? 100 
      : 150;

    // Reduce bitrate under poor conditions
    if (packetLoss > 1 || latency > latencyThreshold || jitter > 30) {
      optimalBitrate = Math.max(
        bitrateConfig.min,
        optimalBitrate * 0.8
      );
    }
    // Increase bitrate under good conditions
    else if (uploadSpeed > optimalBitrate / 1000 * 1.5 && packetLoss < 0.5) {
      optimalBitrate = Math.min(
        bitrateConfig.max,
        optimalBitrate * 1.2
      );
    }

    return optimalBitrate;
  };

  const adjustNetworkMode = (networkStats: any) => {
    const { latency, jitter } = networkStats;

    if (latency < 50 && jitter < 15) {
      setNetworkMode('ultraLowLatency');
    } else if (latency < 100 && jitter < 30) {
      setNetworkMode('lowLatency');
    } else {
      setNetworkMode('normal');
    }
  };

  // WebRTC stats helper (implement based on your streaming setup)
  const getNetworkStats = async () => {
    // Implement WebRTC stats collection here
    // For now, return simulated data
    return {
      uploadSpeed: 5 + Math.random() * 5,
      downloadSpeed: 10 + Math.random() * 20,
      latency: 20 + Math.random() * 30,
      packetLoss: Math.random() * 2,
      jitter: Math.random() * 10
    };
  };

  const updateStreamHealth = (networkStats: any) => {
    let health: StreamHealthStatus = 'excellent';

    if (networkStats.packetLoss > 1 || networkStats.latency > 100) {
      health = 'poor';
    } else if (networkStats.packetLoss > 0.5 || networkStats.latency > 50) {
      health = 'fair';
    } else if (networkStats.packetLoss > 0.1 || networkStats.latency > 30) {
      health = 'good';
    }

    setStreamHealth(health);
  };

  return {
    networkMetrics,
    bitrateConfig,
    streamHealth,
    networkMode,
    isAdaptiveBitrateEnabled,
    setIsAdaptiveBitrateEnabled,
    setBitrateConfig,
    setNetworkMode
  };
}; 