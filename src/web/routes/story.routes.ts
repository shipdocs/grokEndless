import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/error';
import winston from 'winston';
import * as fs from 'fs/promises';
import * as path from 'path';
import { broadcastEvent } from '../server';
import { directorAgent } from '../../agents/director';

const router = Router();
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Storage directory
const STORIES_DIR = path.join(process.cwd(), 'storage/stories');

// Ensure storage directory exists
async function ensureStorageDir() {
  try {
    await fs.mkdir(STORIES_DIR, { recursive: true });
  } catch (error) {
    logger.error('Failed to create stories directory', { error });
  }
}

// GET /api/stories - List all stories
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  logger.info('Fetching all stories');

  await ensureStorageDir();

  try {
    const files = await fs.readdir(STORIES_DIR);
    const stories = [];

    for (const file of files) {
      if (file.endsWith('.json')) {
        const filePath = path.join(STORIES_DIR, file);
        const content = await fs.readFile(filePath, 'utf-8');
        const story = JSON.parse(content);
        stories.push(story);
      }
    }

    res.json(stories);
  } catch (error) {
    logger.error('Failed to load stories', { error });
    res.json([]);
  }
}));

// POST /api/stories - Create a new story
router.post('/', asyncHandler(async (req: Request, res: Response) => {
  const { storyText, style, duration, fps, resolution, seedImage } = req.body;

  if (!storyText) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'storyText is required'
    });
  }

  logger.info('Creating story', { storyTextLength: storyText.length, style });

  await ensureStorageDir();

  const story = {
    id: 'story-' + Date.now(),
    storyText,
    style: style || 'default',
    duration: duration || 30,
    fps: fps || 24,
    resolution: resolution || '1080p',
    seedImage: seedImage || null,
    prompts: [],
    status: 'draft',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const filePath = path.join(STORIES_DIR, `${story.id}.json`);
  await fs.writeFile(filePath, JSON.stringify(story, null, 2));

  logger.info('Story created successfully', { storyId: story.id });

  // Broadcast test event to verify SSE is working
  broadcastEvent('test', {
    message: 'Story created successfully',
    storyId: story.id,
    timestamp: new Date().toISOString()
  });

  res.status(201).json(story);
}));

// POST /api/story/decompose - Decompose story into prompts
router.post('/decompose', asyncHandler(async (req: Request, res: Response) => {
  const { storyText, style, duration, fps, resolution } = req.body;

  if (!storyText) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'storyText is required'
    });
  }

  logger.info('Decomposing story', { storyTextLength: storyText.length, style });

  // TODO: Implement actual story decomposition logic
  // This should:
  // 1. Parse the story text
  // 2. Break it into scenes/prompts
  // 3. Store in database
  // 4. Return the prompts

  const mockPrompts = [
    {
      id: 'prompt-' + Date.now() + '-1',
      text: 'Scene 1: ' + storyText.substring(0, 50) + '...',
      order: 1,
      duration: 5
    },
    {
      id: 'prompt-' + Date.now() + '-2',
      text: 'Scene 2: Continuation...',
      order: 2,
      duration: 5
    }
  ];

  const story = {
    id: 'story-' + Date.now(),
    storyText,
    style: style || 'default',
    duration: duration || 30,
    fps: fps || 24,
    resolution: resolution || '1080p',
    prompts: mockPrompts,
    createdAt: new Date().toISOString()
  };

  logger.info('Story decomposed successfully', { storyId: story.id });

  res.status(201).json({
    success: true,
    data: story
  });
}));

// GET /api/story/:id - Get story details
router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  logger.info('Fetching story', { storyId: id });

  await ensureStorageDir();

  try {
    const filePath = path.join(STORIES_DIR, `${id}.json`);
    const content = await fs.readFile(filePath, 'utf-8');
    const story = JSON.parse(content);

    res.json(story);
  } catch (error) {
    logger.error('Failed to load story', { storyId: id, error });
    res.status(404).json({
      success: false,
      error: 'Not Found',
      message: `Story ${id} not found`
    });
  }
}));

// GET /api/stories/:id/prompts - Get prompts for a story
router.get('/:id/prompts', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  logger.info('Fetching prompts for story', { storyId: id });

  try {
    const filePath = path.join(STORIES_DIR, `${id}.json`);
    const content = await fs.readFile(filePath, 'utf-8');
    const story = JSON.parse(content);

    res.json(story.prompts || []);
  } catch (error) {
    logger.error('Failed to load prompts', { storyId: id, error });
    res.status(404).json({
      success: false,
      error: 'Not Found',
      message: `Story ${id} not found`
    });
  }
}));

// POST /api/stories/:id/prompts - Add a prompt to a story
router.post('/:id/prompts', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { text, order, duration } = req.body;

  logger.info('Adding prompt to story', { storyId: id, text });

  try {
    const filePath = path.join(STORIES_DIR, `${id}.json`);
    const content = await fs.readFile(filePath, 'utf-8');
    const story = JSON.parse(content);

    const newPrompt = {
      id: 'prompt-' + Date.now(),
      text: text || '',
      order: order || (story.prompts?.length || 0) + 1,
      duration: duration || 5,
      status: 'pending'
    };

    if (!story.prompts) story.prompts = [];
    story.prompts.push(newPrompt);
    story.updatedAt = new Date().toISOString();

    await fs.writeFile(filePath, JSON.stringify(story, null, 2));

    res.status(201).json(newPrompt);
  } catch (error) {
    logger.error('Failed to add prompt', { storyId: id, error });
    res.status(500).json({
      success: false,
      error: 'Internal Server Error',
      message: 'Failed to add prompt'
    });
  }
}));

// POST /api/stories/:id/prompts/reorder - Reorder prompts
router.post('/:id/prompts/reorder', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { prompts } = req.body;

  logger.info('Reordering prompts for story', { storyId: id });

  try {
    const filePath = path.join(STORIES_DIR, `${id}.json`);
    const content = await fs.readFile(filePath, 'utf-8');
    const story = JSON.parse(content);

    story.prompts = prompts;
    story.updatedAt = new Date().toISOString();

    await fs.writeFile(filePath, JSON.stringify(story, null, 2));

    res.json({ success: true, data: story.prompts });
  } catch (error) {
    logger.error('Failed to reorder prompts', { storyId: id, error });
    res.status(500).json({
      success: false,
      error: 'Internal Server Error',
      message: 'Failed to reorder prompts'
    });
  }
}));

// GET /api/stories/:id/videos - Get generated videos for a story
router.get('/:id/videos', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  logger.info('Fetching videos for story', { storyId: id });

  try {
    const filePath = path.join(STORIES_DIR, `${id}.json`);
    const content = await fs.readFile(filePath, 'utf-8');
    const story = JSON.parse(content);

    // Return prompts that have been generated
    const videos = (story.prompts || []).filter((p: any) => p.status === 'complete' && p.videoUrl);
    res.json(videos);
  } catch (error) {
    logger.error('Failed to load videos', { storyId: id, error });
    res.status(404).json({
      success: false,
      error: 'Not Found',
      message: `Story ${id} not found`
    });
  }
}));

// POST /api/stories/:id/generate - Start generation for a story
router.post('/:id/generate', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  logger.info('Starting generation for story', { storyId: id });

  try {
    const filePath = path.join(STORIES_DIR, `${id}.json`);
    const content = await fs.readFile(filePath, 'utf-8');
    const story = JSON.parse(content);

    // Update story status
    story.status = 'generating';
    story.updatedAt = new Date().toISOString();
    await fs.writeFile(filePath, JSON.stringify(story, null, 2));

    // Get seed image path if available
    let seedImagePath: string | undefined;
    if (story.seedImage) {
      // Convert URL to filesystem path
      const filename = path.basename(story.seedImage);
      seedImagePath = path.join(process.cwd(), 'storage/uploads', filename);
    }

    // Start generation in background (don't await)
    const eventId = `gen-${Date.now()}`;

    // Broadcast start event
    broadcastEvent('generation-started', {
      eventId,
      storyId: id,
      timestamp: new Date().toISOString()
    });

    // Run the actual pipeline asynchronously
    directorAgent.runPipeline(story.storyText, seedImagePath, story.prompts)
      .then((result) => {
        logger.info('Pipeline completed', { storyId: id, success: result.success });

        if (result.success && result.data) {
          // Update story with generated clips
          story.status = 'complete';
          story.generatedClips = result.data.map(clip => ({
            id: clip.id,
            url: clip.videoResult.url,
            prompt: clip.videoResult.prompt,
            duration: clip.videoResult.duration,
            timestamp: clip.generatedAt
          }));
          story.updatedAt = new Date().toISOString();
        } else if (!result.success) {
          story.status = 'failed';
          story.error = result.error?.message || 'Generation failed';
        }

        fs.writeFile(filePath, JSON.stringify(story, null, 2));

        // Broadcast completion
        broadcastEvent('generation-complete', {
          eventId,
          storyId: id,
          success: result.success,
          timestamp: new Date().toISOString()
        });
      })
      .catch((error) => {
        logger.error('Pipeline error', { storyId: id, error });

        story.status = 'failed';
        story.error = error.message;
        story.updatedAt = new Date().toISOString();

        fs.writeFile(filePath, JSON.stringify(story, null, 2));

        broadcastEvent('generation-error', {
          eventId,
          storyId: id,
          error: error.message,
          timestamp: new Date().toISOString()
        });
      });

    // Listen to Director Agent events and forward to SSE
    directorAgent.on('state-update', (data) => {
      broadcastEvent('generation-progress', {
        eventId,
        storyId: id,
        progress: data.progress,
        currentStage: data.currentPhase,
        message: data.statusMessage,
        timestamp: new Date().toISOString()
      });
    });

    res.json({
      success: true,
      eventId,
      message: 'Generation started'
    });
  } catch (error) {
    logger.error('Failed to start generation', { storyId: id, error });
    res.status(500).json({
      success: false,
      error: 'Internal Server Error',
      message: 'Failed to start generation'
    });
  }
}));

// DELETE /api/story/:id - Delete story
router.delete('/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  logger.info('Deleting story', { storyId: id });

  await ensureStorageDir();

  try {
    const filePath = path.join(STORIES_DIR, `${id}.json`);
    await fs.unlink(filePath);

    res.json({
      success: true,
      message: 'Story deleted successfully',
      data: { id }
    });
  } catch (error) {
    logger.error('Failed to delete story', { storyId: id, error });
    res.status(404).json({
      success: false,
      error: 'Not Found',
      message: `Story ${id} not found`
    });
  }
}));

export default router;
