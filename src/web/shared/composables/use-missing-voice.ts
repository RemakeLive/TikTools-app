import { ref, watch } from 'vue';

export function useMissingVoice(active: () => boolean) {
  const missingVoice = ref(false);
  watch(active, (speech, _, cleanup) => {
    missingVoice.value = false;
    if (!speech) return;
    const synth = window.speechSynthesis;
    const refresh = () => {
      missingVoice.value = typeof SpeechSynthesisUtterance === 'undefined' || !synth?.getVoices().some(voice => voice.localService);
    };
    refresh();
    synth?.addEventListener('voiceschanged', refresh);
    cleanup(() => synth?.removeEventListener('voiceschanged', refresh));
  }, { immediate: true });
  return missingVoice;
}
