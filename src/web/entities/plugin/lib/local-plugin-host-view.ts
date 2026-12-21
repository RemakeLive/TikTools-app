/** Browser-only acceptance seam. The packaged app has no local preview registration. */
export interface LocalPluginHostView {
  mount(root: HTMLElement): () => void;
}

declare global {
  interface Window {
    __TIKTOOLS_LOCAL_TRUSTED_LAB__?: true;
    __TIKTOOLS_LOCAL_PLUGIN_VIEW__?: {
      pluginId: string;
      pageId: string;
      view: LocalPluginHostView;
    };
  }
}

export function localPluginHostView(pluginId: string, pageId: string): LocalPluginHostView | undefined {
  if (import.meta.env.MODE !== 'host-view-local') return;
  const preview = window.__TIKTOOLS_LOCAL_PLUGIN_VIEW__;
  if (preview?.pluginId === pluginId && preview.pageId === pageId) return preview.view;
}


/** This flag is installed by the local acceptance harness, never a plugin manifest. */
export function localTrustedLabEnabled(): boolean {
  return import.meta.env.DEV && import.meta.env.MODE === 'host-view-local'
    && window.__TIKTOOLS_LOCAL_TRUSTED_LAB__ === true;
}
