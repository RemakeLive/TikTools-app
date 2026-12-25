/** Desktop installs a guarded sender. The raw sender supports browser host fixtures. */
export function ownerIpc(): Window['ipc'] {
  if (typeof window === 'undefined' || (window.top && window.top !== window)) return undefined;
  return window.__tiktoolsOwnerIpc ?? window.ipc;
}
