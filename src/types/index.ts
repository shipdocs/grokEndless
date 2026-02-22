// ============================================================================
// GROK ENDLESS NARRATIVE ENGINE - Type Definitions
// ============================================================================
// This file contains all TypeScript interfaces and types used throughout
// the application. All types are strongly typed for maximum type safety.
// ============================================================================

// ============================================================================
// VIDEO GENERATION TYPES
// ============================================================================

/**
 * Configuration options for video generation
 */
export interface VideoOptions {
  /** Duration in seconds (default: 5) */
  duration?: number;
  /** Aspect ratio (default: "16:9") */
  aspectRatio?: "16:9" | "9:16" | "1:1" | "4:3";
  /** Resolution (default: "1080p") */
  resolution?: "720p" | "1080p" | "4K";
  /** Frame rate (default: 30) */
  fps?: 24 | 30 | 60;
  /** Video quality level (default: "high") */
  quality?: "standard" | "high" | "premium";
  /** Whether to include audio (default: false) */
  includeAudio?: boolean;
  /** Custom generation parameters */
  customParams?: Record<string, unknown>;
  /** Image URL for image-to-video generation */
  imageUrl?: string;
}

/**
 * Result returned from video generation
 */
export interface VideoResult {
  /** Unique identifier for the generated video */
  id: string;
  /** Local file path to the generated video */
  filePath: string;
  /** URL where the video can be accessed */
  url?: string;
  /** Video duration in seconds */
  duration: number;
  /** Video width in pixels */
  width: number;
  /** Video height in pixels */
  height: number;
  /** File size in bytes */
  sizeBytes: number;
  /** Timestamp when video was created */
  createdAt: Date;
  /** Prompt used to generate the video */
  prompt: string;
  /** Options used for generation */
  options: VideoOptions;
  /** Generation metadata */
  metadata: {
    model: string;
    processingTime: number;
    success: boolean;
    errorMessage?: string;
  };
}

/**
 * Analysis data for a single video frame
 */
export interface FrameAnalysis {
  /** Frame timestamp in seconds */
  timestamp: number;
  /** Frame number in the video */
  frameNumber: number;
  /** Visual quality score (0-1) */
  qualityScore: number;
  /** Dominant colors in the frame (hex codes) */
  dominantColors: string[];
  /** Detected objects in the frame */
  objects: {
    name: string;
    confidence: number;
    boundingBox?: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
  }[];
  /** Scene brightness (0-1, where 1 is brightest) */
  brightness: number;
  /** Detected scene type */
  sceneType?: string;
  /** Any detected issues or anomalies */
  issues?: string[];
  /** Scene description */
  sceneDescription?: string;
  /** Mood/Atmosphere */
  mood?: string;
  /** Setting/Location */
  setting?: string;
  /** Characters present */
  characters?: string[];
  /** Actions occurring */
  actions?: string[];
  /** Visual elements */
  visualElements?: string[];
  /** Suggested next scenes */
  suggestedNextScenes?: string[];
  /** Number of frames analyzed */
  framesAnalyzed?: number;
}

/**
 * Complete vision analysis of a video or frame
 */
export interface VisionAnalysis {
  /** Unique identifier for this analysis */
  id: string;
  /** ID of the video/scene being analyzed */
  targetId: string;
  /** Timestamp when analysis was performed */
  analyzedAt: Date;
  /** Overall visual quality score (0-1) */
  overallQualityScore: number;
  /** Aesthetic quality score (0-1) */
  aestheticScore: number;
  /** Technical quality score (0-1) */
  technicalScore: number;
  /** Narrative coherence score (0-1) */
  narrativeCoherence: number;
  /** Individual frame analyses */
  frames: FrameAnalysis[];
  /** Overall scene description */
  sceneDescription: string;
  /** Mood and atmosphere */
  moodAndAtmosphere: {
    primary: string;
    secondary?: string;
    confidence: number;
  };
  /** Cinematographic analysis */
  cinematography: {
    composition: string;
    lighting: string;
    colorPalette: string[];
    cameraMovement?: string;
    shotType?: string;
  };
  /** Recommended improvements */
  recommendations: string[];
  /** Pass/fail status for quality control */
  qualityStatus: "pass" | "fail" | "review";
}

// ============================================================================
// STATE MANAGEMENT TYPES
// ============================================================================

/**
 * State of the video generation process
 */
export interface GenerationState {
  /** Current phase of generation */
  currentPhase:
    | "idle"
    | "analyzing_story"
    | "generating_scenes"
    | "processing_video"
    | "quality_check"
    | "complete"
    | "error";
  /** Progress percentage (0-100) */
  progress: number;
  /** Current scene being generated (0-indexed) */
  currentScene: number;
  /** Total number of scenes to generate */
  totalScenes: number;
  /** Status message for UI display */
  statusMessage: string;
  /** Timestamp of last activity */
  lastActivity: Date;
  /** Any errors that have occurred */
  errors: Error[];
  /** Metadata about current operation */
  metadata: {
    startTime?: Date;
    estimatedCompletionTime?: Date;
    scenesCompleted: number;
    scenesFailed: number;
  };
}

/**
 * State of story processing and generation
 */
export interface StoryState {
  /** Unique identifier for this story session */
  sessionId: string;
  /** Current story being processed */
  currentStory?: StoryBreakdown;
  /** All stories in the collection */
  stories: StoryCollection;
  /** Generation state */
  generation: GenerationState;
  /** Vision analysis cache */
  visionCache: Map<string, VisionAnalysis>;
  /** Timestamp of last update */
  lastUpdated: Date;
  /** Initial theme */
  initialTheme?: string;
  /** Current plot */
  currentPlot?: string;
  /** Mood */
  mood?: string;
  /** Plot points */
  plotPoints?: PlotPoint[];
}

// ============================================================================
// STORY AND NARRATIVE TYPES
// ============================================================================

/**
 * Complete breakdown of a story into scenes
 */
export interface StoryBreakdown {
  /** Unique identifier for this story */
  id: string;
  /** Story title */
  title: string;
  /** Story premise/logline */
  premise: string;
  /** Story genre */
  genre: string;
  /** Story tone */
  tone: string;
  /** Target audience */
  targetAudience: string;
  /** Estimated duration in seconds */
  estimatedDuration: number;
  /** Number of scenes */
  sceneCount: number;
  /** Individual scenes */
  scenes: SceneDescription[];
  /** Main characters */
  characters: Character[];
  /** Key plot points */
  plotPoints: PlotPoint[];
  /** Overall narrative arc */
  narrativeArc: {
    setup: string;
    incitingIncident: string;
    risingAction: string[];
    climax: string;
    fallingAction: string[];
    resolution: string;
  };
  /** Visual style reference */
  visualStyle: {
    aesthetic: string;
    colorPalette: string[];
    lightingStyle: string;
    cameraStyle: string;
    referenceWorks?: string[];
  };
  /** Timestamp when breakdown was created */
  createdAt: Date;
  /** Last modified timestamp */
  updatedAt: Date;
}

/**
 * Description of a single scene in a story
 */
export interface SceneDescription {
  /** Scene number in sequence */
  sceneNumber: number;
  /** Scene title/name */
  title: string;
  /** Brief scene summary */
  summary: string;
  /** Scene duration in seconds */
  duration: number;
  /** Scene location/setting */
  location: string;
  /** Time of day */
  timeOfDay: "dawn" | "morning" | "afternoon" | "evening" | "dusk" | "night";
  /** Characters present in this scene */
  characters: string[];
  /** Key actions in this scene */
  actions: string[];
  /** Dialogue excerpts (if any) */
  dialogue?: {
    character: string;
    text: string;
  }[];
  /** Emotional tone */
  emotionalTone: string;
  /** Pacing (slow, medium, fast) */
  pacing: "slow" | "medium" | "fast";
  /** Visual elements to emphasize */
  visualElements: string[];
  /** Camera shots and movements */
  cameraWork?: {
    shotType: string;
    cameraMovement?: string;
    transitions?: string;
  };
  /** Audio/sound design notes */
  audioNotes?: string;
  /** Connection to next scene */
  transitionToNext: string;
}

/**
 * Detailed prompt for generating a single scene
 */
export interface ScenePrompt {
  /** Scene this prompt is for */
  sceneNumber: number;
  /** Primary prompt for video generation */
  primaryPrompt: string;
  /** Negative prompt (what to avoid) */
  negativePrompt?: string;
  /** Visual style instructions */
  styleInstructions: string;
  /** Camera and composition directives */
  cameraDirectives: string;
  /** Lighting specifications */
  lightingSpec: string;
  /** Color requirements */
  colorPalette: string[];
  /** Aspect ratio */
  aspectRatio: string;
  /** Duration in seconds */
  duration: number;
  /** Required quality level */
  quality: "standard" | "high" | "premium";
  /** Additional technical parameters */
  technicalParams: {
    fps?: number;
    resolution?: string;
    [key: string]: unknown;
  };
  /** Reference images or styles (if any) */
  references?: string[];
}

/**
 * Collection of stories with metadata
 */
export interface StoryCollection {
  /** All stories in the collection */
  stories: StoryBreakdown[];
  /** Currently selected story ID */
  activeStoryId?: string;
  /** Collection metadata */
  metadata: {
    name: string;
    description?: string;
    createdAt: Date;
    lastModified: Date;
    version: string;
  };
}

// ============================================================================
// METADATA TYPES
// ============================================================================

/**
 * Metadata for a generated video clip
 */
export interface ClipMetadata {
  /** Unique clip identifier */
  id: string;
  /** Parent story ID */
  storyId: string;
  /** Scene number this clip represents */
  sceneNumber: number;
  /** Video result reference */
  videoResult: VideoResult;
  /** Vision analysis of this clip */
  visionAnalysis?: VisionAnalysis;
  /** Generation timestamp */
  generatedAt: Date;
  /** Number of regeneration attempts */
  regenerations: number;
  /** Quality control status */
  qualityStatus: "pending" | "approved" | "rejected" | "flagged";
  /** Reviewer comments (if any) */
  reviewerComments?: string[];
  /** Tags for categorization */
  tags: string[];
}

/**
 * Character in a story
 */
export interface Character {
  /** Character name */
  name: string;
  /** Character role */
  role: "protagonist" | "antagonist" | "supporting" | "background";
  /** Brief character description */
  description: string;
  /** Physical appearance */
  appearance?: {
    age?: string;
    gender?: string;
    height?: string;
    build?: string;
    hairColor?: string;
    eyeColor?: string;
    distinguishingFeatures?: string[];
  };
  /** Personality traits */
  personality?: string[];
  /** Character goals */
  goals?: string[];
  /** Character flaws */
  flaws?: string[];
  /** Visual reference notes */
  visualNotes?: string;
}

/**
 * Key plot point in a story
 */
export interface PlotPoint {
  /** Plot point identifier */
  id: string;
  /** Plot point name/title */
  title: string;
  /** Description of the plot point */
  description: string;
  /** When this occurs (scene number or timestamp) */
  occursAt: number;
  /** Type of plot point */
  type:
    | "setup"
    | "inciting_incident"
    | "rising_action"
    | "midpoint"
    | "climax"
    | "falling_action"
    | "resolution";
  /** Impact on story (low, medium, high) */
  impact: "low" | "medium" | "high";
  /** Related plot points (by ID) */
  relatedPoints: string[];
}

// ============================================================================
// AGENT AND COMMUNICATION TYPES
// ============================================================================

/**
 * Message passed between agents
 */
export interface AgentMessage {
  /** Unique message ID */
  id: string;
  /** Sender agent type */
  from: AgentType;
  /** Recipient agent type */
  to: AgentType;
  /** Message type */
  type: "request" | "response" | "notification" | "error";
  /** Message payload */
  payload: unknown;
  /** Timestamp */
  timestamp: Date;
  /** Priority level */
  priority: "low" | "normal" | "high" | "urgent";
  /** Correlation ID for request-response tracking */
  correlationId?: string;
}

/**
 * Types of agents in the system
 */
export type AgentType =
  | "story_decomposer"
  | "story_weaver"
  | "vision_analyst"
  | "director"
  | "cinematographer"
  | "quality_controller"
  | "coordinator";

/**
 * Agent configuration
 */
export interface AgentConfig {
  /** Agent type */
  type: AgentType;
  /** Agent name/identifier */
  name: string;
  /** Whether this agent is enabled */
  enabled: boolean;
  /** Maximum concurrent operations */
  maxConcurrentOps: number;
  /** Timeout in seconds */
  timeout: number;
  /** Retry configuration */
  retryConfig: {
    maxAttempts: number;
    backoffMs: number;
  };
  /** Custom agent parameters */
  params?: Record<string, unknown>;
}

// ============================================================================
// STORAGE AND PERSISTENCE TYPES
// ============================================================================

/**
 * Storage configuration
 */
export interface StorageConfig {
  /** Base directory for all storage */
  baseDir: string;
  /** Directory for video files */
  videosDir: string;
  /** Directory for story data */
  storiesDir: string;
  /** Directory for analysis results */
  analysisDir: string;
  /** Directory for temporary files */
  tempDir: string;
  /** Directory for logs */
  logsDir: string;
  /** Maximum storage size in bytes */
  maxSizeBytes: number;
  /** Whether to cleanup old files automatically */
  autoCleanup: boolean;
  /** Retention period in days */
  retentionDays: number;
}

/**
 * File metadata
 */
export interface FileMetadata {
  /** File path */
  path: string;
  /** File size in bytes */
  size: number;
  /** Creation timestamp */
  createdAt: Date;
  /** Last accessed timestamp */
  lastAccessed: Date;
  /** MIME type */
  mimeType: string;
  /** Checksum for integrity verification */
  checksum?: string;
  /** Custom metadata */
  metadata?: Record<string, unknown>;
}

// ============================================================================
// API AND RATE LIMITING TYPES
// ============================================================================

/**
 * Rate limit configuration
 */
export interface RateLimitConfig {
  /** Requests per minute */
  requestsPerMinute: number;
  /** Requests per hour */
  requestsPerHour: number;
  /** Requests per day */
  requestsPerDay: number;
  /** Concurrent request limit */
  maxConcurrent: number;
  /** Whether rate limiting is enabled */
  enabled: boolean;
  /** Strategy for handling limits */
  strategy: "reject" | "queue" | "throttle";
}

/**
 * API configuration
 */
export interface APIConfig {
  /** Base URL for API */
  baseUrl: string;
  /** API key for authentication */
  apiKey: string;
  /** API version */
  version: string;
  /** Timeout in milliseconds */
  timeout: number;
  /** Rate limit configuration */
  rateLimit: RateLimitConfig;
  /** Retry configuration */
  retry: {
    maxAttempts: number;
    initialDelayMs: number;
    maxDelayMs: number;
    backoffMultiplier: number;
  };
}

// ============================================================================
// LOGGING AND MONITORING TYPES
// ============================================================================

/**
 * Log entry
 */
export interface LogEntry {
  /** Timestamp */
  timestamp: Date;
  /** Log level */
  level: "debug" | "info" | "warn" | "error";
  /** Logger name/component */
  component: string;
  /** Log message */
  message: string;
  /** Additional context */
  context?: Record<string, unknown>;
  /** Error object (if applicable) */
  error?: Error;
  /** Request ID for tracing */
  requestId?: string;
}

/**
 * Metrics data
 */
export interface MetricsData {
  /** Metric name */
  name: string;
  /** Metric value */
  value: number;
  /** Unit of measurement */
  unit: string;
  /** Timestamp */
  timestamp: Date;
  /** Tags for categorization */
  tags: Record<string, string>;
}

// ============================================================================
// UTILITY TYPES
// ============================================================================

/**
 * Result type for operations that can fail
 */
export type Result<T, E = Error> =
  | { success: true; data: T }
  | { success: false; error: E };

/**
 * Deep partial type for nested objects
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/**
 * Event emitter type
 */
export type EventHandler<T = unknown> = (data: T) => void | Promise<void>;

/**
 * Progress callback type
 */
export type ProgressCallback = (progress: number, message: string) => void;

/**
 * Validation result type
 */
export interface ValidationResult {
  /** Whether validation passed */
  isValid: boolean;
  /** List of issues found */
  issues: string[];
  /** Quality score (0-1) */
  score: number;
}

/**
 * Branch point for storyline branching
 */
export interface BranchPoint {
  /** Scene number where branching occurs */
  sceneNumber: number;
  /** Alternative narrative directions */
  alternativeDirections: string[];
  /** Confidence score for branching (0-1) */
  confidence: number;
}

