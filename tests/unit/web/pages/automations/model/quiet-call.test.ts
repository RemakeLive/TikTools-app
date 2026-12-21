import { afterEach, expect, it } from 'vitest';
import { quietCall } from '@/pages/automations/model/quiet-call.ts';
import { ControlCallError } from '@/shared/api/control-contracts.ts';
import { diagnosticLog } from '@/shared/diagnostics/log.ts';

afterEach(() => diagnosticLog.clear());

it('records the profile action once without storing the rejection payload', async () => {
  quietCall('rename', () => Promise.reject(new Error('private profile name')));
  await Promise.resolve();

  expect(diagnosticLog.entries.value).toHaveLength(1);
  expect(diagnosticLog.latest('catalog')).toMatchObject({ code: 'profile.rename', level: 'error', repeatCount: 1 });
  expect(JSON.stringify(diagnosticLog.entries.value)).not.toContain('private profile name');
});

it('keeps successful actions and discarded reviews quiet', async () => {
  quietCall('apply', () => Promise.reject(new ControlCallError('cancelled', 'discarded')));
  quietCall('create', () => Promise.resolve());
  await Promise.resolve();

  expect(diagnosticLog.entries.value).toHaveLength(0);
});
