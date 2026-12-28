import { expect, test } from 'vitest';
import { defaults } from '@tiktools/stage-alerts';
import { studioProject, studioStyle } from '@/web-app/stage-studio.ts';
import { firstCaption, firstProject } from '@/web-app/stage-target.ts';
import { defined } from '@tests/shared/index.ts';

for (const document of [firstCaption, firstProject]) {
  test(document + ' exports only the selected scene and imports validated style values', () => {
    const settings = { ...defaults(), document };
    settings.chat.message = 'Private draft';
    settings.gift.message = '<em>{gift}</em>';
    const project = studioProject(settings, 'gift', 'Gift');
    expect(JSON.stringify(project)).not.toContain('Private draft');
    expect(JSON.stringify(project.components)).not.toContain('<em>');
    const scene = defined(project.scenes[0], 'scene');
    const layer = defined(scene.layers[0], 'layer');
    expect(layer.props?.text).toEqual({ $from: 'text', default: '<em>Rose</em>' });
    scene.duration = 2000;
    layer.props = { accent: 'mint', source: 'untrusted' };
    expect(studioStyle(project, 'gift')).toEqual({ seconds: 2, accent: 'mint' });
    expect(studioStyle(project, 'chat')).toBeUndefined();
    scene.duration = 2100;
    expect(studioStyle(project, 'gift')).toBeUndefined();
    scene.duration = 5000;
    layer.props.accent = 'other';
    expect(studioStyle(project, 'gift')).toBeUndefined();
  });
}
