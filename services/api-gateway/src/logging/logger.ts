import { pino, type Logger } from 'pino';

import type { LogLevel } from '../config/env.js';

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

/** Structured JSON logs in production, human-readable logs in development. */
export function createLogger({ serviceName, level, pretty }: LoggerOptions): Logger {
  return pino({
    level,
    base: { service: serviceName },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
    ...(pretty
      ? {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:standard' },
          },
        }
      : {}),
  });
}
