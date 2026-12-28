import type { BehaviorSnapshot } from './types.ts';
export const logType = {
  id: 'core.log', version: 1,
  title: { default: 'Write to the log', i18key: 'automation.action.core.log.title' },
  description: { default: 'Leave a line in the automation log.', i18key: 'automation.action.core.log.description' },
  tag: 'log', source: { kind: 'builtin' }, requiredCapabilities: [],
  fields: [{ key: 'message', kind: 'textarea', label: { default: 'Message', i18key: 'automation.action.core.log.field.message.label' }, value: 'Hello {{ user.nickname }}', template: true }],
} satisfies BehaviorSnapshot['actionTypes'][number];
