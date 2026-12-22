import type { InjectionKey, Ref } from 'vue';

export interface PluginRecommendation {
  id: string;
  name: string;
  open: Ref<boolean>;
}

export const recommendationKey: InjectionKey<PluginRecommendation> = Symbol('pluginRecommendation');
