import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/bricolage-grotesque';
import './styles/main.css';

import { createPinia } from 'pinia';
import { createApp, watch } from 'vue';

import { configureApi } from './api/client';
import App from './App.vue';
import { currentLocale, i18n } from './i18n';
import { createAppRouter } from './router';
import { useAuthStore } from './stores/auth';
import { useToastStore } from './stores/toasts';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(i18n);

const router = createAppRouter();
const auth = useAuthStore(pinia);
const toasts = useToastStore(pinia);

configureApi({
  getToken: () => auth.token,
  onUnauthorized: () => {
    auth.expire();
  },
});

// When the session expires (timer or a 401), explain why and send the user to sign in.
watch(
  () => auth.lastEnd,
  async (reason) => {
    if (reason === 'expired') {
      toasts.notify('toast.sessionExpired', 'info');
      const current = router.currentRoute.value;
      if (current.meta.requiresAuth) {
        await router.push({ name: 'login', query: { redirect: current.fullPath } });
      }
    }
  },
);

document.documentElement.lang = currentLocale();
app.use(router);
app.mount('#app');
