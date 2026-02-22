# Video Processor Service

A comprehensive video processing service built with fluent-ffmpeg for Node.js/TypeScript applications.

## Installation

Required dependencies:
```bash
npm install fluent-ffmpeg @types/fluent-ffmpeg glob @types/glob
```

System requirements:
- FFmpeg must be installed on your system
- For Ubuntu/Debian: `sudo apt-get install ffmpeg`
- For macOS: `brew install ffmpeg`
- For Windows: Download from https://ffmpeg.org/download.html

## Features

### Core Methods

#### 1. `extractSegment(inputPath, outputPath, startSecond, duration)`
Extract a portion of video from a specific start time.

```typescript
await videoProcessor.extractSegment(
  '/path/to/input.mp4',
  '/path/to/output.mp4',
  7,    // Start at 7 seconds
  3     // Extract 3 seconds (seconds 7-10)
);
```

#### 2. `extractFrames(videoPath, outputDir, count)` / `extractFramesOptimized(videoPath, outputDir, count)`
Sample N frames evenly from a video segment.

```typescript
const frames = await videoProcessor.extractFramesOptimized(
  '/path/to/input.mp4',
  '/path/to/frames',
  10  // Extract 10 frames
);
// Returns: ['/path/to/frames/frame_0001.jpg', ...]
```

#### 3. `concatenateClips(clips[], outputPath)`
Join multiple video files into one using FFmpeg concat demuxer.

```typescript
await videoProcessor.concatenateClips(
  ['/path/to/clip1.mp4', '/path/to/clip2.mp4', '/path/to/clip3.mp4'],
  '/path/to/output/concatenated.mp4'
);
```

#### 4. `getVideoDuration(filePath)`
Return video duration in seconds.

```typescript
const duration = await videoProcessor.getVideoDuration('/path/to/video.mp4');
console.log(`Duration: ${duration} seconds`);
```

#### 5. `extractLastSeconds(videoPath, outputPath, seconds)`
Convenience method to extract last N seconds.

```typescript
await videoProcessor.extractLastSeconds(
  '/path/to/input.mp4',
  '/path/to/output.mp4',
  3  // Extract last 3 seconds
);
```

### Additional Methods

#### `extractFirstSeconds(videoPath, outputPath, seconds)`
Extract the first N seconds from a video.

#### `getVideoMetadata(filePath)`
Get comprehensive video metadata including dimensions, codecs, FPS, and duration.

```typescript
const metadata = await videoProcessor.getVideoMetadata('/path/to/video.mp4');
// Returns: { duration, width, height, videoCodec, audioCodec, fps }
```

#### `convertVideo(inputPath, outputPath, format)`
Convert video to a different format (mp4, mov, avi, etc.).

#### `resizeVideo(inputPath, outputPath, width, height)`
Resize video to specific dimensions. Use -1 to maintain aspect ratio.

```typescript
await videoProcessor.resizeVideo(
  '/path/to/input.mp4',
  '/path/to/output.mp4',
  -1,   // Auto-calculate width
  720   // Height: 720 (720p)
);
```

#### `cleanupTempFiles(directory, pattern)`
Clean up temporary files matching a pattern.

## Usage Examples

See `video-processor.example.ts` for comprehensive usage examples.

### Basic Usage

```typescript
import { videoProcessor } from './services/video-processor';

// Extract a segment
await videoProcessor.extractSegment(
  'input.mp4',
  'output/segment.mp4',
  5,  // Start at 5 seconds
  3   // Duration: 3 seconds
);

// Get video info
const duration = await videoProcessor.getVideoDuration('input.mp4');
const metadata = await videoProcessor.getVideoMetadata('input.mp4');

// Extract frames
const frames = await videoProcessor.extractFramesOptimized(
  'input.mp4',
  'output/frames',
  10
);

// Concatenate clips
await videoProcessor.concatenateClips(
  ['clip1.mp4', 'clip2.mp4', 'clip3.mp4'],
  'output/final.mp4'
);
```

### Custom Logger

```typescript
import { VideoProcessor } from './services/video-processor';

const processor = new VideoProcessor((message) => {
  console.log(`[VideoProcessor] ${message}`);
});

await processor.extractSegment('input.mp4', 'output.mp4', 0, 10);
```

### Complete Workflow

```typescript
// Get video metadata
const metadata = await videoProcessor.getVideoMetadata('input.mp4');
console.log(`Video: ${metadata.width}x${metadata.height}, ${metadata.duration}s`);

// Extract middle segment
const middleStart = Math.floor(metadata.duration / 2) - 1.5;
await videoProcessor.extractSegment(
  'input.mp4',
  'output/middle.mp4',
  middleStart,
  3
);

// Extract frames from middle segment
const frames = await videoProcessor.extractFramesOptimized(
  'output/middle.mp4',
  'output/frames',
  5
);

// Clean up temporary files
await videoProcessor.cleanupTempFiles('output/frames', 'frame_*.jpg');
```

## Error Handling

All methods return Promises and will reject on error. Always wrap in try-catch:

```typescript
try {
  await videoProcessor.extractSegment('input.mp4', 'output.mp4', 0, 10);
  console.log('Success!');
} catch (error) {
  console.error('Video processing failed:', error);
  // Handle error appropriately
}
```

## Supported Formats

Common video formats supported:
- MP4 (H.264/H.265)
- MOV
- AVI
- MKV
- WebM
- FLV

Output frames: JPG

## Logging

All operations are logged. By default, logs go to console. You can provide a custom logger function:

```typescript
const processor = new VideoProcessor((message) => {
  // Send to your logging service
  logger.info(message);
});
```

## Performance Notes

- `extractFramesOptimized()` is more efficient than `extractFrames()` for extracting multiple frames
- Directory creation is automatic - no need to pre-create output directories
- Temporary concat files are automatically cleaned up after concatenation
- All operations are async and use native Promises

## System Requirements

- Node.js 14+ with TypeScript support
- FFmpeg 4.0+ installed on system
- Sufficient disk space for temporary files during processing

## License

MIT
