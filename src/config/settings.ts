// ============================================================================
// GROK ENDLESS NARRATIVE ENGINE - Configuration Settings
// ============================================================================
// This file handles loading and validating all environment variables and
// configuration settings. It provides type-safe access to all settings.
// ============================================================================

import { readFileSync } from "fs";
import { resolve } from "path";

// ============================================================================
// ENVIRONMENT VARIABLE LOADING
// ============================================================================

/**
 * Safely retrieves an environment variable with a default value
 */
function getEnv(
  key: string,
  defaultValue: string = "",
  required: boolean = false
): string {
  const value = process.env[key]?.trim() || defaultValue;

  if (required && !value) {
    throw new Error(`Required environment variable '${key}' is not set`);
  }

  return value;
}

/**
 * Retrieves a boolean environment variable
 */
function getEnvBool(
  key: string,
  defaultValue: boolean = false
): boolean {
  const value = process.env[key]?.trim().toLowerCase();
  if (!value) return defaultValue;

  return value === "true" || value === "1" || value === "yes";
}

/**
 * Retrieves a numeric environment variable
 */
function getEnvNumber(
  key: string,
  defaultValue: number,
  required: boolean = false
): number {
  const value = process.env[key]?.trim();

  if (!value) {
    if (required) {
      throw new Error(`Required environment variable '${key}' is not set`);
    }
    return defaultValue;
  }

  const parsed = Number(value);
  if (isNaN(parsed)) {
    throw new Error(
      `Environment variable '${key}' must be a number, got '${value}'`
    );
  }

  return parsed;
}

/**
 * Retrieves a numeric environment variable from a comma-separated list
 */
function getEnvNumberArray(
  key: string,
  defaultValue: number[]
): number[] {
  const value = process.env[key]?.trim();

  if (!value) return defaultValue;

  try {
    const parsed = value.split(",").map((v) => {
      const num = Number(v.trim());
      if (isNaN(num)) {
        throw new Error(`Invalid number: ${v}`);
      }
      return num;
    });
    return parsed;
  } catch (error) {
    throw new Error(
      `Environment variable '${key}' must be a comma-separated list of numbers`
    );
  }
}

/**
 * Retrieves a JSON environment variable
 */
function getEnvJSON<T>(key: string, defaultValue: T): T {
  const value = process.env[key]?.trim();

  if (!value) return defaultValue;

  try {
    return JSON.parse(value) as T;
  } catch (error) {
    throw new Error(
      `Environment variable '${key}' must be valid JSON: ${error}`
    );
  }
}

// ============================================================================
// API CONFIGURATION
// ============================================================================

interface APIConfig {
  /** Base URL for the Grok API */
  grokBaseUrl: string;
  /** API key for Grok authentication */
  grokApiKey: string;
  /** Grok API version */
  grokVersion: string;
  /** Request timeout in milliseconds */
  timeout: number;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Initial retry delay in milliseconds */
  initialRetryDelay: number;
  /** Maximum retry delay in milliseconds */
  maxRetryDelay: number;
  /** Retry backoff multiplier */
  retryBackoffMultiplier: number;
}

const apiConfig: APIConfig = {
  grokBaseUrl: getEnv("GROK_BASE_URL", "https://api.x.ai/v1", false),
  grokApiKey: getEnv("XAI_API_KEY", "", true),
  grokVersion: getEnv("GROK_API_VERSION", "2024-01-01", false),
  timeout: getEnvNumber("API_TIMEOUT", 120000, false), // 2 minutes default
  maxRetries: getEnvNumber("API_MAX_RETRIES", 3, false),
  initialRetryDelay: getEnvNumber("API_INITIAL_RETRY_DELAY", 1000, false),
  maxRetryDelay: getEnvNumber("API_MAX_RETRY_DELAY", 30000, false),
  retryBackoffMultiplier: getEnvNumber("API_RETRY_BACKOFF_MULTIPLIER", 2, false),
};

// ============================================================================
// VIDEO GENERATION SETTINGS
// ============================================================================

interface VideoGenerationSettings {
  /** Default video duration in seconds */
  defaultDuration: number;
  /** Default aspect ratio */
  defaultAspectRatio: "16:9" | "9:16" | "1:1" | "4:3";
  /** Default resolution */
  defaultResolution: "720p" | "1080p" | "4K";
  /** Default frame rate */
  defaultFps: 24 | 30 | 60;
  /** Default quality level */
  defaultQuality: "standard" | "high" | "premium";
  /** Maximum duration per video clip */
  maxDuration: number;
  /** Minimum duration per video clip */
  minDuration: number;
  /** Model to use for video generation */
  model: string;
  /** Number of generation threads */
  maxConcurrentGenerations: number;
}

const videoSettings: VideoGenerationSettings = {
  defaultDuration: getEnvNumber("VIDEO_DEFAULT_DURATION", 5, false),
  defaultAspectRatio: getEnv(
    "VIDEO_DEFAULT_ASPECT_RATIO",
    "16:9"
  ) as VideoGenerationSettings["defaultAspectRatio"],
  defaultResolution: getEnv(
    "VIDEO_DEFAULT_RESOLUTION",
    "1080p"
  ) as VideoGenerationSettings["defaultResolution"],
  defaultFps: getEnvNumber(
    "VIDEO_DEFAULT_FPS",
    30,
    false
  ) as VideoGenerationSettings["defaultFps"],
  defaultQuality: getEnv(
    "VIDEO_DEFAULT_QUALITY",
    "high"
  ) as VideoGenerationSettings["defaultQuality"],
  maxDuration: getEnvNumber("VIDEO_MAX_DURATION", 10, false),
  minDuration: getEnvNumber("VIDEO_MIN_DURATION", 3, false),
  model: getEnv("VIDEO_MODEL", "grok-2-vision", false),
  maxConcurrentGenerations: getEnvNumber(
    "VIDEO_MAX_CONCURRENT_GENERATIONS",
    3,
    false
  ),
};

// ============================================================================
// STORAGE SETTINGS
// ============================================================================

interface StorageSettings {
  /** Base directory for all storage */
  baseDir: string;
  /** Directory for generated videos */
  videosDir: string;
  /** Directory for story data */
  storiesDir: string;
  /** Directory for analysis results */
  analysisDir: string;
  /** Directory for temporary files */
  tempDir: string;
  /** Directory for logs */
  logsDir: string;
  /** Maximum storage size in bytes (0 = unlimited) */
  maxSizeBytes: number;
  /** Whether to auto-cleanup old files */
  autoCleanup: boolean;
  /** Retention period in days for auto-cleanup */
  retentionDays: number;
  /** Whether to cleanup temp files on startup */
  cleanupTempOnStartup: boolean;
}

// Get the base directory (project root)
const baseDir = process.cwd();

const storageSettings: StorageSettings = {
  baseDir,
  videosDir: resolve(baseDir, getEnv("STORAGE_VIDEOS_DIR", "storage/videos", false)),
  storiesDir: resolve(baseDir, getEnv("STORAGE_STORIES_DIR", "storage/stories", false)),
  analysisDir: resolve(baseDir, getEnv("STORAGE_ANALYSIS_DIR", "storage/analysis", false)),
  tempDir: resolve(baseDir, getEnv("STORAGE_TEMP_DIR", "storage/temp", false)),
  logsDir: resolve(baseDir, getEnv("STORAGE_LOGS_DIR", "storage/logs", false)),
  maxSizeBytes: getEnvNumber("STORAGE_MAX_SIZE_BYTES", 0, false), // 0 = unlimited
  autoCleanup: getEnvBool("STORAGE_AUTO_CLEANUP", true),
  retentionDays: getEnvNumber("STORAGE_RETENTION_DAYS", 30, false),
  cleanupTempOnStartup: getEnvBool("STORAGE_CLEANUP_TEMP_ON_STARTUP", true),
};

// ============================================================================
// STORY SETTINGS
// ============================================================================

interface StorySettings {
  /** Default target audience */
  defaultTargetAudience: string;
  /** Default genre */
  defaultGenre: string;
  /** Default tone */
  defaultTone: string;
  /** Minimum number of scenes per story */
  minScenes: number;
  /** Maximum number of scenes per story */
  maxScenes: number;
  /** Default number of scenes */
  defaultScenes: number;
  /** Minimum scene duration in seconds */
  minSceneDuration: number;
  /** Maximum scene duration in seconds */
  maxSceneDuration: number;
  /** Maximum characters allowed in a story */
  maxCharacters: number;
  /** Maximum plot points allowed in a story */
  maxPlotPoints: number;
}

const storySettings: StorySettings = {
  defaultTargetAudience: getEnv("STORY_DEFAULT_AUDIENCE", "general audience", false),
  defaultGenre: getEnv("STORY_DEFAULT_GENRE", "drama", false),
  defaultTone: getEnv("STORY_DEFAULT_TONE", "engaging", false),
  minScenes: getEnvNumber("STORY_MIN_SCENES", 3, false),
  maxScenes: getEnvNumber("STORY_MAX_SCENES", 20, false),
  defaultScenes: getEnvNumber("STORY_DEFAULT_SCENES", 8, false),
  minSceneDuration: getEnvNumber("STORY_MIN_SCENE_DURATION", 3, false),
  maxSceneDuration: getEnvNumber("STORY_MAX_SCENE_DURATION", 30, false),
  maxCharacters: getEnvNumber("STORY_MAX_CHARACTERS", 10, false),
  maxPlotPoints: getEnvNumber("STORY_MAX_PLOT_POINTS", 15, false),
};

// ============================================================================
// VISION ANALYSIS SETTINGS
// ============================================================================

interface VisionAnalysisSettings {
  /** Model to use for vision analysis */
  model: string;
  /** Number of frames to analyze per video */
  framesToAnalyze: number;
  /** Minimum quality score threshold */
  minQualityScore: number;
  /** Minimum aesthetic score threshold */
  minAestheticScore: number;
  /** Minimum technical score threshold */
  minTechnicalScore: number;
  /** Minimum narrative coherence score threshold */
  minNarrativeCoherence: number;
  /** Maximum concurrent analyses */
  maxConcurrentAnalyses: number;
  /** Whether to enable detailed frame analysis */
  detailedFrameAnalysis: boolean;
  /** Whether to extract dominant colors */
  extractColors: boolean;
  /** Whether to detect objects */
  detectObjects: boolean;
}

const visionSettings: VisionAnalysisSettings = {
  model: getEnv("VISION_MODEL", "grok-2-vision", false),
  framesToAnalyze: getEnvNumber("VISION_FRAMES_TO_ANALYZE", 5, false),
  minQualityScore: getEnvNumber("VISION_MIN_QUALITY_SCORE", 0.7, false),
  minAestheticScore: getEnvNumber("VISION_MIN_AESTHETIC_SCORE", 0.65, false),
  minTechnicalScore: getEnvNumber("VISION_MIN_TECHNICAL_SCORE", 0.65, false),
  minNarrativeCoherence: getEnvNumber("VISION_MIN_NARRATIVE_COHERENCE", 0.7, false),
  maxConcurrentAnalyses: getEnvNumber("VISION_MAX_CONCURRENT_ANALYSES", 2, false),
  detailedFrameAnalysis: getEnvBool("VISION_DETAILED_FRAME_ANALYSIS", true),
  extractColors: getEnvBool("VISION_EXTRACT_COLORS", true),
  detectObjects: getEnvBool("VISION_DETECT_OBJECTS", true),
};

// ============================================================================
// QUALITY CONTROL SETTINGS
// ============================================================================

interface QualityControlSettings {
  /** Whether quality control is enabled */
  enabled: boolean;
  /** Overall quality threshold */
  overallQualityThreshold: number;
  /** Auto-regenerate on quality fail */
  autoRegenerate: boolean;
  /** Maximum regeneration attempts */
  maxRegenerationAttempts: number;
  /** Require human approval for marginal cases */
  requireHumanApproval: boolean;
  /** Log all quality decisions */
  logDecisions: boolean;
}

const qualitySettings: QualityControlSettings = {
  enabled: getEnvBool("QUALITY_CONTROL_ENABLED", true),
  overallQualityThreshold: getEnvNumber("QUALITY_OVERALL_THRESHOLD", 0.7, false),
  autoRegenerate: getEnvBool("QUALITY_AUTO_REGENERATE", true),
  maxRegenerationAttempts: getEnvNumber("QUALITY_MAX_REGENERATION_ATTEMPTS", 3, false),
  requireHumanApproval: getEnvBool("QUALITY_REQUIRE_HUMAN_APPROVAL", false),
  logDecisions: getEnvBool("QUALITY_LOG_DECISIONS", true),
};

// ============================================================================
// RATE LIMITING SETTINGS
// ============================================================================

interface RateLimitSettings {
  /** Whether rate limiting is enabled */
  enabled: boolean;
  /** Maximum requests per minute */
  requestsPerMinute: number;
  /** Maximum requests per hour */
  requestsPerHour: number;
  /** Maximum requests per day */
  requestsPerDay: number;
  /** Maximum concurrent requests */
  maxConcurrent: number;
  /** Strategy when limit is reached */
  strategy: "reject" | "queue" | "throttle";
  /** Queue size limit (when strategy is 'queue') */
  queueMaxSize: number;
}

const rateLimitSettings: RateLimitSettings = {
  enabled: getEnvBool("RATE_LIMIT_ENABLED", true),
  requestsPerMinute: getEnvNumber("RATE_LIMIT_PER_MINUTE", 60, false),
  requestsPerHour: getEnvNumber("RATE_LIMIT_PER_HOUR", 1000, false),
  requestsPerDay: getEnvNumber("RATE_LIMIT_PER_DAY", 10000, false),
  maxConcurrent: getEnvNumber("RATE_LIMIT_MAX_CONCURRENT", 5, false),
  strategy: getEnv("RATE_LIMIT_STRATEGY", "queue") as RateLimitSettings["strategy"],
  queueMaxSize: getEnvNumber("RATE_LIMIT_QUEUE_MAX_SIZE", 100, false),
};

// ============================================================================
// LOGGING SETTINGS
// ============================================================================

interface LoggingSettings {
  /** Log level */
  level: "debug" | "info" | "warn" | "error";
  /** Whether to log to console */
  console: boolean;
  /** Whether to log to file */
  file: boolean;
  /** Maximum log file size in bytes */
  maxFileSize: number;
  /** Maximum number of log files to keep */
  maxFiles: number;
  /** Whether to include timestamps */
  timestamps: boolean;
  /** Whether to include colors in console output */
  colors: boolean;
}

const loggingSettings: LoggingSettings = {
  level: getEnv("LOG_LEVEL", "info") as LoggingSettings["level"],
  console: getEnvBool("LOG_CONSOLE", true),
  file: getEnvBool("LOG_FILE", true),
  maxFileSize: getEnvNumber("LOG_MAX_FILE_SIZE", 10485760, false), // 10MB
  maxFiles: getEnvNumber("LOG_MAX_FILES", 10, false),
  timestamps: getEnvBool("LOG_TIMESTAMPS", true),
  colors: getEnvBool("LOG_COLORS", true),
};

// ============================================================================
// AGENT SETTINGS
// ============================================================================

interface AgentSettings {
  /** Maximum time an agent can run (in milliseconds) */
  timeout: number;
  /** Default retry attempts for agent operations */
  retryAttempts: number;
  /** Retry backoff delay in milliseconds */
  retryDelay: number;
  /** Whether agents run in parallel */
  parallelAgents: boolean;
  /** Maximum parallel agents */
  maxParallelAgents: number;
}

const agentSettings: AgentSettings = {
  timeout: getEnvNumber("AGENT_TIMEOUT", 300000, false), // 5 minutes
  retryAttempts: getEnvNumber("AGENT_RETRY_ATTEMPTS", 2, false),
  retryDelay: getEnvNumber("AGENT_RETRY_DELAY", 2000, false),
  parallelAgents: getEnvBool("AGENT_PARALLEL", true),
  maxParallelAgents: getEnvNumber("AGENT_MAX_PARALLEL", 3, false),
};

// ============================================================================
// VALIDATION
// ============================================================================

/**
 * Validate all required settings
 */
function validateSettings(): void {
  const errors: string[] = [];

  // Validate API settings
  if (!apiConfig.grokApiKey) {
    errors.push("XAI_API_KEY is required");
  }

  // Validate video settings ranges
  if (videoSettings.defaultDuration < videoSettings.minDuration) {
    errors.push(
      "VIDEO_DEFAULT_DURATION must be >= VIDEO_MIN_DURATION"
    );
  }

  if (videoSettings.defaultDuration > videoSettings.maxDuration) {
    errors.push(
      "VIDEO_DEFAULT_DURATION must be <= VIDEO_MAX_DURATION"
    );
  }

  // Validate story settings ranges
  if (storySettings.minScenes > storySettings.maxScenes) {
    errors.push("STORY_MIN_SCENES must be <= STORY_MAX_SCENES");
  }

  if (storySettings.defaultScenes < storySettings.minScenes ||
      storySettings.defaultScenes > storySettings.maxScenes) {
    errors.push("STORY_DEFAULT_SCENES must be between STORY_MIN_SCENES and STORY_MAX_SCENES");
  }

  // Validate quality thresholds are between 0 and 1
  if (visionSettings.minQualityScore < 0 || visionSettings.minQualityScore > 1) {
    errors.push("VISION_MIN_QUALITY_SCORE must be between 0 and 1");
  }

  if (qualitySettings.overallQualityThreshold < 0 || qualitySettings.overallQualityThreshold > 1) {
    errors.push("QUALITY_OVERALL_THRESHOLD must be between 0 and 1");
  }

  // Validate rate limit settings
  if (rateLimitSettings.requestsPerMinute < 1) {
    errors.push("RATE_LIMIT_PER_MINUTE must be at least 1");
  }

  if (rateLimitSettings.maxConcurrent < 1) {
    errors.push("RATE_LIMIT_MAX_CONCURRENT must be at least 1");
  }

  // Throw if there are validation errors
  if (errors.length > 0) {
    throw new Error(
      "Configuration validation failed:\n" + errors.map((e) => `  - ${e}`).join("\n")
    );
  }
}

// Perform validation on module load
validateSettings();

// ============================================================================
// EXPORTED SETTINGS OBJECT
// ============================================================================

/**
 * Complete settings object containing all configuration
 */
export const settings = {
  // API configuration
  api: apiConfig,

  // Video generation settings
  video: videoSettings,

  // Storage configuration
  storage: storageSettings,

  // Story settings
  story: storySettings,

  // Vision analysis settings
  vision: visionSettings,

  // Quality control settings
  quality: qualitySettings,

  // Rate limiting settings
  rateLimit: rateLimitSettings,

  // Logging settings
  logging: loggingSettings,

  // Agent settings
  agent: agentSettings,
} as const;

// ============================================================================
// UTILITY EXPORTS
// ============================================================================

/**
 * Get all settings as a plain object (useful for debugging/logging)
 */
export function getAllSettings(): Record<string, unknown> {
  return {
    api: { ...apiConfig, grokApiKey: "***REDACTED***" },
    video: videoSettings,
    storage: storageSettings,
    story: storySettings,
    vision: visionSettings,
    quality: qualitySettings,
    rateLimit: rateLimitSettings,
    logging: loggingSettings,
    agent: agentSettings,
  };
}

/**
 * Validate that all required directories exist or can be created
 */
export function validateDirectories(): void {
  const dirs = [
    storageSettings.videosDir,
    storageSettings.storiesDir,
    storageSettings.analysisDir,
    storageSettings.tempDir,
    storageSettings.logsDir,
  ];

  // This would be implemented with actual filesystem checks
  // For now, it's a placeholder for directory validation logic
  console.log("Directories to validate:", dirs);
}

// ============================================================================
// TYPE EXPORTS
// ============================================================================

export type {
  APIConfig,
  VideoGenerationSettings,
  StorageSettings,
  StorySettings,
  VisionAnalysisSettings,
  QualityControlSettings,
  RateLimitSettings,
  LoggingSettings,
  AgentSettings,
};
