/**
 * GrokEndless - Main Entry Point
 * Autonomous video generation system using Grok AI
 */

// Load environment variables FIRST
import 'dotenv/config';

import { logger } from './utils/logger';
import { settings } from './config/settings';
import { directorAgent } from './agents/director';

// ============================================================================
// SERVER IMPORT
// ============================================================================

let serverApp: any;
let serverInstance: any;

async function startServer() {
  try {
    // Dynamic import to avoid circular dependency
    const serverModule = await import('./web/server');
    serverApp = serverModule.default;
    serverInstance = (serverModule as any).server;

    const PORT = process.env.PORT || 3000;

    logger.info('GrokEndless starting...', {
      environment: process.env.NODE_ENV || 'development',
      port: PORT,
    });

    // Initialize director agent
    logger.info('Initializing Director Agent...');
    directorAgent.on('state-update', (state: any) => {
      logger.debug('Director state update', {
        phase: state.currentPhase,
        progress: state.progress,
      });
    });

    directorAgent.on('error', (error: Error) => {
      logger.error('Director Agent error', { error: error.message });
    });

    logger.info('Director Agent initialized');
    logger.info(`GrokEndless running on http://localhost:${PORT}`);
    logger.info(`API Health: http://localhost:${PORT}/api/health`);

  } catch (error) {
    logger.error('Failed to start server', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

// ============================================================================
// GRACEFUL SHUTDOWN
// ============================================================================

let isShuttingDown = false;

async function shutdown(signal: string) {
  if (isShuttingDown) {
    logger.warn('Shutdown already in progress, ignoring signal:', signal);
    return;
  }

  isShuttingDown = true;
  logger.info(`Received ${signal}, starting graceful shutdown...`);

  const shutdownTimeout = 30000;
  const shutdownStart = Date.now();

  try {
    if (serverInstance) {
      logger.info('Closing HTTP server...');
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Server close timeout'));
        }, 10000);

        serverInstance.close((err: Error | null) => {
          clearTimeout(timeout);
          if (err) reject(err);
          else resolve();
        });
      });
      logger.info('HTTP server closed');
    }

    logger.info('Cleaning up Director Agent...');
    await directorAgent.cleanup();
    logger.info('Director Agent cleaned up');

    const shutdownDuration = Date.now() - shutdownStart;
    logger.info(`Graceful shutdown completed in ${shutdownDuration}ms`);

    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }

  setTimeout(() => {
    logger.error('Shutdown timeout exceeded, forcing exit');
    process.exit(1);
  }, shutdownTimeout);
}

// ============================================================================
// SIGNAL HANDLERS
// ============================================================================

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught Exception', {
    error: error.message,
    stack: error.stack,
  });
  shutdown('uncaughtException');
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled Promise Rejection', {
    reason: reason instanceof Error ? reason.message : String(reason),
  });
  shutdown('unhandledRejection');
});

// ============================================================================
// START SERVER
// ============================================================================

startServer();

// ============================================================================
// EXPORTS
// ============================================================================

export { directorAgent };
export { settings };
export { logger };
export { serverApp as app };
