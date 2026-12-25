const protocol = 'remakelive.manager/v1';
const nonce = new URLSearchParams(location.hash.slice(1)).get('nonce');
const output = document.querySelector('output');
let pending;

document.querySelector('button').addEventListener('click', () => {
  pending = crypto.randomUUID();
  parent.postMessage({
    protocol, nonce, type: 'request', requestId: pending, operation: 'list', domain: document.querySelector('select').value,
  }, '*');
});
window.addEventListener('message', event => {
  if (event.source !== parent || event.data.nonce !== nonce || event.data.requestId !== pending) return;
  output.textContent = JSON.stringify(event.data.data?.entries.map(row => row.title));
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  parent.postMessage({ protocol, nonce, type: 'dismiss' }, '*');
});
