/**
 * Logger utility using Winston
 * Provides structured logging for the Grok Endless application
 */

import winston from 'winston';
import path from 'path';

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Define log colors
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'blue',
};

// Tell winston about the colors
winston.addColors(colors);

// Define the format for logs
const format = winston.format.combine(
  // Add timestamp
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  // Add errors stack trace
  winston.format.errors({ stack: true }),
  // Colorize output for console
  winston.format.colorize({ all: true }),
  // Define the log format
  winston.format.printf(
    (info) => `${info.timestamp} ${info.level}: ${info.message}` +
      (Object.keys(info.metadata || {}).length > 0
        ? ` ${JSON.stringify(info.metadata)}`
        : '')
  )
);

// Define transports
const transports: winston.transport[] = [
  // Console transport
  new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize({ all: true }),
      winston.format.printf(
        (info) => `${info.timestamp} ${info.level}: ${info.message}` +
          (Object.keys(info).filter(k => !['timestamp', 'level', 'message'].includes(k)).length > 0
            ? ` ${JSON.stringify(info, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2)}`
            : '')
      )
    ),
  }),
];

// Add file transports in production or if log directory exists
if (process.env.NODE_ENV === 'production' || process.env.ENABLE_FILE_LOGS === 'true') {
  const logDir = process.env.LOG_DIR || path.join(process.cwd(), 'logs');

  transports.push(
    // Error log file
    new winston.transports.File({
      filename: path.join(logDir, 'error.log'),
      level: 'error',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      ),
    }),
    // Combined log file
    new winston.transports.File({
      filename: path.join(logDir, 'combined.log'),
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
      ),
    })
  );
}

// Create the logger
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  levels,
  format,
  transports,
});

// If we're not in production, also log to the console with colorization
if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize({ all: true }),
      winston.format.simple()
    ),
  }));
}

// Export a child logger creator for context
export function createChildLogger(context: string) {
  return logger.child({ context });
}

export default logger;
