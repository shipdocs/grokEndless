import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/error';
import path from 'path';
import fs from 'fs';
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

// GET /api/download/movie - Get concatenated movie
router.get('/movie', asyncHandler(async (req: Request, res: Response) => {
  const { storyId } = req.query;

  logger.info('Downloading movie', { storyId });

  // TODO: Implement actual file concatenation logic
  // This should:
  // 1. Get all clips for the story
  // 2. Concatenate them using ffmpeg
  // 3. Return the final video file

  const moviePath = path.join(__dirname, '../../../storage/output', `${storyId || 'movie'}.mp4`);

  if (!fs.existsSync(moviePath)) {
    return res.status(404).json({
      success: false,
      error: 'Not Found',
      message: 'Movie file not found. Please complete generation first.'
    });
  }

  logger.info('Streaming movie file', { path: moviePath });

  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Content-Disposition', `attachment; filename="${storyId || 'movie'}.mp4"`);

  const fileStream = fs.createReadStream(moviePath);
  fileStream.pipe(res);
}));

// GET /api/download/clip/:id - Get individual clip
router.get('/clip/:id', asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  logger.info('Downloading clip', { clipId: id });

  // TODO: Implement actual clip fetch
  const clipPath = path.join(__dirname, '../../../storage/output/clips', `${id}.mp4`);

  if (!fs.existsSync(clipPath)) {
    return res.status(404).json({
      success: false,
      error: 'Not Found',
      message: `Clip ${id} not found`
    });
  }

  logger.info('Streaming clip file', { path: clipPath });

  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Content-Disposition', `attachment; filename="clip-${id}.mp4"`);

  const fileStream = fs.createReadStream(clipPath);
  fileStream.pipe(res);
}));

export default router;
