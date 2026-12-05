import type { Logger } from 'pino';

import { createLogger } from '@fakestore/service-kit/logging';

export function createSilentLogger(): Logger {
  return createLogger({ serviceName: 'identity-service-test', level: 'silent', pretty: false });
}
