import { registerConditionTemplates, type ConditionTemplate } from './condition-templates.ts';
export function liveGoalTemplates(): ConditionTemplate[] {
  return ['global', 'user'].map((scope) => ({
    id: `likes-goal-${scope}`,
    title: { default: scope === 'global' ? 'Room likes goal' : 'Viewer likes goal', i18key: `automations.conditionPresets.likesGoal${scope}` },
    description: { default: 'Runs once when observed likes cross the goal, including packets that skip over it.', i18key: 'automations.conditionPresets.likesGoalDescription' },
    triggers: ['tiktok.like'],
    params: [{ key: 'goal', label: { default: 'Likes', i18key: 'automations.conditionPresets.likes' }, kind: 'number', default: '15', min: 1, step: 1 }],
    rows: [
      { path: `event.data.aggregation.${scope}.previous`, operator: 'lt', value: { param: 'goal' } },
      { path: `event.data.aggregation.${scope}.total`, operator: 'gte', value: { param: 'goal' } },
    ],
  }));
}
export function registerLiveGoalTemplates(): void { registerConditionTemplates(liveGoalTemplates()); }
