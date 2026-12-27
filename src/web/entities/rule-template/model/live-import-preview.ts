import { isLegacyLiveTrigger } from '@automation/live-topics.ts';
import { ControlCallError, type ControlClient } from '@/shared/api/control-client.ts';
import type { AppliedRuleTemplate } from '../lib/rule-templates.ts';

export interface LiveImportDiagnostics { normalized: number; retained: number }

function invalidPreview(): ControlCallError {
  return new ControlCallError('protocol', 'Invalid LIVE import preview.');
}

/** Fresh copies without native conversion stay dormant until reviewed. */
export function draftRetiredImport(entry: AppliedRuleTemplate): AppliedRuleTemplate {
  if (!isLegacyLiveTrigger(entry.event.trigger)) return entry;
  return {
    event: { ...entry.event, enabled: false },
    actions: entry.actions.map(action => ({ ...action, enabled: false })),
  };
}

/** Uses the native policy only for fresh, local graphs before opening review. */
export async function previewLiveImport(
  control: ControlClient, entries: AppliedRuleTemplate[],
): Promise<{ entries: AppliedRuleTemplate[]; diagnostics?: LiveImportDiagnostics }> {
  if (!entries.some(({ event }) => isLegacyLiveTrigger(event.trigger))) {
    return { entries };
  }
  const preview = await control.call<{
    version: number; entries: AppliedRuleTemplate[]; statuses: unknown[];
  }>('automation.library.preview_live_import', { version: 1, entries });
  if (preview?.version !== 1 || !Array.isArray(preview.entries) || preview.entries.length !== entries.length
      || !Array.isArray(preview.statuses) || preview.statuses.length !== entries.length) throw invalidPreview();
  const diagnostics = { normalized: 0, retained: 0 };
  for (const [index, status] of preview.statuses.entries()) {
    if (preview.entries[index]?.event?.id !== entries[index]?.event.id) throw invalidPreview();
    if (status === 'canonical-tiktok-scoped') diagnostics.normalized += 1;
    else if (status === 'legacy-review-required') diagnostics.retained += 1;
    else if (status !== 'unchanged') throw invalidPreview();
  }
  return { entries: preview.entries.map(draftRetiredImport), diagnostics };
}
