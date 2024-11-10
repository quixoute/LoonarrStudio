type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export type LogCategory = 
  | 'auth'
  | 'audio'
  | 'scene'
  | 'recording'
  | 'hardware'
  | 'resource'
  | 'network'
  | 'ui'
  | 'system'
  | 'video'
  | 'settings'
  | 'encoder'
  | 'stream'
  | 'update';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  category: LogCategory;
  message: string;
  data?: any;
}

class Logger {
  private static instance: Logger;
  private logs: LogEntry[] = [];
  private isDebugMode: boolean = import.meta.env.DEV;

  private constructor() {}

  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private formatTime(): string {
    return new Date().toISOString();
  }

  private addLog(level: LogLevel, category: LogCategory, message: string, data?: any) {
    const logEntry: LogEntry = {
      timestamp: this.formatTime(),
      level,
      category,
      message,
      data
    };

    this.logs.push(logEntry);

    // Console output with styling
    const styles = {
      info: 'color: #4F46E5',    // indigo
      warn: 'color: #F59E0B',    // amber
      error: 'color: #EF4444',   // red
      debug: 'color: #10B981'    // emerald
    };

    const categoryStyle = 'color: #818CF8'; // lighter indigo

    if (this.isDebugMode || level !== 'debug') {
      console.log(
        `%c[${logEntry.timestamp}] %c[${category}] %c${level.toUpperCase()}: ${message}`,
        'color: #6B7280', // gray
        categoryStyle,
        styles[level],
        data || ''
      );
    }
  }

  info(category: LogCategory, message: string, data?: any) {
    this.addLog('info', category, message, data);
  }

  warn(category: LogCategory, message: string, data?: any) {
    this.addLog('warn', category, message, data);
  }

  error(category: LogCategory, message: string, data?: any) {
    this.addLog('error', category, message, data);
  }

  debug(category: LogCategory, message: string, data?: any) {
    this.addLog('debug', category, message, data);
  }

  // Application State Monitoring
  monitorAudioState(audioChannels: any) {
    this.debug('audio', 'Audio channels state', {
      channelCount: audioChannels.length,
      channels: audioChannels.map((ch: any) => ({
        id: ch.id,
        name: ch.name,
        sourceCount: ch.sources.length,
        sources: ch.sources.map((s: any) => ({
          id: s.id,
          name: s.name,
          enabled: s.enabled,
          volume: s.volume
        }))
      }))
    });
  }

  monitorSceneState(scenes: any, currentScene: any) {
    this.debug('scene', 'Scene state', {
      sceneCount: scenes.length,
      currentScene: currentScene?.name,
      scenes: scenes.map((s: any) => ({
        id: s.id,
        name: s.name,
        sourceCount: s.sources?.length || 0
      }))
    });
  }

  monitorSystemState(metrics: any) {
    this.debug('system', 'System state', {
      memory: metrics.memoryUsage,
      cpu: metrics.cpuUsage,
      fps: metrics.fps,
      timestamp: this.formatTime()
    });
  }

  // Error Monitoring
  monitorError(category: LogCategory, error: Error, context?: any) {
    this.error(category, error.message, {
      stack: error.stack,
      context,
      timestamp: this.formatTime()
    });
  }

  // Utility Functions
  getLogs(
    level?: LogLevel,
    category?: LogCategory,
    startTime?: Date,
    endTime?: Date
  ): LogEntry[] {
    return this.logs.filter(log => {
      const matchesLevel = !level || log.level === level;
      const matchesCategory = !category || log.category === category;
      const matchesTimeRange = (!startTime || new Date(log.timestamp) >= startTime) &&
                             (!endTime || new Date(log.timestamp) <= endTime);
      return matchesLevel && matchesCategory && matchesTimeRange;
    });
  }

  clearLogs() {
    this.logs = [];
  }

  exportLogs(): string {
    return JSON.stringify(this.logs, null, 2);
  }

  monitorUpdateState(data: any) {
    this.info('update', 'Update state changed:', data);
  }
}

export const logger = Logger.getInstance();