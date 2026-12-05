import type { z } from 'zod';

import { ValidationError, type ValidationIssue } from '../../shared/errors/app-error.js';

function toIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join('.') || 'request',
    message: issue.message,
  }));
}

/** Validates untrusted input (params, query, body) at the edge of the system. */
export function parseOrThrow<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
  message: string,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(message, toIssues(result.error));
  }
  return result.data;
}
