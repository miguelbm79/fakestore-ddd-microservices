import { HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';

/** Absolute URL of an API path, as the browser app calls it (same origin). */
export const apiUrl = (path: string): string => new URL(path, window.location.origin).href;

export const server = setupServer();

export const PROBLEM_HEADERS = { 'content-type': 'application/problem+json' };

export { HttpResponse, http };
