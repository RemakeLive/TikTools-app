/**
 * Hands a file to the browser as a download.
 *
 * The anchor is attached to the document (Firefox ignores clicks on detached
 * anchors) and the object URL is revoked on the next tick so the download has
 * started before it is released.
 */
export function downloadFile(filename: string, file: Blob): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(filename: string, text: string, mime = 'application/json'): void {
  downloadFile(filename, new Blob([text], { type: mime }));
}
