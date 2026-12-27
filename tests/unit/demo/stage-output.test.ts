import { expect, it } from 'vitest';
import { createMonitor } from '@demo/alerts/monitor.ts';
import { createProjects, type ProjectFrame } from '@demo/alerts/projects.ts';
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

it('keeps manual tests separate from opt-in playback and routes a rule to its own document', async () => {
  const frames: ProjectFrame[] = [];
  const projects = createProjects(frame => frames.push(frame));
  projects.add(defaults('Hello {name}'), 'English', 'gift');
  projects.add(defaults('Hola {name}'), 'Spanish', 'gift');
  const signal = { id: playback.eventId, name: 'gift', data: { name: 'Milo', gift: 'Rose', count: 1, message: '' } };

  // Closed listeners ignore automatic signals and saved rules, even when the action has a known target.
  projects.signal(signal);
  expect(projects.action(playback)).toBe(true);
  await Promise.resolve();
  expect(frames).toHaveLength(0);
  expect(projects.action({ ...playback, document: 'missing' }, true)).toBe(false);
  expect(projects.action(playback, true)).toBe(true);
  expect(frames.map(frame => frame.id)).toEqual(['main']);

  // Only the matching project's own rule replaces its pending signal.
  frames.length = 0;
  for (const entry of projects.list) entry.item.listening = true;
  projects.signal(signal);
  projects.action({ ...playback, text: 'Custom action' });
  await Promise.resolve();
  expect(frames.map(frame => [frame.id, frame.alert?.text])).toEqual([
    ['main', 'Custom action'], ['overlay-2', 'Hola Milo'],
  ]);
  expect(frames[0]?.cue).toMatchObject({ data: { name: 'Milo', text: 'Custom action' } });

  projects.stop();
  projects.signal(signal);
  await Promise.resolve();
  expect(frames).toHaveLength(2);
});

it('plays a manual action once with or without a project and replays the displayed card', () => {
  const played: StyledAlert[] = [];
  const monitor = createMonitor(alert => played.push(alert));
  const audible: StyledAlert = { ...playback, sound: true, volume: 25 };
  monitor.action(audible, true);
  expect(monitor.state.output).toEqual(audible);
  expect(played).toEqual([audible]);
  monitor.replay();
  expect(played).toEqual([audible, audible]);

  monitor.projects.add(defaults(), 'Gift', 'gift');
  monitor.action(audible, true);
  expect(monitor.state.output).toMatchObject({ id: 'main', cue: { type: 'signal' } });
  expect(played).toEqual([audible, audible, audible]);
});

it('does not let another document replace a filtered preview or its replay', () => {
  const played: StyledAlert[] = [];
  const monitor = createMonitor(alert => played.push(alert));
  monitor.select('main');
  monitor.action(playback, false);
  monitor.action({ ...playback, text: 'other', document: 'other' }, false);
  expect(played).toHaveLength(0);
  monitor.replay();
  expect(played).toEqual([playback]);
  monitor.select('other');
  expect(monitor.state.output).toBeUndefined();
});
