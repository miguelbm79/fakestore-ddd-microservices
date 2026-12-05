import { pino, type DestinationStream, type Logger, type LoggerOptions as PinoOptions } from 'pino';

import type { LogLevel } from '../config/environment.js';

export interface LoggerOptions {
  readonly serviceName: string;
  readonly level: LogLevel;
  readonly pretty: boolean;
}

const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
];

/**
 * Structured JSON logs in production, human-readable logs in development.
 * `destination` lets tests capture the output; by default logs go to stdout.
 */
export function createLogger(
  { serviceName, level, pretty }: LoggerOptions,
  destination?: DestinationStream,
): Logger {
  const options: PinoOptions = {
    level,
    base: { service: serviceName },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
  };

  if (pretty) {
    return pino({
      ...options,
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:standard' },
      },
    });
  }
  return destination ? pino(options, destination) : pino(options);
}
