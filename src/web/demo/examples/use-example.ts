import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { exampleText } from './text.ts';

export function useExample(props: { readonly state: string; readonly locale?: string }) {
  const { locale } = useI18n();
  const t = computed(() => exampleText(props.locale ?? locale.value));
  const disabled = computed(() => props.state === 'disabled' || props.state === 'loading');
  return { t, disabled, locale };
}
