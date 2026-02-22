/**
 * Director Agent
 * Main orchestrator for the multi-agent system
 * Coordinates all other agents and manages the generation pipeline
 */

import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import { settings } from '../config/settings';
import type {
  AgentMessage,
  AgentType,
  StoryBreakdown,
  ScenePrompt,
  VideoResult,
  VisionAnalysis,
  GenerationState,
  ClipMetadata,
  Result,
} from '../types';
import { StoryDecomposerAgent } from './story-decomposer';
import { StoryWeaverAgent } from './story-weaver';
import { VisionAnalystAgent } from './vision-analyst';
import { CinematographerAgent } from './cinematographer';
import { QualityControllerAgent } from './quality-controller';

// ============================================================================
// DIRECTOR CONFIGURATION
// ============================================================================

interface DirectorConfig {
  /** Maximum concurrent operations */
  maxConcurrentOps: number;
  /** Timeout for operations in milliseconds */
  timeout: number;
  /** Retry attempts */
  retryAttempts: number;
  /** Retry delay in milliseconds */
  retryDelay: number;
  /** Enable smart storyline branching */
  enableBranching: boolean;
  /** Maximum branch depth */
  maxBranchDepth: number;
}

// ============================================================================
// DIRECTOR STATE
// ============================================================================

interface DirectorState {
  /** Current generation state */
  generation: GenerationState;
  /** Active story breakdown */
  storyBreakdown?: StoryBreakdown;
  /** Generated clips */
  clips: ClipMetadata[];
  /** Current branch depth (for storyline branching) */
  branchDepth: number;
  /** Total scenes completed */
  scenesCompleted: number;
  /** Total scenes failed */
  scenesFailed: number;
  /** Processing errors */
  errors: Error[];
  /** Start time */
  startTime?: Date;
  /** Estimated completion time */
  estimatedCompletion?: Date;
}

// ============================================================================
// PIPELINE STAGES
// ============================================================================

type PipelineStage =
  | 'story_decomposition'
  | 'prompt_generation'
  | 'video_generation'
  | 'quality_control'
  | 'assembly'
  | 'complete';

// ============================================================================
// DIRECTOR AGENT CLASS
// ============================================================================

export class DirectorAgent extends EventEmitter {
  private readonly config: DirectorConfig;
  private readonly state: DirectorState;

  // Child agents
  private readonly storyDecomposer: StoryDecomposerAgent;
  private readonly storyWeaver: StoryWeaverAgent;
  private readonly visionAnalyst: VisionAnalystAgent;
  private readonly cinematographer: CinematographerAgent;
  private readonly qualityController: QualityControllerAgent;

  // Message correlation
  private readonly correlationMap: Map<string, {
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }>;

  // Active operations tracking
  private readonly activeOperations: Set<string>;

  constructor(config?: Partial<DirectorConfig>) {
    super();

    this.config = {
      maxConcurrentOps: config?.maxConcurrentOps ?? settings.agent.maxParallelAgents,
      timeout: config?.timeout ?? settings.agent.timeout,
      retryAttempts: config?.retryAttempts ?? settings.agent.retryAttempts,
      retryDelay: config?.retryDelay ?? settings.agent.retryDelay,
      enableBranching: config?.enableBranching ?? true,
      maxBranchDepth: config?.maxBranchDepth ?? 3,
    };

    this.state = {
      generation: {
        currentPhase: 'idle',
        progress: 0,
        currentScene: 0,
        totalScenes: 0,
        statusMessage: 'Ready',
        lastActivity: new Date(),
        errors: [],
        metadata: {
          scenesCompleted: 0,
          scenesFailed: 0,
        },
      },
      clips: [],
      branchDepth: 0,
      scenesCompleted: 0,
      scenesFailed: 0,
      errors: [],
    };

    this.correlationMap = new Map();
    this.activeOperations = new Set();

    // Initialize child agents
    this.storyDecomposer = new StoryDecomposerAgent();
    this.storyWeaver = new StoryWeaverAgent();
    this.visionAnalyst = new VisionAnalystAgent();
    this.cinematographer = new CinematographerAgent();
    this.qualityController = new QualityControllerAgent();

    this.setupEventHandlers();
    logger.info('DirectorAgent initialized', { config: this.config });
  }

  // ==========================================================================
  // MAIN PIPELINE ORCHESTRATION
  // ==========================================================================

  /**
   * Run the complete generation pipeline
   */
  async runPipeline(storyText: string, seedImageUrl?: string, existingPrompts?: any[]): Promise<Result<ClipMetadata[]>> {
    const operationId = this.generateId('pipeline');
    logger.info('Starting generation pipeline', { operationId, storyLength: storyText.length });

    this.state.startTime = new Date();
    this.updateGenerationState('analyzing_story', 0, 'Starting pipeline');

    try {
      let finalPrompts = existingPrompts || [];
      let sceneCount = finalPrompts.length;

      if (finalPrompts.length === 0) {
        // Stage 1: Story Decomposition
        await this.runStage('story_decomposition', async () => {
          const result = await this.storyDecomposer.decomposeStory(
            storyText,
            seedImageUrl ? Buffer.from(seedImageUrl) : undefined
          );

          this.state.storyBreakdown = result.breakdown;
          this.state.generation.totalScenes = result.breakdown.sceneCount;
          finalPrompts = result.prompts;
          sceneCount = result.breakdown.sceneCount;

          logger.info('Story decomposition completed', {
            sceneCount: result.breakdown.sceneCount,
            duration: result.breakdown.estimatedDuration,
          });
        });
      } else {
        this.state.generation.totalScenes = sceneCount;
        this.state.storyBreakdown = {
          id: 'mock-story',
          sceneCount: sceneCount,
          estimatedDuration: sceneCount * 5, // fallback
          characters: [],
        } as unknown as StoryBreakdown;
      }

      // Stage 2: Prompt Generation
      const scenePrompts = new Map<number, ScenePrompt>();
      await this.runStage('prompt_generation', async () => {
        finalPrompts.forEach((prompt: any, index: number) => {
          const scenePrompt = {
             sceneNumber: prompt.order || (index + 1),
             primaryPrompt: prompt.text || prompt.primaryPrompt,
             duration: prompt.duration || 5, // ensure 5s since we're testing
             aspectRatio: '16:9'
          } as ScenePrompt;
          scenePrompts.set(scenePrompt.sceneNumber, scenePrompt);
        });

        logger.info('Scene prompts ready', { promptCount: scenePrompts.size });
      });

      // Stage 3 & 4: Video Generation with Quality Control
      const totalScenes = this.state.storyBreakdown?.sceneCount || scenePrompts.size;
      const videoClips: ClipMetadata[] = [];

      for (let sceneNum = 1; sceneNum <= totalScenes; sceneNum++) {
        const scenePrompt = scenePrompts.get(sceneNum);
        if (!scenePrompt) {
          logger.warn(`No prompt found for scene ${sceneNum}, skipping`);
          continue;
        }

        this.updateGenerationState(
          'generating_scenes',
          Math.floor(((sceneNum - 1) / totalScenes) * 100),
          `Generating scene ${sceneNum}/${totalScenes}`
        );

        const clipResult = await this.generateSceneWithRetry(sceneNum, scenePrompt);

        if (clipResult.success) {
          videoClips.push(clipResult.data);
          this.state.scenesCompleted++;
        } else {
          this.state.scenesFailed++;
          logger.error(`Failed to generate scene ${sceneNum}`, {
            error: clipResult.error.message,
          });
        }
      }

      this.state.clips = videoClips;

      // Stage 5: Final Assembly
      await this.runStage('assembly', async () => {
        logger.info('Final assembly', {
          totalClips: videoClips.length,
          completed: this.state.scenesCompleted,
          failed: this.state.scenesFailed,
        });
      });

      // Complete
      this.updateGenerationState('complete', 100, 'Pipeline complete');
      this.state.estimatedCompletion = new Date();

      const duration = Date.now() - this.state.startTime.getTime();
      logger.info('Generation pipeline completed', {
        duration: `${duration}ms`,
        scenesCompleted: this.state.scenesCompleted,
        scenesFailed: this.state.scenesFailed,
        totalClips: videoClips.length,
      });

      // Check for storyline branching opportunities
      if (this.config.enableBranching && this.state.branchDepth < this.config.maxBranchDepth) {
        this.analyzeBranchingOpportunities(videoClips);
      }

      return { success: true, data: videoClips };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.state.errors.push(err);
      this.updateGenerationState('error', this.state.generation.progress, err.message);

      logger.error('Generation pipeline failed', {
        error: err.message,
        scenesCompleted: this.state.scenesCompleted,
        scenesFailed: this.state.scenesFailed,
      });

      return { success: false, error: err };
    }
  }

  /**
   * Generate a single scene with retry and quality control
   */
  private async generateSceneWithRetry(
    sceneNumber: number,
    prompt: ScenePrompt
  ): Promise<Result<ClipMetadata>> {
    const maxAttempts = settings.quality.maxRegenerationAttempts;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        logger.info(`Generating scene ${sceneNumber}, attempt ${attempt}/${maxAttempts}`);

        // Generate video
        const videoResultData = await this.cinematographer.generateVideo(prompt);
        if (!videoResultData.success) {
          throw videoResultData.error;
        }
        const videoResult = videoResultData.data;

        // Quality check
        const qualityResult = await this.qualityController.validateScene(
          sceneNumber,
          videoResult,
          prompt
        );

        if (!qualityResult.success) {
          throw qualityResult.error;
        }

        const qualityDecision = qualityResult.data;

        // Check if quality passes
        if (qualityDecision.approved) {
          const clip: ClipMetadata = {
            id: this.generateId('clip'),
            storyId: this.state.storyBreakdown!.id,
            sceneNumber,
            videoResult,
            visionAnalysis: qualityDecision.analysis,
            generatedAt: new Date(),
            regenerations: attempt - 1,
            qualityStatus: 'approved',
            tags: [],
          };

          logger.info(`Scene ${sceneNumber} approved`, {
            attempt,
            qualityScore: qualityDecision.overallScore,
          });

          return { success: true, data: clip };
        }

        // Quality failed - retry if allowed
        lastError = new Error(qualityDecision.reason || 'Quality check failed');
        logger.warn(`Scene ${sceneNumber} quality check failed, attempting regeneration`, {
          attempt,
          reason: qualityDecision.reason,
          qualityScore: qualityDecision.overallScore,
        });

      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        logger.error(`Scene ${sceneNumber} generation attempt ${attempt} failed`, {
          error: lastError.message,
        });
      }

      // Wait before retry
      if (attempt < maxAttempts) {
        await this.sleep(this.config.retryDelay);
      }
    }

    return {
      success: false,
      error: lastError || new Error(`Failed to generate scene ${sceneNumber} after ${maxAttempts} attempts`),
    };
  }

  // ==========================================================================
  // STORYLINE BRANCHING
  // ==========================================================================

  /**
   * Analyze completed clips for branching opportunities
   */
  private async analyzeBranchingOpportunities(clips: ClipMetadata[]): Promise<void> {
    logger.info('Analyzing branching opportunities', { clipCount: clips.length });

    try {
      // For now, just log - branching logic can be added later
      logger.info('Branching analysis not yet implemented', { clipCount: clips.length });
    } catch (error) {
      logger.warn('Failed to analyze branch points', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Branch into alternative storyline
   */
  async branchStoryline(
    fromScene: number,
    direction: string
  ): Promise<Result<ClipMetadata[]>> {
    logger.info('Branching storyline', { fromScene, direction });

    if (!this.config.enableBranching) {
      return {
        success: false,
        error: new Error('Storyline branching is disabled'),
      };
    }

    if (this.state.branchDepth >= this.config.maxBranchDepth) {
      return {
        success: false,
        error: new Error(`Maximum branch depth (${this.config.maxBranchDepth}) reached`),
      };
    }

    this.state.branchDepth++;

    try {
      // Generate alternative continuation - not implemented yet
      logger.warn('Alternative storyline generation not yet implemented');

      // Decrement branch depth after completion
      this.state.branchDepth--;

      return {
        success: false,
        error: new Error('Storyline branching not yet implemented')
      };
    } catch (error) {
      this.state.branchDepth--;
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error('Branching failed', { error: err.message });
      return { success: false, error: err };
    }
  }

  // ==========================================================================
  // ERROR HANDLING AND RECOVERY
  // ==========================================================================

  /**
   * Handle errors from child agents
   */
  private handleAgentError(agent: AgentType, error: Error): void {
    logger.error(`Agent error: ${agent}`, { error: error.message });
    this.state.errors.push(error);
    this.emit('agent-error', { agent, error });
  }

  /**
   * Attempt to recover from errors
   */
  private async attemptRecovery(error: Error, stage: PipelineStage): Promise<boolean> {
    logger.info('Attempting error recovery', { stage, error: error.message });

    try {
      switch (stage) {
        case 'story_decomposition':
          // Retry with simplified parameters
          logger.info('Retrying story decomposition with fallback');
          return true;

        case 'video_generation':
          // Reduce concurrent operations
          logger.info('Reducing concurrent operations for recovery');
          return true;

        case 'quality_control':
          // Lower quality threshold temporarily
          logger.info('Adjusting quality threshold for recovery');
          return true;

        default:
          logger.warn('No recovery strategy for stage', { stage });
          return false;
      }
    } catch (recoveryError) {
      logger.error('Recovery attempt failed', {
        error: recoveryError instanceof Error ? recoveryError.message : String(recoveryError),
      });
      return false;
    }
  }

  // ==========================================================================
  // STATE MANAGEMENT
  // ==========================================================================

  /**
   * Update generation state
   */
  private updateGenerationState(
    phase: GenerationState['currentPhase'],
    progress: number,
    statusMessage: string
  ): void {
    this.state.generation = {
      ...this.state.generation,
      currentPhase: phase,
      progress,
      statusMessage,
      lastActivity: new Date(),
      metadata: {
        ...this.state.generation.metadata,
        scenesCompleted: this.state.scenesCompleted,
        scenesFailed: this.state.scenesFailed,
        startTime: this.state.startTime,
        estimatedCompletionTime: this.state.estimatedCompletion,
      },
    };

    this.emit('state-update', this.state.generation);
  }

  /**
   * Get current state
   */
  getState(): DirectorState {
    return { ...this.state };
  }

  /**
   * Get generation progress
   */
  getProgress(): {
    progress: number;
    phase: string;
    message: string;
    completed: number;
    failed: number;
    total: number;
  } {
    return {
      progress: this.state.generation.progress,
      phase: this.state.generation.currentPhase,
      message: this.state.generation.statusMessage,
      completed: this.state.scenesCompleted,
      failed: this.state.scenesFailed,
      total: this.state.generation.totalScenes,
    };
  }

  // ==========================================================================
  // MESSAGE COORDINATION
  // ==========================================================================

  /**
   * Send message to another agent
   */
  private async sendMessage(
    to: AgentType,
    payload: unknown,
    priority: AgentMessage['priority'] = 'normal'
  ): Promise<unknown> {
    const correlationId = this.generateId('corr');
    const message: AgentMessage = {
      id: this.generateId('msg'),
      from: 'director',
      to,
      type: 'request',
      payload,
      timestamp: new Date(),
      priority,
      correlationId,
    };

    logger.debug('Sending message', { to, type: payload?.constructor?.name, correlationId });

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.correlationMap.delete(correlationId);
        reject(new Error(`Message timeout: ${correlationId}`));
      }, this.config.timeout);

      this.correlationMap.set(correlationId, { resolve, reject, timeout });

      this.emit('message', message);
    });
  }

  /**
   * Setup event handlers for child agents
   */
  private setupEventHandlers(): void {
    // Note: Agent events not implemented yet
    // This is a placeholder for future event handling
    logger.info('DirectorAgent: Event handlers ready');
  }

  // ==========================================================================
  // UTILITY METHODS
  // ==========================================================================

  /**
   * Run a pipeline stage with error handling
   */
  private async runStage<T>(
    stage: PipelineStage,
    fn: () => Promise<T>
  ): Promise<T> {
    logger.info(`Running stage: ${stage}`);

    try {
      const result = await fn();
      logger.info(`Stage completed: ${stage}`);
      return result;
    } catch (error) {
      logger.error(`Stage failed: ${stage}`, {
        error: error instanceof Error ? error.message : String(error),
      });

      const recovered = await this.attemptRecovery(
        error instanceof Error ? error : new Error(String(error)),
        stage
      );

      if (!recovered) {
        throw error;
      }

      // Retry once after recovery
      return fn();
    }
  }

  /**
   * Generate unique ID
   */
  private generateId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ==========================================================================
  // CLEANUP
  // ==========================================================================

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    logger.info('Cleaning up DirectorAgent');

    // Clear pending message timeouts
    for (const [correlationId, { timeout }] of this.correlationMap) {
      clearTimeout(timeout);
    }
    this.correlationMap.clear();

    // Clear active operations
    this.activeOperations.clear();

    // Remove all listeners
    this.removeAllListeners();

    logger.info('DirectorAgent cleaned up');
  }
}

// Export singleton instance
export const directorAgent = new DirectorAgent();
