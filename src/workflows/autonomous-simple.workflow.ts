/**
 * Simple Autonomous Workflow
 *
 * A standalone autonomous generation loop that doesn't require complex director orchestration.
 * This is a backup/simple approach that just works through a continuous generation cycle.
 *
 * THE LOOP:
 * 1. Generate 10s clip from prompt
 * 2. Extract last 3 seconds
 * 3. Sample 3 frames
 * 4. Analyze with Grok Vision API
 * 5. Generate next prompt based on analysis
 * 6. Repeat indefinitely
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { grokVideoService } from '../services/grok-video.service';
import { grokVisionService } from '../services/grok-vision.service';
import { grokReasoningService } from '../services/grok-reasoning.service';
import { videoProcessor } from '../services/video-processor';
import { broadcastEvent } from '../web/server';
import { logger } from '../utils/logger';

/**
 * Configuration for the autonomous workflow
 */
export interface SimpleAutonomousConfig {
  /** Initial prompt to start generation */
  initialPrompt: string;
  /** Target duration for each clip in seconds */
  clipDuration?: number;
  /** Number of seconds to extract from end for analysis */
  analysisDuration?: number;
  /** Number of frames to sample for analysis */
  frameSampleCount?: number;
  /** Storage directory for clips */
  storageDir?: string;
  /** Directory for temporary frames */
  framesDir?: string;
  /** Aspect ratio for video generation */
  aspectRatio?: string;
  /** Resolution for video generation */
  resolution?: string;
  /** Maximum clips to generate (0 = indefinite) */
  maxClips?: number;
  /** Delay between clips in milliseconds */
  clipDelayMs?: number;
  /** Check for natural conclusion after each clip */
  checkConclusion?: boolean;
}

/**
 * State of the autonomous workflow
 */
export interface WorkflowState {
  status: 'idle' | 'running' | 'paused' | 'stopped' | 'error';
  currentClipNumber: number;
  totalDuration: number;
  lastPrompt: string;
  lastClipPath?: string;
  error?: string;
  startTime?: string;
}

/**
 * Progress event data
 */
interface ProgressEvent {
  type: 'started' | 'generating' | 'processing' | 'analyzing' | 'continuing' | 'completed' | 'error' | 'paused' | 'resumed' | 'stopped';
  clipNumber?: number;
  message: string;
  details?: any;
}

/**
 * Simple Autonomous Workflow class
 */
export class SimpleAutonomousWorkflow {
  private config: Required<SimpleAutonomousConfig>;
  private state: WorkflowState;
  private stopRequested = false;
  private pauseRequested = false;
  private cumulativeMoviePath: string;

  constructor(config: SimpleAutonomousConfig) {
    // Set defaults
    this.config = {
      initialPrompt: config.initialPrompt,
      clipDuration: config.clipDuration || 10,
      analysisDuration: config.analysisDuration || 3,
      frameSampleCount: config.frameSampleCount || 3,
      storageDir: config.storageDir || path.join(process.cwd(), 'storage', 'clips'),
      framesDir: config.framesDir || path.join(process.cwd(), 'storage', 'frames'),
      aspectRatio: config.aspectRatio || '16:9',
      resolution: config.resolution || '720p',
      maxClips: config.maxClips || 0,
      clipDelayMs: config.clipDelayMs || 1000,
      checkConclusion: config.checkConclusion !== undefined ? config.checkConclusion : true,
    };

    this.state = {
      status: 'idle',
      currentClipNumber: 0,
      totalDuration: 0,
      lastPrompt: this.config.initialPrompt,
    };

    this.cumulativeMoviePath = path.join(this.config.storageDir, 'cumulative-movie.mp4');

    logger.info('SimpleAutonomousWorkflow initialized', {
      initialPrompt: this.config.initialPrompt.substring(0, 100),
      clipDuration: this.config.clipDuration,
      maxClips: this.config.maxClips,
    });
  }

  /**
   * Start the autonomous generation loop
   */
  async start(): Promise<void> {
    if (this.state.status === 'running') {
      throw new Error('Workflow is already running');
    }

    logger.info('Starting SimpleAutonomousWorkflow');
    this.state.status = 'running';
    this.state.startTime = new Date().toISOString();
    this.stopRequested = false;
    this.pauseRequested = false;

    this.emitProgress({
      type: 'started',
      message: 'Autonomous workflow started',
      details: { config: this.config },
    });

    try {
      await this.generationLoop();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error('Workflow error', { error: message });
      this.state.status = 'error';
      this.state.error = message;

      this.emitProgress({
        type: 'error',
        message: 'Workflow error',
        details: { error: message },
      });
    }
  }

  /**
   * Pause the workflow (graceful pause after current clip)
   */
  async pause(): Promise<void> {
    if (this.state.status !== 'running') {
      throw new Error('Cannot pause: workflow is not running');
    }

    logger.info('Pausing workflow');
    this.pauseRequested = true;
    this.state.status = 'paused';

    this.emitProgress({
      type: 'paused',
      message: 'Workflow paused',
      details: { clipNumber: this.state.currentClipNumber },
    });
  }

  /**
   * Resume a paused workflow
   */
  async resume(): Promise<void> {
    if (this.state.status !== 'paused') {
      throw new Error('Cannot resume: workflow is not paused');
    }

    logger.info('Resuming workflow');
    this.pauseRequested = false;
    this.state.status = 'running';

    this.emitProgress({
      type: 'resumed',
      message: 'Workflow resumed',
      details: { clipNumber: this.state.currentClipNumber },
    });

    // Continue the loop
    await this.generationLoop();
  }

  /**
   * Stop the workflow
   */
  async stop(): Promise<void> {
    if (this.state.status !== 'running' && this.state.status !== 'paused') {
      throw new Error('Cannot stop: workflow is not running or paused');
    }

    logger.info('Stopping workflow');
    this.stopRequested = true;
    this.pauseRequested = false;
    this.state.status = 'stopped';

    this.emitProgress({
      type: 'stopped',
      message: 'Workflow stopped',
      details: {
        clipNumber: this.state.currentClipNumber,
        totalDuration: this.state.totalDuration,
      },
    });
  }

  /**
   * Get current workflow state
   */
  getState(): WorkflowState {
    return { ...this.state };
  }

  /**
   * The main generation loop
   */
  private async generationLoop(): Promise<void> {
    let currentPrompt = this.state.lastPrompt;

    while (
      !this.stopRequested &&
      (this.config.maxClips === 0 || this.state.currentClipNumber < this.config.maxClips)
    ) {
      // Check for pause
      if (this.pauseRequested) {
        logger.info('Workflow paused, waiting for resume');
        this.state.status = 'paused';
        return; // Exit the loop, will resume on resume() call
      }

      try {
        // Increment clip number
        this.state.currentClipNumber++;

        logger.info(`Starting clip ${this.state.currentClipNumber}`);

        // Step 1: Generate video clip
        this.emitProgress({
          type: 'generating',
          clipNumber: this.state.currentClipNumber,
          message: `Generating clip ${this.state.currentClipNumber}`,
          details: { prompt: currentPrompt.substring(0, 200) },
        });

        const clipPath = await this.generateClip(currentPrompt);
        this.state.lastClipPath = clipPath;
        this.state.totalDuration += this.config.clipDuration;

        // Step 2: Extract last N seconds for analysis
        this.emitProgress({
          type: 'processing',
          clipNumber: this.state.currentClipNumber,
          message: `Extracting ${this.config.analysisDuration}s for analysis`,
        });

        const analysisSegment = await this.extractAnalysisSegment(clipPath);

        // Step 3: Sample frames
        this.emitProgress({
          type: 'processing',
          clipNumber: this.state.currentClipNumber,
          message: `Sampling ${this.config.frameSampleCount} frames`,
        });

        const frames = await this.sampleFrames(analysisSegment);

        // Step 4: Analyze frames with Vision API
        this.emitProgress({
          type: 'analyzing',
          clipNumber: this.state.currentClipNumber,
          message: 'Analyzing frames with Grok Vision',
        });

        const analysis = await this.analyzeFrames(frames);

        // Step 5: Check for natural conclusion
        if (this.config.checkConclusion) {
          const shouldContinue = await this.shouldContinueStory(analysis);

          if (!shouldContinue) {
            logger.info('Natural conclusion detected, stopping workflow');
            this.emitProgress({
              type: 'completed',
              clipNumber: this.state.currentClipNumber,
              message: 'Natural conclusion reached',
              details: {
                totalClips: this.state.currentClipNumber,
                totalDuration: this.state.totalDuration,
              },
            });
            break;
          }
        }

        // Step 6: Generate next prompt
        this.emitProgress({
          type: 'continuing',
          clipNumber: this.state.currentClipNumber,
          message: 'Generating next prompt',
        });

        currentPrompt = await this.generateNextPrompt(currentPrompt, analysis);
        this.state.lastPrompt = currentPrompt;

        // Step 7: Add to cumulative movie
        await this.addToCumulativeMovie(clipPath);

        // Small delay between clips
        if (this.config.clipDelayMs > 0) {
          await this.sleep(this.config.clipDelayMs);
        }

      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`Error generating clip ${this.state.currentClipNumber}`, { error: message });

        this.emitProgress({
          type: 'error',
          clipNumber: this.state.currentClipNumber,
          message: `Error generating clip: ${message}`,
          details: { error: message },
        });

        // Continue to next clip on error, or stop?
        // For now, let's continue
        continue;
      }
    }

    // Check if we hit max clips
    if (this.state.currentClipNumber >= this.config.maxClips && this.config.maxClips > 0) {
      logger.info('Maximum clip count reached');
      this.emitProgress({
        type: 'completed',
        clipNumber: this.state.currentClipNumber,
        message: 'Maximum clip count reached',
        details: {
          totalClips: this.state.currentClipNumber,
          totalDuration: this.state.totalDuration,
        },
      });
    }

    this.state.status = 'idle';
    logger.info('Generation loop completed', {
      totalClips: this.state.currentClipNumber,
      totalDuration: this.state.totalDuration,
    });
  }

  /**
   * Generate a single video clip
   */
  private async generateClip(prompt: string): Promise<string> {
    logger.info('Generating video from prompt', { prompt: prompt.substring(0, 100) });

    const generation = await grokVideoService.generate({
      prompt,
      duration: this.config.clipDuration,
      aspectRatio: this.config.aspectRatio,
      resolution: this.config.resolution,
    });

    if (generation.status === 'failed') {
      throw new Error(`Video generation failed: ${generation.error}`);
    }

    // Poll until ready
    const result = await grokVideoService.pollUntilReady(generation.id);

    if (result.status !== 'completed' || !result.videoUrl) {
      throw new Error(`Video generation did not complete successfully`);
    }

    // Download to storage
    const filename = `clip-${String(this.state.currentClipNumber).padStart(4, '0')}-${Date.now()}.mp4`;
    const clipPath = await grokVideoService.downloadVideo(result.videoUrl, {
      directory: this.config.storageDir,
      filename,
    });

    logger.info('Clip generated and downloaded', { clipPath });

    return clipPath;
  }

  /**
   * Extract the last N seconds for analysis
   */
  private async extractAnalysisSegment(clipPath: string): Promise<string> {
    const outputDir = path.join(this.config.framesDir, `clip-${this.state.currentClipNumber}`);
    await fs.mkdir(outputDir, { recursive: true });

    const analysisSegmentPath = path.join(outputDir, 'analysis-segment.mp4');

    await videoProcessor.extractLastSeconds(
      clipPath,
      analysisSegmentPath,
      this.config.analysisDuration
    );

    logger.info('Analysis segment extracted', { path: analysisSegmentPath });

    return analysisSegmentPath;
  }

  /**
   * Sample frames from the analysis segment
   */
  private async sampleFrames(videoPath: string): Promise<string[]> {
    const outputDir = path.dirname(videoPath);

    const frames = await videoProcessor.extractFramesOptimized(
      videoPath,
      outputDir,
      this.config.frameSampleCount
    );

    logger.info('Frames sampled', { count: frames.length, paths: frames });

    return frames;
  }

  /**
   * Analyze frames with Grok Vision API
   */
  private async analyzeFrames(framePaths: string[]): Promise<any> {
    logger.info('Analyzing frames', { count: framePaths.length });

    const analyses = [];

    for (let i = 0; i < framePaths.length; i++) {
      const framePath = framePaths[i];

      // Read frame and convert to base64
      const frameBuffer = await fs.readFile(framePath);
      const base64 = frameBuffer.toString('base64');

      // Analyze with vision service
      const analysis = await grokVisionService.analyzeStoryElements({
        base64,
      });

      analyses.push({
        frameIndex: i,
        framePath,
        analysis,
      });
    }

    logger.info('Frame analysis completed', { count: analyses.length });

    return { frames: analyses };
  }

  /**
   * Check if the story should continue or has reached a natural conclusion
   */
  private async shouldContinueStory(analysis: any): Promise<boolean> {
    try {
      const systemPrompt = `You are a story analyst.
Analyze the provided frame descriptions to determine if the story has reached a natural conclusion.
Consider:
- Are actions completed or ongoing?
- Is there a sense of resolution or continuation?
- Are characters in a transitional or final state?

Return JSON with:
{
  "shouldContinue": true/false,
  "reason": "brief explanation",
  "confidence": 0.0-1.0
}`;

      const frameDescriptions = analysis.frames
        .map((f: any) => f.analysis.description)
        .join('\n\n');

      const response = await grokReasoningService.generateText([
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Frame descriptions:\n${frameDescriptions}` },
      ]);

      const result = JSON.parse(response);

      logger.info('Conclusion check', {
        shouldContinue: result.shouldContinue,
        reason: result.reason,
        confidence: result.confidence,
      });

      return result.shouldContinue;

    } catch (error) {
      logger.warn('Failed to check for conclusion, assuming continue', {
        error: error instanceof Error ? error.message : String(error),
      });
      return true; // Default to continue on error
    }
  }

  /**
   * Generate the next prompt based on analysis
   */
  private async generateNextPrompt(previousPrompt: string, analysis: any): Promise<string> {
    logger.info('Generating next prompt');

    const systemPrompt = `You are an expert at continuing visual stories.
Based on the previous prompt and analysis of the last frames, generate a prompt for the next 10-second video clip.
The continuation should:
- Flow naturally from what came before
- Maintain visual consistency
- Advance the story
- Be specific and descriptive
- Include action, setting, and mood details`;

    const frameDescriptions = analysis.frames
      .map((f: any) => f.analysis.description)
      .join('\n\n');

    const userPrompt = `Previous prompt: ${previousPrompt}

Analysis of last frames:
${frameDescriptions}

Generate the next video prompt (specific, descriptive, 50-150 words).`;

    const response = await grokReasoningService.generateText([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ], {
      temperature: 0.8,
      maxTokens: 500,
    });

    const nextPrompt = response.trim();

    logger.info('Next prompt generated', {
      length: nextPrompt.length,
      preview: nextPrompt.substring(0, 100),
    });

    return nextPrompt;
  }

  /**
   * Add clip to cumulative movie
   */
  private async addToCumulativeMovie(clipPath: string): Promise<void> {
    logger.info('Adding clip to cumulative movie', { clipPath });

    try {
      const tempOutputPath = path.join(
        this.config.storageDir,
        `cumulative-temp-${Date.now()}.mp4`
      );

      // Get existing clips
      const clipsDir = this.config.storageDir;
      const files = await fs.readdir(clipsDir);
      const clipFiles = files
        .filter(f => f.startsWith('clip-') && f.endsWith('.mp4') && !f.includes('cumulative'))
        .sort()
        .map(f => path.join(clipsDir, f));

      if (clipFiles.length === 1) {
        // First clip - just copy as cumulative
        await fs.copyFile(clipPath, this.cumulativeMoviePath);
      } else {
        // Concatenate all clips so far
        await videoProcessor.concatenateClips(clipFiles, tempOutputPath);

        // Replace old cumulative with new
        try {
          await fs.unlink(this.cumulativeMoviePath);
        } catch {
          // File might not exist yet
        }

        await fs.rename(tempOutputPath, this.cumulativeMoviePath);
      }

      logger.info('Cumulative movie updated', {
        path: this.cumulativeMoviePath,
        clipCount: clipFiles.length,
      });

    } catch (error) {
      logger.error('Failed to update cumulative movie', {
        error: error instanceof Error ? error.message : String(error),
      });
      // Don't throw - this is non-critical
    }
  }

  /**
   * Emit progress event via SSE
   */
  private emitProgress(event: ProgressEvent): void {
    logger.info('Progress event', {
      type: event.type,
      clipNumber: event.clipNumber,
      message: event.message,
    });

    broadcastEvent('workflow-progress', {
      workflow: 'simple-autonomous',
      timestamp: new Date().toISOString(),
      state: this.state,
      ...event,
    });
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Factory function to create and start a workflow
 */
export async function startSimpleAutonomousWorkflow(
  config: SimpleAutonomousConfig
): Promise<SimpleAutonomousWorkflow> {
  const workflow = new SimpleAutonomousWorkflow(config);
  await workflow.start();
  return workflow;
}
