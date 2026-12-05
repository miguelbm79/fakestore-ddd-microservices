<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import { useTheme } from '@/composables/use-theme';
import { setLocale, SUPPORTED_LOCALES, type Locale } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { useCartStore } from '@/stores/cart';
import { useToastStore } from '@/stores/toasts';

import AppIcon from './AppIcon.vue';

const { t, locale } = useI18n();
const router = useRouter();
const auth = useAuthStore();
const { isAuthenticated, user } = storeToRefs(auth);
const { itemCount } = storeToRefs(useCartStore());
const { isDark, toggle } = useTheme();
const toasts = useToastStore();
// displayName is already capitalized ("David Morrison"); Fake Store's firstName is not.
const firstName = computed(() => user.value?.displayName.split(' ')[0] ?? '');

function chooseLocale(next: Locale): void {
  setLocale(next);
}

async function signOut(): Promise<void> {
  auth.logout();
  toasts.notify('toast.signedOut', 'info');
  await router.push({ name: 'catalog' });
}
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-edge bg-surface/95 backdrop-blur">
    <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
      <RouterLink
        :to="{ name: 'catalog' }"
        class="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight"
        :aria-label="t('app.home')"
      >
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
          <path
            d="M11 4h15a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H11l-7-12z"
            fill="#ffd23f"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
          />
          <circle cx="12" cy="16" r="2.5" fill="currentColor" />
        </svg>
        <span>{{ t('app.name') }}</span>
      </RouterLink>

      <nav :aria-label="t('nav.main')" class="flex items-center gap-1">
        <RouterLink :to="{ name: 'catalog' }" class="nav-link">{{ t('nav.shop') }}</RouterLink>
        <RouterLink :to="{ name: 'orders' }" class="nav-link">{{ t('nav.orders') }}</RouterLink>
      </nav>

      <div class="ml-auto flex items-center gap-2">
        <div
          role="group"
          :aria-label="t('nav.language')"
          class="flex rounded-md border border-edge p-0.5"
        >
          <button
            v-for="code in SUPPORTED_LOCALES"
            :key="code"
            type="button"
            class="rounded px-2 py-1 text-sm font-semibold"
            :class="
              locale === code
                ? 'bg-ink text-white dark:bg-tag dark:text-ink'
                : 'text-fg-muted hover:text-fg'
            "
            :aria-pressed="locale === code"
            :lang="code"
            @click="chooseLocale(code)"
          >
            {{ code.toUpperCase() }}
          </button>
        </div>

        <button
          type="button"
          class="grid h-9 w-9 place-items-center rounded-md border border-edge hover:bg-sunken"
          :aria-label="isDark ? t('nav.themeToLight') : t('nav.themeToDark')"
          data-testid="theme-toggle"
          @click="toggle"
        >
          <AppIcon :name="isDark ? 'sun' : 'moon'" />
        </button>

        <template v-if="isAuthenticated && user">
          <span class="hidden text-sm text-fg-muted sm:inline">{{
            t('nav.greeting', { name: firstName })
          }}</span>
          <button type="button" class="btn-quiet text-sm" @click="signOut">
            {{ t('nav.signOut') }}
          </button>
        </template>
        <RouterLink v-else :to="{ name: 'login' }" class="btn-quiet text-sm">{{
          t('nav.signIn')
        }}</RouterLink>

        <RouterLink
          :to="{ name: 'cart' }"
          class="relative grid h-10 w-10 place-items-center rounded-md hover:bg-sunken"
          :aria-label="t('nav.cart', itemCount)"
          data-testid="cart-link"
        >
          <AppIcon name="cart" class="text-xl" />
          <span
            v-if="itemCount > 0"
            :key="itemCount"
            class="cart-count absolute -right-1 -top-1 min-w-5 rounded-sm bg-tag px-1 text-center text-xs font-bold text-ink"
            aria-hidden="true"
            data-testid="cart-count"
            >{{ itemCount }}</span
          >
        </RouterLink>
      </div>
    </div>
  </header>
</template>

<style scoped>
.nav-link {
  border-radius: 0.375rem;
  padding: 0.375rem 0.75rem;
  font-weight: 600;
  color: var(--fg-muted);
}

.nav-link:hover,
.nav-link.router-link-exact-active {
  color: var(--fg);
}

.nav-link.router-link-exact-active {
  text-decoration: underline;
  text-decoration-color: var(--color-tag);
  text-decoration-thickness: 3px;
  text-underline-offset: 6px;
}

/* The one motion moment: the count pops when it changes (it is re-created via :key). */
.cart-count {
  animation: pop 240ms ease-out;
}

@keyframes pop {
  0% {
    transform: scale(0.6);
  }
  70% {
    transform: scale(1.15);
  }
  100% {
    transform: scale(1);
  }
}
</style>
