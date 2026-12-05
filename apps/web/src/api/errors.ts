export interface ApiErrorDetails {
  /** HTTP status, or 0 when the server could not be reached. */
  readonly status: number;
  /** Stable code from the Problem Details body (e.g. NOT_FOUND), or a client-side one. */
  readonly code: string;
  readonly retryAfterSeconds?: number | null;
  readonly requestId?: string | null;
}

/** What the UI needs to know about a failed API call, whatever caused it. */
export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly retryAfterSeconds: number | null;
  public readonly requestId: string | null;

  constructor(message: string, details: ApiErrorDetails) {
    super(message);
    this.name = 'ApiError';
    this.status = details.status;
    this.code = details.code;
    this.retryAfterSeconds = details.retryAfterSeconds ?? null;
    this.requestId = details.requestId ?? null;
  }

  public get isNotFound(): boolean {
    return this.status === 404;
  }

  public get isConflict(): boolean {
    return this.status === 409;
  }

  /** Builds the error from an RFC 9457 Problem Details body when there is one. */
  public static fromResponse(response: Response, body: unknown): ApiError {
    const problem = isRecord(body) ? body : {};
    const detail = typeof problem.detail === 'string' ? problem.detail : response.statusText;
    const code =
      typeof problem.code === 'string' ? problem.code : `HTTP_${String(response.status)}`;
    const requestId = typeof problem.requestId === 'string' ? problem.requestId : null;
    const retryAfter = Number(response.headers.get('retry-after'));

    return new ApiError(detail || `Request failed with status ${String(response.status)}`, {
      status: response.status,
      code,
      retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
      requestId,
    });
  }

  public static network(cause: unknown): ApiError {
    const error = new ApiError('The server could not be reached.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
    error.cause = cause;
    return error;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

interface FetchResult<T> {
  readonly data?: T;
  readonly error?: unknown;
  readonly response: Response;
}

/**
 * Awaits an openapi-fetch call and returns its data, or throws an ApiError.
 * Components and stores then handle one error type instead of three shapes.
 */
export async function call<T>(request: Promise<FetchResult<T>>): Promise<T> {
  let result: FetchResult<T>;
  try {
    result = await request;
  } catch (cause) {
    throw ApiError.network(cause);
  }

  if (!result.response.ok || result.error !== undefined) {
    throw ApiError.fromResponse(result.response, result.error);
  }
  return result.data as T;
}
