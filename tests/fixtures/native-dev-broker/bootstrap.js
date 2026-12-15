// Test fixture: report failures independently of the module graph being tested.
// Load this bootstrap as a module. In an opaque frame a cross-origin classic
// script has an about:blank base URL for relative dynamic imports in Chromium.
const signal = phase => parent.postMessage({ phase }, '*');
signal('frame-script-running');
import('./probe.mjs').catch(() => signal('frame-boot-error'));
