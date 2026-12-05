import type { Logger } from 'pino';

import { createLogger } from '../../src/infrastructure/logging/logger.js';

export function createSilentLogger(): Logger {
  return createLogger({ serviceName: 'identity-service-test', level: 'silent', pretty: false });
}
