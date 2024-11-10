import React, { useState } from 'react';
import { X, Save } from 'lucide-react';
import { useSettingsManager, type AppSettings } from '../settings/settingsManager';
import { logger } from '../utils/logger';

type SettingsProps = {
  onClose: () => void;
};

export const Settings: React.FC<SettingsProps> = ({ onClose }) => {
  const { getSettings, updateSettings } = useSettingsManager();
  const [settings, setSettings] = useState<AppSettings>(getSettings());
  const [hasChanges, setHasChanges] = useState(false);

  // Handle settings change
  const handleSettingChange = (
    category: keyof AppSettings,
    setting: string,
    value: any
  ) => {
    setSettings(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [setting]: value
      }
    }));
    setHasChanges(true);
  };

  // Save settings
  const handleSave = () => {
    try {
      updateSettings(settings);
      setHasChanges(false);
      logger.info('settings', 'Settings updated successfully');
    } catch (err) {
      logger.error('settings', 'Failed to update settings:', err);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-[#12122A] rounded-xl shadow-xl w-[800px] max-h-[80vh] overflow-hidden">
        <div className="p-4 border-b border-indigo-900/30 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-indigo-200">Settings</h2>
          <div className="flex items-center gap-2">
            {hasChanges && (
              <button
                onClick={handleSave}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2"
              >
                <Save className="h-4 w-4" />
                Save Changes
              </button>
            )}
            <button 
              onClick={onClose}
              className="p-2 hover:bg-indigo-600/20 rounded-lg transition-colors"
            >
              <X className="h-5 w-5 text-indigo-400" />
            </button>
          </div>
        </div>
        
        <div className="p-6 overflow-y-auto">
          <div className="space-y-6">
            {/* Stream Settings */}
            <section>
              <h3 className="text-lg font-medium text-indigo-200 mb-4">Stream Settings</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-indigo-300 mb-2">Output Resolution</label>
                  <select 
                    value={settings.stream.resolution}
                    onChange={(e) => handleSettingChange('stream', 'resolution', e.target.value)}
                    className="w-full bg-[#1E1E3F] text-indigo-200 rounded-lg px-3 py-2 border border-indigo-900/30"
                  >
                    <option value="4k">3840x2160 (4K)</option>
                    <option value="1440p">2560x1440 (2K)</option>
                    <option value="1080p">1920x1080 (1080p)</option>
                    <option value="720p">1280x720 (720p)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-indigo-300 mb-2">Bitrate</label>
                  <select 
                    value={settings.stream.bitrate}
                    onChange={(e) => handleSettingChange('stream', 'bitrate', e.target.value)}
                    className="w-full bg-[#1E1E3F] text-indigo-200 rounded-lg px-3 py-2 border border-indigo-900/30"
                  >
                    <option value="40000">40000 Kbps (4K)</option>
                    <option value="20000">20000 Kbps (2K)</option>
                    <option value="6000">6000 Kbps (1080p)</option>
                    <option value="4500">4500 Kbps (720p)</option>
                    <option value="3000">3000 Kbps (Basic)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-indigo-300 mb-2">Frame Rate</label>
                  <select 
                    value={settings.stream.frameRate}
                    onChange={(e) => handleSettingChange('stream', 'frameRate', e.target.value)}
                    className="w-full bg-[#1E1E3F] text-indigo-200 rounded-lg px-3 py-2 border border-indigo-900/30"
                  >
                    <option value="60">60 FPS</option>
                    <option value="30">30 FPS</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Recording Settings */}
            <section>
              <h3 className="text-lg font-medium text-indigo-200 mb-4">Recording Settings</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-indigo-300 mb-2">Recording Format</label>
                  <select 
                    value={settings.recording.format}
                    onChange={(e) => handleSettingChange('recording', 'format', e.target.value)}
                    className="w-full bg-[#1E1E3F] text-indigo-200 rounded-lg px-3 py-2 border border-indigo-900/30"
                  >
                    <option value="mp4">MP4 (H.264)</option>
                    <option value="mp4-hevc">MP4 (H.265/HEVC)</option>
                    <option value="webm">WebM (VP9)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-indigo-300 mb-2">Recording Quality</label>
                  <select 
                    value={settings.recording.quality}
                    onChange={(e) => handleSettingChange('recording', 'quality', e.target.value)}
                    className="w-full bg-[#1E1E3F] text-indigo-200 rounded-lg px-3 py-2 border border-indigo-900/30"
                  >
                    <option value="same">Same as Output</option>
                    <option value="high">High Quality (Larger file size)</option>
                    <option value="small">Small File Size</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-indigo-300 mb-2">Recording Path</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      className="flex-1 bg-[#1E1E3F] text-indigo-200 rounded-lg px-3 py-2 border border-indigo-900/30"
                      placeholder="/path/to/recordings"
                    />
                    <button className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
                      Browse
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Audio Settings */}
            <section>
              <h3 className="text-lg font-medium text-indigo-200 mb-4">Audio Settings</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-indigo-300 mb-2">Audio Quality</label>
                  <select 
                    value={settings.audio.quality}
                    onChange={(e) => handleSettingChange('audio', 'quality', e.target.value)}
                    className="w-full bg-[#1E1E3F] text-indigo-200 rounded-lg px-3 py-2 border border-indigo-900/30"
                  >
                    <option value="high">High (256 Kbps)</option>
                    <option value="medium">Medium (192 Kbps)</option>
                    <option value="low">Low (128 Kbps)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-indigo-300 mb-2">Audio Format</label>
                  <select 
                    value={settings.audio.format}
                    onChange={(e) => handleSettingChange('audio', 'format', e.target.value)}
                    className="w-full bg-[#1E1E3F] text-indigo-200 rounded-lg px-3 py-2 border border-indigo-900/30"
                  >
                    <option value="aac">AAC (Streaming optimized)</option>
                    <option value="mp3">MP3 (Universal compatibility)</option>
                    <option value="wav">WAV (Lossless)</option>
                    <option value="opus">Opus (High efficiency)</option>
                  </select>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}; 