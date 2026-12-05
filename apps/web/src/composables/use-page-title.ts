import { onBeforeUnmount, ref, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';

/** A title set by the current page (e.g. the product name), instead of its route's title. */
const pageTitle = ref<string | null>(null);

/** For pages whose title depends on their data. Cleared when the page goes away. */
export function usePageTitle(title: () => string | null): void {
  watchEffect(() => {
    pageTitle.value = title();
  });
  onBeforeUnmount(() => {
    pageTitle.value = null;
  });
}

/**
 * Keeps document.title as "<page> | Fake Store": updated on every navigation and when the
 * language changes. Screen readers announce it, and it names the browser tab and history entry.
 */
export function useDocumentTitle(): void {
  const route = useRoute();
  const { t } = useI18n();
  watchEffect(() => {
    const appName = t('app.name');
    const page = pageTitle.value ?? (route.meta.titleKey ? t(route.meta.titleKey) : null);
    document.title = page ? `${page} | ${appName}` : appName;
  });
}
