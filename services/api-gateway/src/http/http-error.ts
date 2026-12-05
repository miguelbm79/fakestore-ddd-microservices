/** An error the gateway answers itself, with a fixed HTTP status and a stable code. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'HttpError';
  }
}

export const unauthorized = (message: string, options?: ErrorOptions): HttpError =>
  new HttpError(401, 'UNAUTHORIZED', message, options);

export const authenticationUnavailable = (options?: ErrorOptions): HttpError =>
  new HttpError(
    503,
    'AUTHENTICATION_UNAVAILABLE',
    'Access tokens cannot be verified right now. Please try again later.',
    options,
  );
