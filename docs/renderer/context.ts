import { inject, ref, type Ref } from 'vue';
export interface Context {
  lang: Ref<string>;
  page: Ref<{ relativePath: string }>;
  isDark: Ref<boolean>;
}
export const dark = ref(false);
export function useData() {
  const context = inject<Context>('docs');
  if (!context) throw new Error('Missing documentation context');
  return context;
}
export function withBase(path: string) {
  return import.meta.env.BASE_URL + path.replace(/^\//, '');
}
