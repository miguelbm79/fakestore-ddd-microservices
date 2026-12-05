import { Writable } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { createLogger } from '../../../src/logging/logger.js';

function memoryStream(): { stream: Writable; output: () => string } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done): void {
      chunks.push(chunk.toString());
      done();
    },
  });
  return { stream, output: () => chunks.join('') };
}

describe('createLogger', () => {
  it('writes JSON lines tagged with the service name and an ISO timestamp', () => {
    const { stream, output } = memoryStream();
    const logger = createLogger(
      { serviceName: 'cart-service', level: 'info', pretty: false },
      stream,
    );

    logger.info('hello');

    const line = JSON.parse(output()) as Record<string, unknown>;
    expect(line).toMatchObject({ service: 'cart-service', msg: 'hello' });
    expect(line.time).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('drops messages below the configured level', () => {
    const { stream, output } = memoryStream();
    const logger = createLogger({ serviceName: 'svc', level: 'warn', pretty: false }, stream);

    logger.info('ignored');

    expect(output()).toBe('');
  });

  it('redacts credentials if a request with headers is ever logged', () => {
    const { stream, output } = memoryStream();
    const logger = createLogger({ serviceName: 'svc', level: 'info', pretty: false }, stream);

    logger.info({ req: { headers: { authorization: 'Bearer secret', cookie: 'sid=1' } } }, 'x');

    expect(output()).not.toContain('secret');
    expect(output()).not.toContain('sid=1');
    expect(output()).toContain('[REDACTED]');
  });
});
