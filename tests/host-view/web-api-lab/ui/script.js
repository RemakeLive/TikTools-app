const profile = document.getElementById('profile');
const intensity = document.getElementById('intensity');
const preview = document.getElementById('preview');
const summary = document.getElementById('summary');
const report = document.getElementById('api-report');
const results = [];
const check = (name, passed) => results.push(name + ':' + (passed ? 'ok' : 'no'));
const present = name => typeof globalThis[name] !== 'undefined';
check('JSON', JSON.parse(JSON.stringify({ value: 21 })).value === 21);
check('Collections', new Map([['value', 42]]).get('value') === 42 && new Set([1, 1]).size === 1);
check('Typed arrays', new Uint8Array([21, 42])[1] === 42);
check('Intl', present('Intl') && typeof Intl.NumberFormat === 'function');
check('Promise constructor', present('Promise'));
check('Math', Math.round(4.8) === 5);
check('Date', new Date(0).toISOString() === '1970-01-01T00:00:00.000Z');
check('DOM facade', typeof profile.addEventListener === 'function' && typeof summary.textContent === 'string');
for (const name of ['URL', 'TextEncoder', 'DOMParser', 'MutationObserver', 'fetch', 'WebSocket',
  'localStorage', 'indexedDB', 'setTimeout', 'requestAnimationFrame', 'Audio', 'CanvasRenderingContext2D', 'FormData', 'CustomEvent', 'AbortController', 'Blob', 'crypto', 'navigator']) {
  check(name, present(name));
}
report.textContent = results.join(' | ');

let count = 0;
profile.addEventListener('input', () => { summary.textContent = profile.value; });
intensity.addEventListener('input', () => { summary.textContent = intensity.value + '%'; });
preview.addEventListener('click', () => {
  count += 1;
  summary.textContent = profile.value + ' · ' + (intensity.value || '50') + '% · ' + count;
});
summary.textContent = 'Ready to preview';
