/**
 * Grok Video Service
 * Handles video generation through xAI's Grok API
 */

import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger';

/**
 * Video generation options
 */
export interface VideoGenerationOptions {
  /** Prompt describing the video to generate */
  prompt: string;
  /** Duration in seconds (typically 5-10) */
  duration?: number;
  /** Aspect ratio (e.g., "16:9", "9:16", "1:1") */
  aspectRatio?: string;
  /** Resolution (e.g., "720p", "1080p") */
  resolution?: string;
  /** Optional seed image URL for img2video */
  imageUrl?: string;
  /** Optional seed for reproducibility */
  seed?: number;
}

/**
 * Video generation response
 */
export interface VideoGenerationResponse {
  /** Unique identifier for the video generation request */
  id: string;
  /** Current status: pending, processing, completed, failed */
  status: 'pending' | 'processing' | 'completed' | 'failed';
  /** URL of the generated video (when completed) */
  videoUrl?: string;
  /** Estimated time until completion (seconds) */
  estimatedTimeSeconds?: number;
  /** Error message if failed */
  error?: string;
  /** Creation timestamp */
  createdAt: string;
}

/**
 * Polling options
 */
export interface PollingOptions {
  /** Maximum time to wait in milliseconds (default: 5 minutes) */
  timeoutMs?: number;
  /** Interval between polls in milliseconds (default: 2 seconds) */
  intervalMs?: number;
  /** Maximum number of retry attempts (default: 30) */
  maxRetries?: number;
}

/**
 * Download options
 */
export interface DownloadOptions {
  /** Local directory to save the video */
  directory: string;
  /** Optional custom filename */
  filename?: string;
}

/**
 * Retry configuration
 */
interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
}

/**
 * Grok Video Service class
 */
export class GrokVideoService {
  private client: AxiosInstance;
  private apiKey: string;
  private baseURL: string;
  private retryConfig: RetryConfig;

  constructor() {
    this.apiKey = process.env.XAI_API_KEY || '';

    if (!this.apiKey) {
      throw new Error('XAI_API_KEY environment variable is required');
    }

    this.baseURL = process.env.XAI_API_URL || 'https://api.x.ai/v1';

    this.client = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000, // 30 second default timeout
    });

    this.retryConfig = {
      maxAttempts: 5,
      baseDelayMs: 1000,
      maxDelayMs: 10000,
      backoffMultiplier: 2,
    };

    logger.info('GrokVideoService initialized');
  }

  /**
   * Generate a video from a text prompt
   */
  async generate(options: VideoGenerationOptions): Promise<VideoGenerationResponse> {
    try {
      logger.info('Initiating video generation', {
        prompt: options.prompt.substring(0, 100),
        duration: options.duration,
        aspectRatio: options.aspectRatio,
        hasImageUrl: !!options.imageUrl,
      });

      const payload: any = {
        prompt: options.prompt,
        model: 'grok-imagine-video', // xAI's video generation model
      };

      if (options.duration) {
        payload.duration = options.duration;
      }

      if (options.aspectRatio) {
        payload.aspect_ratio = options.aspectRatio;
      }

      if (options.resolution) {
        payload.resolution = options.resolution;
      }

      if (options.imageUrl) {
        payload.image_url = options.imageUrl;
      }

      if (options.seed !== undefined) {
        payload.seed = options.seed;
      }

      const response = await this.withRetry(async () => {
        return await this.client.post('/videos/generations', payload);
      });

      const data = response.data;

      logger.info('Video generation initiated', {
        requestId: data.request_id,
      });

      return {
        id: data.request_id,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      logger.error('Failed to generate video', {
        error: error instanceof Error ? error.message : String(error),
        prompt: options.prompt.substring(0, 100),
      });
      throw this.handleError(error);
    }
  }

  /**
   * Poll the API until the video is ready
   */
  async pollUntilReady(
    generationId: string,
    options: PollingOptions = {}
  ): Promise<VideoGenerationResponse> {
    const timeoutMs = options.timeoutMs || 5 * 60 * 1000; // 5 minutes default
    const intervalMs = options.intervalMs || 2000; // 2 seconds default
    const maxRetries = options.maxRetries || Math.ceil(timeoutMs / intervalMs);

    logger.info('Polling for video completion', {
      generationId,
      timeoutMs,
      intervalMs,
      maxRetries,
    });

    const startTime = Date.now();
    let attempts = 0;

    while (attempts < maxRetries) {
      attempts++;

      try {
        const response = await this.client.get(`/videos/${generationId}`);
        const data = response.data;

        logger.debug('Poll status', {
          generationId,
          hasVideo: !!data.video,
          status: data.status,
          attempt: attempts,
        });

        // Check if video is completed (response contains video data)
        if (data.video && data.video.url) {
          logger.info('Video generation completed', {
            generationId,
            videoUrl: data.video.url,
            duration: data.video.duration,
            attempts,
            durationMs: Date.now() - startTime,
          });

          return {
            id: generationId,
            status: 'completed',
            videoUrl: data.video.url,
            createdAt: new Date().toISOString(),
          };
        }

        // Check if generation failed/expired
        if (data.status === 'expired') {
          logger.error('Video generation expired', {
            generationId,
          });

          return {
            id: generationId,
            status: 'failed',
            error: 'Request expired',
            createdAt: new Date().toISOString(),
          };
        }

        // Check timeout
        if (Date.now() - startTime > timeoutMs) {
          logger.error('Video generation timeout', {
            generationId,
            attempts,
            durationMs: Date.now() - startTime,
          });

          throw new Error(
            `Video generation timed out after ${timeoutMs}ms`
          );
        }

        // Wait before next poll
        await this.sleep(intervalMs);
      } catch (error) {
        // Re-throw on timeout
        if (error instanceof Error && error.message.includes('timed out')) {
          throw error;
        }

        // Log polling error but continue retrying
        logger.warn('Error polling video status', {
          generationId,
          attempt: attempts,
          error: error instanceof Error ? error.message : String(error),
        });

        await this.sleep(intervalMs);
      }
    }

    throw new Error(
      `Video generation did not complete after ${attempts} polling attempts`
    );
  }

  /**
   * Download a generated video to local storage
   */
  async downloadVideo(
    videoUrl: string,
    options: DownloadOptions
  ): Promise<string> {
    try {
      logger.info('Downloading video', {
        videoUrl: videoUrl.substring(0, 100),
        directory: options.directory,
      });

      // Ensure directory exists
      await fs.mkdir(options.directory, { recursive: true });

      // Generate filename if not provided
      const filename = options.filename ||
        `video-${Date.now()}-${Math.random().toString(36).substring(7)}.mp4`;

      const filepath = path.join(options.directory, filename);

      // Download video
      const response = await axios.get(videoUrl, {
        responseType: 'arraybuffer',
        timeout: 60000, // 60 second timeout for download
      });

      // Write to file
      await fs.writeFile(filepath, response.data);

      logger.info('Video downloaded successfully', {
        filepath,
        sizeBytes: response.data.length,
      });

      return filepath;
    } catch (error) {
      logger.error('Failed to download video', {
        error: error instanceof Error ? error.message : String(error),
        videoUrl: videoUrl.substring(0, 100),
      });
      throw this.handleError(error);
    }
  }

  /**
   * Get the status of a video generation
   */
  async getStatus(generationId: string): Promise<VideoGenerationResponse> {
    try {
      const response = await this.client.get(`/videos/${generationId}`);
      const data = response.data;

      // Video is ready if response contains video data
      const isCompleted = data.video && data.video.url;
      const isExpired = data.status === 'expired';

      return {
        id: generationId,
        status: isCompleted ? 'completed' : isExpired ? 'failed' : 'pending',
        videoUrl: data.video?.url,
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      logger.error('Failed to get video status', {
        generationId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw this.handleError(error);
    }
  }

  /**
   * Execute a function with exponential backoff retry logic
   */
  private async withRetry<T>(
    fn: () => Promise<T>,
    config?: Partial<RetryConfig>
  ): Promise<T> {
    const retryConfig = { ...this.retryConfig, ...config };
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= retryConfig.maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        if (attempt === retryConfig.maxAttempts) {
          break;
        }

        // Calculate delay with exponential backoff
        const delayMs = Math.min(
          retryConfig.baseDelayMs *
            Math.pow(retryConfig.backoffMultiplier, attempt - 1),
          retryConfig.maxDelayMs
        );

        logger.warn('Retrying request after error', {
          attempt,
          maxAttempts: retryConfig.maxAttempts,
          delayMs,
          error: lastError.message,
        });

        await this.sleep(delayMs);
      }
    }

    throw lastError || new Error('Retry failed');
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Handle and normalize errors
   */
  private handleError(error: unknown): Error {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.error?.message ||
        error.response?.data?.message ||
        error.message;

      return new Error(`xAI API error: ${message}`);
    }

    if (error instanceof Error) {
      return error;
    }

    return new Error(`Unknown error: ${String(error)}`);
  }
}

// Export singleton instance
export const grokVideoService = new GrokVideoService();
