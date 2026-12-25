import type { Document } from '@/entities/cloud-library/api/library-wire.ts';

/** Fictional public profile served by the demo's in-memory Cloud library. */
export const demoManagerProfile: Document = {
  meta: {
    id: '002c3791-673f-4b6a-b79f-7f2190bd7ed9',
    kind: 'profile',
    slug: 'demo-stream-notes',
    revision: '1',
    title: 'Stream notes',
    sha256: '3efc45572f0c1a9b629d6c25b6b05796f029dc4e3acc795d2ac32154b03c54c7',
    status: 'published',
  },
  document: {
    profileVersion: 1,
    id: 'demo-stream-notes',
    name: 'Stream notes',
    description: 'Keep a local note when a viewer follows.',
    params: {},
    templates: [{
      params: {},
      template: {
        templateVersion: 1,
        id: 'demo-follow-note',
        title: 'Follow note',
        description: 'Write a note in the simulation log.',
        icon: 'log',
        actions: [{ name: 'Write follow note', typeId: 'core.log', enabled: false, config: { message: 'A viewer followed.' } }],
        event: { name: 'New follow', trigger: 'live.follow', enabled: false, filters: [], cooldownMs: 0, cooldownScope: 'user', runMode: 'all' },
      },
    }],
  },
};
