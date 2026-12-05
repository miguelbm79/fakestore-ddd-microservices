import { ref, shallowRef, type Ref, type ShallowRef } from 'vue';

import { ApiError } from '@/api/errors';

export type ResourceStatus = 'loading' | 'ready' | 'not-found' | 'error';

export interface Resource<T> {
  readonly data: ShallowRef<T | null>;
  readonly status: Ref<ResourceStatus>;
  readonly error: ShallowRef<ApiError | null>;
  /** Loads (again). Only the latest call updates the state, so fast filter changes never show stale data. */
  readonly load: () => Promise<void>;
}

/** Loading, error, not-found and retry handling for one API query. */
export function useResource<T>(loader: () => Promise<T>): Resource<T> {
  const data = shallowRef<T | null>(null);
  const status = ref<ResourceStatus>('loading');
  const error = shallowRef<ApiError | null>(null);
  let latest = 0;

  async function load(): Promise<void> {
    const call = ++latest;
    status.value = 'loading';
    error.value = null;
    try {
      const value = await loader();
      if (call === latest) {
        data.value = value;
        status.value = 'ready';
      }
    } catch (cause) {
      if (call !== latest) {
        return;
      }
      const apiError = cause instanceof ApiError ? cause : ApiError.network(cause);
      error.value = apiError;
      status.value = apiError.isNotFound ? 'not-found' : 'error';
    }
  }

  return { data, status, error, load };
}
