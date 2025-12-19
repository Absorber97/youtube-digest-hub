import winston from "winston";

// Create Winston logger with structured logging
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json(),
  ),
  defaultMeta: {
    service: "craftie",
    environment: process.env.NODE_ENV || "development",
  },
  transports: [
    // Console output for development
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
        winston.format.printf(
          ({ timestamp, level, message, service, ...meta }) => {
            const metaStr = Object.keys(meta).length
              ? JSON.stringify(meta, null, 2)
              : "";
            return `${timestamp} [${service}] ${level}: ${message} ${metaStr}`;
          },
        ),
      ),
    }),
  ],
});

// Add file transport for production
if (process.env.NODE_ENV === "production") {
  logger.add(
    new winston.transports.File({
      filename: "logs/error.log",
      level: "error",
    }),
  );
  logger.add(
    new winston.transports.File({
      filename: "logs/combined.log",
    }),
  );
}

export default logger;

// Convenience functions for structured logging
export const log = {
  info: (message: string, meta?: Record<string, unknown>) =>
    logger.info(message, meta),
  error: (message: string, error?: Error, meta?: Record<string, unknown>) =>
    logger.error(message, { ...meta, error: error?.stack || error }),
  warn: (message: string, meta?: Record<string, unknown>) =>
    logger.warn(message, meta),
  debug: (message: string, meta?: Record<string, unknown>) =>
    logger.debug(message, meta),
};
