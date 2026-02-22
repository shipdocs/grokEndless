# Simple Autonomous Workflow

A standalone autonomous video generation loop that doesn't require complex director orchestration. This is designed as a simple, reliable backup approach for continuous video generation.

## Overview

The workflow implements a continuous generation loop:

1. **Generate** 10-second clip from a prompt
2. **Extract** last 3 seconds of the clip
3. **Sample** 3 frames from the extracted segment
4. **Analyze** frames with Grok Vision API
5. **Generate** next prompt based on the analysis
6. **Repeat** indefinitely (or until stopped/natural conclusion)

## Features

- ✅ **Standalone operation** - No complex director system needed
- ✅ **SSE progress events** - Real-time updates via Server-Sent Events
- ✅ **Pause/Resume support** - Control workflow execution
- ✅ **Natural conclusion detection** - Automatically detects story endings
- ✅ **Clip storage** - Downloads each clip to `storage/clips/`
- ✅ **Cumulative movie** - Maintains concatenated output
- ✅ **Configurable limits** - Set max clips or run indefinitely
- ✅ **Error recovery** - Continues on individual clip failures

## Quick Start

```typescript
import { SimpleAutonomousWorkflow } from './workflows';

const workflow = new SimpleAutonomousWorkflow({
  initialPrompt: 'A peaceful sunrise over mountains...',
});

await workflow.start();
```

## Configuration

```typescript
interface SimpleAutonomousConfig {
  // Required
  initialPrompt: string;

  // Optional (with defaults)
  clipDuration?: number;          // Default: 10 seconds
  analysisDuration?: number;      // Default: 3 seconds (from end)
  frameSampleCount?: number;      // Default: 3 frames
  storageDir?: string;            // Default: 'storage/clips'
  framesDir?: string;             // Default: 'storage/frames'
  aspectRatio?: string;           // Default: '16:9'
  resolution?: string;            // Default: '720p'
  maxClips?: number;              // Default: 0 (indefinite)
  clipDelayMs?: number;           // Default: 1000ms
  checkConclusion?: boolean;      // Default: true
}
```

## API

### Constructor

```typescript
const workflow = new SimpleAutonomousWorkflow(config);
```

### Methods

- **`start()`** - Start the autonomous generation loop
- **`pause()`** - Pause after current clip completes
- **`resume()`** - Resume from paused state
- **`stop()`** - Stop the workflow
- **`getState()`** - Get current workflow state

### State

```typescript
interface WorkflowState {
  status: 'idle' | 'running' | 'paused' | 'stopped' | 'error';
  currentClipNumber: number;
  totalDuration: number;
  lastPrompt: string;
  lastClipPath?: string;
  error?: string;
  startTime?: string;
}
```

## Progress Events

The workflow emits SSE events via `/api/events` endpoint:

```typescript
// Connect to SSE stream
const eventSource = new EventSource('/api/events');

eventSource.addEventListener('workflow-progress', (event) => {
  const data = JSON.parse(event.data);
  console.log('Progress:', data.type, data.message);
});
```

Event types:
- `started` - Workflow started
- `generating` - Creating video clip
- `processing` - Extracting/sampling frames
- `analyzing` - Running vision analysis
- `continuing` - Generating next prompt
- `completed` - Workflow finished (natural conclusion or max clips)
- `error` - Error occurred
- `paused` - Workflow paused
- `resumed` - Workflow resumed
- `stopped` - Workflow stopped

## Example Usage

### Basic Usage

```typescript
import { SimpleAutonomousWorkflow } from './workflows';

const workflow = new SimpleAutonomousWorkflow({
  initialPrompt: 'An astronaut exploring an alien planet with two suns',
});

await workflow.start();
```

### With Limits

```typescript
const workflow = new SimpleAutonomousWorkflow({
  initialPrompt: 'A detective in a noir city...',
  maxClips: 10,              // Generate 10 clips then stop
  clipDuration: 8,           // 8-second clips
  checkConclusion: true,     // Check for natural ending
});

await workflow.start();
```

### Interactive Control

```typescript
const workflow = new SimpleAutonomousWorkflow({
  initialPrompt: 'Epic fantasy battle scene...',
});

// Start in background
workflow.start();

// Check status
let state = workflow.getState();
console.log('Current clip:', state.currentClipNumber);

// Pause after some time
setTimeout(async () => {
  await workflow.pause();
  console.log('Paused');
}, 30000);

// Resume later
setTimeout(async () => {
  await workflow.resume();
  console.log('Resumed');
}, 60000);

// Stop when done
setTimeout(async () => {
  await workflow.stop();
  console.log('Stopped');
}, 120000);
```

## Storage Structure

```
storage/
├── clips/                          # Generated clips
│   ├── clip-0001-timestamp.mp4
│   ├── clip-0002-timestamp.mp4
│   ├── cumulative-movie.mp4       # Concatenated output
│   └── ...
└── frames/                         # Temporary frames for analysis
    ├── clip-1/
    │   ├── frame_0001.jpg
    │   ├── frame_0002.jpg
    │   ├── frame_0003.jpg
    │   └── analysis-segment.mp4
    └── clip-2/
        └── ...
```

## REST API Integration

Example Express.js routes:

```typescript
// POST /api/workflows/autonomous/start
app.post('/api/workflows/autonomous/start', async (req, res) => {
  const workflow = new SimpleAutonomousWorkflow(req.body);
  await workflow.start();
  res.json({ success: true, workflowId, state: workflow.getState() });
});

// POST /api/workflows/autonomous/:id/pause
app.post('/api/workflows/autonomous/:id/pause', async (req, res) => {
  const workflow = getWorkflow(req.params.id);
  await workflow.pause();
  res.json({ success: true, state: workflow.getState() });
});

// POST /api/workflows/autonomous/:id/resume
app.post('/api/workflows/autonomous/:id/resume', async (req, res) => {
  const workflow = getWorkflow(req.params.id);
  await workflow.resume();
  res.json({ success: true, state: workflow.getState() });
});

// POST /api/workflows/autonomous/:id/stop
app.post('/api/workflows/autonomous/:id/stop', async (req, res) => {
  const workflow = getWorkflow(req.params.id);
  await workflow.stop();
  res.json({ success: true, state: workflow.getState() });
});

// GET /api/workflows/autonomous/:id/state
app.get('/api/workflows/autonomous/:id/state', (req, res) => {
  const workflow = getWorkflow(req.params.id);
  res.json({ success: true, state: workflow.getState() });
});
```

## How It Works

### 1. Video Generation

Uses `grokVideoService` to generate videos from text prompts:
- Calls Grok API with prompt, duration, aspect ratio, resolution
- Polls until generation is complete
- Downloads video to `storage/clips/`

### 2. Analysis Segment Extraction

Uses `videoProcessor` to extract the last N seconds:
- Gets video duration
- Calculates start time (duration - analysisDuration)
- Extracts segment for frame analysis

### 3. Frame Sampling

Uses `videoProcessor` to sample frames evenly:
- Distributes frames throughout the analysis segment
- Saves as high-quality JPEGs
- Returns frame paths for analysis

### 4. Vision Analysis

Uses `grokVisionService` to analyze frames:
- Converts frames to base64
- Calls Grok Vision API for each frame
- Extracts story elements: characters, setting, mood, objects, etc.

### 5. Story Continuation

Uses `grokReasoningService` to generate next prompt:
- Analyzes frame descriptions
- Checks for natural conclusion (optional)
- Generates continuation prompt that flows naturally
- Maintains visual consistency

### 6. Cumulative Movie

Uses `videoProcessor` to maintain concatenated output:
- Collects all generated clips
- Concatenates using FFmpeg
- Updates `cumulative-movie.mp4` after each clip

## Error Handling

The workflow is designed to be resilient:

- **Individual clip failures** - Logs error, continues to next clip
- **API failures** - Exponential backoff retry logic in services
- **File system errors** - Creates directories as needed
- **Network issues** - Timeout and retry handling
- **State management** - Clean state transitions (idle → running → paused → stopped)

## Comparison to Complex Director

| Feature | Simple Workflow | Complex Director |
|---------|----------------|------------------|
| Complexity | Low (single class) | High (multi-agent) |
| Setup | Simple API config | Multi-step initialization |
| Control | Start/pause/resume/stop | Rich agent coordination |
| Intelligence | Basic continuation | Creative direction, shot planning |
| Reliability | High (minimal moving parts) | Medium (more dependencies) |
| Use case | Backup/simple generation | Advanced cinematic production |

## When to Use

**Use Simple Workflow when:**
- You need reliable, basic autonomous generation
- The complex director system has issues
- You want a quick starting point
- Simple prompt continuation is sufficient

**Use Complex Director when:**
- You need advanced creative direction
- Multi-agent orchestration is required
- Complex scene planning is needed
- Cinematic quality is critical

## Troubleshooting

### Workflow not starting
- Check XAI_API_KEY environment variable
- Verify initial prompt is provided
- Check logs for detailed error messages

### Clips not generating
- Verify Grok Video API access
- Check API rate limits
- Ensure sufficient storage space

### Analysis failing
- Check Vision API availability
- Verify frame extraction is working
- Check base64 encoding

### Cumulative movie not updating
- Check FFmpeg installation
- Verify clip files exist
- Check file permissions

## Performance Considerations

- **Clip duration**: 10s clips balance quality and generation time
- **Analysis duration**: 3s captures context without excessive processing
- **Frame count**: 3 frames provides good analysis without overwhelming API
- **Delay between clips**: Small delay (1-2s) prevents rate limiting

## Future Enhancements

Potential improvements:
- Parallel frame analysis for speed
- Adaptive analysis duration based on content
- Style consistency checking
- Quality assessment and regeneration
- Story arc validation
- Multi-branch story support

## License

MIT
