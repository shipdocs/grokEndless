import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/error';
import winston from 'winston';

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

// GET /api/prompts/:storyId - Get all prompts for story
router.get('/:storyId', asyncHandler(async (req: Request, res: Response) => {
  const { storyId } = req.params;

  logger.info('Fetching prompts for story', { storyId });

  // TODO: Implement actual database fetch
  const prompts = [
    {
      id: '1',
      storyId,
      text: 'Scene 1 prompt',
      order: 1,
      duration: 5,
      negativePrompt: '',
      seedImage: null,
      createdAt: new Date().toISOString()
    }
  ];

  res.json({
    success: true,
    data: prompts
  });
}));

// PUT /api/prompts/:id - Edit single prompt
router.put('/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { text, negativePrompt, duration, seedImage } = req.body;

  logger.info('Updating prompt', { promptId: id, updates: req.body });

  // TODO: Implement actual database update
  const updatedPrompt = {
    id,
    text: text || 'Default prompt text',
    negativePrompt: negativePrompt || '',
    duration: duration || 5,
    seedImage: seedImage || null,
    updatedAt: new Date().toISOString()
  };

  res.json({
    success: true,
    message: 'Prompt updated successfully',
    data: updatedPrompt
  });
}));

// PATCH /api/prompts/:id - Partial update (frontend compatibility)
router.patch('/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { text, order, duration } = req.body;

  logger.info('Patching prompt', { promptId: id, updates: req.body });

  // TODO: Implement actual database update
  const updatedPrompt = {
    id,
    text: text || 'Default prompt text',
    order: order || 1,
    duration: duration || 5,
    updatedAt: new Date().toISOString()
  };

  res.json(updatedPrompt);
}));

// PUT /api/prompts/reorder - Reorder prompts
router.put('/reorder', asyncHandler(async (req: Request, res: Response) => {
  const { promptOrders } = req.body; // Array of { id, order }

  if (!Array.isArray(promptOrders)) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'promptOrders must be an array'
    });
  }

  logger.info('Reordering prompts', { count: promptOrders.length });

  // TODO: Implement actual database reordering
  // Update each prompt's order field

  res.json({
    success: true,
    message: 'Prompts reordered successfully',
    data: { updatedCount: promptOrders.length }
  });
}));

// DELETE /api/prompts/:id - Delete prompt
router.delete('/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  logger.info('Deleting prompt', { promptId: id });

  // TODO: Implement actual database deletion
  // Should also update orders of remaining prompts

  res.json({
    success: true,
    message: 'Prompt deleted successfully',
    data: { id }
  });
}));

export default router;
