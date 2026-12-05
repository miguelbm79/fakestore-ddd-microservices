import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

import { useApi } from '@/api/client';
import { call } from '@/api/errors';
import type { UserProfile } from '@/api/types';

interface Session {
  readonly accessToken: string;
  /** Epoch milliseconds. */
  readonly expiresAt: number;
  readonly user: UserProfile;
}

const STORAGE_KEY = 'fakestore.session';
const MS_PER_SECOND = 1_000;

/**
 * The session lives in sessionStorage: it survives a reload but not closing the tab, and the
 * 15-minute token limits the damage if a script ever read it (ADR 0021).
 */
function restoreSession(now: number): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const session = JSON.parse(raw) as Session;
    return session.expiresAt > now ? session : null;
  } catch {
    return null;
  }
}

function persist(session: Session | null): void {
  try {
    if (session) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Without storage the session still works until the page reloads.
  }
}

export type SessionEndReason = 'signed-out' | 'expired';

export const useAuthStore = defineStore('auth', () => {
  const session = ref<Session | null>(restoreSession(Date.now()));
  /** Why the last session ended, so the UI can explain it once. */
  const lastEnd = ref<SessionEndReason | null>(null);
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;

  const isAuthenticated = computed(() => session.value !== null);
  const user = computed(() => session.value?.user ?? null);
  const token = computed(() => session.value?.accessToken ?? null);

  function end(reason: SessionEndReason): void {
    clearTimeout(expiryTimer);
    if (session.value) {
      lastEnd.value = reason;
    }
    session.value = null;
    persist(null);
  }

  function scheduleExpiry(): void {
    clearTimeout(expiryTimer);
    if (session.value) {
      expiryTimer = setTimeout(() => {
        end('expired');
      }, session.value.expiresAt - Date.now());
    }
  }

  async function login(username: string, password: string): Promise<void> {
    const { data } = await call(useApi().POST('/api/auth/login', { body: { username, password } }));
    session.value = {
      accessToken: data.accessToken,
      expiresAt: Date.now() + data.expiresIn * MS_PER_SECOND,
      user: data.user,
    };
    lastEnd.value = null;
    persist(session.value);
    scheduleExpiry();
  }

  function logout(): void {
    end('signed-out');
  }

  /** The gateway rejected the token before our own timer noticed (clock skew, new keys). */
  function expire(): void {
    end('expired');
  }

  scheduleExpiry();

  return { session, user, token, isAuthenticated, lastEnd, login, logout, expire };
});
