# Grok API Services Documentation

Core service modules for interacting with xAI's Grok API. These services provide video generation, image analysis, and reasoning capabilities for the Grok Endless application.

## Overview

This module contains three primary services:

- **grok-video.service.ts** - Video generation and management
- **grok-vision.service.ts** - Image analysis and frame understanding
- **grok-reasoning.service.ts** - Complex reasoning and text generation

## Environment Variables

All services require the following environment variable:

```bash
XAI_API_KEY=your_api_key_here
```

Optional environment variables:

```bash
XAI_API_URL=https://api.x.ai/v1          # API base URL
XAI_VISION_MODEL=grok-4-1-fast-reasoning  # Vision model
XAI_REASONING_MODEL=grok-4-1-fast-reasoning  # Reasoning model
LOG_LEVEL=debug                            # Logging level
NODE_ENV=development                       # Environment
LOG_DIR=./logs                            # Log directory (production)
ENABLE_FILE_LOGS=true                     # Enable file logging
```

## Services

### GrokVideoService

Handles video generation through xAI's video generation API.

#### Key Features

- Generate videos from text prompts
- Support for seed images (img2video)
- Configurable duration, aspect ratio, resolution
- Poll until video generation completes
- Download generated videos to local storage
- Exponential backoff retry logic (5 attempts)

#### Usage Example

```typescript
import { grokVideoService } from './services';

// Generate a video
const generation = await grokVideoService.generate({
  prompt: 'A serene mountain landscape at sunset',
  duration: 7,
  aspectRatio: '16:9',
  resolution: '1080p',
});

console.log(`Generation ID: ${generation.id}`);

// Poll until ready
const result = await grokVideoService.pollUntilReady(generation.id, {
  timeoutMs: 300000,  // 5 minutes
  intervalMs: 2000,   // Poll every 2 seconds
});

console.log(`Video URL: ${result.videoUrl}`);

// Download to local file
const filepath = await grokVideoService.downloadVideo(result.videoUrl!, {
  directory: './storage/videos',
  filename: 'mountain-sunset.mp4',
});
```

#### Key Methods

- `generate(options)` - Initiate video generation
- `pollUntilReady(id, options)` - Poll until completion
- `downloadVideo(url, options)` - Download generated video
- `getStatus(id)` - Get current generation status

#### VideoGenerationOptions

```typescript
interface VideoGenerationOptions {
  prompt: string;           // Video description
  duration?: number;        // Duration in seconds (5-10)
  aspectRatio?: string;     // e.g., "16:9", "9:16", "1:1"
  resolution?: string;      // e.g., "720p", "1080p"
  imageUrl?: string;        // Seed image URL
  seed?: number;            // For reproducibility
}
```

### GrokVisionService

Analyzes images and video frames using Grok's vision capabilities.

#### Key Features

- Analyze single frames or batches
- Base64 or URL image input
- Structured analysis output
- Story element extraction
- Visual style analysis
- Image comparison for consistency
- Parallel batch processing with concurrency control

#### Usage Examples

```typescript
import { grokVisionService } from './services';

// Analyze a single frame
const result = await grokVisionService.analyzeFrame(
  {
    url: 'https://example.com/frame.jpg',
    // or base64: 'data:image/jpeg;base64,...'
  },
  {
    question: 'What are the main visual elements in this scene?',
    detailLevel: 'high',
  }
);

console.log(result.description);
console.log(result.objects);  // Detected objects
console.log(result.mood);     // Atmosphere

// Analyze multiple frames in parallel
const frames = [
  { id: 'frame1', image: { url: 'frame1.jpg' } },
  { id: 'frame2', image: { url: 'frame2.jpg' } },
];

const results = await grokVisionService.analyzeFrames(frames, {
  parallel: true,
  maxConcurrency: 3,
});

// Extract visual style reference
const style = await grokVisionService.extractVisualStyle({
  url: 'reference-image.jpg',
});

console.log(style.styleDescription);
console.log(style.colorPalette);

// Compare two images for consistency
const comparison = await grokVisionService.compareImages(
  { url: 'frame1.jpg' },
  { url: 'frame2.jpg' },
  { aspects: ['style', 'characters', 'colors'] }
);

console.log(`Similarity: ${comparison.similarityScore}%`);
```

#### Key Methods

- `analyzeFrame(image, options)` - Analyze single image
- `analyzeFrames(frames, options)` - Batch analyze frames
- `analyzeStoryElements(image)` - Extract story elements
- `extractVisualStyle(image)` - Get visual style reference
- `compareImages(img1, img2, options)` - Compare for consistency

#### VisionAnalysisResult

```typescript
interface VisionAnalysisResult {
  description: string;       // Main description
  objects?: Array<{          // Detected objects
    name: string;
    confidence: number;
    bbox?: { x, y, width, height };
  }>;
  text?: string;             // OCR text
  scene?: string;            // Setting/scene
  mood?: string;             // Mood/atmosphere
  colors?: Array<{           // Color palette
    hex: string;
    name: string;
    percentage: number;
  }>;
  quality?: {                // Quality metrics
    sharpness: number;
    brightness: number;
    contrast: number;
  };
}
```

### GrokReasoningService

Handles complex reasoning, story decomposition, and text generation.

#### Key Features

- Decompose stories into scenes
- Generate optimized video prompts
- Refine and improve prompts
- Story continuation
- Character description generation
- Custom chat-based text generation

#### Usage Examples

```typescript
import { grokReasoningService } from './services';

// Decompose a story into scenes
const story = `
  A brave explorer discovers an ancient temple in the jungle.
  Inside, she finds mysterious artifacts and uncovers a hidden civilization.
  She must solve puzzles to escape with her discoveries.
`;

const decomposition = await grokReasoningService.decomposeStory(story, {
  targetSceneCount: 5,
  genre: 'adventure',
  audience: 'general',
});

console.log(`Scenes: ${decomposition.scenes.length}`);
decomposition.scenes.forEach(scene => {
  console.log(`${scene.number}. ${scene.title}`);
  console.log(`  Duration: ${scene.estimatedDuration}s`);
  console.log(`  Setting: ${scene.setting}`);
});

// Generate prompts for each scene
const prompts = await grokReasoningService.generateScenePrompts(
  decomposition.scenes,
  {
    includeStyle: true,
    includeCamera: true,
    includeLighting: true,
  }
);

prompts.forEach((prompt, sceneNum) => {
  console.log(`Scene ${sceneNum}: ${prompt.prompt}`);
});

// Refine a prompt
const refined = await grokReasoningService.refinePrompt(
  'A person walking in a park',
  {
    targetDuration: 7,
    style: 'cinematic',
    focusAreas: ['lighting', 'camera movement'],
  }
);

console.log('Refined:', refined.prompt);
console.log('Negative:', refined.negativePrompt);

// Generate character descriptions
const characters = await grokReasoningService.generateCharacterDescriptions(
  ['Dr. Elena Rodriguez', 'Temple Guardian'],
  'An adventure story about exploration and discovery'
);

characters.forEach((desc, name) => {
  console.log(`${name}:`);
  console.log(`  Appearance: ${desc.appearance}`);
  console.log(`  Personality: ${desc.personality}`);
});

// Continue a story
const continuation = await grokReasoningService.continueStory(
  'The explorer stands at the temple entrance',
  ['She discovered the map', 'She traveled through the jungle'],
  {
    length: 'medium',
    tone: 'suspenseful',
    includeDialogue: true,
  }
);

console.log(continuation);
```

#### Key Methods

- `decomposeStory(story, options)` - Break story into scenes
- `generateScenePrompts(scenes, options)` - Create video prompts
- `refinePrompt(prompt, options)` - Improve existing prompt
- `continueStory(context, events, options)` - Generate continuation
- `generateCharacterDescriptions(names, context)` - Character profiles
- `generateText(messages, options)` - General text generation

#### StoryDecomposition

```typescript
interface StoryDecomposition {
  scenes: Scene[];           // Individual scenes
  narrativeArc: {
    setup: string;
    confrontation: string;
    resolution: string;
  };
  totalDuration: number;     // Total seconds
  characters: string[];      // All characters
  settings: string[];        // All locations
  visualStyle: string;       // Overall style
}

interface Scene {
  number: number;
  title: string;
  description: string;
  characters: string[];
  setting: string;
  beats: string[];          // Action beats
  estimatedDuration: number;
  visualNotes?: string;
  cameraNotes?: string[];
  mood: string;
  props?: string[];
}
```

## Error Handling

All services implement comprehensive error handling:

```typescript
try {
  const result = await grokVideoService.generate({ prompt: '...' });
} catch (error) {
  if (error.message.includes('API error')) {
    // Handle API-specific errors
  } else if (error.message.includes('timeout')) {
    // Handle timeouts
  } else {
    // Handle other errors
  }
}
```

Common error types:
- `XAI_API_KEY environment variable is required` - Missing API key
- `xAI API error: ...` - API-specific errors
- `timed out` - Request timeout
- `Unknown error: ...` - Unexpected errors

## Logging

All services use Winston for structured logging:

```typescript
import { logger } from './utils/logger';

logger.info('Processing video', { id: '123', duration: 7 });
logger.warn('Retry attempt', { attempt: 2, maxAttempts: 5 });
logger.error('Generation failed', { error: error.message });
```

Log levels: `error`, `warn`, `info`, `http`, `debug`

## Architecture

### Service Class Structure

Each service follows this pattern:

1. **Constructor** - Initialize with API key and axios client
2. **Core Methods** - Primary functionality
3. **Retry Logic** - Exponential backoff for failed requests
4. **Error Handling** - Normalize and annotate errors
5. **Logging** - Structured logging at key points

### Retry Configuration (GrokVideoService)

```typescript
{
  maxAttempts: 5,
  baseDelayMs: 1000,
  maxDelayMs: 10000,
  backoffMultiplier: 2,
}
```

### Singleton Pattern

Each service exports a singleton instance:

```typescript
import { grokVideoService, grokVisionService, grokReasoningService } from './services';

// Use singleton instances directly
const result = await grokVideoService.generate({ ... });
```

Or create new instances:

```typescript
import { GrokVideoService } from './services';

const customService = new GrokVideoService();
```

## Best Practices

### Video Generation

1. **Start with simple prompts** - Complex prompts may take longer
2. **Use appropriate durations** - 5-10 seconds for optimal quality
3. **Specify aspect ratio** - Match your output format requirements
4. **Use seed images** - Provides better control over output
5. **Handle timeouts** - Video generation can take several minutes

### Vision Analysis

1. **Use appropriate detail level** - `low` for fast analysis, `high` for detailed
2. **Batch process efficiently** - Use parallel processing for multiple frames
3. **Provide specific questions** - More specific questions = better results
4. **Use URL images when possible** - More efficient than base64

### Reasoning

1. **Be specific in prompts** - More detail = better output
2. **Use appropriate temperature** - Lower for focused, higher for creative
3. **Leverage structured output** - Request JSON format for parsing
4. **Iterate on prompts** - Use refinement to improve results
5. **Provide context** - More context = better understanding

## TypeScript Interfaces

All services are fully typed. Import interfaces as needed:

```typescript
import type {
  VideoGenerationOptions,
  VideoGenerationResponse,
  VisionAnalysisResult,
  StoryDecomposition,
  Scene,
  GeneratedPrompt,
} from './services';
```

## Testing

Example test setup:

```typescript
import { grokVideoService, grokVisionService, grokReasoningService } from './services';

describe('Grok Services', () => {
  it('should generate a video', async () => {
    const result = await grokVideoService.generate({
      prompt: 'Test video',
      duration: 5,
    });
    expect(result.status).toBe('pending');
    expect(result.id).toBeDefined();
  });

  it('should analyze an image', async () => {
    const result = await grokVisionService.analyzeFrame({
      url: 'https://example.com/test.jpg',
    });
    expect(result.description).toBeTruthy();
  });
});
```

## Troubleshooting

### Common Issues

**API Key Errors**
- Verify `XAI_API_KEY` is set in environment
- Check API key is valid and active
- Ensure key has required permissions

**Timeout Errors**
- Increase timeout in service configuration
- Check network connectivity
- Try smaller requests

**Rate Limiting**
- Implement exponential backoff (built-in)
- Add delays between requests
- Use parallel processing carefully

**Memory Issues**
- Process batches in smaller chunks
- Use streaming for large responses
- Clear unused data promptly

## Contributing

When adding new features to services:

1. Update TypeScript interfaces
2. Add comprehensive JSDoc comments
3. Implement error handling
4. Add logging for key operations
5. Update documentation with examples
6. Follow existing code patterns

## License

MIT
