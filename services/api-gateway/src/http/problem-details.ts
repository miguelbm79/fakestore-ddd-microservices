import { STATUS_CODES } from 'node:http';

import type { Request, Response } from 'express';

export interface ValidationIssue {
  readonly field: string;
  readonly message: string;
}

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

/** Error response body following RFC 9457 (Problem Details for HTTP APIs). */
export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail: string;
  readonly instance: string;
  readonly code: string;
  readonly requestId?: string;
  readonly errors?: readonly ValidationIssue[];
}

export interface ProblemInput {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly errors?: readonly ValidationIssue[];
}

export function getRequestId(req: Request): string | undefined {
  return typeof req.id === 'string' ? req.id : undefined;
}

export function buildProblem(req: Request, input: ProblemInput): ProblemDetails {
  const requestId = getRequestId(req);

  return {
    type: 'about:blank',
    title: STATUS_CODES[input.status] ?? 'Error',
    status: input.status,
    detail: input.detail,
    instance: req.originalUrl,
    code: input.code,
    ...(requestId ? { requestId } : {}),
    ...(input.errors && input.errors.length > 0 ? { errors: input.errors } : {}),
  };
}

export function sendProblem(res: Response, problem: ProblemDetails): void {
  res.status(problem.status).type(PROBLEM_CONTENT_TYPE).json(problem);
}
