const alertNode = document.getElementById('plugin-alert');

window.addEventListener('message', (event) => {
  if (event.source !== parent) return;
  const data = event.data;
  if (!data || typeof data !== 'object' || data.type !== 'stage-alerts:preview') return;
  if (!alertNode) return;
  alertNode.hidden = false;
  alertNode.textContent = typeof data.text === 'string' ? data.text : 'Test alert';
});

parent.postMessage({ type: 'stage-alerts:ready' }, '*');

try {
  void localStorage.getItem('probe');
  document.body.dataset.storage = 'available';
} catch {
  document.body.dataset.storage = 'blocked';
}
