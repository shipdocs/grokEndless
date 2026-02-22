/**
 * State Manager Service
 * Handles persistence and restoration of generation state
 * Provides crash recovery and snapshot capabilities
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger';
import type {
  StoryState,
  StoryBreakdown,
  ScenePrompt,
  GenerationState,
  StoryCollection,
} from '../types';

/**
 * State file metadata
 */
interface StateFile {
  version: string;
  createdAt: string;
  updatedAt: string;
  sessionId: string;
  storyState: StoryState;
}

/**
 * Snapshot metadata
 */
interface SnapshotMetadata {
  id: string;
  sessionId: string;
  createdAt: string;
  description?: string;
  phase: GenerationState['currentPhase'];
  progress: number;
}

/**
 * Story prompt collection saved to disk
 */
interface PromptCollection {
  id: string;
  storyId: string;
  createdAt: string;
  prompts: Map<number, ScenePrompt>;
  metadata: {
    totalPrompts: number;
    totalDuration: number;
    visualStyle: string;
  };
}

/**
 * State persistence options
 */
interface SaveOptions {
  createSnapshot?: boolean;
  snapshotDescription?: string;
  backupExisting?: boolean;
}

/**
 * State load options
 */
interface LoadOptions {
  validateVersion?: boolean;
  restoreProgress?: boolean;
}

export class StateManagerService {
  private stateDir: string;
  private snapshotsDir: string;
  private storiesDir: string;
  private promptsDir: string;
  private currentSessionId: string;
  private currentState: StoryState | null = null;
  private readonly STATE_VERSION = '1.0.0';

  constructor(stateDir: string) {
    this.stateDir = stateDir;
    this.snapshotsDir = path.join(stateDir, 'snapshots');
    this.storiesDir = path.join(stateDir, 'stories');
    this.promptsDir = path.join(stateDir, 'prompts');
    this.currentSessionId = this.generateSessionId();
  }

  /**
   * Initialize state manager - create directories
   */
  async initialize(): Promise<void> {
    try {
      await fs.mkdir(this.stateDir, { recursive: true });
      await fs.mkdir(this.snapshotsDir, { recursive: true });
      await fs.mkdir(this.storiesDir, { recursive: true });
      await fs.mkdir(this.promptsDir, { recursive: true });

      logger.info('StateManager initialized', {
        stateDir: this.stateDir,
        sessionId: this.currentSessionId,
      });
    } catch (error) {
      logger.error('Failed to initialize StateManager', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Create a new story state session
   */
  async createSession(initialStory?: StoryBreakdown): Promise<StoryState> {
    this.currentSessionId = this.generateSessionId();

    const storyState: StoryState = {
      sessionId: this.currentSessionId,
      currentStory: initialStory,
      stories: {
        stories: initialStory ? [initialStory] : [],
        metadata: {
          name: 'Default Collection',
          createdAt: new Date(),
          lastModified: new Date(),
          version: this.STATE_VERSION,
        },
      },
      generation: {
        currentPhase: 'idle',
        progress: 0,
        currentScene: 0,
        totalScenes: initialStory?.sceneCount || 0,
        statusMessage: 'Session initialized',
        lastActivity: new Date(),
        errors: [],
        metadata: {
          scenesCompleted: 0,
          scenesFailed: 0,
        },
      },
      visionCache: new Map(),
      lastUpdated: new Date(),
    };

    this.currentState = storyState;

    logger.info('Created new session', {
      sessionId: this.currentSessionId,
      hasStory: !!initialStory,
    });

    return storyState;
  }

  /**
   * Save current state to disk
   */
  async saveState(options: SaveOptions = {}): Promise<string> {
    if (!this.currentState) {
      throw new Error('No active session to save. Call createSession() first.');
    }

    const stateFilePath = path.join(this.stateDir, `current-${this.currentSessionId}.json`);

    try {
      // Backup existing state if requested
      if (options.backupExisting) {
        await this.backupState(stateFilePath);
      }

      const stateFile: StateFile = {
        version: this.STATE_VERSION,
        createdAt: this.currentState.sessionId
          ? (this.currentState.lastUpdated as unknown as string)
          : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        sessionId: this.currentSessionId,
        storyState: this.serializeState(this.currentState),
      };

      await fs.writeFile(stateFilePath, JSON.stringify(stateFile, null, 2), 'utf-8');

      logger.info('State saved', {
        sessionId: this.currentSessionId,
        filePath: stateFilePath,
        phase: this.currentState.generation.currentPhase,
        progress: this.currentState.generation.progress,
      });

      // Create snapshot if requested
      if (options.createSnapshot) {
        await this.createSnapshot(options.snapshotDescription);
      }

      return stateFilePath;
    } catch (error) {
      logger.error('Failed to save state', {
        error: error instanceof Error ? error.message : String(error),
        sessionId: this.currentSessionId,
      });
      throw error;
    }
  }

  /**
   * Load state from disk
   */
  async loadState(sessionId?: string): Promise<StoryState> {
    const targetSessionId = sessionId || this.currentSessionId;
    const stateFilePath = path.join(this.stateDir, `current-${targetSessionId}.json`);

    try {
      const fileContent = await fs.readFile(stateFilePath, 'utf-8');
      const stateFile: StateFile = JSON.parse(fileContent);

      // Validate version compatibility
      if (stateFile.version !== this.STATE_VERSION) {
        logger.warn('State version mismatch', {
          fileVersion: stateFile.version,
          currentVersion: this.STATE_VERSION,
        });
      }

      const storyState = this.deserializeState(stateFile.storyState);

      this.currentSessionId = stateFile.sessionId;
      this.currentState = storyState;

      logger.info('State loaded', {
        sessionId: targetSessionId,
        phase: storyState.generation.currentPhase,
        progress: storyState.generation.progress,
      });

      return storyState;
    } catch (error) {
      logger.error('Failed to load state', {
        error: error instanceof Error ? error.message : String(error),
        sessionId: targetSessionId,
      });
      throw new Error(
        `Failed to load state for session ${targetSessionId}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Create a snapshot of current state
   */
  async createSnapshot(description?: string): Promise<SnapshotMetadata> {
    if (!this.currentState) {
      throw new Error('No active session. Call createSession() first.');
    }

    const snapshotId = this.generateSnapshotId();
    const snapshotFileName = `snapshot-${snapshotId}.json`;
    const snapshotFilePath = path.join(this.snapshotsDir, snapshotFileName);

    const snapshot: SnapshotMetadata & { state: StoryState } = {
      id: snapshotId,
      sessionId: this.currentSessionId,
      createdAt: new Date().toISOString(),
      description,
      phase: this.currentState.generation.currentPhase,
      progress: this.currentState.generation.progress,
      state: this.serializeState(this.currentState),
    };

    try {
      await fs.writeFile(snapshotFilePath, JSON.stringify(snapshot, null, 2), 'utf-8');

      logger.info('Snapshot created', {
        snapshotId,
        sessionId: this.currentSessionId,
        phase: snapshot.phase,
        progress: snapshot.progress,
      });

      // Clean up old snapshots (keep last 10)
      await this.cleanupOldSnapshots(10);

      return {
        id: snapshotId,
        sessionId: snapshot.sessionId,
        createdAt: snapshot.createdAt,
        description: snapshot.description,
        phase: snapshot.phase,
        progress: snapshot.progress,
      };
    } catch (error) {
      logger.error('Failed to create snapshot', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Restore state from a snapshot
   */
  async restoreSnapshot(snapshotId: string): Promise<StoryState> {
    const snapshotFilePath = path.join(this.snapshotsDir, `snapshot-${snapshotId}.json`);

    try {
      const fileContent = await fs.readFile(snapshotFilePath, 'utf-8');
      const snapshot = JSON.parse(fileContent) as SnapshotMetadata & { state: StoryState };

      const storyState = this.deserializeState(snapshot.state);

      this.currentSessionId = snapshot.sessionId;
      this.currentState = storyState;

      logger.info('Snapshot restored', {
        snapshotId,
        sessionId: snapshot.sessionId,
        phase: snapshot.phase,
        progress: snapshot.progress,
      });

      return storyState;
    } catch (error) {
      logger.error('Failed to restore snapshot', {
        error: error instanceof Error ? error.message : String(error),
        snapshotId,
      });
      throw new Error(
        `Failed to restore snapshot ${snapshotId}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * List all available snapshots
   */
  async listSnapshots(): Promise<SnapshotMetadata[]> {
    try {
      const files = await fs.readdir(this.snapshotsDir);
      const snapshotFiles = files.filter((f) => f.startsWith('snapshot-') && f.endsWith('.json'));

      const snapshots: SnapshotMetadata[] = [];

      for (const file of snapshotFiles) {
        try {
          const filePath = path.join(this.snapshotsDir, file);
          const content = await fs.readFile(filePath, 'utf-8');
          const snapshot = JSON.parse(content) as SnapshotMetadata & { state: unknown };

          snapshots.push({
            id: snapshot.id,
            sessionId: snapshot.sessionId,
            createdAt: snapshot.createdAt,
            description: snapshot.description,
            phase: snapshot.phase,
            progress: snapshot.progress,
          });
        } catch (error) {
          logger.warn('Failed to read snapshot file', { file });
        }
      }

      // Sort by creation date (newest first)
      snapshots.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return snapshots;
    } catch (error) {
      logger.error('Failed to list snapshots', {
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  /**
   * Save story collection to disk
   */
  async saveStoryCollection(collection: StoryCollection): Promise<string> {
    const collectionId = collection.metadata.name.replace(/[^a-z0-9]/gi, '-').toLowerCase();
    const collectionFilePath = path.join(this.storiesDir, `${collectionId}.json`);

    try {
      await fs.writeFile(collectionFilePath, JSON.stringify(collection, null, 2), 'utf-8');

      logger.info('Story collection saved', {
        collectionId,
        storyCount: collection.stories.length,
      });

      return collectionFilePath;
    } catch (error) {
      logger.error('Failed to save story collection', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Load story collection from disk
   */
  async loadStoryCollection(collectionId: string): Promise<StoryCollection> {
    const collectionFilePath = path.join(this.storiesDir, `${collectionId}.json`);

    try {
      const fileContent = await fs.readFile(collectionFilePath, 'utf-8');
      const collection = JSON.parse(fileContent) as StoryCollection;

      logger.info('Story collection loaded', {
        collectionId,
        storyCount: collection.stories.length,
      });

      return collection;
    } catch (error) {
      logger.error('Failed to load story collection', {
        error: error instanceof Error ? error.message : String(error),
        collectionId,
      });
      throw error;
    }
  }

  /**
   * Save prompt collection to disk
   */
  async savePromptCollection(
    storyId: string,
    prompts: Map<number, ScenePrompt>,
    metadata?: Partial<PromptCollection['metadata']>
  ): Promise<string> {
    const promptCollectionId = `${storyId}-${Date.now()}`;
    const promptFilePath = path.join(this.promptsDir, `${promptCollectionId}.json`);

    const collection: PromptCollection = {
      id: promptCollectionId,
      storyId,
      createdAt: new Date().toISOString(),
      prompts,
      metadata: {
        totalPrompts: prompts.size,
        totalDuration: Array.from(prompts.values()).reduce((sum, p) => sum + p.duration, 0),
        visualStyle: '',
        ...metadata,
      },
    };

    try {
      // Convert Map to object for JSON serialization
      const promptsObject: Record<number, ScenePrompt> = {};
      prompts.forEach((value, key) => {
        promptsObject[key] = value;
      });

      const serializableCollection = {
        ...collection,
        prompts: promptsObject,
      };

      await fs.writeFile(promptFilePath, JSON.stringify(serializableCollection, null, 2), 'utf-8');

      logger.info('Prompt collection saved', {
        collectionId: promptCollectionId,
        storyId,
        promptCount: prompts.size,
      });

      return promptFilePath;
    } catch (error) {
      logger.error('Failed to save prompt collection', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Load prompt collection from disk
   */
  async loadPromptCollection(collectionId: string): Promise<PromptCollection> {
    const promptFilePath = path.join(this.promptsDir, `${collectionId}.json`);

    try {
      const fileContent = await fs.readFile(promptFilePath, 'utf-8');
      const collection = JSON.parse(fileContent) as PromptCollection & {
        prompts: Record<number, ScenePrompt>;
      };

      // Convert object back to Map
      const promptsMap = new Map<number, ScenePrompt>();
      Object.entries(collection.prompts).forEach(([key, value]) => {
        promptsMap.set(parseInt(key, 10), value);
      });

      logger.info('Prompt collection loaded', {
        collectionId,
        storyId: collection.storyId,
        promptCount: promptsMap.size,
      });

      return {
        ...collection,
        prompts: promptsMap,
      };
    } catch (error) {
      logger.error('Failed to load prompt collection', {
        error: error instanceof Error ? error.message : String(error),
        collectionId,
      });
      throw error;
    }
  }

  /**
   * Update generation progress
   */
  updateGenerationProgress(update: Partial<GenerationState>): void {
    if (!this.currentState) {
      logger.warn('Cannot update progress: no active session');
      return;
    }

    this.currentState.generation = {
      ...this.currentState.generation,
      ...update,
      lastActivity: new Date(),
    };
    this.currentState.lastUpdated = new Date();

    logger.debug('Generation progress updated', {
      phase: this.currentState.generation.currentPhase,
      progress: this.currentState.generation.progress,
      currentScene: this.currentState.generation.currentScene,
    });
  }

  /**
   * Get current state
   */
  getCurrentState(): StoryState | null {
    return this.currentState;
  }

  /**
   * Get current session ID
   */
  getSessionId(): string {
    return this.currentSessionId;
  }

  /**
   * Clear current state (cleanup)
   */
  async clearState(): Promise<void> {
    if (!this.currentState) {
      return;
    }

    logger.info('Clearing current state', {
      sessionId: this.currentSessionId,
    });

    this.currentState = null;
    this.currentSessionId = this.generateSessionId();
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    return `session-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * Generate unique snapshot ID
   */
  private generateSnapshotId(): string {
    return `snap-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * Serialize state for storage (handle Maps and Dates)
   */
  private serializeState(state: StoryState): any {
    return {
      ...state,
      visionCache: Array.from(state.visionCache.entries()),
      lastUpdated: state.lastUpdated instanceof Date ? state.lastUpdated.toISOString() : state.lastUpdated,
      generation: {
        ...state.generation,
        lastActivity: state.generation.lastActivity instanceof Date
          ? state.generation.lastActivity.toISOString()
          : state.generation.lastActivity,
        metadata: {
          ...state.generation.metadata,
          startTime: state.generation.metadata.startTime instanceof Date
            ? state.generation.metadata.startTime.toISOString()
            : state.generation.metadata.startTime,
          estimatedCompletionTime: state.generation.metadata.estimatedCompletionTime instanceof Date
            ? state.generation.metadata.estimatedCompletionTime.toISOString()
            : state.generation.metadata.estimatedCompletionTime,
        },
      },
      stories: {
        ...state.stories,
        metadata: {
          ...state.stories.metadata,
          createdAt: state.stories.metadata.createdAt instanceof Date
            ? state.stories.metadata.createdAt.toISOString()
            : state.stories.metadata.createdAt,
          lastModified: state.stories.metadata.lastModified instanceof Date
            ? state.stories.metadata.lastModified.toISOString()
            : state.stories.metadata.lastModified,
        },
        stories: state.stories.stories.map(story => ({
          ...story,
          createdAt: story.createdAt instanceof Date ? story.createdAt.toISOString() : story.createdAt,
          updatedAt: story.updatedAt instanceof Date ? story.updatedAt.toISOString() : story.updatedAt,
        })),
      },
      currentStory: state.currentStory ? {
        ...state.currentStory,
        createdAt: state.currentStory.createdAt instanceof Date
          ? state.currentStory.createdAt.toISOString()
          : state.currentStory.createdAt,
        updatedAt: state.currentStory.updatedAt instanceof Date
          ? state.currentStory.updatedAt.toISOString()
          : state.currentStory.updatedAt,
      } : undefined,
    };
  }

  /**
   * Deserialize state from storage (convert back to Maps and Dates)
   */
  private deserializeState(serialized: any): StoryState {
    return {
      ...serialized,
      visionCache: new Map(serialized.visionCache || []),
      lastUpdated: new Date(serialized.lastUpdated),
      generation: {
        ...serialized.generation,
        lastActivity: new Date(serialized.generation.lastActivity),
        metadata: {
          ...serialized.generation.metadata,
          startTime: serialized.generation.metadata.startTime
            ? new Date(serialized.generation.metadata.startTime)
            : undefined,
          estimatedCompletionTime: serialized.generation.metadata.estimatedCompletionTime
            ? new Date(serialized.generation.metadata.estimatedCompletionTime)
            : undefined,
        },
      },
      stories: {
        ...serialized.stories,
        metadata: {
          ...serialized.stories.metadata,
          createdAt: new Date(serialized.stories.metadata.createdAt),
          lastModified: new Date(serialized.stories.metadata.lastModified),
        },
        stories: (serialized.stories.stories || []).map((story: any) => ({
          ...story,
          createdAt: new Date(story.createdAt),
          updatedAt: new Date(story.updatedAt),
        })),
      },
      currentStory: serialized.currentStory ? {
        ...serialized.currentStory,
        createdAt: new Date(serialized.currentStory.createdAt),
        updatedAt: new Date(serialized.currentStory.updatedAt),
      } : undefined,
    };
  }

  /**
   * Backup existing state file
   */
  private async backupState(filePath: string): Promise<void> {
    try {
      await fs.access(filePath);
      const backupPath = `${filePath}.backup.${Date.now()}`;
      await fs.copyFile(filePath, backupPath);
      logger.debug('State backed up', { backupPath });
    } catch (error) {
      // File doesn't exist, no backup needed
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
  }

  /**
   * Clean up old snapshots, keeping only the most recent ones
   */
  private async cleanupOldSnapshots(keepCount: number): Promise<void> {
    try {
      const files = await fs.readdir(this.snapshotsDir);
      const snapshotFiles = files
        .filter((f) => f.startsWith('snapshot-') && f.endsWith('.json'))
        .map((f) => ({
          name: f,
          path: path.join(this.snapshotsDir, f),
        }));

      if (snapshotFiles.length <= keepCount) {
        return;
      }

      // Get file stats and sort by modification time
      const fileStats = await Promise.all(
        snapshotFiles.map(async (f) => ({
          ...f,
          mtime: (await fs.stat(f.path)).mtime,
        }))
      );

      // Sort by modification time (oldest first)
      fileStats.sort((a, b) => a.mtime.getTime() - b.mtime.getTime());

      // Delete oldest files
      const filesToDelete = fileStats.slice(0, fileStats.length - keepCount);
      for (const file of filesToDelete) {
        try {
          await fs.unlink(file.path);
          logger.debug('Old snapshot deleted', { file: file.name });
        } catch (error) {
          logger.warn('Failed to delete old snapshot', { file: file.name });
        }
      }

      logger.info('Old snapshots cleaned up', {
        deletedCount: filesToDelete.length,
        remainingCount: keepCount,
      });
    } catch (error) {
      logger.error('Failed to cleanup old snapshots', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

// Create singleton instance
export const stateManager = new StateManagerService(
  process.env.STATE_DIR || path.join(process.cwd(), 'storage', 'state')
);
