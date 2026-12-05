import { computed, ref, type ComputedRef } from 'vue';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'fakestore.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

// Module-level state: every component shares one theme.
const preference = ref<ThemePreference>(readPreference());
const systemPrefersDark = ref(window.matchMedia(DARK_QUERY).matches);
const isDark = computed(
  () => preference.value === 'dark' || (preference.value === 'system' && systemPrefersDark.value),
);

function apply(): void {
  document.documentElement.classList.toggle('dark', isDark.value);
}

let listening = false;

function listenToSystem(): void {
  if (listening) {
    return;
  }
  listening = true;
  window.matchMedia(DARK_QUERY).addEventListener('change', (event) => {
    systemPrefersDark.value = event.matches;
    apply();
  });
}

export interface ThemeControls {
  readonly isDark: ComputedRef<boolean>;
  /** Saves an explicit light or dark choice; until then the system setting is followed. */
  readonly toggle: () => void;
}

export function useTheme(): ThemeControls {
  listenToSystem();

  function toggle(): void {
    preference.value = isDark.value ? 'light' : 'dark';
    try {
      localStorage.setItem(STORAGE_KEY, preference.value);
    } catch {
      // Not persisted; the choice still applies to this page.
    }
    apply();
  }

  return { isDark, toggle };
}
