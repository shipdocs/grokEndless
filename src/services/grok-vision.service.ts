/**
 * Grok Vision Service
 * Handles image analysis through xAI's Grok Vision API
 */

import axios, { AxiosInstance } from 'axios';
import { logger } from '../utils/logger';

/**
 * Image input format
 */
export interface ImageInput {
  /** Base64 encoded image data (with or without data URL prefix) */
  base64?: string;
  /** URL of the image */
  url?: string;
  /** Optional alt text or description */
  alt?: string;
}

/**
 * Analysis options
 */
export interface VisionAnalysisOptions {
  /** Specific question or task for the vision model */
  question?: string;
  /** Maximum detail level (default: 'auto') */
  detailLevel?: 'low' | 'auto' | 'high';
  /** Additional custom parameters */
  extraParams?: Record<string, any>;
}

/**
 * Structured analysis result
 */
export interface VisionAnalysisResult {
  /** Main analysis text */
  description: string;
  /** Detected objects in the image */
  objects?: Array<{
    name: string;
    confidence: number;
    bbox?: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
  }>;
  /** Detected text (OCR) */
  text?: string;
  /** Detected scene/setting */
  scene?: string;
  /** Detected mood/tone */
  mood?: string;
  /** Color palette analysis */
  colors?: Array<{
    hex: string;
    name: string;
    percentage: number;
  }>;
  /** Quality assessment */
  quality?: {
    sharpness: number;
    brightness: number;
    contrast: number;
  };
  /** Raw API response for additional data */
  raw?: any;
}

/**
 * Batch analysis options
 */
export interface BatchAnalysisOptions extends VisionAnalysisOptions {
  /** Analyze frames in parallel (default: false) */
  parallel?: boolean;
  /** Maximum concurrent requests when parallel */
  maxConcurrency?: number;
}

/**
 * Frame analysis result with metadata
 */
export interface FrameAnalysis {
  /** Frame identifier (index, timestamp, etc.) */
  frameId: string;
  /** Analysis result */
  analysis: VisionAnalysisResult;
  /** Processing time in milliseconds */
  processingTimeMs: number;
  /** Error if analysis failed */
  error?: string;
}

/**
 * Grok Vision Service class
 */
export class GrokVisionService {
  private client: AxiosInstance;
  private apiKey: string;
  private baseURL: string;
  private model: string;

  constructor() {
    this.apiKey = process.env.XAI_API_KEY || '';

    if (!this.apiKey) {
      throw new Error('XAI_API_KEY environment variable is required');
    }

    this.baseURL = process.env.XAI_API_URL || 'https://api.x.ai/v1';
    this.model = process.env.XAI_VISION_MODEL || 'grok-4-1-fast-reasoning';

    this.client = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000, // 60 second timeout for vision analysis
    });

    logger.info('GrokVisionService initialized', { model: this.model });
  }

  /**
   * Analyze a single image frame
   */
  async analyzeFrame(
    image: ImageInput,
    options: VisionAnalysisOptions = {}
  ): Promise<VisionAnalysisResult> {
    const startTime = Date.now();

    try {
      logger.info('Analyzing image frame', {
        hasBase64: !!image.base64,
        hasUrl: !!image.url,
        question: options.question,
      });

      // Prepare image content
      const imageContent = this.prepareImageContent(image);

      // Prepare prompt
      const prompt = this.buildPrompt(options);

      // Call vision API
      const response = await this.client.post('/chat/completions', {
        model: this.model,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: {
                  url: imageContent,
                  detail: options.detailLevel || 'auto',
                },
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
          },
        ],
        response_format: { type: 'json_object' },
        max_tokens: 4096,
      });

      const content = response.data.choices[0]?.message?.content;

      if (!content) {
        throw new Error('Empty response from vision API');
      }

      // Parse structured response
      const result = this.parseAnalysisResult(content);

      const processingTimeMs = Date.now() - startTime;

      logger.info('Frame analysis completed', {
        processingTimeMs,
        hasDescription: !!result.description,
        objectCount: result.objects?.length || 0,
      });

      return result;
    } catch (error) {
      logger.error('Failed to analyze frame', {
        error: error instanceof Error ? error.message : String(error),
        processingTimeMs: Date.now() - startTime,
      });
      throw this.handleError(error);
    }
  }

  /**
   * Analyze multiple frames (batch processing)
   */
  async analyzeFrames(
    frames: Array<{ id: string; image: ImageInput }>,
    options: BatchAnalysisOptions = {}
  ): Promise<FrameAnalysis[]> {
    const parallel = options.parallel !== undefined ? options.parallel : false;
    const maxConcurrency = options.maxConcurrency || 3;

    logger.info('Analyzing multiple frames', {
      frameCount: frames.length,
      parallel,
      maxConcurrency,
    });

    if (parallel && frames.length > 1) {
      return this.analyzeFramesParallel(frames, options, maxConcurrency);
    } else {
      return this.analyzeFramesSequential(frames, options);
    }
  }

  /**
   * Analyze a video frame and extract visual story elements
   */
  async analyzeStoryElements(
    image: ImageInput
  ): Promise<VisionAnalysisResult> {
    return this.analyzeFrame(image, {
      question: `Analyze this image for storytelling elements:
1. Main characters and their actions
2. Setting and environment details
3. Mood and atmosphere
4. Key objects or props
5. Lighting and visual style
6. Camera angle and composition

Provide detailed analysis suitable for story continuation.`,
      detailLevel: 'high',
    });
  }

  /**
   * Extract visual style reference from image
   */
  async extractVisualStyle(
    image: ImageInput
  ): Promise<{
    styleDescription: string;
    colorPalette: string[];
    lightingStyle: string;
    compositionNotes: string;
  }> {
    const result = await this.analyzeFrame(image, {
      question: `Extract the visual style from this image:
1. Describe the artistic style (realistic, cartoon, anime, etc.)
2. List the main color palette
3. Describe the lighting style
4. Note composition and framing techniques

Return as structured data.`,
      detailLevel: 'high',
    });

    return {
      styleDescription: result.description,
      colorPalette: result.colors?.map(c => c.hex) || [],
      lightingStyle: result.mood || '',
      compositionNotes: result.scene || '',
    };
  }

  /**
   * Compare two images for visual consistency
   */
  async compareImages(
    image1: ImageInput,
    image2: ImageInput,
    options: {
      aspects?: ('style' | 'characters' | 'setting' | 'colors' | 'lighting')[];
    } = {}
  ): Promise<{
    similarityScore: number;
    consistentAspects: string[];
    differentAspects: string[];
    notes: string;
  }> {
    const aspects = options.aspects || ['style', 'characters', 'setting', 'colors', 'lighting'];
    const question = `Compare these two images for visual consistency.
Check the following aspects: ${aspects.join(', ')}
Provide a similarity score (0-100), list consistent and different aspects, and add notes.`;

    logger.info('Comparing images for consistency');

    const imageContent1 = this.prepareImageContent(image1);
    const imageContent2 = this.prepareImageContent(image2);

    const response = await this.client.post('/chat/completions', {
      model: this.model,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: { url: imageContent1, detail: 'high' },
            },
            {
              type: 'image_url',
              image_url: { url: imageContent2, detail: 'high' },
            },
            {
              type: 'text',
              text: question,
            },
          ],
        },
      ],
      response_format: { type: 'json_object' },
      max_tokens: 2048,
    });

    const content = response.data.choices[0]?.message?.content;
    const result = JSON.parse(content || '{}');

    logger.info('Image comparison completed', {
      similarityScore: result.similarityScore,
    });

    return result;
  }

  /**
   * Analyze frames sequentially
   */
  private async analyzeFramesSequential(
    frames: Array<{ id: string; image: ImageInput }>,
    options: BatchAnalysisOptions
  ): Promise<FrameAnalysis[]> {
    const results: FrameAnalysis[] = [];

    for (const frame of frames) {
      const startTime = Date.now();

      try {
        const analysis = await this.analyzeFrame(frame.image, options);

        results.push({
          frameId: frame.id,
          analysis,
          processingTimeMs: Date.now() - startTime,
        });
      } catch (error) {
        logger.error('Failed to analyze frame in batch', {
          frameId: frame.id,
          error: error instanceof Error ? error.message : String(error),
        });

        results.push({
          frameId: frame.id,
          analysis: {
            description: '',
          },
          processingTimeMs: Date.now() - startTime,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return results;
  }

  /**
   * Analyze frames in parallel with concurrency limit
   */
  private async analyzeFramesParallel(
    frames: Array<{ id: string; image: ImageInput }>,
    options: BatchAnalysisOptions,
    maxConcurrency: number
  ): Promise<FrameAnalysis[]> {
    const results: FrameAnalysis[] = [];
    const executing: Promise<void>[] = [];

    for (const frame of frames) {
      const startTime = Date.now();

      const promise = this.analyzeFrame(frame.image, options)
        .then(analysis => {
          results.push({
            frameId: frame.id,
            analysis,
            processingTimeMs: Date.now() - startTime,
          });
        })
        .catch(error => {
          logger.error('Failed to analyze frame in parallel batch', {
            frameId: frame.id,
            error: error instanceof Error ? error.message : String(error),
          });

          results.push({
            frameId: frame.id,
            analysis: {
              description: '',
            },
            processingTimeMs: Date.now() - startTime,
            error: error instanceof Error ? error.message : String(error),
          });
        });

      executing.push(promise);

      // Concurrency control
      if (executing.length >= maxConcurrency) {
        await Promise.race(executing);
        // Remove completed promises
        const settled = await Promise.allSettled(executing);
        executing.length = 0;
      }
    }

    await Promise.all(executing);

    return results;
  }

  /**
   * Prepare image content for API
   */
  private prepareImageContent(image: ImageInput): string {
    if (image.base64) {
      // Add data URL prefix if not present
      if (image.base64.startsWith('data:image/')) {
        return image.base64;
      }
      return `data:image/jpeg;base64,${image.base64}`;
    }

    if (image.url) {
      return image.url;
    }

    throw new Error('Image must have either base64 or url property');
  }

  /**
   * Build analysis prompt
   */
  private buildPrompt(options: VisionAnalysisOptions): string {
    if (options.question) {
      return options.question;
    }

    return `Analyze this image and provide a detailed description including:
1. Main description of what's visible
2. Objects present in the scene
3. Setting/environment
4. Mood and atmosphere
5. Any text visible in the image
6. Color palette
7. Quality assessment

Return as a structured JSON object.`;
  }

  /**
   * Parse analysis result from API response
   */
  private parseAnalysisResult(content: string): VisionAnalysisResult {
    try {
      const parsed = JSON.parse(content);

      return {
        description: parsed.description || parsed.main_description || '',
        objects: parsed.objects || parsed.detected_objects || [],
        text: parsed.text || parsed.ocr_text || '',
        scene: parsed.scene || parsed.setting || '',
        mood: parsed.mood || parsed.atmosphere || '',
        colors: parsed.colors || parsed.color_palette || [],
        quality: parsed.quality || {
          sharpness: parsed.sharpness || 0,
          brightness: parsed.brightness || 0,
          contrast: parsed.contrast || 0,
        },
        raw: parsed,
      };
    } catch (error) {
      logger.warn('Failed to parse structured response, using fallback', {
        error: error instanceof Error ? error.message : String(error),
      });

      // Fallback: treat entire content as description
      return {
        description: content,
      };
    }
  }

  /**
   * Handle and normalize errors
   */
  private handleError(error: unknown): Error {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.error?.message ||
        error.response?.data?.message ||
        error.message;

      return new Error(`xAI Vision API error: ${message}`);
    }

    if (error instanceof Error) {
      return error;
    }

    return new Error(`Unknown error: ${String(error)}`);
  }
}

// Export singleton instance
export const grokVisionService = new GrokVisionService();
