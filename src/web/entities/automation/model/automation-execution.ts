import { computed, ref, shallowRef, type Ref } from 'vue';
import type { AutomationEventType, AutomationScriptAnalysis } from '@automation/types.ts';
import type { BehaviorRun, BehaviorSnapshot, LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import type { ControlClient } from '@/shared/api/control-client.ts';
import { errorMessage } from '@/shared/api/control-client.ts';
import type { AutomationKind } from './record-versions.ts';

export interface AutomationFireResult {
  trigger: string;
  eventSource: 'live' | 'sample' | 'custom';
  pinned: string[];
  matched: number;
  draftMatched: boolean;
  status: 'ok' | 'error';
  summary: string;
  durationMs: number;
  /** Bounded `event.data` snapshot returned by the host for the inspector. */
  eventData?: unknown;
}

/** Accept both a full envelope and a bare `data` object in the custom editor. */
export function asEnvelope(custom: unknown, trigger: string): unknown {
  if (!custom || typeof custom !== 'object' || Array.isArray(custom)) return custom;
  const value = custom as Record<string, unknown>;
  return 'data' in value ? value : { type: trigger, data: value };
}

export function createAutomationExecution(control: ControlClient, context: {
  isDisposed: () => boolean;
  snapshot: () => BehaviorSnapshot;
  error: Ref<string>;
  clearError: () => void;
}) {
  const runs = ref<BehaviorRun[]>([]);
  const testedSnapshot = shallowRef<BehaviorSnapshot>();
  // Keep inspector history but detach preview attribution on host or definition changes.
  const behaviorTestRuns = computed(() => testedSnapshot.value === context.snapshot()
    ? runs.value : runs.value.map(run => ({ ...run, eventId: undefined })));
  let testGeneration = 0;
  const testRecord = (
    kind: AutomationKind,
    record: LiveAction | LiveEvent,
    trigger?: string,
    customEvent?: unknown,
  ): void => {
    const generation = ++testGeneration;
    context.clearError();
    testedSnapshot.value = context.snapshot();
    runs.value = [];
    const recordId = record.id;
    void control
      .call<BehaviorRun>('automation.test', { record, kind, trigger, ...(customEvent === undefined ? {} : { event: asEnvelope(customEvent, trigger ?? '') }) })
      .then((run) => {
        if (context.isDisposed() || generation !== testGeneration) return;
        // Event tests return a trigger name, but the host omits the definition ID.
        runs.value = [kind === 'event' ? { ...run, eventId: recordId } : run];
      })
      .catch((failure: unknown) => {
        if (context.isDisposed() || generation !== testGeneration) return;
        context.error.value = errorMessage(failure);
      });
  };

  const handleFireEvent = (event: LiveEvent, customEvent?: unknown): void => {
    const generation = ++testGeneration;
    context.clearError();
    testedSnapshot.value = context.snapshot();
    runs.value = [];
    const { id: eventId, name: actionName } = event;
    void control
      .call<AutomationFireResult>('automation.fire', {
        trigger: event.trigger,
        record: event,
        ...(customEvent === undefined ? {} : { event: asEnvelope(customEvent, event.trigger) }),
      })
      .then((result) => {
        if (context.isDisposed() || generation !== testGeneration) return;
        runs.value = [
          {
            id: `fire-${Date.now()}`,
            at: Date.now(),
            status: result.status,
            // A fire can succeed because a different saved rule matched.
            ...(result.draftMatched ? { eventId } : {}),
            eventName: result.trigger,
            actionName,
            summary: result.summary,
            durationMs: result.durationMs,
            test: true,
            logs: [],
            eventSource: result.eventSource,
            eventData: result.eventData,
            ...(result.status === 'error' ? { error: result.summary } : {}),
          },
        ];
      })
      .catch((failure: unknown) => {
        if (context.isDisposed() || generation !== testGeneration) return;
        context.error.value = errorMessage(failure);
      });
  };

  const handleAnalyzeScript = (
    nodeId: string,
    source: string,
    offset: number,
    eventType?: AutomationEventType,
  ): Promise<AutomationScriptAnalysis> =>
    control.call<AutomationScriptAnalysis>('automation.script.analyze', {
      nodeId,
      source,
      offset,
      eventType,
    });

  function clearTests() { testGeneration++; runs.value = []; testedSnapshot.value = undefined; }

  return { clearTests, behaviorTestRuns, testRecord, handleFireEvent, handleAnalyzeScript };
}
