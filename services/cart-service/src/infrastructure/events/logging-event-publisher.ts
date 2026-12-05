import type { Logger } from 'pino';

import type { EventPublisher } from '../../application/ports.js';
import type { CartEvent } from '../../domain/cart/cart-events.js';

/**
 * In-process publisher that writes each domain event as a structured log line.
 * Swapping it for a message broker (RabbitMQ, SNS/SQS) only requires a new adapter.
 */
export class LoggingEventPublisher implements EventPublisher {
  constructor(private readonly logger: Logger) {}

  public publish(events: readonly CartEvent[]): Promise<void> {
    for (const event of events) {
      this.logger.info({ event }, `Domain event: ${event.type}`);
    }
    return Promise.resolve();
  }
}
