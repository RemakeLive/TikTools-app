import { expect, it } from 'vitest';
import { stageOutput } from '@demo/alerts/output.ts';
import { defaults, type StyledAlert } from '@tiktools/stage-alerts';

const playback: StyledAlert = {
  ...defaults().gift, eventId: 'one', kind: 'gift', document: 'main', durationMs: 2000, text: 'sample',
};

it('keeps playback when a matching event targets a different document or fails delivery', async () => {
  const messages: string[] = [];
  const output = stageOutput(alert => {
    if (alert.text === 'rejected') return false;
    messages.push(alert.text);
    return true;
  });
  output.playback(playback);
  output.action({ ...playback, document: 'other', text: 'foreign' }, 'main');
  output.action({ ...playback, text: 'rejected' }, 'main');
  await Promise.resolve();
  expect(messages).toEqual(['sample']);
});

it('only suppresses the delivered event even if another document follows in the same tick', async () => {
  const messages: string[] = [];
  const output = stageOutput(alert => {
    messages.push(alert.text);
    return true;
  });
  output.playback(playback);
  output.playback({ ...playback, eventId: 'two', text: 'next' });
  output.action({ ...playback, text: 'action' }, 'main');
  output.action({ ...playback, document: 'other' }, 'main');
  await Promise.resolve();
  expect(messages).toEqual(['action', 'next']);
});
