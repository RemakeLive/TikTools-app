import type { InjectionKey, Ref } from 'vue';

/** Only runtimes with an optional sign-in prompt expose this preference. */
export const startupLoginKey: InjectionKey<{ enabled: Ref<boolean>; label: string }> = Symbol('startup-login');

/** A practice workspace can display sample data but never owns a real login. */
export const practiceAccountKey: InjectionKey<{
  title: string;
  detail: string;
  save: string;
  open?: () => void;
}> = Symbol('practice-account');
