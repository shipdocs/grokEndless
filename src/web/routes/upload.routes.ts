import { Router, Request, Response } from 'express';
import { asyncHandler } from '../middleware/error';
import upload from '../middleware/upload';
import path from 'path';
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

// POST /api/upload/seed-image - Upload seed image
router.post('/seed-image', upload.single('image'), asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'No file uploaded'
    });
  }

  logger.info('Seed image uploaded', {
    filename: req.file.filename,
    size: req.file.size,
    mimetype: req.file.mimetype
  });

  res.json({
    success: true,
    message: 'File uploaded successfully',
    data: {
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype,
      path: `/uploads/${req.file.filename}`
    }
  });
}));

// POST /upload - Upload image (for /api/images mount)
router.post('/upload', upload.single('image'), asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'No file uploaded'
    });
  }

  logger.info('Image uploaded', {
    filename: req.file.filename,
    size: req.file.size,
    mimetype: req.file.mimetype
  });

  res.json({
    success: true,
    message: 'File uploaded successfully',
    data: {
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype,
      url: `/uploads/${req.file.filename}`
    }
  });
}));

// GET /api/uploads/:filename - Get uploaded file
router.get('/:filename', asyncHandler(async (req: Request, res: Response) => {
  const { filename } = req.params;
  const filePath = path.join(__dirname, '../../../storage/uploads', filename);

  logger.info('Fetching uploaded file', { filename });

  // File will be served by static middleware, this is just for logging
  res.json({
    success: true,
    data: {
      filename,
      path: `/uploads/${filename}`
    }
  });
}));

export default router;
