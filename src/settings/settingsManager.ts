import { logger } from '../utils/logger';

export type StreamSettings = {
  resolution: '4k' | '1440p' | '1080p' | '720p';
  bitrate: 40000 | 20000 | 6000 | 4500 | 3000;
  frameRate: 30 | 60;
};

export type RecordingSettings = {
  format: 'mp4' | 'mp4-hevc' | 'webm';
  quality: 'same' | 'high' | 'small';
  path: string;
};

export type AudioSettings = {
  quality: 'high' | 'medium' | 'low';
  format: 'aac' | 'opus' | 'mp3' | 'wav';
  bitrate: 256 | 192 | 128;
};

export type AppSettings = {
  stream: StreamSettings;
  recording: RecordingSettings;
  audio: AudioSettings;
};

const DEFAULT_SETTINGS: AppSettings = {
  stream: {
    resolution: '1080p',
    bitrate: 6000,
    frameRate: 60
  },
  recording: {
    format: 'mp4',
    quality: 'high',
    path: './recordings'
  },
  audio: {
    quality: 'high',
    format: 'aac',
    bitrate: 256
  }
};

export const useSettingsManager = () => {
  // Load settings from localStorage
  const loadSettings = (): AppSettings => {
    try {
      const savedSettings = localStorage.getItem('loonarr-settings');
      if (savedSettings) {
        return JSON.parse(savedSettings);
      }
      return DEFAULT_SETTINGS;
    } catch (err) {
      logger.error('settings', 'Failed to load settings:', err);
      return DEFAULT_SETTINGS;
    }
  };

  // Save settings to localStorage
  const saveSettings = (settings: AppSettings): void => {
    try {
      localStorage.setItem('loonarr-settings', JSON.stringify(settings));
      logger.info('settings', 'Settings saved successfully');
    } catch (err) {
      logger.error('settings', 'Failed to save settings:', err);
    }
  };

  // Get current settings
  const getSettings = (): AppSettings => {
    return loadSettings();
  };

  // Update settings
  const updateSettings = (newSettings: Partial<AppSettings>): void => {
    const currentSettings = loadSettings();
    const updatedSettings = {
      ...currentSettings,
      ...newSettings
    };
    saveSettings(updatedSettings);
  };

  return {
    loadSettings,
    saveSettings,
    getSettings,
    updateSettings
  };
}; 