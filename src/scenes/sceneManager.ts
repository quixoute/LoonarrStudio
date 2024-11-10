import { useState, useEffect } from 'react';
import { logger } from '../utils/logger';
import { useVideoManager } from '../video/videoManager';

// Define source types
export type BaseSource = {
  id: string;
  name: string;
  enabled: boolean;
  zIndex: number; // For layer ordering
  opacity: number; // 0-1 for visual blending
  visible: boolean;
};

export type VideoSource = BaseSource & {
  type: 'video';
  deviceId: string;
  stream?: MediaStream;
  settings: {
    width: number;
    height: number;
    x: number;
    y: number;
    cropTop: number;
    cropRight: number;
    cropBottom: number;
    cropLeft: number;
  };
};

export type AudioSource = BaseSource & {
  type: 'audio';
  deviceId: string;
  volume: number;
  muted: boolean;
  stream?: MediaStream;
  filters: AudioFilter[];
};

export type ImageSource = BaseSource & {
  type: 'image';
  url: string;
  settings: {
    width: number;
    height: number;
    x: number;
    y: number;
  };
};

export type BrowserSource = BaseSource & {
  type: 'browser';
  url: string;
  settings: {
    width: number;
    height: number;
    x: number;
    y: number;
  };
};

export type SceneSource = VideoSource | AudioSource | ImageSource | BrowserSource;

export type AudioFilter = {
  type: 'noise_suppression' | 'compressor' | 'gain' | 'equalizer';
  enabled: boolean;
  settings: Record<string, number>;
};

export type Scene = {
  id: string;
  name: string;
  sources: SceneSource[];
  transitionType?: 'cut' | 'fade' | 'slide';
  transitionDuration?: number;
};

export const useSceneManager = () => {
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [currentScene, setCurrentScene] = useState<Scene | null>(null);

  // Import video manager
  const {
    addVideoSource,
    getVideoDevices,
    videoSources,
    requestVideoPermissions
  } = useVideoManager();

  // Initialize video devices when scene manager loads
  useEffect(() => {
    getVideoDevices();
  }, [getVideoDevices]);

  // Add scene
  const addScene = () => {
    const newScene: Scene = {
      id: `scene-${Date.now()}`,
      name: `Scene ${scenes.length + 1}`,
      sources: [],
      transitionType: 'cut',
      transitionDuration: 300
    };

    setScenes(prev => [...prev, newScene]);
    
    // If this is the first scene, make it current
    if (scenes.length === 0) {
      setCurrentScene(newScene);
    }

    logger.info('scene', 'Added new scene', { sceneId: newScene.id });
    return newScene.id;
  };

  // Add source to scene
  const addSourceToScene = async (sceneId: string, source: Omit<SceneSource, 'id' | 'zIndex'>) => {
    try {
      if (source.type === 'video') {
        // Add camera source
        const newVideoSource = await addVideoSource('camera');
        if (!newVideoSource) throw new Error('Failed to create video source');
        await addSourceToSceneHelper(sceneId, newVideoSource);
      } 
      else if (source.type === 'window') {
        // Add window capture source
        const newWindowSource = await addVideoSource('window');
        if (!newWindowSource) throw new Error('Failed to create window source');
        await addSourceToSceneHelper(sceneId, newWindowSource);
      }
      else if (source.type === 'screen') {
        // Add screen capture source
        const newScreenSource = await addVideoSource('screen');
        if (!newScreenSource) throw new Error('Failed to create screen source');
        await addSourceToSceneHelper(sceneId, newScreenSource);
      }
      else if (source.type === 'audio') {
        // For audio sources, we'll let the audio manager handle it
        // This will be handled by the UI showing the audio device selection modal
        return;
      }
      // ... handle other source types
    } catch (err) {
      logger.error('scene', 'Failed to add source to scene:', err);
      throw err;
    }
  };

  // Helper function to add source to scene
  const addSourceToSceneHelper = async (sceneId: string, videoSource: VideoSource) => {
    setScenes(prev => prev.map(scene => {
      if (scene.id === sceneId) {
        const maxZIndex = Math.max(...scene.sources.map(s => s.zIndex), 0);
        
        const newSource: VideoSource = {
          ...videoSource,
          enabled: true,
          visible: true,
          opacity: 1,
          zIndex: maxZIndex + 1,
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
        };

        logger.info('scene', 'Added video source to scene', {
          sceneId,
          sourceId: newSource.id,
          sourceType: newSource.type
        });

        return {
          ...scene,
          sources: [...scene.sources, newSource]
        };
      }
      return scene;
    }));
  };

  // Remove source from scene
  const removeSourceFromScene = (sceneId: string, sourceId: string) => {
    setScenes(prev => prev.map(scene => {
      if (scene.id === sceneId) {
        return {
          ...scene,
          sources: scene.sources.filter(source => source.id !== sourceId)
        };
      }
      return scene;
    }));
    
    logger.info('scene', 'Removed source from scene', { sceneId, sourceId });
  };

  // Update source settings
  const updateSourceSettings = (
    sceneId: string, 
    sourceId: string, 
    settings: Partial<SceneSource>
  ) => {
    setScenes(prev => prev.map(scene => {
      if (scene.id === sceneId) {
        return {
          ...scene,
          sources: scene.sources.map(source => 
            source.id === sourceId
              ? { ...source, ...settings }
              : source
          )
        };
      }
      return scene;
    }));
  };

  // Reorder sources (change z-index)
  const reorderSources = (sceneId: string, sourceId: string, newZIndex: number) => {
    setScenes(prev => prev.map(scene => {
      if (scene.id === sceneId) {
        const updatedSources = [...scene.sources];
        const sourceIndex = updatedSources.findIndex(s => s.id === sourceId);
        
        if (sourceIndex !== -1) {
          // Remove the source from its current position
          const [source] = updatedSources.splice(sourceIndex, 1);
          
          // Find the insertion index based on the new zIndex
          const insertIndex = updatedSources.findIndex(s => s.zIndex > newZIndex);
          
          // Insert the source at the new position
          updatedSources.splice(
            insertIndex === -1 ? updatedSources.length : insertIndex, 
            0, 
            { ...source, zIndex: newZIndex }
          );

          // Update zIndices to ensure they remain sequential
          const reorderedSources = updatedSources.map((s, index) => ({
            ...s,
            zIndex: index
          }));

          return { ...scene, sources: reorderedSources };
        }
      }
      return scene;
    }));
  };

  // Duplicate source to another scene
  const duplicateSourceToScene = (
    sourceId: string, 
    fromSceneId: string, 
    toSceneId: string
  ) => {
    const sourceScene = scenes.find(s => s.id === fromSceneId);
    const source = sourceScene?.sources.find(s => s.id === sourceId);
    
    if (source) {
      const duplicatedSource = {
        ...source,
        id: `${source.type}-${Date.now()}`, // Generate new ID
      };
      
      addSourceToScene(toSceneId, duplicatedSource);
      logger.info('scene', 'Duplicated source to another scene', {
        sourceId,
        fromSceneId,
        toSceneId
      });
    }
  };

  // Other existing functions...
  const removeScene = (sceneId: string) => {
    setScenes(prev => {
      const newScenes = prev.filter(scene => scene.id !== sceneId);
      
      // If removing current scene, switch to first available scene
      if (currentScene?.id === sceneId && newScenes.length > 0) {
        setCurrentScene(newScenes[0]);
      } else if (newScenes.length === 0) {
        setCurrentScene(null);
      }
      
      return newScenes;
    });
    logger.info('scene', 'Removed scene', { sceneId });
  };

  const switchScene = (sceneId: string) => {
    const scene = scenes.find(s => s.id === sceneId);
    if (scene) {
      setCurrentScene(scene);
      logger.info('scene', 'Switched scene', { sceneId });
    }
  };

  const updateSceneName = (sceneId: string, newName: string) => {
    setScenes(prev => prev.map(scene => 
      scene.id === sceneId 
        ? { ...scene, name: newName }
        : scene
    ));
    
    if (currentScene?.id === sceneId) {
      setCurrentScene(prev => prev ? { ...prev, name: newName } : null);
    }
    
    logger.info('scene', 'Updated scene name', { sceneId, newName });
  };

  // Instead of rendering, just return the current scene
  return {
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
    duplicateSourceToScene
  };
}; 