import type { Logger } from 'pino';

import { createLogger } from '../../src/infrastructure/logging/logger.js';

export function createSilentLogger(): Logger {
  return createLogger({ serviceName: 'cart-service-test', level: 'silent', pretty: false });
}
