// Trusted conformance fixture, not an installed plugin or application code.
(() => {
  let count = 0;
  return event => {
    if (event?.type === 'click' && event.id === 'count') count++;
    return { id: 'count', tag: 'button', text: `Count: ${count}`, on: 'click' };
  };
})()
