// Test fixture: report failures independently of the module graph being tested.
const signal = phase => parent.postMessage({ phase }, '*');
signal('frame-script-running');
import('./probe.mjs').catch(() => signal('frame-boot-error'));
