import { defineStore } from 'pinia';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { createDiscoveryState } from './discovery-state.ts';

export const useDiscoveryStore = defineStore('live-discovery', () => {
  const connection = useConnectionStore();
  return createDiscoveryState(useControlClient(), () => connection.sessionCookie);
});
