# Grok Endless

🎬 **Autonomous Video Generation System using xAI's Grok AI**

An intelligent video creation platform that generates continuous movie scenes using Grok's `grok-imagine-video` API. Features two modes: **Story-Based** (predefined scenes) and **Autonomous** (AI-driven continuous generation).

## 🚀 Current Status

**Version**: 1.0.0 (February 2026)
**Status**: ✅ Production Ready
**API**: Real xAI Grok Integration (no simulation)

### What's Working

- ✅ **Video Generation**: `grok-imagine-video` API fully integrated
- ✅ **Story Decomposition**: Grok reasoning breaks stories into scenes
- ✅ **Web Interface**: Full UI at http://localhost:3000
- ✅ **Real-time Updates**: SSE for live progress tracking
- ✅ **Prompt Management**: Edit, reorder, and manage scene prompts
- ✅ **Seed Images**: Upload starting images for generations

## 🌟 Features

### Two Generation Modes

**1. Story-Based Mode**
- Upload seed image (optional)
- Provide story concept or full narrative
- Grok reasoning API divides story into scene prompts
- Review and edit generated prompts
- Execute scene generation with vision-based continuity

**2. Autonomous Mode** (Coming Soon)
- Generate 10-second video clips using `grok-imagine-video`
- Extract last 3 seconds from each clip
- Use `grok-4` vision to analyze frames
- Determine next scene prompt automatically
- Continue indefinitely - autonomous cinematic experience

### Key Capabilities

- 🤖 **Multi-Agent Architecture**: Director, Cinematographer, Vision Analyst, Story Weaver, Quality Controller
- 🎨 **Vision Analysis**: Frame-by-frame understanding for continuity
- 📝 **Story Decomposition**: AI-powered narrative breakdown into scenes
- 🔄 **Real-time Progress**: Server-Sent Events for live updates
- 📦 **State Management**: Persistent state with crash recovery
- 🌐 **RESTful API**: Full HTTP API for all operations
- 🎬 **Web Interface**: Browser-based UI for creation and monitoring

```
grokEndless/
├── src/
│   ├── agents/                    # Multi-agent system
│   │   ├── director.ts            # Main orchestrator
│   │   ├── cinematographer.ts     # Video generation specialist
│   │   ├── vision-analyst.ts      # Frame analysis specialist
│   │   ├── story-weaver.ts        # Narrative continuity
│   │   ├── story-decomposer.ts    # Story-to-scene breakdown
│   │   └── quality-controller.ts  # Content moderation
│   ├── services/
│   │   ├── grok-video.service.ts  # Video API wrapper (grok-imagine-video)
│   │   ├── grok-vision.service.ts # Vision API wrapper (grok-4-1-fast-reasoning)
│   │   ├── grok-reasoning.service.ts # Reasoning API wrapper
│   │   ├── video-processor.ts     # FFmpeg operations
│   │   └── state-manager.service.ts # Persistence & recovery
│   ├── workflows/
│   │   ├── scene-generation.workflow.ts # Main orchestration
│   │   ├── clip-extraction.workflow.ts  # Frame extraction
│   │   └── story-decomposition.workflow.ts # Story breakdown
│   ├── web/
│   │   ├── server.ts              # Express server
│   │   ├── routes/                # API endpoints
│   │   │   ├── story.routes.ts    # Story management
│   │   │   ├── prompt.routes.ts   # Prompt CRUD
│   │   │   ├── generation.routes.ts # Generation control
│   │   │   ├── upload.routes.ts   # File upload
│   │   │   └── download.routes.ts # File download
│   │   ├── middleware/            # Express middleware
│   │   │   └── upload.ts          # Multer configuration
│   │   └── public/                # Frontend assets
│   │       ├── index.html
│   │       ├── styles.css
│   │       └── app.js
│   ├── types/
│   │   └── index.ts               # TypeScript interfaces
│   ├── config/
│   │   ├── prompts.ts             # System prompts
│   │   └── settings.ts            # Configuration
│   ├── utils/
│   │   ├── logger.ts              # Structured logging
│   │   └── retry.ts               # Exponential backoff
│   └── index.ts                   # Entry point
├── storage/
│   ├── clips/                     # Generated video clips
│   ├── frames/                    # Extracted frames
│   ├── state/                     # JSON state snapshots
│   ├── uploads/                   # User uploaded images
│   ├── stories/                   # Story definitions
│   └── prompts/                   # Generated prompt collections
├── logs/                          # Application logs
├── .env.example                   # Environment template
├── package.json
├── tsconfig.json
├── README.md
└── HANDOVER.md                    # Handover document
```

## Quick Start

### Prerequisites

- **Node.js** 18+ and npm
- **FFmpeg** installed and in PATH
- **xAI API Key** from [x.ai](https://x.ai)
- **xAI Management API Key** (optional, for advanced features)

### Installation

1. **Clone and navigate**
   ```bash
   cd /home/martin/Ontwikkel/grokEndless
   npm install
   ```

2. **Environment setup**
   ```bash
   cp .env.example .env
   ```

3. **Configure API keys**
   Edit `.env`:
   ```bash
   XAI_API_KEY=sk-your-api-key-here
   XAI_MANAGEMENT_API_KEY=sk-your-management-key-here
   PORT=3000
   NODE_ENV=development
   ```

4. **Verify FFmpeg**
   ```bash
   ffmpeg -version
   # If not found:
   # Ubuntu/Debian: sudo apt-get install ffmpeg
   # macOS: brew install ffmpeg
   ```

### Running the Application

**Development Mode** (with hot-reload):
```bash
npm run dev
```

**Production Mode**:
```bash
npm run build
npm start
```

**Access the Web Interface**:
```
http://localhost:3000
```

**Health Check**:
```bash
curl http://localhost:3000/api/health
```

## API Endpoints

### Stories

**Create Story**
```http
POST /api/stories
Content-Type: application/json

{
  "name": "My Movie",
  "concept": "A lone astronaut discovers an alien artifact",
  "style": "cinematic"
}
```

**Decompose Story**
```http
POST /api/stories/decompose
Content-Type: application/json

{
  "story": "Full narrative text...",
  "targetScenes": 5
}
```

**Get Story Prompts**
```http
GET /api/stories/:id/prompts
```

**Start Generation**
```http
POST /api/stories/:id/generate
```

### Prompts

**Update Prompt**
```http
PUT /api/prompts/:id
Content-Type: application/json

{
  "prompt": "Updated scene description..."
}
```

**Reorder Prompts**
```http
PUT /api/prompts/reorder
Content-Type: application/json

{
  "promptIds": ["id1", "id2", "id3"]
}
```

### File Upload

**Upload Seed Image**
```http
POST /api/upload/seed-image
Content-Type: multipart/form-data

file: <image-file>
```

### Real-time Updates

**Server-Sent Events (SSE)**
```javascript
const eventSource = new EventSource('/api/events');

eventSource.addEventListener('connected', (e) => {
  console.log('SSE connected');
});

eventSource.addEventListener('generation-progress', (e) => {
  const data = JSON.parse(e.data);
  console.log('Progress:', data.progress);
  console.log('Stage:', data.currentStage);
});
```

**Event Types**:
- `connected` - SSE connection established
- `generation-progress` - Progress updates during generation
- `generation-complete` - Generation finished
- `generation-error` - Error occurred

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `XAI_API_KEY` | xAI API key (required) | - |
| `XAI_MANAGEMENT_API_KEY` | Management API key | - |
| `PORT` | Server port | `3000` |
| `NODE_ENV` | Environment | `development` |
| `DEFAULT_DURATION` | Video duration (seconds) | `10` |
| `DEFAULT_ASPECT_RATIO` | Aspect ratio | `16:9` |
| `DEFAULT_RESOLUTION` | Video resolution | `720p` |
| `MAX_CONCURRENT_REQUESTS` | Parallel API calls | `3` |
| `POLLING_INTERVAL_MS` | API check interval | `500` |
| `GENERATION_TIMEOUT_MS` | Max generation time | `600000` |

### Supported Aspect Ratios

- `16:9` - Widescreen cinematic
- `9:16` - Vertical (mobile)
- `1:1` - Square (social media)
- `4:3` - Standard TV
- `3:4` - Portrait
- `3:2` - Classic photo
- `2:3` - Tall portrait

### Supported Resolutions

- `480p` - 854x480 (faster, lower quality)
- `720p` - 1280x720 (recommended balance)

## Architecture

### Multi-Agent System

**DirectorAgent** - Main orchestrator
- Coordinates all agents
- Manages generation pipeline
- Handles errors and recovery
- Decides story branching

**CinematographerAgent** - Video generation specialist
- Generates videos from prompts
- Manages API polling
- Applies cinematographic principles

**VisionAnalystAgent** - Frame analysis specialist
- Extracts key frames from video
- Sends frames to Grok vision API
- Interprets visual elements, actions, mood

**StoryWeaverAgent** - Narrative continuity
- Maintains story arc
- Generates contextually appropriate prompts
- Ensures scene-to-scene continuity

**StoryDecomposerAgent** - Story breakdown
- Breaks stories into scenes using Grok reasoning
- Generates scene prompts
- Handles seed image integration

**QualityControllerAgent** - Content moderation
- Checks content safety
- Validates video quality
- Monitors generation costs
- Detects natural story conclusions

### Service Layer

**GrokVideoService** - Video API wrapper
```typescript
generate(prompt, options) → { id, status }
pollUntilReady(id) → { videoUrl, duration }
downloadVideo(url, outputPath) → void
```

**GrokVisionService** - Vision API wrapper
```typescript
analyzeFrame(imageBuffer, prompt) → FrameAnalysis
```

**GrokReasoningService** - Reasoning API wrapper
```typescript
decomposeStory(story) → StoryBreakdown
generateScenePrompts(breakdown) → ScenePrompt[]
```

**VideoProcessor** - FFmpeg operations
```typescript
extractSegment(input, output, start, duration) → void
extractFrames(videoPath, count) → Buffer[]
getVideoDuration(filePath) → number
```

### Data Flow

**Story-Based Generation**:
```
User Story → StoryDecomposer (Grok Reasoning)
    ↓
Scene Prompts → User Review/Edit
    ↓
Generation Request → DirectorAgent
    ↓
For Each Scene:
  ├── Cinematographer → Grok Video API
  ├── Quality Controller → Validation
  ├── Video Processor → Download & Save
  └── Update Progress → SSE Broadcast
    ↓
Final Movie → Concatenate Clips
```

**Autonomous Generation** (Coming Soon):
```
Initial Theme → DirectorAgent
    ↓
LOOP:
  ├── Cinematographer → Generate 10s clip
  ├── Quality Controller → Validate
  ├── Video Processor → Extract last 3s
  ├── Vision Analyst → Analyze frames
  ├── Story Weaver → Generate NEXT prompt
  ├── Quality Controller → Check story completion
  └── Continue if story incomplete
```

## Debugging

### Check SSE Connection

```bash
curl -N -H "Accept: text/event-stream" http://localhost:3000/api/events
```

Expected output:
```
event: connected
data: {"clientId":"...","message":"SSE connected"}

: keepalive
```

### View Logs

```bash
# All logs
tail -f logs/combined.log

# Errors only
tail -f logs/error.log

# Server logs
tail -f logs/server.log
```

### Test API

```bash
# Health check
curl http://localhost:3000/api/health

# Create story
curl -X POST http://localhost:3000/api/stories \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","concept":"A cinematic landscape"}'
```

### Common Issues

**Port already in use**:
```bash
fuser -k 3000/tcp
# or use different port:
PORT=3001 npm start
```

**Build not including public files**:
```bash
npm run build
ls -la dist/web/public/  # Should show index.html, app.js, styles.css
```

**SSE not connecting in browser**:
1. Open DevTools Console
2. Check for: `SSE connection opened successfully`
3. If error: Check server logs for SSE errors

## Troubleshooting

### SSE Connection Problems

**Symptoms**: Browser shows SSE connection errors, no progress updates

**Solutions**:
1. Check if server is running: `curl http://localhost:3000/api/health`
2. Test SSE manually: `curl -N http://localhost:3000/api/events`
3. Check browser console for EventSource errors
4. Verify no proxy/antivirus blocking SSE

### Video Generation Failures

**Symptoms**: 404 errors, pending status forever

**Check**:
```bash
# Verify API key
grep XAI_API_KEY .env

# Check error logs
tail -50 logs/error.log

# Test API directly
curl -X POST https://api.x.ai/v1/videos/generations \
  -H "Authorization: Bearer $XAI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"test","model":"grok-imagine-video"}'
```

### FFmpeg Issues

**Symptoms**: Video processing fails

**Verify**:
```bash
which ffmpeg
ffmpeg -version

# Test video operation
ffmpeg -f lavfi -i testsrc=duration=1:size=320x240:rate=1 test.mp4
```

### Permission Errors

```bash
chmod -R 755 storage/
chmod -R 755 logs/
```

## Development

### Type Checking

```bash
npm run type-check
```

### Building

```bash
npm run build
```

Output is written to the `dist/` directory.

## Troubleshooting

### FFmpeg not found

Ensure FFmpeg is installed and in your PATH:
```bash
which ffmpeg
ffmpeg -version
```

### xAI API errors

- Verify your API key is correct in `.env`
- Check your xAI account has available credits
- Review rate limits in the xAI console

### Port already in use

Change the port in `.env`:
```
PORT=3001
```

### Permission errors

Ensure the storage directory is writable:
```bash
chmod -R 755 storage/
chmod -R 755 logs/
```

## Technical Details

### xAI Grok Video API

**Model**: `grok-imagine-video`

**Generate Video**:
```http
POST https://api.x.ai/v1/videos/generations
Authorization: Bearer $XAI_API_KEY
Content-Type: application/json

{
  "prompt": "A cinematic landscape...",
  "model": "grok-imagine-video"
}
```

**Response**:
```json
{
  "request_id": "video-1234567890",
  "status": "pending"
}
```

**Poll Results**:
```http
GET https://api.x.ai/v1/videos/{request_id}
```

**Completed Response**:
```json
{
  "request_id": "video-1234567890",
  "video": {
    "url": "https://cdn.x.ai/v/...",
    "duration": 10,
    "respect_moderation": true
  }
}
```

### Frontend State Management

```javascript
// Global state
const AppState = {
  currentView: 'create', // create, edit, generate
  activeStory: null,
  prompts: [],
  eventSource: null,
  isGenerating: false
};

// SSE auto-connects on page load
function initializeApp() {
  connectSSE();
  loadStories();
}
```

## Roadmap

### ✅ Completed

- [x] Grok video API integration
- [x] Story decomposition with reasoning
- [x] Web interface with real-time updates
- [x] Prompt management (CRUD)
- [x] File upload for seed images
- [x] SSE for progress tracking
- [x] Multi-agent architecture

### 🚧 In Progress

- [ ] Video download and storage
- [ ] Scene-to-scene concatenation
- [ ] Vision-based continuity checking
- [ ] Complete end-to-end generation flow

### 📋 Planned

- [ ] Autonomous mode with vision-driven prompts
- [ ] Advanced editing features
- [ ] Export to different formats
- [ ] Batch generation
- [ ] Story templates library
- [ ] Cost estimation dashboard
- [ ] User authentication

## Contributing

Contributions welcome! Please:

1. Follow TypeScript best practices
2. Define all types properly
3. Add comprehensive error handling
4. Document changes
5. Test thoroughly

## Support & Documentation

- **Handover Document**: See `HANDOVER.md` for detailed technical info
- **Logs**: Check `logs/` directory for debugging
- **xAI Documentation**: https://docs.x.ai
- **Grok Video API**: https://docs.x.ai/developers/models/grok-imagine-video

## License

MIT License - feel free to use this project for learning and building.

---

**Built with ❤️ using xAI's Grok AI**

