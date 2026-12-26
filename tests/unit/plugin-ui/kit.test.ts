import { expect, test } from 'vitest';

import { registerPluginGuide } from '@tiktools/plugin-ui/guides';
import { renderPluginUi } from '@tiktools/plugin-ui/kit';
import { expectElement } from '../support/dom.ts';

// The pinned SDK owns detailed kit and guide behavior. Verify the packaged
// subpath exports and generated styles are usable from the app's dependency.
test('loads the installed kit and guide exports with generated styles', () => {
  const root = document.createElement('main');
  document.body.append(root);
  const view = renderPluginUi(root, {
    nodes: [{ type: 'input', key: 'server-url', bind: 'settings.serverUrl' }],
  }, { settings: { serverUrl: 'http://127.0.0.1:8080' } });
  try {
    expect(registerPluginGuide).toBeTypeOf('function');
    expect(expectElement(root, '#server-url', HTMLInputElement).value).toBe('http://127.0.0.1:8080');
    expect(document.getElementById('tiktools-plugin-ui-utilitycss')?.textContent).toContain('.ui-plugin-root');
  } finally {
    view.destroy();
    root.remove();
  }
});
