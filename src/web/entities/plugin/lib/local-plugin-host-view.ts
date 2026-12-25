declare global {
  interface Window {
    __TIKTOOLS_LOCAL_TRUSTED_LAB__?: true;
  }
}

/** This flag is installed by the local acceptance harness, never a plugin manifest. */
export function localTrustedLabEnabled(): boolean {
  return import.meta.env.DEV && import.meta.env.MODE === 'host-view-local'
    && window.__TIKTOOLS_LOCAL_TRUSTED_LAB__ === true;
}
