import type { RequestHandler } from 'express';

import { CUSTOMER_ID_HEADER } from '@fakestore/service-kit/http';

import {
  InvalidTokenError,
  KeySetUnavailableError,
  type TokenVerifier,
} from '../../security/token-verifier.js';
import { authenticationUnavailable, unauthorized } from '../http-error.js';

const BEARER_TOKEN = /^Bearer\s+(\S+)$/i;

/**
 * Runs for every request: removes any identity header sent by the client, so nobody can
 * impersonate another customer by setting x-customer-id themselves.
 */
export const stripIdentityHeaders: RequestHandler = (req, _res, next) => {
  // Literal key on purpose (no dynamic delete); it is CUSTOMER_ID_HEADER, the header
  // downstream services trust and only the gateway may set.
  delete req.headers['x-customer-id'];
  next();
};

/**
 * Protects a route: requires a valid Bearer token, then forwards the authenticated user id
 * downstream as x-customer-id. The token itself is not forwarded (least privilege).
 */
export function createAuthenticate(verifier: TokenVerifier): RequestHandler {
  return async (req, _res, next) => {
    const token = BEARER_TOKEN.exec(req.headers.authorization ?? '')?.[1];
    if (!token) {
      throw unauthorized('A Bearer access token is required.');
    }

    try {
      const user = await verifier.verify(token);
      req.headers[CUSTOMER_ID_HEADER] = String(user.userId);
      delete req.headers.authorization;
    } catch (error) {
      if (error instanceof InvalidTokenError) {
        throw unauthorized(error.message, { cause: error });
      }
      if (error instanceof KeySetUnavailableError) {
        throw authenticationUnavailable({ cause: error });
      }
      throw error;
    }
    next();
  };
}
