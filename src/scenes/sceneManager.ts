import { useState, useEffect, useMemo } from 'react';
import { logger } from '../utils/logger';
import { useVideoManager, type VideoSource, type VideoSourceType } from '../video/videoManager';

// Define types
export type SourceType = 'window' | 'screen' | 'camera' | 'audio' | 'image';

export type BaseSource = {
  id: string;
  name: string;
  enabled: boolean;
  visible: boolean;
  opacity: number;
  zIndex: number;
};

export type BaseVideoSource = BaseSource & {
  stream: MediaStream | null;
  settings: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
};

export type WindowSource = BaseVideoSource & {
  type: 'window';
  deviceId: string;
};

export type ScreenSource = BaseVideoSource & {
  type: 'screen';
  deviceId: string;
};

export type CameraSource = BaseVideoSource & {
  type: 'camera';
  deviceId: string;
};

export type ImageSource = BaseSource & {
  type: 'image';
  url: string;
  settings: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
};

export type AudioSource = BaseSource & {
  type: 'audio';
  deviceId: string;
  stream: MediaStream | null;
  volume: number;
  muted: boolean;
};

export type SceneSource = WindowSource | ScreenSource | CameraSource | ImageSource | AudioSource;

export type Scene = {
  id: string;
  name: string;
  sources: SceneSource[];
  transitionType?: 'cut' | 'fade' | 'slide';
  transitionDuration?: number;
};

// Add helper function for safe stream cloning
const cloneStream = (stream: MediaStream | undefined): MediaStream | undefined => {
  if (!stream) return undefined;
  
  try {
    // Create a new MediaStream with cloned tracks
    const clonedTracks = stream.getTracks().map(track => track.clone());
    return new MediaStream(clonedTracks);
  } catch (err) {
    logger.error('scene', 'Failed to clone stream:', err);
    return undefined;
  }
};

export const useSceneManager = () => {
  // Use Map for O(1) scene lookups
  const [scenesMap, setScenesMap] = useState<Map<string, Scene>>(new Map());
  const [currentScene, setCurrentScene] = useState<Scene | null>(null);

  // Derived state for ordered scenes array
  const scenes = useMemo(() => 
    Array.from(scenesMap.values())
      .sort((a, b) => a.id.localeCompare(b.id)), 
    [scenesMap]
  );

  // Import video manager
  const { addVideoSource, videoSources } = useVideoManager();

  // Add new scene
  const addScene = () => {
    try {
      // Generate unique name
      const baseName = 'Scene';
      let counter = scenesMap.size + 1;
      let newName = `${baseName} ${counter}`;

      // Keep incrementing counter until we find a unique name
      while (Array.from(scenesMap.values()).some(scene => scene.name === newName)) {
        counter++;
        newName = `${baseName} ${counter}`;
      }

      const newScene: Scene = {
        id: `scene-${Date.now()}`,
        name: newName,
        sources: []
      };

      setScenesMap(prev => {
        const newMap = new Map(prev);
        newMap.set(newScene.id, newScene);
        
        // If this is the first scene, make it active
        if (prev.size === 0) {
          setCurrentScene(newScene);
        }
        
        return newMap;
      });

      logger.info('scene', 'Added new scene', { 
        sceneId: newScene.id,
        sceneName: newName,
        isFirstScene: scenesMap.size === 0 
      });
      return newScene.id;
    } catch (err) {
      logger.error('scene', 'Failed to add scene:', err);
      throw err;
    }
  };

  // Remove scene
  const removeScene = (sceneId: string) => {
    try {
      setScenesMap(prev => {
        const scene = prev.get(sceneId);
        if (!scene) {
          throw new Error(`Scene ${sceneId} not found`);
        }

        // Clean up sources
        scene.sources.forEach(source => {
          if (source.stream) {
            source.stream.getTracks().forEach(track => track.stop());
          }
        });

        const newMap = new Map(prev);
        newMap.delete(sceneId);

        // If removing current scene, switch to first available
        if (currentScene?.id === sceneId && newMap.size > 0) {
          setCurrentScene(Array.from(newMap.values())[0]);
        }

        return newMap;
      });

      logger.info('scene', 'Removed scene', { sceneId });
    } catch (err) {
      logger.error('scene', 'Failed to remove scene:', err);
      throw err;
    }
  };

  // Update scene name
  const updateSceneName = (sceneId: string, newName: string) => {
    try {
      if (!newName.trim()) {
        throw new Error('Scene name cannot be empty');
      }

      // Check for duplicate names
      const isDuplicate = Array.from(scenesMap.values()).some(
        scene => scene.id !== sceneId && scene.name === newName.trim()
      );

      if (isDuplicate) {
        throw new Error(`Scene name "${newName}" already exists`);
      }

      setScenesMap(prev => {
        const scene = prev.get(sceneId);
        if (!scene) {
          throw new Error(`Scene ${sceneId} not found`);
        }

        // Create new scene object with updated name
        const updatedScene = { ...scene, name: newName.trim() };
        
        // Create new map to trigger re-render
        const newMap = new Map(prev);
        newMap.set(sceneId, updatedScene);

        // Update current scene if it's the one being renamed
        if (currentScene?.id === sceneId) {
          // Force re-render by creating new object
          setCurrentScene({ ...updatedScene });
        }

        // Force re-render of scenes array
        scenes.forEach(s => {
          if (s.id === sceneId) {
            Object.assign(s, updatedScene);
          }
        });

        logger.info('scene', 'Updated scene name:', {
          sceneId,
          oldName: scene.name,
          newName: newName.trim(),
          isCurrentScene: currentScene?.id === sceneId
        });

        return newMap;
      });

    } catch (err) {
      logger.error('scene', 'Failed to update scene name:', {
        error: err,
        sceneId,
        newName,
        currentSceneId: currentScene?.id
      });
      throw err;
    }
  };

  // Add a function to force UI updates
  const forceUpdate = () => {
    setScenesMap(prev => new Map(prev));
    if (currentScene) {
      setCurrentScene({ ...currentScene });
    }
  };

  // Add source to scene
  const addSourceToScene = async (sceneId: string, sourceType: VideoSourceType) => {
    try {
      const scene = scenesMap.get(sceneId);
      if (!scene) {
        throw new Error(`Scene ${sceneId} not found`);
      }

      const videoSource = await addVideoSource(sourceType);
      if (!videoSource || !videoSource.stream) {
        throw new Error(`Failed to create ${sourceType} source`);
      }

      setScenesMap(prev => {
        const scene = prev.get(sceneId);
        if (!scene) return prev;

        const maxZIndex = Math.max(...scene.sources.map(s => s.zIndex), 0);
        
        // Create proper typed source based on sourceType
        const newSource: SceneSource = {
          id: videoSource.id,
          name: videoSource.name,
          type: sourceType,
          enabled: true,
          visible: true,
          opacity: 1,
          zIndex: maxZIndex + 1,
          deviceId: videoSource.deviceId || '',
          stream: cloneStream(videoSource.stream) || null,
          settings: {
            width: 1920,
            height: 1080,
            x: 0,
            y: 0
          }
        };

        const updatedScene = {
          ...scene,
          sources: [...scene.sources, newSource]
        };

        const newMap = new Map(prev);
        newMap.set(sceneId, updatedScene);

        if (currentScene?.id === sceneId) {
          setCurrentScene(updatedScene);
        }

        logger.info('scene', 'Added source to scene:', {
          sceneId,
          sourceType,
          sourceId: newSource.id,
          hasStream: !!newSource.stream
        });

        return newMap;
      });

    } catch (err) {
      logger.error('scene', 'Failed to add source to scene:', err);
      throw err;
    }
  };

  // Remove source from scene
  const removeSourceFromScene = (sceneId: string, sourceId: string) => {
    try {
      setScenesMap(prev => {
        const scene = prev.get(sceneId);
        if (!scene) {
          throw new Error(`Scene ${sceneId} not found`);
        }

        // Find and cleanup the source's stream
        const sourceToRemove = scene.sources.find(s => s.id === sourceId);
        if (sourceToRemove?.stream) {
          sourceToRemove.stream.getTracks().forEach(track => {
            track.stop();
            logger.info('scene', 'Stopped track:', {
              trackId: track.id,
              trackKind: track.kind
            });
          });
        }

        const updatedSources = scene.sources.filter(s => s.id !== sourceId);
        const updatedScene = {
          ...scene,
          sources: updatedSources
        };

        const newMap = new Map(prev);
        newMap.set(sceneId, updatedScene);

        if (currentScene?.id === sceneId) {
          setCurrentScene(updatedScene);
        }

        return newMap;
      });
    } catch (err) {
      logger.error('scene', 'Failed to remove source:', err);
      throw err;
    }
  };

  // Update the reorderSources function
  const reorderSources = (sceneId: string, sourceId: string, newIndex: number) => {
    try {
      setScenesMap(prev => {
        const scene = prev.get(sceneId);
        if (!scene) {
          logger.warn('scene', 'Scene not found for reordering:', { sceneId });
          return prev;
        }

        // Create deep copy of sources array
        const sourcesCopy = JSON.parse(JSON.stringify(scene.sources.map(source => ({
          ...source,
          stream: null // Don't clone stream object
        }))));

        const sourceIndex = sourcesCopy.findIndex(s => s.id === sourceId);
        
        // Handle invalid source
        if (sourceIndex === -1) {
          logger.warn('scene', 'Source not found for reordering:', { 
            sceneId, 
            sourceId 
          });
          return prev;
        }

        // Check if newIndex is same as current index
        if (sourceIndex === newIndex) {
          logger.info('scene', 'Source already at target index:', {
            sceneId,
            sourceId,
            index: newIndex
          });
          return prev;
        }

        // Ensure newIndex is within bounds
        const boundedNewIndex = Math.max(0, Math.min(newIndex, sourcesCopy.length - 1));

        // If bounded index is same as current, no need to reorder
        if (sourceIndex === boundedNewIndex) {
          return prev;
        }

        // Remove source from old position
        const [sourceToMove] = sourcesCopy.splice(sourceIndex, 1);

        // Insert at new position
        sourcesCopy.splice(boundedNewIndex, 0, sourceToMove);

        // Create new array with updated z-indices
        const updatedSources = sourcesCopy.map((s, index) => ({
          ...s,
          zIndex: index,
          stream: scene.sources[sourcesCopy.findIndex(src => src.id === s.id)].stream // Restore stream reference
        }));

        // Create new scene object
        const updatedScene = {
          ...scene,
          sources: updatedSources
        };

        const newMap = new Map(prev);
        newMap.set(sceneId, updatedScene);

        // Update current scene if this is the active scene
        if (currentScene?.id === sceneId) {
          setCurrentScene(updatedScene);
        }

        logger.info('scene', 'Reordered sources:', {
          sceneId,
          sourceId,
          fromIndex: sourceIndex,
          toIndex: boundedNewIndex,
          sourceCount: updatedSources.length
        });

        return newMap;
      });
    } catch (err) {
      logger.error('scene', 'Failed to reorder sources:', {
        error: err,
        sceneId,
        sourceId,
        newIndex
      });
      throw err;
    }
  };

  // Switch to scene
  const switchScene = (sceneId: string) => {
    try {
      const scene = scenesMap.get(sceneId);
      if (!scene) {
        throw new Error(`Scene ${sceneId} not found`);
      }

      // Create a deep copy with cloned streams
      const updatedScene = {
        ...scene,
        sources: scene.sources.map(source => ({
          ...source,
          stream: cloneStream(source.stream)
        }))
      };

      setCurrentScene(updatedScene);

      logger.info('scene', 'Switched to scene:', {
        sceneId,
        sourcesCount: updatedScene.sources.length,
        activeSourcesCount: updatedScene.sources.filter(s => s.visible && s.enabled).length
      });

    } catch (err) {
      logger.error('scene', 'Failed to switch scene:', err);
      throw err;
    }
  };

  // Add the updateSourceSettings function
  const updateSourceSettings = (
    sceneId: string, 
    sourceId: string, 
    settings: Partial<SceneSource>
  ) => {
    try {
      setScenesMap(prev => {
        const scene = prev.get(sceneId);
        if (!scene) {
          throw new Error(`Scene ${sceneId} not found`);
        }

        // Create deep copy of sources array
        const sourcesCopy = scene.sources.map(source => ({
          ...source,
          stream: source.stream // Keep stream reference
        }));

        // Update source settings
        const updatedSources = sourcesCopy.map(source => 
          source.id === sourceId
            ? { ...source, ...settings }
            : source
        );

        // Create new scene object
        const updatedScene = {
          ...scene,
          sources: updatedSources
        };

        const newMap = new Map(prev);
        newMap.set(sceneId, updatedScene);

        // Update current scene if this is the active scene
        if (currentScene?.id === sceneId) {
          setCurrentScene(updatedScene);
        }

        logger.info('scene', 'Updated source settings:', {
          sceneId,
          sourceId,
          settings,
          success: true
        });

        return newMap;
      });
    } catch (err) {
      logger.error('scene', 'Failed to update source settings:', err);
      throw err;
    }
  };

  return {
    scenes, // Return the derived array for UI rendering
    currentScene,
    addScene,
    removeScene,
    updateSceneName,
    addSourceToScene,
    removeSourceFromScene,
    reorderSources,
    switchScene,
    updateSourceSettings,
    forceUpdate  // Add this
  };
};
