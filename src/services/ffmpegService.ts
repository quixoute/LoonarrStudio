import { createFFmpeg, fetchFile } from '@ffmpeg/ffmpeg';
import { logger } from '../utils/logger';

export type FFmpegConfig = {
  inputFormat: string;
  outputFormat: string;
  videoBitrate: string;
  audioBitrate: string;
  frameRate: number;
  resolution: string;
  audioCodec: string;
  videoCodec: string;
};

export class FFmpegService {
  private ffmpeg = createFFmpeg({ 
    log: true,
    corePath: 'https://unpkg.com/@ffmpeg/core@0.12.2/dist/ffmpeg-core.js'
  });
  private isLoaded = false;

  // Convert MediaStream to Blob for FFmpeg processing
  private async streamToBlob(stream: MediaStream): Promise<Blob> {
    return new Promise((resolve) => {
      const mediaRecorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        resolve(blob);
      };

      mediaRecorder.start();
      setTimeout(() => mediaRecorder.stop(), 1000); // Record 1 second chunk
    });
  }

  // Initialize FFmpeg
  async init() {
    if (!this.isLoaded) {
      try {
        await this.ffmpeg.load();
        this.isLoaded = true;
        logger.info('encoder', 'FFmpeg loaded successfully');
      } catch (err) {
        logger.error('encoder', 'Failed to load FFmpeg:', err);
        throw err;
      }
    }
  }

  // Encode video stream
  async encodeStream(data: Blob | MediaStream, config: FFmpegConfig) {
    try {
      await this.init();

      let inputBlob: Blob;
      if (data instanceof MediaStream) {
        inputBlob = await this.streamToBlob(data);
      } else {
        inputBlob = data;
      }

      const inputFile = await fetchFile(inputBlob);
      this.ffmpeg.FS('writeFile', 'input.webm', inputFile);

      const { videoBitrate, audioBitrate, frameRate, resolution, audioCodec, videoCodec } = config;

      // FFmpeg command for streaming
      await this.ffmpeg.run(
        '-i', 'input.webm',
        '-c:v', videoCodec,
        '-b:v', videoBitrate,
        '-c:a', audioCodec,
        '-b:a', audioBitrate,
        '-r', frameRate.toString(),
        '-s', resolution,
        '-f', 'flv',
        'output.flv'
      );

      // Get encoded stream
      const data = this.ffmpeg.FS('readFile', 'output.flv');
      return new Blob([data.buffer], { type: 'video/x-flv' });

    } catch (err) {
      logger.error('encoder', 'FFmpeg stream encoding failed:', err);
      throw err;
    }
  }

  // Encode recording
  async encodeRecording(blob: Blob, config: FFmpegConfig) {
    try {
      await this.init();

      const { outputFormat, videoBitrate, audioBitrate, frameRate, resolution, audioCodec, videoCodec } = config;
      const inputFile = await fetchFile(blob);
      
      // Write input file
      this.ffmpeg.FS('writeFile', 'input.webm', inputFile);

      // FFmpeg command for recording
      await this.ffmpeg.run(
        '-i', 'input.webm',
        '-c:v', videoCodec,
        '-b:v', videoBitrate,
        '-c:a', audioCodec,
        '-b:a', audioBitrate,
        '-r', frameRate.toString(),
        '-s', resolution,
        `output.${outputFormat}`
      );

      // Get encoded file
      const data = this.ffmpeg.FS('readFile', `output.${outputFormat}`);
      return new Blob([data.buffer], { type: `video/${outputFormat}` });

    } catch (err) {
      logger.error('encoder', 'FFmpeg recording encoding failed:', err);
      throw err;
    }
  }

  // Get supported codecs
  getCodecs() {
    return {
      video: ['h264', 'vp8', 'vp9', 'hevc'],
      audio: ['aac', 'opus', 'mp3', 'wav']
    };
  }

  // Get supported formats
  getFormats() {
    return ['mp4', 'webm', 'mkv', 'flv'];
  }

  // Clean up resources
  async cleanup() {
    try {
      if (this.isLoaded) {
        // Remove temporary files
        const files = ['input.webm', 'output.mp4', 'output.webm', 'output.flv'];
        for (const file of files) {
          try {
            this.ffmpeg.FS('unlink', file);
          } catch (e) {
            // File might not exist
          }
        }
      }
    } catch (err) {
      logger.error('encoder', 'FFmpeg cleanup failed:', err);
    }
  }
}

export const ffmpegService = new FFmpegService();