import { parseDemoOptions } from './scenarios.ts';
import { isAppTheme } from '@/shared/lib/app-theme.ts';
import { installDemoAppearance } from './appearance.ts';
import { installDemoStorage, memoryStorage } from './storage.ts';
import { contextInstance, contextName } from './context-instance.ts';
import { DEMO_STORAGE_PREFIX, demoParam, demoRootData, showcaseMode } from './contract.ts';
import '@/app/styles/demo.generated.css';

function demoBacking(instance: string, isolated: boolean) {
  if (!isolated) {
    try {
      const probe = `${DEMO_STORAGE_PREFIX}${instance}.probe`;
      sessionStorage.setItem(probe, '1');
      sessionStorage.removeItem(probe);
      return { local: localStorage, session: sessionStorage };
    } catch { /* Standalone users can also block storage. */ }
  }
  return { local: memoryStorage(), session: memoryStorage() };
}

// Storage is configured BEFORE importing modules that cache preferences or journals.
try {
  const options = parseDemoOptions(location.search);
  // The embedding page owns the opaque frame's wire ID. Only contexts with
  // persistent storage need a second nonce to isolate copied URLs across tabs.
  const isolated = options.framed && window.parent !== window && window.origin === 'null';
  if (!isolated) {
    options.instance = contextInstance(options.instance, window.name, () => crypto.randomUUID());
    window.name = contextName(options.instance);
  }
  const url = new URL(location.href); url.searchParams.set(demoParam.instance, options.instance); url.searchParams.set(demoParam.locale, options.locale);
  if (location.href !== url.href) history.replaceState(history.state, '', url);
  if (options.live && !import.meta.env.VITE_TIKTOOLS_DEMO_RELAY) {
    options.live = false;
    url.searchParams.delete(demoParam.live);
    history.replaceState(history.state, '', url);
  }
  const backing = demoBacking(options.instance, isolated);
  const storage = installDemoStorage(options.instance, backing);
  const customizable = !options.embed && !options.framed && !options.showcase && !options.preview;
  if (customizable) document.documentElement.dataset.demoStandalone = 'true';
  const requestedTheme = new URLSearchParams(location.search).get(demoParam.theme);
  const appearance = () => installDemoAppearance(isAppTheme(requestedTheme) ? requestedTheme : undefined, customizable);
  document.documentElement.lang = options.locale;
  if (options.embed) document.documentElement.dataset[demoRootData.panel] = options.embed;
  if (options.framed) document.documentElement.dataset[demoRootData.frame] = 'true';
  if (options.showcase) document.documentElement.dataset[demoRootData.showcase] = options.record ? showcaseMode.record : showcaseMode.live;
  if (customizable && window === window.top) {
    const { mountStandalone } = await import('./standalone.ts');
    await mountStandalone(options, storage, appearance, backing, unavailable);
  } else {
    const theme = appearance();
    const { bootDemo } = await import('./mount-demo.ts');
    try { await bootDemo(options, storage, theme); }
    catch (error) { theme.dispose(); throw error; }
  }
} catch (error) {
  unavailable(error);
}

function unavailable(error: unknown) {
  const message = document.createElement('p'); message.setAttribute('role', 'alert');
  message.textContent = error instanceof Error ? error.message : 'Demo unavailable.';
  document.body.replaceChildren(message);
}
