import type { RpcParams } from '@/shared/api/control-client.ts';
import { createFakeControlClient, createStoreHarness } from '@/shared/lib/testing/fake-control-client.ts';
import type { AccountStatus } from '../../../src/web/entities/cloud-account/api/account-types.ts';
import { useAccountStore } from '../../../src/web/entities/cloud-account/model/account-store.ts';
import { ACCOUNT_STATE, RPC } from '../../shared/index.ts';

/** A signed-out cloud status; `overrides` win. */
export function signedOutStatus(overrides: Partial<AccountStatus> = {}): AccountStatus {
  return {
    origin: 'http://127.0.0.1:8471',
    state: ACCOUNT_STATE.signedOut,
    accountId: null,
    persistence: 'keychain',
    error: null,
    ...overrides,
  };
}

/**
 * Account-store test harness: a fake control client answering through
 * `handler` (login reserve gets a default operation id), plus the Pinia
 * store wired to it.
 */
export function accountStoreHarness(
  handler: (method: string, params: RpcParams | undefined) => unknown,
  reserve: () => unknown = () => ({ operationId: '0123456789abcdef0123456789abcdef' }),
) {
  const { client, calls } = createFakeControlClient((method, params) => {
    if (method === RPC.cloudLoginReserve) return reserve();
    return handler(method, params);
  });
  const stores = createStoreHarness(client);
  const store = stores.use(() => useAccountStore());
  return { store, calls };
}
