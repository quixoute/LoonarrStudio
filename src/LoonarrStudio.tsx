import './index.css'
import React, { useState, useEffect, useId, useRef } from 'react';
import { 
  Settings as SettingsIcon,
  LogOut, 
  Plus, 
  Video, 
  Mic, 
  MessageCircle, 
  Bell, 
  MonitorIcon, 
  Trash2, 
  Volume2, 
  Eye, 
  X, 
  Sliders,
  ToggleLeft, 
  ToggleRight, 
  VolumeX,
  Camera,
  LayoutTemplate,
  Square,
  Circle,
  Pause,
  Play,
  Radio,
  Layers,
  MoveVertical,
  ImageIcon,
} from 'lucide-react';
import { 
  useAudioManager, 
  type AudioChannel, 
  type AudioSource,
  updateAudioMeter
} from './audio/audioManager';
import { 
  useSceneManager, 
  type SceneSource,
  type Scene
} from './scenes/sceneManager';
import { useSecurityManager } from './security/securityManager';
import { useRecordingManager } from './recording/recordingManager';
import { useStreamManager } from './streaming/streamManager';
import { MainDisplay } from './components/MainDisplay';
import { logger } from './utils/logger';
import { About } from './components/About';
import { Settings } from './components/Settings';

// Add AudioChannelItem props type
type AudioChannelItemProps = {
  channel: AudioChannel;
  onRemove: () => void;
  onAddSource: (channelId: string) => void;
  onToggleSource: (channelId: string, sourceId: string) => void;
  onUpdateVolume: (channelId: string, sourceId: string, volume: number) => void;
};

// Add AudioChannelItem component
const AudioChannelItem: React.FC<AudioChannelItemProps> = ({
  channel,
  onRemove,
  onAddSource,
  onToggleSource,
  onUpdateVolume
}) => (
  <div className="space-y-2 mb-4">
    <div className="flex items-center justify-between">
      <span className="text-indigo-300 text-sm font-medium">{channel.name}</span>
      <div className="flex gap-2">
        <button
          onClick={() => onAddSource(channel.id)}
          className="p-1 hover:bg-indigo-600/20 rounded-lg transition-colors"
        >
          <Plus className="h-3 w-3 text-indigo-400" />
        </button>
        <button
          onClick={onRemove}
          className="p-1 hover:bg-red-600/20 rounded-lg transition-colors"
        >
          <Trash2 className="h-3 w-3 text-red-400" />
        </button>
      </div>
    </div>
    {channel.sources.length === 0 && (
      <div className="text-indigo-400/50 text-xs">No sources added</div>
    )}
    {channel.sources.map((source: AudioSource) => (
      <div key={`source-${channel.id}-${source.id}`} className="flex items-center gap-3">
        <button 
          className="p-2 hover:bg-indigo-600/20 rounded-lg transition-colors"
          onClick={() => onToggleSource(channel.id, source.id)}
        >
          <Volume2 className={`h-4 w-4 ${source.enabled ? 'text-indigo-400' : 'text-indigo-900'}`} />
        </button>
        <div className="flex-1">
          <input
            type="range"
            min="0"
            max="100"
            value={source.volume}
            onChange={(e) => onUpdateVolume(channel.id, source.id, Number(e.target.value))}
            className="w-full"
          />
        </div>
        <span className="text-xs text-indigo-300 font-medium">{source.volume}%</span>
        <span className="text-xs text-indigo-300 w-24">{source.name}</span>
      </div>
    ))}
  </div>
);

// Add MenuItem type
type MenuItem = {
  id: string;
  label: string;
};

// Define menu items array
const MENU_ITEMS: MenuItem[] = [
  { id: 'menu-file', label: 'File' },
  { id: 'menu-edit', label: 'Edit' },
  { id: 'menu-view', label: 'View' },
  { id: 'menu-profile', label: 'Profile' }
];

const LoonarrStudio = () => {
  // 1. All useState hooks first
  const [isLive, setIsLive] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState<{
    channelId: string;
    sourceId: string;
  } | null>(null);
  const [selectedChannelForDevice, setSelectedChannelForDevice] = useState<string | null>(null);
  const [showAudioChannelModal, setShowAudioChannelModal] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [showSourceModal, setShowSourceModal] = useState(false);
  const [showAudioDeviceModal, setShowAudioDeviceModal] = useState(false);

  // 2. All manager hooks
  const {
    authState,
    twitchUser,
    isLoading,
    error,
    handleLogin,
    handleLogout
  } = useSecurityManager();

  const {
    audioChannels,
    audioDevices,
    isSelectingDevice,
    setIsSelectingDevice,
    addAudioSource,
    removeAudioSource,
    updateAudioVolume,
    toggleAudioSource,
    addAudioChannel,
    removeAudioChannel,
    startAddingAudioSource
  } = useAudioManager();

  const {
    scenes,
    currentScene,
    addScene,
    removeScene,
    switchScene,
    updateSceneName,
    addSourceToScene,
    removeSourceFromScene,
    updateSourceSettings,
    reorderSources,
    duplicateSourceToScene,
    renderCurrentScene
  } = useSceneManager();

  const {
    recordingState,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    toggleAudioRecording
  } = useRecordingManager(previewStream);

  const {
    streamingState,
    startStreaming,
    stopStreaming,
    toggleAudioStreaming,
    findBestServer,
    selectIngestServer,
    availableServers
  } = useStreamManager(previewStream);

  // Initialize best server on component mount
  useEffect(() => {
    const initializeStreaming = async () => {
      try {
        await findBestServer();
        logger.info('system', 'Found best streaming server');
      } catch (err) {
        logger.error('system', 'Failed to find best streaming server:', err);
      }
    };

    if (authState.isAuthenticated) {
      initializeStreaming();
    }
  }, [authState.isAuthenticated]);

  // 3. All useEffect hooks
  useEffect(() => {
    // Initialize audio devices
    const initAudioDevices = async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ audio: true });
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioDevs = devices.filter(device => 
          device.kind === 'audioinput' || device.kind === 'audiooutput'
        );
        logger.info('audio', 'Detected audio devices:', { count: audioDevs.length });
      } catch (err) {
        logger.error('audio', 'Failed to initialize audio devices:', err);
      }
    };

    if (authState.isAuthenticated) {
      initAudioDevices();
    }
  }, [authState.isAuthenticated]);

  // 4. Event handlers
  const handleStartRecording = async () => {
    try {
      logger.info('ui', 'Starting recording...');
      await startRecording();
    } catch (err) {
      logger.error('ui', 'Failed to start recording:', err);
      // Optionally show an error message to the user
      // You might want to add a toast or notification system
    }
  };

  const handleAddSource = (channelId: string) => {
    setSelectedChannelForDevice(channelId);
    setIsSelectingDevice(true);
  };

  const handleStartStreaming = async () => {
    try {
      await startStreaming();
    } catch (err) {
      logger.error('system', 'Failed to start streaming:', err);
    }
  };

  // 5. Early returns
  if (isLoading) {
    return <div className="h-screen bg-[#0B0B14] flex items-center justify-center">
      <div className="text-indigo-400">Loading...</div>
    </div>;
  }

  if (error) {
    return <div className="h-screen bg-[#0B0B14] flex items-center justify-center">
      <div className="text-red-400">{error}</div>
    </div>;
  }

  if (!authState.isAuthenticated || !twitchUser) {
    return <div className="h-screen bg-[#0B0B14] flex items-center justify-center">
      <div className="bg-[#12122A]/90 rounded-lg shadow-xl w-full max-w-md p-8">
        <h2 className="text-2xl font-semibold text-white mb-8">Login</h2>
        <button
          onClick={handleLogin}
          className="w-full py-3 bg-[#9146FF] text-white rounded-md hover:bg-[#7B2FFF] 
                   transition-colors duration-200 focus:outline-none focus:ring-2 
                   focus:ring-offset-2 focus:ring-[#9146FF] focus:ring-offset-[#12122A]
                   flex items-center justify-center gap-3"
        >
          Login with Twitch
        </button>
      </div>
    </div>;
  }

  // Define DeviceSelectionModal component
  const DeviceSelectionModal = () => {
    const modalId = useId();

    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-[#12122A] rounded-xl shadow-xl w-96 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-indigo-200 font-medium">Select Audio Device</h3>
            <button 
              onClick={() => {
                setIsSelectingDevice(false);
                setSelectedChannelForDevice(null);
              }}
              className="text-indigo-400 hover:text-indigo-300"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="space-y-2">
            {/* System Audio Option */}
            <button
              key={`system-audio-${modalId}`}
              onClick={() => {
                if (selectedChannelForDevice) {
                  addAudioSource(selectedChannelForDevice, 'desktop');
                  setIsSelectingDevice(false);
                  setSelectedChannelForDevice(null);
                }
              }}
              className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                       text-indigo-300 flex items-center justify-between group"
            >
              <div>
                <div className="font-medium">System Audio</div>
                <div className="text-xs text-indigo-400">
                  Capture desktop audio (browser, applications)
                </div>
              </div>
              <Plus className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>

            {/* Divider */}
            <div className="border-t border-indigo-900/30 my-2" />

            {/* Physical Audio Devices */}
            {audioDevices.map((device, index) => (
              <button
                key={`device-${device.deviceId}-${modalId}-${index}`}
                onClick={() => {
                  if (selectedChannelForDevice) {
                    addAudioSource(selectedChannelForDevice, device.deviceId);
                    setIsSelectingDevice(false);
                    setSelectedChannelForDevice(null);
                  }
                }}
                className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                         text-indigo-300 flex items-center justify-between group"
              >
                <div>
                  <div className="font-medium">{device.label}</div>
                  <div className="text-xs text-indigo-400">
                    {device.kind === 'audioinput' ? 'Input Device' : 'Output Device'}
                  </div>
                </div>
                <Plus className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // Add SceneSourceItem component
  const SceneSourceItem: React.FC<{
    source: SceneVideoSource;
    onRemove: () => void;
    onToggleVisibility: () => void;
    onReorder: (direction: 'up' | 'down') => void;
  }> = ({ source, onRemove, onToggleVisibility, onReorder }) => (
    <div className="flex items-center gap-2 pl-6 py-1 group">
      <button
        onClick={() => onReorder('up')}
        className="p-1 hover:bg-indigo-600/20 rounded transition-colors opacity-0 group-hover:opacity-100"
      >
        <MoveVertical className="h-3 w-3 text-indigo-400" />
      </button>
      <button
        onClick={onToggleVisibility}
        className="p-1 hover:bg-indigo-600/20 rounded transition-colors"
      >
        <Eye className={`h-3 w-3 ${source.visible ? 'text-indigo-400' : 'text-indigo-900'}`} />
      </button>
      {source.type === 'video' && <Camera className="h-3 w-3 text-indigo-400" />}
      {source.type === 'window' && <LayoutTemplate className="h-3 w-3 text-indigo-400" />}
      {source.type === 'screen' && <MonitorIcon className="h-3 w-3 text-indigo-400" />}
      <span className="text-xs text-indigo-300 flex-1">{source.name}</span>
      <button
        onClick={onRemove}
        className="p-1 hover:bg-red-600/20 rounded transition-colors opacity-0 group-hover:opacity-100"
      >
        <Trash2 className="h-3 w-3 text-red-400" />
      </button>
    </div>
  );

  // Update the scene item in the Scenes Panel
  const SceneItem: React.FC<{
    scene: Scene;
    isActive: boolean;
    onSelect: () => void;
    onRemove: () => void;
    onAddSource: () => void;
  }> = ({ scene, isActive, onSelect, onRemove, onAddSource }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState(scene.name);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
      if (isEditing && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    }, [isEditing]);

    const handleNameUpdate = () => {
      try {
        if (editName.trim() && editName !== scene.name) {
          updateSceneName(scene.id, editName.trim());
        }
        setIsEditing(false);
      } catch (err) {
        logger.error('ui', 'Failed to update scene name:', err);
      }
    };

    return (
      <div className="space-y-1">
        <div 
          className={`group px-3 py-2 rounded-lg cursor-pointer transition-all flex items-center justify-between ${
            isActive 
              ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg'
              : 'hover:bg-indigo-600/10 text-indigo-300'
          }`}
          onClick={(e) => {
            e.stopPropagation();
            if (!isEditing) {
              onSelect();
            }
          }}
        >
          <div className="flex items-center gap-2 flex-1">
            <Layers className="h-4 w-4" />
            {isEditing ? (
              <input
                ref={inputRef}
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onBlur={handleNameUpdate}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleNameUpdate();
                  } else if (e.key === 'Escape') {
                    setEditName(scene.name);
                    setIsEditing(false);
                  }
                }}
                className="bg-transparent border-none outline-none text-sm w-full"
                onClick={e => e.stopPropagation()}
              />
            ) : (
              <span 
                className="text-sm"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setIsEditing(true);
                }}
              >
                {scene.name}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onAddSource();
              }}
              className="p-1 hover:bg-indigo-600/20 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
            >
              <Plus className="h-3 w-3 text-indigo-400" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              className="p-1 hover:bg-red-600/20 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
            >
              <Trash2 className="h-3 w-3 text-red-400" />
            </button>
          </div>
        </div>
        {isActive && scene.sources.length > 0 && (
          <div className="space-y-1">
            {scene.sources.map((source: SceneSource) => (
              <SceneSourceItem
                key={source.id}
                source={source}
                onRemove={() => removeSourceFromScene(scene.id, source.id)}
                onToggleVisibility={() => updateSourceSettings(scene.id, source.id, {
                  visible: !source.visible
                })}
                onReorder={(direction) => {
                  const newIndex = direction === 'up' 
                    ? source.zIndex + 1 
                    : source.zIndex - 1;
                  reorderSources(scene.id, source.id, newIndex);
                }}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  // 6. Main render
  return (
    <div className="flex flex-col h-screen bg-[#0B0B14]">
      {/* Top Menu Bar */}
      <div className="bg-[#12122A] px-4 py-2 text-indigo-300 text-sm border-b border-indigo-900/30 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setShowSettings(true)}
              className="hover:text-indigo-200 cursor-pointer flex items-center gap-1"
            >
              <SettingsIcon className="h-4 w-4" />
              Settings
            </button>
            <button 
              onClick={() => setShowAbout(true)}
              className="hover:text-indigo-200 cursor-pointer"
            >
              About
            </button>
          </div>

          {/* Recording Controls */}
          <div className="flex items-center gap-4">
            {recordingState.isRecording ? (
              <>
                <button
                  onClick={stopRecording}
                  className="p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30"
                  title="Stop Recording"
                >
                  <Square className="h-4 w-4" />
                </button>
                <button
                  onClick={recordingState.isPaused ? resumeRecording : pauseRecording}
                  className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg hover:bg-indigo-500/30"
                  title={recordingState.isPaused ? "Resume Recording" : "Pause Recording"}
                >
                  {recordingState.isPaused ? (
                    <Play className="h-4 w-4" />
                  ) : (
                    <Pause className="h-4 w-4" />
                  )}
                </button>
                <div className="text-xs text-indigo-400">
                  {recordingState.formattedDuration} • {recordingState.fileSize.toFixed(1)} MB
                </div>
              </>
            ) : (
              <>
                <button
                  onClick={handleStartRecording}
                  className="p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30"
                  title="Start Recording"
                >
                  <Circle className="h-4 w-4" />
                </button>
                <button
                  onClick={() => toggleAudioRecording(!recordingState.includeAudio)}
                  className={`p-2 rounded-lg transition-colors ${
                    recordingState.includeAudio 
                      ? 'bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30'
                      : 'bg-gray-500/20 text-gray-400 hover:bg-gray-500/30'
                  }`}
                  title={recordingState.includeAudio ? "Audio Enabled" : "Audio Disabled"}
                >
                  {recordingState.includeAudio ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )}
                </button>
              </>
            )}
          </div>

          {/* Streaming Controls */}
          <div className="h-full border-l border-indigo-900/30 mx-2" />
          <div className="flex items-center gap-2">
            {streamingState.isStreaming ? (
              <>
                <button
                  onClick={stopStreaming}
                  className="p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30"
                  title="Stop Streaming"
                >
                  <Square className="h-4 w-4" />
                </button>
                <div className="text-xs text-purple-400">
                  {formatDuration(streamingState.duration)} • 
                  {streamingState.rtmpStats?.currentBitrate.toFixed(0)} kbps
                </div>
              </>
            ) : (
              <>
                <button
                  onClick={handleStartStreaming}
                  className="p-2 bg-purple-500/20 text-purple-400 rounded-lg hover:bg-purple-500/30"
                  title="Start Streaming"
                >
                  <Radio className="h-4 w-4" />
                </button>
                <button
                  onClick={() => toggleAudioStreaming(!streamingState.includeAudio)}
                  className={`p-2 rounded-lg transition-colors ${
                    streamingState.includeAudio 
                      ? 'bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30'
                      : 'bg-gray-500/20 text-gray-400 hover:bg-gray-500/30'
                  }`}
                  title={streamingState.includeAudio ? "Audio Enabled" : "Audio Disabled"}
                >
                  {streamingState.includeAudio ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )}
                </button>
                {/* Server Selection */}
                <select
                  value={streamingState.selectedServer}
                  onChange={(e) => selectIngestServer(e.target.value as keyof typeof availableServers)}
                  className="bg-[#1E1E3F] text-indigo-300 text-xs rounded px-2 py-1 border border-indigo-900/30"
                >
                  {Object.keys(availableServers).map(server => (
                    <option key={server} value={server}>
                      {server}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          {/* User profile */}
          <div className="flex items-center gap-4">
            <span>{twitchUser.display_name}</span>
            <button
              onClick={handleLogout}
              className="p-2 hover:bg-red-500/20 rounded-lg transition-colors"
            >
              <LogOut className="h-4 w-4 text-red-400" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex">
        {/* Left Sidebar */}
        <div className="w-72 bg-[#12122A] shadow-2xl flex flex-col">
          {/* Scenes Panel */}
          <div className="flex-1 p-3">
            <div className="flex items-center justify-between bg-[#1E1E3F] p-3 rounded-t-xl border border-indigo-900/30">
              <span className="text-indigo-200 font-medium">Scenes</span>
              <button 
                className="p-2 hover:bg-indigo-600/20 rounded-lg transition-colors"
                onClick={addScene}
              >
                <Plus className="h-4 w-4 text-indigo-400" />
              </button>
            </div>
            <div className="flex-1 bg-[#0B0B14] p-3 space-y-2 rounded-b-xl border-x border-b border-indigo-900/30">
              {scenes.map(scene => (
                <SceneItem
                  key={scene.id}
                  scene={scene}
                  isActive={currentScene?.id === scene.id}
                  onSelect={() => {
                    logger.info('ui', 'Switching to scene:', { sceneId: scene.id });
                    switchScene(scene.id);
                  }}
                  onRemove={() => {
                    logger.info('ui', 'Removing scene:', { sceneId: scene.id });
                    removeScene(scene.id);
                  }}
                  onAddSource={() => {
                    logger.info('ui', 'Opening source modal for scene:', { sceneId: scene.id });
                    switchScene(scene.id);
                    setShowSourceModal(true);
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Center Preview Area */}
        <div className="flex-1 flex flex-col bg-[#0B0B14]">
          {/* Main Preview */}
          <div className="flex-1 p-6">
            <MainDisplay 
              currentScene={currentScene} 
              isLive={isLive} 
            />
          </div>

          {/* Audio Mixer Panel (Horizontal) */}
          <div className="h-32 mx-6 mb-6 bg-[#090912] rounded-xl border border-indigo-900/30 shadow-xl p-4">
            <div className="flex flex-col h-full">
              {/* Audio Channels */}
              <div className="flex-1 flex flex-col gap-2 overflow-y-auto">
                {audioChannels.map(channel => (
                  <div 
                    key={channel.id} 
                    className="flex items-center gap-3 group"
                  >
                    {/* Channel Controls */}
                    <div className="flex items-center gap-2 w-32">
                      <button 
                        onClick={() => {
                          if (channel.sources[0]) {
                            toggleAudioSource(channel.id, channel.sources[0].id);
                          }
                        }}
                        className="p-1.5 hover:bg-indigo-600/20 rounded-lg transition-colors"
                      >
                        <Volume2 className={`h-4 w-4 ${channel.muted ? 'text-indigo-900' : 'text-indigo-400'}`} />
                      </button>
                      <span className="text-xs text-indigo-300 font-medium truncate">
                        {channel.name}
                      </span>
                    </div>

                    {/* Volume Meter */}
                    <div className="flex-1 h-4 bg-[#1E1E3F] rounded overflow-hidden">
                      {channel.sources[0]?.analyserNode && (
                        <div className="h-full flex">
                          <div 
                            className="h-full bg-green-500/20 transition-all duration-50" 
                            style={{ 
                              width: updateAudioMeter(
                                channel.sources[0].peakLevel,
                                channel.sources[0].rmsLevel
                              ).green 
                            }} 
                          />
                          <div 
                            className="h-full bg-yellow-500/20 transition-all duration-50" 
                            style={{ 
                              width: updateAudioMeter(
                                channel.sources[0].peakLevel,
                                channel.sources[0].rmsLevel
                              ).yellow 
                            }} 
                          />
                          <div 
                            className="h-full bg-red-500/20 transition-all duration-50" 
                            style={{ 
                              width: updateAudioMeter(
                                channel.sources[0].peakLevel,
                                channel.sources[0].rmsLevel
                              ).red 
                            }} 
                          />
                        </div>
                      )}
                    </div>

                    {/* Volume Slider */}
                    <div className="w-32 flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={channel.sources[0]?.volume || 0}
                        onChange={(e) => {
                          if (channel.sources[0]) {
                            updateAudioVolume(
                              channel.id, 
                              channel.sources[0].id, 
                              Number(e.target.value)
                            );
                          }
                        }}
                        className="flex-1"
                      />
                      <span className="text-xs text-indigo-300 w-8 text-right">
                        {channel.sources[0]?.volume || 0}dB
                      </span>
                    </div>

                    {/* Channel Settings */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setSelectedChannelForDevice(channel.id);
                          setShowAudioDeviceModal(true);
                        }}
                        className="p-1.5 hover:bg-indigo-600/20 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <Plus className="h-3 w-3 text-indigo-400" />
                      </button>
                      <button
                        onClick={() => removeAudioChannel(channel.id)}
                        className="p-1.5 hover:bg-red-600/20 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3 text-red-400" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add Channel Button */}
              <div className="mt-2 flex justify-end">
                <button 
                  onClick={() => setShowAudioChannelModal(true)}
                  className="p-1.5 hover:bg-indigo-600/20 rounded-lg transition-colors flex items-center gap-2 text-xs text-indigo-400"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Audio Source</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar - Empty or can be used for other controls */}
        <div className="w-72 bg-[#12122A] flex flex-col shadow-2xl">
          {/* Add any other controls you want here */}
        </div>
      </div>

      {/* Add Channel Modal */}
      {showAudioChannelModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[#12122A] rounded-xl shadow-xl w-96 p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-indigo-200 font-medium">Add Audio Channel</h3>
              <button 
                onClick={() => setShowAudioChannelModal(false)}
                className="text-indigo-400 hover:text-indigo-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <input
                type="text"
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder="Enter Channel Name"
                className="w-full bg-[#1E1E3F] text-indigo-200 rounded px-3 py-2"
              />
              <button
                onClick={async () => {
                  try {
                    if (!newChannelName.trim()) {
                      throw new Error('Channel name cannot be empty');
                    }
                    logger.info('ui', 'Creating new audio channel:', { name: newChannelName });
                    
                    // Create the channel and get the ID
                    const channelId = addAudioChannel(newChannelName, 'input');
                    logger.info('ui', 'Audio channel created:', { channelId });

                    setShowAudioChannelModal(false);
                    setNewChannelName('');
                    
                    // Show audio source selection modal for the new channel
                    setSelectedChannelForDevice(channelId);
                    setShowAudioDeviceModal(true);
                  } catch (err) {
                    logger.error('ui', 'Failed to create audio channel:', err);
                  }
                }}
                disabled={!newChannelName.trim()}
                className="w-full py-2 bg-indigo-600/20 text-indigo-400 rounded-lg hover:bg-indigo-600/30
                         disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Add Channel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Device Selection Modal */}
      {isSelectingDevice && selectedChannelForDevice && <DeviceSelectionModal />}

      {/* Modals */}
      {showSettings && (
        <Settings 
          onClose={() => setShowSettings(false)} 
        />
      )}
      {showAbout && (
        <About 
          onClose={() => setShowAbout(false)} 
        />
      )}

      {showSourceModal && currentScene && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[#12122A] rounded-xl shadow-xl w-96 p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-indigo-200 font-medium">Add Source</h3>
              <button 
                onClick={() => setShowSourceModal(false)}
                className="text-indigo-400 hover:text-indigo-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2">
              {/* Camera Source */}
              <button
                onClick={async () => {
                  try {
                    if (!currentScene) return;
                    await addSourceToScene(currentScene.id, {
                      type: 'video',
                      name: 'Camera Source',
                      enabled: true,
                      visible: true,
                      opacity: 1,
                      settings: {
                        width: 1920,
                        height: 1080,
                        x: 0,
                        y: 0,
                        cropTop: 0,
                        cropRight: 0,
                        cropBottom: 0,
                        cropLeft: 0
                      }
                    });
                    setShowSourceModal(false);
                  } catch (err) {
                    logger.error('ui', 'Failed to add camera source:', err);
                  }
                }}
                className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                         text-indigo-300 flex items-center gap-3"
              >
                <Camera className="h-4 w-4" />
                <span>Camera Source</span>
              </button>

              {/* Window/Application Capture */}
              <button
                onClick={async () => {
                  try {
                    await addSourceToScene(currentScene.id, 'window');
                    setShowSourceModal(false);
                  } catch (err) {
                    logger.error('ui', 'Failed to add window capture:', err);
                  }
                }}
                className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                         text-indigo-300 flex items-center gap-3"
              >
                <LayoutTemplate className="h-4 w-4" />
                <span>Window/Application Capture</span>
              </button>

              {/* Screen Capture */}
              <button
                onClick={async () => {
                  try {
                    await addSourceToScene(currentScene.id, 'screen');
                    setShowSourceModal(false);
                  } catch (err) {
                    logger.error('ui', 'Failed to add screen capture:', err);
                  }
                }}
                className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                         text-indigo-300 flex items-center gap-3"
              >
                <MonitorIcon className="h-4 w-4" />
                <span>Screen Capture</span>
              </button>

              {/* Audio Source */}
              <button
                onClick={() => {
                  addSourceToScene(currentScene.id, {
                    type: 'audio',
                    name: 'Audio Source',
                    enabled: true,
                    visible: true,
                    opacity: 1,
                    deviceId: '',
                    volume: 100,
                    muted: false,
                    filters: []
                  });
                  setShowSourceModal(false);
                }}
                className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                         text-indigo-300 flex items-center gap-3"
              >
                <Volume2 className="h-4 w-4" />
                <span>Audio Source</span>
              </button>

              {/* Image Source */}
              <button
                onClick={() => {
                  addSourceToScene(currentScene.id, {
                    type: 'image',
                    name: 'Image',
                    enabled: true,
                    visible: true,
                    opacity: 1,
                    url: '',
                    settings: {
                      width: 1920,
                      height: 1080,
                      x: 0,
                      y: 0
                    }
                  });
                  setShowSourceModal(false);
                }}
                className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                         text-indigo-300 flex items-center gap-3"
              >
                <ImageIcon className="h-4 w-4" />
                <span>Image Source</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showAudioDeviceModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-[#12122A] rounded-xl shadow-xl w-96 p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-indigo-200 font-medium">Select Audio Source</h3>
              <button 
                onClick={() => {
                  setShowAudioDeviceModal(false);
                  setSelectedChannelForDevice(null);
                }}
                className="text-indigo-400 hover:text-indigo-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2">
              {/* System Audio */}
              <button
                onClick={async () => {
                  try {
                    if (!selectedChannelForDevice) {
                      throw new Error('No channel selected for audio source');
                    }
                    logger.info('ui', 'Adding system audio to channel:', { channelId: selectedChannelForDevice });
                    await addAudioSource(selectedChannelForDevice, 'desktop');
                    setShowAudioDeviceModal(false);
                    setSelectedChannelForDevice(null);
                  } catch (err) {
                    logger.error('ui', 'Failed to add system audio:', err);
                  }
                }}
                className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                         text-indigo-300 flex items-center justify-between group"
              >
                <div>
                  <div className="font-medium">System Audio</div>
                  <div className="text-xs text-indigo-400">
                    Capture desktop audio (browser, applications)
                  </div>
                </div>
                <Plus className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>

              {/* Physical Audio Devices */}
              {audioDevices.map((device, index) => (
                <button
                  key={`device-${device.deviceId}-${index}`}
                  onClick={async () => {
                    try {
                      if (!selectedChannelForDevice) {
                        throw new Error('No channel selected for audio source');
                      }
                      logger.info('ui', 'Adding audio device to channel:', { 
                        channelId: selectedChannelForDevice,
                        deviceId: device.deviceId,
                        deviceLabel: device.label
                      });
                      await addAudioSource(selectedChannelForDevice, device.deviceId);
                      setShowAudioDeviceModal(false);
                      setSelectedChannelForDevice(null);
                    } catch (err) {
                      logger.error('ui', 'Failed to add audio device:', {
                        error: err,
                        deviceId: device.deviceId,
                        deviceLabel: device.label
                      });
                    }
                  }}
                  className="w-full text-left px-4 py-3 rounded-lg hover:bg-indigo-600/20 
                           text-indigo-300 flex items-center justify-between group"
                >
                  <div>
                    <div className="font-medium">{device.label || `Audio Device ${index + 1}`}</div>
                    <div className="text-xs text-indigo-400">
                      {device.kind === 'audioinput' ? 'Input Device' : 'Output Device'}
                    </div>
                  </div>
                  <Plus className="h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Add helper function for formatting duration
const formatDuration = (seconds: number): string => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

export default LoonarrStudio;
