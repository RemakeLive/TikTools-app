import type { BrokerBackend } from '../api/plugin-webview-host/broker-contract.ts';

const PLUGIN = 'sonicboom.server';
const SPEAK = PLUGIN + '.speak';
const SOURCE = 'plugin-action-options:' + SPEAK;
export const SONICBOOM_CONTROLS = ['pause', 'resume', 'skip', 'stop'] as const;
export type SonicBoomControl = typeof SONICBOOM_CONTROLS[number];
type Option = { value: string; label: string };

export function supportsSonicBoomInline(pluginId: string, pageId: string): boolean {
  return pluginId === PLUGIN && pageId === 'tts';
}

function readOptions(values: unknown[]): Option[] {
  return values.flatMap((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    const row = value as Record<string, unknown>;
    return typeof row.value === 'string' && row.value.trim() && row.disabled !== true
      ? [{ value: row.value, label: typeof row.label === 'string' ? row.label : row.value }]
      : [];
  });
}

// The application owns this Vue view. Installed plugin HTML and scripts are
// never mounted in the host DOM. All I/O uses the existing scoped control broker.
export function createSonicBoomInline(backend: BrokerBackend, signal: AbortSignal) {
  async function run(action: string, config: Record<string, unknown> = {}): Promise<void> {
    const result = await backend.executeAction(action, config, signal);
    if (!result || typeof result !== 'object' || Array.isArray(result) || !('ok' in result)) {
      throw new Error('Invalid response from SonicBoom');
    }
    if (result.ok !== true) {
      const error = 'error' in result ? result.error : undefined;
      throw new Error(typeof error === 'string' && error ? error : 'SonicBoom did not complete the action');
    }
  }
  return {
    async load() {
      const settings = await backend.getSettings(signal);
      const tts = settings.tts && typeof settings.tts === 'object' && !Array.isArray(settings.tts)
        ? settings.tts as Record<string, unknown> : {};
      const preferred = typeof tts.providerId === 'string' ? tts.providerId : '';
      const listing = await backend.getOptions(SOURCE + ':provider', true, undefined, signal);
      const providers = readOptions(listing.options);
      const provider = providers.find(item => item.value === preferred)?.value
        ?? providers.find(item => item.value === listing.selected)?.value
        ?? providers[0]?.value ?? '';
      return {
        providers, provider,
        voice: typeof tts.defaultVoice === 'string' ? tts.defaultVoice
          : typeof settings.defaultVoice === 'string' ? settings.defaultVoice : '',
        language: typeof tts.language === 'string' && tts.language ? tts.language
          : typeof settings.defaultLanguage === 'string' && settings.defaultLanguage ? settings.defaultLanguage : 'en',
      };
    },
    async voices(provider: string) {
      const listing = await backend.getOptions(SOURCE + ':voice', true, { provider }, signal);
      return readOptions(listing.options);
    },
    async speak(text: string, provider: string, voice: string, language: string) {
      const clean = text.trim();
      if (!clean || !provider || !voice) throw new Error('Select a provider and voice, and enter text');
      await run(SPEAK, { text: clean, provider, voice, language, playNow: false });
    },
    async playback(action: SonicBoomControl) {
      if (!SONICBOOM_CONTROLS.includes(action)) throw new Error('Unsupported SonicBoom control');
      await run(PLUGIN + '.' + action);
    },
  };
}
