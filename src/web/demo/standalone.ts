import { createApp, h, nextTick, ref, shallowRef } from 'vue';
import { installRemakeLocale } from '@/shared/i18n/remake-ui.ts';
import { currentAppTheme } from '@/shared/lib/app-theme.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import { DEMO_STORAGE_PREFIX } from './contract.ts';
import { bootDemo } from './mount-demo.ts';
import { toolbarCopy } from './toolbar-copy.ts';

/**
 * Mount the access frame outside the fictional workspace. Reparenting an
 * iframe would reload its document and lose the authenticated client.
 */
export async function mountStandalone(
  options: Parameters<typeof bootDemo>[0],
  storage: Parameters<typeof bootDemo>[1],
  appearance: () => Parameters<typeof bootDemo>[2],
  backing: { local: Storage; session: Storage },
  unavailable: (error: unknown) => void,
) {
  const key = DEMO_STORAGE_PREFIX + options.instance + '.workspace';
  // Reopen only a workspace entry the user chose in this tab's history.
  let resume = history.state?.[key] === true;
  function remember(active: boolean) {
    try {
      const state = { ...history.state, [key]: active };
      if (active && !resume) history.pushState(state, '');
      else history.replaceState(state, '');
    } catch { /* Access can continue without history. */ }
  }

  const frame = shallowRef<HTMLIFrameElement | null>(null);
  const source = ref('');
  const height = ref(440);
  const workspace = ref(false);
  const pending = ref(false);
  let deadline: number | undefined;
  function ready() {
    window.clearTimeout(deadline);
    pending.value = false;
  }
  const title = toolbarCopy[options.locale].webTitle;
  const root = document.documentElement;
  const mount = document.createElement('div');
  document.body.append(mount);
  let demo: Awaited<ReturnType<typeof bootDemo>> | undefined;
  let theme = appearance();

  async function start(returning: boolean) {
    root.dataset.demo = '';
    root.dataset.demoStandalone = 'true';
    if (returning) theme = appearance();
    try {
      demo = await bootDemo(options, storage, theme, options.live ? undefined : backing.local, { open, returning });
    } catch (error) {
      theme.dispose();
      throw error;
    }
  }

  let launcher: HTMLElement | undefined;
  function open() {
    if (source.value) return;
    launcher = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const url = new URL('../app/', document.baseURI);
    url.searchParams.set('locale', options.locale);
    url.searchParams.set('entry', 'login');
    url.searchParams.set('theme', currentAppTheme());
    if (resume) url.searchParams.set('resume', '1');
    pending.value = true;
    deadline = window.setTimeout(close, 35_000);
    height.value = 440;
    source.value = url.href;
  }

  function close() {
    if (!source.value) return;
    ready();
    source.value = '';
    remember(false);
    resume = false;
    workspace.value = false;
    if (!demo) {
      theme.dispose();
      void start(true).catch(unavailable);
    } else {
      void nextTick(() => {
        const target = launcher?.isConnected ? launcher : document.querySelector<HTMLElement>('.demo-toolbar__open-app');
        target?.focus();
        launcher = undefined;
      });
    }
  }

  function message(event: MessageEvent) {
    if (!source.value || !frame.value?.contentWindow || event.source !== frame.value.contentWindow
        || event.origin !== location.origin) return;
    if (event.data === 'tiktools:workspace-logout') return close();
    if (workspace.value) return;
    if (event.data === 'tiktools:login-ready') return ready();
    if (event.data === 'tiktools:login-close') return close();
    if (event.data?.type === 'tiktools:login-size' && Number.isFinite(event.data.height)) {
      height.value = Math.max(240, Math.min(1200, event.data.height));
    }
    if (event.data !== 'tiktools:workspace-ready') return;
    ready();
    workspace.value = true;
    remember(true);
    demo?.dispose();
    demo = undefined;
    theme.dispose();
    delete root.dataset.demo;
    delete root.dataset.demoStandalone;
    void nextTick(() => frame.value?.focus());
  }

  // The toolbar is part of the disposable demo, while the login and its
  // workspace are one continuously mounted document.
  const access = createApp({
    render: () => source.value ? h(BaseDialog, {
      open: true, title, width: 432, closable: !workspace.value,
      'onUpdate:open': (value: boolean) => { if (!value && !workspace.value) close(); },
    }, () => [
      h('iframe', {
        ref: frame, class: 'demo-app-access', title, height: height.value,
        'aria-busy': pending.value || undefined,
        'data-workspace': workspace.value || undefined,
        src: source.value, referrerpolicy: 'no-referrer',
      }),
      pending.value && h('div', { class: 'demo-app-pending' }, [
        h('progress', { 'aria-label': title }),
        h(BaseButton, { onClick: close }, () => toolbarCopy[options.locale].demo),
      ]),
    ]) : null,
  });
  access.use(installRemakeLocale);
  function navigate() {
    if (history.state?.[key] === true && !source.value) {
      resume = true;
      open();
    } else if ((workspace.value || resume) && !history.state?.[key]) close();
  }
  window.addEventListener('popstate', navigate);
  window.addEventListener('message', message);
  access.onUnmount(() => {
    window.clearTimeout(deadline);
    window.removeEventListener('popstate', navigate);
    window.removeEventListener('message', message);
  });
  access.mount(mount);
  if (resume) {
    document.getElementById('demo-controls')?.remove();
    open();
  } else await start(false);
}
