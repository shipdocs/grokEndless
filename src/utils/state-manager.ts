/**
 * State Manager for GrokEndless
 * Manages application state including generation progress, stories, and sessions
 */

import { EventEmitter } from 'events';
import { StoryState, GenerationState, StoryBreakdown, VisionAnalysis } from '../types';
import { logger } from './logger';

interface StateManagerEvents {
  'state:updated': (state: StoryState) => void;
  'generation:started': () => void;
  'generation:completed': (state: StoryState) => void;
  'generation:error': (error: Error) => void;
  'scene:completed': (sceneNumber: number) => void;
  'phase:changed': (phase: GenerationState['currentPhase']) => void;
}

/**
 * State Manager class
 * Manages the entire application state with event emission for SSE updates
 */
export class StateManager extends EventEmitter {
  private state: StoryState;
  private cleanupInterval?: NodeJS.Timeout;

  constructor() {
    super();
    this.state = this.initializeState();
    this.startCleanupTimer();
  }

  /**
   * Initialize default state
   */
  private initializeState(): StoryState {
    return {
      sessionId: this.generateSessionId(),
      stories: {
        stories: [],
        metadata: {
          name: 'Default Collection',
          description: 'Default story collection',
          createdAt: new Date(),
          lastModified: new Date(),
          version: '1.0.0',
        },
      },
      generation: this.initializeGenerationState(),
      visionCache: new Map(),
      lastUpdated: new Date(),
    };
  }

  /**
   * Initialize generation state
   */
  private initializeGenerationState(): GenerationState {
    return {
      currentPhase: 'idle',
      progress: 0,
      currentScene: 0,
      totalScenes: 0,
      statusMessage: 'Ready to generate',
      lastActivity: new Date(),
      errors: [],
      metadata: {
        scenesCompleted: 0,
        scenesFailed: 0,
      },
    };
  }

  /**
   * Generate a unique session ID
   */
  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  /**
   * Get current state
   */
  getState(): StoryState {
    return { ...this.state };
  }

  /**
   * Get generation state
   */
  getGenerationState(): GenerationState {
    return { ...this.state.generation };
  }

  /**
   * Update generation state
   */
  updateGenerationState(updates: Partial<GenerationState>): void {
    const previousPhase = this.state.generation.currentPhase;

    this.state.generation = {
      ...this.state.generation,
      ...updates,
      lastActivity: new Date(),
    };
    this.state.lastUpdated = new Date();

    // Emit phase changed event if phase changed
    if (updates.currentPhase && updates.currentPhase !== previousPhase) {
      this.emit('phase:changed', updates.currentPhase);
      logger.info(`Generation phase changed: ${previousPhase} -> ${updates.currentPhase}`);
    }

    this.emit('state:updated', this.getState());
  }

  /**
   * Update progress
   */
  updateProgress(progress: number, message?: string): void {
    const clampedProgress = Math.max(0, Math.min(100, progress));
    this.updateGenerationState({
      progress: clampedProgress,
      statusMessage: message || this.state.generation.statusMessage,
    });
  }

  /**
   * Set current phase
   */
  setPhase(phase: GenerationState['currentPhase'], message?: string): void {
    this.updateGenerationState({
      currentPhase: phase,
      statusMessage: message || this.getDefaultPhaseMessage(phase),
    });
  }

  /**
   * Get default message for a phase
   */
  private getDefaultPhaseMessage(phase: GenerationState['currentPhase']): string {
    const messages: Record<GenerationState['currentPhase'], string> = {
      idle: 'Ready',
      analyzing_story: 'Analyzing story...',
      generating_scenes: 'Generating scenes...',
      processing_video: 'Processing video...',
      quality_check: 'Checking quality...',
      complete: 'Generation complete',
      error: 'An error occurred',
    };
    return messages[phase];
  }

  /**
   * Set current story
   */
  setCurrentStory(story: StoryBreakdown): void {
    this.state.currentStory = story;
    this.state.stories.activeStoryId = story.id;
    this.state.lastUpdated = new Date();

    // Add to collection if not already present
    const exists = this.state.stories.stories.some(s => s.id === story.id);
    if (!exists) {
      this.state.stories.stories.push(story);
      this.state.stories.metadata.lastModified = new Date();
    }

    this.emit('state:updated', this.getState());
    logger.info(`Current story set: ${story.title} (${story.id})`);
  }

  /**
   * Add story to collection
   */
  addStory(story: StoryBreakdown): void {
    this.state.stories.stories.push(story);
    this.state.stories.metadata.lastModified = new Date();
    this.state.lastUpdated = new Date();
    this.emit('state:updated', this.getState());
    logger.info(`Story added: ${story.title} (${story.id})`);
  }

  /**
   * Get story by ID
   */
  getStory(id: string): StoryBreakdown | undefined {
    return this.state.stories.stories.find(s => s.id === id);
  }

  /**
   * Get all stories
   */
  getAllStories(): StoryBreakdown[] {
    return [...this.state.stories.stories];
  }

  /**
   * Start a new generation
   */
  startGeneration(totalScenes: number): void {
    this.state.generation = {
      ...this.initializeGenerationState(),
      currentPhase: 'generating_scenes',
      totalScenes,
      currentScene: 0,
      metadata: {
        startTime: new Date(),
        scenesCompleted: 0,
        scenesFailed: 0,
      },
    };
    this.state.lastUpdated = new Date();

    this.emit('generation:started');
    this.emit('state:updated', this.getState());
    logger.info(`Generation started with ${totalScenes} scenes`);
  }

  /**
   * Complete current scene
   */
  completeScene(sceneNumber: number): void {
    this.state.generation.currentScene = sceneNumber + 1;
    this.state.generation.metadata!.scenesCompleted++;
    this.state.generation.progress = Math.floor(
      (this.state.generation.currentScene / this.state.generation.totalScenes) * 100
    );
    this.state.lastUpdated = new Date();

    this.emit('scene:completed', sceneNumber);
    this.emit('state:updated', this.getState());
  }

  /**
   * Mark scene as failed
   */
  failScene(sceneNumber: number, error: Error): void {
    this.state.generation.metadata!.scenesFailed++;
    this.state.generation.errors.push(error);
    this.state.lastUpdated = new Date();

    logger.error(`Scene ${sceneNumber} failed:`, error);
    this.emit('state:updated', this.getState());
  }

  /**
   * Complete generation
   */
  completeGeneration(): void {
    this.state.generation.currentPhase = 'complete';
    this.state.generation.progress = 100;
    this.state.generation.statusMessage = 'Generation complete';
    this.state.lastUpdated = new Date();

    this.emit('generation:completed', this.getState());
    this.emit('state:updated', this.getState());
    logger.info('Generation completed successfully');
  }

  /**
   * Fail generation with error
   */
  failGeneration(error: Error): void {
    this.state.generation.currentPhase = 'error';
    this.state.generation.statusMessage = `Error: ${error.message}`;
    this.state.generation.errors.push(error);
    this.state.lastUpdated = new Date();

    this.emit('generation:error', error);
    this.emit('state:updated', this.getState());
    logger.error('Generation failed:', error);
  }

  /**
   * Reset generation state
   */
  resetGeneration(): void {
    this.state.generation = this.initializeGenerationState();
    this.state.lastUpdated = new Date();
    this.emit('state:updated', this.getState());
    logger.info('Generation state reset');
  }

  /**
   * Cache vision analysis
   */
  cacheVisionAnalysis(targetId: string, analysis: VisionAnalysis): void {
    this.state.visionCache.set(targetId, analysis);
    this.state.lastUpdated = new Date();
    logger.debug(`Vision analysis cached: ${targetId}`);
  }

  /**
   * Get cached vision analysis
   */
  getCachedVisionAnalysis(targetId: string): VisionAnalysis | undefined {
    return this.state.visionCache.get(targetId);
  }

  /**
   * Clear vision cache
   */
  clearVisionCache(): void {
    this.state.visionCache.clear();
    this.state.lastUpdated = new Date();
    logger.info('Vision cache cleared');
  }

  /**
   * Reset all state
   */
  reset(): void {
    this.state = this.initializeState();
    this.emit('state:updated', this.getState());
    logger.info('State reset to initial values');
  }

  /**
   * Start cleanup timer for old cache entries
   */
  private startCleanupTimer(): void {
    // Clean up old vision cache entries every hour
    this.cleanupInterval = setInterval(() => {
      this.cleanupOldCacheEntries();
    }, 60 * 60 * 1000);
  }

  /**
   * Clean up old cache entries (older than 24 hours)
   */
  private cleanupOldCacheEntries(): void {
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours

    for (const [key, analysis] of this.state.visionCache.entries()) {
      const age = now - analysis.analyzedAt.getTime();
      if (age > maxAge) {
        this.state.visionCache.delete(key);
      }
    }

    if (this.state.visionCache.size > 0) {
      logger.debug(`Cleaned up old vision cache entries. Remaining: ${this.state.visionCache.size}`);
    }
  }

  /**
   * Cleanup and destroy state manager
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.removeAllListeners();
    logger.info('State manager destroyed');
  }

  /**
   * Get state as JSON (useful for debugging)
   */
  toJSON(): Record<string, unknown> {
    return {
      sessionId: this.state.sessionId,
      stories: this.state.stories,
      generation: this.state.generation,
      visionCacheSize: this.state.visionCache.size,
      lastUpdated: this.state.lastUpdated,
    };
  }
}

// Create and export singleton instance
export const stateManager = new StateManager();

export default StateManager;
