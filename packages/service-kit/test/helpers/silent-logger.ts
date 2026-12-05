import type { Logger } from 'pino';

import { createLogger } from '../../src/logging/logger.js';

export function createSilentLogger(): Logger {
  return createLogger({ serviceName: 'service-kit-test', level: 'silent', pretty: false });
}
