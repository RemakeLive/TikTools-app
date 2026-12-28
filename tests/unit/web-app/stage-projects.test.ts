import { defaults, stageDocument } from '@tiktools/stage-alerts';
import { expect, test } from 'vitest';
import { firstProject, openStageRecord, projectDocument } from '@/web-app/stage-projects.ts';
import { appearance, previewSettings } from '@/web-app/stage-appearance.ts';
import { firstCaption } from '@/web-app/stage-target.ts';
import { captionDocument, readCaption } from '@/web-app/caption-document.ts';
import { defined } from '@tests/shared/index.ts';

const id = firstProject;
const revision = 5;

test('the selected scene leads the portable project and every message survives reopening', () => {
  const settings = { ...defaults(), document: id };
  settings.chat.message = '{name} says {message}';
  settings.follow.message = 'Hi, {name}';
  settings.gift.accent = 'pink';
  const document = projectDocument({ settings, trigger: 'chat' });
  const saved = openStageRecord({ id, revision, document }, 'es');
  expect(saved).toEqual({ settings, trigger: 'chat' });
  expect(document.stage.scenes[0]?.id).toBe('chat');
  expect(openStageRecord({ id: id + '-2', revision, document }, 'en')).toBeUndefined();
  expect(openStageRecord({ id, revision, document: { ...document, local_id: 'other' } }, 'en')).toBeUndefined();
});

test('only the exact empty legacy web project can be upgraded to localized settings', () => {
  const layer = { id: 'message', component: 'label', text: '' };
  const stage = { version: 1, width: 640, height: 180, scenes: [{ id: 'live', layers: [layer] }] };
  const document = { schema: 'overlay/v1', local_id: id, stage };
  const record = { id, revision, document };
  expect(openStageRecord(record, 'es')?.settings.gift.message).toContain('envió');
  layer.text = 'Keep this scene';
  expect(openStageRecord(record, 'es')).toBeUndefined();
  layer.text = '';
  Object.assign(layer, { asset_sha256: '0'.repeat(64) });
  expect(openStageRecord(record, 'es')).toBeUndefined();
});

test('a project requiring local artwork cannot be edited by a browser without its assets', () => {
  const document = stageDocument({ ...defaults(), document: id });
  document.stage.scenes[0]?.layers.push({ id: 'artwork', component: 'stage-image-v1', asset_sha256: 'a'.repeat(64) });
  expect(openStageRecord({ id, revision, document }, 'en')).toBeUndefined();
});

test('the preview accepts only validated presentation fields from the selected scene', () => {
  const settings = defaults();
  settings.chat.message = 'Private draft';
  settings.gift.accent = 'pink';
  const style = appearance(settings, 'gift');
  expect(style).toEqual({ accent: 'pink', effect: 'rise', badge: true, seconds: 5 });
  const restored = previewSettings('gift', { ...style, message: 'Unexpected', image: 'Unexpected' });
  expect(restored?.gift).toEqual(settings.gift);
  expect(restored?.chat.message).not.toBe(settings.chat.message);
  expect(previewSettings('gift', { ...style, seconds: -1 })).toBeUndefined();
  expect(previewSettings('invalid', style)).toBeUndefined();
});

test('caption layers are limited to text, a palette entry and a bounded duration per unique scene', () => {
  const settings = { ...defaults(), document: firstCaption };
  const document = captionDocument(settings);
  const read = () => readCaption(document, firstCaption);
  expect(read()?.gift.message).toBe(settings.gift.message);
  expect(readCaption(document, firstProject)).toBeUndefined();
  const scene = defined(document.stage.scenes[0], 'first caption scene');
  const duration = defined(scene.layers[2], 'duration');
  const accent = defined(scene.layers[1], 'accent');
  duration.text = '3600';
  expect(read()).toBeUndefined();
  duration.text = '5';
  accent.text = 'url(external)';
  expect(read()).toBeUndefined();
  accent.text = 'gold';
  expect(read()?.gift.accent).toBe('gold');
  document.stage.scenes[1] = scene;
  expect(read()).toBeUndefined();
});
