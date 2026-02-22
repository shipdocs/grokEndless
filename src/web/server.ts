import express, { Request, Response, NextFunction } from 'express';
// @ts-ignore - cors may not have types
import cors from 'cors';
import path from 'path';
import winston from 'winston';
import storyRoutes from './routes/story.routes';
import promptRoutes from './routes/prompt.routes';
import generationRoutes from './routes/generation.routes';
import uploadRoutes from './routes/upload.routes';
import downloadRoutes from './routes/download.routes';

// Initialize logger
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ]
});

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  logger.info(`${req.method} ${req.path}`, {
    query: req.query,
    body: req.body ? 'present' : 'none'
  });
  next();
});

// Static files (paths relative to project root for compiled output)
app.use('/uploads', express.static(path.join(process.cwd(), 'storage/uploads')));
app.use('/output', express.static(path.join(process.cwd(), 'storage/output')));
app.use('/clips', express.static(path.join(process.cwd(), 'storage/clips')));
app.use(express.static(path.join(process.cwd(), 'dist/web/public')));

// SSE endpoint for progress updates
type SSEClient = { id: number; res: Response };
const clients = new Set<SSEClient>();

app.get('/api/events', (req: Request, res: Response) => {
  // Set headers for SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('Access-Control-Allow-Origin', '*');

  const clientId = Date.now();
  logger.info(`New SSE client connected: ${clientId}`);

  // Send initial connection message
  try {
    res.write(`event: connected\ndata: {"clientId":"${clientId}","message":"SSE connected"}\n\n`);
    logger.info(`SSE initial message sent to client: ${clientId}`);
  } catch (err) {
    logger.error(`Failed to send SSE initial message to ${clientId}:`, err);
  }

  const client = {
    id: clientId,
    res
  };

  clients.add(client);
  logger.info(`SSE client added: ${clientId}, Total clients: ${clients.size}`);

  // Send keepalive every 15 seconds
  const keepalive = setInterval(() => {
    try {
      res.write(`: keepalive\n\n`);
    } catch (err) {
      logger.error(`Keepalive failed for client ${clientId}, closing connection`, err);
      clearInterval(keepalive);
      clients.delete(client);
    }
  }, 15000);

  req.on('close', () => {
    logger.info(`SSE client disconnected: ${clientId}`);
    clearInterval(keepalive);
    clients.delete(client);
    logger.info(`SSE client removed: ${clientId}, Remaining clients: ${clients.size}`);
  });

  req.on('error', (err) => {
    logger.error(`SSE request error for client ${clientId}:`, err);
  });
});

// Export broadcast function for other modules
export const broadcastEvent = (event: string, data: any) => {
  clients.forEach((client: any) => {
    client.res.write(`event: ${event}\n`);
    client.res.write(`data: ${JSON.stringify(data)}\n\n`);
  });
  logger.info(`Broadcasted event: ${event} to ${clients.size} clients`);
};

// Routes
app.use('/api/story', storyRoutes);
app.use('/api/stories', storyRoutes); // Frontend uses plural
app.use('/api/prompts', promptRoutes);
app.use('/api/generation', generationRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/images', uploadRoutes); // Frontend compatibility
app.use('/api/download', downloadRoutes);

// Health check
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Not found',
    message: `Route ${req.method} ${req.path} not found`
  });
});

// Global error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  logger.error('Unhandled error', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  });

  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

// Start server and export instance
const server = app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

export default app;
export { server };
