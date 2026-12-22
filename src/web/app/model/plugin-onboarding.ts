import { ref } from 'vue';
import type { PluginRecommendation } from '@/entities/plugin/lib/recommendation.ts';
import { appStorage } from '@/shared/lib/app-storage.ts';

declare global {
  interface Window {
    __tiktools_first_run__?: boolean;
  }
}

// The catalog has no ordered recommendation feed. Keep the official package
// metadata in the desktop entry only, separate from the shared demo shell.
const firstRecommendation = { id: 'tiktools.event-gateway', name: 'Overlays' };
const shownKey = 'tiktools-plugin-onboarding-shown';

export function pluginOnboarding(): PluginRecommendation {
  const open = ref(false);
  if (window.__tiktools_first_run__ === true) {
    try {
      const storage = appStorage();
      if (!storage.getItem(shownKey)) {
        storage.setItem(shownKey, '1');
        open.value = true;
      }
    } catch {
      // Storage is unavailable. The catalog can still open the recommendation.
    }
  }
  return { ...firstRecommendation, open };
}
