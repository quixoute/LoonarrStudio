import { logger } from '../utils/logger';

export type RTMPConfig = {
  url: string;
  key: string;
  port: number;
  secure: boolean;
};

export type RTMPStats = {
  bytesTransferred: number;
  currentBitrate: number;
  connectionStatus: 'connected' | 'disconnected' | 'connecting' | 'error';
  lastError?: string;
};

export class RTMPConnection {
  private ws: WebSocket | null = null;
  private config: RTMPConfig;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 2000; // 2 seconds
  private stats: RTMPStats = {
    bytesTransferred: 0,
    currentBitrate: 0,
    connectionStatus: 'disconnected'
  };

  constructor(config: RTMPConfig) {
    this.config = config;
  }

  // Connect to RTMP server
  async connect(): Promise<void> {
    try {
      const protocol = this.config.secure ? 'wss' : 'ws';
      const wsUrl = `${protocol}://${this.config.url}:${this.config.port}/live`;

      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.handleConnection();
      };

      this.ws.onclose = () => {
        this.handleDisconnection();
      };

      this.ws.onerror = (error) => {
        this.handleError(error);
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(event);
      };

      logger.info('system', 'Connecting to RTMP server', { url: wsUrl });
    } catch (err) {
      logger.error('system', 'Failed to connect to RTMP server:', err);
      throw err;
    }
  }

  // Send stream data
  async sendStreamData(data: ArrayBuffer): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('WebSocket connection not open');
    }

    try {
      this.ws.send(data);
      this.updateStats(data.byteLength);
    } catch (err) {
      logger.error('system', 'Failed to send stream data:', err);
      throw err;
    }
  }

  // Handle successful connection
  private handleConnection(): void {
    this.stats.connectionStatus = 'connected';
    this.reconnectAttempts = 0;
    
    // Send stream key and initial configuration
    const initMessage = {
      type: 'init',
      streamKey: this.config.key,
      timestamp: Date.now()
    };

    this.ws?.send(JSON.stringify(initMessage));
    logger.info('system', 'Connected to RTMP server');
  }

  // Handle disconnection
  private handleDisconnection(): void {
    this.stats.connectionStatus = 'disconnected';

    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      setTimeout(() => {
        this.reconnectAttempts++;
        this.connect();
      }, this.reconnectDelay * this.reconnectAttempts);
    } else {
      logger.error('system', 'Max reconnection attempts reached');
    }
  }

  // Handle errors
  private handleError(error: Event): void {
    this.stats.connectionStatus = 'error';
    this.stats.lastError = error.type;
    logger.error('system', 'RTMP connection error:', error);
  }

  // Handle incoming messages
  private handleMessage(event: MessageEvent): void {
    try {
      const message = JSON.parse(event.data);
      
      switch (message.type) {
        case 'stats':
          this.updateStats(message.data);
          break;
        case 'error':
          this.handleServerError(message.data);
          break;
        default:
          logger.debug('system', 'Received message from RTMP server', message);
      }
    } catch (err) {
      logger.error('system', 'Failed to handle RTMP message:', err);
    }
  }

  // Update connection stats
  private updateStats(bytesTransferred: number): void {
    this.stats.bytesTransferred += bytesTransferred;
    this.stats.currentBitrate = this.calculateBitrate(bytesTransferred);
  }

  // Calculate current bitrate
  private calculateBitrate(bytes: number): number {
    // Convert bytes to bits and calculate bits per second
    return (bytes * 8) / 1000; // kbps
  }

  // Handle server errors
  private handleServerError(error: any): void {
    this.stats.lastError = error.message;
    logger.error('system', 'RTMP server error:', error);
  }

  // Get current stats
  getStats(): RTMPStats {
    return { ...this.stats };
  }

  // Disconnect from server
  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
      this.stats.connectionStatus = 'disconnected';
      logger.info('system', 'Disconnected from RTMP server');
    }
  }
} 