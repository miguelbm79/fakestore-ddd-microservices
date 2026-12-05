<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import { ApiError } from '@/api/errors';
import { safeRedirect } from '@/router';
import { useAuthStore } from '@/stores/auth';

/** Fake Store's public demo account (https://fakestoreapi.com/docs). Not a secret. */
const DEMO_ACCOUNT = { username: 'mor_2314', password: '83r5^_' } as const;
const SECONDS_PER_MINUTE = 60;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const username = ref('');
const password = ref('');
const submitting = ref(false);
const errorMessage = ref<string | null>(null);
const redirect = computed(() => safeRedirect(route.query.redirect));

function messageFor(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return t('auth.errors.invalid');
  }
  if (error instanceof ApiError && error.status === 429) {
    const minutes = Math.max(
      1,
      Math.ceil((error.retryAfterSeconds ?? SECONDS_PER_MINUTE) / SECONDS_PER_MINUTE),
    );
    return t('auth.errors.tooMany', { n: minutes }, minutes);
  }
  return t('auth.errors.unavailable');
}

function fillDemoAccount(): void {
  username.value = DEMO_ACCOUNT.username;
  password.value = DEMO_ACCOUNT.password;
  errorMessage.value = null;
}

async function submit(): Promise<void> {
  if (!username.value.trim() || !password.value) {
    errorMessage.value = t('auth.errors.required');
    return;
  }
  submitting.value = true;
  errorMessage.value = null;
  try {
    await auth.login(username.value.trim(), password.value);
    await router.replace(redirect.value ?? { name: 'catalog' });
  } catch (error) {
    errorMessage.value = messageFor(error);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-sm flex-col gap-6">
    <div class="flex flex-col gap-2">
      <h1 class="text-4xl font-extrabold">{{ t('auth.title') }}</h1>
      <p v-if="redirect" class="text-fg-muted">{{ t('auth.redirectNote') }}</p>
      <p class="text-fg-muted">{{ t('auth.intro') }}</p>
    </div>

    <form
      class="flex flex-col gap-4 rounded-lg border border-edge bg-surface p-6"
      novalidate
      @submit.prevent="submit"
    >
      <label class="flex flex-col gap-1 font-semibold">
        {{ t('auth.username') }}
        <input
          v-model="username"
          class="field font-normal"
          name="username"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          :aria-invalid="errorMessage !== null"
          aria-describedby="login-error"
        />
      </label>
      <label class="flex flex-col gap-1 font-semibold">
        {{ t('auth.password') }}
        <input
          v-model="password"
          class="field font-normal"
          name="password"
          type="password"
          autocomplete="current-password"
          :aria-invalid="errorMessage !== null"
          aria-describedby="login-error"
        />
      </label>

      <p id="login-error" class="min-h-6 text-sm font-semibold text-alert" role="alert">
        {{ errorMessage }}
      </p>

      <button type="submit" class="btn-primary" :disabled="submitting">
        {{ submitting ? t('auth.submitting') : t('auth.submit') }}
      </button>
    </form>

    <div class="flex flex-col items-start gap-1 text-sm text-fg-muted">
      <p>{{ t('auth.demoHint', DEMO_ACCOUNT) }}</p>
      <button type="button" class="btn-quiet -ml-2" @click="fillDemoAccount">
        {{ t('auth.demo') }}
      </button>
    </div>
  </div>
</template>
