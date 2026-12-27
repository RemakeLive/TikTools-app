import type { StageDocument } from '@remakelive/stage-engine';
import type { Cue } from './projects.ts';

// The projection is a second isolated Stage player. Keep the editor document
// and event payload inside the demo, including any private changes to the SFC.
export function createProjection(container?: HTMLElement) {
  let frame: HTMLIFrameElement | undefined;
  let port: MessagePort | undefined;
  let last: StageDocument | undefined;
  function close() {
    port?.close();
    port = undefined;
    frame?.remove();
    frame = undefined;
    last = undefined;
  }
  // Load the isolated compiler while the visitor chooses a template. A
  // prepared output has neither a document nor a cue until the first play.
  function prepare() {
    if (!frame) {
      const output = document.createElement('iframe');
      output.title = 'Stage output';
      output.className = container ? 'demo-stage-output' : 'stage-projection';
      output.hidden = true;
      output.tabIndex = -1;
      output.inert = true;
      output.sandbox.add('allow-scripts');
      const channel = new MessageChannel();
      port = channel.port1;
      output.onload = () => {
        if (frame === output) output.contentWindow?.postMessage({ type: 'stage:output' }, '*', [channel.port2]);
      };
      output.src = new URL('stage.html', document.baseURI).href;
      frame = output;
      (container ?? document.body).append(output);
    }
    return frame;
  }
  function send(scene: StageDocument, cue: Cue) {
    prepare().hidden = false;
    if (scene !== last) port?.postMessage({ type: 'project', document: scene });
    last = scene;
    port?.postMessage(cue);
  }
  return { prepare, send, close };
}
