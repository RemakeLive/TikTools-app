// A fresh private transport for this sandbox. The SDK owns the wire format.
(() => {
  const { port1, port2 } = new MessageChannel();
  window.tiktoolsPort = port1;
  window.parent.postMessage('tiktools:plugin-port:v1', '*', [port2]);
})();
